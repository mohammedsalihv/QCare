import modules from '../../../server/utils/auditModules.json';

const menuPages = new Set(['incidents', 'clinical-privileges', 'audit', 'documents', 'kpi', 'key-performance-indicator',
  'indicator-settings', 'risks', 'training', 'experience', 'complaints', 'ipc', 'meds', 'fms', 'cp', 'settings']);

export function canViewAudit(module, role) {
  const key = role?.toLowerCase();
  return Boolean(module && (key === 'admin' || key === 'superadmin' || (key === 'qualitymanager' && !module.adminOnly)));
}

export function auditModuleFor(pathname, role) {
  const page = pathname.split('/')[2];
  const current = modules.find(item => item.pages.includes(page));
  if (!pathname.startsWith('/dashboard/') || !canViewAudit(current, role)) return null;
  return { ...current, hasMenu: menuPages.has(page) };
}
