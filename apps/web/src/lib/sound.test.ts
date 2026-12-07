import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TIMER_CHIME_INTERVAL_MS,
  TIMER_CHIME_REPEAT_COUNT,
  playTimerChime,
  setTimerSoundMuted,
  stopTimerChime,
} from './sound';

function createFakeAudioEnv() {
  const startedAt: number[] = [];
  const closedCtxs: number[] = [];
  let ctxCounter = 0;

  class FakeAudioContext {
    id = ++ctxCounter;
    currentTime = 10;
    state = 'running';
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    close = vi.fn().mockImplementation(async () => {
      closedCtxs.push(this.id);
    });
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn((t: number) => startedAt.push(Number((t - this.currentTime).toFixed(3)))),
        stop: vi.fn(),
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
    }
  }

  return { FakeAudioContext, startedAt, closedCtxs };
}

describe('timer chime audio', () => {
  const storage = new Map<string, string>();
  const origWindow = globalThis.window;
  const origLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    });
  });

  afterEach(() => {
    stopTimerChime();
    vi.stubGlobal('window', origWindow);
    vi.stubGlobal('localStorage', origLocalStorage);
  });

  it('schedules 3 two-tone chimes spaced by TIMER_CHIME_INTERVAL_MS', () => {
    const { FakeAudioContext, startedAt } = createFakeAudioEnv();
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    });

    expect(playTimerChime()).toBe(true);
    expect(startedAt).toHaveLength(TIMER_CHIME_REPEAT_COUNT * 2);

    const step = TIMER_CHIME_INTERVAL_MS / 1000;
    expect(startedAt).toEqual([
      0,
      0.13,
      Number(step.toFixed(3)),
      Number((step + 0.13).toFixed(3)),
      Number((step * 2).toFixed(3)),
      Number((step * 2 + 0.13).toFixed(3)),
    ]);
  });

  it('skips audio when muted and cancels an active chime when muted mid-play', () => {
    const { FakeAudioContext, closedCtxs } = createFakeAudioEnv();
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    });

    expect(playTimerChime()).toBe(true);
    setTimerSoundMuted(true);
    expect(closedCtxs).toEqual([1]);
    expect(playTimerChime()).toBe(false);
  });
});
