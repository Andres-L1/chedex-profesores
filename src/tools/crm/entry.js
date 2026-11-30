// CRM en el móvil: monta window.crm (adapter.js sobre la plataforma real) y window.CrmLogic, carga la interfaz de Cue
// (renderer/*, scripts clásicos que leen esas variables al cargarse) y la barra inferior. require() en vez de import:
// el orden importa (window.crm antes de renderer/app.js) y esta carpeta es CommonJS (package.json) para usar la lógica de Cue tal cual.
const { capacitorStorage } = require('../../platform/storage.js');
const { exportFile, pickFile } = require('../../platform/files.js');
const { htmlToPdf } = require('../../platform/pdf.js');
const { mountNav } = require('../../shared/nav.js');
const { createCrmApi } = require('./adapter.js');
const { syncReminders, reminderStatus } = require('./reminders.js');

window.CrmLogic = require('./logic.js');
window.crm = createCrmApi({
  storage: capacitorStorage,
  // Navegar a una URL externa: el WebView de Capacitor no la carga, la abre en el navegador del sistema.
  platform: { exportFile, pickFile, htmlToPdf, openUrl: (url) => { window.location.href = url; } },
  onChange: (data) => syncReminders(data), // avisos con la app cerrada (Task 10)
});
// Ajustes lee el estado de los avisos y puede abrir el permiso de alarmas exactas del sistema.
window.crmReminders = {
  status: reminderStatus,
  allowExact: async () => {
    await require('@capacitor/local-notifications').LocalNotifications.changeExactNotificationSetting();
    const s = await window.crm.get();
    if (s.ok) await syncReminders(s.data); // espera al estado nuevo antes de volver a pintar Ajustes
  },
};

require('../../shared/ui.js');
require('../../shared/select.js');
require('../../shared/picker.js');
require('./renderer/board.js');
require('./renderer/app.js');
require('./renderer/edit.js');
require('./renderer/plan.js');
require('./renderer/sections.js');

const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  inicio: svg('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  agenda: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>'),
  alumnos: svg('<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M19 15c2 1 3 3 3 6"/>'),
  cobros: svg('<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20M6 15h4"/>'),
  tareas: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>'),
  planes: svg('<path d="M2 5h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2zM22 5h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/>'),
  recordatorios: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"/>'),
  informes: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
  ajustes: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  copias: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>'),
};
const C = window.CrmApp;
const item = (id, label) => ({ id, label, icon: ICON[id], onClick: () => C.go(id) });
C.nav = mountNav({
  title: 'CRM',
  tabs: [['inicio', 'Inicio'], ['agenda', 'Agenda'], ['alumnos', 'Alumnos'], ['cobros', 'Cobros']].map(([id, label]) => ({ id, label, icon: ICON[id] })),
  menu: [
    item('tareas', 'Tareas'), item('planes', 'Plan de estudio'), item('recordatorios', 'Recordatorios'), item('informes', 'Informes'), item('ajustes', 'Ajustes'),
    { id: 'copias', label: 'Copias de seguridad', icon: ICON.copias, onClick: C.goBackups },
  ],
  onSelect: (id) => C.go(id),
  onBack: () => C.back(),
});
