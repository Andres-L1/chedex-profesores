// HTML → PDF A4 con el plugin nativo PdfPrint (WebView + PrintDocumentAdapter) y hoja «Compartir».
// Las rutas relativas del HTML se resuelven contra https://localhost/ (raíz de www/).
import { registerPlugin } from '@capacitor/core';

const PdfPrint = registerPlugin('PdfPrint');

export async function htmlToPdf(html, fileName) {
  try {
    await PdfPrint.htmlToPdf({ html, fileName });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'No se pudo generar el PDF.' };
  }
}
