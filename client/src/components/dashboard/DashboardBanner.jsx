import { useEffect, useState } from 'react';
import { Activity, ChevronLeft, ChevronRight, ClipboardCheck, GraduationCap, Pause, Play } from 'lucide-react';

const labels = ['Quality and safety', 'Clinical audits', 'Staff training'];
const motion = '(prefers-reduced-motion: reduce)';

export default function DashboardBanner({ name, loading, updated, connected, kpi, audit, training }) {
  const [index, setIndex] = useState(0);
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
    const timer = window.setInterval(() => setIndex(i => (i + 1) % labels.length), 8000);
    return () => window.clearInterval(timer);
  }, [stopped]);

  const select = next => {
    setPaused(true);
    setIndex((next + labels.length) % labels.length);
  };
  const stats = !loading && kpi?.stats;
  const score = stats?.total ? Math.round(stats.onTrack / stats.total * 100) : null;
  const counts = !loading && audit?.counts;
  const total = counts ? counts.reduce((sum, item) => sum + item.count, 0) : null;
  const complete = counts ? counts.find(item => item._id === 'completed')?.count ?? 0 : null;
  const staff = !loading && training;
  const fallback = loading ? 'Loading data…' : 'Data unavailable';
  const slides = [
    {
      theme: 'quality', tag: 'Organization overview',
      title: <>Quality &amp; safety<br />at a glance.</>,
      copy: 'Welcome back, ' + name + '. Here is how your organization is performing across quality, safety and staff readiness.',
      visual: <>
        <span className="qd-hero-orbit" aria-hidden="true" />
        <div className="qd-score-ring" style={{ '--score': (score ?? 0) * 3.6 + 'deg' }}>
          <div><strong>{score == null ? '—' : score + '%'}</strong><span>on track</span></div>
        </div>
        <p>Approved indicator health</p>
        <small>{stats ? stats.onTrack + ' of ' + stats.total + ' records on track' : fallback}</small>
      </>,
    },
    {
      theme: 'audit', tag: 'Clinical audits',
      title: <>Audit progress<br />&amp; follow-up.</>,
      copy: 'Review overdue audits with the assigned leads and agree on the next step for each open review.',
      visual: <div className="qd-audit-sheet">
        <b><ClipboardCheck size={18} /> All clinical audits</b>
        <strong>{total ?? '—'}</strong>
        <span>Completed <b>{complete ?? '—'}</b></span>
        <span>Overdue <b>{counts ? audit.overdue.length : '—'}</b></span>
        {!counts && <small>{fallback}</small>}
      </div>,
    },
    {
      theme: 'training', tag: 'Staff readiness',
      title: <>Training &amp;<br />renewals.</>,
      copy: staff ? staff.expiringSoon + ' training ' + (staff.expiringSoon === 1 ? 'record expires' : 'records expire') + ' in the next 30 days. Schedule renewals before the expiry date.' : 'Review staff training requirements and plan renewals before records expire.',
      visual: <>
        <GraduationCap size={44} strokeWidth={1.5} />
        <strong>{staff?.totalStaff ? staff.complianceRate + '%' : '—'}</strong>
        <p>Training compliance</p>
        <div className="qd-training-bar" aria-hidden="true"><span style={{ width: (staff?.complianceRate || 0) + '%' }} /></div>
        <small>{staff ? staff.compliantCount + ' of ' + staff.totalStaff + ' staff compliant' : fallback}</small>
      </>,
    },
  ];

  return <section className="qd-banner" aria-label="Dashboard highlights" aria-roledescription="carousel"
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)}
    onFocus={event => { if (event.target.matches(':focus-visible')) setPaused(true); }}>
    <div className="qd-banner-stack" aria-live={paused ? 'polite' : 'off'}>
      {slides.map(({ theme, tag, title, copy, visual }, i) =>
        <div key={theme} className={'qd-hero qd-banner-' + theme} role="group" aria-roledescription="slide"
          aria-label={(i + 1) + ' of ' + labels.length} aria-hidden={index !== i}>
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
