// Ejercicios: manifiesto, instalación del paquete, selección, problema → diagrama, historial y HTML de la ficha.
// Copia adaptada de Cue/test/ejercicios.test.js: almacenamiento de la app (memoryStorage) y funciones asíncronas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../src/platform/storage.js';
import * as L from '../src/tools/ejercicios/logic.js';
import * as P from '../src/tools/ejercicios/pack.js';
import * as H from '../src/tools/ejercicios/history.js';
import * as D from '../src/tools/ejercicios/documents.js';
import { FOOL, MATE2, PROMO, pack } from './fixtures/ejercicios/puzzles.js';

const ids = async (storage) => (await P.parsePack(await P.readPack(storage))).puzzles.map((p) => p.id);

test('manifiesto', () => {
  const m = pack([JSON.stringify(FOOL)]).manifest;
  assert.deepEqual(L.parseManifest(m), m);
  assert.throws(() => L.parseManifest({ ...m, format: 2 }), /actualiza la app/);
  assert.throws(() => L.parseManifest({ ...m, sha256: 'abc' }), /no es válid/);
  assert.throws(() => L.parseManifest({ ...m, bytes: 0 }), /no es válid/);
  assert.throws(() => L.parseManifest(null), /no es válid/);
});

test('instalar y cargar: ausente o dañada = sin base; descarga incompleta o dañada no instala nada', async () => {
  const files = new Map();
  const storage = memoryStorage({ files });
  assert.equal(await P.readPack(storage), null, 'sin base: nada que leer');
  assert.deepEqual(await P.parsePack(null), { total: 0, puzzles: [] });
  assert.equal(await P.readMeta(storage), null);
  const a = pack([JSON.stringify(FOOL), '{roto', JSON.stringify({ id: 'x' }), JSON.stringify(MATE2)]);
  await P.installPack({ storage, manifest: a.manifest, gz: a.gz, now: () => new Date('2026-12-02T10:00:00Z') });
  assert.deepEqual(await ids(storage), ['fool1', '00sHx'], 'líneas rotas o incompletas se omiten');
  assert.equal((await P.parsePack(await P.readPack(storage))).total, 2);
  assert.equal((await P.readMeta(storage)).date, '2026-12-01');
  assert.equal((await P.readMeta(storage)).installedAt, '2026-12-02T10:00:00.000Z');
  const kept = (await P.parsePack(await P.readPack(storage), (p) => p.rating > 1000)).puzzles.map((p) => p.id);
  assert.deepEqual(kept, ['00sHx'], 'filtro al leer: solo se guardan en memoria los que sirven');

  // sha256 incorrecto o tamaño distinto: no se instala y la base anterior queda intacta.
  const b = pack([JSON.stringify(PROMO)], '2027-01-01');
  await assert.rejects(P.installPack({ storage, manifest: { ...b.manifest, sha256: '0'.repeat(64) }, gz: b.gz }), /dañad/);
  await assert.rejects(P.installPack({ storage, manifest: b.manifest, gz: b.gz.subarray(0, 10) }), /incomplet/);
  assert.deepEqual(await ids(storage), ['fool1', '00sHx']);
  assert.equal((await P.readMeta(storage)).date, '2026-12-01');
  assert.deepEqual([...files.keys()].sort(), ['ejercicios/meta.json', 'ejercicios/puzzles.ndjson.gz.b64'], 'sin temporales sueltos');

  // Base dañada en el almacenamiento: no rompe, devuelve vacío.
  files.set('ejercicios/puzzles.ndjson.gz.b64', btoa('no es gzip'));
  assert.deepEqual(await P.parsePack(await P.readPack(storage)), { total: 0, puzzles: [] });
  files.set('ejercicios/puzzles.ndjson.gz.b64', '%%% no es base64');
  assert.deepEqual(await P.parsePack(await P.readPack(storage)), { total: 0, puzzles: [] });
  const cut = pack([JSON.stringify(FOOL), JSON.stringify(MATE2)]);
  files.set('ejercicios/puzzles.ndjson.gz.b64', btoa(String.fromCharCode(...cut.gz.subarray(0, cut.gz.length - 12))));
  assert.equal((await P.parsePack(await P.readPack(storage))).total, 0, 'gzip cortado = dañada');
  files.set('ejercicios/meta.json', '{');
  assert.equal(await P.readMeta(storage), null);
  await P.removePack(storage);
  assert.deepEqual([...files.keys()], []);
  // meta sin el paquete = sin base
  files.set('ejercicios/meta.json', JSON.stringify(a.manifest));
  assert.equal(await P.readMeta(storage), null);
});

test('selección', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const list = Array.from({ length: 60 }, (_, i) => ({ id: 'p' + i, rating: 800 + i * 20, themes: [i % 2 ? 'fork' : 'pin'] }));
  const r = L.selectPuzzles(list, { themes: ['fork'], minRating: 1000, maxRating: 1600, count: 9, exclude: new Set(), rng });
  assert.equal(r.picked.length, 9);
  assert.equal(new Set(r.picked.map((p) => p.id)).size, 9, 'sin repetidos');
  assert.ok(r.picked.every((p) => p.themes.includes('fork') && p.rating >= 1000 && p.rating <= 1600));
  assert.equal(r.shortage, 0);
  assert.equal(r.available, 15);
  const ex = new Set(r.picked.map((p) => p.id));
  const r2 = L.selectPuzzles(list, { themes: ['fork'], minRating: 1000, maxRating: 1600, count: 9, exclude: ex, rng });
  assert.ok(r2.picked.every((p) => !ex.has(p.id)), 'respeta exclude');
  assert.equal(r2.picked.length, 6);
  assert.equal(r2.shortage, 3, 'menos candidatos que los pedidos');
  const none = L.selectPuzzles(list, { themes: ['mateIn3'], minRating: 0, maxRating: 4000, count: 6, exclude: new Set(), rng });
  assert.deepEqual([none.picked.length, none.shortage], [0, 6]);
  assert.equal(L.selectPuzzles(list, { themes: [], minRating: 0, maxRating: 4000, count: 6, rng }).picked.length, 6, 'sin temas = todos');
  const asc = (a) => a.every((p, i) => !i || a[i - 1].rating <= p.rating);
  assert.ok(asc(r.picked), 'ordenados de fácil a difícil');
  const mix = L.selectPuzzles(list, { themes: ['fork', 'pin'], minRating: 0, maxRating: 4000, count: 6, rng }).picked;
  assert.ok(asc(mix), 'ordenados con varios temas');
  assert.deepEqual([mix.filter((p) => p.themes[0] === 'fork').length, mix.filter((p) => p.themes[0] === 'pin').length], [3, 3], 'reparto equilibrado entre temas');
});

test('problema → diagrama', () => {
  const a = L.toDiagram(FOOL);
  assert.equal(a.turn, 'b');
  assert.equal(a.fen, 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2');
  assert.deepEqual(a.solution, ['Qh4#']);
  const b = L.toDiagram(MATE2);
  assert.equal(b.turn, 'w');
  assert.deepEqual(b.solution, ['Be6+', 'Kd8', 'Qf8#']);
  assert.deepEqual(L.toDiagram(PROMO).solution, ['a8=Q']);
  assert.throws(() => L.toDiagram({ ...FOOL, moves: 'g2g4 a1a8' }));
  assert.equal(L.solutionText(b.fen, b.solution), '18. Ae6+ Rd8 19. Df8#');
  assert.equal(L.solutionText(a.fen, a.solution), '2… Dh4#');
  assert.equal(L.toSpanish('exd8=Q+'), 'exd8=D+');
  assert.equal(L.toSpanish('O-O'), 'O-O');
  assert.ok(L.THEMES_ES.some((t) => t.id === 'mateIn1' && t.label === 'Mate en 1'));
  assert.equal(L.LEVELS[0].max, 999);
});

test('historial: máximo 2000 ids, los más recientes', async () => {
  const files = new Map();
  const storage = memoryStorage({ files });
  assert.deepEqual(await H.load(storage), []);
  await H.add(storage, ['a', 'b']);
  await H.add(storage, ['b', 'c']);
  assert.deepEqual(await H.load(storage), ['a', 'b', 'c']);
  await H.add(storage, Array.from({ length: 2100 }, (_, i) => 'n' + i));
  const h = await H.load(storage);
  assert.equal(h.length, 2000);
  assert.equal(h[h.length - 1], 'n2099', 'conserva los más recientes');
  files.set('ejercicios/history.json', '{roto');
  assert.deepEqual(await H.load(storage), []);
  await H.clear(storage);
  assert.deepEqual(await H.load(storage), []);
});

test('HTML de la ficha', () => {
  const items = [FOOL, MATE2].map((p) => ({ ...p, ...L.toDiagram(p) }));
  const html = D.sheetHtml({ title: 'Mates <rápidos>', student: 'Lucía & Co', date: '2026-11-29', items, solutions: true });
  assert.ok(html.includes('Mates &lt;rápidos&gt;') && html.includes('Lucía &amp; Co'), 'texto escapado');
  assert.ok(html.includes('Juegan negras') && html.includes('Juegan blancas'));
  assert.ok(html.includes('Soluciones') && html.includes('Df8#'));
  assert.ok(html.includes('@page') && html.includes('tfoot { display: table-row-group; }'), 'márgenes, pie y tfoot (prueba de PDF)');
  assert.ok(!D.sheetHtml({ title: 'X', date: '2026-11-29', items, solutions: false }).includes('Soluciones'));
  const svgW = D.boardSvg('8/8/8/8/8/8/8/K7 w - - 0 1');
  assert.ok(/^<svg/.test(svgW) && svgW.includes('href="#wK"'));
  assert.ok(svgW.includes('x="0" y="315"'), 'blancas abajo: a1 en la esquina inferior izquierda');
  assert.ok(D.boardSvg('8/8/8/8/8/8/8/K7 b - - 0 1').includes('x="315" y="0"'), 'negras abajo: tablero girado');
  assert.ok(D.boardDataUrl('8/8/8/8/8/8/8/K7 w - - 0 1').startsWith('data:image/svg+xml'));
  assert.equal(D.slug('Ficha de Lucía Ñ'), 'ficha-de-lucia-n');
});
