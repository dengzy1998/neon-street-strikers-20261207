// audio.js — one job: every sound in the game, synthesized live with
// WebAudio. No audio files, no network: a kick thump, a whistle, a goal
// cheer (filtered noise swell) and a UI click.

export function createSoundBank() {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, duration, type, gainValue, slideTo) {
    if (!enabled) return;
    const ac = ensureContext();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + duration);
    gain.gain.setValueAtTime(gainValue, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration + 0.02);
  }

  function noiseBurst(duration, gainValue, filterFreq) {
    if (!enabled) return;
    const ac = ensureContext();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainValue, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  }

  return {
    unlock() { ensureContext(); },
    setEnabled(v) { enabled = v; },
    kick(power) {
      tone(140, 0.09, 'sine', 0.25 + power * 0.35, 55);
      noiseBurst(0.06, 0.12, 900);
    },
    pass() { tone(220, 0.07, 'triangle', 0.16, 160); },
    bounce() { tone(90, 0.05, 'sine', 0.10, 60); },
    whistle(long) {
      tone(2350, long ? 0.55 : 0.22, 'square', 0.07);
      tone(2450, long ? 0.55 : 0.22, 'square', 0.05);
    },
    goalCheer() {
      // A rising crowd roar: noise swell plus a little brass-ish chord.
      noiseBurst(1.6, 0.30, 1200);
      tone(523, 0.5, 'sawtooth', 0.05, 523);
      tone(659, 0.5, 'sawtooth', 0.05, 659);
      tone(784, 0.7, 'sawtooth', 0.06, 784);
    },
    click() { tone(660, 0.05, 'triangle', 0.10); },
  };
}
