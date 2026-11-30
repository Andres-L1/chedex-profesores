// Utilidades (copia de Cue/src/shared/util.js).
// crm/logic.js, torneos/logic.js y seguimiento/lichess.js también corren en la ventana (<script>) y conservan su propio todayISO.
const pad = (n) => String(n).padStart(2, '0');

// Fecha local AAAA-MM-DD.
const todayISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const { slug } = require('../../shared/pdf-base.js'); // «Ana Pérez» → «ana-perez» (máx. 40), o `fallback`

module.exports = { todayISO, slug };
