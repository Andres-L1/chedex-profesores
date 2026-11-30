// Almacenamiento de archivos de texto del almacenamiento privado de la app, con escritura atómica.
// createStorage(backend) pone la atomicidad sobre un backend mínimo:
//   readFile(p) → texto | null (no existe), writeFile(p, t) (crea carpetas), rename(de, a), deleteFile(p) (no falla si no existe),
//   readdir(dir) → nombres ([] si no existe).
// capacitorStorage usa @capacitor/filesystem (Directory.Data) y solo funciona en el móvil; memoryStorage() es para pruebas.
// Nunca registra datos en logs.

export function createStorage(b) {
  const bak = (p) => `${p}.bak`;
  return {
    // Si un corte dejó el archivo apartado a mitad del cambio (ver write), se lee el apartado.
    read: async (p) => (await b.readFile(p)) ?? (await b.readFile(bak(p))),

    // Temporal + renombrar. Si renombrar no pisa el existente (Android), se aparta el viejo como .bak, se renombra
    // y se borra el .bak: en ningún momento faltan a la vez el archivo viejo y el nuevo.
    async write(p, text) {
      const tmp = `${p}.tmp`;
      try {
        await b.writeFile(tmp, text);
        try { await b.rename(tmp, p); } catch {
          if ((await b.readFile(p)) !== null) { await b.deleteFile(bak(p)); await b.rename(p, bak(p)); }
          await b.rename(tmp, p);
        }
      } catch (e) {
        try { await b.deleteFile(tmp); } catch { /* el corte también impide limpiar */ }
        throw e;
      }
      try { await b.deleteFile(bak(p)); } catch { /* .bak sobrante de un corte anterior: se reintenta en la próxima escritura */ }
    },

    async remove(p) { await b.deleteFile(p); await b.deleteFile(bak(p)); },
    list: async (dir) => (await b.readdir(dir)).filter((n) => !/\.(tmp|bak)$/.test(n)),
  };
}

// Pruebas: archivos en un Map (compartible entre instancias para «reabrir la app»).
// failAfter: tras N operaciones de escritura (writeFile/rename/deleteFile) todas las siguientes fallan, como un corte.
// renameOverwrites: false imita a Android cuando renombrar sobre un archivo existente falla.
export function memoryStorage({ files = new Map(), failAfter = Infinity, renameOverwrites = true } = {}) {
  let ops = 0;
  const op = () => { if (ops++ >= failAfter) throw new Error('corte simulado'); };
  return createStorage({
    readFile: async (p) => files.get(p) ?? null,
    writeFile: async (p, t) => { op(); files.set(p, String(t)); },
    async rename(from, to) {
      op();
      if (!files.has(from) || (!renameOverwrites && files.has(to))) throw new Error('no se pudo renombrar');
      files.set(to, files.get(from));
      files.delete(from);
    },
    deleteFile: async (p) => { op(); files.delete(p); },
    readdir: async (dir) => [...files.keys()].filter((k) => k.startsWith(dir + '/') && !k.slice(dir.length + 1).includes('/'))
      .map((k) => k.slice(dir.length + 1)),
  });
}

// Móvil. El plugin se importa al usarlo para que node pueda cargar este módulo en las pruebas.
// No probado en node: sin emulador, se comprueba en el dispositivo.
const fsx = async () => import('@capacitor/filesystem');
const at = async (path) => { const { Directory } = await fsx(); return { path, directory: Directory.Data }; };
// Capacitor no da un código de «no existe» fiable: si falla y stat también, no existe; si stat funciona, el error es real.
async function orMissing(fn, path, missing) {
  try { return await fn(); } catch (e) {
    const { Filesystem } = await fsx();
    try { await Filesystem.stat(await at(path)); } catch { return missing; }
    throw e;
  }
}
export const capacitorStorage = createStorage({
  async readFile(path) {
    const { Filesystem, Encoding } = await fsx();
    return orMissing(async () => (await Filesystem.readFile({ ...(await at(path)), encoding: Encoding.UTF8 })).data, path, null);
  },
  async writeFile(path, data) {
    const { Filesystem, Encoding } = await fsx();
    await Filesystem.writeFile({ ...(await at(path)), data, encoding: Encoding.UTF8, recursive: true });
  },
  async rename(from, to) {
    const { Filesystem, Directory } = await fsx();
    await Filesystem.rename({ from, to, directory: Directory.Data, toDirectory: Directory.Data });
  },
  async deleteFile(path) {
    const { Filesystem } = await fsx();
    await orMissing(async () => Filesystem.deleteFile(await at(path)), path, undefined);
  },
  async readdir(dir) {
    const { Filesystem } = await fsx();
    return orMissing(async () => (await Filesystem.readdir(await at(dir))).files.map((f) => f.name), dir, []);
  },
});
