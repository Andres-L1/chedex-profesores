// Seguimiento · adaptador (window.seguimiento) con fetch simulado y memoryStorage: mismo contrato que Cue/preload.js.
// Foco 5: sin conexión o Lichess con 429/404 → mensaje claro en español y la caché de seguimiento.json intacta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../src/platform/storage.js';
import { createSeguimientoApi } from '../src/tools/seguimiento/adapter.js';

const USER = { id: 'ana_r', username: 'ana_r', perfs: { blitz: { games: 40, rating: 1500 }, rapid: { games: 3, rating: 1400, prov: true } } };
const RH = [{ name: 'blitz', points: [[2026, 9, 1, 1450], [2026, 10, 20, 1500]] }];
const resp = (status, body, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body });
const NOW = new Date(2026, 10, 29, 12, 0, 0);

function setup({ script = [], crm } = {}) {
  const files = new Map();
  if (crm) files.set('crm/crm.json', JSON.stringify(crm));
  const calls = [], waits = [], pdfs = [];
  const fetch = async (url) => {
    calls.push(url);
    const next = script.shift();
    if (next instanceof Error) throw next;
    if (typeof next === 'function') return next();
    return next;
  };
  const api = createSeguimientoApi({ storage: memoryStorage({ files }), fetch, now: () => NOW,
    wait: async (ms) => { waits.push(ms); }, htmlToPdf: async (html, name) => { pdfs.push({ html, name }); return { ok: true }; } });
  return { api, files, calls, waits, pdfs, script };
}

test('list, addManual, setLichess, remove: { ok } y errores en español', async () => {
  const { api, files } = setup({ crm: { students: [{ id: 'a', name: 'Ana Ruiz', lichess: 'ana_r', email: 'SECRETO' }, { id: 'b', name: 'Beto' }] } });
  let r = await api.list();
  assert.equal(r.ok, true);
  assert.equal(r.today, '2026-11-29');
  assert.equal(r.busy, false);
  assert.deepEqual(r.people.map((p) => [p.id, p.lichess, p.source]), [['crm:a', 'ana_r', 'crm'], ['crm:b', '', 'crm']]);
  assert.ok(!JSON.stringify(r).includes('SECRETO'), 'solo id, nombre y usuario del CRM');
  r = await api.addManual({ name: 'Luis', lichess: '@luis_9' });
  assert.equal(r.ok, true); assert.match(r.id, /^m:/);
  assert.equal(r.people[2].lichess, 'luis_9');
  r = await api.addManual({ name: '', lichess: 'x9' });
  assert.deepEqual(r, { ok: false, error: 'Falta el nombre del alumno.' });
  r = await api.setLichess({ id: 'crm:b', lichess: 'beto_7' });
  assert.equal(r.people[1].lichess, 'beto_7');
  r = await api.remove('crm:a');
  assert.equal(r.ok, false); assert.match(r.error, /CRM/);
  const id = (await api.list()).people[2].id;
  r = await api.remove(id);
  assert.equal(r.people.length, 2);
  assert.ok(files.has('seguimiento/seguimiento.json'));
  assert.ok(!files.get('crm/crm.json').includes('beto_7'), 'el CRM no se toca');
});

test('refresh: guarda la caché, avisa del progreso y pausa entre alumnos', async () => {
  const { api, calls, waits } = setup({ script: [resp(200, USER), resp(200, RH), resp(200, { ...USER, username: 'eva_1' }), resp(200, [])] });
  await api.addManual({ name: 'Ana', lichess: 'ana_r' });
  await api.addManual({ name: 'Eva', lichess: 'eva_1' });
  const progress = [];
  api.onProgress((p) => progress.push(p));
  const r = await api.refresh('all');
  assert.equal(r.ok, true); assert.equal(r.refreshed, 2); assert.deepEqual(r.errors, {});
  assert.deepEqual(calls, ['https://lichess.org/api/user/ana_r', 'https://lichess.org/api/user/ana_r/rating-history', 'https://lichess.org/api/user/eva_1', 'https://lichess.org/api/user/eva_1/rating-history']);
  assert.deepEqual(waits, [1000], 'una pausa entre alumnos');
  assert.deepEqual(progress.map((p) => [p.done, p.total, p.name]), [[0, 2, 'Ana'], [1, 2, 'Eva'], [2, 2, undefined]]);
  const ana = r.people.find((p) => p.name === 'Ana');
  assert.equal(ana.cache.fetchedAt, NOW.toISOString());
  assert.equal(ana.cache.user.perfs.blitz.rating, 1500);
  assert.ok(ana.cache.history.general, 'General calculada al listar');
  assert.deepEqual(r.people.find((p) => p.name === 'Eva').cache.history, {}, 'cuenta sin partidas');
  assert.deepEqual(await api.refresh([]), { ok: false, error: 'No hay alumnos con usuario de Lichess que actualizar.' });
});

test('refresh: 429 con Retry-After espera y reintenta; 404 del historial = cuenta sin historial', async () => {
  const { api, waits } = setup({ script: [resp(429, {}, { 'retry-after': '7' }), resp(200, USER), resp(404, { error: 'Not found' })] });
  const { id } = await api.addManual({ name: 'Ana', lichess: 'ana_r' });
  const r = await api.refresh([id]);
  assert.deepEqual(r.errors, {});
  assert.deepEqual(waits, [7000]);
  const c = r.people[0].cache;
  assert.equal(c.user.perfs.blitz.rating, 1500);
  assert.deepEqual(Object.keys(c.history), [], 'sin historial, pero con ELO actual');
});

test('foco 5: sin conexión, 429 repetido o usuario inexistente → mensaje claro y caché intacta', async () => {
  const s = setup({ script: [resp(200, USER), resp(200, RH)] });
  const { id } = await s.api.addManual({ name: 'Ana', lichess: 'ana_r' });
  await s.api.refresh([id]);
  const saved = s.files.get('seguimiento/seguimiento.json');
  assert.ok(JSON.parse(saved).cache[id]);
  const cases = [
    [[new TypeError('Failed to fetch')], 'Lichess no responde. Comprueba la conexión a internet.'],
    [[resp(429, {}), resp(429, {})], 'Lichess ha recibido demasiadas peticiones. Espera un minuto y vuelve a intentarlo.'],
    [[resp(404, {})], 'Ese usuario no existe en Lichess.'],
    [[resp(200, USER), new TypeError('Failed to fetch')], 'Lichess no responde. Comprueba la conexión a internet.'],
    [[resp(500, {})], 'Lichess no responde. Comprueba la conexión a internet. (código 500)'],
  ];
  for (const [script, msg] of cases) {
    s.script.push(...script);
    const r = await s.api.refresh([id]);
    assert.equal(r.ok, true);
    assert.deepEqual(r.errors, { [id]: msg });
    assert.equal(s.files.get('seguimiento/seguimiento.json'), saved, 'seguimiento.json no cambia: ' + msg);
    assert.equal(r.people[0].cache.user.perfs.blitz.rating, 1500, 'se siguen mostrando los datos guardados');
    assert.equal((await s.api.list()).busy, false);
  }
});

test('refresh: una sola actualización a la vez', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { api } = setup({ script: [async () => { await gate; return resp(200, USER); }, resp(200, RH)] });
  const { id } = await api.addManual({ name: 'Ana', lichess: 'ana_r' });
  const first = api.refresh([id]);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await api.list()).busy, true);
  assert.deepEqual(await api.refresh([id]), { ok: false, error: 'Ya se están actualizando los datos.' });
  release();
  assert.equal((await first).ok, true);
});

test('objetivos: start = ELO actual de la caché; PDF por htmlToPdf', async () => {
  const { api, pdfs } = setup({ script: [resp(200, USER), resp(200, RH)] });
  const { id } = await api.addManual({ name: 'Ana <b>', lichess: 'ana_r' });
  let r = await api.pdf({ id, perf: 'blitz', range: 90, note: '' });
  assert.equal(r.ok, false); assert.match(r.error, /Actualiza/); assert.equal(pdfs.length, 0, 'sin datos no se genera');
  r = await api.pdfClass({ perf: 'blitz', range: 90 });
  assert.equal(r.ok, false); assert.match(r.error, /Ningún alumno/);
  await api.refresh([id]);
  r = await api.setGoal({ id, perf: 'blitz', target: 1600, by: '2026-12-31' });
  assert.deepEqual(r.people[0].goal, { perf: 'blitz', target: 1600, by: '2026-12-31', start: 1500, setAt: '2026-11-29' });
  r = await api.setGoal({ id: 'm:nadie', perf: 'blitz', target: 1600, by: '2026-12-31' });
  assert.deepEqual(r, { ok: false, error: 'Ese alumno ya no existe.' });
  r = await api.clearGoal(id);
  assert.equal(r.people[0].goal, null);
  r = await api.pdf({ id, perf: 'blitz', range: 90, note: 'Bien' });
  assert.deepEqual(r, { ok: true });
  assert.equal(pdfs[0].name, 'chedex-informe-ana-b-2026-11-29.pdf');
  assert.ok(pdfs[0].html.includes('Ana &lt;b&gt;') && pdfs[0].html.includes('@page'));
  r = await api.pdfClass({ perf: 'general', range: 0, note: '' });
  assert.equal(r.ok, true);
  assert.equal(pdfs[1].name, 'chedex-informe-clase-2026-11-29.pdf');
});
