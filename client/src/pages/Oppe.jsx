import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { ClipboardCheck, Plus, RefreshCw } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { StatusBadge } from '../components/Indicators';
import Select from '../components/Select';
import UserSelect from '../components/UserSelect';
import { getAuthConfig } from '../utils/authConfig';
import './Oppe.css';

const api = '/api/oppe';
const staff = user => user ? [user.employeeName, user.employeeId].filter(Boolean).join(' · ') : 'Unavailable staff record';
const stages = ['All evaluations', 'HOD review', 'Pending approval', 'Action open', 'Closed'];
const match = (row, stage) => stage === stages[0] || (stage === 'Closed'
  ? ['Approved', 'Completed'].includes(row.status) : row.status === stage);

function Person({ label, value, change }) {
  return <label>{label}<UserSelect aria-label={label} required value={value || ''} onChange={e => change(e.target.value)} /></label>;
}

function Entry({ indicators, save, busy, cancel }) {
  const now = new Date();
  const [fields, set] = useState({ year: now.getFullYear(), quarter: 'Q' + (1 + Math.floor(now.getMonth() / 3)) });
  const [results, update] = useState([{ indicator: '', value: '' }]);
  const field = key => value => set(prev => ({ ...prev, [key]: value }));
  const edit = (index, key, value) => update(results.map((r, i) => i === index ? { ...r, [key]: value } : r));
  const submit = e => {
    e.preventDefault();
    const { clinician, reviewer, approver, year, quarter } = fields;
    save({ clinician, reviewer, approver, period: year + '-' + quarter,
      results: results.map(r => ({ ...r, value: r.value === '' ? null : Number(r.value) })) });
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
        <label>Quarter<Select required value={fields.quarter} onChange={e => field('quarter')(e.target.value)}>
          {['Q1','Q2','Q3','Q4'].map(q => <option key={q}>{q}</option>)}
        </Select></label>
      </div>
      <div className="op-line"><h3>KPI data entry</h3><Link to="/dashboard/kpi">Manage KPI definitions</Link></div>
      {!indicators.length && <p>No indicators available. Create a KPI definition first.</p>}
      {results.map((r, i) => {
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
        <button type="button" disabled={results.length >= 50} onClick={() => update([...results, { indicator: '', value: '' }])}>+ Add KPI</button>
        <button className="op-primary" disabled={!indicators.length}>Submit for HOD review</button>
      </div>
    </fieldset>
  </form>;
}

function Details({ row, actor, save, busy }) {
  const [follow, toggle] = useState(false);
  const [owner, assign] = useState('');
  const command = row.status === 'HOD review' && row.reviewer?._id === actor ? 'review'
    : row.status === 'Pending approval' && row.approver?._id === actor ? 'approve'
    : row.status === 'Action open' && row.owner?._id === actor ? 'complete' : '';
  const submit = e => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    save({ command, note: values.note, ...(follow ? { owner, action: values.action, due: values.due } : {}) }, row._id);
  };
  return <div className="op-detail">
    <p>Submitted by {staff(row.createdBy)} · HOD {staff(row.reviewer)} · Approver {staff(row.approver)}</p>
    <table><thead><tr><th>Indicator</th><th>Actual</th><th>Target</th></tr></thead>
      <tbody>{row.results.map(r => <tr key={r.code}><td>{r.code} · {r.name}</td><td>{r.value} {r.unit}</td><td>{r.target ?? '—'} {r.unit}</td></tr>)}</tbody>
    </table>
    {row.review && <p><strong>HOD review</strong> · {row.review}</p>}
    {row.decision && <p><strong>Approval</strong> · {row.decision}</p>}
    {row.action && <p><strong>Action for {staff(row.owner)} · Due {row.due}</strong><br/>{row.action}</p>}
    {row.completion && <p><strong>Completion</strong> · {row.completion}</p>}
    {command && <form onSubmit={submit}><fieldset disabled={busy}>
      <label>{{ review: 'HOD assessment and recommendations', approve: 'Approval comments', complete: 'Completion evidence' }[command]}
        <textarea name="note" maxLength={2000} required placeholder="Do not enter patient details." /></label>
      {command === 'approve' && <label className="op-check"><input type="checkbox" checked={follow} onChange={e => toggle(e.target.checked)} /> Assign a follow-up action</label>}
      {follow && <div className="op-grid">
        <label>Action<input name="action" required maxLength={2000} /></label>
        <Person label="Action owner" value={owner} change={assign} />
        <label>Due date<input name="due" required type="date" /></label>
      </div>}
      <button className="op-primary">{{ review: 'Submit for approval', approve: 'Approve evaluation', complete: 'Complete action' }[command]}</button>
    </fieldset></form>}
  </div>;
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
        <p>{data?.canCreate ? 'Quarterly clinician evaluations and follow-up actions' : 'Evaluations and actions assigned to you'}</p></div>
      {!creating && <div className="op-tools">
        <button disabled={busy} onClick={() => { show(''); refresh(); }} aria-label="Refresh evaluations"><RefreshCw size={17}/></button>
        {data?.canCreate && <button className="op-primary" onClick={() => { create(true); setError(''); show(''); }}><Plus size={17}/> New evaluation</button>}
      </div>}
    </header>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!data && !error && <p>Loading evaluations…</p>}
    {data && (creating ? <Entry indicators={data.indicators} save={save} busy={busy} cancel={() => { create(false); setError(''); }} /> : <>
      <div className="op-stages">{stages.map(s => <button key={s} aria-pressed={stage === s} onClick={() => filter(s)}>
        {s}<strong>{rows.filter(r => match(r,s)).length}</strong></button>)}</div>
      <div className="op-card">
        <div className="op-line"><h2><ClipboardCheck size={20}/> {stage}</h2>
          <input type="search" aria-label="Search evaluations" placeholder="Clinician, department, KPI or period" value={query} onChange={e => search(e.target.value)} />
        </div>
        {!visible.length && <p>{query || data.rows.length ? 'No matching evaluations.' : 'No evaluations available yet.'}</p>}
        {visible.map(row => <details key={row._id}>
          <summary><strong>{staff(row.clinician)}</strong><span>{row.department}</span><span>{row.period}</span><StatusBadge value={row.status}/></summary>
          <Details row={row} actor={data.actor} save={save} busy={busy} />
        </details>)}
      </div>
    </>)}
  </section></DashboardLayout>;
}
