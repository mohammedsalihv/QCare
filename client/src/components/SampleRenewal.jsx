import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthConfig } from '../utils/authConfig';
import PrivilegeWorkflow from './PrivilegeWorkflow';
import RenewalOppe from './RenewalOppe';
import Permit from './Permit';
import PrivilegeSummary, { PrivilegeHeading } from './PrivilegeSummary';

const url = '/api/cp/privileges/sample-renewal-e';

export default function SampleRenewal({ application }) {
  const [sample, setRow] = useState(null);
  const [practice, setPractice] = useState(application?.practice);
  const row = application ? {
    ...application, ...practice,
    reviewedBy: practice?.reviewedAt ? { employeeName: 'You · Test decision' } : null
  } : sample;
  const kind = application ? 'test' : 'sample';
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (application) return;
    const controller = new AbortController();
    axios.get(url, { ...getAuthConfig(), signal: controller.signal })
      .then(({ data }) => { if (data.sample) setRow(data); })
      .catch(err => {
        if (!controller.signal.aborted && err.response?.status !== 403)
          setError(err.response?.data?.message || 'Unable to load sample renewal.');
      });
    return () => controller.abort();
  }, [revision, application]);

  async function decide(decision) {
    if (decision === 'reject' && !notes.trim()) return setError('Enter a reason for rejection.');
    setBusy(true);
    setError('');
    try {
      const endpoint = application ? '/api/cp/privileges/' + application._id + '/test/approve' : url + '/approve';
      const { data } = await axios.put(endpoint, { decision, reviewNotes: notes }, getAuthConfig());
      setNotes('');
      if (application) setPractice(data);
      else {
        setRow(null);
        setRevision(value => value + 1);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save your training decision.');
    } finally {
      setBusy(false);
    }
  }

  if (!row) return error ? <p role="alert">{error}</p> : null;
  const pending = row.status === 'pending-approval';
  return <article className="pa-application-card pa-training">
    <h4>{application ? row.specialty : 'Sample renewal · ' + row.specialty + ' · SAMPLE-E'}</h4>
    <PrivilegeHeading row={row} />
    <details open={opened} onToggle={event => {
      if (event.target === event.currentTarget) setOpened(event.currentTarget.open);
    }}>
      <summary>{application ? 'View test renewal as approver' : 'View application details as approver'}</summary>
      <p><strong>Training only.</strong> Your decision is saved separately. It cannot grant privileges, sign documents or notify staff. Use fictional notes only.</p>
      <PrivilegeWorkflow application={row} />
      <PrivilegeSummary row={row} />
      {opened && <RenewalOppe sample={!application} applicationId={row._id} />}
      {error && <p role="alert">{error}</p>}
      {pending ? <>
        <label>{application ? 'Test review notes' : 'Review notes'} (required to reject)<textarea maxLength={2000} value={notes} onChange={e => { setNotes(e.target.value); setError(''); }} /></label>
        <footer>
          <Permit action="rejectRequest"><button className="sf-reject" type="button" disabled={busy} onClick={() => decide('reject')}>Reject {kind}</button></Permit>
          <Permit action="approveRequest"><button className="pa-primary" type="button" disabled={busy} onClick={() => decide('approve')}>Approve {kind}</button></Permit>
        </footer>
      </> : <>
        <p role="status"><strong>Training decision · {row.status}</strong> — No clinical privileges granted.</p>
        {row.reviewNotes && <p><strong>Reviewer notes:</strong> {row.reviewNotes}</p>}
        <Permit action="approveRequest"><button type="button" disabled={busy} onClick={() => decide('reset')}>Reset {kind} renewal</button></Permit>
      </>}
    </details>
  </article>;
}
