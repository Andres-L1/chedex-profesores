// Ejercicios: window.ejercicios sobre el almacenamiento de la app, con el contrato de Cue/src/tools/ejercicios/preload.js
// (state, download, cancel, remove, clearHistory, students, preview, pdf, onChange) y la lógica de su index.js.
// Todo devuelve { ok: true, ... } o { ok: false, error, code? }. La red va por fetch (CapacitorHttp en el móvil: sin CORS).
import * as L from './logic.js';
import * as P from './pack.js';
import * as H from './history.js';
import * as docs from './documents.js';
import { readCrmStudents } from '../../shared/crm-students.js';
import { htmlToPdf as platformPdf } from '../../platform/pdf.js';
import { anySignal, timeoutSignal } from '../../shared/abort.js';

export const BASE = 'https://github.com/Andres-L1/chedex-puzzles/releases/latest/download/';
const HEADERS = { 'User-Agent': 'chedex.app (Profesores)' };
const cancelled = () => Object.assign(new Error('Descarga cancelada.'), { code: 'cancelada' });

export function createEjerciciosApi({ storage, fetch = globalThis.fetch, now = () => new Date(), htmlToPdf = platformPdf }) {
  const S = { remote: null, remoteError: '', downloading: null }; // downloading: { ctrl, got, total }
  let info = null; // { meta, used } leído del almacenamiento; se relee tras cada cambio
  let gz = null; // bytes del gzip instalado (≈10 MB) para no releerlos del almacenamiento en cada vista previa
  let sheet = null; // última vista previa: { opts, items } — el PDF es exactamente lo que se vio
  const listeners = [];

  const refresh = async () => { info = { meta: await P.readMeta(storage), used: (await H.load(storage)).length }; };
  async function state() {
    if (!info) await refresh();
    // Sin comprobación al abrir: solo se conecta si el usuario lo pide (Buscar actualizaciones o Descargar base).
    const { meta, used } = info, d = S.downloading;
    return {
      ok: true,
      status: d ? 'downloading' : meta ? 'installed' : 'none',
      meta, remote: S.remote, remoteError: S.remoteError,
      update: Boolean(meta && S.remote && S.remote.date > meta.date),
      progress: d ? { got: d.got, total: d.total } : null,
      used,
      themes: L.THEMES_ES, levels: L.LEVELS, counts: L.COUNTS,
    };
  }
  const push = () => state().then((s) => listeners.forEach((cb) => cb(s)), () => {});

  async function get(url, signal) {
    let res;
    try { res = await fetch(url, { headers: HEADERS, signal }); } catch {
      if (S.downloading && S.downloading.ctrl.signal.aborted) throw cancelled();
      throw new Error('No se pudo conectar para descargar la base. Comprueba la conexión e inténtalo de nuevo.');
    }
    if (res.status === 404) throw new Error('La base de problemas todavía no está publicada. Inténtalo más tarde.');
    if (!res.ok) throw new Error(`El servidor de descargas respondió con un error (${res.status}). Inténtalo más tarde.`);
    return res;
  }
  async function fetchManifest(signal) {
    const res = await get(BASE + 'manifest-v1.json', anySignal([signal, timeoutSignal(15000)]));
    let json;
    try { json = await res.json(); } catch { throw new Error('El manifiesto de la base de problemas no es válido.'); }
    return L.parseManifest(json);
  }

  // Un fallo de red se ignora; un formato desconocido se avisa.
  async function check() {
    try { S.remote = await fetchManifest(new AbortController().signal); S.remoteError = ''; } catch (e) { if (e.code === 'formato') { S.remote = null; S.remoteError = e.message; } }
    push();
    return { ok: true };
  }

  async function download() {
    if (S.downloading) throw new Error('Ya hay una descarga en curso.');
    const ctrl = new AbortController();
    S.downloading = { ctrl, got: 0, total: 0 };
    push();
    try {
      const manifest = await fetchManifest(ctrl.signal);
      S.remote = manifest; S.remoteError = '';
      S.downloading.total = manifest.bytes;
      const res = await get(BASE + 'puzzles-v1.ndjson.gz', anySignal([ctrl.signal, timeoutSignal(30 * 60e3)]));
      const buf = new Uint8Array(manifest.bytes); // un solo búfer del tamaño anunciado: sin copias de trozos
      let last = 0;
      try {
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (S.downloading.got + value.length > manifest.bytes) throw new Error('La descarga llegó dañada; no se ha instalado. Inténtalo de nuevo.');
          buf.set(value, S.downloading.got);
          S.downloading.got += value.length;
          if (Date.now() - last > 150) { last = Date.now(); push(); }
        }
      } catch (e) {
        if (ctrl.signal.aborted) throw cancelled();
        throw e.message.startsWith('La descarga') ? e : new Error('Se cortó la conexión durante la descarga. La base anterior sigue intacta.');
      }
      if (ctrl.signal.aborted) throw cancelled();
      await P.installPack({ storage, manifest, gz: buf.subarray(0, S.downloading.got), now });
      gz = null; sheet = null;
      return { ok: true };
    } finally {
      S.downloading = null;
      await refresh();
      push();
    }
  }

  function options(o) {
    const v = o && typeof o === 'object' ? o : {};
    const known = new Set(L.THEMES_ES.map((t) => t.id));
    const themes = Array.isArray(v.themes) ? v.themes.filter((t) => known.has(t)) : [];
    const minRating = Number(v.minRating), maxRating = Number(v.maxRating), count = Number(v.count);
    if (!Number.isInteger(minRating) || !Number.isInteger(maxRating) || minRating < 0 || maxRating > 4000 || minRating > maxRating) throw new Error('El rango de ELO no es válido: el mínimo debe ser menor que el máximo (0–4000).');
    if (!L.COUNTS.includes(count)) throw new Error('Elige cuántos ejercicios quieres en la ficha.');
    const text = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
    return { themes, minRating, maxRating, count, title: text(v.title, 80) || 'Ficha de ejercicios', student: text(v.student, 80), solutions: v.solutions !== false, noRepeat: v.noRepeat !== false };
  }

  async function preview(o) {
    const opts = options(o);
    if (!(await P.readMeta(storage))) throw new Error('Primero descarga la base de problemas.');
    if (!gz) gz = await P.readPack(storage);
    // Solo se guardan en memoria los problemas de este nivel y temas; selectPuzzles vuelve a filtrar igual.
    const want = new Set(opts.themes);
    const { total, puzzles } = await P.parsePack(gz, (p) => p.rating >= opts.minRating && p.rating <= opts.maxRating && (!want.size || p.themes.some((t) => want.has(t))));
    if (!total) { gz = null; throw new Error('La base de problemas está dañada. Quítala y vuelve a descargarla.'); }
    const exclude = new Set(opts.noRepeat ? await H.load(storage) : []);
    const r = L.selectPuzzles(puzzles, { ...opts, exclude });
    const items = [];
    for (const p of r.picked) { try { items.push({ ...p, ...L.toDiagram(p) }); } catch { /* problema inválido en la base: se omite */ } }
    if (!items.length) throw new Error(r.available === 0 && exclude.size && puzzles.length ? 'Ya has usado todos los problemas con estos filtros. Reinicia el historial o elige otros temas o nivel.' : 'No hay problemas con estos filtros. Prueba con más temas o con otro nivel.');
    sheet = { opts, items };
    return {
      ok: true, shortage: opts.count - items.length, available: r.available,
      items: items.map((p, i) => ({ n: i + 1, id: p.id, img: docs.boardDataUrl(p.fen), prompt: docs.prompt(p), rating: p.rating, solution: L.solutionText(p.fen, p.solution) })),
    };
  }

  // Sin diálogo de guardar en Android: el plugin genera el PDF y abre «Compartir». { open } de Cue no aplica.
  async function pdf() {
    if (!sheet) throw new Error('Genera primero la vista previa.');
    const { opts, items } = sheet;
    const date = now().toISOString().slice(0, 10);
    const file = `chedex-${docs.slug(opts.title)}${opts.student ? '-' + docs.slug(opts.student) : ''}-${date}.pdf`;
    const r = await htmlToPdf(docs.sheetHtml({ ...opts, date, items }), file);
    if (!r.ok) return r;
    sheet = null;
    await H.add(storage, items.map((p) => p.id)); // usados: no se repetirán si se marca «no repetir»
    await refresh();
    return { ...(await state()), file };
  }

  async function remove() {
    if (S.downloading) throw new Error('Espera a que termine la descarga.');
    await P.removePack(storage); gz = null; sheet = null;
    await refresh();
    return state();
  }
  async function clearHistory() { await H.clear(storage); await refresh(); return state(); }
  // Solo nombres de los alumnos activos del CRM (solo lectura); sin CRM → lista vacía.
  async function students() {
    try { return { ok: true, students: (await readCrmStudents(storage)).map((s) => s.name) }; } catch { return { ok: true, students: [] }; }
  }

  const guard = (fn) => async (...args) => {
    try { return await fn(...args); } catch (e) { return e.code ? { ok: false, error: e.message, code: e.code } : { ok: false, error: e.message }; }
  };
  return {
    state: guard(state), download: guard(download), check: guard(check),
    cancel: guard(async () => { if (S.downloading) S.downloading.ctrl.abort(); return { ok: true }; }),
    remove: guard(remove), clearHistory: guard(clearHistory), students: guard(students),
    preview: guard(preview), pdf: guard(pdf),
    onChange: (cb) => { listeners.push(cb); },
  };
}
