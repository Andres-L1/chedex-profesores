// Shell: menú inferior (Herramientas/Perfil, «atrás») y Perfil (vincular, desvincular, nube desactivada sin código).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { memoryStorage } from '../src/platform/storage.js';
import { createCloudBackup, TOKEN_FILE } from '../src/shared/cloud-backup.js';
import { selectTab, backFromProfile, setupTabs, setupProfile } from '../src/shell/shell.js';

const HTML = readFileSync(new URL('../src/shell/index.html', import.meta.url), 'utf8');
const TOKEN = 'abcdefghijklmnopqrstuvwxyz0123456789_-aWXYZ';
const flush = () => new Promise((r) => setTimeout(r, 20));

const NO_BACKUP = async () => new Response(JSON.stringify({ error: 'No hay' }), { status: 404 });
function page({ token = '', confirm = () => true, fetch = NO_BACKUP } = {}) {
  const { document, window } = parseHTML(HTML);
  const files = new Map(token ? [[TOKEN_FILE, token]] : []);
  const storage = memoryStorage({ files });
  const cloud = createCloudBackup({ storage, fetch });
  const $ = (id) => document.getElementById(id);
  return { document, window, files, $, ready: setupProfile(document, { cloud, storage, confirm }) };
}
const click = (doc, el) => el.dispatchEvent(new doc.defaultView.Event('click'));
const CLOUD_BUTTONS = ['cloudUp', 'cloudDown', 'cloudDelete'];

test('pestañas: Perfil y atrás vuelve a Herramientas; en Herramientas atrás no lo gestiona', () => {
  const { document, $ } = page();
  setupTabs(document);
  assert.equal($('tabProfile').hidden, true);
  assert.equal(backFromProfile(document), false, 'en Herramientas, atrás cierra la app (setupApp)');
  click(document, $('navProfile'));
  assert.deepEqual([$('tabTools').hidden, $('tabProfile').hidden], [true, false]);
  assert.equal($('navProfile').getAttribute('aria-current'), 'page');
  assert.equal($('navTools').getAttribute('aria-current'), null);
  assert.equal(backFromProfile(document), true);
  assert.deepEqual([$('tabTools').hidden, $('tabProfile').hidden], [false, true]);
  assert.equal($('navTools').getAttribute('aria-current'), 'page');
  selectTab(document, 'profile');
  assert.equal($('tabProfile').hidden, false);
});

test('sin código: formulario de vinculación y botones de la nube desactivados con aviso', async () => {
  const { $, ready } = page();
  await ready;
  assert.equal($('pForm').hidden, false);
  assert.equal($('pLinked').hidden, true);
  for (const id of CLOUD_BUTTONS) assert.equal($(id).disabled, true, id);
  assert.equal($('cloudGate').hidden, false);
  assert.equal($('cloudGate').textContent, 'Vincula tu código arriba para usar la copia en la nube');
  assert.equal($('cloudToken'), null, 'el campo del código ya no está en la sección de la nube');
});

test('vincular guarda el código, muestra los 4 últimos y activa la nube', async () => {
  const { document, $, files, ready } = page();
  await ready;
  $('pCode').value = 'corto';
  $('pForm').dispatchEvent(new document.defaultView.Event('submit'));
  await flush();
  assert.match($('pMsg').textContent, /43 caracteres/);
  assert.equal(files.has(TOKEN_FILE), false);
  $('pCode').value = ` ${TOKEN} `;
  $('pForm').dispatchEvent(new document.defaultView.Event('submit'));
  await flush();
  assert.equal(files.get(TOKEN_FILE), TOKEN);
  assert.equal($('pHint').textContent, '••••••••WXYZ');
  assert.equal($('pCode').value, '');
  assert.deepEqual([$('pForm').hidden, $('pLinked').hidden, $('cloudGate').hidden], [true, false, true]);
  for (const id of CLOUD_BUTTONS) assert.equal($(id).disabled, false, id);
  assert.match($('cloudLast').textContent, /todavía no hay ninguna/);
});

test('desvincular pide confirmación y borra solo el código', async () => {
  let asked = 0, answer = false;
  const { document, $, files, ready } = page({ token: TOKEN, confirm: () => { asked++; return answer; } });
  files.set('crm/crm.json', '{"datos":1}');
  await ready;
  assert.equal($('pHint').textContent, '••••••••WXYZ');
  click(document, $('pUnlink'));
  await flush();
  assert.equal(asked, 1);
  assert.equal(files.get(TOKEN_FILE), TOKEN, 'cancelado: el código sigue');
  answer = true;
  click(document, $('pUnlink'));
  await flush();
  assert.equal(files.has(TOKEN_FILE), false);
  assert.equal(files.get('crm/crm.json'), '{"datos":1}', 'los datos no cambian');
  assert.deepEqual([$('pForm').hidden, $('pLinked').hidden, $('cloudGate').hidden], [false, true, false]);
  for (const id of CLOUD_BUTTONS) assert.equal($(id).disabled, true, id);
});

// account() falso: /api/backup/account con nombre; el resto como un servidor sin copia.
const withAccount = (username) => async (url) => (new URL(url).pathname === '/api/backup/account'
  ? new Response(JSON.stringify({ username }))
  : NO_BACKUP());

test('cabecera del Perfil: @usuario si account() lo da; si no, «Chedex Profesores»', async () => {
  let p = page({ token: TOKEN, fetch: withAccount('AliceLichess') });
  await p.ready;
  assert.equal(p.$('pTitle').textContent, '@AliceLichess');
  assert.equal(p.$('pHint').textContent, '••••••••WXYZ', '8 puntos y los 4 últimos');

  p = page({ token: TOKEN, fetch: withAccount(null) });
  await p.ready;
  assert.equal(p.$('pTitle').textContent, 'Chedex Profesores', 'código del launcher sin nombre');

  p = page({ token: TOKEN, fetch: async () => { throw new TypeError('Failed to fetch'); } });
  await p.ready;
  assert.equal(p.$('pTitle').textContent, 'Chedex Profesores', 'sin red el Perfil sigue');
  assert.equal(p.$('pLinked').hidden, false);
  assert.match(p.$('cloudMsg').textContent, /No se pudo conectar/);

  p = page({ fetch: withAccount('AliceLichess') });
  await p.ready;
  assert.equal(p.$('pTitle').textContent, 'Chedex Profesores', 'sin código');
});

test('al vincular sale @usuario y al desvincular vuelve «Chedex Profesores»', async () => {
  const { document, $, ready } = page({ fetch: withAccount('AliceLichess') });
  await ready;
  $('pCode').value = TOKEN;
  $('pForm').dispatchEvent(new document.defaultView.Event('submit'));
  await flush();
  assert.equal($('pTitle').textContent, '@AliceLichess');
  click(document, $('pUnlink'));
  await flush();
  assert.equal($('pTitle').textContent, 'Chedex Profesores');
});

test('Perfil: textos del launcher y versión en el pie', () => {
  const { $, document } = page();
  assert.equal($('cloudPass').getAttribute('placeholder'), 'Mínimo 6 caracteres');
  assert.equal($('cloudUp').textContent, 'Subir');
  assert.equal($('cloudDown').textContent, 'Descargar');
  assert.equal(document.querySelector('.cloud .warn').textContent, 'Si olvidas la contraseña de copia, no hay recuperación posible. Ni nosotros podremos ayudarte: es el precio de que no podamos ver nada.');
  assert.ok($('ver').closest('.foot'), '#ver en el pie');
  assert.equal($('pRefresh'), null); assert.equal($('pUpdate'), null);
});

// Generar código de copia: servidor falso de emparejamiento. claims = respuestas de /pair/claim en orden.
const PAIR = 'p'.repeat(43), SECRET = 's'.repeat(43);
function pairServer({ start = () => new Response(JSON.stringify({ pair: PAIR, secret: SECRET, check: 'K7QX', url: `https://chedex.app/copia?pair=${PAIR}`, expiresIn: 600 }), { status: 201 }), claims = [] } = {}) {
  const srv = { claimed: 0 };
  srv.fetch = async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (path === '/api/backup/pair') return start();
    if (path === '/api/backup/pair/claim') { const r = claims[Math.min(srv.claimed, claims.length - 1)]; srv.claimed++; return r(); }
    return withAccount('AliceLichess')(url, init);
  };
  return srv;
}
const res = (status, body) => () => new Response(JSON.stringify(body), { status });
function pairPage(srv, opts = {}) {
  const { document } = parseHTML(HTML);
  const files = new Map();
  const storage = memoryStorage({ files });
  const opened = [];
  const cloud = createCloudBackup({ storage, fetch: (...a) => srv.fetch(...a) });
  const ready = setupProfile(document, { cloud, storage, confirm: () => true, openUrl: (u) => opened.push(u), pollMs: 5, ...opts });
  return { document, files, opened, $: (id) => document.getElementById(id), ready };
}

test('generar código: abre la url, muestra el check, sondea pending → done y queda vinculado; el secret no se guarda', async () => {
  const srv = pairServer({ claims: [res(202, { pending: true }), res(202, { pending: true }), res(200, { token: TOKEN })] });
  const { document, files, opened, $, ready } = pairPage(srv);
  await ready;
  assert.equal($('pForm').hidden, false);
  click(document, $('pPair'));
  await new Promise((r) => setTimeout(r, 1));
  assert.deepEqual(opened, [`https://chedex.app/copia?pair=${PAIR}`]);
  assert.equal($('pPairBox').hidden, false);
  assert.equal($('pCheck').textContent, 'K7QX');
  assert.equal($('pPairMsg').textContent, 'Esperando confirmación…');
  assert.equal($('pPair').hidden, true);
  for (const v of files.values()) assert.ok(!v.includes(SECRET), 'el secret no se persiste');
  await flush(); await flush();
  assert.equal(srv.claimed, 3);
  assert.equal(files.get(TOKEN_FILE), TOKEN);
  for (const v of files.values()) assert.ok(!v.includes(SECRET));
  assert.deepEqual([$('pForm').hidden, $('pLinked').hidden, $('pPairBox').hidden], [true, false, true]);
  assert.equal($('pTitle').textContent, '@AliceLichess');
  assert.equal($('pMsg').textContent, 'Dispositivo vinculado.');
});

test('generar código: caducado (410) muestra el aviso y reintentar; deja de sondear', async () => {
  const srv = pairServer({ claims: [res(410, { error: 'Caducado' })] });
  const { document, $, ready, files } = pairPage(srv);
  await ready;
  click(document, $('pPair'));
  await flush(); await flush();
  assert.equal($('pPairMsg').textContent, 'El emparejamiento ha caducado. Vuelve a intentarlo.');
  assert.equal($('pPairRetry').hidden, false);
  assert.equal($('pCheck').textContent, '');
  const n = srv.claimed;
  await flush();
  assert.equal(srv.claimed, n, 'no sigue sondeando');
  assert.equal(files.has(TOKEN_FILE), false);
});

test('generar código: 429 al crear muestra el mensaje del servidor; red en el sondeo, mensaje y reintentar', async () => {
  let srv = pairServer({ start: res(429, { error: 'Demasiados intentos. Espera unos minutos.' }) });
  let p = pairPage(srv);
  await p.ready;
  click(p.document, p.$('pPair'));
  await flush();
  assert.equal(p.$('pPairMsg').textContent, 'Demasiados intentos. Espera unos minutos.');
  assert.equal(p.$('pPairRetry').hidden, false);
  assert.deepEqual(p.opened, []);

  srv = pairServer({ claims: [() => { throw new TypeError('Failed to fetch'); }] });
  p = pairPage(srv);
  await p.ready;
  click(p.document, p.$('pPair'));
  await flush(); await flush();
  assert.match(p.$('pPairMsg').textContent, /No se pudo conectar/);
  assert.equal(p.$('pPairRetry').hidden, false);
  // Reintentar crea otro emparejamiento.
  srv.fetch = pairServer({ claims: [res(200, { token: TOKEN })] }).fetch;
  click(p.document, p.$('pPairRetry'));
  await flush(); await flush();
  assert.equal(p.files.get(TOKEN_FILE), TOKEN);
});

test('generar código: Cancelar para el sondeo; los 10 min también lo paran', async () => {
  const srv = pairServer({ claims: [res(202, { pending: true })] });
  let p = pairPage(srv);
  await p.ready;
  click(p.document, p.$('pPair'));
  await flush();
  assert.ok(srv.claimed > 0);
  click(p.document, p.$('pPairCancel'));
  const n = srv.claimed;
  await flush(); await flush();
  assert.equal(srv.claimed, n, 'sin más sondeos tras cancelar');
  assert.deepEqual([p.$('pPairBox').hidden, p.$('pPair').hidden], [true, false]);

  const srv2 = pairServer({ claims: [res(202, { pending: true })] });
  p = pairPage(srv2, { pairMs: 15 });
  await p.ready;
  click(p.document, p.$('pPair'));
  await flush(); await flush();
  assert.equal(p.$('pPairMsg').textContent, 'El emparejamiento ha caducado. Vuelve a intentarlo.');
  const m = srv2.claimed;
  await flush();
  assert.equal(srv2.claimed, m);
});

test('confirmaciones como ChedexUI.ask (promesa con título) y botón ocupado mientras dura la acción', async () => {
  const asked = [];
  let release;
  const fetch = async (url, init = {}) => {
    if (init.method !== 'DELETE') return NO_BACKUP();
    await new Promise((r) => { release = r; });
    return new Response('{}');
  };
  const { document, $, ready } = page({ token: TOKEN, fetch, confirm: async (o) => { asked.push(o); return asked.length > 1; } });
  await ready;
  click(document, $('cloudDelete'));
  await flush();
  assert.equal(asked[0].title, '¿Borrar la copia de la nube?');
  assert.equal(release, undefined, 'cancelado (promesa a false): no borra nada');
  assert.equal($('cloudDelete').classList.contains('is-busy'), false);
  click(document, $('cloudDelete'));
  await flush();
  assert.ok($('cloudDelete').classList.contains('is-busy'), 'indicador en el botón pulsado');
  assert.equal($('cloudDelete').getAttribute('aria-busy'), 'true');
  assert.equal($('cloudDelete').disabled, true);
  release();
  await flush();
  assert.equal($('cloudDelete').classList.contains('is-busy'), false);
  assert.equal($('cloudDelete').getAttribute('aria-busy'), null);
  assert.equal($('cloudDelete').disabled, false);
  assert.equal($('cloudMsg').textContent, 'Copia de la nube borrada.');
});
