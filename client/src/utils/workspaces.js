export const workspaces = [
  { name: 'Measure & improve', description: 'Indicators, audits and improvement actions', links: [
    ['Indicators & submissions', 'kpi'], ['Clinical audits', 'audit'], ['Corrective actions', 'capa'], ['Change requests', 'change-management'], ['Deviations', 'deviations'], ['Reports', 'report-generator'],
  ] },
  { name: 'Safety & experience', description: 'Report, investigate and learn', links: [
    ['Incidents', 'incidents'], ['Risk register', 'risks'], ['Patient experience', 'experience'], ['Infection prevention', 'ipc'], ['Medication safety', 'meds'], ['Facilities & safety', 'fms'],
  ] },
  { name: 'Assurance & evidence', description: 'Requirements, documents and readiness', links: [
    ['OPPE · Ongoing Professional Practice Evaluation', 'oppe'],
    ['Compliance', 'compliance'], ['Evidence & documents', 'documents'], ['Training & competency', 'training'], ['Medical affairs', 'cp'], ['Clinical privileges', 'clinical-privileges'], ['Clinical staff & licences', 'physician-demography'], ['Suppliers', 'supplier'], ['Equipment', 'equipment'],
  ] },
  { name: 'People & administration', description: 'Organization, access and configuration', admin: true, links: [
    ['People', 'users'], ['Departments', 'departments'], ['Contacts', 'contact-master'], ['Locations', 'location-types'], ['Specialties', 'speciality-master'], ['Designations', 'designation-master'], ['Credentials', 'mall-credential'], ['Roles', 'application-roles'], ['Assignments', 'user-assignment'], ['Password management', 'password-management'], ['Audit log', 'audit-log'], ['Mail history', 'mail-log'], ['Settings', 'settings'],
  ] },
];
export const workspacePath = (slug) => `/dashboard/${slug}`;
// Menu availability only. Existing routes and permissions remain independent.
const comingSoon = new Set([
  'deviations', 'experience', 'risks', 'ipc', 'meds', 'cp', 'supplier', 'equipment',
  'mall-credential', 'user-assignment', 'password-management', 'mail-log',
]);
export const isComingSoon = slug => comingSoon.has(slug);
const searchAliases = {
  'audit-log': 'activity history system logs',
  kpi: 'kpi key performance indicator numerator denominator rate data submission',
  'key-performance-indicator': 'kpi key performance indicator management definition target',
  documents: 'evidence policy procedure document library',
  capa: 'capa corrective preventive action improvement',
  ipc: 'ipc infection prevention control',
  'physician-demography': 'doctor nurse allied health clinical staff licence license registration verification renewal',
};
export const normalizeToolSearch = (value) => value.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
export const matchesToolSearch = (query, label, slug, group = '') => {
  const words = normalizeToolSearch(query).split(/\s+/).filter(Boolean);
  const text = normalizeToolSearch(`${label} ${slug} ${group} ${searchAliases[slug] || ''}`);
  return words.length > 0 && words.every(word => text.includes(word));
};
export const availableWorkspaces = (role) => workspaces.filter(group => !group.admin || ['admin', 'superadmin'].includes(role?.toLowerCase()));
