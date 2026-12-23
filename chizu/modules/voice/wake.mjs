// 喚醒詞。只有使用者打開、而且芝芝開在前面時才聽；每次打開芝芝都是關的，畫面上一直看得到「在聽」。
// 別的功能要用麥克風就讓開，用完再接著聽。
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { listen, listening } from '../../core/speech.mjs';
import { toast } from '../../core/ui.mjs';
import { micUser } from './mic.mjs';
import { obey } from './order.mjs';

// 沒聽過「芝芝」的辨識會寫成同音的字
const SOUNDS = '芝吱枝支知隻汁之織滋資姿脂蜘茲', DEFAULT = '芝芝', PAIRS = new RegExp(`([${SOUNDS}])[${SOUNDS}]|chizu|cheese`, 'i');
export const phrase = () => settings.peek('voice.wake', DEFAULT) || DEFAULT;
/** 這句話有沒有叫它 → null，或叫完之後說的話（只叫名字是空字串） */
export function called(text, name = phrase()) {
  const t = String(text || ''), find = name === DEFAULT ? PAIRS.exec(t) : (() => { const i = t.replace(/\s/g, '').toLowerCase().indexOf(name.replace(/\s/g, '').toLowerCase()); return i < 0 ? null : { index: i, 0: name, squeeze: true }; })(); if (!find) return null;
  const s = find.squeeze ? t.replace(/\s/g, '') : t; if (find.index > 8) return null; return s.slice(find.index + find[0].length).replace(/^[，,、。！!\s]+/, '').trim();                          // 名字要在開頭附近，聊天中間提到不算
}
export const wake = signal(null);                                                  // null 關著｜{ state:'on' 在聽｜'rest' 讓開中｜'more' 叫了，等你說, heard }
let ear = null, on = false, until = 0; const set = (p) => { if (wake.peek()) wake.value = { ...wake.peek(), ...p }; }, nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const free = () => !micUser.peek() && !document.hidden && (!listening.peek() || listening.peek().who === 'wake');

export function wakeOff() { on = false; wake.value = null; ear?.stop(); ear = null; }
export async function wakeOn() {
  if (on) return; on = true; wake.value = { state: 'on', since: Date.now() }; dispatchEvent(new Event('chizu-voice')); const yields = micUser.subscribe((who) => { if (who) ear?.stop(); }), hide = () => { if (document.hidden) ear?.stop(); }; document.addEventListener('visibilitychange', hide);
  while (on) {
    if (!free()) { set({ state: 'rest' }); await nap(600); continue; } let used = 0;
    try { ear = await listen({ who: 'wake', continuous: true, onText: (_, __, { finals }) => { for (; used < finals.length; used++) hear(finals[used]); } }); if (!on) { ear.stop(); break; } set({ state: until > Date.now() ? 'more' : 'on' }); await ear.done; } catch (e) { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.code) || !e.code) { toast(e.message, { tone: 'warn' }); wakeOff(); } else await nap(2500); }                       // 只是斷線就等一下再聽
    ear = null; await nap(250);
  }
  yields(); document.removeEventListener('visibilitychange', hide);
}
function hear(text) {
  const rest = called(text), more = until > Date.now(); if (rest === null && !more) return; const order = rest === null ? text : rest;
  if (order.replace(/\s/g, '').length < 2) { until = Date.now() + 8000; set({ state: 'more' }); beep(); setTimeout(() => { if (until <= Date.now()) set({ state: 'on' }); }, 8200); return; } until = 0; set({ state: 'on' }); obey(order);
}
/** 叫到了，輕輕響一聲 */
function beep() { try { const C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(0.08, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.25); o.start(); o.stop(c.currentTime + 0.26); o.onended = () => c.close(); } catch { /* 沒聲音也沒關係 */ } }
