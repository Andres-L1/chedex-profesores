// Torneos en el móvil: window.torneos con el contrato de Cue/src/tools/torneos/preload.js (ver su cabecera), SIN proyección
// (ni projection.* ni onProjectionClosed; el Estado no lleva projection). Sustituye a index.js (IPC de Electron):
// datos en src/platform/store.js (torneos/torneos.json, mismo archivo y copias que el Launcher), PDF por htmlToPdf,
// copias y CSV por exportFile (hoja «Compartir»), importar por pickFile. Todo devuelve { ok:true, … } o { ok:false, error, code?, canceled? }.
// io se inyecta en las pruebas; por defecto, los módulos de plataforma (se cargan al usarlos para que node no toque Capacitor).
const L = require('./logic');
const E = require('./engine-adapter');
const docs = require('./documents');
const { createStore } = require('../../platform/store.js');
const { readCrmStudents } = require('../../shared/crm-students.js');

const platformIo = {
  exportFile: (...a) => require('../../platform/files.js').exportFile(...a),
  pickFile: (...a) => require('../../platform/files.js').pickFile(...a),
  htmlToPdf: (...a) => require('../../platform/pdf.js').htmlToPdf(...a),
};

function createTorneosApi({ storage, now = () => new Date(), io = platformIo }) {
  // Mensajes y orden de copias de Cue/src/tools/torneos/store.js.
  const store = createStore({
    storage, dir: 'torneos', name: 'torneos', logic: L, now, ctx: { engine: E },
    sort: (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name < b.name ? 1 : -1),
    msgs: {
      read: 'No se pudo leer el archivo de torneos.',
      stuck: 'Los datos de torneos no se pueden leer y no se han podido apartar. No se ha cambiado nada.',
      warning: (why, aside) => `Los datos de torneos no se podían leer (${why}) y se han apartado sin borrarlos en ${aside}. ` +
        'Puedes restablecer una copia de seguridad desde la pestaña Exportar de cualquier torneo o desde el inicio.',
      save: 'No se pudieron guardar los torneos. Comprueba el espacio libre del móvil.',
    },
  });
  const ready = async () => store.get() ?? store.load();
  const views = (data) => Object.fromEntries(data.tournaments.map((t) => [t.id, L.view(t, E)]));
  const state = (extra) => {
    const data = store.get();
    return { ok: true, data, views: views(data), today: L.todayISO(now()), warning: store.warning(), ...extra };
  };
  // Como guardedHandle de Cue: cualquier error → { ok:false, error, code }.
  const guard = (fn) => async (...args) => {
    try { await ready(); return await fn(...args); } catch (e) {
      return { ok: false, error: (e && e.message) || 'Error desconocido.', ...(e && e.code ? { code: e.code } : {}) };
    }
  };
  const tournament = (o) => {
    const t = store.get().tournaments.find((x) => x.id === (o && o.id));
    if (!t) throw new Error('Ese torneo ya no existe.');
    return t;
  };
  const shared = async (name, text) => {
    const r = await io.exportFile(name, text);
    return r && r.canceled ? { ok: false, canceled: true } : { ok: true, file: name };
  };

  return {
    get: guard(async () => state()),
    save: guard(async (m) => {
      const { data, ...extra } = await store.mutate(m);
      return state(extra);
    }),
    backup: {
      export: guard(async () => { const b = await store.exportBackup(); return shared(b.name, b.text); }),
      import: guard(async () => {
        const f = await io.pickFile('.json,application/json');
        if (!f) return { ok: false, canceled: true };
        await store.importBackup(f.text);
        return state();
      }),
      list: guard(async () => ({ ok: true, backups: await store.listBackups() })),
      restore: guard(async (name) => { await store.restore(name); return state(); }),
      delete: guard(async (name) => { await store.deleteBackup(name); return { ok: true }; }),
    },
    // o = { kind: 'cartel'|'mesas'|'clasificacion'|'acta', id, round? }; datos no válidos → error antes de generar.
    pdf: guard(async (o) => {
      const doc = docs.build(store.get(), (t) => L.view(t, E), o);
      const r = await io.htmlToPdf(doc.html, doc.file);
      return r && r.ok ? { ok: true, file: doc.file } : { ok: false, error: (r && r.error) || 'No se pudo generar el PDF.' };
    }),
    csv: guard(async (o) => {
      const t = tournament(o);
      const v = L.view(t, E);
      if (v.error) throw new Error(v.error);
      if (!v.standings.length) throw new Error('Todavía no hay clasificación que exportar.');
      return shared(`chedex-${docs.slug(t.name)}-clasificacion.csv`, docs.standingsCsv(t, v));
    }),
    crmStudents: guard(async () => ({ ok: true, students: await readCrmStudents(storage) })),
  };
}

module.exports = { createTorneosApi };
