// 電影票、座位、時刻表燈箱、倒數片頭：全部是畫出來的。聊天裡的票（os/link/onair.mjs）也用這裡的 ticket()。
// 樣子照台灣老戲院：一張薄薄的彩色紙，底紋是細波浪，座位用紅字，右邊留一截給人撕。
import { h, svg, avatar, time } from '../../social/kit.mjs';

/** 從收藏、搜尋結果打開一張票（os/social/go.mjs 的 'ticket'）：到那個聊天室的那一場 */
export function openTicket(stage, o) { if (o.room && o.id) window.WOS?.go?.('Mini.html#room=' + o.room + '&app=cinema&item=' + o.id); else stage.toast('這一場已經不在了'); }

const hash = (s) => { let n = 7; for (const c of String(s || '')) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
/** 每一場固定一種紙：粉、綠、黃、藍 */
export const paper = (id) => 'pp' + (hash(id) % 4);
/** 票號：從編號算出來的六位數，每一場固定 */
export const serial = (id) => String(hash(id) % 1000000).padStart(6, '0');
export const seatName = (s) => (s ? s[0] + ' 排 ' + s.slice(1) + ' 號' : '');

/** 底紋：一條一條的細波浪，兩組疊在一起就會有老票券的樣子 */
const waves = (() => { let a = '', b = ''; for (let y = -6; y < 170; y += 7) { a += `M-10 ${y}q15 -7 30 0`; for (let i = 0; i < 13; i++) a += 't30 0'; } for (let y = -3; y < 170; y += 7) { b += `M-24 ${y}q15 7 30 0`; for (let i = 0; i < 14; i++) b += 't30 0'; } return [a, b]; })();
const ground = () => svg('svg.g', { viewBox: '0 0 340 160', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }, svg('path.w1', { d: waves[0] }), svg('path.w2', { d: waves[1] }));

/**
 * 一張票。o：{ id, title, house 哪一間放映室, due 毫秒｜null, seat 'D5', torn 撕過了, small, foot 底下那一行小字 }
 */
export function ticket(o) {
  const d = o.due ? new Date(o.due) : null;
  return h('div.cinema-tk', { key: o.key, class: [paper(o.id), o.torn && 'torn', o.small && 'small'] },
    h('div.a', ground(), h('p.house', { 'data-no-hans': '' }, o.house), h('b.t', { 'data-no-hans': '' }, o.title || '還沒決定片子'),
      h('dl', d ? [h('div', h('dt', time.weekday(o.due)), h('dd', d.getMonth() + 1 + '.' + String(d.getDate()).padStart(2, '0'))), h('div', h('dt', '開演'), h('dd', time.clock(o.due)))] : h('div', h('dt', '開演'), h('dd.w', '到齊就開')),
        h('div.s', h('dt', '座位'), h('dd', o.seat ? [o.seat[0], h('small', '排'), o.seat.slice(1), h('small', '號')] : h('span', o.torn ? '沒有劃位' : o.blank || '還沒劃位')))), o.foot && h('p.foot', o.foot)),
    h('div.b', { 'aria-hidden': 'true' }, ground(), h('span', [...'入場券'].map((c) => h('b', c))), h('i', serial(o.id))));
}

/** 票根：看過的那些，只剩左邊半張 */
export const stub = (o) => h('button.cinema-stub', { key: o.key, class: paper(o.id), onclick: o.onclick }, ground(), h('span.d', h('b', o.day), h('small', o.month)), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, o.title), h('small.so-clip', o.sub)), o.end);

/** 時刻表燈箱：on 有燈亮著；rows 裡面的內容 */
export const sign = (o, ...kids) => h('div.cinema-sign', { key: 'sign', class: [o.on && 'on', o.live && 'live'] }, h('div.in', h('p.top', h('b', o.head), o.right && h('span', o.right)), h('div.body', ...kids)));

// ---------- 座位 ----------
export const COLS = 8;
export const rowsFor = (n, direct) => (direct ? 4 : n <= 12 ? 5 : n <= 24 ? 6 : 8);
/** 座位表。o：{ rows, taken: Map(位子 → 人), mine, pick(位子), me } */
export function seats(o) {
  const mid = (COLS - 1) / 2;
  return h('div.cinema-seats', { role: 'group', 'aria-label': '座位' }, h('div.scr', { 'aria-hidden': 'true' }, h('i'), h('span', '銀幕')),
    Array.from({ length: o.rows }, (_, r) => { const R = String.fromCharCode(65 + r); return h('div.r', { key: R, 'data-row': R }, Array.from({ length: COLS }, (_, c) => {
      const s = R + (c + 1), p = o.taken.get(s), me = s === o.mine, y = (Math.pow(c - mid, 2) * .62).toFixed(1);
      return h('button.seat', { key: s, class: [p && 'full', me && 'me', c === COLS / 2 && 'gap'], style: { transform: `translateY(${-y}px)` }, disabled: !!p && !me || !o.pick, 'aria-label': seatName(s) + (me ? '，你的位子' : p ? '，' + p.name + '坐了' : ''), 'aria-pressed': me ? 'true' : null, onclick: () => o.pick(me ? null : s) }, h('i'), p ? avatar(p.who, 28) : null);
    })); }));
}

// ---------- 倒數片頭 ----------
/** 老電影片頭的倒數：兩圈、十字線、一個大數字、一秒掃一圈 */
export function leader() {
  const num = h('b'), sweep = h('i.sweep'), el = h('div.cinema-leader', { 'aria-live': 'assertive', role: 'timer' }, h('div.f', sweep, svg('svg', { viewBox: '-100 -100 200 200', 'aria-hidden': 'true' }, svg('path', { d: 'M-400 0H400M0 -400V400' }), svg('circle', { r: 74 }), svg('circle', { r: 66 })), num));
  return { el, /** left：還剩幾毫秒 */ set(left) { const n = Math.ceil(left / 1000), t = String(n || 1); if (num.textContent !== t) num.textContent = t; sweep.style.setProperty('--s', Math.round((1 - (left % 1000) / 1000) * 360) + 'deg'); } };
}
