// Adaptador de Torneos (window.torneos) sobre memoryStorage: mismo contrato que Cue/src/tools/torneos/preload.js sin proyección.
// Incluye lo que en Cue probaba la sección «Almacén» de torneos.test.js (copias, archivo dañado), ahora asíncrono.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { memoryStorage } from '../src/platform/storage.js';
import { createTorneosApi } from '../src/tools/torneos/adapter.js';

const LAUNCHER = readFileSync(new URL('./fixtures/torneos/launcher-copia.json', import.meta.url), 'utf8');
const NAMES = 'Ana Ruiz;1800\nBea Gil;1700\nCarla Sanz;1600\nDani Pons;1500\nEva Mas;1400\nFran Ros;1300';

function setup({ files = new Map(), clock = new Date(2026, 10, 30, 10), pick = null } = {}) {
  const calls = { exported: [], pdf: [] };
  const io = {
    exportFile: async (name, text) => { calls.exported.push({ name, text }); return { ok: true }; },
    pickFile: async () => pick,
    htmlToPdf: async (html, fileName) => { calls.pdf.push({ html, fileName }); return { ok: true }; },
  };
  const now = () => clock;
  return { api: createTorneosApi({ storage: memoryStorage({ files }), now, io }), files, calls, setClock: (d) => { clock = d; } };
}
const finish = async (api, id, n, result = '1-0') => {
  const t = (await api.get()).data.tournaments.find((x) => x.id === id);
  for (const p of t.rounds[n - 1].pairings) if (p.black != null) assert.equal((await api.save({ op: 'setResult', id, round: n, board: p.board, result })).ok, true);
};

test('get vacío, sin proyección', async () => {
  const { api } = setup();
  const s = await api.get();
  assert.deepEqual([s.ok, s.data, s.views, s.today, s.warning], [true, { version: 1, tournaments: [] }, {}, '2026-11-30', '']);
  assert.ok(!('projection' in s) && !('projection' in api) && !('onProjectionClosed' in api));
});

test('torneo suizo de 6: crear, jugadores, rondas, resultado, deshacer y cerrar', async () => {
  const { api, files } = setup();
  const c = await api.save({ op: 'create', item: { name: 'Abierto móvil', format: 'suizo', roundsPlan: { total: 3 } } });
  assert.equal(c.ok, true);
  const id = c.id;
  const imp = await api.save({ op: 'importPlayers', id, text: NAMES });
  assert.equal(imp.added, 6);
  const dup = await api.save({ op: 'addPlayer', id, item: { name: 'ana ruiz' } });
  assert.equal(dup.ok, false);
  assert.match(dup.error, /Ya hay un jugador llamado/);
  const g1 = await api.save({ op: 'generateRound', id });
  assert.deepEqual([g1.ok, g1.round], [true, 1]);
  const pend = await api.save({ op: 'generateRound', id });
  assert.deepEqual([pend.ok, pend.code], [false, 'pendientes']);
  await finish(api, id, 1);
  const undo = await api.save({ op: 'undoRound', id });
  assert.equal(undo.data.tournaments[0].rounds.length, 0);
  for (let n = 1; n <= 3; n++) { assert.equal((await api.save({ op: 'generateRound', id })).round, n); await finish(api, id, n, n === 2 ? '1/2-1/2' : '1-0'); }
  const full = await api.save({ op: 'generateRound', id });
  assert.deepEqual([full.ok, full.code], [false, 'completo']);
  const closed = await api.save({ op: 'close', id });
  assert.equal(closed.data.tournaments[0].status, 'terminado');
  assert.equal(closed.views[id].standings.length, 6);
  // Mismo archivo que el Launcher: torneos/torneos.json, con copia diaria antes de la primera escritura del día.
  assert.equal(JSON.parse(files.get('torneos/torneos.json')).tournaments[0].status, 'terminado');
});

test('PDF de las cuatro clases por htmlToPdf y CSV por exportFile', async () => {
  const { api, calls } = setup();
  const { id } = await api.save({ op: 'create', item: { name: 'Liga del club', format: 'suizo', roundsPlan: { total: 3 } } });
  await api.save({ op: 'importPlayers', id, text: NAMES });
  await api.save({ op: 'generateRound', id });
  for (const kind of ['cartel', 'mesas', 'clasificacion', 'acta']) {
    const r = await api.pdf({ kind, id, round: 1 });
    assert.equal(r.ok, true, kind);
    assert.match(r.file, /^chedex-liga-del-club-.*\.pdf$/);
  }
  assert.deepEqual(calls.pdf.map((p) => p.fileName), ['chedex-liga-del-club-cartel.pdf', 'chedex-liga-del-club-ronda-1.pdf', 'chedex-liga-del-club-clasificacion.pdf', 'chedex-liga-del-club-acta.pdf']);
  assert.ok(calls.pdf[2].html.includes('@page'));
  const bad = await api.pdf({ kind: 'nada', id });
  assert.deepEqual([bad.ok, calls.pdf.length], [false, 4]);
  assert.match(bad.error, /no válido/);
  const csv = await api.csv({ id });
  assert.deepEqual([csv.ok, csv.file], [true, 'chedex-liga-del-club-clasificacion.csv']);
  assert.ok(calls.exported[0].text.startsWith('﻿Puesto;Jugador;'), 'UTF-8 con BOM y ;');
  assert.equal((await api.csv({ id: 'no' })).ok, false);
});

test('copias: exportar, importar la del Launcher (conserva campos), listar, restablecer y borrar', async () => {
  const pick = { name: 'chedex-torneos-copia-2026-11-28.json', text: LAUNCHER };
  const { api, calls, setClock } = setup({ pick });
  await api.save({ op: 'create', item: { name: 'Mío', format: 'liga' } });
  const exp = await api.backup.export();
  assert.deepEqual([exp.ok, exp.file], [true, 'chedex-torneos-copia-2026-11-30.json']);
  assert.equal(JSON.parse(calls.exported[0].text).tournaments[0].name, 'Mío');
  setClock(new Date(2026, 10, 30, 11, 0, 5));
  const imp = await api.backup.import();
  assert.equal(imp.ok, true);
  assert.deepEqual(imp.data, JSON.parse(LAUNCHER), 'mismo data que la copia del Launcher, con campos desconocidos');
  assert.equal(imp.views[imp.data.tournaments[0].id].standings.length, 4);
  const { backups } = await api.backup.list();
  const previa = backups.find((b) => b.kind === 'previa');
  assert.ok(previa && backups.some((b) => b.kind === 'diaria'));
  const rest = await api.backup.restore(previa.name);
  assert.equal(rest.data.tournaments[0].name, 'Mío');
  assert.deepEqual(await api.backup.delete(previa.name), { ok: true });
  assert.ok(!(await api.backup.list()).backups.some((b) => b.name === previa.name));
  assert.equal((await api.backup.delete(previa.name)).ok, false);
  assert.match((await api.backup.restore('../torneos.json')).error, /ya no existe/);
});

// Copia hecha con la lógica del launcher 1.7.4: eliminatoria de 6 con t.seeds y el rating de Fede subido a 2500 tras la ronda 1.
test('eliminatoria del Launcher con siembra guardada y rating editado: el cuadro sigue', async () => {
  const text = readFileSync(new URL('./fixtures/torneos/launcher-ko-seeds.json', import.meta.url), 'utf8');
  const { api } = setup({ pick: { name: 'chedex-torneos-copia-2026-12-03.json', text } });
  const imp = await api.backup.import();
  const t = imp.data.tournaments[0];
  const [ana, bea, carla, dani] = t.seeds;
  assert.equal(imp.views[t.id].error, '');
  await finish(api, t.id, 1); // ganan Carla y Dani (blancas)
  const g = await api.save({ op: 'generateRound', id: t.id });
  assert.equal(g.ok, true);
  assert.deepEqual(g.data.tournaments[0].rounds[1].pairings.map((p) => [p.white, p.black]), [[ana, dani], [bea, carla]]);
  assert.deepEqual(g.data.tournaments[0].seeds, t.seeds);
  assert.equal(g.views[t.id].error, '');
});

test('importar: cancelado, JSON roto o versión más nueva no cambian nada', async () => {
  for (const [pick, re] of [[null, null], [{ name: 'x.json', text: '{ roto' }, /.+/], [{ name: 'x.json', text: '{"version":2,"tournaments":[]}' }, /nueva/]]) {
    const { api } = setup({ pick });
    await api.save({ op: 'create', item: { name: 'Mío', format: 'liga' } });
    const r = await api.backup.import();
    assert.equal(r.ok, false);
    if (re) assert.match(r.error, re); else assert.equal(r.canceled, true);
    assert.equal((await api.get()).data.tournaments[0].name, 'Mío');
  }
});

test('archivo dañado: se aparta sin borrarlo y se avisa', async () => {
  const files = new Map([['torneos/torneos.json', '{ roto']]);
  const { api } = setup({ files });
  const s = await api.get();
  assert.deepEqual(s.data.tournaments, []);
  assert.match(s.warning, /apartado/);
  assert.ok([...files.keys()].some((k) => k.startsWith('torneos/torneos.corrupt-')));
});

test('alumnos del CRM: solo lectura; sin CRM, error claro', async () => {
  const files = new Map([['crm/crm.json', JSON.stringify({ version: 1, students: [{ name: 'Lucía', level: '1450', phone: 'x' }] })]]);
  const { api } = setup({ files });
  assert.deepEqual(await api.crmStudents(), { ok: true, students: [{ id: '', name: 'Lucía', rating: 1450, lichess: '' }] });
  const empty = await setup().api.crmStudents();
  assert.deepEqual(empty, { ok: false, error: 'No hay alumnos del CRM en este equipo.' });
});
