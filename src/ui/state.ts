// Estado compartilhado entre as abas: lista de gabaritos e o gabarito em uso.
import { listKeys, prefs, putKey } from '../core/db';
import type { AnswerKey } from '../core/types';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

type Listener = () => void;
const listeners = new Set<Listener>();

export const state = {
  keys: [] as AnswerKey[],
  activeId: '' as string,
  get active(): AnswerKey {
    return this.keys.find(k => k.id === this.activeId) || this.keys[0];
  },
};

export function onChange(f: Listener) { listeners.add(f); }
/** Notifica as abas; `skip` permite à aba que originou a mudança não se redesenhar. */
export function emit(skip?: Listener) { listeners.forEach(f => f !== skip && f()); }

export async function reloadKeys(activeId?: string) {
  state.keys = await listKeys();
  const want = activeId ?? prefs.get<string>('activeKey', '');
  state.activeId = state.keys.some(k => k.id === want) ? want : state.keys[0]?.id || '';
  prefs.set('activeKey', state.activeId);
  emit();
}

export function setActive(id: string) {
  if (id === state.activeId) return;
  state.activeId = id;
  prefs.set('activeKey', id);
  emit();
}

let saveTimer = 0;
/** Salva o gabarito ativo (com pequeno atraso para não gravar a cada tecla). */
export function saveActive(now = false) {
  const k = state.active;
  if (!k) return;
  clearTimeout(saveTimer);
  const run = () => void putKey(k);
  if (now) run(); else saveTimer = window.setTimeout(run, 300);
}

/** Preenche um <select> com os gabaritos. */
export function fillKeySelect(sel: HTMLSelectElement, selected = state.activeId) {
  sel.innerHTML = state.keys
    .map(k => `<option value="${k.id}">${escapeHtml(k.name)}${k.group ? ' — ' + escapeHtml(k.group) : ''}</option>`)
    .join('');
  sel.value = selected;
}

const escapeHtml = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

let toastTimer = 0;
export function toast(text: string, action?: { label: string; run: () => void }, ms = 3500) {
  const t = $('toast');
  t.innerHTML = '';
  const span = document.createElement('span'); span.textContent = text; t.append(span);
  if (action) {
    const b = document.createElement('button'); b.textContent = action.label;
    b.onclick = () => { t.hidden = true; action.run(); };
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  if (ms > 0) toastTimer = window.setTimeout(() => (t.hidden = true), ms);
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
