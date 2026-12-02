// Chedex Profesores · shell: listado de las herramientas (datos de manifest.js de cada una en Cue) y paso a su página.
import { App } from '@capacitor/app';
import { setupApp } from '../shared/nav.js';
import { capacitorStorage } from '../platform/storage.js';
import { createCloudBackup } from '../shared/cloud-backup.js';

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

if (typeof document !== 'undefined' && document.getElementById('tools')) {
  document.getElementById('tools').replaceChildren(...TOOLS.map(card));
  setupApp(); // en el shell, «atrás» con todo cerrado cierra la app
  showVersion();
  setupCloud();
}

// Perfil: versión instalada. Las actualizaciones llegan por Google Play.
function showVersion() {
  App.getInfo().then((i) => { document.getElementById('ver').textContent = 'v' + i.version; }).catch(() => {});
}

// Perfil: copia en la nube (src/shared/cloud-backup.js). La contraseña solo vive en el campo y se borra tras cada acción.
const DEVICE = { android: 'un móvil', pc: 'un PC' };
const when = (ms) => new Date(ms).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
const describe = (m) => `${when(m.createdAt)}, desde ${DEVICE[m.device] || m.device}`;

function setupCloud() {
  const $ = (id) => document.getElementById(id);
  let cloud = createCloudBackup({ storage: capacitorStorage });
  App.getInfo().then((i) => { cloud = createCloudBackup({ storage: capacitorStorage, app: i.version }); }).catch(() => {});
  const buttons = ['cloudSaveToken', 'cloudUp', 'cloudDown', 'cloudReplace', 'cloudDelete'].map($);
  let remote = null; // copia descargada a la espera de confirmar
  const say = (text, err = false) => { $('cloudMsg').textContent = text; $('cloudMsg').classList.toggle('err', err); };
  const showConfirm = (on) => { $('cloudConfirm').hidden = !on; if (!on) remote = null; };
  const clearPass = () => { $('cloudPass').value = ''; $('cloudRepeat').value = ''; };
  const showMeta = (m) => {
    $('cloudLast').textContent = m ? `Última copia: ${describe(m)}.` : 'Última copia: todavía no hay ninguna en la nube.';
    $('cloudRepeatRow').hidden = Boolean(m); // la contraseña se pide dos veces solo la primera vez
  };
  // Ejecuta una acción con los botones bloqueados; los errores se muestran tal cual (ya vienen en español).
  const run = async (busy, fn) => {
    buttons.forEach((b) => { b.disabled = true; });
    say(busy);
    try { await fn(); } catch (e) {
      say(e.message || 'Algo ha fallado.', true);
      if (e.code === 'BAD_TOKEN' || e.code === 'NO_TOKEN') { $('cloudToken').placeholder = 'Pega aquí un código nuevo'; $('cloudToken').focus(); }
    } finally { buttons.forEach((b) => { b.disabled = false; }); }
  };
  const refresh = () => run('Consultando la copia de la nube…', async () => { showMeta(await cloud.info()); say(''); });

  $('cloudSaveToken').addEventListener('click', () => run('Guardando el código…', async () => {
    await cloud.setToken($('cloudToken').value);
    $('cloudToken').value = '';
    $('cloudToken').placeholder = 'Código guardado · pega otro para cambiarlo';
    showMeta(await cloud.info());
    say('Código guardado.');
  }));

  $('cloudUp').addEventListener('click', () => run('Cifrando y subiendo la copia…', async () => {
    showConfirm(false);
    const password = $('cloudPass').value;
    const opts = { repeat: $('cloudRepeat').value };
    let res;
    try { res = await cloud.upload(password, opts); } catch (e) {
      if (e.code === 'MISMATCH') $('cloudRepeatRow').hidden = false;
      if (e.code !== 'OTHER_PASSWORD' || !confirm(e.message)) throw e;
      res = await cloud.upload(password, { ...opts, replace: true });
    }
    clearPass();
    showMeta({ ...res, device: 'android' });
    say('Copia subida y cifrada.');
  }));

  $('cloudDown').addEventListener('click', () => run('Buscando la copia de la nube…', async () => {
    showConfirm(false);
    const r = await cloud.download();
    if (!r) { showMeta(null); say('No hay ninguna copia en la nube.'); return; }
    showMeta(r);
    remote = r;
    $('cloudConfirmText').textContent = `Copia del ${describe(r)}. Sustituirá CRM, Torneos y Seguimiento de este móvil; antes se guarda una copia local de lo actual.`;
    showConfirm(true);
    say('');
  }));

  $('cloudReplace').addEventListener('click', () => run('Descifrando y restaurando…', async () => {
    if (!remote) return;
    await cloud.restore(remote, $('cloudPass').value);
    showConfirm(false);
    clearPass();
    say('Datos restaurados desde la nube.');
  }));
  $('cloudCancel').addEventListener('click', () => { showConfirm(false); say(''); });

  $('cloudDelete').addEventListener('click', () => {
    if (!confirm('¿Borrar la copia de la nube (la actual y la anterior)? No se puede deshacer. Los datos de este móvil no cambian.')) return;
    run('Borrando la copia de la nube…', async () => { await cloud.removeRemote(); showConfirm(false); showMeta(null); say('Copia de la nube borrada.'); });
  });

  cloud.getToken().then((t) => {
    if (!t) return;
    $('cloudToken').placeholder = 'Código guardado · pega otro para cambiarlo';
    refresh();
  }).catch(() => {});
}
