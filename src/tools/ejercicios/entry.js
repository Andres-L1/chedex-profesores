// Ejercicios · página del móvil: ui.js (window.ChedexUI), window.ejercicios sobre el almacenamiento de la app,
// barra inferior (mountNav) y después la interfaz de Cue (renderer/app.js), que usa las tres cosas al arrancar.
import '../../shared/ui.js';
import { capacitorStorage } from '../../platform/storage.js';
import { mountNav } from '../../shared/nav.js';
import { createEjerciciosApi } from './adapter.js';

const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
window.ejercicios = createEjerciciosApi({ storage: capacitorStorage });
// app.js escucha «nav:select» y llama a select()/setBadge() al pintar (sustituye a la barra lateral de Cue).
window.ejerciciosNav = mountNav({
  title: 'Ejercicios',
  tabs: [
    { id: 'ficha', label: 'Nueva ficha', icon: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h3v3H8zM13 13h3v3h-3z"/>') },
    { id: 'base', label: 'Base', icon: svg('<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>') },
  ],
  onSelect: (id) => document.dispatchEvent(new CustomEvent('nav:select', { detail: id })),
  onBack: () => window.ejerciciosBack?.() ?? false,
});
import('./renderer/app.js'); // después de definir window.ejercicios (los import estáticos se evaluarían antes)
