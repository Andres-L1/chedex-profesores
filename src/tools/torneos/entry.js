// Torneos · página del móvil (index.html). Define window.torneos ANTES de cargar la interfaz (renderer/*, scripts clásicos
// de Cue que leen window.ChedexUI, window.TorneosLogic y window.torneos al cargarse) y monta la barra inferior.
require('../../shared/select.js');
require('../../shared/picker.js');
require('../../shared/ui.js');
const { capacitorStorage } = require('../../platform/storage.js');
const { mountNav } = require('../../shared/nav.js');
const { createTorneosApi } = require('./adapter');

window.TorneosLogic = require('./logic');
window.torneos = createTorneosApi({ storage: capacitorStorage });

require('./renderer/app.js');
require('./renderer/asistente.js');
require('./renderer/exportar.js');
require('./renderer/jugadores.js');
require('./renderer/rondas.js');
require('./renderer/clasificacion.js');

const A = window.TorneosApp;
const icon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
A.nav = mountNav({
  title: 'Torneos',
  tabs: [
    { id: 'inicio', label: 'Mis torneos', icon: icon('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>') },
    { id: 'asistente', label: 'Crear torneo', icon: icon('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>') },
  ],
  onSelect: (id) => (id === 'asistente' ? A.newWizard() : A.go('inicio')),
  onBack: () => A.goBack(), // «atrás»: torneo o asistente → Mis torneos
});
A.nav.select('inicio');
