import { useEffect, useState } from 'react';
import axios from 'axios';
import SampleFindings, { SampleStatus } from './SampleFindings';
import { getAuthConfig } from '../utils/authConfig';
import './RenewalOppe.css';

const date = value => value && new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', dateStyle: 'medium' });

function Findings({ entry }) {
  return <>
    {entry.insufficientData && <p className="oppe-alert">Insufficient data for this evaluation</p>}
    {!!entry.results?.length && <table>
      <thead><tr><th>Indicator</th><th>Result</th><th>Target</th></tr></thead>
      <tbody>{entry.results.map((result, index) => <tr key={index}>
        <td>{result.name || result.code} {result.unit && '(' + result.unit + ')'}</td>
        <td>{result.value ?? '—'}</td><td>{result.target ?? '—'}</td>
      </tr>)}</tbody>
    </table>}
    <p><strong>HOD review · {entry.reviewer?.employeeName || 'Reviewer unavailable'} {date(entry.reviewedAt)}</strong><br />{entry.review || 'No notes recorded'}</p>
    <p><strong>Decision · {entry.approver?.employeeName || 'Approver unavailable'} {date(entry.approvedAt)}</strong><br />{entry.decision || 'No notes recorded'}</p>
    {entry.action && <p><strong>Follow-up · {entry.owner?.employeeName || 'Owner unavailable'} {entry.due && '· Due ' + date(entry.due)}</strong><br />{entry.action}</p>}
    {entry.completion && <p><strong>Completed {date(entry.completedAt)}</strong><br />{entry.completion}</p>}
  </>;
}

export default function RenewalOppe({ applicationId }) {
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
        <summary><strong>{entry.period} · {!entry.code && entry.department + ' · '}{entry.scope}</strong>
          {entry.code ? <SampleStatus value={entry.status} /> : <span className={entry.status === 'Action open' ? 'oppe-alert' : ''}>{entry.status}</span>}
        </summary>
        {entry.code ? <SampleFindings row={entry} renewal /> : <Findings entry={entry} />}
      </details>)}
      {records.filter(entry => entry.pending).map(entry => <p className="oppe-alert" key={entry._id}>
        {entry.period} · {entry.scope} · {entry.status} — results awaiting approval
      </p>)}
    </>}
  </div>;
}
