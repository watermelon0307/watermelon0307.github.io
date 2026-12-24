// 響鈴只有這一份：鈴聲（當場合成，不用下載）、試聽、響起來的那一整頁。
// 聲音要先在頁面上點過一下，瀏覽器才肯播，所以沒聲音時畫面會說。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { sheet, Btn, Icon, useNow, loadCSS } from '../../core/ui.mjs';
import { speak, canSpeak } from '../../core/speech.mjs';
import { dismiss } from '../../core/remind.mjs';
import { hm } from '../../core/time.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const LONG = 120000;                                                               // 沒有人理就停，兩分鐘
// notes：[音高, 第幾秒, 多長]；every：隔幾毫秒重來；wave 音色；rise 越響越大聲
const RINGS = {
  bell: { name: '兩聲鈴', every: 2000, wave: 'sine', notes: [[784, 0, 0.9], [988, 0.22, 0.9]] },
  box: { name: '音樂盒', every: 3200, wave: 'triangle', notes: [[784, 0, 0.6], [988, 0.28, 0.6], [1175, 0.56, 0.6], [1568, 0.84, 1.1], [1175, 1.4, 0.8], [988, 1.7, 1]] },
  wood: { name: '木琴', every: 2400, wave: 'triangle', notes: [[523, 0, 0.22], [659, 0.18, 0.22], [784, 0.36, 0.22], [1047, 0.54, 0.4]] },
  dawn: { name: '慢慢變大聲', every: 4000, wave: 'sine', rise: true, notes: [[392, 0, 2], [494, 0.5, 2], [587, 1, 2.4]] },
  beep: { name: '嗶嗶嗶', every: 1400, wave: 'square', level: 0.35, notes: [[1040, 0, 0.09], [1040, 0.16, 0.09], [1040, 0.32, 0.09]] }
};
export const SOUNDS = Object.entries(RINGS).map(([v, r]) => ({ v, label: r.name }));
export const soundName = (v) => (RINGS[v] || RINGS.bell).name;

/** 開始響 → { ok() 真的有聲音, wake() 使用者點了之後接著響, stop() } */
export function startRing(id, { once } = {}) {
  const ring = RINGS[id] || RINGS.bell, from = Date.now(); let ctx, timer = 0;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return { ok: () => false, wake() {}, stop() {} }; }
  const stop = () => { clearInterval(timer); if (ctx.state !== 'closed') ctx.close().catch(() => {}); navigator.vibrate?.(0); };
  const round = () => {
    if (Date.now() - from > LONG) return stop(); if (!once) navigator.vibrate?.([300, 150, 300]);
    const loud = 0.18 * (ring.level || 1) * (ring.rise ? Math.min(1, 0.25 + (Date.now() - from) / 40000) : 1);
    for (const [hz, sec, len] of ring.notes) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + sec; o.type = ring.wave; o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.05); }
  };
  round(); if (once) setTimeout(stop, ring.every + 600); else timer = setInterval(round, ring.every);
  return { ok: () => ctx.state === 'running', wake: () => ctx.resume?.(), stop };
}
let trying = null;
/** 試聽一次；再按就從頭 */
export function tryRing(id) { trying?.stop(); trying = startRing(id, { once: true }); }

// 響起來的那一頁。日程的「全螢幕鬧鐘」多一顆開始執行，其他都一樣
function Ringing({ a, close }) {
  const now = useNow(1000), [ring] = useState(() => startRing(a.sound)), [mute, setMute] = useState(false), [from] = useState(Date.now);
  useEffect(() => { const t = setTimeout(() => setMute(!ring.ok()), 400); return () => { clearTimeout(t); ring.stop(); }; }, []);
  const act = (x) => { x?.run?.(); dismiss(a.key); close(); }, acts = a.actions || [], start = acts.find((x) => x.id === 'start'), nap = acts.find((x) => ['nap', 'd10'].includes(x.id)), tired = now - from > LONG;
  return html`<div class="rm-ring" onPointerDown=${() => { ring.wake(); setMute(false); }}>
    <time>${hm(now)}</time><h2>${a.title}</h2>${a.body && html`<p>${a.body}</p>`}
    ${tired ? html`<small>響了兩分鐘，先停下來了</small>` : mute && html`<small><${Icon} n="volume-x" />點一下畫面才會有聲音</small>`}
    <footer><${Btn} kind="primary" size="l" onClick=${() => act(start)}>${start ? '開始執行' : '知道了'}</${Btn}>${nap && html`<${Btn} size="l" onClick=${() => act(nap)}>${/再響/.test(nap.label || '') ? nap.label : '10 分鐘後再響'}</${Btn}>`}${start && html`<${Btn} kind="plain" onClick=${() => act()}>關掉</${Btn}>`}</footer></div>`;
}
/** 提醒響了：channel 是 alarm 就佔滿畫面響，voice 就唸出來 */
export function sound(a) {
  if (a.channel === 'alarm') return sheet(({ close }) => html`<${Ringing} a=${a} close=${close} />`, { bare: true, size: 'full', sticky: true, title: a.title, cls: 'rm-ring-w' });
  if (a.channel === 'voice' && canSpeak()) speak(`${a.title}。${a.body || ''}`, { id: a.key }).catch(() => {});
}
