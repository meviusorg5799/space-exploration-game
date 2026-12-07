// WebAudio bleeps, all synthesized — no audio files, no network.
// The context is created on the first user gesture; until then every call is a no-op,
// so screenshot runs (no gesture) stay silent and error-free.
export function createAudio() {
  let ctx = null;
  let thrustGain = null;
  let thrustOsc = null;
  let muted = false;

  function ensure() {
    if (ctx || muted) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        muted = true;
        return null;
      }
      ctx = new AC();
      thrustOsc = ctx.createOscillator();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      thrustGain = ctx.createGain();
      thrustGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      thrustOsc.connect(filter);
      filter.connect(thrustGain);
      thrustGain.connect(ctx.destination);
      thrustOsc.start();
    } catch {
      muted = true;
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c) return;
    try {
      if (c.state === 'suspended') void c.resume();
      const t = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    setThrust(on) {
      const c = ensure();
      if (!c || !thrustGain) return;
      try {
        if (c.state === 'suspended') void c.resume();
        thrustGain.gain.setTargetAtTime(on ? 0.045 : 0, c.currentTime, 0.08);
        if (thrustOsc) thrustOsc.frequency.setTargetAtTime(on ? 74 : 52, c.currentTime, 0.1);
      } catch {
        // Ignore.
      }
    },
    scan() {
      tone(880, 0.5, 'sine', 0.12, 1760);
      tone(1320, 0.35, 'sine', 0.06, 2200);
    },
    pickup() {
      tone(523, 0.12, 'triangle', 0.14);
      setTimeout(() => tone(784, 0.16, 'triangle', 0.14), 90);
      setTimeout(() => tone(1046, 0.22, 'triangle', 0.12), 180);
    },
    dock() {
      tone(392, 0.14, 'triangle', 0.14);
      setTimeout(() => tone(587, 0.2, 'triangle', 0.14), 120);
    },
    alarm() {
      tone(220, 0.3, 'square', 0.08, 160);
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.16, 60);
    },
    warp() {
      tone(330, 0.7, 'sine', 0.12, 1320);
      tone(660, 0.7, 'sine', 0.06, 1980);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.14), i * 140));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.12), i * 160));
    },
  };
}
