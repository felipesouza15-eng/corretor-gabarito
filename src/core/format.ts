export const LETTERS = 'ABCDE';

/** Número no formato brasileiro, até 2 casas. */
export const fmt = (v: number) => (Math.round(v * 100) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export const esc = (t: unknown) =>
  String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** "A", "B+C" ou "-" (em branco). */
export const answerText = (m: number[]) => (m.length ? m.map(j => LETTERS[j]).join('+') : '-');

export const dateTime = (t: number) =>
  new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

export const uid = () =>
  (globalThis.crypto && 'randomUUID' in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
