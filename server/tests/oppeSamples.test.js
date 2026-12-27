const { test } = require('node:test');
const assert = require('node:assert/strict');

test('OPPE practice covers both closure paths, returns and isolated resets', async () => {
  const { advanceSample, sampleEvaluations } = await import('../../client/src/utils/oppeSamples.js');
  const rows = sampleEvaluations();
  assert.deepEqual(rows.map(row => row.status), ['KPI data entry','HOD review','Pending approval','Action open','Completed','Approved','HOD review']);
  assert.equal(rows[6].returns.length, 1);
  assert.equal(advanceSample(rows[0], 'approve'), rows[0]);
  const submitted = advanceSample(rows[0], 'submit');
  assert.equal(submitted.results[0].value, 90);
  const assessed = advanceSample(submitted, 'review', 'Review');
  const returned = advanceSample(assessed, 'return', 'Clarify');
  assert.equal(returned.returns[0].reason, 'Clarify');
  const revised = advanceSample(returned, 'review', 'Revised');
  assert.equal(advanceSample(revised, 'approve', 'OK').status, 'Approved');
  const action = advanceSample(revised, 'approve', 'Recheck', true);
  assert.ok(action.owner && action.due);
  const done = advanceSample(action, 'complete', 'Checked');
  assert.equal(done.status, 'Completed');
  assert.equal(done.completion, 'Checked');
  assert.equal(done.review, 'Revised');
  assert.deepEqual(rows, sampleEvaluations());
});

test('OPPE register merges samples, filters and recounts each workflow stage', async () => {
  const { register, stages } = await import('../../client/src/utils/oppeRegister.js');
  const { sampleEvaluations, advanceSample } = await import('../../client/src/utils/oppeSamples.js');
  const samples = sampleEvaluations();
  const live = [{ clinician: { employeeName: 'Staff' }, status: 'Pending approval', results: [] }];
  const list = (stage = stages[0], query = '') => register(live, samples, query, stage);
  assert.deepEqual(Object.values(list().counts), [8, 1, 1, 1, 2, 1, 2]);
  for (const stage of stages) assert.equal(list(stage).visible.length, list().counts[stage]);
  assert.deepEqual(list('Pending approval', 'paediatrics').visible, [samples[2]]);
  assert.equal(list('Closed', 'sample-e').counts.Closed, 1);
  assert.deepEqual(register(live, [], '', stages[0]).visible, live);
  samples[0] = advanceSample(samples[0], 'submit');
  assert.equal(list().counts['KPI data entry'], 0);
  assert.equal(list().counts['HOD review'], 2);
  samples[3] = advanceSample(samples[3], 'complete', 'Checked');
  assert.equal(list().counts.Closed, 3);
  assert.equal(list().counts['Action open'], 0);
});
