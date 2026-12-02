import { components, threshold } from './image';
import { roundFromComps, type Cand } from './bubbles';

/**
 * Lado da grade de bolhas em que está a faixa preta de cabeçalho ("QUESTÃO | ALTERNATIVAS").
 * No cartão em pé ela fica ACIMA das bolhas. Os triângulos de alinhamento são simétricos
 * (servem só para enquadrar), por isso a orientação usa a faixa.
 *
 * Devolve quantos passos de 90° (sentido horário) o cartão está girado na imagem retificada:
 * 0 = faixa em cima, 1 = à direita, 2 = embaixo, 3 = à esquerda; null = indeterminado.
 * Também devolve os candidatos a bolha do limiar k=0.15 (reaproveitados por findBubbles
 * quando a imagem não precisa ser girada).
 */
export function detectOrientation(r: Uint8Array, W: number, Hh: number): { turn: 0 | 1 | 2 | 3 | null; cands: Cand[] | undefined } {
  const { b } = threshold(r, W, Hh, 41, 0.15);
  const { comps, lab } = components(b, W, Hh);
  // Cartão deitado (90°/270°): a 1ª retificação usou a altura do cartão como largura e as
  // bolhas ficam abaixo do diâmetro mínimo relativo. Mede-se então pelo lado menor.
  const refW = Math.min(W, Hh);
  const own = roundFromComps(comps, lab, W);
  const cands = refW === W ? own : roundFromComps(comps, lab, W, refW);
  const reuse = refW === W ? own : undefined;
  if (cands.length < 4) return { turn: null, cands: reuse };
  const med = cands.map(c => c.d).sort((a, b) => a - b)[cands.length >> 1];
  const cs = cands.filter(c => c.d > med * 0.7 && c.d < med * 1.4);
  // bolhas "de grade": alinhadas com outra na horizontal e com outra na vertical
  const tol = med * 0.6;
  const grid = cs.filter(c => cs.some(o => o !== c && Math.abs(o.y - c.y) < tol) && cs.some(o => o !== c && Math.abs(o.x - c.x) < tol));
  if (grid.length < 4) return { turn: null, cands: reuse };
  const gx0 = Math.min(...grid.map(c => c.x)), gx1 = Math.max(...grid.map(c => c.x));
  const gy0 = Math.min(...grid.map(c => c.y)), gy1 = Math.max(...grid.map(c => c.y));
  const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

  let best: { turn: 0 | 1 | 2 | 3; dist: number } | null = null;
  for (const c of comps) {
    const long = Math.max(c.bw, c.bh), short = Math.min(c.bw, c.bh);
    // faixa: espessura parecida com a da bolha (linhas de texto são bem mais finas)
    if (long < med * 3 || long < short * 4 || short < med * 0.6 || short > med * 3) continue;
    if (c.area / (c.bw * c.bh) < 0.45) continue;
    let turn: 0 | 1 | 2 | 3, dist: number;
    if (c.bw >= c.bh) {
      if (overlap(c.x0, c.x1, gx0, gx1) < Math.min(c.bw, gx1 - gx0) * 0.5) continue;
      if (c.y1 <= gy0) { turn = 0; dist = gy0 - c.cy; } else if (c.y0 >= gy1) { turn = 2; dist = c.cy - gy1; } else continue;
    } else {
      if (overlap(c.y0, c.y1, gy0, gy1) < Math.min(c.bh, gy1 - gy0) * 0.5) continue;
      if (c.x0 >= gx1) { turn = 1; dist = c.cx - gx1; } else if (c.x1 <= gx0) { turn = 3; dist = gx0 - c.cx; } else continue;
    }
    if (dist > med * 5) continue;
    if (!best || dist < best.dist) best = { turn, dist };
  }
  return { turn: best ? best.turn : null, cands: reuse };
}
