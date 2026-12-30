const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/users');
const Notification = require('../models/Notification');
const visibility = require('../utils/notificationVisibility');
const { applicationData } = require('../utils/privilegeApplication');
const payload = { specialty: 'Test specialty', applicationType: 'new', privilegeType: 'core', reason: 'Test training and service need', requestedStartDate: '2027-01-01', expiryDate: '2028-01-01', procedures: [{ name: 'Test procedure', level: 'direct-supervision', approved: true }] };
test('application validation rejects invalid dates, duplicates and disguised files', () => {
  assert.equal(applicationData(payload).procedures[0].approved, false);
  for (const change of [{ reason: '' }, { expiryDate: '2026-01-01' }, { requestedStartDate: '2027-02-30' }, { procedures: [] }, { procedures: [payload.procedures[0], payload.procedures[0]] }]) assert.throws(() => applicationData({ ...payload, ...change }));
  assert.throws(() => applicationData(payload, [{ originalname: 'bad.pdf', mimetype: 'application/pdf', size: 12, buffer: Buffer.from('<html>bad') }]));
});
test('applications persist scope, evidence and reviewer; enforce ownership and independent approval', { timeout: 60000 }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qcare-privilege-test-'));
  const database = spawn(process.env.QCARE_TEST_MONGOD || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe', ['--dbpath', directory, '--port', '27987', '--bind_ip', '127.0.0.1', '--quiet'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', server;
  database.stdout.on('data', b => { output = (output + b).slice(-12000); });
  database.stderr.on('data', b => { output = (output + b).slice(-12000); });
  const exited = new Promise(resolve => database.once('exit', resolve));
  try {
    for (let i = 0; i < 150 && !output.includes('Waiting for connections'); i++) { if (database.exitCode !== null) throw Error(output); await new Promise(r => setTimeout(r, 100)); }
    assert(output.includes('Waiting for connections')); await mongoose.connect('mongodb://127.0.0.1:27987/qcare_privilege_test');
    const make = (name, role = 'user') => User.create({ employeeId: name, employeeName: name, email: name + '@test.invalid', password: 'test-only', role, department: 'Test', designation: 'Test' });
    const applicant = await make('applicant'), outsider = await make('outsider'), reviewer = await make('reviewer', 'QualityManager'), other = await make('other-reviewer', 'QualityManager');
    const headers = user => ({ Authorization: 'Bearer ' + jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'default_secret') });
    const app = express(); app.use(express.json()); app.use('/api/cp', require('../routes/cpRoutes')); app.use('/api/notifications', require('../routes/notificationRoutes'));
    server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
    const base = 'http://127.0.0.1:' + server.address().port + '/api/cp/privileges';
    const body = { ...payload, staffId: String(applicant._id), assignedApprover: String(reviewer._id), status: 'approved', approvedBy: reviewer._id, auditHistory: [{ action: 'approved', actorName: 'Forged reviewer' }] };
    const post = (actor, data) => fetch(base, { method: 'POST', headers: { ...headers(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    assert.equal((await post(outsider, body)).status, 403);
    assert.equal((await post(applicant, { ...body, assignedApprover: outsider._id })).status, 400);
    assert.equal((await post(reviewer, { ...body, staffId: reviewer._id })).status, 400);
    const form = new FormData(); form.append('payload', JSON.stringify(body)); form.append('documents', new Blob(['%PDF-1.4\ntest evidence'], { type: 'application/pdf' }), 'evidence.pdf');
    const response = await fetch(base, { method: 'POST', headers: headers(applicant), body: form });
    const row = await response.json(); assert.equal(response.status, 201, JSON.stringify(row)); assert.equal(row.reason, payload.reason); assert.equal(row.status, 'pending-approval'); assert.equal(row.procedures[0].approved, false); assert.equal(row.approvedBy, undefined); assert.equal(row.supportingDocuments[0].data, undefined);
    const documentUrl = base + '/' + row._id + '/documents/' + row.supportingDocuments[0]._id;
    assert.equal(row.auditHistory.length, 1);
    assert.equal(row.auditHistory[0].action, 'submitted');
    assert.equal(row.auditHistory[0].actorId, String(applicant._id));
    assert.equal(row.auditHistory[0].actorName, applicant.employeeName);
    assert.equal(row.auditHistory[0].notes, payload.reason);
    assert.equal(row.auditHistory[0].procedures[0].approved, false);
    assert(Number.isFinite(Date.parse(row.auditHistory[0].occurredAt)));
    assert.equal((await fetch(documentUrl, { headers: headers(outsider) })).status, 404);
    assert.equal(await (await fetch(documentUrl, { headers: headers(reviewer) })).text(), '%PDF-1.4\ntest evidence');
    const mine = await (await fetch(base + '/mine', { headers: headers(applicant) })).json(); assert.equal(mine.length, 1); assert.equal(mine[0].supportingDocuments[0].data, undefined);
    assert.equal((await fetch(base + '/staff/' + applicant._id, { headers: headers(outsider) })).status, 403);
    const approve = actor => fetch(base + '/' + row._id + '/approve', { method: 'PUT', headers: { ...headers(actor), 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'approve' }) });
    assert.equal((await approve(other)).status, 403);
    await User.updateOne({ _id: applicant._id }, { role: 'QualityManager' });
    assert.equal((await approve(applicant)).status, 403);
    const result = await approve(reviewer); assert.equal(result.status, 200); assert.equal((await result.json()).procedures[0].approved, true);
    assert.equal((await approve(reviewer)).status, 409);
    const saved = await require('../models/ClinicalPrivilege').findById(row._id);
    assert.equal(saved.auditHistory.length, 2);
    assert.equal(saved.auditHistory[1].action, 'approved');
    assert.equal(saved.auditHistory[1].previousStatus, 'pending-approval');
    assert.equal(saved.auditHistory[1].newStatus, 'approved');
    assert.equal(saved.auditHistory[1].actorEmployeeId, reviewer.employeeId);
    assert.equal(saved.auditHistory[1].procedures[0].approved, true);
    assert.equal(saved.auditHistory[0].procedures[0].approved, false);
    const director = await make('director');
    await User.updateOne({ _id: director._id }, { designation: 'Medical Director' });
    const superadmin = await make('superadmin', 'SuperAdmin');
    const options = await (await fetch(base + '/options', { headers: headers(outsider) })).json();
    assert(options.approvers.some(u => u._id === String(director._id)));
    assert(!options.approvers.some(u => u._id === String(superadmin._id)));
    const request = await post(outsider, { ...body, staffId: outsider._id, assignedApprover: director._id });
    assert.equal(request.status, 201);
    const directed = await request.json();
    assert.equal((await fetch(base, { headers: headers(director) })).status, 200);
    const decision = actor => fetch(base + '/' + directed._id + '/approve', { method: 'PUT', headers: { ...headers(actor), 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'approve' }) });
    assert.equal((await decision(superadmin)).status, 403);
    assert.equal((await decision(reviewer)).status, 403);
    assert.equal((await decision(director)).status, 200);
    const unrelated = await make('unrelated-manager', 'QualityManager');
    const oppe = (actor, key) => fetch(base + '/' + key + '/oppe?clinician=' + reviewer._id, { headers: headers(actor) });
    assert.equal((await oppe(director, directed._id)).status, 404);
    const renew = await post(reviewer, { ...body, applicationType: 'renewal', staffId: outsider._id, assignedApprover: director._id });
    assert.equal(renew.status, 201);
    const renewal = await renew.json();
    const key = renewal._id;
    assert.deepEqual(await (await oppe(director, key)).json(), []);
    const Evaluation = require('../models/OppeEvaluation');
    const fields = { clinician: outsider._id, reviewer: other._id, approver: reviewer._id, createdBy: reviewer._id,
      period: '2026-Q1', evidence: 'Private raw notes', scope: 'Test clinic', review: 'HOD finding', decision: 'Follow up',
      status: 'Action open', approvedAt: new Date(), action: 'Audit', due: '2027-01-01', owner: other._id,
      results: [{ indicator: new mongoose.Types.ObjectId(), name: 'Chart audit', value: 0, target: 95, unit: '%', targetDirection: 'higher', targetStrict: false }] };
    await Evaluation.create(fields, { ...fields, clinician: reviewer._id }, { ...fields, period: '2026-Q2', status: 'Pending approval', approvedAt: null });
    await require('../models/OppeSample').create(require('../utils/oppeSamples').sampleEvaluations()[0]);
    for (const actor of [outsider, reviewer, unrelated, superadmin]) assert.ok([403,404].includes((await oppe(actor, key)).status));
    const responseOPPE = await oppe(director, key);
    assert.equal(responseOPPE.status, 200);
    assert.equal(responseOPPE.headers.get('cache-control'), 'no-store');
    const list = await responseOPPE.json();
    assert.equal(list.length, 2);
    assert.equal(list[0].results[0].value, 0);
    assert.equal(list[0].results[0].targetDirection, 'higher');
    assert.equal(list[0].results[0].targetStrict, false);
    assert.equal(list[0].owner.employeeName, other.employeeName);
    assert.equal(list[0].evidence, undefined);
    assert.equal(list[1].pending, true);
    assert.equal(list[1].review, undefined);
    assert.equal(list[1].results, undefined);
    const { Visibility } = require('../utils/moduleAccess');
    for (const denied of [['user:oppe:view'], ['user:clinical-privileges:approve'], ['user:clinical-privileges:approveRequest','user:clinical-privileges:rejectRequest']]) {
      await Visibility.updateOne({ _id: 'workspace' }, { $set: { denied } }, { upsert: true });
      assert.equal((await oppe(director, key)).status, 403);
    }
    await Visibility.updateOne({ _id: 'workspace' }, { $set: { denied: [] } });
    const model = require('../models/ClinicalPrivilege');
    await model.updateOne({ _id: key }, { assignedApprover: other._id });
    assert.equal((await oppe(other, key)).status, 200);
    await model.updateOne({ _id: key }, { status: 'approved' });
    assert.equal((await oppe(other, key)).status, 404);
    const sampleUrl = base + '/sample-renewal-e';
    const exercise = actor => fetch(sampleUrl, { headers: headers(actor) });
    const practice = (actor, decision, reviewNotes = '') => fetch(sampleUrl + '/approve', {
      method: 'PUT', headers: { ...headers(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, reviewNotes, staffId: outsider._id })
    });
    assert.equal((await exercise(superadmin)).status, 404);
    const sample = await require('../models/OppeSample').create(require('../utils/oppeSamples').sampleEvaluations()[4]);
    const before = await model.countDocuments();
    assert.equal((await exercise(outsider)).status, 403);
    assert.equal((await practice(outsider, 'approve')).status, 403);
    assert.equal((await (await exercise(superadmin)).json()).status, 'pending-approval');
    const linked = await (await fetch(sampleUrl + '/oppe', { headers: headers(director) })).json();
    assert.equal(linked.length, 1);
    assert.equal(linked[0]._id, String(sample._id));
    assert.equal(linked[0].results[0].value, 90);
    assert.equal((await practice(superadmin, 'reject')).status, 400);
    assert.equal((await practice(superadmin, 'approve', 'Reviewed sample')).status, 200);
    assert.equal((await practice(superadmin, 'reject', 'Duplicate')).status, 409);
    assert.equal((await (await exercise(superadmin)).json()).reviewNotes, 'Reviewed sample');
    assert.equal((await (await exercise(director)).json()).status, 'pending-approval');
    assert.equal((await practice(superadmin, 'reset')).status, 200);
    assert.equal((await practice(superadmin, 'reject', 'Sample reason')).status, 200);
    assert.equal((await (await exercise(superadmin)).json()).status, 'rejected');
    assert.equal(await model.countDocuments(), before);
    assert.equal((await model.findById(key)).status, 'approved');
    const seed = require('../scripts/seedOppeRenewalTest');
    await require('../models/KPIIndicator').collection.insertOne({ indicatorCode: 'WT008', indicatorName: 'Door to doctor',
      reportingYear: 2026, reportingPeriod: 'Q4', target: 90, unit: '%', calculationRule: { preset: 'WT008' } });
    const testCase = await seed();
    assert.deepEqual(await seed(), testCase);
    const testRow = await Evaluation.findById(testCase.evaluation);
    assert(testRow.reviewedAt && testRow.approvedAt && testRow.completedAt && !testRow.approvalSignatures?.length);
    assert.equal(await User.countDocuments({ authSource: 'oppe-exercise', isActive: false, status: 'blocked' }), 4);
    assert.equal((await oppe(director, testCase.renewal)).status, 404);
    const preview = await (await oppe(superadmin, testCase.renewal)).json();
    assert.equal(preview.length, 1);
    assert.equal(preview[0].status, 'Completed');
    assert.equal(preview[0].results[0].value, 85);
    assert.match(preview[0].completion, /95%/);
    assert.equal((await fetch(base + '/' + testCase.renewal + '/approve', { method: 'PUT', headers: headers(director) })).status, 403);
    await require('../utils/syncWorkflowNotifications')();
    assert.equal(await Notification.countDocuments({ 'workflow.recordId': String(testCase.renewal) }), 0);
    const simulate = (actor, decision, reviewNotes = '', id = testCase.renewal) =>
      fetch(base + '/' + id + '/test/approve', { method: 'PUT',
        headers: { ...headers(actor), 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, reviewNotes }) });
    const stored = async actor => (await (await fetch(base, { headers: headers(actor) })).json())
      .find(item => item._id === String(testCase.renewal))?.practice;
    const unchanged = await model.findById(testCase.renewal).lean();
    assert.equal((await simulate(director, 'approve')).status, 403);
    assert.equal((await simulate(superadmin, 'approve', '', row._id)).status, 404);
    assert.equal((await simulate(superadmin, 'reject', '   ')).status, 400);
    assert.equal((await simulate(superadmin, 'approve', 'Practice only')).status, 200);
    assert.equal((await stored(superadmin)).status, 'approved');
    assert.equal(await stored(await make('second-superadmin', 'SuperAdmin')), undefined);
    assert.equal((await simulate(superadmin, 'reject', 'Duplicate')).status, 409);
    assert.equal((await simulate(superadmin, 'reset')).status, 200);
    assert.equal((await simulate(superadmin, 'reject', 'Need evidence')).status, 200);
    assert.equal((await stored(superadmin)).reviewNotes, 'Need evidence');
    assert.equal((await stored(superadmin)).status, 'rejected');
    assert.equal((await simulate(superadmin, 'reset')).status, 200);
    const cleared = await stored(superadmin);
    assert.equal(cleared.status, 'pending-approval');
    assert.equal(cleared.reviewNotes, '');
    assert.equal(cleared.reviewedAt, null);
    assert.deepEqual(await model.findById(testCase.renewal).lean(), unchanged);
    assert.equal(await Notification.countDocuments({ 'workflow.recordId': String(testCase.renewal) }), 0);
    assert.equal((await (await exercise(superadmin)).json()).status, 'rejected');
    const assertRecipients = async (recordId, status, approver) => {
      const query = { 'workflow.recordId': recordId, 'workflow.status': status };
      const alert = await Notification.findOne(query);
      assert(alert, `Missing ${status} alert`);
      assert.deepEqual([...alert.recipientRoles], []);
      assert.deepEqual(alert.recipientIds.map(String).sort(), [reviewer, outsider, approver].map(u => String(u._id)).sort());
      for (const recipient of [reviewer, outsider, approver]) {
        assert(await Notification.exists({ ...query, ...visibility(recipient) }), `${recipient.employeeName} must receive ${status}`);
      }
      for (const excluded of [unrelated, superadmin, applicant]) {
        assert.equal(await Notification.exists({ ...query, ...visibility(excluded) }), null, `${excluded.employeeName} must not receive ${status}`);
      }
      return alert;
    };
    // A manager submits for a separate clinician; both retain submission and decision alerts.
    for (const approver of [other, director]) {
      for (const outcome of ['approve', 'reject']) {
        const submitted = await post(reviewer, { ...body, staffId: outsider._id, assignedApprover: approver._id });
        assert.equal(submitted.status, 201);
        const application = await submitted.json();
        assert.equal(application.requestedBy.employeeName, reviewer.employeeName);
        assert.equal(application.assignedApprover.employeeName, approver.employeeName);
        await assertRecipients(application._id, 'pending-approval', approver);
        if (approver === director && outcome === 'reject') {
          // A director fetching notifications must recover a missing pending alert.
          await Notification.deleteMany({ 'workflow.recordId': application._id });
          const feed = await fetch(base.replace('/cp/privileges', '/notifications'), { headers: headers(director) });
          assert.equal(feed.status, 200);
          assert((await feed.json()).some(n => n.workflow.recordId === application._id));
          const backfilled = await assertRecipients(application._id, 'pending-approval', approver);
          assert.equal(backfilled.actionLink, '/dashboard/clinical-privileges?tab=reviews');
          // Existing alerts from the old backfill are repaired without duplication.
          await Notification.updateOne({ _id: backfilled._id }, { $set: {
            recipientIds: [reviewer._id], recipientRoles: ['qualitymanager'], actionLink: '/dashboard/cp'
          } });
          await require('../utils/syncWorkflowNotifications')();
          await assertRecipients(application._id, 'pending-approval', approver);
          assert.equal(await Notification.countDocuments({ 'workflow.recordId': application._id }), 1);
        }
        const reviewed = await fetch(base + '/' + application._id + '/approve', {
          method: 'PUT', headers: { ...headers(approver), 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: outcome, reviewNotes: outcome === 'reject' ? 'Evidence needed' : '' })
        });
        assert.equal(reviewed.status, 200);
        const history = (await reviewed.json()).auditHistory;
        assert.equal(history.length, 2);
        assert.equal(history[1].actorId, String(approver._id));
        assert.equal(history[1].action, outcome === 'approve' ? 'approved' : 'rejected');
        assert.equal(history[1].notes, outcome === 'reject' ? 'Evidence needed' : '');
        assert.equal(history[1].procedures[0].approved, outcome === 'approve');
        const log = await require('../models/AuditLog').findOne({ recordId: application._id });
        assert.equal(String(log.performedBy), String(approver._id));
        assert(log.details.includes(history[1].action));
        const alert = await assertRecipients(application._id, outcome === 'approve' ? 'approved' : 'rejected', approver);
        assert.equal(alert.workflow.reason, outcome === 'reject' ? 'Evidence needed' : '');
      }
    }
  } finally {
    if (server) await new Promise(resolve => server.close(resolve)); await mongoose.disconnect(); database.kill(); await exited;
    if (path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(directory).startsWith('qcare-privilege-test-')) await fs.rm(directory, { recursive: true, force: true });
  }
});
