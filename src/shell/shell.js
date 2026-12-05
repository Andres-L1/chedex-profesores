// Chedex Profesores · shell: menú inferior con «Herramientas» (tarjetas, datos de manifest.js de cada una en Cue)
// y «Perfil» (cuenta con código vinculado, copia en la nube y versión).
import { App } from '@capacitor/app';
import { setupApp } from '../shared/nav.js';
import { capacitorStorage } from '../platform/storage.js';
import { createCloudBackup, describeBackup, TOKEN_FILE } from '../shared/cloud-backup.js';

export const TOOLS = [
  {
    id: 'crm',
    name: 'CRM',
    tagline: 'Tus alumnos, clases y cobros, en un solo panel.',
    description: 'Lleva la ficha de cada alumno, la agenda de clases, los bonos y el saldo, las tareas y los recordatorios. ' +
      'Todo se guarda solo en este móvil, con copias de seguridad, y saca informes en PDF.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="M8 14h3M8 17h6" stroke="#ee7b30"/></svg>',
  },
  {
    id: 'seguimiento',
    name: 'Seguimiento',
    tagline: 'Mira cómo evoluciona el ELO de tus alumnos.',
    description: 'Reúne a tus alumnos del CRM que tienen usuario de Lichess (y los que añadas a mano) y muestra su ELO actual, ' +
      'cuánto ha cambiado en el último mes y en tres meses, y su evolución en una gráfica. Saca un informe en PDF para las familias.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4 4v16h16"/><path d="M7 15l4-4 3 3 5-6" stroke="#ee7b30"/><circle cx="19" cy="8" r="1.2" fill="#ee7b30" stroke="#ee7b30"/></svg>',
  },
  {
    id: 'ejercicios',
    name: 'Ejercicios',
    tagline: 'Fichas de problemas listas para imprimir.',
    description: 'Elige temas y nivel, y Ejercicios monta una ficha A4 con tableros, turno y hueco para la respuesta, con las soluciones en una página aparte. ' +
      'La base de problemas se descarga una vez (opcional) y desde entonces funciona sin conexión.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h3v3H8zM13 10h3v3h-3zM8 13h3v3H8z" stroke="#ee7b30"/></svg>',
  },
  {
    id: 'torneos',
    name: 'Torneos',
    tagline: 'Organiza torneos de ajedrez de principio a fin.',
    description: 'Crea el torneo en cuatro pasos, apunta a los jugadores y empareja cada ronda en suizo, liga o eliminatoria. ' +
      'Lleva la clasificación con desempates y saca cartel, mesas y acta en PDF. Todo se queda en este móvil.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" stroke="#ee7b30"/></svg>',
  },
];

function card(t) {
  const a = document.createElement('a');
  a.className = 'tool';
  a.href = `../tools/${t.id}/index.html`;
  a.innerHTML = '<span class="ico"></span><span class="txt"><b></b><small></small><span class="desc"></span></span><span class="go" aria-hidden="true">↗</span>';
  a.querySelector('.ico').innerHTML = t.icon; // SVG propio (constante de este archivo)
  a.querySelector('b').textContent = t.name;
  a.querySelector('small').textContent = t.tagline;
  a.querySelector('.desc').textContent = t.description;
  return a;
}

// Pestañas del menú inferior: 'tools' | 'profile'.
export function selectTab(doc, id) {
  doc.getElementById('tabTools').hidden = id !== 'tools';
  doc.getElementById('tabProfile').hidden = id !== 'profile';
  for (const b of doc.querySelectorAll('.mnav-tab')) {
    if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  doc.querySelector('.shell').scrollTop = 0;
}
// «Atrás» de Android: en Perfil vuelve a Herramientas (true); en Herramientas no hace nada y setupApp cierra la app.
export function backFromProfile(doc) {
  if (doc.getElementById('tabProfile').hidden) return false;
  selectTab(doc, 'tools');
  return true;
}
export function setupTabs(doc) {
  for (const b of doc.querySelectorAll('.mnav-tab')) b.addEventListener('click', () => selectTab(doc, b.dataset.tab));
}

if (typeof document !== 'undefined' && document.getElementById('tools')) {
  // window.ChedexUI (ask) para las confirmaciones del Perfil. import() y no import: ui.js usa window al cargarse y las pruebas
  // importan este archivo en Node; esbuild lo empaqueta igual en el mismo bundle.
  import('../shared/ui.js');
  document.getElementById('tools').replaceChildren(...TOOLS.map(card));
  setupTabs(document);
  setupApp(undefined, () => backFromProfile(document)); // en Herramientas, «atrás» con todo cerrado cierra la app
  // Perfil: versión instalada (las actualizaciones llegan por Google Play) y la misma versión en el paquete de la copia.
  App.getInfo().then((i) => { document.getElementById('ver').textContent = 'v' + i.version; return i.version; }, () => '0')
    .then((app) => setupProfile(document, { cloud: createCloudBackup({ storage: capacitorStorage, app }), storage: capacitorStorage }));
}

// Perfil: código vinculado y copia en la nube (src/shared/cloud-backup.js). El código es el mismo para las dos cosas.
// La contraseña solo vive en el campo y se borra tras cada acción. Devuelve una promesa que se cumple al leer el código.
const describe = describeBackup;
// openUrl: enlace externo como en CRM (Capacitor abre en el navegador del sistema lo que no es de la app).
// confirm({ title, text, ok, danger }) → promesa de sí/no: el diálogo propio de ChedexUI (Esc o Cancelar = no).
// confirm, pollMs y pairMs solo cambian en las pruebas.
export function setupProfile(doc, {
  cloud, storage, confirm = (o) => globalThis.ChedexUI.ask(o), openUrl = (u) => { globalThis.location.href = u; },
  pollMs = 3000, pairMs = 600000,
}) {
  const $ = (id) => doc.getElementById(id);
  const cloudButtons = ['cloudUp', 'cloudDown', 'cloudReplace', 'cloudDelete'].map($);
  let linked = false;
  let remote = null; // copia descargada a la espera de confirmar
  const say = (text, err = false) => { $('cloudMsg').textContent = text; $('cloudMsg').classList.toggle('err', err); };
  const sayLink = (text, err = false) => { $('pMsg').textContent = text; $('pMsg').classList.toggle('err', err); };
  const showConfirm = (on) => { $('cloudConfirm').hidden = !on; if (!on) remote = null; };
  const clearPass = () => { $('cloudPass').value = ''; $('cloudRepeat').value = ''; };
  const showMeta = (m) => {
    $('cloudLast').textContent = m ? `Última copia: ${describe(m)}.` : 'Última copia: todavía no hay ninguna en la nube.';
    $('cloudRepeatRow').hidden = Boolean(m); // la contraseña se pide dos veces solo la primera vez
  };
  const gate = (busy = false) => {
    cloudButtons.forEach((b) => { b.disabled = busy || !linked; });
    $('pLink').disabled = busy;
    $('pPair').disabled = busy;
    $('pUnlink').disabled = busy;
    $('cloudGate').hidden = linked;
  };
  const showLink = (token) => {
    linked = Boolean(token);
    $('pLinked').hidden = !linked;
    $('pForm').hidden = linked;
    $('pHint').textContent = linked ? '••••••••' + token.slice(-4) : '';
    $('pTitle').textContent = 'Chedex Profesores';
    if (!linked) { showConfirm(false); $('cloudLast').textContent = 'Última copia: —'; } else showPair(false);
    gate();
  };
  // Ejecuta una acción con los botones bloqueados; los errores se muestran tal cual (ya vienen en español).
  // el: botón pulsado, que muestra el indicador de ocupado (.is-busy de theme.css) mientras dura.
  const run = async (busy, fn, out = say, el = null) => {
    gate(true);
    if (el) { el.classList.add('is-busy'); el.setAttribute('aria-busy', 'true'); }
    out(busy);
    try { await fn(); } catch (e) {
      out(e.message || 'Algo ha fallado.', true);
      if (e.code === 'BAD_TOKEN') sayLink('Este código ya no vale. Desvincúlalo y vincula uno nuevo de chedex.app/copia.', true);
    } finally {
      gate();
      if (el) { el.classList.remove('is-busy'); el.removeAttribute('aria-busy'); }
    }
  };
  // Nombre de Lichess del código; si no llega (servidor antiguo, sin red, código del launcher sin acceso) se queda el título.
  const loadName = () => cloud.account().then((a) => { if (linked && a) $('pTitle').textContent = '@' + a.username; });
  const refresh = () => run('Consultando la copia de la nube…', async () => { showMeta(await cloud.info()); say(''); });

  // ---------- Generar código de copia (emparejamiento) ----------
  // pairing = { pair, secret, until, timer, busy }: solo en memoria; el secret no sale de aquí salvo hacia claimPairing.
  let pairing = null;
  let attempt = 0; // invalida un startPairing en curso al cancelar o reintentar
  const stopPair = () => { if (pairing) clearTimeout(pairing.timer); pairing = null; };
  const sayPair = (text, err = false) => { $('pPairMsg').textContent = text; $('pPairMsg').classList.toggle('err', err); };
  function showPair(on) {
    if (!on) { stopPair(); attempt++; }
    $('pPairBox').hidden = !on;
    $('pPair').hidden = on;
  }
  const pairFail = (text) => {
    stopPair();
    $('pCheck').textContent = '';
    $('pPairLead').hidden = true;
    sayPair(text, true);
    $('pPairRetry').hidden = false;
  };
  async function poll() {
    const p = pairing;
    if (!p || p.busy) return;
    clearTimeout(p.timer);
    if (Date.now() >= p.until) { pairFail('El emparejamiento ha caducado. Vuelve a intentarlo.'); return; }
    p.busy = true;
    const r = await cloud.claimPairing(p.pair, p.secret);
    p.busy = false;
    if (pairing !== p) return; // cancelado mientras esperaba
    if (r.status === 'pending') { p.timer = setTimeout(poll, pollMs); return; }
    stopPair();
    if (r.status === 'expired') { pairFail('El emparejamiento ha caducado. Vuelve a intentarlo.'); return; }
    if (r.status !== 'done') { pairFail(r.message || 'Algo ha fallado.'); return; }
    try { await cloud.setToken(r.token); } catch (e) { pairFail(e.message); return; } // misma validación que «Vincular»
    showLink(await cloud.getToken());
    sayLink('Dispositivo vinculado.');
    await Promise.all([loadName(), refresh()]);
  }
  async function startPair() {
    stopPair();
    const mine = ++attempt;
    showPair(true);
    $('pPairRetry').hidden = true;
    $('pPairLead').hidden = true;
    $('pCheck').textContent = '';
    sayPair('Creando el código…');
    let r;
    try { r = await cloud.startPairing(); } catch (e) { if (mine === attempt) pairFail(e.message || 'Algo ha fallado.'); return; }
    if (mine !== attempt) return; // cancelado o reintentado mientras se creaba
    pairing = { pair: r.pair, secret: r.secret, until: Date.now() + pairMs, timer: null, busy: false };
    $('pPairLead').hidden = false;
    $('pCheck').textContent = r.check;
    sayPair('Esperando confirmación…');
    try { openUrl(r.url); } catch { /* el enlace de abajo sigue disponible */ }
    pairing.timer = setTimeout(poll, pollMs);
  }
  $('pPair').addEventListener('click', startPair);
  $('pPairRetry').addEventListener('click', startPair);
  $('pPairCancel').addEventListener('click', () => { showPair(false); sayPair(''); });
  // Al volver del navegador se comprueba al instante (sin esperar los 3 s).
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState !== 'hidden') poll(); });

  $('pForm').addEventListener('submit', (e) => {
    e.preventDefault();
    return run('Vinculando…', async () => {
      await cloud.setToken($('pCode').value);
      $('pCode').value = '';
      showLink(await cloud.getToken());
      sayLink('Código vinculado.');
      await Promise.all([loadName(), refresh()]);
    }, sayLink, $('pLink'));
  });

  $('pUnlink').addEventListener('click', async () => {
    if (!(await confirm({ title: '¿Desvincular el código?', text: 'Solo se borra de este móvil; tus datos y tu copia de la nube no cambian.', ok: 'Desvincular', danger: false }))) return;
    return run('Desvinculando…', async () => {
      await storage.remove(TOKEN_FILE);
      showLink('');
      say('');
      sayLink('Código desvinculado.');
    }, sayLink, $('pUnlink'));
  });

  $('cloudUp').addEventListener('click', () => run('Cifrando y subiendo la copia…', async () => {
    showConfirm(false);
    const password = $('cloudPass').value;
    const opts = { repeat: $('cloudRepeat').value };
    let res;
    try { res = await cloud.upload(password, opts); } catch (e) {
      if (e.code === 'MISMATCH') $('cloudRepeatRow').hidden = false;
      if (!['OTHER_PASSWORD', 'REPLACE'].includes(e.code)) throw e;
      if (!(await confirm({ title: '¿Sustituir la copia de la nube?', text: e.message, ok: 'Sustituir' }))) { say('Subida cancelada. La copia de la nube no ha cambiado.'); return; }
      res = await cloud.upload(password, { ...opts, replace: true });
    }
    clearPass();
    showMeta({ ...res, device: 'android' });
    say('Copia subida y cifrada.');
  }, say, $('cloudUp')));

  $('cloudDown').addEventListener('click', () => run('Buscando la copia de la nube…', async () => {
    showConfirm(false);
    const r = await cloud.download();
    if (!r) { showMeta(null); say('No hay ninguna copia en la nube.'); return; }
    showMeta(r);
    remote = r;
    $('cloudConfirmText').textContent = `Copia del ${describe(r)}. Sustituirá CRM, Torneos y Seguimiento de este móvil; antes se guarda una copia local de lo actual.`;
    showConfirm(true);
    say('');
  }, say, $('cloudDown')));

  $('cloudReplace').addEventListener('click', () => run('Descifrando y restaurando…', async () => {
    if (!remote) return;
    await cloud.restore(remote, $('cloudPass').value);
    showConfirm(false);
    clearPass();
    say('Datos restaurados desde la nube.');
  }, say, $('cloudReplace')));
  $('cloudCancel').addEventListener('click', () => { showConfirm(false); say(''); });

  $('cloudDelete').addEventListener('click', async () => {
    if (!(await confirm({ title: '¿Borrar la copia de la nube?', text: 'Se borran la actual y la anterior. No se puede deshacer. Los datos de este móvil no cambian.', ok: 'Borrar copia' }))) return;
    return run('Borrando la copia de la nube…', async () => { await cloud.removeRemote(); showConfirm(false); showMeta(null); say('Copia de la nube borrada.'); }, say, $('cloudDelete'));
  });


  showLink('');
  return cloud.getToken().then((t) => { showLink(t); if (t) return Promise.all([loadName(), refresh()]); }, () => {});
}
