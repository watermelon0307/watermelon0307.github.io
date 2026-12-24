// 小遊戲和同好匹配共用的小工具：同一個種子永遠一樣的亂數、撕過的紙邊、一個字一格的直排。
import { h } from '../../social/dom.mjs';

export const hash = (s) => { let x = 2166136261; for (const c of String(s ?? '')) x = Math.imul(x ^ c.codePointAt(0), 16777619); x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995); return (x ^ (x >>> 15)) >>> 0; };
/** const r = dice('誰'); r() → 0 到 1；r(6) → 0 到 5 的整數；同一個種子每次都一樣，重畫才不會跳 */
export function dice(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hash(seed);
  return (n) => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; const v = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return n ? Math.floor(v * n) : v; };
}
/** 撕過的邊：給 clip-path 用的多邊形。side＝哪一邊是撕的，deep＝最深撕到幾 %（或 '7px' 這種長度的上限） */
export function ragged(seed, side = 'bottom', deep = 60, steps = 9) {
  const r = dice(seed), unit = typeof deep === 'string' ? 'px' : '%', max = parseFloat(deep), cut = [];
  for (let i = 0; i <= steps; i++) cut.push([(i / steps * 100).toFixed(1) + '%', (max * (.15 + r() * .85)).toFixed(1) + unit]);
  const far = (v) => 'calc(100% - ' + v + ')';
  if (side === 'left') return 'polygon(' + ['100% 0', '100% 100%', ...cut.reverse().map(([a, b]) => b + ' ' + a)].join(', ') + ')';
  if (side === 'top') return 'polygon(' + ['100% 100%', '0 100%', ...cut.map(([a, b]) => a + ' ' + b)].join(', ') + ')';
  return 'polygon(' + ['0 0', '100% 0', ...cut.reverse().map(([a, b]) => a + ' ' + far(b))].join(', ') + ')';
}
/** 字有多寬：中文一個字算 1，英文數字算一半多 */
export const width = (s) => [...String(s ?? '')].reduce((n, c) => n + (c.codePointAt(0) < 0x2e80 ? .56 : 1), 0);
export const cut = (s, n) => { const c = [...String(s ?? '')]; return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join(''); };
const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 1 → 一、12 → 十二、25 → 二十五 */
export const cn = (n) => (n <= 10 ? CN[n] : n < 20 ? '十' + CN[n - 10] : n < 100 ? CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '') : String(n));

/* ---------- 直排 ---------- */
// 不靠 writing-mode：有些字型沒有直排的資料，字會疊在一起。一個字一格自己排，長一點的英文整段轉九十度
const TURN = /[「」『』（）()〈〉《》【】［］[\]{}ー—–\-~〜～…‥:：;；=＝|｜<>＜＞／/]/, HIGH = /[、。，．]/, RUN = /[A-Za-z0-9\u00c0-\u024f][A-Za-z0-9\u00c0-\u024f .,'’&!?+×*:\-]*[A-Za-z0-9\u00c0-\u024f!?]|\s+|[\s\S]/gu;
const STEP = 1.07;
const lay = (t) => ({ t, u: [...t].length * .54 + .3, run: true });
const cells = (text, per = 99) => (String(text ?? '').trim().match(RUN) || []).flatMap((t) => {
  if (/^\s+$/.test(t)) return [{ t: '', u: .4 }]; if ([...t].length < 3 || !/^[\x20-\u024f’×]+$/.test(t)) return [{ t, u: STEP }]; if (lay(t).u <= per) return [lay(t)];
  const out = []; for (const w of t.split(' ')) { const next = out.length ? out.at(-1) + ' ' + w : w; if (out.length && lay(next).u <= per) out[out.length - 1] = next; else out.push(w); } return out.map(lay);   // 太長的英文照單字換欄
});
/** 直排之後有幾個字高 */
export const tallness = (text) => cells(text).reduce((n, c) => n + c.u, 0);
/** tall('葬送的芙莉蓮', { per: 8 })：一欄最多 per 個字高，放不下就往左再排一欄。字級由外面的 font-size 決定 */
export function tall(text, { per = 99, lead = 1.16, class: cls, key } = {}) {
  const all = cells(text, per), k = Math.min(1, per / Math.max(1, ...all.map((c) => c.u))), cols = [[]]; let at = 0;   // 一個單字比一欄還長：整個縮小
  per /= k; for (const c of all) { if (at && at + c.u > per + .01) { cols.push([]); at = 0; if (!c.t) continue; } cols.at(-1).push(c); at += c.u; }
  return h('span', { key, class: cls, style: { display: 'inline-flex', flexDirection: 'row-reverse', alignItems: 'flex-start', fontSize: k < 1 ? k.toFixed(3) + 'em' : null } }, h('span.so-sr', text), cols.map((col) => h('span', { 'aria-hidden': 'true', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', width: lead + 'em' } }, col.map((c) => {
    const box = { display: 'block', flex: 'none', height: c.u + 'em', lineHeight: STEP + 'em', whiteSpace: 'nowrap', textAlign: 'center', letterSpacing: 0 };
    if (c.run) return h('i', { style: { ...box, width: STEP + 'em', fontStyle: 'normal' } }, h('i', { style: { display: 'block', width: c.u + 'em', fontStyle: 'normal', transformOrigin: '0 0', transform: `translateX(${STEP}em) rotate(90deg)` } }, c.t));
    return h('i', { style: { ...box, fontStyle: 'normal', transform: TURN.test(c.t) ? 'rotate(90deg)' : HIGH.test(c.t) ? 'translate(.5em,-.42em)' : null } }, c.t);
  }))));
}

/** 一次只跑一個：送出到一半再按，不會送兩次；太慢的時候畫面會淡一點（games.css） */
export const once = (stage, v, fn) => { let busy = false; return async (...a) => { if (busy) return; busy = true; v.inner.setAttribute('aria-busy', 'true'); try { await fn(...a); } catch (e) { stage.fail(e); } finally { busy = false; v.inner.removeAttribute('aria-busy'); } }; };
