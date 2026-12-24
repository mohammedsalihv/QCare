import { createElement, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { changeList, changeMetrics } from '../../utils/changeMetrics';
import { capaList, capaMetrics } from '../../utils/capaMetrics';
import { Activity, ChevronLeft, ChevronRight, ClipboardCheck, GraduationCap, Pause, Play, Clock3, Search, CircleAlert, CircleCheck } from 'lucide-react';

const incidentMetrics = [
  ['pending', 'Pending', Clock3, '?status=Pending'],
  ['investigating', 'Under investigation', Search, '?view=investigations'],
  ['overdue', 'Overdue', CircleAlert, '?view=overdue'],
  ['closed', 'Closed', CircleCheck, '?status=Closed'],
];
const motion = '(prefers-reduced-motion: reduce)';
const approved = '/dashboard/kpi?view=approved';
const onTrack = approved + '&status=on-track';
const audits = '/dashboard/audit?view=audits';
const trainingList = '/dashboard/training?view=';

function Metric({ to, label, children }) {
  return to ? <Link className="qd-metric-link" to={to} aria-label={label}>{children}</Link> : children;
}

export default function DashboardBanner({ name, loading, updated, connected, kpi, audit, training, incidents, changes, capas }) {
  const showIncidents = incidents !== undefined;
  const showChanges = changes !== undefined;
  const labels = ['Quality and safety', 'Clinical audits', 'Staff training'];
  if (showIncidents) labels.push('Incident management');
  if (showChanges) labels.push('Change management');
  if (capas !== undefined) labels.push('CAPA');
  const count = labels.length;
  const [position, setIndex] = useState(0);
  const index = position % count;
  const [paused, setPaused] = useState(() => window.matchMedia(motion).matches);
  const [hover, setHover] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const stopped = paused || hover || hidden;

  useEffect(() => {
    const preference = window.matchMedia(motion);
    const reduce = () => { if (preference.matches) setPaused(true); };
    const visibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    preference.addEventListener('change', reduce);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      preference.removeEventListener('change', reduce);
    };
  }, []);

  useEffect(() => {
    if (stopped) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % count), 8000);
    return () => window.clearInterval(timer);
  }, [stopped, count]);

  const select = next => {
    setPaused(true);
    setIndex((next + count) % count);
  };
  const stats = !loading && kpi?.stats;
  const score = stats?.total ? Math.round(stats.onTrack / stats.total * 100) : null;
  const counts = !loading && audit?.counts;
  const total = counts ? counts.reduce((sum, item) => sum + item.count, 0) : null;
  const complete = counts ? counts.find(item => item._id === 'completed')?.count ?? 0 : null;
  const staff = !loading && training;
  const compliant = staff && trainingList + 'compliant';
  const fallback = loading ? 'Loading data…' : 'Data unavailable';
  const displayCount = (summary, key) => loading ? '…' : summary?.[key]?.toLocaleString() ?? '—';
  const slides = [
    {
      theme: 'quality', tag: 'Organization overview',
      title: <>Quality &amp; safety<br />at a glance.</>,
      copy: 'Welcome back, ' + name + '. Here is how your organization is performing across quality, safety and staff readiness.',
      visual: <>
        <span className="qd-hero-orbit" aria-hidden="true" />
        <div className="qd-score-ring" style={{ '--score': (score ?? 0) * 3.6 + 'deg' }}>
          <div><Metric to={stats && onTrack} label="View approved indicators on track"><strong>{score == null ? '—' : score + '%'}</strong><span>on track</span></Metric></div>
        </div>
        <p>Approved indicator health</p>
        <small>{stats ? <><Metric to={onTrack} label="On-track reports">{stats.onTrack}</Metric> of <Metric to={approved} label="All approved reports">{stats.total}</Metric> records on track</> : fallback}</small>
      </>,
    },
    {
      theme: 'audit', tag: 'Clinical audits',
      title: <>Audit progress<br />&amp; follow-up.</>,
      copy: 'Review overdue audits with the assigned leads and agree on the next step for each open review.',
      visual: <div className="qd-audit-sheet">
        <b><ClipboardCheck size={18} /> All clinical audits</b>
        <strong><Metric to={counts && audits} label="All clinical audits">{total ?? '—'}</Metric></strong>
        <span><Metric to={counts && audits + '&status=completed'}>Completed <b>{complete ?? '—'}</b></Metric></span>
        <span><Metric to={counts && audits + '&status=overdue'}>Overdue <b>{counts ? audit.overdue.length : '—'}</b></Metric></span>
        {!counts && <small>{fallback}</small>}
      </div>,
    },
    {
      theme: 'training', tag: 'Staff readiness',
      title: <>Training &amp;<br />renewals.</>,
      copy: staff ? <><Metric to={trainingList + 'expiring'}>{staff.expiringSoon} training {staff.expiringSoon === 1 ? 'record expires' : 'records expire'} in the next 30 days</Metric>. Schedule renewals before the expiry date.</> : 'Review staff training requirements and plan renewals before records expire.',
      visual: <>
        <GraduationCap size={44} strokeWidth={1.5} />
        <strong><Metric to={compliant} label="View compliant staff">{staff?.totalStaff ? staff.complianceRate + '%' : '—'}</Metric></strong>
        <p>Training compliance</p>
        <div className="qd-training-bar" aria-hidden="true"><span style={{ width: (staff?.complianceRate || 0) + '%' }} /></div>
        <small>{staff ? <><Metric to={compliant} label="Compliant staff count">{staff.compliantCount}</Metric> of <Metric to={trainingList + 'staff'} label="All staff in training overview">{staff.totalStaff}</Metric> staff compliant</> : fallback}</small>
      </>,
    },
  ];

  if (showIncidents) slides.push({
    theme: 'incidents', tag: 'Incident management',
    title: <Link to="/dashboard/incidents"><strong>{displayCount(incidents, 'total')}</strong> Total incidents</Link>,
    copy: loading || !incidents ? fallback : 'Counts cover incidents you can view. Overdue incidents may also appear in another category.',
    visual: <dl className="qd-incident-grid">
      {incidentMetrics.map(([key, label, Icon, filter]) => <div key={key} className={'qd-incident-' + key}>
        <dt>{createElement(Icon, { size: 16, 'aria-hidden': true })}{label}</dt>
        <dd><Link to={'/dashboard/incidents' + filter} aria-label={label + ' incidents, ' + displayCount(incidents, key)}>{displayCount(incidents, key)}</Link></dd>
      </div>)}
    </dl>,
  });

  if (showChanges) slides.push({
    theme: 'changes', tag: 'Change management',
    title: <Link to={changeList()}><strong>{displayCount(changes, 'total')}</strong> Total change requests</Link>,
    copy: loading || !changes ? fallback : 'Select a status to review matching requests. The total includes drafts.',
    visual: <dl className="qd-incident-grid">
      {changeMetrics.map(([key, label, Icon]) => <div key={key} className={'qd-change-' + key}>
        <dt>{createElement(Icon, { size: 16, 'aria-hidden': true })}{label}</dt>
        <dd><Link to={changeList(label)} aria-label={label + ' change requests, ' + displayCount(changes, key)}>{displayCount(changes, key)}</Link></dd>
      </div>)}
    </dl>,
  });

  if (capas !== undefined) slides.push({
    theme: 'capa', tag: 'Corrective & preventive actions',
    title: <Link to={capaList()}><strong>{displayCount(capas, 'total')}</strong> Total CAPAs</Link>,
    copy: loading || !capas ? fallback : 'In Progress includes review and verification. Overdue CAPAs can also be open or in progress.',
    visual: <dl className="qd-incident-grid">
      {capaMetrics.map(([key, label, Icon]) => <div key={key} className={'qd-capa-' + key}>
        <dt>{createElement(Icon, { size: 16, 'aria-hidden': true })}{label}</dt>
        <dd><Link to={capaList(label)} aria-label={label + ' CAPAs, ' + displayCount(capas, key)}>{displayCount(capas, key)}</Link></dd>
      </div>)}
    </dl>,
  });

  return <section className="qd-banner" aria-label="Dashboard highlights" aria-roledescription="carousel"
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)}
    onFocus={event => { if (event.target.matches(':focus-visible')) setPaused(true); }}>
    <div className="qd-banner-stack" aria-live={paused ? 'polite' : 'off'}>
      {slides.map(({ theme, tag, title, copy, visual }, i) =>
        <div key={theme} className={'qd-hero qd-banner-' + theme} role="group" aria-roledescription="slide"
          aria-label={(i + 1) + ' of ' + count} aria-hidden={index !== i} inert={index !== i}>
          <div className="qd-hero-copy">
            <span className="qd-hero-tag"><span />{tag}</span>
            <h2>{title}</h2><p>{copy}</p>
          </div>
          <div className="qd-hero-score">{visual}</div>
        </div>
      )}
    </div>
    <div className="qd-banner-footer">
      <div className="qd-hero-meta" role="status"><Activity size={15} />
        {loading ? 'Gathering the latest statistics' : connected}
        {!loading && updated && <span>Checked {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
      </div>
      <div className="qd-banner-controls">
        <button type="button" aria-label={paused ? 'Play slides' : 'Pause slides'} onClick={() => { setHover(false); setPaused(!paused); }}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
        <button type="button" aria-label="Previous slide" onClick={() => select(index - 1)}><ChevronLeft size={18} /></button>
        {labels.map((label, i) => <button key={label} type="button" aria-label={label} aria-current={i === index} onClick={() => select(i)}><span /></button>)}
        <button type="button" aria-label="Next slide" onClick={() => select(index + 1)}><ChevronRight size={18} /></button>
      </div>
    </div>
  </section>;
}
