import { ClipboardCheck, MessageSquare, RotateCcw, ListChecks, CheckCircle2 } from 'lucide-react';
import { createElement } from 'react';
import './SampleFindings.css';

const tones = {
  'HOD review': 'blue', 'Pending approval': 'purple', 'Awaiting approval': 'purple',
  'Returned to HOD': 'red', Rejected: 'red', 'Action open': 'amber',
  Approved: 'green', Completed: 'green', Closed: 'green'
};

export function SampleStatus({ value }) {
  return <span className="sf-status" data-tone={tones[value] || 'slate'}>{value}</span>;
}

const date = value => value && new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', dateStyle: 'medium' });
const person = user => user ? [user.employeeName, user.employeeId].filter(Boolean).join(' · ') : 'Unassigned';

function Note({ icon: Icon, label, tone, meta, children }) {
  return <div className="sf-note" data-tone={tone}>
    <div>{createElement(Icon, { size: 16, 'aria-hidden': true })}<strong>{label}</strong>{meta && <small>{meta}</small>}</div>
    <div>{children}</div>
  </div>;
}

function Measure({ result }) {
  const { value, target, unit, name, code } = result;
  const compared = Number.isFinite(value) && Number.isFinite(target);
  const below = compared && value < target;
  const format = n => n + (unit === '%' ? '%' : unit ? ' ' + unit : '');
  return <div className="sf-measure" data-tone={!compared ? 'slate' : below ? 'amber' : 'green'}>
    <div><small>{code}</small><strong>{name}</strong></div>
    <div><small>Actual</small><b>{value == null ? 'Pending' : format(value)}</b></div>
    <div><small>Target</small><strong>{target == null ? '—' : format(target)}</strong></div>
    {compared && <span className="sf-status">{below ? 'Below target' : 'Target met'}</span>}
  </div>;
}

export default function SampleFindings({ row, renewal = false }) {
  return <div className="sf-report">
    {!renewal && <div className="sf-people">
      <div><small>Submitted by</small>{row.createdBy ? person(row.createdBy) : 'Training scenario'}</div>
      <div><small>Head of department</small>{person(row.reviewer)}</div>
      <div><small>Approver</small>{person(row.approver)}</div>
    </div>}
    {row.results.map(result => <Measure key={result.code} result={result} />)}
    {!renewal && <div className="sf-context">
      <div><small>Scope</small>{row.scope}</div>
      <div><small>Evidence and peer feedback</small>{row.evidence}</div>
    </div>}
    {row.returns?.map(item => <div key={item._id}>
      <Note label="Previous assessment" icon={MessageSquare} tone="slate">{item.review}</Note>
      <Note label="Returned for review" icon={RotateCcw} tone="red">{item.reason}</Note>
    </div>)}
    {row.review && <Note label="HOD review" icon={MessageSquare} tone="blue" meta={[renewal && person(row.reviewer), date(row.reviewedAt)].filter(Boolean).join(' · ')}>{row.review}</Note>}
    {row.decision && <Note label="Approval decision" icon={ClipboardCheck} tone="purple" meta={[renewal && person(row.approver), date(row.approvedAt)].filter(Boolean).join(' · ')}>{row.decision}</Note>}
    {row.action && <Note label="Follow-up" icon={ListChecks} tone={row.completion ? 'slate' : 'amber'}
      meta={[row.owner ? person(row.owner) : row.completion ? 'Sample audit lead' : 'Unassigned owner', row.due && 'Due ' + date(row.due)].filter(Boolean).join(' · ')}>{row.action}</Note>}
    {row.completion && <Note label="Completed" icon={CheckCircle2} tone="green" meta={date(row.completedAt)}>{row.completion}</Note>}
  </div>;
}
