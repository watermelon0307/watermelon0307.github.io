// 一頁報紙怎麼排：報頭、直排的標題和內文、一週大事、一人一句、照片、數字、下週預告、啟事。
// 畫面上看的、架上縮小的頭版、存成圖片的大張都是這一支，只差寬度。
//   press(app, x, { w 紙寬, k 畫布要多細, proof 還在排, on: (區塊, 編號) => 點下去, front 只要頭版, wait: [] 收照片畫好的 promise })
// 內文先斷成一欄一欄的直排字（tall.mjs），再照標題、照片空出來的地方分段放，像真的報紙一段一段往左排。
import { h, time } from '../../social/kit.mjs';
import { lunar } from '../calendar/days.mjs';
import { cn } from './facts.mjs';
import { photoImg } from './photos.mjs';
import { artOf, artSize, drawArt } from './art.mjs';
import { seedOf } from './ink.mjs';
import { toks, unit, units, wrap, column, tall } from './tall.mjs';
import { joints } from './words.mjs';

// ---------- 一週 ----------
const two = (n) => String(n).padStart(2, '0'), DAY = 864e5, WD = '一二三四五六日';
/** 這一刻在哪一週（星期一開始）：{ slot:'2026-W52', from, to 毫秒, days:[七個日期鍵] } */
export function weekOf(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  const thu = new Date(d); thu.setDate(d.getDate() + 3); const y = thu.getFullYear(), one = new Date(y, 0, 4); one.setDate(4 - (one.getDay() + 6) % 7);
  const at = (n) => { const q = new Date(d); q.setDate(d.getDate() + n); return q; };
  return { slot: y + '-W' + two(1 + Math.round((d - one) / (7 * DAY))), from: d.getTime(), to: at(7).getTime(), days: Array.from({ length: 7 }, (_, i) => time.dayKey(at(i))) };
}
export function weekFrom(slot) { const m = /^(\d{4})-W(\d\d)$/.exec(slot || ''); if (!m) return weekOf(Date.now()); const d = new Date(+m[1], 0, 4); d.setDate(4 - (d.getDay() + 6) % 7 + (+m[2] - 1) * 7); return weekOf(d.getTime()); }
const md = (k) => k.split('-').map(Number);
/** 12 月 14 日到 20 日 */
export const spanOf = (wk, to = '到') => { const [y, m, d] = md(wk.days[0]), [y2, m2, d2] = md(wk.days[6]); return m + ' 月 ' + d + ' 日' + to + (y2 !== y || m2 !== m ? ' ' + m2 + ' 月' : '') + ' ' + d2 + ' 日'; };

// ---------- 資料 ----------
/** 套色：黑墨之外的那一個顏色 */
export const SPOTS = [['#A23B2A', '朱紅'], ['#2C4A63', '藏青'], ['#36594A', '松綠'], ['#8A5B22', '赭黃'], ['#6E3A55', '絳紫'], ['#2B2926', '墨黑']];   // lint-ok 內容美術
export const spotOf = (x) => SPOTS[x.data.ink ?? 0]?.[0] || SPOTS[0][0];
export const LETTERS = [['kai', '楷體'], ['song', '明體'], ['hei', '黑體']];
/** data 裡 'n:編號' 這一類的東西，照順序 */
export const parts = (x, pre) => Object.entries(x.data || {}).filter(([k, v]) => k.startsWith(pre) && v && typeof v === 'object' && !v.x).map(([k, v]) => ({ ...v, id: k.slice(pre.length) })).sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')) || (a.z || 0) - (b.z || 0) || (a.id < b.id ? -1 : 1));
export const sayOf = (x, pid) => { const v = x.data['say:' + pid]; return typeof v === 'string' ? v : ''; };
export const NOTICE = { thanks: '感謝啟事', sorry: '道歉啟事', cheer: '恭賀', lost: '尋物啟事', want: '徵求', say: '鄭重聲明' };
const SONG = '"Songti TC", "Noto Serif TC", "Hiragino Mincho ProN", PMingLiU, serif', FAMS = { song: SONG, hei: '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif', kai: '"LXGW WenKai TC", "Kaiti TC", BiauKai, "DFKai-SB", STKaiti, ' + SONG };
export const faceOf = (x) => FAMS[x.data.face] || FAMS.kai;

// ---------- 標題 ----------
/** 大標題：排成一到三行、放得下的最大字級。{ size, lines } */
export function headline(s, H, { max, min = 19, most = 3 }) {
  const t = toks(String(s || '').trim().replace(/\s+/g, ' ')), n = t.length; if (!n) return null; const U = t.map(unit), sum = (a, b) => U.slice(a, b).reduce((x, y) => x + y, 0);
  const J = joints(t), say = (a, b) => t.slice(a, b).join('').replace(/^[，、；\s]+|[，、；。\s]+$/g, '');
  const cut = (k) => { if (k === 1) return { u: sum(0, n), at: [] }; let best = null; const go = (from, left, at, c) => { if (left === 1) { const u = Math.max(...[0, ...at].map((a, i) => sum(a, at[i] ?? n))), v = u + c * .5; if (!best || v < best.v) best = { v, u, at }; return; } for (let i = from + 1; i <= n - left + 1; i++) go(i, left - 1, [...at, i], c + J[i]); }; go(0, k, [], 0); return best; };
  let got = null; for (let k = 1; k <= Math.min(most, n); k++) { const c = cut(k); if (!c) break; const size = Math.min(max * (k === 1 ? 1.2 : 1), H / (c.u + .02)); if (!got || size > got.size * 1.16) got = { size, at: c.at }; if (got.size >= max * .86) break; }
  const at = [0, ...got.at]; return { size: Math.max(min, Math.floor(got.size * 2) / 2), lines: at.map((a, i) => say(a, at[i + 1] ?? n)).filter(Boolean) };
}

// ---------- 照片印在紙上 ----------
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** 黑白是一格一格的網點，彩色壓低一點、染上紙色；放大看才看得出來是印的 */
export function printed(c, im, { tint, dot = 6, focus, paper = [239, 233, 219] } = {}) {
  const g = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.max(W / iw, H / ih), [fx, fy] = focus || [.5, .42];
  g.imageSmoothingQuality = 'high'; g.drawImage(im, Math.min(0, Math.max(W - iw * s, W / 2 - iw * s * fx)), Math.min(0, Math.max(H - ih * s, H / 2 - ih * s * fy)), iw * s, ih * s);
  const o = g.getImageData(0, 0, W, H), d = o.data, p = Math.max(3, Math.round(dot)), T = new Float32Array(p * p); for (let y = 0; y < p; y++) for (let x = 0; x < p; x++) T[y * p + x] = .5 + .5 * Math.cos(2 * Math.PI * x / p) * Math.cos(2 * Math.PI * y / p);
  if (tint) { for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, f = 1 - (T[(y % p) * p + x % p] - .5) * .09; for (let q = 0; q < 3; q++) d[i + q] = Math.min(255, (l + (d[i + q] - l) * .84) * .9 + 24) * paper[q] / 250 * f; } g.putImageData(o, 0, 0); return; }
  // 先把明暗拉開：最暗的 2% 當黑、最亮的 2% 當白，灰濛濛的照片印出來才有精神
  const bin = new Uint32Array(256), n = W * H; for (let i = 0; i < d.length; i += 16) bin[(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) | 0]++; let lo = 0, hi = 255; for (let a = 0; lo < 90 && (a += bin[lo]) < n / 4 * .02;) lo++; for (let a = 0; hi > 165 && (a += bin[hi]) < n / 4 * .02;) hi--;
  const [r, gg, b] = [38, 34, 30], k = 1 / Math.max(60, hi - lo);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const l = Math.max(0, Math.min(1, (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 - lo) * k)), v = 1 - Math.pow(l, .88), t = Math.max(0, Math.min(1, (v - T[(y % p) * p + x % p]) * 3.2 + .5)), a = v * .52 + t * .46;
    d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = a * 255;
  }
  g.putImageData(o, 0, 0);
}
const fine = (k) => Math.min(3, window.devicePixelRatio || 1) * k;
const plate = (p, w, hh, o, x) => { w = Math.round(w); hh = Math.round(hh); const K = fine(o.k || 1), tint = (p.m || x.data.tint || '') === 'c'; return h('canvas.wk-plate', { key: 'p' + p.b + w + 'x' + hh + tint + K, keep: true, role: 'img', 'aria-label': p.s || '照片', style: { width: w + 'px', height: hh + 'px' }, ref: (c) => { if (c.__on) return; c.__on = true; const job = photoImg(p.b).then((im) => { c.width = Math.round(w * K); c.height = Math.round(hh * K); printed(c, im, { tint, dot: 2.7 * K, focus: p.f }); c.classList.add('ok'); }, () => c.classList.add('ok', 'lost')); o.wait?.push(job); } }); };
/** 補白：段落排完空下來的地方，放一小株壓花的線條 */
const PLANTS = ['pl-fern', 'pl-wheat', 'pl-cosmos', 'pl-daisy', 'pl-foxtail', 'pl-lavender', 'pl-gum', 'pl-dandelion', 'pl-gyps'];
const cut = (seed, w, hh, o) => { const K = fine(o.k || 1), a = artOf(PLANTS[seed % PLANTS.length]), z = artSize(a), s = Math.min(w / z.w, hh / z.h); return h('canvas.wk-cut', { key: 'cut' + a.id + Math.round(w) + K, keep: true, 'aria-hidden': 'true', style: { width: w + 'px', height: hh + 'px' }, ref: (c) => { if (c.__on) return; c.__on = true; c.width = Math.round(w * K); c.height = Math.round(hh * K); const g = c.getContext('2d'); g.translate((c.width - z.w * s * K) / 2, (c.height - z.h * s * K) / 2); g.scale(s * K, s * K); drawArt(g, a, { w: z.w, k: s * K, q: 3 + seed % 7 }); const im = g.getImageData(0, 0, c.width, c.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const l = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255; d[i] = 38; d[i + 1] = 34; d[i + 2] = 30; d[i + 3] *= Math.min(1, 1.25 - l); } g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(im, 0, 0); } }); };

/** 花邊：一格一格印上去的邊框，顏色跟著套色 */
export function lace(color, kind = 0) {
  const c = encodeURIComponent(color), g = (s) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36' fill='${c}' stroke='${c}'%3E${s}%3C/svg%3E")`, turn = (s) => [0, 90, 180, 270].map((a) => `%3Cg transform='rotate(${a} 18 18)'%3E${s}%3C/g%3E`).join('');
  return [
    g(turn("%3Cpath stroke='none' d='M6 1.6 10.4 6 6 10.4 1.6 6z'/%3E%3Cpath stroke='none' d='M18 3.2 20.8 6 18 8.8 15.2 6z'/%3E%3Cpath fill='none' stroke-width='.9' d='M12 6h1.4M22.6 6H24M12 1h12M12 11h12'/%3E")),
    g(turn("%3Cpath fill='none' stroke-width='1.1' d='M12 9.4c2 0 3-6.8 6-6.8s4 6.8 6 6.8'/%3E%3Ccircle stroke='none' cx='18' cy='8.6' r='1.3'/%3E%3Cpath fill='none' stroke-width='1.1' d='M1.2 12V1.2H12M4.6 12V4.6H12'/%3E%3Ccircle stroke='none' cx='8.6' cy='8.6' r='1.4'/%3E")),
    g(turn("%3Cpath stroke='none' d='M12 6c1.6-2.7 4.2-2.7 6 0-1.8 2.700-4.400 2.700-6 0zM18 6c1.600-2.700 4.200-2.700 6 0-1.800 2.700-4.400 2.700-6 0z'/%3E%3Ccircle stroke='none' cx='6' cy='6' r='2.600'/%3E%3Cpath fill='none' stroke-width='.8' d='M12 1.300h12M1.300 12V1.300H12'/%3E"))
  ][kind % 3];
}

/** 紙：細細的雜點和幾根纖維，畫一次大家共用 */
function grain() {
  if (document.getElementById('wk-grain')) return; const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'), o = g.createImageData(200, 200), r = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < 40000; i++) { const v = r(i + 1); o.data[i * 4] = 70; o.data[i * 4 + 1] = 58; o.data[i * 4 + 2] = 42; o.data[i * 4 + 3] = v > .5 ? (v - .5) * 26 : 0; } g.putImageData(o, 0, 0); g.lineWidth = .6; for (let i = 0; i < 46; i++) { const x = r(i * 3 + 7) * 200, y = r(i * 5 + 3) * 200, a = r(i * 7) * 6.28; g.strokeStyle = 'rgba(80,66,48,' + (.05 + r(i * 11) * .09) + ')'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5, x + Math.cos(a + .6) * 10, y + Math.sin(a + .6) * 10); g.stroke(); }
  const s = document.createElement('style'); s.id = 'wk-grain'; s.textContent = '.wk-page{background-image:url(' + c.toDataURL() + ');background-size:200px 200px}'; document.head.append(s);
}

// ---------- 整頁 ----------
export function press(app, x, o) {
  grain();
  const { w, on = null, proof = false, front = false } = o, d = x.data, big = w >= 480, spot = spotOf(x), wk = weekFrom(x.slot), seed = seedOf(x.slot + x.id);
  const M = big ? Math.round(w * .04) : 14, L = Math.max(13, Math.round((w - M * 2) / 21)), P = Math.floor((w - M * 2) / L * 64) / 64, C = L * P, F = 14, G = 17, hit = (key, label, dull, id, seeing) => on && (proof || seeing) && h('button.wk-hit', { key: 'hit', onclick: () => on(key, id), 'aria-label': proof ? label : seeing, tabindex: dull ? -1 : undefined, 'aria-hidden': dull ? 'true' : undefined });
  const none = !x.body.trim(), body = none ? (proof ? '這裡寫這一週的頭條。發生了什麼、當時在想什麼，兩三句也可以。' : '') : x.body, paras = body.trim(), set = (N) => wrap(paras, N, { indent: 2 });
  const pic = d.pic?.b ? d.pic : null, flat = pic && !big && pic.w >= pic.h * .98, mL = big ? 4 : 3, title = x.title.trim() || (proof ? '頭條標題' : '');
  // 一段幾個字高：試四種，挑最後一段最滿的
  let plan = null;
  for (const N of [10, 11, 9, 12]) {
    const T = N * F + 2, H = T * 2 + G, hd = title && headline(title, H, { max: big ? 62 : 46 }), sub = d.sub ? headline(d.sub, H - 22, { max: big ? 19 : 17, min: 13, most: 2 }) : null, hw = (hd ? hd.lines.length * hd.size * 1.16 + 6 : 0) + (sub ? sub.lines.length * sub.size * 1.4 + 12 : 0), hL = Math.ceil((hw + 4) / P), R = L - mL - hL, cap = pic && !flat ? 30 : 0;
    const all = set(N), n = all.length; let pL = 0, r = Math.min(R, Math.ceil(n / 2));
    if (pic && !flat) { const natural = Math.round((H - cap) * pic.w / pic.h / P), room = R - (R - natural >= 4 && n ? Math.min(r, R - natural) : 0); pL = Math.min(R, Math.max(natural, room)); if (pL > natural * 1.35) pL = Math.max(natural, R - r); r = Math.min(r, R - pL); }
    const rest = Math.max(0, n - r * 2), tiers = Math.ceil(rest / L), gap = tiers ? tiers * L - rest : 0, bad = gap / L + Math.abs(N - 10) * .05 + (R < 0 ? 9 : 0) + (tiers === 1 && rest < 5 ? 1 : 0); if (!plan || bad < plan.bad - .001) plan = { N, T, H, all, hd, sub, hL, hw, R, n, pL, r, rest, tiers, gap, bad, cap };
  }
  const { N, T, H, all, hd, sub, hL, R, pL, r, tiers, gap } = plan, spare = R - pL - r, win = (n, skip, i) => h('div.wk-win', { key: 'w' + skip, class: none && 'ghost', style: { width: n * P + 'px', height: T + 'px' } }, i ? null : h('p.so-sr', { key: 'all', 'data-no-hans': '' }, body), all.slice(skip, skip + n).map((c, j) => column(c, { key: j, f: F, p: P, n: N, just: true, fam: FAMS.song })), hit('lead', '改頭條', !!i));
  const name = (d.name || '我們的週報').trim(), nu = units(name), mw = mL * P - (big ? 14 : 8), mh = H * .7, cols = nu > 7 ? 2 : 1, high = Math.max(1, Math.ceil(nu / cols + (cols > 1 ? .01 : -.001))), ns = Math.min(mw * (cols > 1 ? .4 : .76), mh / high), l0 = lunar(wk.days[0]), l6 = lunar(wk.days[6]);
  const credit = (p) => (p.by && app.room.people.length > 1 && !app.room.person(p.by).gone ? '（' + app.room.nameOf(p.by) + '攝）' : ''), shot = (p, pw, ph, key, label, c = '') => h('figure.wk-fig', { key, class: c, style: { width: Math.round(pw) + 'px' } }, plate(p, pw, ph, o, x), (p.s || credit(p)) && h('figcaption', { 'data-no-hans': '' }, h('span', p.s || ''), h('em', credit(p))), hit(key === 'pic' ? 'pic' : 'photos', label, false, key, '看大一點'));
  const band = h('div.wk-band', { key: 'band', style: { height: H + 'px' } },
    h('div.wk-mast', { key: 'mast', style: { width: mw + 'px', background: spot } }, tall(name, { tag: 'b', key: 'n', n: high, f: ns, p: ns * 1.14, gap: Math.max(0, Math.min(.06, mh / ns / high - 1)), fam: faceOf(x), 'data-no-hans': '', style: { height: mh + 'px', fontFamily: faceOf(x) } }), h('span.wk-no', { key: 'no' }, column(d.no ? '第' + cn(d.no) + '期' : '校樣', { f: 12, p: 16, gap: .1, fam: FAMS.hei })), hit('mast', '改報頭')),
    h('div.wk-lead', { key: 'lead', style: { width: hL * P + 'px' } }, hd && h('h2.wk-hl', { class: !x.title && 'ghost', 'data-no-hans': '', }, h('span.so-sr', title), hd.lines.map((s, i) => column(s, { key: i, f: hd.size, p: hd.size * 1.16, fam: FAMS.song, class: i && i === hd.lines.length - 1 && 'low' }))), sub && h('p.wk-sub', { 'data-no-hans': '' }, h('span.so-sr', d.sub), sub.lines.map((s, i) => column(s, { key: i, f: sub.size, p: sub.size * 1.4, fam: FAMS.kai }))), hit('lead', '改標題')),
    r > 0 && h('div.wk-two', { key: 'two', style: { width: r * P + 'px' } }, win(r, 0, 0), h('i.wk-line', { key: 'l' }), win(r, r, 1)),
    spare >= 3 && !pL ? h('div.wk-fill', { key: 'fill', style: { width: spare * P + 'px' } }, cut(seed, Math.min(spare * P * .8, 96), H * .62, o)) : null,
    pL > 0 && shot(pic, pL * P - (r || hL ? (big ? 12 : 9) : 0), H - plan.cap, 'pic', '換頭條的照片', 'lead'));
  const rows = []; let at = r * 2; for (let i = 0; i < tiers; i++) { const last = i === tiers - 1, n = last ? L - gap : L; rows.push(h('div.wk-tier', { key: 't' + i, class: (i || r || !flat) && 'cut', style: { height: T + 'px', marginTop: (i || r || !flat ? G : 14) + 'px' } }, win(n, at, r ? 1 : i), last && gap >= 3 ? h('div.wk-fill', { key: 'fill', style: { width: gap * P + 'px' } }, cut(seed + 3, Math.min(gap * P * .72, 104), T * .86, o)) : null)); at += n; }
  const top = [
    h('header.wk-top', { key: 'top' }, h('span', md(wk.days[0])[0] + ' 年 ' + spanOf(wk, '至')), l0 && l6 && h('span', '農曆' + l0.full + '至' + (l6.name === l0.name ? l6.text : l6.full))),
    band, flat && h('div.wk-wide', { key: 'wide', style: { marginTop: G - 3 + 'px' } }, shot(pic, C, C * Math.min(.72, pic.h / pic.w), 'pic', '換頭條的照片', 'lead')), ...rows
  ];
  const sheet = (...kids) => h('article.wk-page', { key: 'page' + x.id + w, class: [big && 'big', proof && 'proof', front && 'front'], lang: 'zh-Hant-TW', style: { '--np-song': FAMS.song, '--np-hei': FAMS.hei, '--np-kai': FAMS.kai, width: w + 'px', padding: (big ? 22 : 12) + 'px ' + (w - C) / 2 + 'px ' + (front ? 0 : big ? 24 : 16) + 'px', '--spot': spot } }, kids);
  if (front) return sheet(...top);

  // ---------- 內頁的東西 ----------
  const news = parts(x, 'n:'), next = parts(x, 'x:'), ads = parts(x, 'ad:'), nums = parts(x, 'u:').filter((u) => !u.off), pics = parts(x, 'p:'), half = big ? (C - 24) / 2 : C, blocks = [], put = (key, node) => node && blocks.push(h('section.wk-b', { key }, node));
  const list = [...new Set([...app.room.people.map((p) => p.id), ...Object.keys(d).filter((k) => k.startsWith('say:')).map((k) => k.slice(4))])], said = list.filter((p) => sayOf(x, p)), quiet = proof ? list.filter((p) => !sayOf(x, p) && app.room.people.some((q) => q.id === p)).sort((p) => (p === app.me ? -1 : 1)).slice(0, 6) : [];

  const weekly = () => {
    const f = 13, p = 19, by = wk.days.map((k) => news.filter((e) => e.d === k)), need = (days, n) => days.reduce((s, i) => s + Math.max(28, by[i].reduce((m, e) => m + wrap(e.s, n).length * p + 3, 0) + 9), 0), all = [0, 1, 2, 3, 4, 5, 6], inner = C - 30; let n = 7; const fit = (days) => { n = 7; while (n < 17 && need(days, n) > inner) n++; return need(days, n) <= inner; };
    const strip = (days, key, tag) => { const T = Math.max(n, 7); return h('div.wk-week', { key }, tag ? h('h3.wk-tag', h('span.so-sr', '這週一起做的'), column('這週一起做的', { f: 13.5, p: 24, gap: .14, fam: FAMS.hei })) : h('span.wk-tag.go'), days.map((i) => h('div.day', { key: i, class: i > 4 && 'off', style: { flexGrow: Math.max(1, by[i].length * 2) } }, h('b', h('span', WD[i]), h('small', String(md(wk.days[i])[2]))), h('div.txt', { style: { height: T * f + 2 + 'px' } }, by[i].map((e) => tall(e.s, { key: e.id, n: T, f, p, fam: FAMS.song, 'data-no-hans': '' })))))); };
    let body = fit(all) ? [strip(all, 'a', true)] : null; if (!body) { const a = [0, 1, 2, 3], b = [4, 5, 6]; fit(a); const one = strip(a, 'a', true); fit(b); body = [one, strip(b, 'b', false)]; } return [...body, hit('news', '改這週一起做的', false, null, news.some((e) => e.i) && '看這一週的事')];
  };
  const quotes = (W) => {
    const f = big ? 17 : 16.5, p = 27, all = [...said.map((id) => ({ id, s: sayOf(x, id) })), ...quiet.map((id) => ({ id, s: id === app.me ? '寫一句' : '還沒寫', no: true }))], inner = W - 24 - 40, len = (q, n) => (wrap(q.s, n).length + 1) * p + 14; let n = 7; while (n < 13 && all.reduce((s, q) => s + len(q, n), 0) > inner) n++;
    const lines = [[]]; let used = 0; for (const q of all) { const v = len(q, n); if (used + v > inner && lines.at(-1).length) { lines.push([]); used = 0; } lines.at(-1).push(q); used += v; }
    return h('div.wk-say', { style: { borderImageSource: lace(spot, seed) } }, lines.map((l, i) => h('div.ln', { key: i }, i ? null : h('h3', h('span.so-sr', '一人一句'), column('一人一句', { f: 20, p: 26, gap: .22, fam: FAMS.kai })), l.map((q) => { const by = app.room.nameOf(q.id), e = [tall(q.s, { key: 's', n, f, p, fam: FAMS.kai, 'data-no-hans': '' }), h('small', { key: 'n', 'data-no-hans': '' }, h('span.so-sr', by), column(by, { f: 12, p, gap: .06, fam: FAMS.hei }))], st = { height: n * f + 3 + 'px' }; return h('div.one', { key: q.id, class: q.no && 'no', style: st }, e, q.id === app.me && hit('say', q.no ? '寫我的一句' : '改我的一句')); }))));
  };
  const album = (W) => {
    const g = 8, want = big ? 176 : 142, out = []; if (pics.length === 1 && pics[0].w < pics[0].h) { const p = pics[0], pw = W * .56; return [h('div.wk-solo', { key: 's' }, h('div', { style: { width: pw + 'px' } }, plate(p, pw, pw * Math.min(1.34, p.h / p.w), o, x)), tall((p.s || '') + credit(p), { n: 14, f: 13, p: 21, fam: FAMS.hei, 'data-no-hans': '' })), hit('photos', '改照片', false, p.id, '看大一點')]; }
    let l = []; const a = (p) => Math.max(.68, Math.min(1.7, p.w / p.h || 1)), flush = () => { if (!l.length) return; const sum = l.reduce((s, p) => s + a(p), 0), room = W - g * (l.length - 1), hh = Math.min(room / sum, want * 1.42); out.push(h('div.wk-row', { key: l[0].id, style: { gap: g + 'px' } }, l.map((p) => shot(p, room * a(p) / sum, hh, p.id, '改照片')))); l = []; };
    pics.forEach((p, i) => { l.push(p); const sum = l.reduce((s, q) => s + a(q), 0), left = pics.length - i - 1; if ((W - g * (l.length - 1)) / sum <= want && left !== 1) flush(); }); flush(); return out;
  };
  const figures = (W) => {
    const bar = Array.isArray(d.bar) && d.bar.some(Boolean) ? d.bar : null, most = bar && Math.max(...bar), per = Math.floor((W - (bar ? 104 : 0)) / 62), n = Math.min(nums.length, Math.max(3, per) * (nums.length > per + 1 ? 2 : 1)), at = Math.ceil(n / Math.ceil(n / Math.max(1, per)));
    return [h('h3.wk-cap', { key: 'h' }, '本週數字'), h('div.wk-num', { key: 'n' }, h('dl', { style: { gridTemplateColumns: 'repeat(' + Math.max(1, at) + ', 1fr)' } }, nums.slice(0, n).map((u) => h('div', { key: u.id, 'data-no-hans': '' }, h('dt', u.l), h('dd', { class: String(u.v).length > 4 && 'long' }, String(u.v), h('small', u.u || ''))))),
      bar && h('div.wk-bars', { role: 'img', 'aria-label': '每天的訊息：' + bar.map((v, i) => '星期' + WD[i] + ' ' + v).join('，') }, bar.map((v, i) => h('i', { key: i, class: v === most && 'top' }, h('em', { style: { height: Math.max(v ? 3 : 1, v / most * 46) + 'px' } }), h('small', WD[i]))))), hit('nums', '改本週數字')];
  };
  const ahead = () => [h('h3.wk-cap', { key: 'h' }, '下週預告'), h('ul.wk-next', { key: 'l' }, next.map((e) => { const [, m, dd] = md(e.d || '0-0-0'), i = e.d ? (new Date(time.fromKey(e.d)).getDay() + 6) % 7 : 0; return h('li', { key: e.id }, h('b', m + '.' + dd), h('span', WD[i]), h('p', { 'data-no-hans': '' }, e.s), e.t && h('small', e.t)); })), hit('next', '改下週預告')];
  const notices = (W) => { const n = 9, len = (a) => 34 + wrap(a.s, n).length * 21 + 22; return [h('div.wk-ads', { key: 'l', style: { width: W + 'px' } }, ads.map((a) => h('div.wk-ad', { key: a.id, style: { flexBasis: Math.min(W, len(a)) + 'px' } }, h('h3', h('span.so-sr', NOTICE[a.k] || '啟事'), column(NOTICE[a.k] || '啟事', { f: 18, p: 22, gap: .18, fam: FAMS.song })), tall(a.s, { n, f: 14, p: 21, fam: FAMS.song, 'data-no-hans': '' }), h('small', { 'data-no-hans': '' }, column(app.room.person(a.by).gone ? '' : app.room.nameOf(a.by) + (a.k === 'want' || a.k === 'lost' || a.k === 'cheer' ? '' : '敬上'), { f: 12.5, p: 16, gap: .06, fam: FAMS.kai }))))), hit('ads', '改啟事')]; };

  if (news.length) put('week', weekly());
  const says = said.length || quiet.length;
  if (big && pics.length && says) blocks.push(h('section.wk-pair', { key: 'pair' }, h('div', { key: 'p', style: { width: half + 'px' } }, album(half)), h('div', { key: 's', style: { width: half + 'px' } }, quotes(half)))); else { if (says) put('say', quotes(C)); if (pics.length) put('pics', album(C)); }
  if (nums.length) put('nums', figures(C));
  if (big && next.length && ads.length) blocks.push(h('section.wk-pair', { key: 'pair2' }, h('div', { key: 'n', style: { width: half + 'px' } }, ahead()), h('div', { key: 'a', style: { width: half + 'px' } }, notices(half)))); else { if (next.length) put('next', ahead()); if (ads.length) put('ads', notices(C)); }
  const names = app.room.people.map((p) => app.room.nameOf(p.id)), foot = h('footer.wk-foot', { key: 'foot' }, h('span', { 'data-no-hans': '' }, '發行　' + (names.length > 4 ? names.slice(0, 3).join('、') + '等 ' + names.length + ' 人' : names.join('、'))), h('span', '印 ' + names.length + ' 份'));
  return sheet(...top, ...blocks, foot);
}
