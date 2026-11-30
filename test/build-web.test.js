import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildWeb } from '../scripts/build-web.mjs';

test('buildWeb empaqueta entry.js y shell.js y copia recursos con sus rutas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'build-web-'));
  try {
    const src = join(dir, 'src'), out = join(dir, 'www');
    const put = (p, s) => { mkdirSync(join(src, p, '..'), { recursive: true }); writeFileSync(join(src, p), s); };
    put('shared/util.js', 'export const saludo = "hola-bundle";');
    put('tools/crm/entry.js', 'import { saludo } from "../../shared/util.js"; window.x = saludo;');
    put('shell/shell.js', 'document.title = "shell";');
    put('shell/index.html', '<p>Shell</p>');
    put('shared/fonts/a.woff2', 'f');
    put('shared/theme.css', 'body{}');
    put('shared/notes.txt', 'no');
    const r = await buildWeb(src, out);
    assert.equal(r.entries.length, 2);
    assert.match(readFileSync(join(out, 'tools/crm/entry.js'), 'utf8'), /hola-bundle/);
    assert.ok(existsSync(join(out, 'shell/shell.js')));
    assert.ok(!existsSync(join(out, 'shared/util.js')), 'los módulos sueltos no se copian');
    assert.ok(existsSync(join(out, 'shell/index.html')));
    assert.ok(existsSync(join(out, 'shared/fonts/a.woff2')));
    assert.ok(existsSync(join(out, 'shared/theme.css')));
    assert.ok(!existsSync(join(out, 'shared/notes.txt')));
    assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /url=shell\/index\.html/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
