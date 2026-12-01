// Chedex Profesores · shell: listado de las herramientas (datos de manifest.js de cada una en Cue) y paso a su página.
import { App } from '@capacitor/app';
import { setupApp } from '../shared/nav.js';
import { checkUpdate, DOWNLOAD_URL } from '../shared/update.js';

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
  mountUpdates();
}

// Perfil: versión instalada y «Buscar actualizaciones». Android no deja instalar solo: se abre la descarga y el usuario confirma.
function mountUpdates() {
  const btn = document.getElementById('updBtn'), msg = document.getElementById('updMsg'), ver = document.getElementById('ver');
  let current = '', newer = false;
  App.getInfo().then((i) => { current = i.version; ver.textContent = 'v' + i.version; }).catch(() => {});
  btn.addEventListener('click', async () => {
    if (newer) { window.location.href = DOWNLOAD_URL; return; } // el navegador del sistema descarga el APK
    btn.disabled = true; msg.textContent = 'Comprobando…';
    try {
      const r = await checkUpdate(current || '0');
      newer = r.newer;
      msg.textContent = r.newer ? `Hay una versión nueva: ${r.latest}. Descárgala e instálala sobre esta: no pierdes datos.` : 'Tienes la última versión.';
      btn.textContent = r.newer ? 'Descargar ' + r.latest : 'Buscar actualizaciones';
    } catch (e) { msg.textContent = e.message; }
    btn.disabled = false;
  });
}
