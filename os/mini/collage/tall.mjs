// 網頁上的直排字：自己斷行、一欄一欄排好再放上去。
// 不把中文交給 writing-mode：有的字型沒有直排的間距，字會疊在一起；自己排，每支手機和存成的圖，換行的地方也都一樣。
//   wrap('一段字', 每欄幾格, { indent }) → 每一欄放哪些字；column(欄, { f 字級, p 欄寬, n 幾格, just 撐滿 })；tall(字, {…}) 一整塊
import { h } from '../../social/kit.mjs';

const WORD = "A-Za-z0-9\\u00C0-\\u024F'’.&+\\-/:%@#", LAT = new RegExp('^[' + WORD + ']+$'), CUT = new RegExp('[' + WORD + ']+|\\s+|.', 'gu');
const HEAD = '，。、；：？\uFF01）」』】》〉…～ー—％,.?!;:)', TAIL = '（「『【《〈(', TURN = '（）「」『』【】《》〈〉—…～ー()', MID = '，。、；：？\uFF01・';
const wideOf = (w) => { let n = 0; for (const c of w) n += /[MWmw@%&]/.test(c) ? .86 : /[A-Z]/.test(c) ? .7 : /[iljtfrI.,:'’\-/]/.test(c) ? .36 : .56; return n; };
export const toks = (s) => String(s || '').match(CUT) || [];
export const unit = (t) => (/^\d{1,3}$/.test(t) || /^[A-Za-z]$/.test(t) ? 1 : LAT.test(t) ? wideOf(t) + .16 : /^\s+$/.test(t) ? .4 : 1);
/** 直排時占幾格 */
export const units = (s) => toks(s).reduce((n, t) => n + unit(t), 0);
const kind = (t) => (/^\s+$/.test(t) ? 's' : /^\d{1,3}$/.test(t) || /^[A-Za-z]$/.test(t) ? 'd' : LAT.test(t) ? 'l' : TURN.includes(t) ? 't' : MID.includes(t) ? 'm' : 'z');
/** 一句話拆成一格一格；比一欄還長的英文切開 */
export function cells(s, n = Infinity) { return toks(s).flatMap((t) => { const k = kind(t), u = unit(t); if (k !== 'l' || u <= n) return { s: t, k, u }; const per = Math.max(3, Math.floor((n - .2) / .62)), out = []; for (let i = 0; i < t.length; i += per) { const q = t.slice(i, i + per); out.push({ s: q, k: 'l', u: Math.min(n, unit(q)) }); } return out; }); }

const slim = (c) => c.k === 'm' && c.s !== '？' && c.s !== '\uFF01' || c.k === 't' && !'—…～ー'.includes(c.s), sum = (l) => l.reduce((n, c) => n + c.u, 0);
/** 斷欄：標點不放在欄頭（先把同一欄的標點擠窄，還是放不下就帶一個字過去），上引號不留在欄尾 */
export function wrap(text, n, { indent = 0 } = {}) {
  const out = [];
  for (const p of String(text || '').split(/\n+/)) {
    const t = cells(p.trim(), n); let i = 0, first = true;
    while (i < t.length) {
      if (t[i].k === 's') { i++; continue; } const pad = first ? indent : 0, room = n - pad; let j = i, u = 0; while (j < t.length && u + t[j].u <= room + .001) u += t[j++].u; if (j === i) j++;
      let k = j; while (k < t.length && HEAD.includes(t[k].s)) k++; if (k > j && sum(t.slice(i, k)) - room <= t.slice(i, k).filter(slim).length * .5 + .001) j = k; else if (j < t.length) while (j > i + 1 && (HEAD.includes(t[j].s) || TAIL.includes(t[j - 1].s))) j--;
      let l = t.slice(i, j); while (l.length > 1 && l.at(-1).k === 's') l.pop(); const over = sum(l) - room, q = l.filter(slim).length; if (over > .001 && q) l = l.map((c) => (slim(c) ? { ...c, u: c.u - over / q } : c));
      out.push({ cells: l, pad, u: sum(l), end: j >= t.length }); i = j; first = false;
    }
  }
  return out;
}

let g = null; const ink = new Map();
/** 標點的墨跡離格子正中間多遠（每個字型畫的位置都不一樣），量一次記著。台灣的習慣是放在格子正中間 */
function off(c, fam) {
  const key = c + fam; if (ink.has(key)) return ink.get(key); g ||= document.createElement('canvas').getContext('2d'); g.font = '100px ' + fam; const m = g.measureText(c), x = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 - m.width / 2, y = ((m.fontBoundingBoxAscent || 88) - (m.fontBoundingBoxDescent || 12)) / 2 - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, r = [-x / 100, -y / 100].map((v) => (Number.isFinite(v) && Math.abs(v) < .7 ? Math.round(v * 100) / 100 : 0)); ink.set(key, r); return r;
}
const em = (v) => Math.round(v * 1000) / 1000 + 'em', px = (v) => Math.round(v * 100) / 100 + 'px';
/** 一欄。c 可以是 wrap 出來的一欄，或一句短短的話 */
export function column(c, { f, p = f * 1.4, n = 0, just = false, gap = 0, fam = 'serif', key, class: cls } = {}) {
  if (typeof c === 'string') { const l = cells(c); c = { cells: l, pad: 0, u: sum(l), end: true }; }
  const k = just && !c.end && n ? Math.min(f * 1.4, (n - c.pad) * f / c.u) : f * (1 + gap), kids = []; let run = ''; const flush = () => { if (run) kids.push(h('i', { key: kids.length, style: { lineHeight: px(k) } }, run)); run = ''; };
  for (const q of c.cells) {
    if (q.k === 'z') { run += q.s; continue; } flush(); const hh = px(q.u * k), st = { height: hh, lineHeight: hh };
    if (q.k === 'm') { const [x, y] = off(q.s, fam); st.transform = `translate(${em(x)}, ${em(y)})`; }
    else if (q.k === 't') { const [x, y] = '—…～ー'.includes(q.s) ? off(q.s, fam) : [0, 0], d = (1 - q.u) / 2 * (TAIL.includes(q.s) ? -1 : HEAD.includes(q.s) ? 1 : 0); st.transform = `translateY(${em(d)}) rotate(90deg) translate(${em(x)}, ${em(y)})`; }
    else if (q.k === 'l') { st.lineHeight = 1; } kids.push(h('i', { key: kids.length, class: q.k === 'd' && q.s.length > 2 ? 'd d3' : q.k, style: st }, q.k === 's' ? '' : q.s));
  }
  flush(); return h('span.tl-c', { key, class: cls, style: { width: px(p), fontSize: px(f), paddingTop: c.pad ? px(c.pad * f) : null } }, kids);
}
/** 一整塊：從右往左一欄一欄。報讀的時候唸整句，不唸一格一格 */
export function tall(s, { tag = 'p', n, f, p, indent, just, gap, fam, class: cls, key, ...rest }) { const l = wrap(s, n, { indent }); return h(tag + '.tl', { key, class: cls, style: { height: px(n * f) }, ...rest }, h('span.so-sr', s), l.map((c, i) => column(c, { key: i, n, f, p, just, gap, fam }))); }
