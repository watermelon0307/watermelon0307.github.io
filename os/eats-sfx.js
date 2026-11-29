/* WARMTH EATS 聲音：全部用 Web Audio 即時合成（沒有音檔）。
   分軌：chew 咀嚼、pack 包裝、amb 環境、utensil 餐具、bgm 背景音樂、ui 介面；每軌音量與全部關閉存在 warmth.eats.set.sound。 */
import { settings } from './eats-store.js';

let ac = null, master = null, bus = {}, noiseBuf = null, ambT = 0, ambNodes = null, bgmNodes = null, bgmT = 0;
const CH = ['chew', 'pack', 'amb', 'utensil', 'bgm', 'ui'];
function cfg() { return settings().sound; }
function ensure() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  master = ac.createGain(); master.connect(ac.destination);
  CH.forEach((k) => { bus[k] = ac.createGain(); bus[k].connect(master); });
  const n = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, n, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  apply(); return ac;
}
export function apply() { if (!ac) return; const c = cfg(); master.gain.value = c.off ? 0 : c.master; CH.forEach((k) => { bus[k].gain.value = c[k] == null ? 1 : c[k]; }); if (c.off || !(c.amb > 0)) stopAmb(); if (c.off || !(c.bgm > 0)) stopBgm(); }
const on = (ch) => { const c = cfg(); return !c.off && c.master > 0 && (c[ch] == null || c[ch] > 0) && ensure(); };
const R = (a, b) => a + Math.random() * (b - a);
function noise(ch, t0, dur, f, q, gain, type = 'bandpass', f2) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur); fl.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(fl); fl.connect(g); g.connect(bus[ch]); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05); return g;
}
function tone(ch, t0, dur, f, gain, type = 'sine', f2) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(bus[ch]); o.start(t0); o.stop(t0 + dur + 0.05);
}
// ---------------------------------------------------------------- 吃
const EAT = {
  crunch(t) { const n = 3 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) { const s = t + i * R(0.045, 0.09); noise('chew', s, R(0.03, 0.07), R(1500, 3800), 0.9, R(0.25, 0.5)); } noise('chew', t, 0.12, 400, 0.7, 0.12, 'lowpass'); },
  flaky(t) { for (let i = 0; i < 12; i++) noise('chew', t + i * R(0.012, 0.03), 0.015, R(3000, 7000), 2, R(0.06, 0.18), 'highpass'); noise('chew', t + 0.05, 0.16, 900, 0.8, 0.1); },
  soft(t) { noise('chew', t, 0.16, 700, 0.8, 0.22, 'lowpass', 250); noise('chew', t + 0.1, 0.12, 500, 2, 0.08, 'bandpass', 300); },
  chewy(t) { for (let i = 0; i < 3; i++) noise('chew', t + i * 0.16, 0.13, 520, 3, 0.2, 'bandpass', 240); },
  slurp(t) { const g = noise('chew', t, 0.55, 500, 4, 0.28, 'bandpass', 1900); const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 22; lg.gain.value = 0.12; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); lfo.stop(t + 0.6); },
  sip(t) { for (let i = 0; i < 4; i++) tone('chew', t + i * R(0.05, 0.1), 0.06, R(280, 620), 0.12, 'sine', R(150, 260)); noise('chew', t, 0.3, 900, 1, 0.08, 'lowpass'); },
  jiggle(t) { tone('chew', t, 0.35, 110, 0.18, 'sine', 70); noise('chew', t, 0.1, 600, 3, 0.08); },
  snap(t) { noise('chew', t, 0.025, 5000, 1, 0.45, 'highpass'); noise('chew', t + 0.02, 0.08, 1800, 2, 0.2); },
  fluff(t) { noise('chew', t, 0.3, 6000, 0.5, 0.06, 'highpass'); },
  ice(t) { for (let i = 0; i < 3; i++) { const s = t + i * R(0.06, 0.12); tone('utensil', s, 0.25, R(2200, 4200), 0.07); } noise('chew', t, 0.08, 2500, 1, 0.15); }
};
export function eat(kind = 'soft') { if (!on('chew')) return; const t = ac.currentTime + 0.01; (EAT[kind] || EAT.soft)(t); }
// ---------------------------------------------------------------- 包裝、餐具、介面
export const sfx = {
  tear() { if (!on('pack')) return; const t = ac.currentTime + 0.01; for (let i = 0; i < 9; i++) noise('pack', t + i * 0.035, 0.05, R(2000, 5200), 1.5, R(0.12, 0.3)); },
  rustle() { if (!on('pack')) return; const t = ac.currentTime + 0.01; for (let i = 0; i < 6; i++) noise('pack', t + i * R(0.05, 0.09), R(0.08, 0.16), R(900, 2200), 0.8, R(0.08, 0.2)); },
  pop() { if (!on('pack')) return; const t = ac.currentTime + 0.01; tone('pack', t, 0.07, 420, 0.25, 'sine', 950); noise('pack', t, 0.02, 3000, 1, 0.2, 'highpass'); },
  pierce() { if (!on('pack')) return; const t = ac.currentTime + 0.01; noise('pack', t, 0.04, 2600, 2, 0.35); tone('pack', t + 0.02, 0.06, 600, 0.1, 'triangle', 300); },
  pour() { if (!on('utensil')) return; const t = ac.currentTime + 0.01; noise('utensil', t, 0.9, 900, 1, 0.16, 'lowpass', 1500); for (let i = 0; i < 5; i++) tone('utensil', t + R(0.1, 0.8), 0.05, R(400, 900), 0.05); },
  stir() { if (!on('utensil')) return; const t = ac.currentTime + 0.01; for (let i = 0; i < 3; i++) noise('utensil', t + i * 0.28, 0.24, 1400, 1.2, 0.12); tone('utensil', t + 0.85, 0.3, 3100, 0.05); },
  clink() { if (!on('utensil')) return; const t = ac.currentTime + 0.01; tone('utensil', t, 0.45, 2400, 0.09); tone('utensil', t, 0.35, 3620, 0.05); },
  ice() { if (!on('utensil')) return; EAT.ice(ac.currentTime + 0.01); },
  bell() { if (!on('ui')) return; const t = ac.currentTime + 0.02; [[880, 0], [660, 0.42]].forEach(([f, d]) => { tone('ui', t + d, 0.9, f, 0.22); tone('ui', t + d, 0.6, f * 2, 0.05); }); },
  tap() { if (!on('ui')) return; const t = ac.currentTime + 0.005; tone('ui', t, 0.05, 1200, 0.05, 'triangle', 800); },
  coin() { if (!on('ui')) return; const t = ac.currentTime + 0.01; [784, 988, 1319].forEach((f, i) => tone('ui', t + i * 0.07, 0.35, f, 0.1, 'triangle')); },
  shutter() { if (!on('ui')) return; const t = ac.currentTime + 0.01; noise('ui', t, 0.04, 4000, 1, 0.3, 'highpass'); noise('ui', t + 0.07, 0.05, 2500, 1, 0.2, 'highpass'); },
  err() { if (!on('ui')) return; const t = ac.currentTime + 0.01; tone('ui', t, 0.16, 330, 0.12, 'triangle', 220); }
};
// ---------------------------------------------------------------- 環境音（咖啡店底噪與遠處餐具）與背景音樂
export function startAmb() {
  if (ambNodes || !on('amb')) return;
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; const g = ac.createGain(); g.gain.value = 0.08; s.connect(f); f.connect(g); g.connect(bus.amb); s.start();
  ambNodes = { s, g };
  const clinks = () => { if (!ambNodes) return; const t = ac.currentTime + 0.05; tone('amb', t, 0.4, R(1800, 3200), 0.025); ambT = setTimeout(clinks, R(2500, 6500)); }; clinks();
}
export function stopAmb() { clearTimeout(ambT); if (ambNodes) { try { ambNodes.s.stop(); } catch (e) { /* 略過 */ } ambNodes = null; } }
const CHORDS = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]];
export function startBgm() {
  if (bgmNodes || !on('bgm')) return;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(bus.bgm); bgmNodes = { lp, i: 0 };
  const step = () => { if (!bgmNodes) return; const t = ac.currentTime + 0.05, ch = CHORDS[bgmNodes.i++ % CHORDS.length];
    ch.forEach((f, k) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.9); o.connect(g); g.connect(lp); o.start(t + k * 0.02); o.stop(t + 4); });
    const mel = ch[(bgmNodes.i * 3) % 4] * 2; tone('bgm', t + 1.2, 0.8, mel, 0.02, 'sine'); tone('bgm', t + 2.4, 0.8, mel * 1.122, 0.015, 'sine');
    bgmT = setTimeout(step, 3800); };
  step();
}
export function stopBgm() { clearTimeout(bgmT); bgmNodes = null; }
export function unlock() { ensure(); }
