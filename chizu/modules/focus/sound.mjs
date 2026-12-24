// 環境音。全部當場用程式合成，不下載音檔；可以好幾種一起放、各自調大小。白噪音小應用也用這一份。
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';

export const SOUNDS = [{ id: 'rain', name: '雨', icon: 'cloud-rain' }, { id: 'waves', name: '海浪', icon: 'waves' }, { id: 'fire', name: '壁爐', icon: 'flame' }, { id: 'wind', name: '風', icon: 'wind' }, { id: 'brown', name: '低頻', icon: 'volume-2' }];
export const playing = signal(false);
export const mix = () => settings.get('sound.mix', { rain: 0.5 });
let C = null, master = null; const live = new Map(), bufs = {};
function noise(kind) {
  if (bufs[kind]) return bufs[kind]; const n = C.sampleRate * 6, b = C.createBuffer(2, n, C.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (kind === 'white') d[i] = w * 0.5; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } } const k = 4000; for (let i = 0; i < k; i++) d[n - k + i] = d[n - k + i] * (1 - i / k) + d[i] * (i / k); }
  return (bufs[kind] = b);
}
const loop = (kind, out) => { const s = C.createBufferSource(); s.buffer = noise(kind); s.loop = true; s.loopStart = 4000 / C.sampleRate; s.connect(out); s.start(0, Math.random() * 5); return s; };
const filter = (type, f, out, q = 0.7) => { const x = C.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(out); return x; };
const sway = (param, speed, depth) => { const o = C.createOscillator(), g = C.createGain(); o.frequency.value = speed; g.gain.value = depth; o.connect(g).connect(param); o.start(); return o; };
// 隨機的短聲音：雨滴、柴火
const pops = (out, every, make) => { let t = 0; const go = () => { make(); t = setTimeout(go, every * (0.2 + Math.random() * 1.8)); }; go(); return { stop: () => clearTimeout(t) }; };
const click = (out, f, len, vol) => { const s = C.createBufferSource(), g = C.createGain(), t = C.currentTime; s.buffer = noise('white'); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(filter('bandpass', f, g, 2)); g.connect(out); s.start(t, Math.random() * 5, len + 0.02); };
const MAKE = {
  rain: (g) => [loop('white', filter('lowpass', 5200, filter('highpass', 700, g))), pops(g, 90, () => click(g, 1800 + Math.random() * 3000, 0.03, 0.12 * Math.random()))],
  waves: (g) => { const v = C.createGain(), f = filter('lowpass', 700, v); v.gain.value = 0.55; v.connect(g); return [loop('white', f), sway(v.gain, 0.09, 0.42), sway(f.frequency, 0.09, 380)]; },
  fire: (g) => [loop('brown', filter('lowpass', 420, g)), pops(g, 260, () => click(g, 900 + Math.random() * 2600, 0.05, 0.5 * Math.random() ** 2))],
  wind: (g) => { const f = filter('bandpass', 420, g, 1.2); return [loop('white', f), sway(f.frequency, 0.07, 220), sway(g.gain, 0.05, 0.08)]; },
  brown: (g) => [loop('brown', g)]
};
function turn(id, v) {
  let x = live.get(id); if (v > 0 && !x) { const g = C.createGain(), src = C.createGain(); g.gain.value = 0; src.connect(g).connect(master); x = { g, src, parts: MAKE[id](src) }; live.set(id, x); }
  if (!x) return; x.g.gain.setTargetAtTime(v, C.currentTime, 0.25); if (!v) { live.delete(id); setTimeout(() => { x.parts.forEach((p) => { try { p.stop(); } catch { /* 已經停了 */ } }); x.g.disconnect(); }, 1200); }
}
export function setSound(id, v) { settings.set('sound.mix', { ...settings.peek('sound.mix', { rain: 0.5 }), [id]: v }); if (playing.peek()) turn(id, v); }
/** 要在使用者按下時呼叫，瀏覽器才准出聲 */
export function playSound() { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; C ||= new A(); if (!master) { master = C.createGain(); master.gain.value = 0.6; master.connect(C.destination); } C.resume?.(); const m = settings.peek('sound.mix', { rain: 0.5 }); if (!SOUNDS.some((s) => m[s.id] > 0)) setSound('rain', 0.5); playing.value = true; for (const s of SOUNDS) turn(s.id, settings.peek('sound.mix', { rain: 0.5 })[s.id] || 0); return true; }
export function stopSound() { playing.value = false; for (const s of SOUNDS) if (live.has(s.id)) turn(s.id, 0); }
