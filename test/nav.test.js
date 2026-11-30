import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

// DOM simulado antes de cargar nav.js (setupApp usa el document global).
const dom = parseHTML('<!doctype html><html><body></body></html>');
globalThis.document = dom.document;
globalThis.window = dom.window;
let replaced = null;
globalThis.location = { replace: (u) => { replaced = u; } };
const { mountNav, handleBack, SHELL_URL } = await import('../src/shared/nav.js');

const svg = '<svg viewBox="0 0 24 24"></svg>';
const tabs = [1, 2, 3, 4].map((n) => ({ id: 't' + n, label: 'Sección ' + n, icon: svg }));

beforeEach(() => { document.body.replaceChildren(); document.body.className = ''; replaced = null; });

const click = (el) => el.dispatchEvent(new dom.window.Event('click'));
const openDialog = () => {
  const d = document.createElement('dialog');
  d.setAttribute('open', '');
  d.close = () => d.removeAttribute('open'); // linkedom no implementa HTMLDialogElement.close()
  document.body.append(d);
  return d;
};

test('mountNav pinta las pestañas, avisa al elegir y marca la activa', () => {
  const picked = [];
  const nav = mountNav({ title: 'CRM', tabs, menu: [], onSelect: (id) => picked.push(id) });
  const btns = document.querySelectorAll('.mnav-tab:not(.mnav-more)');
  assert.equal(btns.length, 4);
  assert.equal(btns[1].textContent, 'Sección 2');
  click(btns[2]);
  assert.deepEqual(picked, ['t3']);
  assert.equal(btns[2].getAttribute('aria-current'), 'page');
  nav.select('t1');
  assert.equal(btns[0].getAttribute('aria-current'), 'page');
  assert.equal(btns[2].getAttribute('aria-current'), null);
  assert.ok(document.body.classList.contains('with-mnav'));
});

test('mountNav rechaza más de 4 pestañas', () => {
  assert.throws(() => mountNav({ title: 'X', tabs: [...tabs, { id: 't5', label: '5' }], onSelect() {} }), /máximo 4/);
});

test('setBadge muestra el número y lo oculta con 0', () => {
  const nav = mountNav({ title: 'CRM', tabs, onSelect() {} });
  const badge = document.querySelector('[data-id="t1"] .mnav-badge');
  nav.setBadge('t1', 3);
  assert.equal(badge.hidden, false);
  assert.equal(badge.textContent, '3');
  nav.setBadge('t1', 120);
  assert.equal(badge.textContent, '99+');
  nav.setBadge('t1', 0);
  assert.equal(badge.hidden, true);
});

test('el menú añade siempre «Todas las herramientas», que vuelve al shell', () => {
  let ran = 0;
  mountNav({ title: 'CRM', tabs, menu: [{ id: 'copias', label: 'Copias', icon: svg, onClick: () => ran++ }], onSelect() {} });
  const items = document.querySelectorAll('.mnav-item');
  assert.deepEqual([...items].map((b) => b.textContent), ['Copias', 'Todas las herramientas']);
  click(document.getElementById('mnavMore'));
  assert.equal(document.getElementById('mnavPanel').hidden, false);
  click(items[0]);
  assert.equal(ran, 1);
  assert.equal(document.getElementById('mnavPanel').hidden, true, 'elegir una opción cierra el panel');
  click(items[1]);
  assert.equal(replaced, SHELL_URL);
  assert.equal(SHELL_URL, '../../shell/index.html');
});

// Foco de revisión 4: «atrás» de Android no cierra la app mientras haya algo que cerrar o se esté en una herramienta.
test('atrás en una herramienta: panel → desplegable → diálogo → shell, sin cerrar la app', () => {
  mountNav({ title: 'CRM', tabs, onSelect() {} });
  let shell = 0, exit = 0;
  const env = { goShell: () => shell++, exit: () => exit++ };
  click(document.getElementById('mnavMore'));
  const d1 = openDialog(), d2 = openDialog();
  const pop = document.createElement('ul');
  pop.className = 'cs-list';
  document.body.append(pop);
  pop.hidden = false;

  assert.equal(handleBack(document, env), 'panel');
  assert.equal(document.getElementById('mnavPanel').hidden, true);
  assert.equal(document.getElementById('mnavMore').getAttribute('aria-expanded'), 'false');
  assert.equal(handleBack(document, env), 'popup');
  pop.hidden = true; // select.js lo cierra al perder el foco
  assert.equal(handleBack(document, env), 'dialog');
  assert.equal(d2.hasAttribute('open'), false, 'cierra el diálogo de arriba primero');
  assert.equal(d1.hasAttribute('open'), true);
  assert.equal(handleBack(document, env), 'dialog');
  assert.equal(shell, 0);
  assert.equal(handleBack(document, env), 'shell');
  assert.deepEqual([shell, exit], [1, 0]);
});

test('atrás con una vista interna (ficha de alumno): diálogo → vista interna → shell', () => {
  let shell = 0, inner = 1;
  const env = { goShell: () => shell++, exit() {}, onBack: () => (inner > 0 ? (inner--, true) : false) };
  openDialog();
  assert.equal(handleBack(document, env), 'dialog');
  assert.equal(inner, 1, 'el diálogo va antes que la vista interna');
  assert.equal(handleBack(document, env), 'view');
  assert.deepEqual([inner, shell], [0, 0]);
  assert.equal(handleBack(document, env), 'shell', 'ya en la lista: vuelve al shell');
});

test('atrás en el shell con todo cerrado cierra la app; con un diálogo abierto, solo lo cierra', () => {
  let exit = 0;
  const env = { exit: () => exit++ };
  openDialog();
  assert.equal(handleBack(document, env), 'dialog');
  assert.equal(exit, 0);
  assert.equal(handleBack(document, env), 'exit');
  assert.equal(exit, 1);
});
