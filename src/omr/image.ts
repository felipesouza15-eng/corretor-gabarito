// Primitivas de imagem do motor. Port fiel do protótipo: as fórmulas e a ordem das
// operações de ponto flutuante são as mesmas, para produzir resultados idênticos.
import type { RGBAImage } from './types';

export function toGray(img: RGBAImage): Uint8Array {
  const { data, width: w, height: h } = img;
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  return g;
}

/** Imagem integral (w+1)×(h+1). */
export function integral(g: ArrayLike<number>, w: number, h: number): Float64Array {
  const W = w + 1;
  const I = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    const row = y * w, o1 = (y + 1) * W + 1, o0 = y * W + 1;
    for (let x = 0; x < w; x++) {
      s += g[row + x];
      I[o1 + x] = I[o0 + x] + s;
    }
  }
  return I;
}

export function boxMean(I: Float64Array, w: number, h: number, x0: number, y0: number, x1: number, y1: number): number {
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
  const W = w + 1, a = (x1 - x0) * (y1 - y0) || 1;
  return (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / a;
}

/**
 * Limiar adaptativo: pixel escuro se < média local × (1 − k).
 * Mesmo resultado do protótipo; o miolo da imagem evita o clamp (caminho rápido).
 */
export function threshold(g: Uint8Array, w: number, h: number, block: number, k: number, I = integral(g, w, h)) {
  const b = new Uint8Array(w * h), r = block >> 1, W = w + 1, f = 1 - k;
  for (let y = 0; y < h; y++) {
    const y0 = y - r, y1 = y + r + 1;
    const inY = y0 >= 0 && y1 <= h;
    for (let x = 0; x < w; x++) {
      const x0 = x - r, x1 = x + r + 1;
      let m: number;
      if (inY && x0 >= 0 && x1 <= w) {
        const a = (x1 - x0) * (y1 - y0) || 1;
        m = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / a;
      } else m = boxMean(I, w, h, x0, y0, x1, y1);
      b[y * w + x] = g[y * w + x] < m * f ? 1 : 0;
    }
  }
  return { b, I };
}

export interface Component {
  id: number;
  area: number;
  x0: number; y0: number; x1: number; y1: number;
  sx: number; sy: number;
  bw: number; bh: number;
  cx: number; cy: number;
}

// buffers reaproveitados entre chamadas (o motor roda num Worker, um quadro por vez)
let labBuf = new Int32Array(0), stackBuf = new Int32Array(0);

/** Componentes conexos (8-vizinhança) com estatísticas. `lab` é válido até a próxima chamada. */
export function components(b: Uint8Array, w: number, h: number): { comps: Component[]; lab: Int32Array } {
  const N = w * h;
  if (labBuf.length < N) { labBuf = new Int32Array(N); stackBuf = new Int32Array(N); }
  const lab = labBuf.subarray(0, N), stack = stackBuf;
  lab.fill(0);
  const comps: Component[] = [];
  let n = 0;
  for (let s = 0; s < N; s++) {
    if (!b[s] || lab[s]) continue;
    n++;
    let sp = 0;
    stack[sp++] = s; lab[s] = n;
    let area = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    while (sp) {
      const p = stack[--sp], y = (p / w) | 0, x = p - y * w;
      area++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          const q = yy * w + xx;
          if (b[q] && !lab[q]) { lab[q] = n; stack[sp++] = q; }
        }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    comps.push({ id: n, area, x0, y0, x1, y1, sx, sy, bw, bh, cx: sx / area, cy: sy / area });
  }
  return { comps, lab };
}
