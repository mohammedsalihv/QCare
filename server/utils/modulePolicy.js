const tasks = require('./moduleTasks.json');
const capabilities = require('./moduleActions.json');
const { ROLES, normalizeRole } = require('./roles');

function effectiveRules(saved, user) {
  const role = normalizeRole(user.role);
  if (role === 'SuperAdmin') return [];
  const rules = new Set((saved?.denied || []).filter(rule => rule.startsWith(role + ':')));
  for (const [key, value] of Object.entries(saved?.exceptions?.[String(user._id)] || {})) {
    if (!key.startsWith(role + ':')) continue;
    if (value === 'deny') rules.add(key);
    if (value === 'allow') rules.delete(key);
  }
  return [...rules];
}

function validRule(rule) {
  if (typeof rule !== 'string') return false;
  const [role, page, action] = rule.split(':');
  if (role === 'SuperAdmin' || !ROLES.includes(role) || !Object.hasOwn(capabilities, page)) return false;
  if (rule !== role + ':' + page + (action ? ':' + action : '')) return false;
  return !action || action === 'view' || Object.hasOwn(capabilities[page], action) ||
    Object.hasOwn(tasks[page] || {}, action);
}

function validExceptions(exceptions) {
  const object = v => v && typeof v === 'object' && !Array.isArray(v);
  return object(exceptions) && Object.entries(exceptions).every(([id, rules]) =>
    /^[a-f0-9]{24}$/.test(id) && object(rules) && Object.entries(rules).every(([rule, value]) =>
      validRule(rule) && ['allow','deny'].includes(value)));
}

function policyChanges(before, after) {
  const flatten = policy => new Map([
    ...(policy?.hidden || []).map(slug => ['menu/' + slug, 'hidden']),
    ...(policy?.denied || []).map(rule => ['role/' + rule, 'deny']),
    ...Object.entries(policy?.exceptions || {}).flatMap(([id, rules]) =>
      Object.entries(rules).map(([rule, value]) => ['employee/' + id + '/' + rule, value])),
  ]);
  const from = flatten(before), to = flatten(after);
  return [...new Set([...from.keys(), ...to.keys()])].filter(key => from.get(key) !== to.get(key))
    .map(key => ({ key, from: from.get(key) || 'default', to: to.get(key) || 'default' }));
}
module.exports = { effectiveRules, validRule, validExceptions, policyChanges };
