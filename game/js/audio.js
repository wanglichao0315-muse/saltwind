// Sound, synthesized live with WebAudio — no audio files. A cannon is a
// burst of low noise, a splash a falling hiss, coin a bright pair of pings.
// Everything is created on first use, after the player's first gesture.

let ac = null;
function ctx() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } }
  if (ac && ac.state === 'suspended') ac.resume();
  return ac;
}

function noiseBurst(dur, freq, gain, slideTo) {
  const a = ctx(); if (!a) return;
  const n = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo ?? freq * 0.4), a.currentTime + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
  src.connect(f); f.connect(g); g.connect(a.destination);
  src.start();
}

function ping(freq, delay, dur = 0.16, gain = 0.12) {
  const a = ctx(); if (!a) return;
  const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
  const g = a.createGain();
  const t0 = a.currentTime + delay;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

export const sfx = {
  boom(big = false) { noiseBurst(big ? 0.55 : 0.38, big ? 300 : 380, big ? 0.5 : 0.32, 60); },
  splash() { noiseBurst(0.3, 1600, 0.1, 500); },
  hit() { noiseBurst(0.22, 700, 0.28, 120); ping(140, 0, 0.2, 0.1); },
  coin() { ping(1320, 0); ping(1760, 0.07); },
  bell() { ping(880, 0, 0.5, 0.14); ping(880, 0.35, 0.5, 0.1); },
  cheer() { ping(660, 0); ping(880, 0.09); ping(990, 0.18, 0.3, 0.12); },
};
