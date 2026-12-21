const { test } = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/users');
const mailer = require('nodemailer');
const { sendForgotPasswordEmail } = require('../controllers/forgotPasswordController');

const employee = { username: 'staff.one', employeeId: 'E1', employeeName: 'Test Employee', department: 'Quality', email: 'staff@hospital.test' };
function setup(t, rows) {
  const original = process.env;
  process.env = { ...original, SMTP_USER: 'service@hospital.test', SMTP_FROM: 'service@hospital.test',
    SMTP_HOST: 'smtp.hospital.test', SMTP_PASS: 'mock' };
  t.after(() => { process.env = original; });
  const sent = [];
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  const lookup = t.mock.method(User, 'find', query => ({
    select() { return this; }, limit() { return this; },
    lean: async () => rows.filter(row => query.$or.some(filter => Object.entries(filter).some(([key, regex]) => regex.test(row[key])))),
  }));
  t.mock.method(mailer, 'createTransport', () => ({ sendMail: async message => { sent.push(message); } }));
  const request = async username => {
    await sendForgotPasswordEmail({ body: { username, email: 'other@hospital.test' }, ip: 'test' }, res);
    return { status: res.code, body: res.body };
  };
  return { request, sent, lookup };
}

test('unavailable sender or missing settings stop before lookup and transport', async t => {
  const { request, lookup } = setup(t, [employee]);
  for (const field of ['SMTP_USER', 'SMTP_FROM', 'SMTP_PASS', 'SMTP_HOST']) {
    const saved = process.env[field];
    process.env[field] = ['SMTP_USER', 'SMTP_FROM'].includes(field) ? 'NoReply@canadiancmc.com' : '';
    assert.equal((await request('staff.one')).status, 503);
    process.env[field] = saved;
  }
  assert.equal(lookup.mock.callCount(), 0);
  assert.equal(mailer.createTransport.mock.callCount(), 0);
});

test('support receives the master email and canonical identity for an exact case-insensitive username', async t => {
  const { request, sent } = setup(t, [employee]);
  const accepted = await request(' STAFF.ONE ');
  assert.equal(accepted.status, 202);
  assert.deepEqual(await request('staffXone'), accepted);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].replyTo, employee.email);
  assert.equal(sent[0].to, 'support@canadiancmc.com');
  assert.equal(sent[0].from.name, 'QCare Portal');
  for (const value of [...Object.values(employee), 'Dubai time']) assert.ok(sent[0].text.includes(value));
  assert.ok(!JSON.stringify(accepted).includes(employee.email));
});
test('missing, ambiguous, placeholder and unsafe addresses do not produce mail', async t => {
  const rows = ['a@internal.com', 'a@example.com', '', 'a@hospital.test,other@hospital.test'].map((email,i) => ({ ...employee, username: 'test'+i, email }));
  const { request, sent } = setup(t, rows);
  const unknown = await request('unknown');
  for (const name of ['E1', ...rows.map(row => row.username)]) assert.deepEqual(await request(name), unknown);
  assert.equal(sent.length, 0);
});
test('invalid input is rejected before lookup and duplicate requests are limited', async t => {
  const { request, sent, lookup } = setup(t, [employee]);
  for (const value of ['', {}, 'a\nb', 'a'.repeat(129)]) assert.equal((await request(value)).status, 400);
  assert.equal(lookup.mock.callCount(), 0);
  for (let i = 0; i < 5; i++) assert.equal((await request('staff.one')).status, 202);
  assert.ok(sent.length > 0 && sent.length <= 3);
});
