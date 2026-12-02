# Publicar Chedex Profesores (Android)

Nada de esto se hace sin que lo pida el responsable del proyecto. Publicar deja el APK al alcance de los profesores y cambia la web.

## Clave de firma

- Carpeta: `C:\Users\tomih\.chedex-keys\` (fuera de los repositorios).
  - `chedex-profesores.keystore`: almacén de claves (alias `chedex`, RSA 4096, válido 10 000 días).
  - `keystore.properties`: `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. Las contraseñas solo están ahí; no se copian a ningún otro sitio.
  - `chedex-profesores-certificado-publico.pem`: certificado público (para Google Play Console, si algún día se usa).
- Huella SHA-256 del certificado: `6D:FB:34:62:5B:B3:4F:5A:16:A3:31:0A:13:2E:A2:6B:43:9E:ED:28:94:F9:EC:87:2F:D0:4C:46:AC:0D:C1:E3`.
- `android/app/build.gradle` lee `~/.chedex-keys/keystore.properties` (u otra ruta en la variable de entorno `CHEDEX_KEYSTORE_PROPERTIES`). Lee el archivo tal cual, así que las rutas de Windows con `\` funcionan. Si falta, `assembleRelease` y `bundleRelease` se detienen con «Falta la firma de release». No hay APK ni AAB sin firmar ni firmado con la clave de depuración.
- **Guarda una copia del keystore y de `keystore.properties`** fuera de este equipo, por ejemplo en un USB cifrado o en un gestor de contraseñas. Si se pierden, el siguiente APK no se podrá instalar encima del anterior: cada profesor tendría que desinstalar la app, y perdería sus datos.
- Nunca subas `*.keystore`, `*.jks` ni `keystore.properties` a un repositorio (`.gitignore` ya excluye `*.keystore`, `*.jks` y `*.apk`).

## Compilar el APK de release

En PowerShell, en la raíz del repo:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
npm test
npm run android:release
& "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat" verify --print-certs Chedex-Profesores-Android.apk
```

- `npm run android:release` = `build:web` + `npx cap sync android` + `gradlew assembleRelease` y copia el resultado a `Chedex-Profesores-Android.apk` en la raíz.
- `apksigner` debe decir `Verifies` y `CN=Chedex Profesores, O=Chedex, C=ES` con la huella de arriba.
- `npx cap sync` cambia los finales de línea de `android/app/capacitor.build.gradle` y `android/capacitor.settings.gradle`. No hay que subir esos cambios: `git checkout -- android/app/capacitor.build.gradle android/capacitor.settings.gradle`.
- Antes de publicar, repasa `docs/pruebas-manuales.md` con el APK de release.

## Compilar el AAB para Google Play

```powershell
npm test
npm run android:aab
git checkout -- android/app/capacitor.build.gradle android/capacitor.settings.gradle
& "$env:JAVA_HOME\bin\keytool.exe" -printcert -jarfile Chedex-Profesores-Android.aab
```

- `npm run android:aab` = `build:web` + `npx cap sync android` + `gradlew bundleRelease`, firmado con la misma clave, y copia el resultado a `Chedex-Profesores-Android.aab` en la raíz (`.gitignore` excluye `*.aab`).
- `keytool` debe mostrar la huella SHA-256 de arriba. En Play Console esa clave queda como clave de subida.
- La versión de Play no se autoactualiza: no hay botón «Buscar actualizaciones»; las actualizaciones llegan por Google Play.
- Textos de la ficha, respuestas de formularios y gráficos: `docs/play/`.

## Versiones

- `android/app/build.gradle`: `versionName` (visible) y `versionCode` (entero que debe **subir** en cada APK publicado; Android rechaza una versión inferior). La primera es `1.0.0` / `1`.
- Etiqueta de GitHub `v<versionName>`.

## Publicar la release en GitHub

El enlace de descarga del Launcher (web de Chedex, Task 4) apunta a
`https://github.com/Andres-L1/chedex-profesores/releases/latest/download/Chedex-Profesores-Android.apk`,
así que el archivo debe llamarse exactamente `Chedex-Profesores-Android.apk` y la release no puede ser borrador ni preliminar.

```powershell
git push origin feat/profesores-v1   # o la rama fusionada en main
gh release create v1.0.0 Chedex-Profesores-Android.apk --repo Andres-L1/chedex-profesores --title "Chedex Profesores 1.0.0" --notes "Primera versión para Android: CRM, Torneos, Ejercicios y Seguimiento."
```

Hasta que exista esa release, el enlace del Launcher da 404.

## Desplegar la web (repo CHEDEX)

Los cambios de Task 4 (`server/launcher-api.js` y sus pruebas, en `C:\Users\tomih\Desktop\CHEDEX`) siguen **sin commit ni despliegue**. Cuando se pida:

1. En `CHEDEX`: `npm test` (o al menos `node --test test/launcher-api.test.js test/launcher-ui.test.js`) y `npm run check`.
2. Commit de esos archivos.
3. `npm run deploy:check` (simulación de `wrangler`) y después `npm run deploy`.
4. Comprueba que la descarga Android del panel (rol profesor o admin) redirige al APK de la release.

Publica la release antes de desplegar la web. Si no, los profesores verán un enlace roto.
