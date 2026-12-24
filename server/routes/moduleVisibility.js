const { Visibility, validRules } = require('../utils/moduleAccess');
const router = require('express').Router();
const { protect, superAdmin } = require('../middleware/authMiddleware');

const key = 'workspace';
router.get('/', protect, async (req, res, next) => {
  try {
    const saved = await Visibility.findById(key, 'hidden denied revision -_id').lean();
    if (saved && req.user.role !== 'SuperAdmin') {
      saved.denied = (saved.denied || []).filter(rule => rule.startsWith(req.user.role + ':'));
    }
    res.set('Cache-Control', 'no-store').json(saved || { hidden: null, revision: 0 });
  } catch (error) { next(error); }
});

router.put('/', protect, superAdmin, async (req, res, next) => {
  const { hidden, revision, denied } = req.body || {};
  if (denied !== undefined && !validRules(denied)) return res.status(400).json({ message: 'Invalid module access rules.' });
  if (!Number.isSafeInteger(revision) || revision < 0 ||
      !Array.isArray(hidden) || hidden.length > 200 ||
      hidden.some(id => typeof id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(id) || id === 'settings')) {
    return res.status(400).json({ message: 'Invalid module visibility selection.' });
  }
  try {
    const saved = await Visibility.findOneAndUpdate(
      { _id: key, revision },
      { $set: { hidden: [...new Set(hidden)], updatedBy: req.user._id,
        ...(denied === undefined ? {} : { denied: [...new Set(denied)] }) }, $inc: { revision: 1 } },
      { upsert: revision === 0, new: true }
    );
    if (saved) return res.json({ hidden: saved.hidden, denied: saved.denied, revision: saved.revision });
  } catch (error) {
    if (error.code !== 11000) return next(error);
  }
  res.status(409).json({ message: 'Visibility changed elsewhere. Reload to review the latest settings.' });
});

module.exports = router;
