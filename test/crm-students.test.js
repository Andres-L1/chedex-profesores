// Lectura de solo lectura de los alumnos del CRM (src/shared/crm-students.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../src/platform/storage.js';
import { readCrmStudents, CRM_FILE, EMPTY } from '../src/shared/crm-students.js';

test('solo activos y solo nombre, nivel numérico y usuario de Lichess válido', async () => {
  const st = memoryStorage();
  await st.write(CRM_FILE, JSON.stringify({ version: 1, students: [
    { name: ' Ana ', level: '1450', lichess: 'ana_99', phone: '600', notes: 'x' },
    { name: 'Luis', level: 'Principiante', lichess: 'mal usuario' },
    { name: 'Eva', level: 1200, active: false },
    { name: '  ' }, null, 'x',
    { name: 'Sin', level: 3 },
  ] }));
  assert.deepEqual(await readCrmStudents(st), [
    { name: 'Ana', rating: 1450, lichess: 'ana_99' },
    { name: 'Luis', rating: null, lichess: '' },
    { name: 'Sin', rating: 3, lichess: '' },
  ]);
});

test('sin archivo, dañado o sin alumnos activos → error en español', async () => {
  for (const txt of [null, '{roto', JSON.stringify({ students: [] }), JSON.stringify({ students: [{ name: 'A', active: false }] })]) {
    const st = memoryStorage();
    if (txt !== null) await st.write(CRM_FILE, txt);
    await assert.rejects(readCrmStudents(st), { message: EMPTY });
  }
  assert.equal(EMPTY, 'No hay alumnos del CRM en este equipo.');
});
