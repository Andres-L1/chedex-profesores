// window.crm del móvil: mismo contrato que Cue/src/tools/crm/preload.js (ver su comentario de cabecera), sin Electron.
// Todo devuelve { ok: true, ... } o { ok: false, error, canceled? }; «Estado» = { ok, data, stats, reminders, balances, today, warning }.
// Diferencias con Cue: copias y .ics salen por la hoja «Compartir» (exportFile), la copia se elige con pickFile, los PDF los hace
// htmlToPdf y abre «Compartir» (file = nombre del archivo, no una ruta; `open` se ignora), y openLink abre el navegador del sistema.
// platform = { exportFile, pickFile, htmlToPdf, openUrl } (entry.js pone los reales; las pruebas, simulados).
// onChange(data): se llama tras cargar o cambiar los datos (get, save, import, restore). Punto único para los avisos (Task 10);
// sus errores no afectan al guardado. Nunca registra datos en logs.
const L = require('./logic');
const { createStore } = require('./store');
const report = require('./report');
const docs = require('./documents');
const ics = require('./ics');
const { finalFen } = require('./position');

const missing = (what) => async () => { throw new Error(`${what} no está disponible en este dispositivo.`); };

function createCrmApi({ storage, now = () => new Date(), platform = {}, onChange = () => {} }) {
  const {
    exportFile = missing('Compartir archivos'), pickFile = missing('Elegir archivos'),
    htmlToPdf = missing('Generar PDF'), openUrl = missing('Abrir enlaces'),
  } = platform;
  const store = createStore({ storage, now });
  const today = () => L.todayISO(now());
  const ready = async () => store.get() || store.load();
  const changed = (data) => { Promise.resolve().then(() => onChange(data)).catch(() => {}); };

  async function state(extra) {
    const data = await ready(), t = today();
    return { ok: true, data, stats: L.stats(data, t), reminders: L.reminders(data, t), balances: L.balances(data), today: t, warning: store.warning(), ...extra };
  }
  // Como guardedHandle de Cue: cualquier excepción llega como { ok: false, error }.
  const guard = (fn) => async (...args) => {
    try { return await fn(...args); } catch (e) { return { ok: false, error: (e && e.message) || 'Error desconocido.' }; }
  };
  const pdf = async (html, fileName) => {
    const r = await htmlToPdf(html, fileName);
    return r && r.ok ? { ok: true, file: fileName } : { ok: false, error: (r && r.error) || 'No se pudo generar el PDF.' };
  };
  const share = async (name, text, mime, extra) => {
    const r = await exportFile(name, text, mime);
    return r && r.ok ? { ok: true, file: name, ...extra } : { ok: false, canceled: true };
  };

  return {
    get: guard(async () => { const s = await state(); changed(s.data); return s; }),
    save: guard(async (m) => {
      await ready();
      const r = await store.mutate(m);
      changed(r.data);
      return state({ id: r.id, created: r.created, skipped: r.skipped, count: r.count });
    }),
    position: guard(async (text) => ({ ok: true, fen: finalFen(text) })),
    openLink: guard(async (url) => {
      if (!/^https?:\/\/\S+$/i.test(String(url))) throw new Error('El enlace no es válido.');
      await openUrl(String(url));
      return { ok: true };
    }),
    backup: {
      export: guard(async () => { const { name, text } = await store.exportBackup(); return share(name, text, 'application/json'); }),
      import: guard(async () => {
        const f = await pickFile('.json,application/json');
        if (!f) return { ok: false, canceled: true };
        changed(await store.importBackup(f.text));
        return state();
      }),
      list: guard(async () => ({ ok: true, backups: await store.listBackups() })),
      restore: guard(async (name) => { changed(await store.restore(name)); return state(); }),
    },
    report: guard(async (o) => {
      const data = await ready();
      const opts = report.checkOpts(o, data);
      return pdf(report.buildHtml(data, opts), report.fileName(data, opts));
    }),
    sheet: guard(async (o) => {
      const data = await ready();
      const opts = docs.checkSheetOpts(o, data); // FEN no válida → error antes de generar
      return pdf(docs.sheetHtml(data, opts), docs.sheetFileName(opts));
    }),
    receipt: guard(async (o) => {
      const data = await ready(), id = o && o.paymentId;
      return pdf(docs.receiptHtml(data, id), docs.receiptFileName(data, id));
    }),
    ics: guard(async (o) => {
      const data = await ready();
      const opts = ics.checkOpts(o, data, today());
      const { text, count } = ics.buildIcs(data, opts);
      if (!count) throw new Error('No hay clases en ese periodo.');
      return share(ics.fileName(today()), text, 'text/calendar', { count });
    }),
  };
}

module.exports = { createCrmApi };
