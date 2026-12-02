/** Imagem RGBA no formato do ImageData (também aceita objetos simples, p.ex. em testes/Worker). */
export interface RGBAImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface Point {
  x: number;
  y: number;
}

/** Marcador de canto detectado (centro em coordenadas da imagem + lado aproximado em px). */
export interface Marker extends Point {
  side: number;
}

export interface Bubble extends Point {
  /** raio em px da imagem de entrada */
  r: number;
  /** preenchimento 0..1 (0 = papel, 1 = totalmente escuro) */
  dark: number;
}

export interface Question {
  /** índices marcados (0 = A) */
  marked: number[];
  bubbles: Bubble[];
}

export interface AnalyzeOptions {
  /** largura da imagem retificada (padrão 480) */
  rectW?: number;
  /** limiar de preenchimento (padrão 0.28) */
  fillThr?: number;
  /** detectar orientação (90°/180°/270°) — padrão true */
  orientation?: boolean;
  /** devolver a imagem retificada (para depuração) */
  keepRect?: boolean;
}

/** Rotação do cartão na foto, em graus no sentido horário. */
export type Orientation = 0 | 90 | 180 | 270;

export interface AnalyzeOk {
  ok: true;
  /** cantos do cartão na ordem sup-esq, sup-dir, inf-dir, inf-esq (já corrigida pela orientação) */
  markers: Marker[];
  nAlt: number;
  /** nº de colunas (blocos) de questões detectadas */
  blocks: number;
  orientation: Orientation;
  questions: Question[];
  rect?: { W: number; H: number; data: Uint8Array };
}

export interface AnalyzeFail {
  ok: false;
  reason: string;
  markers?: Marker[];
}

export type AnalyzeResult = AnalyzeOk | AnalyzeFail;
