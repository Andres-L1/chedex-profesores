import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

// DOM simulado antes de cargar ui.js (IIFE que expone window.ChedexUI).
const dom = parseHTML('<!doctype html><html><body></body></html>');
globalThis.document = dom.document;
globalThis.window = dom.window;
globalThis.Node = dom.window.Node;
await import('../src/shared/ui.js');
const { busy, viewIn } = window.ChedexUI;

const button = () => { const b = document.createElement('button'); document.body.append(b); return b; };
const idle = (b) => !b.disabled && !b.hasAttribute('aria-busy') && !b.classList.contains('is-busy');

test('busy marca el botón mientras corre fn, lo restaura y devuelve su resultado', async () => {
  const b = button();
  let release;
  const p = busy(b, () => {
    assert.ok(b.disabled);
    assert.equal(b.getAttribute('aria-busy'), 'true');
    assert.ok(b.classList.contains('is-busy'));
    return new Promise((r) => { release = r; });
  });
  assert.ok(b.disabled, 'sigue ocupado mientras la promesa no termina');
  release(42);
  assert.equal(await p, 42);
  assert.ok(idle(b));
});

test('busy restaura el botón y propaga el error si fn lanza (síncrona o asíncrona)', async () => {
  const b = button();
  await assert.rejects(busy(b, () => { throw new Error('falla'); }), /falla/);
  assert.ok(idle(b));
  await assert.rejects(busy(b, async () => { throw new Error('falla2'); }), /falla2/);
  assert.ok(idle(b));
});

test('una segunda llamada mientras está ocupado no ejecuta fn otra vez', async () => {
  const b = button();
  let runs = 0, release;
  const p1 = busy(b, () => { runs++; return new Promise((r) => { release = r; }); });
  assert.equal(await busy(b, () => { runs++; }), undefined);
  assert.equal(runs, 1);
  release('ok');
  assert.equal(await p1, 'ok');
  await busy(b, () => { runs++; });
  assert.equal(runs, 2, 'libre otra vez al terminar');
});

test('busy no falla si el botón se desconecta durante fn y conserva un disabled previo', async () => {
  const b = button();
  await busy(b, () => { document.body.replaceChildren(); });
  assert.ok(!b.isConnected);
  assert.ok(idle(b));
  const d = button();
  d.disabled = true;
  await busy(d, () => {});
  assert.ok(d.disabled, 'vuelve a como estaba');
  assert.ok(!d.classList.contains('is-busy'));
});

test('viewIn pone la clase de entrada y la reinicia', () => {
  const v = document.createElement('div');
  assert.equal(viewIn(v), v);
  assert.ok(v.classList.contains('view-in'));
  viewIn(v);
  assert.equal(v.className, 'view-in');
  assert.equal(viewIn(null), null);
});
