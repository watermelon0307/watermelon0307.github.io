// 一場放映：等候室 → 放映 → 散場。同一頁換內容，播放器只建一次。
// 一定要成立的事：
// · 檔案、YouTube 照伺服器的進度自動對齊；bilibili 的官方播放器不給進度，只能倒數三秒大家一起按，畫面上照實說。
// · 彈幕只疊在自己的檔案上；YouTube、bilibili 的播放器不蓋任何東西，彈幕走在下面那一條。
// · 防劇透：還沒看到的那一段，彈幕和留言不會先出現。
import { h, icon, btn, iconBtn, avatar, avatars, segmented, section, name, field, area, time, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { pick } from '../social/media.mjs';
import { fileURL } from './files-store.mjs';
import { Table, Chase, posOf } from './stage-clock.mjs';
import { FilePlayer, YtPlayer, biliFrame, WHY, measure, mmss } from './stage-media.mjs';
import { locked, lockBar, oops, pickPeople } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { ticket, SRC, mine, score } from './cinema-art.mjs';
import { Rain, COLORS } from './cinema-rain.mjs';
await css(import.meta.url, './stage-dark.css');

/** 同一場在「觀影清單」裡的編號：兩個人同時打分也不會變成兩部 */
const filmId = (id) => { const x = id.replace(/-/g, ''), y = x.slice(16) + x.slice(0, 16); return y.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, '$1-$2-4$3-8$4-$5'); };

export function room(app, id) {
  const s = app.store; if (!s.get(id)) return;
  return app.push((v) => {
    const tb = new Table({ room: app.room.id, app: 'cinema', store: s, item: id }), fail = oops(app, () => v.redraw()), act = (fn) => app.run(async () => { try { await fn(); } catch (e) { fail(e); } });
    const X = () => s.get(id), src = X().data.src, over = src === 'file' || src === 'own', lock = () => locked(app), who = (p) => (p === app.me ? '我' : app.room.nameOf(p));
    let player = null, chase = null, rain = null, load = null, err = '', held = false, ready = false, drag = false, show = true, tint = 0, spoil = false, wide = false, warn = '', text = '', turning = false, gate = '';
    v.el.classList.add('ci', 'ci-room'); v.on(() => { chase?.stop(); player?.drop(); tb.close(); document.fullscreenElement && document.exitFullscreen?.().catch(() => {}); });
    tb.kick = (e) => { if (e.code === 'LINK_GONE') v.close(); else fail(e); };
    const boss = () => { const d = X()?.data || {}; return d.who !== 'host' || (d.host ? d.host === app.me : X().author === app.me) || !app.room.direct && app.room.lead; }, can = () => !lock() && boss(), dur = () => X()?.data.dur || player?.dur() || 0, pos = () => { const p = Math.max(0, tb.pos()); return dur() ? Math.min(dur(), p) : p; };
    v.right(app.more(() => { const x = X(); return !x ? [] : [!lock() && x.state !== 'done' && { icon: 'user-check', label: '誰能控制', run: control }, !lock() && x.state === 'play' && can() && { icon: 'door-open', label: '散場', run: finish }, x.state === 'done' && { icon: 'film', label: '看觀影清單', run: () => app.open('watch', filmId(id)) }, !lock() && x.state === '' && (x.author === app.me || app.room.lead) && { icon: 'pencil', label: '改片名', run: async () => { const t = await app.stage.ask({ title: '改片名', value: x.title, max: 100, allowEmpty: false }); if (t) s.save(id, { title: t }).catch(fail); } },
      !lock() && (x.author === app.me || app.room.lead) && { icon: 'trash', label: '刪除這場', bad: true, run: async () => { if (await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: '彈幕和分數會一起刪除。', ok: '刪除', danger: true })) s.drop(id).then(() => v.close(), fail); } }].filter(Boolean); }, { share: () => X() }));

    // ---------- 播放器 ----------
    const hear = (t, a, b) => {
      if (t === 'ready') { const x = X(), d = player.dur(); if (d > 1 && !x.data.dur) s.save(id, { data: { dur: Math.round(d * 10) / 10 } }).catch(() => {}); if (d > 1 && x.data.dur && Math.abs(d - x.data.dur) > 2 && src === 'own') warn = '你的檔案' + (d > x.data.dur ? '長了 ' : '短了 ') + mmss(Math.abs(d - x.data.dur)) + '，進度可能對不上'; chase?.kick(); }
      if (t === 'error') err = src === 'yt' ? WHY[a] || WHY.broken : '這台裝置播不了這個檔案';
      if (t === 'user' && X()?.state === 'play') { const on = tb.play?.on, p = a === 'pause' && on ? tb.act('pause', { pos: b }) : a === 'play' && !on ? tb.act('play') : a === 'seek' && Math.abs(b - pos()) > 2 ? tb.act('seek', { pos: b }) : null; p?.catch((e) => { fail(e); chase?.kick(); }); }
      v.redraw();
    };
    const follow = () => { chase = new Chase(player, () => (X()?.state === 'play' && tb.play ? { on: tb.play.on, at: posOf(tb.play), dur: X().data.dur } : null), { ended: finish_, blocked: (b) => { held = b; v.redraw(); } }); };
    function finish_() { if (turning || X()?.state !== 'play' || !boss()) return; turning = true; tb.act('over').catch(() => {}).finally(() => { turning = false; }); }
    async function mountPlayer() {
      const box = v.inner.querySelector('.ci-screen > .p'); if (!box || player || box.firstChild || err) return;
      if (src === 'yt') { player = new YtPlayer(X().data.ref, hear, Math.max(0, tb.pos())); box.append(player.el); follow(); return; }
      if (src === 'bili') { box.append(biliFrame(X().data.ref, X().data.p || 1)); return; }
      if (src === 'own' && !mine.has(id)) return;
      const el = h('video', { playsinline: '', preload: 'auto' }); el.disableRemotePlayback = true; box.append(el); player = new FilePlayer(el, hear); follow();
      try { let u; if (src === 'own') { u = URL.createObjectURL(mine.get(id)); v.on(() => URL.revokeObjectURL(u)); } else { load = 0; u = await fileURL(X().data.ref, (p) => { load = p; v.redraw(); }); load = null; } if (!v.alive) return; player.load(u); if (X().state === '') el.pause(); v.redraw(); } catch (e) { load = null; err = e.code === 'LINK_NOT_FOUND' ? '檔案已經不在了' : '沒有載到影片'; player.drop(); chase.stop(); v.redraw(); }
    }
    const openOwn = async () => { const [f] = await pick({ accept: 'video/*,.mp4,.webm,.mov,.m4v,.mkv' }); if (!f) return; if (!await measure(f, 'video')) { app.toast('這台裝置讀不出這個影片'); return; } mine.set(id, f); err = ''; v.redraw(); if (X().state === '') setReady(true); };
    const setReady = (on) => { ready = on; return tb.set(on ? { ready: true } : {})?.catch(fail); };
    const go = act(async () => { await player?.el.play?.()?.then?.(() => player.pause(), () => {}); await tb.act('start'); });

    // ---------- 每 0.2 秒：進度、倒數、彈幕 ----------
    const $ = (q) => v.inner.querySelector(q), notes = () => s.list('note', { parent: id }).map((n) => ({ ...n, mine: n.author === app.me })).sort((a, b) => a.data.t - b.data.t || a.made - b.made);
    let list = [], listRev = -1, lastSeen = -1;
    const run = () => {
      const x = X(); if (!x) { v.close(); return; } mountPlayer();
      const cd = $('.ci-count'), raw = tb.pos(), wait = x.state === 'play' && tb.play?.on && raw < 0; if (cd) { const t = wait ? String(Math.min(3, Math.ceil(-raw))) : ''; if (cd.textContent !== t) cd.textContent = t; }
      const g = x.state === 'play' ? wait ? 'wait' : tb.play?.on ? 'on' : 'off' : x.state; if (g !== gate) { gate = g; if (g === 'wait' || g === 'on') import('./music-deck.mjs').then((m) => m.deckNow()?.leave(), () => {}); v.redraw(); }   // 開演了，一起聽先停
      if (x.state !== 'play') { const l = $('.ci-left'); if (l) l.textContent = x.due ? leftOf(x.due - s.now()) : ''; return; }
      const box = $('.ci-time'), p = pos(), d = dur();
      if (box) { const bar = box.firstChild; bar.disabled = !can() || !d; if (!drag) { const k = d ? p / d * 1000 : 0; bar.value = String(k); bar.style.setProperty('--at', k / 10 + '%'); box.querySelector('.a').textContent = mmss(p); } box.querySelector('.b').textContent = d ? mmss(d) : ''; }
      const rb = $('.ci-rain'); if (rb && (!rain || rain.box !== rb)) rain = new Rain(rb, over ? 4 : 2);
      if (listRev !== s.rev || s.ops.size) { listRev = s.rev; list = notes(); } if (rain) { rain.on = show; rain.feed(list, player && !player.waiting && player.ready && src !== 'yt' ? player.time() : p, !!tb.play?.on && raw >= 0); }
      const n = list.filter((q) => q.data.t <= p + 1).length; if (n !== lastSeen) { lastSeen = n; v.redraw(); }
    };
    const leftOf = (ms) => (ms <= 0 ? '時間到了' : ms < 36e5 ? '還有 ' + mmss(ms / 1000) : '還有 ' + time.span(ms));
    const tick = setInterval(run, 200); v.on(() => clearInterval(tick)); v.on(s.on(() => { v.redraw(); })); v.on(tb.on(() => { v.redraw(); }));
    if (!lock() && X().state !== 'done') tb.join().then(() => { v.redraw(); chase?.kick(); }, fail); else tb.open().catch(() => {});

    const timeBar = () => h('div.ci-time', { key: 'time', keep: true }, h('input', { type: 'range', min: 0, max: 1000, step: 1, value: '0', 'aria-label': '進度', 'data-no-press': '', oninput: (e) => { drag = true; $('.ci-time .a').textContent = mmss(e.currentTarget.value / 1000 * dur()); e.currentTarget.style.setProperty('--at', e.currentTarget.value / 10 + '%'); }, onchange: (e) => { const t = e.currentTarget.value / 1000 * dur(); drag = false; tb.act('seek', { pos: t }).then(() => chase?.kick(), fail); } }), h('span.a', '0:00'), h('span.b'));
    const jump = (n) => act(() => tb.act('seek', { pos: Math.max(0, pos() + n) }));
    const send = act(async () => { const b = text.trim(); if (!b) return; const d = { t: Math.round(pos() * 10) / 10, c: tint, ...(spoil ? { spoil: true } : {}) }, p = s.add('note', { parent: id, body: b, data: d }); text = ''; const i = v.f?.querySelector('input'); if (i) i.value = ''; rain?.fly({ id: p.id, body: b, data: d, mine: true }); v.redraw(); await p; });

    v.draw(() => {
      const x = X(); if (!x) return null; v.title(x.state === 'done' ? '票根' : x.title, x.state === 'done' ? {} : { sub: x.state === 'play' ? '' : app.room.title }); queueMicrotask(() => v.alive && run());
      if (x.state === 'done') { v.foot(null); v.el.classList.remove('st-dark'); chase?.stop(); player?.drop(); player = null; return after(x); }
      v.el.classList.toggle('st-dark', x.state === 'play');
      if (x.state === '') { v.foot(lock() ? null : foyerFoot(x)); return foyer(x); }
      v.foot(lock() ? null : h('div.ci-say', { key: 'say' }, h('button.dot', { class: 'c' + tint, 'aria-label': '彈幕顏色', onclick: () => { tint = (tint + 1) % COLORS; v.redraw(); } }, h('i')), h('input', { 'aria-label': '彈幕', placeholder: '發彈幕', maxlength: 80, enterkeyhint: 'send', value: text, oninput: (e) => { text = e.currentTarget.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } } }), h('button.sp', { 'aria-pressed': spoil, onclick: () => { spoil = !spoil; v.redraw(); } }, '劇透'), iconBtn('send', '送出', send)));
      const on = tb.play?.on, note = err || warn || (load != null ? '載入 ' + Math.round(load * 100) + '%' : tb.lost > 1 ? '連不上伺服器，正在重試' : ''), seen = list.filter((q) => q.data.t <= pos() + 1), wait = gate === 'wait';
      return [h('div.ci-screen', { key: 'screen', class: [over && 'mine', wide && 'wide'] }, h('div.p', { key: 'p', keep: true }), over && h('div.ci-rain', { key: 'rain', keep: true, 'aria-hidden': 'true' }), over && h('div.ci-count', { key: 'cd', keep: true, 'aria-live': 'assertive' }),
          src === 'own' && !mine.has(id) && h('div.ask', { key: 'ask' }, h('b', name(x.data.file || x.title)), btn('打開檔案', openOwn, { kind: 'main', small: true })), held && h('button.ask', { key: 'held', onclick: () => chase.allow() }, icon('play', 34), h('b', '點一下繼續看')), over && iconBtn(wide ? 'minimize' : 'maximize', wide ? '離開全螢幕' : '全螢幕', full, { class: 'full' })),
        !over && h('div.ci-lane', { key: 'lane' }, h('div.ci-rain', { key: 'rain', keep: true, 'aria-hidden': 'true' }), h('div.ci-count', { key: 'cd', keep: true, 'aria-live': 'assertive' }), src === 'bili' && !wait && !list.length && h('p', { key: 'tip' }, on ? '倒數完，一起按播放' : '已暫停，請一起按暫停')),
        note && h('p.ci-warn', { key: 'note', role: 'status' }, note),
        timeBar(),
        h('div.ci-keys', { key: 'keys' }, h('button.so-chip', { key: 'rainbtn', 'aria-pressed': show, onclick: () => { show = !show; if (!show) rain?.clear(); v.redraw(); } }, '彈幕'), h('span.mid', { key: 'mid' }, src !== 'bili' && iconBtn('rewind', '倒退 10 秒', jump(-10), { disabled: !can() }), h('button.play', { 'aria-label': on ? '暫停' : '播放', disabled: !can(), onclick: src === 'bili' && !on ? act(() => tb.act('start', { pos: pos() })) : act(async () => { if (held) await chase.allow(); else await tb.act(on ? 'pause' : 'play', on ? { pos: player?.ready ? player.time() : pos() } : {}); }) }, icon(on ? 'pause' : 'play', on ? '' : 'go')), src !== 'bili' && iconBtn('fast-forward', '快轉 10 秒', jump(10), { disabled: !can() })), src === 'bili' ? h('button.so-chip', { key: 'again', disabled: !can(), onclick: act(() => tb.act('start', { pos: pos() })) }, '重數') : h('span.who', { key: 'who' }, crowd(26))),
        src === 'bili' && h('p.ci-warn.quiet', { key: 'bili' }, '進度是估算的，差太多就按「重數」'),
        h('div.ci-notes', { key: 'notes' }, seen.length < list.length && h('p.more', { key: 'more' }, '後面還有 ' + (list.length - seen.length) + ' 則，看到再出現'), seen.slice(-80).reverse().map((n) => h('div.n', { key: n.id }, h('time', mmss(n.data.t)), avatar(app.room.person(n.author), 26), h('p', n.data.spoil && !n.mine && !open.has(n.id) ? h('button.sp', { onclick: () => { open.add(n.id); v.redraw(); } }, '有劇透，點開看') : name(n.body)), !n.mine && h('button.like', { 'aria-pressed': !!myMark(n, 'like'), 'aria-label': '喜歡', disabled: lock(), onclick: () => s.mark(n.id, 'like', !myMark(n, 'like')).catch(fail) }, icon('heart'), marks(n, 'like').length || ''), (n.mine || app.room.lead && !app.room.direct) && !lock() ? iconBtn('x', '刪除彈幕', () => s.drop(n.id).catch(fail)) : null)), !list.length && h('p.more', { key: 'none' }, '還沒有彈幕'))];
    });
    const open = new Set(), crowd = (size, max = 4) => avatars(tb.here.map((p) => app.room.person(p.p)), size, max);
    function full() {
      const box = $('.ci-screen'), el = box; wide = !wide; if (wide && el.requestFullscreen) el.requestFullscreen().then(() => screen.orientation?.lock?.('landscape').catch(() => {}), () => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); v.redraw();
    }
    const fs = () => { if (!document.fullscreenElement && wide) { wide = false; v.redraw(); } }; document.addEventListener('fullscreenchange', fs); v.on(() => document.removeEventListener('fullscreenchange', fs));
    const finish = async () => { if (await app.stage.confirm({ title: '散場？', text: '大家會一起到打分的地方，這場不能再播放。', ok: '散場' })) tb.act('over').catch(fail); };
    function control() { const l = app.stage.sheet({ title: '誰能控制', body: () => { const d = X().data, put = (p) => can() ? tb.act('set', p).then(() => l.redraw(), fail) : app.toast('現在由主持人控制'); return [segmented([['all', '所有人'], ['host', '主持人']], d.who || 'all', (k) => put({ who: k }), { label: '誰能控制' }), d.who === 'host' ? h('div.so-fld', { key: 'h' }, h('div.lb', '主持人'), pickPeople(app.room, [d.host || X().author], (ids) => ids[0] && put({ host: ids[0] }), { one: true })) : null]; } }); }

    // ---------- 等候室 ----------
    function foyer(x) {
      const here = tb.here, come = marks(x, 'come').map((m) => m.p).filter((p) => !here.some((q) => q.p === p));
      return [lockBar(app), h('div.ci-hall', { key: 'hall' }, ticket(x, { big: true, sub: SRC[src] }), x.due && h('p.ci-left', { key: 'left', keep: true })),
        section('到場 ' + here.length, { key: 'here' }, h('div.so-list.ci-seats', here.length ? here.map((p) => h('div.seat', { key: p.p }, avatar(app.room.person(p.p), 36), h('b', name(who(p.p))), h('small', { class: p.v?.ready && 'ok' }, p.v?.ready ? '準備好了' : '入座'))) : h('p.ci-warn.quiet', { key: 'no' }, '還沒有人到'), come.map((p) => h('div.seat.off', { key: p }, avatar(app.room.person(p), 36), h('b', name(who(p))), h('small', '會到'))))),
        src === 'own' && h('p.so-note.ci-tip', { key: 'own' }, '每個人打開同一個檔案：' + (x.data.file || x.title)), src === 'bili' && h('p.so-note.ci-tip', { key: 'bili' }, 'bilibili 不能自動同步。倒數三秒後，大家一起按播放。'),
        over && src === 'file' ? h('div.ci-screen.hide', { key: 'screen' }, h('div.p', { key: 'p', keep: true })) : null, load != null || err ? h('p.ci-warn', { key: 'note', class: !err && 'quiet' }, err || '影片載入 ' + Math.round(load * 100) + '%') : null];
    }
    function foyerFoot(x) {
      const early = x.due && x.due - s.now() > 30 * 6e4, mineC = !!myMark(x, 'come');
      if (early) return [btn(mineC ? '取消會到' : '我會到', () => s.mark(id, 'come', !mineC).catch(fail), { key: 'come' }), btn('提早開演', go, { key: 'go', disabled: !can() })];
      if (src === 'own' && !mine.has(id)) return btn('打開檔案', openOwn, { kind: 'main', block: true, icon: 'film' });
      return [btn(ready ? '還沒好' : '準備好了', () => { ready = !ready; setReady(ready); v.redraw(); }, { key: 'ready' }), btn('開演', go, { key: 'go', kind: 'main', icon: 'clapperboard', disabled: !can() })];
    }

    // ---------- 散場 ----------
    function after(x) {
      const all = marks(x, 'rate').filter((m) => m.v?.n), my = myMark(x, 'rate'), r = score(x), ns = notes();
      return [lockBar(app), h('div.ci-hall', { key: 'hall' }, ticket(x, { big: true, torn: true, sub: SRC[src], end: r ? h('em', String(r.avg)) : null })),
        !lock() && (!my?.n || rating) ? rate(x, my) : null,
        all.length ? section('評分', { key: 'rates', more: my?.n && !lock() && !rating ? { label: '改分數', onclick: () => { rating = { n: my.n, t: my.t || '' }; v.redraw(); } } : null }, h('div.so-list', all.map((m) => h('div.ci-rate', { key: m.p }, avatar(app.room.person(m.p), 36), h('span.x', h('b', name(who(m.p))), m.v.t && h('p', name(m.v.t))), h('em', String(m.v.n)))))) : null,
        ns.length ? section('彈幕 ' + ns.length, { key: 'ns' }, h('div.so-list.ci-notes', { style: { padding: '6px 14px' } }, ns.slice(0, 200).map((n) => h('div.n', { key: n.id }, h('time', mmss(n.data.t)), avatar(app.room.person(n.author), 26), h('p', name(n.body)))))) : null];
    }
    let rating = null;
    function rate(x, had) {
      const d = (rating ||= { n: had?.n || 0, t: had?.t || '' });
      return section('打分', { key: 'rate' }, h('div.so-card', h('div.ci-ten', { role: 'radiogroup', 'aria-label': '分數' }, Array.from({ length: 10 }, (_, i) => h('button', { key: i, role: 'radio', 'aria-checked': d.n === i + 1, class: d.n >= i + 1 && 'on', 'aria-label': i + 1 + ' 分', onclick: () => { d.n = i + 1; v.redraw(); } }, String(i + 1)))),
        field(null, area({ id: 'ci-say', value: d.t, max: 200, rows: 2, label: '一句感想', placeholder: '一句感想（選填）', oninput: (t) => { d.t = t; } })), h('div', { style: { marginTop: '12px' } }, btn('送出', act(async () => { await s.mark(id, 'rate', { n: d.n, t: d.t.trim() }); rating = null; v.redraw(); await toWatch(x, d).then(() => app.toast('已放進觀影清單'), () => {}); }), { kind: 'main', block: true, disabled: !d.n }))));
    }
    /** 看完的片子也放進「觀影清單」（同一場只會有一筆），分數各自記 */
    async function toWatch(x, d) {
      const f = filmId(id); await rpc('mini_put', { p_room: app.room.id, p_app: 'watch', p_kind: 'film', p_id: f, p_item: { title: x.title, state: 'done', data: { from: 'cinema', show: id, seen: time.dayKey(x.due || x.made) } }, p_ver: null });
      await rpc('mini_mark', { p_id: f, p_kind: 'score', p_value: { n: d.n, t: d.t.trim().slice(0, 80) } });
    }
  });
}
