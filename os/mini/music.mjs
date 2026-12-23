// 一起聽：大家同一首、同一個進度。播放引擎在 music-deck.mjs（離開這一頁聲音不停）；這裡只畫畫面。
// 歌的來源只有三種：自己有權分享的檔案（8 MB 以內）、站內原創曲、YouTube 官方播放器。伺服器會再檢查一次。
import { h, icon, btn, iconBtn, avatars, section, segmented, switchRow, empty, css, name } from '../social/kit.mjs';
import { pickPeople, locked, lockBar, oops } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { deck } from './music-deck.mjs';
import { disc, dot, doodle } from './music-art.mjs';
import { ORDER, lyrics, lineAt } from './music-songs.mjs';
import { mmss } from './stage-media.mjs';
await css(import.meta.url, './music.css');

export default {
  async open(app, item) {
    const d = await deck(app.room.id), s = d.store; let old = 0, drag = false;
    app.push((v) => {
      v.el.classList.add('mu'); v.on(() => { d.onfail = null; d.mount(null); d.release(); });
      const oh = oops(app, () => v.redraw()), fail = (e) => { oh(e); if (locked(app) && d.joined) d.leave(); }, lock = () => locked(app), who = (id) => (id === app.me ? '我' : app.room.nameOf(id)), act = (fn) => app.run(async () => { try { await fn(); } catch (e) { fail(e); } });
      d.onfail = fail; v.title('一起聽', { sub: app.room.title });
      v.right(app.more(() => [!lock() && { icon: 'sliders', label: '播放方式', run: setup }, !app.room.direct && { icon: 'volume', label: '語音頻道', run: talk }, !app.room.direct && { icon: 'radio', label: '群組電台', run: air }, d.joined && { icon: 'log-out', label: '停止聆聽', run: () => d.leave() }], { share: () => d.track || null }));
      const join = act(async () => { await d.join(); if (!d.playing && d.may(app.room) && !d.here.some((x) => x.p !== app.me)) await d.resume(); });
      const add = () => import('./music-add.mjs').then((m) => m.addSong(app, d, { first: async (x) => { if (!d.joined) await d.join(); if (!d.playing) await d.start(x); } }), fail);

      // 進度每半秒自己走，不重畫整頁；這幾塊（keep）重畫時不動，拖到一半、官方播放器才不會被重建
      let words = null, wordsOf = '';
      const $ = (q) => v.inner.querySelector(q);
      const timeBar = () => h('div.mu-time', { key: 'time', keep: true }, h('input', { type: 'range', min: 0, max: 1000, step: 1, value: '0', 'aria-label': '進度', 'data-no-press': '', oninput: (e) => { drag = true; const b = e.currentTarget; $('.mu-time .a').textContent = mmss(b.value / 1000 * d.dur()); b.style.setProperty('--at', b.value / 10 + '%'); }, onchange: (e) => { const t = e.currentTarget.value / 1000 * d.dur(); drag = false; d.seek(t).then(run, fail); } }), h('span.a'), h('span.b'));
      const run = () => {
        const x = d.track, box = $('.mu-time'); d.mount(d.joined && x?.data.src === 'yt' ? $('.mu-tube') : null); if (!x || !box) return;
        const dur = d.dur(), at = d.pos(), bar = box.firstChild; bar.disabled = !d.joined || !dur || lock() || !d.may(app.room); box.querySelector('.b').textContent = dur ? mmss(dur) : '–:––';
        if (!drag) { const k = dur ? at / dur * 1000 : 0; bar.value = String(k); bar.style.setProperty('--at', k / 10 + '%'); box.querySelector('.a').textContent = mmss(at); bar.setAttribute('aria-valuetext', mmss(at)); }
        if (wordsOf !== x.id + x.ver) { wordsOf = x.id + x.ver; words = x.body ? lyrics(x.body) : null; }
        const line = $('.mu-line > .now'), i = words?.timed ? lineAt(words, at) : -1, t = i >= 0 ? words.lines[i].text || '…' : words?.lines[0]?.text || ''; if (line && line.textContent !== t) line.textContent = t;
      };
      const tick = setInterval(run, 500); v.on(() => clearInterval(tick)); v.on(d.on(() => { v.redraw(); run(); })); v.on(app.store.on(() => v.redraw()));

      const song = (x, done) => { const mine = myMark(x, 'like'), n = marks(x, 'like').length; return h('div.mu-row', { key: x.id, class: done && 'old' }, h('button.hit', { 'aria-label': '播放 ' + x.title, disabled: lock() || !d.may(app.room), onclick: act(async () => { if (!d.joined) await d.join(); await d.start(x); }) }, dot(x), h('span.x', h('b', name(x.title)), h('small', name([x.data.by, who(x.author)].filter(Boolean).join('・')), x.data.dur ? '・' + mmss(x.data.dur) : ''))),
        h('button.like', { 'aria-pressed': !!mine, 'aria-label': (mine ? '取消喜歡 ' : '喜歡 ') + x.title + '，' + n + ' 票', disabled: lock(), onclick: () => s.mark(x.id, 'like', !mine).catch(fail) }, icon('heart'), n || ''), iconBtn('more', x.title + ' 的選項', (e) => songMenu(e.currentTarget, x, done))); };
      v.draw(() => {
        const x = d.track, all = d.tracks, wait = d.queue, past = d.heard, tube = x?.data.src === 'yt', can = d.may(app.room) && !lock(), others = d.here.map((q) => app.room.person(q.p)), solo = !!d.own;
        v.foot(lock() ? null : !d.joined && all.length ? btn('加入一起聽', join, { kind: 'main', block: true, icon: 'headphones' }) : all.length ? btn('點歌', add, { block: true, icon: 'plus' }) : null);
        queueMicrotask(() => v.alive && run());
        if (!all.length) return [lockBar(app), h('div.mu-top.none', { key: 'none' }, disc(null, false), doodle()), empty({ key: 'first', title: lock() ? '還沒有歌' : '放第一首歌', small: true, action: lock() ? null : { label: '點歌', icon: 'plus', onclick: add } })];
        const note = d.err || (d.held ? '點播放鍵開始出聲' : d.load != null ? (d.load ? '載入 ' + Math.round(d.load * 100) + '%' : '載入中…') : '');
        return [lockBar(app),
          tube && d.joined ? h('div.mu-top.tube', { key: 'top-tube' }, h('div.mu-tube', { key: 'tube', keep: true })) : h('div.mu-top', { key: 'top' }, disc(x || wait[0], d.playing && d.joined && !d.held && d.load == null)),
          h('div.mu-name', { key: 'name' }, h('h2', x ? name(x.title) : '還沒開始放'), h('p', x ? name([x.data.by, who(x.author) + '點的'].filter(Boolean).join('・')) : wait.length + ' 首歌等著')),
          x && (x.body || note || d.err || !lock()) && h('button.mu-line', { key: 'line', class: d.err && 'bad', 'aria-label': '歌詞', onclick: () => d.err ? next() : words_(x) }, note || (x.body ? (lyrics(x.body).timed ? h('span.now', { key: 'now', keep: true }) : '看歌詞') : '貼上歌詞')),
          x && timeBar(),
          x && h('div.mu-keys', { key: 'keys' }, iconBtn('text-quote', '歌詞', () => words_(x)), iconBtn('skip-back', '上一首', act(() => d.prev()), { class: 'big', disabled: !d.joined || !can }),
            h('button.play', { 'aria-label': d.playing && d.joined && !d.held ? '暫停' : '播放', disabled: lock() || (d.joined && !can && !d.held), onclick: act(async () => { if (!d.joined) { await d.join(); if (!d.playing) await d.resume(); } else if (d.held) await d.chase?.allow(); else await d.toggle(); }) }, icon(d.playing && d.joined && !d.held ? 'pause' : 'play', d.playing && d.joined && !d.held ? '' : 'go')),
            iconBtn('skip-forward', '下一首', act(next), { class: 'big', disabled: !d.joined || !can }), iconBtn(solo ? 'user' : 'users', solo ? '回到一起聽' : '我自己聽', act(async () => { await d.solo(!solo); app.toast(solo ? '跟大家同步了' : '現在只有自己聽到'); }), { on: solo, disabled: !d.joined })),
          h('div.mu-who', { key: 'who' }, others.length ? avatars(others, 26, 5) : null, h('span', !others.length ? '目前沒有人在聽' : solo ? '自己聽中' : others.length === 1 && d.joined ? '只有我在聽' : others.length + ' 人在聽'), !solo && d.desk.who === 'host' && h('span', '主持 ', name(who(d.desk.host)))),
          wait.length || past.length ? section('接下來' + (wait.length ? ' ' + wait.length : ''), { key: 'next', more: can && !solo ? { label: ORDER.find(([k]) => k === (d.desk.order || 'list'))[1], onclick: setup } : null }, h('div.so-list.mu-list', wait.length ? wait.slice(0, 60).map((q) => song(q)) : h('p.so-wait', { key: 'end', style: { padding: '20px' } }, d.desk.loop === false ? '後面沒有歌了' : '放完從頭再來'), past.length ? h('button.mu-more', { key: 'old', 'aria-expanded': !!old, onclick: () => { old = old ? 0 : 30; v.redraw(); } }, old ? '收起' : '聽過的 ' + past.length + ' 首') : null, past.slice(0, old).map((q) => song(q, true)))) : null];
      });
      const next = () => d.next();

      function songMenu(at, x, done) {
        const mine = x.author === app.me || app.room.lead, list_ = d.queue, i = list_.findIndex((q) => q.id === x.id), move = (pos) => s.save(x.id, { pos }).catch(fail), can = d.may(app.room) || mine;
        app.stage.menu(at, [!lock() && !done && can && i > 0 && { icon: 'arrow-up', label: '下一首就放', run: async () => { if (d.desk.order !== 'list') await d.set({ order: 'list' }).catch(fail); move(s.before(s.list('track'))); } },
          !lock() && !done && can && d.desk.order === 'list' && i > 0 && { icon: 'chevron-up', label: '往前', run: () => move(s.between(list_[i - 2] || null, list_[i - 1])) }, !lock() && !done && can && d.desk.order === 'list' && i >= 0 && i < list_.length - 1 && { icon: 'chevron-down', label: '往後', run: () => move(s.between(list_[i + 1], list_[i + 2] || null)) },
          { icon: 'text-quote', label: '歌詞', run: () => words_(x) }, { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(fail) }, mine && !lock() && { icon: 'pencil', label: '改歌名', run: async () => { const t = await app.stage.ask({ title: '改歌名', value: x.title, max: 100, allowEmpty: false }); if (t) s.save(x.id, { title: t }).catch(fail); } },
          mine && !lock() && { icon: 'trash', label: '移除', bad: true, run: async () => { try { await s.drop(x.id); app.toast('已移除', { action: { label: '復原', run: () => s.restore(x.id).catch(fail) } }); } catch (e) { fail(e); } } }]);
      }
      function setup() {
        const l = app.stage.sheet({ title: '播放方式', body: () => { const q = d.desk, can = d.may(app.room) && !d.own, put = (p) => { if (can) d.set(p).then(() => l.redraw(), fail); else app.toast('現在由主持人控制'); }; return [
          h('div.so-fld', { key: 'order' }, h('div.lb', '排歌'), segmented(ORDER, q.order || 'list', (k) => put({ order: k }), { label: '排歌' })),
          h('div.so-fld', { key: 'who' }, h('div.lb', '誰能控制'), segmented([['all', '所有人'], ['host', '主持人']], q.who || 'all', (k) => put({ who: k }), { label: '誰能控制' })),
          q.who === 'host' ? h('div.so-fld', { key: 'host' }, h('div.lb', '主持人'), pickPeople(app.room, [q.host], (ids) => ids[0] && put({ host: ids[0] }), { one: true })) : null,
          h('div.so-list.flat', { key: 'loop', style: { marginTop: '12px' } }, switchRow({ title: '循環播放', on: q.loop !== false, onchange: async (on) => { if (!can) throw new Error('現在由主持人控制'); await d.set({ loop: on }); } }))]; } });
        const off = d.on(() => l.redraw()); l.done.then(off, off); 
      }
      function words_(x) { app.push((w) => {
        let last = -2; const cur = () => s.get(x.id), see = () => { const t = cur(); if (!t) { w.close(); return; } w.title('歌詞', { sub: t.title }); };
        w.el.classList.add('mu'); see(); w.right(!lock() ? iconBtn('pencil', '編輯歌詞', edit) : null); w.on(s.on(() => { see(); w.redraw(); }));
        w.draw(() => { const t = cur(); if (!t) return null; if (!t.body) return empty({ icon: 'text-quote', title: '還沒有歌詞', action: lock() ? null : { label: '貼上歌詞', onclick: edit } }); const l = lyrics(t.body), here = d.track?.id === t.id;
          return h('div.mu-lyr', { key: 'l', class: !l.timed && 'plain', 'data-no-hans': '' }, l.lines.map((q, i) => (l.timed && here && d.joined && d.may(app.room) && !lock() ? h('button', { key: i, class: i === last && 'on', onclick: act(() => d.seek(q.t)) }, q.text || '…') : h('p', { key: i, class: l.timed && i === last && 'on' }, q.text || '…')))); });
        const t = setInterval(() => { const x_ = cur(); if (!x_?.body || d.track?.id !== x_.id) return; const l = lyrics(x_.body); if (!l.timed) return; const i = lineAt(l, d.pos()); if (i === last) return; last = i; w.redraw.now(); const el = w.el.querySelector('.mu-lyr > .on'); if (el && w.body) w.body.scrollTo({ top: el.offsetTop - w.body.clientHeight * .36, behavior: 'smooth' }); }, 400); w.on(() => clearInterval(t));
        async function edit() { const t = cur(), text = await app.stage.ask({ title: '歌詞', label: '有時間軸會跟著走', value: t.body, multi: true, max: 8000, placeholder: '[00:12.50] 第一句' }); if (text != null) s.save(x.id, { body: text }).catch(fail); }
      }); }
      async function talk() {
        try {
          const [{ group }, { openVoice }] = await Promise.all([import('../social/group-kit.mjs'), import('../social/group-voice.mjs')]), G = await group(app.room.id), chans = (G.chans || []).filter((c) => c.chan === 'voice');
          if (!chans.length) { app.toast('這個群還沒有語音頻道'); return; }
          const id = chans.length === 1 ? chans[0].id : await app.stage.choose({ title: '語音頻道', items: chans.map((c) => ({ id: c.id, icon: 'volume', title: c.name, value: c.live?.length ? c.live.length + ' 人' : '' })) }); if (id) openVoice(app.stage, { room: id, keep: true });
        } catch (e) { fail(e); }
      }
      function air() { try { sessionStorage.setItem('warmth.air.open', JSON.stringify({ room: app.room.id, at: Date.now(), user: window.WarmthLink?.session()?.id })); } catch { /* 沒空間 */ } window.WOS?.go?.('Air.html'); }
      if (item) queueMicrotask(async () => { const x = s.get(item); if (x?.kind === 'track' && d.joined && d.track?.id !== x.id && d.may(app.room) && await app.stage.confirm({ title: '現在放「' + x.title + '」？', text: '大家會一起換到這首歌。', ok: '播放' })) d.start(x).catch(fail); });
    });
  },
  brief(app) { const x = app.store.list('deck')[0]; return x?.data.play?.on ? '正在播放' : ''; }
};
