// Gerador do cartão-resposta (SVG em milímetros, folha A4). Sem DOM: roda no app e no Node.
//
// Restrições que vêm do motor de leitura (src/omr):
//  - marcadores: anel quadrado com quadrado sólido no centro (lado do sólido = 40% do anel);
//  - bolha com diâmetro entre 3,5% e 14% da distância entre os centros dos marcadores
//    (180 mm aqui → mínimo 6,3 mm; usamos 7 mm);
//  - faixa preta de cabeçalho ACIMA de cada coluna de questões (usada para detectar a orientação);
//  - vão entre colunas de questões bem maior que o espaço entre alternativas (separa os blocos).

export interface CardOptions {
  nQ: number;
  nA: number;
  /** nome da prova (aparece no cabeçalho) */
  title?: string;
  /** turma / disciplina */
  subtitle?: string;
}

export interface CardLayout {
  ok: boolean;
  error?: string;
  blocks: number;
  rowsPerBlock: number;
  /** centros das bolhas (mm), por questão */
  bubbles: { x: number; y: number }[][];
  bubbleD: number;
}

const L = 'ABCDE';
export const PAGE = { w: 210, h: 297 };
export const MARKER = { left: 15, right: 195, top: 15, bottom: 282, side: 18 };
const D = 7, STROKE = 0.6, NUM_W = 9, GAP_B = 8, BAND_H = 7;
const GRID_TOP = 66, GRID_BOTTOM = 271, AVAIL_W = 168;
const PX_MAX = 10.5, PX_MIN = 9.6, PY_MAX = 10, PY_MIN = 9.4;

/** Maior nº de questões que cabe num cartão com nA alternativas. */
export function cardCapacity(nA: number): number {
  const rowsMax = Math.floor((GRID_BOTTOM - (GRID_TOP + BAND_H + 4)) / PY_MIN);
  return maxBlocks(nA) * rowsMax;
}
function maxBlocks(nA: number): number {
  let b = 1;
  while ((b + 1) * (NUM_W + nA * PX_MIN) + b * GAP_B <= AVAIL_W && b < 5) b++;
  return b;
}

export function cardLayout(o: CardOptions): CardLayout {
  const nQ = Math.max(1, Math.floor(o.nQ)), nA = Math.min(5, Math.max(2, Math.floor(o.nA)));
  const rowsTop = GRID_TOP + BAND_H + 4, rowsH = GRID_BOTTOM - rowsTop;
  const rowsMax = Math.floor(rowsH / PY_MIN), bMax = maxBlocks(nA);
  const fail = (error: string): CardLayout => ({ ok: false, error, blocks: 0, rowsPerBlock: 0, bubbles: [], bubbleD: D });
  let blocks = 1;
  while (Math.ceil(nQ / blocks) > rowsMax && blocks < bMax) blocks++;
  const rows = Math.ceil(nQ / blocks);
  if (rows > rowsMax) return fail(`Com ${nA} alternativas, o cartão comporta até ${bMax * rowsMax} questões.`);
  const py = Math.min(PY_MAX, rowsH / rows);
  let px = PX_MAX;
  while (px > PX_MIN && blocks * (NUM_W + nA * px) + (blocks - 1) * GAP_B > AVAIL_W) px -= 0.1;
  const blockW = NUM_W + nA * px, totalW = blocks * blockW + (blocks - 1) * GAP_B;
  const x0 = PAGE.w / 2 - totalW / 2;
  const bubbles: { x: number; y: number }[][] = [];
  for (let q = 0; q < nQ; q++) {
    const b = Math.floor(q / rows), r = q % rows;
    const bx = x0 + b * (blockW + GAP_B) + NUM_W;
    const y = rowsTop + py * (r + 0.5);
    bubbles.push(Array.from({ length: nA }, (_, a) => ({ x: bx + px * (a + 0.5), y })));
  }
  return { ok: true, blocks, rowsPerBlock: rows, bubbles, bubbleD: D };
}

const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const f = (n: number) => +n.toFixed(2);

export interface SvgOptions {
  /** respostas a desenhar preenchidas (para fixtures/testes): índice ou lista de índices por questão */
  fill?: (number | number[] | null)[];
  /** intensidade do preenchimento 0..1 (1 = preto) */
  fillStrength?: number;
  /** cor de fundo da página */
  paper?: string;
  /** omite textos (útil quando não há fontes disponíveis) */
  noText?: boolean;
}

export function cardSVG(o: CardOptions, s: SvgOptions = {}): string {
  const lay = cardLayout(o);
  if (!lay.ok) throw new Error(lay.error);
  const nA = Math.min(5, Math.max(2, Math.floor(o.nA)));
  const font = `font-family="Archivo, Inter, Arial, Helvetica, sans-serif"`;
  const out: string[] = [];
  const txt = (x: number, y: number, size: number, t: string, extra = '') =>
    s.noText ? '' : `<text x="${f(x)}" y="${f(y)}" font-size="${size}" ${font} ${extra}>${esc(t)}</text>`;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}mm" height="${PAGE.h}mm" viewBox="0 0 ${PAGE.w} ${PAGE.h}">`);
  out.push(`<rect width="${PAGE.w}" height="${PAGE.h}" fill="${s.paper || '#fff'}"/>`);
  // marcadores de canto
  const S = MARKER.side;
  for (const [cx, cy] of [[MARKER.left, MARKER.top], [MARKER.right, MARKER.top], [MARKER.right, MARKER.bottom], [MARKER.left, MARKER.bottom]]) {
    out.push(`<rect x="${f(cx - S / 2)}" y="${f(cy - S / 2)}" width="${S}" height="${S}" fill="#000"/>`);
    out.push(`<rect x="${f(cx - S * 0.33)}" y="${f(cy - S * 0.33)}" width="${f(S * 0.66)}" height="${f(S * 0.66)}" fill="#fff"/>`);
    out.push(`<rect x="${f(cx - S * 0.2)}" y="${f(cy - S * 0.2)}" width="${f(S * 0.4)}" height="${f(S * 0.4)}" fill="#000"/>`);
  }
  // triângulos de alinhamento (meio de cada borda, apontando para dentro)
  const tri = (pts: number[][]) => out.push(`<polygon points="${pts.map(p => p.map(f).join(',')).join(' ')}" fill="#000"/>`);
  tri([[102, 4], [108, 4], [105, 8.5]]);
  tri([[102, 293], [108, 293], [105, 288.5]]);
  tri([[3.5, 145.5], [3.5, 151.5], [8, 148.5]]);
  tri([[206.5, 145.5], [206.5, 151.5], [202, 148.5]]);
  // cabeçalho
  out.push(`<rect x="70" y="9" width="70" height="10" rx="5" fill="#000"/>`);
  out.push(txt(105, 16.3, 5.6, 'CARTÃO-RESPOSTA', 'font-weight="800" fill="#fff" text-anchor="middle" letter-spacing="0.3"'));
  const sub = [o.title, o.subtitle].filter(Boolean).join(' · ');
  if (sub) out.push(txt(105, 25, 4, sub.slice(0, 70), 'font-weight="600" text-anchor="middle" fill="#222"'));
  out.push(txt(30, 36, 3.6, 'Nome:', 'font-weight="600" fill="#222"'));
  out.push(`<line x1="42" y1="36.6" x2="185" y2="36.6" stroke="#555" stroke-width="0.25"/>`);
  out.push(txt(30, 45, 3.6, 'Turma:', 'font-weight="600" fill="#222"'));
  out.push(`<line x1="43" y1="45.6" x2="88" y2="45.6" stroke="#555" stroke-width="0.25"/>`);
  out.push(txt(94, 45, 3.6, 'Nº:', 'font-weight="600" fill="#222"'));
  out.push(`<line x1="101" y1="45.6" x2="125" y2="45.6" stroke="#555" stroke-width="0.25"/>`);
  out.push(txt(131, 45, 3.6, 'Data:', 'font-weight="600" fill="#222"'));
  out.push(`<line x1="142" y1="45.6" x2="185" y2="45.6" stroke="#555" stroke-width="0.25"/>`);
  out.push(txt(30, 54, 3, 'Preencha todo o círculo com caneta preta ou azul. Uma alternativa por questão. Não rasure.', 'fill="#333"'));
  out.push(txt(30, 59.5, 3, 'Marque assim:', 'fill="#333"'));
  out.push(`<circle cx="53.5" cy="58.4" r="1.9" fill="#000"/>`);
  out.push(txt(58, 59.5, 3, 'Não dobre o cartão e mantenha os 4 quadrados dos cantos visíveis.', 'fill="#333"'));
  // blocos de questões
  const rows = lay.rowsPerBlock, r = (D - STROKE) / 2;
  for (let b = 0; b < lay.blocks; b++) {
    const first = lay.bubbles[b * rows];
    if (!first) break;
    const bx0 = first[0].x - (first[1].x - first[0].x) / 2 - NUM_W, bx1 = first[nA - 1].x + (first[1].x - first[0].x) / 2;
    out.push(`<rect x="${f(bx0)}" y="${GRID_TOP}" width="${f(bx1 - bx0)}" height="${BAND_H}" rx="1.5" fill="#000"/>`);
    out.push(txt(bx0 + NUM_W / 2, GRID_TOP + 5, 3.6, 'Nº', 'font-weight="800" fill="#fff" text-anchor="middle"'));
    first.forEach((p, a) => out.push(txt(p.x, GRID_TOP + 5.1, 4, L[a], 'font-weight="800" fill="#fff" text-anchor="middle"')));
  }
  const strength = Math.max(0, Math.min(1, s.fillStrength ?? 1)), g = Math.round(255 * (1 - strength));
  const fillCol = `rgb(${Math.round(g * 0.55)},${Math.round(g * 0.6)},${g})`;
  lay.bubbles.forEach((row, q) => {
    out.push(txt(row[0].x - (row[1].x - row[0].x) / 2 - NUM_W / 2, row[0].y + 1.5, 4.2, String(q + 1), 'font-weight="800" fill="#000" text-anchor="middle"'));
    const want = s.fill?.[q];
    const marked = want == null ? [] : Array.isArray(want) ? want : [want];
    row.forEach((p, a) => {
      out.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(r)}" fill="#fff" stroke="#000" stroke-width="${STROKE}"/>`);
      out.push(txt(p.x, p.y + 0.85, 2.4, L[a], 'font-weight="600" fill="#d2d2d2" text-anchor="middle"'));
      if (marked.includes(a)) out.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(r * 0.92)}" fill="${fillCol}"/>`);
    });
  });
  out.push(txt(105, 276.5, 2.6, `${o.nQ} questões · alternativas A–${L[nA - 1]} · Corretor de Gabarito`, 'fill="#777" text-anchor="middle"'));
  out.push('</svg>');
  return out.join('');
}
