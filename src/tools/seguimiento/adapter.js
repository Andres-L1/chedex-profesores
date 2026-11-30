// Seguimiento · adaptador: lo que en Cue hacían index.js (proceso principal) y preload.js, sobre la plataforma móvil.
// Mismo contrato que Cue/src/tools/seguimiento/preload.js. Todas las llamadas devuelven { ok, … } o { ok: false, error }.
// list()                    → { people: [{ id, name, lichess, source: 'crm'|'manual', cache|null, goal|null }], today, warning, busy }
// refresh(ids | 'all')      → igual que list() + { errors: { id: mensaje }, refreshed }  (un error no detiene a los demás
//                             ni toca la caché guardada de ese alumno)
// addManual({ name, lichess }), setLichess({ id, lichess }), remove(id) → igual que list()
// setGoal({ id, perf, target, by }), clearGoal(id) → igual que list() (goal = { perf, target, by, start, setAt })
// pdf({ id, perf, range, note }), pdfClass({ perf, range, note }) → { ok: true } (hoja «Compartir») | { ok: false, error }
// onProgress(cb)            → cb({ done, total, id?, name? }) mientras se actualiza
// Lichess se consulta con fetch (CapacitorHttp en el móvil), de una en una y con pausa entre alumnos. Sin datos en logs.
import * as S from './lichess.js';
import { readCrmStudents } from './crm-reader.js';
import { createStore, listPeople } from './store.js';
import * as docs from './documents.js';
import { htmlToPdf as platformPdf } from '../../platform/pdf.js';

const PAUSE = 1000; // entre alumnos, para no cargar a Lichess

export function createSeguimientoApi({ storage, fetch, now = () => new Date(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), htmlToPdf = platformPdf }) {
  const store = createStore({ storage, now });
  const ready = async () => { if (!store.get()) await store.load(); }; // si falla la lectura, se reintenta en la siguiente llamada
  let busy = false;
  const listeners = [];

  const today = () => S.todayISO(now());
  const people = async () => { await ready(); return listPeople(await readCrmStudents(storage), store.get()); };
  const state = async (extra) => ({ ok: true, people: await people(), today: today(), warning: store.warning(), busy, ...extra });
  // Los errores llegan a la interfaz como { ok: false, error } con el mensaje en español.
  const guard = (fn) => async (...args) => { try { return await fn(...args); } catch (e) { return { ok: false, error: (e && e.message) || 'No se pudo completar.' }; } };
  const send = (p) => { for (const cb of listeners) { try { cb(p); } catch { /* la interfaz no debe parar la actualización */ } } };
  const find = async (id) => { const p = (await people()).find((x) => x.id === id); if (!p) throw new Error('Ese alumno ya no existe.'); return p; };
  const pdfOf = async (doc) => htmlToPdf(doc.html, doc.file); // docs lanza antes si no hay datos

  return {
    list: guard(() => state()),

    // ids: lista de ids o 'all'. Un error no detiene a los demás.
    refresh: guard(async (ids) => {
      if (busy) throw new Error('Ya se están actualizando los datos.');
      const targets = (await people()).filter((p) => p.lichess && (ids === 'all' || (Array.isArray(ids) && ids.includes(p.id))));
      if (!targets.length) throw new Error('No hay alumnos con usuario de Lichess que actualizar.');
      busy = true;
      const errors = {};
      try {
        for (let i = 0; i < targets.length; i++) {
          const p = targets[i];
          send({ total: targets.length, done: i, id: p.id, name: p.name });
          try {
            const r = await S.fetchLichess(p.lichess, { fetch, wait });
            await store.setCache(p.id, { username: p.lichess, fetchedAt: now().toISOString(), history: r.history, user: { perfs: r.user.perfs } });
          } catch (err) { errors[p.id] = err.message; }
          if (i < targets.length - 1) await wait(PAUSE);
        }
        send({ total: targets.length, done: targets.length });
      } finally { busy = false; }
      return state({ errors, refreshed: targets.length });
    }),

    addManual: guard(async (v) => { await ready(); const m = await store.addManual(v || {}); return state({ id: m.id }); }),
    setLichess: guard(async (v) => { await ready(); await store.setLichess(v && v.id, v && v.lichess); return state(); }),
    remove: guard(async (id) => { await ready(); await store.remove(id); return state(); }),

    // v = { id, perf, target, by }; start = ELO actual de esa modalidad en la caché (o null).
    setGoal: guard(async (v) => {
      const o = v || {};
      const c = (await find(o.id)).cache;
      const start = c && S.PERFS.some(([k]) => k === o.perf) ? S.summary(c.history[o.perf], c.user.perfs[o.perf], 0, today()).current : null;
      await store.setGoal(o.id, { perf: o.perf, target: o.target, by: o.by, start });
      return state();
    }),
    clearGoal: guard(async (id) => { await ready(); await store.clearGoal(id); return state(); }),

    pdf: guard(async (o) => {
      const person = await find(o && o.id);
      return pdfOf(docs.build(person, { perf: o.perf, range: o.range, note: o.note, today: today() }));
    }),
    pdfClass: guard(async (o) => {
      const v = o || {};
      return pdfOf(docs.buildClass(await people(), { perf: v.perf, range: v.range, note: v.note, today: today() }));
    }),

    onProgress: (cb) => { listeners.push(cb); },
  };
}
