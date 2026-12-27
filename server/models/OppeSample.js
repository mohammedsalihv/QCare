const mongoose = require('mongoose');
const { Schema } = mongoose;
const account = { type: Schema.Types.ObjectId, ref: 'User' };

// Training data has fictional clinicians and KPIs, but real account assignments.
const schema = new Schema({
  code: { type: String, unique: true, required: true, immutable: true },
  clinician: { employeeName: String }, department: String, period: String,
  scope: String, evidence: String, count: Number,
  results: [{ _id: false, code: String, name: String, unit: String, value: Number, target: Number }],
  status: { type: String, required: true, enum: ['KPI data entry', 'HOD review', 'Pending approval', 'Action open', 'Approved', 'Completed'] },
  createdBy: account, reviewer: account, approver: account, owner: account,
  review: String, reviewedAt: Date, decision: String, approvedAt: Date,
  returns: [{ review: String, reason: String, at: Date }],
  action: String, due: String, completion: String, completedAt: Date,
  history: [{ actor: account, simulatedAs: account, command: String, at: { type: Date, default: Date.now } }]
}, { timestamps: true, optimisticConcurrency: true });

module.exports = mongoose.model('OppeSample', schema);
