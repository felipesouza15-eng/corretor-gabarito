import { describe, expect, it } from 'vitest';
import { cardCapacity, cardLayout, cardSVG, MARKER } from '../src/card/card';

describe('cartão-resposta', () => {
  it('escolhe o nº de colunas pelo tamanho da prova', () => {
    expect(cardLayout({ nQ: 10, nA: 4 }).blocks).toBe(1);
    expect(cardLayout({ nQ: 30, nA: 5 }).blocks).toBe(2);
    expect(cardLayout({ nQ: 60, nA: 4 }).blocks).toBe(3);
  });

  it('bolhas respeitam os limites do motor (3,5%–14% da distância entre marcadores)', () => {
    const W = MARKER.right - MARKER.left;
    for (const nA of [2, 3, 4, 5]) for (const nQ of [1, 10, 20, cardCapacity(nA)]) {
      const l = cardLayout({ nQ, nA });
      expect(l.ok, `${nQ}x${nA}`).toBe(true);
      expect(l.bubbleD / W).toBeGreaterThan(0.035 * 1.08);
      // nada fora da área entre os marcadores
      for (const row of l.bubbles) for (const b of row) {
        expect(b.x).toBeGreaterThan(MARKER.left + MARKER.side / 2);
        expect(b.x).toBeLessThan(MARKER.right - MARKER.side / 2);
        expect(b.y).toBeLessThan(MARKER.bottom - MARKER.side / 2);
      }
    }
  });

  it('comporta 60 questões com até 4 alternativas', () => {
    expect(cardCapacity(4)).toBeGreaterThanOrEqual(60);
    expect(cardCapacity(5)).toBeGreaterThanOrEqual(40);
  });

  it('recusa provas que não cabem, com mensagem', () => {
    const l = cardLayout({ nQ: 60, nA: 5 });
    expect(l.ok).toBe(false);
    expect(l.error).toMatch(/comporta até \d+ questões/);
  });

  it('gera SVG A4 com escape do título', () => {
    const s = cardSVG({ nQ: 5, nA: 4, title: 'Prova <1> & "teste"' });
    expect(s.startsWith('<svg')).toBe(true);
    expect(s).toContain('width="210mm" height="297mm"');
    expect(s).toContain('Prova &lt;1&gt; &amp; &quot;teste&quot;');
  });
});
