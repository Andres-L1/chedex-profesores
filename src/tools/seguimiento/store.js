// Seguimiento: almacén local. seguimiento/seguimiento.json en el almacenamiento privado de la app, escritura atómica
// (src/platform/storage.js). Portado de Cue/src/tools/seguimiento/store.js: mismo formato y mismas reglas, asíncrono.
// { version: 1, manual: [{ id, name, lichess }], lichess: { 'crm:<id>': usuario }, cache: { <id>: { username, fetchedAt, history, user } },
//   goals: { <id>: { perf, target, by, start, setAt } } } (goals es opcional: archivos anteriores → {})
// Los campos desconocidos de primer nivel se conservan. Copias: exportBackup/importBackup en texto (sin cache), con una
// copia previa-<fecha>.json en seguimiento/backups/ antes de sustituir (máx. 7, como CRM). Mismo formato que Cue.
// Los cambios van en cola, uno tras otro, y la memoria solo cambia cuando el disco ya lo tiene.
// Puede contener nombres de menores y no va cifrado. Nunca registra datos en logs.
import { validUser, cleanUser, PERFS, todayISO, withGeneral } from './lichess.js';
import { readCrmStudents } from '../../shared/crm-students.js';

export const DIR = 'seguimiento';
export const FILE = `${DIR}/seguimiento.json`;
const BACKUPS = `${DIR}/backups`;
const KEEP = 7;
const KNOWN = ['version', 'manual', 'lichess', 'cache', 'goals'];

const empty = () => ({ version: 1, manual: [], lichess: {}, cache: {}, goals: {} });
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const isObj = (x) => obj(x) === x;
// Caché con la forma que guarda setCache (historial ya pasado por parseRatingHistory y perfs por parseUser).
// Si no la tiene, se descarta: al actualizar se vuelve a pedir a Lichess en vez de romper la interfaz.
const validCache = (c) => isObj(c) && typeof c.username === 'string' && typeof c.fetchedAt === 'string' &&
  isObj(c.history) && Object.values(c.history).every((pts) => Array.isArray(pts) && pts.every((p) => isObj(p) && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && Number.isInteger(p.rating))) &&
  isObj(c.user) && isObj(c.user.perfs) && Object.values(c.user.perfs).every((p) => isObj(p) && Number.isInteger(p.rating) && Number.isInteger(p.games));
const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const validPerf = (p) => PERFS.some(([k]) => k === p);
const validTarget = (t) => Number.isInteger(t) && t >= 100 && t <= 3500;
const validGoal = (g) => isObj(g) && validPerf(g.perf) && validTarget(g.target) && validDate(g.by) &&
  (g.start === null || Number.isInteger(g.start)) && validDate(g.setAt);

function sanitize(d) {
  const o = obj(d);
  if (o.version !== 1) throw new Error('formato desconocido');
  return {
    version: 1,
    manual: (Array.isArray(o.manual) ? o.manual : []).filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string' && validUser(m.lichess)),
    lichess: Object.fromEntries(Object.entries(obj(o.lichess)).filter(([, v]) => validUser(v))),
    cache: Object.fromEntries(Object.entries(obj(o.cache)).filter(([, c]) => validCache(c))),
    goals: Object.fromEntries(Object.entries(obj(o.goals)).filter(([, g]) => validGoal(g))),
    ...Object.fromEntries(Object.entries(o).filter(([k]) => !KNOWN.includes(k))),
  };
}

// Texto de una copia → datos válidos (sin efectos). Lanza con un motivo claro si no es una copia de Seguimiento.
export function parseBackup(text) {
  let raw;
  try { raw = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch { throw new Error('El archivo no es una copia válida (JSON dañado).'); }
  try { return sanitize(raw); } catch { throw new Error('No es una copia de Seguimiento válida (formato desconocido).'); }
}

// Alumnos activos del CRM con id (solo lectura): { id, name, lichess }. Sin CRM, dañado o vacío → [] (siguen los manuales).
export const crmStudents = (storage) => readCrmStudents(storage).then((l) => l.filter((s) => s.id).map(({ id, name, lichess }) => ({ id, name, lichess })), () => []);

// Alumnos del CRM (con el usuario puesto aquí si lo hay) + manuales. La caché solo vale si es del usuario actual
// y se da con la modalidad 'general' calculada (en disco no se guarda).
export function listPeople(crm, data) {
  const cacheFor = (id, u) => { const c = data.cache[id]; return c && u && c.username.toLowerCase() === u.toLowerCase() ? withGeneral(c) : null; };
  const goal = (id) => (data.goals && Object.prototype.hasOwnProperty.call(data.goals, id) ? data.goals[id] : null);
  const fromCrm = crm.map((s) => { const id = 'crm:' + s.id; const lichess = data.lichess[id] || s.lichess; return { id, name: s.name, lichess, source: 'crm', cache: cacheFor(id, lichess), goal: goal(id) }; });
  const manual = data.manual.map((m) => ({ ...m, source: 'manual', cache: cacheFor(m.id, m.lichess), goal: goal(m.id) }));
  return [...fromCrm, ...manual];
}

export function createStore({ storage, now = () => new Date(), newId = () => crypto.randomUUID() }) {
  let data = null;
  let warning = '';
  let queue = Promise.resolve();
  const serial = (fn) => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };
  const stamp = () => { const d = now(); return `${todayISO(d)}-${[d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')}`; };

  async function load() {
    warning = '';
    let txt;
    try { txt = await storage.read(FILE); } catch {
      throw new Error('No se pudo leer el archivo de Seguimiento. Comprueba el espacio libre del móvil.');
    }
    if (txt === null) return (data = empty());
    try { data = sanitize(JSON.parse(txt)); } catch {
      const aside = `${DIR}/seguimiento.corrupt-${stamp()}.json`;
      try { await storage.write(aside, txt); await storage.remove(FILE); } catch {
        throw new Error('Los datos de Seguimiento no se pueden leer y no se han podido apartar.');
      }
      data = empty();
      warning = `Los datos de Seguimiento no se podían leer y se han apartado sin borrarlos en ${aside}. Los alumnos del CRM siguen apareciendo; actualiza para volver a ver sus gráficas.`;
    }
    return data;
  }
  const ready = async () => data ?? load();

  async function save(next) {
    try { await storage.write(FILE, JSON.stringify(next)); } catch {
      throw new Error('No se pudo guardar Seguimiento. Comprueba el espacio libre del móvil.');
    }
    data = next; // solo si el disco lo tiene
  }
  // fn(datos actuales) → { next, out }: valida y calcula sin tocar nada; luego guarda.
  const change = (fn) => serial(async () => { const { next, out } = fn(await ready()); if (next) await save(next); return out; });

  // Sustituye todo por una copia: valida, guarda el archivo actual como previa-<fecha>.json (máx. 7) y escribe.
  async function replaceFrom(text) {
    const next = parseBackup(text);
    await ready();
    try {
      const cur = await storage.read(FILE);
      if (cur !== null) {
        await storage.write(`${BACKUPS}/previa-${stamp()}.json`, cur);
        let names = [];
        try { names = await storage.list(BACKUPS); } catch { /* sin lista no se poda */ }
        const old = names.filter((n) => /^previa-\d{4}-\d{2}-\d{2}-\d{6}\.json$/.test(n)).sort().reverse().slice(KEEP);
        for (const n of old) try { await storage.remove(`${BACKUPS}/${n}`); } catch { /* se reintentará */ }
      }
    } catch { throw new Error('No se pudo guardar la copia del estado actual; no se ha cambiado nada.'); }
    await save(next);
    warning = '';
    return data;
  }

  const user = (raw, required) => {
    const u = cleanUser(raw);
    if (!u && !required) return '';
    if (!validUser(u)) throw new Error('El usuario de Lichess no es válido (de 2 a 30 letras, números, - o _).');
    return u;
  };

  return {
    file: FILE,
    load: () => serial(load),
    get: () => data,
    warning: () => warning,
    // Copia en texto, como CRM: { version: 1, ...datos } sin la caché de Lichess (se vuelve a pedir y es lo que más pesa).
    exportBackup: async () => {
      const { cache, ...rest } = await ready();
      return { name: `chedex-seguimiento-copia-${todayISO(now())}.json`, text: JSON.stringify(rest, null, 1) };
    },
    importBackup: (text) => serial(() => replaceFrom(text)),
    addManual: ({ name, lichess } = {}) => change((d) => {
      const n = String(name == null ? '' : name).trim().slice(0, 80);
      if (!n) throw new Error('Falta el nombre del alumno.');
      const m = { id: 'm:' + newId(), name: n, lichess: user(lichess, true) };
      return { next: { ...d, manual: [...d.manual, m] }, out: m };
    }),
    // Alumno manual: cambia su usuario. Alumno del CRM: usuario guardado solo aquí ('' vuelve al del CRM).
    setLichess: (id, raw) => change((d) => {
      if (String(id).startsWith('crm:')) {
        const u = user(raw, false);
        const lichess = { ...d.lichess };
        if (u) lichess[id] = u; else delete lichess[id];
        return { next: { ...d, lichess } };
      }
      if (!d.manual.some((m) => m.id === id)) throw new Error('Ese alumno ya no existe.');
      const u = user(raw, true);
      return { next: { ...d, manual: d.manual.map((m) => (m.id === id ? { ...m, lichess: u } : m)) } };
    }),
    remove: (id) => change((d) => {
      if (String(id).startsWith('crm:')) throw new Error('Los alumnos del CRM se dan de baja desde el CRM.');
      const cache = { ...d.cache }; delete cache[id];
      const goals = { ...d.goals }; delete goals[id];
      return { next: { ...d, manual: d.manual.filter((m) => m.id !== id), cache, goals } };
    }),
    // Sustituye el objetivo anterior. start lo calcula el adaptador (ELO actual o null).
    setGoal: (id, { perf, target, by, start } = {}) => change((d) => {
      const sid = String(id);
      if (!(sid.startsWith('crm:') && sid.length > 4) && !d.manual.some((m) => m.id === sid)) throw new Error('Ese alumno ya no existe.');
      if (!validPerf(perf)) throw new Error('Elige una modalidad.');
      const t = Number(target);
      if (!validTarget(t)) throw new Error('El ELO objetivo debe ser un número entero entre 100 y 3500.');
      if (!validDate(by)) throw new Error('La fecha límite no es válida (AAAA-MM-DD).');
      const today = todayISO(now());
      if (by < today) throw new Error('La fecha límite no puede ser anterior a hoy.');
      const g = { perf, target: t, by, start: Number.isInteger(start) ? start : null, setAt: today };
      return { next: { ...d, goals: { ...d.goals, [sid]: g } }, out: g };
    }),
    clearGoal: (id) => change((d) => {
      const goals = { ...d.goals }; delete goals[String(id)];
      return { next: { ...d, goals } };
    }),
    setCache: (id, entry) => change((d) => ({ next: { ...d, cache: { ...d.cache, [id]: entry } } })),
  };
}
