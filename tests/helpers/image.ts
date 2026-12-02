import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type { RGBAImage } from '../../src/omr/types';

/** Lê JPEG ou PNG como RGBA. */
export function loadImage(path: string): RGBAImage {
  const buf = readFileSync(path);
  if (path.toLowerCase().endsWith('.png')) {
    const p = PNG.sync.read(buf);
    return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data.buffer, p.data.byteOffset, p.data.length) };
  }
  const j = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true });
  return { width: j.width, height: j.height, data: new Uint8ClampedArray(j.data.buffer, j.data.byteOffset, j.data.length) };
}

/** Redimensiona (vizinho/bilinear simples) para que o maior lado seja `max` — igual ao app (canvas). */
export function fit(img: RGBAImage, max: number): RGBAImage {
  const s = Math.min(1, max / Math.max(img.width, img.height));
  if (s === 1) return img;
  const W = Math.round(img.width * s), H = Math.round(img.height * s), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.min(img.width - 1, (x + 0.5) / s - 0.5), sy = Math.min(img.height - 1, (y + 0.5) / s - 0.5);
    const x0 = Math.max(0, Math.floor(sx)), y0 = Math.max(0, Math.floor(sy)), x1 = Math.min(img.width - 1, x0 + 1), y1 = Math.min(img.height - 1, y0 + 1);
    const fx = Math.max(0, sx - x0), fy = Math.max(0, sy - y0);
    for (let c = 0; c < 4; c++) {
      const p = (yy: number, xx: number) => img.data[(yy * img.width + xx) * 4 + c];
      out[(y * W + x) * 4 + c] = (p(y0, x0) * (1 - fx) + p(y0, x1) * fx) * (1 - fy) + (p(y1, x0) * (1 - fx) + p(y1, x1) * fx) * fy;
    }
  }
  return { width: W, height: H, data: out };
}

/** Gira 90° no sentido horário `turns` vezes. */
export function rotate90(img: RGBAImage, turns = 1): RGBAImage {
  let cur = img;
  for (let t = 0; t < ((turns % 4) + 4) % 4; t++) {
    const { width: w, height: h, data } = cur, out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nx = h - 1 - y, ny = x, si = (y * w + x) * 4, di = (ny * h + nx) * 4;
      out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2]; out[di + 3] = data[si + 3];
    }
    cur = { width: h, height: w, data: out };
  }
  return cur;
}
