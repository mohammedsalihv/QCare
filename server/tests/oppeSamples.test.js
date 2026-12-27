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
