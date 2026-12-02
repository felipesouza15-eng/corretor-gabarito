// npm run bench — tempo do motor por quadro na escala da câmera ao vivo (800 px).
// No celular, conte com ~4–6× estes tempos por worker; o app usa até 2 workers em paralelo.
import { join } from 'node:path';
import { analyze } from '../src/omr';
import { fit, loadImage } from '../tests/helpers/image';

const F = join(import.meta.dirname, '../tests/fixtures');
const real = fit(loadImage(join(F, 'real/sample-01.jpg')), 800);
const cases: [string, Parameters<typeof analyze>[0]][] = [
  ['foto real, 1 coluna', real],
  ['sintético, 2 colunas × 5', fit(loadImage(join(F, 'synthetic/c30x5-perspectiva.jpg')), 800)],
  ['sintético, 3 colunas × 4', fit(loadImage(join(F, 'synthetic/c45x4-limpo.jpg')), 800)],
  ['de cabeça para baixo', fit(loadImage(join(F, 'synthetic/c10x4-rot180.jpg')), 800)],
  ['quadro sem cartão', { ...real, data: new Uint8ClampedArray(real.data.length).fill(200) }],
];
for (const [name, img] of cases) {
  for (let i = 0; i < 5; i++) analyze(img); // aquecimento (JIT)
  const t: number[] = [];
  for (let i = 0; i < 40; i++) { const t0 = performance.now(); analyze(img); t.push(performance.now() - t0); }
  t.sort((a, b) => a - b);
  const med = t[t.length >> 1];
  console.log(`${name.padEnd(28)} mediana ${med.toFixed(1).padStart(5)} ms  (p90 ${t[Math.floor(t.length * 0.9)].toFixed(1)} ms) → ${(1000 / med).toFixed(0)} leituras/s por worker`);
}
