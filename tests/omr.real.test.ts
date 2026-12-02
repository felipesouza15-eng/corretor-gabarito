// Fotos reais (tests/fixtures/real/*.jpg + .json com as respostas esperadas) e variações
// geradas na hora a partir delas: rotação, escurecimento, baixa resolução e desfoque leve.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze, type RGBAImage } from '../src/omr';
import { fit, loadImage, rotate90 } from './helpers/image';

const DIR = join(import.meta.dirname, 'fixtures/real');
const cases = readdirSync(DIR).filter(f => /\.(jpe?g|png)$/i.test(f)).flatMap(f => {
  const meta = join(DIR, f.replace(/\.\w+$/, '.json'));
  return existsSync(meta) ? [{ file: f, ...JSON.parse(readFileSync(meta, 'utf8')) as { nQ: number; nA: number; expected: number[][] } }] : [];
});

const darken = (img: RGBAImage, g: number): RGBAImage => ({ ...img, data: img.data.map((v, i) => (i % 4 === 3 ? v : v * g)) as Uint8ClampedArray });
function blur(img: RGBAImage): RGBAImage {
  const { width: w, height: h, data } = img, out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += data[(yy * w + xx) * 4 + c]; n++; }
    }
    out[(y * w + x) * 4 + c] = s / n;
  }
  return { width: w, height: h, data: out };
}

const variants: [string, (i: RGBAImage) => RGBAImage, number][] = [
  ['original', i => i, 0],
  ['girada 90°', i => rotate90(i, 1), 90],
  ['de cabeça para baixo', i => rotate90(i, 2), 180],
  ['girada 270°', i => rotate90(i, 3), 270],
  ['escura (35%)', i => darken(i, 0.35), 0],
  ['baixa resolução (480 px)', i => fit(i, 480), 0],
  ['desfocada', i => blur(i), 0],
  ['como na câmera ao vivo (800 px)', i => fit(i, 800), 0],
];

describe('fotos reais', () => {
  it('há pelo menos uma foto real com gabarito esperado', () => expect(cases.length).toBeGreaterThan(0));
  for (const c of cases) describe(c.file, () => {
    const base = loadImage(join(DIR, c.file));
    for (const [name, tf, orientation] of variants) it(name, () => {
      const r = analyze(tf(base));
      expect(r.ok, r.ok ? '' : r.reason).toBe(true);
      if (!r.ok) return;
      expect(r.orientation).toBe(orientation);
      expect(r.nAlt).toBe(c.nA);
      expect(r.questions.map(q => q.marked)).toEqual(c.expected);
    });
  });
});
