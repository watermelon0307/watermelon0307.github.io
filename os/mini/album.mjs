// 共同相冊：一本一本的相片書。照片照拍攝的日子排，有大有小、不裁切；旁邊一條小字是誰放的。
//
// 給其他小程式讀（拼貼、回憶冊、旅行手帳）：
//   album  { title, body: 一行說明, data: { cover: 照片 id, sort: 'new'|'old' } }
//   photo  { parent: 相冊 id, title: 圖說, author: 放的人,
//            data: { blob: 大圖, thumb: 小圖（沒有就用大圖）, w, h, c: '#平均色', taken: '2026-12-14T15:20' 拍攝當地的時間（分天、排序都看它）,
//                    by: 原本傳到聊天的人, msg: 聊天裡的那一則, hash, look, exif } }
//   note   { parent: 照片 id, body }
//   顯示用 album/shot.mjs 的 shot(照片)，或 blobURL(data.thumb || data.blob)。
import { h, icon, btn, iconBtn, textBtn, row, list, section, field, input, area, segmented, empty, name, progress, css, time } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { pick } from '../social/media.mjs';
import { myMark, markCount } from './store.mjs';
import { layout } from './album/layout.mjs';
import { line } from './album/queue.mjs';
import { look } from './album/viewer.mjs';
import { fromChat } from './album/chat.mjs';
import { saveOne, saveMany, post } from './album/out.mjs';
import { shotAt, wall } from './album/photo.mjs';
import { shot, shotCss, by, frozen, mayEdit, ratio, takenAt, dayOf, inOrder, daysText } from './album/shot.mjs';

const MONTH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const GUT = 15, CAP = 24;   // 照片右邊「誰放的」那一條、照片底下圖說那一行

/** 全部的相冊和裡面的照片（還在路上的也算）：最近放過照片的在前面，自己釘住的更前面 */
function books(app, q) {
  const s = app.store, m = new Map(s.list('album').map((a) => [a.id, { a, id: a.id, list: [] }]));
  for (const x of s.list('photo')) m.get(x.parent)?.list.push(x);
  for (const b of m.values()) { b.list.push(...q.list(b.id)); b.list.sort(inOrder); b.last = b.list.reduce((t, x) => Math.max(t, x.made), b.a.made); }
  return [...m.values()].sort((a, b) => !!myMark(b.a, 'star') - !!myMark(a.a, 'star') || b.last - a.last);
}
const cover = (b) => b.list.find((x) => x.id === b.a.data.cover) || b.list[0] || null;
const range = (l) => (l.length ? daysText(dayOf(l[0]), dayOf(l[l.length - 1])) : '');

// 手機的畫布寬 390，平板直的約 600、橫的 820：欄數和邊距照實際的寬度算，不看裝置
const frame = (v, app) => { const W = v.body.clientWidth || app.stage.root.offsetWidth, mid = W >= 500; return { W, mid, mx: mid ? 32 : 20 }; };
const sized = (v) => { let w = 0; const o = new ResizeObserver(() => { if (v.body.clientWidth !== w) { w = v.body.clientWidth; v.redraw(); } }); o.observe(v.body); v.on(() => o.disconnect()); };

// ---------- 書架：最近的一本放大，書名直著寫在照片旁邊 ----------
function shelf(app, q) {
  const s = app.store;
  return app.page((v) => {
    v.title('共同相冊', { sub: app.room.title }); v.el.classList.add('album-view'); v.on(q.on(() => v.redraw())); sized(v);
    const still = frozen(app);
    v.right(app.more(() => [!still && { icon: 'book', label: '新的一本', run: () => edit(app, q, null).then((id) => id && book(app, q, id)) }, !still && { icon: 'messages', label: '從聊天拿照片', run: async () => { const id = await where(app, q, { title: '放進哪一本' }); if (id) { book(app, q, id); fromChat(app, q, id); } } }, { icon: 'database', label: '共享空間', run: () => space(app) }]));
    const put = async () => { const files = await pick({ multi: true }); if (!files.length || !v.alive) return; const id = await where(app, q, { files }); if (id) { q.add(id, files); book(app, q, id); } };
    v.draw(() => {
      const all = books(app, q), { mid } = frame(v, app); strip(v, app, q, still ? [] : [btn('放照片', app.run(put), { kind: 'main', icon: 'image-plus' })]);
      if (!all.length) return none('第一頁', '還沒有相冊', still ? '你們已經不是好友，不能再放照片。' : '挑幾張照片放進來，就是第一本。');
      const [first, ...rest] = all, cols = Array.from({ length: mid ? 3 : 2 }, (_, i) => ({ h: i * 52 % 104, list: [] }));
      for (const b of rest) { const c = cols.reduce((a, x) => (x.h < a.h - 1 ? x : a)); c.list.push(b); c.h += 160 / near(ratio(cover(b) || { data: {} })) + 74; }
      if (!still) cols.reduce((a, x) => (x.h < a.h - 1 ? x : a)).list.push(null);
      return [plate(first), h('div.album-shelf', cols.map((c, i) => h('div.col', { key: i, style: { paddingTop: i % 2 ? '52px' : null } }, c.list.map((b) => (b ? small(b) : blank())))))];
    });
    const near = (r) => Math.min(1.5, Math.max(.74, r));
    const plate = (b) => { const x = cover(b), r = x ? Math.min(1.7, Math.max(.8, ratio(x))) : 1.4;
      return h('button.album-hero', { key: b.id, onclick: () => book(app, q, b.id), 'aria-label': b.a.title + '，' + b.list.length + ' 張' }, h('span.t', { 'data-no-hans': '' }, b.a.title), h('span.im', { style: { aspectRatio: String(r) } }, x ? shot(x, true) : corners()), h('span.m', b.list.length ? h('time', range(b.list)) : h('time', '還沒有照片'), b.list.length ? h('span', h('b', b.list.length), '張') : null)); };
    const small = (b) => { const x = cover(b);
      return h('button.album-small', { key: b.id, onclick: () => book(app, q, b.id), 'aria-label': b.a.title + '，' + b.list.length + ' 張' }, h('span.im', { style: { aspectRatio: String(x ? near(ratio(x)) : 1.25) } }, x ? shot(x) : corners()), h('b.t', { 'data-no-hans': '' }, b.a.title), h('span.m', b.list.length ? h('time', range(b.list)) : h('time', '還沒有照片'), b.list.length ? h('span', h('b', b.list.length), '張') : null)); };
    const blank = () => h('button.album-small.new', { key: 'new', onclick: () => edit(app, q, null).then((id) => id && book(app, q, id)) }, h('span.im', { style: { aspectRatio: '1.25' } }, corners(), icon('plus')), h('b.t', '新的一本'));
  });
}
/** 還沒放照片的位置：四個相片角 */
const corners = () => h('span.album-corners', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
const none = (page, title, text) => h('div.album-none', { key: 'none' }, h('div.album-leaf', corners(), h('span', page)), h('h2', title), text ? h('p', text) : null);

// ---------- 翻開一本 ----------
function book(app, q, id, o = {}) {
  const s = app.store, still = frozen(app); let on = null;   // on：選取中的照片，null＝沒有在選
  return app.page((v) => {
    const memo = new Map(); let shown = '', plan = null, hold = null, held = false, label = '';
    v.title(s.get(id)?.title || '相冊', { big: true }); v.el.classList.add('album-view', 'album-book'); v.on(q.on(() => v.redraw()));
    const mine = () => books(app, q).find((b) => b.id === id), seq = () => { const b = mine(); return b ? arrange(b).flatMap((d) => d.list) : []; };
    // 旅行那種一次放完的從第一天翻起；放了好幾個月的，最近的放前面。也可以自己定，兩個人看到的順序一樣
    const arrange = (b) => { const days = []; for (const x of b.list) { const k = dayOf(x); if (days.at(-1)?.k !== k) days.push({ k, list: [] }); days.at(-1).list.push(x); } const long = days.length > 1 && time.fromKey(days.at(-1).k) - time.fromKey(days[0].k) > 45 * 864e5; return (b.a.data.sort || (long ? 'new' : 'old')) === 'new' ? days.reverse() : days; };
    const see = (x, more) => look(app, { list: seq, id: x.id, menu, save: (y) => saveOne(app, y, s.get(id)?.title), send: still ? null : send, ...more });
    const send = (x, anchor) => app.stage.menu(anchor, [{ icon: 'image', label: '發這張照片', run: () => post(app, [x]).catch((e) => app.stage.fail(e)) }, { icon: 'messages', label: '發一張卡片', sub: '點了會打開這張和底下的話', run: () => app.share(x, x.title || s.get(id)?.title).catch((e) => app.stage.fail(e)) }]);
    const menu = (x, view) => [mayEdit(app, x) && { icon: 'pencil', label: x.title ? '改圖說' : '寫圖說', run: () => caption(app, x) }, mayEdit(app, x) && { icon: 'calendar', label: '改日期', run: () => redate(app, x) }, !still && { icon: 'image', label: s.get(id)?.data.cover === x.id ? '現在是封面' : '當封面', disabled: s.get(id)?.data.cover === x.id, run: () => s.save(id, { data: { cover: x.id } }).then(() => app.toast('換好封面了'), (e) => app.stage.fail(e)) }, mayEdit(app, x) && { icon: 'folder', label: '搬到別本', run: () => move(app, q, [x], id) }, mayEdit(app, x) && { icon: 'trash', label: '刪掉', bad: true, run: () => { if (seq().length < 2) view.close(); drop(app, [x]); } }, still && { icon: 'download', label: '存下來', run: app.run(() => saveOne(app, x, s.get(id)?.title)) }];

    // ---------- 選取 ----------
    const pickMode = (first) => { on = new Set(first ? [first] : []); head(); v.redraw(); }, endPick = () => { on = null; head(); v.redraw(); };
    const flip = (x) => { if (on.has(x.id)) on.delete(x.id); else on.add(x.id); v.redraw(); };
    const head = () => v.right(on ? textBtn('取消', endPick) : [iconBtn('play', '自己播', () => { const l = seq(); if (l.length) see(l[0], { play: true }); }), iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, [
      { icon: 'square-check', label: '選照片', run: () => pickMode() }, !still && { icon: 'pencil', label: '相冊的名字和順序', run: () => edit(app, q, s.get(id)) }, !still && { icon: 'image', label: '選封面', run: () => covers(app, q, id) },
      !still && { icon: 'pin', label: myMark(s.get(id), 'star') ? '不用放最前面' : '放在最前面', sub: '只影響你自己看到的', run: () => s.mark(id, 'star', !myMark(s.get(id), 'star')).catch((e) => app.stage.fail(e)) }, !still && { icon: 'send', label: '發到聊天', run: () => app.share(s.get(id)).catch((e) => app.stage.fail(e)) }]))]);
    const add = async () => { const files = await pick({ multi: true }); if (files.length) q.add(id, files); };
    const tools = (b) => { const l = b.list.filter((x) => on.has(x.id) && !x.pending), n = l.length, one = (glyph, label, run, bad) => h('button', { disabled: !n, class: bad && 'bad', onclick: run }, icon(glyph), h('span', label));
      return h('div.album-tools', { key: 'tools' }, h('p', n ? '選了 ' + n + ' 張' : '點照片來選', b.list.length > n && textBtn('全部選', () => { on = new Set(b.list.filter((x) => !x.pending).map((x) => x.id)); v.redraw(); })), h('div.r', one('download', '存下來', app.run(async () => { if (n === 1) await saveOne(app, l[0], b.a.title); else await saveMany(app, l, b.a.title); endPick(); })), still ? null : one('send', '發到聊天', app.run(async () => { if (n > 9) app.toast('一次發前 9 張'); await post(app, l); endPick(); })), still ? null : one('folder', '搬到別本', app.run(async () => { if (await move(app, q, l, id)) endPick(); })), still ? null : one('trash', '刪掉', app.run(async () => { await drop(app, l); endPick(); }), true))); };

    // ---------- 版面 ----------
    const measure = () => { const { W, mx, mid } = frame(v, app), H = app.stage.root.offsetHeight; return { x: mx, w: W - 2 * mx + GUT, g: GUT, v: mid ? 12 : 9, min: mid ? 120 : 92, tall: Math.min(W * (mid ? .86 : 1.32), H * .64), most: mid ? 6 : 5 }; };
    // 每一天算一次就記住：照片、圖說有沒有、畫面寬度都沒變就不用重算
    const pages = (days, m) => { let y = 0; const blocks = [], heads = [];
      for (const d of days) {
        const key = m.w + '|' + d.list.map((x) => x.id + (x.title ? 1 : 0) + Math.round(ratio(x) * 100)).join(); let l = memo.get(d.k); if (l?.key !== key) memo.set(d.k, l = { key, blocks: layout(d.list.map((x) => ({ r: ratio(x), cap: x.title ? CAP : 0 })), { ...m, seed: +d.k.slice(-2) }) });
        heads.push({ y, d }); y += 76;
        for (const b of l.blocks) { blocks.push({ y, h: b.h, boxes: b.boxes, list: d.list }); y += b.h + m.v; } y += 44;
      } return { blocks, heads, h: Math.max(0, y - 20) }; };
    const near = () => { if (!plan) return null; const box = v.inner.querySelector('.album-pages'), base = box ? box.offsetTop : 260, a = v.body.scrollTop - base - 1100, z = v.body.scrollTop - base + (v.body.clientHeight || 844) + 1100; return { a, z }; };
    const visible = () => { const { a, z } = near(); return { blocks: plan.blocks.filter((b) => b.y + b.h > a && b.y < z), heads: plan.heads.filter((d) => d.y + 100 > a && d.y < z) }; };
    v.body.addEventListener('scroll', () => { if (!plan) return; const w = visible(), k = w.blocks[0]?.y + '-' + w.blocks.length; if (k !== shown) v.redraw(); }, { passive: true });
    sized(v);

    const tap = (x) => { if (held) { held = false; return; } if (on) { if (!x.pending) flip(x); } else see(x); };
    // 按著不放就開始選（手機上比找選單快）
    const press = (x) => ({ onpointerdown: (e) => { if (on || x.pending || e.button) return; const at = [e.clientX, e.clientY]; clearTimeout(hold?.t); held = false; hold = { at, t: setTimeout(() => { held = true; hold = null; pickMode(x.id); navigator.vibrate?.(8); }, 430) }; }, onpointermove: (e) => { if (hold && Math.hypot(e.clientX - hold.at[0], e.clientY - hold.at[1]) > 8) { clearTimeout(hold.t); hold = null; } }, onpointerup: () => { clearTimeout(hold?.t); hold = null; }, onpointercancel: () => { clearTimeout(hold?.t); hold = null; }, oncontextmenu: (e) => { e.preventDefault(); if (!on && !x.pending) { clearTimeout(hold?.t); held = e.pointerType === 'touch'; pickMode(x.id); } } });
    const figure = (x, b, y, m) => { const wait = x.pending || (x.fresh && x.busy), k = on?.has(x.id), t = takenAt(x);
      return h('figure.album-fig', { key: x.id, class: [wait && 'wait', x.bad && 'bad', on && 'pick', k && 'on'], style: { left: m.x + b.x + 'px', top: y + b.y + 'px', width: b.w + GUT + 'px' } },
        h('button.ph', { style: { width: b.w + 'px', height: b.h + 'px' }, 'aria-pressed': on ? !!k : undefined, 'aria-label': (x.title ? x.title + '，' : '') + by(app, x.author) + '放的，' + time.date(t) + ' ' + time.clock(t), onclick: () => tap(x), ...press(x) }, shot(x, b.w > 210), on && !x.pending ? h('span.so-check', { class: k && 'on' }, icon('check')) : null),
        h('span.by', { style: { height: b.h + 'px' } }, name(by(app, x.author)), markCount(x, 'like') ? icon('heart', 'fill') : null),
        x.title ? h('figcaption', { 'data-no-hans': '' }, x.title) : null); };
    const dayHead = ({ y, d }, m) => { const t = time.fromKey(d.k), [yy, mm, dd] = d.k.split('-').map(Number); return h('header.album-day', { key: 'd' + d.k, style: { top: y + 'px' } }, h('b', String(dd)), h('span', MONTH[mm - 1]), h('span', time.weekday(t)), yy !== new Date().getFullYear() && h('span', String(yy))); };

    v.draw(() => {
      const b = mine(); if (!b) { plan = null; on = null; v.right(); v.foot(); return empty({ icon: 'book', title: '這本相冊刪掉了', text: '刪的人 30 天內可以復原。', action: { label: '看其他相冊', onclick: () => v.close(), kind: 'ghost' } }); }
      if (b.a.title !== label) v.title(label = b.a.title, { big: true });
      if (on) { v.foot(tools(b)); for (const x of on) if (!b.list.some((y) => y.id === x)) on.delete(x); } else strip(v, app, q, still ? [] : [btn('從聊天', () => fromChat(app, q, id), { icon: 'messages', class: 'fit' }), btn('加照片', app.run(add), { kind: 'main', icon: 'image-plus' })]);
      const m = measure(), people = new Map(); for (const x of b.list) people.set(x.author, (people.get(x.author) || 0) + 1);
      const fore = h('div.album-fore', { key: 'fore' }, b.a.body && h('p.say', { 'data-no-hans': '' }, b.a.body), b.list.length ? h('p.when', range(b.list)) : null);
      if (!b.list.length) { plan = null; return [fore, none('空白頁', '還沒有照片', still ? '' : '從手機挑，或把聊天裡傳過的放進來。')]; }
      plan = pages(arrange(b), m); const w = visible(); shown = w.blocks[0]?.y + '-' + w.blocks.length;
      return [fore, h('div.album-pages', { key: 'pages', style: { height: plan.h + 'px' } }, w.heads.map((d) => dayHead(d, m)), w.blocks.flatMap((bk) => bk.boxes.map((x) => figure(bk.list[x.i], x, bk.y, m)))),
        h('dl.album-end', { key: 'end' }, h('dt', '照片'), h('dd', b.list.length + ' 張'), [...people].sort((a, c) => c[1] - a[1]).map(([p, n]) => [h('dt', name(by(app, p))), h('dd', n + ' 張')]), h('dt', '開始'), h('dd', time.fullDate(b.a.made)))];
    });
    head(); v.guard(() => { if (!on) return true; endPick(); return false; });
    if (o.photo) { const x = s.get(o.photo); if (x) queueMicrotask(() => see(x, { notes: o.notes })); }
  });
}

// ---------- 底下那一條：放照片的進度，和按鈕 ----------
function strip(v, app, q, buttons) {
  const f = q.fresh, n = f.all, bad = q.bad.length, busy = q.busy; if (!buttons.length && !busy && !bad) return v.foot(); const text = q.halt ? '先停在這裡' : q.paused ? '暫停了' : q.offline ? '等網路回來再繼續放' : busy ? '正在放 ' + Math.min(n, f.done + 1) + '／' + n : bad + ' 張沒有放成功';
  v.foot(h('div.album-bar', busy || bad ? h('button.album-line', { key: 'line', class: (q.halt || (bad && !busy)) && 'bad', onclick: () => lineSheet(app, q), 'aria-label': text + '，看細節' }, h('span', text), progress(q.done, n, { label: '放照片的進度' }), icon('chevron-right')) : null, h('div.so-btns', { key: 'btns' }, buttons)));
}
function lineSheet(app, q) {
  const s = app.store, l = app.stage.sheet({ title: '正在放的照片', onClose: () => off(), body: () => {
    const f = q.fresh, bad = q.bad;
    if (!q.busy && !bad.length) return h('p.so-lead', '都放好了。');
    return [q.busy ? h('div', { style: { padding: '4px 0 18px' } }, h('p.so-lead', { style: { marginBottom: '12px' } }, q.halt || (q.paused ? '暫停了，放好 ' : '放好 ') + f.done + ' 張，還有 ' + (q.jobs.length - bad.length) + ' 張。關掉這一頁也會繼續放。'), progress(q.done, f.all, { label: '放照片的進度' })) : null,
      bad.length ? section('沒有放成功', list(bad.map((j) => row({ key: j.key || j.id, lead: j.data ? h('span.album-tiny', shot({ data: { ...j.data, blob: j.big, thumb: j.small } })) : null, icon: 'image', title: name(j.src?.name || '照片'), sub: j.error, wrap: true })))) : null];
  } });
  const feet = () => { const bad = q.bad, lost = bad.some((j) => !s.get(j.album)); l.foot(q.busy || bad.length ? [btn(q.busy ? '全部不放了' : '拿掉', async () => { if (q.busy && !await app.stage.confirm({ title: '還沒放的都不放了？', text: '已經放好的不會動。', ok: '不放了', danger: true })) return; q.clear(q.busy); }), lost ? btn('換一本放', async () => { const id = await where(app, q, { title: '改放到哪一本' }); if (id) q.move(id); }, { kind: 'main' }) : bad.length && !q.busy ? btn('再試一次', () => q.retry(), { kind: 'main' }) : q.halt ? btn('再試一次', () => q.pause(false), { kind: 'main' }) : btn(q.paused ? '繼續放' : '先暫停', () => q.pause(!q.paused), { kind: 'main' })] : [btn('關閉', () => l.close(), { block: true })]); };
  const off = q.on(() => { if (l.open) { l.redraw(); feet(); } }); feet();
}

// ---------- 面板 ----------
/** 放進哪一本：選舊的，或開新的一本（名字先照照片的日子想好）。回傳相冊 id */
async function where(app, q, { files, title, not } = {}) {
  let t = '', hint = '例如：週末去海邊'; const s = app.store, all = books(app, q).filter((b) => b.id !== not);
  const l = app.stage.sheet({ title: title || '放 ' + files.length + ' 張照片', body: () => [
    field('新的一本', input({ value: t, max: 40, placeholder: hint, label: '新相冊的名字', oninput: (x) => { t = x; }, onenter: app.run(() => make()) })),
    all.length ? section('或是放進', { class: 'album-into' }, list(all.map((b) => row({ key: b.id, lead: h('span.album-tiny', cover(b) ? shot(cover(b)) : icon('book')), title: name(b.a.title), sub: b.list.length ? b.list.length + ' 張' : '還沒有照片', onclick: () => l.close(b.id) })))) : null], foot: () => btn('開新的一本', app.run(() => make()), { kind: 'main', block: true }) });
  const make = async () => { const n = t.replace(/\s+/g, ' ').trim() || (files ? hint : ''); if (!n) return void app.toast('寫一下相冊的名字'); const p = s.add('album', { title: n }); await p; l.close(p.id); };
  // 名字先想好：看前幾張和最後一張是哪一天拍的
  if (files) Promise.all([...files.slice(0, 6), files.at(-1)].map(async (f) => dayOf({ data: { taken: shotAt(await f.slice(0, 524288).arrayBuffer()) || wall(f.lastModified || Date.now()) } }))).then((d) => { d.sort(); hint = daysText(d[0], d.at(-1)); if (l.open) l.redraw(); }, () => {});
  const r = await l.done; return typeof r === 'string' ? r : null;
}
/** 新增或修改一本。新增時回傳 id */
async function edit(app, q, a) {
  const s = app.store, f = { title: a?.title || '', body: a?.body || '', sort: a?.data.sort || '' };
  const l = app.stage.sheet({ title: a ? '相冊的名字和順序' : '新的一本', focus: !a, body: () => [
    field('名字', input({ value: f.title, max: 40, placeholder: '例如：花蓮三日', label: '相冊的名字', oninput: (t) => { f.title = t; } })), field('寫在第一頁', area({ value: f.body, max: 200, rows: 2, placeholder: '這本裝的是什麼時候的我們', label: '寫在第一頁的話', oninput: (t) => { f.body = t; } })),
    a ? h('div.so-fld.album-two', h('div.lb', '從哪一天翻起'), segmented([['old', '最早'], ['new', '最近']], f.sort || 'old', (x) => { f.sort = x; l.redraw(); }, { label: '順序' })) : null],
  foot: () => [a && mayEdit(app, a) ? btn(null, async () => { if (books(app, q).find((b) => b.id === a.id)?.list.length && !await app.stage.confirm({ title: '刪掉「' + a.title + '」？', text: '裡面的照片和底下的話會一起刪掉。30 天內可以復原。', ok: '刪掉', danger: true })) return; l.close(); try { await s.drop(a.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(a.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } }, { icon: 'trash', kind: 'bad', label: '刪掉這本', class: 'fit' }) : null, btn(a ? '儲存' : '開這一本', app.run(async () => {
    const t = f.title.replace(/\s+/g, ' ').trim(); if (!t) return void app.toast('寫一下相冊的名字');
    if (a) { await s.save(a.id, { title: t, body: f.body.trim(), ...(f.sort ? { data: { sort: f.sort } } : {}) }); l.close(a.id); } else { const p = s.add('album', { title: t, body: f.body.trim() }); await p; l.close(p.id); }
  }), { kind: 'main' })] });
  const r = await l.done; return typeof r === 'string' ? r : null;
}
async function covers(app, q, id) {
  const s = app.store; let n = 60; const all = () => books(app, q).find((b) => b.id === id)?.list.filter((x) => !x.pending) || [];
  if (!all().length) { app.toast('先放幾張照片，再來選封面'); return; }
  const l = app.stage.sheet({ title: '選封面', full: true, body: () => { const p = all(), now = s.get(id)?.data.cover || p[0]?.id; return [h('div.album-covers', p.slice(0, n).map((x) => h('button.album-pick', { key: x.id, class: x.id === now && 'on', 'aria-pressed': x.id === now, 'aria-label': (x.title || time.date(takenAt(x))) + '，當封面', onclick: app.run(async () => { await s.save(id, { data: { cover: x.id } }); l.close(); app.toast('換好封面了'); }) }, shot(x), x.id === now ? h('span.so-check.on', icon('check')) : null))), p.length > n && h('div', { style: { padding: '18px 0 0', textAlign: 'center' } }, btn('再多一些', () => { n += 60; l.redraw(); }))]; } });
}
async function caption(app, x) {
  const t = await app.stage.ask({ title: x.title ? '改圖說' : '寫圖說', value: x.title, placeholder: '這一刻是什麼', max: 120, multi: true }); if (t == null || t === x.title) return;
  try { await app.store.save(x.id, { title: t.replace(/\s+/g, ' ') }); } catch (e) { app.stage.fail(e); }
}
async function redate(app, x) {
  const t = await app.stage.ask({ title: '什麼時候拍的', type: 'datetime-local', value: String(x.data.taken || wall(x.made)).slice(0, 16), label: '日期和時間', allowEmpty: false }); if (t == null) return;
  try { await app.store.save(x.id, { data: { taken: t.slice(0, 16) } }); } catch (e) { app.stage.fail(e); }
}
/** 只動得了自己放的（管理者都可以）；別人的跳過，說清楚 */
const allowed = (app, l) => { const ok = l.filter((x) => mayEdit(app, x)); if (!ok.length) throw Object.assign(new Error('這些是別人放的，只有放的人或管理者可以動。'), { code: 'NOT_MINE' }); return ok; };
const batch = async (l, fn) => { let bad = null, n = 0; for (let i = 0; i < l.length; i += 4) for (const r of await Promise.allSettled(l.slice(i, i + 4).map(fn))) { if (r.status === 'fulfilled') n++; else bad ||= r.reason; } if (bad && !n) throw bad; return n; };
async function move(app, q, l, from) {
  try {
    const ok = allowed(app, l), to = await where(app, q, { title: '搬 ' + ok.length + ' 張到', not: from }); if (!to) return false; const n = await batch(ok, (x) => app.store.save(x.id, { parent: to }));
    app.toast('搬了 ' + n + ' 張到「' + (app.store.get(to)?.title || '') + '」' + (ok.length < l.length ? '，別人放的 ' + (l.length - ok.length) + ' 張沒動' : ''), { action: { label: '復原', run: () => batch(ok, (x) => app.store.save(x.id, { parent: from })).catch((e) => app.stage.fail(e)) } }); return true;
  } catch (e) { app.stage.fail(e); return false; }
}
async function drop(app, l) {
  try {
    const ok = allowed(app, l), n = await batch(ok, (x) => app.store.drop(x.id));
    app.toast('刪掉了 ' + n + ' 張' + (ok.length < l.length ? '，別人放的 ' + (l.length - ok.length) + ' 張沒動' : ''), { action: { label: '復原', run: () => batch(ok, (x) => app.store.restore(x.id)).catch((e) => app.stage.fail(e)) } });
  } catch (e) { app.stage.fail(e); }
}
async function space(app) {
  let r = null, err = ''; const FULL = 200, l = app.stage.sheet({ title: '共享空間', body: () => (r ? [h('p.album-space', h('b', (r.bytes / 1048576).toFixed(r.bytes > 1e7 ? 0 : 1)), h('span', 'MB，上限 ' + FULL + ' MB')), progress(r.bytes / 1048576, FULL, { label: '用掉的空間' }), h('p.so-lead', { style: { marginTop: '16px' } }, '這個聊天室所有小程式的照片和錄音都算在這裡。刪掉的東西過幾天會自動清掉，空間就還回來。每人每天大約能放 100 張。')] : h('p.so-lead', err || '正在看…')) });
  try { r = await rpc('mini_apps', { p_room: app.room.id }); } catch { err = '現在看不到，檢查網路再試一次。'; } if (l.open) l.redraw();
}

export default {
  async open(app, item) {
    await Promise.all([shotCss(), css(import.meta.url, './album.css')]); const s = app.store, q = line(s); let busy = q.busy;
    // 整批放完說一聲（不管現在在看哪一頁）
    app.on(q.on(() => { const f = q.fresh; if (busy && !q.busy && (f.done || f.same)) app.toast((f.done ? f.done + ' 張都放好了' : '沒有新的照片') + (f.same ? '，' + f.same + ' 張本來就在相冊裡' : '') + (q.bad.length ? '，' + q.bad.length + ' 張沒有成功' : '')); busy = q.busy; }));
    shelf(app, q); if (!item) return;
    let x = s.get(item); const note = x?.kind === 'note'; if (note) x = s.get(x.parent);
    if (x?.kind === 'album') book(app, q, x.id); else if (x?.kind === 'photo' && s.get(x.parent)) book(app, q, x.parent, { photo: x.id, notes: note }); else app.toast('這張照片已經不在了');
  },
  brief(app) { const l = app.store.list('photo'), a = l.length && app.store.get(l.reduce((m, x) => (x.made > m.made ? x : m)).parent); return a ? a.title + '，' + l.filter((x) => x.parent === a.id).length + ' 張' : ''; }
};
