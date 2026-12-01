// Ejercicios: tablero en SVG y HTML de la ficha (A4). Copiado de Cue/src/tools/ejercicios/documents.js; el PDF lo hace
// htmlToPdf (src/platform/pdf.js). esc() y los estilos base son los de Cue/src/shared/pdf/index.js. Todo texto del usuario pasa por esc().
import * as L from './logic.js';
import { SYMBOLS } from './pieces.js';
import { esc, CSS as BASE_CSS, slug as baseSlug } from '../../shared/pdf-base.js';

const LIGHT = '#f1e9dc', DARK = '#c99b74', SQ = 45;
export { esc };
export const slug = (s) => baseSlug(String(s), 'ficha');

// Tablero con el bando que mueve abajo (el turno lo dice la FEN), con coordenadas.
export function boardSvg(fen) {
  const [placement, turn] = fen.split(' ');
  const flip = turn === 'b';
  const used = new Set();
  let squares = '', pieces = '', coords = '';
  placement.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const id = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
      used.add(id);
      const x = (flip ? 7 - f : f) * SQ, y = (flip ? 7 - r : r) * SQ;
      pieces += `<use href="#${id}" x="${x}" y="${y}" width="${SQ}" height="${SQ}"/>`;
      f++;
    }
  });
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) squares += `<rect x="${f * SQ}" y="${r * SQ}" width="${SQ}" height="${SQ}" fill="${(r + f) % 2 ? DARK : LIGHT}"/>`;
  for (let i = 0; i < 8; i++) {
    const file = 'abcdefgh'[flip ? 7 - i : i], rank = flip ? i + 1 : 8 - i;
    coords += `<text x="${i * SQ + SQ - 3}" y="${8 * SQ - 3}" text-anchor="end" fill="${i % 2 ? DARK : LIGHT}">${file}</text>`;
    coords += `<text x="3" y="${i * SQ + 10}" fill="${i % 2 ? LIGHT : DARK}">${rank}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${8 * SQ} ${8 * SQ}"><defs>${[...used].map((id) => SYMBOLS[id]).join('')}</defs>` +
    `${squares}<g font-family="DM Sans, Segoe UI, sans-serif" font-size="9" font-weight="700">${coords}</g>${pieces}</svg>`;
}
export const boardDataUrl = (fen) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(boardSvg(fen));

// «Juegan blancas · mate en 2»
export function prompt(p) {
  const who = p.turn === 'w' ? 'Juegan blancas' : 'Juegan negras';
  const mate = p.themes && p.themes.find((t) => /^mateIn\d$/.test(t));
  return mate ? `${who} · mate en ${mate.slice(6)}` : who;
}
const fmtDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

// El plugin PdfPrint resuelve las rutas contra https://localhost/ (raíz de www/; «../..» no sube de ahí): ../../shared = /shared.
const CSS = BASE_CSS + `
.sub { margin: 10px 2px 0; display: flex; gap: 18px; color: #6b6d73; font-size: 9pt; }
.sub b { color: #161616; }
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6mm 6mm; margin-top: 6mm; }
.page + .page { break-before: page; }
.pz { break-inside: avoid; }
.pz .lbl { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; font-size: 9pt; font-weight: 700; }
.pz .n { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 6px; background: #ee7b30; color: #fff; font-size: 8.5pt; font-weight: 800; }
.pz .elo { margin-left: auto; color: #9d9d9d; font-size: 7.5pt; font-weight: 500; }
.pz img, .pz .bd { display: block; width: 100%; aspect-ratio: 1; border-radius: 4px; border: 1px solid #d8d2c6; }
.pz .ans { margin-top: 6px; height: 12px; border-bottom: 1px solid #c9c4b8; }
.sol { break-before: page; }
.sol td:first-child { width: 34px; font-weight: 800; color: #c45a14; }
.sol td:nth-child(2) { width: 120px; color: #6b6d73; }
`;

export function sheetHtml({ title, student, date, items, solutions }) {
  const pages = [];
  for (let i = 0; i < items.length; i += 9) pages.push(items.slice(i, i + 9));
  const cell = (p, i) => `<div class="pz"><div class="lbl"><span class="n">${i + 1}</span><span>${esc(prompt(p))}</span><span class="elo">${esc(p.rating)}</span></div>` +
    // SVG en línea (no <img>): el WebView lo imprime como vector; un <img> SVG sale rasterizado y borroso.
    // Los ids de símbolos/degradados se repiten entre tableros, pero su contenido es idéntico.
    `${boardSvg(p.fen).replace('<svg ', '<svg class="bd" ')}<div class="ans"></div></div>`;
  const body = pages.map((pg, k) => `<section class="page"><div class="grid">${pg.map((p, j) => cell(p, k * 9 + j)).join('')}</div></section>`).join('');
  const sol = solutions ? `<section class="sol"><h2>Soluciones</h2><table><thead><tr><th>Nº</th><th>Turno</th><th>Solución</th></tr></thead><tbody>` +
    items.map((p, i) => `<tr><td>${i + 1}</td><td>${p.turn === 'w' ? 'Blancas' : 'Negras'}</td><td>${esc(L.solutionText(p.fen, p.solution))}</td></tr>`).join('') +
    '</tbody></table></section>' : '';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<header class="head"><img src="../../shared/logo.png" alt=""><div><div class="brand">che<em>dex</em></div><h1>${esc(title)}</h1></div>
<div class="meta"><b>${fmtDate(date)}</b><br>${items.length} ejercicios</div></header>
<p class="sub"><span>Nombre: <b>${student ? esc(student) : '____________________________'}</b></span><span>Escribe la mejor jugada debajo de cada tablero.</span></p>
${body}${sol}</body></html>`;
}
