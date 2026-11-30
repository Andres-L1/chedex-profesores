// CRM · avisos de clase con la app cerrada (notificaciones programadas de Android con @capacitor/local-notifications).
// planNotifications es pura: N min antes de cada clase programada (settings.notifyMinutes; 0 = ningún aviso, ni resumen,
// como en el Launcher) y un resumen a las 8:00 de los próximos 14 días con clases. Textos de logic/notices.js.
// syncReminders cancela todo lo pendiente (la app no programa otras notificaciones) y vuelve a programar el plan.
// Riesgo conocido: el texto se calcula al programar; si no se abre la app, el resumen puede quedar desfasado (README).
// Nunca escribe en logs: los textos llevan nombres de alumnos.
const { todaySummary, dueNotices } = require('./logic/notices');

const MAX = 200, HORIZON_DAYS = 60, SUMMARY_DAYS = 14, SUMMARY_HOUR = 8;
// Hora local: new Date(a, m, d, h, min) aplica el horario de verano/invierno de ese día.
const localAt = (date, time) => new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), +time.slice(0, 2), +time.slice(3, 5));

function planNotifications(data, now) {
  const min = data.settings.notifyMinutes;
  if (!min) return [];
  const t = now.getTime(), end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + HORIZON_DAYS, now.getHours(), now.getMinutes()).getTime();
  const out = [];
  for (const l of data.lessons) {
    if (l.status !== 'programada') continue;
    const start = localAt(l.date, l.time), at = start.getTime() - min * 6e4;
    if (at <= t || start.getTime() > end) continue;
    // dueNotices evaluado justo en el momento del aviso da el mismo texto que el Launcher («empieza en N minutos»).
    const [n] = dueNotices({ ...data, lessons: [l] }, new Date(at));
    if (n) out.push({ at: new Date(at), title: n.title, body: n.body });
  }
  for (let i = 0; i < SUMMARY_DAYS; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, SUMMARY_HOUR, 0);
    if (at.getTime() <= t) continue;
    const s = todaySummary(data, at);
    if (s) out.push({ at, title: s.title, body: s.body });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MAX).map((n, i) => ({ id: i + 1, ...n }));
}

let queue = Promise.resolve();
let last = { count: 0, notifications: true, exact: true, error: false };

// Devuelve { count, notifications, exact, error } (lo muestra Ajustes). Nunca lanza.
function syncReminders(data, { plugin, now = () => new Date() } = {}) {
  const run = async () => {
    const ln = plugin || require('@capacitor/local-notifications').LocalNotifications;
    const st = { count: 0, notifications: true, exact: true, error: false };
    try {
      const { notifications: pending } = await ln.getPending();
      if (pending.length) await ln.cancel({ notifications: pending.map((n) => ({ id: n.id })) });
      const plan = planNotifications(data, now());
      if (plan.length) {
        let { display } = await ln.checkPermissions();
        if (display !== 'granted') ({ display } = await ln.requestPermissions());
        st.notifications = display === 'granted';
        if (st.notifications) {
          st.exact = (await ln.checkExactNotificationSetting()).exact_alarm === 'granted';
          // Sin alarmas exactas: isExactNotification false, para que el plugin no abra los ajustes en cada guardado.
          await ln.schedule({ notifications: plan.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true }, isExactNotification: st.exact })) });
          st.count = plan.length;
        }
      }
    } catch { st.error = true; }
    return (last = st);
  };
  return (queue = queue.then(run, run));
}

const reminderStatus = () => last;

module.exports = { planNotifications, syncReminders, reminderStatus };
