const palette = require('./statusPalette.json');
const tones = new Map(Object.entries(palette).flatMap(([tone, group]) =>
  group.values.split('|').map(value => [value, tone])
));

function statusTone(value) {
  const key = String(value ?? '').trim().toLowerCase().replace(/[-_\s]+/g, ' ');
  return tones.get(key) || 'neutral';
}

module.exports = { statusTone, statusColor: value => palette[statusTone(value)].ink };
