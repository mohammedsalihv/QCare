import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

test('OPPE findings render measured targets and keep renewal content scoped', async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)), configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }
  });
  try {
    const { default: Findings } = await vite.ssrLoadModule('/src/components/OppeFindings.jsx');
    const render = (row, options) => renderToStaticMarkup(createElement(Findings, { row, ...options }));
    const metric = { name: 'Rate', value: 0, target: 0, targetDirection: 'lower', unit: '%' };
    const row = { results: [metric], evidence: 'Private evidence', returns: [{ _id: '1', reason: 'Private revision' }] };
    assert.match(render(row), /Target met/);
    assert.match(render(row), /0%/);
    assert.match(render(row), /Private revision/);
    const renewal = render(row, { renewal: true });
    assert.doesNotMatch(renewal, /Private|Training scenario|Sample audit lead/);
    assert.match(renewal, /No notes recorded/);
    assert.match(render({ results: [{ ...metric, targetStrict: true }] }), /Target not met/);
    assert.match(render({ results: [{ ...metric, value: 1 }] }), /Above target/);
    assert.match(render({ results: [{ ...metric, targetDirection: undefined }] }), /Rule not recorded/);
    assert.match(render({ results: [{ ...metric, target: 95 }] }, { sample: true }), /Below target/);
    assert.match(render({ insufficientData: true }), /Insufficient case volume/);
    assert.doesNotMatch(render({ results: [{ ...metric, target: null }] }), /Target met|Above target|Below target/);
  } finally {
    await vite.close();
  }
});
