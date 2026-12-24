// 照片：一天一條底片。片邊印著第幾張、幾點拍的；照片照拍攝時間自己找到那一天、那一站。
import { h, svg, icon, btn, pic, row, list, field, input, time } from '../../social/kit.mjs';
import { blobURL, putBlob, dropBlob, pick, shrink, save } from '../../social/media.mjs';
import { myMark, marks } from '../store.mjs';
import { dayCount, dayMs, todayOf, onDay, dayOf, photosOf, mins, dated, call, form } from './common.mjs';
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
  const lost = out.filter((p) => !p.data.d).length, some = (n) => (n === out.length ? '' : ' ' + n + ' 張');
  app.toast(!out.length ? (bad > 1 ? '這 ' + bad + ' 張都讀不出來' : '這張讀不出來') + '，換別的試試' : [out.length === 1 ? '放好了' : '放好 ' + out.length + ' 張', lost && some(lost) + '不知道是哪一天，在最下面', bad && '有 ' + bad + ' 張讀不出來'].filter(Boolean).join('，').replace(/，\s+/g, '，')); return out;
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
  return h('div.trip-film', { style: { '--trip-film': c.near } }, h('div.run', holes('top'), h('div.fr', list.map((p, i) => { const r = Math.max(.6, Math.min(1.9, (p.data.w || 3) / (p.data.h || 2))), like = marks(p, 'like').length; return h('div.f', { key: p.id, style: { width: Math.round(H * r) + 'px' } }, pic(() => blobURL(p.data.blob), { key: p.data.blob + p.title, onclick: () => viewPhoto(ctx, p.id, ids), alt: p.title || ctx.s.get(p.data.stop)?.title || '照片' }), h('p.no', h('b', String(from + i + 1)), p.data.at && h('span', p.data.at.slice(11)), like ? h('span.lk', icon('heart', { class: 'fill', style: { '--i': '11px' } }), like > 1 && String(like)) : null)); }),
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
  return app.stage.viewer(list.map((p) => ({ id: p.id, src: () => blobURL(p.data.blob), text: cap(p) })), Math.max(0, list.findIndex((p) => p.id === id)), { actions: [
    { icon: 'heart', label: '喜歡', run: async (im) => { const p = s.get(im.id); if (!p) return; const on = !!myMark(p, 'like'); try { await s.mark(p.id, 'like', on ? null : true); app.toast(on ? '收回了' : '喜歡這張'); } catch (e) { app.stage.fail(e); } } },
    { icon: 'download', label: '存下來', run: async (im) => { try { await save(await (await fetch(await im.src())).blob(), (t.title || '旅行') + '.jpg', 'image/jpeg'); } catch (e) { app.stage.fail(e); } } },
    { icon: 'pencil', label: '改這張', run: (im, i, l) => { const p = s.get(im.id); if (!p || !(p.author === app.me || app.lead)) return void app.toast(p ? '只有放的人可以改這張。' : '這張剛剛被刪掉了。'); l.close(); editPhoto(ctx, t, p); } }   // 看大圖蓋在所有東西上面，先關掉再開面板
  ] });
}
/** 一張照片背後寫的：那天的一句、在哪裡拍的 */
function editPhoto(ctx, t, p) {
  const { app, s } = ctx, base = { title: p.title || '', at: p.data.stop || (p.data.d ? 'd' + p.data.d : '') }, r = Math.max(.7, Math.min(1.8, (p.data.w || 4) / (p.data.h || 3)));
  const where = (k) => { const x = s.get(k), d = +k.slice(1), at = d ? dayMs(t, d) : null; return x ? x.title : at ? time.date(at) : d ? '第 ' + d + ' 天' : '還沒分天'; };
  return form(app, {
    key: 'photo:' + p.id, title: '這張照片', base,
    fields: (f, l, set) => [h('div.trip-one', { key: 'pic', style: { width: Math.round(172 * Math.min(1, r) + 16) + 'px' } }, pic(() => blobURL(p.data.blob), { key: p.id, ratio: r, alt: f.title || '這張照片' }), h('span', { 'data-no-hans': '' }, f.title || '')),
      field('寫一句', input({ value: f.title, max: 60, placeholder: '那天的雨下得剛剛好', label: '寫一句', oninput: (x) => set({ title: x }, true) })),
      list(row({ key: 'at', icon: 'map-pin', title: '在哪裡拍的', value: where(f.at), onclick: async () => { const k = await place(ctx, t, f.at); if (k) set({ at: k }, true); } }))],
    extra: (l) => [btn(null, app.run(async () => {
      if (!await app.stage.confirm({ title: '刪掉這張照片？', text: '每個人都看不到，刪掉之後收不回來。', ok: '刪掉', danger: true })) return;
      await s.drop(p.id); l.forget(); l.close(); if (p.author === app.me) dropBlob(p.data.blob).catch(() => {}); app.toast('刪掉了');
    }), { icon: 'trash', kind: 'bad', label: '刪掉這張', class: 'fit' })],
    save: async (f) => { const x = s.get(f.at), patch = { title: f.title.replace(/\s+/g, ' ').trim() }; if (f.at !== base.at) patch.data = x ? { d: x.data.d ?? null, stop: x.id } : { d: +f.at.slice(1), stop: null }; await s.save(p.id, patch, { force: true }); }
  });
}
/** 選是哪一天、哪一站。回傳那一站的編號，或 'd3'（那天，沒有指定哪一站） */
function place(ctx, t, now) {
  const { app, s } = ctx, items = [], mark = (k) => (now === k ? icon('check', 'mark') : null);
  for (let d = 1; d <= dayCount(t); d++) { const at = dayMs(t, d), page = dayOf(s, t, d); items.push({ id: 'd' + d, icon: 'calendar', title: (at ? time.date(at) + ' ' + time.weekday(at) : '第 ' + d + ' 天') + (page?.title ? '，' + page.title : ''), end: mark('d' + d) }); for (const x of onDay(s, t, d)) items.push({ id: x.id, title: x.title, sub: x.data.at || null, end: mark(x.id) }); }
  return app.stage.choose({ title: '在哪裡拍的', items });
}

