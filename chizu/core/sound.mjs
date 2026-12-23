// 介面音效：預設關著。全部當場合成，不用下載檔案；三種音色，音量另外調。
import { settings } from './settings.mjs';
export const PACKS = [['soft', '輕敲', '木頭桌面輕輕敲一下'], ['drop', '水滴', '圓圓的、短短的'], ['keys', '琴鍵', '像音樂盒']];
// 每個聲音是幾個音：[頻率比例, 開始秒, 長度秒, 音量]
const NOTES = { tap: [[1, 0, 0.06, 0.5]], on: [[1, 0, 0.07, 0.6], [1.5, 0.05, 0.1, 0.6]], off: [[1.5, 0, 0.07, 0.5], [1, 0.05, 0.09, 0.5]], check: [[1.26, 0, 0.08, 0.7], [1.89, 0.07, 0.18, 0.8]], add: [[1.12, 0, 0.1, 0.6], [1.68, 0.06, 0.16, 0.6]], done: [[1, 0, 0.12, 0.6], [1.26, 0.09, 0.12, 0.6], [1.5, 0.18, 0.12, 0.6], [2, 0.27, 0.36, 0.7]], error: [[0.75, 0, 0.13, 0.7], [0.6, 0.11, 0.2, 0.7]], bell: [[1.5, 0, 0.5, 0.8], [2, 0.28, 0.7, 0.7]] };
const TONE = { soft: { base: 440, wave: 'triangle', bend: 0.72, cut: 1800, len: 0.8 }, drop: { base: 620, wave: 'sine', bend: 1.5, cut: 5200, len: 1 }, keys: { base: 660, wave: 'sine', bend: 1, cut: 7000, len: 2.2, over: 3 } };
let ac = null, last = 0;
export function play(name, { force } = {}) {
  if (!NOTES[name] || (!force && !settings.peek('sound.on', false)) || typeof AudioContext === 'undefined') return; const now = performance.now(); if (!force && now - last < 45) return; last = now;
  try {
    ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); const T = TONE[settings.peek('sound.pack', 'soft')] || TONE.soft, vol = settings.peek('sound.vol', 0.5) * 0.32;
    for (const [r, at, len, v] of NOTES[name]) for (const [m, k] of T.over ? [[1, 1], [T.over, 0.18]] : [[1, 1]]) {
      const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(), t = ac.currentTime + at + 0.005, end = t + len * T.len; o.type = T.wave; o.frequency.setValueAtTime(T.base * r * m * (T.bend > 1 ? 1 : 1 / T.bend), t); o.frequency.exponentialRampToValueAtTime(T.base * r * m * (T.bend > 1 ? T.bend : 1), t + Math.min(0.05, len)); f.type = 'lowpass'; f.frequency.value = T.cut;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v * k + 0.0002, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, end); o.connect(f).connect(g).connect(ac.destination); o.start(t); o.stop(end + 0.02);
    }
  } catch (e) { console.warn('音效沒有播出來', e); }
}
let on = false;
// 勾選、開關、主要按鈕有聲音；其他地方（番茄鐘、提醒、完成流程）自己呼叫 play()
export function startSounds() {
  if (on) return; on = true;
  document.addEventListener('click', (e) => { const b = e.target.closest?.('button, [role=checkbox], [role=switch]'); if (!b || b.disabled) return; const was = b.getAttribute('aria-checked') === 'true'; if (b.matches('.cz-ck')) play(was ? 'off' : 'check'); else if (b.matches('.cz-tg')) play(was ? 'off' : 'on'); else if (b.matches('.is-primary, .sh-plus')) play('tap'); }, true);
}
