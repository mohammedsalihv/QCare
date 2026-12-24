const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const router = require('../routes/moduleVisibility');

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
  t.mock.method(mongoose.model('ModuleVisibility'), 'findOneAndUpdate', (filter, update) => {
    if (filter.revision !== (record?.revision ?? 0)) return null;
    record = { hidden: update.$set.hidden, revision: filter.revision + update.$inc.revision };
    return record;
  });
  req.body.hidden = ['risks'];
  await put(req, res, assert.fail);
  assert.deepEqual(res.data, { hidden: ['risks'], revision: 1 });
  await put(req, res, assert.fail);
  assert.equal(res.code, 409);
  req.body = { hidden: [], revision: 1 };
  await put(req, res, assert.fail);
  assert.deepEqual(res.data, { hidden: [], revision: 2 });
});
