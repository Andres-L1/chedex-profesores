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

function page({ token = '', confirm = () => true } = {}) {
  const { document, window } = parseHTML(HTML);
  const files = new Map(token ? [[TOKEN_FILE, token]] : []);
  const storage = memoryStorage({ files });
  const fetch = async () => new Response(JSON.stringify({ error: 'No hay' }), { status: 404 });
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
  assert.equal($('pHint').textContent, '••••WXYZ');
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
  assert.equal($('pHint').textContent, '••••WXYZ');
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
