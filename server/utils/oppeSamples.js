const person = employeeName => ({ employeeName });
const cases = [
  ['A', 'Family medicine', 'Complete consultation notes', 18, 'KPI data entry'],
  ['B', 'Dentistry', 'Documented consent', 19, 'HOD review'],
  ['C', 'Paediatrics', 'Complete discharge summaries', 17, 'Pending approval'],
  ['D', 'Ophthalmology', 'Documented follow-up plans', 16, 'Action open'],
  ['E', 'Dermatology', 'Complete procedure notes', 18, 'Completed'],
  ['F', 'Radiology', 'Reports signed on time', 20, 'Approved'],
  ['G', 'Orthopaedics', 'Complete operative notes', 18, 'Returned'],
];

function sampleEvaluations() {
  return cases.map(([letter, department, name, count, stage]) => {
    const gap = count < 19;
    const review = gap ? 'Below the illustrative 95% target. Review the missed items and repeat the audit.'
      : 'The sample meets the target. Continue routine monitoring.';
    const row = {
      code: 'SAMPLE-' + letter, department, count, period: '2026-Q1',
      status: stage === 'Returned' ? 'HOD review' : stage,
      clinician: person('Sample clinician ' + letter),
      scope: 'Training clinic · ' + department + ' · ' + name,
      evidence: 'Peer audit of 20 records. ' + count + ' met the criterion. Previous quarter yielded 19 of 20.',
      results: [{ name, code: 'SAMPLE-' + letter, unit: '%', target: 95, value: stage === 'KPI data entry' ? null : count * 5 }],
      returns: [], history: []
    };
    if (stage === 'Returned') row.returns.push({ review, reason: 'Explain the two missed items and specify a recheck date.' });
    if (['KPI data entry', 'HOD review'].includes(row.status)) return row;
    row.review = review;
    if (stage === 'Pending approval') return row;
    row.decision = gap ? 'Follow-up agreed. Recheck the next 20 records.' : 'Continue the usual review cycle.';
    if (stage === 'Approved') return row;
    row.action = 'Review the checklist with the team and repeat the audit of 20 records for ' + name.toLowerCase() + '.';
    row.due = '2026-05-15';
    if (stage === 'Completed') row.completion = '12 May 2026 · Checklist updated. Repeat audit found 20 of 20 complete (100%).';
    return row;
  });
}
module.exports = { sampleEvaluations };
