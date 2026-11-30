// CRM: almacén de datos sobre src/platform/store.js (asíncrono). crm/crm.json, crm/backups/diaria-… y previa-… (máx. 7 cada una).
// Mismos mensajes que Cue/src/tools/crm/store.js, adaptados al móvil. dir/name 'crm' los lee también src/shared/crm-students.js.
const L = require('./logic');
const { createStore: createJsonStore } = require('../../platform/store.js');

function createStore({ storage, now = () => new Date() }) {
  const store = createJsonStore({
    storage, dir: 'crm', name: 'crm', logic: L, now,
    sort: (a, b) => (a.date < b.date ? 1 : -1),
    msgs: {
      read: 'No se pudo leer el archivo del CRM.',
      stuck: 'Los datos del CRM no se pueden leer y no se han podido apartar. No se ha cambiado nada; cierra la app y vuelve a abrirla.',
      warning: (why, aside) => `Los datos del CRM no se podían leer (${why}) y se han apartado sin borrarlos en ${aside}. ` +
        'Puedes restablecer una copia de seguridad desde Ajustes.',
      save: 'No se pudieron guardar los datos del CRM. Comprueba el espacio libre del móvil.',
    },
  });
  delete store.deleteBackup; // el CRM no borra copias sueltas (misma API que Cue)
  return store;
}

module.exports = { createStore };
