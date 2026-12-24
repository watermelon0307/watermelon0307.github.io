// 旅行手帳。桌上放著還沒走完的，走完的插回書架。
//   trip 一趟旅行：data { dest 去哪, from, to, n 天數（沒日期時）, who 誰去, art, hue, photo, py 封面, cur 結算幣別, r_JPY 一日圓換多少結算幣別（每種幣各一欄） }；state 'done'＝收進書架
//   day  某一天的手帳頁：data { d 第幾天, tpl 版面, paper, wx 天氣, pics 挑哪幾張 }；標記 line＝每個人各自的一句話
//   stop 一站：data { d 第幾天（沒有＝想去的地方）, at 幾點, dur 待幾分鐘, kind, addr, url, go 怎麼過來 }；標記 like＝想去、been＝到過
//   cost 花費（算法在 money.mjs）、pack 行李、photo 照片
import { h, icon, btn, iconBtn, field, input, area, section, stepper, segmented, empty, css, time, pic } from '../social/kit.mjs';
import { blobURL, putBlob, pickPhotos } from '../social/media.mjs';
import { crop } from '../social/crop.mjs';
import { pickPeople } from './parts.mjs';
import { scene, SCENES, HUES, colors, dice } from './travel/art.mjs';
import { dated, dayCount, dayMs, phase, whenText, datesText, slipDates, stopsOf, photosOf, commit, toss, form, kin, netNote, tall, onWidth, MOST_DAYS } from './travel/common.mjs';
import { planTab, nextUp, openStop, copyPlan } from './travel/plan.mjs';
import { ideasTab } from './travel/ideas.mjs';
import { packTab } from './travel/pack.mjs';
import { costTab, openCost } from './travel/cost.mjs';
import { photoTab, viewPhoto } from './travel/photos.mjs';
import { bookTab } from './travel/journal.mjs';

const chars = (s) => [...String(s || '')], wide = () => document.documentElement.classList.contains('wos-wide');
/** 直式題簽：書名大、日期小。字多就分兩行、再縮小 */
export function slip(t, size = 'book') {
  const all = chars(t.title || t.data.dest || '旅行'), n = all.length, half = n > 7 ? Math.min(7, Math.ceil(n / 2)) : n, when = slipDates(t), cols = n > 7 ? [all.slice(0, half), n > half * 2 ? [...all.slice(half, half * 2 - 1), '…'] : all.slice(half)] : [all];
  return h('span.trip-slip', { class: size, style: { '--n': Math.max(3, half) } }, h('span.t', cols.map((c, i) => tall(c.join(''), { key: 'c' + i }))), when && tall(when, { class: 'd' }));
}
export const ink = (t) => { const c = colors(t.data.hue); return { '--trip-sky': c.sky, '--trip-far': c.far, '--trip-mid': c.mid, '--trip-near': c.near, '--trip-pop': c.pop, '--trip-cut': c.cut, '--trip-sun': c.sun }; };
/** 封面的圖：自己的照片，或剪紙風景 */
export const coverArt = (t, o) => (t.data.photo ? pic(() => blobURL(t.data.photo), { key: t.data.photo, class: 'trip-photo' }) : scene(t.data.art, t.data.hue, o));
export const cover = (t, o = {}) => h('span.trip-cover', { style: ink(t) }, coverArt(t), slip(t, o.size), h('i.trip-gutter'), h('i.trip-band'));
const spineOf = (s, t) => { const d = dice(t.id), c = colors(t.data.hue), w = 44 + Math.min(18, dayCount(t) * 1.6 + photosOf(s, t).length * .3), hh = 168 + Math.round(d() * 30); return { w: Math.round(w), hh, style: Math.floor(d() * 3), c }; };

// ---------- 桌面與書架 ----------
function shelf(app) {
  const s = app.store;
  return app.page((v) => {
    v.title('旅行手帳', { sub: app.room.title }); onWidth(v); v.right(iconBtn('plus', '開一本新的', () => editTrip(app)), app.more());
    v.draw(() => {
      const now = s.now(), all = s.list('trip'), live = all.filter((t) => phase(t, now) !== 'over').sort((a, b) => (dated(b) - dated(a)) || (dated(a) ? dayMs(a, 1) - dayMs(b, 1) : b.made - a.made)), done = all.filter((t) => phase(t, now) === 'over').sort((a, b) => (dayMs(b, 1) || b.made) - (dayMs(a, 1) || a.made));
      if (!all.length) return [netNote(s), h('div.trip-none', { key: 'none' }, h('span.trip-cover', { style: ink({ data: { hue: 'day' } }) }, scene('rail', 'day'), h('i.trip-gutter'), h('i.trip-band')), h('h2', '第一趟要去哪'), h('p', '行程、行李和花費寫在同一本，回來就是一本遊記。'), btn('開一本手帳', () => editTrip(app), { kind: 'main' }))];
      return [
        netNote(s),
        live.length ? h('div.trip-desk', { key: 'desk', class: live.length === 1 && 'one', role: 'list' }, live.map((t) => bookOnDesk(app, t, now))) : h('div.trip-clear', { key: 'clear' }, h('p', '下一趟要去哪'), btn('開一本新的', () => editTrip(app), { kind: 'soft' })),
        done.length ? shelves(app, v, done) : null
      ];
    });
  });
}
const bookOnDesk = (app, t, now) => {
  const next = nextUp(app, t, now);
  return h('div.trip-on', { key: t.id, role: 'listitem', style: ink(t) },
    h('button.trip-book', { onclick: () => openTrip(app, t.id), 'aria-label': (t.title || t.data.dest) + '，' + datesText(t) }, cover(t)),
    h('p.trip-when', whenText(t, now)), h('p.trip-dates', datesText(t)),
    next && h('button.trip-next', { onclick: () => openTrip(app, t.id, { item: next.stop.id }) }, h('time', next.stop.data.at || '接著'), h('span.so-clip', next.stop.title), icon('chevron-right', 16)));
};
/** 書架：書脊照寬度排，排滿就換一層 */
function shelves(app, v, list) {
  const W = (v.body.clientWidth || 390) - 2 * (wide() ? 28 : 20) - 28, rows = [[]]; let used = 0;
  for (const t of list) { const z = spineOf(app.store, t); if (used + z.w + 3 > W) { rows.push([]); used = 0; } rows.at(-1).push([t, z]); used += z.w + 3; }
  const lean = used < W - 90 && rows.at(-1).length > 1;
  return section('走過的', { key: 'shelf', class: 'trip-shelves' }, rows.map((r, i) => h('div.trip-row', { key: 'r' + i }, r.map(([t, z], k) => {
    const last = lean && i === rows.length - 1 && k === r.length - 1, y = dated(t) ? String(new Date(dayMs(t, 1)).getFullYear()) : '';
    const all = chars(t.title || t.data.dest), n = all.length, half = n > 7 ? Math.min(8, Math.ceil(n / 2)) : n, size = Math.min(n > 7 ? 14.5 : 16, (z.hh - 62) / half / 1.12), cols = n > 7 ? [all.slice(0, half), n > half * 2 ? [...all.slice(half, half * 2 - 1), '…'] : all.slice(half)] : [all], skin = 's' + (k && z.style === r[k - 1][1].style ? (z.style = (z.style + 1) % 3) : z.style);
    return h('button.trip-spine', { key: t.id, class: [skin, last && 'lean'], style: { ...ink(t), width: z.w + 'px', height: z.hh + 'px' }, onclick: () => openTrip(app, t.id, { tab: 'book' }), 'aria-label': (t.title || t.data.dest) + '，' + datesText(t) }, h('b', { style: { fontSize: size.toFixed(1) + 'px' } }, cols.map((c, j) => tall(c.join(''), { key: 'c' + j }))), y && h('small', y.slice(2)));
  }), h('i.trip-plank'))));
}

// ---------- 開一本、改封面 ----------
const guess = (dest) => { const t = String(dest || ''); for (const [re, art, hue] of [[/雪|北海道|札幌|小樽|白川|瑞士|冰島|芬蘭/, 'snow', 'mist'], [/溫泉|箱根|別府|礁溪|烏來|北投|草津/, 'onsen', 'moss'], [/京都|奈良|台南|鎌倉|古城|西安|寺/, 'temple', 'dusk'], [/沖繩|峇里|普吉|蘭嶼|綠島|小琉球|澎湖|夏威夷|島/, 'isle', 'dusk'], [/海|花蓮|台東|墾丁|港|濱/, 'sea', 'day'], [/夜市|西門|士林|曼谷|河內/, 'market', 'night'], [/東京|大阪|首爾|香港|上海|紐約|台北|新加坡|倫敦/, 'city', 'night'], [/山|阿里|太魯閣|合歡|露營/, 'peak', 'dawn'], [/森|林|營/, 'wood', 'moss'], [/花|荷蘭|富良野|櫻/, 'field', 'plum'], [/火車|鐵道|支線/, 'rail', 'day']]) if (re.test(t)) return { art, hue }; return null; };
export function editTrip(app, t = null) {
  const s = app.store, base = t ? { title: t.title, dest: t.data.dest || '', from: t.data.from || '', to: t.data.to || '', n: t.data.n || 2, who: t.data.who || null, art: t.data.art || 'road', hue: t.data.hue || 'day', photo: t.data.photo || null } : { title: '', dest: '', from: '', to: '', n: 2, who: null, art: 'road', hue: 'day', photo: null };
  const f = { ...base }, when = { on: t ? dated(t) : true }; let touched = !!t, fresh = null, saved = false, asked = '';
  return app.push((v) => {
    v.title(t ? '改封面和日期' : '開一本新的'); v.el.classList.add('trip-edit');
    const look = () => ({ id: t?.id || 'new', title: f.title || f.dest || '旅行', data: { ...f, photo: null, from: when.on ? f.from : '', to: when.on ? f.to : '' } });
    const set = (o) => { Object.assign(f, o); v.redraw(); };
    v.guard(async () => saved || JSON.stringify(f) === JSON.stringify(base) || app.stage.confirm({ title: '不存就離開？', text: '剛剛填的會不見。', ok: '離開', cancel: '繼續填' }));
    const who = () => f.who || app.room.people.map((p) => p.id);
    v.draw(() => [
      h('div.trip-try', { key: 'try', style: ink(look()) }, h('span.trip-cover', { style: ink(look()) }, fresh || f.photo ? pic(fresh ? fresh.data : () => blobURL(f.photo), { key: fresh ? 'fresh' + fresh.data.length : f.photo, class: 'trip-photo' }) : scene(f.art, f.hue), slip(look()), h('i.trip-gutter'), h('i.trip-band'))),
      section(null, { key: 'main' },
        field('去哪裡', input({ value: f.dest, max: 40, placeholder: '京都', oninput: (x) => { f.dest = x; const g = !touched && guess(x); if (g) Object.assign(f, g); v.redraw(); } }), { error: asked, key: 'dest' }),
        field('這本叫什麼', input({ value: f.title, max: 40, placeholder: f.dest || '可以不取', oninput: (x) => { f.title = x; v.redraw(); } }), { key: 'title' }),
        h('div.so-fld', { key: 'when' }, h('div.lb', h('span', '什麼時候')), segmented([[true, '有日期'], [false, '還沒定']], when.on, (x) => { when.on = x; v.redraw(); }, { name: 'trip-when', label: '什麼時候' }),
          when.on ? h('div.trip-two', { key: 'dates' }, h('label', h('span', '出發'), input({ type: 'date', value: f.from, label: '出發', onchange: (x) => { f.from = x; if (!f.to || f.to < x) f.to = x; v.redraw(); } })), h('label', h('span', '回來'), input({ type: 'date', value: f.to, min: f.from, label: '回來', onchange: (x) => { f.to = x; if (!f.from || f.from > x) f.from = x; v.redraw(); } })))
            : h('div.trip-days-n', { key: 'n' }, h('span', '大概幾天'), stepper(f.n, (x) => set({ n: x }), { min: 1, max: MOST_DAYS, label: '幾天' }))),
        h('div.so-fld', { key: 'who' }, h('div.lb', h('span', '誰一起去')), pickPeople(app.room, who(), (ids) => set({ who: ids.length ? ids : [app.me] })))),
      section('封面', { key: 'cover' }, h('div.trip-arts', { role: 'radiogroup', 'aria-label': '封面的圖' },
        h('button.trip-pick', { role: 'radio', 'aria-checked': !!(fresh || f.photo), 'aria-label': '用自己的照片', onclick: app.run(async () => { const [p] = await pickPhotos({ multi: false, side: 2000, bytes: 2400000 }); if (!p) return; const d = await crop(app.stage, p.data, { title: '封面照片', ratio: 3 / 4, side: 1080 }); if (d) { fresh = { data: d }; touched = true; v.redraw(); } }) }, icon('image-plus', 22), h('span', '照片')),
        SCENES.map(([k, label]) => h('button.trip-pick', { key: k, role: 'radio', 'aria-checked': !fresh && !f.photo && f.art === k, 'aria-label': label, onclick: () => { touched = true; fresh = null; set({ art: k, photo: null }); } }, scene(k, f.hue)))),
        h('div.trip-hues', { role: 'radiogroup', 'aria-label': '顏色' }, Object.entries(HUES).map(([k, x]) => h('button.trip-hue', { key: k, role: 'radio', 'aria-checked': f.hue === k, 'aria-label': x[0], onclick: () => { touched = true; set({ hue: k }); } }, h('i', { style: { '--a': x[1], '--b': x[4], '--c': x[5] } }), h('span', x[0]))))) ]);
    v.foot(btn(t ? '儲存' : '開始寫', app.run(async () => {
      const dest = f.dest.trim(), title = f.title.trim() || dest; if (!title) { asked = '寫一個地方，或給這趟取個名字。'; v.redraw(); v.body.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      if (when.on && !(f.from && f.to)) { app.toast('還沒選日期。沒定的話，點「還沒定」。'); return; }
      const next = { ...f, title, dest: dest || null, from: when.on ? f.from : null, to: when.on ? f.to : null, n: when.on ? null : f.n, who: f.who && f.who.length < app.room.people.length ? f.who : null };
      if (fresh) next.photo = await putBlob(app.room.id, fresh.data, '封面');
      if (!t) { const { title: name, ...data } = next, p = s.add('trip', { title: name, data: { ...data, cur: 'TWD' }, pos: s.after(s.list('trip')) }); await p; saved = true; v.close(); openTrip(app, p.id); return; }
      const old = { ...t }, was = { title: t.title, ...Object.fromEntries(Object.keys(base).filter((k) => k !== 'title').map((k) => [k, t.data[k] ?? null])) };
      if (!await commit(app, t.id, was, next, { title: '書名', dest: '去哪裡', from: '出發日', to: '回來那天', who: '誰一起去' })) return;
      saved = true; v.close(); await shift(app, old, s.get(t.id));
    }), { kind: 'main' }));
  });
}
/** 出發日改了、天數也變了：問行程要跟著「第幾天」走，還是留在原本的日期 */
async function shift(app, old, t) {
  if (!dated(old) || !dated(t)) return; const gap = time.dayGap(dayMs(old, 1), dayMs(t, 1)), same = dayCount(old) === dayCount(t); if (!gap || same) return;
  const s = app.store, list = ['stop', 'photo', 'day', 'cost'].flatMap((k) => s.list(k, { parent: t.id })).filter((x) => x.data.d > 0); if (!list.length) return;
  const how = await app.stage.choose({ title: '排好的行程怎麼放', items: [{ id: 'date', title: '留在原本的日期', sub: '第一天前面會多出空的日子，或往前補', icon: 'calendar' }, { id: 'day', title: '跟著出發日一起移', sub: '本來第一天的，還是第一天', icon: 'move' }] });
  if (how !== 'date') return; app.toast('正在移…');
  try { for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map((x) => s.save(x.id, { data: { d: Math.max(1, Math.min(MOST_DAYS, x.data.d + gap)) } }))); app.toast('移好了'); } catch (e) { app.stage.fail(e); }
}

// ---------- 一本手帳 ----------
const TABS = [['plan', '行程'], ['idea', '想去'], ['pack', '打包'], ['cost', '花費'], ['pic', '照片'], ['book', '手帳']];
const TAB_OF = { stop: 'plan', cost: 'cost', pack: 'pack', photo: 'pic', day: 'book' };
export function openTrip(app, id, { tab, item } = {}) {
  const s = app.store, get = () => s.get(id), first = item && s.get(item), t0 = get();
  const ui = { tab: tab || (first ? (first.kind === 'stop' && !(first.data.d > 0) ? 'idea' : TAB_OF[first.kind]) : 0) || (t0 && phase(t0, s.now()) === 'over' ? 'book' : 'plan'), focus: item || null };
  return app.page((v) => {
    const head = h('div.trip-head'), ctx = { app, s, v, ui, id, get trip() { return get(); }, go: (k) => pickTab(k), slip, wide }, draw = { plan: planTab, idea: ideasTab, pack: packTab, cost: costTab, pic: photoTab, book: bookTab };
    v.el.classList.add('trip-trip'); v.el.prepend(head); onWidth(v);
    const spare = () => Math.max(0, (v.inner.querySelector('.trip-spare')?.offsetHeight || 0));
    v.body.addEventListener('scroll', () => { v.el.classList.toggle('stuck', v.body.scrollTop >= spare() - 1); if (ui.tab === 'plan') ui.spy?.(); }, { passive: true });
    const pickTab = (k) => { if (ui.tab === k) return; ui.tab = k; const top = Math.min(v.body.scrollTop, spare()); v.foot(); v.redraw.now(); v.body.scrollTop = k === 'book' && v.body.clientHeight < 1000 ? spare() : top; };   // 手帳一頁很高，把封面收起來才看得到整頁
    v.right(iconBtn('more', '更多', (e) => { const t = get(); if (!t) return; const over = t.state === 'done'; app.stage.menu(e.currentTarget, [
      { icon: 'palette', label: '改封面和日期', run: () => editTrip(app, t) },
      { icon: 'sticky-note', label: '備忘', sub: t.body ? t.body.split('\n')[0].slice(0, 18) : '訂位代號、緊急電話', run: () => memo(app, t) },
      dated(t) && phase(t, s.now()) !== 'over' && { icon: 'calendar-plus', label: '加進共同日程', run: () => toCalendar(app, t) },
      stopsOf(s, t).length && { icon: 'copy', label: '複製整份行程', run: () => copyPlan(app, t) },
      stopsOf(s, t).length && { icon: 'image', label: '行程存成圖片', sub: '沒有網路也看得到', run: app.run(async () => { app.toast('正在畫…', { ms: 20000 }); const { saveStrip } = await import('./travel/strip.mjs'); await saveStrip(app, get(), v.el); }) },
      { icon: 'send', label: '發到聊天', run: () => app.share(t).catch((e) => app.stage.fail(e)) },
      phase(t, s.now()) !== 'now' && { icon: over ? 'book-open' : 'library', label: over ? '從書架拿出來' : '收進書架', run: () => s.save(t.id, { state: over ? '' : 'done' }).then(() => app.toast(over ? '放回桌上了' : '收進書架了')).catch((e) => app.stage.fail(e)) },
      (t.author === app.me || app.lead) && { icon: 'trash', label: '刪掉這本', bad: true, run: () => dropTrip(app, v, t) }]); }));
    v.draw(() => {
      const t = get(); if (!t) { head.replaceChildren(); v.el.classList.add('gone'); v.title('旅行手帳'); v.foot(); return empty({ icon: 'luggage', title: '這本已經不在了', text: '有人把它刪掉了。', action: { label: '回到桌上', onclick: () => v.close(), kind: 'ghost' } }); }
      v.el.classList.remove('gone'); v.title(t.title, { sub: whenText(t, s.now()) }); for (const [k, x] of Object.entries(ink(t))) v.el.style.setProperty(k, x);
      const sig = [t.data.art, t.data.hue, t.data.photo].join(); if (head.dataset.sig !== sig) { head.dataset.sig = sig; head.replaceChildren(coverArt(t, { wide: true })); }
      requestAnimationFrame(() => ui.tab === 'plan' && v.alive && ui.spy?.());
      return [
        h('div.trip-spare', { key: 'spare' }, slip(t, 'head')),
        h('div.trip-tabs', { key: 'tabs', role: 'tablist', 'aria-label': '這本手帳的分頁' }, TABS.map(([k, label]) => h('button', { key: k, role: 'tab', 'aria-selected': ui.tab === k, onclick: () => pickTab(k) }, h('span', label)))),
        h('div.trip-sheet', { key: 'sheet-' + ui.tab, role: 'tabpanel', 'aria-label': TABS.find(([k]) => k === ui.tab)[1] }, netNote(s), draw[ui.tab](ctx, t))
      ];
    });
    if (item) queueMicrotask(() => { const x = s.get(item); if (!x) return; if (x.kind === 'stop') openStop(ctx, x.id); else if (x.kind === 'cost') openCost(ctx, x.id); else if (x.kind === 'photo') viewPhoto(ctx, x.id); });
  });
}
function memo(app, t) {
  form(app, { key: 'memo:' + t.id, title: '備忘', focus: true, base: { body: t.body }, fields: (f, l, set) => field(null, area({ value: f.body, max: 4000, rows: 8, tall: 420, label: '備忘', placeholder: '訂位代號、旅館電話、保險、集合時間', oninput: (x) => set({ body: x }) })), save: (f, base) => commit(app, t.id, base, f, { body: '備忘' }) });
}
async function dropTrip(app, v, t) {
  const n = ['stop', 'photo', 'cost'].reduce((a, k) => a + app.store.list(k, { parent: t.id }).length, 0);
  if (n && !await app.stage.confirm({ title: '刪掉「' + t.title + '」？', text: '裡面 ' + n + ' 筆行程、照片和花費會一起刪掉，每個人都看不到。', ok: '刪掉', danger: true })) return;
  if (await toss(app, t, '這本刪掉了')) v.close();
}
/** 放進共同日程：整趟一個活動。編號由旅行推出來，按兩次不會變成兩個 */
async function toCalendar(app, t) {
  const { rpc } = await import('../social/net.mjs');
  try {
    const r = await rpc('mini_put', { p_room: app.room.id, p_app: 'calendar', p_kind: 'event', p_id: kin(t.id, 0x3c0001), p_item: { title: t.title, due: new Date(dayMs(t, 1)).toISOString(), data: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, allDay: true, start: t.data.from, end: t.data.to > t.data.from ? t.data.to : null, place: t.data.dest || null } }, p_ver: null });
    app.toast(r.again ? '日程裡已經有這趟了' : '放進共同日程了', { action: { label: '去看看', run: () => app.open('calendar', r.item.id) } });
  } catch (e) { app.stage.fail(e); }
}

export default {
  async open(app, item) {
    await css(import.meta.url, './travel.css');
    const x = item && app.store.get(item), trip = x && (x.kind === 'trip' ? x : app.store.get(x.parent));
    shelf(app); if (trip) openTrip(app, trip.id, x === trip ? {} : { item: x.id }); else if (item) app.toast('這個已經不在了');
  },
  brief(app) {
    const now = app.store.now(), list = app.store.list('trip').filter((t) => ['now', 'soon'].includes(phase(t, now))).sort((a, b) => dayMs(a, 1) - dayMs(b, 1)), t = list[0]; if (!t) return '';
    const n = nextUp(app, t, now); return n ? '下一站 ' + (n.stop.data.at ? n.stop.data.at + ' ' : '') + n.stop.title : (t.title || t.data.dest) + '，' + whenText(t, now);
  }
};
