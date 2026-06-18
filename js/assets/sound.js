// Fully synthesized sound effects via WebAudio. No external audio files.
// All effects are short procedural noise/oscillator bursts.

let ctx = null;
let masterGain = null;
let enabled = true;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { enabled = false; return; }
  ctx = new AC();
  masterGain = ctx.createGain();
  masterGain.gain.value = 0.35;
  masterGain.connect(ctx.destination);
}

export function resumeAudio() {
  if (ctx && ctx.state === "suspended") ctx.resume();
}

function noiseBuffer(dur) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function env(gain, t, attack, dur, peak = 1) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function playNoise(dur, filterFreq, peak, type = "lowpass") {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  env(g, t, 0.005, dur, peak);
  src.connect(filter); filter.connect(g); g.connect(masterGain);
  src.start(t); src.stop(t + dur);
}

function playTone(freq, dur, type, peak, slideTo) {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = ctx.createGain();
  env(g, t, 0.005, dur, peak);
  osc.connect(g); g.connect(masterGain);
  osc.start(t); osc.stop(t + dur);
}

export const Sfx = {
  pistol() { playNoise(0.12, 1800, 0.7); playTone(220, 0.08, "square", 0.2, 80); },
  shotgun() { playNoise(0.28, 1200, 1.0); playTone(120, 0.18, "square", 0.3, 50); },
  chaingun() { playNoise(0.08, 2200, 0.6); },
  plasma() { playTone(680, 0.12, "sawtooth", 0.4, 420); },
  rocket() { playNoise(0.3, 600, 0.8); playTone(160, 0.25, "sawtooth", 0.3, 60); },
  punch() { playNoise(0.1, 500, 0.6); },
  explosion() { playNoise(0.5, 400, 1.0); playTone(80, 0.4, "square", 0.5, 30); },
  enemyShoot() { playTone(420, 0.14, "sawtooth", 0.3, 200); },
  hitWall() { playNoise(0.06, 900, 0.3); },
  pain() { playTone(300, 0.18, "square", 0.4, 120); playNoise(0.12, 800, 0.3); },
  enemyPain() { playTone(380, 0.14, "sawtooth", 0.3, 180); },
  enemyDie() { playTone(260, 0.4, "sawtooth", 0.5, 60); playNoise(0.3, 700, 0.4); },
  enemySight() { playTone(180, 0.25, "square", 0.3, 320); },
  pickup() { playTone(660, 0.1, "square", 0.3, 990); playTone(990, 0.08, "square", 0.2); },
  pickupWeapon() { playTone(440, 0.1, "square", 0.3); playTone(660, 0.1, "square", 0.3, 880); },
  doorOpen() { playNoise(0.5, 300, 0.4); playTone(100, 0.45, "sawtooth", 0.2, 160); },
  doorLocked() { playTone(150, 0.15, "square", 0.4, 90); },
  noAmmo() { playTone(200, 0.08, "square", 0.2, 150); },
  switchWeapon() { playTone(500, 0.05, "square", 0.2); },
  exit() { playTone(330, 0.2, "square", 0.3); playTone(440, 0.2, "square", 0.3); playTone(550, 0.3, "square", 0.3); },
  death() { playTone(200, 0.8, "sawtooth", 0.5, 40); },
};

export function setAudioEnabled(v) { enabled = v; }
