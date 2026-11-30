// Exportar e importar archivos en el móvil. Solo funciona en el dispositivo (Capacitor y DOM): no se prueba en node.
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

// Escribe el archivo en la caché de la app y abre la hoja «Compartir» de Android (guardar en Archivos, Drive, correo…).
// mime no se pasa: Android lo deduce de la extensión del nombre. Otros errores se lanzan para que el adaptador los traduzca.
export async function exportFile(name, text, mime) {
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title: name, files: [uri] });
  } catch (e) {
    if (/cancel/i.test(String(e && e.message))) return { ok: false, canceled: true };
    throw e;
  }
  return { ok: true };
}

// Selector de archivos del sistema con un input oculto. null si se cancela.
export function pickFile(accept = '') {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept, hidden: true });
    const done = (v) => { input.remove(); resolve(v); };
    input.addEventListener('cancel', () => done(null));
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (!f) return done(null);
      f.text().then((text) => done({ name: f.name, text }), () => { input.remove(); reject(new Error('No se pudo leer el archivo elegido.')); });
    });
    document.body.append(input);
    input.click();
  });
}
