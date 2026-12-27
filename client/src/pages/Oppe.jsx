import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { ClipboardCheck, Plus, RefreshCw } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { StatusBadge } from '../components/Indicators';
import Select from '../components/Select';
import UserSelect from '../components/UserSelect';
import { getAuthConfig } from '../utils/authConfig';
import ApprovalSignatures, { ApprovalSignaturePreview } from '../components/ApprovalSignatures';
import { useActionAllowed } from '../hooks/useModuleVisibility';
import { advanceSample, sampleEvaluations } from '../utils/oppeSamples';
import './Oppe.css';

const api = '/api/oppe';
const staff = user => user ? [user.employeeName, user.employeeId].filter(Boolean).join(' · ') : 'Unavailable staff record';
const stages = ['All evaluations', 'HOD review', 'Pending approval', 'Action open', 'Closed'];
const match = (row, stage) => stage === stages[0] || (stage === 'Closed'
  ? ['Approved', 'Completed'].includes(row.status) : row.status === stage);

function Guide() {
  return <details className="op-guide">
    <summary><strong>How and when to use OPPE</strong><span>Review guide</span></summary>
    <p>Use OPPE to track a clinician’s performance against granted privileges, spot trends and inform renewal or changes. Review at least annually in Abu Dhabi, or more frequently under your committee’s policy. Use focused evaluation (FPPE) for temporary privileges or specific concerns.</p>
    <div className="op-grid">
      <div><h3>1 · Prepare evidence</h3><p>Quality selects a clinician, facility, scope and period. Use approved specialty KPIs with their units and targets. For example, record 18 complete charts out of 20 as 90%.</p></div>
      <div><h3>2 · Review practice</h3><p>The clinical service chair or designated HOD compares prior periods, clinical audits, outcomes and peer feedback. Explain low volumes or missing evidence. Never record missing data as zero.</p></div>
      <div><h3>3 · Record the decision</h3><p>The assigned committee representative reviews the recommendation, returns it for clarification or records approval. Privilege changes require a separate committee decision.</p></div>
      <div><h3>4 · Follow up</h3><p>Assign a corrective action and due date when needed. The owner records completion evidence. Check effectiveness at the next review. Escalate urgent concerns immediately.</p></div>
    </div>
    <a href="https://www.doh.gov.ae/-/media/Feature/Resources/Standards/2025/2072025--Standard-for-Clinical-Privileging-of-Healthcare-Workforce-and-Clinical-Services-for-Publica.ashx" target="_blank" rel="noreferrer">Abu Dhabi DoH · Clinical Privileging Standard, July 2025 · §4.1.8 and Appendix 4 ↗</a>
  </details>;
}

function Person({ label, value, change }) {
  return <label>{label}<UserSelect aria-label={label} required value={value || ''} onChange={e => change(e.target.value)} /></label>;
}

function Entry({ indicators, save, busy, cancel }) {
  const now = new Date();
  const [fields, set] = useState({ year: now.getFullYear(), quarter: 'Q' + (1 + Math.floor(now.getMonth() / 3)) });
  const [results, update] = useState([{ indicator: '', value: '' }]);
  const [insufficientData, setInsufficient] = useState(false);
  const field = key => value => set(prev => ({ ...prev, [key]: value }));
  const edit = (index, key, value) => update(results.map((r, i) => i === index ? { ...r, [key]: value } : r));
  const submit = e => {
    e.preventDefault();
    const { clinician, reviewer, approver, year, quarter } = fields;
    const form = new FormData(e.currentTarget);
    save({ clinician, reviewer, approver, period: year + '-' + quarter,
      scope: form.get('scope'), evidence: form.get('evidence'),
      insufficientData, results: insufficientData ? [] : results.map(r => ({ ...r, value: r.value === '' ? null : Number(r.value) })) });
  };
  return <form className="op-card" onSubmit={submit}>
    <div className="op-line"><h2>New evaluation</h2><button type="button" disabled={busy} onClick={cancel}>Cancel</button></div>
    <p>Choose different staff for each role. The submitter cannot approve. Do not include patient details.</p>
    <fieldset disabled={busy}>
      <div className="op-grid">
        <Person label="Clinician" value={fields.clinician} change={field('clinician')} />
        <Person label="Head of department" value={fields.reviewer} change={field('reviewer')} />
        <Person label="Approver" value={fields.approver} change={field('approver')} />
        <label>Year<input required type="number" min="2000" max="2099" value={fields.year} onChange={e => field('year')(e.target.value)} /></label>
        <label>Review period<Select required value={fields.quarter} onChange={e => field('quarter')(e.target.value)}>
          <option value="Annual">Annual</option>
          <option value="H1">January – June</option><option value="H2">July – December</option>
          {['Q1','Q2','Q3','Q4'].map(q => <option key={q}>{q}</option>)}
        </Select></label>
      </div>
      <label>Facility and privileges under review<input name="scope" maxLength={2000} required placeholder="Branch, specialty and procedures reviewed" /></label>
      <label>Evidence and peer feedback<textarea name="evidence" required maxLength={2000} placeholder="Summarize de-identified findings, source, sample size, previous results and any limitations." /></label>
      <div className="op-line"><h3>KPI data entry</h3><Link to="/dashboard/kpi">Manage KPI definitions</Link></div>
      <label className="op-check"><input type="checkbox" checked={insufficientData} onChange={e => setInsufficient(e.target.checked)} /> Insufficient case volume for a reliable KPI</label>
      {insufficientData ? <p>Explain the limits in the evidence above. Approval will require a follow-up action.</p>
        : !indicators.length && <p>No indicators available. Create a KPI definition first.</p>}
      {!insufficientData && results.map((r, i) => {
        const def = indicators.find(d => d._id === r.indicator);
        return <div className="op-grid op-result" key={i}>
          <label>Indicator {i+1}<Select required value={r.indicator} onChange={e => edit(i, 'indicator', e.target.value)}>
            <option value="">Select a KPI</option>
            {indicators.map(d => <option key={d._id} value={d._id}>{d.indicatorCode} · {d.indicatorName} ({d.reportingYear} {d.reportingPeriod})</option>)}
          </Select></label>
          <label>Actual {def?.unit}<input type="number" step="any" required value={r.value} onChange={e => edit(i, 'value', e.target.value)}/></label>
          <span>Target {def?.target ?? '—'} {def?.unit}</span>
          {results.length > 1 && <button type="button" onClick={() => update(results.filter((_, n) => n !== i))}>Remove</button>}
        </div>;
      })}
      <div className="op-line">
        {!insufficientData && <button type="button" disabled={results.length >= 50} onClick={() => update([...results, { indicator: '', value: '' }])}>+ Add KPI</button>}
        <button className="op-primary" disabled={!insufficientData && !indicators.length}>Submit for HOD review</button>
      </div>
    </fieldset>
  </form>;
}

function WorkflowForm({ row, actor, save, busy }) {
  const [follow, toggle] = useState(false);
  const [owner, assign] = useState('');
  const review = useActionAllowed('oppe', 'review');
  const complete = useActionAllowed('oppe', 'complete');
  const approve = useActionAllowed('oppe', 'approve');
  const sendBack = useActionAllowed('oppe', 'return');
  const command = review && row.status === 'HOD review' && row.reviewer?._id === actor ? 'review'
    : approve && row.status === 'Pending approval' && row.approver?._id === actor ? 'approve'
    : complete && row.status === 'Action open' && row.owner?._id === actor ? 'complete' : '';
  const submit = e => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const step = e.nativeEvent.submitter?.value === 'return' ? 'return' : command;
    save({ command: step, note: values.note, ...(follow && step === 'approve' ? { owner, action: values.action, due: values.due } : {}) }, row._id);
  };
  return command && <form onSubmit={submit}><fieldset disabled={busy}>
      <label>{{ review: 'HOD assessment and recommendations', approve: 'Approval comments', complete: 'Completion evidence' }[command]}
        <textarea name="note" maxLength={2000} required placeholder="Do not enter patient details." /></label>
      {command === 'approve' && <label className="op-check"><input type="checkbox" checked={follow} onChange={e => toggle(e.target.checked)} /> Assign a follow-up action</label>}
      {follow && <div className="op-grid">
        <label>Action<input name="action" required maxLength={2000} /></label>
        <Person label="Action owner" value={owner} change={assign} />
        <label>Due date<input name="due" required type="date" /></label>
      </div>}
      {command === 'approve' && <ApprovalSignaturePreview />}
      <div className="op-line">
        <button className="op-primary" disabled={command === 'approve' && row.insufficientData && !follow}>{{ review: 'Submit for approval', approve: 'Approve evaluation', complete: 'Complete action' }[command]}</button>
        {command === 'approve' && sendBack && !follow && <button value="return">Return to HOD with comments</button>}
      </div>
    </fieldset></form>;
}

function Details({ row, children }) {
  return <div className="op-detail">
    <p>Submitted by {staff(row.createdBy)} · HOD {staff(row.reviewer)} · Approver {staff(row.approver)}</p>
    <p><strong>Scope</strong> · {row.scope}</p>
    <p><strong>Evidence and peer feedback</strong> · {row.evidence}</p>
    {row.insufficientData ? <p><strong>Insufficient case volume</strong> · Follow-up required at approval.</p> : <table>
      <tbody>{row.results.map(r => <tr key={r.code}><td>{r.code} · {r.name}</td><td>{r.value ?? 'Pending'} {r.unit}</td><td>{r.target ?? '—'} {r.unit}</td></tr>)}</tbody>
    </table>}
    {row.returns?.map(item => <div key={item._id}><p>Previous assessment · {item.review}</p>
      <p><strong>Returned for review</strong> · {item.reason}</p></div>)}
    {row.review && <p><strong>HOD review</strong> · {row.review}</p>}
    {!!row.approvalSignatures?.length && <ApprovalSignatures entries={row.approvalSignatures} />}
    {row.decision && <p><strong>Approval</strong> · {row.decision}</p>}
    {row.action && <p><strong>Action for {staff(row.owner)} · Due {row.due}</strong><br/>{row.action}</p>}
    {row.completion && <p><strong>Completion</strong> · {row.completion}</p>}
    {children}
  </div>;
}

function SampleStep({ row, update }) {
  const [follow, toggle] = useState(row.count < 19);
  const step = {
    'KPI data entry': ['Quality Manager · Enter the percentage', 'submit', 'Submit for HOD review'],
    'HOD review': ['Department head · Assess the result', 'review', 'Submit for approval', row.assessment],
    'Pending approval': ['Committee representative · Record the decision', 'approve', 'Approve sample', 'Assessment reviewed.'],
    'Action open': ['Action owner · Record completion evidence', 'complete', 'Complete action', 'Checklist reviewed. All 20 records in the repeat audit met the criterion.'],
  }[row.status];
  if (!step) return <p role="status">Closed · {row.completion ? 'The owner recorded completion evidence.' : 'Approved without a follow-up action.'}</p>;
  const [title, command, label, suggestion] = step;
  const submit = e => {
    e.preventDefault();
    const note = new FormData(e.currentTarget).get('note')?.trim();
    if (command !== 'submit' && !note) return;
    const action = e.nativeEvent.submitter?.value === 'return' ? 'return' : command;
    update(advanceSample(row, action, note, follow));
  };
  return <form className="op-practice" onSubmit={submit}>
    <h3>{title}</h3>
    {command === 'submit' ? <label>Actual % · {row.count} ÷ 20 × 100
      <input required type="number" min={row.count * 5} max={row.count * 5} placeholder="Use the audited sample above" />
    </label> : <label>{command === 'approve' ? 'Decision or reason for return' : 'Example notes'}
      <textarea name="note" required maxLength={2000} defaultValue={suggestion} /></label>}
    {command === 'approve' && <>
      <label className="op-check"><input type="checkbox" checked={follow} onChange={e => toggle(e.target.checked)} /> Assign a follow-up action</label>
      {follow && <p>{row.plan} Sample audit lead · Due 15 May 2026</p>}
    </>}
    <div className="op-line"><button className="op-primary">{label}</button>
      {command === 'approve' && <button value="return">Return to HOD</button>}</div>
  </form>;
}

function Samples() {
  const [rows, setRows] = useState(sampleEvaluations);
  const [reset, restart] = useState(0);
  return <details className="op-card op-samples">
    <summary><strong>Sample evaluations · {rows.length}</strong><span>Practice the full workflow</span></summary>
    <div className="op-line"><p>Start with A or open any stage. All names and targets are fictional. Changes stay here until you reset or leave the page. No signatures or notifications are sent. Use fictional notes only.</p>
      <button onClick={() => { setRows(sampleEvaluations()); restart(n => n + 1); }}>Reset samples</button></div>
    {rows.map(row => <details key={reset + row._id}>
      <summary><strong>{staff(row.clinician)}</strong><span>{row.department}</span><span>{row.period}</span>
        <StatusBadge value={row.status === 'HOD review' && row.returns.length ? 'Returned to HOD' : row.status} /></summary>
      <Details row={row} />
      <SampleStep key={row.status} row={row} update={next => setRows(current => current.map(item => item._id === next._id ? next : item))} />
    </details>)}
  </details>;
}

export default function Oppe() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, create] = useState(false);
  const [query, search] = useState('');
  const [stage, filter] = useState(stages[0]);
  const [notice, show] = useState('');
  const [revision, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(api, { ...getAuthConfig(), signal: controller.signal }).then(res => setData(res.data))
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load evaluations.'); });
    return () => controller.abort();
  }, [revision]);
  const refresh = () => { setError(''); setData(null); reload(n => n + 1); };
  async function save(payload, id) {
    setBusy(true); setError(''); show('');
    try {
      if (id) await axios.patch(api + '/' + id, payload, getAuthConfig());
      else await axios.post(api, payload, getAuthConfig());
      create(false); filter(stages[0]); search(''); show('Evaluation saved.'); refresh();
    } catch (err) { setError(err.response?.data?.message || 'Unable to save this evaluation.'); }
    finally { setBusy(false); }
  }
  const rows = (data?.rows || []).filter(r => [staff(r.clinician), r.department, r.period, ...r.results.map(k => k.code + ' ' + k.name)]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const visible = rows.filter(r => match(r, stage));
  return <DashboardLayout><section className="oppe">
    <header className="op-line">
      <div><strong>OPPE</strong><h1>Ongoing Professional Practice Evaluation</h1>
        <p>Clinician performance, department reviews and follow-up actions</p></div>
      {!creating && <div className="op-tools">
        <button disabled={busy} onClick={() => { show(''); refresh(); }} aria-label="Refresh evaluations"><RefreshCw size={17}/></button>
        {data?.canCreate && <button className="op-primary" onClick={() => { create(true); setError(''); show(''); }}><Plus size={17}/> New evaluation</button>}
      </div>}
    </header>
    <Guide />
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!data && !error && <p>Loading evaluations…</p>}
    {data && (creating ? <Entry indicators={data.indicators} save={save} busy={busy} cancel={() => { create(false); setError(''); }} /> : <>
      <Samples />
      <div className="op-stages">{stages.map(s => <button key={s} aria-pressed={stage === s} onClick={() => filter(s)}>
        {s}<strong>{rows.filter(r => match(r,s)).length}</strong></button>)}</div>
      <div className="op-card">
        <div className="op-line"><h2><ClipboardCheck size={20}/> {stage}</h2>
          <input type="search" aria-label="Search evaluations" placeholder="Clinician, department, KPI or period" value={query} onChange={e => search(e.target.value)} />
        </div>
        {!visible.length && <p>{query || data.rows.length ? 'No matching evaluations.' : 'No evaluations available yet.'}</p>}
        {visible.map(row => <details key={row._id}>
          <summary><strong>{staff(row.clinician)}</strong><span>{row.department}</span><span>{row.period}</span><StatusBadge value={row.status}/></summary>
          <Details row={row}><WorkflowForm row={row} actor={data.actor} save={save} busy={busy} /></Details>
        </details>)}
      </div>
    </>)}
  </section></DashboardLayout>;
}
