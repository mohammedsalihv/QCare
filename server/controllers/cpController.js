const { appendSignature } = require('../utils/approvalSignature');
const event = require('../utils/workflowNotifications');
const notifyPrivilege = (req, privilege) => event({module:'Clinical privileges', recordId:privilege._id, title:privilege.specialty + ' privileges', status:privilege.status, actor:req.user, requester:privilege.requestedBy || privilege.staffId, participants:[privilege.staffId, privilege.assignedApprover], reason:privilege.reviewNotes || '', actionLink:'/dashboard/clinical-privileges?tab=reviews', recipientRoles:[]});
const ClinicalPrivilege = require('../models/ClinicalPrivilege');
const CredentialingRecord = require('../models/CredentialingRecord');
const User = require('../models/users');
const AuditLog = require('../models/AuditLog');
const { auditEntry } = require('../utils/privilegeAudit');
const { applicationData, canRead, canReview } = require('../utils/privilegeApplication');
const mongoose = require('mongoose');
const TestDecision = require('../models/TestRenewalDecision');

// --- Clinical Privileges ---

exports.requestPrivileges = async (req, res) => {
  try {
    const data = applicationData(req.body, req.files);
    if (![req.body.staffId, req.body.assignedApprover].every(id => mongoose.isValidObjectId(id))) return res.status(400).json({ message: 'Select a clinician and an approver.' });
    const [staff, approver] = await Promise.all([User.findById(req.body.staffId), User.findById(req.body.assignedApprover)]);
    const active = user => user && user.isActive !== false && !['blocked', 'inactive'].includes(user.status);
    if (!active(staff) || !active(approver) || !canReview(approver)) return res.status(400).json({ message: 'Choose an active clinician and an eligible approver.' });
    if ([String(staff._id), String(req.user._id)].includes(String(approver._id))) return res.status(400).json({ message: 'Select an independent approver, different from the applicant and submitter.' });
    if (!canReview(req.user) && !['admin', 'SuperAdmin'].includes(req.user.role) && String(staff._id) !== String(req.user._id)) return res.status(403).json({ message: 'You can only apply for your own privileges.' });
    const privilege = new ClinicalPrivilege({ ...data, staffId: staff._id, assignedApprover: approver._id, requestedBy: req.user._id, status: 'pending-approval' });
    privilege.auditHistory.push(auditEntry(req.user, privilege, 'submitted', undefined));
    await privilege.save();
    await notifyPrivilege(req, privilege).catch(error => console.error('Privilege notification failed:', error.message));
    res.status(201).json(await ClinicalPrivilege.findById(privilege._id).populate('staffId requestedBy reviewedBy approvedBy', 'employeeName').populate('assignedApprover', 'employeeName designation role'));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.approvePrivileges = async (req, res) => {
  try {
    const privilege = await ClinicalPrivilege.findById(req.params.id);
    if (privilege?.testEvaluation) return res.status(403).json({ message: 'Use the test decision controls for training renewals.' });
    if (!privilege) return res.status(404).json({message:'Privilege request not found'});
    if ([privilege.staffId, privilege.requestedBy].some(id => String(id) === String(req.user._id))) return res.status(403).json({ message: 'An independent reviewer must decide this application.' });
    if (privilege.assignedApprover && String(privilege.assignedApprover) !== String(req.user._id)) return res.status(403).json({ message: 'This application is assigned to another approver.' });
    if (privilege.status !== 'pending-approval') return res.status(409).json({message:'Only pending requests can be reviewed.'});
    const decision = req.body.decision || 'approve';
    if (!['approve','reject'].includes(decision)) return res.status(400).json({message:'Choose approve or reject.'});
    if (req.body.reviewNotes != null && (typeof req.body.reviewNotes !== 'string' || req.body.reviewNotes.length > 4000)) return res.status(400).json({ message: 'Review notes must be text, up to 4000 characters.' });
    if (decision === 'reject' && !req.body.reviewNotes?.trim()) return res.status(400).json({message:'Provide a rejection reason.'});
    const previousStatus = privilege.status;
    privilege.status = decision === 'approve' ? 'approved' : 'rejected';
    privilege.reviewedBy = req.user._id; privilege.reviewedAt = new Date();
    privilege.approvedBy = decision === 'approve' ? req.user._id : undefined; privilege.approvalDate = decision === 'approve' ? new Date() : undefined; privilege.reviewNotes = req.body.reviewNotes || '';
    appendSignature(privilege, req.user, decision === 'approve' ? 'Clinical privileges approved' : 'Clinical privileges rejected');
    privilege.procedures.forEach(p => { p.approved = decision === 'approve'; });
    privilege.auditHistory.push(auditEntry(req.user, privilege, privilege.status, previousStatus));
    await privilege.save(); await notifyPrivilege(req, privilege).catch(error => console.error('Privilege notification failed:', error.message));

    await AuditLog.create({
      action: decision === 'approve' ? 'PRIVILEGES_APPROVED' : 'PRIVILEGES_REJECTED',
      module: 'MedicalAffairs',
      recordId: String(privilege._id),
      details: `Clinical privileges ${privilege.status} for staff ID: ${privilege.staffId}`,
      actorName: req.user.employeeName,
      actorEmployeeId: req.user.employeeId,
      actorRole: req.user.role,
      performedBy: req.user._id
    }).catch(error => console.error('Privilege central audit failed; application history retained:', error.message));

    res.json(privilege);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.getStaffPrivileges = async (req, res) => {
  try {
    if (!canRead(req.user, { staffId: req.params.staffId })) return res.status(403).json({ message: 'You cannot view this staff portfolio.' });
    const privileges = await ClinicalPrivilege.find({ staffId: req.params.staffId })
      .populate('approvedBy', 'employeeName')
      .populate('assignedApprover staffId', 'employeeName')
      .sort({ createdAt: -1 });
    res.json(privileges);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getAllPrivileges = async (req, res) => {
  try {
    const privileges = await ClinicalPrivilege.find(req.user.role === 'SuperAdmin' ? {} : { testEvaluation: { $exists: false } })
      .populate('staffId', 'employeeName employeeId specialty')
      .populate('approvedBy', 'employeeName')
      .populate('assignedApprover', 'employeeName designation role').populate('requestedBy reviewedBy', 'employeeName')
      .sort({ status: 1 }).lean();
    const ids = privileges.filter(row => row.testEvaluation).map(row => row._id);
    if (ids.length) {
      res.set('Cache-Control', 'no-store');
      const decisions = await TestDecision.find({ reviewer: req.user._id, renewal: { $in: ids } })
        .select('renewal status reviewedAt reviewNotes -_id').lean();
      for (const row of privileges) {
        if (row.testEvaluation) row.practice = decisions.find(item => item.renewal.equals(row._id));
      }
    }
    res.json(privileges);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.practiceRenewal = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (req.user.role !== 'SuperAdmin' || req.moduleBlocked?.('oppe')) return res.sendStatus(403);
  const { decision, reviewNotes = '' } = req.body || {};
  if (!['approve', 'reject', 'reset'].includes(decision) || typeof reviewNotes !== 'string' ||
      reviewNotes.length > 2000 || (decision === 'reject' && !reviewNotes.trim()))
    return res.status(400).json({ message: 'Select a test decision and include a reason for rejection.' });
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
  const renewal = await ClinicalPrivilege.findOne({
    _id: req.params.id, applicationType: 'renewal', status: 'pending-approval',
    testEvaluation: { $exists: true, $ne: null }
  }).select('staffId testEvaluation').lean();
  if (!renewal || !await require('../models/OppeEvaluation').exists({
    _id: renewal.testEvaluation, clinician: renewal.staffId, testOnly: true, status: 'Completed'
  })) return res.sendStatus(404);

  const reset = decision === 'reset';
  const filter = { _id: req.user._id + ':' + renewal._id };
  if (!reset) filter.status = 'pending-approval';
  try {
    const saved = await TestDecision.findOneAndUpdate(filter, { $set: {
      reviewer: req.user._id, renewal: renewal._id,
      status: reset ? 'pending-approval' : decision === 'approve' ? 'approved' : 'rejected',
      reviewNotes: reset ? '' : reviewNotes.trim(), reviewedAt: reset ? null : new Date()
    } }, { upsert: true, runValidators: true, returnDocument: 'after' });
    res.json({ status: saved.status, reviewedAt: saved.reviewedAt, reviewNotes: saved.reviewNotes });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Test already decided. Refresh and reset to try again.' });
    throw error;
  }
};

// Derive the subject from the pending application, never a caller-provided clinician ID.
exports.renewalOppe = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const blocked = action => req.actionBlocked?.('clinical-privileges:' + action);
  if (req.moduleBlocked?.('oppe') || blocked('approve') ||
      (blocked('approveRequest') && blocked('rejectRequest'))) {
    return res.status(403).json({ message: 'OPPE viewing and privilege review access are required.' });
  }
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
  const request = await ClinicalPrivilege.findOne({
    _id: req.params.id, applicationType: 'renewal', status: 'pending-approval',
    $or: [
      ...(canReview(req.user) ? [{ assignedApprover: req.user._id, testEvaluation: { $exists: false } }] : []),
      ...(req.user.role === 'SuperAdmin' ? [{ testEvaluation: { $exists: true, $ne: null } }] : [])
    ],
    requestedBy: { $ne: req.user._id },
    staffId: { $ne: req.user._id }
  }).select('staffId testEvaluation').lean();
  if (!request?.staffId) return res.sendStatus(404);

  const evaluations = await require('../models/OppeEvaluation').find({
    clinician: request.staffId,
    ...(request.testEvaluation ? { _id: request.testEvaluation, testOnly: true } : { testOnly: { $ne: true } })
  })
    .select('period department scope status insufficientData results.code results.name results.unit results.value results.target results.targetDirection results.targetStrict review reviewedAt decision approvedAt action due completion completedAt reviewer approver owner')
    .populate('reviewer approver owner', 'employeeName -_id')
    .sort({ approvedAt: -1, updatedAt: -1 }).lean();
  res.json(evaluations.map(entry => {
    if (entry.approvedAt && ['Approved', 'Action open', 'Completed'].includes(entry.status)) return entry;
    // Unfinished reviews should not be presented as signed findings.
    const { _id, period, department, scope, status } = entry;
    return { _id, period, department, scope, status, pending: true };
  }));
};

exports.applicationOptions = async (req, res) => {
  const users = await User.find({ isActive: { $ne: false }, status: { $nin: ['blocked', 'inactive'] } }).select('employeeName role designation');
  res.json({ approvers: users.filter(user => canReview(user) && String(user._id) !== String(req.user._id)) });
};
exports.myApplications = async (req, res) => {
  const rows = await ClinicalPrivilege.find({ $or: [{ staffId: req.user._id }, { requestedBy: req.user._id }] }).populate('staffId requestedBy reviewedBy approvedBy', 'employeeName').populate('assignedApprover', 'employeeName designation role').sort({ createdAt: -1 });
  res.json(rows);
};
exports.downloadDocument = async (req, res) => {
  try {
    const row = await ClinicalPrivilege.findById(req.params.id).select('+supportingDocuments.data');
    if (!row || !canRead(req.user, row)) return res.status(404).json({ message: 'Document not found.' });
    const document = row.supportingDocuments.id(req.params.documentId);
    if (!document) return res.status(404).json({ message: 'Document not found.' });
    res.set({ 'Content-Type': document.mimeType, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(document.name)}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.send(document.data);
  } catch { res.status(400).json({ message: 'Unable to download document.' }); }
};

// --- Credentialing ---

exports.addCredential = async (req, res) => {
  try {
    const record = new CredentialingRecord({ ...req.body });
    await record.save();
    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.getStaffCredentials = async (req, res) => {
  try {
    const records = await CredentialingRecord.find({ staffId: req.params.staffId })
      .sort({ expiryDate: 1 });
    res.json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getExpiringCredentials = async (req, res) => {
  try {
    const threshold = new Date();
    threshold.setDate(threshold.getDate() + 90); // 90 days warning

    const expiring = await CredentialingRecord.find({
      expiryDate: { $lte: threshold },
      verificationStatus: { $ne: 'expired' }
    }).populate('staffId', 'employeeName department');
    
    res.json(expiring);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getCPDashboard = async (req, res) => {
  try {
    const totalStaff = await User.countDocuments({ role: { $in: ['Physician', 'Nurse', 'Technician'] } });
    const approvedPrivileges = await ClinicalPrivilege.countDocuments({ status: 'approved' });
    const pendingPrivileges = await ClinicalPrivilege.countDocuments({ status: 'pending-approval', testEvaluation: { $exists: false } });
    
    const threshold = new Date();
    threshold.setDate(threshold.getDate() + 30);
    const criticalExpiries = await CredentialingRecord.countDocuments({
      expiryDate: { $lte: threshold }
    });

    res.json({
      totalStaff,
      approvedPrivileges,
      pendingPrivileges,
      criticalExpiries,
      complianceRate: totalStaff > 0 ? ((approvedPrivileges / totalStaff) * 100).toFixed(1) : 0
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
