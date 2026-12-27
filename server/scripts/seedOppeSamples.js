// Run explicitly from server/. Never replace progress when redeploying.
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const Sample = require('../models/OppeSample');
const { sampleEvaluations } = require('../utils/oppeSamples');

async function seed() {
  await mongoose.connect(process.env.MONGO_URL);
  await Sample.init();
  for (const fields of sampleEvaluations()) {
    const sample = new Sample(fields);
    await sample.validate();
    await Sample.updateOne({ code: sample.code }, { $setOnInsert: {
      ...sample.toObject(), __v: 0, createdAt: new Date(), updatedAt: new Date()
    } }, { upsert: true, timestamps: false });
  }
  console.log(await Sample.find().sort({ code: 1 }).select('code status -_id').lean());
}

seed().catch(error => { console.error('OPPE sample setup failed', error.name, error.code); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
