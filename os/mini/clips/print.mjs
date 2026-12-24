// 做成圖片：一句話放上稿紙、報紙、色紙、夜裡的紙、書頁，存下來或發到聊天。字的大小照長短自己挑，直的方的都可以。
import { h, svg, btn, chips, segmented, time } from '../../social/kit.mjs';
import { save } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { frozen } from '../album/shot.mjs';
import { postOne } from '../album/out.mjs';
import { dice, fold, inked, weigh } from '../wish/art.mjs';
import { kindOf, neat, hostOf } from './read.mjs';
import { han, nameOf, toneOf, upright, verse } from './cards.mjs';

const W = 360, END = /[，。、；：？！）」』…]/, clean = (t) => String(t || '').replace(/[ \t]+/g, ' ').replace(/\s*\n+\s*/g, '\n').trim();
/** 直排的一句話，照標點斷行；出處直著寫，太長就只留前面 */
const body = (q, w, hh, sizes, lead = 1.62) => { const t = verse(clean(q.text), w, hh, sizes, lead); return upright(t.lines, t.size, 'body', t.size * lead); };
const credit = (t, n = 18, size = 13) => (t ? upright([fold(t.replace(/\s+/g, han(t) ? '' : ' '), n, 1)[0]], size, 'by') : null);

// ---------- 夜裡的月亮 ----------
const MOONS = [[.034, '新月'], [.216, '眉月'], [.284, '上弦月'], [.466, '盈凸月'], [.534, '滿月'], [.716, '虧凸月'], [.784, '下弦月'], [.966, '殘月'], [1, '新月']];
/** 那一天的月相：0 新月、.25 上弦、.5 滿月、.75 下弦。從 2000 年 1 月 6 日的新月一輪一輪數過來，差不到一天 */
export const moonAt = (ms) => { const p = ((ms - 947182440000) / 864e5 / 29.530588853) % 1, at = p < 0 ? p + 1 : p; return { at, name: MOONS.find(([k]) => at <= k)[1] }; };
/** 亮的那一塊：外圈半個圓，加上一條明暗交界的弧。上半個月亮在右邊，下半個月亮在左邊 */
const moon = ({ at }) => { const r = 23, c = Math.cos(at * 2 * Math.PI), up = at < .5, thin = c > 0; return svg('svg.moon', { viewBox: '-26 -26 52 52' }, svg('circle', { class: 'dark', r }), svg('path', { class: 'lit', d: `M0 -${r}A${r} ${r} 0 0 ${up ? 1 : 0} 0 ${r}A${(r * Math.abs(c)).toFixed(2)} ${r} 0 0 ${up === thin ? 0 : 1} 0 -${r}Z` })); };

// ---------- 五種紙 ----------
/** 稿紙：一格一個字（英文、數字一格兩個），段落空兩格，行和行之間留一條細的。標點不放在一行的第一格，跟著前一個字 */
function draft(q, H) {
  const gw = W - 44, gh = H - 74, text = clean(q.text).split('\n'); let c = 0, rows = 0, n = 0, cols = [];
  for (c of [38, 34, 30, 27, 24, 21, 18.5, 16.5]) {
    rows = Math.floor(gh / c); n = Math.floor(gw / (c * 1.3)); cols = [];
    for (const p of text) { let col = [null, null]; for (const g of p.match(/[\x21-\x7e\u00c0-\u024f]{1,2}|\s|[\s\S]/gu) || []) { if (col.length >= rows) { if (END.test(g)) { col[rows - 1] = [col[rows - 1], g].flat(); continue; } cols.push(col); col = []; } col.push(g); } cols.push(col); }
    if (cols.length + (q.by ? 1 : 0) <= n) break;
  }
  const room = n - (q.by ? 1 : 0); if (cols.length > room) { cols = cols.slice(0, room); cols.at(-1)[rows - 1] = '…'; } while (cols.length < room) cols.push([]);
  if (q.by) { const b = [...('／' + q.by).replace(/\s+/g, '')].slice(0, rows - 1); cols.push([...Array(Math.max(0, rows - b.length - 1)).fill(null), ...b]); }
  return h('div.pr.draft', { style: { height: H + 'px', '--c': c + 'px' } }, h('div.sheet', { style: { height: rows * c + 1 + 'px' } }, cols.map((col, i) => h('div.col', { key: i }, col.map((g, k) => (g ? h('span', { key: k, style: { top: k * c + 'px' } }, Array.isArray(g) ? [g[0], h('i', g.slice(1).join(''))] : g) : null))))), h('small.no', h('span', q.at), h('span', rows + '×' + n + '＝' + rows * n)));
}
/** 報紙：右上角是報頭，字從報頭左邊開始排，最左邊是誰說的 */
function news(q, H) {
  return h('div.pr.news', { style: { height: H + 'px' } }, h('div.top', h('span', q.at), h('span', q.week)), h('div.mid', h('div.nm', upright(['今日一句'], 23)), h('div.tx', body(q, W - (q.by ? 146 : 122), H - 140, [44, 38, 33, 29, 25, 22, 19, 16.5, 14.5], 1.56)), q.by ? credit('／' + q.by, 20) : null), h('div.bot', h('span', '第一版'), h('span', q.who + '剪')));
}
function tint(q, H) {
  return h('div.pr.tint', { class: q.tone, style: { height: H + 'px' } }, h('i.q', '「'), body(q, W - 116, H - 124, [44, 38, 33, 28, 24, 21, 18, 16, 14.5]), h('i.q.z', '」'), q.by ? credit('／' + q.by, 16) : null);
}
function night(q, H) {
  const m = moonAt(q.made); return h('div.pr.night', { style: { height: H + 'px' } }, h('div.sky', moon(m), h('div', credit('那天是' + m.name, 12, 12), credit(q.by, 16))), body(q, W - 156, H - 92, [38, 33, 29, 25, 22, 19, 16.5, 14.5], 1.72));
}
/** 書頁：那一句底下有人用鉛筆畫了線 */
function page(q, H) {
  const text = clean(q.text), n = weigh(text), size = n < 24 ? 26 : n < 60 ? 22 : n < 120 ? 18.5 : n < 220 ? 15.5 : 13.5, max = Math.floor((H - 140) / (size * 2));
  return h('div.pr.page', { style: { height: H + 'px' } }, h('small.run', q.by || q.at), h('div.tx', { class: !han(text) && 'lat', style: { fontSize: size + 'px', WebkitLineClamp: String(max) } }, text.split('\n').map((p, i) => h('p', { key: i }, h('span', p)))), h('small.pg', String(12 + Math.floor(dice(q.id, 5) * 260))));
}
const PAPERS = [['draft', '稿紙', draft], ['news', '報紙', news], ['tint', '色紙', tint], ['night', '夜裡', night], ['page', '書頁', page]];

/** x：剪報的一則。句子用內文，連結用標題，文字用內文（沒有就用標題） */
export function print(app, raw) {
  const x = neat(raw), t = kindOf(x), q = { id: x.id, text: t === 'link' ? nameOf(x) : x.body || x.title, by: x.data.by || (t === 'link' ? hostOf(x.data.url) : ''), at: inked(time.dayKey(x.made)), week: time.weekday(x.made), made: x.made, who: app.room.nameOf(x.author), tone: toneOf(x) }; let kind = weigh(q.text) > 150 || !han(q.text) ? 'page' : 'draft', tallOne = true;   // 長的、英文的，直排不好讀
  return app.page((v) => {
    v.title('做成圖片'); v.el.classList.add('clips-view', 'clips-print'); const node = () => v.inner.querySelector('.pr'), shoot = async () => { await document.fonts?.ready; return snap(node(), { scale: 3 }); };
    v.foot(btn('存下來', app.run(async () => save(await shoot(), (fold(q.text, 12, 1)[0] || '一句話').replace(/[\\/:*?"<>|…]/g, '') + '.png', 'image/png')), { icon: 'download', kind: frozen(app) ? 'main' : '' }), frozen(app) ? null : btn('發到聊天', app.run(async () => { const b = await shoot(); await postOne(app, new File([b], 'clip.png', { type: 'image/png' })); app.toast('發到聊天了'); }), { kind: 'main', icon: 'send' }));
    v.draw(() => { const H = tallOne ? 480 : 360, k = Math.min(1, ((v.body.clientWidth || 390) - 24) / W); return [h('div.stage', { key: 'st', role: 'img', 'aria-label': q.text + (q.by ? '，' + q.by : ''), 'data-no-hans': '' }, h('div.fit', { style: { width: W + 'px', height: H * k + 'px', transform: k < 1 ? 'scale(' + k + ')' : null } }, PAPERS.find(([p]) => p === kind)[2](q, H))), h('div.pick', { key: 'pk' }, chips(PAPERS.map(([k, n]) => [k, n]), kind, (k) => { kind = k; v.redraw(); }, { label: '用哪一種紙' }), segmented([[true, '直的'], [false, '方的']], tallOne, (k) => { tallOne = k; v.redraw(); }, { label: '形狀' }))]; });
  });
}
