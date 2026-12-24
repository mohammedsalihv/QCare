const { Visibility, validRules } = require('../utils/moduleAccess');
const router = require('express').Router();
const { protect, superAdmin } = require('../middleware/authMiddleware');
const { effectiveRules, validExceptions, policyChanges } = require('../utils/modulePolicy');
const User = require('../models/users');
const { normalizeRole } = require('../utils/roles');

const key = 'workspace';
router.get('/employees', protect, superAdmin, async (req, res, next) => {
  try {
    const rows = await User.find({ isActive: { $ne: false }, status: { $nin: ['blocked', 'inactive'] } })
      .select('employeeId employeeName role department').sort({ employeeName: 1 }).lean();
    res.set('Cache-Control', 'no-store').json(rows.map(row => ({ ...row, role: normalizeRole(row.role) })));
  } catch (error) { next(error); }
});
router.get('/', protect, async (req, res, next) => {
  try {
    const saved = await Visibility.findById(key, 'hidden denied exceptions revision -_id').lean();
    if (saved && req.user.role !== 'SuperAdmin') {
      saved.denied = effectiveRules(saved, req.user);
      delete saved.exceptions;
    }
    res.set('Cache-Control', 'no-store').json(saved || { hidden: null, revision: 0 });
  } catch (error) { next(error); }
});

router.put('/', protect, superAdmin, async (req, res, next) => {
  const { hidden, revision, denied, exceptions } = req.body || {};
  if (exceptions !== undefined && !validExceptions(exceptions)) return res.status(400).json({ message: 'Invalid employee permissions.' });
  if (denied !== undefined && !validRules(denied)) return res.status(400).json({ message: 'Invalid module access rules.' });
  if (!Number.isSafeInteger(revision) || revision < 0 ||
      !Array.isArray(hidden) || hidden.length > 200 ||
      hidden.some(id => typeof id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(id) || id === 'settings')) {
    return res.status(400).json({ message: 'Invalid module visibility selection.' });
  }
  try {
    const before = await Visibility.findById(key).lean();
    if (exceptions) {
      const changed = Object.keys(exceptions).filter(id => JSON.stringify(exceptions[id]) !== JSON.stringify(before?.exceptions?.[id]));
      if (changed.length) {
        const users = await User.find({ _id: { $in: changed }, isActive: { $ne: false }, status: { $nin: ['blocked','inactive'] } }).select('role').lean();
        if (users.length !== changed.length || users.some(user => Object.keys(exceptions[user._id]).some(rule =>
          !rule.startsWith(normalizeRole(user.role) + ':') && before?.exceptions?.[user._id]?.[rule] !== exceptions[user._id][rule]))) {
          return res.status(400).json({ message: 'Employee or role changed. Reload and review the selection.' });
        }
      }
    }
    const saved = await Visibility.findOneAndUpdate(
      { _id: key, revision },
      { $set: { hidden: [...new Set(hidden)], updatedBy: req.user._id,
        ...(exceptions === undefined ? {} : { exceptions }),
        ...(denied === undefined ? {} : { denied: [...new Set(denied)] }) }, $inc: { revision: 1 } },
      { upsert: revision === 0, new: true }
    );
    if (saved) {
      req.permissionChanges = policyChanges(before, saved);
      return res.json({ hidden: saved.hidden, denied: saved.denied, revision: saved.revision, ...(saved.exceptions && { exceptions: saved.exceptions }) });
    }
  } catch (error) {
    if (error.code !== 11000) return next(error);
  }
  res.status(409).json({ message: 'Visibility changed elsewhere. Reload to review the latest settings.' });
});

module.exports = router;
