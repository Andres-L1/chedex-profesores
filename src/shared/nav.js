// Chedex Profesores · navegación móvil: barra inferior (máx. 4 secciones) + hamburguesa con el resto,
// y botón «atrás» de Android: cierra panel/desplegable/diálogo → sale de la vista interna (onBack) → vuelve al shell → solo
// entonces cierra la app.
import { App } from '@capacitor/app';

// Las herramientas viven en www/tools/<id>/index.html y el shell en www/shell/index.html.
export const SHELL_URL = '../../shell/index.html';
const goShell = () => location.replace(SHELL_URL);

const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON_MENU = svg('<path d="M4 7h16M4 12h16M4 17h16"/>');
const ICON_TOOLS = svg('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5" stroke="#ee7b30"/>');

function el(doc, tag, cls, text) {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function setPanel(doc, open) {
  const panel = doc.getElementById('mnavPanel');
  if (!panel) return;
  panel.hidden = !open;
  doc.getElementById('mnavScrim').hidden = !open;
  const more = doc.getElementById('mnavMore');
  more.setAttribute('aria-expanded', String(open));
  if (open) panel.querySelector('button')?.focus();
  else more.focus();
}

// Una pulsación de «atrás». Devuelve lo que hizo: 'panel' | 'popup' | 'dialog' | 'view' | 'shell' | 'exit'.
// onBack(): la herramienta cierra su vista interna (p. ej. la ficha de alumno → lista) y devuelve true; false si no había.
export function handleBack(doc, { goShell, exit, onBack }) {
  const panel = doc.getElementById('mnavPanel');
  if (panel && !panel.hidden) { setPanel(doc, false); return 'panel'; }
  // select.js y picker.js cierran su popup al perder el foco el botón (va antes que el diálogo que lo contiene).
  if (doc.querySelector('.cs-list:not([hidden]), .cp-pop:not([hidden])')) { doc.activeElement?.blur(); return 'popup'; }
  const dialogs = doc.querySelectorAll('dialog[open]');
  if (dialogs.length) { dialogs[dialogs.length - 1].close(); return 'dialog'; }
  if (onBack?.()) return 'view';
  if (goShell) { goShell(); return 'shell'; }
  exit();
  return 'exit';
}

const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]), textarea, [contenteditable="true"]';

// Llamar una vez por página. Sin goShell (el shell), «atrás» con todo cerrado cierra la app.
export function setupApp(goShellFn, onBack) {
  App.addListener('backButton', () => handleBack(document, { goShell: goShellFn, exit: () => App.exitApp(), onBack }));
  // El WebView ya se encoge con el teclado (SystemBars de Capacitor); esto centra el campo si quedó debajo.
  document.addEventListener('focusin', (e) => {
    if (e.target.matches?.(TEXT_FIELD)) setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
  });
}

// mountNav({ title, tabs: [{ id, label, icon }], menu: [{ id, label, icon, onClick }], onSelect(id), onBack() }) → { select(id), setBadge(id, n) }
// icon: SVG propio de la herramienta (nunca datos del usuario). Añade siempre «Todas las herramientas» al final del menú.
export function mountNav({ title, tabs, menu = [], onSelect, onBack }, doc = document) {
  if (tabs.length > 4) throw new Error('mountNav: la barra inferior admite como máximo 4 secciones');
  const bar = el(doc, 'nav', 'mnav');
  bar.setAttribute('aria-label', 'Secciones');
  const tabBtns = new Map();
  for (const t of tabs) {
    const b = el(doc, 'button', 'mnav-tab');
    b.type = 'button';
    b.dataset.id = t.id;
    const ico = el(doc, 'span', 'mnav-ico');
    ico.innerHTML = t.icon || '';
    const badge = el(doc, 'b', 'mnav-badge');
    badge.hidden = true;
    ico.append(badge);
    b.append(ico, el(doc, 'span', 'mnav-label', t.label));
    b.addEventListener('click', () => { select(t.id); onSelect?.(t.id); });
    bar.append(b);
    tabBtns.set(t.id, b);
  }
  const more = el(doc, 'button', 'mnav-tab mnav-more');
  more.type = 'button';
  more.id = 'mnavMore';
  more.setAttribute('aria-expanded', 'false');
  more.setAttribute('aria-controls', 'mnavPanel');
  const moreIco = el(doc, 'span', 'mnav-ico');
  moreIco.innerHTML = ICON_MENU;
  more.append(moreIco, el(doc, 'span', 'mnav-label', 'Menú'));
  more.addEventListener('click', () => setPanel(doc, more.getAttribute('aria-expanded') !== 'true'));
  bar.append(more);

  const scrim = el(doc, 'div', 'mnav-scrim');
  scrim.id = 'mnavScrim';
  scrim.hidden = true;
  scrim.addEventListener('click', () => setPanel(doc, false));

  const panel = el(doc, 'aside', 'mnav-panel');
  panel.id = 'mnavPanel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Menú de ' + title);
  const head = el(doc, 'header', 'brand');
  const logo = el(doc, 'img', 'logo');
  logo.src = '../../shared/logo.png';
  logo.alt = '';
  const word = el(doc, 'span', 'wordmark', 'che');
  word.append(el(doc, 'em', null, 'dex'));
  head.append(logo, word, el(doc, 'span', 'tag', title));
  const list = el(doc, 'div', 'mnav-menu');
  for (const m of [...menu, { id: 'tools', label: 'Todas las herramientas', icon: ICON_TOOLS, onClick: goShell }]) {
    const b = el(doc, 'button', 'mnav-item');
    b.type = 'button';
    b.dataset.id = m.id;
    const ico = el(doc, 'span', 'mnav-ico');
    ico.innerHTML = m.icon || '';
    b.append(ico, el(doc, 'span', null, m.label));
    b.addEventListener('click', () => { setPanel(doc, false); m.onClick?.(); });
    list.append(b);
  }
  panel.append(head, list);
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') setPanel(doc, false); });

  doc.body.append(scrim, panel, bar);
  doc.body.classList.add('with-mnav');
  setupApp(goShell, onBack);

  function select(id) {
    for (const [k, b] of tabBtns) {
      if (k === id) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
  }
  function setBadge(id, n) {
    const badge = tabBtns.get(id)?.querySelector('.mnav-badge');
    if (!badge) return;
    badge.hidden = !(n > 0);
    badge.textContent = n > 99 ? '99+' : String(n || '');
  }
  return { select, setBadge };
}
