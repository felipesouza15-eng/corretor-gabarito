// Gera tests/fixtures/synthetic/*.jpg + manifest.json a partir do gerador de cartão (src/card).
// Uso: npm run fixtures   (precisa de @resvg/resvg-js e das fontes do sistema; o resultado é versionado)
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import { cardSVG, PAGE, type CardOptions } from '../src/card/card';
import { homography, apply } from '../src/omr/geometry';

const OUT = join(import.meta.dirname, '../tests/fixtures/synthetic');

type Img = { width: number; height: number; data: Uint8ClampedArray };

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

function render(svg: string, width: number): Img {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true, defaultFontFamily: 'Inter' } });
  const p = r.render();
  return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.pixels) };
}

interface Scene {
  /** lado maior da imagem final */
  size: number;
  /** cantos da página na imagem final, em frações [0..1] (sup-esq, sup-dir, inf-dir, inf-esq) */
  quad: number[][];
  gain?: number;          // multiplicador de brilho
  shadow?: number;        // intensidade da sombra em gradiente diagonal (0..1)
  blur?: number;          // raio do desfoque (px)
  noise?: number;         // desvio do ruído (0..255)
  quality?: number;       // qualidade JPEG
  landscape?: boolean;
  /** cor de luz (tom amarelado de lâmpada) */
  tint?: [number, number, number];
}

function scene(page: Img, sc: Scene, rand: () => number): Img {
  const W = sc.landscape ? sc.size : Math.round(sc.size * 0.75), H = sc.landscape ? Math.round(sc.size * 0.75) : sc.size;
  const out = new Uint8ClampedArray(W * H * 4);
  const dst = sc.quad.map(([u, v]) => [u * W, v * H]);
  const src = [[0, 0], [page.width, 0], [page.width, page.height], [0, page.height]];
  const Hm = homography(dst, src); // saída -> página
  const tint = sc.tint || [1, 1, 1];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [sx, sy] = apply(Hm, x + 0.5, y + 0.5);
    const o = (y * W + x) * 4;
    let rgb: number[];
    if (sx >= 0 && sy >= 0 && sx < page.width - 1 && sy < page.height - 1) {
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      rgb = [0, 1, 2].map(c => {
        const p = (xx: number, yy: number) => page.data[(yy * page.width + xx) * 4 + c];
        return (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy;
      });
    } else {
      // mesa: madeira escura com veios
      const v = 90 + 25 * Math.sin(y * 0.05 + Math.sin(x * 0.01) * 3) + 10 * Math.sin(x * 0.3);
      rgb = [v * 1.05, v * 0.8, v * 0.55];
    }
    let gain = sc.gain ?? 1;
    if (sc.shadow) gain *= 1 - sc.shadow * Math.max(0, Math.min(1, (x / W + y / H - 0.6) * 1.6));
    for (let c = 0; c < 3; c++) out[o + c] = rgb[c] * gain * tint[c];
    out[o + 3] = 255;
  }
  let img: Img = { width: W, height: H, data: out };
  if (sc.blur) img = boxBlur(boxBlur(boxBlur(img, sc.blur), sc.blur), sc.blur);
  if (sc.noise) for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() + rand() + rand() - 1.5) * sc.noise * 1.4;
    for (let c = 0; c < 3; c++) img.data[i + c] = img.data[i + c] + n;
  }
  return img;
}

function boxBlur(img: Img, r: number): Img {
  const { width: w, height: h, data } = img, tmp = new Float32Array(w * h * 4), out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0;
    for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += data[(y * w + xx) * 4 + c]; n++; } }
    tmp[(y * w + x) * 4 + c] = s / n;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[(yy * w + x) * 4 + c]; n++; } }
      out[(y * w + x) * 4 + c] = s / n;
    }
    out[(y * w + x) * 4 + 3] = 255;
  }
  return { width: w, height: h, data: out };
}

const upright = (m = 0.1) => {
  // página A4 ocupando a imagem com margem m, levemente inclinada
  const aspect = PAGE.h / PAGE.w;
  const hFrac = 1 - 2 * m, wFrac = (hFrac / aspect) * (4 / 3);
  const x0 = 0.5 - wFrac / 2, x1 = 0.5 + wFrac / 2;
  return [[x0, m], [x1, m], [x1, 1 - m], [x0, 1 - m]];
};

interface Card extends CardOptions { id: string }
const cards: Card[] = [
  { id: 'c10x4', nQ: 10, nA: 4, title: 'Prova de Matemática', subtitle: '7º ano A' },
  { id: 'c30x5', nQ: 30, nA: 5, title: 'Simulado', subtitle: '3º ano EM' },
  { id: 'c45x4', nQ: 45, nA: 4, title: 'Avaliação Bimestral' },
  { id: 'c25x2', nQ: 25, nA: 2, title: 'Verdadeiro ou Falso' },
  { id: 'c15x3', nQ: 15, nA: 3 },
];

interface Variant { id: string; scene: Scene; fillStrength?: number; turns?: number }
const base: Scene = { size: 1000, quad: upright(), quality: 85, noise: 3 };
const variants: Variant[] = [
  { id: 'limpo', scene: { ...base } },
  { id: 'rot90', scene: { ...base, landscape: true }, turns: 1 },
  { id: 'rot180', scene: { ...base }, turns: 2 },
  { id: 'rot270', scene: { ...base, landscape: true }, turns: 3 },
  { id: 'perspectiva', scene: { ...base, quad: [[0.2, 0.12], [0.86, 0.06], [0.95, 0.95], [0.08, 0.88]] } },
  { id: 'inclinado', scene: { ...base, quad: [[0.22, 0.03], [0.97, 0.13], [0.82, 0.98], [0.04, 0.86]] } },
  { id: 'escuro', scene: { ...base, gain: 0.32, noise: 6, tint: [1, 0.9, 0.7] } },
  { id: 'sombra', scene: { ...base, shadow: 0.65 } },
  { id: 'desfoque', scene: { ...base, blur: 2 } },
  { id: 'fraca', scene: { ...base }, fillStrength: 0.42 },
  { id: 'baixa-res', scene: { ...base, size: 520, quality: 70 } },
  { id: 'combo', scene: { ...base, quad: [[0.14, 0.1], [0.84, 0.05], [0.9, 0.93], [0.1, 0.9]], gain: 0.55, shadow: 0.4, blur: 1, noise: 7, quality: 65 } },
];
// cartões densos recebem só parte das variações (mantém o repositório leve)
const variantsFor: Record<string, string[] | 'all'> = {
  c10x4: 'all', c30x5: 'all', c45x4: ['limpo', 'rot180', 'perspectiva', 'escuro', 'fraca', 'desfoque'],
  c25x2: ['limpo', 'rot90', 'sombra', 'combo'], c15x3: ['limpo', 'rot270', 'inclinado', 'baixa-res'],
};

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) rmSync(join(OUT, f));
const manifest: unknown[] = [];
let seed = 7;
for (const card of cards) {
  const rand = rng(seed++ * 97);
  // respostas: maioria marcada, algumas em branco e algumas duplas
  const fill = Array.from({ length: card.nQ }, (_, q) => {
    const r = rand();
    if (q > 2 && r < 0.08) return null;
    if (q > 2 && r < 0.13) { const a = Math.floor(rand() * card.nA); return [a, (a + 1) % card.nA].sort(); }
    return Math.floor(rand() * card.nA);
  });
  const expected = fill.map(v => (v == null ? [] : Array.isArray(v) ? v : [v]));
  const wanted = variantsFor[card.id];
  for (const v of variants) {
    if (wanted !== 'all' && !wanted.includes(v.id)) continue;
    const svg = cardSVG(card, { fill, fillStrength: v.fillStrength ?? 0.92 });
    const page = render(svg, 1100);
    const img = scene(page, fixQuad(v.scene, v.turns || 0), rand);
    const file = `${card.id}-${v.id}.jpg`;
    const enc = jpeg.encode({ width: img.width, height: img.height, data: Buffer.from(img.data.buffer) }, v.scene.quality ?? 85);
    writeFileSync(join(OUT, file), enc.data);
    manifest.push({ file, nQ: card.nQ, nA: card.nA, orientation: ((v.turns || 0) * 90) % 360, expected });
    console.log('ok', file, img.width + 'x' + img.height, (enc.data.length / 1024).toFixed(0) + ' KB');
  }
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));

/** Quadrilátero final da página (frações da imagem final) para cada rotação. */
function fixQuad(sc: Scene, turns: number): Scene {
  if (!turns) return sc;
  // página em pé ocupando a imagem (retrato ou paisagem conforme a rotação), girada `turns`×90°
  const W = sc.landscape ? sc.size : Math.round(sc.size * 0.75), H = sc.landscape ? Math.round(sc.size * 0.75) : sc.size;
  const ph = turns % 2 ? W * 0.8 : H * 0.8, pw = ph * (PAGE.w / PAGE.h);
  const cx = W / 2, cy = H / 2;
  const corners = [[-pw / 2, -ph / 2], [pw / 2, -ph / 2], [pw / 2, ph / 2], [-pw / 2, ph / 2]].map(([x, y]) => {
    let p = [x, y];
    for (let i = 0; i < turns; i++) p = [-p[1], p[0]]; // 90° horário (y para baixo)
    return [(cx + p[0]) / W, (cy + p[1]) / H];
  });
  return { ...sc, quad: corners };
}
