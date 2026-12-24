// 好友足跡：一件事的那一頁，和「記一步」「留下腳印」的面板。
import { h, svg, icon, btn, iconBtn, field, input, area, chips, empty, pic, time } from '../../social/kit.mjs';
import { blobURL, putBlob, pickPhotos } from '../../social/media.mjs';
import { prefs, rpc } from '../../social/net.mjs';
import { pickPeople } from '../parts.mjs';
import { dice } from './art.mjs';
import { call, callName, commit, form, toss } from './common.mjs';
import { sole, SOLES } from './soles.mjs';
import { plant, token, SEASONS } from './plants.mjs';
import { dateOf, msOf, full, season, stepsOf, printsOf, printOf, whoOf, soleOf, myShoe, leaves, leave, toneOf, placesOf, startOf, isDate, waitingOffers, accept, skip, FROM } from './steps.mjs';

const f1 = (n) => +n.toFixed(1), clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
export const photoOf = (p, o = {}) => pic(() => blobURL(p.id), { key: p.id, ratio: o.ratio, alt: o.alt || '照片', onclick: o.onclick, class: ['trail-pic', o.class] });
const see = (app, photos, at = 0) => app.stage.viewer(photos.map((p) => ({ src: () => blobURL(p.id), text: p.text })), at);
/** 離開聊天室的人只剩「已離開的成員」 */
export const nameFor = (app, id) => callName(app, id);

// ---------- 面板裡共用的 ----------
const shoes = (app, value, set) => h('div.trail-shoes', { key: 'shoes', role: 'radiogroup', 'aria-label': '我的鞋', class: toneOf(app, app.me), ref: (el) => { if (el.dataset.got) return; el.dataset.got = '1'; requestAnimationFrame(() => { const on = el.querySelector('[aria-checked="true"]'); if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }); } }, SOLES.map(([k, n]) => h('button', { key: k, role: 'radio', 'aria-checked': k === value, onclick: () => set(k) }, sole(k, { h: 62 }), h('span', n))));
/** 一張照片：box.now＝剛挑的，box.old＝存著的 */
const photoField = (app, box, label, l) => h('div.trail-snap', { key: 'snap' }, box.now || box.old ? [h('span.im', { key: 'im' }, box.now ? h('img', { src: box.now.data, alt: '' }) : pic(() => blobURL(box.old.id), { key: box.old.id, alt: '照片' })), btn('換一張', pickFor(app, box, l), { small: true, key: 'c' }), btn('拿掉', () => { box.now = null; box.old = null; box.gone = true; l.redraw(); }, { small: true, kind: 'text', key: 'x' })] : btn(label, pickFor(app, box, l), { icon: 'image-plus', kind: 'soft', key: 'p' }));
const pickFor = (app, box, l) => app.run(async () => { const [p] = await pickPhotos({ multi: false, side: 1440, bytes: 430000 }); if (!p) return; box.now = p; l.redraw(); });
/** 送出去之後記得編號：存檔失敗再按一次，不會重傳 */
async function photoValue(app, box) { if (box.now) { box.now.id ||= await putBlob(app.room.id, box.now.data, '足跡'); return { id: box.now.id, w: box.now.w, h: box.now.h }; } return box.gone ? null : undefined; }

/** 記一步，或改一件事。x 沒給就是新的；preset 可以先填好日期、地點 */
export function editStep(app, x, preset = {}) {
  const today = time.dayKey(app.store.now()), box = { old: x?.data.photo || null, now: null, gone: false }, base = x ? { title: x.title, date: dateOf(x), to: x.data.to || null, place: x.data.place || '', who: whoOf(app, x) } : { title: '', date: today, to: null, place: '', who: app.room.people.map((p) => p.id), say: '', sole: myShoe(app), ...preset };
  const known = placesOf(stepsOf(app.store)).slice(0, 6).map((p) => p.name); let two = !!base.to;
  return form(app, {
    key: 'trail:' + (x?.id || 'new:' + app.room.id), title: x ? '改這件事' : '記一步', ok: x ? '儲存' : '留在路上', focus: x ? false : 'input', base,
    fields: (f, l, set) => [
      field('做了什麼', input({ value: f.title, max: 60, placeholder: '一起去看夜景', label: '做了什麼', key: 'title', oninput: (t) => set({ title: t }) })),
      h('div.trail-dates', { key: 'dates' }, field(two ? '第一天' : '哪一天', f.date.length === 7 ? input({ type: 'month', value: f.date, max: today.slice(0, 7), label: '哪個月', key: 'm', onchange: (t) => t && set({ date: t }) }) : input({ type: 'date', value: f.date, max: today, label: two ? '第一天' : '哪一天', key: 'd', onchange: (t) => t && set({ date: t }) })), two ? field('最後一天', input({ type: 'date', value: f.to || f.date, min: f.date, max: today, label: '最後一天', key: 'to', onchange: (t) => set({ to: t || null }) })) : h('button.trail-more', { key: 'more', onclick: () => { two = true; set({ to: f.to || f.date }, true); } }, '不只一天')),
      field('在哪裡', input({ value: f.place, max: 40, placeholder: '淡水河邊', label: '在哪裡', key: 'place', oninput: (t) => set({ place: t }), onchange: () => l.redraw() })),
      !f.place && known.length ? h('div', { key: 'known' }, chips(known.map((p) => [p, p]), null, (p) => p && set({ place: p }, true), { line: true, label: '去過的地方' })) : null,
      app.room.direct ? null : field('那天有誰', pickPeople(app.room, f.who, (who) => set({ who }, true))),
      h('div.so-fld', { key: 'photo' }, photoField(app, box, '放一張照片', l)),
      x ? null : [h('h3.trail-h', { key: 'mine' }, '我的腳印'), shoes(app, f.sole, (k) => set({ sole: k }, true)), field(null, area({ value: f.say, max: 1000, rows: 2, placeholder: '那天記得最清楚的是什麼', label: '想說的話', key: 'say', oninput: (t) => set({ say: t }) }))]
    ],
    save: async (f, b) => {
      const title = clean(f.title); if (!title) throw new Error('寫一下做了什麼。'); if (!isDate(f.date)) throw new Error('選一天。'); if (f.date > today) throw new Error('還沒到的日子，等走過了再記。');
      const to = two && f.to && f.to > f.date ? (f.to > today ? today : f.to) : null, all = app.room.people.length, who = f.who.length && f.who.length < all ? f.who : null, photo = await photoValue(app, box);
      if (x) { const next = { title, date: f.date, to, place: clean(f.place) || null, who }, old = { title: x.title, date: b.date, to: x.data.to || null, place: x.data.place || null, who: x.data.who || null }; if (photo !== undefined) { next.photo = photo; old.photo = x.data.photo || null; } return commit(app, x.id, old, next, { title: '做了什麼', date: '日期', to: '最後一天', place: '地方', who: '有誰', photo: '照片' }); }
      const p = app.store.add('step', { title, data: { date: f.date, to, place: clean(f.place) || null, who, photo: photo || null } }); await p; prefs.set('trail:sole', f.sole);
      if (!who || who.includes(app.me)) await leave(app, p.id, { body: f.say, sole: f.sole }); app.toast('留在路上了');
    }
  });
}
/** 留下我的腳印，或回頭改 */
export function stamp(app, id, done) {
  const x = app.store.get(id); if (!x) return; const old = printOf(app.store, x, app.me), box = { old: old?.data.photo || null, now: null, gone: false };
  return form(app, {
    key: 'trail:print:' + id, title: old ? '改我的腳印' : '留下我的腳印', ok: old ? '儲存' : '踩下去', focus: false, base: { say: old?.body || '', sole: old?.data.sole || myShoe(app) },
    fields: (f, l, set) => [h('p.trail-what', { key: 'what', 'data-no-hans': '' }, h('b', x.title), h('span', full(x))), shoes(app, f.sole, (k) => set({ sole: k }, true)), field(null, area({ value: f.say, max: 1000, rows: 3, placeholder: '那天記得最清楚的是什麼', label: '想說的話', key: 'say', oninput: (t) => set({ say: t }) })), h('div.so-fld', { key: 'photo' }, photoField(app, box, '放一張我拍的', l))],
    extra: (l) => (old ? [btn('收回', async () => { l.forget(); l.close(); await toss(app, old, '收回腳印了'); }, { class: 'fit' })] : []),
    save: async (f) => { const photo = await photoValue(app, box); const p = await leave(app, id, { body: f.say, sole: f.sole, photo }); prefs.set('trail:sole', f.sole); done?.(p); }
  });
}

// ---------- 一件事 ----------
/** 近看的那一段路：左右兩條路邊、長得比較大的植物 */
function ground(W, H, key, seed, half) {
  const d = dice('g' + seed), mid = W / 2, edge = (x) => { let p = `M${f1(x)} -4`; for (let y = -4; y < H; y += 46) p += `C${f1(x + (d() - .5) * 7)} ${y + 16} ${f1(x + (d() - .5) * 7)} ${y + 32} ${f1(x + (d() - .5) * 5)} ${Math.min(H + 4, y + 46)}`; return p; }, a = edge(mid - half), b = edge(mid + half), [k1, k2, k3] = [0, 1, 2].map((i) => SEASONS[key][1][(Math.floor(d() * 3) + i) % 3]);
  const grit = svg('g', { class: 'pd grit' }); for (let i = 0; i < 26; i++) { const x = mid + (d() < .5 ? -1 : 1) * (half * (.72 + d() * .24)); grit.append(svg('circle', { cx: f1(x), cy: f1(d() * H), r: f1(.8 + d()) })); }
  return svg('svg.trail-ground', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: key, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: a + `L${f1(mid + half)} ${H + 4}` + `L${f1(mid + half)} -4Z`, class: 'bed' }), svg('path', { d: a, class: 'pl', 'stroke-width': 1.4 }), svg('path', { d: b, class: 'pl', 'stroke-width': 1.4 }), grit,
    plant(key, seed + 1, { x: mid - half - 34, y: H - 20, s: 1.42, kind: k1 }), plant(key, seed + 2, { x: mid + half + 36, y: H * .56, s: 1.18, kind: k2, flip: true }), W > 480 && plant(key, seed + 3, { x: mid + half + 128, y: H - 12, s: 1.5, kind: k3 }), W > 480 && plant(key, seed + 4, { x: mid - half - 140, y: H * .62, s: 1.24, kind: k3, flip: true }));
}
const memo = new Map(), cached = (k, make) => { if (!memo.has(k)) { memo.set(k, make()); if (memo.size > 12) memo.delete(memo.keys().next().value); } return memo.get(k); };

export function openStep(app, id) {
  const s = app.store;
  return app.page((v) => {
    const ui = { fresh: null }; let W = 0; const width = () => Math.min(v.body.clientWidth || 390, 720), sized = new ResizeObserver(() => { if (width() !== W) v.redraw(); }); sized.observe(v.body); v.on(() => sized.disconnect()); v.el.classList.add('trail-one');
    const put = () => stamp(app, id, (p) => { ui.fresh = p.id; v.redraw(); setTimeout(() => { ui.fresh = null; }, 900); });
    const leaf = app.run(async (p, has) => { await s.mark(p.id, 'like', has ? null : true); });
    v.title(''); v.right(iconBtn('more', '更多', (e) => { const x = s.get(id); if (x) app.stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改這件事', run: () => editStep(app, x) }, { icon: 'send', label: '發到聊天', run: () => app.share(x, x.title).catch((q) => app.stage.fail(q)) }, (x.author === app.me || app.lead) && { icon: 'trash', label: '刪掉', bad: true, run: () => remove(app, x, v) }]); }));
    v.draw(() => {
      const x = s.get(id); if (!x) { v.foot(); return s.loaded ? empty({ icon: 'footprints', title: '這件事已經不在路上了', text: '寫的人把它拿掉了。', action: { label: '回到路上', onclick: () => v.close(), kind: 'ghost' } }) : null; }
      W = width(); const all = printsOf(app, x), n = all.length, key = season(x), mine = all.find((p) => p.id === app.me), missing = all.filter((p) => !p.print && !p.gone && p.id !== app.me), done = all.filter((p) => p.print);
      const per = n <= 4 ? n : Math.min(5, Math.ceil(n / Math.ceil(n / 4))), rows = Math.ceil(Math.min(n, 15) / per), hh = n <= 2 ? 172 : n === 3 ? 138 : n === 4 ? 116 : rows === 2 ? 104 : 78, half = Math.min(W / 2 - 58, n <= 2 ? 112 : 137), H = Math.max(286, 74 + rows * (hh + 34)), out = all.slice(0, 15);
      const photos = [x.data.photo && { ...x.data.photo, text: x.title }, ...done.filter((p) => p.print.data.photo).map((p) => ({ ...p.print.data.photo, text: (p.id === app.me ? '我' : app.room.nameOf(p.id)) + '拍的' }))].filter(Boolean), look = (pid) => see(app, photos, Math.max(0, photos.findIndex((p) => p.id === pid)));
      if (mine && !mine.print) v.foot(btn('留下我的腳印', put, { kind: 'main', block: true, icon: 'footprints' })); else v.foot();
      return [
        h('div.trail-near', { key: 'near', class: key, style: { height: H + 'px' } }, cached([W, H, half, key, x.id].join('|'), () => ground(W, H, key, x.id, half)),
          h('ul.feet', { style: { '--per': per, width: half * 2 - 8 + 'px' }, class: n > 2 && 'many' }, out.map((p, i) => {
            const right = i % 2 === 1, k = p.print ? soleOf(p.print, p.id) : 'none', got = p.print ? leaves(p.print) : [], has = got.some((m) => m.p === app.me), tilt = { '--a': (n > 2 ? 0 : right ? 5 : -5) + 'deg', '--dy': (n > 2 ? (i % per) % 2 ? 6 : 0 : right ? -9 : 9) + 'px' }, who = call(app, p.id);
            const inner = [h('span.f', { class: [toneOf(app, p.id), p.print?.id === ui.fresh && 'fresh'], style: tilt }, sole(k, { h: hh, right }), !p.print && p.id === app.me && icon('plus', 24), got.slice(0, 3).map((m, j) => h('i.lf', { key: m.p, class: 'n' + j }, token(key, n > 2 ? 24 : 32)))), h('span.nm', { 'data-no-hans': '' }, who)];
            return h('li', { key: p.id }, !p.print ? (p.id === app.me ? h('button', { onclick: put, 'aria-label': '留下我的腳印' }, inner) : h('span.b', inner)) : p.id === app.me ? h('button', { onclick: put, 'aria-label': '改我的腳印' }, inner) : h('button', { 'aria-pressed': has, onclick: () => leaf(p.print, has), 'aria-label': (has ? '拿走放在' : '放一片葉子在') + who + '腳印旁邊' + (has ? '的葉子' : '') }, inner));
          }))),
        h('header.trail-title', { key: 'title' }, h('p.when', h('b', dateOf(x).replace(/-0?/g, '.')), dateOf(x).length === 10 && h('span', x.data.to && x.data.to > dateOf(x) ? '到 ' + x.data.to.slice(5).replace(/^0/, '').replace(/-0?/, '.') : time.weekday(msOf(dateOf(x))))), h('h2', { 'data-no-hans': '' }, x.title), (x.data.place || FROM[x.data.from]) && h('p.at', x.data.place && h('span', { 'data-no-hans': '' }, '在' + x.data.place), FROM[x.data.from] && x.data.item && h('button', { onclick: () => app.open(x.data.from, x.data.item) }, '看' + FROM[x.data.from][0] + '的那一頁', icon('chevron-right', 14)))),
        x.data.photo && h('div.trail-big', { key: 'big' }, photoOf(x.data.photo, { ratio: Math.max(.8, Math.min(1.9, x.data.photo.w / x.data.photo.h || 1.5)), alt: x.title, onclick: () => look(x.data.photo.id) })),
        done.length ? h('ol.trail-words', { key: 'words' }, done.map((p) => {
          const q = p.print, got = leaves(q), has = got.some((m) => m.p === app.me), me = p.id === app.me;
          return h('li', { key: q.id }, h('span.s', { class: toneOf(app, p.id) }, sole(soleOf(q, p.id), { h: 44, right: all.indexOf(p) % 2 === 1 })), h('div', h('p.who', { 'data-no-hans': '' }, call(app, p.id)), q.body ? h('p.txt', { 'data-no-hans': '' }, q.body) : h('p.quiet', '留了腳印，沒有寫字'), q.data.photo && photoOf(q.data.photo, { ratio: Math.max(.8, Math.min(1.9, q.data.photo.w / q.data.photo.h || 1.5)), alt: call(app, p.id) + '拍的', onclick: () => look(q.data.photo.id) }),
            h('p.act', me ? h('button', { onclick: put }, icon('pencil', 15), q.body ? '改' : '寫一句') : h('button', { 'aria-pressed': has, onclick: () => leaf(q, has) }, token(key, 20), has ? '放了一片葉子' : '放一片葉子'), got.length > (has ? 1 : 0) && h('span', me ? got.map((m) => app.room.nameOf(m.p)).slice(0, 3).join('、') + (got.length > 3 ? '等 ' + got.length + ' 個人' : '') + '放了葉子' : '共 ' + got.length + ' 片'))));
        })) : null,
        missing.length ? h('div.trail-wait', { key: 'wait' }, h('p', { 'data-no-hans': '' }, missing.slice(0, 4).map((p) => app.room.nameOf(p.id)).join('、') + (missing.length > 4 ? '等 ' + missing.length + ' 個人' : '') + '還沒留腳印'), btn('發到聊天提醒', app.run(async () => { await app.share(x, '「' + x.title + '」還差你的腳印'); }), { small: true, icon: 'send' })) : null
      ];
    });
  });
}
async function remove(app, x, v) {
  const others = printsOf(app, x).filter((p) => p.print && p.id !== app.me && p.print.body).length;
  if (others && !await app.stage.confirm({ title: '刪掉這件事？', text: '別人寫在上面的話也會一起不見。', ok: '刪掉', danger: true })) return;
  if (await toss(app, x, '從路上拿掉了')) { if (x.data.from && x.data.item) skip(app, [x.data.from + ':' + x.data.item]); if (v.alive) v.close(); }
}

// ---------- 其他小程式裡的 ----------
export function offerSheet(app, found) {
  const off = new Set(); let busy = '';
  const l = app.stage.sheet({
    title: '這些也一起做過', full: found.length > 5,
    body: () => { const left = waitingOffers(app, found); return left.length ? [h('p.trail-note', { key: 'n' }, '勾起來的放上這條路，順便留下你的腳印。沒勾的之後不會再問。'), h('ul.trail-picks', { key: 'l' }, left.map((o) => h('li', { key: o.id }, h('button', { role: 'checkbox', 'aria-checked': !off.has(o.id), onclick: () => { off.has(o.id) ? off.delete(o.id) : off.add(o.id); l.redraw(); feet(); } }, h('span.c', icon('check', 15)), h('span.t', h('b', { 'data-no-hans': '' }, o.title), h('small', { 'data-no-hans': '' }, [dayText(o), o.place && '在' + o.place].filter(Boolean).join('，'))), h('span.s', FROM[o.app][0])))))] : h('p.trail-note', { key: 'e' }, '都處理好了。'); }
  });
  const feet = () => { const left = waitingOffers(app, found), on = left.filter((o) => !off.has(o.id)); l.foot(btn(busy || (on.length ? '放上 ' + on.length + ' 件' : left.length ? '都不用' : '好'), app.run(async () => {
    if (busy) return; skip(app, left.filter((o) => off.has(o.id)).map((o) => o.id)); let done = 0;
    try { for (const o of on.reverse()) { busy = '正在放第 ' + (done + 1) + ' 件'; feet(); await accept(app, o); done++; } } finally { busy = ''; feet(); l.redraw(); } l.close(); if (done) app.toast('放上 ' + done + ' 件了');
  }), { kind: on.length ? 'main' : 'ghost', disabled: !!busy })); };
  feet(); return l;
}
const dayText = (o) => full({ data: { date: o.date, to: o.to }, made: 0 });

/** 從哪一天開始算 */
export function startSheet(app) {
  const now = startOf(app), made = time.dayKey(Date.parse(app.room.info.created_at) || Date.now()), today = time.dayKey(app.store.now()); let key = now;
  const l = app.stage.sheet({ title: '從哪一天開始算', focus: false, body: () => [h('p.trail-note', { key: 'n' }, app.room.direct ? '認識的那天，或任何你們覺得是開始的日子。兩個人看到的一樣。' : '群組成立的那天，或你們第一次見面的日子。每個人看到的一樣。'), field('第 1 天', input({ type: 'date', value: key, max: today, label: '第 1 天', key: 'd', onchange: (t) => { if (t) key = t; } })), h('button.trail-more', { key: 'b', onclick: () => { key = made; l.redraw(); } }, app.room.direct ? '用加好友的那天，' + time.fullDate(msOf(made)) : '用群組建立的那天，' + time.fullDate(msOf(made)))],
    foot: (l) => btn('就從這天', app.run(async () => { if (!isDate(key) || key > today) throw new Error('選一個已經過去的日子。'); const first = stepsOf(app.store).at(-1); await rpc('mini_apps', { p_room: app.room.id, p_action: 'add', p_app: 'trail' }); await app.setConfig({ since: key }); l.close(true); if (first && dateOf(first) < key) app.toast('路上有更早的事，從那天開始算'); }), { kind: 'main' }) });
  return l;
}
