// audio.js — SkyCourier's sounds, all synthesised with WebAudio: an
// engine hum that follows the throttle, wind that follows the speed, a
// chime for each ring, a thud for a crash and a soft tone for a landing.
// No audio files, no network.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windSource = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      started = true;
    } catch {
      return false;
    }
    // Engine: two detuned sawtooth oscillators through a lowpass, so the
    // note is a warm drone rather than a harsh buzz.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    // Wind: looped white noise through a bandpass that opens with speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    windSource.start();
    return true;
  }

  function resume() {
    if (!started) ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function setFlight(throttle, speed, stalled) {
    if (!started || !ctx || muted) return;
    const t = ctx.currentTime;
    const rpm = 42 + throttle * 68;
    engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 2, t, 0.08);
    engineGain.gain.setTargetAtTime(0.045 + throttle * 0.075, t, 0.1);
    const windLevel = Math.min(1, speed / 92);
    windGain.gain.setTargetAtTime(windLevel * 0.11, t, 0.15);
    windFilter.frequency.setTargetAtTime(320 + windLevel * 900, t, 0.15);
    if (stalled) engineOsc.frequency.setTargetAtTime(rpm * 0.82, t, 0.2);
  }

  function blip(freq, dur, type, level, when = 0) {
    if (!started || !ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(level, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function ringChime() {
    // A bright two-note chime: the ring you just flew.
    blip(880, 0.35, 'sine', 0.22);
    blip(1318, 0.5, 'sine', 0.18, 0.09);
  }

  function missionChime() {
    blip(523, 0.3, 'triangle', 0.2);
    blip(659, 0.3, 'triangle', 0.2, 0.1);
    blip(784, 0.5, 'triangle', 0.22, 0.2);
  }

  function crashThud() {
    if (!started || !ctx || muted) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t0);
    osc.frequency.exponentialRampToValueAtTime(32, t0 + 0.4);
    gain.gain.setValueAtTime(0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.55);
  }

  function landingTone() {
    blip(392, 0.25, 'sine', 0.18);
    blip(523, 0.4, 'sine', 0.18, 0.12);
  }

  function toggleMute() {
    muted = !muted;
    if (ctx) {
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(muted ? 0 : 0.08, t, 0.05);
      windGain.gain.setTargetAtTime(0, t, 0.05);
    }
    return muted;
  }

  return {
    ensure,
    resume,
    setFlight,
    ringChime,
    missionChime,
    crashThud,
    landingTone,
    toggleMute,
    get muted() { return muted; },
  };
}
