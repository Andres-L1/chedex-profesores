# Chedex Profesores (Android) · diseño · 2026-11-30

## Intención
Llevar las herramientas de profesor del Launcher (CRM, Torneos, Seguimiento, Ejercicios) a una app Android: **Chedex Profesores**. Es la primera de dos apps móviles; la otra, **Chedex Creadores** (tablero-vídeo, carrusel, teleprompter), vendrá después y queda fuera de este diseño. iOS llegará cuando el usuario compre la licencia de Apple: el diseño no debe cerrarle esa puerta.
Por qué: los profesores quieren llevar agenda, alumnos, torneos y seguimiento en el móvil con el mismo comportamiento que en el PC.

## Decisiones del usuario
- Enfoque **Capacitor**: se envuelve el HTML/JS actual en una app Android; no se reescribe en nativo ni en Tauri.
- Los datos del móvil **empiezan de cero** y son propios del dispositivo. No hay sincronización ni nube. El traspaso PC↔móvil es manual, con los archivos JSON de copia de seguridad. La cuenta de Lichess del alumno es la misma en ambos.
- La app debe funcionar **como en el PC**, adaptada a pantalla táctil. Navegación: **menú inferior** para las secciones principales y **menú hamburguesa** para el resto.
- **Repo propio** para la app (no dentro de `Cue`), y descarga del APK desde `chedex.app` solo para rol profesor/admin. Avisos de clase con la app cerrada.
- Android primero; iOS más adelante.
- El usuario no maneja Android Studio (lo tiene instalado): compila y prueba el equipo de agentes, el usuario solo instala el APK.

## Objetivos
- Mismas funciones que en PC para las 4 herramientas de profesor, salvo lo listado como no-objetivo.
- **Formato de datos idéntico al del PC**: una copia exportada en el Launcher se importa en el móvil y al revés (`crm.json`, torneos, `seguimiento.json`, misma `version`, mismos campos opcionales conservados).
- **Proyecto independiente del Launcher** (decisión del usuario): del Launcher solo se toma el diseño y la estética de Chedex. La app móvil tiene su propio código y evoluciona por su cuenta; ningún enlace vivo con `Cue`.
- Interfaz usable con una mano en un móvil de ~360 px de ancho.
- Funciona sin conexión (salvo Lichess y la descarga de la base de problemas).

## No-objetivos
- Sincronización, cuentas, nube o servidor propio.
- iOS, Chedex Creadores, la migración a Rust/Tauri, publicar en Play Store (por ahora).
- La ventana de proyección de Torneos (no tiene sentido en un móvil).
- Diseños específicos de tableta (basta con que escale).

## Antiobjetivos (fracaso aunque funcione)
- Cambiar el comportamiento o los datos del Launcher de escritorio.
- Depender del repo del Launcher en tiempo de compilación o de ejecución (submódulo, copia automática, importaciones de `Cue`).
- Copias de seguridad que no se puedan abrir en el PC.
- Perder datos del profesor en una actualización o con un archivo dañado (se mantiene la política actual: apartar el archivo dañado, copia «previa» antes de importar/restaurar).

## Restricciones
- Español; sin scripts inline (CSP); el fallo se muestra como `{ ok:false, error }` igual que ahora.
- Todo lo que hoy depende de Electron necesita equivalente móvil: IPC (`window.crm`, `window.torneos`, `window.seguimiento`, `window.ejercicios`), guardado en disco con copias diarias/previas, PDF (hoy `printToPDF` de Electron), avisos de clase, diálogos de exportar/importar, abrir enlaces.
- Cada herramienta tiene un contrato escrito en el `preload.js` (API, formas de datos): el adaptador móvil lo cumple con los mínimos cambios de pantalla (ver «Llamadas del equipo»).

## Enfoques considerados
- **A. Capacitor (elegido).** Parte de la lógica y pantallas actuales (copia única); un adaptador JS sustituye al IPC. Lo caro es adaptar la interfaz a móvil y los PDF. Un solo código sirve para iOS después.
- B. Tauri 2 móvil: encaja con la idea de Rust, pero pide Rust+NDK, es menos maduro en móvil y la lógica seguiría en JS. Descartado.
- C. Kotlin nativo: mejor tacto, pero reescribir todo y repetirlo en iOS. Descartado.
- D. PWA: sin Play Store, pero avisos y archivos muy limitados. Descartado.

## Diseño (partes que fija el equipo)
- **Dónde:** repo propio y público `Andres-L1/chedex-profesores`, en `C:\Users\tomih\Desktop\chedex-profesores`. Contiene todo el código de la app: pantallas, lógica, shell de Capacitor, adaptador y compilación del APK.
- **Punto de partida (llamada del equipo, interpretación de «independiente»):** una **copia única** de la lógica y las pantallas necesarias desde `Cue`, hecha a mano al empezar y con el commit de origen anotado en un archivo de notas. A partir de ahí el código es de este repo y se adapta a móvil libremente. No hay submódulo, ni script de sincronización, ni dependencia de `Cue`. Consecuencia: los arreglos que se hagan en el Launcher no llegan solos al móvil.
- **Diseño y estética:** se toman de Chedex (colores, tipografías, logo, estilos `theme.css`/`ui.js`), adaptados a táctil.
- **Adaptador:** módulos JS por herramienta que dan a las pantallas la misma API que tenía `preload.js` (guardado, mutaciones, validación, copias) sobre el almacenamiento privado de la app. Los datos viven en archivos JSON.
- **Copias:** exportar con «Compartir» de Android y importar con el selector de archivos, con el mismo nombre de archivo que el PC; copias diarias y «previas» como hoy.
- **Navegación:** barra inferior (secciones principales de cada herramienta) + hamburguesa (resto, cambio de herramienta, copias, ajustes).
- **Sin roles ni acceso:** la app es solo de profesor; no incluye selector cliente/profesor/admin ni el flujo de actualización obligatoria del Launcher.
- **Avisos de clase (decisión del usuario):** deben sonar **con la app cerrada**. Notificaciones programadas de Android: N minutos antes de cada clase (`notifyMinutes`) y un resumen diario a las 8:00 (llamada del equipo, ajustable). Se reprograman tras cada cambio de clases y tras reiniciar el móvil. Piden el permiso de notificaciones y el de alarmas exactas (Android 12+); sin este último pueden llegar unos minutos tarde.
- **Distribución (decisión del usuario):** el APK se descarga desde la web `chedex.app`, solo para usuarios con rol `profesor` o `admin`, igual que los instaladores actuales del Launcher (`server/launcher-api.js`: `downloads` según acceso y redirección a la release). Hay que añadir un destino «Android» con ese filtro de rol en el repo web `CHEDEX`. Las releases del repo móvil deben poder descargarse por la redirección: el repo tendría que ser público al publicar (como `Cue`, que hoy es público) o la web servir el archivo por otro medio; se decide al publicar. Play Store queda para más adelante.
- **Versión propia:** la app móvil tiene su línea de versiones (empieza en 1.0.0), separada del Launcher.

## Llamadas del equipo (a revisar; no las decidió el usuario)
- **Separación total del escritorio (decisión del usuario, regla firme):** `Cue` no se modifica nunca desde este proyecto: ni código, ni tests, ni versiones, ni `latest.yml`, ni el auto-update. Versiones y releases del móvil, independientes de las del Launcher. El único punto de contacto es la web `CHEDEX` (destino «Android» en `server/launcher-api.js`), que no puede alterar las descargas actuales del Launcher ni quién las ve.
- **Copias más nuevas:** la misma regla que el PC: versión de datos > 1 se rechaza como «más nueva»; los campos desconocidos se conservan al leer, guardar e importar.
- **ID y firma:** ID de aplicación `app.chedex.profesores` (no puede cambiar nunca). La clave de firma se genera fuera de los repositorios (carpeta personal del usuario) y el usuario debe guardar una copia: si se pierde, el siguiente APK no se instala sobre el anterior y hay que desinstalar, lo que borra los datos del móvil.
- **Actualizaciones de la app:** v1.0 se reinstala a mano descargando el APK nuevo de la web (la firma es la misma, así que se instala encima y conserva los datos); avisar de versión nueva desde la app queda para después.

## Lo que se deja al constructor
- Cómo generar los PDF (informes, hojas de ejercicios, recibos, carteles, actas): librería JS o impresión del WebView; deben conservar el contenido y la estética actuales.
- Estrategia exacta de adaptación responsive de cada pantalla y qué secciones van en la barra inferior.
- Cómo guardar la base de problemas de Ejercicios en el móvil (descarga opcional, tamaño).
- Herramientas de compilación y prueba (JDK, SDK, emulador), orden de las herramientas, tests.
- `.ics` y CSV: salida mediante «Compartir».

## Sin verificar
- El traspaso de contexto decía que `Cue` es privado; `gh` indica que es **público** (y por eso la redirección de descargas de la web funciona). El usuario hizo público el repo móvil el 2026-11-30, así que las releases se podrán descargar por la redirección de la web. Nunca se sube al repo la clave de firma ni contraseñas.
- Que Lichess responda bien desde el WebView (la API admite CORS; Capacitor trae cliente HTTP propio).
- Estado real del JDK/SDK de Android en este equipo.
- Que el usuario tenga un móvil Android para probar el APK (si no, solo emulador).
