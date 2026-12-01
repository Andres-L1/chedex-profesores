import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewer, checkUpdate } from '../src/shared/update.js';

test('isNewer compara versiones numéricamente', async () => {
  assert.equal(isNewer('v1.0.10', '1.0.9'), true);
  assert.equal(isNewer('1.0.3', '1.0.3'), false);
  assert.equal(isNewer('1.0.2', '1.0.3'), false);
  assert.equal(isNewer('1.1', '1.0.9'), true);
});

test('checkUpdate: nueva, al día y errores con mensaje', async () => {
  const ok = (tag) => async () => ({ ok: true, json: async () => ({ tag_name: tag }) });
  assert.deepEqual(await checkUpdate('1.0.3', ok('v1.0.4')), { latest: '1.0.4', newer: true });
  assert.deepEqual(await checkUpdate('1.0.3', ok('v1.0.3')), { latest: '1.0.3', newer: false });
  await assert.rejects(checkUpdate('1.0.3', async () => { throw new Error('x'); }), /conexión/);
  await assert.rejects(checkUpdate('1.0.3', async () => ({ ok: false })), /más tarde/);
});
