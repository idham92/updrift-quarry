// Every sound in Updrift Quarry, synthesised on the spot with the Web Audio API: a pick on stone,
// a block set down (pitched by what was set), the chime of a gem, a mended heart, the crack of a
// spike, the long whoosh of the tide turning over, and a two-layer airy drone that shifts colour with
// the tide. No samples, no files, nothing to load.
//
// Everything runs through one compressor, so the flip's rush and a gem landing on the same frame do
// not clip; footsteps are voiced by the material under the boots, so walking a cloud bank sounds
// nothing like walking the quarry floor. The master fades instead of snapping, so muting mid-chime
// does not click.
import { BEDROCK, CLOUD, CRYSTAL, DIRT, GEM, SAND, SPIKE, STONE, VINE } from './config.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let bus = null;
  let noiseBuffer = null;
  let droneGain = null;
  let droneFilter = null;
  let lowGain = null;
  let muted = false;

  /** Browsers only allow sound after a gesture: call this from the first click or key. */
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.22;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 24;
      comp.ratio.value = 3.4;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;
      bus = ctx.createGain();
      bus.gain.value = 1;
      bus.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      startDrone();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** A quiet wind under the whole run, with a deep sine holding the low end. */
  function startDrone() {
    droneGain = ctx.createGain();
    droneGain.gain.value = 0.045;
    droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'bandpass';
    droneFilter.frequency.value = 460;
    droneFilter.Q.value = 0.7;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    src.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(bus);
    src.start();

    lowGain = ctx.createGain();
    lowGain.gain.value = 0.02;
    const low = ctx.createOscillator();
    low.type = 'sine';
    low.frequency.value = 58;
    const low2 = ctx.createOscillator();
    low2.type = 'sine';
    low2.frequency.value = 87;
    const low2Gain = ctx.createGain();
    low2Gain.gain.value = 0.4;
    low.connect(lowGain);
    low2.connect(low2Gain);
    low2Gain.connect(lowGain);
    lowGain.connect(bus);
    low.start();
    low2.start();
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
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function hiss(from, to, dur, vol, delay = 0, q = 1.4) {
    if (!ctx || !noiseBuffer) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.value = 1;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  /** The pitch and timbre a block gives when it is hit. Stone rings, sand thuds, crystal rings high. */
  function voiceOf(id) {
    switch (id) {
      case SAND: return { pitch: 170, type: 'triangle', air: 0.38 };
      case CLOUD: return { pitch: 430, type: 'sine', air: 0.6 };
      case CRYSTAL: return { pitch: 620, type: 'sine', air: 0.3 };
      case GEM: return { pitch: 700, type: 'sine', air: 0.26 };
      case SPIKE: return { pitch: 520, type: 'sawtooth', air: 0.34 };
      case VINE: return { pitch: 360, type: 'triangle', air: 0.5 };
      case DIRT: return { pitch: 235, type: 'square', air: 0.46 };
      case STONE: return { pitch: 300, type: 'square', air: 0.42 };
      case BEDROCK: return { pitch: 120, type: 'square', air: 0.5 };
      default: return { pitch: 260, type: 'square', air: 0.45 };
    }
  }

  /** One pick stroke, pitched by what was hit. */
  function mine(id) {
    const v = voiceOf(id);
    hiss(v.pitch * 3.2, v.pitch * 1.2, 0.11, 0.5);
    tone(v.pitch, v.pitch * 0.62, 0.1, v.type, 0.16);
    if (id === CRYSTAL || id === SPIKE) {
      // A shard of ring after the strike, so a glittering wall sounds like one.
      tone(v.pitch * 2.02, v.pitch * 2.02, 0.18, 'sine', 0.07, 0.02);
    }
  }

  /** A block set down; cloud and vine land softer than stone. */
  function place(id) {
    const soft = id === CLOUD || id === VINE;
    tone(soft ? 420 : 330, soft ? 300 : 208, 0.09, 'triangle', 0.3);
    hiss(soft ? 700 : 900, soft ? 420 : 500, 0.06, 0.16);
  }

  /** A hand with nothing in it: two dry clacks, quieter than a real placement. */
  function deny() {
    tone(240, 190, 0.05, 'square', 0.1);
    tone(210, 170, 0.06, 'square', 0.08, 0.06);
  }

  /** The eyedropper: a small, dry click when the digger copies a block into its hand. */
  function pick() {
    tone(720, 900, 0.05, 'triangle', 0.12);
    hiss(1400, 900, 0.04, 0.1);
  }

  function gem() {
    tone(784, 784, 0.1, 'sine', 0.36);
    tone(1047, 1047, 0.12, 'sine', 0.32, 0.09);
    tone(1568, 1568, 0.26, 'sine', 0.26, 0.19);
  }

  /** A heart mending: a warm rising fifth, quieter than the gem's chime. */
  function heart() {
    tone(392, 523, 0.18, 'sine', 0.24);
    tone(523, 784, 0.24, 'sine', 0.2, 0.1);
  }

  function hurt() {
    tone(180, 58, 0.34, 'sawtooth', 0.34);
    hiss(1200, 180, 0.22, 0.4);
  }

  /** The tide turning: a long rush in its new direction, with a deep swell under it. */
  function flip(dir) {
    if (!ctx) return;
    const up = dir < 0;
    hiss(up ? 240 : 900, up ? 1500 : 180, 0.6, 0.34);
    tone(up ? 70 : 130, up ? 170 : 52, 0.55, 'sine', 0.28);
    tone(up ? 170 : 240, up ? 300 : 120, 0.4, 'triangle', 0.12, 0.05);
    setAmbient(up);
  }

  /**
   * Colours the drone for the current tide: brighter and higher on the updrift, darker and lower on
   * the downpull. Called at every turn and at the start of a run, so a restart never leaves the
   * ambience on the last run's side.
   */
  function setAmbient(up) {
    if (!ctx || !droneGain) return;
    const t = ctx.currentTime;
    droneGain.gain.cancelScheduledValues(t);
    droneGain.gain.setValueAtTime(droneGain.gain.value, t);
    droneGain.gain.linearRampToValueAtTime(up ? 0.08 : 0.035, t + 0.8);
    droneFilter.frequency.cancelScheduledValues(t);
    droneFilter.frequency.setValueAtTime(droneFilter.frequency.value, t);
    droneFilter.frequency.linearRampToValueAtTime(up ? 760 : 400, t + 0.8);
    if (lowGain) {
      lowGain.gain.cancelScheduledValues(t);
      lowGain.gain.setValueAtTime(lowGain.gain.value, t);
      lowGain.gain.linearRampToValueAtTime(up ? 0.032 : 0.018, t + 1.2);
    }
  }

  /** A countdown tick; `level` 1 to 3 rises in pitch, so the last second is the sharp one. */
  function tick(level = 1) {
    const f = level >= 3 ? 990 : level >= 2 ? 800 : 660;
    tone(f, f, 0.055, 'square', 0.1 + level * 0.012);
  }

  function win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.3, i * 0.11));
    [1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.4, 'sine', 0.2, 0.5 + i * 0.12));
  }

  function lose() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.3, 'square', 0.22, i * 0.14));
    if (droneGain) droneGain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 1.2);
    if (lowGain) lowGain.gain.linearRampToValueAtTime(0.006, ctx.currentTime + 1.2);
  }

  /** A soft crunch for a footfall, voiced by the material under the boots. */
  function step(id = STONE) {
    const soft = id === CLOUD || id === SAND || id === DIRT;
    hiss(soft ? 380 : 520, soft ? 210 : 300, soft ? 0.06 : 0.045, soft ? 0.07 : 0.055);
  }

  /**
   * A landing, voiced by the surface and how far the fall was: a soft cloud is a hush, and a long
   * drop onto stone gets a low body thump under the dust.
   */
  function land(id = STONE, force = 0) {
    const soft = id === CLOUD || id === VINE || id === SAND;
    hiss(soft ? 460 : 620, soft ? 240 : 300, 0.07 + force * 0.05, 0.06 + force * 0.1);
    if (!soft || force > 0.5) tone(soft ? 150 : 110, 62, 0.09 + force * 0.05, 'sine', 0.08 + force * 0.12);
  }

  /** The muffled thump of a sand block landing a tile lower (or higher, when the tide is up). */
  function thud() {
    tone(120, 70, 0.08, 'sine', 0.12);
  }

  /** The breath of air a dive makes: a short downward rush that stops when the digger lands. */
  function dive() {
    hiss(900, 280, 0.22, 0.18);
    tone(260, 180, 0.16, 'sine', 0.06);
  }

  /** A short rising sting when the digger takes the last gem it needs. */
  function nearWin() {
    [660, 880, 1100].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.18, i * 0.08));
  }

  function ui() {
    tone(520, 620, 0.05, 'square', 0.14);
  }

  /** Mute (or unmute) everything; returns the new state, for the HUD to repeat back. */
  function setMuted(next) {
    muted = !!next;
    if (ctx && master) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(muted ? 0.0001 : 0.22, t + 0.12);
    }
    return muted;
  }

  /** Flip the sound on or off; returns the new state. */
  function toggleMute() {
    return setMuted(!muted);
  }

  return {
    unlock,
    mine,
    place,
    deny,
    pick,
    gem,
    heart,
    hurt,
    flip,
    tick,
    win,
    nearWin,
    lose,
    ui,
    step,
    land,
    dive,
    thud,
    setAmbient,
    setMuted,
    toggleMute,
    isMuted: () => muted,
  };
}
