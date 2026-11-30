// Seguimiento: informe de progreso para familias (HTML puro, se prueba con node; el PDF lo hace htmlToPdf de la plataforma).
// Portado de Cue/src/tools/seguimiento/documents.js. Todo texto del usuario pasa por esc(). La gráfica es el mismo SVG
// de la interfaz, en tema claro. esc, el CSS base y slug se copian aquí de Cue (shared/pdf y shared/util): src/shared
// no tiene esos módulos todavía. Rutas relativas: el plugin las resuelve contra la raíz de www/.
import * as S from './lichess.js';
import { chartSvg } from './renderer/chart.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugOf = (s, fallback = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || fallback;
// CSS de Cue/src/shared/pdf/index.js + @page (márgenes y pie «chedex.app · página / total») y tfoot sin repetir (docs/pdf-prueba.md).
const BASE_CSS = `
@font-face { font-family: 'DM Sans'; font-weight: 500; src: url(../../shared/fonts/dm-sans-latin-500-normal.woff2) format('woff2'); }
@font-face { font-family: 'DM Sans'; font-weight: 700; src: url(../../shared/fonts/dm-sans-latin-700-normal.woff2) format('woff2'); }
@font-face { font-family: 'DM Sans'; font-weight: 800; src: url(../../shared/fonts/dm-sans-latin-800-normal.woff2) format('woff2'); }
@page { size: A4; margin: 0.45in 0.45in 0.6in; @bottom-left { content: 'chedex.app'; font: 8px sans-serif; color: #8a8c92; } @bottom-right { content: counter(page) ' / ' counter(pages); font: 8px sans-serif; color: #8a8c92; } }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; background: #fff; color: #16171a; font: 500 10.5pt/1.45 'DM Sans', 'Segoe UI', sans-serif; }
.head { background: #0a0a0b; color: #f2f1ec; border-radius: 14px; padding: 18px 22px; display: flex; align-items: center; gap: 16px; border-bottom: 3px solid #ee7b30; }
.head img { width: 42px; height: 42px; }
.head .brand { font-weight: 800; font-size: 13pt; letter-spacing: -.01em; }
.head .brand em { font-style: normal; color: #ee7b30; }
.head h1 { margin: 2px 0 0; font-size: 18pt; font-weight: 800; letter-spacing: -.02em; }
.head .meta { margin-left: auto; text-align: right; font-size: 9pt; color: #9a9ca3; }
.head .meta b { color: #f2f1ec; font-weight: 700; }
h2 { font-size: 12pt; font-weight: 800; margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #ee7b30; break-after: avoid; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th { text-align: left; font-weight: 700; color: #6b6d73; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .06em; padding: 6px 6px; border-bottom: 1px solid #16171a; }
td { padding: 6px; border-bottom: 1px solid #e9e7e0; vertical-align: top; }
tr { break-inside: avoid; }
tfoot { display: table-row-group; }
.num { text-align: right; white-space: nowrap; }
.off { color: #8a8c92; }
.tag { display: inline-block; font-size: 8pt; font-weight: 700; padding: 1px 7px; border-radius: 999px; background: #f3efe6; color: #6b6d73; }
.tag.ok { background: #fdeee3; color: #c45a14; }
.text { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; }
.bar { height: 7px; border-radius: 999px; background: #eeebe3; overflow: hidden; display: flex; min-width: 90px; }
.bar i { display: block; height: 100%; background: #ee7b30; } .bar i.cur { background: #f6c29c; }
.tag.cur { background: #fff4e8; color: #a8641f; }
.keep { break-inside: avoid; }
`;

const CSS = BASE_CSS + `
.lead { margin: 16px 0 0; font-size: 11pt; }
.chart { margin-top: 10px; border: 1px solid #e3e1da; border-radius: 12px; padding: 12px; break-inside: avoid; }
.chart svg { display: block; width: 100%; height: auto; }
.up { color: #1f8a4c; font-weight: 700; } .down { color: #c2410c; font-weight: 700; }
.teacher { margin-top: 8px; padding: 12px 14px; border-left: 3px solid #ee7b30; background: #fbf7f1; border-radius: 0 10px 10px 0; }
.about { margin-top: 18px; padding: 10px 12px; border-radius: 10px; background: #f6f5f1; color: #4a4c52; font-size: 9pt; line-height: 1.5; break-inside: avoid; }
`;

export const RANGES = { 90: 'los últimos 3 meses', 182: 'los últimos 6 meses', 365: 'el último año', 0: 'todo el historial' };
const fmtDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const signed = (n) => (n == null ? '<span class="off">sin datos</span>' : n > 0 ? `<span class="up">+${n}</span>` : n < 0 ? `<span class="down">−${-n}</span>` : '0');
const slug = (s) => slugOf(String(s), 'alumno');
const low = (perf) => esc(S.LABEL[perf].toLowerCase());
const currentOf = (c, perf, today) => (c ? S.summary(c.history[perf], c.user.perfs[perf], 0, today).current : null);
const bar = (pct) => `<div class="bar"><i style="width:${pct}%"></i></div>`;
const STATUS = { reached: '<span class="tag ok">Alcanzado</span>', overdue: '<span class="tag">Vencido</span>', open: '<span class="tag cur">En curso</span>' };
const generalNote = (perf) => (perf === 'general' ? '<p class="off">General: media de bala, blitz, rápidas y clásicas; no incluye problemas.</p>' : '');
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthName = (ym) => `${MES[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
// Cambio del mes: un mes sin partidas no es «0», es «sin partidas».
const monthChange = (r) => (r.active || r.end == null ? signed(r.change) : '<span class="off">sin partidas</span>');
const alertText = (a) => (a.kind === 'inactive' ? `Sin jugar ${a.days} días` : `−${-a.change} en 30 días · ${esc(S.LABEL[a.perf])}`);

// Tabla de progreso mensual (solo meses desde el primero con ELO); sin datos → frase breve.
function monthlyBlock(points, perf, months, today) {
  const rows = S.monthly(points, today, months).filter((r) => r.end != null);
  const body = rows.length
    ? `<table><thead><tr><th>Mes</th><th class="num">ELO a fin de mes</th><th class="num">Cambio</th></tr></thead><tbody>${rows.map((r) =>
      `<tr><td>${esc(monthName(r.month))}${r.partial ? ' <span class="tag cur">en curso</span>' : ''}</td><td class="num">${r.end}</td><td class="num">${monthChange(r)}</td></tr>`).join('')}</tbody></table>`
    : `<p class="off">Todavía no hay partidas de ${low(perf)}.</p>`;
  return `<h2>Progreso mensual · ${esc(S.LABEL[perf])}</h2>${body}`;
}

function goalBlock(person, today) {
  const g = person.goal;
  if (!g || !S.LABEL[g.perf]) return '';
  const cur = currentOf(person.cache, g.perf, today);
  const pr = S.goalProgress(g, cur);
  return `<h2>Objetivo</h2><div class="keep"><p class="lead" style="margin-top:4px">Objetivo: llegar a <b>${g.target}</b> en ${low(g.perf)} antes del ${fmtDate(g.by)}. ${STATUS[S.goalStatus(g, cur, today)]}</p>
<p>ELO actual: <b>${cur == null ? 'sin datos' : cur}</b>${pr.reached ? '' : ` · faltan ${pr.left} puntos`} · progreso ${pr.pct} %</p>${bar(pr.pct)}</div>`;
}

// person = { name, lichess, cache: { fetchedAt, history, user } }; o = { perf, range (días, 0 = todo), note, today }
export function reportHtml(person, o) {
  const c = person && person.cache;
  if (!c) throw new Error('Este alumno no tiene datos todavía. Actualiza sus datos de Lichess antes de sacar el informe.');
  const perf = S.LABEL[o.perf] ? o.perf : 'blitz';
  const range = o.range in RANGES ? Number(o.range) : 90;
  const pts = S.inRange(c.history[perf], range, o.today);
  const sm = S.summary(c.history[perf], c.user.perfs[perf], range, o.today);
  const rows = S.PERFS.map(([k, label]) => {
    const p = c.user.perfs[k], hist = c.history[k];
    const cur = p ? `${p.rating}${p.prov ? ' <span class="tag">provisional</span>' : ''}` : '<span class="off">sin datos</span>';
    const max = hist ? Math.max(...hist.map((x) => x.rating)) : null;
    return `<tr><td>${label}</td><td class="num"><b>${cur}</b></td><td class="num">${max == null ? '—' : max}</td><td class="num">${signed(S.variation(hist, 30, o.today))}</td><td class="num">${signed(S.variation(hist, 90, o.today))}</td><td class="num">${S.inRange(hist, range, o.today).length}</td><td class="num">${p ? p.games : 0}</td></tr>`;
  }).join('');
  let best = null;
  for (const [k] of S.PERFS) {
    if (k === 'general') continue; // es una media, no una modalidad
    const v = S.variation(c.history[k], range, o.today);
    if (v > 0 && (!best || v > best.v)) best = { k, v };
  }
  const bestLine = best ? `<p>Mejor modalidad del periodo: <b>${esc(S.LABEL[best.k])}</b> (${signed(best.v)}).</p>` : '';
  const lead = sm.current == null
    ? `Todavía no hay partidas de ${esc(S.LABEL[perf].toLowerCase())} en Lichess.`
    : `ELO actual en ${esc(S.LABEL[perf].toLowerCase())}: <b>${sm.current}</b>. Cambio en ${RANGES[range]}: ${signed(sm.change)}.`;
  const title = 'Informe de progreso';
  return `<head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<header class="head"><img src="../../shared/logo.png" alt=""><div><div class="brand">che<em>dex</em></div><h1>${esc(person.name)}</h1></div>
<div class="meta"><b>${title}</b><br>${fmtDate(o.today)}<br>Lichess: ${esc(person.lichess)}</div></header>
<p class="lead">${lead}</p>
${bestLine}
${goalBlock(person, o.today)}
<h2>Evolución · ${esc(S.LABEL[perf])}, ${RANGES[range]}</h2>
<div class="chart">${chartSvg(pts, { width: 700, height: 250, theme: 'light' })}</div>
${generalNote(perf)}
<h2>Resumen por modalidad</h2>
<table><thead><tr><th>Modalidad</th><th class="num">ELO actual</th><th class="num">Máximo</th><th class="num">30 días</th><th class="num">90 días</th><th class="num">Días con partidas</th><th class="num">Partidas</th></tr></thead><tbody>${rows}</tbody></table>
${monthlyBlock(c.history[perf], perf, range === 365 || range === 0 ? 12 : 6, o.today)}
${o.note && String(o.note).trim() ? `<h2>Comentario del profesor</h2><div class="teacher"><p class="text">${esc(String(o.note).trim().slice(0, 3000))}</p></div>` : ''}
<p class="about"><b>Cómo leer este informe.</b> El ELO es una puntuación que sube y baja con cada partida; una racha mala o buena es normal.
Por eso el ELO no mide por sí solo el aprendizaje: también cuentan la comprensión, la constancia y la forma de jugar que se trabajan en clase.
«Días con partidas» cuenta los días del periodo con cambio de ELO registrado: Lichess no da el número exacto de partidas por periodo; «Partidas» es el total de la cuenta.
Datos de Lichess del ${fmtDate(c.fetchedAt.slice(0, 10))}.</p></body>`;
}

export const build = (person, o) => ({ html: reportHtml(person, o), title: 'Guardar informe de progreso', file: `chedex-informe-${slug(person.name)}-${o.today}.pdf` });

// Informe de clase (uso del profesor). people = listPeople(...); o = { perf, range, note, today }
export function classReportHtml(people, o) {
  const all = Array.isArray(people) ? people : [];
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'es');
  const withData = all.filter((p) => p && p.cache).sort(byName);
  if (!withData.length) throw new Error('Ningún alumno tiene datos todavía. Actualiza los datos de Lichess antes de sacar el informe de clase.');
  const without = all.filter((p) => p && !p.cache).sort(byName);
  const perf = S.LABEL[o.perf] && S.PERFS.some(([k]) => k === o.perf) ? o.perf : 'blitz';
  const range = o.range in RANGES ? Number(o.range) : 90;
  const currents = withData.map((p) => currentOf(p.cache, perf, o.today)).filter((v) => v != null);
  const mean = currents.length ? Math.round(currents.reduce((a, b) => a + b, 0) / currents.length) : null;
  const avg = S.average(withData.map((p) => p.cache.history), perf, o.today, range);
  const rows = withData.map((p) => {
    const hist = p.cache.history[perf], cur = currentOf(p.cache, perf, o.today), last = S.lastActivity(p.cache.history);
    const g = p.goal && S.LABEL[p.goal.perf] ? p.goal : null;
    const goal = g ? `${S.goalProgress(g, currentOf(p.cache, g.perf, o.today)).pct} % · ${g.target} ${low(g.perf)}` : '—';
    const lm = S.monthly(hist, o.today, 2)[1]; // último mes completo
    const al = S.alerts(p.cache, o.today).map(alertText).join('<br>') || '—';
    return `<tr><td>${esc(p.name)}</td><td class="num"><b>${cur == null ? '—' : cur}</b></td><td class="num">${signed(S.variation(hist, 30, o.today))}</td><td class="num">${signed(S.variation(hist, 90, o.today))}</td><td class="num">${lm.change == null ? '—' : monthChange(lm)}</td><td class="num">${last ? fmtDate(last) : '—'}</td><td>${goal}</td><td>${al}</td></tr>`;
  }).join('');
  const title = 'Informe de clase';
  return `<head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<header class="head"><img src="../../shared/logo.png" alt=""><div><div class="brand">che<em>dex</em></div><h1>${title}</h1></div>
<div class="meta"><b>${esc(S.LABEL[perf])}</b><br>${fmtDate(o.today)}</div></header>
<p class="lead">Alumnos con datos: <b>${withData.length}</b> de ${all.length}. ELO medio en ${low(perf)}: <b>${mean == null ? 'sin datos' : mean}</b>.</p>
<h2>Media de la clase · ${esc(S.LABEL[perf])}, ${RANGES[range]}</h2>
<div class="chart">${chartSvg(avg, { width: 700, height: 250, theme: 'light' })}</div>
${generalNote(perf)}
<h2>Alumnos</h2>
<table><thead><tr><th>Alumno</th><th class="num">ELO</th><th class="num">30 días</th><th class="num">90 días</th><th class="num">Último mes</th><th class="num">Última partida</th><th>Objetivo</th><th>Alertas</th></tr></thead><tbody>${rows}</tbody></table>
${without.length ? `<p class="off">Sin datos: ${without.map((p) => esc(p.name)).join(', ')}.</p>` : ''}
${o.note && String(o.note).trim() ? `<h2>Comentario</h2><div class="teacher"><p class="text">${esc(String(o.note).trim().slice(0, 3000))}</p></div>` : ''}
<p class="about"><b>Uso del profesor:</b> contiene datos de todos los alumnos; para las familias usa el informe individual.</p></body>`;
}

export const buildClass = (people, o) => ({ html: classReportHtml(people, o), title: 'Guardar informe de clase', file: `chedex-informe-clase-${o.today}.pdf` });

