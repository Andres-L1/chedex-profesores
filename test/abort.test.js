import test from 'node:test';
import assert from 'node:assert/strict';
import { timeoutSignal, anySignal } from '../src/shared/abort.js';
import { fetchLichess } from '../src/tools/seguimiento/lichess.js';

test('timeoutSignal y anySignal abortan', async () => {
  const t = timeoutSignal(10);
  assert.equal(t.aborted, false);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(t.aborted, true);
  const a = new AbortController();
  const any = anySignal([a.signal, new AbortController().signal]);
  a.abort();
  assert.equal(any.aborted, true);
  assert.equal(anySignal([AbortSignal.abort()]).aborted, true);
});

test('fetchLichess funciona en un WebView sin AbortSignal.timeout ni .any', async () => {
  const t = AbortSignal.timeout, n = AbortSignal.any;
  delete AbortSignal.timeout; delete AbortSignal.any;
  try {
    const fetch = async (url) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => (url.includes('rating-history') ? [] : { username: 'ana', perfs: {} }) });
    const r = await fetchLichess('ana', { fetch, wait: async () => {} });
    assert.ok(r);
  } finally { AbortSignal.timeout = t; AbortSignal.any = n; }
});
