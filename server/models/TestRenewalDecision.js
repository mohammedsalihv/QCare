const mongoose = require('mongoose');

// Each admin's practice outcome is separate from the clinical request and SAMPLE-E.
module.exports = mongoose.model('TestRenewalDecision', new mongoose.Schema({
  _id: String,
  reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  renewal: { type: mongoose.Schema.Types.ObjectId, ref: 'ClinicalPrivilege', required: true },
  status: { type: String, enum: ['approved', 'rejected', 'pending-approval'], required: true },
  reviewNotes: { type: String, maxlength: 2000 },
  reviewedAt: Date
}, { timestamps: true }));
