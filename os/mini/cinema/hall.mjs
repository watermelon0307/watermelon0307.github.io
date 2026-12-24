// 放映廳：燈是暗的，每種色調都一樣。上面是銀幕，下面坐著現在在場的人，再下面是大家說的話。
// 時間軸在伺服器（sync/play.mjs），每支手機放自己的畫面、自己追上（sync/follow.mjs）。離開這一頁就是離場。
import { h, icon, btn, iconBtn, avatar, paint, range, setRange, row, list, section, segmented, switchRow, time } from '../../social/kit.mjs';
import { rpc, uuid, hidden, cache } from '../../social/net.mjs';
import { pick, readData } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { Play } from '../sync/play.mjs';
import { Follower } from '../sync/follow.mjs';
import { Screen } from './screen.mjs';
import { Bullets, Column, REACT, curve, notesOf } from './notes.mjs';
import { leader } from './ticket.mjs';
import * as film from './film.mjs';

export const FILES = '.mp4,.m4v,.mov,.webm,.mkv,video/mp4,video/quicktime,video/webm,video/x-m4v,video/x-matroska';
const LEAD = 5000, LEVEL = ['彈幕 關', '彈幕 少', '彈幕 開'];
const join = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join('、') + '和' + a.at(-1));
/** 7380 → 「2 小時 3 分」 */
export const lasts = (x) => { const m = Math.max(1, Math.round(x / 60)); return !(x > 0) ? '' : m >= 60 ? Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + m % 60 + ' 分' : '') : m + ' 分'; };
const gapText = (ms) => { const s = Math.round(Math.abs(ms) / 1000); return s >= 60 ? Math.floor(s / 60) + ' 分' + (s % 60 ? ' ' + s % 60 + ' 秒' : '') : s + ' 秒'; };
/** 我的檔案跟大家差幾秒：播放器的時間減掉它，才是大家的時間 */
const shift = (p, off) => ({ get ready() { return p.ready; }, get playing() { return p.playing; }, get stalled() { return p.stalled; }, get time() { return p.time - off(); }, get len() { return p.len ? p.len - off() : 0; }, play: () => p.play(), pause: () => p.pause(), seek: (t) => p.seek(Math.max(0, t + off())), ...(p.rate ? { rate: (x) => p.rate(x) } : {}) });
const YT = { 2: '這個 YouTube 連結不完整', 5: 'YouTube 播放器出錯了', 100: '這部影片已經下架或不公開', 101: '這部影片不讓別的網站播', 150: '這部影片不讓別的網站播', 153: '這部影片不讓別的網站播' };

/** o.go：剛剛那一下就是「進場」，不用再按一次；o.saved：新排的場次還在存，等它存好 */
export function hall(ctx, id, after, o = {}) {
  const { app } = ctx, s = app.store, look = cache('cinema.fly'), keep = cache('cinema.say.' + id);
  return app.push((v) => {
    const play = new Play(s, app.room, id);
    let W = 0, wide = false, full = false, auto = false, turned = false, drag = null, fol = null, notes = [], err = '', blocked = false, cues = null, cueOf = '', hud = 0, gone = false, muted = false, sent = 0, loaded = null, sayNode = null, hot = null, raf = 0, timer = 0, leading = false, waitJoin = false;
    const show = () => play.item, d = () => play.data, src = () => d().src || null, on = () => show()?.state === 'on', len = () => (+d().len || 0) / 1000;
    const boss = () => show()?.author === app.me || (app.lead && !app.room.direct), can = () => play.can(boss()) && !ctx.locked, got = () => film.picked.get(id), needFile = () => src()?.t === 'file' && !got();
    const name = (p) => (p === app.me ? '你' : app.room.nameOf(p)), names = (xs) => join(xs.map(name)), wait = () => (d().wait || []).map((w) => w.p), away = () => wait().includes(app.me);
    const act = (n, x) => play.act(n, x).catch((e) => { app.stage.fail(e); }), bossOnly = () => app.toast('這一場由放映的人控制。');
    v.el.classList.add('cinema-hall');

    // ---------- 固定的骨架：銀幕不能重做，影片會斷 ----------
    const pic = new Screen((e, x) => heard(e, x)), fly = new Bullets(app), film_ = leader(), sub = h('p.cinema-h-sub'), over = h('div.cinema-h-over'), hudEl = h('div.cinema-h-hud'), glass = h('div.cinema-h-tap', { onclick: () => (scr.classList.contains('hud') ? scr.classList.remove('hud') : wakeHud()) });
    const scr = h('div.cinema-h-scr', pic.el, sub, fly.el, film_.el, glass, over, hudEl), ctl = h('div.cinema-h-ctl'), rowEl = h('div.cinema-h-row'), say = h('div.cinema-h-say'), col = new Column({ app, tap: (x, el) => noteMenu(x, el) });
    const root = h('div.cinema-box', { keep: true }, h('div.cinema-h-l', h('div.cinema-h-fit', scr), ctl, rowEl), h('div.cinema-h-r', col.el, say));
    pic.hold = () => !d().playing; fly.set(look.get() ?? 2); film_.el.hidden = true;

    // ---------- 進場、換片、開始 ----------
    const status = () => { if (!play.joined) return; const p = pic.player, off = got()?.off || 0; play.say({ ...(needFile() ? { s: 'need' } : err ? { s: 'x' } : blocked ? { s: 'tap' } : pic.steer && p && !p.ready ? { s: 'load' } : {}), ...(off ? { o: off } : {}) }); };
    const read = () => (!play.joined || err || (blocked && src()?.t !== 'yt') ? null : on() ? { playing: !!d().playing && !wait().length, pos: +d().pos || 0, at: +d().at || 0 } : { playing: false, pos: 0, at: 0 });
    const halt = () => { fol?.stop(); fol = null; };
    const load = () => {
      const x = src(); pic.set(x, x?.t === 'file' ? got()?.file || null : null);
      if (pic.key !== loaded) { loaded = pic.key; err = ''; blocked = false; halt(); }
      if (play.joined && pic.player && !fol) fol = new Follower(shift(pic.player, () => got()?.off || 0), read, { onend: ended, onblock: () => { blocked = true; status(); draw(); } });
      if (!play.joined && fol) { halt(); pic.player?.pause(); }
      fit(); status();
    };
    const enter = async () => { pic.touch(); waitJoin = true; draw(); try { await o.saved; await play.join({}); } finally { waitJoin = false; } load(); draw(); };
    const resume = () => { pic.touch(); blocked = false; status(); fol?.tick(); draw(); };
    const retry = () => { const f = pic.file, x = pic.src; err = ''; loaded = null; pic.clear(); pic.set(x, f); load(); draw(); };
    const choose = app.run(async () => {
      const f = (await pick({ accept: FILES }))[0]; if (!f) return; const want = src(), mine = await film.mine(f), how = film.compare(want, mine); if (!v.alive) return;
      if (how === 'far' && !(await app.stage.confirm({ title: '長度差了 ' + gapText(mine.len - want.len), text: '這一場的檔案是 ' + time.track(want.len / 1000) + '，你選的是 ' + time.track(mine.len / 1000) + '。可能是另一個版本，進場之後可以自己往前往後調。', ok: '就用這個', cancel: '重選' }))) return;
      film.picked.set(id, { file: f, off: 0, how }); pic.touch(); load(); draw(); if (how === 'near') app.toast('不是同一個檔案，但是一樣長，應該對得上。');
    });
    const start = app.run(async () => { pic.touch(); if (!play.joined) await enter(); await play.act('start', { lead: LEAD }); });
    const ended = () => { const t = performance.now(); if (!on() || (sent && t - sent < 6000)) return; sent = t; setTimeout(() => { if (v.alive && on() && d().playing && play.pos() >= len() - 1) play.act('end').catch(() => {}); }, play.here()[0]?.p === app.me ? 1200 : 2600); };

    // ---------- 播放器說了什麼 ----------
    function heard(e, x) {
      const yt = pic.src?.t === 'yt', live = play.joined && on();
      if (e === 'loadedmetadata' || e === 'len' || e === 'canplay') { err = ''; if (e !== 'canplay') fit(); const n = pic.len; if (n > 1 && play.joined && !len()) play.act('len', { ms: Math.round(n * 1000) }).catch(() => {}); status(); draw(); }
      else if (e === 'dead' || e === 'error') {
        const t = pic.src?.t; err = e === 'dead' ? 'YouTube 連不上。檢查一下網路，再試一次。' : yt ? (YT[x] || 'YouTube 說這部影片放不出來') + '。' : t === 'url' ? '這個網址不讓別的網站播，或是這台裝置不支援它的格式。' : t === 'chat' ? '聊天裡的那部影片讀不到了，或是這台裝置放不出來。' : '這台裝置放不出這個檔案，轉成 mp4 就可以。';
        status(); draw();
      } else if (e === 'cut') { if (live && d().playing) setTimeout(() => { if (v.alive && !document.hidden && pic.player && !pic.player.playing && d().playing) { blocked = true; status(); draw(); } }, 450); }   // 拔掉耳機、來電：只停我這邊
      else if (e === 'playing') { if (blocked) { blocked = false; status(); } if (yt && x === false && live && !d().playing) { if (can()) act('play', { pos: Math.max(0, pic.player.time) }); else pic.player.pause(); } draw(); }
      else if (e === 'pause' && yt && x === false && live && d().playing && play.wait === 0 && pic.player.time < pic.len - 1) { if (can()) act('pause', { pos: Math.max(0, pic.player.time) }); else ask(); }
      else if (e === 'jump' && yt && live && can()) act('seek', { pos: Math.max(0, pic.player.time) });
    }

    // ---------- 控制 ----------
    const toggle = app.run(async () => { if (!on()) return start(); if (!can()) return ask(); pic.touch(); if (d().playing) await play.act('pause'); else await play.act('play', { lead: 700 }); });
    const jump = (n) => app.run(async () => { await play.act('seek', { pos: Math.max(0, Math.min(len() || 1e6, play.pos() + n)) }); });
    const ask = async () => { const was = !!myMark(show(), 'ask'); await play.act('ask', was ? { on: false } : {}); if (!was) app.toast('問了，放映的人會看到。'); };
    const wc = app.run(async () => { if (away()) { pic.touch(); return play.act('back', { play: true, lead: 3000 }); } return can() ? play.act('pause', { why: 'wc' }) : ask(); });
    const react = (r) => { const t = Date.now(); fly.fly({ author: app.me, data: { r }, body: r }); if (hot && hot.r === r && t - hot.t < 1500) { hot.n++; hot.t = t; } else { flush(); hot = { r, n: 1, t, pos: play.pos() }; } clearTimeout(hot.timer); hot.timer = setTimeout(flush, 1500); };
    const flush = () => { const x = hot; hot = null; if (!x) return; clearTimeout(x.timer); const p = s.add('note', { parent: id, body: x.r, pos: Math.round(x.pos * 10) / 10, data: { r: x.r, ...(x.n > 1 ? { n: Math.min(99, x.n) } : {}) } }); fly.shown.add(p.id); p.catch((e) => app.stage.fail(e)); };
    const again = () => { const t = play.pos(); pic.again(t + 2, true); app.toast('從 ' + time.track(t) + ' 重新載入了'); };

    // ---------- 銀幕上的字 ----------
    const big = (title, text, ...b) => h('div.cinema-h-big', title && h('b', { 'data-no-hans': '' }, title), text && h('p', text), b.some(Boolean) ? h('div.go', ...b) : null), hint = (t) => h('p.cinema-h-hint', t);
    const words = () => {
      const x = show(), here = play.here().map((p) => p.p), others = here.filter((p) => p !== app.me), t = src(), url = film.link(t), go = url && (() => window.open(url, '_blank', 'noopener'));
      if (!x) return [big('這一場已經拿掉了', '', btn('離開', () => v.close()))];
      if (ctx.locked) return [big(x.title, ctx.locked)];
      if (waitJoin) return [hint('進場中…'), 'low'];
      if (needFile()) return [big('選你手上的檔案', [t.n && [h('span', { 'data-no-hans': '' }, t.n), h('br')], (t.len ? '片長 ' + time.track(t.len / 1000) + '。' : '') + '檔案只在你的手機裡放，不會傳出去。'], btn('選檔案', choose, { kind: 'main', icon: 'folder' }), play.joined ? null : btn('先進場聊天', app.run(enter), { kind: 'text' }))];
      if (!play.joined) return [big(x.title, on() ? (others.length ? names(others) + '在裡面，放到 ' + time.track(play.pos()) : '上次停在 ' + time.track(play.pos())) : others.length ? names(others) + '已經坐好了' : '還沒有人進場', btn('進場', app.run(enter), { kind: 'main' }))];
      if (err) return [big('放不出來', err, btn('再試一次', retry), t?.t === 'file' ? btn('換一個檔案', choose, { kind: 'text' }) : go && btn('在 ' + film.site(t) + ' 看', go, { kind: 'text' }))];
      if (wait().length) { const only = away() && wait().length === 1; return [big(away() ? '大家在等你' : names(wait()) + '離開一下', '停在 ' + time.track(d().pos || 0) + (away() ? (only ? '，回來按一下就接著放。' : '，' + names(wait().filter((p) => p !== app.me)) + '也還沒回來。') : '，回來就接著放。'), away() ? btn('我回來了', wc, { kind: 'main' }) : can() ? btn('不等了，接著放', app.run(() => play.act('play', { lead: 3000 }))) : null)]; }
      if (blocked) return t?.t === 'yt' ? [hint('在影片上點一下播放，之後就會自己跟上。'), 'thru'] : [big('', '你這邊先停著，大家放到 ' + time.track(play.pos()) + '。', btn('接著看', resume, { kind: 'main', icon: 'play' }))];
      if (!on()) return [big(x.title, others.length ? names(others) + '也坐好了' : app.room.direct ? app.room.title + '還沒進場' : '還沒有別人進場', can() ? btn('開始放映', start, { kind: 'main', icon: 'play' }) : null, !can() && h('p', '等' + name(x.author) + '開始放映'))];
      if (t?.t === 'ext') return [big(film.site(t) + ' 要各自打開', d().playing ? '這裡幫大家對時間，現在放到 ' + time.track(play.pos()) + '。' : '停在 ' + time.track(d().pos || 0) + '。', btn('打開 ' + film.site(t), go, { icon: 'link' }))];
      if (!d().playing) return [hint((d().by ? name(d().by) + (d().act === 'seek' ? '跳到這裡' : '按了暫停') : '停著') + (film.steer(t) ? '' : '，播放器要自己按一下')), 'low'];
      return [null];
    };
    const drawOver = () => { const [node, cls = 'big'] = words(); over.className = 'cinema-h-over ' + cls; over.hidden = !node; paint(over, node); scr.classList.toggle('shut', !!node && cls === 'big'); };

    // ---------- 控制台 ----------
    const key = (glyph, label, fn, k = {}) => h('button.cinema-hk', { key: k.key || glyph, class: [k.on && 'on', k.cls], 'aria-label': label, 'aria-pressed': k.on == null ? null : String(!!k.on), onclick: fn, disabled: !!k.off }, k.char ? h('b', k.char) : icon(glyph, k.fill), k.sub && h('small', k.sub));
    const reacts = (off) => REACT.map(([r, l]) => key(r, l, () => react(r), { char: r, cls: 're', off }));
    const drawCtl = () => {
      const x = show(), run = on(), L = len(), t = src(), ready = play.joined && !ctx.locked, mayMove = ready && run && can(), asks = marks(x, 'ask').filter((m) => m.p !== app.me && play.here().some((p) => p.p === m.p)), asked = !!myMark(x, 'ask'), help = ready && !can() && run;
      const line = L && run ? range(drag ?? play.pos(), (p, done) => { drag = p; clock(); if (done) act('seek', { pos: p }).finally(() => { drag = null; }); }, { min: 0, max: Math.max(1, Math.round(L)), label: '放到第幾秒', key: 'range' }) : null; if (line && !mayMove) line.disabled = true;
      paint(ctl,
        asks.length && boss() && d().playing ? h('div.cinema-h-ask', { key: 'ask' }, h('span', names(asks.map((m) => m.p)) + '想停一下'), btn('停一下', app.run(() => play.act('pause')), { small: true })) : null,
        line && h('div.cinema-h-line-t', { key: 'line' }, curve(notes, L), line),
        h('p.cinema-h-t', { key: 't' }, h('b.at', { keep: true }), L ? h('span', run ? time.track(L) : lasts(L)) : null),
        (full || (ready && run)) && h('div.cinema-h-keys', { key: 'keys' },
          key('footprints', away() ? '我回來了' : '我離開一下，大家等我', wc, { sub: away() ? '回來了' : '離開一下', on: away(), off: !ready || !run || (!can() && !away()) }),
          key('back10', '往回十秒', jump(-10), { char: '-10', cls: 'n', off: !mayMove }),
          help ? key('hand', asked ? '不用停了' : '想停一下', app.run(ask), { key: 'play', cls: 'main', on: asked, off: !d().playing }) : key(d().playing ? 'pause' : 'play', d().playing ? '暫停' : '播放', toggle, { key: 'play', fill: 'fill', cls: 'main', off: !ready || !t || away() || !can() }),
          key('on10', '往後十秒', jump(10), { char: '+10', cls: 'n', off: !mayMove }),
          key(full ? 'minimize' : 'maximize', full ? '回到原本的大小' : '放到最大', () => grow(!full), { key: 'full', sub: full ? '縮小' : '放大' })),
        !full && ready && run && h('div.cinema-h-re', { key: 're' }, reacts(!ready || !run), key('message', LEVEL[fly.level], () => { level((fly.level + 2) % 3); app.toast(['彈幕關掉了，話還是留在下面', '彈幕少一點，只走一道', '彈幕全開'][fly.level]); }, { key: 'fly', cls: 'lv' + fly.level, sub: LEVEL[fly.level] })),
        run && play.joined && !full && (t?.t === 'bili' ? h('p.cinema-h-man', { key: 'man' }, h('span', 'B 站的播放器要自己按播放。'), h('button', { onclick: again }, '對到現在的進度')) : t?.t === 'dy' ? h('p.cinema-h-man', { key: 'man' }, h('span', '抖音的播放器要自己按，照上面的時間拉。')) : null));
      paint(hudEl, full ? [h('div.top', { key: 'top' }, h('b.so-clip', { 'data-no-hans': '' }, x?.title || ''), iconBtn('x', '回到原本的大小', () => grow(false))), h('div.side', { key: 'side' }, reacts(!ready || !run), key('edit', '說一句', sayBig, { key: 'say', off: !ready }))] : null); clock();
    };
    const level = (n) => { fly.set(n); look.set(n); draw(); };
    const clock = () => { const el = ctl.querySelector('.at'); if (!el) return; const x = show(), t = on() ? time.track(drag ?? play.pos()) : x?.due ? time.day(x.due) + ' ' + time.clock(x.due) + ' 開演' : '還沒開演'; if (el.textContent !== t) el.textContent = t; };

    // ---------- 坐在下面的人 ----------
    const SAYS = { need: '選檔案', load: '讀取中', x: '放不出來', tap: '先停著' };
    const drawRow = () => {
      const here = play.here(), out = wait(), asks = new Set(marks(show(), 'ask').map((m) => m.p)), cut = here.slice(0, W < 700 ? 5 : 8), free = Math.max(0, (app.room.direct ? 2 : Math.min(5, app.room.people.length)) - cut.length);
      paint(rowEl, h('div.cinema-chairs', { role: 'group', 'aria-label': here.length ? names(here.map((p) => p.p)) + '在場' : '還沒有人進場' }, cut.map((p) => { const st = out.includes(p.p) ? '離開一下' : asks.has(p.p) ? '想停一下' : SAYS[p.s] || ''; return h('button.cinema-chair', { key: p.p, class: [out.includes(p.p) && 'empty', p.s && 'dim'], onclick: who, 'aria-label': name(p.p) + (st ? '，' + st : '') }, avatar(app.room.person(p.p), 40), h('i'), h('small', { class: st && 'st', 'data-no-hans': st ? null : '' }, st || name(p.p))); }),
        Array.from({ length: free }, (_, i) => h('span.cinema-chair.free', { key: 'f' + i, 'aria-hidden': 'true' }, h('i'), h('small'))), here.length > cut.length && h('button.more', { key: 'more', onclick: who }, '還有 ' + (here.length - cut.length) + ' 個')));
    };
    const who = () => {
      const l = app.stage.sheet({ title: '誰在場', onClose: () => off(), body: () => { const here = play.here(), in_ = new Set(here.map((x) => x.p)), seat = new Map(marks(show(), 'seat').map((m) => [m.p, m.v?.s])), rest = app.room.people.filter((m) => !in_.has(m.id) && seat.get(m.id)); return [here.length ? list(here.map((x) => row({ key: x.p, person: app.room.person(x.p), title: name(x.p), sub: { need: '在選檔案', load: '還在讀取', x: '在這邊放不出來', tap: '先停著，還沒接著看' }[x.s] || (x.o ? '自己調了 ' + Math.abs(x.o) + ' 秒' : '同一秒'), value: seat.get(x.p) || '' }))) : h('p.so-lead', '還沒有人進場。'), rest.length ? section('劃了位、還沒來', list(rest.map((m) => row({ key: m.id, person: m, title: name(m.id), value: seat.get(m.id) })))) : null]; } }), off = play.on(() => l.redraw());
    };

    // ---------- 說一句 ----------
    const post = (body) => { const run = on(), p = s.add('note', { parent: id, body: body.slice(0, 120), pos: run ? Math.round(play.pos() * 10) / 10 : 0, data: run ? {} : { w: 1 } }); if (run) { fly.shown.add(p.id); fly.fly({ author: app.me, data: {}, body }); } col.away = 0; return p.catch((e) => { keep.set(body); app.stage.fail(e); if (sayNode && sayNode !== 'shut') { const i = sayNode.querySelector('input'); if (i && !i.value) i.value = body; } }); };
    const box = () => { const input = h('input', { value: keep.get() || '', maxlength: 120, placeholder: '說一句，留在這一秒', 'aria-label': '說一句', enterkeyhint: 'send', autocomplete: 'off', oninput: () => keep.set(input.value), onfocus: () => size(), onblur: () => setTimeout(size, 60) }); return h('form', { onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (!t) return; input.value = ''; keep.drop(); post(t); } }, input, h('button', { type: 'submit', 'aria-label': '送出' }, icon('send'))); };
    const drawSay = () => { const want = play.joined && !ctx.locked ? 'box' : 'shut'; if (want === 'box' ? sayNode && sayNode !== 'shut' : sayNode === 'shut') return; if (want === 'box') { sayNode = box(); say.replaceChildren(sayNode); } else { sayNode = 'shut'; say.replaceChildren(); } };
    const sayBig = async () => { const t = await app.stage.ask({ title: '說一句', placeholder: '會飄過畫面，留在這一秒', max: 120, ok: '送出' }); if (t) post(t); };
    const noteMenu = (x, el) => {
      const liked = !!myMark(x, 'like'), run = (p) => p.catch((e) => app.stage.fail(e)), items = [!ctx.locked && { icon: 'heart', label: liked ? '收回喜歡' : '喜歡這句', run: () => run(s.mark(x.id, 'like', liked ? null : true)) }, !x.data.w && on() && can() && { icon: 'skip-back', label: '回到這一秒', sub: time.track(x.pos), run: () => act('seek', { pos: Math.max(0, x.pos - 3) }) },
        (x.author === app.me || app.lead) && !ctx.locked && { icon: 'trash', label: '拿掉', bad: true, run: async () => { try { await s.drop(x.id); app.toast('拿掉了', { action: { label: '復原', run: () => run(s.restore(x.id)) } }); } catch (e) { app.stage.fail(e); } } }].filter(Boolean); if (items.length) app.stage.menu(el, items);
    };

    // ---------- 字幕：放映的人加的大家都看得到，其他人加的只在自己這邊 ----------
    const loadCues = async () => { const b = d().sub || ''; if (b === cueOf) return; cueOf = b; if (!b) { if (!cues?.own) cues = null; return; } try { const r = await rpc('mini_blob', { p_id: b }), t = new TextDecoder().decode(Uint8Array.from(atob(r.data.split(',')[1]), (c) => c.charCodeAt(0))); if (cueOf === b && !cues?.own) cues = { list: film.cues(t) }; } catch { if (cueOf === b) cueOf = ''; } };
    const addSub = app.run(async () => {
      const f = (await pick({ accept: '.srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip' }))[0]; if (!f) return; const cl = await film.subtitle(f), mine = (t) => { cues = { list: cl, own: true }; app.toast(t); };
      if (!boss() || ctx.locked) return mine('字幕加好了，只有你看得到。');
      const t2 = (t) => new Date(Math.max(0, t) * 1000).toISOString().slice(11, 23), b = new Blob([cl.map((c) => t2(c.s) + ' --> ' + t2(Math.max(c.e, c.s + .4)) + '\n' + c.t).join('\n\n')], { type: 'text/plain' }); if (b.size > 500000) return mine('這份字幕太長了，只放在你這邊。');
      const bid = uuid(); await rpc('mini_blob_put', { p_room: app.room.id, p_id: bid, p_data: 'data:text/plain;base64,' + (await readData(b)).split(',')[1], p_name: f.name.slice(0, 90) }); cues = null; await s.save(id, { data: { sub: bid } }, { force: true }); app.toast('字幕加好了，大家都看得到。');
    });
    const cueAt = (p) => { const c = cues?.list; if (!c?.length) return ''; let i = 0, j = c.length; while (i < j) { const m = (i + j) >> 1; if (c[m].s <= p + .05) i = m + 1; else j = m; } let t = ''; for (let k = i - 1; k >= 0 && k > i - 4; k--) if (c[k].e > p) t = c[k].t + (t ? '\n' + t : ''); return t; };

    // ---------- 選單 ----------
    const tune = () => { const set = (n) => { got().off = Math.max(-600, Math.min(600, Math.round(((got().off || 0) + n) * 2) / 2)); status(); fol?.jump(); l.redraw(); }, l = app.stage.sheet({ title: '我這邊差幾秒', body: () => { const n = got()?.off || 0; return [h('p.so-lead', '只調你這邊，別人不會動。'), h('div.cinema-tune', h('b', n ? (n > 0 ? '往前 ' : '往後 ') + Math.abs(n) + ' 秒' : '沒有調整'), h('div', btn('我比大家快', () => set(-.5)), btn('我比大家慢', () => set(.5))), n ? btn('回到沒有調整', () => set(-n), { kind: 'text' }) : null)]; } }); };
    const setup = () => { const l = app.stage.sheet({ title: '這一場的設定', body: () => [section('誰可以控制', list(switchRow({ title: '只有放映的人能播放、暫停、跳', sub: '其他人可以按「想停一下」', on: d().who === 'lead', onchange: (x) => { if (!boss()) throw Object.assign(new Error('只有放映的人可以改'), { code: 'LINK_FORBIDDEN' }); return play.act('set', { who: x ? 'lead' : 'any' }); } }))), section('彈幕', { note: '關掉之後，大家說的話還是會留在下面。' }, h('div.cinema-seg', segmented([['2', '全開'], ['1', '少一點'], ['0', '關掉']], String(fly.level), (n) => { level(+n); l.redraw(); })))] }); };
    const close = app.run(async () => { if (await app.stage.confirm({ title: '散場嗎？', text: '這一場會收進「放過的」，大家說的話都留著。十五分鐘內還可以接著放。', ok: '散場' })) await play.act('end'); });
    v.right(app.more(() => { const x = src(), url = film.link(x); return [x?.t === 'file' && got() && { icon: 'timer', label: '我這邊差幾秒', sub: got().off ? '已經調了 ' + Math.abs(got().off) + ' 秒' : '跟大家對不準的時候', run: tune }, x?.t === 'file' && { icon: 'folder', label: got() ? '換一個檔案' : '選我的檔案', run: () => choose() }, film.steer(x) && x.t !== 'yt' && { icon: 'captions', label: '加字幕檔', sub: boss() ? '大家都看得到' : '只有你看得到', run: () => addSub() }, pic.steer && play.joined && { icon: muted ? 'volume' : 'volume-off', label: muted ? '打開我這邊的聲音' : '我這邊先靜音', run: () => { muted = !muted; pic.mute(muted); } }, !ctx.locked && { icon: 'sliders', label: '這一場的設定', run: setup }, url && { icon: 'link', label: '在 ' + film.site(x) + ' 打開', run: () => window.open(url, '_blank', 'noopener') }, on() && can() && { icon: 'log-out', label: '散場', run: () => close() }].filter(Boolean); }));

    // ---------- 大小：直的、放到最大（手機直拿就轉過來）、平板左右兩欄 ----------
    const fit = () => { const r = Math.max(.5, Math.min(2.6, pic.ratio || 16 / 9)); root.style.setProperty('--r', r.toFixed(4)); root.classList.toggle('tall', r < .9); };
    const typing = () => { const a = document.activeElement; return !!a && v.el.contains(a) && a.matches('input:not([type="range"])'); };
    const size = () => {
      const w = v.el.offsetWidth, H = v.el.offsetHeight; if (!w || !H) return; const two = w >= 700 && w > H * .62, side = w > H && H < 520 && !typing();
      if (side && !full) { auto = full = true; } else if (!side && auto && !typing()) { auto = full = false; }
      const turn = full && w < H * .9 && w < 700; v.el.classList.toggle('full', full); v.el.classList.toggle('turn', turn); v.el.classList.toggle('short', !full && !two && H < 600); v.el.style.setProperty('--vw', w + 'px'); v.el.style.setProperty('--vh', H + 'px');
      if (w !== W || two !== wide || turn !== turned) { W = w; wide = two; turned = turn; v.el.classList.toggle('cinema-two', two); draw(); }
    };
    const grow = async (x) => { full = x; auto = false; if (x && document.fullscreenEnabled && W >= 700) { try { await document.documentElement.requestFullscreen(); } catch { /* 不給就用自己的放大 */ } } else if (!x && document.fullscreenElement) document.exitFullscreen().catch(() => {}); size(); wakeHud(); draw(); };
    const onFull = () => { if (!document.fullscreenElement && full && W >= 700) { full = false; size(); draw(); } };
    const wakeHud = () => { hud = performance.now(); scr.classList.add('hud'); };

    // ---------- 開演前的片頭 ----------
    const count = () => {
      cancelAnimationFrame(raf); const w = play.wait, run = play.joined && on() && (leading ? w > 40 : w > 1500);
      if (run) { leading = true; film_.el.hidden = false; film_.set(w); raf = requestAnimationFrame(count); return; }
      if (!leading) return; leading = false; film_.el.hidden = true; draw(); if (!film.steer(src()) && d().playing) { over.hidden = false; over.className = 'cinema-h-over low'; paint(over, hint('現在按播放')); setTimeout(() => { if (v.alive) drawOver(); }, 3000); }
    };

    // ---------- 每四分之一秒 ----------
    const frame = () => {
      const p = play.pos(), run = on(), L = len(); clock(); const r = ctl.querySelector('.so-range'); if (r && drag == null) setRange(r, p);
      if (run && play.joined) fly.feed(notes, p, !!d().playing); col.draw(notes, run ? p : 0, run || !!d().began); const t = run ? cueAt(p) : ''; if (sub.textContent !== t) sub.textContent = t;
      if (full && performance.now() - hud > 3600 && d().playing) scr.classList.remove('hud'); if (!leading && play.wait > 1500) count(); if (run && L && d().playing && p >= L - .05 && !pic.player) ended();
      const big_ = over.querySelector('.cinema-h-big > p'); if (big_ && play.joined && run && (blocked || src()?.t === 'ext') && d().playing) drawOver();
    };
    const tick = () => { clearTimeout(timer); if (!v.alive) return; if (!hidden()) frame(); timer = setTimeout(tick, d().playing ? 250 : 900); };
    const draw = () => {
      if (!v.alive) return; const x = show(); if (x?.state === 'done') { if (!gone) { gone = true; const was = play.joined; if (full) grow(false); queueMicrotask(() => { v.close(); after?.(id, was); }); } return; }
      notes = [id, ...(d().old || [])].flatMap((k) => notesOf(s, k)); if (d().old?.length) notes = notes.filter((n) => n.parent === id || !n.data.w).sort((a, b) => a.pos - b.pos || a.made - b.made);
      const n = play.here().length; v.title(x?.title || '放映廳', { sub: on() ? (n ? n + ' 個人在看' : '放映中') : x?.due ? time.day(x.due) + ' ' + time.clock(x.due) : film.site(src()) });
      drawOver(); drawCtl(); drawRow(); drawSay(); col.draw(notes, on() ? play.pos() : 0, on() || !!d().began); loadCues();
    };

    // ---------- 開門、關門 ----------
    v.draw(() => root); const ro = new ResizeObserver(size); ro.observe(v.el); fit(); size();
    v.on(play.on(() => { load(); draw(); if (play.wait > 1500) count(); })); play.lost = (e) => { if (v.alive) { app.stage.fail(e); load(); draw(); } };
    const leaveAll = () => { if (!play.joined) return; flush(); if (!play.here().some((x) => x.p !== app.me) && d().playing && can()) play.act('pause').catch(() => {}); if (away()) play.act('back', {}).catch(() => {}); play.leave(true); };
    const wake = () => { if (!document.hidden) { fol?.tick(); tick(); draw(); } }, park = (e) => { if (e.detail?.reopening || !play.joined) return; leaveAll(); load(); draw(); };   // 切到別的畫面：聲音停，也算離場
    document.addEventListener('visibilitychange', wake); document.addEventListener('fullscreenchange', onFull); window.addEventListener('pagehide', leaveAll); window.addEventListener('wos:park', park);
    v.on(() => {
      document.removeEventListener('visibilitychange', wake); document.removeEventListener('fullscreenchange', onFull); window.removeEventListener('pagehide', leaveAll); window.removeEventListener('wos:park', park);
      ro.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); flush(); if (show()?.state === 'done') play.leave(true); else leaveAll(); halt(); pic.close(); setTimeout(() => play.close(), 0); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    });
    load(); draw(); tick(); if (o.go && !ctx.locked && !needFile()) enter().catch((e) => app.stage.fail(e));
  });
}
