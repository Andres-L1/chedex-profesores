// Avisos de clase con la app cerrada (src/tools/crm/reminders.js): plan puro y sincronización con un plugin simulado.
// Zona horaria fija para probar el cambio de hora; cada archivo de test corre en su propio proceso.
process.env.TZ = 'Europe/Madrid';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { planNotifications, syncReminders } = require('../src/tools/crm/reminders.js');
const L = require('../src/tools/crm/logic.js');

const NOW = new Date(2026, 10, 30, 10, 0); // lunes 30-11-2026 10:00
const lesson = (id, date, time, extra = {}) => ({ id, studentId: 's1', date, time, minutes: 60, status: 'programada', note: '', ...extra });
function data(lessons, settings = {}) {
  const d = L.empty();
  d.settings = { ...d.settings, notifyMinutes: 10, ...settings };
  d.students = [{ id: 's1', name: 'Alumna Uno', contact: 'tel 600000000', active: true, notes: [] }];
  d.lessons = lessons;
  return d;
}
const classNotes = (plan) => plan.filter((n) => n.title.startsWith('Clase'));
const summaries = (plan) => plan.filter((n) => n.title.startsWith('Hoy'));

test('aviso N minutos antes con el texto de dueNotices y resumen a las 8:00 con el de todaySummary', () => {
  const plan = planNotifications(data([lesson('a', '2026-12-01', '18:00')]), NOW);
  const [c] = classNotes(plan);
  assert.deepEqual(c.at, new Date(2026, 11, 1, 17, 50));
  assert.equal(c.title, 'Clase a las 18:00');
  assert.equal(c.body, 'Alumna Uno · 60 min · empieza en 10 minutos.');
  const [s] = summaries(plan);
  assert.deepEqual(s.at, new Date(2026, 11, 1, 8, 0));
  assert.equal(s.title, 'Hoy tienes 1 clase');
  assert.equal(s.body, '18:00 Alumna Uno.');
  assert.ok(plan.every((n) => Number.isInteger(n.id) && n.id > 0), 'ids enteros positivos');
  assert.equal(new Set(plan.map((n) => n.id)).size, plan.length, 'ids únicos');
  assert.ok(!JSON.stringify(plan).includes('600000000'), 'sin datos de contacto');
});

test('foco 1: clase borrada, movida o marcada «hecha» desaparece del plan', () => {
  const base = [lesson('a', '2026-12-01', '18:00'), lesson('b', '2026-12-02', '17:00')];
  const before = classNotes(planNotifications(data(base), NOW));
  assert.equal(before.length, 2);
  const deleted = classNotes(planNotifications(data([base[1]]), NOW));
  assert.deepEqual(deleted.map((n) => n.title), ['Clase a las 17:00']);
  const moved = classNotes(planNotifications(data([lesson('a', '2026-12-03', '19:30'), base[1]]), NOW));
  assert.ok(!moved.some((n) => +n.at === +new Date(2026, 11, 1, 17, 50)), 'no queda el aviso de la hora anterior');
  assert.ok(moved.some((n) => +n.at === +new Date(2026, 11, 3, 19, 20)), 'aviso en la nueva hora');
  for (const status of ['hecha', 'cancelada', 'no_asistio']) {
    const plan = planNotifications(data([{ ...base[0], status }]), NOW);
    assert.equal(plan.length, 0, `estado ${status}`);
  }
});

test('notifyMinutes 0 = sin avisos (ni resumen, como en el Launcher)', () => {
  assert.deepEqual(planNotifications(data([lesson('a', '2026-12-01', '18:00')], { notifyMinutes: 0 }), NOW), []);
});

test('clase pasada o cuyo aviso ya pasó se omite; el resumen de hoy a las 8:00 ya pasó', () => {
  const plan = planNotifications(data([lesson('p', '2026-11-29', '18:00'), lesson('q', '2026-11-30', '10:05'), lesson('r', '2026-11-30', '12:00')]), NOW);
  assert.deepEqual(classNotes(plan).map((n) => n.title), ['Clase a las 12:00']);
  assert.equal(summaries(plan).length, 0);
});

test('horizonte: avisos de clase hasta 60 días y resúmenes solo los próximos 14 días', () => {
  const plan = planNotifications(data([lesson('a', '2026-12-20', '18:00'), lesson('b', '2027-01-28', '18:00'), lesson('c', '2027-02-05', '18:00')]), NOW);
  assert.deepEqual(classNotes(plan).map((n) => n.at.toISOString().slice(0, 10)), ['2026-12-20', '2027-01-28']);
  assert.equal(summaries(plan).length, 0, 'el 20-12 cae fuera de los 14 días');
  const near = planNotifications(data([lesson('a', '2026-12-13', '18:00'), lesson('b', '2026-12-14', '18:00')]), NOW);
  assert.deepEqual(summaries(near).map((n) => n.at.getDate()), [13]);
});

test('cambio de hora (DST): avisos a la hora local del día', () => {
  const now = new Date(2027, 2, 20, 12, 0);
  const plan = planNotifications(data([lesson('a', '2027-03-28', '10:00'), lesson('b', '2027-10-31', '10:00')]), now); // 28-03 cambia a verano
  const [c] = classNotes(plan), [s] = summaries(plan);
  assert.equal(c.at.getHours(), 9); assert.equal(c.at.getMinutes(), 50);
  assert.equal(c.at.getTimezoneOffset(), -120, 'ya en horario de verano');
  assert.equal(s.at.getHours(), 8); assert.equal(s.at.getMinutes(), 0);
  assert.equal(+c.at - +s.at, (1 * 60 + 50) * 6e4);
});

test('tope de 200 avisos, los más próximos', () => {
  const lessons = [];
  for (let i = 0; i < 40; i++) for (const t of ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00']) {
    lessons.push(lesson(`${i}-${t}`, L.addDays('2026-12-01', i), t));
  }
  const plan = planNotifications(data(lessons), NOW);
  assert.equal(plan.length, 200);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i - 1].at <= plan[i].at, 'ordenados por hora');
  const all = 40 * 6 + 14;
  assert.ok(all > 200);
  assert.ok(plan[199].at < new Date(2027, 0, 30), 'quedan fuera los más lejanos');
});

function fakePlugin({ display = 'granted', exact = 'granted', pending = [], fail = false } = {}) {
  const calls = { cancel: [], schedule: [], requested: 0 };
  return {
    calls,
    checkPermissions: async () => ({ display }),
    requestPermissions: async () => { calls.requested++; return { display }; },
    checkExactNotificationSetting: async () => ({ exact_alarm: exact }),
    getPending: async () => ({ notifications: pending }),
    cancel: async (o) => { calls.cancel.push(o); },
    schedule: async (o) => { if (fail) throw new Error('fallo nativo con Alumna Uno'); calls.schedule.push(o); return { notifications: o.notifications.map((n) => ({ id: n.id })) }; },
  };
}

test('syncReminders cancela los pendientes y programa el plan exacto y con la app dormida', async () => {
  const p = fakePlugin({ pending: [{ id: 7 }, { id: 9 }] });
  const st = await syncReminders(data([lesson('a', '2026-12-01', '18:00')]), { plugin: p, now: () => NOW });
  assert.deepEqual(p.calls.cancel, [{ notifications: [{ id: 7 }, { id: 9 }] }]);
  const [n] = p.calls.schedule[0].notifications;
  assert.equal(p.calls.schedule[0].notifications.length, 2);
  assert.equal(n.schedule.allowWhileIdle, true);
  assert.equal(n.isExactNotification, true);
  assert.ok(n.schedule.at instanceof Date);
  assert.deepEqual(st, { count: 2, notifications: true, exact: true, error: false });
});

test('syncReminders sin clases: solo cancela y no pide permisos', async () => {
  const p = fakePlugin({ pending: [{ id: 1 }] });
  const st = await syncReminders(data([], { notifyMinutes: 0 }), { plugin: p, now: () => NOW });
  assert.equal(p.calls.cancel.length, 1);
  assert.equal(p.calls.schedule.length, 0);
  assert.equal(p.calls.requested, 0);
  assert.equal(st.count, 0);
});

test('syncReminders sin permiso de notificaciones no programa; sin alarmas exactas programa inexacto', async () => {
  const denied = fakePlugin({ display: 'denied' });
  const st = await syncReminders(data([lesson('a', '2026-12-01', '18:00')]), { plugin: denied, now: () => NOW });
  assert.equal(denied.calls.requested, 1);
  assert.equal(denied.calls.schedule.length, 0);
  assert.equal(st.notifications, false);
  const inexact = fakePlugin({ exact: 'denied' });
  const st2 = await syncReminders(data([lesson('a', '2026-12-01', '18:00')]), { plugin: inexact, now: () => NOW });
  assert.ok(inexact.calls.schedule[0].notifications.every((n) => n.isExactNotification === false), 'sin abrir los ajustes en cada guardado');
  assert.equal(st2.exact, false);
});

test('syncReminders: un fallo del plugin no lanza ni escribe datos de alumnos en logs', async () => {
  const logged = [];
  const orig = {};
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) { orig[k] = console[k]; console[k] = (...a) => logged.push(a.join(' ')); }
  try {
    const st = await syncReminders(data([lesson('a', '2026-12-01', '18:00')]), { plugin: fakePlugin({ fail: true }), now: () => NOW });
    assert.equal(st.error, true);
  } finally { Object.assign(console, orig); }
  assert.deepEqual(logged, []);
});

test('syncReminders encadena las llamadas: la última gana', async () => {
  const p = fakePlugin();
  const a = syncReminders(data([lesson('a', '2026-12-01', '18:00')]), { plugin: p, now: () => NOW });
  const b = syncReminders(data([lesson('b', '2026-12-02', '18:00')]), { plugin: p, now: () => NOW });
  await Promise.all([a, b]);
  assert.equal(p.calls.schedule.length, 2);
  assert.ok(p.calls.schedule[1].notifications.some((n) => n.title === 'Clase a las 18:00' && n.schedule.at.getDate() === 2));
});
