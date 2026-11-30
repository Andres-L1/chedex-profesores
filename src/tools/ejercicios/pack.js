// Ejercicios: base de problemas en el almacenamiento de la app (ejercicios/puzzles.ndjson.gz.b64 + meta.json).
// El almacenamiento es de texto: el gzip se guarda en base64 (escritura atómica de storage.write). Ausente o dañada = sin base.
export const DIR = 'ejercicios';
const PACK = `${DIR}/puzzles.ndjson.gz.b64`, META = `${DIR}/meta.json`;

function toBase64(u8) {
  if (u8.toBase64) return u8.toBase64();
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(s) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
  const b = atob(s), u8 = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i);
  return u8;
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// Verifica tamaño y sha256 antes de tocar nada: si falla, la base anterior queda intacta.
// Paquete antes que meta: si se corta entre medias, meta vieja + paquete nuevo verificado sigue siendo una base válida.
export async function installPack({ storage, manifest, gz, now = () => new Date() }) {
  if (!(gz instanceof Uint8Array) || gz.length !== manifest.bytes) throw new Error('La descarga llegó incompleta; no se ha instalado. Inténtalo de nuevo.');
  if (hex(await crypto.subtle.digest('SHA-256', gz)) !== manifest.sha256) throw new Error('La descarga llegó dañada; no se ha instalado. Inténtalo de nuevo.');
  await storage.write(PACK, toBase64(gz));
  await storage.write(META, JSON.stringify({ ...manifest, installedAt: now().toISOString() }));
}

export async function readMeta(storage) {
  try {
    const m = JSON.parse(await storage.read(META));
    return m && typeof m.date === 'string' && (await storage.list(DIR)).includes(PACK.slice(DIR.length + 1)) ? m : null;
  } catch { return null; }
}

// Bytes del gzip, o null si falta o no es base64.
export async function readPack(storage) {
  try {
    const text = await storage.read(PACK);
    return text == null ? null : fromBase64(text);
  } catch { return null; }
}

// Descomprime en flujo y se queda solo con los problemas válidos que pasan keep(p): nunca tiene toda la base como objetos.
// total = problemas válidos de la base. gzip dañado o cortado → { total: 0, puzzles: [] }.
export async function parsePack(bytes, keep = () => true) {
  if (!bytes) return { total: 0, puzzles: [] };
  const puzzles = [];
  let total = 0;
  const line = (l) => {
    if (!l) return;
    try {
      const p = JSON.parse(l);
      if (typeof p.id === 'string' && typeof p.fen === 'string' && typeof p.moves === 'string' && Number.isFinite(p.rating) && Array.isArray(p.themes)) {
        total++;
        if (keep(p)) puzzles.push(p);
      }
    } catch { /* línea dañada: se omite */ }
  };
  try {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const parts = (rest + value).split('\n');
      rest = parts.pop();
      parts.forEach(line);
    }
    line(rest);
  } catch { return { total: 0, puzzles: [] }; }
  return { total, puzzles };
}

export async function removePack(storage) {
  await storage.remove(META);
  await storage.remove(PACK);
}
