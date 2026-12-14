const SOUND_STORAGE_KEY = 'aire_drop_sound_enabled';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function loadSoundPreference(): boolean {
  try {
    const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (saved === 'false') return false;
  } catch {
    // ignore storage access issues
  }
  return true;
}

export function saveSoundPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage access issues
  }
}

export function unlockDropAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => undefined);
  }
}

/**
 * Plays a gentle two-note gallery bell chime when a new book drops live.
 * Uses pure Web Audio synthesis so it works offline with zero external audio assets.
 */
export function playDropChime(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  const triggerNotes = () => {
    const now = ctx.currentTime;

    const scheduleTone = (
      freq: number,
      startOffset: number,
      duration: number,
      peakGain: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + startOffset + duration
      );

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    // Soft rising fifth chime (E5 -> B5) with subtle harmonic shimmer
    scheduleTone(659.25, 0, 0.28, 0.12);
    scheduleTone(1318.5, 0, 0.18, 0.03);
    scheduleTone(987.77, 0.11, 0.36, 0.11);
  };

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => triggerNotes())
      .catch(() => undefined);
    return true;
  }

  try {
    triggerNotes();
    return true;
  } catch {
    return false;
  }
}
