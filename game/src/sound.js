// Sound, synthesized live with WebAudio: no audio files, nothing to load. A soft blip for a
// scan tick, a two-note chime when a scan lands, a low alarm for a flare warning, a thud for
// a collision. Silent until the first user gesture creates the context, and silent in the
// screenshot scenes, which never gesture.
export function createSound() {
  let context = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, seconds, type, gainValue, when = 0) {
    const ctx = ensure();
    if (ctx === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, ctx.currentTime + when);
      gain.gain.linearRampToValueAtTime(gainValue, ctx.currentTime + when + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + seconds + 0.05);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }

  return {
    /** Call once on the first gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    tick() {
      tone(880, 0.08, 'sine', 0.05);
    },
    discovered() {
      tone(523.25, 0.18, 'sine', 0.09);
      tone(783.99, 0.3, 'sine', 0.09, 0.12);
    },
    revealed() {
      tone(659.25, 0.15, 'triangle', 0.07);
    },
    alarm() {
      tone(220, 0.25, 'square', 0.05);
      tone(220, 0.25, 'square', 0.05, 0.3);
    },
    thud() {
      tone(90, 0.2, 'sawtooth', 0.08);
    },
    docked() {
      tone(440, 0.12, 'sine', 0.07);
      tone(587.33, 0.2, 'sine', 0.07, 0.1);
    },
  };
}
