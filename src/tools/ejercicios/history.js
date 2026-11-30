// Ejercicios: ids de problemas ya usados en fichas (ejercicios/history.json), para «no repetir». Máximo 2000, los más recientes.
import { DIR } from './pack.js';

export const MAX = 2000;
const FILE = `${DIR}/history.json`;

export async function load(storage) {
  try {
    const ids = JSON.parse(await storage.read(FILE));
    return Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
}

export async function add(storage, ids) {
  const set = new Set(await load(storage));
  for (const id of ids) { set.delete(id); set.add(id); } // reusado pasa a ser el más reciente
  await storage.write(FILE, JSON.stringify([...set].slice(-MAX)));
}

export async function clear(storage) { await storage.remove(FILE); }
