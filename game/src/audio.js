// audio.js — Ember Coast GP II: all sound is synthesised with WebAudio.
// No audio files: an engine hum that follows speed, skid noise, boost
// whoosh, countdown beeps and a finish jingle. Silent until the player
// first presses a key or clicks (browsers require a gesture).

export function createAudio() {
  const state = {
    ctx: null, master: null, engineOsc: null, engineOsc2: null,
    engineGain: null, engineFilter: null, skidGain: null,
    muted: false, started: false,
  };

  function ensure() {
    if (state.ctx) return true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      state.ctx = new Ctx();
    } catch {
      return false;
    }
    state.master = state.ctx.createGain();
    state.master.gain.value = 0.5;
    state.master.connect(state.ctx.destination);
    // Engine: two detuned saws through a low-pass filter.
    state.engineOsc = state.ctx.createOscillator();
    state.engineOsc.type = 'sawtooth';
    state.engineOsc.frequency.value = 55;
    state.engineOsc2 = state.ctx.createOscillator();
    state.engineOsc2.type = 'square';
    state.engineOsc2.frequency.value = 28;
    state.engineFilter = state.ctx.createBiquadFilter();
    state.engineFilter.type = 'lowpass';
    state.engineFilter.frequency.value = 420;
    state.engineGain = state.ctx.createGain();
    state.engineGain.gain.value = 0;
    state.engineOsc.connect(state.engineFilter);
    state.engineOsc2.connect(state.engineFilter);
    state.engineFilter.connect(state.engineGain);
    state.engineGain.connect(state.master);
    state.engineOsc.start();
    state.engineOsc2.start();
    // Skid: looped noise through a band-pass, gain driven by drifting.
    const len = state.ctx.sampleRate * 1;
    const buf = state.ctx.createBuffer(1, len, state.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = state.ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const bp = state.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
    state.skidGain = state.ctx.createGain();
    state.skidGain.gain.value = 0;
    noise.connect(bp); bp.connect(state.skidGain); state.skidGain.connect(state.master);
    noise.start();
    state.started = true;
    return true;
  }

  function resume() {
    if (ensure() && state.ctx.state === 'suspended') state.ctx.resume();
  }

  function beep(freq, when, dur, type = 'sine', vol = 0.5) {
    if (!state.ctx || state.muted) return;
    const t = state.ctx.currentTime + when;
    const o = state.ctx.createOscillator();
    const g = state.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(state.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  return {
    resume,
    setMuted(m) {
      state.muted = m;
      if (state.master) state.master.gain.value = m ? 0 : 0.5;
    },
    isMuted() { return state.muted; },
    /** Per-frame engine + skid update from the player's car. */
    update(speedKmh, drifting, racing) {
      if (!state.ctx || state.muted) return;
      const t = state.ctx.currentTime;
      const rpm = 40 + (speedKmh / 260) * 130;
      state.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
      state.engineOsc2.frequency.setTargetAtTime(rpm * 0.5, t, 0.06);
      state.engineFilter.frequency.setTargetAtTime(320 + speedKmh * 4, t, 0.08);
      state.engineGain.gain.setTargetAtTime(racing ? 0.05 + (speedKmh / 260) * 0.075 : 0, t, 0.1);
      state.skidGain.gain.setTargetAtTime(drifting ? 0.11 : 0, t, 0.05);
    },
    countBeep(final) {
      resume();
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, final ? 'triangle' : 'sine', 0.55);
    },
    boost() {
      if (!state.ctx || state.muted) return;
      const t = state.ctx.currentTime;
      const o = state.ctx.createOscillator();
      const g = state.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(880, t + 0.35);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      o.connect(g); g.connect(state.master);
      o.start(t); o.stop(t + 0.45);
    },
    finish() {
      resume();
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.28, 'triangle', 0.5));
    },
    click() { resume(); beep(660, 0, 0.07, 'square', 0.18); },
  };
}
