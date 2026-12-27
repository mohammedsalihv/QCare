const { test } = require('node:test');
const assert = require('node:assert/strict');

const { sampleEvaluations } = require('../utils/oppeSamples');
const Sample = require('../models/OppeSample');

test('seven training records validate without real patient, KPI or staff references', async () => {
  const rows = sampleEvaluations();
  assert.equal(new Set(rows.map(row => row.code)).size, 7);
  for (const fields of rows) {
    const row = new Sample(fields);
    await row.validate();
    assert.equal(row.reviewer, undefined);
    assert.equal(row.approver, undefined);
    assert.equal(row.owner, undefined);
    assert.equal(row.results[0].indicator, undefined);
  }
});

test('OPPE register merges samples, filters and recounts each workflow stage', async () => {
  const { register, stages } = await import('../../client/src/utils/oppeRegister.js');

  const samples = sampleEvaluations();
  const live = [{ clinician: { employeeName: 'Staff' }, status: 'Pending approval', results: [] }];
  const list = (stage = stages[0], query = '') => register(live, samples, query, stage);
  assert.deepEqual(Object.values(list().counts), [8, 1, 1, 1, 2, 1, 2]);
  for (const stage of stages) assert.equal(list(stage).visible.length, list().counts[stage]);
  assert.deepEqual(list('Pending approval', 'paediatrics').visible, [samples[2]]);
  assert.equal(list('Closed', 'sample-e').counts.Closed, 1);
  assert.deepEqual(register(live, [], '', stages[0]).visible, live);
  samples[0].status = 'HOD review';
  assert.equal(list().counts['KPI data entry'], 0);
  assert.equal(list().counts['HOD review'], 2);
  samples[3].status = 'Completed';
  assert.equal(list().counts.Closed, 3);
  assert.equal(list().counts['Action open'], 0);
});
