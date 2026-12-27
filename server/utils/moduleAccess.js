const mongoose = require('mongoose');
const { moduleFor, modules } = require('./requestAudit');
const { normalizeRole } = require('./roles');
const { effectiveRules, validRule } = require('./modulePolicy');
const moduleTaskFor = require('./moduleTaskFor');
const tasks = require('./moduleTasks.json');

const Visibility = mongoose.model('ModuleVisibility', new mongoose.Schema({
  _id: String,
  hidden: [String],
  denied: [String],
  exceptions: { type: mongoose.Schema.Types.Mixed, default: {} },
  revision: Number,
  updatedBy: mongoose.Schema.Types.ObjectId,
}, { timestamps: true }));

const pages = new Set([...modules.map(m => m.pages[0]).filter(Boolean), 'audit-log', 'mail-log', 'oppe']);
function validRules(rules) {
  return Array.isArray(rules) && rules.length <= 1500 && rules.every(validRule);
}

// Workflow commands share endpoints. Decisions must not inherit ordinary edit rights.
function requiredActions(page, req) {
  const path = req.originalUrl.split('?')[0].toLowerCase().replace(/\/+$/, '');
  const { method, body = {} } = req;
  if (['GET', 'HEAD'].includes(method)) {
    if (page === 'documents' && !path.endsWith('/report/download') && req.query?.download !== 'true') return ['view'];
    if (page === 'clinical-privileges' && path.includes('/documents/')) return ['download'];
    return /\/(export|download|attachments|evidence|certificate|pdf)(\/|$)|\.pdf$/.test(path)
      ? ['download'] : ['view'];
  }
  if (page === 'oppe' && path.startsWith('/api/oppe')) {
    if (method === 'PATCH' && ['submit','assign'].includes(body?.command)) return ['view', 'add'];
    if (method === 'PATCH') return ['view', ['approve', 'return'].includes(body?.command) ? 'approve' : 'edit'];
    if (method === 'POST') return ['view', 'add'];
  }
  if (method === 'DELETE') return ['delete'];
  if (page === 'settings') return ['edit'];
  if (page === 'incidents' && (method === 'PATCH' || path.endsWith('/workflow'))) {
    if (['accept','approvePlan','reject','close','return','duplicate'].includes(body?.command)) return ['approve'];
    return ['edit'];
  }
  if (page === 'documents' && path.endsWith('/actions')) {
    return ['approve','return','publish'].includes(body?.command) ? ['approve'] : ['edit'];
  }
  const status = body?.status ?? body?.$set?.status;
  if (page === 'risks' && (['closed','accepted'].includes(status) || body?.reviews || body?.closedBy)) {
    return [method === 'POST' ? 'add' : 'edit', 'approve'];
  }
  if (['change-management','supplier'].includes(page) && ['Approved','Rejected','Blacklisted'].includes(status)) {
    if (method === 'POST') return ['add','approve'];
    return Object.keys(body).some(k => !['status','rejectionReason','remarks'].includes(k)) ? ['edit','approve'] : ['approve'];
  }
  if (/\/(schedule-approval|review|approve|validate|verify|endorse|close)$/.test(path)) return ['approve'];
  if (path.endsWith('/preview')) return ['view'];
  if (method !== 'POST' || /\/(renew|certificate|acknowledge|delegate|reading|respond|helpful|feedback|submit)$/.test(path)) return ['edit'];
  if (page === 'incidents' && path.endsWith('/evidence')) return ['edit'];
  return ['add'];
}

function apiPage(path, method) {
  const url = path.split('?')[0].toLowerCase().replace(/\/+$/, '');
  if (/^\/api\/users\/(profile|directory)(\/|$)/.test(url) || url === '/api/settings/module-visibility') return;
  // Read-only master lists populate selectors throughout the portal.
  if (['GET', 'HEAD'].includes(method) && /^\/api\/(departments|specialties|locations|designations)$/.test(url)) return;
  if (url === '/api/settings/mail-logs') return 'mail-log';
  if (url === '/api/settings/audit-logs' || url.startsWith('/api/audit-events')) return 'audit-log';
  const slug = moduleFor(url)?.pages[0];
  return slug === 'ooppe' ? 'oppe' : slug;
}

async function checkAccess(req, res, next) {
  const role = normalizeRole(req.user.role);
  if (role === 'SuperAdmin') return next();
  const url = req.originalUrl || '';
  const page = apiPage(url, req.method);
  const lookup = !page && /^\/api\/(departments|locations|specialties|designations)\/?($|\?)/i.test(url);
  const target = lookup ? apiPage(url, 'POST') : page;
  if (!target || !pages.has(target)) return next();
  try {
    const saved = await Visibility.findById('workspace', 'denied exceptions.' + req.user._id).lean();
    const rules = new Set(effectiveRules(saved, req.user));
    const blocked = slug => rules.has(role + ':' + slug);
    if (!lookup && blocked(page)) return res.status(403).json({ message: 'Module access is disabled for your role.' });
    const denied = requiredActions(target, req).find(action => {
      const task = moduleTaskFor(target, req, action);
      return blocked(target + ':' + action) ||
        (tasks[target]?.[task]?.[0] === action && blocked(target + ':' + task));
    });
    if (denied) return res.status(403).json({ message: 'Your role does not have ' + denied + ' permission for this module.' });
    req.moduleBlocked = slug => blocked(slug) || blocked(slug + ':view');
    req.actionBlocked = blocked;
  } catch {
    return res.status(503).json({ message: 'Unable to verify module access.' });
  }
  next();
}
module.exports = { Visibility, validRules, checkAccess, apiPage, requiredActions };
