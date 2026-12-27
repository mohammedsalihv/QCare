const routes = {
  incidents: { 'audit-log':'history', routing:'routing', export:'export', 'summary.pdf':'summary', 'report.pdf':'pdf', evidence:'evidence' },
  kpi: { 'submit-data':'entry', notifications:'alerts', actions:'actions', validate:'validate', approve:'publish', submit:'submit', excel:'excel' },
  'physician-demography': { renew:'renew', certificate:'certificate' },
  users: { 'toggle-status':'status' },
  settings: { 'ldap-sync':'sync' },
  equipment: { assets:'assets', maintenance:'maintenance' },
  experience: { complaints:'complaints', generate:'surveys', acknowledge:'acknowledge', resolve:'resolve', escalate:'escalate' },
  training: { records:'records', framework:'framework' },
  meds: { errors:'errors', 'high-alert':'highAlert', waste:'waste', audits:'audits' },
  ipc: { surveillance:'surveillance', 'hand-hygiene':'hygiene', outbreaks:'outbreak', checklists:'checklist' },
  compliance: { acknowledge:'acknowledge' },
  risks: { review:'review', close:'close' },
  documents: { access:'access', reading:'reading', delegate:'delegate' },
};
const commands = {
  accept:'accept', assign:'assign', route:'assign', requestOpinion:'requestOpinion', respondOpinion:'respondOpinion',
  start:'investigate', investigate:'investigate', addAction:'plan', editAction:'plan', completeAction:'completeAction',
  approvePlan:'approvePlan', comment:'comment', requestClosure:'requestClosure', close:'close', return:'close',
  reopen:'reopen', reject:'reject', duplicate:'reject',
};
function moduleTaskFor(page, req, action) {
  const path = req.originalUrl.split('?')[0].toLowerCase().replace(/\/+$/, '');
  const end = path.split('/').pop();
  const body = req.body || {};
  const status = body.status ?? body.$set?.status;
  if (action === 'view') return page === 'incidents' && end === 'audit-log' ? 'history' : null;
  if (page === 'oppe' && req.method === 'PATCH') return body.command;
  if (page === 'incidents') {
    if (req.method === 'PATCH' || end === 'workflow') return commands[body.command];
    if (path.includes('/attachments/')) return 'attachments';
  }
  if (page === 'audit') {
    if (action === 'download') return end === 'pdf' ? 'pdf' : 'files';
    if (action === 'approve') return end === 'review' ? 'review' : 'scheduleReview';
    if (path.includes('/templates')) return { add:'templates', edit:'templateEdit', delete:'templateDelete' }[action];
    if (action === 'delete') return 'scheduleDelete';
    if (path.includes('/actions')) return action === 'add' ? 'assign' : 'followup';
    if (action === 'add') return path.includes('/evidence/') ? 'evidence' : 'schedule';
    return ['start','findings','complete'].includes(end) ? 'assessment' : 'scheduleEdit';
  }
  if (page === 'documents') {
    if (action === 'download') return path.endsWith('/report/download') ? 'report' : 'file';
    if (action === 'approve') return body.command === 'publish' ? 'publish' : 'review';
    if (end === 'actions' && ['submit','archive'].includes(body.command)) return body.command;
  }
  if (page === 'kpi' && path === '/api/kpi' && action === 'add') return 'definition';
  if (page === 'kpi' && path.includes('/rule/')) return 'rules';
  if (page === 'settings' && end !== 'ldap-sync') return 'configure';
  if (page === 'clinical-privileges' && action === 'approve') return body.decision === 'reject' ? 'rejectRequest' : 'approveRequest';
  if (page === 'change-management' && action === 'approve') return status === 'Rejected' ? 'reject' : 'accept';
  if (page === 'supplier' && action === 'approve') return status === 'Blacklisted' ? 'blacklist' : 'accept';
  if (page === 'capa') return ({'Under Review':'submit', Closed:'verify'})[status];
  if (page === 'deviations') return ({'Under Investigation':'investigate', 'CAPA Linked':'link', Closed:'close'})[status];
  if (page === 'risks' && status === 'closed') return 'close';
  if (['designation-master','speciality-master'].includes(page) && status !== undefined && action === 'edit') return 'status';
  return routes[page]?.[end];
}
module.exports = moduleTaskFor;
