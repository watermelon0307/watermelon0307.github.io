// 一起看的其他頁：排一場、票與座位、散場之後的片尾。
import { h, svg, icon, btn, iconBtn, field, input, area, finder, segmented, chips, list, row, switchRow, section, empty, waiting, broken, time } from '../../social/kit.mjs';
import { rpc, uuid, cache } from '../../social/net.mjs';
import { pick } from '../../social/media.mjs';
import { sendCard } from '../../social/share.mjs';
import { marks, myMark } from '../store.mjs';
import { fileFilm, filmId, reviewId } from '../shelf/film.mjs';
import { ticket, seats, seatName, rowsFor } from './ticket.mjs';
import { REACT, curve, lineOf, notesOf } from './notes.mjs';
import { FILES, lasts } from './hall.mjs';
import { prime } from './screen.mjs';
import { house, inside, openHall, seatOf } from '../cinema.mjs';
import * as film from './film.mjs';
import { same } from '../merge.mjs';

const H = 36e5, tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone, iso = (t) => new Date(t).toISOString();
const reel = () => svg('svg.cinema-can', { viewBox: '-20 -20 40 40', width: 40, height: 40, 'aria-hidden': 'true' }, svg('circle', { r: 18 }), svg('circle', { r: 3 }), [0, 72, 144, 216, 288].map((a) => svg('circle', { r: 4.4, cx: (10.6 * Math.sin(a * Math.PI / 180)).toFixed(1), cy: (-10.6 * Math.cos(a * Math.PI / 180)).toFixed(1), fill: 'none' })));
const names = (app, ids) => { const l = ids.map((p) => (p === app.me ? '你' : app.room.nameOf(p))); return l.length < 2 ? l.join('') : l.slice(0, -1).join('、') + '和' + l.at(-1); };

// ---------- 共同日程 ----------
/** 放進共同日程：開演前半小時提醒。cal 已經有就改時間 */
async function toCalendar(app, x) {
  if (!x.due) return null; const end = x.due + (+x.data.len || 2 * H), id = x.data.cal || uuid(), item = { title: '一起看《' + x.title + '》', due: iso(x.due), state: '', data: { tz: tz(), start: iso(x.due), end: iso(end), place: house(app), remind: [30] } };
  if (!x.data.cal) { await rpc('mini_put', { p_room: app.room.id, p_app: 'calendar', p_kind: 'event', p_id: id, p_item: item, p_ver: null }); return id; }
  const old = (await rpc('mini_get', { p_ids: [id] })).items.find((e) => !e.gone); if (!old) return toCalendar(app, { ...x, data: { ...x.data, cal: null } });
  const r = await rpc('mini_put', { p_room: app.room.id, p_app: 'calendar', p_kind: 'event', p_id: id, p_item: item, p_ver: old.ver }); if (r.conflict) await rpc('mini_put', { p_room: app.room.id, p_app: 'calendar', p_kind: 'event', p_id: id, p_item: item, p_ver: r.item.ver }); return id;
}
const offCalendar = async (app, cal) => { if (!cal) return; const old = (await rpc('mini_get', { p_ids: [cal] })).items.find((e) => !e.gone); if (old) await rpc('mini_put', { p_room: app.room.id, p_app: 'calendar', p_kind: 'event', p_id: cal, p_item: { state: 'canceled' }, p_ver: old.ver }); };
const going = (cal, on) => (cal ? rpc('mini_mark', { p_id: cal, p_kind: 'join', p_value: on ? { s: 'yes' } : null }).catch(() => {}) : null);   // 劃了位就是會到；日程那筆被刪掉也沒關係

// ---------- 排一場 ----------
export function newPage(ctx, id = null) {
  const { app } = ctx, s = app.store, old = id && s.get(id), nid = id || uuid(), keep = cache('cinema.new.' + app.room.id), was = old ? null : keep.get();
  const d = { text: '', title: old?.title || '', src: old?.data.src || null, len: old?.data.len || 0, when: old?.due ? 'at' : 'now', due: old?.due || null, note: old?.body || '', cal: true, card: true, ...(was || {}) }; let bad = '', busy = false, file = null, touched = !!d.title, seq = 0;
  app.push((v) => {
    v.el.classList.add('cinema-page'); v.title(old ? '改這一場' : '排一場', { sub: app.room.title });
    const save = () => { if (!old) keep.set({ text: d.text, title: d.title, src: d.src?.t === 'file' ? null : d.src, len: d.len, when: d.when, due: d.due, note: d.note }); }, fix = (x) => { Object.assign(d, x); save(); foot(); v.redraw(); }, foot = () => v.foot(btn(old ? '儲存' : d.when === 'now' ? '進放映廳' : '排好這一場', go, { kind: 'main' }));
    const paste = async (t) => { d.text = t; const my = ++seq, r = film.read(t); bad = r?.no || ''; if (r?.src) { d.src = r.src; d.len = 0; file = null; if (!touched && r.title) d.title = r.title; } else if (d.src && d.src.t !== 'file') d.src = null; if (r?.no && !touched && r.title) d.title = r.title; save(); v.redraw(); if (r?.src?.t === 'yt' && !(r.title && touched)) { const a = await film.about(r.src); if (my === seq && v.alive && a) { if (!touched) d.title = a.title; save(); v.redraw(); } } };
    const choose = app.run(async () => { const f = (await pick({ accept: FILES }))[0]; if (!f) return; busy = true; v.redraw(); try { const m = await film.mine(f); if (!v.alive) return; file = f; d.src = m; d.len = m.len; d.text = ''; bad = ''; if (!touched) d.title = f.name.replace(/\.[^.]+$/, '').replace(/[._]+/g, ' ').trim().slice(0, 60); } finally { busy = false; v.redraw(); } });
    const eight = (n) => { const t = new Date(); t.setDate(t.getDate() + n); t.setHours(20, 0, 0, 0); return t.getTime(); }, quick = () => { const now = new Date(), sat = (6 - now.getDay() + 7) % 7, l = []; if (now.getHours() < 20) l.push([eight(0), '今晚 20:00']); l.push([eight(1), '明晚 20:00']); if (sat > 1) l.push([eight(sat), '星期六 20:00']); return l; };
    const go = app.run(async () => {
      if (d.when === 'now' && !old) prime();
      if (!d.src) { app.toast(d.text ? '這個連結還看不懂，換一個試試。' : '先貼上連結，或選一個檔案。'); return; } if (!d.title.trim()) { app.toast('寫一下片名，大家才知道要看什麼。'); v.el.querySelector('[aria-label="片名"]')?.focus(); return; }
      const at = d.when === 'at' ? d.due : null; if (d.when === 'at' && !at) { app.toast('選一個開演時間。'); return; } if (at && at < s.now() - 60000 && !old) { app.toast('這個時間已經過了。'); return; }
      const patch = { title: d.title.trim(), body: d.note.trim(), due: at, data: { src: d.src, len: d.len || null, tz: tz() } };
      if (old) { const kept = same(old.data.src, d.src), x = await s.save(id, { ...patch, data: { tz: tz() } }); if (!kept) { await rpc('play', { p_id: id, p_act: 'src', p_data: { src: d.src, ...(d.len ? { len: d.len } : {}) } }); await s.sync(); } if (file) film.picked.set(id, { file, off: 0, how: 'same' }); if (at && x.data.cal) await toCalendar(app, x).catch(() => {}); else if (!at && x.data.cal) { await offCalendar(app, x.data.cal).catch(() => {}); await s.save(id, { data: { cal: null } }); } v.close(); return; }
      const x = await s.add('show', patch, nid); if (file) film.picked.set(nid, { file, off: 0, how: 'same' }); keep.drop();
      if (!at) { v.close(); openHall(ctx, nid, { go: true }); return; }
      let cal = null; if (d.cal) try { cal = await toCalendar(app, x); await s.save(nid, { data: { cal } }); } catch (e) { app.stage.fail(e); }
      if (d.card) try { await sendCard(app.room.id, { t: 'ticket', id: nid }); app.host.chat?.sent?.(); } catch (e) { app.stage.fail(e); }
      v.close(); showPage(ctx, nid); app.toast(d.card ? '排好了，票也發到聊天裡了' : cal ? '排好了，也放進共同日程了' : '排好了');
    });
    v.draw(() => [
      h('div.cinema-proof', { key: 'proof' }, ticket({ id: nid, title: d.title.trim(), house: house(app), due: d.when === 'at' ? d.due : null, small: true, foot: '' })),
      finder({ value: d.text, placeholder: '貼上影片連結', label: '影片連結', oninput: paste }),
      h('div.cinema-form', bad ? h('p.so-note', { key: 'bad', role: 'alert' }, bad) : null,
        d.src ? h('div.cinema-src', { key: 'src' }, h('i', reel()), h('span', h('b', film.site(d.src)), h('small', { 'data-no-hans': '' }, d.src.t === 'file' ? [d.src.n, d.len ? '，' + time.track(d.len / 1000) : ''] : film.steer(d.src) ? '可以一起播、一起停' : d.src.t === 'ext' ? '這個網站放不進來，會變成各自打開、對同一個時鐘' : '播放器不能遙控，會幫大家對時間')), iconBtn('x', '換一部', () => { d.src = null; d.text = ''; d.len = 0; file = null; save(); v.redraw(); }))
          : [h('p.cinema-or', { key: 'or' }, '或是'), btn(busy ? '讀取片長中…' : '選手機裡的影片', choose, { key: 'file', icon: 'film', block: true, disabled: busy }), h('p.so-note', { key: 'fn', style: { margin: '10px 4px 0' } }, '每個人都要有這部影片，各自選自己的檔案。只比對是不是同一部，不會上傳。'), h('button.cinema-more', { key: 'chat', onclick: () => fromChat(ctx, (c) => { d.src = { t: 'chat', id: c.id, mime: c.mime }; d.len = 0; d.text = ''; bad = ''; file = null; if (!touched) d.title = c.title; save(); v.redraw(); }) }, icon('messages'), h('span', '聊天裡傳過的影片'), icon('chevron-right', 17))],
        d.src?.t === 'file' && h('p.so-note', { key: 'fs', style: { margin: '4px 4px 0' } }, '其他人進場的時候，選他們自己手上的那個檔案。'),
        field('片名', input({ value: d.title, max: 60, label: '片名', placeholder: '海街日記', oninput: (t) => { d.title = t; touched = !!t.trim(); save(); } })),
        section('什麼時候', { note: d.when === 'now' ? '等大家到齊，再按開始放映。' : null }, segmented([['now', '現在'], ['at', '排時間']], d.when, (k) => fix({ when: k, due: k === 'at' ? d.due || quick()[0][0] : d.due })), d.when === 'at' && [chips(quick(), d.due, (t) => fix({ due: t }), { label: '常用的時間' }), field('開演', input({ type: 'datetime-local', value: time.toInput(d.due), label: '開演時間', oninput: (t) => { d.due = time.fromInput(t); save(); } }))]),
        d.when === 'at' && !old && section(null, list(switchRow({ title: '放進共同日程', sub: '開演前半小時提醒', on: d.cal, onchange: (on) => { d.cal = on; } }), switchRow({ title: '把票發到聊天', sub: '大家可以從那張票劃位子', on: d.card, onchange: (on) => { d.card = on; } }))),
        d.when === 'at' && field('寫給大家的話', area({ value: d.note, rows: 2, max: 300, label: '寫給大家的話', placeholder: '可以不寫', oninput: (t) => { d.note = t; save(); } }))),
      ]);
    foot();
  });
}

/** 聊天裡傳過的影片（短片）：點一部就拿來放 */
function fromChat(ctx, use) {
  const { app } = ctx; let got = null, next = null, err = null;
  app.push((v) => {
    v.el.classList.add('cinema-page'); v.title('聊天裡的影片'); const more = async () => { try { const r = await film.clips(app.room.id, next); got = [...(got || []), ...r.list]; next = r.next; err = null; } catch (e) { err = e; } v.redraw(); };
    v.draw(() => (!got ? (err ? broken(err, more) : waiting()) : got.length ? [list(got.map((x) => row({ key: x.id, icon: 'film', tone: 't0', title: x.title, sub: x.by + '，' + time.stamp(x.at), onclick: () => { v.close(); use(x); } }))), next && h('div', { style: { textAlign: 'center', marginTop: '14px' } }, btn('再往前找', app.run(more), { kind: 'text' }))] : empty({ icon: 'film', title: '聊天裡還沒有影片', text: '在聊天室用「檔案」傳過的短片會在這裡。長片請用連結，或各自選自己的檔案。' }))); more();
  });
}

// ---------- 票與座位 ----------
export function showPage(ctx, id) {
  const { app } = ctx, s = app.store; if (!s.get(id)) return;
  app.push((v) => {
    v.el.classList.add('cinema-page', 'cinema-seat-page'); let mine; const boss = () => app.lead || s.get(id)?.author === app.me;
    const sit = (x) => (p) => { mine = p; v.redraw(); rpc('play', { p_id: id, p_act: 'seat', p_data: { s: p } }).then(async () => { await s.sync(); mine = undefined; going(x.data.cal, !!p); v.redraw(); }, (e) => { mine = undefined; app.stage.fail(e); s.sync().catch(() => {}); v.redraw(); }); };
    const send = app.run(async () => { await sendCard(app.room.id, { t: 'ticket', id }); app.host.chat?.sent?.(); app.toast('票發到聊天裡了'); });
    const drop = app.run(async () => { const x = s.get(id); await s.drop(id); offCalendar(app, x.data.cal).catch(() => {}); v.close(); app.toast('這一場取消了', { action: { label: '復原', run: async () => { try { await s.restore(id); if (x.data.cal) await toCalendar(app, x); } catch (e) { app.stage.fail(e); } } } }); });
    v.right(app.more(() => { const x = s.get(id); if (!x) return []; return [boss() && !ctx.locked && { icon: 'edit', label: '改時間、片名', run: () => newPage(ctx, id) }, { icon: 'send', label: '把票發到聊天', run: () => send() }, x.data.cal ? { icon: 'calendar', label: '看共同日程', run: () => app.open('calendar', x.data.cal) } : x.due && !ctx.locked && { icon: 'calendar-plus', label: '放進共同日程', sub: '開演前半小時提醒', run: app.run(async () => { const cal = await toCalendar(app, x); if (boss()) await s.save(id, { data: { cal } }); app.toast('放進共同日程了'); }) }, film.link(x.data.src) && { icon: 'link', label: '看片子的連結', run: () => window.open(film.link(x.data.src), '_blank', 'noopener') }, boss() && !ctx.locked && { icon: 'trash', label: '取消這一場', bad: true, run: () => drop() }].filter(Boolean); }));
    v.draw(() => {
      const x = s.get(id); if (!x) { v.foot(null); return empty({ icon: 'ticket', title: '這一場已經取消了' }); }
      const who = new Map(marks(x, 'seat').filter((m) => m.p !== app.me || mine === undefined).filter((m) => app.room.people.some((p) => p.id === m.p)).map((m) => [m.v?.s, { who: app.room.person(m.p), name: app.room.nameOf(m.p) }])), my = mine === undefined ? seatOf(x, app.me) : mine || ''; if (my) who.set(my, { who: app.room.person(app.me), name: '你' });
      const n = who.size, wait = app.room.people.filter((p) => !marks(x, 'seat').some((m) => m.p === p.id) && p.id !== app.me); v.title('入場券', { sub: x.state === 'on' ? '放映中' : x.state ? '散場了' : x.due ? time.left(x.due, '時間到了') : '到齊就開' });
      const in_ = inside(app, x), over = x.state === 'done'; v.foot(over ? btn('看片尾', () => { endPage(ctx, id); v.close(); }, { kind: 'main' }) : btn(in_.length ? '進場，' + names(app, in_.slice(0, 2)) + '在裡面' : '進場', () => { prime(); openHall(ctx, id, { go: true }).then((p) => { if (p) v.close(); }); }, { kind: 'main' }));
      return h('div.cinema-show', ticket({ id: x.id, title: x.title, house: house(app), due: x.due, seat: my, torn: over, foot: [film.site(x.data.src), x.data.len ? '　片長 ' + lasts(x.data.len / 1000) : '', '　', x.author === app.me ? '你排的' : app.room.nameOf(x.author) + '排的'] }),
        x.body && h('p.so-lead', { style: { margin: '18px 4px 0' }, 'data-no-hans': '' }, x.body),
        h('div.cinema-room', seats({ rows: rowsFor(app.room.people.length, app.room.direct), taken: who, mine: my, pick: ctx.locked || over ? null : sit(x) }), h('p', over ? '這一場已經散場了。' : my ? '你在 ' + seatName(my) + '。再點一下就是不坐了。' : x.state ? '已經開演了，還是可以挑一個位子。' : '點一個位子。劃了位，開演的時候會叫你。', n > (my ? 1 : 0) ? h('br') : null, n > (my ? 1 : 0) ? names(app, marks(x, 'seat').map((m) => m.p).filter((p) => p !== app.me && app.room.people.some((q) => q.id === p)).slice(0, 5)) + (app.room.direct ? '劃好位了' : n > 6 ? '等人劃好位了' : '也劃好位了') : wait.length && app.room.direct ? [h('br'), names(app, wait.map((p) => p.id)) + '還沒劃位'] : null)));
    });
    v.on(s.on(() => v.redraw())); const t = setInterval(() => { if (!document.hidden) v.redraw(); }, 20000); v.on(() => clearInterval(t));   // lint-ok：看還有多久開演
  });
}

// ---------- 散場：片尾名單 ----------
/** 打分數：一條十格的尺，點一下、用手指拉、按左右鍵都可以；再點同一格就是不打 */
function ruler(n, set) {
  const at = (e) => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(1, Math.min(10, Math.ceil((e.clientX - r.left) / r.width * 10))); };
  return h('div.cinema-ten', { key: 'ten', role: 'slider', tabindex: '0', 'aria-label': '分數', 'aria-valuemin': '0', 'aria-valuemax': '10', 'aria-valuenow': String(n), 'aria-valuetext': n ? n + ' 分' : '還沒打分',
    onpointerdown: (e) => { const el = e.currentTarget, x = at(e); el.was = x === n; el.moved = false; try { el.setPointerCapture(e.pointerId); } catch { /* 滑鼠已經放開 */ } if (!el.was) set(x); },
    onpointermove: (e) => { const el = e.currentTarget; if (!el.hasPointerCapture?.(e.pointerId)) return; const x = at(e); if (x !== n) { el.moved = true; set(x); } }, onpointerup: (e) => { const el = e.currentTarget; if (el.was && !el.moved) set(0); el.was = false; },
    onkeydown: (e) => { const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!k) return; e.preventDefault(); set(Math.max(0, Math.min(10, n + k))); }
  }, Array.from({ length: 10 }, (_, i) => h('b', { key: i, class: [i < n && 'on', i === n - 1 && 'at'] }, String(i + 1))));
}
export function endPage(ctx, id) {
  const { app } = ctx, s = app.store; if (!s.get(id)) return; let rate = 0, text = '', done = null, seen = false;
  app.push((v) => {
    v.el.classList.add('cinema-end'); const all = () => notesOf(s, id);
    const load = async () => { const x = s.get(id); try { const f = filmId(app.room.id, x.title), r = (await rpc('mini_get', { p_ids: [f, reviewId(f, app.me)] })).items.filter((e) => !e.gone), mine = r.find((e) => e.kind === 'review'); if (r.some((e) => e.kind === 'film')) seen = f; if (mine) { done = mine.data.r; rate = done; } v.redraw(); } catch { /* 沒有觀影清單也能看片尾 */ } };
    const file = app.run(async () => { const x = s.get(id), day = time.dayKey(x.data.began || x.data.over || x.changed), people = [...new Set([...(x.data.with || []), app.me])]; seen = await fileFilm(app.room.id, { show: id, title: x.title, minutes: x.data.len ? Math.round(x.data.len / 60000) : null, day, people, rating: rate || null, say: text.trim() }); if (rate) done = rate; app.toast(rate ? '收進觀影清單了，你給 ' + rate + ' 分' : '收進觀影清單了', { action: { label: '去看看', run: () => app.open('watch', seen) } }); v.redraw(); });
    const again = app.run(async () => { const x = s.get(id), p = s.add('show', { title: x.title, data: { src: x.data.src, len: x.data.len || null, tz: tz(), old: [id, ...(x.data.old || [])].slice(0, 6) } }); prime(); await p; openHall(ctx, p.id, { go: true }); });
    const undo = app.run(async () => { await rpc('play', { p_id: id, p_act: 'undo', p_data: {} }); prime(); await s.sync(); v.close(); openHall(ctx, id, { go: true }); });
    const lineMenu = (x, el) => { const on = !!myMark(x, 'like'), run = (p) => p.catch((e) => app.stage.fail(e)); app.stage.menu(el, [!ctx.locked && { icon: 'heart', label: on ? '收回喜歡' : '喜歡這句', run: () => run(s.mark(x.id, 'like', on ? null : true)) }, (x.author === app.me || app.lead) && !ctx.locked && { icon: 'trash', label: '拿掉', bad: true, run: async () => { try { await s.drop(x.id); app.toast('拿掉了', { action: { label: '復原', run: () => run(s.restore(x.id)) } }); } catch (e) { app.stage.fail(e); } } }].filter(Boolean)); };
    v.right(app.more(() => { const x = s.get(id); return x ? [{ icon: 'send', label: '把這一場發到聊天', run: () => app.share(x, x.title).catch((e) => app.stage.fail(e)) }, !ctx.locked && s.now() - (x.data.over || 0) < 14 * 60000 && { icon: 'undo', label: '還沒看完，接著放', run: () => undo() }, (app.lead || x.author === app.me) && !ctx.locked && { icon: 'trash', label: '拿掉這一場', sub: '留的話也會一起拿掉', bad: true, run: async () => { try { await s.drop(id); v.close(); app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } } }].filter(Boolean) : []; }));
    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ icon: 'film', title: '這一場已經拿掉了' }); const d = x.data, ns = all(), says = ns.filter((n) => !n.data.r), L = (+d.len || 0) / 1000, who = (d.with || []).filter((p) => app.room.people.some((m) => m.id === p) || p === app.me), sum = new Map(); v.title('片尾', { sub: '' });
      for (const n of ns) if (n.data.r) sum.set(n.data.r, (sum.get(n.data.r) || 0) + (n.data.n || 1)); const spot = (r) => { const by = new Map(); for (const n of ns) if (n.data.r === r) { const k = Math.floor(n.pos / 10); by.set(k, (by.get(k) || 0) + (n.data.n || 1)); } const b = [...by].sort((a, c) => c[1] - a[1])[0]; return b && b[0] * 10; };
      const top = [...sum].sort((a, b) => b[1] - a[1])[0], cast = [['放映', names(app, [x.author])], who.length && ['觀眾', names(app, who)], d.began && d.over && ['開演', time.at(d.began)], L && ['片長', lasts(L)], says.length && ['留下', says.length + ' 句話'], ...(REACT.filter(([r]) => sum.get(r)).map(([r]) => [r, sum.get(r) + ' 下'])), top && top[1] > 1 && ['最多人' + { 笑: '笑', 哭: '哭', 驚: '嚇到', 愛: '喜歡' }[top[0]] + '的地方', time.track(spot(top[0]))], done && ['你給', done + ' 分']].filter(Boolean);
      return h('div.cinema-credits', h('h2', { 'data-no-hans': '' }, x.title), h('p.when', time.date(d.over || x.changed) + '　' + house(app)), h('dl', cast.map(([k, t]) => [h('dt', { key: 'k' + k }, k), h('dd', { key: 'd' + k, 'data-no-hans': '' }, t)])),
        !ctx.locked && !done && h('div.cinema-rate', { key: 'rate' }, h('p', '你給幾分'), ruler(rate, (n) => { rate = n; v.redraw(); }), rate ? field(null, input({ value: text, max: 200, label: '一句話', placeholder: '一句話，可以不寫', oninput: (t) => { text = t; } })) : null, h('div', { style: { marginTop: '14px' } }, btn(rate ? '收進觀影清單' : seen ? '去觀影清單看' : '先收進觀影清單，不打分', rate || !seen ? file : () => app.open('watch', seen), { kind: rate ? 'main' : 'text' }))),
        done && h('div.cinema-rate', { key: 'seen' }, btn('去觀影清單看', () => app.open('watch', seen || filmId(app.room.id, x.title)), { kind: 'text', icon: 'film' })),
        ns.length ? h('div.cinema-talk', { key: 'talk' }, h('h3', '說過的話'), curve(ns, L), ns.slice(0, ctx.more || 200).map((n) => lineOf({ app, tap: lineMenu }, n)), ns.length > (ctx.more || 200) && btn('全部 ' + ns.length + ' 句', () => { ctx.more = 1e6; v.redraw(); }, { kind: 'text' })) : null);
    });
    if (!ctx.locked) v.foot(btn(all().length ? '帶著這些話再看一次' : '再看一次', again, { icon: 'rotate' })); v.on(s.on(() => v.redraw())); load();
  });
}
