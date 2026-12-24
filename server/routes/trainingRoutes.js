const express = require('express');
const router = express.Router();
const {
  createFramework,
  getFramework,
  logTraining,
  getRecords,
  verifyRecord,
  getStaffCompliance,
  getDashboardStats,
  getDashboardList,
  exportTrainingRegister
} = require('../controllers/trainingController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/framework')
  .post(protect, authorize('QualityManager', 'SuperAdmin'), createFramework)
  .get(protect, getFramework);

router.route('/records')
  .post(protect, authorize('QualityManager', 'QualityOfficer', 'SuperAdmin'), logTraining)
  .get(protect, getRecords);

router.put('/records/:id/verify', protect, authorize('QualityManager', 'SuperAdmin'), verifyRecord);

router.get('/staff/:staffId/compliance', protect, getStaffCompliance);
router.get('/dashboard', protect, getDashboardStats);
router.get('/dashboard/list', protect, authorize('QualityManager', 'SuperAdmin', 'QualityOfficer'), getDashboardList);
router.get('/export/excel', protect, exportTrainingRegister);

module.exports = router;
