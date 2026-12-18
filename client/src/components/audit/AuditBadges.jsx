import { StatusBadge as Indicator } from '../Indicators';
import { statusLabels } from './auditPresentation';
export function StatusBadge({ status, label }) { return <Indicator value={status}>{label || statusLabels[status] || status}</Indicator>; }
export function StandardBadge({ standard }) { return <span className="ca-standard" data-standard={standard}>{standard === 'internal' ? 'Internal' : standard}</span>; }
