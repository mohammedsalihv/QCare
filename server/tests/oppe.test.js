const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Types } = require('mongoose');
const User = require('../models/users');
const Indicator = require('../models/KPIIndicator');
const Evaluation = require('../models/OppeEvaluation');
const router = require('../routes/oppeRoutes');

test('OPPE uses staff and indicator masters, enforces assigned workflow and prevents duplicate evaluations', async t => {
  const ids = Array.from({ length: 7 }, () => String(new Types.ObjectId()));
  const [manager, clinician, reviewer, approver, owner, indicator, other] = ids;
  const query = rows => ({ select() { return this; }, lean: async () => rows });
  const admin = String(new Types.ObjectId());
  const account = _id => ({ _id, role: _id === admin ? 'SuperAdmin' : _id === manager ? 'QualityManager' : 'user' });
  t.mock.method(User, 'findById', id => ({ select: async () => account(id) }));
  t.mock.method(User, 'find', filter => {
    assert.equal(filter.isActive.$ne, false);
    return query(filter._id.$in.map(_id => ({ _id, department: 'Test' })));
  });
  t.mock.method(User, 'exists', filter => filter._id === owner);
  t.mock.method(Indicator, 'find', () => query([{ _id: indicator, indicatorCode: 'K', indicatorName: 'Measure', target: 90, calculationRule: { targetDirection: 'lower', targetStrict: true } }]));
  let row;
  t.mock.method(Evaluation, 'create', async fields => {
    if (row) throw Object.assign(new Error(), { code: 11000 });
    row = new Evaluation(fields);
    await row.validate();
    t.mock.method(row, 'save', () => row.validate());
    return row;
  });
  t.mock.method(Evaluation, 'findOne', filter => Object.entries(filter).every(([key, val]) => String(row[key]) === val) ? row : null);
  let visibility;
  t.mock.method(Evaluation, 'find', filter => {
    visibility = filter;
    return { sort() { return this; }, populate() { return this; }, lean: () => [] };
  });
  const Sample = require('../models/OppeSample');
  let sampleFilter;
  t.mock.method(Sample, 'find', filter => {
    sampleFilter = filter;
    return { sort() { return this; }, populate() { return this; }, lean: () => [] };
  });
  const app = express();
  const { Visibility } = require('../utils/moduleAccess');
  let denied = [];
  t.mock.method(Visibility, 'findById', () => ({ lean: async () => ({ denied }) }));
  app.use(express.json());
  app.use('/api/oppe', router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  async function request(id, data, method = 'POST') {
    const token = jwt.sign({ id }, process.env.JWT_SECRET || 'default_secret');
    const url = 'http://127.0.0.1:' + server.address().port + '/api/oppe/' + (method === 'PATCH' ? row.id : '');
    const res = await fetch(url, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(data) });
    await res.text();
    return res.status;
  }
  assert.equal(await request(other, undefined, 'GET'), 200);
  assert.deepEqual(visibility.$or, [{ reviewer: other }, { approver: other }, { owner: other }]);
  assert.deepEqual(sampleFilter, visibility);
  const body = { clinician, reviewer, approver, period: '2026-Q3', results: [{ indicator, value: 0, target: 42, targetDirection: 'higher' }], status: 'Approved' };
  Object.assign(body, { scope: 'Clinic • Procedure', evidence: 'Peer feedback and 10 charts' });
  assert.equal(await request(other, body), 403);
  assert.equal(await request(manager, { ...body, evidence: ' ' }), 400);
  assert.equal(await request(manager, { ...body, period: '2026-H3' }), 400);
  for (const period of ['2026-Annual','2026-H1','2026-H2']) {
    assert.equal(new Evaluation({ period }).validateSync('period'), undefined);
  }
  denied = ['QualityManager:oppe:add'];
  assert.equal(await request(manager, body), 403);
  denied = [];
  assert.equal(await request(manager, { ...body, reviewer: clinician }), 400);
  assert.equal(await request(manager, { ...body, approver: manager }), 400);
  assert.equal(await request(manager, { ...body, results: [] }), 400);
  assert.equal(await request(manager, body), 201);
  assert.equal(row.results[0].target, 90);
  assert.equal(row.results[0].targetDirection, 'lower');
  assert.equal(row.results[0].targetStrict, true);
  assert.equal(row.status, 'HOD review');
  assert.equal(await request(manager, body), 409);
  const step = (actor, command, extra) => request(actor, { command, note: 'Recorded', ...extra }, 'PATCH');
  assert.equal(await step(approver, 'approve'), 409);
  assert.equal(await step(other, 'review'), 403);
  denied = ['user:oppe:review'];
  assert.equal(await step(reviewer, 'review'), 403);
  denied = [];
  assert.equal(await step(reviewer, 'review'), 200);
  denied = ['user:oppe:approve'];
  assert.equal(await step(approver, 'approve'), 403);
  assert.equal(await step(approver, 'return'), 403);
  denied = [];
  assert.equal(await step(approver, 'return'), 200);
  assert.equal(row.returns[0].review, 'Recorded');
  assert.equal(row.status, 'HOD review');
  assert.equal(await step(reviewer, 'review'), 200);
  assert.equal(await step(reviewer, 'review'), 409);
  assert.equal(await step(approver, 'approve', { action: 'Check' }), 400);
  assert.equal(await step(approver, 'approve', { action: 'Check', owner, due: '2027-02-30' }), 400);
  assert.equal(await step(approver, 'approve', { action: 'Check', owner, due: '2027-02-20' }), 200);
  assert.equal(String(row.approvalSignatures[0].actor), approver);
  assert.equal(await step(other, 'complete'), 403);
  assert.equal(await step(owner, 'complete'), 200);
  assert.equal(row.status, 'Completed');
  row = undefined;
  assert.equal(await request(manager, { ...body, insufficientData: true }), 400);
  assert.equal(await request(manager, { ...body, period: '2026-Annual', insufficientData: true, results: [] }), 201);
  assert.equal(await step(reviewer, 'review'), 200);
  assert.equal(await step(approver, 'approve'), 400);
  assert.equal(await step(approver, 'approve', { action: 'Review further cases', owner, due: '2027-02-20' }), 200);

  // Read a fresh document for each account, as on separate devices.
  const { sampleEvaluations } = require('../utils/oppeSamples');
  let saved = new Sample({ ...sampleEvaluations()[0], __v: 0 }).toObject();
  t.mock.method(User, 'findOne', filter => query(account(filter._id)));
  t.mock.method(Sample, 'findOne', filter => {
    if (!Object.entries(filter).every(([key, value]) => String(saved[key]) === value)) return null;
    const doc = Sample.hydrate(saved);
    t.mock.method(doc, 'save', async () => {
      await doc.validate();
      doc.__v++;
      saved = doc.toObject();
    });
    return doc;
  });
  async function practice(actor, command, extra = {}) {
    const token = jwt.sign({ id: actor }, process.env.JWT_SECRET || 'default_secret');
    const url = 'http://127.0.0.1:' + server.address().port + '/api/oppe/samples/' + saved._id;
    const res = await fetch(url, { method: 'PATCH', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ command, version: saved.__v, note: 'Practice', ...extra }) });
    await res.text();
    return res.status;
  }
  const accounts = { reviewer, approver, value: 90 };
  assert.equal(await practice(other, 'submit', accounts), 403);
  assert.equal(await practice(manager, 'submit', { ...accounts, approver: reviewer }), 400);
  denied = ['user:oppe:approve'];
  assert.equal(await practice(manager, 'submit', accounts), 400);
  denied = [];
  assert.equal(await practice(manager, 'submit', accounts), 200);
  assert.equal(saved.results[0].value, 90);
  assert.equal(await practice(other, 'review'), 403);
  assert.equal(await practice(reviewer, 'review', { version: 0 }), 409);
  assert.equal(await practice(reviewer, 'review'), 200);
  assert.equal(await practice(approver, 'return'), 200);
  assert.equal(await practice(reviewer, 'review'), 200);
  assert.equal(await practice(approver, 'approve', { action: 'Check', owner, due: '2027-02-20' }), 200);
  assert.equal(await practice(other, 'complete'), 403);
  assert.equal(await practice(owner, 'complete'), 200);
  assert.equal(saved.status, 'Completed');
  assert.equal(saved.history.length, 6);
  assert.equal(String(saved.history[5].actor), owner);
  assert.equal(saved.approvalSignatures, undefined);
  assert.equal(row.status, 'Action open');
  saved = new Sample({ ...sampleEvaluations()[3], __v: 0 }).toObject();
  assert.equal(await practice(manager, 'assign', { owner }), 200);
  assert.equal(await practice(owner, 'complete'), 200);

  const TestAccount = require('../models/OppeTestAccount');
  const roster = [manager, reviewer, approver, owner];
  t.mock.method(TestAccount, 'exists', filter => roster.includes(filter._id));
  t.mock.method(TestAccount, 'find', () => query(roster.map(_id => ({ _id, label: 'Test' }))));
  async function viewAs(actor, testAs) {
    const token = jwt.sign({ id: actor }, process.env.JWT_SECRET || 'default_secret');
    return fetch('http://127.0.0.1:' + server.address().port + '/api/oppe?testAs=' + testAs,
      { headers: { authorization: 'Bearer ' + token } });
  }
  assert.equal((await viewAs(manager, reviewer)).status, 403);
  assert.equal((await viewAs(admin, other)).status, 403);
  const view = await (await viewAs(admin, reviewer)).json();
  assert.equal(view.actor, reviewer);
  assert.equal(view.canCreate, false);
  assert.deepEqual(view.rows, []);
  assert.deepEqual(view.indicators, []);
  assert.equal(view.testers.length, 4);
  assert.deepEqual(sampleFilter.$or, [{ reviewer }, { approver: reviewer }, { owner: reviewer }]);
  assert.equal(await request(admin, { ...body, testAs: manager }), 400);
  assert.equal(await step(admin, 'review', { testAs: reviewer }), 403);
  saved = new Sample({ ...sampleEvaluations()[0], __v: 0 }).toObject();
  assert.equal(await practice(manager, 'submit', { ...accounts, testAs: manager }), 403);
  assert.equal(await practice(admin, 'submit', { ...accounts, testAs: reviewer }), 403);
  assert.equal(await practice(admin, 'submit', { ...accounts, testAs: manager, reviewer: other }), 403);
  assert.equal(await practice(admin, 'submit', { ...accounts, testAs: manager }), 200);
  assert.equal(await practice(admin, 'review', { testAs: owner }), 403);
  denied = ['user:oppe:review'];
  assert.equal(await practice(admin, 'review', { testAs: reviewer }), 403);
  denied = [];
  assert.equal(await practice(admin, 'review', { testAs: reviewer }), 200);
  assert.equal(await practice(admin, 'return', { testAs: approver }), 200);
  assert.equal(await practice(admin, 'review', { testAs: reviewer }), 200);
  assert.equal(await practice(admin, 'approve', { testAs: approver, action: 'Check', owner, due: '2027-02-20' }), 200);
  assert.equal(await practice(admin, 'complete', { testAs: owner }), 200);
  assert.equal(saved.status, 'Completed');
  assert.equal(saved.approvalSignatures, undefined);
  assert.ok(saved.history.every(event => String(event.actor) === admin));
  assert.deepEqual(saved.history.map(event => String(event.simulatedAs)), [manager, reviewer, approver, reviewer, approver, owner]);
});
