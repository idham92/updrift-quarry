// Every sound in Updrift Quarry, synthesised on the spot with the Web Audio API: a pick on stone,
// a block set down, the chime of a gem, the crack of a spike, the long whoosh of the tide turning
// over, and a low airy drone that holds the scene while the tide is high. No samples, no files.
import { CLOUD, CRYSTAL, GEM, SAND, STONE } from './config.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let droneGain = null;
  let droneFilter = null;
  let muted = false;

  /** Browsers only allow sound after a gesture: call this from the first click or key. */
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.22;
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      startDrone();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** A quiet wind under the whole run, so the empty sky has a voice of its own. */
  function startDrone() {
    droneGain = ctx.createGain();
    droneGain.gain.value = 0.05;
    droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 420;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    src.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(master);
    src.start();
  }

  function tone(freq, to, dur, type, vol, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function hiss(from, to, dur, vol, delay = 0) {
    if (!ctx || !noiseBuffer) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.value = 1;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  /** One pick stroke, pitched by what was hit. */
  function mine(id) {
    let pitch = 260;
    if (id === SAND) pitch = 170;
    if (id === CLOUD) pitch = 420;
    if (id === CRYSTAL) pitch = 620;
    if (id === GEM) pitch = 700;
    if (id === STONE) pitch = 300;
    hiss(pitch * 3.2, pitch * 1.2, 0.11, 0.5);
    tone(pitch, pitch * 0.62, 0.1, 'square', 0.16);
  }

  function place() {
    tone(330, 208, 0.09, 'triangle', 0.3);
    hiss(900, 500, 0.06, 0.16);
  }

  function gem() {
    tone(784, 784, 0.1, 'sine', 0.36);
    tone(1047, 1047, 0.12, 'sine', 0.32, 0.09);
    tone(1568, 1568, 0.26, 'sine', 0.26, 0.19);
  }

  function hurt() {
    tone(180, 58, 0.34, 'sawtooth', 0.34);
    hiss(1200, 180, 0.22, 0.4);
  }

  /** The tide turning: a long rush in its new direction, with a deep swell under it. */
  function flip(dir) {
    const up = dir < 0;
    hiss(up ? 240 : 900, up ? 1500 : 180, 0.6, 0.34);
    tone(up ? 70 : 130, up ? 170 : 52, 0.55, 'sine', 0.28);
    tone(up ? 170 : 240, up ? 300 : 120, 0.4, 'triangle', 0.12, 0.05);
    if (droneGain) {
      const t = ctx.currentTime;
      droneGain.gain.cancelScheduledValues(t);
      droneGain.gain.setValueAtTime(droneGain.gain.value, t);
      droneGain.gain.linearRampToValueAtTime(up ? 0.09 : 0.04, t + 0.8);
      droneFilter.frequency.linearRampToValueAtTime(up ? 720 : 360, t + 0.8);
    }
  }

  function tick() {
    tone(660, 660, 0.05, 'square', 0.1);
  }

  function win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.3, i * 0.11));
    [1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.4, 'sine', 0.2, 0.5 + i * 0.12));
  }

  function lose() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.3, 'square', 0.22, i * 0.14));
    if (droneGain) droneGain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 1.2);
  }

  function ui() {
    tone(520, 620, 0.05, 'square', 0.14);
  }

  /** A soft crunch for a footfall on solid ground. */
  function step() {
    hiss(420, 260, 0.05, 0.07);
  }

  /** The muffled thump of a sand block landing a tile lower (or higher, when the tide is up). */
  function thud() {
    tone(120, 70, 0.08, 'sine', 0.12);
  }

  /** Mute (or unmute) everything; returns the new state, for the HUD to repeat back. */
  function setMuted(next) {
    muted = !!next;
    if (master) master.gain.value = muted ? 0 : 0.22;
    return muted;
  }

  /** Flip the sound on or off; returns the new state. */
  function toggleMute() {
    return setMuted(!muted);
  }

  return { unlock, mine, place, gem, hurt, flip, tick, win, lose, ui, step, thud, setMuted, toggleMute, isMuted: () => muted };
}
