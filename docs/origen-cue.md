# Origen del código copiado de Cue

El código se copia **una vez** del repositorio `Cue` (solo lectura) y desde ahí evoluciona aquí.

- Repositorio: `C:\Users\tomih\Desktop\Cue`
- Commit de origen: `f2fac022d49e612ceb1123624b20fd2f90c2594c` («CRM: clases recurrentes … (1.7.0)»), consultado el 2026-11-30.

## Copiado

| Origen (Cue) | Destino | Tarea |
|---|---|---|
| `build/icon.png` | iconos del lanzador en `android/app/src/main/res/mipmap-*` (redimensionado) | Task 1 |
| `test/json-store.test.js` | `test/store.test.js` (adaptado al almacén asíncrono `src/platform/store.js`) | Task 2 |
| `src/shared/crm-students.js` | `src/shared/crm-students.js` (asíncrono sobre `storage`; desde Task 11 devuelve también `id`) | Task 2 |
| `src/shared/pdf/index.js` (CSS A4) | `scripts/pdf-prueba.mjs` (documento de prueba, no entra en el APK) | Task 3 |
| `src/shared/fonts/dm-sans-latin-{500,700,800}-normal.woff2` | `src/shared/fonts/` (idénticas) | Task 3 |
| `src/shared/{theme.css,ui.js,select.js,picker.js,logo.png}` | `src/shared/` (sin cambios; la capa táctil va aparte en `mobile.css`) | Task 5 |
| `manifest.js` de cada herramienta (nombre, tagline, descripción, icono) | tarjetas de `src/shell/` (textos adaptados al móvil) | Task 5 |
| `src/tools/crm/{logic.js,logic/*,store.js,documents.js,report.js,ics.js}` | `src/tools/crm/` (CommonJS por carpeta) | Task 6 |
| `src/tools/carousel/position.js`, `src/shared/pgn.js` (sin la descarga de Lichess), `src/shared/util.js` | `src/tools/crm/{position.js,pgn.js,util.js}` | Task 6 |
| `src/tools/crm/preload.js` + `index.js` | `src/tools/crm/adapter.js` (mismo contrato `window.crm` sobre la plataforma) | Task 6 |
| `src/tools/crm/renderer/*` | `src/tools/crm/renderer/*` (sin barra lateral; `mountNav`) | Task 6 |
| `test/crm.test.js`, `test/crm-v151.test.js`, `test/crm-v152.test.js` | `test/` (adaptados); `test/fixtures/crm-logic-1.5.1.js` → `test/fixtures/crm/crm-logic-1.5.1.cjs` | Task 6 |
| `src/tools/torneos/{engine/*,logic.js,engine-adapter.js,documents.js}` | `src/tools/torneos/` | Task 7 |
| `src/tools/torneos/renderer/*` | `src/tools/torneos/renderer/*` (sin barra lateral; `mountNav`) | Task 7 |
| `test/torneos*.test.js`, `test/fixtures/bbp` | `test/torneos*.test.js`, `test/fixtures/torneos/bbp` | Task 7 |
| `docs/torneos-motor-reglas.md` | `docs/torneos-motor-reglas.md` | Task 7 |
| `src/tools/seguimiento/{lichess.js,store.js,documents.js}` | `src/tools/seguimiento/` (ESM, asíncrono; User-Agent «Profesores Android») | Task 8 |
| `src/tools/seguimiento/preload.js` + `index.js` | `src/tools/seguimiento/adapter.js` | Task 8 |
| `src/tools/seguimiento/crm-reader.js` | sustituido por `src/shared/crm-students.js` (Task 11) | Task 8 |
| `src/tools/seguimiento/renderer/*` | `src/tools/seguimiento/renderer/*` (capa móvil al final de `style.css`) | Task 8 |
| `test/seguimiento.test.js` | `test/seguimiento.test.js` (adaptado) | Task 8 |
| `src/tools/ejercicios/{logic.js,pack.js,history.js,documents.js}` | `src/tools/ejercicios/` (ESM) | Task 9 |
| piezas SVG de board-video (GPL-3.0) | `src/tools/ejercicios/pieces.js` (como `<symbol>`, licencia en la cabecera) | Task 9 |
| `src/tools/ejercicios/preload.js` + `renderer/*` | `src/tools/ejercicios/adapter.js`, `renderer/*` | Task 9 |
| `test/ejercicios.test.js` | `test/ejercicios.test.js` + `test/fixtures/ejercicios/puzzles.js` | Task 9 |
| `src/shared/tool.css` (sin la barra lateral) | `src/shared/tool.css` (antes copiado en cada herramienta; unificado en Task 11) | Tasks 6–9, 11 |
| `src/shared/pdf/index.js` (`esc`, CSS A4) y `src/shared/util.js` (`slug`) | `src/shared/pdf-base.js` (+ `@page` y `tfoot`; unificado en Task 11) | Tasks 6–9, 11 |
