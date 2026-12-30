import { ReviewStatus } from './OppeFindings';

const states = { 'pending-approval': 'Awaiting approval', approved: 'Approved', rejected: 'Rejected' };
const levels = { independent: 'Independent', 'direct-supervision': 'Direct supervision', 'indirect-supervision': 'Indirect supervision' };

export function PrivilegeHeading({ row }) {
  return <div className="sf-head">
    <strong>{row.staffId?.employeeName || 'Clinician not recorded'}</strong>
    <ReviewStatus value={states[row.status] || row.status || 'Unknown'} />
  </div>;
}

export default function PrivilegeSummary({ row }) {
  return <>
    <p><strong>Reason:</strong> {row.reason || 'Not recorded in this older application'}</p>
    <div className="sf-context">
      <div><small>Requested dates</small>{row.requestedStartDate?.slice(0, 10) || 'Not recorded'} to {row.expiryDate?.slice(0, 10) || 'Not recorded'}</div>
      <div><small>Assigned approver</small>{row.assignedApprover?.employeeName || 'Not assigned'}</div>
      <div><small>Requested scope</small>
        {row.procedures?.map((procedure, index) => <div key={index}>{procedure.name} · {levels[procedure.level] || procedure.level}</div>)}
      </div>
    </div>
  </>;
}
