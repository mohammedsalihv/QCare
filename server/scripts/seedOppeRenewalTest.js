// Explicit one-case exercise. No sessions, notifications, clinical signatures or active logins.
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const User = require('../models/users');
const Indicator = require('../models/KPIIndicator');
const Evaluation = require('../models/OppeEvaluation');
const Privilege = require('../models/ClinicalPrivilege');
const transition = require('../utils/oppeTransition');
const { applicationData } = require('../utils/privilegeApplication');
const { auditEntry } = require('../utils/privilegeAudit');

async function identity(key, name) {
  const employeeId = 'TEST-OPPE-' + key;
  const profile = { employeeId, employeeName: 'Test ' + name, department: 'Test · Emergency medicine',
    designation: 'Training only', role: 'user', email: key.toLowerCase() + '@oppe.invalid',
    isActive: false, status: 'blocked', authSource: 'oppe-exercise' };
  const existing = await User.findOne({ employeeId });
  if (!existing) return User.create({ ...profile, password: randomUUID() });
  for (const [field, value] of Object.entries(profile)) assert.equal(existing[field], value, 'Unexpected identity ' + employeeId);
  return existing;
}

async function seed() {
  const kpi = await Indicator.findOne({ indicatorCode: 'WT008', reportingYear: 2026, reportingPeriod: 'Q4' });
  assert(kpi && kpi.target === 90 && kpi.unit === '%' && kpi.calculationRule?.preset === 'WT008', 'Expected Q4 WT008 definition');
  const clinician = await identity('01', 'Clinician 01');
  const quality = await identity('QA', 'Quality Coordinator');
  const reviewer = await identity('HOD', 'Emergency HOD');
  const approver = await identity('MD', 'Medical Director');
  const key = { clinician: clinician._id, period: '2026-Q4' };
  let row = await Evaluation.findOne(key);
  if (!row) row = await Evaluation.create({ ...key, testOnly: true, department: clinician.department,
    createdBy: quality._id, reviewer: reviewer._id, approver: approver._id,
    scope: 'TEST ONLY · ED/UCC initial assessment and handover',
    evidence: 'Fictional data only. In 17 of 20 simulated encounters a physician saw the patient within 30 minutes.',
    results: [{ indicator: kpi._id, code: kpi.indicatorCode, name: kpi.indicatorName, unit: kpi.unit,
      target: kpi.target, targetDirection: 'higher', targetStrict: false, value: 85 }] });
  assert(row.testOnly && row.reviewer.equals(reviewer._id) && row.approver.equals(approver._id) && row.createdBy.equals(quality._id));
  const steps = [
    ['HOD review', { command: 'review', note: 'Simulated review found three delays during handover. The initial result was 85% against a 90% target.' }],
    ['Pending approval', { command: 'approve', note: 'Test decision only. Repeat the audit after introducing a handover checklist.',
      action: 'Use the checklist and repeat the door-to-doctor timing exercise with 20 fictional encounters.',
      owner: quality._id, due: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) }],
    ['Action open', { command: 'complete', note: 'Test completed. The repeat audit met the target with 19 of 20 encounters (95%) within 30 minutes.' }]
  ];
  for (const [status, input] of steps) {
    if (row.status !== status) continue;
    transition(row, input);
    await row.save();
  }
  assert.equal(row.status, 'Completed');
  let renewal = await Privilege.findOne({ testEvaluation: row._id });
  if (!renewal) {
    const data = applicationData({ applicationType: 'renewal', specialty: 'TEST ONLY · Emergency medicine',
      reason: 'Fictional renewal for OPPE workflow testing. Review the initial result and corrective action. No authorisation to practise.',
      requestedStartDate: '2027-01-01', expiryDate: '2027-12-31', privilegeType: 'core',
      procedures: [{ name: 'ED/UCC initial assessment and handover (test only)', level: 'direct-supervision' }] });
    renewal = new Privilege({ ...data, testEvaluation: row._id, staffId: clinician._id, requestedBy: clinician._id,
      assignedApprover: approver._id, status: 'pending-approval' });
    renewal.auditHistory.push(auditEntry(clinician, renewal, 'submitted'));
    await renewal.save();
  }
  assert(renewal.staffId.equals(clinician._id) && renewal.status === 'pending-approval');
  return { evaluation: row._id, status: row.status, renewal: renewal._id, renewalStatus: renewal.status };
}
module.exports = seed;
if (require.main === module) {
  require('dotenv').config({ quiet: true });
  assert.equal(process.argv[2], '--create-test-case');
  mongoose.connect(process.env.MONGO_URL).then(seed).then(console.log)
    .catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}
