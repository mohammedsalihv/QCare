import { AlertTriangle, ClipboardCheck, MessageSquare, RotateCcw, ListChecks, CheckCircle2 } from 'lucide-react';
import { createElement } from 'react';
import './OppeFindings.css';

const tones = {
  'HOD review': 'blue', 'Pending approval': 'purple', 'Awaiting approval': 'purple',
  'Returned to HOD': 'red', Rejected: 'red', 'Action open': 'amber',
  Approved: 'green', Completed: 'green', Closed: 'green'
};

export function ReviewStatus({ value }) {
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

function Measure({ result, sample }) {
  const { value, target, unit, name, code } = result;
  const compared = Number.isFinite(value) && Number.isFinite(target);
  const direction = sample ? 'higher' : result.targetDirection;
  const lower = direction === 'lower';
  const strict = result.targetStrict;
  const operator = lower ? (strict ? '<' : '≤') : (strict ? '>' : '≥');
  const difference = lower ? target - value : value - target;
  const met = strict ? difference > 0 : difference >= 0;
  const missed = value === target ? 'Target not met' : lower ? 'Above target' : 'Below target';
  const format = n => n + (unit === '%' ? '%' : unit ? ' ' + unit : '');
  return <div className="sf-measure" data-tone={!compared || !direction ? 'slate' : met ? 'green' : 'amber'}>
    <div><small>{code}</small><strong>{name}</strong></div>
    <div><small>Actual</small><b>{value == null ? 'Pending' : format(value)}</b></div>
    <div><small>Target</small><strong>{target == null ? '—' : (direction ? operator + ' ' : '') + format(target)}</strong></div>
    {compared && <span className="sf-status">{!direction ? 'Rule not recorded' : met ? 'Target met' : missed}</span>}
  </div>;
}

export default function OppeFindings({ row, renewal = false, sample = false }) {
  return <div className="sf-report">
    {!renewal && <div className="sf-people">
      <div><small>Submitted by</small>{row.createdBy ? person(row.createdBy) : sample ? 'Training scenario' : 'Not recorded'}</div>
      <div><small>Head of department</small>{person(row.reviewer)}</div>
      <div><small>Approver</small>{person(row.approver)}</div>
    </div>}
    {row.insufficientData && <Note label="Insufficient case volume" icon={AlertTriangle} tone="amber">
      {renewal ? 'Insufficient data for this evaluation.' : 'Follow-up required at approval.'}
    </Note>}
    {row.results?.map((result, index) => <Measure key={result.code || index} result={result} sample={sample} />)}
    {!renewal && <div className="sf-context">
      <div><small>Scope</small>{row.scope}</div>
      <div><small>Evidence and peer feedback</small>{row.evidence}</div>
    </div>}
    {!renewal && row.returns?.map(item => <div key={item._id}>
      <Note label="Previous assessment" icon={MessageSquare} tone="slate">{item.review}</Note>
      <Note label="Returned for review" icon={RotateCcw} tone="red">{item.reason}</Note>
    </div>)}
    {(row.review || renewal) && <Note label="HOD review" icon={MessageSquare} tone="blue" meta={[renewal && person(row.reviewer), date(row.reviewedAt)].filter(Boolean).join(' · ')}>{row.review || 'No notes recorded'}</Note>}
    {(row.decision || renewal) && <Note label="Approval decision" icon={ClipboardCheck} tone="purple" meta={[renewal && person(row.approver), date(row.approvedAt)].filter(Boolean).join(' · ')}>{row.decision || 'No notes recorded'}</Note>}
    {row.action && <Note label="Follow-up" icon={ListChecks} tone={row.completion ? 'slate' : 'amber'}
      meta={[row.owner ? person(row.owner) : sample && row.completion ? 'Sample audit lead' : 'Unassigned owner', row.due && 'Due ' + date(row.due)].filter(Boolean).join(' · ')}>{row.action}</Note>}
    {row.completion && <Note label="Completed" icon={CheckCircle2} tone="green" meta={date(row.completedAt)}>{row.completion}</Note>}
  </div>;
}
