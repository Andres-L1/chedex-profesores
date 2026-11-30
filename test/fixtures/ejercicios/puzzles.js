// Problemas de prueba (de Cue/test/ejercicios.test.js) y paquete gzip con su manifiesto.
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

export const FOOL = { id: 'fool1', fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', moves: 'g2g4 d8h4', rating: 600, themes: ['mate', 'mateIn1', 'opening'], popularity: 95 };
export const MATE2 = { id: '00sHx', fen: 'q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17', moves: 'e8d7 a2e6 d7d8 f7f8', rating: 1760, themes: ['mate', 'mateIn2', 'middlegame'], popularity: 92 };
export const PROMO = { id: 'promo1', fen: '8/P7/8/8/8/8/k7/4K3 b - - 0 1', moves: 'a2b2 a7a8q', rating: 900, themes: ['promotion', 'endgame'], popularity: 90 };

export function pack(lines, date = '2026-12-01') {
  const gz = new Uint8Array(gzipSync(Buffer.from(lines.join('\n') + '\n')));
  return { gz, manifest: { format: 1, date, count: lines.length, bytes: gz.length, sha256: createHash('sha256').update(gz).digest('hex'), source: { lastModified: 'x' } } };
}
