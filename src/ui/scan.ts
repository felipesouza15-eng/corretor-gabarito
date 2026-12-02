// Aba "Corrigir": câmera ao vivo com AR, foto e registro de nota.
import { addResult, countResults, prefs } from '../core/db';
import { answerText, fmt, LETTERS, uid } from '../core/format';
import { grade, keyTotal, type Graded } from '../core/grade';
import type { AnswerKey } from '../core/types';
import type { AnalyzeResult } from '../omr/types';
import { closeCamera, listCameras, openCamera, setTorch, CameraError, type Cam } from './camera';
import { analyzeAsync, analyzeOnce, hasFreeSlot, poolSize } from './engine';
import { signalLock, unlockAudio } from './feedback';
import { drawMarks, drawQuad, type MapFn } from './overlay';
import { $, fillKeySelect, onChange, setActive, state, toast } from './state';

const LIVE_MAX = 800;   // lado maior do quadro analisado (igual ao protótipo)
const PHOTO_MAX = 900;
const STABLE = 3;       // leituras iguais seguidas para travar a nota

type Ok = Extract<Graded, { qs: unknown[] }>;
let current: Ok | null = null;

const video = $<HTMLVideoElement>('video'), ov = $<HTMLCanvasElement>('overlay');
const work = document.createElement('canvas');
const wctx = work.getContext('2d', { willReadFrequently: true })!;

// ---------- painel de nota ----------
function showGrade(g: Ok | null) {
  current = g;
  $<HTMLButtonElement>('btnSave').disabled = !g;
  $('badge').hidden = !g;
  if (!g) return;
  const html = `${fmt(g.pts)}<small> / ${fmt(g.total)}</small>`;
  $('grade').innerHTML = html; $('badge').innerHTML = html;
  const el = $('grade'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  const c = (s: string) => g.qs.filter(q => q.st === s).length;
  $('pills').innerHTML = `<span class="pill ok">✓ ${c('ok')} certas</span><span class="pill bad">✗ ${c('bad')} erradas</span>${c('blank') ? `<span class="pill warn">${c('blank')} em branco</span>` : ''}${c('multi') ? `<span class="pill bad">${c('multi')} anuladas</span>` : ''}`;
  $('detail').innerHTML = g.qs.map((q, i) => `<tr><td>${i + 1}</td><td class="${q.st === 'ok' ? 'ok' : q.st === 'blank' ? 'warn' : 'bad'}">${q.m.length ? q.m.map(j => LETTERS[j]).join('+') : 'branco'}${q.st === 'multi' ? ' (anulada)' : ''}</td><td>${q.k >= 0 ? LETTERS[q.k] : '?'}</td><td class="r">${fmt(q.v)}</td></tr>`).join('');
}
function clearGrade() {
  showGrade(null);
  $('grade').innerHTML = '–<small> / –</small>';
  $('pills').innerHTML = '';
  $('detail').innerHTML = '<tr><td colspan="4" class="msg">Nenhuma leitura ainda.</td></tr>';
}
function hint(t: string, ok = false) {
  const h = $('hint'); h.hidden = !t; h.textContent = t; h.classList.toggle('ok', ok);
}

/** Outro gabarito salvo que combina com o cartão lido (mesmo nº de questões e alternativas). */
function matchingKey(res: AnalyzeResult): AnswerKey | undefined {
  if (!res.ok) return;
  return state.keys.find(k => k.id !== state.activeId && k.key.length === res.questions.length && k.nA === res.nAlt);
}

// ---------- foto ----------
async function analyzePhoto(src: string) {
  stopLive();
  const im = new Image(); im.src = src; await im.decode();
  const W = im.naturalWidth, H = im.naturalHeight, s = Math.min(1, PHOTO_MAX / Math.max(W, H));
  work.width = Math.round(W * s); work.height = Math.round(H * s);
  wctx.drawImage(im, 0, 0, work.width, work.height);
  hint('Lendo…');
  const { res } = await analyzeOnce(wctx.getImageData(0, 0, work.width, work.height));
  // recorta no cartão (marcadores + margem) para ampliar a correção
  let cx0 = 0, cy0 = 0, cw = W, ch = H;
  if (res.markers) {
    const xs = res.markers.map(m => m.x / s), ys = res.markers.map(m => m.y / s), pad = (Math.max(...xs) - Math.min(...xs)) * 0.1;
    cx0 = Math.max(0, Math.min(...xs) - pad); cy0 = Math.max(0, Math.min(...ys) - pad);
    cw = Math.min(W, Math.max(...xs) + pad) - cx0; ch = Math.min(H, Math.max(...ys) + pad) - cy0;
  }
  const show = Math.min(1, 1400 / Math.max(cw, ch));
  ov.width = Math.round(cw * show); ov.height = Math.round(ch * show);
  const ctx = ov.getContext('2d')!;
  ctx.drawImage(im, cx0, cy0, cw, ch, 0, 0, ov.width, ov.height);
  $('empty').hidden = true;
  let g = grade(res, state.active);
  if (g.err) {
    const alt = matchingKey(res);
    if (alt) {
      setActive(alt.id);
      toast(`Cartão compatível com “${alt.name}” — gabarito trocado.`);
      g = grade(res, alt);
    }
  }
  if (g.err) { hint(g.err + (res.ok ? '' : ' Tente outra foto com os 4 marcadores visíveis.')); showGrade(null); return; }
  const map = ((x: number, y: number) => [(x / s - cx0) * show, (y / s - cy0) * show]) as MapFn; map.s = show / s;
  drawMarks(ctx, g, map);
  hint(res.ok && res.orientation ? `Cartão girado ${res.orientation}° — leitura corrigida.` : '');
  showGrade(g as Ok);
}

// ---------- câmera ao vivo ----------
let cam: Cam | null = null, raf = 0, hist: string[] = [], lockedSig = '', lastId = 0, needClear = false;
let wake: { release(): Promise<void> } | null = null;
let stamps: number[] = [];
let cameras: MediaDeviceInfo[] = [];

async function startLive(deviceId?: string) {
  $('camMsg').textContent = '';
  unlockAudio();
  try {
    cam = await openCamera(deviceId);
  } catch (e) {
    $('camMsg').textContent = e instanceof CameraError ? e.message : 'Não consegui abrir a câmera.';
    return;
  }
  video.srcObject = cam.stream; video.hidden = false; $('empty').hidden = true;
  try { await video.play(); } catch { /* autoplay */ }
  $('btnLive').textContent = 'Parar câmera';
  $('camtools').hidden = false; $('fps').hidden = false;
  $('btnTorch').hidden = !cam.torch; $('btnTorch').setAttribute('aria-pressed', 'false');
  hist = []; lockedSig = ''; stamps = []; needClear = false;
  try { cameras = await listCameras(); } catch { cameras = []; }
  $('btnSwitch').hidden = cameras.length < 2;
  try { wake = await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<typeof wake> } }).wakeLock?.request('screen') ?? null; } catch { wake = null; }
  hint('Enquadre o cartão inteiro, com os 4 marcadores.');
  loop();
}

export function stopLive() {
  cancelAnimationFrame(raf); raf = 0;
  if (cam) { closeCamera(cam); cam = null; }
  video.srcObject = null; video.hidden = true;
  $('btnLive').textContent = 'Câmera ao vivo';
  $('camtools').hidden = true; $('fps').hidden = true;
  void wake?.release().catch(() => {}); wake = null;
}

function loop() {
  raf = requestAnimationFrame(loop);
  if (!cam || !video.videoWidth || !hasFreeSlot()) return;
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.min(1, LIVE_MAX / Math.max(vw, vh));
  const cw = Math.round(vw * s), ch = Math.round(vh * s);
  if (work.width !== cw || work.height !== ch) { work.width = cw; work.height = ch; }
  const job = analyzeAsync(cw, ch, buf => {
    wctx.drawImage(video, 0, 0, cw, ch);
    buf.set(wctx.getImageData(0, 0, cw, ch).data);
  });
  job?.then(({ res, id }) => { if (cam && id > lastId) { lastId = id; onLive(res, s, vw, vh); } });
}

function onLive(res: AnalyzeResult, s: number, vw: number, vh: number) {
  const now = performance.now();
  stamps.push(now); while (stamps.length && now - stamps[0] > 2000) stamps.shift();
  if (stamps.length > 1) $('fps').textContent = `${fmt((stamps.length - 1) / ((now - stamps[0]) / 1000))} leituras/s${poolSize() > 1 ? ` · ${poolSize()} núcleos` : ''}`;

  const box = ov.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  const W = Math.round(box.width * dpr), H = Math.round(box.height * dpr);
  if (ov.width !== W || ov.height !== H) { ov.width = W; ov.height = H; }
  const ctx = ov.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  const k = Math.min(W / vw, H / vh), ox = (W - vw * k) / 2, oy = (H - vh * k) / 2;
  const map = ((x: number, y: number) => [ox + (x / s) * k, oy + (y / s) * k]) as MapFn; map.s = k / s;
  if (res.markers) drawQuad(ctx, res.markers, map);
  const g = grade(res, state.active);
  if (!g.qs) {
    hist = [];
    if (!res.ok) needClear = false;
    const alt = matchingKey(res);
    hint(!res.ok ? 'Enquadre o cartão inteiro, com os 4 marcadores.' : g.err + (alt ? ` Combina com “${alt.name}” — troque o gabarito acima.` : ''));
    return;
  }
  drawMarks(ctx, g, map);
  hist.push(g.sig); if (hist.length > STABLE) hist.shift();
  if (needClear) { hint('Nota registrada ✓ — aponte para o próximo cartão'); return; }
  if (hist.length === STABLE && hist.every(h => h === g.sig)) {
    if (lockedSig !== g.sig) {
      lockedSig = g.sig;
      showGrade(g as Ok);
      signalLock(prefs.get('sound', true));
    }
    hint('Leitura estável ✓ — registre a nota', true);
  } else hint('Lendo… segure firme');
}

// ---------- registro ----------
async function save() {
  if (!current) return;
  const key = state.active, input = $<HTMLInputElement>('student');
  const n = await countResults(key.id);
  const student = input.value.trim() || `Aluno ${n + 1}`;
  await addResult({
    id: uid(), keyId: key.id, student,
    marked: current.qs.map(q => q.m), status: current.qs.map(q => q.st),
    hits: current.hits, n: current.qs.length, pts: current.pts, total: keyTotal(key), createdAt: Date.now(),
  });
  input.value = '';
  const b = $('btnSave'); b.textContent = 'Registrado ✓';
  setTimeout(() => (b.textContent = 'Registrar nota'), 1200);
  toast(`${student}: ${fmt(current.pts)} / ${fmt(current.total)} — ${current.qs.map(q => answerText(q.m)).join(' ')}`);
  if (cam) { needClear = true; lockedSig = ''; hist = []; clearGrade(); }
}

function renderKeyBar() {
  fillKeySelect($<HTMLSelectElement>('scanKey'));
  const k = state.active;
  if (k) $('scanKeyInfo').textContent = `${k.key.length} questões · ${k.nA} alternativas · vale ${fmt(keyTotal(k))}`;
  // gabarito trocado: a nota mostrada deixa de valer
  if (current) clearGrade();
  hist = []; lockedSig = '';
}

export function initScan() {
  $('btnLive').addEventListener('click', () => (cam ? stopLive() : startLive()));
  $('btnPhoto').addEventListener('click', () => $('file').click());
  $<HTMLInputElement>('file').addEventListener('change', e => {
    const inp = e.target as HTMLInputElement, f = inp.files?.[0];
    if (f) { const u = URL.createObjectURL(f); analyzePhoto(u).catch(() => hint('Não consegui abrir essa imagem.')).finally(() => URL.revokeObjectURL(u)); }
    inp.value = '';
  });
  $('btnSample').addEventListener('click', () => {
    const sample = state.keys.find(k => k.sample);
    if (sample && sample.id !== state.activeId) setActive(sample.id);
    analyzePhoto(import.meta.env.BASE_URL + 'exemplo.jpg').catch(() => hint('Foto de exemplo indisponível.'));
  });
  $('btnSave').addEventListener('click', () => void save());
  $('student').addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter') void save(); });
  $<HTMLSelectElement>('scanKey').addEventListener('change', e => setActive((e.target as HTMLSelectElement).value));
  $('btnTorch').addEventListener('click', async () => {
    if (!cam) return;
    const on = $('btnTorch').getAttribute('aria-pressed') !== 'true';
    if (await setTorch(cam, on)) $('btnTorch').setAttribute('aria-pressed', String(on));
  });
  $('btnSwitch').addEventListener('click', async () => {
    if (!cam || cameras.length < 2) return;
    const i = cameras.findIndex(c => c.deviceId === cam!.deviceId);
    const next = cameras[(i + 1) % cameras.length];
    stopLive();
    prefs.set('camera', next.deviceId);
    await startLive(next.deviceId);
    toast(next.label ? `Câmera: ${next.label}` : 'Câmera trocada');
  });
  const snd = $('btnSound');
  snd.setAttribute('aria-pressed', String(prefs.get('sound', true)));
  snd.addEventListener('click', () => {
    const on = snd.getAttribute('aria-pressed') !== 'true';
    snd.setAttribute('aria-pressed', String(on)); prefs.set('sound', on);
    if (on) unlockAudio();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && cam) stopLive(); });
  onChange(renderKeyBar);
}
