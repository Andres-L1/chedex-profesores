// Seguimiento: lector mínimo y SOLO de lectura de crm/crm.json (nunca lo escribe ni usa código del CRM).
// Portado de Cue/src/tools/seguimiento/crm-reader.js sobre el almacenamiento de la plataforma. No usa readCrmStudents
// de src/shared porque esa no da el id, y aquí hace falta: usuarios, caché y objetivos se guardan por 'crm:<id>'.
// Devuelve únicamente { id, name, lichess } de los alumnos activos. Sin archivo o dañado → [] (siguen los manuales).
import { CRM_FILE } from '../../shared/crm-students.js';

const LICHESS = /^[A-Za-z0-9_-]{2,30}$/;

export async function readCrmStudents(storage) {
  let data;
  try { data = JSON.parse(await storage.read(CRM_FILE)); } catch { return []; }
  const out = [];
  for (const s of data && Array.isArray(data.students) ? data.students : []) {
    if (!s || typeof s !== 'object' || s.active === false) continue;
    const id = typeof s.id === 'string' && s.id ? s.id.slice(0, 80) : '';
    const name = typeof s.name === 'string' ? s.name.trim().slice(0, 80) : '';
    if (!id || !name) continue;
    const lichess = typeof s.lichess === 'string' && LICHESS.test(s.lichess.trim()) ? s.lichess.trim() : '';
    out.push({ id, name, lichess });
  }
  return out;
}
