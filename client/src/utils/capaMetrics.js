import { Clock3, ListChecks, CircleAlert, CircleCheck } from 'lucide-react';

export const capaMetrics = [
  ['open', 'Open', Clock3],
  ['inProgress', 'In Progress', ListChecks],
  ['overdue', 'Overdue', CircleAlert],
  ['closed', 'Closed', CircleCheck],
];

export const capaList = status => '/dashboard/capa' +
  (status ? '?status=' + encodeURIComponent(status) : '');
