const mongoose = require('mongoose');
const { moduleFor, modules } = require('./requestAudit');
const { ROLES, normalizeRole } = require('./roles');

const Visibility = mongoose.model('ModuleVisibility', new mongoose.Schema({
  _id: String,
  hidden: [String],
  denied: [String],
  revision: Number,
  updatedBy: mongoose.Schema.Types.ObjectId,
}, { timestamps: true }));

const pages = new Set([...modules.map(m => m.pages[0]).filter(Boolean), 'audit-log', 'mail-log']);
function validRules(rules) {
  return Array.isArray(rules) && rules.length <= 500 && rules.every(rule => {
    if (typeof rule !== 'string') return false;
    const [role, page] = rule.split(':');
    return role !== 'SuperAdmin' && ROLES.includes(role) && pages.has(page) &&
      page !== 'user-assignment' && rule === role + ':' + page;
  });
}

function apiPage(path, method) {
  const url = path.split('?')[0].toLowerCase().replace(/\/+$/, '');
  if (/^\/api\/users\/(profile|directory)(\/|$)/.test(url) || url === '/api/settings/module-visibility') return;
  // Read-only master lists populate selectors throughout the portal.
  if (['GET', 'HEAD'].includes(method) && /^\/api\/(departments|specialties|locations|designations)$/.test(url)) return;
  if (url === '/api/settings/mail-logs') return 'mail-log';
  if (url === '/api/settings/audit-logs' || url.startsWith('/api/audit-events')) return 'audit-log';
  return moduleFor(url)?.pages[0];
}

async function checkAccess(req, res, next) {
  const role = normalizeRole(req.user.role);
  if (role === 'SuperAdmin') return next();
  const page = apiPage(req.originalUrl || '', req.method);
  if (!page || !pages.has(page)) return next();
  try {
    const saved = await Visibility.findById('workspace', 'denied').lean();
    const blocked = slug => saved?.denied?.includes(role + ':' + slug);
    if (blocked(page)) return res.status(403).json({ message: 'Module access is disabled for your role.' });
    req.moduleBlocked = blocked;
  } catch {
    return res.status(503).json({ message: 'Unable to verify module access.' });
  }
  next();
}
module.exports = { Visibility, validRules, checkAccess, apiPage };
