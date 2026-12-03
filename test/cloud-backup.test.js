// Copia en la nube: paquete, todo o nada, y el cliente HTTP contra un servidor falso con el contrato de /api/backup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../src/platform/storage.js';
import { createCloudBackup, TOKEN_FILE } from '../src/shared/cloud-backup.js';
import { seal, open } from '../src/shared/cloud-crypto.js';
import crmStoreMod from '../src/tools/crm/store.js';
import torneosStoreMod from '../src/tools/torneos/store.js';
import { createStore as createSeguimientoStore } from '../src/tools/seguimiento/store.js';

const TOKEN = 'A'.repeat(43);
const PASS = 'contraseña-larga-1';
const now = () => new Date(2026, 11, 2, 10, 0, 0);
const fast = 1000;

// Servidor falso: un slot, un código válido. log guarda las peticiones (método y ruta).
function fakeServer({ token = TOKEN } = {}) {
  const srv = { slot: null, log: [] };
  const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  srv.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    const path = new URL(url).pathname;
    srv.log.push(`${method} ${path}`);
    if (headers.Authorization !== `Bearer ${token}`) return reply(401, { error: 'El código de copia no es válido.' });
    if (method === 'GET' && path === '/api/backup') return srv.slot ? reply(200, { createdAt: srv.slot.createdAt, size: srv.slot.envelope.length, device: srv.slot.device, app: srv.slot.app }) : reply(404, { error: 'No hay' });
    if (method === 'GET' && path === '/api/backup/data') return srv.slot ? reply(200, srv.slot) : reply(404, { error: 'No hay' });
    if (method === 'PUT') { const b = JSON.parse(body); srv.slot = { ...b, createdAt: 1764669600000 }; return reply(200, { createdAt: 1764669600000, size: b.envelope.length }); }
    if (method === 'DELETE') { srv.slot = null; return reply(200, { ok: true }); }
    return reply(404, { error: 'No hay' });
  };
  return srv;
}

async function seeded(files = new Map()) {
  const storage = memoryStorage({ files });
  await crmStoreMod.createStore({ storage, now }).mutate({ kind: 'students', op: 'upsert', item: { name: 'Nuño Ávila', level: '1300' } });
  await torneosStoreMod.createStore({ storage, now }).mutate({ op: 'create', item: { name: 'Abierto', format: 'suizo', roundsPlan: { total: 3 } } });
  await createSeguimientoStore({ storage, now }).addManual({ name: 'Eva', lichess: 'eva_123' });
  await storage.write(TOKEN_FILE, TOKEN);
  return { storage, files };
}
const toolFiles = (files) => Object.fromEntries([...files].filter(([k]) => /^(crm\/crm|torneos\/torneos|seguimiento\/seguimiento)\.json$/.test(k)));
const client = (storage, srv) => createCloudBackup({ storage, fetch: srv.fetch, now, app: '1.0.9', iter: fast });

test('ida y vuelta collect → seal → open → apply deja los datos iguales; el código no viaja', async () => {
  const a = await seeded();
  const plain = await client(a.storage, fakeServer()).collect();
  const pkg = JSON.parse(plain);
  assert.deepEqual([pkg.v, pkg.device, pkg.app, Object.keys(pkg.tools)], [1, 'android', '1.0.9', ['crm', 'torneos', 'seguimiento']]);
  assert.ok(!plain.includes(TOKEN), 'el código de copia no entra en el paquete');
  const back = await open(await seal(plain, PASS, { iter: fast }), PASS);

  const b = { files: new Map() }; b.storage = memoryStorage({ files: b.files });
  await client(b.storage, fakeServer()).apply(back);
  const want = toolFiles(a.files), got = toolFiles(b.files);
  assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort());
  for (const k of Object.keys(want)) assert.deepEqual(JSON.parse(got[k]), JSON.parse(want[k]), k);
});

test('apply con Seguimiento inválido no cambia nada', async () => {
  const { storage, files } = await seeded();
  const plain = JSON.parse(await client(storage, fakeServer()).collect());
  const before = new Map(files);
  plain.tools.crm = plain.tools.crm.replace('Nuño Ávila', 'Otro');
  plain.tools.seguimiento = '{"version": 99}';
  await assert.rejects(client(storage, fakeServer()).apply(JSON.stringify(plain)), (e) => e.code === 'BAD_PART' && /Seguimiento/.test(e.message));
  assert.deepEqual(files, before, 'ni datos ni copias previas');
});

test('apply restaura y deja copias previas locales', async () => {
  const { storage, files } = await seeded();
  const c = client(storage, fakeServer());
  await c.apply(await c.collect());
  for (const dir of ['crm', 'torneos', 'seguimiento']) assert.ok([...files.keys()].some((k) => k.startsWith(`${dir}/backups/previa-`)), dir);
});

test('401 da «código no válido» y conserva los datos', async () => {
  const { storage, files } = await seeded();
  const srv = fakeServer({ token: 'B'.repeat(43) });
  const before = new Map(files);
  const c = client(storage, srv);
  await assert.rejects(c.info(), (e) => e.code === 'BAD_TOKEN' && /código de copia no es válido/.test(e.message));
  await assert.rejects(c.upload(PASS, { repeat: PASS }), (e) => e.code === 'BAD_TOKEN');
  assert.deepEqual(files, before);
});

test('contraseña equivocada al descargar no cambia nada', async () => {
  const { storage, files } = await seeded();
  const srv = fakeServer();
  const c = client(storage, srv);
  await c.upload(PASS, { repeat: PASS });
  await createSeguimientoStore({ storage, now }).addManual({ name: 'Luis', lichess: 'luis_9' });
  const before = new Map(files);
  const remote = await c.download();
  assert.deepEqual([remote.device, remote.app], ['android', '1.0.9']);
  await assert.rejects(c.restore(remote, 'otra-contraseña-x'), (e) => e.code === 'WRONG_PASSWORD' && e.message === 'Contraseña incorrecta.');
  assert.deepEqual(files, before);
});

test('subir: primera vez pide repetir, y sobre una copia con otra contraseña pide confirmación', async () => {
  const { storage } = await seeded();
  const srv = fakeServer();
  const c = client(storage, srv);
  await assert.rejects(c.upload('corta'), /al menos 6 caracteres/);
  await assert.rejects(c.upload('seis66'), (e) => e.code === 'MISMATCH', '6 caracteres ya valen');
  await assert.rejects(c.upload(PASS, { repeat: PASS + 'x' }), (e) => e.code === 'MISMATCH');
  assert.equal(srv.slot, null);
  await c.upload(PASS, { repeat: PASS });
  const first = srv.slot.envelope;
  // misma contraseña: ya no hace falta repetir, pero sustituir la copia siempre se confirma
  await assert.rejects(c.upload(PASS), (e) => e.code === 'REPLACE' && /^Esto sustituirá la copia de la nube del .+ \(móvil\)\. ¿Continuar\?$/.test(e.message));
  assert.equal(srv.slot.envelope, first, 'no se sustituye sin confirmar');
  await c.upload(PASS, { replace: true });
  assert.notEqual(srv.slot.envelope, first);
  const second = srv.slot.envelope;
  await assert.rejects(c.upload('otra-contraseña-x'), (e) => e.code === 'OTHER_PASSWORD' && e.message === 'Esta contraseña no abre tu copia actual. ¿Sustituirla de todos modos?');
  assert.equal(srv.slot.envelope, second, 'no se sustituye sin confirmar');
  await c.upload('otra-contraseña-x', { replace: true });
  assert.ok(await open(srv.slot.envelope, 'otra-contraseña-x'));
});

test('código: valida 43 caracteres y se guarda fuera de las herramientas; borrar la copia', async () => {
  const storage = memoryStorage();
  const srv = fakeServer();
  const c = client(storage, srv);
  await assert.rejects(c.info(), (e) => e.code === 'NO_TOKEN');
  await assert.rejects(c.setToken('corto'), /43 caracteres/);
  await c.setToken(`  ${TOKEN}\n`);
  assert.equal(await c.getToken(), TOKEN);
  assert.equal(await c.info(), null, '404 → sin copia');
  await c.upload(PASS, { repeat: PASS });
  assert.equal((await c.info()).device, 'android');
  assert.deepEqual(await c.removeRemote(), { ok: true });
  assert.equal(await c.download(), null);
});

test('sin conexión: error claro', async () => {
  const { storage } = await seeded();
  const c = createCloudBackup({ storage, fetch: async () => { throw new TypeError('Failed to fetch'); }, now });
  await assert.rejects(c.info(), (e) => e.code === 'NETWORK' && /conexión/.test(e.message));
});

test('apply: si falla la escritura de una herramienta posterior, vuelve al estado inicial', async () => {
  for (const failing of ['torneos', 'seguimiento']) {
    const { storage: base, files } = await seeded();
    const plain = JSON.parse(await client(base, fakeServer()).collect());
    plain.tools.crm = plain.tools.crm.replace('Nuño Ávila', 'Otro');
    plain.tools.torneos = plain.tools.torneos.replace('Abierto', 'Cerrado');
    const before = toolFiles(files);
    let broken = true;
    // Falla solo la escritura del archivo principal de esa herramienta, como un disco lleno.
    const storage = { ...base, write: async (p, t) => { if (broken && p === `${failing}/${failing}.json`) throw new Error('sin espacio'); return base.write(p, t); } };
    await assert.rejects(client(storage, fakeServer()).apply(JSON.stringify(plain)),
      (e) => e.code === 'APPLY_FAILED' && /se han vuelto a dejar como estaban/.test(e.message), failing);
    broken = false;
    const after = toolFiles(files);
    for (const k of Object.keys(before)) assert.deepEqual(JSON.parse(after[k]), JSON.parse(before[k]), `${failing}: ${k}`);
  }
});

test('subir con un archivo local dañado: se rechaza sin red, sin apartarlo y sin PUT', async () => {
  for (const [file, label] of [['seguimiento/seguimiento.json', 'Seguimiento'], ['crm/crm.json', 'CRM']]) {
    const { storage, files } = await seeded();
    files.set(file, '{ dañado');
    const before = new Map(files);
    const srv = fakeServer();
    const c = client(storage, srv);
    for (let i = 0; i < 2; i++) {
      await assert.rejects(c.upload(PASS, { repeat: PASS }), (e) => e.code === 'LOCAL_DAMAGED'
        && e.message === `Los datos de ${label} de este móvil están dañados. Abre ${label} para revisarlos antes de subir; no se ha subido nada.`);
    }
    assert.deepEqual(files, before, 'el archivo sigue intacto y no se aparta');
    assert.deepEqual(srv.log, [], 'ninguna petición');
  }
  // archivo inexistente = herramienta vacía: se sube
  const storage = memoryStorage();
  await storage.write(TOKEN_FILE, TOKEN);
  const srv = fakeServer();
  await client(storage, srv).upload(PASS, { repeat: PASS });
  assert.ok(srv.slot);
});

test('account(): usuario del código; sin código, 404, sin nombre o sin red devuelve null sin lanzar', async () => {
  const storage = memoryStorage();
  const reply = (status, body) => async () => new Response(JSON.stringify(body), { status });
  let calls = 0;
  const counted = async () => { calls++; return new Response('{}'); };
  assert.equal(await createCloudBackup({ storage, fetch: counted }).account(), null, 'sin código');
  assert.equal(calls, 0, 'sin código no llama');
  await storage.write(TOKEN_FILE, TOKEN);
  let req;
  const ok = async (url, opts) => { req = [url, opts.method, opts.headers.Authorization]; return new Response(JSON.stringify({ username: 'Alice' })); };
  assert.deepEqual(await createCloudBackup({ storage, fetch: ok }).account(), { username: 'Alice' });
  assert.deepEqual(req, ['https://chedex.app/api/backup/account', 'GET', `Bearer ${TOKEN}`]);
  assert.equal(await createCloudBackup({ storage, fetch: reply(404, { error: 'No' }) }).account(), null, 'servidor antiguo');
  assert.equal(await createCloudBackup({ storage, fetch: reply(200, { username: null }) }).account(), null, 'código del launcher sin acceso');
  assert.equal(await createCloudBackup({ storage, fetch: reply(401, { error: 'No' }) }).account(), null);
  assert.equal(await createCloudBackup({ storage, fetch: async () => { throw new TypeError('Failed to fetch'); } }).account(), null, 'sin red');
});

// Emparejamiento: POST /api/backup/pair y /api/backup/pair/claim sin código ni cookies.
const PAIR = 'p'.repeat(43), SECRET = 's'.repeat(43);
const json = (status, body) => new Response(JSON.stringify(body), { status });
const PAIR_OK = { pair: PAIR, secret: SECRET, check: 'AB2C', url: `https://chedex.app/copia?pair=${PAIR}`, expiresIn: 600 };

test('startPairing: POST sin código; valida la respuesta y la url; 429 y red con mensaje', async () => {
  const seen = [];
  let reply = () => json(201, PAIR_OK);
  const fetch = async (url, init) => { seen.push([url, init]); return reply(); };
  const cloud = createCloudBackup({ storage: memoryStorage(), fetch });
  assert.deepEqual(await cloud.startPairing(), PAIR_OK);
  assert.equal(seen[0][0], 'https://chedex.app/api/backup/pair');
  assert.equal(seen[0][1].method, 'POST');
  assert.equal(seen[0][1].headers, undefined, 'sin Authorization');
  reply = () => json(201, { ...PAIR_OK, url: 'https://otro.example/copia?pair=' + PAIR });
  await assert.rejects(cloud.startPairing(), /respuesta no válida/);
  reply = () => json(429, { error: 'Demasiados intentos. Espera unos minutos.' });
  await assert.rejects(cloud.startPairing(), (e) => e.code === 'RATE' && e.message === 'Demasiados intentos. Espera unos minutos.');
  reply = () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(cloud.startPairing(), (e) => e.code === 'NETWORK');
});

test('claimPairing: pending, done, expired (404/410), 429 y red; nunca lanza', async () => {
  let reply;
  const seen = [];
  const fetch = async (url, init) => { seen.push([url, init]); return reply(); };
  const cloud = createCloudBackup({ storage: memoryStorage(), fetch });
  const cases = [
    [() => json(202, { pending: true }), { status: 'pending' }],
    [() => json(200, { token: TOKEN }), { status: 'done', token: TOKEN }],
    [() => json(200, { token: 'corto' }), { status: 'error', message: 'chedex.app devolvió un código no válido. Vuelve a intentarlo.' }],
    [() => json(410, { error: 'Caducado' }), { status: 'expired' }],
    [() => json(404, { error: 'No existe' }), { status: 'expired' }],
    [() => json(429, { error: 'Demasiadas comprobaciones.' }), { status: 'error', message: 'Demasiadas comprobaciones.' }],
    [() => { throw new TypeError('x'); }, { status: 'error', message: 'No se pudo conectar con chedex.app. Comprueba la conexión.' }],
  ];
  for (const [r, want] of cases) { reply = r; assert.deepEqual(await cloud.claimPairing(PAIR, SECRET), want); }
  assert.equal(seen[0][0], 'https://chedex.app/api/backup/pair/claim');
  assert.deepEqual([seen[0][1].method, seen[0][1].headers, JSON.parse(seen[0][1].body)], ['POST', { 'Content-Type': 'application/json' }, { pair: PAIR, secret: SECRET }]);
});
