const mongoose = require('mongoose');

// Explicit per-installation roster. Assignment to a sample alone never enables switching.
module.exports = mongoose.model('OppeTestAccount', new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  label: { type: String, required: true }
}));
