// 一起聽的其他頁：放一首歌、接下來、放過的、一首歌上的話、錄成一卷的帶子。
import { h, icon, btn, iconBtn, row, list, section, finder, field, input, area, chips, empty, waiting, broken, time, avatar, pic, copy } from '../../social/kit.mjs';
import { uuid } from '../../social/net.mjs';
import { pick } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { listen } from './player.mjs';
import { Words } from './words.mjs';
import { cassette, skin, spine } from './tape.mjs';
import * as from from './source.mjs';
import { queue, played, lines, whose, lineMenu, settings } from '../music.mjs';
import { keep } from '../merge.mjs';

const mins = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + (m % 60) + ' 分' : '') : Math.max(1, m) + ' 分鐘'; };
const total = (xs) => xs.reduce((n, x) => n + (+(x.data?.ms ?? x.ms) || 0), 0);
const srcKey = (s) => s ? s.t + ':' + (s.id || s.u || s.parts?.[0]) : '';
const link = (s) => (s?.t === 'ncm' ? 'https://music.163.com/song?id=' + s.id : s?.t === 'url' ? s.u : '');

// ---------- 放進來 ----------
/** x：{ title, artist, album, ms, pic, src, body }。機器空著就直接開始放 */
export async function place(ctx, x) {
  const { app, play } = ctx, s = app.store, idle = !play.data.track, q = queue(s); if (idle) listen.touch();
  const data = { artist: x.artist || null, album: x.album || null, ms: x.ms || null, pic: x.pic || null, src: x.src }; for (const k in data) if (data[k] == null) delete data[k];
  const p = s.add('track', { title: x.title, pos: s.after(q), data, ...(x.body ? { body: String(x.body).slice(0, 12000) } : {}) }), id = p.id; await p;
  if (idle && play.can(app.lead)) { if (!listen.inside(app.room.id)) await listen.join(play); await play.act('play'); app.toast('開始放「' + x.title + '」'); }
  else app.toast(q.length ? '排在第 ' + (q.length + 1) + ' 首' : '下一首就放它', { action: { label: '拿掉', run: () => s.drop(id).catch((e) => app.stage.fail(e)) } });
  return id;
}
/** 一個音檔：檢查、分段放進聊天室、排隊。離開這一頁也會繼續 */
async function placeFile(ctx, file, more = {}) {
  const { app } = ctx, job = { id: uuid(), title: file.name || more.title || '音檔', part: 0 }; if (!ctx.play.data.track) listen.touch();
  const info = await from.check(file); ctx.jobs.set(job.id, job); job.title = more.title || info.title; ctx.play.tell();
  try { const parts = await from.upload(app.room.id, file, info.mime, (n) => { job.part = n; ctx.play.tell(); }); ctx.jobs.delete(job.id); return await place(ctx, { title: more.title || info.title, artist: more.artist || info.artist, ms: info.ms, body: more.lyrics, src: { t: 'file', parts, mime: info.mime, size: file.size } }); }
  finally { ctx.jobs.delete(job.id); ctx.play.tell(); }
}

export function addPage(ctx) {
  const { app } = ctx, s = app.store; let shelf = null, q = '', got = null, err = null, busy = false, guess = null, seq = 0, timer = 0;
  app.push((v) => {
    v.el.classList.add('music-page');
    v.title('放一首歌', { sub: app.room.title }); const has = (src) => { const k = srcKey(src); return [...queue(s), ...s.list('track', { state: 'on' })].some((t) => srcKey(t.data.src) === k); };
    const look = async (now) => {
      clearTimeout(timer); const my = ++seq, text = q.trim(); if (!text) { got = null; err = null; guess = null; busy = false; v.redraw(); return; }
      if (!now) { timer = setTimeout(() => look(true), 480); return; }
      busy = true; err = null; v.redraw();
      try {
        const r = await from.read(text); if (my !== seq || !v.alive) return; guess = r;
        if (r.kind === 'find') got = await from.find(r.q);
        else if (r.kind === 'ncm') { const all = r.title ? await from.find(r.title + ' ' + r.artist) : [], hit = all.find((x) => x.src.id === r.id); got = hit ? [hit, ...all.filter((x) => x !== hit).slice(0, 5)] : [{ title: r.title, artist: r.artist, ms: 0, src: { t: 'ncm', id: r.id }, raw: true }, ...all.slice(0, 5)]; }
        else got = r.kind === 'url' ? [{ title: r.title, artist: '', ms: 0, src: { t: 'url', u: r.u }, raw: true }] : [];
      } catch (e) { if (my !== seq || !v.alive) return; got = null; err = e; } if (my === seq && v.alive) { busy = false; v.redraw(); }
    };
    const put = (x) => app.run(async () => {
      if (x.no) { app.toast('這首在網易雲不能放，換一個版本試試。'); return; }
      if (!ctx.play.data.track) listen.touch(); let title = x.title;
      if (x.raw) { title = await app.stage.ask({ title: '這首歌叫什麼', value: x.title, placeholder: '歌名', max: 80, ok: '放進來', allowEmpty: false }); if (!title) return; }
      if (!has(x.src) || await app.stage.confirm({ title: '「' + title + '」已經在裡面了', text: '要再放一次嗎？', ok: '再放一次' })) await place(ctx, { ...x, title });
      if (v.alive) v.redraw();
    });
    const songRow = (x, i) => h('button.music-hit', { key: srcKey(x.src) + i, class: x.no && 'no', onclick: put(x) }, h('span.pic', { class: skin(x.title) }, x.pic ? pic(x.pic + '?param=120y120', { alt: '' }) : icon(x.src.t === 'url' ? 'link' : 'music', 18)), h('span.x', h('b', { 'data-no-hans': '' }, x.title || '網址裡的歌'), h('small', { 'data-no-hans': '' }, x.no ? '網易雲不能放這個版本' : x.artist || (x.src.t === 'url' ? '直接從網址播放' : ''))), x.ms ? h('time', time.track(x.ms / 1000)) : null, x.no ? null : icon(has(x.src) ? 'check' : 'plus', 18));
    v.draw(() => {
      const local = from.shelf(), old = again(played(s)).slice(0, 8), own = shelf ? shelf.read() : null, kept = own ? own.liked.length + own.lists.reduce((n, l) => n + l.songs.length, 0) : 0;
      return [finder({ value: q, placeholder: '歌名、歌手，或貼上連結', label: '找歌', oninput: (x) => { q = x; look(); }, onenter: () => look(true) }),
        q.trim() ? (busy && !got ? waiting('找歌中…') : err ? h('div', empty({ small: true, icon: 'cloud-off', title: '音樂來源現在連不上', text: '可以等一下再找，或先放這台裝置裡的音檔。', action: { label: '再找一次', onclick: () => look(true) } })) : got?.length ? h('div.music-hits', got.map(songRow)) : got ? empty({ small: true, icon: 'search', title: guess?.kind === 'no' ? '這個連結放不出來' : '沒有找到', text: guess?.kind === 'no' ? '可以貼網易雲的歌曲連結、分享文字，或 mp3、m4a 結尾的音檔網址。' : '換個寫法，或只打歌名試試。' }) : waiting('找歌中…')) : [
          section('從別的地方', list(kept ? row({ icon: 'heart', tone: 't5', title: '我的音樂', sub: '紅心和歌單裡的歌', onclick: () => minePage(ctx, shelf) }) : null, row({ icon: 'upload', tone: 't0', title: '選一個音檔', sub: '10 MB 以內，放進來之後大家都聽得到', onclick: app.run(async () => { const f = (await pick({ accept: '.mp3,.m4a,.aac,.ogg,.opus,.wav,.weba,audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/webm' }))[0]; if (f) await placeFile(ctx, f); }) }),
            local.length ? row({ icon: 'smartphone', tone: 't2', title: '這台裝置裡的歌', value: local.length + ' 首', onclick: () => localPage(ctx) }) : null, row({ icon: 'messages', tone: 't4', title: '聊天裡的聲音', sub: '大家傳過的音檔和語音', onclick: () => chatPage(ctx) }))),
          old.length ? section('最近放過', h('div.music-stack', old.map((x) => spine({ key: x.id, k: skin(x.id), title: x.title, sub: x.data.artist || whose(app, x) + '放的', end: iconBtn('plus', '再放「' + x.title + '」', app.run(() => place(ctx, { title: x.title, body: x.body, ...x.data }))), onclick: () => songPage(ctx, x.id) })))) : null,
          h('p.so-note', { style: { margin: '20px 24px 0' } }, '搜尋和「音樂」用的是同一個來源。每個人的手機各自去播，有人那邊放不出來的時候會照實說。')]];
    });
    v.on(s.on(() => v.redraw())); v.on(() => clearTimeout(timer)); from.mine().then((S) => { shelf = S; v.redraw(); }, () => {});
  });
}
/** 放過的歌，同一首只留最近一次 */
const again = (xs) => { const seen = new Set(); return xs.filter((x) => { const k = srcKey(x.data.src); if (seen.has(k)) return false; seen.add(k); return true; }); };
/** 「音樂」裡的紅心與歌單：只列網易雲的歌，本機的檔案在「這台裝置裡的歌」 */
function minePage(ctx, S) {
  const { app } = ctx; let at = 'liked';
  app.push((v) => {
    v.el.classList.add('music-page');
    v.title('我的音樂'); const songs = () => { const o = S.read(); return (at === 'liked' ? o.liked : o.lists.find((l) => l.id === at)?.songs || []).filter((x) => !x.local); };
    v.draw(() => {
      const o = S.read(), tabs = [['liked', '紅心'], ...o.lists.map((l) => [l.id, l.name])], xs = songs();
      return [tabs.length > 1 ? chips(tabs, at, (x) => { at = x; v.redraw(); }) : null, xs.length ? h('div.music-stack.pad', { style: { marginTop: '14px' } }, xs.slice(0, 200).map((x) => spine({ key: x.id, k: skin(x.t), title: x.t, sub: x.a, time: x.d ? time.track(x.d) : '', onclick: app.run(async () => { if (!ctx.play.data.track) listen.touch(); await place(ctx, { title: x.t, artist: x.a, album: x.al, ms: x.d * 1000, pic: x.pic, src: { t: 'ncm', id: String(x.id) } }); }) }))) : empty({ small: true, icon: 'music', title: '這裡沒有可以放的歌', text: '只有網易雲的歌能放進來，本機的歌要從「這台裝置裡的歌」放。' })];
    });
  });
}
function localPage(ctx) {
  const { app } = ctx; let q = ''; const busy = new Map();
  app.push((v) => {
    v.el.classList.add('music-page');
    v.title('這台裝置裡的歌'); const all = from.shelf();
    v.draw(() => { const xs = all.filter((x) => !q || (x.title + x.artist).toLowerCase().includes(q.toLowerCase())); return [all.length > 8 ? finder({ value: q, placeholder: '找歌', oninput: (x) => { q = x; v.redraw(); } }) : null,
      xs.length ? h('div.music-stack.pad', xs.slice(0, 200).map((x) => spine({ key: x.id, k: skin(x.title), title: x.title, sub: x.blob.size > from.MOST ? '超過 10 MB，放不進來' : x.artist || (x.blob.size / 1048576).toFixed(1) + ' MB', off: x.blob.size > from.MOST, time: busy.has(x.id) ? Math.round(busy.get(x.id) * 100) + '%' : x.ms ? time.track(x.ms / 1000) : '',
        onclick: app.run(async () => { if (x.blob.size > from.MOST) throw Object.assign(new Error('這首超過 10 MB，放不進聊天室。'), { code: 'LINK_TOO_BIG' }); await placeFile(ctx, new File([x.blob], x.title, { type: x.blob.type }), { title: x.title, artist: x.artist, lyrics: x.lyrics }); }) }))) : empty({ small: true, icon: 'music', title: '沒有找到' }), h('p.so-note', { style: { margin: '18px 24px 0' } }, '放進來的時候會把音檔傳到這個聊天室，讓大家聽得到同一首。')]; });
  });
}
function chatPage(ctx) {
  const { app } = ctx; let got = null, next = null, err = null;
  app.push((v) => {
    v.el.classList.add('music-page');
    v.title('聊天裡的聲音'); const more = async () => { try { const r = await from.inChat(app.room.id, next); got = [...(got || []), ...r.list]; next = r.next; err = null; } catch (e) { err = e; } v.redraw(); };
    v.draw(() => (!got ? (err ? broken(err, more) : waiting()) : got.length ? [h('div.music-stack.pad', got.map((x) => spine({ key: x.id, k: skin(x.id), title: x.title, sub: x.by + '，' + time.stamp(x.at), onclick: app.run(async () => { listen.touch(); await place(ctx, { title: x.title, artist: x.by, src: { t: 'chat', id: x.id, mime: x.mime } }); }) }))), next && h('div', { style: { textAlign: 'center', marginTop: '14px' } }, btn('再往前找', app.run(more), { kind: 'text' }))] : empty({ icon: 'messages', title: '聊天裡還沒有音檔', text: '在聊天裡傳過的音檔和語音會出現在這裡。', action: next ? { label: '再往前找', onclick: more } : null }))); more();
  });
}

// ---------- 接下來 ----------
export function queuePage(ctx) {
  const { app, play } = ctx, s = app.store; let order = null, hold = null;
  app.push((v) => {
    v.el.classList.add('music-page');
    v.right(iconBtn('plus', '放歌', () => addPage(ctx)), app.more(() => [{ icon: 'sliders', label: '播放設定', run: () => settings(ctx) }, { icon: 'history', label: '放過的', run: () => pastPage(ctx) }, queue(s).length > 1 && play.can(app.lead) && { icon: 'shuffle', label: '打散順序', run: () => shuffle().catch((e) => app.stage.fail(e)) }].filter(Boolean)));
    const mayMove = () => play.can(app.lead) && !ctx.locked, now = () => { const q = queue(s); return order ? order.map((id) => q.find((x) => x.id === id)).filter(Boolean).concat(q.filter((x) => !order.includes(x.id))) : q; };
    const settle = async (id, before) => { try { await play.act('move', { id, before }); await s.sync(); } catch (e) { app.stage.fail(e); } finally { order = null; v.redraw(); } };
    const shuffle = async () => { const q = queue(s).map((x) => x.id); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } order = q; v.redraw(); for (const id of q.slice(0, 40)) await play.act('move', { id, before: null }); await s.sync(); order = null; v.redraw(); };
    const grab = (x) => (e) => {   // 抓著右邊的把手上下拖
      if (e.button || !mayMove()) return; e.preventDefault(); const list_ = now().map((y) => y.id), el = e.currentTarget.closest('.music-sp'), kids = [...el.parentNode.children], h0 = kids.length > 1 ? kids[1].offsetTop - kids[0].offsetTop : el.offsetHeight, from_ = list_.indexOf(x.id), y0 = e.clientY, k = el.getBoundingClientRect().height / el.offsetHeight || 1; let to = from_;
      hold = x.id; el.classList.add('held'); const id = e.pointerId, grip = e.currentTarget; try { grip.setPointerCapture(id); } catch { /* 合成事件 */ }
      const move = (m) => { if (m.pointerId !== id) return; const dy = (m.clientY - y0) / k; el.style.transform = `translate3d(0,${dy}px,0)`; to = Math.max(0, Math.min(kids.length - 1, from_ + Math.round(dy / h0))); kids.forEach((c, i) => { if (c !== el) c.style.transform = i > from_ && i <= to ? `translate3d(0,${-h0}px,0)` : i < from_ && i >= to ? `translate3d(0,${h0}px,0)` : ''; }); };
      const up = (m) => { if (m.pointerId !== id) return; grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); hold = null; el.classList.remove('held'); kids.forEach((c) => { c.style.transform = ''; }); if (to !== from_ && m.type !== 'pointercancel') { list_.splice(to, 0, list_.splice(from_, 1)[0]); order = list_; v.redraw.now(); settle(x.id, list_[to + 1] || null); } };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    };
    v.draw(() => {
      if (hold) return [...v.inner.childNodes]; const q = now(), on = s.get(play.data.track); v.title('接下來', { sub: q.length ? q.length + ' 首，' + mins(total(q)) : app.room.title });
      return [on ? h('div.music-now', { key: 'now' }, cassette({ uid: 'q', k: skin(on.id), title: on.title, artist: on.data.artist || '', by: whose(app, on) + '放的', p: on.data.ms ? play.pos() / (on.data.ms / 1000) : 0, quiet: true })) : null,
        q.length ? h('div.music-stack.pad', { key: 'q' }, q.map((x, i) => spine({ key: x.id, k: skin(x.id), title: x.title, sub: (x.data.artist ? x.data.artist + '，' : '') + whose(app, x) + '放的', time: x.data.ms ? time.track(x.data.ms / 1000) : '', onclick: (e) => trackMenu(ctx, x, e.currentTarget, i, q),
          end: mayMove() ? h('button.music-sp-grip', { 'aria-label': '拖著「' + x.title + '」換順序', onpointerdown: grab(x), onclick: (e) => trackMenu(ctx, x, e.currentTarget, i, q), 'data-no-press': '' }, icon('grip')) : null }))) : empty({ icon: 'list-music', title: '後面沒有歌了', text: '這首放完就會停下來。', action: ctx.locked ? null : { label: '放一首', onclick: () => addPage(ctx) } })];
    });
    v.on(play.on(() => v.redraw()));
  });
}
function trackMenu(ctx, x, el, i, q) {
  const { app, play } = ctx, s = app.store, may = play.can(app.lead) && !ctx.locked, mine = x.author === app.me || app.lead, run = (p) => p.catch((e) => app.stage.fail(e)), here = play.here().length;
  app.stage.menu(el, [may && (app.lead || here <= 2 || !play.data.track) && { icon: 'play', label: '現在就放', run: () => { listen.touch(); run(play.act('turn', { from: play.data.track, to: x.id })); } }, may && i > 0 && { icon: 'chevron-up', label: '下一首放它', run: () => run(play.act('move', { id: x.id, before: q[0].id })) }, may && i < q.length - 1 && { icon: 'chevron-down', label: '放到最後', run: () => run(play.act('move', { id: x.id, before: null })) },
    { icon: 'quote', label: '這首歌上的話', sub: lines(s, x.id).length ? lines(s, x.id).length + ' 句' : null, run: () => songPage(ctx, x.id) }, mine && !ctx.locked && x.data.src.t !== 'ncm' && { icon: 'edit', label: '改歌名、歌詞', run: () => editTrack(ctx, x) },
    mine && !ctx.locked && { icon: 'trash', label: '拿掉', bad: true, run: async () => { try { await s.drop(x.id); app.toast('拿掉了「' + x.title + '」', { action: { label: '復原', run: () => run(s.restore(x.id)) } }); } catch (e) { app.stage.fail(e); } } }]);
}
function editTrack(ctx, x) {
  const { app } = ctx, d = { title: x.title, artist: x.data.artist || '', body: x.body };
  const l = app.stage.sheet({ title: '歌名和歌詞', focus: false, body: () => [field('歌名', input({ value: d.title, max: 80, label: '歌名', oninput: (t) => { d.title = t; } })), field('歌手', input({ value: d.artist, max: 60, label: '歌手', oninput: (t) => { d.artist = t; } })), field('歌詞', area({ value: d.body, rows: 6, max: 12000, label: '歌詞', placeholder: '[00:12.50]第一句歌詞', oninput: (t) => { d.body = t; } }), { hint: '貼上 LRC 格式（每一句前面有時間），播的時候會跟著走。' })],
    foot: (k) => [btn('儲存', app.run(async () => { if (!d.title.trim()) { app.toast('歌名不能空白。'); return; } if (await keep(app, x, { title: d.title.trim(), body: d.body, data: { artist: d.artist.trim() || null } })) k.close(); }), { kind: 'main' })] });
}

// ---------- 放過的 ----------
export function pastPage(ctx) {
  const { app } = ctx, s = app.store; let most = 60;
  app.push((v) => {
    v.el.classList.add('music-page');
    v.right(app.more());
    v.draw(() => {
      const all = played(s), days = new Map(); v.title('放過的', { sub: all.length ? '一共 ' + all.length + ' 首' : app.room.title }); for (const x of all.slice(0, most)) { const k = time.dayKey(x.data.when || x.changed); days.set(k, [...(days.get(k) || []), x]); }
      const week = weekOf(all); if (!all.length) return empty({ icon: 'history', title: '還沒有放過歌', text: '一起聽過的歌會照日子排在這裡。' });
      return [week.length > 1 && !ctx.locked ? h('button.music-rec', { key: 'rec', onclick: () => recordTape(ctx, week) }, h('i', { 'aria-hidden': 'true' }), h('span', h('b', '把這一週錄成一卷'), h('small', week.length + ' 首，' + mins(total(week)))), icon('chevron-right', 18)) : null,
        [...days].map(([k, xs]) => section(dayName(k), { key: k }, h('div.music-stack', xs.map((x) => spine({ key: x.id, k: skin(x.id), title: x.title, sub: (x.data.artist ? x.data.artist + '，' : '') + whose(app, x) + '放的', time: time.clock(x.data.when || x.changed), mark: lines(s, x.id).length ? h('i.music-sp-n', { 'aria-label': lines(s, x.id).length + ' 句話' }, icon('quote', 13), String(lines(s, x.id).length)) : null, onclick: () => songPage(ctx, x.id) }))))),
        all.length > most ? h('div', { style: { textAlign: 'center', marginTop: '14px' } }, btn('再往前', () => { most += 120; v.redraw(); }, { kind: 'text' })) : null];
    });
    v.on(s.on(() => v.redraw()));
  });
}
const dayName = (k) => { const t = time.fromKey(k), g = time.dayGap(t); return g === 0 ? '今天' : g === -1 ? '昨天' : time.date(t) + '，' + time.weekday(t); };
const weekOf = (all) => { const from_ = Date.now() - 7 * 864e5, seen = new Set(); return all.filter((x) => (x.data.when || x.changed) > from_).reverse().filter((x) => { const k = srcKey(x.data.src); if (seen.has(k)) return false; seen.add(k); return true; }); };

// ---------- 一首歌上的話 ----------
export function songPage(ctx, id) {
  const { app, play } = ctx, s = app.store; if (!s.get(id)) return;
  app.push((v) => {
    v.el.classList.add('music-page');
    const live = () => play.data.track === id, may = () => live() && play.can(app.lead) && !ctx.locked, w = new Words({ app, all: true, pick: (t) => { if (may()) play.act('seek', { pos: Math.max(0, t - .4) }).catch((e) => app.stage.fail(e)); }, hold: (x, el) => lineMenu(ctx, x, el) });
    v.el.classList.add('music-song'); let tt = 0, shown = -1;
    const again = app.run(async () => { const t = s.get(id); await place(ctx, { title: t.title, body: t.body, ...t.data }); });
    v.draw(() => {
      const t = s.get(id); if (!t) return empty({ icon: 'music', title: '這首已經拿掉了' }); const ls = lines(s, id), n = marks(t, 'like').length, on = !!myMark(t, 'like'), url = link(t.data.src); v.title(t.title, { sub: t.data.artist || whose(app, t) + '放的' });
      v.right(iconBtn('heart', on ? '收回喜歡' : '喜歡這首', app.run(() => s.mark(id, 'like', on ? null : true)), { on, fill: on, badge: null }), app.more(() => [!live() && { icon: 'plus', label: '再放一次', run: () => again({}) }, url && { icon: 'link', label: '複製連結', run: async () => app.toast(await copy(url) ? '複製好了' : '複製不了，長按選取看看') }, { icon: 'music', label: '收進我的音樂', sub: t.data.src.t === 'ncm' ? '放到「一起聽」歌單' : '只有網易雲的歌可以收', disabled: t.data.src.t !== 'ncm', run: () => from.keepList('一起聽', [{ title: t.title, ...t.data }]).then(() => app.toast('收進「音樂」的「一起聽」歌單了'), (e) => app.stage.fail(e)) }, { icon: 'send', label: '把這首發到聊天', run: () => app.share(t, t.title).catch((e) => app.stage.fail(e)) }].filter(Boolean)));
      if (ls.length !== shown) { shown = ls.length; } w.set(t, ls); const who = t.data.with?.filter((p) => app.room.people.some((m) => m.id === p));
      return h('div.music-sheet', h('header', h('p', live() ? '正在放' : t.data.when ? time.at(t.data.when) + '放過' : whose(app, t) + '放的', n ? h('span', n + ' 個人喜歡') : null), who?.length ? h('p.w', who.slice(0, 6).map((p) => avatar(app.room.person(p), 22)), h('span', '一起聽過')) : null), w.el);
    });
    if (!live() && !ctx.locked) v.foot(btn('再放一次', again, { kind: 'main', icon: 'play' }));
    const tick = () => { clearTimeout(tt); if (!v.alive) return; if (live()) w.draw(play.pos()); tt = setTimeout(tick, 300); }; tick(); v.on(() => clearTimeout(tt)); v.on(play.on(() => v.redraw()));
  });
}

// ---------- 錄成一卷 ----------
/** 一卷的內頁：A 面、B 面各一欄，跟盒子裡那張紙一樣 */
const sides = (songs) => { const half = total(songs) / 2; let n = 0, i = 0; while (i < songs.length - 1 && n < half) n += +songs[i++].ms || 200000; return [songs.slice(0, Math.max(1, i)), songs.slice(Math.max(1, i))]; };
function card(ctx, x, o = {}) {
  const { app } = ctx, songs = x.data.songs || [], [a, b] = sides(songs), d = x.data;
  return h('div.music-jc', { key: o.key, class: d.k || 'k0' }, h('div.music-jc-front', h('i.music-jc-b1'), h('i.music-jc-b2'), h('i.music-jc-b3'), h('b', { 'data-no-hans': '' }, x.title), h('p', h('span', time.date(d.from) + '到' + (time.dayKey(d.from).slice(0, 7) === time.dayKey(d.to).slice(0, 7) ? new Date(d.to).getDate() + ' 日' : time.date(d.to))), h('span', songs.length + ' 首'), h('span', mins(total(songs))))),
    h('div.music-jc-in', [['A', a, 0], ['B', b, a.length]].map(([n, xs, at]) => h('ol', { key: n, 'aria-label': n + ' 面' }, h('li.music-jc-side', h('b', n), h('time', time.track(total(xs) / 1000))), xs.map((t, i) => h('li', { key: i }, h(o.pick ? 'button' : 'span', { onclick: o.pick ? () => o.pick(at + i) : null }, h('i', String(at + i + 1)), h('span', { 'data-no-hans': '' }, t.title, h('small', t.artist || '')), h('time', t.ms ? time.track(t.ms / 1000) : ''))))))), x.body && h('p.music-jc-note', { 'data-no-hans': '' }, x.body, h('small', x.author === app.me ? '你寫的' : app.room.nameOf(x.author) + '寫的')));
}
export function tapesPage(ctx) {
  const { app } = ctx, s = app.store;
  app.push((v) => {
    v.el.classList.add('music-page');
    v.right(app.more()); v.draw(() => {
      const all = s.list('tape', { sort: (a, b) => b.made - a.made }), week = weekOf(played(s)); v.title('錄成的帶子', { sub: all.length ? all.length + ' 卷' : app.room.title });
      return [week.length > 1 && !ctx.locked ? h('button.music-rec', { key: 'rec', onclick: () => recordTape(ctx, week) }, h('i', { 'aria-hidden': 'true' }), h('span', h('b', '把這一週錄成一卷'), h('small', week.length + ' 首，' + mins(total(week)))), icon('chevron-right', 18)) : null,
        all.length ? h('div.music-shelf', { key: 'all' }, all.map((x) => h('button', { key: x.id, onclick: () => tapePage(ctx, x.id), 'aria-label': x.title }, cassette({ uid: x.id.slice(0, 6), k: x.data.k || 'k0', title: x.title, artist: (x.data.songs || []).length + ' 首', by: time.date(x.made), p: 0, quiet: true })))) : empty({ icon: 'radio', title: '還沒有錄過帶子', text: week.length > 1 ? '把這一週一起聽過的歌收成一卷，之後可以整卷再放。' : '一起聽過兩首以上，就可以把這一週收成一卷。' })];
    });
    v.on(s.on(() => v.redraw()));
  });
}
function recordTape(ctx, week) {
  const { app } = ctx, now = new Date(), d = { title: now.getMonth() + 1 + ' 月第 ' + Math.ceil((now.getDate() + new Date(now.getFullYear(), now.getMonth(), 1).getDay()) / 7) + ' 週', body: '', k: 'k' + now.getDate() % 8, off: new Set() }, xs = week.slice(-40);
  const l = app.stage.sheet({ title: '錄成一卷', full: true, body: () => { const on = xs.filter((x) => !d.off.has(x.id)); return [field('這卷叫什麼', input({ value: d.title, max: 24, label: '這卷叫什麼', oninput: (t) => { d.title = t; } })), h('div.music-skins', { role: 'radiogroup', 'aria-label': '帶子的樣子' }, [0, 1, 2, 3, 4, 5, 6, 7].map((n) => h('button', { key: n, role: 'radio', 'aria-checked': d.k === 'k' + n, 'aria-label': '第 ' + (n + 1) + ' 款', class: 'k' + n, onclick: () => { d.k = 'k' + n; l.redraw(); } }, h('i'), h('i'), h('i')))),
    field('盒子裡寫一句', input({ value: d.body, max: 80, placeholder: '可以不寫', label: '盒子裡寫一句', oninput: (t) => { d.body = t; } })), h('p.so-h', h('span', on.length + ' 首，' + mins(total(on)))), h('div.music-stack', xs.map((x) => spine({ key: x.id, k: skin(x.id), title: x.title, sub: x.data.artist || whose(app, x) + '放的', off: d.off.has(x.id), time: x.data.ms ? time.track(x.data.ms / 1000) : '', mark: h('i.so-check', { class: !d.off.has(x.id) && 'on' }, icon('check')), onclick: () => { d.off.has(x.id) ? d.off.delete(x.id) : d.off.add(x.id); l.redraw(); } })))]; },
    foot: (k) => [btn('錄好了', app.run(async () => {
      const on = xs.filter((x) => !d.off.has(x.id)); if (!on.length) { app.toast('至少留一首。'); return; } let songs = on.map((x) => ({ title: x.title, artist: x.data.artist || '', ms: x.data.ms || 0, by: x.author, src: x.data.src, ...(x.data.pic ? { pic: x.data.pic } : {}) }));
      if (JSON.stringify(songs).length > 22000) songs = songs.map(({ pic: _, ...x }) => x); while (JSON.stringify(songs).length > 22000) songs.pop();
      const p = app.store.add('tape', { title: d.title.trim() || '沒有名字的帶子', body: d.body.trim(), data: { k: d.k, from: on[0].data.when || on[0].changed, to: on.at(-1).data.when || on.at(-1).changed, songs } }); await p; k.close(); tapePage(ctx, p.id);
    }), { kind: 'main', icon: 'circle-dot' })] });
}
export function tapePage(ctx, id) {
  const { app } = ctx, s = app.store;
  app.push((v) => {
    v.el.classList.add('music-page');
    const all = app.run(async () => { const x = s.get(id); listen.touch(); let n = 0, first = !ctx.play.data.track; for (const t of x.data.songs || []) { await s.add('track', { title: t.title, pos: s.after(queue(s)), data: { artist: t.artist || null, ms: t.ms || null, pic: t.pic || null, src: t.src } }); n++; } if (first && ctx.play.can(app.lead)) { if (!listen.inside(app.room.id)) await listen.join(ctx.play); await ctx.play.act('play'); } app.toast('整卷 ' + n + ' 首都排進去了'); });
    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ icon: 'radio', title: '這卷已經拿掉了' }); v.title(x.title, { sub: (x.author === app.me ? '你' : app.room.nameOf(x.author)) + '在 ' + time.date(x.made) + '錄的' }); const on = !!myMark(x, 'like');
      v.right(iconBtn('heart', on ? '收回喜歡' : '喜歡這卷', app.run(() => s.mark(id, 'like', on ? null : true)), { on, fill: on }), app.more(() => [{ icon: 'send', label: '把這卷發到聊天', run: () => app.share(x, x.title).catch((e) => app.stage.fail(e)) }, { icon: 'music', label: '收進我的音樂', sub: '變成一個歌單，只收網易雲的歌', run: () => from.keepList(x.title.slice(0, 30), x.data.songs || []).then((n) => app.toast('收了 ' + n + ' 首'), (e) => app.stage.fail(e)) },
        (x.author === app.me || app.lead) && !ctx.locked && { icon: 'trash', label: '拿掉這卷', bad: true, run: async () => { try { await s.drop(id); v.close(); app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } } }].filter(Boolean)));
      return h('div.music-tape', cassette({ uid: 'tape', k: x.data.k || 'k0', title: x.title, artist: (x.data.songs || []).length + ' 首', by: time.date(x.made), p: 0, quiet: true }), card(ctx, x, { pick: ctx.locked ? null : (i) => { const t = x.data.songs[i]; listen.touch(); place(ctx, t).catch((e) => app.stage.fail(e)); } }));
    });
    if (!ctx.locked) v.foot(btn('整卷放', all, { kind: 'main', icon: 'play' })); v.on(s.on(() => v.redraw()));
  });
}
