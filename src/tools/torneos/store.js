// Torneos: almacén de datos sobre src/platform/store.js (torneos/torneos.json, mismo archivo y copias que el Launcher).
// Mensajes y orden de copias de Cue/src/tools/torneos/store.js. Lo usan adapter.js y la copia en la nube.
const L = require('./logic');
const E = require('./engine-adapter');
const { createStore: createJsonStore } = require('../../platform/store.js');

function createStore({ storage, now = () => new Date() }) {
  return createJsonStore({
    storage, dir: 'torneos', name: 'torneos', logic: L, now, ctx: { engine: E },
    sort: (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name < b.name ? 1 : -1),
    msgs: {
      read: 'No se pudo leer el archivo de torneos.',
      stuck: 'Los datos de torneos no se pueden leer y no se han podido apartar. No se ha cambiado nada.',
      warning: (why, aside) => `Los datos de torneos no se podían leer (${why}) y se han apartado sin borrarlos en ${aside}. ` +
        'Puedes restablecer una copia de seguridad desde la pestaña Exportar de cualquier torneo o desde el inicio.',
      save: 'No se pudieron guardar los torneos. Comprueba el espacio libre del móvil.',
    },
  });
}

module.exports = { createStore };
