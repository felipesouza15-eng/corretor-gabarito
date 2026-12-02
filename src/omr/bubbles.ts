import { boxMean, components, integral, threshold, type Component } from './image';

export interface Cand { x: number; y: number; d: number }
export interface Cell { x: number; y: number; d: number; dark: number }
export interface Grid {
  med: number;
  /** nº de alternativas (moda entre os blocos) */
  nAlt: number;
  /** nº de blocos (colunas de questões) */
  blocks: number;
  /** linhas na ordem de leitura: bloco 1 de cima para baixo, depois bloco 2, ... */
  rows: Cell[][];
}

/** Candidatos redondos (anel vazio ou disco cheio) a partir dos componentes de um limiar. */
export function roundFromComps(comps: Component[], lab: Int32Array, W: number, refW = W): Cand[] {
  const minD = refW * 0.035, maxD = refW * 0.14, out: Cand[] = [];
  for (const c of comps) {
    const d = (c.bw + c.bh) / 2;
    if (d < minD || d > maxD || c.bw / c.bh < 0.75 || c.bw / c.bh > 1.33) continue;
    const fill = c.area / (c.bw * c.bh);
    if (fill < 0.1 || fill > 0.92) continue;
    const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, R = d / 2 * 1.1;
    let o = 0;
    // pixels do componente fora do círculo de raio R (sqrt em vez de Math.hypot: bem mais rápido)
    for (let y = c.y0; y <= c.y1; y++) {
      const dy = y - cy, row = y * W;
      for (let x = c.x0; x <= c.x1; x++) {
        const dx = x - cx;
        if (lab[row + x] === c.id && Math.sqrt(dx * dx + dy * dy) > R) o++;
      }
    }
    if (o / c.area > 0.05) continue;
    out.push({ x: cx, y: cy, d });
  }
  return out;
}

export function roundCands(r: Uint8Array, W: number, Hh: number, k: number, I?: Float64Array): Cand[] {
  const { b } = threshold(r, W, Hh, 41, k, I);
  const { comps, lab } = components(b, W, Hh);
  return roundFromComps(comps, lab, W);
}

interface Group { s: number; n: number; m: number }
function cluster(vals: number[], tol: number): Group[] { // agrupa valores 1D
  const v = [...vals].sort((a, b) => a - b), g: Group[] = [];
  for (const x of v) {
    const l = g[g.length - 1];
    if (l && x - l.m < tol) { l.s += x; l.n++; l.m = l.s / l.n; } else g.push({ s: x, n: 1, m: x });
  }
  return g;
}

/** Inferência de grade linhas×colunas (lógica do protótipo) sobre um conjunto de candidatos. */
function gridOf(cand: Cand[], med: number) {
  const rowsG = cluster(cand.map(c => c.y), med * 0.6), colsG = cluster(cand.map(c => c.x), med * 0.6);
  const near = (g: Group[], v: number) => g.find(o => Math.abs(o.m - v) < med * 0.6);
  let cols = colsG.filter(o => o.n >= 2);
  const rows = rowsG.filter(rg => {
    const xs = cand.filter(c => Math.abs(c.y - rg.m) < med * 0.6 && near(cols, c.x));
    return new Set(xs.map(c => near(cols, c.x))).size >= 2;
  });
  // colunas precisam aparecer em boa parte das linhas
  cols = cols.filter(o => cand.filter(c => Math.abs(c.x - o.m) < med * 0.6 && rows.some(rg => Math.abs(c.y - rg.m) < med * 0.6)).length >= Math.max(2, rows.length * 0.4));
  if (cols.length < 2 || !rows.length) return null;
  // coluna inteira perdida (contorno fino em baixa resolução): vão de ~2 passos → interpola
  const diffs = cols.slice(1).map((o, i) => o.m - cols[i].m), pitch = Math.min(...diffs);
  for (let i = diffs.length - 1; i >= 0; i--)
    if (diffs[i] > pitch * 1.75 && diffs[i] < pitch * 2.25) cols.splice(i + 1, 0, { s: 0, n: 0, m: (cols[i].m + cols[i + 1].m) / 2 });
  return { rows, cols };
}

/**
 * Divide as colunas de bolhas em blocos (colunas de questões) quando há um vão
 * claramente maior que o espaçamento entre alternativas. Devolve as faixas em x.
 */
function splitBlocks(cand: Cand[], med: number): [number, number][] | null {
  const colsG = cluster(cand.map(c => c.x), med * 0.6).filter(o => o.n >= 2);
  if (colsG.length < 4) return null;
  const maxN = Math.max(...colsG.map(o => o.n));
  const strong = colsG.filter(o => o.n >= Math.max(2, maxN * 0.3)).map(o => o.m);
  if (strong.length < 4) return null;
  const diffs = strong.slice(1).map((m, i) => m - strong[i]);
  const pitch = [...diffs].sort((a, b) => a - b)[diffs.length >> 1];
  const ranges: [number, number][] = [];
  let start = 0;
  for (let i = 0; i <= diffs.length; i++) {
    if (i === diffs.length || diffs[i] > pitch * 2.3) { // 1 coluna perdida dá ~2×; vão entre blocos ≥ 2,5×
      ranges.push([strong[start] - pitch / 2, strong[i] + pitch / 2]);
      start = i + 1;
    }
  }
  if (ranges.length < 2) return null;
  // blocos com 1 coluna só não são blocos de questões
  return ranges.filter(([a, b]) => b - a > pitch * 1.5);
}

/** Bolhas: candidatos em vários limiares + inferência de grade (com suporte a vários blocos). */
export function findBubbles(r: Uint8Array, W: number, Hh: number, pre015?: Cand[]): Grid | null {
  const I = integral(r, W, Hh);
  let cand: Cand[] = [];
  for (const k of [0.15, 0.09, 0.05]) {
    const list = k === 0.15 && pre015 ? pre015 : roundCands(r, W, Hh, k, I);
    for (const c of list)
      if (!cand.some(o => Math.hypot(o.x - c.x, o.y - c.y) < o.d * 0.4)) cand.push(c);
  }
  if (cand.length < 4) return null;
  const med = cand.map(c => c.d).sort((a, b) => a - b)[cand.length >> 1];
  cand = cand.filter(c => c.d > med * 0.7 && c.d < med * 1.4);

  const rad = med * 0.3;
  const dark = (cx: number, cy: number) => {
    let s = 0, n = 0;
    for (let y = Math.round(cy - rad); y <= cy + rad; y++) for (let x = Math.round(cx - rad); x <= cx + rad; x++)
      if (x >= 0 && y >= 0 && x < W && y < Hh && Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) <= rad) { s += r[y * W + x]; n++; }
    const paper = boxMean(I, W, Hh, Math.round(cx - med * 2), Math.round(cy - med * 1.2), Math.round(cx + med * 2), Math.round(cy + med * 1.2));
    return Math.max(0, 1 - (s / Math.max(n, 1)) / Math.max(paper, 1));
  };
  const cells = (g: { rows: Group[]; cols: Group[] }, cs: Cand[]) => g.rows.map(rg => g.cols.map(cg => {
    // usa a posição real se o candidato existir; senão, a interseção da grade
    const c = cs.find(c => Math.abs(c.y - rg.m) < med * 0.6 && Math.abs(c.x - cg.m) < med * 0.6);
    const x = c ? c.x : cg.m, y = c ? c.y : rg.m;
    return { x, y, d: med, dark: dark(x, y) };
  }));

  const ranges = splitBlocks(cand, med);
  if (ranges && ranges.length >= 2) {
    const rows: Cell[][] = [], nAlts: number[] = [];
    for (const [a, b] of ranges) {
      const cs = cand.filter(c => c.x >= a && c.x <= b);
      const g = gridOf(cs, med);
      if (!g) continue;
      nAlts.push(g.cols.length);
      rows.push(...cells(g, cs));
    }
    if (nAlts.length >= 2) {
      const nAlt = mode(nAlts);
      return { med, nAlt, blocks: nAlts.length, rows };
    }
  }
  const g = gridOf(cand, med);
  if (!g) return null;
  return { med, nAlt: g.cols.length, blocks: 1, rows: cells(g, cand) };
}

function mode(a: number[]): number {
  const c = new Map<number, number>();
  for (const v of a) c.set(v, (c.get(v) || 0) + 1);
  return [...c].sort((p, q) => q[1] - p[1] || q[0] - p[0])[0][0];
}
