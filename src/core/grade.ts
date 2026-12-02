import type { AnalyzeResult, Bubble } from '../omr/types';
import type { AnswerKey, QStatus } from './types';

export interface GradedQuestion {
  st: QStatus;
  /** marcadas */
  m: number[];
  /** gabarito */
  k: number;
  b: Bubble[];
  /** pontos obtidos */
  v: number;
}

export type Graded =
  | { err: string; qs?: undefined }
  | { err?: undefined; qs: GradedQuestion[]; pts: number; hits: number; total: number; sig: string };

export const keyTotal = (k: AnswerKey) => k.val.reduce((a, b) => a + (+b || 0), 0);

/** Corrige uma leitura do motor contra um gabarito (mesma regra do protótipo). */
export function grade(res: AnalyzeResult, key: AnswerKey): Graded {
  const n = key.key.length;
  if (!res.ok) return { err: res.reason };
  if (res.questions.length !== n) return { err: `Li ${res.questions.length} questões; o gabarito tem ${n}.` };
  if (res.nAlt !== key.nA) return { err: `Li ${res.nAlt} alternativas; o gabarito tem ${key.nA}.` };
  let pts = 0, hits = 0;
  const qs = res.questions.map((q, i): GradedQuestion => {
    const k = key.key[i], m = q.marked;
    const st: QStatus = m.length === 0 ? 'blank' : m.length > 1 ? 'multi' : m[0] === k ? 'ok' : 'bad';
    const v = st === 'ok' ? +key.val[i] || 0 : 0;
    if (st === 'ok') { pts += v; hits++; }
    return { st, m, k, b: q.bubbles, v };
  });
  return { qs, pts, hits, total: keyTotal(key), sig: qs.map(q => q.m.join('')).join('|') };
}
