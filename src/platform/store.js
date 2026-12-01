// Almacén JSON común a CRM y Torneos, portado de Cue/src/shared/json-store.js (mismas copias, límites y mensajes), asíncrono.
// <dir>/<name>.json (atómico), <dir>/backups/diaria-AAAA-MM-DD.json (máx. 7) y previa-AAAA-MM-DD-HHMMSS.json (máx. 7).
// Cada herramienta pone su lógica (empty, parseBackup con VERSION/normalize, applyMutation, todayISO) y sus mensajes.
// Los datos viven en memoria; get() es síncrono tras load(). Mutaciones, importar y restaurar van en cola, una tras otra,
// y la memoria solo cambia cuando el disco ya tiene el cambio. Nunca registra datos en logs. Errores en español.
export const KEEP = 7;
export const BACKUP_RE = /^(diaria|previa)-\d{4}-\d{2}-\d{2}(-\d{6})?\.json$/;

// opts: storage (src/platform/storage.js), dir ('crm'), name ('crm'), logic (L), now, ctx (campos extra del contexto
// de mutación), sort (orden de listBackups()), msgs: { read, stuck, warning: (motivo, ruta) => texto, save }.
export function createStore({ storage, dir, name, logic: L, now = () => new Date(), ctx: extra = {}, sort, msgs }) {
  const file = `${dir}/${name}.json`;
  const backups = `${dir}/backups`;
  const today = () => L.todayISO(now());
  const stamp = () => { const d = now(); return `${today()}-${[d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')}`; };
  const ctx = () => ({ today: today(), newId: () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)), ...extra });
  const toText = (obj) => JSON.stringify(obj, null, 1);
  let data = null;
  let warning = '';
  let queue = Promise.resolve();
  const serial = (fn) => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

  const names = async () => { try { return (await storage.list(backups)).filter((n) => BACKUP_RE.test(n)); } catch { return []; } };
  async function prune(kind) {
    const old = (await names()).filter((n) => n.startsWith(kind + '-')).sort().reverse().slice(KEEP);
    for (const n of old) try { await storage.remove(`${backups}/${n}`); } catch { /* se reintentará otro día */ }
  }
  async function backupCurrent(bname) {
    const txt = await storage.read(file);
    if (txt === null) return;
    await storage.write(`${backups}/${bname}`, txt);
    await prune(bname.slice(0, bname.indexOf('-')));
  }

  // Si el archivo está dañado (o es de una versión más nueva) no se pisa: se aparta y se empieza vacío con aviso.
  async function load() {
    warning = '';
    let txt;
    try { txt = await storage.read(file); } catch { throw new Error(msgs.read); }
    if (txt === null) return (data = L.empty());
    try { data = L.parseBackup(txt, today()); } catch (e) {
      const aside = `${dir}/${name}.corrupt-${stamp()}.json`;
      try { await storage.write(aside, txt); await storage.remove(file); } catch {
        throw new Error(msgs.stuck);
      }
      data = L.empty();
      warning = msgs.warning(e.message, aside);
    }
    return data;
  }
  const ready = async () => data ?? load();

  async function save(next) {
    const auto = `diaria-${today()}.json`;
    try {
      if (!(await names()).includes(auto)) await backupCurrent(auto); // antes de la primera escritura del día
      await storage.write(file, toText(next));
    } catch {
      throw new Error(msgs.save);
    }
    data = next; // solo si el disco lo tiene
  }

  // Sustituye todo por el contenido de una copia, guardando antes una copia «previa» del estado actual.
  async function replaceFrom(txt) {
    const next = L.parseBackup(txt, today()); // lanza con el motivo si no es válida
    await ready();
    try {
      await backupCurrent(`previa-${stamp()}.json`);
    } catch { throw new Error('No se pudo guardar la copia del estado actual; no se ha cambiado nada.'); }
    await save(next);
    warning = '';
    return data;
  }

  // date sale del nombre (hora local); size, del texto en UTF-8.
  async function listBackups() {
    const out = [];
    for (const bname of await names()) {
      const txt = await storage.read(`${backups}/${bname}`);
      if (txt === null) continue;
      const [, y, mo, d, hms = '000000'] = bname.match(/(\d{4})-(\d{2})-(\d{2})(?:-(\d{6}))?/);
      const date = new Date(+y, mo - 1, +d, +hms.slice(0, 2), +hms.slice(2, 4), +hms.slice(4)).toISOString();
      out.push({ name: bname, kind: bname.startsWith('diaria') ? 'diaria' : 'previa', date, size: new TextEncoder().encode(txt).length });
    }
    return out.sort(sort);
  }
  const existing = async (bname) => {
    if (!BACKUP_RE.test(String(bname)) || !(await names()).includes(bname)) throw new Error('Esa copia automática ya no existe.');
    return `${backups}/${bname}`;
  };

  return {
    load: () => serial(load),
    get: () => data,
    mutate: (m) => serial(async () => {
      const r = L.applyMutation(await ready(), m, ctx()); // lanza sin tocar nada si la mutación no es válida
      await save(r.data);
      return r;
    }),
    warning: () => warning,
    exportBackup: async () => ({ name: `chedex-${name}-copia-${today()}.json`, text: toText(await ready()) }),
    importBackup: (text) => serial(() => replaceFrom(text)),
    listBackups,
    restore: (bname) => serial(async () => {
      let txt;
      try { txt = await storage.read(await existing(bname)); } catch (e) {
        throw e.message === 'Esa copia automática ya no existe.' ? e : new Error('No se pudo leer la copia elegida.');
      }
      if (txt === null) throw new Error('Esa copia automática ya no existe.');
      return replaceFrom(txt);
    }),
    deleteBackup: async (bname) => storage.remove(await existing(bname)),
  };
}
