const test = require('node:test');
const assert = require('node:assert/strict');
const { statusTone } = require('../utils/statusTone');
const palette = require('../utils/statusPalette.json');

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const c = parseInt(pair, 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

test('statuses are unambiguous and readable on badge backgrounds and paper', () => {
  const seen = new Set();
  for (const [tone, group] of Object.entries(palette)) {
    for (const value of group.values.split('|')) {
      assert.ok(!seen.has(value), value);
      seen.add(value);
      assert.equal(statusTone(value), tone);
    }
    for (const bg of [group.background, '#ffffff', '#f1f5f9']) {
      assert.ok((luminance(bg) + .05) / (luminance(group.ink) + .05) >= 4.5, tone);
    }
  }
});

test('unassessed and pending records stay distinct from successful ones', () => {
  assert.equal(statusTone('Not assessed'), 'neutral');
  assert.equal(statusTone('Non-Compliant'), 'danger');
  assert.equal(statusTone('PENDING_APPROVAL'), 'warning');
  assert.equal(statusTone('Awaiting closure review'), 'review');
  assert.equal(statusTone('Closed'), 'success');
  assert.equal(statusTone('Unrecognised'), 'neutral');
});

test('reports render with status and risk colours', async () => {
  const reports = await Promise.all([
    require('../utils/incidentPdf')({ incidentId: 'TEST', title: 'Test case', status: 'Pending', riskLevel: 'High', harmLevel: 'No harm' }),
    require('../utils/incidentSummaryPdf')({ statuses: [{ _id: 'Closed', count: 1 }], risks: [{ _id: 'Low', count: 1 }], total: 1, categories: [], overdue: 0 }),
    require('../utils/clinicalAuditReport')({ _id: 'TEST', auditTitle: 'Test audit', status: 'scheduled' }),
    require('../utils/documentTemplate')({ name: 'Test document', ref: 'TEST' }, 1)
  ]);
  for (const report of reports) assert.equal((report.data || report).subarray(0, 5).toString(), '%PDF-');
});
