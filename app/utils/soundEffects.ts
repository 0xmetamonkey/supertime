// Web Audio API synthesizers for zero-latency, cross-platform audio effects

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Pleasant rising chime when someone requests +time (e.g. C5 -> G5)
 */
export function playTimeRequestSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(ctx.destination);

    // Two-tone rising chime (523.25Hz -> 783.99Hz)
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(783.99, now + 0.12);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.start(now);
    osc.stop(now + 0.45);
  } catch (err) {
    console.warn('[Sound] playTimeRequestSound error:', err);
  }
}

/**
 * Triumphant arcade celebration sound when +time is successfully added (D5 -> G5 -> C6 -> E6)
 */
export function playTimeExtendedSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 783.99, 1046.5, 1318.51];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.connect(gain);
      gain.connect(ctx.destination);

      const startTime = now + idx * 0.075;
      const duration = 0.35;

      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.24, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.start(startTime);
      osc.stop(startTime + duration);
    });
  } catch (err) {
    console.warn('[Sound] playTimeExtendedSound error:', err);
  }
}

/**
 * Soft tick sound for switching audio output route
 */
export function playRouteSwitchSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.frequency.setValueAtTime(440, now);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.start(now);
    osc.stop(now + 0.08);
  } catch (err) {
    console.warn('[Sound] playRouteSwitchSound error:', err);
  }
}

export function unlockSoundEffects(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx.state === 'running';
}

/**
 * Classic Yahoo Messenger-style electric BUZZ sound (3 rapid buzz pulses + bright attention ping).
 * Returns true if AudioContext was running and scheduled the sound, false if blocked by browser autoplay policy.
 */
export function playYahooBuzzSound(): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') {
      return false;
    }

    const now = ctx.currentTime;

    // 3 rapid electric buzz pulses (Yahoo BUZZ cadence)
    const buzzPulses = [0, 0.14, 0.28];
    buzzPulses.forEach((offset) => {
      const start = now + offset;
      const dur = 0.095;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(165, start);
      osc1.frequency.linearRampToValueAtTime(215, start + dur);

      osc2.type = 'square';
      osc2.frequency.setValueAtTime(330, start);
      osc2.frequency.linearRampToValueAtTime(410, start + dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.012);
      gain.gain.setValueAtTime(0.18, start + dur - 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + dur + 0.01);
      osc2.stop(start + dur + 0.01);
    });

    // Bright electric attention chime right after the buzz
    const dingNotes = [
      { freq: 987.77, start: 0.42, dur: 0.25, vol: 0.22 },
      { freq: 1318.51, start: 0.49, dur: 0.38, vol: 0.24 },
    ];
    dingNotes.forEach(({ freq, start, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.linearRampToValueAtTime(vol, now + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.01);
    });

    return true;
  } catch (err) {
    console.warn('[Sound] playYahooBuzzSound error:', err);
    return false;
  }
}

/**
 * Punchy sender-side recoil zap when firing a Ping / Buzz.
 */
export function playPingSentSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  } catch {}
}

/**
 * Triggers the Yahoo-style screen shake + haptic vibration + electric edge flash.
 */
export function triggerScreenBuzz(intensity: 'full' | 'recoil' = 'full'): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(
        intensity === 'full' ? [120, 45, 120, 45, 180, 45, 240] : [55]
      );
    } catch {}
  }

  const className = intensity === 'full' ? 'supertime-buzz-shake' : 'supertime-buzz-recoil';
  const durationMs = intensity === 'full' ? 920 : 280;

  document.body.classList.remove('supertime-buzz-shake', 'supertime-buzz-recoil');
  // Force reflow so rapid consecutive buzzes always re-trigger the animation
  void document.body.offsetWidth;
  document.body.classList.add(className);

  window.dispatchEvent(new CustomEvent('supertime:buzz-flash', { detail: { intensity } }));

  window.setTimeout(() => {
    document.body.classList.remove(className);
  }, durationMs);
}

export function playMoneyCameSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * 0.045);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(3200, now);
    bandpass.Q.setValueAtTime(1.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.28, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    const strike = ctx.createOscillator();
    const strikeGain = ctx.createGain();
    strike.type = 'triangle';
    strike.frequency.setValueAtTime(987.77, now + 0.02);
    strikeGain.gain.setValueAtTime(0.22, now + 0.02);
    strikeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    strike.connect(strikeGain);
    strikeGain.connect(ctx.destination);
    strike.start(now + 0.02);
    strike.stop(now + 0.16);

    const ringNotes = [
      { freq: 1318.51, start: 0.11, duration: 0.65, vol: 0.28 },
      { freq: 1975.53, start: 0.125, duration: 0.72, vol: 0.2 },
      { freq: 2637.02, start: 0.14, duration: 0.8, vol: 0.14 },
    ];

    ringNotes.forEach(({ freq, start, duration, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.linearRampToValueAtTime(vol, now + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration);
    });
  } catch (err) {
    console.warn('[Sound] playMoneyCameSound error:', err);
  }
}

export interface CallToneController {
  stop: () => void;
  unlock: () => Promise<boolean>;
}

function createLoopingTonePlayer(
  intervalMs: number,
  playBurst: (ctx: AudioContext, registerStoppable: (stopFn: () => void) => void) => void,
  onBurst?: () => void
): CallToneController {
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  const activeStoppables = new Set<() => void>();

  const registerStoppable = (stopFn: () => void) => {
    if (stopped) {
      try {
        stopFn();
      } catch {}
      return;
    }
    activeStoppables.add(stopFn);
  };

  const triggerOnce = () => {
    if (stopped) return;
    onBurst?.();
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      playBurst(ctx, registerStoppable);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  };

  const unlock = async (): Promise<boolean> => {
    if (stopped) return false;
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (ctx.state === 'running' && !stopped) {
      triggerOnce();
      return true;
    }
    return false;
  };

  triggerOnce();
  timer = setInterval(triggerOnce, intervalMs);

  return {
    unlock,
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      activeStoppables.forEach((fn) => {
        try {
          fn();
        } catch {}
      });
      activeStoppables.clear();
    },
  };
}

function scheduleTonePulse(
  ctx: AudioContext,
  frequencies: number[],
  startOffset: number,
  duration: number,
  volume: number,
  registerStoppable: (stopFn: () => void) => void,
  wave: OscillatorType = 'sine'
) {
  const start = ctx.currentTime + startOffset;
  const end = start + duration;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, start);
  master.gain.linearRampToValueAtTime(volume, start + 0.025);
  master.gain.setValueAtTime(volume, Math.max(start + 0.025, end - 0.04));
  master.gain.exponentialRampToValueAtTime(0.0001, end);
  master.connect(ctx.destination);

  const oscs = frequencies.map((freq) => {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    osc.connect(master);
    osc.start(start);
    osc.stop(end + 0.02);
    return osc;
  });

  registerStoppable(() => {
    master.disconnect();
    oscs.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {}
    });
  });
}

/**
 * Caller-side ringback tone (classic dual-tone 440Hz + 480Hz: ~0.9s on / 2.3s off).
 */
export function startRingbackTone(): CallToneController {
  return createLoopingTonePlayer(3200, (ctx, registerStoppable) => {
    scheduleTonePulse(ctx, [440, 480], 0, 0.9, 0.08, registerStoppable, 'sine');
  });
}

/**
 * Receiver-side incoming call chime + mobile vibration loop (~0.7s burst every 2.5s).
 */
export function startIncomingRingtone(): CallToneController {
  const vibrateOnce = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([350, 200, 350]);
      } catch {}
    }
  };

  const controller = createLoopingTonePlayer(
    2500,
    (ctx, registerStoppable) => {
      // Warm two-pulse marimba-like telephone ring
      scheduleTonePulse(ctx, [587.33, 880], 0, 0.28, 0.14, registerStoppable, 'triangle');
      scheduleTonePulse(ctx, [659.25, 987.77], 0.34, 0.36, 0.14, registerStoppable, 'triangle');
    },
    vibrateOnce
  );

  return {
    unlock: controller.unlock,
    stop: () => {
      controller.stop();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(0);
        } catch {}
      }
    },
  };
}
