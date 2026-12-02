import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/archivo/latin-500.css';
import '@fontsource/archivo/latin-700.css';
import '@fontsource/archivo/latin-800.css';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { ensureSeed, newKey } from './core/db';
import { initKeys } from './ui/keys';
import { initResults, renderResults } from './ui/results';
import { initScan, stopLive } from './ui/scan';
import { $, emit, reloadKeys, state, toast } from './ui/state';

type Tab = 'scan' | 'key' | 'res';
function tab(name: Tab) {
  for (const s of ['scan', 'key', 'res'] as Tab[]) $('tab-' + s).hidden = s !== name;
  document.querySelectorAll<HTMLElement>('nav button').forEach(b => b.setAttribute('aria-current', String(b.dataset.tab === name)));
  if (name !== 'scan') stopLive();
  if (name === 'res') void renderResults();
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  window.scrollTo(0, 0);
}

async function main() {
  initScan();
  initKeys();
  initResults();
  document.querySelector('nav')!.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (b?.dataset.tab) tab(b.dataset.tab as Tab);
  });
  try {
    await ensureSeed();
    await reloadKeys();
  } catch {
    // sem IndexedDB (alguns modos anônimos): segue com um gabarito só em memória
    const k = newKey({ name: 'Exemplo', group: 'Foto de exemplo', nA: 4, total: 10, key: [3, 3, 1, 2], val: [2.5, 2.5, 2.5, 2.5], sample: true });
    state.keys = [k]; state.activeId = k.id; emit();
    toast('Não consegui abrir o armazenamento deste navegador (modo anônimo?). Os dados não serão salvos.', undefined, 8000);
  }
  const h = location.hash.slice(1) as Tab;
  tab(['scan', 'key', 'res'].includes(h) ? h : 'scan');

  // ---- PWA: atualização, instalação e status offline ----
  const update = registerSW({
    onNeedRefresh() { toast('Nova versão disponível.', { label: 'Atualizar', run: () => void update(true) }, 0); },
    onOfflineReady() { toast('Pronto para usar sem internet.'); },
  });
  const net = () => ($('net').hidden = navigator.onLine);
  addEventListener('online', net); addEventListener('offline', net); net();

  let deferred: (Event & { prompt(): Promise<void> }) | null = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e as typeof deferred;
    $('btnInstall').hidden = false;
  });
  $('btnInstall').addEventListener('click', async () => {
    if (deferred) { await deferred.prompt(); deferred = null; $('btnInstall').hidden = true; return; }
    toast('No iPhone/iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”.', undefined, 7000);
  });
  addEventListener('appinstalled', () => ($('btnInstall').hidden = true));
  // iOS (Safari) não dispara beforeinstallprompt: mostra a dica de instalação
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
  if (!standalone && /iphone|ipad|ipod/i.test(navigator.userAgent)) $('btnInstall').hidden = false;
}

void main();
