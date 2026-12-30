import { useEffect, useState } from 'react';
import axios from 'axios';
import OppeFindings, { ReviewStatus } from './OppeFindings';
import { getAuthConfig } from '../utils/authConfig';
import './RenewalOppe.css';

export default function RenewalOppe({ applicationId, sample = false }) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    axios.get('/api/cp/privileges/' + applicationId + '/oppe', { ...getAuthConfig(), signal })
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error();
        if (!signal.aborted) setRecords(data);
      }).catch(err => {
        if (!signal.aborted) setError(err.response?.status === 403 ? 'Your permissions do not allow this OPPE review.'
          : err.response?.status === 404 ? 'This renewal is no longer available for your review.'
          : 'Unable to load OPPE results. Try refreshing.');
      });
    return () => controller.abort();
  }, [applicationId, revision]);

  const approved = records?.filter(item => !item.pending) || [];
  return <div className="renewal-oppe">
    <div className="oppe-heading"><strong>OPPE · Practice evaluation history</strong>
      <button type="button" disabled={!records && !error} onClick={() => {
        setError(''); setRecords(null); setRevision(value => value + 1);
      }}>Refresh</button>
    </div>
    {error ? <p role="alert" className="oppe-alert">{error}</p> : !records ? <p role="status">Loading OPPE results…</p> : <>
      {!approved.length ? <p className="oppe-alert">No approved OPPE results are available for this clinician.</p>
        : <p>Check that the evaluation period and scope cover the requested procedures. The most recently approved review appears first.</p>}
      {approved.map((entry, index) => <details key={entry._id} open={index === 0 || entry.status === 'Action open'}>
        <summary><strong>{entry.period} · {!sample && entry.department && entry.department + ' · '}{entry.scope}</strong>
          <ReviewStatus value={entry.status} />
        </summary>
        <OppeFindings row={entry} renewal sample={sample} />
      </details>)}
      {records.filter(entry => entry.pending).map(entry => <p className="oppe-alert" key={entry._id}>
        <ReviewStatus value={entry.status} /> {entry.period} · {entry.scope} — results awaiting approval
      </p>)}
    </>}
  </div>;
}
