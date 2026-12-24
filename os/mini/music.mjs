// 一起聽：同一台隨身聽，每個人插一副耳機。同一首歌、同一秒，聽到喜歡的地方按橘色的鈕送一句。
// 時間軸在伺服器（sync/play.mjs）；聲音在 music/player.mjs，關掉小程式也還在放。
import { h, icon, btn, iconBtn, avatar, css, paint, range, setRange, row, list, section, segmented, switchRow, time } from '../social/kit.mjs';
import { rpc, cache, hidden } from '../social/net.mjs';
import { marks, myMark } from './store.mjs';
import { frozen } from './sync/play.mjs';
import { listen } from './music/player.mjs';
import { Words } from './music/words.mjs';
import { cassette, cords, pack, skin, spine } from './music/tape.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches, LOCK = ['LINK_NOT_FRIEND', 'LINK_FORBIDDEN'];
const ms = (t) => (t == null ? null : typeof t === 'number' ? t : Date.parse(t));
export const queue = (s) => s.list('track', { state: '' });
export const played = (s) => s.list('track', { state: 'played', sort: (a, b) => (b.data.when || b.changed) - (a.data.when || a.changed) });
export const lines = (s, id) => s.list('line', { parent: id, sort: (a, b) => a.pos - b.pos || a.made - b.made });
export const whose = (app, x) => (x.author === app.me ? '你' : app.room.nameOf(x.author));
const join = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join('、') + '和' + a.at(-1));

export default {
  async open(app, item) {
    await css(import.meta.url, './music.css'); let deck, locked = '';
    try { const r = await rpc('deck', { p_room: app.room.id }); deck = { marks: [], ...r.item, data: r.item.data || {} }; deck.marks = deck.marks.map((m) => ({ ...m, at: ms(m.at) })); }
    catch (e) { deck = app.store.list('deck')[0]; if (!deck) throw e; if (LOCK.includes(e.code)) locked = '你們現在不是好友，只能看以前聽過的。'; }
    const play = listen.adopt(app, deck), ctx = { app, play, get locked() { return frozen(app) || locked; }, jobs: new Map(), seat: cache('music.say.' + app.room.id) };
    app.on(() => listen.release(play)); const view = deckPage(ctx), x = item && app.store.get(item);
    if (item && !x) app.toast('那一首已經不在了。'); else if (x?.kind === 'tape') (await import('./music/pages.mjs')).tapePage(ctx, x.id); else if (x?.kind === 'line' || (x?.kind === 'track' && x.state !== 'on')) (await import('./music/pages.mjs')).songPage(ctx, x.kind === 'line' ? x.parent : x.id);
    return view;
  },
  brief(app) { const d = app.store.list('deck')[0], t = d && app.store.get(d.data.track); return t && d.data.playing ? '正在放：' + t.title : ''; }
};

const pages = () => import('./music/pages.mjs');
const to = (ctx, fn, ...a) => () => pages().then((m) => m[fn](ctx, ...a)).catch((e) => ctx.app.stage.fail(e));

// ---------- 主畫面 ----------
function deckPage(ctx) {
  const { app, play } = ctx, s = app.store, reels = [null, null], spins = [null, null]; let W = 390, wide = false, drag = null, turned = '', say = null, words = null, digits = [];
  return app.push((v) => {
    v.el.classList.add('music-view'); const song = () => s.get(play.data.track), len = () => (+play.data.len || +song()?.data.ms || 0) / 1000;
    const me = () => listen.inside(app.room.id), can = () => play.can(app.lead) && !ctx.locked, act = (n, d) => { listen.touch(); return play.act(n, d); };
    words = new Words({ app, hold: (x, el) => lineMenu(ctx, x, el) });
    v.right(iconBtn('plus', '放歌', to(ctx, 'addPage')), app.more(() => menu(ctx)));

    // ── 動作 ──
    const getIn = app.run(async () => { listen.touch(); if (me() === 'other') { listen.stopOther(); await new Promise((r) => setTimeout(r, 60)); } await listen.join(play); if (!play.data.playing && play.data.track && !play.here().some((x) => x.p !== app.me)) await play.act('play'); });
    const next = app.run(async () => {
      const t = song(); if (!t) return act('play'); if (app.room.direct) return act('turn', { from: t.id, to: 'next' });
      if (myMark(t, 'skip')) return act('skip', { from: t.id, on: false });
      const r = await act('skip', { from: t.id }); if (r.done && s.get(t.id)?.state === 'on' && play.data.track === t.id) app.toast('記下了。一半的人想跳過就會換歌。');
    });
    const open = (e) => { if (ctx.locked) return app.toast(ctx.locked); say ||= composer(ctx, v, () => { say = null; }); say.focus(); e?.currentTarget?.blur?.(); };

    // ── 機器 ──
    const jack = (n, i) => { const holes = Math.min(8, Math.max(4, n)), first = Math.floor((holes - n) / 2); return W / 2 + (first + i - (holes - 1) / 2) * 34; };
    const people = () => {
      const here = play.here(), sum = here.map((x) => ({ id: x.p, who: app.room.person(x.p), state: x.p === app.me ? (listen.state === 'ok' || listen.state === 'idle' ? '' : 'dim') : x.s ? 'dim' : '', s: x.s }));
      if (!me() && !ctx.locked) sum.push({ id: app.me, who: app.room.person(app.me), state: 'out' });
      const most = Math.min(8, Math.floor((W - 24) / 46)), cut = sum.slice(0, most), size = cut.length > 5 ? 38 : 44, gap = Math.min(88, (W - 56) / cut.length);
      return h('button.music-people', { style: { height: '98px' }, onclick: () => listeners(ctx), 'aria-label': here.length ? join(here.map((x) => (x.p === app.me ? '你' : app.room.nameOf(x.p)))) + '在聽' : '還沒有人在聽' },
        cords(cut.map((p, i) => ({ ...p, tone: 't' + (i % 8), x: W / 2 + (i - (cut.length - 1) / 2) * gap })), W, 6 + size, 98, (i) => jack(cut.length, i)),
        cut.map((p, i) => h('span.music-face', { key: p.id, class: p.state, style: { left: W / 2 + (i - (cut.length - 1) / 2) * gap - size / 2 + 'px' } }, avatar(p.who, size))));
    };
    const machine = () => {
      const t = song(), L = len(), p = play.pos(), n = Math.max(1, play.here().length + (me() ? 0 : 1)), holes = Math.min(8, Math.max(4, n)), d = play.data;
      return h('div.music-wm', { key: 'wm', class: d.playing && 'run' },
        h('div.music-wm-rail', { 'aria-hidden': 'true' }, Array.from({ length: holes }, (_, i) => h('i', { style: { left: jack(holes, i) - (W - W0()) / 2 + 'px' } }))),
        h('div.music-wm-top', h('div.music-wm-bay', t ? cassette({ key: t.id, uid: 'now', k: skin(t.id), title: t.title, artist: t.data.artist || '', by: whose(app, t) + '放的', p: L ? p / L : 0, reel: (el, i) => { reels[i] = el; } }) : h('div.music-wm-none', { key: 'none' }, h('i'), h('i'), h('p', ctx.locked ? '現在沒有在放歌' : '裡面還沒有帶子'))),
          h('div.music-wm-side', h('button.music-wm-hot', { onclick: open, disabled: !t || !!ctx.locked, 'aria-label': '在這一秒送一句' }), h('span', '送一句'), h('div.music-wm-count', { ref: (el) => { digits = [...el.querySelectorAll('i')]; }, 'aria-hidden': 'true' }, [0, 1, 2, 3].map((i) => h('i', { key: 'd' + i, keep: true }))), h('small', L ? time.track(L) : ''))),
        t && h('div.music-wm-scrub', { key: 'scrub' }, range(drag ?? p, (x, done) => { if (!can()) { if (done) { app.toast('現在由管理者控制。'); drag = null; v.redraw(); } return; } drag = x; count(x); if (done) { act('seek', { pos: x }).catch((e) => app.stage.fail(e)).finally(() => { drag = null; }); } }, { min: 0, max: Math.max(1, Math.round(L)), label: '放到第幾秒', key: 'range' }),
          h('span.music-wm-marks', { 'aria-hidden': 'true' }, L ? lines(s, t.id).slice(0, 80).map((x) => h('i', { key: x.id, class: 't' + (Math.max(0, app.room.people.findIndex((m) => m.id === x.author)) % 8), style: { left: Math.min(100, x.pos / L * 100) + '%' } })) : null)),
        h('div.music-wm-keys', { key: 'keys' }, keys(t)));
    };
    const key = (glyph, label, fn, o = {}) => h('button.music-wm-key', { key: o.key || glyph, class: [o.on && 'down', o.wide && 'wide'], 'aria-label': label, 'aria-pressed': o.on, onclick: fn, disabled: !!o.off }, icon(glyph, 'fill'), o.sub && h('small', o.sub));
    const keys = (t) => {
      if (ctx.locked) return null;
      if (!t && !queue(s).length) return btn('放第一首歌', to(ctx, 'addPage'), { kind: 'main', icon: 'plus', block: true });
      if (!me()) return btn('加入一起聽', getIn, { kind: 'main', icon: 'headphones', block: true });
      if (listen.state === 'tap') return btn('點一下接著聽', () => { listen.touch(); listen.tell(); }, { kind: 'main', icon: 'headphones', block: true });
      const on = !!play.data.playing, votes = t ? marks(t, 'skip').length : 0, need = Math.ceil(play.here().length / 2), free = can();
      return [key('skip-back', '上一首', app.run(() => act('turn', { from: t?.id, to: 'prev' })), { off: !free || (!t && !played(s).length) }),
        key(on ? 'pause' : 'play', on ? '暫停' : '播放', app.run(() => act(on ? 'pause' : 'play')), { key: 'play', wide: true, on, off: !free }),
        key('skip-forward', app.room.direct ? '下一首' : '想跳過', next, { off: app.room.direct && !free, on: !app.room.direct && !!t && !!myMark(t, 'skip'), sub: votes && !app.room.direct ? votes + '/' + need : null })];
    };
    const W0 = () => v.inner.querySelector('.music-wm')?.offsetWidth || W - 40;

    // ── 底下：狀態、歌詞、接下來 ──
    const status = (t) => {
      const st = listen.state, mine = me() === 'here'; let text = '', act_ = null;
      if (ctx.locked) text = ctx.locked;
      else if (me() === 'other') text = '你在另一個畫面聽這一台。這裡按的一樣算數。';
      else if (!me()) { const here = play.here(); text = here.length ? join(here.slice(0, 3).map((x) => app.room.nameOf(x.p))) + (here.length > 3 ? '等 ' + here.length + ' 個人' : '') + '在聽。加入之後會從同一秒開始。' : t ? '現在沒有人在聽。按加入，從上次停的地方接著放。' : ''; }
      else if (mine && st === 'load') text = listen.part ? '正在拿音檔 ' + Math.round(listen.part * 100) + '%' : t ? '正在找這首歌…' : '';
      else if (mine && st === 'net') { text = '音樂來源連不上，會自己再試。'; act_ = ['現在試', () => listen.retry()]; }
      else if (mine && st === 'x') { text = listen.why.replace(/。?$/, '') + '。其他人可能聽得到。'; act_ = ['再試', () => listen.retry()]; }
      else if (mine && st === 'hid') text = listen.why;
      else if (mine && listen.muted) { text = '你這邊靜音了。'; act_ = ['打開聲音', () => listen.mute(false)]; }
      else if (mine && !can()) text = '現在由管理者控制播放。';
      return text ? h('p.music-note', { key: 'note', role: 'status' }, h('span', text), act_ && h('button', { onclick: act_[1] }, act_[0])) : null;
    };
    const upcoming = (q) => {
      const jobs = [...ctx.jobs.values()];
      return h('section.music-next', { key: 'next' }, h('button.music-next-h', { onclick: to(ctx, 'queuePage') }, h('b', q.length ? '接下來' : '後面沒有歌了'), q.length ? h('span', q.length + ' 首') : null, icon('chevron-right', 17)),
        jobs.map((j) => h('p.music-job', { key: j.id }, h('span.so-clip', { 'data-no-hans': '' }, j.title), h('span', Math.round(j.part * 100) + '%'))),
        h('div.music-stack', q.length ? q.slice(0, wide ? 7 : 2).map((x) => spine({ key: x.id, k: skin(x.id), title: x.title, sub: x.data.artist || whose(app, x) + '放的', time: x.data.ms ? time.track(x.data.ms / 1000) : '', onclick: to(ctx, 'queuePage') })) : !ctx.locked && h('button.music-add', { onclick: to(ctx, 'addPage') }, icon('plus'), '放一首')));
    };
    v.draw(() => {
      const t = song(), q = queue(s), here = play.here(), names = here.map((x) => (x.p === app.me ? '你' : app.room.nameOf(x.p)));
      v.title('一起聽', { sub: names.length > 3 ? names.length + ' 個人在聽' : names.length ? join(names) + '在聽' : app.room.title });
      queueMicrotask(after); words.set(t, t ? lines(s, t.id) : []);
      const bare = !t && !q.length && !ctx.jobs.size;   // 什麼都還沒放：機器擺在中間
      return h('div.music-room', { class: bare && 'bare' }, h('div.music-left', people(), machine(), status(t)), h('div.music-right', bare ? h('p.music-hush', { key: 'off' }, h('small', ctx.locked ? '' : '放進來的歌，每個人都聽得到。'), h('small', ctx.locked ? '' : '停在哪一秒也都一樣。'))
        : [h('div.music-paper', { key: 'paper', keep: true, onclick: (e) => { const x = song(); if (x && !e.target.closest('.music-ln')) to(ctx, 'songPage', x.id)(); }, ref: (el) => queueMicrotask(() => { if (el.isConnected && words.el.parentNode !== el) { el.append(words.el); words.again(); } }) }), upcoming(q)]));
    });

    // ── 每四分之一秒：數字、拉桿、歌詞、輪子 ──
    const count = (x) => { const m = Math.min(99, Math.floor(x / 60)), c = Math.floor(x % 60), txt = String(m).padStart(2, '0') + String(c).padStart(2, '0'); digits.forEach((el, i) => { if (el.textContent !== txt[i]) el.textContent = txt[i]; }); };
    const spin = () => {
      const d = play.data, L = len(), run = !!d.playing && !still(), k = [d.track, d.n, run, L].join(); if (k === turned && spins[0]?.el === reels[0]) return; turned = k; const p = play.pos(), a0 = -(p * 130) % 360, rest = Math.max(.1, (L || 600) - p);
      reels.forEach((el, i) => { spins[i]?.a?.cancel(); if (!el) return; el.style.transform = `rotate(${a0}deg)`; spins[i] = { el, a: run ? el.animate([{ transform: `rotate(${a0}deg)` }, { transform: `rotate(${a0 - 130 * rest}deg)` }], { duration: rest * 1000, delay: play.wait, fill: 'forwards' }) : null }; });
    };
    const after = () => { if (!v.alive) return; frame(true); spin(); };
    let packed = -9;
    const frame = (force) => {
      const p = drag ?? play.pos(), L = len(); count(p); if (drag == null) { const r = v.inner.querySelector('.music-wm-scrub .so-range'); if (r && document.activeElement !== r) setRange(r, p); else if (r) setRange(r, p); }
      words.draw(play.pos()); if (L && (force || Math.abs(p / L - packed) > .004)) { packed = p / L; const [a, b] = pack(packed), l = v.inner.querySelector('.music-wm .tape.l'), r = v.inner.querySelector('.music-wm .tape.r'); l?.setAttribute('r', a.toFixed(1)); r?.setAttribute('r', b.toFixed(1)); }
    };
    let tt = 0; const tick = () => { clearTimeout(tt); if (!v.alive) return; const top = app.stage.top === v && !hidden(); if (top && play.data.playing) frame(); tt = setTimeout(tick, top && play.data.playing ? 250 : 900); };
    const size = () => { const w = v.el.offsetWidth, two = w >= 700; const n = two ? Math.min(480, Math.round((w - 72) * .54)) + 40 : w; if (n !== W || two !== wide) { W = n; wide = two; v.el.classList.toggle('music-two', two); v.el.style.setProperty('--w', W + 'px'); v.redraw(); } };
    const ro = new ResizeObserver(size); ro.observe(v.el); v.on(() => ro.disconnect()); queueMicrotask(size);
    v.on(play.on(() => v.redraw())); v.on(listen.on(() => v.redraw())); v.on(() => { clearTimeout(tt); spins.forEach((x) => x?.a?.cancel()); }); v.onShow(() => { turned = ''; tick(); });
    const wake = () => { if (!document.hidden) { turned = ''; tick(); v.redraw(); } }; document.addEventListener('visibilitychange', wake); v.on(() => document.removeEventListener('visibilitychange', wake)); tick();
  });
}

// ---------- 送一句：停在按下去的那一秒 ----------
function composer(ctx, v, closed) {
  const { app, play } = ctx, s = app.store, track = play.data.track; let at = play.pos(), text = ctx.seat.get() || ''; let field = null;
  const end = () => { ctx.seat.set(text); v.foot(); v.el.classList.remove('saying'); closed(); };
  const send = async () => { const body = text.trim(); if (!body) { end(); return; } text = ''; ctx.seat.drop(); const p = s.add('line', { parent: track, body: body.slice(0, 120), pos: Math.round(at * 10) / 10 }); end(); try { await p; } catch (e) { ctx.seat.set(body); app.stage.fail(e); } };
  v.el.classList.add('saying');
  v.foot(h('form.mi-quick.music-say', { key: 'say', onsubmit: (e) => { e.preventDefault(); send(); } }, h('button.at', { type: 'button', 'aria-label': '改成現在這一秒', onclick: (e) => { at = play.pos(); paint(e.currentTarget, time.track(at)); field?.focus(); } }, time.track(at)),
    h('input', { ref: (el) => { field = el; }, value: text, maxlength: 120, placeholder: '這一秒想說的話', 'aria-label': '這一秒想說的話', enterkeyhint: 'send', oninput: (e) => { text = e.currentTarget.value; }, onblur: () => setTimeout(() => { if (!text.trim() && field && document.activeElement !== field && v.alive && v.f) end(); }, 260) }), h('button.so-ib', { type: 'submit', 'aria-label': '送出' }, icon('send'))));
  return { focus: () => { at = text.trim() ? at : play.pos(); field?.focus(); } };
}
export function lineMenu(ctx, x, el) {
  const { app } = ctx, s = app.store, mine = x.author === app.me, on = !!myMark(x, 'like'), run = (p) => p.catch((e) => app.stage.fail(e));
  app.stage.menu(el, [!ctx.locked && { icon: 'heart', label: on ? '收回喜歡' : '喜歡這句', run: () => run(s.mark(x.id, 'like', on ? null : true)) }, { icon: 'skip-back', label: '回到這一句', sub: time.track(x.pos), disabled: x.parent !== ctx.play.data.track || !ctx.play.can(app.lead) || !!ctx.locked, run: () => run(ctx.play.act('seek', { pos: Math.max(0, x.pos - 2) })) },
    !ctx.locked && (mine || app.lead) && { icon: 'trash', label: '拿掉', bad: true, run: async () => { try { await s.drop(x.id); app.toast('拿掉了', { action: { label: '復原', run: () => run(s.restore(x.id)) } }); } catch (e) { app.stage.fail(e); } } }]);
}

// ---------- 誰在聽、選單 ----------
function listeners(ctx) {
  const { app, play } = ctx, says = { load: '還在找這首歌', x: '這首在他那邊放不出來', tap: '等他點一下' };
  const l = app.stage.sheet({ title: '誰在聽', onClose: () => off(), body: () => { const here = play.here(), on = new Set(here.map((x) => x.p)), rest = app.room.people.filter((m) => !on.has(m.id)); return [here.length ? list(here.map((x) => row({ key: x.p, person: app.room.person(x.p), title: x.p === app.me ? '你' : app.room.nameOf(x.p), sub: x.p === app.me && listen.muted ? '你這邊靜音了' : says[x.s] || '同一秒' }))) : h('p.so-lead', '現在沒有人插著耳機。'), rest.length ? h('p.so-note', '不在這裡：' + rest.slice(0, 12).map((m) => (m.id === app.me ? '你' : app.room.nameOf(m.id))).join('、') + (rest.length > 12 ? '等 ' + rest.length + ' 個人' : '')) : null]; } });
  const off = play.on(() => l.redraw());
}
function menu(ctx) {
  const { app, play } = ctx, inside = listen.inside(app.room.id), s = app.store;
  const t = s.get(play.data.track), said = t ? lines(s, t.id).length : 0;
  return [t && { icon: 'quote', label: '這首歌上的話', sub: said ? said + ' 句' : '也看整首歌詞', run: to(ctx, 'songPage', t.id) }, { icon: 'list-music', label: '接下來的歌', run: to(ctx, 'queuePage') }, { icon: 'history', label: '放過的', run: to(ctx, 'pastPage') }, { icon: 'radio', label: '錄成的帶子', sub: s.list('tape').length ? s.list('tape').length + ' 卷' : '把這一週放過的收成一卷', run: to(ctx, 'tapesPage') },
    { icon: 'sliders', label: '播放設定', run: () => settings(ctx) }, inside === 'here' && { icon: listen.muted ? 'volume' : 'volume-off', label: listen.muted ? '打開我這邊的聲音' : '我這邊先靜音', run: () => listen.mute(!listen.muted) },
    inside && { icon: 'log-out', label: '拔掉耳機', sub: '其他人會繼續聽', run: app.run(async () => { if (inside === 'other') listen.stopOther(); else await listen.leave(); }) }].filter(Boolean);
}
export function settings(ctx) {
  const { app, play } = ctx, set = (d) => play.act('set', d).then(() => l.redraw()).catch((e) => { app.stage.fail(e); l.redraw(); });
  const l = app.stage.sheet({ title: '播放設定', body: () => [section('放完之後', h('div.music-seg', segmented([['', '停下來'], ['all', '從頭再放'], ['one', '重複這首']], play.data.loop || '', (x) => (play.can(app.lead) ? set({ loop: x }) : app.toast('現在由管理者控制。'))))),
    !app.room.direct && section('誰可以控制', list(switchRow({ title: '只有管理者能按播放、換歌', sub: '其他人還是可以放歌、投票跳過', on: play.data.who === 'lead', onchange: (on) => { if (!app.lead) throw Object.assign(new Error('只有管理者可以改'), { code: 'LINK_FORBIDDEN' }); return play.act('set', { who: on ? 'lead' : 'any' }); } }))),
    h('p.so-note', '在鎖定畫面按暫停、拿下耳機，只會停你這邊。藍牙耳機會慢一點點，是耳機的關係。')] });
}
