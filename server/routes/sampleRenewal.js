const router = require('express').Router();
const mongoose = require('mongoose');
const Sample = require('../models/OppeSample');
const { canReview } = require('../utils/privilegeApplication');
const { protect } = require('../middleware/authMiddleware');

// One independent exercise per reviewer. Never create a ClinicalPrivilege or a signature.
const Exercise = mongoose.model('SampleRenewal', new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  evaluation: { type: mongoose.Schema.Types.ObjectId, ref: 'OppeSample', required: true },
  status: { type: String, enum: ['approved', 'rejected', 'pending-approval'], required: true },
  reviewNotes: String, reviewedAt: Date
}, { timestamps: true }));

router.use(protect, async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const blocked = action => req.actionBlocked?.('clinical-privileges:' + action);
  if ((!canReview(req.user) && req.user.role !== 'SuperAdmin') || req.moduleBlocked?.('oppe') ||
      blocked('approve') || (blocked('approveRequest') && blocked('rejectRequest')))
    return res.sendStatus(403);
  const sample = await Sample.findOne({ code: 'SAMPLE-E', status: 'Completed' })
    .select('code clinician department scope period status results review reviewedAt decision approvedAt action due completion completedAt reviewer approver owner createdAt')
    .populate('reviewer approver owner', 'employeeName -_id').lean();
  if (!sample) return res.status(404).json({ message: 'Completed OPPE sample E is unavailable.' });
  req.trainingSample = sample;
  next();
});

router.get('/', async (req, res) => {
  const sample = req.trainingSample;
  const saved = await Exercise.findOne({ _id: req.user._id, evaluation: sample._id }).lean();
  const reviewer = { employeeName: req.user.employeeName, designation: 'Sample approver' };
  res.json({
    _id: 'sample-renewal-e', sample: true, specialty: sample.department, staffId: sample.clinician,
    requestedBy: sample.clinician, assignedApprover: reviewer, createdAt: sample.createdAt,
    applicationType: 'renewal', privilegeType: 'core', status: saved?.status || 'pending-approval',
    reason: 'Renew outpatient dermatology privileges after completing the documentation improvement plan.',
    requestedStartDate: '2027-01-01', expiryDate: '2027-12-31',
    procedures: [{ name: 'Outpatient dermatology consultations and skin biopsies', level: 'independent' }],
    reviewedAt: saved?.reviewedAt, reviewedBy: saved?.reviewedAt ? reviewer : undefined,
    reviewNotes: saved?.reviewNotes
  });
});

router.get('/oppe', (req, res) => res.json([req.trainingSample]));

router.put('/approve', async (req, res) => {
  const { decision, reviewNotes = '' } = req.body || {};
  if (!['approve', 'reject', 'reset'].includes(decision) || typeof reviewNotes !== 'string' ||
      reviewNotes.length > 2000 || (decision === 'reject' && !reviewNotes.trim()))
    return res.status(400).json({ message: 'Choose a sample decision and include a reason for rejection.' });
  const reset = decision === 'reset';
  const query = { _id: req.user._id };
  if (!reset) query.$or = [{ status: 'pending-approval' }, { evaluation: { $ne: req.trainingSample._id } }];
  try {
    const result = await Exercise.findOneAndUpdate(query, { $set: {
      evaluation: req.trainingSample._id, status: reset ? 'pending-approval' : decision === 'approve' ? 'approved' : 'rejected',
      reviewedAt: reset ? null : new Date(), reviewNotes: reset ? '' : reviewNotes.trim()
    } }, { upsert: true, returnDocument: 'after', runValidators: true });
    res.json({ status: result.status });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Sample already decided. Refresh and reset to retry.' });
    throw error;
  }
});

module.exports = router;
