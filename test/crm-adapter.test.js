// window.crm del móvil (src/tools/crm/adapter.js) con memoryStorage y plataforma simulada (archivos, PDF, enlaces).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { memoryStorage } from '../src/platform/storage.js';
const require = createRequire(import.meta.url);
const { createCrmApi } = require('../src/tools/crm/adapter.js');
const L = require('../src/tools/crm/logic.js');

const LAUNCHER = readFileSync(new URL('./fixtures/crm/chedex-crm-copia-launcher.json', import.meta.url), 'utf8');
const now = () => new Date(2026, 10, 30, 10);

function setup({ files = new Map(), picked = null, onChange } = {}) {
  const calls = { exported: [], pdfs: [], urls: [], changes: [] };
  const platform = {
    exportFile: async (name, text, mime) => { calls.exported.push({ name, text, mime }); return { ok: true }; },
    pickFile: async () => picked,
    htmlToPdf: async (html, fileName) => { calls.pdfs.push({ html, fileName }); return { ok: true }; },
    openUrl: async (url) => { calls.urls.push(url); },
  };
  const api = createCrmApi({ storage: memoryStorage({ files }), now, platform, onChange: onChange || ((d) => calls.changes.push(d)) });
  return { api, calls, files };
}

test('get vacío devuelve el Estado de Cue', async () => {
  const { api } = setup();
  const s = await api.get();
  assert.equal(s.ok, true);
  assert.deepEqual(s.data, L.empty());
  assert.equal(s.today, '2026-11-30');
  assert.equal(s.warning, '');
  assert.deepEqual(s.balances, {});
  assert.ok(Array.isArray(s.reminders) && s.stats && typeof s.stats.activeStudents === 'number');
});

test('save de alumno y clase; repeat crea las clases; borrar la serie con scope', async () => {
  const { api, files, calls } = setup();
  const st = await api.save({ kind: 'students', op: 'upsert', item: { name: 'Ana' } });
  assert.equal(st.ok, true);
  assert.ok(st.id && st.data.students[0].name === 'Ana');
  const sid = st.id;
  const one = await api.save({ kind: 'lessons', op: 'upsert', item: { studentId: sid, date: '2026-12-01', time: '18:00', minutes: 60 } });
  assert.equal(one.data.lessons.length, 1);
  const rep = await api.save({ kind: 'lessons', op: 'upsert', item: { studentId: sid, date: '2026-12-02', time: '17:00', minutes: 60, repeat: { count: 3 } } });
  assert.deepEqual([rep.created, rep.skipped], [3, 0]);
  const series = rep.data.lessons.filter((l) => l.seriesId);
  assert.equal(series.length, 4);
  assert.deepEqual(series.map((l) => l.date), ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23']);
  const del = await api.save({ kind: 'lessons', op: 'delete', id: series[1].id, scope: 'all' });
  assert.equal(del.count, 4);
  assert.equal(del.data.lessons.length, 1);
  assert.equal(JSON.parse(files.get('crm/crm.json')).lessons.length, 1, 'guardado en disco');
  assert.equal(calls.changes.at(-1), del.data, 'onChange recibe los datos guardados');
});

// Dos clics seguidos sin esperar al primero (la interfaz aún no ha refrescado): las dos operaciones por elemento se conservan.
test('notas y asignaciones por elemento: dos cambios rápidos no se pisan', async () => {
  const { api } = setup();
  const ana = (await api.save({ kind: 'students', op: 'upsert', item: { name: 'Ana' } })).id;
  const bea = (await api.save({ kind: 'students', op: 'upsert', item: { name: 'Bea' } })).id;
  const task = (await api.save({ kind: 'tasks', op: 'upsert', item: { title: 'Mates' } })).id;
  // Escenario A: asignar a Ana y a Bea, y luego marcar las dos como hechas, en paralelo.
  await Promise.all([ana, bea].map((studentId) => api.save({ kind: 'tasks', op: 'assign', id: task, studentId, item: { date: '2026-11-30', done: false } })));
  const [s1, s2] = await Promise.all([ana, bea].map((studentId) => api.save({ kind: 'tasks', op: 'setAssigned', id: task, studentId, patch: { done: true } })));
  assert.equal(s1.ok && s2.ok, true);
  assert.deepEqual(s2.data.tasks[0].assigned.map((a) => [a.studentId, a.done]), [[ana, true], [bea, true]]);
  // Escenario B: dos notas seguidas.
  const notes = await Promise.all(['Uno', 'Dos'].map((text) => api.save({ kind: 'students', op: 'addNote', id: ana, note: { date: '2026-11-30', text } })));
  assert.deepEqual(notes[1].data.students.find((s) => s.id === ana).notes.map((n) => n.text).sort(), ['Dos', 'Uno']);
  const un = await api.save({ kind: 'tasks', op: 'unassign', id: task, studentId: ana });
  assert.deepEqual(un.data.tasks[0].assigned.map((a) => a.studentId), [bea]);
});

test('save no válido: { ok:false, error } en español y no guarda nada', async () => {
  const { api, files } = setup();
  const r = await api.save({ kind: 'students', op: 'upsert', item: { name: '' } });
  assert.equal(r.ok, false);
  assert.match(r.error, /Falta el nombre/);
  assert.equal(files.has('crm/crm.json'), false);
});

test('backup.export comparte el JSON de Cue con su nombre', async () => {
  const { api, calls } = setup();
  await api.save({ kind: 'students', op: 'upsert', item: { name: 'Ana' } });
  const r = await api.backup.export();
  assert.deepEqual(r, { ok: true, file: 'chedex-crm-copia-2026-11-30.json' });
  const [x] = calls.exported;
  assert.equal(x.name, 'chedex-crm-copia-2026-11-30.json');
  assert.deepEqual(JSON.parse(x.text), (await api.get()).data);
  assert.equal(x.text, JSON.stringify(JSON.parse(x.text), null, 1), 'mismo formato que el Launcher (sangría 1)');
});

test('backup.import de una copia del Launcher devuelve el mismo data (campos desconocidos incluidos)', async () => {
  const { api } = setup({ picked: { name: 'chedex-crm-copia-launcher.json', text: LAUNCHER } });
  await api.save({ kind: 'students', op: 'upsert', item: { name: 'Previo' } });
  const s = await api.backup.import();
  assert.equal(s.ok, true);
  assert.deepEqual(s.data, JSON.parse(LAUNCHER));
  assert.equal(s.data.futuro.origen, 'launcher');
  const list = await api.backup.list();
  assert.equal(list.ok, true);
  assert.equal(list.backups.filter((b) => b.kind === 'previa').length, 1, 'copia previa antes de importar');
  assert.equal(api.backup.remove, undefined);
});

test('backup.import cancelado o no válido no cambia nada', async () => {
  const cancel = setup();
  assert.deepEqual(await cancel.api.backup.import(), { ok: false, canceled: true });
  const bad = setup({ picked: { name: 'x.json', text: '{roto' } });
  await bad.api.save({ kind: 'students', op: 'upsert', item: { name: 'Ana' } });
  const r = await bad.api.backup.import();
  assert.equal(r.ok, false);
  assert.match(r.error, /JSON dañado/);
  assert.equal((await bad.api.get()).data.students.length, 1);
});

test('backup.restore de una diaria', async () => {
  const { api } = setup();
  await api.save({ kind: 'students', op: 'upsert', item: { name: 'Ana' } });
  await api.save({ kind: 'students', op: 'upsert', item: { name: 'Bea' } });
  const { backups } = await api.backup.list();
  assert.deepEqual(backups.map((b) => b.name), ['diaria-2026-11-30.json']);
  const s = await api.backup.restore('diaria-2026-11-30.json');
  assert.deepEqual(s.data.students.map((x) => x.name), ['Ana']);
  assert.match((await api.backup.restore('../crm.json')).error, /ya no existe/);
});

test('report, sheet y receipt salen por htmlToPdf; ics por exportFile', async () => {
  const { api, calls } = setup({ picked: { name: 'c.json', text: LAUNCHER } });
  const s = await api.backup.import();
  const sid = s.data.students[0].id;
  assert.deepEqual(await api.report({ kind: 'gestion' }), { ok: true, file: 'chedex-informe-gestion-' + L.todayISO() + '.pdf' });
  assert.match(calls.pdfs[0].html, /Informe de gestión/);
  assert.match(calls.pdfs[0].html, /@page/);
  assert.equal((await api.report({ kind: 'progreso', studentId: sid })).ok, true);
  assert.match((await api.report({ kind: 'progreso', studentId: 'x' })).error, /Elige un alumno/);
  const task = s.data.tasks[0].id;
  assert.equal((await api.sheet({ taskIds: [task], solutions: true })).ok, true);
  assert.match(calls.pdfs.at(-1).html, /tools\/crm\/pieces\/wK\.svg/);
  const pay = s.data.payments[0].id;
  assert.match((await api.receipt({ paymentId: pay })).file, /^chedex-recibo-/);
  const ics = await api.ics({ from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual([ics.ok, ics.count, ics.file], [true, 4, 'chedex-agenda-2026-11-30.ics']);
  assert.match(calls.exported.at(-1).text, /^BEGIN:VCALENDAR/);
  assert.match((await api.ics({ from: '2030-01-01', to: '2030-01-02' })).error, /No hay clases/);
});

test('PDF con error del plugin → { ok:false, error }', async () => {
  const { api } = setup();
  const failing = createCrmApi({ storage: memoryStorage(), now, platform: { htmlToPdf: async () => ({ ok: false, error: 'No se pudo generar el PDF.' }) } });
  assert.deepEqual(await failing.report({ kind: 'gestion' }), { ok: false, error: 'No se pudo generar el PDF.' });
  assert.equal((await api.get()).ok, true);
});

test('position y openLink', async () => {
  const { api, calls } = setup();
  assert.deepEqual(await api.position('1. e4 e5'), { ok: true, fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' });
  assert.equal((await api.position('nada')).ok, false);
  assert.deepEqual(await api.openLink('https://lichess.org/@/ana'), { ok: true });
  assert.deepEqual(calls.urls, ['https://lichess.org/@/ana']);
  assert.match((await api.openLink('javascript:alert(1)')).error, /no es válido/);
});

test('archivo dañado al abrir: se aparta y get avisa', async () => {
  const files = new Map([['crm/crm.json', '{roto']]);
  const { api } = setup({ files });
  const s = await api.get();
  assert.equal(s.ok, true);
  assert.match(s.warning, /apartado/);
  assert.ok([...files.keys()].some((k) => k.startsWith('crm/crm.corrupt-')));
});

test('un fallo de onChange no estropea el guardado', async () => {
  const { api } = setup({ onChange: () => { throw new Error('x'); } });
  assert.equal((await api.save({ kind: 'students', op: 'upsert', item: { name: 'Ana' } })).ok, true);
});
