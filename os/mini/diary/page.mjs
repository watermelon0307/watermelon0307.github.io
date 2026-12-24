// 一張內頁。讀、寫、存成圖片都用同一張紙，寬度固定 366 格再整張縮放：貼紙貼在哪裡，換一台裝置還是在那裡。
import { h, icon, pic, tone, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { marks } from '../store.mjs';
import { zh, called, say, join } from '../keep.mjs';
import { paperOf, faceOf, sticker, dateStamp, stamp, sky } from './look.mjs';
import { paras, swap, dayOf } from './data.mjs';

export const W = 366;
/** 印在紙上的那一行：＿月＿日 星期＿ 天氣＿，空格用寫的人的字填 */
export function form(day, face, skyKey, tail, edit) {
  const d = new Date(time.fromKey(day)), n = (t) => h('b', { class: 'f-' + faceOf(face) }, t);
  return h('header.dia-form', edit?.date || h('span.d', n(d.getMonth() + 1), '月', n(d.getDate()), '日', h('i', time.weekday(d))), edit?.sky || sky(skyKey), tail != null && h('span.who.so-clip', { 'data-no-hans': '' }, tail));
}
/** 紙：o.no 頁碼、o.class、o.stick 貼紙層 */
export const paper = (kind, o, ...kids) => h('article.dia-sheet', { key: o.key, class: ['p-' + paperOf(kind), o.class], 'aria-label': o.label, onclick: o.onclick }, kids, o.stick, o.no ? h('span.no', String(o.no)) : null);
export const sticks = (list) => (list?.length ? h('div.dia-stick', { key: 'stick', 'aria-hidden': 'true' }, list.map((s, i) => h('span', { key: i, style: { left: s.x + 'px', top: s.y + 'px', '--r': (s.r || 0) + 'deg' } }, sticker(s.k)))) : null);
/** 貼在紙上的照片。一張放大，兩張以上錯開。on＝貼在照片上的貼紙，跟著照片走：上面的字多一行，或換一台裝置，還是貼在同一個角落 */
export const prints = (list, one, on = null) => (list?.length ? h('div.dia-pics', { key: 'prints' }, h('div.dia-prints', { class: 'n' + Math.min(3, list.length) }, list.map((p, i) => h('span.ph', { key: p.id || i, style: { '--t': (p.t ?? [-1.6, 1.4, -.8, 1.8][i % 4]) + 'deg' } }, one(p, i)))), on) : null);

/** 寫好的一頁。o.tap(段落) 在旁邊寫字、o.pen(批註)、o.press() 蓋章、o.plain 只要紙（存圖片用） */
export function sheet(app, d, b, x, o = {}) {
  const ps = paras(x.body), notes = d.notes(b, x), me = app.me, face = faceOf(x.data.face), photos = x.data.photos || [], stuck = x.data.stick || [], onPic = (s) => !!s.p && photos.length > 0, seen = marks(x, 'seen').filter((m) => m.p !== x.author), day = swap(b) ? x.slot : x.data.day || time.dayKey(x.made);
  const at = (i) => notes.filter((n) => Math.min(n.at, ps.length - 1) === i).map((n) => h('p.dia-note', { key: n.id, class: tone(n.by), onclick: !o.plain && n.by === me && o.pen ? () => o.pen(n) : undefined, 'data-no-hans': '' }, n.text, h('small', called(app, n.by))));
  const canPress = !o.plain && o.press && x.author !== me && !seen.some((m) => m.p === me);
  return paper(b.data.paper, { key: x.id, no: o.no, class: [o.class, 'f-' + face], label: say`${called(app, x.author)}寫的，${time.fullDate(time.fromKey(day))}`, stick: sticks(stuck.filter((s) => !onPic(s))) },
    form(day, face, x.data.sky, called(app, x.author)),
    h('div.dia-text', { key: 'text', 'data-no-hans': '' }, ps.map((t, i) => [h('p', { key: 'p' + i, class: !t && 'gap', onclick: t && o.tap ? () => { if (!String(getSelection() || '')) o.tap(i, t); } : undefined }, t || '\u200b'), at(i)])),
    prints(photos, (p, i) => pic(o.urls ? o.urls.get(p.id) : () => blobURL(p.id), { key: p.id, ratio: (p.w || 4) / (p.h || 3), alt: '第 ' + (i + 1) + ' 張照片', onclick: o.plain ? undefined : () => app.stage.viewer(photos.map((q) => ({ src: () => blobURL(q.id) })), i) }), sticks(stuck.filter(onPic))),
    h('footer.dia-end', { key: 'end' }, dateStamp(x.author, app.room.nameOf(x.author), x.made), seen.map((m) => h('span.got', { key: m.p }, stamp(m.v, m.p, { fresh: o.fresh === m.p, name: called(app, m.p) }), h('small.so-clip', { 'data-no-hans': '' }, called(app, m.p)))),
      canPress && h('button.dia-press', { key: 'press', onclick: o.press }, icon('stamp'), '看完蓋章')),
    x.data.edited ? h('p.dia-fix', { key: 'fix' }, time.date(x.data.edited) + '改過') : null);
}

/** 扉頁：書名、一起寫的人、從哪天開始 */
export function titlePage(app, d, b, o = {}) {
  const xs = d.entries(b).filter((x) => !x.data.skip && !x.sealed), days = new Set(xs.map(dayOf));
  return paper('plain', { key: 'title', class: [o.class, 'fore'] }, h('div.t', h('h2', { 'data-no-hans': '' }, b.title || '交換日記'), h('p', { 'data-no-hans': '' }, join(d.crew(b).map((id) => app.room.nameOf(id)), 6))),
    h('dl', h('div', h('dt', '寫法'), h('dd', swap(b) ? '同一天各寫' : '輪流寫')), h('div', h('dt', '開始'), h('dd', time.fullDate(b.made))), xs.length ? h('div', h('dt', '寫了'), h('dd', zh(days.size, '天，') + zh(xs.length, '頁'))) : null));
}
