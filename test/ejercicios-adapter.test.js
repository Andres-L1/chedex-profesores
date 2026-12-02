// Ejercicios: adaptador window.ejercicios (createEjerciciosApi) con memoryStorage, fetch simulado y PDF simulado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../src/platform/storage.js';
import { createEjerciciosApi, BASE } from '../src/tools/ejercicios/adapter.js';
import { FOOL, MATE2, PROMO, pack } from './fixtures/ejercicios/puzzles.js';

const A = pack([FOOL, MATE2, PROMO].map((p) => JSON.stringify(p)));

// Servidor simulado: manifiesto + paquete en trozos. cut = bytes que llegan antes de cortarse; hang = el cuerpo se queda esperando.
function server({ manifest = A.manifest, gz = A.gz, status = 200, cut, hang = false, offline = false } = {}) {
  const calls = [];
  const fetch = async (url, opts = {}) => {
    calls.push(url);
    if (offline) throw new TypeError('Failed to fetch');
    if (status !== 200) return new Response('x', { status });
    if (url === BASE + 'manifest-v1.json') return new Response(JSON.stringify(manifest));
    if (url !== BASE + 'puzzles-v1.ndjson.gz') return new Response('x', { status: 404 });
    const body = new ReadableStream({
      async start(c) {
        const end = cut ?? gz.length;
        for (let i = 0; i < end; i += 7) c.enqueue(gz.slice(i, Math.min(i + 7, end)));
        if (hang) {
          await new Promise((resolve) => opts.signal.addEventListener('abort', resolve));
          c.error(new DOMException('aborted', 'AbortError'));
        } else if (cut != null) c.error(new TypeError('network'));
        else c.close();
      },
    });
    return new Response(body);
  };
  return { fetch, calls };
}

function setup(opts = {}) {
  const files = opts.files || new Map();
  const storage = memoryStorage({ files });
  const pdfs = [];
  const srv = server(opts.server);
  const api = createEjerciciosApi({
    storage, fetch: srv.fetch, now: () => new Date('2026-11-30T10:00:00Z'),
    htmlToPdf: async (html, fileName) => { pdfs.push({ html, fileName }); return opts.pdfFail ? { ok: false, error: 'No se pudo generar el PDF.' } : { ok: true }; },
  });
  return { api, files, storage, pdfs, srv };
}
const OPTS = { themes: [], minRating: 0, maxRating: 4000, count: 6, title: 'Mates', student: 'Lucía', solutions: true, noRepeat: true };

test('sin base: estado vacío y preview pide descargar', async () => {
  const { api } = setup();
  const s = await api.state();
  assert.equal(s.ok, true);
  assert.equal(s.status, 'none');
  assert.equal(s.meta, null);
  assert.equal(s.used, 0);
  assert.ok(s.themes.length && s.levels.length && s.counts.includes(9));
  const r = await api.preview(OPTS);
  assert.deepEqual([r.ok, r.error], [false, 'Primero descarga la base de problemas.']);
  assert.deepEqual(await api.pdf({}), { ok: false, error: 'Genera primero la vista previa.' });
});

test('descarga, vista previa, PDF e historial', async () => {
  const { api, pdfs, files } = setup();
  const seen = [];
  api.onChange((s) => seen.push(s.status));
  assert.deepEqual(await api.download(), { ok: true });
  assert.ok(seen.includes('downloading'));
  const s = await api.state();
  assert.equal(s.status, 'installed');
  assert.equal(s.meta.sha256, A.manifest.sha256);
  assert.equal(s.meta.installedAt, '2026-11-30T10:00:00.000Z');
  assert.ok(files.has('ejercicios/puzzles.ndjson.gz.b64') && files.has('ejercicios/meta.json'));

  const p = await api.preview(OPTS);
  assert.equal(p.ok, true);
  assert.equal(p.items.length, 3);
  assert.equal(p.shortage, 3);
  assert.deepEqual(p.items.map((i) => i.id), ['fool1', 'promo1', '00sHx'], 'de fácil a difícil');
  assert.ok(p.items[0].img.startsWith('data:image/svg+xml'));
  assert.equal(p.items[0].solution, '2… Dh4#');
  assert.equal(p.items[0].prompt, 'Juegan negras · mate en 1');

  const r = await api.pdf({ open: true });
  assert.equal(r.ok, true);
  assert.equal(r.file, 'chedex-mates-lucia-2026-11-30.pdf');
  assert.equal(pdfs.length, 1);
  assert.ok(pdfs[0].html.includes('Soluciones') && pdfs[0].html.includes('Lucía'));
  assert.equal(r.used, 3, 'los usados pasan al historial');
  assert.deepEqual(await api.pdf({}), { ok: false, error: 'Genera primero la vista previa.' }, 'el PDF es la última vista previa, una vez');

  const again = await api.preview(OPTS);
  assert.equal(again.ok, false);
  assert.match(again.error, /Ya has usado todos los problemas/);
  assert.equal((await api.preview({ ...OPTS, noRepeat: false })).items.length, 3);
  const c = await api.clearHistory();
  assert.equal(c.used, 0);
  assert.equal((await api.preview(OPTS)).items.length, 3);
});

test('PDF que falla: no se apunta al historial', async () => {
  const { api } = setup({ pdfFail: true });
  await api.download();
  await api.preview(OPTS);
  const r = await api.pdf({});
  assert.deepEqual([r.ok, r.error], [false, 'No se pudo generar el PDF.']);
  assert.equal((await api.state()).used, 0);
});

test('descarga incompleta, dañada o cortada no instala nada y la base anterior sigue', async () => {
  const files = new Map();
  assert.equal((await setup({ files }).api.download()).ok, true);
  const before = new Map(files);
  const B = pack([JSON.stringify(PROMO)], '2027-01-01');
  for (const [server, re] of [
    [{ manifest: B.manifest, gz: B.gz.slice(0, 20) }, /incomplet/],
    [{ manifest: { ...B.manifest, sha256: 'f'.repeat(64) }, gz: B.gz }, /dañad/],
    [{ manifest: { ...B.manifest, bytes: 10 }, gz: B.gz }, /dañad/],
    [{ manifest: B.manifest, gz: B.gz, cut: 15 }, /Se cortó la conexión/],
    [{ offline: true }, /No se pudo conectar/],
    [{ status: 404 }, /todavía no está publicada/],
    [{ status: 500 }, /\(500\)/],
    [{ manifest: { ...B.manifest, format: 2 } }, /formato nuevo/],
  ]) {
    const { api } = setup({ files, server });
    const r = await api.download();
    assert.equal(r.ok, false);
    assert.match(r.error, re);
    assert.deepEqual(files, before, 'nada cambia: ' + r.error);
    assert.equal((await api.state()).status, 'installed');
  }
});

test('cancelar la descarga', async () => {
  const { api, files } = setup({ server: { hang: true } });
  const p = api.download();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal((await api.state()).status, 'downloading');
  assert.deepEqual(await api.download(), { ok: false, error: 'Ya hay una descarga en curso.' });
  assert.deepEqual(await api.remove(), { ok: false, error: 'Espera a que termine la descarga.' });
  await api.cancel();
  const r = await p;
  assert.deepEqual([r.ok, r.code], [false, 'cancelada']);
  assert.equal(files.size, 0);
  assert.equal((await api.state()).status, 'none');
});

test('base dañada en el almacenamiento: preview avisa; quitar conserva el historial', async () => {
  const { api, files } = setup();
  await api.download();
  await api.preview(OPTS);
  await api.pdf({});
  files.set('ejercicios/puzzles.ndjson.gz.b64', btoa('no es gzip'));
  const fresh = setup({ files }).api; // reabrir la app: sin caché en memoria
  const r = await fresh.preview(OPTS);
  assert.equal(r.ok, false);
  assert.match(r.error, /dañada/);
  const s = await fresh.remove();
  assert.equal(s.status, 'none');
  assert.equal(s.used, 3);
  assert.ok(!files.has('ejercicios/puzzles.ndjson.gz.b64') && !files.has('ejercicios/meta.json'));
});

test('opciones no válidas y filtros sin problemas', async () => {
  const { api } = setup();
  await api.download();
  assert.match((await api.preview({ ...OPTS, minRating: 2000, maxRating: 1000 })).error, /rango de ELO/);
  assert.match((await api.preview({ ...OPTS, count: 7 })).error, /cuántos ejercicios/);
  assert.match((await api.preview({ ...OPTS, themes: ['fork'] })).error, /No hay problemas con estos filtros/);
});

test('comprobación al abrir: base más nueva publicada', async () => {
  const files = new Map();
  await setup({ files }).api.download();
  const B = pack([JSON.stringify(PROMO)], '2027-01-01');
  const { api } = setup({ files, server: { manifest: B.manifest, gz: B.gz } });
  await api.check();
  const s = await api.state();
  assert.equal(s.update, true);
  assert.equal(s.remote.date, '2027-01-01');
});

test('abrir Ejercicios no usa la red: solo Buscar actualizaciones o Descargar', async () => {
  const { api, srv } = setup();
  await api.state();
  assert.deepEqual(srv.calls, []);
  assert.deepEqual(await api.check(), { ok: true });
  assert.equal(srv.calls.length, 1);
});

test('students: alumnos activos del CRM o lista vacía', async () => {
  const files = new Map();
  const { api } = setup({ files });
  assert.deepEqual(await api.students(), { ok: true, students: [] });
  files.set('crm/crm.json', JSON.stringify({ version: 1, students: [{ name: 'Ana', active: true }, { name: 'Luis', active: false }, { name: 'Eva' }] }));
  assert.deepEqual(await api.students(), { ok: true, students: ['Ana', 'Eva'] });
});
