const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const router = require('../routes/moduleVisibility');
const { effectiveRules, validExceptions, policyChanges } = require('../utils/modulePolicy');
const tasks = require('../utils/moduleTasks.json');
const taskFor = require('../utils/moduleTaskFor');

test('employee exceptions are scoped to identity and role and cannot override super admins', () => {
  const id = '0123456789abcdef01234567';
  const role = 'QualityManager';
  const policy = { denied: ['QualityManager:incidents:close','admin:users'], exceptions: {
    [id]: { 'QualityManager:incidents:close': 'allow', 'QualityManager:incidents:delete': 'deny' }
  } };
  assert.ok(validExceptions(policy.exceptions));
  assert.deepEqual(effectiveRules(policy, { _id:id, role }), ['QualityManager:incidents:delete']);
  assert.deepEqual(effectiveRules(policy, { _id:'other', role }), ['QualityManager:incidents:close']);
  assert.deepEqual(effectiveRules(policy, { _id:id, role:'admin' }), ['admin:users']);
  assert.deepEqual(effectiveRules(policy, { _id:id, role:'SuperAdmin' }), []);
  assert.equal(validExceptions({[id]:{'SuperAdmin:incidents':'deny'}}), false);
  assert.equal(validExceptions({[id]:{'admin:incidents:fake':'allow'}}), false);
  assert.equal(validExceptions({[id]:{'admin:incidents':'permanent'}}), false);
  assert.equal(policyChanges({},policy).length,4);
  assert.equal(policyChanges(policy,{...policy,exceptions:{}}).length,2);
});

test('employee exceptions and parent action restrictions are enforced at the API', async t => {
  const id = '0123456789abcdef01234567';
  const policy = { denied:['QualityManager:incidents:close'], exceptions:{[id]:{'QualityManager:incidents:close':'allow'}} };
  t.mock.method(Visibility, 'findById', () => ({ lean: async () => policy }));
  const response = async (_id, command) => {
    let code;
    await checkAccess({ user:{ _id,role:'QualityManager' }, method:'POST', originalUrl:'/api/incidents/1/workflow',body:{command} },
      { status(value){code=value;return this;},json(){} }, () => {code=200;});
    return code;
  };
  assert.equal(await response(id,'close'),200);
  assert.equal(await response('other','close'),403);
  assert.equal(await response('other','approvePlan'),200);
  policy.denied.push('QualityManager:incidents:approve');
  assert.equal(await response(id,'close'),403);
});

test('module-specific operations use distinct controls', () => {
  for (const [page, entries] of Object.entries(tasks)) {
    for (const [key, [parent]] of Object.entries(entries)) {
      assert.ok(validRules(['admin:'+page+':'+key, 'admin:'+page+':'+parent]), page + '/' + key);
    }
  }
  for (const [path, method, action, body, expected] of [
    ['incidents/1/workflow','POST','edit',{command:'requestOpinion'},'requestOpinion'],
    ['incidents/1/report.pdf','GET','download',{},'pdf'],
    ['audit/1/schedule-approval','PUT','approve',{},'scheduleReview'],
    ['documents/1/actions','POST','approve',{command:'publish'},'publish'],
    ['kpi/submit-data','POST','add',{},'entry'],
    ['cp/privileges/1/approve','PUT','approve',{decision:'reject'},'rejectRequest'],
    ['clinical-staff-licenses/1/renew','POST','edit',{},'renew'],
    ['users/1/toggle-status','PATCH','edit',{},'status'],
    ['fms/maintenance','POST','add',{},'maintenance'],
    ['qms/capa/1','PUT','edit',{status:'Closed'},'verify'],
  ]) {
    const originalUrl = '/api/' + path;
    assert.equal(taskFor(apiPage(originalUrl,method),{originalUrl, method,body},action),expected);
  }
});

test('menu defaults, reactivation and role restrictions', async () => {
  const { availableWorkspaces } = await import('../../client/src/utils/workspaces.js');
  const ids = (role, hidden) => availableWorkspaces(role, hidden).flatMap(g => g.links.map(link => link[1]));
  const all = ids('superadmin', []);
  assert.equal(all.length - ids('superadmin').length, 12);
  assert.ok(all.includes('risks'));
  assert.ok(!ids('staff', []).includes('mail-log'));
  assert.ok(!ids('admin', ['incidents']).includes('incidents'));
  assert.ok(ids('superadmin', ['settings']).includes('settings'));
});

test('only super admins save visibility, Settings stays available, stale writes fail', async t => {
  const [, guard, put] = router.stack.find(layer => layer.route.methods.put).route.stack.map(layer => layer.handle);
  const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
  const req = { user: { role: 'admin' }, body: { hidden: ['settings'], revision: 0 } };
  guard(req, res, assert.fail);
  assert.equal(res.code, 403);
  req.user.role = 'superadmin';
  guard(req, res, () => { res.code = 200; });
  assert.equal(res.code, 200);
  await put(req, res, assert.fail);
  assert.equal(res.code, 400);
  let record;
  t.mock.method(mongoose.model('ModuleVisibility'), 'findById', () => ({ lean: async () => record }));
  t.mock.method(mongoose.model('ModuleVisibility'), 'findOneAndUpdate', (filter, update) => {
    if (filter.revision !== (record?.revision ?? 0)) return null;
    record = { hidden: update.$set.hidden, denied: update.$set.denied ?? record?.denied, revision: filter.revision + update.$inc.revision };
    return record;
  });
  req.body.hidden = ['risks'];
  req.body.denied = ['admin:risks'];
  await put(req, res, assert.fail);
  assert.deepEqual(res.data, { hidden: ['risks'], denied: ['admin:risks'], revision: 1 });
  await put(req, res, assert.fail);
  assert.equal(res.code, 409);
  req.body = { hidden: [], revision: 1 };
  await put(req, res, assert.fail);
  assert.deepEqual(res.data, { hidden: [], denied: ['admin:risks'], revision: 2 });
});

const { validRules, checkAccess, apiPage, Visibility } = require('../utils/moduleAccess');
test('each action can be denied independently on the same module', async t => {
  let denied = [];
  t.mock.method(Visibility, 'findById', () => ({ lean: async () => ({ denied }) }));
  const actions = [
    ['view', 'GET', '/register'], ['add', 'POST', ''], ['edit', 'POST', '/123/workflow', 'investigate'],
    ['approve', 'POST', '/123/workflow', 'close'], ['delete', 'DELETE', '/123'],
    ['download', 'GET', '/123/report.pdf'],
  ];
  for (const [disabled] of actions) {
    denied = ['QualityManager:incidents:' + disabled];
    assert.ok(validRules(denied));
    for (const [action, method, suffix, command] of actions) {
      let result;
      const req = { user: { role: 'QualityManager' }, method, originalUrl: '/api/incidents' + suffix, body: { command } };
      const res = { status(code) { result = code; return this; }, json() {} };
      await checkAccess(req, res, () => { result = 200; });
      assert.equal(result, disabled === action ? 403 : 200, disabled + ' vs ' + action);
    }
  }
  for (const invalid of ['SuperAdmin:incidents:view','user:incidents:other','admin:mail-log:delete','user:incidents:view:x']) {
    assert.equal(validRules([invalid]), false);
  }
});

test('decisions, exports, shared commands and document previews have distinct permissions', () => {
  const { requiredActions } = require('../utils/moduleAccess');
  const cases = [
    ['PATCH','incidents/1',{command:'approvePlan'},'approve'],
    ['PUT','audit/1/schedule-approval',{},'approve'],
    ['POST','documents/1/actions',{command:'return'},'approve'],
    ['POST','documents/1/actions',{command:'submit'},'edit'],
    ['POST','kpi/1/approve',{},'approve'],
    ['POST','clinical-staff-licenses/1/review',{},'approve'],
    ['GET','cp/privileges/1/documents/2',{},'download'],
    ['GET','audit/1/report/pdf',{},'download'],
    ['GET','kpi/export/excel',{},'download'],
    ['GET','documents/1/download',{},'view'],
    ['GET','documents/1/download',{},'download',{download:'true'}],
    ['PUT','qms/change-requests/1',{status:'Approved'},'approve'],
    ['PUT','qms/change-requests/1',{status:'Approved',title:'New'},'edit,approve'],
  ];
  for (const [method, path, body, expected, query] of cases) {
    const originalUrl = '/api/' + path;
    assert.equal(requiredActions(apiPage(originalUrl, method), { originalUrl, method, body, query }).join(','), expected, path);
  }
});
test('all workspace controls use supported keys and cannot deny SuperAdmin', async () => {
  const { workspaces } = await import('../../client/src/utils/workspaces.js');
  for (const [, slug] of workspaces.flatMap(group => group.links)) {
    assert.ok(validRules(['QualityOfficer:' + (slug === 'user-assignment' ? 'users' : slug)]), slug);
  }
  for (const rule of ['SuperAdmin:users', 'admin:unknown', 'staff:risks', 'admin:risks:extra']) {
    assert.equal(validRules([rule]), false);
  }
});

test('dedicated APIs and shared lists have distinct controls', () => {
  assert.equal(apiPage('/api/CP/privileges/mine?tab=x'), 'clinical-privileges');
  assert.equal(apiPage('/api/cp/dashboard'), 'cp');
  assert.equal(apiPage('/api/users/profile/signature'), undefined);
  assert.equal(apiPage('/api/users/123'), 'users');
  assert.equal(apiPage('/api/departments/', 'GET'), undefined);
  assert.equal(apiPage('/api/departments', 'POST'), 'departments');
  assert.equal(apiPage('/api/settings/module-visibility'), undefined);
  assert.equal(apiPage('/api/settings/mail-logs'), 'mail-log');
  assert.equal(apiPage('/api/audit-events?module=risks'), 'audit-log');
});

test('denied roles cannot read or write. Other roles and super admins retain access', async t => {
  t.mock.method(Visibility, 'findById', () => ({ lean: async () => ({ denied: ['QualityManager:incidents'] }) }));
  for (const method of ['GET', 'POST', 'DELETE']) {
    for (const role of ['QualityManager', 'Quality', 'admin', 'user', 'SuperAdmin']) {
      let status;
      const res = { status(code) { status = code; return this; }, json() {} };
      await checkAccess({ user: { role }, method, originalUrl: '/api/incidents/123' }, res, () => { status = 200; });
      assert.equal(status, ['QualityManager', 'Quality'].includes(role) ? 403 : 200);
    }
  }
});
