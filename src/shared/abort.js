// AbortSignal.timeout (Chrome 103) y AbortSignal.any (Chrome 116) no existen en WebViews antiguos de Android: sin ellos
// la petición fallaba antes de salir y la app decía «sin conexión». Estas versiones funcionan en cualquier WebView.
export function timeoutSignal(ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  if (typeof t === "object") t.unref?.(); // en node (pruebas) el temporizador no mantiene vivo el proceso
  return c.signal;
}
export function anySignal(signals) {
  const c = new AbortController();
  for (const s of signals) {
    if (s.aborted) { c.abort(); break; }
    s.addEventListener('abort', () => c.abort(), { once: true });
  }
  return c.signal;
}
