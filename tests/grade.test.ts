import { describe, expect, it } from 'vitest';
import { grade } from '../src/core/grade';
import { newKey } from '../src/core/db';
import type { AnalyzeResult } from '../src/omr';

const bubbles = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i, y: 0, r: 5, dark: 0 }));
const read = (marked: number[][], nAlt = 4): AnalyzeResult => ({
  ok: true, nAlt, blocks: 1, orientation: 0, markers: [],
  questions: marked.map(m => ({ marked: m, bubbles: bubbles(nAlt) })),
});

describe('correção', () => {
  const key = newKey({ nA: 4, key: [3, 3, 1, 2], val: [2.5, 2.5, 2.5, 2.5], total: 10 });

  it('soma pontos dos acertos; branco, errado e dupla marcação valem zero', () => {
    const g = grade(read([[3], [0], [], [1, 2]]), key);
    expect(g.err).toBeUndefined();
    if (!g.qs) return;
    expect(g.qs.map(q => q.st)).toEqual(['ok', 'bad', 'blank', 'multi']);
    expect(g.pts).toBe(2.5);
    expect(g.hits).toBe(1);
    expect(g.total).toBe(10);
    expect(g.sig).toBe('3|0||12');
  });

  it('avisa quando o nº de questões não bate com o gabarito', () => {
    expect(grade(read([[0], [1], [2]]), key).err).toBe('Li 3 questões; o gabarito tem 4.');
  });

  it('avisa quando o nº de alternativas não bate com o gabarito', () => {
    expect(grade(read([[0], [1], [2], [3]], 5), key).err).toBe('Li 5 alternativas; o gabarito tem 4.');
  });

  it('repassa o motivo da falha de leitura', () => {
    expect(grade({ ok: false, reason: 'Marcadores não encontrados' }, key).err).toBe('Marcadores não encontrados');
  });

  it('valores diferentes por questão', () => {
    const k = newKey({ nA: 2, key: [0, 1], val: [1, 3], total: 4 });
    const g = grade(read([[0], [1]], 2), k);
    expect(g.qs && g.pts).toBe(4);
  });
});
