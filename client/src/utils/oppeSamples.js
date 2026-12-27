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

export function advanceSample(row, step, note, follow = false) {
  if (row.status === 'KPI data entry' && step === 'submit') {
    return { ...row, status: 'HOD review', results: [{ ...row.results[0], value: row.count * 5 }] };
  }
  if (row.status === 'HOD review' && step === 'review') {
    return { ...row, status: 'Pending approval', review: note };
  }
  if (row.status === 'Pending approval') {
    if (step === 'return') return { ...row, status: 'HOD review', review: null,
      returns: [...row.returns, { _id: row.returns.length, review: row.review, reason: note }] };
    if (step === 'approve') return { ...row, decision: note, status: follow ? 'Action open' : 'Approved',
      ...(follow && { action: row.plan, owner: person('Sample audit lead'), due: '2026-05-15' }) };
  }
  if (row.status === 'Action open' && step === 'complete') return { ...row, status: 'Completed', completion: note };
  return row;
}

export function sampleEvaluations() {
  return cases.map(([letter, department, name, count, stage]) => {
    const gap = count < 19;
    let row = {
      _id: letter, department, count, status: 'KPI data entry', period: '2026-Q1',
      clinician: person('Sample clinician ' + letter), createdBy: person('Sample Quality Manager'),
      reviewer: person(department + ' chair'), approver: person('Sample committee representative'),
      scope: 'Training clinic · ' + department + ' · ' + name,
      evidence: 'Peer audit of 20 records. ' + count + ' met the criterion. Previous quarter yielded 19 of 20.',
      results: [{ name, code: 'SAMPLE-' + letter, unit: '%', target: 95, value: null }],
      returns: [],
      assessment: gap ? 'Below the illustrative 95% target. Review the missed items and repeat the audit.' :
        'The sample meets the target. Continue routine monitoring.',
      plan: 'Review the checklist with the team and repeat the audit of 20 records for ' + name.toLowerCase() + '.',
    };
    if (stage === row.status) return row;
    row = advanceSample(row, 'submit');
    if (stage === row.status) return row;
    row = advanceSample(row, 'review', row.assessment);
    if (stage === row.status) return row;
    if (stage === 'Returned') return advanceSample(row, 'return', 'Explain the two missed items and specify a recheck date.');
    row = advanceSample(row, 'approve', gap ? 'Follow-up agreed. Recheck the next 20 records.' : 'Continue the usual review cycle.', gap);
    return stage === 'Completed' ? advanceSample(row, 'complete', '12 May 2026 · Checklist updated. Repeat audit found 20 of 20 complete (100%).') : row;
  });
}
