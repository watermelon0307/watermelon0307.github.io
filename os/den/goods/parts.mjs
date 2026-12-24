// 編輯器下面那一盒的零件：畫一次的小圖、一排顏色、一排可以左右滑的樣式、從周邊裡挑一件。
import { h, icon, chips, finder } from '../../social/kit.mjs';
import { pickPhotos, putMedia } from '../../social/media.mjs';
import { thing, ratios, typeName, TYPES } from './things.mjs';
import { photo } from './ink.mjs';

// ---------- 別人的內容要先洗過才畫 ----------
const HEX = /^#[0-9A-Fa-f]{6}$/, ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const num = (v, a, b, d = a) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d);
export const str = (v, n) => (typeof v === 'string' ? [...v].slice(0, n).join('') : '');
export const col = (v, d) => (HEX.test(v || '') ? v.toUpperCase() : d);
export const ref = (v) => (ID.test(v || '') ? v : undefined);
export const one = (v, list, d) => ((Array.isArray(list) ? list.includes(v) : Object.hasOwn(list, v)) ? v : d);
/** 空的欄位不存 */
export const thin = (x) => { for (const k in x) if (x[k] === undefined || x[k] === '' || x[k] === null) delete x[k]; return x; };

// ---------- 小圖：排隊一張一張畫，換分頁時不會頓一下 ----------
const line = []; let busy = false;
const step = async () => { const t = performance.now(); while (line.length && performance.now() - t < 10) await line.shift()().catch(() => {}); if (line.length) requestAnimationFrame(step); else busy = false; };
const later = (fn) => { line.push(fn); if (!busy) { busy = true; requestAnimationFrame(step); } };
/** 寬、高（px）、內容的記號（一樣就不重畫）、怎麼畫 draw(g, w, h) */
export const art = (w, hh, sig, draw, { key, class: c, label } = {}) => h('canvas.dg-art', { key, class: c, keep: true, role: label ? 'img' : undefined, 'aria-label': label, 'aria-hidden': label ? undefined : 'true', ref: (el) => {
  const s = w + 'x' + hh + sig; if (el.__sig === s) return; el.__sig = s; el.style.width = w + 'px'; el.style.height = hh + 'px';
  later(async () => { if (el.__sig !== s || !el.isConnected) return; const d = Math.min(3, window.devicePixelRatio || 1) * (document.documentElement.classList.contains('wos-wide') ? 1.35 : 1), g = el.getContext('2d'); el.width = Math.round(w * d); el.height = Math.round(hh * d); g.scale(d, d); await draw(g, w, hh); el.classList.add('ok'); });
} });

// ---------- 一排 ----------
/** 顏色：list 是 [[名字, 色碼]…] 或 [色碼…]；any＝最後一格自己調 */
export function dots(list, value, fn, { label, any = true, key } = {}) {
  const all = list.map((x) => (Array.isArray(x) ? x : ['', x])), mine = value && !all.some(([, c]) => c.toUpperCase() === value.toUpperCase());
  return h('div.dg-dots', { key: key ?? label, role: 'radiogroup', 'aria-label': label }, all.map(([name, c]) => h('button.dg-dot', { key: c, role: 'radio', 'aria-checked': c.toUpperCase() === value?.toUpperCase(), 'aria-label': name || '顏色 ' + c, style: { '--c': c }, onclick: () => fn(c) }, h('i'))),
    any && h('label.dg-dot.any', { key: 'any', class: mine && 'on', style: { '--c': mine ? value : undefined } }, h('i', !mine && icon('palette', 15)), h('input', { type: 'color', value: value || '#8EA5BF', 'aria-label': (label || '') + '，自己調', onchange: (e) => fn(e.target.value.toUpperCase()) })));
}
/** 樣式：小圖加名字，左右滑。list：[[id, 名字]…]；draw(id) → 節點 */
/** 一排很長的選項：第一次畫出來就捲到選著的那一個 */
export const peep = (el) => { if (el.__seen) return; el.__seen = true; requestAnimationFrame(() => { const on = el.querySelector('[aria-checked="true"]'); if (on && on.offsetLeft + on.offsetWidth > el.clientWidth - 12) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }); };
export const looks = (list, value, fn, draw, { label, key } = {}) => h('div.dg-looks', { key: key ?? label, role: 'radiogroup', 'aria-label': label, ref: peep }, list.map(([id, name]) => h('button.dg-look', { key: id, role: 'radio', 'aria-checked': id === value, onclick: () => fn(id) }, draw(id), h('span', name))));
export const label = (t, ...kids) => h('div.dg-label', h('span', t), kids);

// ---------- 從周邊裡挑 ----------
const RANK = { badge: 0, key: 1, stand: 2, board: 3, plush: 4 };
/** 我有的周邊，點一下放上去，或往上拖出來。o：{ make(it) → 新的一件, only 種類 } */
export function tray(ed, st, { make, first, only }) {
  const b = ed.book, own = b.goodsList.filter((x) => x.state === 'own' && (!only || only.includes(x.type))), who = new Map(); for (const x of own) { const n = b.charaOf(x); if (n) who.set(n, (who.get(n) || 0) + 1); }
  const names = [...who].sort((x, y) => y[1] - x[1]).slice(0, 12), q = (st.q || '').trim().toLowerCase(); if (st.who && !who.has(st.who)) st.who = '';
  const list = own.filter((x) => (!st.who || b.charaOf(x) === st.who) && (!q || (x.name + b.charaOf(x) + (x.work || '')).toLowerCase().includes(q))).sort((x, y) => (y.photos?.length ? 1 : 0) - (x.photos?.length ? 1 : 0) || (RANK[x.type] ?? 9) - (RANK[y.type] ?? 9)), used = new Map(); for (const x of ed.body.items) if (x.g) used.set(x.g, (used.get(x.g) || 0) + 1);
  return [
    names.length > 1 && h('div.dg-filter', { key: 'who' }, chips([['', '全部'], ...names.map(([n]) => [n, n])], st.who || '', (v) => { st.who = v; ed.redraw(); }, { line: true, label: '哪一位的' })),
    own.length > 40 && h('div.dg-find', { key: 'q' }, finder({ value: st.q || '', placeholder: '找周邊', oninput: (v) => { st.q = v; ed.redraw(); } })),
    h('div.dg-tray', { key: 'tray' }, first, list.slice(0, 200).map((x) => { const item = { ...x, hue: b.hueOf(x) }, n = used.get(x.id); return h('button.dg-one', { key: x.id, 'aria-label': '放上' + x.name + (n ? '，已經有 ' + n + ' 個' : ''), ...ed.pull(() => make(item)), onclick: (e) => { if (!e.currentTarget.__pulled) ed.add(make(item)); } }, h('span', thing(item, { box: 58, u: 1 })), n > 0 && h('b', n)); }))
  ];
}
/** 直接用照片。做成哪一種 → 選照片 → 上傳 → [{ m, a, t }] */
export async function fromPhotos(stage, { kinds = ['badge', 'stand', 'key', 'board', 'plush', 'postcard'], max = 12, title = '把照片做成' } = {}) {
  const t = kinds.length > 1 ? await stage.choose({ title, items: kinds.map((k) => ({ id: k, title: typeName(k), icon: TYPES[k][1] })) }) : kinds[0]; if (!t) return [];
  const pics = await pickPhotos({ multi: true, max, side: 1100, alpha: true }), out = []; for (const p of pics) { const m = await putMedia(p.data, { name: p.name, w: p.w, h: p.h }); out.push({ m, t, a: +(p.w / p.h).toFixed(3) }); } return out;
}
export const ratioOf = async (id) => { if (!id) return undefined; if (!ratios.has(id)) await photo(id).then((im) => im && ratios.set(id, im.naturalWidth / im.naturalHeight)); return ratios.get(id); };
export { ratios };

// ---------- 拖著換順序 ----------
/** 每一列一樣高的清單。放在把手上：...grip(列的節點怎麼找, 目前第幾個, 共幾個, 換好了叫誰(from, to))。鍵盤用上下鍵 */
export function grip(at, n, move) {
  return {
    onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1, Home: -at, End: n - 1 - at }[e.key]; if (!d || at + d < 0 || at + d >= n) return; e.preventDefault(); move(at, at + d); },
    onpointerdown: (e) => {
      if (e.button) return; e.preventDefault(); const hand = e.currentTarget, row = hand.closest('[data-sort]'), rows = [...row.parentNode.children].filter((x) => x.dataset?.sort != null), k = row.getBoundingClientRect().height / row.offsetHeight || 1, tall = rows[1] ? rows[1].offsetTop - rows[0].offsetTop : row.offsetHeight, y0 = e.clientY, scroller = row.closest('.so-body, .so-sb'), s0 = scroller?.scrollTop || 0; let to = at, raf = 0, y = y0;
      try { hand.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } row.classList.add('held'); for (const r of rows) if (r !== row) r.classList.add('slide');
      const put = () => { const d = (y - y0) / k + (scroller?.scrollTop || 0) - s0; to = Math.max(0, Math.min(n - 1, Math.round(at + d / tall))); row.style.transform = `translate3d(0,${Math.max(-at * tall - 8, Math.min((n - 1 - at) * tall + 8, d))}px,0)`; rows.forEach((r, i) => { if (r === row) return; const off = i > at && i <= to ? -tall : i < at && i >= to ? tall : 0; r.style.transform = off ? `translate3d(0,${off}px,0)` : ''; }); };
      const roll = () => { raf = 0; if (!scroller) return; const r = scroller.getBoundingClientRect(), v = y < r.top + 70 ? -8 : y > r.bottom - 90 ? 8 : 0; if (v) { scroller.scrollTop += v; put(); raf = requestAnimationFrame(roll); } };
      const on = (q) => { if (q.pointerId !== e.pointerId) return; y = q.clientY; put(); raf ||= requestAnimationFrame(roll); };
      const off = (q) => { if (q.pointerId !== e.pointerId) return; cancelAnimationFrame(raf); for (const t of ['pointermove', 'pointerup', 'pointercancel']) hand.removeEventListener(t, t === 'pointermove' ? on : off); for (const r of rows) { r.classList.remove('held', 'slide'); r.style.transform = ''; } if (q.type === 'pointerup' && to !== at) move(at, to); };
      hand.addEventListener('pointermove', on); hand.addEventListener('pointerup', off); hand.addEventListener('pointercancel', off);
    }
  };
}
export const shift = (list, from, to) => { const x = [...list]; x.splice(to, 0, x.splice(from, 1)[0]); return x; };
