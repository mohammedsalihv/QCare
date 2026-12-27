const router = require('express').Router();
const Evaluation = require('../models/OppeEvaluation');
const User = require('../models/users');
const Indicator = require('../models/KPIIndicator');
const { protect } = require('../middleware/authMiddleware');

const manager = user => ['SuperAdmin', 'QualityManager'].includes(user.role);
const id = value => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
const validNote = value => typeof value === 'string' && value.trim() && value.length <= 2000;
const active = { isActive: { $ne: false }, status: { $nin: ['blocked', 'inactive'] } };
const fail = (res, message, status = 400) => res.status(status).json({ message });
const indicatorFields = 'indicatorCode indicatorName unit target reportingYear reportingPeriod';

const { appendSignature } = require('../utils/approvalSignature');
router.use(protect);
router.get('/', async (req, res) => {
  const actor = req.user._id;
  const canCreate = manager(req.user) && !req.actionBlocked?.('oppe:add') && !req.moduleBlocked?.('kpi');
  const filter = manager(req.user) ? {} : { $or: [{ reviewer: actor }, { approver: actor }, { owner: actor }] };
  const rows = await Evaluation.find(filter).sort({ updatedAt: -1 })
    .populate('clinician reviewer approver owner createdBy', 'employeeName employeeId').lean();
  const indicators = canCreate ? await Indicator.find().select(indicatorFields)
    .sort({ indicatorCode: 1, reportingYear: -1, reportingPeriod: -1 }).lean() : [];
  res.set('Cache-Control', 'no-store').json({ actor, canCreate, rows, indicators });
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
  const definitions = insufficientData ? [] : await Indicator.find({ _id: { $in: results.map(r => r.indicator) } }).select(indicatorFields).lean();
  if (new Set(definitions.map(d => d.indicatorCode)).size !== results.length)
    return fail(res, 'Choose existing indicators without duplicates.');
  const measures = results.map(({ indicator, value }) => {
    const d = definitions.find(item => String(item._id) === indicator);
    return { indicator, value, code: d.indicatorCode, name: d.indicatorName, unit: d.unit, target: d.target };
  });
  const department = staff.find(s => String(s._id) === clinician).department;
  const row = await Evaluation.create({ clinician, reviewer, approver, period, department,
    scope: scope.trim(), evidence: evidence.trim(), insufficientData, results: measures, createdBy: req.user._id });
  res.status(201).json({ _id: row._id });
});

router.patch('/:id', async (req, res) => {
  if (!id(req.params.id)) return fail(res, 'Invalid record.');
  const { command, note, action, owner, due } = req.body || {};
  const steps = {
    review: ['reviewer', 'HOD review'],
    approve: ['approver', 'Pending approval'],
    return: ['approver', 'Pending approval'],
    complete: ['owner', 'Action open']
  };
  if (typeof command !== 'string' || !Object.hasOwn(steps, command)) return fail(res, 'Unknown step.');
  const [role, status] = steps[command];
  const row = await Evaluation.findOne({ _id: req.params.id, [role]: req.user._id });
  if (!row) return fail(res, 'This step is not assigned to you.', 403);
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
      if (!await User.exists({ _id: owner, ...active })) return fail(res, 'Select an active action owner.');
      Object.assign(row, { action: action.trim(), owner, due });
    }
    appendSignature(row, req.user, 'OPPE approval');
    row.decision = note.trim();
    row.approvedAt = new Date();
    row.status = row.action ? 'Action open' : 'Approved';
  } else {
    row.completion = note.trim();
    row.completedAt = new Date();
    row.status = 'Completed';
  }
  await row.save();
  res.json({ _id: row._id });
});

router.use((err, req, res, next) => {
  if (err.code === 11000) return fail(res, 'An evaluation already exists for this clinician and period.', 409);
  if (err.name === 'VersionError') return fail(res, 'Record changed. Refresh before trying again.', 409);
  return fail(res, 'Could not process the evaluation. Please retry.', 500);
});
module.exports = router;
