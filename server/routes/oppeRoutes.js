const router = require('express').Router();
const Evaluation = require('../models/OppeEvaluation');
const Sample = require('../models/OppeSample');
const TestAccount = require('../models/OppeTestAccount');
const { Visibility } = require('../utils/moduleAccess');
const { effectiveRules } = require('../utils/modulePolicy');
const { normalizeRole } = require('../utils/roles');
const User = require('../models/users');
const Indicator = require('../models/KPIIndicator');
const { protect } = require('../middleware/authMiddleware');

const manager = user => ['SuperAdmin', 'QualityManager'].includes(user.role);
const id = value => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
const validNote = value => typeof value === 'string' && value.trim() && value.length <= 2000;
const active = { isActive: { $ne: false }, status: { $nin: ['blocked', 'inactive'] } };
const fail = (res, message, status = 400) => res.status(status).json({ message });
const { getPreset } = require('../utils/waitingTime');
const indicatorFields = 'indicatorCode indicatorName unit target reportingYear reportingPeriod';

const { appendSignature } = require('../utils/approvalSignature');
router.use(protect);
async function sampleAccess(req, res, next) {
  const target = req.method === 'GET' ? req.query.testAs : req.body?.testAs;
  if (target === undefined) return next();
  if (req.user.role !== 'SuperAdmin' || !id(target) ||
      (req.method !== 'GET' && !req.path.toLowerCase().startsWith('/samples/'))) {
    return fail(res, 'Testing is restricted to Super Admins and OPPE samples.', 403);
  }
  if (!await TestAccount.exists({ _id: target })) return fail(res, 'Not a training account.', 403);
  const user = await User.findOne({ _id: target, ...active }).select('role').lean();
  if (!user || normalizeRole(user.role) === 'SuperAdmin') return fail(res, 'Test account unavailable.', 403);
  user.role = normalizeRole(user.role);
  const policy = await Visibility.findById('workspace', 'denied exceptions.' + target).lean();
  const rules = new Set(effectiveRules(policy, user));
  const denied = key => rules.has(user.role + ':' + key);
  if (denied('oppe') || denied('oppe:view')) return fail(res, 'OPPE access is disabled for this account.', 403);
  const allowed = {
    submit: manager(user) && !denied('oppe:add') && !denied('kpi') && !denied('kpi:view'),
    review: !denied('oppe:edit') && !denied('oppe:review'),
    complete: !denied('oppe:edit') && !denied('oppe:complete'),
    approve: !denied('oppe:approve'),
    return: !denied('oppe:approve') && !denied('oppe:return')
  };
  allowed.assign = allowed.submit;
  const command = req.body?.command;
  if (req.method !== 'GET') {
    if (typeof command !== 'string' || allowed[command] !== true)
      return fail(res, 'This test account cannot perform this step.', 403);
    for (const value of [req.body.reviewer, req.body.approver, req.body.owner].filter(Boolean)) {
      if (!id(value) || !await TestAccount.exists({ _id: value }))
        return fail(res, 'Choose an account from the training list.', 403);
    }
  }
  // Never replace req.user. It identifies the administrator in the request audit.
  req.simulation = { user, allowed };
  next();
}

router.use((req, res, next) => {
  if ((req.method !== 'GET' && req.query.testAs !== undefined) ||
      (req.method !== 'PATCH' && req.body?.testAs !== undefined))
    return fail(res, 'Invalid test request.', 400);
  return sampleAccess(req, res, next);
});

router.get('/', async (req, res) => {
  const user = req.simulation?.user || req.user;
  const actor = user._id;
  const canCreate = !req.simulation && manager(user) && !req.actionBlocked?.('oppe:add') && !req.moduleBlocked?.('kpi');
  const filter = manager(user) ? {} : { $or: [{ reviewer: actor }, { approver: actor }, { owner: actor }] };
  const rows = req.simulation ? [] : await Evaluation.find(filter).sort({ updatedAt: -1 })
    .populate('clinician reviewer approver owner createdBy', 'employeeName employeeId').lean();
  const indicators = canCreate ? await Indicator.find().select(indicatorFields)
    .sort({ indicatorCode: 1, reportingYear: -1, reportingPeriod: -1 }).lean() : [];
  const samples = await Sample.find(filter).sort({ code: 1 })
    .populate('reviewer approver owner createdBy history.actor history.simulatedAs', 'employeeName employeeId').lean();
  let testers;
  if (req.user.role === 'SuperAdmin') {
    const roster = await TestAccount.find().lean();
    const users = await User.find({ ...active, _id: { $in: roster.map(item => item._id) } })
      .select('employeeName employeeId role').lean();
    testers = users.filter(u => normalizeRole(u.role) !== 'SuperAdmin').map(u => ({
      ...u, label: roster.find(item => String(item._id) === String(u._id)).label
    }));
  }
  res.set('Cache-Control', 'no-store').json({ actor, canCreate, rows, indicators, samples, testers, allowed: req.simulation?.allowed });
});

router.post('/', async (req, res) => {
  if (!manager(req.user)) return fail(res, 'Only quality managers and super administrators can start evaluations.', 403);
  if (req.moduleBlocked?.('kpi')) return fail(res, 'KPI access is required to select measures.', 403);
  const { clinician, reviewer, approver, period, results, scope, evidence } = req.body || {};
  if (!validNote(scope) || !validNote(evidence)) return fail(res, 'Identify the privileges and summarize the evidence reviewed.');
  const people = [clinician, reviewer, approver];
  if (!people.every(id) || new Set(people).size !== 3 || approver === String(req.user._id))
    return fail(res, 'Choose different staff for each role. The approver must also differ from the submitter.');
  if (typeof period !== 'string' || !/^20\d\d-(Q[1-4]|H[12]|Annual)$/.test(period))
    return fail(res, 'Choose a year and review period.');
  const insufficientData = req.body.insufficientData === true;
  if (!Array.isArray(results) || (insufficientData ? results.length !== 0 : !results.length) || results.length > 50 ||
      results.some(r => !id(r?.indicator) || !Number.isFinite(r.value)))
    return fail(res, 'Enter 1–50 numeric results or mark insufficient data without results.');
  const staff = await User.find({ _id: { $in: people }, ...active }).select('department').lean();
  if (staff.length !== 3) return fail(res, 'Choose active staff from the directory.');
  const definitions = insufficientData ? [] : await Indicator.find({ _id: { $in: results.map(r => r.indicator) } }).select(indicatorFields +
    ' calculationRule.preset calculationRule.targetDirection calculationRule.targetStrict importRule.preset importRule.targetDirection').lean();
  if (new Set(definitions.map(d => d.indicatorCode)).size !== results.length)
    return fail(res, 'Choose existing indicators without duplicates.');
  const measures = results.map(({ indicator, value }) => {
    const d = definitions.find(item => String(item._id) === indicator);
    const rule = getPreset(d.calculationRule?.preset || d.importRule?.preset) || d.calculationRule;
    const direction = rule?.targetDirection || d.importRule?.targetDirection;
    return { indicator, value, code: d.indicatorCode, name: d.indicatorName, unit: d.unit, target: d.target,
      targetDirection: direction === 'lower' ? 'lower' : 'higher', targetStrict: rule?.targetStrict === true };
  });
  const department = staff.find(s => String(s._id) === clinician).department;
  const row = await Evaluation.create({ clinician, reviewer, approver, period, department,
    scope: scope.trim(), evidence: evidence.trim(), insufficientData, results: measures, createdBy: req.user._id });
  res.status(201).json({ _id: row._id });
});

async function eligible(userId, actions) {
  if (!id(userId)) return false;
  const user = await User.findOne({ _id: userId, ...active }).select('role').lean();
  if (!user) return false;
  const policy = await Visibility.findById('workspace', 'denied exceptions.' + userId).lean();
  const denied = new Set(effectiveRules(policy, user));
  const key = normalizeRole(user.role) + ':oppe';
  return !denied.has(key) && ['view', ...actions].every(action => !denied.has(key + ':' + action));
}

function recordStep(req, row, command) {
  row.history.push({ actor: req.user._id, simulatedAs: req.simulation?.user._id, command });
}

async function prepareSample(req, res, row) {
  const actor = (req.simulation?.user || req.user)._id;
  if (req.moduleBlocked?.('kpi')) return fail(res, 'KPI access required.', 403);
  const { command, reviewer, approver, owner, value } = req.body;
  if (command === 'submit') {
    if (row.status !== 'KPI data entry') return fail(res, 'KPI entry is already complete.', 409);
    if (value !== row.count * 5) return fail(res, 'Enter the percentage from the sample audit.');
    row.results[0].value = value;
    row.createdBy = actor;
    row.status = 'HOD review';
  } else if (!['HOD review', 'Pending approval', 'Action open'].includes(row.status)) {
    return fail(res, 'No assignment is available at this stage.', 409);
  }
  if (row.status === 'Action open') {
    if (!await eligible(owner, ['edit', 'complete'])) return fail(res, 'Choose an active owner with OPPE completion access.');
    row.owner = owner;
  } else {
    if (row.status === 'HOD review' || !row.reviewer) {
      if (!await eligible(reviewer, ['edit', 'review'])) return fail(res, 'Choose an active HOD with OPPE review access.');
      row.reviewer = reviewer;
    }
    if ([row.reviewer, row.createdBy, actor].some(user => String(user) === approver))
      return fail(res, 'Choose an approver other than the HOD, submitter and assigning manager.');
    if (!await eligible(approver, ['approve'])) return fail(res, 'Choose an active approver with OPPE approval access.');
    row.approver = approver;
  }
  recordStep(req, row, command);
  await row.save();
  res.json({ _id: row._id });
}

router.patch(['/samples/:id', '/:id'], async (req, res) => {
  if (!id(req.params.id)) return fail(res, 'Invalid record.');
  const { command, note, action, owner, due } = req.body || {};
  const practice = req.path.toLowerCase().startsWith('/samples/');
  const Model = practice ? Sample : Evaluation;
  if (practice && ['submit', 'assign'].includes(command)) {
    if (!manager(req.simulation?.user || req.user)) return fail(res, 'Only Quality Managers and Super Admins can assign samples.', 403);
    const sample = await Sample.findById(req.params.id);
    if (!sample) return fail(res, 'Sample not found.', 404);
    if (sample.__v !== req.body.version) return fail(res, 'Sample changed. Refresh to continue.', 409);
    return prepareSample(req, res, sample);
  }
  const steps = {
    review: ['reviewer', 'HOD review'],
    approve: ['approver', 'Pending approval'],
    return: ['approver', 'Pending approval'],
    complete: ['owner', 'Action open']
  };
  if (typeof command !== 'string' || !Object.hasOwn(steps, command)) return fail(res, 'Unknown step.');
  const [role, status] = steps[command];
  const row = await Model.findOne({ _id: req.params.id, [role]: req.simulation?.user._id || req.user._id });
  if (!row) return fail(res, 'This step is not assigned to you.', 403);
  if (practice && row.__v !== req.body.version) return fail(res, 'Sample changed. Refresh to continue.', 409);
  if (row.status !== status) return fail(res, 'This step is already closed or not yet available.', 409);
  if (!validNote(note)) return fail(res, 'Enter a note up to 2,000 characters.');
  if (command === 'review') {
    row.review = note.trim();
    row.reviewedAt = new Date();
    row.status = 'Pending approval';
  } else if (command === 'return') {
    row.returns.push({ review: row.review, reason: note.trim(), at: new Date() });
    row.review = undefined;
    row.reviewedAt = undefined;
    row.status = 'HOD review';
  } else if (command === 'approve') {
    if (row.insufficientData || action || owner || due) {
      if (!validNote(action) || !id(owner) || typeof due !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(due)
        || !Number.isFinite(Date.parse(due)) || new Date(due).toISOString().slice(0, 10) !== due)
        return fail(res, 'Provide a follow-up action, owner and valid due date.');
      if (practice ? !await eligible(owner, ['edit', 'complete']) : !await User.exists({ _id: owner, ...active }))
        return fail(res, 'Select an active action owner with completion access.');
      Object.assign(row, { action: action.trim(), owner, due });
    }
    if (!practice) appendSignature(row, req.user, 'OPPE approval');
    row.decision = note.trim();
    row.approvedAt = new Date();
    row.status = row.action ? 'Action open' : 'Approved';
  } else {
    row.completion = note.trim();
    row.completedAt = new Date();
    row.status = 'Completed';
  }
  if (practice) recordStep(req, row, command);
  await row.save();
  res.json({ _id: row._id });
});

router.use((err, req, res, next) => {
  if (err.code === 11000) return fail(res, 'An evaluation already exists for this clinician and period.', 409);
  if (err.name === 'VersionError') return fail(res, 'Record changed. Refresh before trying again.', 409);
  return fail(res, 'Could not process the evaluation. Please retry.', 500);
});
module.exports = router;
