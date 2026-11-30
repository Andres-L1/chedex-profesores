// Empaqueta src/ en www/: cada src/**/entry.js y src/shell/shell.js con esbuild,
// y copia HTML/CSS/fuentes/imágenes conservando las rutas relativas a src/.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const COPY = /\.(html|css|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|ico)$/i;

export async function buildWeb(srcDir, outDir) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const files = readdirSync(srcDir, { recursive: true }).map((f) => f.split(sep).join('/'));
  const entries = files.filter((f) => f === 'shell/shell.js' || f.endsWith('/entry.js') || f === 'entry.js');
  if (entries.length) {
    await build({
      entryPoints: entries.map((f) => join(srcDir, f)),
      outbase: srcDir,
      outdir: outDir,
      bundle: true,
      format: 'iife',
      target: 'es2020',
      logLevel: 'warning',
    });
  }
  const copied = files.filter((f) => COPY.test(f));
  for (const f of copied) cpSync(join(srcDir, f), join(outDir, f));
  // Capacitor abre www/index.html; redirige al shell sin script inline (CSP).
  if (!existsSync(join(outDir, 'index.html'))) {
    writeFileSync(join(outDir, 'index.html'),
      '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=shell/index.html"><title>Chedex Profesores</title>\n');
  }
  return { entries, copied };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { entries, copied } = await buildWeb(join(root, 'src'), join(root, 'www'));
  console.log(`www/: ${entries.length} bundles, ${copied.length} archivos copiados`);
}
