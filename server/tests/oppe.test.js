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
  t.mock.method(User, 'findById', id => ({ select: async () => ({ _id: id, role: id === manager ? 'QualityManager' : 'user' }) }));
  t.mock.method(User, 'find', filter => {
    assert.equal(filter.isActive.$ne, false);
    return query(filter._id.$in.map(_id => ({ _id, department: 'Test' })));
  });
  t.mock.method(User, 'exists', filter => filter._id === owner);
  t.mock.method(Indicator, 'find', () => query([{ _id: indicator, indicatorCode: 'K', indicatorName: 'Measure', target: 90 }]));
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
  const app = express();
  app.use(express.json(), router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  async function request(id, data, method = 'POST') {
    const token = jwt.sign({ id }, process.env.JWT_SECRET || 'default_secret');
    const url = 'http://127.0.0.1:' + server.address().port + '/' + (method === 'PATCH' ? row.id : '');
    const res = await fetch(url, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(data) });
    await res.text();
    return res.status;
  }
  assert.equal(await request(other, undefined, 'GET'), 200);
  assert.deepEqual(visibility.$or, [{ reviewer: other }, { approver: other }, { owner: other }]);
  const body = { clinician, reviewer, approver, period: '2026-Q3', results: [{ indicator, value: 0, target: 42 }], status: 'Approved' };
  assert.equal(await request(other, body), 403);
  assert.equal(await request(manager, { ...body, reviewer: clinician }), 400);
  assert.equal(await request(manager, { ...body, approver: manager }), 400);
  assert.equal(await request(manager, { ...body, results: [] }), 400);
  assert.equal(await request(manager, body), 201);
  assert.equal(row.results[0].target, 90);
  assert.equal(row.status, 'HOD review');
  assert.equal(await request(manager, body), 409);
  const step = (actor, command, extra) => request(actor, { command, note: 'Recorded', ...extra }, 'PATCH');
  assert.equal(await step(approver, 'approve'), 409);
  assert.equal(await step(other, 'review'), 403);
  assert.equal(await step(reviewer, 'review'), 200);
  assert.equal(await step(reviewer, 'review'), 409);
  assert.equal(await step(approver, 'approve', { action: 'Check' }), 400);
  assert.equal(await step(approver, 'approve', { action: 'Check', owner, due: '2027-02-30' }), 400);
  assert.equal(await step(approver, 'approve', { action: 'Check', owner, due: '2027-02-20' }), 200);
  assert.equal(await step(other, 'complete'), 403);
  assert.equal(await step(owner, 'complete'), 200);
  assert.equal(row.status, 'Completed');
});
