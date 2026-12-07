const MUTE_STORAGE_KEY = 'interlude:timer-muted';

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
}

/**
 * Plays a gentle two-tone synthesized bell chime using the Web Audio API (zero audio assets).
 * Safely no-ops if audio is blocked, unsupported, or muted.
 */
export function playTimerChime(): boolean {
  if (isTimerSoundMuted()) return false;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, start: 0, duration: 0.75, peak: 0.14 }, // C5
      { freq: 783.99, start: 0.16, duration: 1.05, peak: 0.12 }, // G5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.05);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
    return true;
  } catch {
    return false;
  }
}
