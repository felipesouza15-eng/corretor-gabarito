// O port em TypeScript precisa produzir EXATAMENTE a mesma saída do motor original do
// protótipo (tests/legacy/omr-legacy.js) em cartões de 1 coluna e em pé.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/omr';
import OMR from './legacy/omr-legacy.js';
import { fit, loadImage } from './helpers/image';

const REAL = join(import.meta.dirname, 'fixtures/real');
const SYN = join(import.meta.dirname, 'fixtures/synthetic');
const strip = (r: Record<string, unknown>) => { const { blocks: _b, orientation: _o, rect: _r, ...rest } = r; return rest; };

const files = [
  ...readdirSync(REAL).filter(f => /\.(jpe?g|png)$/i.test(f)).map(f => join(REAL, f)),
  // sintéticos de 1 coluna, em pé
  ...['c10x4-limpo', 'c10x4-perspectiva', 'c10x4-escuro', 'c10x4-sombra', 'c10x4-fraca', 'c15x3-limpo', 'c15x3-inclinado'].map(f => join(SYN, f + '.jpg')),
];

describe('equivalência com o motor do protótipo', () => {
  for (const f of files) {
    it(f.split('/').pop()!, () => {
      for (const size of [Infinity, 800, 600]) {
        const img = Number.isFinite(size) ? fit(loadImage(f), size) : loadImage(f);
        const a = analyze(img) as unknown as Record<string, unknown>;
        const b = OMR.analyze(img);
        expect(strip(a)).toEqual(strip(b));
      }
    });
  }
});
