export const stages = ['All evaluations', 'KPI data entry', 'HOD review', 'Returned to HOD', 'Pending approval', 'Action open', 'Closed'];

export const statusLabel = row => row.status === 'HOD review' && row.returns?.length
  ? 'Returned to HOD' : row.status;

export const stageFor = row => ['Approved', 'Completed'].includes(row.status) ? 'Closed' : statusLabel(row);

export function register(live, samples, query, stage) {
  const needle = query.trim().toLowerCase();
  const rows = [...live, ...samples].filter(row => !needle || [
    row.clinician?.employeeName, row.clinician?.employeeId, row.department, row.period,
    ...row.results.map(kpi => kpi.code + ' ' + kpi.name)
  ].join(' ').toLowerCase().includes(needle));
  const counts = Object.fromEntries(stages.map(key => [key, 0]));
  counts[stages[0]] = rows.length;
  for (const row of rows) counts[stageFor(row)]++;
  return { counts, visible: stage === stages[0] ? rows : rows.filter(row => stageFor(row) === stage) };
}
