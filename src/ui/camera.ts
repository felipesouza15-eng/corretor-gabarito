// Câmera: traseira por padrão, resolução ~1280×960, lanterna quando suportada e troca de lente.
import { prefs } from '../core/db';

export interface Cam {
  stream: MediaStream;
  track: MediaStreamTrack;
  torch: boolean;
  deviceId: string;
}

export class CameraError extends Error {}

export function cameraSupported() {
  return !!navigator.mediaDevices?.getUserMedia;
}

export async function openCamera(deviceId?: string): Promise<Cam> {
  if (!cameraSupported()) throw new CameraError(
    window.isSecureContext ? 'Este navegador não dá acesso à câmera. Use “Tirar / escolher foto”.'
      : 'A câmera só funciona em HTTPS. Abra o endereço https:// do app.');
  const saved = deviceId ?? prefs.get<string | null>('camera', null);
  const base: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: saved ? { ...base, deviceId: { exact: saved } } : { ...base, facingMode: { ideal: 'environment' } },
    });
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (saved && (name === 'OverconstrainedError' || name === 'NotFoundError')) { prefs.del('camera'); return openCamera(undefined); }
    if (name === 'NotAllowedError' || name === 'SecurityError')
      throw new CameraError('Permissão da câmera negada. Libere o acesso nas configurações do navegador para este site.');
    if (name === 'NotFoundError') throw new CameraError('Nenhuma câmera encontrada neste aparelho.');
    if (name === 'NotReadableError') throw new CameraError('A câmera está em uso por outro app. Feche-o e tente de novo.');
    throw new CameraError('Não consegui abrir a câmera. Use “Tirar / escolher foto”.');
  }
  const track = stream.getVideoTracks()[0];
  const caps = (track.getCapabilities?.() || {}) as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
  // foco contínuo quando o aparelho permite (Android/Chrome)
  if (caps.focusMode?.includes('continuous'))
    track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
  return { stream, track, torch: !!caps.torch, deviceId: track.getSettings().deviceId || '' };
}

export async function setTorch(cam: Cam, on: boolean): Promise<boolean> {
  try {
    await cam.track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
    return true;
  } catch { return false; }
}

/** Câmeras traseiras (ou todas, se o navegador não informar a direção). */
export async function listCameras(): Promise<MediaDeviceInfo[]> {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  const back = all.filter(d => /back|rear|traseira|environment|trás/i.test(d.label));
  return back.length >= 2 ? back : all;
}

export function closeCamera(cam: Cam | null) {
  cam?.stream.getTracks().forEach(t => t.stop());
}
