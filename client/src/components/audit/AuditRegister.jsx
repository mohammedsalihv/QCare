import Permit from '../Permit';
import Table from '../Table';
import TableToolbar from '../TableToolbar';
import CompactSearch from './../CompactSearch';
import AuditRequester from './AuditRequester';
import React from 'react';
import { ArrowUpRight, CalendarDays, ClipboardList, FileDown, MapPin, Search, Pencil, Trash2, X } from 'lucide-react';
import AuditConcernedPeople from './AuditConcernedPeople';
import Select from '../Select';
import { auditSessions, sessionTime } from './auditSchedule';
import { auditStatus, canEditScheduledAudit, dateLabel, departmentsLabel, statusLabels } from './auditPresentation';
import { StandardBadge, StatusBadge } from './AuditBadges';

export default function AuditRegister({ audits, search, status, setSearch, setStatus, onOpen, onDownload, onDelete, onEditSchedule, canEdit, busy, canManage, canUpdateSchedule = () => canManage }) {
  return <section className="ca-panel ca-register">
    <div className="ca-panel-heading"><div><p className="ca-eyebrow">Audit register</p><h2>Audit schedule & results</h2><p>Manage upcoming visits, assessment progress and completed reviews.</p></div><span className="ca-count">{audits.length} audit{audits.length !== 1 ? 's' : ''}</span></div>
    <TableToolbar><label className="ca-search"><CompactSearch aria-label="Search audits" placeholder="Search audits, locations or people…" value={search} onChange={event => setSearch(event.target.value)} />{search && <button aria-label="Clear audit search" onClick={() => setSearch('')}><X size={15} /></button>}</label><Select compact aria-label="Filter audit status" className="ca-filter" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{['schedule-rejected', 'pending-approval', 'scheduled', 'in-progress', 'pending-review', 'completed', 'overdue'].map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</Select></TableToolbar>
    {!audits.length ? <div className="ca-empty"><span className="ca-empty-icon"><ClipboardList size={27} /></span><h3>No audits found</h3><p>{search || status ? 'Try another search or clear the status filter.' : 'Schedule your first audit to start tracking quality and compliance.'}</p></div> : <div className="ca-table-wrap"><Table className="ca-audit-table"><thead><tr><th>Audit & standard</th><th>Location & department</th><th>Dates & time</th><th>Status</th><th>Assessment</th><th className="ca-align-right">Actions</th></tr></thead><tbody>{audits.map(audit => {
      const slots = auditSessions(audit), first = slots[0], coverage = Math.max(0, Math.min(100, audit.coverage || 0));
      return <tr key={audit._id}>
        <td className="ca-audit-name"><div className="ca-row-title"><span className="ca-row-icon"><ClipboardList size={18} /></span><div><h3>{audit.auditTitle}</h3><StandardBadge standard={audit.standard} /></div></div><p className="ca-small ca-row-auditor">Auditor: {audit.auditorName || audit.auditor?.employeeName || 'Not specified'}</p><AuditRequester audit={audit}/></td>
        <td data-label="Location"><p className="ca-cell-primary"><MapPin size={13} />{audit.location?.name || 'Not specified'}</p><p className="ca-small">Departments: {departmentsLabel(audit)}</p><AuditConcernedPeople audit={audit} /></td>
        <td data-label="Schedule">{audit.status === 'pending-approval' && <span className="ca-date-count">Proposed · approval pending</span>}<p className="ca-cell-primary"><CalendarDays size={13} />{dateLabel(first.startAt)}</p><p className="ca-small">{first.endAt ? `${sessionTime(first.startAt)}–${sessionTime(first.endAt)} · Dubai` : 'Time not specified'}</p>{slots.length > 1 && <span className="ca-date-count">+{slots.length - 1} more date/time{slots.length > 2 ? 's' : ''}</span>}</td>
        <td data-label="Status"><StatusBadge status={auditStatus(audit)} /></td>
        <td data-label="Assessment"><div className="ca-progress-label"><strong>{audit.status === 'completed' && !coverage ? '—' : `${coverage}%`}</strong><span>coverage</span></div><div className="ca-progress-track"><span style={{ width: `${coverage}%` }} /></div><p className="ca-small">{audit.overallScore == null || ['pending-approval', 'scheduled', 'overdue'].includes(audit.status) ? 'Not scored yet' : `${audit.overallScore}% compliance`}</p></td>
        <td className="ca-row-actions"><button disabled={busy} className="ca-button ca-secondary ca-compact" onClick={() => onOpen(audit)}>{['pending-approval', 'schedule-rejected'].includes(audit.status) ? (canManage ? 'Review schedule' : 'View request') : audit.status === 'pending-review' ? 'Review audit' : audit.status === 'completed' || !canEdit(audit) ? 'View audit' : 'Start / continue'}<ArrowUpRight size={14} /></button><Permit action="pdf"><button className="ca-icon-button" disabled={busy} title="PDF report" aria-label={`Download PDF for ${audit.auditTitle}`} onClick={() => onDownload(audit)}><FileDown size={17} /></button></Permit>{canUpdateSchedule(audit) && canEditScheduledAudit(audit) && <Permit action="scheduleEdit"><button className="ca-icon-button" disabled={busy} title="Edit scheduled audit" aria-label={`Edit scheduled audit ${audit.auditTitle}`} onClick={() => onEditSchedule(audit)}><Pencil size={17} /></button></Permit>}{canManage && <Permit action="scheduleDelete"><button className="ca-icon-button ca-delete-audit" disabled={busy} title="Delete audit" aria-label={`Delete audit ${audit.auditTitle}`} onClick={() => onDelete(audit)}><Trash2 size={17} /></button></Permit>}</td>
      </tr>;
    })}</tbody></Table></div>}
  </section>;
}
