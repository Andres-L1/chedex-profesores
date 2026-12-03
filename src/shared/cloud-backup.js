// Copia cifrada en la nube: junta las copias de CRM, Torneos y Seguimiento, las cifra en el móvil (cloud-crypto.js) y
// las sube a chedex.app (/api/backup, contrato en CHEDEX/server/backup-api.js). El servidor no puede leerlas.
// La contraseña no se guarda nunca. El código de copia se guarda en cloud/codigo.txt, fuera de las carpetas de las
// herramientas, y nunca entra en el paquete. Nunca registra datos en logs. Errores en español.
import crmStoreMod from '../tools/crm/store.js';
import crmLogic from '../tools/crm/logic.js';
import torneosStoreMod from '../tools/torneos/store.js';
import torneosLogic from '../tools/torneos/logic.js';
import { createStore as createSeguimientoStore, parseBackup as parseSeguimiento } from '../tools/seguimiento/store.js';
import { seal, open } from './cloud-crypto.js';

export const BASE = 'https://chedex.app';
export const TOKEN_FILE = 'cloud/codigo.txt';
export const MIN_PASSWORD = 6;
const MAX_SIZE = 10485760;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const PARTS = [['crm', 'CRM'], ['torneos', 'Torneos'], ['seguimiento', 'Seguimiento']];

export const DEVICE = { android: 'móvil', pc: 'PC' };
export const describeBackup = (m) => `${new Date(m.createdAt).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })} (${DEVICE[m.device] || m.device})`;

const fail = (message, code) => Object.assign(new Error(message), code ? { code } : {});

// storage: src/platform/storage.js. fetch y now se inyectan en las pruebas; iter solo para que las pruebas vayan rápidas.
export function createCloudBackup({ storage, fetch = (...a) => globalThis.fetch(...a), now = () => new Date(), app = '0', iter } = {}) {
  const stores = () => ({
    crm: crmStoreMod.createStore({ storage, now }),
    torneos: torneosStoreMod.createStore({ storage, now }),
    seguimiento: createSeguimientoStore({ storage, now }),
  });

  // ---------- Código de copia ----------
  const getToken = async () => ((await storage.read(TOKEN_FILE)) || '').trim();
  async function setToken(raw) {
    const t = String(raw == null ? '' : raw).trim();
    if (!TOKEN_RE.test(t)) throw fail('El código no es válido: debe tener 43 caracteres. Cópialo entero desde chedex.app/copia.');
    await storage.write(TOKEN_FILE, t);
  }

  // ---------- HTTP ----------
  async function call(method, path, body) {
    const token = await getToken();
    if (!token) throw fail('Primero pega tu código de copia de chedex.app/copia.', 'NO_TOKEN');
    let res;
    try {
      res = await fetch(BASE + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { throw fail('No se pudo conectar con chedex.app. Comprueba la conexión.', 'NETWORK'); }
    if (res.status === 404 && method === 'GET') return null;
    let data = null;
    try { data = await res.json(); } catch { /* cuerpo vacío o no JSON */ }
    if (res.status === 401) throw fail('El código de copia no es válido o se ha retirado. Consigue uno nuevo en chedex.app/copia.', 'BAD_TOKEN');
    if (!res.ok) throw fail((data && typeof data.error === 'string' && data.error) || `chedex.app respondió con un error (${res.status}).`, 'HTTP');
    return data;
  }
  const info = () => call('GET', '/api/backup'); // { createdAt, size, device, app } o null
  const download = () => call('GET', '/api/backup/data'); // { envelope, createdAt, device, app } o null
  const removeRemote = () => call('DELETE', '/api/backup');
  // { username } o null. Sin código, servidor antiguo (404/sin CORS) o sin red: null, para que el Perfil siga.
  const account = () => call('GET', '/api/backup/account')
    .then((d) => (d && typeof d.username === 'string' && d.username ? { username: d.username } : null), () => null);

  // ---------- Emparejamiento (generar el código desde el Perfil; contrato en CHEDEX/server/backup-api.js) ----------
  // Sin código ni cookies. El secret solo vive en memoria de quien llama; nunca se guarda ni se registra.
  async function post(path, body) {
    try {
      return await fetch(BASE + path, { method: 'POST', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    } catch { return null; }
  }
  const errorOf = async (res) => {
    let data = null;
    try { data = await res.json(); } catch { /* sin JSON */ }
    return (data && typeof data.error === 'string' && data.error) || `chedex.app respondió con un error (${res.status}).`;
  };
  // { pair, secret, check, url, expiresIn }. Solo se abre una url de chedex.app/copia con el mismo pair.
  async function startPairing() {
    const res = await post('/api/backup/pair');
    if (!res) throw fail('No se pudo conectar con chedex.app. Comprueba la conexión.', 'NETWORK');
    if (!res.ok) throw fail(await errorOf(res), res.status === 429 ? 'RATE' : 'HTTP');
    let d = null;
    try { d = await res.json(); } catch { /* abajo */ }
    if (!d || !TOKEN_RE.test(d.pair) || !TOKEN_RE.test(d.secret) || !/^[A-Z2-9]{4}$/.test(d.check)
      || d.url !== `${BASE}/copia?pair=${d.pair}`) throw fail('chedex.app devolvió una respuesta no válida. Vuelve a intentarlo.', 'HTTP');
    return { pair: d.pair, secret: d.secret, check: d.check, url: d.url, expiresIn: Number(d.expiresIn) || 600 };
  }
  // { status: 'pending' | 'done' | 'expired' | 'error', token?, message? }. Nunca lanza.
  async function claimPairing(pair, secret) {
    const res = await post('/api/backup/pair/claim', { pair, secret });
    if (!res) return { status: 'error', message: 'No se pudo conectar con chedex.app. Comprueba la conexión.' };
    if (res.status === 202) return { status: 'pending' };
    // 404: inexistente, ya recogido o borrado al caducar; para el usuario es lo mismo que 410.
    if (res.status === 404 || res.status === 410) return { status: 'expired' };
    if (!res.ok) return { status: 'error', message: await errorOf(res) };
    let d = null;
    try { d = await res.json(); } catch { /* abajo */ }
    return d && TOKEN_RE.test(d.token) ? { status: 'done', token: d.token } : { status: 'error', message: 'chedex.app devolvió un código no válido. Vuelve a intentarlo.' };
  }

  // ---------- Paquete ----------
  // Lee y valida cada archivo de herramienta sin mover nada: exportBackup apartaría un archivo dañado y subiría vacío.
  async function checkLocal() {
    const today = crmLogic.todayISO(now());
    const parse = { crm: (t) => crmLogic.parseBackup(t, today), torneos: (t) => torneosLogic.parseBackup(t, today), seguimiento: parseSeguimiento };
    for (const [id, label] of PARTS) {
      const txt = await storage.read(`${id}/${id}.json`);
      if (txt === null) continue; // sin archivo: herramienta vacía
      try { parse[id](txt); } catch {
        throw fail(`Los datos de ${label} de este móvil están dañados. Abre ${label} para revisarlos antes de subir; no se ha subido nada.`, 'LOCAL_DAMAGED');
      }
    }
  }

  async function collect() {
    await checkLocal();
    const s = stores();
    const tools = {};
    for (const [id] of PARTS) tools[id] = (await s[id].exportBackup()).text;
    return JSON.stringify({ v: 1, createdAt: now().toISOString(), device: 'android', app, tools });
  }

  // Todo o nada: valida las tres partes sin escribir; si alguna falla no se aplica ninguna.
  async function apply(plain) {
    let pkg;
    try { pkg = JSON.parse(plain); } catch { pkg = null; }
    const tools = pkg && pkg.v === 1 && pkg.tools && typeof pkg.tools === 'object' ? pkg.tools : null;
    if (!tools) throw fail('La copia no tiene un formato válido. No se ha cambiado nada.', 'BAD_PACKAGE');
    const today = crmLogic.todayISO(now());
    const parse = { crm: (t) => crmLogic.parseBackup(t, today), torneos: (t) => torneosLogic.parseBackup(t, today), seguimiento: parseSeguimiento };
    for (const [id, label] of PARTS) {
      try {
        if (typeof tools[id] !== 'string') throw new Error('falta en la copia');
        parse[id](tools[id]);
      } catch (e) { throw fail(`La parte de ${label} no es válida (${e.message}). No se ha cambiado nada.`, 'BAD_PART'); }
    }
    // Cada importación guarda antes su copia local previa. Si una falla, se reimportan las ya aplicadas.
    const s = stores();
    const prev = {};
    for (const [id] of PARTS) prev[id] = (await s[id].exportBackup()).text;
    const done = [];
    for (const [id, label] of PARTS) {
      try { await s[id].importBackup(tools[id]); done.push(id); } catch (e) {
        let back = true;
        for (const j of done) try { await s[j].importBackup(prev[j]); } catch { back = false; }
        throw fail(`No se pudo restaurar ${label}: ${e.message} ` + (back
          ? 'Las herramientas se han vuelto a dejar como estaban.'
          : 'No se pudieron dejar todas como estaban; recupéralas desde sus copias automáticas (previa-…).'), 'APPLY_FAILED');
      }
    }
  }

  // ---------- Acciones de la interfaz ----------
  // repeat: segunda escritura de la contraseña, obligatoria si aún no hay copia en la nube.
  // replace: el usuario ya confirmó sustituir una copia que esta contraseña no abre.
  async function upload(password, { repeat, replace = false } = {}) {
    if (String(password || '').length < MIN_PASSWORD) throw fail(`La contraseña de copia debe tener al menos ${MIN_PASSWORD} caracteres.`);
    await checkLocal(); // antes de cualquier petición
    const current = await download();
    if (!current && repeat !== password) throw fail('Las dos contraseñas no coinciden.', 'MISMATCH');
    // Sustituir la copia de la nube siempre se confirma (p. ej. un móvil vacío que pulsa Subir en vez de Descargar).
    if (current && !replace) {
      try { await open(current.envelope, password); } catch {
        throw fail('Esta contraseña no abre tu copia actual. ¿Sustituirla de todos modos?', 'OTHER_PASSWORD');
      }
      throw fail(`Esto sustituirá la copia de la nube del ${describeBackup(current)}. ¿Continuar?`, 'REPLACE');
    }
    const envelope = await seal(await collect(), password, iter ? { iter } : undefined);
    if (new TextEncoder().encode(envelope).length > MAX_SIZE) throw fail('La copia supera los 10 MB y no se puede subir.');
    return call('PUT', '/api/backup', { envelope, device: 'android', app });
  }

  // remote: lo que devolvió download(), ya confirmado por el usuario.
  async function restore(remote, password) {
    let plain;
    try { plain = await open(remote.envelope, password); } catch (e) {
      throw e.code === 'WRONG_PASSWORD' ? fail('Contraseña incorrecta.', 'WRONG_PASSWORD') : fail('La copia de la nube está dañada. No se ha cambiado nada.', 'BAD_ENVELOPE');
    }
    await apply(plain);
  }

  return { getToken, setToken, account, startPairing, claimPairing, info, download, removeRemote, collect, apply, upload, restore };
}
