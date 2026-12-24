import Permit from '../components/Permit';
import { StatusBadge, RiskBadge, DeadlineIndicator } from '../components/Indicators';
import Table from '../components/Table';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { ClipboardList, Download, ArrowUpRight, FileChartColumn } from 'lucide-react';
import ListToolbar from '../components/ListToolbar';
import { IconAction } from '../components/CompactSearch';
import { incidentStatuses, statusInfo, incidentDate, incidentDeadline } from '../utils/incidentPresentation';
import Pagination from '../components/Pagination';
import IncidentDateField from '../components/IncidentDateField';
import { getAuthConfig } from '../utils/authConfig';
import { incidentDownload } from '../utils/incidentDownload';
import { useNotification } from '../components/NotificationContext';
import '../components/incidentWorkflow.css';

const statuses = Object.keys(incidentStatuses);
const views = {
  '': ['All incidents', 'Download any individual report here, or open it to see the next step.'],
  acceptance: ['Acceptance & triage', 'Review new reports, request clarification and assign an investigator.'],
  investigations: ['Investigations & risk', 'Record findings, root causes, operational impact and measures to prevent recurrence.'],
  actions: ['Actions & follow-up', 'Review action plans, track owners and deadlines, and record completion evidence.'],
  mine: ['Assigned to me', 'Incidents you investigate and actions assigned to you.'],
  overdue: ['Overdue work', 'Incidents with investigation deadlines or open actions past their due date.'],
  approvals: ['Closure approvals', 'Check effectiveness and remaining risk before approving closure.'],
  reports: ['Reports & downloads', 'Filter the register below, then download a summary or the matching records.']
};
export default function IncidentRegister({ view = '' }) {
  const [params, setParams] = useSearchParams();
  const status = statuses.includes(params.get('status')) ? params.get('status') : '';
  const [filters, setQuery] = useState({ search: '', sortBy: 'createdAt', direction: 'desc', limit: 10, page: 1, scope: view === 'mine' ? 'mine' : '', overdue: view === 'overdue' ? 'yes' : '', queue: ['acceptance', 'investigations', 'actions', 'approvals'].includes(view) ? view : '' });
  const query = useMemo(() => ({ ...filters, status }), [filters, status]);
  const [result, setResult] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [exporting, setExporting] = useState(false);
  const [revision, setRevision] = useState(0);
  const { showNotification } = useNotification();
  const change = ({ status: nextStatus, ...patch }) => {
    if (nextStatus !== undefined) {
      const next = new URLSearchParams(params);
      if (nextStatus) next.set('status', nextStatus);
      else next.delete('status');
      setParams(next, { replace: true });
    }
    setQuery(current => ({ ...current, ...patch, page: 1 }));
  };
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const { data } = await axios.get('/api/incidents/register', { ...getAuthConfig(), params: query, signal: controller.signal });
        if (data.total && query.page > Math.ceil(data.total / query.limit)) { setQuery(q => ({ ...q, page: Math.ceil(data.total / q.limit) })); return; }
        setResult(data);
      } catch (e) { if (!controller.signal.aborted) setError(e.response?.data?.message || 'Unable to load incidents.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, revision]);
  useEffect(() => { const refresh = () => { if (!document.hidden) setRevision(v => v + 1); }; const timer = setInterval(refresh, 30000); document.addEventListener('visibilitychange', refresh); return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); }; }, []);
  const download = async (summary = false) => { setExporting(true); try { await incidentDownload(summary ? '/api/incidents/summary.pdf' : '/api/incidents/export', summary ? 'incident-summary.pdf' : 'incident-register.csv', query); } catch (e) { showNotification(e.message, 'error'); } finally { setExporting(false); } };
  const downloadReport = async row => { setExporting(true); try { await incidentDownload('/api/incidents/' + row._id + '/report.pdf', row.incidentId + '.pdf'); } catch (e) { showNotification(e.message, 'error'); } finally { setExporting(false); } };
  return <div className="iw-page iw-register">
    <header className="iw-heading"><div><span className="ir-eyebrow">INCIDENT MANAGEMENT</span><h1>{(views[view] || views[''])[0]}</h1><p>{(views[view] || views[''])[1]}</p></div></header>
    <details className="iw-status-guide"><summary>Understand every status <span>Review → Investigate → Take action → Verify → Close</span></summary><div className="iw-status-grid">{statuses.map(status => { const info = statusInfo(status); return <article key={status}><button onClick={() => change({ status })}><StatusBadge value={info.label}>{info.label}</StatusBadge></button><strong>{info.stage}</strong><p>{info.meaning}</p><small>{info.next}</small></article>; })}</div></details>
    {view === 'reports' && <section className="iw-report-options" aria-label="Available reports"><article><FileChartColumn size={22}/><h2>Management summary</h2><p>PDF showing filtered totals by status, risk and category, including overdue work.</p><Permit action="summary"><button className="iw-secondary" disabled={exporting} onClick={() => download(true)}>Download summary PDF</button></Permit></article><article><Download size={22}/><h2>Incident register</h2><p>Download all matching records as CSV for spreadsheets, up to 5,000 records.</p><Permit action="export"><button className="iw-secondary" disabled={exporting} onClick={() => download()}>Download register CSV</button></Permit></article><article><ClipboardList size={22}/><h2>Individual incident</h2><p>Use the PDF button on any incident below, or open it and select Download PDF for its investigation, actions, approvals and history.</p><a href="#incident-register-table">Choose an incident below</a></article></section>}
    <section className="iw-card">
      <div className="iw-register-heading"><div><h2>Incident register{status && ' · ' + (status === 'Pending' ? 'Pending (awaiting triage)' : statusInfo(status).label)}</h2><p>{loading ? 'Updating records…' : error ? 'Records unavailable' : result.total + ' matching incident' + (result.total === 1 ? '' : 's')} · Select a title to review the full report</p></div>
        {status && <button type="button" className="iw-secondary" onClick={() => change({ status: '' })}>Clear status</button>}
      </div>
      <ListToolbar list={{ query, change }} searchLabel="Search incident ID, title, branch or department"
        statuses={statuses.map(value => ({ value, label: statusInfo(value).label }))}
        extraFilters={[{ key: 'category', label: 'Filter by incident type', allLabel: 'All types', options: ['Clinical', 'Safety', 'Administrative', 'Technical', 'Other'] }, { key: 'riskLevel', label: 'Filter by risk', allLabel: 'All risks', options: ['Low', 'Medium', 'High', 'Critical'] }]}
        sorts={[{ value: 'createdAt', label: 'Reported date' }, { value: 'title', label: 'Title' }, { value: 'status', label: 'Status' }, { value: 'investigationDue', label: 'Investigation due' }]}>
        <Permit action="export"><IconAction label="Export filtered incidents as CSV" disabled={exporting} onClick={() => download()} /></Permit>
        <Permit action="summary"><IconAction label="Download incident summary PDF" disabled={exporting} onClick={() => download(true)} /></Permit>
      </ListToolbar>
      <details className="iw-date-filters"><summary>Incident date range</summary><div className="iw-grid"><IncidentDateField label="From" value={query.from} onChange={from => change({ from })}/><IncidentDateField label="To" value={query.to} onChange={to => change({ to })}/></div></details>
      {error && <p role="alert" className="iw-error">{error} <button onClick={() => setRevision(v => v + 1)}>Retry</button></p>}
      <div className="iw-table-wrap" id="incident-register-table" tabIndex={0} role="region" aria-label="Incident reports"><Table className="iw-register-table" aria-busy={loading}><caption className="iw-sr-only">Incident IDs, workflow status, risk, ownership, deadlines and report downloads</caption><thead><tr>{['Incident / location', 'Status / next step', 'Risk / harm', 'Investigator / actions', 'Dates / deadline', 'Report'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>
        {loading ? <tr><td colSpan={6} className="iw-empty">Loading incidents…</td></tr> : error ? null : !result.rows.length ? <tr><td colSpan={6} className="iw-empty">No incidents match these filters. Change the search or status to see more records.</td></tr> : result.rows.map(row => {
          const info = statusInfo(row.status), deadline = incidentDeadline(row), actions = row.actions || [], completed = actions.filter(action => action.completedAt).length;
          return <tr key={row._id}><td><Link className="iw-record-id" to={'/dashboard/incidents/' + row._id}>{row.incidentId}</Link><Link className="iw-record-title" to={'/dashboard/incidents/' + row._id}>{row.title}</Link><span className="iw-type-tag">{row.category}</span><small>{row.location}{row.department ? ' · ' + row.department : ''}</small></td>
            <td><StatusBadge value={info.label}>{info.label}</StatusBadge><small className="iw-stage-label">{info.stage}</small><p className="iw-row-next">{info.next}</p></td>
            <td><RiskBadge value={row.riskLevel} /><small>Harm: {row.harmLevel || 'Unknown'}</small><small>Initial severity: {row.severity || 'Not recorded'}</small></td>
            <td><strong className="iw-owner">{row.assignedTo?.employeeName || 'Awaiting assignment'}</strong>{actions.length ? <><progress value={completed} max={actions.length} aria-label={completed + ' of ' + actions.length + ' actions completed'}/><small>{completed} of {actions.length} actions complete</small></> : <small>No actions planned yet</small>}</td>
            <td><DeadlineIndicator overdue={deadline.overdue} soon={deadline.soon}>{deadline.label}</DeadlineIndicator>{deadline.kind && <small>{deadline.kind}</small>}<small>Occurred: {incidentDate(row.dateOfIncident)}</small><small>Reported: {incidentDate(row.createdAt)}</small></td>
            <td><div className="iw-row-tools"><Link className="iw-secondary" to={'/dashboard/incidents/' + row._id} aria-label={'Open incident ' + row.incidentId}>Open<ArrowUpRight size={14}/></Link><Permit action="pdf"><button type="button" className="iw-secondary" disabled={exporting} aria-label={'Download PDF for ' + row.incidentId} onClick={() => downloadReport(row)}><Download size={14}/>PDF</button></Permit></div></td></tr>;
        })}
      </tbody></Table></div><Pagination totalRecords={error ? 0 : result.total} recordsPerPage={query.limit} currentPage={query.page} onPageChange={page => setQuery(q => ({ ...q, page }))}/>
    </section>
  </div>;
}
