# Chedex Profesores (Android) · plan de implementación

> **Para agentes:** SUB-HABILIDAD OBLIGATORIA: usa superpowers:subagent-driven-development (agentes **Opus**, en paralelo donde el plan lo marca) o superpowers:executing-plans. Los pasos usan casillas `- [ ]`.

**Objetivo:** app Android «Chedex Profesores» con CRM, Torneos, Seguimiento y Ejercicios del Launcher, con el mismo comportamiento y datos compatibles, descargable desde chedex.app solo por profesores/admin.

**Arquitectura:** Capacitor (WebView) con páginas HTML por herramienta, empaquetadas con esbuild a `www/`. Un adaptador por herramienta define en la página la misma API que tenía `preload.js` (`window.crm`, `window.torneos`, `window.seguimiento`, `window.ejercicios`) sobre un almacén de datos en memoria que persiste en archivos JSON del almacenamiento privado de la app. Código **copiado una vez** de `Cue` (solo lectura) y a partir de ahí propio.

**Stack:** Capacitor (última estable al empezar; fijar la versión en `package.json`), `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/local-notifications`, `@capacitor/app`, esbuild, `node --test`, Gradle por línea de comandos con el JDK de Android Studio.

**Spec:** `docs/2026-11-30-profesores-android-design.md`

## Restricciones globales
- Repo de trabajo: `C:\Users\tomih\Desktop\chedex-profesores`. **Prohibido modificar `C:\Users\tomih\Desktop\Cue`** (solo leer/copiar). Anotar el commit de origen en `docs/origen-cue.md`.
- Único otro repo tocable: `C:\Users\tomih\Desktop\CHEDEX` (Task 4), sin alterar las descargas actuales del Launcher.
- Español en toda la interfaz y errores; errores a la interfaz como `{ ok:false, error }`; sin datos de usuario en logs; sin scripts inline (CSP).
- ID de aplicación `app.chedex.profesores`; versión inicial `1.0.0`; nombre del APK de release `Chedex-Profesores-Android.apk`.
- Formato de datos idéntico al del Launcher: `version` 1; versión > 1 se rechaza como «más nueva»; campos desconocidos se conservan al leer, guardar e importar; copias con el mismo nombre de archivo (`chedex-crm-copia-AAAA-MM-DD.json`, `chedex-torneos-copia-…`).
- Copias diarias (máx. 7) y «previas» (máx. 7); archivo dañado se aparta (`*.corrupt-…`), nunca se pisa.
- Avisos de clase con la app **cerrada**: N min antes (`settings.notifyMinutes`, 0 = sin avisos) y resumen diario a las 8:00 hora local.
- Menú inferior para las secciones principales + hamburguesa para el resto. Móvil objetivo ~360 px de ancho.
- Nunca subir al repo claves de firma, `keystore`, contraseñas ni `local.properties`.
- Publicar (release de GitHub, cambios en la web en producción) solo cuando el usuario lo pida.

## Foco de revisión
Entradas o fallos que el diseño implica y ninguna tarea cubriría sola; cada uno tiene su prueba en la tarea indicada.
1. Aviso programado de una clase que luego se borra, se mueve o se marca «hecha» no debe sonar (Task 10).
2. Importar una copia del Launcher con campos desconocidos, versión más nueva o JSON roto: conserva, rechaza o aparta sin perder los datos actuales (Task 2).
3. Corte a mitad de escritura (app cerrada por el sistema): el archivo anterior sigue íntegro (Task 2).
4. Barra inferior tapada por la navegación del sistema o el teclado, y botón «atrás» de Android que cierra la app en vez de volver (Task 5).
5. Sin conexión o Lichess con 429/404: mensaje claro y datos en caché intactos (Task 8).

---

### Task 1: Esqueleto, Capacitor y APK de depuración
**Files:** Create `package.json`, `capacitor.config.json`, `scripts/build-web.mjs`, `src/shell/index.html` (página mínima «Chedex Profesores»), `.gitignore` (`node_modules`, `www`, `android/app/build`, `*.keystore`, `local.properties`), `README.md` (cómo compilar), `docs/origen-cue.md`. Generado: `android/`.
**Interfaces:**
- Produces: `npm run build:web` (esbuild: empaqueta cada `src/**/entry.js` a `www/` y copia HTML/CSS/fuentes), `npm run android:debug` (build web + `npx cap sync android` + `gradlew assembleDebug`), `npm test` (`node --test test/`).
- [ ] Comprobar JDK y SDK: usar el JDK de Android Studio (`jbr`) y el SDK que traiga; si falta algo, instalarlo con el gestor del SDK por línea de comandos; anotar en README las rutas y variables (`JAVA_HOME`, `ANDROID_HOME`).
- [ ] `capacitor.config.json`: `appId` `app.chedex.profesores`, `appName` `Chedex Profesores`, `webDir` `www`, `plugins.CapacitorHttp.enabled: true`.
- [ ] `npx cap add android`; en `AndroidManifest.xml` permisos `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`; icono y nombre con el logo de Chedex (`Cue/src/shared/logo.png`, `Cue/build/icon.png`).
- [ ] Verificación: `npm run android:debug` termina con `BUILD SUCCESSFUL` y existe `android/app/build/outputs/apk/debug/app-debug.apk`; arrancarlo en un emulador (`avdmanager`/`emulator`) y comprobar con una captura que muestra la página. Si no hay dispositivo, documentarlo.
- [ ] Commit.

### Task 2: Plataforma y almacén de datos (paralelo con 3, 4 y 5)
**Files:** Create `src/platform/storage.js`, `src/platform/files.js`, `src/platform/store.js`, `src/shared/crm-students.js`; Test `test/store.test.js`, `test/storage.test.js`, copia adaptada de `Cue/test/json-store.test.js`.
**Interfaces:**
- Produces `storage.js`: `createStorage(backend)` con `read(path): Promise<string|null>`, `write(path, text): Promise<void>` (atómica: temporal + renombrar; si renombrar sobre existente falla en Android, borrar y renombrar sin dejar ventana sin datos), `remove(path)`, `list(dir): Promise<string[]>`; `capacitorStorage` (Filesystem, `Directory.Data`) y `memoryStorage()` (tests; con opción `failAfter` para simular corte).
- Produces `files.js`: `exportFile(name, text, mime?) → { ok:true } | { ok:false, canceled:true }` (archivo en caché + hoja «Compartir»); `pickFile(accept) → Promise<{ name, text } | null>` (input de archivo oculto).
- Produces `store.js`: `createStore({ storage, dir, name, logic, now?, ctx?, sort?, msgs })` → `load()`, `get()`, `mutate(m)`, `warning()`, `exportBackup() → { name, text }`, `importBackup(text)`, `listBackups()`, `restore(backupName)`, `deleteBackup(backupName)`. Mismas operaciones, nombres de copia y mensajes que `Cue/src/shared/json-store.js`, pero asíncronas con los datos en memoria (la mutación valida y cambia en memoria; la persistencia espera a terminar).
- Produces `crm-students.js`: `readCrmStudents(storage) → Promise<Array<{ name, rating|null, lichess }>>` (alumnos activos del CRM; sin archivo/dañado/vacío → error «No hay alumnos del CRM en este equipo.»), como `Cue/src/shared/crm-students.js`.
- [ ] Copiar `json-store.test.js` de Cue a `test/`, adaptarlo a async y a `memoryStorage`; ejecutarlo: debe fallar (módulo ausente).
- [ ] Implementar los tres módulos; el test pasa.
- [ ] Añadir pruebas del foco 2 y 3: `importBackup` conserva campos desconocidos, rechaza `version: 2`, rechaza JSON roto sin tocar los datos actuales y deja una «previa»; con `failAfter` el archivo anterior queda legible tras el fallo.
- [ ] `npm test` en verde; commit.

### Task 3: Prueba y capa de PDF (paralelo con 2, 4 y 5)
**Files:** Create `src/platform/pdf.js`, plugin Capacitor nativo `android/app/src/main/java/app/chedex/profesores/PdfPrintPlugin.kt` si se elige la opción A; Test manual documentado en `docs/pdf-prueba.md`.
**Interfaces:** Produces `htmlToPdf(html: string, fileName: string): Promise<{ ok:true } | { ok:false, error }>`: genera el PDF A4 y abre la hoja «Compartir» (sin `open`).
- [ ] Opción A (preferida): plugin nativo que carga el HTML en un `WebView` fuera de pantalla con base `https://localhost/` y lo escribe a PDF con `PrintDocumentAdapter`. Opción B (si A falla tras un intento razonable): `html2pdf.js`.
- [ ] Documento de prueba: usar el HTML y CSS de `Cue/src/shared/pdf/index.js` (cabecera oscura, tablas, fuentes DM Sans, colores de fondo) con una tabla de 60 filas.
- [ ] Criterios: A4; las filas no se parten entre páginas; colores y fuente conservados; tarda ≤ 3 s; el archivo abre en un visor. Comprobarlo en emulador o dispositivo y anotar el resultado y la opción elegida en `docs/pdf-prueba.md`.
- [ ] Commit.

### Task 4: Descarga Android en la web (repo CHEDEX; paralelo con 2, 3 y 5)
**Files:** Modify `C:\Users\tomih\Desktop\CHEDEX\server\launcher-api.js`, `public\launcher-ui.js` si hiciera falta; Test `test\launcher-api.test.js`, `test\launcher-ui.test.js`.
**Interfaces:** `builds.android = { label: 'Android', file: '.apk', asset: 'Chedex-Profesores-Android.apk', roles: ['profesor','admin'] }` con base `https://github.com/Andres-L1/chedex-profesores/releases/latest/download/`. `GET /api/launcher` devuelve en `downloads` solo los destinos permitidos para el rol; `GET /api/launcher/download/android` da 403 a `cliente`.
- [ ] Tests primero (fallan): `profesor` y `admin` ven Android; `cliente` no lo ve y recibe 403; los cuatro destinos actuales (Windows, Mac ×2, Linux) siguen igual para los tres roles; redirección a la URL de la release.
- [ ] Implementar el filtro por rol sin cambiar el orden ni la URL de los destinos existentes; la lista bloqueada del visitante sin acceso no muestra Android.
- [ ] `npm test` y `npm run check` en verde. **No hacer commit ni despliegue**: dejar el diff para revisión del usuario (la web no despliega sola: falta `CLOUDFLARE_API_TOKEN`).

### Task 5: Shell, tema móvil y navegación (paralelo con 2, 3 y 4)
**Files:** Create `src/shell/{index.html,shell.js,shell.css}`, `src/shared/{theme.css,ui.js,select.js,picker.js,logo.png,fonts/}` (copiados de Cue y adaptados), `src/shared/mobile.css`, `src/shared/nav.js`; Test `test/nav.test.js` (con DOM simulado o el arnés que se elija).
**Interfaces:** Produces `mountNav({ title, tabs: [{ id, label, icon }], menu: [{ id, label, icon, onClick }], onSelect(id) }) → { select(id), setBadge(id, n) }`: barra inferior con las `tabs` (máx. 4) y botón hamburguesa que abre un panel con `menu`; respeta `env(safe-area-inset-*)`; cada herramienta incluye siempre en `menu` «Todas las herramientas» (vuelve al shell). `shell.js` muestra el listado de las 4 herramientas (nombre, descripción y SVG de `manifest.js` de cada una en Cue) y navega a su página.
- [ ] Botón «atrás» de Android (`@capacitor/app` `backButton`): cierra panel/modal abiertos → vuelve de la herramienta al shell → solo entonces cierra la app. Prueba del foco 4 con el DOM simulado.
- [ ] `mobile.css`: tamaños táctiles ≥ 44 px, padding con `safe-area`, el teclado no tapa el campo con foco (`resize: body` en la config Android o `scrollIntoView`).
- [ ] Verificación: capturas del shell a 360×800 en emulador. Commit.

### Task 6: CRM (tras 2, 3 y 5; paralelo con 7, 8 y 9)
**Files:** Create `src/tools/crm/{logic/*,logic.js,documents.js,report.js,ics.js,adapter.js,entry.js}` y `src/tools/crm/renderer/*` (copia de Cue adaptada); Test copias adaptadas de `Cue/test/crm.test.js`, `crm-v151.test.js`, `crm-v152.test.js`, `test/crm-adapter.test.js`.
**Interfaces:** Consumes `createStore`, `exportFile`, `pickFile`, `htmlToPdf`, `mountNav`. Produces `window.crm` con **el mismo contrato** que el comentario de cabecera de `Cue/src/tools/crm/preload.js` (`get`, `save`, `position`, `openLink`, `backup.{export,import,list,restore}`, `report`, `sheet`, `receipt`, `ics`) y devuelve `Estado` igual. `adapter.js` exporta `createCrmApi({ storage, now? })` (testable en node) y `entry.js` lo asigna a `window.crm`. `.ics` y copias salen por `exportFile`; PDF por `htmlToPdf`; `openLink` con `@capacitor/browser`.
- [ ] Copiar la lógica y los tests de Cue; ejecutar: los tests de lógica pasan sin cambios de comportamiento.
- [ ] Test del adaptador (falla primero): `createCrmApi` con `memoryStorage` — `get` vacío; `save` de alumno y clase; `save` con `repeat` crea las clases; borrar serie con `scope`; `backup.export` produce el JSON de Cue; `backup.import` de una copia generada por el Launcher (fixture en `test/fixtures/`, generada con los tests de Cue) devuelve el mismo `data`.
- [ ] Interfaz: sustituir `<aside class="side">` por `mountNav`: barra inferior = Cuadro de mando, Agenda, Alumnos, Cobros; hamburguesa = Tareas, Plan de estudio, Recordatorios, Informes, Ajustes, Copias de seguridad, Todas las herramientas. Mantener `data-view` y la lógica de `app.js`; tablas anchas con desplazamiento horizontal o tarjetas; formularios `form()` a pantalla completa.
- [ ] Verificación: `npm test` en verde; flujo manual en emulador (crear alumno, clase repetida, exportar copia, informe PDF). Commit.

### Task 7: Torneos (paralelo con 6, 8 y 9)
**Files:** Create `src/tools/torneos/{engine/*,engine-adapter.js,logic.js,documents.js,adapter.js,entry.js}` y `renderer/*` (sin `proyeccion.js`); Test copias adaptadas de `Cue/test/torneos.test.js`, `torneos-engine.test.js`, `test/torneos-adapter.test.js`.
**Interfaces:** Produces `window.torneos` según el contrato de `Cue/src/tools/torneos/preload.js`, **sin** `projection.*` (ni `onProjectionClosed`). `crmStudents()` usa `readCrmStudents`; `pdf` (`cartel|mesas|clasificacion|acta`) por `htmlToPdf`; `csv` por `exportFile` (`;` y UTF-8 con BOM).
- [ ] Mismo ciclo: tests de lógica y motor copiados pasan; test del adaptador (crear torneo, añadir jugadores, generar ronda, resultado, deshacer, cerrar; importar copia del Launcher).
- [ ] Interfaz con `mountNav` (secciones principales de la barra inferior a criterio del constructor, máx. 4; el resto en hamburguesa). Quitar botones y avisos de proyección.
- [ ] Verificación en emulador: torneo suizo de 6 jugadores hasta cerrar y generar la clasificación en PDF. Commit.

### Task 8: Seguimiento (paralelo con 6, 7 y 9)
**Files:** Create `src/tools/seguimiento/{lichess.js,store.js,crm-reader.js,documents.js,adapter.js,entry.js}` y `renderer/*`; Test copias adaptadas de `Cue/test/seguimiento.test.js`, `test/seguimiento-adapter.test.js`.
**Interfaces:** Produces `window.seguimiento` según `Cue/src/tools/seguimiento/preload.js` (`list`, `refresh`, `addManual`, `setLichess`, `remove`, `setGoal`, `clearGoal`, `pdf`, `pdfClass`). Consumes `fetch` con `CapacitorHttp` (`https://lichess.org/api/user/<u>` y `/rating-history`; 429 espera `Retry-After`; 404 en el historial = cuenta sin historial). `crm-reader.js` lee el CRM con `readCrmStudents`.
- [ ] Tests primero (con `fetch` simulado): 429 con `Retry-After`, 404 de historial, red caída → `{ ok:false, error }` y la caché de `seguimiento.json` queda intacta (foco 5).
- [ ] Implementar y adaptar interfaz con `mountNav`; gráfico con ancho al contenedor.
- [ ] Verificación en emulador con una cuenta real de Lichess (conexión a internet). Commit.

### Task 9: Ejercicios (paralelo con 6, 7 y 8)
**Files:** Create `src/tools/ejercicios/{logic.js,pack.js,history.js,documents.js,adapter.js,entry.js}` y `renderer/*`; Test copias adaptadas de `Cue/test/ejercicios.test.js`, `test/ejercicios-adapter.test.js`.
**Interfaces:** Produces `window.ejercicios` según `Cue/src/tools/ejercicios/preload.js` (`state`, `download`, `cancel`, `remove`, `history.clear`, `students`, `preview`, `pdf`). La base de problemas se descarga de la misma URL que usa Cue (`chedex-puzzles` releases), se verifica tamaño y `sha256` antes de instalarla y se guarda en el almacenamiento de la app; lectura con `DecompressionStream('gzip')` sin cargar todo el archivo en memoria si es posible.
- [ ] Tests: base ausente o dañada = sin base; descarga incompleta no instala nada; `history` conserva máximo 2000 ids recientes.
- [ ] Verificación en emulador: descargar la base, generar una ficha con soluciones y sacar el PDF; anotar tamaño de la base y tiempo. Commit.

### Task 10: Avisos de clase con la app cerrada (tras 6)
**Files:** Create `src/tools/crm/reminders.js`; Modify `src/tools/crm/adapter.js` (llamar a la sincronización tras cada `save` y al `get`); Test `test/reminders.test.js`.
**Interfaces:** Produces `planNotifications(data, now: Date): Array<{ id: number, at: Date, title: string, body: string }>` (pura): por cada clase `programada` futura dentro de 60 días, aviso a `inicio − notifyMinutes` (sin aviso si `notifyMinutes` es 0 o la hora ya pasó), con el texto de `Cue/src/tools/crm/logic/notices.js` (`dueNotices`); más un resumen a las 8:00 de cada uno de los próximos 14 días con clases (texto de `todaySummary`); como máximo 200 avisos, los más próximos. `syncReminders(data): Promise<void>` cancela los pendientes propios y programa `planNotifications` con `@capacitor/local-notifications` (pide el permiso de notificaciones y el de alarmas exactas; sin este último, programa sin exactitud y lo indica en Ajustes del CRM).
- [ ] Tests primero: clase borrada, movida o marcada «hecha» desaparece del plan (foco 1); `notifyMinutes: 0`; clase pasada omitida; día con cambio de hora (DST) mantiene la hora local; tope de 200.
- [ ] Verificación en emulador: crear una clase para dentro de 2 minutos con aviso de 1, cerrar la app y comprobar que suena; reiniciar el emulador con avisos pendientes y comprobar que se conservan. Commit.
- [ ] Riesgo a documentar en README: el texto del resumen se calcula al programar; si el profesor no abre la app, puede quedar desfasado.

### Task 11: Firma, APK de release y revisión final (tras 6–10, y 4)
**Files:** Modify `android/app/build.gradle` (firma desde `~/.gradle/gradle.properties` o variables de entorno, nunca en el repo); Create `docs/publicar.md`, `docs/pruebas-manuales.md`.
- [ ] Generar el `keystore` **fuera de los repos** (`C:\Users\tomih\.chedex-keys\`), anotar la ruta en `docs/publicar.md` sin contraseñas, y **decir al usuario que guarde una copia**: sin ella el siguiente APK no se instala sobre el anterior.
- [ ] `npm run android:release` produce `Chedex-Profesores-Android.apk` firmado; verificar con `apksigner verify`.
- [ ] `docs/pruebas-manuales.md`: lista del flujo completo por herramienta, importar una copia real del Launcher, avisos con la app cerrada, rotación, botón atrás, sin conexión.
- [ ] Revisión de rama completa con un revisor independiente (Opus); comprobar que `git -C Cue status` sigue limpio y que `git diff` del repo web solo toca lo de Task 4.
- [ ] Commit. **No** publicar la release ni desplegar la web hasta que el usuario lo pida: `docs/publicar.md` describe `gh release create v1.0.0 Chedex-Profesores-Android.apk` y el despliegue de la web.

## Orden y paralelismo
Task 1 primero. Después en paralelo: 2, 3, 4, 5. Después en paralelo: 6, 7, 8, 9 (cada una solo toca su carpeta `src/tools/<x>/` y sus tests; si necesita cambiar un archivo compartido, lo comunica en vez de editarlo). Luego 10. Al final 11. Cada tarea en su rama o worktree; el supervisor revisa y fusiona.
