import Permit from './Permit';
import { RequiredMark } from './Indicators';
import PrivilegeWorkflow from './PrivilegeWorkflow';
import RenewalOppe from './RenewalOppe';
import PrivilegeSummary, { PrivilegeHeading } from './PrivilegeSummary';
import SampleRenewal from './SampleRenewal';
import ApprovalSignatures, { ApprovalSignaturePreview } from './ApprovalSignatures';
import { useEffect, useState } from 'react';
import axios from 'axios';
import Select from './Select';
import UserSelect from './UserSelect';
import IncidentDateField from './IncidentDateField';
import { getAuthConfig } from '../utils/authConfig';
import './PrivilegeApplication.css';

const empty = { staffId: '', specialty: '', applicationType: 'new', privilegeType: 'core', reason: '', requestedStartDate: '', expiryDate: '', assignedApprover: '' };
const levels = { 'independent': 'Independent', 'direct-supervision': 'Direct supervision', 'indirect-supervision': 'Indirect supervision' };
export default function PrivilegeApplication({ reviewQueue = false }) {
  const user = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const role = String(user.role || '').toLowerCase();
  const reviewer = role === 'qualitymanager' || String(user.designation || '').trim().replace(/\s+/g, ' ').toLowerCase() === 'medical director';
  const onBehalf = reviewer || ['admin', 'superadmin'].includes(role);
  const [form, setForm] = useState({ ...empty, staffId: user._id || '' });
  const [clinicianName, setClinicianName] = useState(user.employeeName || 'Your signed-in account');
  const [procedures, setProcedures] = useState([{ name: '', level: 'independent' }]);
  const [files, setFiles] = useState([]);
  const [approvers, setApprovers] = useState([]);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [step, setStep] = useState(1);
  const [notes, setNotes] = useState({});
  const [expanded, setExpanded] = useState({});
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([axios.get('/api/cp/privileges/options', { ...getAuthConfig(), signal: controller.signal }), reviewQueue ? axios.get('/api/cp/privileges', { ...getAuthConfig(), signal: controller.signal }) : Promise.resolve({ data: [] })]).then(([options, applications]) => {
      setApprovers(options.data.approvers); setRows(applications.data); setError('');
    }).catch(e => { if (!controller.signal.aborted) setError(e.response?.data?.message || 'Unable to load applications. Please retry.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reviewQueue, revision]);
  const check = () => {
    if (!form.staffId || !form.specialty.trim() || !form.reason.trim() || !form.assignedApprover) return 'Complete the clinician, specialty, reason and approver.';
    if (!form.requestedStartDate || !form.expiryDate || form.expiryDate <= form.requestedStartDate) return 'Choose a start date and an end date after it.';
    if (!procedures.length || procedures.some(p => !p.name.trim())) return 'Enter every requested procedure, or remove unused rows.';
    if (new Set(procedures.map(p => p.name.trim().toLowerCase())).size !== procedures.length) return 'Remove duplicate procedures.';
    return '';
  };
  const submit = async () => {
    const issue = check(); if (issue) { setError(issue); setStep(1); return; }
    setBusy(true); setError('');
    const body = new FormData(); body.append('payload', JSON.stringify({ ...form, procedures })); files.forEach(file => body.append('documents', file));
    try {
      const { data } = await axios.post('/api/cp/privileges', body, getAuthConfig());
      setRows(previous => [data, ...previous]); setNotice('Application saved and awaiting approval. Requested dates do not grant permission to practise.');
      setForm({ ...empty, staffId: user._id || '' }); setClinicianName(user.employeeName || 'Your signed-in account'); setProcedures([{ name: '', level: 'independent' }]); setFiles([]); setStep(1);
    } catch (e) { setError(e.response?.data?.message || 'Application was not submitted. Your entries are retained; please retry.'); } finally { setBusy(false); }
  };
  const download = async (row, document) => {
    try {
      const { data } = await axios.get(`/api/cp/privileges/${row._id}/documents/${document._id}`, { ...getAuthConfig(), responseType: 'blob' });
      const url = URL.createObjectURL(data); const a = window.document.createElement('a'); a.href = url; a.download = document.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('Unable to download this document. Please retry.'); }
  };
  const decide = async (row, decision) => {
    if (decision === 'reject' && !notes[row._id]?.trim()) { setError('Add a review reason before rejecting.'); return; }
    setBusy(true); setError('');
    try { await axios.put(`/api/cp/privileges/${row._id}/approve`, { decision, reviewNotes: notes[row._id] || '' }, getAuthConfig()); setRevision(value => value + 1); setNotice(`Application ${decision === 'approve' ? 'approved' : 'rejected'}.`); }
    catch (e) { setError(e.response?.data?.message || 'Unable to save this decision.'); } finally { setBusy(false); }
  };
  return <div className={`privilege-application ${reviewQueue ? '' : 'pa-compose'}`}>
    <header className={reviewQueue ? undefined : 'pa-compose-header'}><p className="pa-eyebrow">{reviewQueue ? 'Clinical privileges' : 'CLINICAL SCOPE · APPLICATION'}</p><h2>{reviewQueue ? 'Application reviews' : 'Define your scope of care'}</h2><p>{reviewQueue ? 'Review the requested scope, justification, dates and supporting evidence.' : 'Request new privileges, renew your approval or extend your clinical scope.'}</p></header>
    {error && <div className="pa-error" role="alert">{error} <button type="button" onClick={() => setRevision(value => value + 1)}>Reload applications</button></div>}
    {notice && <p className="pa-notice" role="status">{notice}</p>}
    {!reviewQueue && <>
      <ol className="pa-steps"><li aria-current={step === 1 ? 'step' : undefined}><span className="pa-step-number">01</span><div><strong>Application details</strong><small>Clinician, scope & evidence</small></div></li><li aria-current={step === 2 ? 'step' : undefined}><span className="pa-step-number">02</span><div><strong>Review & submit</strong><small>Check and send for approval</small></div></li></ol>
      <form onSubmit={e => { e.preventDefault(); const issue = check(); setError(issue); if (!issue) { setStep(2); setNotice(''); } }}>
        <fieldset disabled={busy || loading} hidden={step !== 1}>
          <section><div className="pa-section-heading"><span>01</span><div><h3>Clinician & request</h3><p>Tell us who is applying and the scope they need.</p></div></div><fieldset className="pa-request-types"><legend>Application type</legend>{[['new', 'New privileges', 'Apply for a new scope of care'], ['renewal', 'Renew privileges', 'Continue an existing approval'], ['extension', 'Extend scope', 'Add to your clinical activities']].map(([value, title, hint]) => <label key={value} className={form.applicationType === value ? 'is-selected' : ''}><input type="radio" name="applicationType" value={value} checked={form.applicationType === value} onChange={() => set('applicationType', value)} /><strong>{title}</strong><small>{hint}</small></label>)}</fieldset><div className="pa-grid">
            <div><label><span className="qc-field-caption">Clinician <RequiredMark /></span></label>{onBehalf ? <UserSelect aria-label="Clinician" value={form.staffId} selectedLabel={user.employeeName} onChange={e => { set('staffId', e.target.value); setClinicianName(e.target.selectedOptions[0]?.text || ''); set('assignedApprover', ''); }} /> : <p>{user.employeeName || 'Your signed-in account'}</p>}</div>

            <label><span className="qc-field-caption">Clinical specialty <RequiredMark /></span><input required maxLength={150} value={form.specialty} onChange={e => set('specialty', e.target.value)} placeholder="e.g. General dentistry" /></label>
            <label>Privilege type<Select value={form.privilegeType} onChange={e => set('privilegeType', e.target.value)}><option value="core">Core</option><option value="special">Special</option><option value="emergency">Emergency</option></Select></label>
          </div><label><span className="qc-field-caption">Why are these privileges needed? <RequiredMark /></span><textarea required maxLength={4000} rows={4} value={form.reason} onChange={e => set('reason', e.target.value)} placeholder="Describe the service need, relevant training and experience, and why you are applying or renewing." /></label></section>
          <section><div className="pa-section-heading"><span>02</span><div><h3>Procedures & supervision</h3><p>Define the activities and level of supervision you are requesting.</p></div></div>
            {procedures.map((procedure, index) => <div className="pa-procedure" key={index}><label><span className="qc-field-caption">Procedure {index + 1} <RequiredMark /></span><input required maxLength={300} value={procedure.name} onChange={e => setProcedures(procedures.map((p, i) => i === index ? { ...p, name: e.target.value } : p))} /></label><label>Supervision<Select value={procedure.level} onChange={e => setProcedures(procedures.map((p, i) => i === index ? { ...p, level: e.target.value } : p))}>{Object.entries(levels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label><button type="button" disabled={procedures.length === 1} aria-label={`Remove procedure ${index + 1}`} onClick={() => setProcedures(procedures.filter((_, i) => i !== index))}>Remove</button></div>)}
            <button type="button" disabled={procedures.length >= 50} onClick={() => setProcedures([...procedures, { name: '', level: 'independent' }])}>+ Add procedure</button>
          </section>
          <section><div className="pa-section-heading"><span>03</span><div><h3>Dates & approval</h3><p>Choose the requested period and an independent reviewer.</p></div></div><div className="pa-grid"><IncidentDateField label="Requested start date" required value={form.requestedStartDate} onChange={value => set('requestedStartDate', value)} /><IncidentDateField label="Requested end date" required value={form.expiryDate} onChange={value => set('expiryDate', value)} /></div>
            <label><span className="qc-field-caption">Assigned approver <RequiredMark /></span><Select aria-label="Assigned approver" value={form.assignedApprover} onChange={e => set('assignedApprover', e.target.value)}><option value="">Select an authorised reviewer</option>{approvers.filter(p => p._id !== form.staffId).map(p => <option value={p._id} key={p._id}>{p.employeeName} · {String(p.designation || '').trim().toLowerCase() === 'medical director' ? 'Medical Director' : 'Quality Manager'}</option>)}</Select></label>
            <p>Approval authority: Medical Director or Quality Manager. The applicant and submitter cannot approve their own request.</p>
          </section>
          <section><div className="pa-section-heading"><span>04</span><div><h3>Supporting evidence <span>Optional</span></h3><p>Give your reviewer the context to make an informed decision.</p></div></div><p>Attach relevant licences, training certificates, procedure logs or signed forms. PDF, JPG or PNG; up to 5 files, 5 MB each and 10 MB combined.</p>
            <label className="pa-upload">Choose supporting documents<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={e => {
              const next = [...files, ...Array.from(e.target.files || [])]; e.target.value = '';
              if (next.length > 5 || next.some(f => f.size > 5 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png'].includes(f.type)) || next.reduce((sum, f) => sum + f.size, 0) > 10 * 1024 * 1024) { setError('Choose PDF, JPG or PNG files within the stated limits.'); return; }
              setFiles(next); setError('');
            }} /></label>
            <ul>{files.map((file, index) => <li key={index}>{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, i) => i !== index))}>Remove</button></li>)}</ul>
          </section><footer><span>* Required fields</span><Permit action="add"><button className="pa-primary" type="submit">Review application</button></Permit></footer>
        </fieldset>
        {step === 2 && <section><h3>Review your application</h3><p><strong>Clinician:</strong> {clinicianName}</p><p><strong>{form.applicationType} · {form.privilegeType} · {form.specialty}</strong></p><p>{form.reason}</p><ul>{procedures.map((p, i) => <li key={i}>{p.name} — {levels[p.level]}</li>)}</ul><p>Requested period: {form.requestedStartDate} to {form.expiryDate}</p><p>Approver: {approvers.find(p => p._id === form.assignedApprover)?.employeeName}</p><p>Documents: {files.map(f => f.name).join(', ') || 'No documents attached'}</p><p>Submission requests approval; it does not grant clinical privileges.</p><footer><button type="button" disabled={busy} onClick={() => setStep(1)}>Back to edit</button><Permit action="add"><button className="pa-primary" type="button" disabled={busy} onClick={submit}>{busy ? 'Submitting…' : 'Submit application'}</button></Permit></footer></section>}
      </form>
    </>}
    {reviewQueue && <section><h3>Saved applications</h3>
      {(reviewer || role === 'superadmin') && <Permit module="oppe" action="view"><SampleRenewal /></Permit>}
      {loading ? <p>Loading applications…</p> : !rows.length && <p>No live applications found.</p>}
      {rows.map(row => <article className="pa-application-card" key={row._id}><h4>{row.specialty}</h4>
        <PrivilegeHeading row={row} />
        <PrivilegeWorkflow application={{ ...row, requestedBy: row.requestedBy?.employeeName ? row.requestedBy : (row.requestedBy?._id || row.requestedBy) === user._id ? user : row.requestedBy, assignedApprover: approvers.find(person => person._id === (row.assignedApprover?._id || row.assignedApprover)) || row.assignedApprover }} /><details onToggle={event => {
        if (event.target !== event.currentTarget) return;
        const open = event.currentTarget.open;
        setExpanded(previous => ({ ...previous, [row._id]: open }));
      }}><summary>{row.testEvaluation ? 'View test renewal as approver' : 'View application details'}</summary>
        {row.testEvaluation && <p><strong>Test only · Read-only approver preview.</strong> All identities and findings are fictional. No clinical privileges can be granted.</p>}
        <p>{row.applicationType || 'Application'} · {row.privilegeType}</p>
        <PrivilegeSummary row={row} />
        <p><strong>Supporting documents:</strong> {!row.supportingDocuments?.length && 'None attached'}</p>{row.supportingDocuments?.map(d => <button type="button" key={d._id} onClick={() => download(row, d)}>{d.name}</button>)}
        {expanded[row._id] && row.applicationType === 'renewal' && row.status === 'pending-approval' &&
          (row.testEvaluation ? role === 'superadmin' : reviewer && row.assignedApprover?._id === user._id &&
            row.staffId?._id !== user._id && (row.requestedBy?._id || row.requestedBy) !== user._id) &&
          <RenewalOppe applicationId={row._id} />}
        <ApprovalSignatures entries={row.approvalSignatures} />
        {row.reviewNotes && <p><strong>Reviewer notes:</strong> {row.reviewNotes}</p>}
        {!row.testEvaluation && reviewQueue && reviewer && row.status === 'pending-approval' && row.staffId?._id !== user._id && (row.requestedBy?._id || row.requestedBy) !== user._id && (!row.assignedApprover || row.assignedApprover?._id === user._id) && <div><ApprovalSignaturePreview /><label>Review notes (required to reject)<textarea value={notes[row._id] || ''} onChange={e => setNotes({ ...notes, [row._id]: e.target.value })} /></label><footer><Permit action="rejectRequest"><button type="button" className="sf-reject" disabled={busy} onClick={() => decide(row, 'reject')}>Reject application</button></Permit><Permit action="approveRequest"><button type="button" className="pa-primary" disabled={busy} onClick={() => decide(row, 'approve')}>Approve requested scope</button></Permit></footer></div>}
      </details></article>)}
    </section>}
  </div>;
}
