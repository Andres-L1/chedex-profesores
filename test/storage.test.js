// Almacenamiento (src/platform/storage.js): escritura atómica sobre un backend mínimo y corte a mitad de escritura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../src/platform/storage.js';

test('read/write/remove/list en memoria, sin temporales', async () => {
  const st = memoryStorage();
  assert.equal(await st.read('a/b.json'), null, 'sin archivo → null');
  await st.write('a/b.json', '{"x":1}');
  await st.write('a/c/d.json', 'x');
  assert.equal(await st.read('a/b.json'), '{"x":1}');
  await st.write('a/b.json', '{"x":2}');
  assert.equal(await st.read('a/b.json'), '{"x":2}', 'sobrescribe');
  assert.deepEqual(await st.list('a'), ['b.json'], 'solo hijos directos y sin .tmp/.bak');
  assert.deepEqual(await st.list('nada'), []);
  await st.remove('a/b.json');
  assert.equal(await st.read('a/b.json'), null);
  await st.remove('a/b.json'); // borrar lo que no existe no falla
});

// Foco 3: la app se cierra a mitad de escritura. Tras el corte, quien vuelva a abrir lee el texto anterior o el nuevo,
// completo, nunca nada ni un trozo. Se prueba con renombrar normal y con el de Android que no pisa un archivo existente.
for (const renameOverwrites of [true, false]) {
  test(`corte en cada paso de la escritura (renombrar pisa: ${renameOverwrites})`, async () => {
    for (let failAfter = 0; failAfter < 8; failAfter++) {
      const files = new Map();
      await memoryStorage({ files, renameOverwrites }).write('crm/crm.json', 'ANTES');
      const cut = memoryStorage({ files, renameOverwrites, failAfter });
      let failed = false;
      try { await cut.write('crm/crm.json', 'DESPUES'); } catch { failed = true; }
      const after = memoryStorage({ files, renameOverwrites }); // la app vuelve a abrirse
      const txt = await after.read('crm/crm.json');
      assert.ok(txt === 'ANTES' || txt === 'DESPUES', `failAfter=${failAfter}: ${txt}`);
      if (!failed) assert.equal(txt, 'DESPUES');
      await after.write('crm/crm.json', 'OTRA'); // y puede seguir escribiendo
      assert.equal(await after.read('crm/crm.json'), 'OTRA');
      assert.deepEqual(await after.list('crm'), ['crm.json']);
    }
  });
}

test('si el disco falla, write rechaza y deja el archivo anterior', async () => {
  const files = new Map();
  await memoryStorage({ files }).write('x.json', 'A');
  await assert.rejects(memoryStorage({ files, failAfter: 0 }).write('x.json', 'B'));
  assert.equal(await memoryStorage({ files }).read('x.json'), 'A');
});
