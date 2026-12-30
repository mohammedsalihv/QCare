import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthConfig } from '../utils/authConfig';
import PrivilegeWorkflow from './PrivilegeWorkflow';
import RenewalOppe from './RenewalOppe';
import Permit from './Permit';
import { SampleStatus } from './SampleFindings';

const url = '/api/cp/privileges/sample-renewal-e';

export default function SampleRenewal() {
  const [row, setRow] = useState(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(url, { ...getAuthConfig(), signal: controller.signal })
      .then(({ data }) => { if (data.sample) setRow(data); })
      .catch(err => {
        if (!controller.signal.aborted && err.response?.status !== 403)
          setError(err.response?.data?.message || 'Unable to load sample renewal.');
      });
    return () => controller.abort();
  }, [revision]);

  async function decide(decision) {
    if (decision === 'reject' && !notes.trim()) return setError('Enter a reason for rejection.');
    setBusy(true);
    setError('');
    try {
      await axios.put(url + '/approve', { decision, reviewNotes: notes }, getAuthConfig());
      setNotes('');
      setRow(null);
      setRevision(value => value + 1);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save your sample decision.');
    } finally {
      setBusy(false);
    }
  }

  if (!row) return error ? <p role="alert">{error}</p> : null;
  const pending = row.status === 'pending-approval';
  return <article className="pa-application-card pa-training">
    <h4>Sample renewal · {row.specialty} · SAMPLE-E</h4>
    <div className="sf-head"><strong>{row.staffId.employeeName}</strong>
      <SampleStatus value={pending ? 'Awaiting approval' : row.status === 'approved' ? 'Approved' : 'Rejected'} />
    </div>
    <details open={opened} onToggle={event => {
      if (event.target === event.currentTarget) setOpened(event.currentTarget.open);
    }}>
      <summary>View application details as approver</summary>
      <p><strong>Training only.</strong> Your decision is saved separately. It cannot grant privileges, sign documents or notify staff. Use fictional notes only.</p>
      <PrivilegeWorkflow application={row} />
      <p><strong>Reason:</strong> {row.reason}</p>
      <div className="sf-context"><div><small>Requested dates</small>{row.requestedStartDate} to {row.expiryDate}</div>
        <div><small>Independent practice</small>{row.procedures[0].name}</div></div>
      {opened && <RenewalOppe applicationId={row._id} />}
      {error && <p role="alert">{error}</p>}
      {pending ? <>
        <label>Review notes (required to reject)<textarea maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
        <footer>
          <Permit action="rejectRequest"><button className="sf-reject" type="button" disabled={busy} onClick={() => decide('reject')}>Reject sample</button></Permit>
          <Permit action="approveRequest"><button className="pa-primary" type="button" disabled={busy} onClick={() => decide('approve')}>Approve sample</button></Permit>
        </footer>
      </> : <>
        {row.reviewNotes && <p><strong>Reviewer notes:</strong> {row.reviewNotes}</p>}
        <Permit action="approveRequest"><button type="button" disabled={busy} onClick={() => decide('reset')}>Reset sample renewal</button></Permit>
      </>}
    </details>
  </article>;
}
