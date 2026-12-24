// 禮物看得見的樣子：一包、一件、打開的紙、櫃子的一層，還有拆開的動作。聊天室、禮物櫃、主頁用同一份。
// 圖在 index.mjs，樣式在 os/link/gifts.css（gf- 開頭）。別人寫的字只當文字放。
import { h, svg, css, name } from '../../social/kit.mjs';
import { artURL, parcelURL, ribbonURL, paperURL, boardURL, creaseURL, wrapOf } from './index.mjs';
export * from './index.mjs';

export const style = () => css(import.meta.url, '../../link/gifts.css');
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

/** 這一頁放得下多少：w 是兩邊留白之間的寬，n 是櫃子一層幾件（手機三件，平板四件，橫著的平板和電腦五件），s 是一件多大，gv 是背板一條的寬。
 *  第一次畫的時候頁面還沒放上去，所以量整個舞台 */
export const room = (v) => { const W = v.stage.root.clientWidth || 390, side = document.documentElement.classList.contains('wos-wide') ? 28 : 20, w = (side > 20 ? Math.min(W - 16, 720) : W) - side * 2; return { w, ...(w > 600 ? { n: 5, s: 118, gv: 53 } : w > 440 ? { n: 4, s: 112, gv: 54 } : { n: 3, s: 94, gv: 40.25 }) }; };
/** 轉方向、視窗變寬就重畫 */
export const resized = (v) => { let was = 0; const eye = new ResizeObserver(() => { const w = room(v).w; if (was && w !== was) v.redraw(); was = w; }); eye.observe(v.body); v.on(() => eye.disconnect()); };

const HAN = /[\u3040-\u30ff\u3100-\u312f\u3400-\u9fff]/, ABC = /[A-Za-z0-9\u00c0-\u024f]/;
/** 句子裡夾著名字：中文字和英文、數字之間空一格。名字用 whom() 包著放進來，簡繁轉換才不會改到 */
export const mix = (...xs) => { const out = []; let end = ''; for (const x of xs.flat()) { const t = x == null || x === false ? '' : typeof x === 'string' ? x : x.textContent; if (!t) continue; if ((HAN.test(end) && ABC.test(t[0])) || (ABC.test(end) && HAN.test(t[0]))) out.push(' '); out.push(x); end = t[t.length - 1]; } return out; };
export const mixText = (...xs) => mix(...xs).map((x) => (typeof x === 'string' ? x : x.textContent)).join('');
/** 名字：離開的人也有個稱呼 */
export const whom = (p) => (p ? (p.gone ? p.name : name(p.name)) : null);
export const whomText = (p) => p?.name || '';

/** 一件東西，size 是邊長（圖是正方形，東西站在 87% 的地方） */
export const thing = (kind, size, o = {}) => h('img.gf-thing', { key: o.key, class: o.class, src: artURL(kind), width: 120, height: 120, alt: o.alt || '', style: { '--s': size + 'px' } });
/** 一包。o.tag 是吊牌上的字 [第一行, 第二行] */
export function parcel(wrap, w, o = {}) {
  const [p, r] = wrapOf(wrap);
  return h('span.gf-parcel', { key: o.key, class: o.class, style: { '--w': w + 'px' }, 'aria-hidden': 'true' }, h('img.p', { src: parcelURL(p), width: 160, height: 140 }), h('img.r', { src: ribbonURL(r), width: 160, height: 140 }),
    o.tag && [svg('svg.gf-string', { viewBox: '0 0 160 140', 'data-so': '' }, svg('path', { d: 'M59 58C59 70 66 80 76 87' })), h('span.gf-tag', h('b', o.tag[0]), o.tag[1] && h('small', o.tag[1]))]);
}
/** 最後一排沒排滿：補上空位，底下那條線才會到底 */
export const blanks = (count, n) => Array.from({ length: (n - count % n) % n }, (_, i) => h('i.gf-good', { key: 'blank' + i, 'aria-hidden': 'true' }));
/** 紙的花樣給樣式用：兩邊翻出來的那一條、色票 */
export const pattern = (paper) => 'url("' + paperURL(paper) + '")';
export const inside = (wrap) => ({ '--gf-w': pattern(wrapOf(wrap)[0]), '--gf-day': `url("${creaseURL(false)}")`, '--gf-dark': `url("${creaseURL(true)}")` });
/** 緞帶的色票：從包好的那一包剪下打結的地方 */
export const bowOn = (paper, r) => ({ backgroundImage: `url("${ribbonURL(r)}"), ${pattern(paper)}` });
export const wood = () => ({ '--gf-board': 'url("' + boardURL() + '")' });

// ---------- 拆開（0.8 秒以內，只動 transform 和 opacity） ----------
const OUT = 'cubic-bezier(.2,.8,.2,1)', DROP = 'cubic-bezier(.5,0,.9,.6)';
const go = (el, frames, ms, delay = 0, easing = OUT) => el?.animate?.(frames, { duration: ms, delay, easing, fill: 'both' });
/** 第一段：緞帶鬆開掉下去，吊牌滑走。回傳 { done, tie }；沒拆成就 tie() 綁回去 */
export function loosen(box) {
  if (!box || still()) return { done: Promise.resolve(), tie() {} };
  const run = [go(box.querySelector('.r'), [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.05) rotate(1.5deg)', opacity: 1, offset: .35 }, { transform: 'translateY(16%) scale(1.02) rotate(4deg)', opacity: 0 }], 230, 0, DROP),
    go(box.querySelector('.gf-tag'), [{ transform: 'rotate(-4deg)', opacity: 1 }, { transform: 'translateY(20px) rotate(9deg)', opacity: 0 }], 190, 0, DROP), go(box.querySelector('.gf-string'), [{ opacity: 1 }, { opacity: 0 }], 110)].filter(Boolean);
  return { done: Promise.all(run.map((a) => a.finished)).catch(() => {}), tie() { run.forEach((a) => { a.playbackRate = -1.4; a.play(); }); Promise.all(run.map((a) => a.finished)).then(() => run.forEach((a) => a.cancel()), () => {}); } };
}
/** 第二段：紙往兩邊翻開，底下的東西站起來。paper 是已經畫好、打開的那張紙；w 是剛才那一包的寬，at 是它在畫面上的位置（紙從那裡攤開） */
export function unfold(paper, wrap, w, at) {
  if (!paper || still()) return Promise.resolve();
  const now = paper.getBoundingClientRect(), W = paper.offsetWidth, H = paper.offsetHeight, k = now.width / W || 1, dx = at ? (at.left + at.width / 2 - now.left - now.width / 2) / k : 0, dy = at ? (at.top - now.top) / k : 0, all = paper.closest('.gf-gift') || paper;
  const src = parcelURL(wrapOf(wrap)[0]), half = (side) => h('img.' + side, { src, width: 160, height: 140, decoding: 'sync' }), doors = h('span.gf-doors', { style: { '--w': w + 'px', left: paper.offsetLeft + W / 2 + 'px', top: paper.offsetTop + 'px' }, 'aria-hidden': 'true' }, half('l'), half('r')); paper.parentElement.append(doors);
  const turn = (el, a) => go(el, [{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: `rotateY(${a * .72}deg)`, opacity: 1, offset: .7 }, { transform: `rotateY(${a}deg)`, opacity: 0 }], 340), sx = Math.min(1, w * .82 / W), sy = Math.max(.5, Math.min(1, w * .76 / H));
  const run = [turn(doors.firstChild, -112), turn(doors.lastChild, 112), go(doors, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], 340), go(paper, [{ transform: `translate(${dx}px, ${dy + w * .06}px) scale(${sx}, ${sy})`, opacity: .2 }, { transform: 'none', opacity: 1 }], 340),
    go(paper.querySelector('.gf-thing'), [{ transform: 'translateY(14px) scale(.88)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300, 150),
    ...[...all.querySelectorAll('.in')].map((el, i) => go(el, el.matches('.gf-letter') ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(7px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, 260 + i * 40))].filter(Boolean);
  const end = () => { doors.remove(); run.forEach((a) => a.cancel()); };
  return Promise.race([Promise.all(run.map((a) => a.finished)), new Promise((r) => setTimeout(r, 900))]).then(end, end);
}

// ---------- 這一份變了：聊天室的卡片和開著的頁面一起知道 ----------
const subs = new Set();
/** onGift((禮物, 訊息或 null) => …) 回傳取消 */
export const onGift = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const tell = (gift, message = null) => { for (const fn of [...subs]) { try { fn(gift, message); } catch (e) { console.warn('[gifts]', e); } } };
