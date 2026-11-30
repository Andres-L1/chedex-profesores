// Prueba manual de PDF (docs/pdf-prueba.md): manda al plugin PdfPrint de la app en marcha (APK de depuración,
// emulador o dispositivo por adb) el documento de prueba de Cue con una tabla de 60 filas y mide el tiempo.
// Uso: node scripts/pdf-prueba.mjs   (requiere adb en PATH y la app abierta)
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// CSS de Cue/src/shared/pdf/index.js (commit en docs/origen-cue.md) + márgenes y pie de página con @page.
const CSS = `
@font-face { font-family: 'DM Sans'; font-weight: 500; src: url(../../shared/fonts/dm-sans-latin-500-normal.woff2) format('woff2'); }
@font-face { font-family: 'DM Sans'; font-weight: 700; src: url(../../shared/fonts/dm-sans-latin-700-normal.woff2) format('woff2'); }
@font-face { font-family: 'DM Sans'; font-weight: 800; src: url(../../shared/fonts/dm-sans-latin-800-normal.woff2) format('woff2'); }
@page { size: A4; margin: 0.45in 0.45in 0.6in; @bottom-left { content: 'chedex.app'; font: 8px sans-serif; color: #8a8c92; } @bottom-right { content: counter(page) ' / ' counter(pages); font: 8px sans-serif; color: #8a8c92; } }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; background: #fff; color: #16171a; font: 500 10.5pt/1.45 'DM Sans', 'Segoe UI', sans-serif; }
.head { background: #0a0a0b; color: #f2f1ec; border-radius: 14px; padding: 18px 22px; display: flex; align-items: center; gap: 16px; border-bottom: 3px solid #ee7b30; }
.head .brand { font-weight: 800; font-size: 13pt; letter-spacing: -.01em; }
.head .brand em { font-style: normal; color: #ee7b30; }
.head h1 { margin: 2px 0 0; font-size: 18pt; font-weight: 800; letter-spacing: -.02em; }
.head .meta { margin-left: auto; text-align: right; font-size: 9pt; color: #9a9ca3; }
.head .meta b { color: #f2f1ec; font-weight: 700; }
h2 { font-size: 12pt; font-weight: 800; margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #ee7b30; break-after: avoid; }
.cards { display: flex; gap: 10px; margin-top: 14px; }
.card { flex: 1; border: 1px solid #e3e1da; border-radius: 10px; padding: 10px 12px; }
.card small { display: block; color: #6b6d73; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .08em; }
.card b { font-size: 15pt; font-weight: 800; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th { text-align: left; font-weight: 700; color: #6b6d73; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .06em; padding: 6px 6px; border-bottom: 1px solid #16171a; }
td { padding: 6px; border-bottom: 1px solid #e9e7e0; vertical-align: top; }
tr { break-inside: avoid; }
.num { text-align: right; white-space: nowrap; }
tfoot td { font-weight: 800; border-top: 1px solid #16171a; border-bottom: 0; }
.neg { color: #e11d2e; font-weight: 700; }
.tag { display: inline-block; font-size: 8pt; font-weight: 700; padding: 1px 7px; border-radius: 999px; background: #f3efe6; color: #6b6d73; }
.tag.ok { background: #fdeee3; color: #c45a14; }
`;

export function buildDoc(rows = 60) {
  const trs = Array.from({ length: rows }, (_, i) => {
    const n = i + 1;
    // Cada 7.ª fila lleva dos líneas de notas para que haya filas altas cerca de los cortes de página.
    const note = n % 7 === 0 ? 'Clase recuperada.<br>Pendiente de pago del mes anterior' : 'Clase semanal';
    const amt = n % 5 === 0 ? `<span class="neg">-${n}.00 €</span>` : `${(20 + n).toFixed(2)} €`;
    return `<tr><td>${n}</td><td>Alumno de prueba ${n}</td><td>${note}</td><td><span class="tag${n % 2 ? ' ok' : ''}">${n % 2 ? 'Pagado' : 'Pendiente'}</span></td><td class="num">${amt}</td></tr>`;
  }).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div class="head"><div><div class="brand">Che<em>dex</em></div><h1>Informe de prueba</h1></div><div class="meta">Periodo<br><b>Noviembre 2026</b></div></div>
<div class="cards"><div class="card"><small>Alumnos</small><b>${rows}</b></div><div class="card"><small>Clases</small><b>${rows * 4}</b></div><div class="card"><small>Cobrado</small><b>1 234,00 €</b></div></div>
<h2>Clases del mes</h2>
<table><thead><tr><th>#</th><th>Alumno</th><th>Notas</th><th>Estado</th><th class="num">Importe</th></tr></thead><tbody>${trs}</tbody>
<tfoot><tr><td colspan="4">Total</td><td class="num">1 234,00 €</td></tr></tfoot></table></body></html>`;
}

async function main() {
  const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' });
  const pid = adb('shell', 'pidof', 'app.chedex.profesores').trim();
  if (!pid) throw new Error('La app no está abierta.');
  adb('forward', 'tcp:9229', `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch('http://127.0.0.1:9229/json')).json();
  const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const expr = `(async () => { const t = performance.now();
    try { await Capacitor.Plugins.PdfPrint.htmlToPdf({ html: ${JSON.stringify(buildDoc())}, fileName: 'prueba-60-filas.pdf' }); return { ok: true, ms: Math.round(performance.now() - t) }; }
    catch (e) { return { ok: false, error: e.message, ms: Math.round(performance.now() - t) }; } })()`;
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
  const msg = await new Promise((r) => { ws.onmessage = (m) => r(JSON.parse(m.data)); });
  ws.close();
  console.log(JSON.stringify(msg.result.result.value ?? msg));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
