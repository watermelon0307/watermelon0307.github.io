// 每一則剪報長什麼樣子，和一整頁怎麼排。連結是報紙的一角（標題直著排），句子貼在色紙上，照片寫「圖／誰」，
// 地點是直式信封，食譜是有紅線的索引卡，文字就是一小塊內文。同一則每次都長一樣：變化照編號抽。
import { h, icon } from '../../social/kit.mjs';
import { myMark } from '../store.mjs';
import { shot } from '../album/shot.mjs';
import { dice, fold, kan, setType, weigh, pace, mark } from '../wish/art.mjs';
import { KINDS, kindOf, hostOf, unpack, neat } from './read.mjs';

export const TONES = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];
export const toneOf = (x) => TONES[Math.floor(dice(x.id, 2) * 7)];
export const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
export const unread = (app, x) => x.author !== app.me && !myMark(x, 'seen');
export const starred = (x) => !!myMark(x, 'star');
/** 沒寫標題的時候，拿什麼當名字：內文第一句、網址的主機 */
export const nameOf = (x) => x.title || (x.body || '').split('\n').find((l) => l.trim() && !/^(材料|做法)$/.test(l.trim()))?.trim().slice(0, 40) || hostOf(x.data.url) || (kindOf(x) === 'photo' ? '一張照片' : KINDS[kindOf(x)][0]);
export const short = (ms) => { const d = new Date(ms); return d.getMonth() + 1 + '/' + d.getDate(); };
export const label = (app, x) => [unread(app, x) && '還沒看過', KINDS[kindOf(x)][0], nameOf(x), x.data.by, who(app, x.author) + '剪的'].filter(Boolean).join('，');
export const paras = (t) => String(t || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
export const han = (t) => { const s = String(t || ''); return (s.match(/[\u3400-\u9fff]/g) || []).length > s.length * .55; };

/** 畫面多寬。寬度變了（轉過來、分割畫面）就重畫 */
export function widthOf(app, v) { let W = 0; const now = () => v.body.clientWidth || app.stage.root.offsetWidth, ro = new ResizeObserver(() => { if (now() !== W) v.redraw(); }); ro.observe(v.body); v.on(() => ro.disconnect()); return () => (W = now()); }

// ---------- 直排 ----------
/** 直排的一塊字：自己先折好行，瀏覽器才不會切到半行 */
export const upright = (lines, size, cls = '', gap) => h('span.clips-up', { class: cls, style: { fontSize: size + 'px', lineHeight: gap ? gap + 'px' : undefined }, 'data-no-hans': '' }, lines.map((l, i) => h('span', { key: i }, l)));
const CLAUSE = /[^，。；！？!?]+[，。；！？!?」』]*|[，。；！？!?」』]+/g;
/** 放得進 w×hh 的直排字。能照標點斷行就照標點，像詩；字太多就用放得下的最大字級一路折下去 */
export function verse(text, w, hh, sizes, lead = 1.5) {
  const ps = paras(text), flat = ps.join('　'), n = weigh(flat), per = (s) => Math.floor(hh / (s * pace())), cols = (s) => Math.max(1, Math.floor(w / (s * lead) + .2)), rows = (s) => Math.ceil(n / Math.max(3, per(s) - 1));
  const at = sizes.findIndex((s) => rows(s) <= cols(s)), parts = ps.map((p) => p.match(CLAUSE) || [p]), long = Math.max(0, ...parts.flat().map(weigh));
  if (at >= 0 && parts.flat().length > 1) {
    const lines = parts.flatMap((l) => l.reduce((a, p) => { if (a.length && weigh(a.at(-1)) + weigh(p) <= long) a[a.length - 1] += p; else a.push(p); return a; }, []));
    for (const s of sizes.slice(at)) if (s >= sizes[at] * .7 && long <= per(s) && lines.length <= cols(s)) return { size: s, lines, long: Math.max(...lines.map(weigh)) };
  }
  const last = sizes.at(-1); return setType(flat, (at < 0 ? [] : sizes.slice(at)).flatMap((s) => [rows(s), rows(s) + 1].filter((r) => r <= cols(s)).map((r) => [s, r, Math.max(3, per(s) - 1)])).concat([[last, cols(last), Math.max(3, per(last) - 1)]]));
}
/** 照報紙排一整篇：標題直的放右邊，內文從它左邊開始，放不下就往下一段一段排滿。段落開頭空兩格 */
export function press(title, body, w) {
  const s = w > 380 ? 17 : 16, g = s * 1.7, step = s * pace(), sizes = w > 380 ? [52, 46, 40, 35, 30, 26, 23] : [44, 39, 34, 30, 26, 23, 20], full = Math.floor(w / g), ink = (l) => l.map((t) => t.replace(/〓/g, '\u3000'));
  const beside = (k, more) => {   // 標題旁邊那一塊能放多少；k：標題小幾級，more：這一塊長幾個字
    const type = verse(title, w * .48, 340, sizes.slice(k), 1.26), side = type.lines.length * type.size * 1.26, high = type.long * type.size * pace(), per = Math.floor(Math.max(high, step * 10) / step + .02) + more, room = Math.max(1, Math.floor((w - side - 20) / g)), by = [], rest = [];
    for (const p of paras(body)) { let t = '〓〓' + p; if (by.length < room) { const l = fold(t, per, 1e4), n = room - by.length; by.push(...l.slice(0, n)); t = l.slice(n).join(''); } if (t) rest.push(t); }
    return { type, side, by, rest, H: Math.max(high, per * step) };
  };
  // 只多出一兩行的話，標題小一點或這一塊長一點就放得下，不要為了它多排一段
  const base = beside(0, 0); let m = base; for (let i = 0; m.rest.length && i < 24; i++) { const t = beside(i % 4, Math.floor(i / 4) + (i % 4 ? 0 : 1)); if (!t.rest.length) m = t; } const { type, side, by, rest, H } = m;
  // 下面幾段：試幾種段高，挑最後一段最滿的
  let decks = [], hold = 0; if (rest.length) { let least = Infinity; for (const n of [12, 11, 13, 10, 14, 9]) { const l = rest.flatMap((t) => fold(t, n, 1e4)), blank = Math.ceil(l.length / full) * full - l.length; if (blank < least) { least = blank; hold = n; decks = l; } } }
  const rows = []; for (let i = 0; i < decks.length; i += full) rows.push(ink(decks.slice(i, i + full)));
  return { w: rows.length ? w : Math.ceil(side + (by.length ? 20 + by.length * g : 0)), type, by: ink(by), rows, node: [h('div.top', { key: 'top', style: { height: Math.ceil(H) + 'px' } }, h('h2', upright(type.lines, type.size)), by.length ? upright(ink(by), s, 'tx', g) : null), rows.map((l, i) => h('div.deck', { key: i, style: { height: Math.ceil(hold * step) + 'px' } }, upright(l, s, 'tx', g)))] };
}
/** 直排的數字寫成國字：三十號、一三八號、一之二號 */
const inHan = (t) => t.replace(/\d+/g, (n) => (n.length < 5 ? kan(+n) : n)).replace(/([〇一二三四五六七八九十])\s*[-－~～]\s*(?=[〇一二三四五六七八九十])/g, '$1之').replace(/(\S)\s+(?=\S)/g, (m, c) => (/[a-z]/i.test(c) ? c + ' ' : c));

/** 這段字在這麼寬的地方橫著排，大概幾行 */
const lines = (t, w, size) => plain(t).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(weigh(l) * size / w)), 0);

const New = () => h('i.nw', { 'aria-hidden': 'true' }, '新'), star = (x) => (starred(x) ? icon('star', 'fill') : null), plain = (t) => String(t || '').replace(/\s*\n+\s*/g, '\n').trim();
const top = (app, x, from) => h('small.src', { key: 'src' }, unread(app, x) ? New() : null, h('span', { 'data-no-hans': '' }, from), star(x), h('i.d', short(x.made)));
const why = (app, x) => (x.data.why ? h('span.why', { key: 'why', 'data-no-hans': '' }, who(app, x.author) + '：' + x.data.why) : null);

// ---------- 連結、文字：印在報紙上的 ----------
const upOK = (x) => han(x.title) && weigh(x.title) >= 3 && weigh(x.title) <= 18 && dice(x.id, 6) > .42, corner = (t) => setType(t, [[21, 1, 9], [21, 2, 9]]);
/** 頭版的直標題和直內文：排好的字、剛好要多寬 */
function headline(x, w, hh, big) {
  const [s, g] = big ? [14, 24.5] : [13, 22], type = verse(x.title, w * .56, hh, big ? [52, 45, 39, 34, 29, 25] : [37, 32, 28, 25, 22], 1.26), head = type.lines.length * type.size * 1.26, body = plain(x.body || x.data.why).replace(/\n/g, '　'), room = Math.floor((w - head - 16) / g);
  const cols = body && room > 0 ? fold(body, Math.floor(hh / (s * pace()) - .8), room) : []; return { type, head, cols, s, g, w: Math.ceil(head + (cols.length ? 16 + cols.length * g : 0)) };
}
function story(app, x, o) {
  const link = kindOf(x) === 'link', from = link ? hostOf(x.data.url) : who(app, x.author) + '寫的', t = x.title || (link ? nameOf(x) : ''), body = plain(x.body);
  if (o.lead && han(x.title) && weigh(x.title) <= 27) { const H = o.h - 28, d = headline(x, o.w, H, o.big); return [top(app, x, from), h('span.up', { key: 'up', style: { height: H + 'px', gap: '16px' } }, upright(d.type.lines, d.type.size, 'hd'), d.cols.length ? upright(d.cols, d.s, 'tx', d.g) : null)]; }
  if (!o.span && !o.lead && upOK(x)) { // 小的一角：直標題靠右，內文接在左邊
    const type = corner(t), H = type.long * 21 * pace() + 2, room = Math.floor((o.w - type.lines.length * 28 - 11) / 19.5), cols = body && room > 0 ? fold(body.replace(/\n/g, '　'), Math.floor(H / (12.5 * pace())), room) : [];
    return [top(app, x, from), h('span.up', { key: 'up', style: { height: Math.ceil(H) + 'px' } }, upright(type.lines, 21, 'hd'), cols.length ? upright(cols, 12.5, 'tx', 19.5) : null), why(app, x)];
  }
  // 頭版的高度固定：扣掉標題和「為什麼」，剩幾行就印幾行
  const n = o.lead ? Math.max(3, Math.floor((o.h - 27 - (t ? 6 + Math.min(3, lines(t, o.w, 26)) * 34 : 0) - (x.data.why ? 9 + Math.min(3, lines(who(app, x.author) + '：' + x.data.why, o.w, 12.9)) * 20 : 0)) / 24)) : o.span ? 7 : (t ? 5 : 9) + (o.more || 0); return [top(app, x, from), t ? h('b.hd', { key: 'hd', class: (o.span || o.lead) && 'big', 'data-no-hans': '' }, t) : null, body ? h('span.tx', { key: 'tx', class: [o.span && weigh(body) > 70 && 'two', !t && 'solo'], style: { WebkitLineClamp: String(n) }, 'data-no-hans': '' }, body) : null, why(app, x)];
}

// ---------- 貼在報紙上的 ----------
/** 色紙上的字直著排得下嗎：短的、中文的才直排 */
const upSay = (x, w, hh, lead, big) => { const t = plain(x.body || x.title); return han(t) && !/[a-z]{4}/i.test(t) && weigh(t) <= (lead ? big ? 130 : 78 : 26) && (lead || dice(x.id, 6) > .3) ? verse(t, w, hh, lead ? (big ? [34, 30, 26, 23, 20.5, 18.5] : [28, 25, 22, 19.5, 17.5, 16]) : [24, 21, 18.5]) : null; };
const BY = 24;
function quote(app, x, o) {
  const t = plain(x.body || x.title), n = weigh(t), type = o.span ? null : upSay(x, o.w - 36 - (x.data.by ? BY : 0), (o.lead ? o.h : 250) - 66, o.lead, o.big), by = x.data.by && '／' + x.data.by;
  return [h('i.q', { key: 'q', 'aria-hidden': 'true', 'data-audit': 'off' }, '「'), type ? h('span.v', { key: 'v' }, upright(type.lines, type.size, 'tx'), by ? upright([fold(by.replace(/\s+/g, ''), 14, 1)[0]], 12.5, 'by') : null) : h('span.say', { key: 'say', class: n > 60 ? 's' : n > 24 || (!o.span && !o.lead) ? 'm' : '', style: { WebkitLineClamp: o.span || o.lead ? '8' : '9' }, 'data-no-hans': '' }, t),
    h('small.src', { key: 'src' }, unread(app, x) ? New() : null, h('span', { 'data-no-hans': '' }, by && !type ? by : who(app, x.author) + '剪的'), star(x))];
}
const side = (x, span) => { const r = x.data.w / x.data.h || 1.2; return span ? Math.max(1.25, Math.min(1.9, r)) : Math.max(.72, Math.min(1.5, r)); };
function photo(app, x, o) {
  const cap = x.title || x.data.why; return [h('span.im', { key: 'im', style: o.lead ? { height: o.h - (cap ? 46 : 26) + 'px' } : { aspectRatio: String(side(x, o.span)) } }, shot(x, o.span || o.lead)), h('span.cap', { key: 'cap' }, unread(app, x) ? New() : null, cap ? h('span', { 'data-no-hans': '' }, cap) : null, star(x), h('em', '圖／' + who(app, x.author)))];
}
/** 中式信封：收件地址在右、名字在中間的紅框、左上貼郵票、左下是寄的人。字照信封的大小算，紅框才框得住 */
const envW = (o) => (o.lead ? Math.min(o.w * .7, (o.h - 30) / 1.8) : Math.min(o.max || 212, o.w));
function place(app, x, o) {
  const u = envW(o) / 100, zip = /^\s*(\d{3,6})/.exec(x.body || '')?.[1] || '', addr = inHan((x.body || '').replace(/^\s*\d{3,6}\s*/, '').replace(/^(台灣|臺灣)/, '').trim()), name = nameOf(x);
  const box = 121 * u - 14, one = weigh(name), sz = Math.min(15.5 * u, box / (one * pace())), two = Math.ceil(one / 2) + 1, title = sz >= 11.5 * u ? { lines: [name], size: sz } : { lines: fold(name, Math.max(5, two), 2), size: Math.max(11, Math.min(11.2 * u, box / (Math.max(5, two) * pace()))) };
  const as = Math.max(11, 7.8 * u), per = Math.floor(121 * u / (as * pace())), lines = addr && x.body.trim() !== name ? (weigh(addr) <= per ? [addr] : fold(addr, Math.min(per, Math.ceil(weigh(addr) / 2) + 1), 2)) : [];
  return [h('span.env', { key: 'env', class: toneOf(x), style: { width: envW(o) + 'px' } },
    h('span.zip', { 'aria-hidden': 'true' }, [0, 1, 2, 3, 4, 5].map((i) => h('i', { key: i, class: i > 2 && 's' }, zip[i] || ''))), h('span.stamp', { 'aria-hidden': 'true' }, mark('go')),
    h('span.box', upright(title.lines, title.size, 'nm')), lines.length ? upright(lines, as, 'ad') : null, upright([who(app, x.author) + '　寄'], as, 'from')),
  h('small.src', { key: 'src' }, unread(app, x) ? New() : null, h('span', { 'data-no-hans': '' }, x.data.why || '地點'), star(x))];
}
function recipe(app, x, o) {
  const r = unpack(x.body), wide = o.span || o.lead, n = wide ? Math.max(6, Math.floor((o.h || 0) / 27) * 2 - 8) : 5 + (o.more || 0), more = r.mats.length > n ? r.mats.length - n + 1 : 0, show = r.mats.slice(0, more ? n - 1 : n);
  return [h('b.hd', { key: 'hd', 'data-no-hans': '' }, nameOf(x)), h('span.ln', { key: 'ln', class: wide && 'two', 'data-no-hans': '' }, show.map((m, i) => h('span', { key: i }, m)), more ? h('span', { key: 'more' }, '還有 ' + more + ' 樣') : null, !r.mats.length ? r.steps.slice(0, n).map((m, i) => h('span', { key: 's' + i }, m)) : null),
    h('small.src', { key: 'src' }, unread(app, x) ? New() : null, h('span', r.steps.length ? r.steps.length + ' 個步驟' : '食譜'), star(x), h('span.r', { 'data-no-hans': '' }, who(app, x.author) + '剪的'))];
}
const DRAW = { link: story, text: story, quote, photo, place, recipe };
/** 一則。o：{ w 欄寬, h 高（頭版）, lead 頭版, span 通欄, big 大畫面, more 多幾行 } */
export const card = (app, raw, o, onclick) => { const x = neat(raw); return h('button.clip', { key: x.id, class: [kindOf(x), o.lead && 'lead', o.span && 'span', kindOf(x) === 'quote' && toneOf(x)], style: { '--r': o.lead || o.span ? '0deg' : ((dice(x.id, 4) - .5) * 1.5).toFixed(2) + 'deg' }, onclick, 'aria-label': label(app, x) }, DRAW[kindOf(x)](app, x, o)); };

// ---------- 排版 ----------
/** 大概多高：決定放哪一欄。差的一點點由照片、色紙自己拉長補上 */
function guess(x, w) {
  const t = kindOf(x), n = x.data.why ? Math.min(3, lines(x.data.why, w, 12.5)) * 20 + 9 : 0;
  if (t === 'photo') return w / side(x) + 28 + (lines(x.title || x.data.why, w - 60, 12.5) > 1 ? 20 : 0); if (t === 'place') return Math.min(212, w) * 1.8 + 28; if (t === 'recipe') return 70 + Math.min(5, unpack(x.body).mats.length || 3) * 28;
  if (t === 'quote') { const up = upSay(x, w - 36 - (x.data.by ? BY : 0), 184); if (up) return 78 + Math.max(up.long * up.size, x.data.by ? 80 : 0) * pace(); const k = weigh(x.body); return 80 + Math.min(9, lines(x.body, w - 32, k > 60 ? 14.5 : 17.5)) * (k > 60 ? 25.4 : 29); }
  return x.title && upOK(x) ? 28 + corner(x.title).long * 21 * pace() + n : 19 + (x.title || t === 'link' ? 5 + Math.min(4, lines(nameOf(x), w, 17.5)) * 24.5 : 0) + (x.body ? 7 + (x.title ? Math.min(5, lines(x.body, w, 12.7)) * 21 : Math.min(9, lines(x.body, w, 14.2)) * 24.5) : 0) + n;
}
/** 內文還沒印完、可以再多印幾行；食譜還沒列完、可以再多列幾樣 */
const spare = (x, w) => { const t = kindOf(x); return t === 'recipe' ? Math.max(0, unpack(x.body).mats.length - 5) : (t === 'link' || t === 'text') && !upOK(x) ? Math.max(0, lines(x.body, w, x.title ? 12.7 : 14.2) - (x.title ? 5 : 9)) : 0; };
/** 照片、色紙、食譜卡可以自己拉高一點，把短的那一欄補滿 */
export const soft = (x) => ['photo', 'quote', 'recipe'].includes(kindOf(x));
const wide = (x) => { const t = kindOf(x); return t === 'photo' ? x.data.w / x.data.h > 1.3 : t === 'quote' ? weigh(x.body) > 44 : t === 'recipe' ? unpack(x.body).mats.length > 5 : t === 'link' ? weigh(x.body) > 90 && weigh(x.title) > 9 : weigh(x.body) > 120; };
const SPLIT = { 2: [[1.18, 1], [1, 1.18], [1, 1]], 3: [[1.24, 1, 1], [1, 1, 1.24], [1, 1.24, 1]] }, known = new Map();
/** 這幾則分到幾欄最齊：每一種分法都算一次（最多七則三欄）。矮的那一欄最好有能拉高的照片、色紙 */
function share(g, widths) {
  const key = g.map((x) => x.id + x.ver).join() + widths.map(Math.round), old = known.get(key), k = widths.length; let best = old;
  if (!best) { const H = g.map((x) => widths.map((w) => guess(x, w) + 20)), S = g.map(soft); best = { cost: Infinity };
    for (let c = 0; c < k ** g.length; c++) { const hs = Array(k).fill(-20), ok = Array(k).fill(0), at = []; for (let i = 0, r = c; i < g.length; i++, r = Math.floor(r / k)) { const j = r % k; at.push(j); hs[j] += H[i][j]; if (S[i]) ok[j]++; } if (new Set(at).size < k) continue; const m = Math.max(...hs), cost = hs.reduce((n, v, j) => n + (ok[j] ? (m - v) * .3 + Math.max(0, m - v - 70 * ok[j]) : m - v), 0) + at[0] * 3; if (cost < best.cost) best = { cost, at, gap: hs.map((v) => m - v) }; }
    if (known.size > 900) known.clear(); known.set(key, best); }
  return widths.map((w, j) => { const list = g.filter((_, i) => best.at[i] === j), more = {}; let gap = list.some((x) => soft(x) && kindOf(x) !== 'recipe') ? 0 : best.gap[j]; for (const x of list) { const r = kindOf(x) === 'recipe' ? 28 : 21, n = Math.min(Math.floor(gap / r), spare(x, w)); if (n > 0) { more[x.id] = n; gap -= n * r; } } return { w, list, more }; });
}
/** 幾則一組分成兩、三欄，組和組之間插一則通欄的。欄寬每組不一樣，才像人排的 */
export function lay(list, W, n, gap) {
  const out = [], hold = []; let g = [];
  const span = (x) => out.push({ key: 's' + x.id, one: x });
  const flush = () => { if (!g.length) return; if (g.length === 1) span(g[0]); else { const k = Math.min(n, g.length), fr = SPLIT[k][Math.floor(dice(g[0].id, 8) * 3)], sum = fr.reduce((a, b) => a + b, 0); out.push({ key: 'g' + g[0].id, fr, cols: share(g, fr.map((f) => (W - gap * (k - 1)) * f / sum)) }); } g = []; };   // 剩兩則就排兩欄，不留空的一欄
  for (const x of list) { if (wide(x) && hold.length < 2) hold.push(x); else g.push(x); if (g.length >= n * 2 + (out.length % 2 ? 1 : 0)) { flush(); if (hold.length) span(hold.shift()); } }
  while (hold.length > 1 && g.length < n) g.push(hold.pop()); flush(); hold.forEach(span); return out;
}
/** 頭版。手機只有一則；寬的畫面那一則占它需要的寬，旁邊再疊幾則，疊到跟報頭一樣高 */
export function front(lead, rest, w, hh, gap, big) {
  if (!big) return { w, side: [] }; const x = neat(lead), t = kindOf(x), cap = (v) => Math.round(Math.max(w * .4, Math.min(w * .68, w - gap - 156, v)));   // 旁邊那一欄至少 156，不然一行放不了幾個字
  const lw = cap(t === 'photo' ? (hh - 46) * side(x, true) : t === 'place' ? envW({ lead: true, w, h: hh }) + 40 : t === 'recipe' ? w * .5 : t === 'quote' ? (() => { const by = x.data.by ? BY : 0, v = upSay(x, w * .68 - 36 - by, hh - 66, true, true); return v ? v.lines.length * v.size * 1.5 + by + 84 : w * .6; })() : han(x.title) && weigh(x.title) <= 27 ? headline(x, w * .68, hh - 28, true).w + 2 : w * .6), sw = w - lw - gap;
  const list = []; let left = hh; for (const y of rest.slice(0, 14)) { const k = kindOf(y), pad = list.length ? 24 : 0; if (k === 'place' || k === 'recipe') continue; const need = Math.min(guess(y, sw), k === 'photo' ? Math.max(150, left - pad) : Infinity) + pad; if (need > left + 6) continue; list.push(y); left -= need; if (left < 70 || list.length > 3) break; }
  return list.length ? { w: lw, sw, side: list } : { w, side: [] };
}
/** 補白：短的那一欄底下用波浪線填滿，舊報紙都這樣排 */
export const filler = () => h('i.clips-fill', { key: 'fill', 'aria-hidden': 'true' });

/** 目錄裡的一行：種類、名字、點點點、日期 */
export function entry(app, raw, onclick, o = {}) {
  const x = neat(raw), k = kindOf(x), from = [k === 'link' ? hostOf(x.data.url) : x.data.by, who(app, x.author) + '剪的'].filter(Boolean);
  return h('button.clips-row', { key: x.id, class: unread(app, x) && 'new', onclick, 'aria-label': label(app, x) }, h('i.k', { 'aria-hidden': 'true' }, KINDS[k][1]), h('span.x', h('span.t', h('b', { 'data-no-hans': '' }, nameOf(x)), star(x), h('i.dots'), h('i.d', o.day ? String(new Date(x.made).getDate()) : short(x.made))), h('small', { 'data-no-hans': '' }, unread(app, x) ? New() : null, from.map((t) => h('span', t)), o.why && x.data.why ? h('span', x.data.why) : null)));
}
