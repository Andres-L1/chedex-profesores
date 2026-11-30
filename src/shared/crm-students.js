// Chedex · lectura mínima y SOLO de lectura de los alumnos del CRM (crm/crm.json del almacenamiento) para otras herramientas.
// Copiada de Cue/src/shared/crm-students.js. No usa código del CRM ni toca su archivo. Devuelve únicamente
// { id, name, rating, lichess } de los alumnos activos: nunca contacto, notas, objetivos ni cobros.
export const EMPTY = 'No hay alumnos del CRM en este equipo.';
export const CRM_FILE = 'crm/crm.json'; // createStore({ dir: 'crm', name: 'crm' })
const LICHESS = /^[A-Za-z0-9_-]{2,30}$/;

export async function readCrmStudents(storage) {
  let data;
  try { data = JSON.parse(await storage.read(CRM_FILE)); } catch { throw new Error(EMPTY); } // dañado o ilegible
  const list = data && Array.isArray(data.students) ? data.students : []; // falta → JSON.parse(null) = null
  const out = [];
  for (const s of list) {
    if (!s || typeof s !== 'object' || s.active === false) continue;
    const name = typeof s.name === 'string' ? s.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const id = typeof s.id === 'string' ? s.id.slice(0, 80) : ''; // Seguimiento guarda por 'crm:<id>'
    const lvl = typeof s.level === 'string' ? s.level.trim() : typeof s.level === 'number' ? String(s.level) : '';
    const rating = /^\d{1,4}$/.test(lvl) ? Number(lvl) : null; // «1450» → 1450; «Principiante» → null
    const lichess = typeof s.lichess === 'string' && LICHESS.test(s.lichess.trim()) ? s.lichess.trim() : '';
    out.push({ id, name, rating, lichess });
  }
  if (!out.length) throw new Error(EMPTY);
  return out;
}
