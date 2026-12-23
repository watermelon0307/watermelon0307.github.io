// 旅行手帳：一趟旅行一本折頁。這裡是手帳架與「新旅行」；翻開之後在 travel-trip.mjs。
//
// 資料（app.store）
//   trip   一趟：title 地點、body 備註
//          data { from, to 日期（可以沒有）, scene 封面風景, cover 封面照片的檔案編號, tone 色調 0–7, cur 主要幣別, rates { JPY: 0.213 }, budget 預算（最小單位）, who 同行的人（沒有＝全部）, days { 日期: 那天的標題 }, end 最後一天（足跡與好友紀念用） }；due＝出發那天（年度回顧、週報用）
//   stop   一個地方：parent＝trip、pos 順序、state 'done'＝去過、body 備註；data { day（沒有＝口袋名單）, t '09:30', mins 停留, type, how 怎麼過去, addr, url }；標記 like＝想去
//   cost   一筆花費：parent＝trip、title；data 見 travel-split.mjs
//   photo  一張照片：parent＝trip、body 說明；data { blob 檔案編號, w, h, at, day }；標記 like
//   pack   要帶的：parent＝trip、title、duty 誰帶（沒有＝各自帶）；標記 done＝準備好了
// 一定要成立的事：地點只是使用者寫的字，不取定位、不嵌地圖；分帳在 travel-split.mjs 用整數算，每支手機看到的一樣。
import { h, svg, css, icon, btn, field, input, area, avatars, tone, time } from '../social/kit.mjs';
import { SCENES, pickScene, scene } from './travel-scene.mjs';
import { see } from './album-photos.mjs';
import { pickCover } from './pick-cover.mjs';
import { locked, lockBar, oops, pickPeople } from './parts.mjs';
import { addDays, daysOf } from './travel-ics.mjs';
await css(import.meta.url, './travel.css');

// ---------- 大家都會用到的 ----------
export const toneOf = (trip) => (trip.data.tone != null ? 't' + trip.data.tone : tone(trip.id));
export const sceneOf = (trip) => trip.data.scene || pickScene(trip.id);
export const nameFor = (app) => (id) => (id === app.me ? '我' : app.room.nameOf(id));
/** 同行的人：沒有指定就是整個聊天室 */
export const crew = (app, trip) => (trip.data.who?.length ? [...trip.data.who] : app.room.people.map((p) => p.id)).sort((a, b) => (b === app.me) - (a === app.me));
const dot = (key) => { const d = new Date(time.fromKey(key)); return d.getMonth() + 1 + '.' + d.getDate(); };
/** '3.12 – 3.15' */
export const span = (d) => (!d.from ? '' : !d.to || d.to === d.from ? dot(d.from) : dot(d.from) + ' – ' + dot(d.to));
/** 還有幾天、第幾天、去過了：{ k:'soon|now|past|none', n, a 數字前面的字, b 數字後面的字 } */
export function when(d) {
  if (!d.from) return { k: 'none', b: '未定' }; const a = time.dayGap(time.fromKey(d.from)), z = time.dayGap(time.fromKey(d.to || d.from));
  return a > 0 ? { k: 'soon', n: a, b: '天後' } : z >= 0 ? { k: 'now', n: 1 - a, a: '第', b: '天' } : { k: 'past', b: new Date(time.fromKey(d.from)).getFullYear() + ' 年' };
}
/** 字級；太長的、整串拉丁字母的橫著寫，不然會一路壓到底下的房子 */
const long = (t) => { const n = [...t].length, wide = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(t); return n > (wide ? 9 : 5) ? (n > 16 ? 'flat xl' : 'flat') : n > 7 ? 'l' : n > 4 ? 'm' : ''; };
/** 封面：風景或照片，上面直著寫地名。eye＝album-photos 的 see() */
export function face(trip, { eye, big = false, name = true } = {}) {
  const d = trip.data, kind = sceneOf(trip); let art;
  if (d.cover) { art = h('img', { key: d.cover, alt: '' }); eye?.put(art, d.cover, big); } else art = scene(kind, trip.id || 'new');
  return h('span.tv-face', { key: 'face' + (d.cover || kind), class: [toneOf(trip), d.cover && 'photo'] }, art, name && h('b.tv-name', { class: long(trip.title), 'data-no-hans': '' }, trip.title));
}
const count = (w) => h('span.tv-when', { class: w.k }, w.a && h('small', w.a), w.n != null && h('b', String(w.n)), h('small', w.b));

export default {
  async open(app, item) {
    const it = item && app.store.get(item), trip = it?.kind === 'trip' ? it : it?.parent && app.store.get(it.parent);
    shelf(app); if (trip) { const { openTrip } = await import('./travel-trip.mjs'); openTrip(app, trip.id, it.kind === 'trip' ? null : it.id); } else if (item) app.toast('這個已經不在了');
  },
  brief(app) { const next = sorted(app.store).soon[0]; return next ? next.title + '，' + (when(next.data).k === 'now' ? '旅行中' : when(next.data).n + ' 天後') : ''; }
};
/** 排好的手帳：soon（正在、最近要出發的在前）、none 還沒定日期、past 去過的（最近的在前） */
function sorted(s) {
  const all = s.list('trip'), by = { soon: [], none: [], past: [] }; for (const t of all) { const k = when(t.data).k; by[k === 'now' ? 'soon' : k].push(t); }
  const at = (t) => t.data.from || ''; by.soon.sort((a, b) => (at(a) < at(b) ? -1 : 1)); by.past.sort((a, b) => (at(a) > at(b) ? -1 : 1)); by.none.sort((a, b) => b.made - a.made); return by;
}

// ---------- 手帳架 ----------
function shelf(app) {
  const s = app.store, go = async (id) => { const { openTrip } = await import('./travel-trip.mjs'); openTrip(app, id); };
  return app.page((v) => {
    const eye = see(v.body); v.on(eye.stop); v.title('旅行手帳', { sub: app.room.title }); v.right(app.more());
    const fresh = async () => { const id = await editTrip(app); if (id) { await go(id); app.toast('建好了', { action: { label: '發到聊天', run: () => app.share(s.get(id)).catch((e) => app.stage.fail(e)) } }); } };
    const book = (t) => { const w = when(t.data); return h('button.tv-book', { key: t.id, onclick: () => go(t.id), 'aria-label': t.title }, face(t, { eye }), h('small', w.k === 'past' ? new Date(time.fromKey(t.data.from)).getFullYear() + '.' + (new Date(time.fromKey(t.data.from)).getMonth() + 1) : span(t.data) || '未定')); };
    v.draw(() => {
      v.foot(locked(app) ? null : btn('新旅行', fresh, { kind: 'main', block: true, icon: 'plus' }));
      const { soon, none, past } = sorted(s), first = soon[0] || none[0], rest = [...soon, ...none].filter((x) => x !== first);
      if (!first && !past.length) return [lockBar(app), blank()];
      return [lockBar(app),
        first && lead(app, first, eye, () => go(first.id)),
        rest.length ? h('section.tv-shelf', { key: 'rest' }, h('h2', '之後'), h('div', rest.map(book))) : null,
        past.length ? h('section.tv-shelf', { key: 'past' }, h('h2', '去過'), h('div', past.map(book))) : null];
    });
  });
}
/** 下一趟：一本站著的折頁，右邊露出後面幾折 */
function lead(app, t, eye, open) {
  const w = when(t.data), n = app.store.list('stop', { parent: t.id }).filter((x) => x.data.day).length, days = daysOf(t.data.from, t.data.to).length;
  return h('button.tv-lead', { key: t.id, onclick: open, 'aria-label': t.title + '，' + (w.a || '') + (w.n ?? '') + w.b, class: toneOf(t) }, h('i.f3'), h('i.f2'), h('i.f1'),
    h('span.tv-front', face(t, { eye, big: true }), count(w), h('span.tv-line', h('b', span(t.data) || '還沒定日期'), h('small', days ? days + ' 天' + (n ? '・' + n + ' 個行程' : '') : ''), !app.room.direct && avatars(crew(app, t).map((id) => app.room.person(id)), 24, 4))));
}
/** 還沒有任何旅行：一張攤開的空白折頁 */
const blank = () => h('div.tv-blank', { key: 'blank' }, svg('svg', { viewBox: '0 0 260 150', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M8 26 68 14v110L8 136ZM68 14l62 12v110L68 124ZM130 26l60-12v110l-60 12ZM190 14l62 12v110l-62-12Z' }), svg('path', { class: 'soft', d: 'M22 48l32-6M22 62l24-5M144 100c10-16 22-18 34-34' }), svg('path', { class: 'soft', d: 'M84 104c8-20 20-26 28-22s4 20 12 22' }), svg('circle', { class: 'on', cx: 178, cy: 62, r: 4 })), h('h2', '下一趟，去哪裡'));

// ---------- 新旅行、改封面與日期 ----------
/** 回傳手帳的編號；取消回 null */
export async function editTrip(app, trip) {
  const s = app.store, d = trip?.data || {}, form = { title: trip?.title || '', body: trip?.body || '', from: d.from || '', to: d.to || '', scene: trip ? sceneOf(trip) : SCENES[Math.floor(Math.random() * SCENES.length)][0], cover: d.cover || null, tone: d.tone ?? +(trip ? tone(trip.id).slice(1) : Math.floor(Math.random() * 8)), who: d.who || null }; let err = '';
  const people = app.room.people, eye = see(document.body), small = (o) => face({ id: trip?.id || 'new', title: '', data: { tone: form.tone, ...o } }, { eye, name: false });
  const l = app.stage.sheet({ title: trip ? '編輯旅行' : '新旅行', focus: !trip, onClose: () => eye.stop(), body: () => [
    field('地點', input({ value: form.title, max: 40, placeholder: '輸入地名', oninput: (x) => { form.title = x; if (err) { err = ''; l.redraw(); } }, onenter: () => save() }), { error: err }),
    h('div.tv-two', { key: 'when' }, field('出發', input({ type: 'date', value: form.from, onchange: (x) => { form.from = x; if (x && (!form.to || form.to < x)) form.to = x; l.redraw(); } })), field('回來', input({ type: 'date', value: form.to, min: form.from || undefined, onchange: (x) => { form.to = x; if (x && (!form.from || form.from > x)) form.from = x; l.redraw(); } }))),
    h('div.so-fld', { key: 'art' }, h('div.lb', '封面'), h('div.tv-arts', { role: 'radiogroup', 'aria-label': '封面' }, SCENES.map(([k, label]) => h('button', { key: k, role: 'radio', 'aria-checked': !form.cover && form.scene === k, 'aria-label': label, onclick: () => { form.scene = k; form.cover = null; l.redraw(); } }, small({ scene: k }))),
      h('button.pic', { key: 'pic', role: 'radio', 'aria-checked': !!form.cover, 'aria-label': '照片', onclick: async () => { const r = await pickCover(app, l); if (r) { form.cover = r; l.redraw(); } } }, form.cover ? small({ cover: form.cover }) : [icon('image-plus', 20), h('small', '照片')])),
      !form.cover && h('div.tv-tones', { role: 'radiogroup', 'aria-label': '色調' }, [0, 1, 2, 3, 4, 5, 6, 7].map((n) => h('button', { key: n, class: 't' + n, role: 'radio', 'aria-checked': form.tone === n, 'aria-label': '色調 ' + (n + 1), onclick: () => { form.tone = n; l.redraw(); } }, h('i'))))),
    !app.room.direct && h('div.so-fld', { key: 'who' }, h('div.lb', '同行', h('i', form.who ? form.who.length + ' 位' : '全部')), pickPeople(app.room, form.who || people.map((p) => p.id), (x) => { form.who = x.length && x.length < people.length ? x : null; l.redraw(); })),
    trip && field('備註', area({ value: form.body, max: 1000, rows: 3, placeholder: '航班、訂房編號', oninput: (x) => { form.body = x; } }))
  ], foot: [btn(trip ? '儲存' : '建立', app.run(() => save()), { kind: 'main', block: true })] });
  const save = async () => {
    const title = form.title.replace(/\s+/g, ' ').trim(); if (!title) { err = '還沒寫地點'; l.redraw(); return; }
    if (daysOf(form.from, form.to).length >= 60 && addDays(form.from, 59) < form.to) { app.toast('一本最多 60 天'); return; }
    const day = form.to || form.from || null, due = form.from ? time.fromKey(form.from) : null, data = { from: form.from || null, to: form.to || null, end: day, scene: form.scene, cover: form.cover, tone: form.tone, who: form.who };
    if (!trip) { const p = s.add('trip', { title, due, data: { ...data, cur: 'TWD' } }); p.catch(() => {}); try { await p; l.close(p.id); } catch (e) { oops(app)(e); } return; }
    await s.save(trip.id, { title, due, body: form.body.trim(), data });
    // 出發日改了：排好的行程整個跟著平移，日子的標題也是
    if (d.from && form.from && d.from !== form.from) await shift(app, s.get(trip.id), Math.round((time.fromKey(form.from) - time.fromKey(d.from)) / 864e5));
    l.close(trip.id);
  };
  const r = await l.done; return typeof r === 'string' ? r : null;
}
async function shift(app, trip, n) {
  const s = app.store, list = s.list('stop', { parent: trip.id }).filter((x) => x.data.day), names = trip.data.days || {}; if (!list.length && !Object.keys(names).length) return;
  if (!await app.stage.confirm({ title: '行程一起移動？', text: '全部' + (n > 0 ? '延後 ' : '提前 ') + Math.abs(n) + ' 天。', ok: '一起移動', cancel: '不動' })) return;
  if (list.length) await s.many(list.map((x) => ({ id: x.id, patch: { data: { day: addDays(x.data.day, n) } } })));
  if (Object.keys(names).length) await s.save(trip.id, { data: { days: Object.fromEntries(Object.entries(names).map(([k, v]) => [addDays(k, n), v])) } }, { force: true });
}
