import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seal, open } from '../src/shared/cloud-crypto.js';

const PASS = 'contraseña-de-prueba-1';
const fast = { iter: 1000 }; // iter bajo para que las pruebas vayan rápidas

const rejectsCode = (p, code) => assert.rejects(p, (e) => e instanceof Error && e.code === code);

test('ida y vuelta con la forma del sobre', async () => {
  const env = await seal('{"hola":"mundo ñ"}', PASS, fast);
  const o = JSON.parse(env);
  assert.deepEqual(Object.keys(o).sort(), ['ct', 'iter', 'iv', 'kdf', 'salt', 'v']);
  assert.equal(o.v, 1);
  assert.equal(o.kdf, 'PBKDF2-SHA256');
  assert.equal(o.iter, 1000);
  for (const k of ['salt', 'iv', 'ct']) assert.match(o[k], /^[A-Za-z0-9_-]+$/);
  assert.equal(await open(env, PASS), '{"hola":"mundo ñ"}');
});

test('iter por defecto es 600000', async () => {
  const o = JSON.parse(await seal('x', PASS));
  assert.equal(o.iter, 600000);
});

test('contraseña equivocada da WRONG_PASSWORD', async () => {
  const env = await seal('secreto', PASS, fast);
  await rejectsCode(open(env, 'otra-contraseña'), 'WRONG_PASSWORD');
});

test('ct manipulado da WRONG_PASSWORD', async () => {
  const o = JSON.parse(await seal('secreto', PASS, fast));
  const c = o.ct[0] === 'A' ? 'B' : 'A';
  o.ct = c + o.ct.slice(1);
  await rejectsCode(open(JSON.stringify(o), PASS), 'WRONG_PASSWORD');
});

test('sobre sin salt o mal formado da BAD_ENVELOPE', async () => {
  const o = JSON.parse(await seal('secreto', PASS, fast));
  delete o.salt;
  await rejectsCode(open(JSON.stringify(o), PASS), 'BAD_ENVELOPE');
  await rejectsCode(open('no es json', PASS), 'BAD_ENVELOPE');
  await rejectsCode(open('null', PASS), 'BAD_ENVELOPE');
  const bad = JSON.parse(await seal('secreto', PASS, fast));
  await rejectsCode(open(JSON.stringify({ ...bad, iv: bad.iv + '=' }), PASS), 'BAD_ENVELOPE');
  await rejectsCode(open(JSON.stringify({ ...bad, v: 2 }), PASS), 'BAD_ENVELOPE');
  await rejectsCode(open(JSON.stringify({ ...bad, iter: 0 }), PASS), 'BAD_ENVELOPE');
});

test('el fixture se abre', async () => {
  const env = readFileSync(new URL('./fixtures/cloud-envelope.json', import.meta.url), 'utf8');
  assert.equal(JSON.parse(env).iter, 600000);
  assert.equal(await open(env, PASS), '{"hola":"mundo ñ"}');
});

test('dos seal del mismo texto dan sal e IV distintos', async () => {
  const a = JSON.parse(await seal('igual', PASS, fast));
  const b = JSON.parse(await seal('igual', PASS, fast));
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.iv, b.iv);
});
