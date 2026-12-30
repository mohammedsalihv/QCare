import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { ClipboardCheck, Plus, RefreshCw } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { StatusBadge } from '../components/Indicators';
import SampleFindings, { SampleStatus } from '../components/SampleFindings';
import Select from '../components/Select';
import UserSelect from '../components/UserSelect';
import { getAuthConfig } from '../utils/authConfig';
import ApprovalSignatures, { ApprovalSignaturePreview } from '../components/ApprovalSignatures';
import { useActionAllowed } from '../hooks/useModuleVisibility';
import { register, stages, statusLabel } from '../utils/oppeRegister';
import './Oppe.css';

const api = '/api/oppe';
const staff = user => user ? [user.employeeName, user.employeeId].filter(Boolean).join(' · ') : 'Unavailable staff record';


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

function Person({ label, value, change, testers }) {
  if (testers) return <label>{label}<Select required aria-label={label} value={value || ''} onChange={e => change(e.target.value)}>
    <option value="">Select a test account</option>
    {testers.map(user => <option key={user._id} value={user._id}>{user.employeeName} · {user.label}</option>)}
  </Select></label>;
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

function WorkflowForm({ row, actor, save, busy, sample = false, allowed, testers }) {
  const [follow, toggle] = useState(false);
  const [owner, assign] = useState('');
  const review = useActionAllowed('oppe', 'review');
  const complete = useActionAllowed('oppe', 'complete');
  const approve = useActionAllowed('oppe', 'approve');
  const sendBack = useActionAllowed('oppe', 'return');
  const command = (allowed?.review ?? review) && row.status === 'HOD review' && row.reviewer?._id === actor ? 'review'
    : (allowed?.approve ?? approve) && row.status === 'Pending approval' && row.approver?._id === actor ? 'approve'
    : (allowed?.complete ?? complete) && row.status === 'Action open' && row.owner?._id === actor ? 'complete' : '';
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
        <Person label="Action owner" value={owner} change={assign} testers={testers} />
        <label>Due date<input name="due" required type="date" /></label>
      </div>}
      {command === 'approve' && !sample && <ApprovalSignaturePreview />}
      <div className="op-line">
        <button className="op-primary" disabled={command === 'approve' && row.insufficientData && !follow}>{{ review: 'Submit for approval', approve: 'Approve evaluation', complete: 'Complete action' }[command]}</button>
        {command === 'approve' && (allowed?.return ?? sendBack) && !follow && <button value="return">Return to HOD with comments</button>}
      </div>
    </fieldset></form>;
}

function Details({ row, children }) {
  if (row.code) return <div className="op-detail"><SampleFindings row={row} />{children}</div>;
  return <div className="op-detail">
    <p>Submitted by {row.code && !row.createdBy ? 'Training scenario' : staff(row.createdBy)} · HOD {row.reviewer ? staff(row.reviewer) : 'Unassigned'} · Approver {row.approver ? staff(row.approver) : 'Unassigned'}</p>
    <p><strong>Scope</strong> · {row.scope}</p>
    <p><strong>Evidence and peer feedback</strong> · {row.evidence}</p>
    {row.insufficientData ? <p><strong>Insufficient case volume</strong> · Follow-up required at approval.</p> : <table>
      <thead><tr><th>Indicator</th><th>Actual</th><th>Target</th></tr></thead>
      <tbody>{row.results.map(r => <tr key={r.code}><td>{r.code} · {r.name}</td><td>{r.value ?? 'Pending'} {r.unit}</td><td>{r.target ?? '—'} {r.unit}</td></tr>)}</tbody>
    </table>}
    {row.returns?.map(item => <div key={item._id}><p>Previous assessment · {item.review}</p>
      <p><strong>Returned for review</strong> · {item.reason}</p></div>)}
    {row.review && <p><strong>HOD review</strong> · {row.review}</p>}
    {!!row.approvalSignatures?.length && <ApprovalSignatures entries={row.approvalSignatures} />}
    {row.decision && <p><strong>Approval</strong> · {row.decision}</p>}
    {row.action && <p><strong>Action for {row.owner ? staff(row.owner) : row.completion ? 'Sample audit lead' : 'Unassigned owner'} · Due {row.due}</strong><br/>{row.action}</p>}
    {row.completion && <p><strong>Completion</strong> · {row.completion}</p>}
    {children}
  </div>;
}

function SampleAssignment({ row, save, busy, testers }) {
  const [reviewer, review] = useState(row.reviewer?._id || '');
  const [approver, approve] = useState(row.approver?._id || '');
  const [owner, assign] = useState(row.owner?._id || '');
  const entry = row.status === 'KPI data entry';
  const action = row.status === 'Action open';
  const submit = event => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('value');
    save({ command: entry ? 'submit' : 'assign', reviewer, approver, owner,
      ...(entry && { value: Number(value) }) });
  };
  return <details className="op-practice" open={entry || (action ? !row.owner : !row.approver)}>
    <summary><strong>{entry ? 'Enter KPI and assign reviewers' : 'Assign test accounts'}</strong></summary>
    <form onSubmit={submit}><fieldset disabled={busy}>
      {entry && <label>Actual % · {row.count} ÷ 20 × 100
        <input name="value" type="number" required min="0" max="100" step="any" /></label>}
      {action ? <Person label="Action owner" value={owner} change={assign} testers={testers} /> : <>
        <p>Use different accounts for the HOD and approver. The assigning manager cannot approve.</p>
        <div className="op-grid">
          {(entry || row.status === 'HOD review' || !row.reviewer) && <Person label="Head of department" value={reviewer} change={review} testers={testers} />}
          <Person label="Approver" value={approver} change={approve} testers={testers} />
        </div></>}
      <button className="op-primary">{entry ? 'Submit for HOD review' : 'Save assignments'}</button>
    </fieldset></form>
  </details>;
}

const actions = { submit: 'KPI submitted', assign: 'Assignments updated', review: 'HOD review', approve: 'Approved', return: 'Returned', complete: 'Action completed' };



export default function Oppe() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, create] = useState(false);
  const [query, search] = useState('');
  const [stage, filter] = useState(stages[0]);
  const [includeSamples, include] = useState(true);
  const [testAs, setTestAs] = useState('');
  const samples = data?.samples || [];
  const testers = testAs ? data?.testers : undefined;
  const selected = testers?.find(user => user._id === testAs);
  function switchAccount(value) {
    setData(null); setTestAs(value); include(true); filter(stages[0]); search(''); show(''); setError('');
  }
  const [notice, show] = useState('');
  const [revision, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(api, { ...getAuthConfig(), params: testAs ? { testAs } : {}, signal: controller.signal }).then(res => {
      if (controller.signal.aborted) return;
      if (testAs && (res.data.actor !== testAs || !res.data.allowed)) throw Error('Invalid sample view');
      setData(res.data);
    })
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load evaluations.'); });
    return () => controller.abort();
  }, [revision, testAs]);
  const refresh = () => { setError(''); setData(null); reload(n => n + 1); };
  async function save(payload, id, sample) {
    setBusy(true); setError(''); show('');
    try {
      if (testAs && !sample) throw Error('Sample mode only');
      if (sample) await axios.patch(api + '/samples/' + sample._id, { ...payload, version: sample.__v, testAs: testAs || undefined }, getAuthConfig());
      else if (id) await axios.patch(api + '/' + id, payload, getAuthConfig());
      else await axios.post(api, payload, getAuthConfig());
      create(false); filter(stages[0]); search('');
      show(sample ? sample.code + ' · ' + actions[payload.command] + ' saved.' : 'Evaluation saved.');
      refresh();
    } catch (err) { setError(err.response?.data?.message || 'Unable to save this evaluation.'); }
    finally { setBusy(false); }
  }
  const { counts, visible } = register(data?.rows || [], includeSamples ? samples : [], query, stage);
  return <DashboardLayout><section className="oppe">
    <header className="op-line">
      <div><strong>OPPE</strong><h1>Ongoing Professional Practice Evaluation</h1>
        <p>Clinician performance, department reviews and follow-up actions</p></div>
      {!creating && <div className="op-tools">
        <button disabled={busy} onClick={() => { show(''); refresh(); }} aria-label="Refresh evaluations"><RefreshCw size={17}/></button>
        {data?.canCreate && <button className="op-primary" onClick={() => { create(true); setError(''); show(''); }}><Plus size={17}/> New evaluation</button>}
      </div>}
    </header>
    {!creating && (testAs || data?.testers?.length > 0) && <div className="op-line op-switch" data-testing={!!testAs}>
      {data?.testers && <label>Test as · OPPE samples only
        <Select aria-label="Test as" value={testAs} disabled={busy} onChange={event => switchAccount(event.target.value)}>
          <option value="">My Super Admin view</option>
          {data.testers.map(user => <option key={user._id} value={user._id}>{user.label} · {user.employeeName} ({user.employeeId})</option>)}
        </Select>
      </label>}
      {testAs && <>
        <div><strong>{selected ? 'Testing as ' + selected.employeeName : 'Sample mode'}</strong>
          <p>Only shared samples are visible. Your admin account is recorded for each action.</p></div>
        <button disabled={busy} onClick={() => switchAccount('')}>Exit test mode</button>
      </>}
    </div>}
    <Guide />
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!data && !error && <p>Loading evaluations…</p>}
    {data && (creating ? <Entry indicators={data.indicators} save={save} busy={busy} cancel={() => { create(false); setError(''); }} /> : <>
      {!testAs && <div className="op-line op-source">
        <label className="op-check"><input type="checkbox" checked={includeSamples} onChange={event => {
          include(event.target.checked); filter(stages[0]); search(''); show('');
        }} /> Include samples in register and counts</label>
        {includeSamples && <span>Submitted sample changes are saved for assigned accounts.</span>}
      </div>}
      <div className="op-stages">{stages.map(s => <button key={s} aria-pressed={stage === s} onClick={() => filter(s)}>
        {s}<strong>{counts[s]}</strong></button>)}</div>
      <div className="op-card">
        <div className="op-line"><h2><ClipboardCheck size={20}/> {stage}</h2>
          <input type="search" aria-label="Search evaluations" placeholder="Clinician, department, KPI or period" value={query} onChange={e => search(e.target.value)} />
        </div>
        {!visible.length && <p>{query || data.rows.length || includeSamples ? 'No matching evaluations.' : 'No evaluations available yet.'}</p>}
        {visible.map(row => {
          const sample = samples.includes(row);
          const saveSample = payload => save(payload, null, row);
          return <details key={row._id}>
            <summary><strong>{staff(row.clinician)}{sample && <small className="op-tag">Sample</small>}</strong>
              <span>{row.department}</span><span>{row.period}</span>{sample ? <SampleStatus value={statusLabel(row)} /> : <StatusBadge value={statusLabel(row)} />}</summary>
            <Details row={row}>
              {sample ? <>
                <p className="sf-training">Training only · Use fictional notes. No clinical signature is applied.</p>
                {row.history?.map(item => <p className="sf-history" key={item._id}><strong>{actions[item.command]}</strong> · {item.actor ? staff(item.actor) : 'Initial setup'}
                  {item.simulatedAs && ' testing as ' + staff(item.simulatedAs)} · {new Date(item.at).toLocaleString('en-GB', { timeZone: 'Asia/Dubai' })} UAE</p>)}
                {(data.allowed?.assign ?? data.canCreate) && !['Approved', 'Completed'].includes(row.status) && <SampleAssignment row={row} save={saveSample} busy={busy} testers={testers} />}
                <WorkflowForm sample row={row} actor={data.actor} save={saveSample} busy={busy} allowed={data.allowed} testers={testers} />
              </> : <WorkflowForm row={row} actor={data.actor} save={save} busy={busy} />}
            </Details>
          </details>;
        })}
      </div>
    </>)}
  </section></DashboardLayout>;
}
