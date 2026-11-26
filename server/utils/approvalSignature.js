const mongoose = require('mongoose');
const { createHash, randomUUID } = require('node:crypto');
const { inflateSync } = require('node:zlib');
const { currentMetadata } = require('./requestAudit');

// Only the canonical, non-interlaced canvas PNG format is accepted. No SVG or external URLs.
function validateSignature(value) {
  if (typeof value !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value) || value.length > 180000) throw Error('Use a signature image smaller than 128 KB.');
  const bytes = Buffer.from(value.split(',')[1], 'base64');
  if (bytes.length > 128 * 1024 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw Error('Invalid signature PNG.');
  let offset = 8, width, height, channels, ended = false; const parts = [];
  while (offset + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
    if (size > bytes.length - offset - 12) throw Error('Invalid PNG chunk.');
    const data = bytes.subarray(offset + 8, offset + 8 + size);
    if (type === 'IHDR') {
      if (offset !== 8 || size !== 13) throw Error('Invalid PNG header.');
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); channels = data[9] === 6 ? 4 : data[9] === 2 ? 3 : 0;
      if (!width || !height || width > 1200 || height > 400 || data[8] !== 8 || !channels || data[10] || data[11] || data[12]) throw Error('Use a PNG signature up to 1200 × 400 pixels.');
    } else if (type === 'IDAT') parts.push(data);
    else if (type === 'IEND') { if (size) throw Error('Invalid PNG ending.'); ended = true; offset += size + 12; break; }
    else if (!['sRGB', 'gAMA', 'pHYs', 'cHRM'].includes(type)) throw Error('Unsupported PNG format. Upload through the profile signature editor.');
    offset += size + 12;
  }
  if (!ended || offset !== bytes.length || !parts.length || !channels) throw Error('Incomplete signature PNG.');
  const stride = width * channels + 1, raw = inflateSync(Buffer.concat(parts), { maxOutputLength: stride * height });
  if (raw.length !== stride * height) throw Error('Invalid PNG image data.');
  for (let row = 0; row < height; row++) if (raw[row * stride] > 4) throw Error('Invalid PNG filter.');
  return { image: value, version: randomUUID(), hash: createHash('sha256').update(bytes).digest('hex'), updatedAt: new Date() };
}
const schema = new mongoose.Schema({
  decision: String, actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, name: String, employeeId: String,
  designation: String, at: Date, recordVersion: Number, signatureVersion: String, signatureHash: String, image: String,
  requestId: String, ipAddress: String, browser: String
}, { _id: true });
function plugin(model) {
  model.add({ approvalSignatures: { type: [schema], default: undefined } });
  model.pre('save', function () {
    if (this.isModified('approvalSignatures') && !this.$locals.signatureWrite) throw Error('Approval signatures can only be recorded by the approval workflow.');
  });
  model.post('save', function () { this.$locals.signatureWrite = false; });
  for (const method of ['findOneAndUpdate', 'updateOne', 'updateMany', 'replaceOne']) model.pre(method, function () {
    const update = this.getUpdate();
    const protectedKey = value => value && typeof value === 'object' && Object.entries(value).some(([key, v]) => key === 'approvalSignatures' || key.startsWith('approvalSignatures.') || protectedKey(v));
    if (Array.isArray(update) || protectedKey(update)) throw Error('Approval signatures cannot be replaced through record updates.');
  });
}
function appendSignature(record, user, decision) {
  const meta = currentMetadata(), signature = user.signature;
  record.$locals ||= {};
  record.$locals.signatureWrite = true;
  if (!record.approvalSignatures) record.approvalSignatures = [];
  record.approvalSignatures.push({ decision, actor: user._id, name: user.employeeName, employeeId: user.employeeId,
    designation: user.designation || user.role, at: new Date(), recordVersion: (record.__v || 0) + 1,
    signatureVersion: signature?.version, signatureHash: signature?.hash, image: signature?.image,
    requestId: meta.requestId, ipAddress: meta.ipAddress, browser: meta.browser });
}
module.exports = { validateSignature, plugin, appendSignature };
