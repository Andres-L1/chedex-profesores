// CRM: lógica pura, almacenamiento y HTML de los informes. Sin Electron.
// Copia adaptada de Cue/test/crm.test.js (ESM; almacén asíncrono con memoryStorage en lugar de una carpeta temporal).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { memoryStorage } from '../src/platform/storage.js';
const require = createRequire(import.meta.url);
const __dirname = fileURLToPath(new URL('.', import.meta.url));
const assert = require('assert');
const L = require('../src/tools/crm/logic');
const { createStore } = require('../src/tools/crm/store');
const R = require('../src/tools/crm/report');

let n = 0;
const ctx = (today = '2026-11-28') => ({ today, newId: () => 'id' + ++n });
const apply = (d, m, today) => L.applyMutation(d, m, ctx(today));
const err = (fn, re) => assert.throws(fn, (e) => re.test(e.message), String(re));

// ---------- Fechas y dinero ----------
assert.ok(L.isDate('2028-02-29') && !L.isDate('2026-02-29') && !L.isDate('2026-13-01') && !L.isDate('26-1-1') && !L.isDate(null));
assert.ok(L.isTime('09:05') && L.isTime('23:59') && !L.isTime('24:00') && !L.isTime('9:05'));
assert.strictEqual(L.addDays('2026-03-28', 2), '2026-03-30', 'cambio de hora');
assert.strictEqual(L.addDays('2026-12-31', 1), '2027-01-01');
assert.strictEqual(L.dayDiff('2026-11-01', '2026-11-28'), 27);
assert.deepStrictEqual([L.weekStart('2026-11-28'), L.weekDays('2026-11-28')[6]], ['2026-11-23', '2026-11-29']); // sábado → lunes 23
assert.strictEqual(L.weekStart('2026-11-23'), '2026-11-23');
const grid = L.monthGrid('2026-11-15');
assert.strictEqual(grid[0][0].date, '2026-10-26');
assert.ok(grid.every((w) => w.length === 7) && grid.flat().filter((d) => d.inMonth).length === 30);
assert.strictEqual(grid[grid.length - 1][6].date, '2026-12-06'); // el 30 es lunes
assert.strictEqual(L.monthGrid('2027-02-01').length, 4); // febrero 2027 empieza en lunes y tiene 28 días
assert.strictEqual(L.todayISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
assert.strictEqual(L.parseEuros('45'), 4500);
assert.strictEqual(L.parseEuros('45,5'), 4550);
assert.strictEqual(L.parseEuros('45.50 €'), 4550);
assert.strictEqual(L.parseEuros('1.234,56'), 123456);
assert.strictEqual(L.parseEuros('0,1'), 10);
for (const bad of ['', 'abc', '-5', '1,234', '4,555', null]) assert.strictEqual(L.parseEuros(bad), null, String(bad));
assert.strictEqual(L.formatEuros(123456), '1.234,56 €');
assert.strictEqual(L.formatEuros(5), '0,05 €');
assert.strictEqual(L.formatEuros(-250), '−2,50 €');

// ---------- Mutaciones y validación ----------
let d = L.empty();
let r = apply(d, { kind: 'students', op: 'upsert', item: { name: '  Lucía Muñoz Peña ', lichess: '@Lucia_M', level: 'Principiante' } });
d = r.data;
const lucia = r.id;
assert.deepStrictEqual(
  [d.students[0].name, d.students[0].lichess, d.students[0].active, d.students[0].createdAt, d.students[0].notes],
  ['Lucía Muñoz Peña', 'Lucia_M', true, '2026-11-28', []]);
d = apply(d, { kind: 'students', op: 'upsert', item: { name: 'Álvaro Ñúñez', lichess: 'https://lichess.org/@/alvaro-n' } }).data;
assert.strictEqual(d.students[1].lichess, 'alvaro-n');
d = apply(d, { kind: 'students', op: 'upsert', item: { name: 'Sin Lichess', createdAt: '2026-09-01' } }).data;
const sinL = d.students[2].id;
assert.strictEqual(d.students[2].lichess, '');
err(() => apply(d, { kind: 'students', op: 'upsert', item: { name: '   ' } }), /Falta el nombre/);
err(() => apply(d, { kind: 'students', op: 'upsert', item: { name: 'X', lichess: 'no vale!' } }), /Lichess/);
err(() => apply(d, { kind: 'students', op: 'upsert', item: { name: 'x'.repeat(121) } }), /demasiado largo/);
err(() => apply(d, { kind: 'students', op: 'upsert', item: { id: 'noexiste', name: 'X' } }), /ya no existe/);
err(() => apply(d, { kind: 'nada', op: 'upsert', item: {} }), /Tipo de dato/);
err(() => apply(d, { kind: 'students', op: 'borrar', id: lucia }), /Operación/);
err(() => apply(d, null), /Datos no válidos/);
// Notas: el id se crea; cambio parcial conserva el resto.
d = apply(d, { kind: 'students', op: 'upsert', item: { id: lucia, notes: [{ date: '2026-11-20', text: 'Mejora en finales <b>' }] } }).data;
assert.strictEqual(d.students[0].name, 'Lucía Muñoz Peña');
assert.ok(d.students[0].notes[0].id);
err(() => apply(d, { kind: 'students', op: 'upsert', item: { id: lucia, notes: [{ date: '2026-02-30', text: 'x' }] } }), /fecha de la nota/);

const L1 = (item) => ({ kind: 'lessons', op: 'upsert', item: { studentId: lucia, time: '17:00', ...item } });
d = apply(d, L1({ date: '2026-11-03', status: 'hecha' })).data;
d = apply(d, L1({ date: '2026-11-10', status: 'hecha', minutes: '90' })).data;
d = apply(d, L1({ date: '2026-11-28', time: '09:00' })).data; // hoy
d = apply(d, L1({ date: '2026-11-25', status: 'cancelada' })).data;
r = apply(d, L1({ date: '2026-11-20' })); // programada en el pasado → sin marcar
d = r.data;
const pending = r.id;
assert.strictEqual(d.lessons[1].minutes, 90);
assert.strictEqual(d.lessons[2].status, 'programada');
err(() => apply(d, L1({ date: '2026-11-31' })), /fecha de la clase/);
err(() => apply(d, L1({ date: '2026-11-03', time: '25:00' })), /hora/);
err(() => apply(d, L1({ date: '2026-11-03', minutes: 0 })), /duración/);
err(() => apply(d, L1({ date: '2026-11-03', status: 'rara' })), /Estado/);
err(() => apply(d, L1({ date: '2026-11-03', studentId: 'otro' })), /alumno no existe/);

d = apply(d, { kind: 'payments', op: 'upsert', item: { studentId: lucia, date: '2026-11-01', amount: 12000, lessons: 4 } }).data;
d = apply(d, { kind: 'payments', op: 'upsert', item: { studentId: lucia, date: '2026-10-15', amount: 3000, lessons: 1 } }).data;
err(() => apply(d, { kind: 'payments', op: 'upsert', item: { studentId: lucia, date: '2026-11-01', amount: 45.5 } }), /céntimos/);
err(() => apply(d, { kind: 'payments', op: 'upsert', item: { studentId: lucia, date: '2026-11-01', amount: -1 } }), /céntimos/);

r = apply(d, { kind: 'tasks', op: 'upsert', item: { title: 'Mate en 2', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', assigned: [{ studentId: lucia, date: '2026-11-21' }, { studentId: sinL }] } });
d = r.data;
const task = r.id;
assert.deepStrictEqual(d.tasks[0].assigned.map((a) => [a.date, a.done]), [['2026-11-21', false], ['2026-11-28', false]]);
err(() => apply(d, { kind: 'tasks', op: 'upsert', item: { title: 'X', link: 'javascript:alert(1)' } }), /https/);
err(() => apply(d, { kind: 'tasks', op: 'upsert', item: { title: 'X', assigned: [{ studentId: lucia }, { studentId: lucia }] } }), /dos veces/);
d = apply(d, { kind: 'tasks', op: 'upsert', item: { id: task, assigned: [{ studentId: lucia, date: '2026-11-21', done: true }, { studentId: sinL, date: '2026-11-28' }] } }).data;
assert.strictEqual(d.tasks[0].assigned[0].done, true);
// Operaciones por elemento: dos clics seguidos con la interfaz aún sin refrescar no se pisan (las dos salen del mismo estado).
{
  const stale = d;
  d = apply(apply(d, { kind: 'tasks', op: 'setAssigned', id: task, studentId: lucia, patch: { done: false } }).data,
    { kind: 'tasks', op: 'setAssigned', id: task, studentId: sinL, patch: { done: true } }).data;
  assert.deepStrictEqual(d.tasks[0].assigned.map((a) => a.done), [false, true], 'escenario A: se conservan los dos cambios');
  err(() => apply(stale, { kind: 'tasks', op: 'setAssigned', id: task, studentId: 'nadie', patch: { done: true } }), /ya no existe/);
  err(() => apply(stale, { kind: 'tasks', op: 'assign', id: task, studentId: lucia, item: { date: '2026-11-21' } }), /dos veces/);
  err(() => apply(stale, { kind: 'students', op: 'assign', id: lucia, studentId: lucia }), /Operación no válida/);
  const un = apply(d, { kind: 'tasks', op: 'unassign', id: task, studentId: sinL }).data;
  assert.deepStrictEqual(apply(un, { kind: 'tasks', op: 'assign', id: task, studentId: sinL, item: { date: '2026-11-29', done: false } }).data.tasks[0].assigned.map((a) => a.studentId), [lucia, sinL]);
  const n0 = d.students.find((x) => x.id === lucia).notes.length;
  let dn = apply(d, { kind: 'students', op: 'addNote', id: lucia, note: { date: '2026-11-22', text: 'Uno' } }).data;
  dn = apply(dn, { kind: 'students', op: 'addNote', id: lucia, note: { date: '2026-11-23', text: 'Dos' } }).data;
  const notes = dn.students.find((x) => x.id === lucia).notes;
  assert.deepStrictEqual(notes.slice(n0).map((x) => x.text), ['Uno', 'Dos'], 'escenario B: se conservan las dos notas');
  assert.ok(notes.every((x) => x.id) && new Set(notes.map((x) => x.id)).size === notes.length);
  dn = apply(dn, { kind: 'students', op: 'delNote', id: lucia, noteId: notes[n0].id }).data;
  assert.deepStrictEqual(dn.students.find((x) => x.id === lucia).notes.slice(n0).map((x) => x.text), ['Dos']);
  err(() => apply(d, { kind: 'students', op: 'addNote', id: lucia, note: { date: 'mal', text: 'x' } }), /fecha de la nota/);
}

d = apply(d, { kind: 'settings', op: 'set', item: { teacher: 'Andrés', reminderDays: '14' } }).data;
assert.deepStrictEqual(d.settings, { teacher: 'Andrés', currency: '€', reminderDays: 14, lowBalance: 1, notifyMinutes: 10, stallDays: 30 });
err(() => apply(d, { kind: 'settings', op: 'set', item: { lowBalance: -1 } }), /saldo bajo/);
const before = JSON.stringify(d);
try { apply(d, L1({ date: 'mal' })); } catch { /* esperado */ }
assert.strictEqual(JSON.stringify(d), before, 'un cambio no válido no toca los datos');

// ---------- Saldo, estadísticas, recordatorios ----------
assert.deepStrictEqual(L.balance(d, lucia), { paid: 5, done: 2, balance: 3, charged: 15000 });
assert.deepStrictEqual(L.balance(d, sinL), { paid: 0, done: 0, balance: 0, charged: 0 });
let st = L.stats(d, '2026-11-28');
assert.strictEqual(st.activeStudents, 3);
assert.strictEqual(st.monthIncome, 12000, 'solo noviembre');
assert.deepStrictEqual([st.monthMinutes, st.monthHours], [150, 2.5]);
assert.deepStrictEqual(st.lessonsToday.map((l) => l.time), ['09:00']);
assert.strictEqual(st.lessonsWeek, 1, 'la cancelada del 25 no cuenta');
assert.deepStrictEqual(st.upcoming.map((l) => l.date), ['2026-11-28']);
assert.deepStrictEqual(st.lowBalance, []);
let rem = L.reminders(d, '2026-11-28');
assert.deepStrictEqual(rem.map((x) => x.type).sort(), ['sin-clase', 'sin-marcar']);
assert.ok(rem.some((x) => x.type === 'sin-clase' && x.studentId === sinL && /sin ninguna clase/.test(x.text)));
assert.ok(rem.some((x) => x.type === 'sin-marcar' && x.lessonId === pending));
assert.ok(!rem.some((x) => x.studentId === lucia && x.type === 'sin-clase'), 'tiene clase programada');
// Álvaro, dado de alta hoy, no avisa hasta pasados reminderDays (14).
assert.ok(rem.some((x) => x.type === 'sin-clase' && /Álvaro/.test(x.text)) === false);
assert.ok(L.reminders(d, '2026-12-12').some((x) => /Álvaro/.test(x.text)));
// Saldo bajo: tras dar 2 clases más, saldo 1.
d = apply(d, { kind: 'lessons', op: 'upsert', item: { id: pending, status: 'hecha' } }).data;
d = apply(d, L1({ date: '2026-11-27', status: 'hecha' })).data;
st = L.stats(d, '2026-11-28');
assert.deepStrictEqual(st.lowBalance, [{ studentId: lucia, name: 'Lucía Muñoz Peña', balance: 1 }]);
assert.ok(L.reminders(d, '2026-11-28').some((x) => x.type === 'saldo-bajo' && x.text.includes('1 clase.')));
// Inactivo: ni recordatorios de clase ni saldo bajo.
const inactive = apply(d, { kind: 'students', op: 'upsert', item: { id: lucia, active: false } }).data;
assert.ok(!L.reminders(inactive, '2026-11-28').some((x) => x.studentId === lucia && x.type !== 'sin-marcar'));
assert.strictEqual(L.stats(inactive, '2026-11-28').activeStudents, 2);
// Sin datos.
assert.deepStrictEqual(L.reminders(L.empty(), '2026-11-28'), []);
assert.strictEqual(L.stats(L.empty()).monthIncome, 0);
assert.deepStrictEqual(L.lessonsBetween(d, '2026-11-01', '2026-11-10', lucia).map((l) => l.date), ['2026-11-03', '2026-11-10']);

// Borrar alumno: borra sus clases, cobros y asignaciones.
const del = apply(d, { kind: 'students', op: 'delete', id: lucia }).data;
assert.deepStrictEqual([del.students.length, del.lessons.length, del.payments.length, del.tasks[0].assigned.length], [2, 0, 0, 1]);
err(() => apply(del, { kind: 'students', op: 'delete', id: lucia }), /ya no existe/);
assert.strictEqual(apply(d, { kind: 'lessons', op: 'delete', id: pending }).data.lessons.length, d.lessons.length - 1);

// ---------- Importar / migrar / datos dañados ----------
assert.deepStrictEqual(L.parseBackup(JSON.stringify(d)), d, 'ida y vuelta');
assert.deepStrictEqual(L.parseBackup('﻿' + JSON.stringify(d)), d, 'con BOM');
err(() => L.parseBackup('{"version":1,'), /JSON dañado/);
err(() => L.parseBackup('[]'), /Datos no válidos/);
err(() => L.parseBackup('{"students":[]}'), /no es una copia/);
err(() => L.parseBackup('{"version":2}'), /más nueva/);
assert.deepStrictEqual(L.parseBackup('{"version":1}'), L.empty(), 'listas vacías por defecto');
const bad = JSON.parse(JSON.stringify(d));
bad.lessons[0].studentId = 'fantasma';
err(() => L.parseBackup(JSON.stringify(bad)), /Clase 1: El alumno no existe/);
const dup = JSON.parse(JSON.stringify(d));
dup.students.push({ ...dup.students[0] });
err(() => L.parseBackup(JSON.stringify(dup)), /identificador repetido/);
const noId = JSON.parse(JSON.stringify(d));
delete noId.payments[0].id;
err(() => L.parseBackup(JSON.stringify(noId)), /Cobro 1: Falta el identificador/);
const badAmount = JSON.parse(JSON.stringify(d));
badAmount.payments[0].amount = '12000';
assert.strictEqual(L.parseBackup(JSON.stringify(badAmount)).payments[0].amount, 12000, 'número como texto se acepta');
badAmount.payments[0].amount = '120,00';
err(() => L.parseBackup(JSON.stringify(badAmount)), /céntimos/);

// ---------- 1000 alumnos ----------
let big = L.empty();
const t0 = Date.now();
for (let i = 0; i < 1000; i++) {
  big.students.push({ id: 's' + i, name: `Alumno ${i} Ñandú`, lichess: i % 3 ? '' : 'user' + i, level: '', goals: '', contact: '', notes: [], active: i % 10 !== 0, createdAt: '2026-01-01' });
  for (let k = 0; k < 5; k++) big.lessons.push({ id: `l${i}-${k}`, studentId: 's' + i, date: L.addDays('2026-11-01', k * 7), time: '18:00', minutes: 60, status: k < 4 ? 'hecha' : 'programada', note: '' });
  big.payments.push({ id: 'p' + i, studentId: 's' + i, date: '2026-11-01', amount: 10000, lessons: 10, note: '' });
}
big = L.parseBackup(JSON.stringify(big), '2026-11-28');
st = L.stats(big, '2026-11-28');
assert.deepStrictEqual([st.activeStudents, st.monthIncome, st.lessonsToday.length], [900, 10000000, 0]);
assert.strictEqual(L.reminders(big, '2026-11-28').length, 0);
assert.strictEqual(R.buildHtml(big, R.checkOpts({ kind: 'gestion' }, big)).split('<tr').length - 1, 1002); // cabecera + 1000 + total
big = apply(big, { kind: 'students', op: 'delete', id: 's5' }).data;
assert.ok(Date.now() - t0 < 3000, `1000 alumnos en ${Date.now() - t0} ms`);

// ---------- Informes (HTML) ----------
const evil = apply(d, { kind: 'students', op: 'upsert', item: { id: lucia, name: '<script>alert(1)</script> & "Ñ"', goals: '<img src=x onerror=alert(1)>' } }).data;
const gest = R.buildHtml(evil, R.checkOpts({ kind: 'gestion', from: '2026-11-01', to: '2026-11-30' }, evil));
assert.ok(!gest.includes('<script>') && gest.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Ñ&quot;'));
assert.ok(gest.includes('Del 01/11/2026 al 30/11/2026') && gest.includes('Andrés'));
const prog = R.buildHtml(evil, R.checkOpts({ kind: 'progreso', studentId: lucia }, evil));
assert.ok(!prog.includes('<img src=x') && prog.includes('&lt;img src=x'));
assert.ok(prog.includes('Mejora en finales &lt;b&gt;') && prog.includes('Mate en 2') && !prog.includes('Cobros'), 'sin cobros por defecto');
assert.ok(R.buildHtml(evil, R.checkOpts({ kind: 'progreso', studentId: lucia, includePayments: true }, evil)).includes('120,00 €'));
assert.ok(R.buildHtml(d, R.checkOpts({ kind: 'progreso', studentId: sinL }, d)).includes('Sin clases hechas'));
assert.ok(R.buildHtml(L.empty(), { kind: 'gestion', from: '', to: '' }).includes('Todavía no hay alumnos'));
err(() => R.checkOpts({ kind: 'progreso', studentId: 'x' }, d), /Elige un alumno/);
err(() => R.checkOpts({ kind: 'gestion', from: '2026-12-01', to: '2026-11-01' }, d), /posterior/);
err(() => R.checkOpts({ kind: 'gestion', from: 'ayer' }, d), /fechas/);
err(() => R.checkOpts({ kind: 'otro' }, d), /Tipo de informe/);
assert.ok(/^chedex-progreso-lucia-munoz-pena-\d{4}-\d{2}-\d{2}\.pdf$/.test(R.fileName(d, { kind: 'progreso', studentId: lucia })));

// ---------- Almacenamiento (memoryStorage: un Map compartido = reabrir la app) ----------
const files = new Map();
const F = 'crm/crm.json';
let clock = new Date(2026, 10, 28, 10, 0, 0);
const open = async (now = () => clock) => { const st = createStore({ storage: memoryStorage({ files }), now }); await st.load(); return st; };
const rejects = async (p, re) => assert.rejects(p, (e) => re.test(e.message), String(re));
const s1 = await open();
assert.deepStrictEqual(s1.get(), L.empty(), 'sin archivo → vacío');
assert.strictEqual(s1.deleteBackup, undefined, 'el CRM no borra copias sueltas');
const a = await s1.mutate({ kind: 'students', op: 'upsert', item: { name: 'Ana' } });
assert.ok(a.id && files.has(F));
assert.deepStrictEqual(await s1.listBackups(), [], 'sin archivo previo no hay copia diaria');
await s1.mutate({ kind: 'students', op: 'upsert', item: { name: 'Bea' } });
assert.deepStrictEqual((await s1.listBackups()).map((b) => b.name), ['diaria-2026-11-28.json']);
assert.strictEqual(JSON.parse(files.get('crm/backups/diaria-2026-11-28.json')).students.length, 1, 'copia antes de la escritura');
await s1.mutate({ kind: 'students', op: 'upsert', item: { name: 'Carla' } });
assert.strictEqual((await s1.listBackups()).length, 1, 'una copia por día');
await rejects(s1.mutate({ kind: 'students', op: 'upsert', item: { name: '' } }), /Falta el nombre/);
assert.strictEqual((await open()).get().students.length, 3, 'reabrir conserva los datos');
for (let i = 1; i <= 9; i++) { clock = new Date(2026, 11, i, 10); await s1.mutate({ kind: 'settings', op: 'set', item: { reminderDays: i } }); }
assert.strictEqual((await s1.listBackups()).filter((b) => b.kind === 'diaria').length, 7, 'máx. 7 diarias');
assert.ok(!files.has('crm/backups/diaria-2026-11-28.json'), 'se borran las más antiguas');
assert.ok(![...files.keys()].some((f) => f.endsWith('.tmp')));
// Exportar, cambiar, importar (con copia previa), restablecer una diaria.
const exp = await s1.exportBackup();
assert.ok(/^chedex-crm-copia-2026-12-09\.json$/.test(exp.name));
await s1.mutate({ kind: 'students', op: 'delete', id: a.id });
assert.strictEqual(s1.get().students.length, 2);
await s1.importBackup(exp.text);
assert.strictEqual(s1.get().students.length, 3);
assert.strictEqual((await s1.listBackups()).filter((b) => b.kind === 'previa').length, 1);
await rejects(s1.importBackup('{"version":1,"students":[{"id":"a","name":""}]}'), /Alumno 1: Falta el nombre/);
assert.strictEqual(s1.get().students.length, 3, 'importar algo no válido no cambia nada');
await rejects(s1.importBackup('{roto'), /JSON dañado/);
const daily = (await s1.listBackups()).find((b) => b.name === 'diaria-2026-12-04.json');
await s1.restore(daily.name);
assert.strictEqual(s1.get().settings.reminderDays, 3, 'estado anterior a la escritura del día 4');
await rejects(s1.restore('../crm.json'), /ya no existe/);
await rejects(s1.restore('diaria-2020-01-01.json'), /ya no existe/);
// Archivo dañado: se aparta, no se pisa, y se avisa.
files.set(F, '{"version":1, roto');
const s2 = await open();
assert.deepStrictEqual(s2.get(), L.empty());
assert.ok(/apartado/.test(s2.warning()));
const aside = [...files.keys()].filter((f) => f.startsWith('crm/crm.corrupt-'));
assert.strictEqual(aside.length, 1);
assert.strictEqual(files.get(aside[0]), '{"version":1, roto');
await s2.restore(daily.name);
assert.strictEqual(s2.warning(), '');
assert.strictEqual(s2.get().students.length, 3);

console.log('crm OK');
