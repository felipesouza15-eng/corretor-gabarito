// Motor ORIGINAL do protótipo (index.html), mantido sem alterações como referência
// para o teste de equivalência do port em TypeScript. NÃO usar no app.
// Puro JS, sem dependências. Entrada: ImageData (RGBA). Saída: bolhas em coordenadas da imagem.
const OMR = (() => {
  function toGray(img) {
    const { data, width: w, height: h } = img, g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
    return g;
  }
  function integral(g, w, h) {
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; }
    }
    return I;
  }
  function boxMean(I, w, h, x0, y0, x1, y1) {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
    const W = w + 1, a = (x1 - x0) * (y1 - y0) || 1;
    return (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / a;
  }
  // Limiar adaptativo: escuro se pixel < média local * (1 - k)
  function threshold(g, w, h, block, k) {
    const I = integral(g, w, h), b = new Uint8Array(w * h), r = block >> 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const m = boxMean(I, w, h, x - r, y - r, x + r + 1, y + r + 1);
      b[y * w + x] = g[y * w + x] < m * (1 - k) ? 1 : 0;
    }
    return { b, I };
  }
  // Componentes conexos (8-vizinhança) com estatísticas
  function components(b, w, h, keepPixels) {
    const lab = new Int32Array(w * h), comps = [], stack = new Int32Array(w * h);
    let n = 0;
    for (let s = 0; s < b.length; s++) {
      if (!b[s] || lab[s]) continue;
      n++; let sp = 0; stack[sp++] = s; lab[s] = n;
      const c = { id: n, area: 0, x0: w, y0: h, x1: 0, y1: 0, sx: 0, sy: 0 };
      while (sp) {
        const p = stack[--sp], x = p % w, y = (p / w) | 0;
        c.area++; c.sx += x; c.sy += y;
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= w) continue;
            const q = yy * w + xx;
            if (b[q] && !lab[q]) { lab[q] = n; stack[sp++] = q; }
          }
        }
      }
      c.bw = c.x1 - c.x0 + 1; c.bh = c.y1 - c.y0 + 1; c.cx = c.sx / c.area; c.cy = c.sy / c.area;
      comps.push(c);
    }
    return { comps, lab };
  }

  // Marcador: anel quadrado preto com quadrado sólido concêntrico dentro
  function findMarkers(g, w, h) {
    const block = Math.max(15, Math.round(Math.max(w, h) / 12)) | 1;
    const { b } = threshold(g, w, h, block, 0.18);
    const { comps } = components(b, w, h);
    const minS = Math.max(w, h) * 0.012;
    const rings = comps.filter(c => c.bw > minS && c.bh > minS && c.bw / c.bh > 0.6 && c.bw / c.bh < 1.67 &&
      c.area / (c.bw * c.bh) > 0.25 && c.area / (c.bw * c.bh) < 0.8);
    const solids = comps.filter(c => c.bw > 3 && c.bh > 3 && c.bw / c.bh > 0.55 && c.bw / c.bh < 1.8 && c.area / (c.bw * c.bh) > 0.55);
    const found = [];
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
    const pick = f => pts.reduce((a, p) => (f(p) > f(a) ? p : a));
    const tl = pick(p => -(p.x + p.y)), br = pick(p => p.x + p.y), tr = pick(p => p.x - p.y), bl = pick(p => p.y - p.x);
    if (new Set([tl, tr, br, bl]).size < 4) return null;
    return [tl, tr, br, bl];
  }

  // Homografia que leva src[i] -> dst[i] (4 pares)
  function homography(src, dst) {
    const A = [], B = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
    }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
      for (let r = 0; r < 8; r++) if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
        B[r] -= f * B[c];
      }
    }
    const H = B.map((v, i) => v / A[i][i]); H.push(1); return H;
  }
  const apply = (H, x, y) => { const d = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };

  function warp(g, w, h, H, W, Hh) {
    const out = new Uint8Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const [sx, sy] = apply(H, x, y), x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { out[y * W + x] = 255; continue; }
      const fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
      out[y * W + x] = (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
    }
    return out;
  }

  // Bolhas: candidatos redondos (anel vazio ou disco cheio) em vários limiares + inferência de grade
  function roundCands(r, W, Hh, k, I) {
    const { b } = threshold(r, W, Hh, 41, k);
    const { comps, lab } = components(b, W, Hh);
    const minD = W * 0.035, maxD = W * 0.14, out = [];
    for (const c of comps) {
      const d = (c.bw + c.bh) / 2;
      if (d < minD || d > maxD || c.bw / c.bh < 0.75 || c.bw / c.bh > 1.33) continue;
      const fill = c.area / (c.bw * c.bh); if (fill < 0.1 || fill > 0.92) continue;
      const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, R = d / 2 * 1.1; let o = 0;
      for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++)
        if (lab[y * W + x] === c.id && Math.hypot(x - cx, y - cy) > R) o++;
      if (o / c.area > 0.05) continue;
      out.push({ x: cx, y: cy, d });
    }
    return out;
  }
  function cluster(vals, tol) { // agrupa valores 1D
    const v = [...vals].sort((a, b) => a - b), g = [];
    for (const x of v) { const l = g[g.length - 1]; if (l && x - l.m < tol) { l.s += x; l.n++; l.m = l.s / l.n; } else g.push({ s: x, n: 1, m: x }); }
    return g;
  }
  function findBubbles(r, W, Hh) {
    const I = integral(r, W, Hh);
    let cand = [];
    for (const k of [0.15, 0.09, 0.05]) for (const c of roundCands(r, W, Hh, k, I))
      if (!cand.some(o => Math.hypot(o.x - c.x, o.y - c.y) < o.d * 0.4)) cand.push(c);
    if (cand.length < 4) return null;
    const med = cand.map(c => c.d).sort((a, b) => a - b)[cand.length >> 1];
    cand = cand.filter(c => c.d > med * 0.7 && c.d < med * 1.4);
    // linhas e colunas
    const rowsG = cluster(cand.map(c => c.y), med * 0.6), colsG = cluster(cand.map(c => c.x), med * 0.6);
    const near = (g, v) => g.find(o => Math.abs(o.m - v) < med * 0.6);
    let cols = colsG.filter(o => o.n >= 2);
    let rows = rowsG.filter(rg => {
      const xs = cand.filter(c => Math.abs(c.y - rg.m) < med * 0.6 && near(cols, c.x));
      return new Set(xs.map(c => near(cols, c.x))).size >= 2;
    });
    // colunas precisam aparecer em boa parte das linhas
    cols = cols.filter(o => cand.filter(c => Math.abs(c.x - o.m) < med * 0.6 && rows.some(rg => Math.abs(c.y - rg.m) < med * 0.6)).length >= Math.max(2, rows.length * 0.4));
    if (cols.length < 2 || !rows.length) return null;
    // espaçamento regular: descarta linhas isoladas muito distantes do bloco
    const rad = med * 0.3;
    const dark = (cx, cy) => {
      let s = 0, n = 0;
      for (let y = Math.round(cy - rad); y <= cy + rad; y++) for (let x = Math.round(cx - rad); x <= cx + rad; x++)
        if (x >= 0 && y >= 0 && x < W && y < Hh && Math.hypot(x - cx, y - cy) <= rad) { s += r[y * W + x]; n++; }
      const paper = boxMean(I, W, Hh, Math.round(cx - med * 2), Math.round(cy - med * 1.2), Math.round(cx + med * 2), Math.round(cy + med * 1.2));
      return Math.max(0, 1 - (s / Math.max(n, 1)) / Math.max(paper, 1));
    };
    return {
      med, nAlt: cols.length,
      rows: rows.map(rg => cols.map(cg => {
        // usa a posição real se o candidato existir; senão, a interseção da grade
        const c = cand.find(c => Math.abs(c.y - rg.m) < med * 0.6 && Math.abs(c.x - cg.m) < med * 0.6);
        const x = c ? c.x : cg.m, y = c ? c.y : rg.m;
        return { x, y, d: med, dark: dark(x, y) };
      }))
    };
  }

  function analyze(img, opts = {}) {
    const w = img.width, h = img.height, g = toGray(img);
    const m = findMarkers(g, w, h);
    if (!m) return { ok: false, reason: 'Marcadores não encontrados' };
    const top = Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y), bot = Math.hypot(m[2].x - m[3].x, m[2].y - m[3].y);
    const lef = Math.hypot(m[3].x - m[0].x, m[3].y - m[0].y), rig = Math.hypot(m[2].x - m[1].x, m[2].y - m[1].y);
    if (Math.min(top, bot, lef, rig) < Math.max(top, bot, lef, rig) * 0.4) return { ok: false, reason: 'Cartão muito inclinado', markers: m };
    const W = opts.rectW || 480, Hh = Math.round(W * (lef + rig) / (top + bot));
    const H = homography([[0, 0], [W, 0], [W, Hh], [0, Hh]], m.map(p => [p.x, p.y]));
    const r = warp(g, w, h, H, W, Hh);
    const bb = findBubbles(r, W, Hh);
    if (!bb || !bb.rows.length) return { ok: false, reason: 'Bolhas não encontradas', markers: m };
    const thr = opts.fillThr || 0.28;
    const questions = bb.rows.map(row => {
      const ds = row.map(c => c.dark), mx = Math.max(...ds);
      const marked = ds.map((d, i) => (d >= thr && d >= mx * 0.65 ? i : -1)).filter(i => i >= 0);
      return {
        marked, // índices marcados (0=A)
        bubbles: row.map(c => { const [x, y] = apply(H, c.x, c.y); return { x, y, r: c.d / 2 * (top + bot) / 2 / W, dark: c.dark }; })
      };
    });
    return { ok: true, markers: m, nAlt: bb.nAlt, questions, rect: { W, H: Hh, data: r } };
  }
  return { analyze };
})();
export default OMR;
