import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthConfig } from '../utils/authConfig';
import './approvalSignatures.css';

export function ApprovalSignaturePreview() {
  const [state, setState] = useState({ loading: true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    axios.get('/api/users/profile/signature', { ...getAuthConfig(), signal: controller.signal }).then(({ data }) => setState({ signature: data.signature })).catch(() => { if (!controller.signal.aborted) setState({ error: true }); });
    return () => controller.abort();
  }, [revision]);
  const user = JSON.parse(localStorage.getItem('userInfo') || '{}');
  return <aside className="approval-signature-preview" aria-label="Your approval signature">
    <strong>Approving as {user.employeeName}</strong><span>{user.designation || user.role}</span>
    {state.loading ? <span>Loading your signature…</span> : state.error ? <span>Signature preview unavailable. <button type="button" onClick={() => setRevision(n => n + 1)}>Retry preview</button></span> : state.signature?.image ? <img src={state.signature.image} alt="Your saved signature" /> : <span>No signature image saved. Approval will record your name and time.</span>}
    <small>Confirming an approval records your current profile signature with that decision.</small>
  </aside>;
}
export default function ApprovalSignatures({ entries = [], title = 'Approvals & signatures' }) {
  return <section className="approval-signatures" aria-label={title}><h3>{title}</h3>
    {!entries.length && <p>No signature snapshots recorded. Older approvals are not signed retroactively.</p>}
    <div className="approval-signature-grid">{entries.map((entry, index) => <article key={entry._id || index}>
      <strong>{entry.decision}</strong><span>{entry.name}</span><span>{entry.designation}</span>
      {entry.image ? <img src={entry.image} alt={`Signature of ${entry.name}`} /> : <small>Approved electronically — no signature image provided.</small>}
      <time>{entry.at ? new Date(entry.at).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', dateStyle: 'medium', timeStyle: 'short' }) + ' (UAE)' : 'Time not recorded'}</time>
      <small>Record version {entry.recordVersion}{entry.signatureVersion ? ' · Signature ' + entry.signatureVersion.slice(0, 8) : ''}</small>
    </article>)}</div>
  </section>;
}
