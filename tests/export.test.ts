import { describe, expect, it } from 'vitest';
import { inflateRawSync } from 'node:zlib';
import { crc32, fileSafe, resultTable, toCSV, toTSV, toXLSX, zipStore } from '../src/core/export';
import { newKey } from '../src/core/db';
import type { ResultRecord } from '../src/core/types';

const key = newKey({ name: 'Prova 1', nA: 4, key: [0, 1], val: [5, 5], total: 10 });
const res = (student: string, marked: number[][], pts: number): ResultRecord => ({
  id: student, keyId: key.id, student, marked, status: [], hits: pts / 5, n: 2, pts, total: 10, createdAt: Date.UTC(2026, 2, 10, 12),
});
const table = resultTable(key, [res('Ana', [[0], [1]], 10), res('Bruno; "B"', [[], [2, 3]], 0), res('=1+1', [[0], [3]], 5.5)]);

/** Lê um zip "store" (ou deflate) e devolve {nome: texto}. */
function unzip(z: Uint8Array): Record<string, string> {
  const dv = new DataView(z.buffer, z.byteOffset, z.byteLength), out: Record<string, string> = {};
  let p = 0;
  while (dv.getUint32(p, true) === 0x04034b50) {
    const method = dv.getUint16(p + 8, true), crc = dv.getUint32(p + 14, true), size = dv.getUint32(p + 18, true);
    const nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
    const name = new TextDecoder().decode(z.subarray(p + 30, p + 30 + nl));
    let data = z.subarray(p + 30 + nl + xl, p + 30 + nl + xl + size);
    if (method === 8) data = inflateRawSync(data);
    expect(crc32(data)).toBe(crc);
    out[name] = new TextDecoder().decode(data);
    p += 30 + nl + xl + size;
  }
  return out;
}

describe('exportação', () => {
  it('tabela: cabeçalho e respostas por questão', () => {
    expect(table[0]).toEqual(['Aluno', 'Data', 'Q1', 'Q2', 'Acertos', 'Questões', 'Nota', 'Nota máx.']);
    expect(table[1].slice(2, 4)).toEqual(['A', 'B']);
    expect(table[2].slice(2, 4)).toEqual(['-', 'C+D']);
  });

  it('TSV com vírgula decimal (cola no Excel/Planilhas em pt-BR)', () => {
    const t = toTSV(table).split('\n');
    expect(t).toHaveLength(4);
    expect(t[3].split('\t').at(-2)).toBe('5,5');
  });

  it('CSV com BOM, ";" e aspas quando necessário; sem injeção de fórmula', () => {
    const c = toCSV(table);
    expect(c.charCodeAt(0)).toBe(0xfeff);
    const lines = c.slice(1).trim().split('\r\n');
    expect(lines[0].startsWith('Aluno;Data;Q1;Q2')).toBe(true);
    expect(lines[2].startsWith('"Bruno; ""B"""')).toBe(true);
    expect(lines[3].startsWith("'=1+1;")).toBe(true);
    expect(lines[3]).toContain(';5,5;10');
  });

  it('XLSX válido: estrutura OOXML, números como número, texto escapado', () => {
    const files = unzip(toXLSX(table, 'Prova 1'));
    expect(Object.keys(files).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
    const sheet = files['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('<c r="G4"><v>5.5</v></c>');
    expect(sheet).toContain('Bruno; &quot;B&quot;');
    expect(files['xl/workbook.xml']).toContain('name="Prova 1"');
    for (const xml of Object.values(files)) expect(xml.startsWith('<?xml')).toBe(true);
  });

  it('zip abre com o unzip do sistema', async () => {
    const { execFileSync } = await import('node:child_process');
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const dir = mkdtempSync(tmpdir() + '/xlsx-');
    writeFileSync(dir + '/a.xlsx', toXLSX(table));
    let out = '';
    try { out = execFileSync('unzip', ['-t', dir + '/a.xlsx']).toString(); } catch (e) { out = String((e as { stdout?: Buffer }).stdout ?? 'sem unzip'); }
    if (!out.includes('sem unzip') && !/not found/.test(out)) expect(out).toContain('No errors detected');
  });

  it('crc32 conhecido', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(zipStore([]).length).toBe(22);
  });

  it('nome de arquivo seguro', () => {
    expect(fileSafe('Avaliação 1º bim. / 7ºA')).toBe('Avaliacao_1o_bim_7oA');
  });
});
