// Aba "Gabaritos": vários gabaritos (prova/turma), edição e impressão do cartão-resposta.
import { cardCapacity, cardLayout, cardSVG } from '../card/card';
import { countResults, deleteKey, newKey, putKey } from '../core/db';
import { fileSafe } from '../core/export';
import { fmt, LETTERS } from '../core/format';
import { $, download, emit, fillKeySelect, onChange, reloadKeys, saveActive, setActive, state, toast } from './state';

const MAX_Q = 60;

function resize(n: number) {
  const k = state.active;
  n = Math.max(1, Math.min(MAX_Q, n | 0));
  const each = k.key.length ? k.val[k.val.length - 1] : 1;
  while (k.key.length < n) { k.key.push(-1); k.val.push(each); }
  k.key.length = n; k.val.length = n;
}

function render() {
  const k = state.active;
  if (!k) return;
  fillKeySelect($<HTMLSelectElement>('keySel'));
  $<HTMLInputElement>('kName').value = k.name;
  $<HTMLInputElement>('kGroup').value = k.group;
  $<HTMLInputElement>('nQ').value = String(k.key.length);
  $<HTMLSelectElement>('nA').value = String(k.nA);
  $<HTMLInputElement>('total').value = String(k.total);
  $('qlist').innerHTML = k.key.map((a, i) => `<div class="q"><div class="n">${i + 1}</div><div class="alts">${
    [...LETTERS.slice(0, k.nA)].map((l, j) => `<button class="alt" data-q="${i}" data-a="${j}" aria-pressed="${a === j}" aria-label="Questão ${i + 1}, alternativa ${l}">${l}</button>`).join('')
  }</div><input type="number" step="0.25" min="0" inputmode="decimal" data-v="${i}" value="${k.val[i]}" aria-label="Valor da questão ${i + 1}"></div>`).join('');
  renderSum();
  const lay = cardLayout({ nQ: k.key.length, nA: k.nA });
  $('printMsg').textContent = lay.ok
    ? `Cartão A4 em ${lay.blocks} coluna${lay.blocks > 1 ? 's' : ''}.`
    : `${lay.error} (máx. ${cardCapacity(k.nA)})`;
  $<HTMLButtonElement>('btnPrint').disabled = $<HTMLButtonElement>('btnSvg').disabled = !lay.ok;
}

function renderSum() {
  const k = state.active;
  const s = k.val.reduce((a, b) => a + (+b || 0), 0), miss = k.key.filter(x => x < 0).length;
  $('sum').innerHTML = `Soma dos valores: <b>${fmt(s)}</b>${Math.abs(s - k.total) > 0.001 ? ` <span class="warn">(nota total informada: ${fmt(k.total)})</span>` : ''}${miss ? ` · <span class="bad">${miss} questão(ões) sem gabarito</span>` : ''}${k.sample ? ' · <span class="msg">gabarito de exemplo</span>' : ''}`;
}

/** Mudança feita pelo usuário: salva e avisa as outras abas. */
function changed(full = true) {
  state.active.sample = false;
  saveActive();
  if (full) render(); else renderSum();
}

function printCard() {
  const k = state.active;
  const svg = cardSVG({ nQ: k.key.length, nA: k.nA, title: k.name, subtitle: k.group });
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cartão-resposta — ${k.name.replace(/</g, '')}</title>
<style>@page{size:A4;margin:0}html,body{margin:0;padding:0}svg{display:block;width:210mm;height:297mm}
@media screen{body{background:#888}svg{margin:12px auto;background:#fff;box-shadow:0 2px 12px #0005;max-width:100%;height:auto}}</style>
</head><body>${svg}<script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const w = window.open(url, '_blank');
  if (!w) { // bloqueador de pop-up / modo app no iOS: baixa o arquivo
    download(`cartao-${fileSafe(k.name)}.html`, html, 'text/html');
    toast('Abra o arquivo baixado e imprima (A4, sem margens).');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function initKeys() {
  $<HTMLSelectElement>('keySel').addEventListener('change', e => setActive((e.target as HTMLSelectElement).value));
  $('btnNewKey').addEventListener('click', async () => {
    const k = await putKey(newKey({ name: `Prova ${state.keys.length + 1}` }));
    await reloadKeys(k.id);
    $<HTMLInputElement>('kName').select();
  });
  $('btnDupKey').addEventListener('click', async () => {
    const src = state.active;
    const { id: _old, ...copy } = structuredClone(src);
    const k = await putKey(newKey({ ...copy, name: src.name + ' (cópia)', sample: false, createdAt: Date.now() }));
    await reloadKeys(k.id);
    toast('Gabarito duplicado.');
  });
  $('btnDelKey').addEventListener('click', async () => {
    const k = state.active, n = await countResults(k.id);
    if (!confirm(`Excluir o gabarito “${k.name}”${n ? ` e as ${n} correções registradas nele` : ''}?`)) return;
    await deleteKey(k.id);
    if (state.keys.length <= 1) await putKey(newKey({ name: 'Prova 1' }));
    await reloadKeys('');
    toast('Gabarito excluído.');
  });
  $('kName').addEventListener('input', e => { state.active.name = (e.target as HTMLInputElement).value || 'Sem nome'; saveActive(); });
  $('kName').addEventListener('change', () => { changed(false); fillKeySelect($<HTMLSelectElement>('keySel')); emitLater(); });
  $('kGroup').addEventListener('input', e => { state.active.group = (e.target as HTMLInputElement).value; saveActive(); });
  $('kGroup').addEventListener('change', () => { fillKeySelect($<HTMLSelectElement>('keySel')); emitLater(); });
  $('qlist').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.alt'); if (!b) return;
    const k = state.active, q = +b.dataset.q!, a = +b.dataset.a!;
    k.key[q] = k.key[q] === a ? -1 : a;
    // atualiza só a linha (mantém a rolagem e o foco)
    b.parentElement!.querySelectorAll('.alt').forEach((x, j) => x.setAttribute('aria-pressed', String(k.key[q] === j)));
    changed(false);
  });
  $('qlist').addEventListener('input', e => {
    const i = (e.target as HTMLElement).dataset.v; if (i == null) return;
    state.active.val[+i] = parseFloat((e.target as HTMLInputElement).value.replace(',', '.')) || 0;
    changed(false);
  });
  $('nQ').addEventListener('change', e => { resize(+(e.target as HTMLInputElement).value); changed(); emitLater(); });
  $('nA').addEventListener('change', e => {
    const k = state.active; k.nA = +(e.target as HTMLSelectElement).value;
    k.key = k.key.map(x => (x >= k.nA ? -1 : x)); changed(); emitLater();
  });
  $('total').addEventListener('change', e => { state.active.total = parseFloat((e.target as HTMLInputElement).value.replace(',', '.')) || 0; changed(false); });
  $('btnSplit').addEventListener('click', () => {
    const k = state.active, n = k.key.length;
    k.val = k.key.map(() => Math.round((k.total / n) * 100) / 100); changed();
  });
  $('btnPrint').addEventListener('click', printCard);
  $('btnSvg').addEventListener('click', () => {
    const k = state.active;
    download(`cartao-${fileSafe(k.name)}.svg`, cardSVG({ nQ: k.key.length, nA: k.nA, title: k.name, subtitle: k.group }), 'image/svg+xml');
  });
  onChange(render);
}

// avisa a aba Corrigir/Resultados sobre nome/estrutura alterados sem redesenhar esta aba no meio da digitação
let t = 0;
function emitLater() { clearTimeout(t); t = window.setTimeout(() => emit(render), 50); }
