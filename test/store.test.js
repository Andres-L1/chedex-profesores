// Almacén común (src/platform/store.js), adaptado de Cue/test/json-store.test.js a async y memoryStorage:
// copias diarias/previas, archivo dañado, exportar/importar/restaurar y foco 2 del plan (importar copias raras).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../src/platform/storage.js';
import { createStore, KEEP } from '../src/platform/store.js';

// Lógica mínima de ejemplo con el mismo contrato que crm/torneos (conserva campos desconocidos, rechaza versión > 1).
const L = {
  todayISO: (d) => d.toISOString().slice(0, 10),
  empty: () => ({ version: 1, items: [] }),
  parseBackup: (txt) => { const o = JSON.parse(txt); if (o.version > 1) throw new Error('versión más nueva'); return o; },
  applyMutation: (data, m, ctx) => {
    if (m.bad) throw new Error('mutación no válida');
    return { data: { ...data, items: [...data.items, { v: m.v, id: ctx.newId(), today: ctx.today, extra: ctx.extra }] } };
  },
};
const msgs = { read: 'R', stuck: 'S', warning: (why, aside) => `W:${why}:${aside}`, save: 'G' };
let clock;
const open = (storage) => createStore({ storage, dir: 'demo', name: 'demo', logic: L, now: () => clock, ctx: { extra: 7 },
  sort: (a, b) => (a.name < b.name ? 1 : -1), msgs });

test('mutar, copias diarias (máx. KEEP), exportar, importar, restaurar y borrar copias', async () => {
  clock = new Date(Date.UTC(2026, 10, 1, 12));
  const storage = memoryStorage();
  const st = open(storage);
  assert.deepEqual(await st.load(), L.empty(), 'sin archivo → vacío');
  const r = await st.mutate({ v: 'a' });
  assert.equal(r.data.items[0].extra, 7, 'contexto con campos extra');
  assert.equal(r.data.items[0].today, '2026-11-01');
  assert.equal(await storage.read('demo/demo.json'), JSON.stringify(r.data, null, 1), 'JSON con sangría 1');
  assert.deepEqual(st.get(), r.data);
  assert.equal((await st.listBackups()).length, 0, 'primera escritura sin archivo previo: no hay copia');
  await st.mutate({ v: 'b' });
  const [b0] = await st.listBackups();
  assert.equal(b0.name, 'diaria-2026-11-01.json', 'copia diaria antes de escribir');
  assert.equal(b0.kind, 'diaria');
  assert.equal(b0.size, (await storage.read('demo/backups/diaria-2026-11-01.json')).length);
  assert.ok(!Number.isNaN(Date.parse(b0.date)));
  await st.mutate({ v: 'c' });
  assert.equal((await st.listBackups()).length, 1, 'una diaria por día');
  for (let i = 2; i <= KEEP + 3; i++) { clock = new Date(Date.UTC(2026, 10, i, 12)); await st.mutate({ v: i }); }
  assert.equal((await st.listBackups()).filter((b) => b.kind === 'diaria').length, KEEP);

  const exp = await st.exportBackup();
  assert.equal(exp.name, `chedex-demo-copia-${L.todayISO(clock)}.json`, 'mismo nombre que el Launcher');
  assert.deepEqual(JSON.parse(exp.text), st.get());
  const n = st.get().items.length;
  await st.mutate({ v: 'z' });
  assert.equal((await st.importBackup(exp.text)).items.length, n);
  assert.equal(st.get().items.length, n);
  assert.ok((await st.listBackups()).some((b) => b.kind === 'previa'), 'importar guarda una previa');
  await assert.rejects(st.restore('previa-x.json'), /ya no existe/);
  await assert.rejects(st.deleteBackup('../demo.json'), /ya no existe/);
  const prev = (await st.listBackups()).find((b) => b.kind === 'previa').name;
  await st.deleteBackup(prev);
  assert.ok(!(await st.listBackups()).some((b) => b.name === prev));
  // Restaurar una diaria devuelve su contenido y guarda una previa del estado actual.
  const day = (await st.listBackups()).find((b) => b.kind === 'diaria').name;
  const dayText = await storage.read(`demo/backups/${day}`);
  assert.deepEqual(await st.restore(day), JSON.parse(dayText));
  assert.ok((await st.listBackups()).some((b) => b.kind === 'previa'));
});

test('previas: como mucho KEEP', async () => {
  clock = new Date(Date.UTC(2026, 10, 1, 12));
  const st = open(memoryStorage());
  await st.mutate({ v: 1 });
  const text = (await st.exportBackup()).text;
  for (let i = 0; i < KEEP + 3; i++) { clock = new Date(Date.UTC(2026, 10, 1, 12, 0, i)); await st.importBackup(text); }
  assert.equal((await st.listBackups()).filter((b) => b.kind === 'previa').length, KEEP);
});

test('mutación no válida: rechaza sin tocar memoria ni disco; las mutaciones van en orden', async () => {
  clock = new Date(Date.UTC(2026, 10, 1, 12));
  const storage = memoryStorage();
  const st = open(storage);
  await st.load();
  await Promise.all([st.mutate({ v: 1 }), st.mutate({ v: 2 }), st.mutate({ v: 3 })]);
  assert.deepEqual(st.get().items.map((i) => i.v), [1, 2, 3], 'ninguna se pierde');
  const before = await storage.read('demo/demo.json');
  await assert.rejects(st.mutate({ bad: true }), /mutación no válida/);
  assert.equal(st.get().items.length, 3);
  assert.equal(await storage.read('demo/demo.json'), before);
});

test('disco lleno: mutate rechaza con el mensaje de guardado y la memoria sigue como el disco', async () => {
  clock = new Date(Date.UTC(2026, 10, 1, 12));
  const files = new Map();
  const ok = open(memoryStorage({ files }));
  await ok.mutate({ v: 1 });
  const st = open(memoryStorage({ files, failAfter: 0 }));
  await st.load();
  await assert.rejects(st.mutate({ v: 2 }), { message: 'G' });
  assert.equal(st.get().items.length, 1);
  assert.equal(JSON.parse(files.get('demo/demo.json')).items.length, 1);
});

// Archivo dañado o de una versión más nueva: no se pisa, se aparta como .corrupt-* y se empieza vacío con aviso.
for (const txt of ['{roto', JSON.stringify({ version: 2, items: [1] })]) {
  test(`archivo dañado se aparta: ${txt.slice(0, 12)}`, async () => {
    clock = new Date(Date.UTC(2026, 10, 3, 12));
    const storage = memoryStorage();
    await storage.write('demo/demo.json', txt);
    const st = open(storage);
    assert.deepEqual(await st.load(), L.empty());
    const aside = (await storage.list('demo')).find((n) => n.startsWith('demo.corrupt-'));
    assert.ok(aside, 'apartado');
    assert.equal(await storage.read(`demo/${aside}`), txt, 'sin cambios');
    assert.equal(await storage.read('demo/demo.json'), null);
    assert.ok(st.warning().startsWith('W:') && st.warning().endsWith(aside));
    await st.mutate({ v: 1 });
    assert.equal(await storage.read(`demo/${aside}`), txt, 'guardar después no pisa lo apartado');
  });
}

test('archivo dañado que no se puede apartar: error «stuck» y no se cambia nada', async () => {
  clock = new Date(Date.UTC(2026, 10, 3, 12));
  const files = new Map([['demo/demo.json', '{roto']]);
  await assert.rejects(open(memoryStorage({ files, failAfter: 0 })).load(), { message: 'S' });
  assert.deepEqual([...files], [['demo/demo.json', '{roto']]);
});

// Foco 2: importar una copia del Launcher con campos desconocidos, versión más nueva o JSON roto.
test('importar: conserva campos desconocidos y deja una previa del estado anterior', async () => {
  clock = new Date(Date.UTC(2026, 10, 4, 9, 30, 15));
  const storage = memoryStorage();
  const st = open(storage);
  await st.mutate({ v: 'mio' });
  const mine = JSON.stringify(st.get(), null, 1);
  const pc = { version: 1, items: [{ v: 'pc', futuro: { a: 1 } }], campoNuevo: [1, 2] };
  await st.importBackup(JSON.stringify(pc));
  assert.deepEqual(st.get(), pc, 'en memoria con campos desconocidos');
  assert.deepEqual(JSON.parse(await storage.read('demo/demo.json')), pc, 'y en disco');
  const prev = (await st.listBackups()).find((b) => b.kind === 'previa');
  const hms = [clock.getHours(), clock.getMinutes(), clock.getSeconds()].map((x) => String(x).padStart(2, '0')).join(''); // hora local
  assert.equal(prev.name, `previa-2026-11-04-${hms}.json`);
  assert.equal(await storage.read(`demo/backups/${prev.name}`), mine, 'la previa es el estado anterior');
});

test('importar versión 2 o JSON roto: rechaza con el motivo, sin tocar los datos actuales ni crear copias', async () => {
  clock = new Date(Date.UTC(2026, 10, 4, 12));
  const storage = memoryStorage();
  const st = open(storage);
  await st.mutate({ v: 'mio' });
  const disk = await storage.read('demo/demo.json');
  const mem = structuredClone(st.get());
  await assert.rejects(st.importBackup(JSON.stringify({ version: 2, items: [] })), /versión más nueva/);
  await assert.rejects(st.importBackup('{roto'), SyntaxError);
  assert.deepEqual(st.get(), mem);
  assert.equal(await storage.read('demo/demo.json'), disk);
  assert.equal((await st.listBackups()).length, 0);
});

test('importar cuando no se puede guardar la previa: no se cambia nada', async () => {
  clock = new Date(Date.UTC(2026, 10, 4, 12));
  const files = new Map();
  await open(memoryStorage({ files })).mutate({ v: 'mio' });
  const disk = files.get('demo/demo.json');
  const st = open(memoryStorage({ files, failAfter: 0 }));
  await st.load();
  await assert.rejects(st.importBackup(JSON.stringify({ version: 1, items: [] })), /no se ha cambiado nada/);
  assert.equal(st.get().items.length, 1);
  assert.equal(files.get('demo/demo.json'), disk);
});
