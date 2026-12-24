import { Link } from 'react-router-dom';
import Permit from '../Permit';
import { RequiredMark, StatusBadge } from '../Indicators';
import Table from '../Table';
import TableToolbar from '../TableToolbar';
import Select from './../Select';
import CompactSearch from './../CompactSearch';
import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import ImportReportDetails from './ImportReportDetails';
import { periodOrder, statusLabel, targetLabel, valueLabel } from '../../utils/kpiDisplay';

export default function KPIReports({ allPeriods, onTrack, records, period, year, reviewOnly, canManage, busy, onReview, onReturn, onSelect }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [returning, setReturning] = useState('');
  const [reason, setReason] = useState('');
  const periodRecords = allPeriods
    ? records.filter(item => item.validationStatus === 'Approved' && (!onTrack || item.status === 'on-track'))
    : records.filter(item => item.reportingPeriod === period && Number(item.reportingYear) === Number(year));
  const visible = periodRecords.filter(item => (!reviewOnly || ['Pending Validation', 'Pending Approval'].includes(item.validationStatus)) && (!status || item.validationStatus === status) && (item.indicatorName + ' ' + item.indicatorCode + ' ' + (item.owner || '')).toLowerCase().includes(search.toLowerCase()));
  const dateLabel = value => value ? new Date(value).toLocaleString() : '—';
  return <section className="ki-panel"><h2>{allPeriods ? (onTrack ? 'On-track approved reports · All periods' : 'Approved reports · All periods') : <>{reviewOnly ? 'Review queue' : 'Period reports'} · {period} {year}</>}</h2><p>{reviewOnly ? 'Check the source details and counts, validate the report, then approve it. Return incorrect data with a clear explanation.' : 'Search results, inspect the calculation and compare approved history for the same indicator.'}</p>
    <TableToolbar><CompactSearch aria-label="Search period reports" placeholder="Search name, code or owner" value={search} onChange={event => setSearch(event.target.value)} />{allPeriods ? <Link className="qi-settings" to={onTrack ? '/dashboard/kpi?view=approved' : '/dashboard/kpi?view=approved&status=on-track'}>{onTrack ? 'Show all approved' : 'On track only'}</Link> : <Select compact aria-label="Filter review status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All review statuses</option>{(reviewOnly ? ['Pending Validation', 'Pending Approval'] : ['Draft', 'Pending Validation', 'Pending Approval', 'Approved']).map(value => <option key={value}>{value}</option>)}</Select>}<span>{visible.length} reports</span></TableToolbar>
    <div className="ki-report-list">{visible.map(item => {
      const history = records.filter(row => row.indicatorCode === item.indicatorCode && row.validationStatus === 'Approved').sort((a, b) => periodOrder(a) - periodOrder(b));
      const chart = history.map(row => ({ period: row.reportingPeriod + ' ' + row.reportingYear, Result: row.calculatedValue, Target: row.target }));
      return <article key={item._id} className="ki-report"><div className="ki-section-head"><div><small>{allPeriods && item.reportingPeriod + " " + item.reportingYear + " · "}{item.indicatorCode} · {item.owner || 'No owner assigned'}</small><h3>{item.indicatorName}</h3></div><span className="ki-badge"><StatusBadge value={item.validationStatus} />{item.rejectionReason ? ' · Returned' : ''}</span></div>
        <div className="ki-result-row"><div><small>Result</small><strong>{valueLabel(item.calculatedValue, item)}</strong></div><div><small>Target</small><strong>{targetLabel(item)}</strong></div><span className={'ki-badge ' + item.status}>{item.validationStatus === 'Draft' && !item.submittedBy ? 'Awaiting data' : statusLabel(item.status)}{item.validationStatus !== 'Approved' && item.submittedBy ? ' · Provisional' : ''}</span></div>
        {item.rejectionReason && <p className="qi-notice">Correction requested: {item.rejectionReason}</p>}
        <details className="ki-details"><summary>Calculation, source details and history</summary><dl><dt>Counts</dt><dd>{item.numerator} ÷ {item.denominator} × {item.calculationRule?.multiplier || item.importRule?.multiplier || 100}</dd><dt>Numerator</dt><dd>{item.numeratorDesc || 'Not documented'}</dd><dt>Denominator</dt><dd>{item.denominatorDesc || 'Not documented'}</dd><dt>Data source</dt><dd>{item.dataSource || 'Not documented'}</dd><dt>Exclusions</dt><dd>{item.exclusions || 'Not documented'}</dd><dt>Validated</dt><dd>{item.validatedBy?.employeeName || '—'} · {dateLabel(item.validatedDate)}</dd><dt>Approved</dt><dd>{item.approvedBy?.employeeName || '—'} · {dateLabel(item.approvedDate)}</dd></dl><ImportReportDetails report={item} />
        <h4>Approved history · {item.unit || 'result'}</h4>{history.length > 1 && <div className="ki-history-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="period" /><YAxis /><Tooltip /><Legend /><Line dataKey="Result" stroke="#16745b" strokeWidth={2} isAnimationActive={false} connectNulls={false} /><Line dataKey="Target" stroke="#b7791f" strokeDasharray="5 5" isAnimationActive={false} connectNulls={false} /></LineChart></ResponsiveContainer></div>}
        {history.length ? <div className="ki-table-scroll"><Table><caption className="ki-visually-hidden">Approved history for {item.indicatorName}</caption><thead><tr><th>Period</th><th>Result</th><th>Target</th><th>Performance</th></tr></thead><tbody>{history.map(row => <tr key={row._id}><td>{row.reportingPeriod} {row.reportingYear}</td><td>{valueLabel(row.calculatedValue, row)}</td><td>{targetLabel(row)}</td><td><StatusBadge value={statusLabel(row.status)} /></td></tr>)}</tbody></Table></div> : <p>No approved history yet.</p>}</details>
        <div className="ki-buttons">{reviewOnly && canManage && <><Permit action={item.validationStatus === 'Pending Validation' ? 'validate' : 'publish'}><button className="qi-settings" disabled={busy} onClick={() => onReview(item)}>{item.validationStatus === 'Pending Validation' ? 'Validate data' : 'Approve report'}</button></Permit>{item.validationStatus === 'Pending Validation' && <Permit action="validate"><button className="qi-settings" disabled={busy} onClick={() => { setReturning(item._id); setReason(''); }}>Return for correction</button></Permit>}</>}{!reviewOnly && <button className="qi-settings" disabled={busy} onClick={() => onSelect(item.indicatorCode, item)}>Open indicator</button>}</div>
        {returning === item._id && <form className="ki-form" onSubmit={async event => { event.preventDefault(); if (await onReturn(item, reason)) { setReturning(''); setReason(''); } }}><label><span className="qc-field-caption">What needs correcting? <RequiredMark /></span><textarea value={reason} onChange={event => setReason(event.target.value)} required maxLength="2000" disabled={busy} /></label><div className="ki-buttons"><button className="qi-settings" type="button" disabled={busy} onClick={() => setReturning('')}>Cancel</button><Permit action="validate"><button className="qi-settings" disabled={busy || !reason.trim()}>Send feedback</button></Permit></div></form>}
      </article>;
    })}</div>{!visible.length && <p className="qi-empty">No reports match these filters.</p>}
  </section>;
}
