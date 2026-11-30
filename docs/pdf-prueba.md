# Prueba de PDF (2026-11-30)

## Opción elegida: A · plugin nativo

- `android/app/src/main/java/app/chedex/profesores/PdfPrintPlugin.java` (plugin Capacitor `PdfPrint`, registrado en `MainActivity`): carga el HTML en un `WebView` fuera de pantalla con `loadDataWithBaseURL("https://localhost/")`, sirve sus recursos (fuentes, imágenes) con el servidor local de Capacitor (`www/`), sin JavaScript ni navegación; escribe un PDF A4 con `PrintDocumentAdapter` en `cache/pdf/` (borra los PDF anteriores) y abre la hoja «Compartir» (`ACTION_SEND`, `FileProvider`). Tiempo máximo 20 s.
- `android/app/src/main/java/android/print/PdfWriter.java`: llama a `onLayout`/`onWrite` sin diálogo de impresión. Está en el paquete `android.print` porque los constructores de los callbacks son `@hide` en el SDK.
- `src/platform/pdf.js`: `htmlToPdf(html, fileName)` → `{ ok:true }` o `{ ok:false, error }` (mensajes en español).
- Márgenes y pie: el plugin usa márgenes 0; el HTML los fija con `@page { size: A4; margin: … }` y el pie «chedex.app · página / total» con los recuadros `@bottom-left` / `@bottom-right` de `@page` (equivalente al `footerTemplate` de Electron).
- Las rutas relativas del HTML se resuelven contra `https://localhost/`: `../../shared/fonts/…` de Cue → `/shared/fonts/…` (copiadas a `src/shared/fonts/`).

## Cómo repetirla

1. `npm run android:debug`, instalar el APK en el emulador o dispositivo y abrir la app.
2. `node scripts/pdf-prueba.mjs` (adb en PATH): manda por DevTools del WebView el documento de prueba al plugin y muestra `{ ok, ms }`.
3. Sacar el archivo: `adb exec-out run-as app.chedex.profesores cat cache/pdf/prueba-60-filas.pdf > prueba.pdf`.

Documento: CSS de `Cue/src/shared/pdf/index.js` (cabecera oscura con borde naranja, tarjetas, tabla con `tr { break-inside: avoid }`, etiquetas de color, importes negativos en rojo, `tfoot`), 60 filas; una de cada 7 tiene dos líneas.

## Resultado (emulador `Medium_Phone_API_37.0`, Android 37, APK de depuración)

| Criterio | Resultado |
|---|---|
| A4 | Sí: 3 páginas, `MediaBox [0 0 594.96 841.92]` pt. |
| Filas sin partir | Sí: cortes entre las filas 20/21 y 47/48; filas de dos líneas enteras. La cabecera de la tabla se repite en cada página. |
| Colores | Sí: cabecera negra y naranja, etiquetas, negativos en rojo, bordes. |
| Fuente | Sí: DM Sans incrustada en 3 pesos (`/BaseFont …+DMSans` ×3). |
| Tiempo ≤ 3 s | Sí: 215 ms la primera vez tras abrir la app; 93–114 ms en 7 repeticiones (medido en JS, desde la llamada hasta que se abre «Compartir»). |
| Abre en un visor | Sí: 64 673 bytes, `%PDF-1.4`, renderizado completo con pdf.js. La hoja «Compartir» muestra `prueba-60-filas.pdf` (Quick Share, Imprimir, Drive…). |
| Pie con número de página | Sí: «chedex.app» y «1 / 3», «2 / 3», «3 / 3». |

Observación: el `tfoot` («Total») se repite al pie de cada página, igual que en Chromium/Electron; si un informe no lo quiere, usar una fila normal al final.
