// STARFALL CHART — Deep Survey: synthesized sound, no audio files.
// One clear job: every beep, ping and hum the game makes, built with WebAudio alone.
export function createAudio() {
  let ctx = null;
  let master = null;
  let humOsc = null;
  let humGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // Engine hum: a low sawtooth through a low-pass, quiet until thrusting.
      humOsc = ctx.createOscillator();
      humOsc.type = 'sawtooth';
      humOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      humGain = ctx.createGain();
      humGain.gain.value = 0;
      humOsc.connect(filter);
      filter.connect(humGain);
      humGain.connect(master);
      humOsc.start();
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call from any user gesture so the browser unlocks audio. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Engine hum follows thrust: 0 = silent, 1 = full burn. */
    setThrust(level) {
      if (!ctx || !humGain || !humOsc || muted) return;
      try {
        humGain.gain.setTargetAtTime(level * 0.11, ctx.currentTime, 0.08);
        humOsc.frequency.setTargetAtTime(55 + level * 55, ctx.currentTime, 0.1);
      } catch {
        // ignore
      }
    },
    ping() {
      tone(880, 0.5, 'sine', 0.16, 440);
      tone(1320, 0.35, 'sine', 0.08, 660);
    },
    discover() {
      tone(523, 0.16, 'triangle', 0.22);
      setTimeout(() => tone(659, 0.16, 'triangle', 0.22), 110);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.24), 220);
    },
    artifact() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.2), i * 90));
    },
    hurt() {
      tone(160, 0.25, 'square', 0.14, 70);
    },
    dock() {
      tone(392, 0.2, 'sine', 0.18);
      setTimeout(() => tone(587, 0.3, 'sine', 0.18), 140);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.22), i * 130));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'sine', 0.18), i * 160));
    },
  };
}
