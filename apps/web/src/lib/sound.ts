const MUTE_STORAGE_KEY = 'interlude:timer-muted';

export const TIMER_CHIME_REPEAT_COUNT = 3;
export const TIMER_CHIME_INTERVAL_MS = 800;

let activeChimeCtx: AudioContext | null = null;
let activeCloseTimer: number | null = null;

export function isTimerSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTimerSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors in restricted contexts
  }
  if (muted) {
    stopTimerChime();
  }
}

export function stopTimerChime(): void {
  if (activeCloseTimer !== null) {
    window.clearTimeout(activeCloseTimer);
    activeCloseTimer = null;
  }
  if (activeChimeCtx) {
    const ctx = activeChimeCtx;
    activeChimeCtx = null;
    void ctx.close().catch(() => {});
  }
}

/**
 * Plays a gentle two-tone synthesized bell chime repeated `repeats` times (default 3)
 * using the Web Audio API (zero audio assets). Safely no-ops if muted, blocked, or unsupported.
 */
export function playTimerChime(repeats = TIMER_CHIME_REPEAT_COUNT): boolean {
  if (isTimerSoundMuted()) return false;
  const count = Math.max(1, Math.min(5, Math.floor(repeats)));
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    stopTimerChime();

    const ctx = new AudioCtx();
    activeChimeCtx = ctx;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const intervalSec = TIMER_CHIME_INTERVAL_MS / 1000;
    const notes = [
      { freq: 523.25, offset: 0, duration: 0.45, peak: 0.14 }, // C5
      { freq: 783.99, offset: 0.13, duration: 0.58, peak: 0.12 }, // G5
    ];

    for (let i = 0; i < count; i++) {
      const burstStart = now + i * intervalSec;
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = burstStart + note.offset;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(note.peak, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + note.duration + 0.05);
      }
    }

    const totalMs = (count - 1) * TIMER_CHIME_INTERVAL_MS + 1100;
    activeCloseTimer = window.setTimeout(() => {
      if (activeChimeCtx === ctx) {
        activeChimeCtx = null;
        activeCloseTimer = null;
        void ctx.close().catch(() => {});
      }
    }, totalMs);
    return true;
  } catch {
    return false;
  }
}
