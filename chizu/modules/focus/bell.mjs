// 時間到的鈴聲：像輕敲三下的小銅鐘，不用音檔。
// 手機要在使用者按過畫面之後才准出聲，所以按「開始」時先 unlock()，時間到才響得出來。
let ctx = null;
function wake() { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return null; ctx ||= new C(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); return ctx; }
// 一顆鐘的聲音：基音加兩個不整數倍的泛音，越高的泛音消得越快，聽起來才像金屬
function strike(c, out, at, f, v) { for (const [m, g, d] of [[1, 1, 2.4], [2.76, 0.42, 1.2], [5.4, 0.16, 0.5]]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(v * g, at + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, at + d); o.connect(a).connect(out); o.start(at); o.stop(at + d + 0.05); } }
export const bell = {
  unlock() { wake(); },
  ring(v = 0.16) { const c = wake(); if (!c) return; const out = c.createGain(); out.connect(c.destination); const t = c.currentTime + 0.05; [[0, 659], [0.55, 784], [1.1, 1047]].forEach(([d, f]) => strike(c, out, t + d, f, v)); }
};
