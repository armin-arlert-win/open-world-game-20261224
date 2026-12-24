// audio.js — all sound is synthesised with WebAudio: no audio files.
// A slow dusk pad (two detuned triangle waves through a low-pass filter),
// a delivery chime, a pickup blip, a dash whoosh and soft boat water.

export function createAudio() {
  let ctx = null;
  let master = null;
  let padOsc = [];
  let padGain = null;
  let started = false;
  let muted = false;

  /** Must be called from a user gesture (the Start click). */
  function start() {
    if (started) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startPad();
      started = true;
    } catch {
      // No audio on this browser: the game plays on silently.
      ctx = null;
    }
  }

  /** The dusk pad: a warm A-minor chord that breathes slowly. */
  function startPad() {
    padGain = ctx.createGain();
    padGain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.connect(padGain);
    padGain.connect(master);
    const chord = [110.0, 164.81, 220.0, 261.63]; // A2 E3 A3 C4
    for (const freq of chord) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;
      const g = ctx.createGain();
      g.gain.value = 0.05;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      padOsc.push(osc);
    }
    padGain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 4);
    // Slow breathing: the pad swells and fades every 12 seconds.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 1 / 12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.06;
    lfo.connect(lfoGain);
    lfoGain.connect(padGain.gain);
    lfo.start();
    padOsc.push(lfo);
  }

  /** A short note: one oscillator, a quick attack and a soft decay. */
  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    start,
    get ready() {
      return started;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Bright two-note chime when a parcel lands. */
    playDeliver() {
      blip(523.25, 0.5, 'sine', 0.22);
      blip(783.99, 0.7, 'sine', 0.18, 0.12);
      blip(1046.5, 0.9, 'sine', 0.12, 0.24);
    },
    /** Tiny sparkle when an ember is picked up. */
    playEmber() {
      blip(880 + Math.random() * 220, 0.18, 'sine', 0.12);
    },
    /** Soft whoosh for a dash. */
    playDash() {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      const len = Math.floor(ctx.sampleRate * 0.22);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1200;
      const g = ctx.createGain();
      g.gain.value = 0.18;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t);
    },
    /** Gentle splash when the boat boards or lands. */
    playSplash() {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      const len = Math.floor(ctx.sampleRate * 0.35);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.6;
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      const g = ctx.createGain();
      g.gain.value = 0.2;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t);
    },
    /** Warm low bell when the run is won. */
    playWin() {
      blip(261.63, 1.2, 'sine', 0.2);
      blip(329.63, 1.2, 'sine', 0.16, 0.15);
      blip(392.0, 1.4, 'sine', 0.16, 0.3);
      blip(523.25, 1.8, 'sine', 0.14, 0.45);
    },
    /** Low falling tone when night falls. */
    playLose() {
      blip(220, 1.0, 'sine', 0.18);
      blip(164.81, 1.4, 'sine', 0.16, 0.3);
    },
  };
}
