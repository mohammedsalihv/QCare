const nodemailer = require('nodemailer');
const User = require('../models/users');

const recent = new Map();
function limited(key, maximum) {
  const now = Date.now();
  if (recent.size >= 5000) {
    for (const [id, entry] of recent) if (entry.until <= now) recent.delete(id);
    if (recent.size >= 5000 && !recent.has(key)) return true;
  }
  let entry = recent.get(key);
  if (!entry || entry.until <= now) {
    entry = { count: 0, until: now + 10 * 60_000 };
    recent.set(key, entry);
  }
  return ++entry.count > maximum;
}

async function notifySupport(username, requestedAt) {
  const exact = new RegExp('^' + username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
  const matches = await User.find({ $or: [{ username: exact }, { employeeId: exact }] })
    .select('username employeeId employeeName department email').limit(2).lean();
  if (matches.length !== 1) return;
  const user = matches[0];
  const email = user.email?.trim();
  if (!/^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) || /@(example|internal)\.com$/i.test(email)) return;
  const name = user.employeeName?.replace(/[\r\n]+/g, ' ') || user.employeeId;
  const time = requestedAt.toLocaleString('en-GB', { timeZone: 'Asia/Dubai' });
  // Read configuration after dotenv has initialized during server startup.
  const port = Number(process.env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({
    from: { name: 'QCare Portal', address: process.env.SMTP_FROM || process.env.SMTP_USER },
    to: 'support@canadiancmc.com',
    replyTo: email,
    subject: 'Password Reset Request – ' + name,
    text: [
      'A password reset was requested through the QCare login page.',
      'Please verify the employee’s identity before resetting access.',
      '',
      'Employee: ' + name,
      'Username: ' + (user.username || user.employeeId),
      'Employee ID: ' + user.employeeId,
      'Registered email: ' + email,
      'Department: ' + (user.department || 'Unassigned'),
      'Requested: ' + time + ' (Dubai time)',
    ].join('\n'),
  });
}

async function sendForgotPasswordEmail(req, res) {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  if (!username || username.length > 128 || /[\x00-\x1f]/.test(username)) {
    return res.status(400).json({ message: 'Enter a valid username.' });
  }
  const { SMTP_USER, SMTP_FROM, SMTP_HOST, SMTP_PASS } = process.env;
  const unavailable = [SMTP_USER, SMTP_FROM].some(value =>
    value?.toLowerCase().includes('noreply@canadiancmc.com'));
  if (unavailable || !SMTP_HOST?.trim() || !SMTP_USER?.trim() || !SMTP_PASS?.trim()) {
    return res.status(503).json({
      message: 'Automatic email is unavailable. Please contact support directly.',
    });
  }
  // Respond before lookup and SMTP so timing and errors do not identify accounts.
  res.status(202).json({ message: 'If the account has a registered email, support can reply there.' });
  if (limited('ip:' + req.ip, 60) || limited('user:' + username.toLowerCase(), 3)) return;
  try {
    await notifySupport(username, new Date());
  } catch (error) {
    console.error('QCare reset request processing failed', error.code || error.name);
  }
}

module.exports = { sendForgotPasswordEmail };
