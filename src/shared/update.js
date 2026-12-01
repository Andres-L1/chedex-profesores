// Comprobar actualizaciones: compara la versión instalada con la última publicada en GitHub (sin instalar nada solo).
export const RELEASE_API = 'https://api.github.com/repos/Andres-L1/chedex-profesores/releases/latest';
export const DOWNLOAD_URL = 'https://github.com/Andres-L1/chedex-profesores/releases/latest/download/Chedex-Profesores-Android.apk';

const parts = (v) => String(v).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);

// true si `latest` es una versión posterior a `current` (ambas «1.2.3», con o sin «v»).
export function isNewer(latest, current) {
  const a = parts(latest), b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

// → { latest, newer } o lanza Error con un mensaje para mostrar.
export async function checkUpdate(current, fetchFn = fetch, signal) {
  let r;
  try { r = await fetchFn(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, signal }); }
  catch { throw new Error('No hay conexión para comprobarlo. Inténtalo con internet.'); }
  if (!r.ok) throw new Error('No se pudo comprobar ahora. Inténtalo más tarde.');
  const tag = (await r.json()).tag_name;
  if (!tag) throw new Error('No se pudo leer la última versión.');
  return { latest: String(tag).replace(/^v/i, ''), newer: isNewer(tag, current) };
}
