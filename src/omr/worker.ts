/// <reference lib="webworker" />
// Web Worker: roda o motor fora da thread da interface.
import { analyze } from './analyze';
import type { AnalyzeOptions, AnalyzeResult } from './types';

export interface WorkerRequest {
  id: number;
  width: number;
  height: number;
  /** pixels RGBA (transferido, sem cópia) */
  buffer: ArrayBuffer;
  opts?: AnalyzeOptions;
}
export interface WorkerResponse {
  id: number;
  res: AnalyzeResult;
  /** tempo de análise em ms */
  ms: number;
  /** buffer devolvido para reaproveitamento */
  buffer: ArrayBuffer;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, width, height, buffer, opts } = e.data;
  const t0 = performance.now();
  let res: AnalyzeResult;
  try {
    res = analyze({ width, height, data: new Uint8ClampedArray(buffer) }, opts);
  } catch (err) {
    res = { ok: false, reason: 'Erro na leitura: ' + (err instanceof Error ? err.message : String(err)) };
  }
  const msg: WorkerResponse = { id, res, ms: performance.now() - t0, buffer };
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, [buffer]);
};
