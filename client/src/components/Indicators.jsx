import { AlertTriangle, CheckCircle2, Clock3, CircleDashed, Eye, CircleAlert, Activity } from 'lucide-react';
import palette from '../../../server/utils/statusPalette.json';

const icons = { success: CheckCircle2, danger: CircleAlert, urgent: AlertTriangle, warning: Clock3, info: Activity, review: Eye, neutral: CircleDashed };
const tones = new Map(Object.entries(palette).flatMap(([tone, group]) =>
  group.values.split('|').map(value => [value, tone])
));

export function StatusBadge({ value, children }) {
  const key = String(value ?? '').trim().toLowerCase().replace(/[-_\s]+/g, ' ');
  const tone = tones.get(key) || 'neutral';
  const { ink, background } = palette[tone];
  const Icon = icons[tone];
  return <span className="qc-indicator" style={{ color: ink, backgroundColor: background }}>
    <Icon size={13} aria-hidden="true" />
    {children ?? (key ? String(value).trim().replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase()) : 'Not recorded')}
  </span>;
}

export function RiskBadge({ value }) {
  return <StatusBadge value={value}>{value || 'Not assessed'}</StatusBadge>;
}

export function PriorityBadge({ value }) {
  return <StatusBadge value={value}>{value ? value + ' priority' : 'No priority'}</StatusBadge>;
}

export function RequiredMark() {
  return <span className="qc-required" title="Required">*<span className="sr-only"> Required</span></span>;
}

export function DeadlineIndicator({ overdue, soon, children }) {
  if (!overdue && !soon) return <strong>{children}</strong>;
  return <StatusBadge value={overdue ? 'overdue' : 'due soon'}>{overdue ? 'Overdue' : 'Due soon'} · {children}</StatusBadge>;
}
