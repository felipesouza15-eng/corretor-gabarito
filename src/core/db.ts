// Persistência: gabaritos e histórico de correções no IndexedDB (lib `idb`).
// Preferências pequenas (gabarito ativo, câmera escolhida) ficam no localStorage.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { uid } from './format';
import type { AnswerKey, ResultRecord } from './types';

interface Schema extends DBSchema {
  keys: { key: string; value: AnswerKey };
  results: { key: string; value: ResultRecord; indexes: { keyId: string } };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
export function db() {
  dbp ??= openDB<Schema>('corretor-gabarito', 1, {
    upgrade(d) {
      d.createObjectStore('keys', { keyPath: 'id' });
      const r = d.createObjectStore('results', { keyPath: 'id' });
      r.createIndex('keyId', 'keyId');
    },
  });
  return dbp;
}

export const prefs = {
  get<T>(k: string, d: T): T {
    try { const v = localStorage.getItem('gab.' + k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
  },
  set(k: string, v: unknown) {
    try { localStorage.setItem('gab.' + k, JSON.stringify(v)); } catch { /* modo privado */ }
  },
  del(k: string) {
    try { localStorage.removeItem('gab.' + k); } catch { /* idem */ }
  },
};

export async function listKeys(): Promise<AnswerKey[]> {
  return (await (await db()).getAll('keys')).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function getKey(id: string) { return (await db()).get('keys', id); }
export async function putKey(k: AnswerKey) { k.updatedAt = Date.now(); await (await db()).put('keys', k); return k; }
export async function deleteKey(id: string) {
  const d = await db(), tx = d.transaction(['keys', 'results'], 'readwrite');
  await tx.objectStore('keys').delete(id);
  for (const k of await tx.objectStore('results').index('keyId').getAllKeys(id)) await tx.objectStore('results').delete(k);
  await tx.done;
}

export async function listResults(keyId: string): Promise<ResultRecord[]> {
  return (await (await db()).getAllFromIndex('results', 'keyId', keyId)).sort((a, b) => a.createdAt - b.createdAt);
}
export async function countResults(keyId: string) { return (await db()).countFromIndex('results', 'keyId', keyId); }
export async function addResult(r: ResultRecord) { await (await db()).put('results', r); }
export async function deleteResult(id: string) { await (await db()).delete('results', id); }
export async function clearResults(keyId: string) {
  const d = await db(), tx = d.transaction('results', 'readwrite');
  for (const k of await tx.store.index('keyId').getAllKeys(keyId)) await tx.store.delete(k);
  await tx.done;
}

export function newKey(p: Partial<AnswerKey> = {}): AnswerKey {
  const n = p.key?.length ?? 10, now = Date.now();
  return {
    id: uid(), name: 'Nova prova', group: '', nA: 4, total: 10,
    key: Array(n).fill(-1), val: Array(n).fill(Math.round((10 / n) * 100) / 100),
    createdAt: now, updatedAt: now, ...p,
  };
}

/**
 * Primeira abertura: migra o gabarito e as notas do protótipo (localStorage "gab.cfg"/"gab.results")
 * ou cria o gabarito de exemplo, compatível com a foto de exemplo.
 */
export async function ensureSeed(): Promise<void> {
  if ((await (await db()).count('keys')) > 0) return;
  const old = prefs.get<{ nA: number; total: number; key: number[]; val: number[]; sample?: boolean } | null>('cfg', null);
  const oldRes = prefs.get<{ name: string; ans: string[]; hits: number; n: number; pts: number }[]>('results', []);
  const k = old
    ? newKey({ name: old.sample ? 'Exemplo' : 'Minha prova', nA: old.nA, total: old.total, key: old.key, val: old.val, sample: !!old.sample })
    : newKey({ name: 'Exemplo', group: 'Foto de exemplo', nA: 4, total: 10, key: [3, 3, 1, 2], val: [2.5, 2.5, 2.5, 2.5], sample: true });
  await putKey(k);
  const t0 = Date.now() - oldRes.length * 1000;
  for (const [i, r] of oldRes.entries()) {
    const marked = r.ans.map(a => (a === '-' ? [] : a.split('+').map(c => 'ABCDE'.indexOf(c)).filter(x => x >= 0)));
    await addResult({
      id: uid(), keyId: k.id, student: r.name, marked,
      status: marked.map((m, q) => (m.length === 0 ? 'blank' : m.length > 1 ? 'multi' : m[0] === k.key[q] ? 'ok' : 'bad')),
      hits: r.hits, n: r.n, pts: r.pts, total: k.val.reduce((a, b) => a + (+b || 0), 0), createdAt: t0 + i * 1000,
    });
  }
  prefs.set('activeKey', k.id);
  if (old) prefs.del('cfg');
  if (oldRes.length) prefs.del('results');
}
