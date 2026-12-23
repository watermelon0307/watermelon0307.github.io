// 照片：一天一條底片。片邊印著第幾張、幾點拍的；照片照拍攝時間自己找到那一天、那一站。
import { h, svg, icon, btn, pic, time } from '../../social/kit.mjs';
import { blobURL, putBlob, dropBlob, pick, shrink, save } from '../../social/media.mjs';
import { myMark, marks } from '../store.mjs';
import { dayCount, dayMs, todayOf, onDay, dayOf, photosOf, mins, dated, call } from './common.mjs';
import { colors } from './art.mjs';

// ---------- 拍攝時間 ----------
/** 相機寫在照片裡的時間（當地牆上的鐘）→ '2026-06-12T14:20'；讀不到回 '' */
export async function shotAt(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer()); if (v.getUint16(0) !== 0xffd8) return '';
    for (let p = 2; p + 12 < v.byteLength;) { const m = v.getUint16(p); if ((m & 0xff00) !== 0xff00 || m === 0xffda) return ''; if (m === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return stamp(v, p + 10); p += 2 + v.getUint16(p + 2); }
  } catch { /* 沒有拍攝資料，或只有半份 */ } return '';
}
function stamp(v, o) {
  const le = v.getUint16(o) === 0x4949, n2 = (i) => v.getUint16(o + i, le), n4 = (i) => v.getUint32(o + i, le), find = (ifd, tag) => { for (let i = 0, n = n2(ifd); i < n; i++) { const e = ifd + 2 + i * 12; if (n2(e) === tag) return e; } return 0; };
  const root = n4(4), sub = find(root, 0x8769), e = (sub && find(n4(sub + 8), 0x9003)) || find(root, 0x0132); if (!e) return ''; let s = ''; for (let i = 0, at = n4(e + 8); i < 19; i++) s += String.fromCharCode(v.getUint8(o + at + i));
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(s); return m && +m[1] > 1990 && +m[2] && +m[3] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : '';
}
/** 這張是哪一天、哪一站拍的 */
export function whereOf(s, t, at, now) {
  let d = null; if (at && dated(t)) { const k = time.dayGap(time.fromKey(at.slice(0, 10)), dayMs(t, 1)) + 1; if (k >= 1 && k <= dayCount(t)) d = k; } else if (!at) d = todayOf(t, now) || null;
  if (!d) return { d: null, stop: null }; const m = at ? mins(at.slice(11)) : null; let stop = null; if (m != null) for (const x of onDay(s, t, d)) { const a = mins(x.data.at); if (a != null && a <= m + 10) stop = x.id; } return { d, stop };
}

/** 挑照片放進來。給了 stop 就放在那一站，給了 d 就放在那一天，都沒給就照拍攝時間 */
export async function addPhotos(ctx, { stop, d } = {}) {
  const { app, s } = ctx, t = ctx.trip, files = (await pick({ multi: true })).slice(0, 30); if (!files.length || !t) return []; const out = []; let bad = 0;
  for (const [i, f] of files.entries()) {
    if (files.length > 1) app.toast('正在放第 ' + (i + 1) + ' 張，共 ' + files.length + ' 張', { ms: 20000 });
    try {
      const at = await shotAt(f), g = whereOf(s, t, at, s.now()), small = await shrink(f, { side: 1440, bytes: 430000 }), blob = await putBlob(app.room.id, small.data, f.name || '照片');
      out.push(await s.add('photo', { parent: t.id, pos: s.after(photosOf(s, t)), data: { blob, w: small.w, h: small.h, at: at || null, d: d ?? g.d, stop: stop ?? (d && d !== g.d ? null : g.stop) } }));
    } catch (e) { if (e?.code) { app.stage.fail(e); return out; } bad++; }
  }
  app.toast(bad ? '放好 ' + out.length + ' 張，有 ' + bad + ' 張讀不出來' : out.length === 1 ? '放好了' : '放好 ' + out.length + ' 張'); return out;
}

export const byShot = (a, b) => (a.data.at || '~').localeCompare(b.data.at || '~') || a.pos - b.pos;
// ---------- 分頁 ----------
export function photoTab(ctx, t) {
  const { app, s, v } = ctx, all = photosOf(s, t), n = dayCount(t);
  v.foot(btn('放照片', app.run(() => addPhotos(ctx)), { kind: 'main', icon: 'image-plus' }));
  if (!all.length) return h('div.trip-nofilm', { key: 'none' }, strip(ctx, t, [], { blank: 4 }), h('h2', '底片還是空的'), h('p', '放進來的照片會照拍攝時間，自己排到那一天、那一站。'));
  const loose = all.filter((p) => !(p.data.d > 0 && p.data.d <= n)).sort(byShot); let no = 0;
  return [Array.from({ length: n }, (_, i) => i + 1).map((d) => {
    const list = all.filter((p) => p.data.d === d).sort(byShot); if (!list.length) return null; const at = dayMs(t, d), page = dayOf(s, t, d), from = no; no += list.length;
    return h('section.trip-roll', { key: 'r' + d }, h('header', h('span.no', at ? new Date(at).getDate() : d), h('h3.so-clip', page?.title || (at ? time.weekday(at) : '第 ' + d + ' 天')), h('small', list.length + ' 張')), strip(ctx, t, list, { d, from }));
  }), loose.length ? h('section.trip-roll', { key: 'loose' }, h('header', h('h3', '還沒分天'), h('small', '打開一張，選它是哪一天')), strip(ctx, t, loose, { from: no })) : null];
}
/** 一條底片。照片高度一樣、寬度照原本的比例 */
function strip(ctx, t, list, { d = null, from = 0, blank = 0 } = {}) {
  const c = colors(t.data.hue), ids = list.map((p) => p.id), H = 176;
  return h('div.trip-film', { style: { '--trip-film': c.near } }, h('div.run', holes('top'), h('div.fr', list.map((p, i) => { const r = Math.max(.6, Math.min(1.9, (p.data.w || 3) / (p.data.h || 2))), like = marks(p, 'like').length; return h('div.f', { key: p.id, style: { width: Math.round(H * r) + 'px' } }, pic(() => blobURL(p.data.blob), { key: p.data.blob, onclick: () => viewPhoto(ctx, p.id, ids), alt: p.title || ctx.s.get(p.data.stop)?.title || '照片' }), h('p.no', h('b', String(from + i + 1)), p.data.at && h('span', p.data.at.slice(11)), like ? h('span.lk', icon('heart', { class: 'fill', style: { '--i': '11px' } }), like > 1 && String(like)) : null)); }),
    Array.from({ length: blank }, (_, i) => h('div.f.blank', { key: 'b' + i, style: { width: (i % 3 === 1 ? 118 : 200) + 'px' } }, h('i'), h('p.no', h('b', String(i + 1))))),
    !blank && d ? h('div.f.add', { key: 'add' }, h('button', { onclick: ctx.app.run(() => addPhotos(ctx, { d })), 'aria-label': '放照片到這一天' }, icon('image-plus', 22)), h('p.no')) : null), holes('low')));
}
/** 片孔：看得到底下的紙 */
let uses = 0;
const holes = (side) => { const id = 'triph' + (uses = (uses + 1) % 1e6); return svg('svg.hole', { class: side, 'aria-hidden': 'true', 'data-so': '', width: '100%', height: 9 }, svg('defs', null, svg('pattern', { id, width: 15, height: 9, patternUnits: 'userSpaceOnUse' }, svg('rect', { x: 3.5, y: .5, width: 8, height: 8, rx: 2, class: 'hh' }))), svg('rect', { width: '100%', height: 9, fill: 'url(#' + id + ')' })); };

// ---------- 看一張 ----------
export function viewPhoto(ctx, id, ids) {
  const { app, s } = ctx, t = ctx.trip, list = (ids || [id]).map((q) => s.get(q)).filter(Boolean); if (!list.length || !t) return null;
  const cap = (p) => { const x = s.get(p.data.stop), at = p.data.d && dayMs(t, p.data.d); return [p.title || x?.title, at && time.date(at) + (p.data.at ? ' ' + p.data.at.slice(11) : ''), call(app, p.author) + '拍的'].filter(Boolean).join('，'); };
  const images = list.map((p) => ({ id: p.id, src: () => blobURL(p.data.blob), text: cap(p) })), mine = (p) => p && (p.author === app.me || app.lead), only = () => app.toast('只有放的人可以改這張。');
  const again = (i, l) => { const p = s.get(images[i].id); if (!p) { l.close(); return; } images[i].text = cap(p); const b = l.el.querySelector('.bot p'); if (b) b.textContent = images[i].text; };
  return app.stage.viewer(images, Math.max(0, list.findIndex((p) => p.id === id)), { actions: [
    { icon: 'heart', label: '喜歡', run: async (im, i) => { const p = s.get(im.id); if (!p) return; const on = !!myMark(p, 'like'); try { await s.mark(p.id, 'like', on ? null : true); app.toast(on ? '收回了' : '喜歡這張'); } catch (e) { app.stage.fail(e); } } },
    { icon: 'download', label: '存下來', run: async (im) => { try { await save(await (await fetch(await im.src())).blob(), (t.title || '旅行') + '.jpg', 'image/jpeg'); } catch (e) { app.stage.fail(e); } } },
    { icon: 'more', label: '更多', run: (im, i, l) => { const p = s.get(im.id), at = [...l.el.querySelectorAll('button')].at(-1); if (!p) return; if (!mine(p)) { only(); return; } app.stage.menu(at, [{ icon: 'pencil', label: '寫一句說明', run: () => write(p, i, l) }, { icon: 'map-pin', label: '是哪一站拍的', run: async () => { if (await place(ctx, t, p)) again(i, l); } }, { icon: 'trash', label: '刪掉', bad: true, run: () => gone(p, l) }]); } }
  ] });
  async function write(p, i, l) { const r = await app.stage.ask({ title: '這張照片', value: p.title, placeholder: '那天的雨下得剛剛好', max: 60 }); if (r == null) return; try { await s.save(p.id, { title: r }, { force: true }); again(i, l); } catch (e) { app.stage.fail(e); } }
  async function gone(p, l) { if (!await app.stage.confirm({ title: '刪掉這張照片？', text: '每個人都看不到，刪掉之後收不回來。', ok: '刪掉', danger: true })) return; try { await s.drop(p.id); l.close(); if (p.author === app.me) dropBlob(p.data.blob).catch(() => {}); app.toast('刪掉了'); } catch (e) { app.stage.fail(e); } }
}
/** 選這張是哪一天、哪一站 */
async function place(ctx, t, p) {
  const { app, s } = ctx, items = [];
  for (let d = 1; d <= dayCount(t); d++) { const at = dayMs(t, d), page = dayOf(s, t, d); items.push({ id: 'd' + d, icon: 'calendar', title: (at ? time.date(at) + ' ' + time.weekday(at) : '第 ' + d + ' 天') + (page?.title ? '，' + page.title : ''), end: !p.data.stop && p.data.d === d ? icon('check', 'mark') : null }); for (const x of onDay(s, t, d)) items.push({ id: x.id, title: x.title, sub: x.data.at || null, end: p.data.stop === x.id ? icon('check', 'mark') : null }); }
  const r = await app.stage.choose({ title: '在哪裡拍的', items }); if (!r) return false; const x = s.get(r);
  try { await s.save(p.id, { data: x ? { d: x.data.d, stop: x.id } : { d: +r.slice(1), stop: null } }, { force: true }); return true; } catch (e) { app.stage.fail(e); return false; }
}

