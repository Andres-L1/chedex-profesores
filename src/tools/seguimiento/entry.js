// Seguimiento · entrada de la página (esbuild → www/tools/seguimiento/entry.js). Carga las utilidades comunes,
// define window.seguimiento con el almacenamiento del móvil y arranca la interfaz (renderer/app.js).
import '../../shared/select.js';
import '../../shared/picker.js';
import '../../shared/ui.js';
import { capacitorStorage } from '../../platform/storage.js';
import { createSeguimientoApi } from './adapter.js';
import { startApp } from './renderer/app.js';

window.seguimiento = createSeguimientoApi({ storage: capacitorStorage });
startApp();
