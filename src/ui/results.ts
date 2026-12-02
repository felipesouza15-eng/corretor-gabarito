// Aba "Resultados": histórico por gabarito (IndexedDB) e exportação TSV/CSV/XLSX.
import { addResult, clearResults, deleteResult, listResults } from '../core/db';
import { fileSafe, resultTable, toCSV, toTSV, toXLSX } from '../core/export';
import { answerText, dateTime, esc, fmt } from '../core/format';
import type { ResultRecord } from '../core/types';
import { $, download, fillKeySelect, onChange, state, toast } from './state';

let viewId = '';
let rows: ResultRecord[] = [];

const viewKey = () => state.keys.find(k => k.id === viewId) || state.active;

export async function renderResults() {
  if (!state.keys.some(k => k.id === viewId)) viewId = state.activeId;
  fillKeySelect($<HTMLSelectElement>('resKey'), viewId);
  const key = viewKey();
  rows = await listResults(key.id);
  $('results').innerHTML = rows.length
    ? rows.map(r => `<tr><td>${esc(r.student)}<small>${dateTime(r.createdAt)}</small></td><td>${esc(r.marked.map(answerText).join(' '))}</td><td class="r">${r.hits}/${r.n}</td><td class="r"><b>${fmt(r.pts)}</b></td><td class="r"><button data-del="${r.id}" aria-label="Excluir ${esc(r.student)}">✕</button></td></tr>`).join('')
    : '<tr><td colspan="5" class="msg">Nenhuma nota registrada para este gabarito.</td></tr>';
  if (rows.length) {
    const notas = rows.map(r => r.pts), media = notas.reduce((a, b) => a + b, 0) / notas.length;
    const total = rows[rows.length - 1].total;
    // questões com mais erros: ajuda a ver o que a turma não entendeu
    const n = key.key.length, wrong = Array.from({ length: n }, (_, q) => rows.filter(r => r.status[q] && r.status[q] !== 'ok').length);
    const worst = wrong.map((w, q) => [w, q]).filter(([w]) => w > 0).sort((a, b) => b[0] - a[0]).slice(0, 3);
    $('resStats').innerHTML = `${rows.length} aluno(s) · média <b>${fmt(media)}</b> / ${fmt(total)} · maior ${fmt(Math.max(...notas))} · menor ${fmt(Math.min(...notas))}` +
      (worst.length ? ` · mais erradas: ${worst.map(([w, q]) => `Q${q + 1} (${w})`).join(', ')}` : '');
  } else $('resStats').textContent = '';
  for (const id of ['btnCopy', 'btnCsv', 'btnXlsx', 'btnClear']) $<HTMLButtonElement>(id).disabled = !rows.length;
}

export function initResults() {
  $<HTMLSelectElement>('resKey').addEventListener('change', e => { viewId = (e.target as HTMLSelectElement).value; void renderResults(); });
  $('results').addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-del]'); if (!b) return;
    const r = rows.find(x => x.id === b.dataset.del);
    await deleteResult(b.dataset.del!);
    await renderResults();
    if (r) toast(`Nota de ${r.student} excluída.`, { label: 'Desfazer', run: () => void addResult(r).then(renderResults) });
  });
  $('btnClear').addEventListener('click', async () => {
    const b = $('btnClear');
    if (!b.dataset.sure) {
      b.dataset.sure = '1'; b.textContent = 'Toque de novo para apagar';
      setTimeout(() => { delete b.dataset.sure; b.textContent = 'Limpar lista'; }, 4000);
      return;
    }
    delete b.dataset.sure; b.textContent = 'Limpar lista';
    await clearResults(viewKey().id);
    await renderResults();
  });
  $('btnCopy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(toTSV(resultTable(viewKey(), rows)));
      $('copyMsg').textContent = 'Copiado. Cole direto no Excel ou no Google Planilhas.';
    } catch { $('copyMsg').textContent = 'Não consegui copiar aqui. Use “Baixar CSV” ou “Baixar Excel”.'; }
  });
  const base = () => { const k = viewKey(); return `notas-${fileSafe(k.name + (k.group ? '-' + k.group : ''))}`; };
  $('btnCsv').addEventListener('click', () => download(base() + '.csv', toCSV(resultTable(viewKey(), rows)), 'text/csv;charset=utf-8'));
  $('btnXlsx').addEventListener('click', () => {
    const k = viewKey();
    download(base() + '.xlsx', toXLSX(resultTable(k, rows), k.name) as BlobPart, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });
  onChange(() => { if (!$('tab-res').hidden) void renderResults(); });
}
