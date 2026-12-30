const mongoose = require('mongoose');
const { Schema } = mongoose;
const person = () => ({ type: Schema.Types.ObjectId, ref: 'User', required: true });
const schema = new Schema({
  testOnly: { type: Boolean, immutable: true },
  clinician: person(), reviewer: person(), approver: person(), createdBy: person(),
  department: String,
  period: { type: String, required: true, match: /^20\d\d-(Q[1-4]|H[12]|Annual)$/ },
  scope: { type: String, required: true },
  evidence: { type: String, required: true },
  insufficientData: Boolean,
  returns: [{ review: String, reason: String, at: Date }],
  results: [{
    _id: false,
    indicator: { type: Schema.Types.ObjectId, ref: 'KPIIndicator', required: true },
    code: String, name: String, unit: String, target: Number,
    targetDirection: { type: String, enum: ['higher', 'lower'] }, targetStrict: Boolean,
    value: { type: Number, required: true }
  }],
  status: { type: String, enum: ['HOD review', 'Pending approval', 'Approved', 'Action open', 'Completed'], default: 'HOD review' },
  review: String, reviewedAt: Date, decision: String, approvedAt: Date,
  action: String, owner: { type: Schema.Types.ObjectId, ref: 'User' }, due: String,
  completion: String, completedAt: Date
}, { timestamps: true, optimisticConcurrency: true });
schema.plugin(require('../utils/approvalSignature').plugin);
schema.index({ clinician: 1, period: 1 }, { unique: true });
module.exports = mongoose.model('OppeEvaluation', schema);
