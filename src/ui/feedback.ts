// Retorno quando a leitura estabiliza: bipe curto (WebAudio) + vibração (onde houver; o iOS não vibra).
let ctx: AudioContext | null = null;

/** Deve ser chamado num gesto do usuário (toque) para liberar o áudio no iOS. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* sem áudio */ }
}

export function beep(kind: 'ok' | 'warn' = 'ok') {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(kind === 'ok' ? 880 : 440, t);
  if (kind === 'ok') o.frequency.setValueAtTime(1320, t + 0.07);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + 0.2);
}

export function vibrate(ms: number | number[] = 60) {
  try { navigator.vibrate?.(ms); } catch { /* não suportado */ }
}

export function signalLock(soundOn: boolean) {
  if (soundOn) beep('ok');
  vibrate([40, 30, 40]);
}
