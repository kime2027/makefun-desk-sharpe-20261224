// All sound is synthesised with WebAudio — no audio files. A soft pad chord
// drifts underneath; chimes, bells, splashes and engine hums are one-shots.

let ctx = null;
let master = null;
let engineNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startAmbientPad();
    startWaveLoop();
  } catch { ctx = null; }
}

function tone(freq, { type = 'sine', dur = 0.3, gain = 0.15, delay = 0, slide = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.25, gain = 0.1, freq = 800, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// Slowly breathing two-chord pad (Am9 -> Fmaj7), the dusk mood.
function startAmbientPad() {
  const chords = [[220, 261.6, 329.6, 493.9], [174.6, 220, 261.6, 329.6]];
  let step = 0;
  const playChord = () => {
    if (!ctx) return;
    for (const f of chords[step % chords.length])
      tone(f, { type: 'triangle', dur: 7.5, gain: 0.028 });
    tone(chords[step % chords.length][0] / 2, { type: 'sine', dur: 7.5, gain: 0.035 });
    step++;
    setTimeout(playChord, 6500);
  };
  playChord();
}

// Gentle filtered-noise surf.
function startWaveLoop() {
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { // pinkish noise
    const white = Math.random() * 2 - 1;
    last = last * 0.97 + white * 0.03;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(master);
  src.start(); lfo.start();
}

export const sfx = {
  coin()   { tone(1318, { dur: 0.12, gain: 0.1 }); tone(1760, { dur: 0.22, gain: 0.09, delay: 0.06 }); },
  shard()  { [880, 1174, 1568].forEach((f, i) => tone(f, { dur: 0.35, gain: 0.1, delay: i * 0.07 })); },
  pickup() { tone(659, { type: 'triangle', dur: 0.15, gain: 0.12 }); tone(988, { type: 'triangle', dur: 0.25, gain: 0.1, delay: 0.08 }); },
  deliver(){ [523, 659, 784, 1046].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.45, gain: 0.13, delay: i * 0.1 })); },
  bell()   { tone(784, { dur: 1.6, gain: 0.16 }); tone(1568, { dur: 1.1, gain: 0.05 }); tone(392, { dur: 1.8, gain: 0.08 }); },
  splash() { noiseBurst({ dur: 0.35, gain: 0.12, freq: 900 }); },
  bump()   { tone(120, { type: 'square', dur: 0.1, gain: 0.06, slide: -50 }); noiseBurst({ dur: 0.08, gain: 0.05, freq: 500 }); },
  step()   { noiseBurst({ dur: 0.05, gain: 0.018, freq: 600 }); },
  ui()     { tone(740, { type: 'triangle', dur: 0.09, gain: 0.07 }); },
  fanfare(){ [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.7, gain: 0.13, delay: i * 0.13 })); },
  firework(){ noiseBurst({ dur: 0.5, gain: 0.16, freq: 500 }); tone(90, { dur: 0.5, gain: 0.12, slide: -40 });
    for (let i = 0; i < 6; i++) noiseBurst({ dur: 0.06, gain: 0.05, freq: 3200, delay: 0.18 + i * 0.09 }); },
  chime()  { const notes = [1046, 1174, 1318, 1568]; tone(notes[Math.floor(Math.random() * notes.length)], { dur: 0.9, gain: 0.035 }); },
  hint()   { tone(1568, { dur: 0.5, gain: 0.045 }); tone(2093, { dur: 0.7, gain: 0.03, delay: 0.12 }); },
  swing()  { noiseBurst({ dur: 0.16, gain: 0.09, freq: 2400 }); tone(880, { dur: 0.14, gain: 0.05, slide: -420 }); },
  hit()    { tone(220, { type: 'triangle', dur: 0.16, gain: 0.14, slide: -110 }); noiseBurst({ dur: 0.12, gain: 0.1, freq: 1100 }); },
  scatter(){ [1568, 1174, 880, 1318].forEach((f, i) => tone(f, { dur: 0.4, gain: 0.09, delay: i * 0.06 })); },
  hurt()   { tone(330, { type: 'square', dur: 0.2, gain: 0.08, slide: -160 }); },
  dodge()  { noiseBurst({ dur: 0.22, gain: 0.07, freq: 1600 }); },
  levelup(){ [659, 880, 1108, 1318, 1760].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.55, gain: 0.12, delay: i * 0.09 })); },
  heart()  { tone(784, { type: 'triangle', dur: 0.25, gain: 0.11 }); tone(1174, { type: 'triangle', dur: 0.4, gain: 0.1, delay: 0.1 }); },
  story()  { tone(523, { dur: 1.1, gain: 0.07 }); tone(784, { dur: 1.3, gain: 0.05, delay: 0.18 }); },
};

// Motorcycle / boat engine: a sawtooth hum whose pitch tracks speed.
export function setEngine(on, speedRatio) {
  if (!ctx) return;
  if (on && !engineNodes) {
    const osc = ctx.createOscillator(); osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520;
    const g = ctx.createGain(); g.gain.value = 0.0;
    osc.connect(filter).connect(g).connect(master);
    osc.start();
    engineNodes = { osc, g };
  }
  if (engineNodes) {
    const target = on ? 0.035 + speedRatio * 0.05 : 0;
    engineNodes.g.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
    engineNodes.osc.frequency.setTargetAtTime(55 + speedRatio * 130, ctx.currentTime, 0.1);
    if (!on && engineNodes.g.gain.value < 0.002) {
      engineNodes.osc.stop(); engineNodes = null;
    }
  }
}
