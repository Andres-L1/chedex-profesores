# Chedex Profesores (Android)

App Android (Capacitor) con las herramientas de Chedex para profesores. Diseño y plan en `docs/`.

## Requisitos (Windows)

- Node.js 24 y npm.
- Android Studio instalado. Se usa desde la línea de comandos:
  - `JAVA_HOME` = `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot` (JDK 21 Temurin; el plugin de archivos de Capacitor lo exige y el JDK 25 de Android Studio no sirve).
  - `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk`.
  - Gradle descarga solo lo que falte del SDK (plataforma 36, build-tools 35) si las licencias están aceptadas.
    Si no, aceptarlas con el gestor del SDK de Android Studio (SDK Manager).

En PowerShell, para la sesión actual:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
```

## Comandos

- `npm install` — dependencias.
- `npm test` — pruebas (`node --test`, archivos `test/**/*.test.js`).
- `npm run build:web` — genera `www/`: empaqueta con esbuild cada `src/**/entry.js` y `src/shell/shell.js`,
  y copia HTML, CSS, fuentes e imágenes con la misma ruta relativa a `src/`.
  `www/index.html` redirige a `shell/index.html`.
- `npm run android:debug` — `build:web` + `npx cap sync android` + `gradlew assembleDebug`.
  Resultado: `android/app/build/outputs/apk/debug/app-debug.apk`.
- `npm run android:release` — igual con `assembleRelease`, firmado con la clave de `~/.chedex-keys/` (fuera del repo).
  Resultado: `Chedex-Profesores-Android.apk` en la raíz. Ver `docs/publicar.md` y `docs/pruebas-manuales.md`.
- `npm run android:aab` — igual con `bundleRelease` (Google Play). Resultado: `Chedex-Profesores-Android.aab` en la raíz.

## Probar en el emulador

```bash
"$ANDROID_HOME/emulator/emulator" -list-avds
"$ANDROID_HOME/emulator/emulator" -avd Medium_Phone_API_37.0
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n app.chedex.profesores/.MainActivity
```

## Notas

- El wrapper de Gradle está en 9.1.0 (Capacitor trae 8.14.3, que no arranca con el JDK 25 de Android Studio).
- Nunca subir `*.keystore`, `*.jks`, `local.properties` ni contraseñas.

## Avisos de clase (CRM)

- Se programan como notificaciones de Android (`@capacitor/local-notifications`), así que suenan con la app cerrada y se conservan tras reiniciar el móvil. Se reprograman al abrir el CRM y tras cada cambio (`src/tools/crm/reminders.js`).
- Aviso `notifyMinutes` antes de cada clase programada (hasta 60 días) y resumen a las 8:00 de cada uno de los próximos 14 días con clases; como máximo 200 avisos, los más próximos. `notifyMinutes` = 0 desactiva ambos, como en el Launcher.
- **Riesgo:** el texto del aviso y del resumen se calcula al programar. Cualquier cambio hecho en la app lo reprograma, pero si el profesor no abre la app durante días el plan no se renueva: el resumen puede quedar desfasado respecto a lo que se esperaba (p. ej. tras cambiar la hora del móvil o de zona horaria) y, pasados 14 días, deja de haber resúmenes (60 días para los avisos de clase) hasta que se abra el CRM.
- Alarmas exactas: `USE_EXACT_ALARM` (Android 13+) y `SCHEDULE_EXACT_ALARM` (Android 12). Si faltan, los avisos se programan sin exactitud (pueden llegar unos minutos tarde) y Ajustes del CRM lo indica con un botón para permitirlas.
