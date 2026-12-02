// Cliente do motor: um pequeno pool de Web Workers. Na câmera ao vivo, cada quadro vai para
// um worker livre; com 2 workers dois quadros são analisados em paralelo (dobra as leituras/s
// em celulares com vários núcleos). Sem suporte a Worker, cai para a thread principal.
import { analyze } from '../omr/analyze';
import type { AnalyzeOptions, AnalyzeResult } from '../omr/types';
import type { WorkerRequest, WorkerResponse } from '../omr/worker';

interface Slot { w: Worker; busy: boolean; spare: ArrayBuffer | null; resolve?: (r: { res: AnalyzeResult; ms: number }) => void }

const POOL = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1));
let slots: Slot[] | null = null;
let seq = 0;

function pool(): Slot[] {
  if (slots) return slots;
  slots = [];
  try {
    for (let i = 0; i < POOL; i++) {
      const w = new Worker(new URL('../omr/worker.ts', import.meta.url), { type: 'module' });
      const s: Slot = { w, busy: false, spare: null };
      w.onmessage = (e: MessageEvent<WorkerResponse>) => {
        s.busy = false; s.spare = e.data.buffer;
        const r = s.resolve; s.resolve = undefined;
        r?.({ res: e.data.res, ms: e.data.ms });
      };
      w.onerror = () => { s.busy = false; const r = s.resolve; s.resolve = undefined; r?.({ res: { ok: false, reason: 'Falha no Worker' }, ms: 0 }); };
      slots.push(s);
    }
  } catch { slots = []; }
  return slots;
}

/** Há worker livre? (a câmera só captura um quadro novo quando houver) */
export const hasFreeSlot = () => { const p = pool(); return p.length ? p.some(s => !s.busy) : !mainBusy; };
export const poolSize = () => pool().length || 1;

let mainBusy = false;

/**
 * Analisa uma imagem. `fill` recebe um buffer (reaproveitado quando possível) e deve preencher
 * os pixels RGBA. Devolve null se não houver worker livre.
 */
export function analyzeAsync(width: number, height: number, fill: (buf: Uint8ClampedArray) => void, opts?: AnalyzeOptions):
  Promise<{ res: AnalyzeResult; ms: number; id: number }> | null {
  const p = pool(), id = ++seq, bytes = width * height * 4;
  if (!p.length) { // sem Worker: thread principal
    if (mainBusy) return null;
    mainBusy = true;
    const buf = new Uint8ClampedArray(bytes); fill(buf);
    const t0 = performance.now();
    return new Promise(r => setTimeout(() => {
      const res = analyze({ width, height, data: buf }, opts); mainBusy = false;
      r({ res, ms: performance.now() - t0, id });
    }, 0));
  }
  const s = p.find(x => !x.busy);
  if (!s) return null;
  s.busy = true;
  const buffer = s.spare && s.spare.byteLength === bytes ? s.spare : new ArrayBuffer(bytes);
  s.spare = null;
  fill(new Uint8ClampedArray(buffer));
  return new Promise(resolve => {
    s.resolve = ({ res, ms }) => resolve({ res, ms, id });
    const msg: WorkerRequest = { id, width, height, buffer, opts };
    s.w.postMessage(msg, [buffer]);
  });
}

/** Análise única (foto): espera um worker livre. */
export async function analyzeOnce(img: ImageData, opts?: AnalyzeOptions): Promise<{ res: AnalyzeResult; ms: number }> {
  for (let i = 0; i < 200; i++) {
    const job = analyzeAsync(img.width, img.height, b => b.set(img.data), opts);
    if (job) return job;
    await new Promise(r => setTimeout(r, 15));
  }
  const t0 = performance.now();
  return { res: analyze(img, opts), ms: performance.now() - t0 };
}
