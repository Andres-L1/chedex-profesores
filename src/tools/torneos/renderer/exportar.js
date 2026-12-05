// Torneos: exportar (PDF y CSV) y copias de seguridad: proyeccion.js de Cue sin la proyección. Cuelga de window.TorneosApp (app.js).
// En el móvil cada archivo sale por la hoja «Compartir» de Android (guardar en Archivos, Drive, correo…).
(function () {
  const A = window.TorneosApp;
  const { h, fmt, notify, ask, api, ui, btn, act, call, render, deleteTournament } = A;

  // ----- Exportar y copias -----
  async function pdf(t, kind, round) {
    const r = await call(api.pdf({ kind, id: t.id, round }), null);
    if (r.ok) notify(`PDF listo: ${r.file.split(/[\\/]/).pop()}`);
  }
  async function csv(t) {
    const r = await call(api.csv({ id: t.id }), null);
    if (r.ok) notify(`Clasificación lista: ${r.file.split(/[\\/]/).pop()}`);
  }
  function exportar(t) {
    const doc = (title, desc, k, onclick, disabled) => h('div', { class: 'doc' }, h('b', { text: title }), h('small', { text: desc }), btn('Guardar', act(onclick), 'mini-btn', k, { disabled: disabled || null, 'aria-label': `Guardar ${title.toLowerCase()}` }));
    const rn = ui.docRound > 0 && ui.docRound <= t.rounds.length ? ui.docRound : t.rounds.length;
    return [
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', { text: 'Documentos' })),
        h('div', { class: 'docs' },
          doc('Cartel', 'Para colgar en el club o compartir: nombre, fecha, lugar, formato y ritmo.', 'x-cartel', () => pdf(t, 'cartel')),
          h('div', { class: 'doc' }, h('b', { text: 'Hoja de mesas' }), h('small', { text: 'Emparejamientos de una ronda para imprimir y anotar.' }),
            h('div', { class: 'row tight' },
              t.rounds.length ? h('div', { class: 'seg small', role: 'group', 'aria-label': 'Ronda de la hoja' }, t.rounds.map((x) => h('button', { type: 'button', text: `R${x.n}`, 'aria-label': `Ronda ${x.n}`, 'aria-pressed': String(x.n === rn), 'data-k': 'xr-' + x.n, onclick: () => { ui.docRound = x.n; render(); } }))) : null,
              btn('Guardar', act(() => pdf(t, 'mesas', rn)), 'mini-btn', 'x-mesas', { disabled: !t.rounds.length || null, 'aria-label': 'Guardar hoja de mesas' }))),
          doc('Clasificación', 'Puntos y desempates en el orden elegido.', 'x-clas', () => pdf(t, 'clasificacion'), !t.players.length),
          doc('Acta', 'Datos del torneo, clasificación y todos los resultados ronda a ronda, con espacio para firmas.', 'x-acta', () => pdf(t, 'acta'), !t.players.length),
          doc('Clasificación en CSV', 'Para abrirla en una hoja de cálculo.', 'x-csv', () => csv(t), !t.players.length))),
      backupPanel(),
      h('section', { class: 'panel danger-zone' }, h('h2', { text: 'Borrar torneo' }),
        h('p', { class: 'note-info', text: 'Borra el torneo con sus jugadores y resultados. Antes de borrarlo puedes exportar una copia de seguridad.' }),
        h('div', { class: 'row' }, btn('Borrar torneo…', act(() => deleteTournament(t)), 'btn small danger', 'x-del'))),
    ];
  }
  function backupPanel() {
    const list = h('div', { class: 'backups' }, h('p', { class: 'sub is-busy', text: 'Cargando copias…' }));
    async function load() {
      const r = await call(api.backup.list(), null, true);
      if (!r.ok) { list.replaceChildren(h('p', { class: 'form-error', text: r.error })); return; }
      if (!r.backups.length) { list.replaceChildren(h('p', { class: 'sub', text: 'Aún no hay copias automáticas. Se crea una con el primer cambio de cada día (se guardan las 7 últimas de cada tipo).' })); return; }
      list.replaceChildren(h('div', { class: 'scroll-x' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Copia' }), h('th', { text: 'Tipo' }), h('th', { class: 'num', text: 'Tamaño' }), h('th', { class: 'acts', text: '' }))),
        h('tbody', {}, r.backups.map((b) => h('tr', {},
          h('td', { text: fmt.stamp(b.date) }), h('td', { class: 'muted', text: b.kind === 'diaria' ? 'Diaria' : 'Antes de importar o restablecer' }), h('td', { class: 'num', text: fmt.size(b.size) }),
          h('td', { class: 'acts' }, btn('Restablecer', act(async () => {
            if (!(await ask({ title: '¿Restablecer esta copia?', text: 'Sustituye todos los torneos actuales por los de la copia. Antes se guarda una copia del estado actual.', ok: 'Restablecer', danger: false }))) return;
            const x = await call(api.backup.restore(b.name), 'Copia restablecida.');
            if (x.ok) load();
          }), 'mini-btn', 'bk-' + b.name, { 'aria-label': `Restablecer la copia del ${fmt.stamp(b.date)}` }),
          btn('Borrar', act(async () => {
            if (!(await ask({ title: '¿Borrar esta copia?', text: 'Se elimina solo esta copia automática. Tus torneos actuales no cambian.' }))) return;
            const x = await call(api.backup.delete(b.name), 'Copia borrada.');
            if (x.ok) load();
          }), 'mini-btn ghost danger-text', 'bkd-' + b.name, { 'aria-label': `Borrar la copia del ${fmt.stamp(b.date)}` }))))))));
    }
    setTimeout(load);
    return h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', { text: 'Copia de seguridad' }), btn('Actualizar', load, 'mini-btn ghost', 'bk-ref')),
      h('p', { class: 'warnbox', role: 'note' }, h('b', { text: 'La copia no está cifrada ' }), 'y puede contener nombres de menores. Guárdala en un lugar seguro y no la compartas. Incluye todos los torneos.'),
      h('div', { class: 'row' },
        btn('Exportar copia', act(async () => { const r = await call(api.backup.export(), null); if (r.ok) notify(`Copia lista: ${r.file.split(/[\\/]/).pop()}`); }), 'btn small', 'bk-exp'),
        btn('Importar copia…', act(async () => {
          if (!(await ask({ title: '¿Importar una copia?', text: 'Elegirás un archivo de copia de Torneos. Sustituirá a todos los torneos actuales; antes se guarda una copia del estado actual.', ok: 'Elegir archivo', danger: false }))) return;
          const r = await call(api.backup.import(), 'Copia importada.');
          if (r.ok) load();
        }), 'btn small ghost', 'bk-imp')),

      h('h3', { class: 'group-title', text: 'Copias automáticas' }), list);
  }

  A.pdf = pdf;
  A.csv = csv;
  A.backupPanel = backupPanel;
  A.TABVIEWS.exportar = exportar;
})();
