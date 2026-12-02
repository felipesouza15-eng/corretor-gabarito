import { toGray } from './image';
import { apply, homography, warp } from './geometry';
import { findMarkers } from './markers';
import { findBubbles, type Cand } from './bubbles';
import { detectOrientation } from './orientation';
import type { AnalyzeOptions, AnalyzeResult, Marker, Orientation, RGBAImage } from './types';

const dist = (a: Marker, b: Marker) => Math.hypot(b.x - a.x, b.y - a.y);

function rectify(g: Uint8Array, w: number, h: number, m: Marker[], opts: AnalyzeOptions) {
  const top = dist(m[0], m[1]), bot = dist(m[3], m[2]);
  const lef = dist(m[0], m[3]), rig = dist(m[1], m[2]);
  const W = opts.rectW || 480, Hh = Math.round(W * (lef + rig) / (top + bot));
  const H = homography([[0, 0], [W, 0], [W, Hh], [0, Hh]], m.map(p => [p.x, p.y]));
  return { top, bot, lef, rig, W, Hh, H, r: warp(g, w, h, H, W, Hh) };
}

export function analyze(img: RGBAImage, opts: AnalyzeOptions = {}): AnalyzeResult {
  const w = img.width, h = img.height, g = toGray(img);
  let m = findMarkers(g, w, h);
  if (!m) return { ok: false, reason: 'Marcadores não encontrados' };
  {
    const top = dist(m[0], m[1]), bot = dist(m[3], m[2]), lef = dist(m[0], m[3]), rig = dist(m[1], m[2]);
    if (Math.min(top, bot, lef, rig) < Math.max(top, bot, lef, rig) * 0.4) return { ok: false, reason: 'Cartão muito inclinado', markers: m };
  }
  let R = rectify(g, w, h, m, opts);
  let orientation: Orientation = 0;
  let pre: Cand[] | undefined;
  if (opts.orientation !== false) {
    const o = detectOrientation(R.r, R.W, R.Hh);
    if (o.turn) {
      // gira a ordem dos cantos para que [0] seja o canto sup-esq real do cartão
      const t = o.turn;
      m = [m[t % 4], m[(t + 1) % 4], m[(t + 2) % 4], m[(t + 3) % 4]];
      R = rectify(g, w, h, m, opts);
      orientation = (t * 90) as Orientation;
    } else pre = o.cands; // mesma imagem retificada: reaproveita o 1º limiar
  }
  const { W, Hh, H, r, top, bot } = R;
  const bb = findBubbles(r, W, Hh, pre);
  if (!bb || !bb.rows.length) return { ok: false, reason: 'Bolhas não encontradas', markers: m };
  const thr = opts.fillThr || 0.28;
  const questions = bb.rows.map(row => {
    const ds = row.map(c => c.dark), mx = Math.max(...ds);
    const marked = ds.map((d, i) => (d >= thr && d >= mx * 0.65 ? i : -1)).filter(i => i >= 0);
    return {
      marked,
      bubbles: row.map(c => {
        const [x, y] = apply(H, c.x, c.y);
        return { x, y, r: c.d / 2 * (top + bot) / 2 / W, dark: c.dark };
      }),
    };
  });
  return {
    ok: true, markers: m, nAlt: bb.nAlt, blocks: bb.blocks, orientation, questions,
    ...(opts.keepRect ? { rect: { W, H: Hh, data: r } } : {}),
  };
}
