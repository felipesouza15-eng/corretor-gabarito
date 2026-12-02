// Realidade aumentada sobre o cartão: ✓ verde no acerto, ✗ vermelho no erro, círculo tracejado
// na alternativa correta (verde se errou, âmbar se ficou em branco). Igual ao protótipo.
import type { Graded } from '../core/grade';
import type { Marker } from '../omr/types';

export type MapFn = ((x: number, y: number) => [number, number]) & { s: number };

export function drawMarks(ctx: CanvasRenderingContext2D, g: Graded, map: MapFn) {
  if (!g.qs) return;
  const lw = (r: number) => Math.max(2.5, r * 0.22);
  for (const q of g.qs) {
    const at = (i: number) => { const b = q.b[i], [x, y] = map(b.x, b.y); return { x, y, r: b.r * map.s * 1.25 }; };
    if (q.k >= 0 && q.k < q.b.length && q.st !== 'ok') {
      const c = at(q.k);
      ctx.setLineDash([c.r * 0.35, c.r * 0.25]);
      ctx.strokeStyle = q.st === 'blank' ? '#d98a00' : '#14955b';
      ctx.lineWidth = lw(c.r);
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const i of q.m) {
      const c = at(i), good = q.st === 'ok';
      ctx.strokeStyle = good ? '#14955b' : '#d92b2b'; ctx.lineWidth = lw(c.r);
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.stroke();
      ctx.lineCap = 'round'; ctx.beginPath();
      const s = c.r * 0.9;
      if (good) { ctx.moveTo(c.x + c.r * 0.9, c.y - c.r * 0.1); ctx.lineTo(c.x + c.r * 1.35, c.y + c.r * 0.45); ctx.lineTo(c.x + c.r * 2.3, c.y - c.r * 0.9); }
      else { ctx.moveTo(c.x + c.r * 1.1, c.y - s * 0.6); ctx.lineTo(c.x + c.r * 2.1, c.y + s * 0.6); ctx.moveTo(c.x + c.r * 2.1, c.y - s * 0.6); ctx.lineTo(c.x + c.r * 1.1, c.y + s * 0.6); }
      ctx.stroke();
    }
  }
}

export function drawQuad(ctx: CanvasRenderingContext2D, markers: Marker[], map: MapFn, color = 'rgba(80,160,255,.9)') {
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath();
  markers.forEach((m, i) => { const [x, y] = map(m.x, m.y); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.closePath(); ctx.stroke();
  // canto superior esquerdo real (ajuda a ver a orientação detectada)
  const [x, y] = map(markers[0].x, markers[0].y);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
}
