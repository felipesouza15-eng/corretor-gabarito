export type Homography = number[];

/** Homografia que leva src[i] -> dst[i] (4 pares). Eliminação de Gauss-Jordan com pivoteamento. */
export function homography(src: number[][], dst: number[][]): Homography {
  const A: number[][] = [], B: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
    for (let r = 0; r < 8; r++) if (r !== c) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      B[r] -= f * B[c];
    }
  }
  const H = B.map((v, i) => v / A[i][i]);
  H.push(1);
  return H;
}

export function apply(H: Homography, x: number, y: number): [number, number] {
  const d = H[6] * x + H[7] * y + 1;
  return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
}

/** Retifica: para cada pixel (x,y) da saída W×Hh amostra g em H(x,y) com interpolação bilinear. */
export function warp(g: Uint8Array, w: number, h: number, H: Homography, W: number, Hh: number): Uint8Array {
  const out = new Uint8Array(W * Hh);
  const [h0, h1, h2, h3, h4, h5, h6, h7] = H;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const d = h6 * x + h7 * y + 1;
    const sx = (h0 * x + h1 * y + h2) / d, sy = (h3 * x + h4 * y + h5) / d;
    const x0 = Math.floor(sx), y0 = Math.floor(sy);
    if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { out[y * W + x] = 255; continue; }
    const fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
    out[y * W + x] = (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
  }
  return out;
}
