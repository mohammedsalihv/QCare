import { Clock3, CircleCheck, CircleX, ListChecks } from 'lucide-react';

export const changeMetrics = [
  ['pending', 'Pending Approval', Clock3],
  ['approved', 'Approved', CircleCheck],
  ['rejected', 'Rejected', CircleX],
  ['implemented', 'Implemented', ListChecks],
];

export const changeList = status => '/dashboard/change-management' +
  (status ? '?status=' + encodeURIComponent(status) : '');
