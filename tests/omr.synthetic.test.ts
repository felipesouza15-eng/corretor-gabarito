// Cartões sintéticos gerados por scripts/gen-fixtures.ts (npm run fixtures): 1 a 3 colunas,
// 2 a 5 alternativas, com rotação, perspectiva, escuro, sombra, desfoque, marcação fraca,
// baixa resolução e combinações. Cada imagem tem as respostas esperadas no manifest.json.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/omr';
import { fit, loadImage } from './helpers/image';

const DIR = join(import.meta.dirname, 'fixtures/synthetic');
const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8')) as
  { file: string; nQ: number; nA: number; orientation: number; expected: number[][] }[];

describe('cartões sintéticos', () => {
  for (const f of manifest) it(f.file, () => {
    // mesma escala usada pelo app para fotos (lado maior ≤ 900 px)
    const r = analyze(fit(loadImage(join(DIR, f.file)), 900));
    expect(r.ok, r.ok ? '' : r.reason).toBe(true);
    if (!r.ok) return;
    expect({ questoes: r.questions.length, alternativas: r.nAlt, orientacao: r.orientation })
      .toEqual({ questoes: f.nQ, alternativas: f.nA, orientacao: f.orientation });
    expect(r.questions.map(q => q.marked)).toEqual(f.expected);
  });

  it('cobre as variações pedidas', () => {
    const ids = new Set(manifest.map(f => f.file.replace(/^c\d+x\d-/, '').replace('.jpg', '')));
    for (const v of ['rot90', 'rot180', 'rot270', 'perspectiva', 'escuro', 'desfoque', 'fraca', 'sombra', 'baixa-res'])
      expect(ids.has(v), v).toBe(true);
    expect(new Set(manifest.map(f => f.nA))).toEqual(new Set([2, 3, 4, 5]));
  });
});
