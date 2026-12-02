import { components, threshold } from './image';
import type { Marker } from './types';

/**
 * Marcador: anel quadrado preto com quadrado sólido concêntrico dentro.
 * Devolve [sup-esq, sup-dir, inf-dir, inf-esq] na imagem, ou null.
 */
export function findMarkers(g: Uint8Array, w: number, h: number): Marker[] | null {
  const block = Math.max(15, Math.round(Math.max(w, h) / 12)) | 1;
  const { b } = threshold(g, w, h, block, 0.18);
  const { comps } = components(b, w, h);
  const minS = Math.max(w, h) * 0.012;
  const rings = comps.filter(c => c.bw > minS && c.bh > minS && c.bw / c.bh > 0.6 && c.bw / c.bh < 1.67 &&
    c.area / (c.bw * c.bh) > 0.25 && c.area / (c.bw * c.bh) < 0.8);
  const solids = comps.filter(c => c.bw > 3 && c.bh > 3 && c.bw / c.bh > 0.55 && c.bw / c.bh < 1.8 && c.area / (c.bw * c.bh) > 0.55);
  const found: Marker[] = [];
  for (const r of rings) {
    const rcx = (r.x0 + r.x1) / 2, rcy = (r.y0 + r.y1) / 2, side = (r.bw + r.bh) / 2;
    for (const s of solids) {
      const ss = (s.bw + s.bh) / 2;
      if (ss < side * 0.2 || ss > side * 0.62) continue;
      if (Math.hypot(s.cx - rcx, s.cy - rcy) > side * 0.15) continue;
      if (s.x0 <= r.x0 || s.x1 >= r.x1 || s.y0 <= r.y0 || s.y1 >= r.y1) continue;
      found.push({ x: (rcx + s.cx) / 2, y: (rcy + s.cy) / 2, side });
      break;
    }
  }
  if (found.length < 4) return null;
  let pts = found;
  if (pts.length > 4) { // mantém os de tamanho mais próximo da mediana
    const med = pts.map(p => p.side).sort((a, b) => a - b)[pts.length >> 1];
    pts = pts.filter(p => p.side > med * 0.6 && p.side < med * 1.6);
    if (pts.length < 4) return null;
  }
  const pick = (f: (p: Marker) => number) => pts.reduce((a, p) => (f(p) > f(a) ? p : a));
  const tl = pick(p => -(p.x + p.y)), br = pick(p => p.x + p.y), tr = pick(p => p.x - p.y), bl = pick(p => p.y - p.x);
  if (new Set([tl, tr, br, bl]).size < 4) return null;
  return [tl, tr, br, bl];
}
