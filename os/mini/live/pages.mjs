// 開台前（看得到自己、還沒有人看得到你），和結束之後的節目單。
import { h, icon, btn, iconBtn, avatar, area, segmented, switchRow, list, empty, time } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { blobURL } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { Rig, meter, wakeSound } from './gear.mjs';
import { canScreen } from './air.mjs';
import { finder, bars, vu } from './look.mjs';
import { hostOf, nameOf, onAir, says, titleOf } from '../live.mjs';

export const MODES = [['cam', '鏡頭'], ['screen', '分享畫面'], ['voice', '只有聲音']];
const ASK = { cam: ['打開鏡頭', '接下來會問你能不能用鏡頭和麥克風。', 'camera'], screen: ['選要分享的畫面', '接下來會讓你選要分享哪個視窗或整個螢幕，再問麥克風。', 'monitor'], voice: ['打開麥克風', '接下來會問你能不能用麥克風。', 'mic'] };

// ---------- 開台前。id＝已經在播、我重新進來 ----------
export function backPage(ctx, id = null) {
  const { app } = ctx, s = app.store, pref = cache('live.pref'), was = pref.get() || {}, d = { mode: was.mode && (was.mode !== 'screen' || canScreen()) ? was.mode : 'cam', title: id ? s.get(id)?.title || '' : was.title || '', only: !!was.only };
  app.push((v) => {
    v.el.classList.add('live-dark', 'live-back'); let rig = null, busy = false, given = false, lv = null, raf = 0;
    const video = h('video', { muted: true, playsinline: true, 'webkit-playsinline': true, autoplay: true, 'aria-label': '自己的鏡頭' }); video.muted = true; const pic = h('div.pic', { keep: true }, video), lamps = bars(), needle = vu();
    const show = () => { const st = rig?.pic || null; if (video.srcObject !== st) { video.srcObject = st; if (st) video.play().catch(() => {}); } video.classList.toggle('flip', !!rig && rig.mode === 'cam' && rig.front); video.classList.toggle('fit', rig?.mode === 'screen'); lv?.stop(); lv = rig?.voice ? meter(rig.voice.getAudioTracks()[0]) : null; loop(); };
    const loop = () => { cancelAnimationFrame(raf); if (!v.alive || !lv || document.hidden) return; const x = rig?.micOn ? lv.read() : 0; lamps.set(x); needle.set(x); raf = requestAnimationFrame(loop); };
    const open = async (mode, front) => {
      wakeSound(); busy = true; v.redraw(); rig ||= new Rig((what) => { if (!v.alive || given) return; app.toast(what === 'screen' ? '停止分享畫面了' : what === 'mic' ? '麥克風斷掉了' : '鏡頭斷掉了'); d.mode = rig.mode; show(); v.redraw(); });
      try { await rig.set(mode, front); d.mode = mode; keep(); } finally { busy = false; if (v.alive) { show(); v.redraw(); } else rig.close(); }
    };
    const keep = () => pref.set({ mode: d.mode, title: id ? was.title : d.title, only: d.only }), pick = (m) => { if (m === 'screen' && !canScreen()) { app.toast('這台裝置的瀏覽器不能分享畫面，要用電腦開台。'); return; } if (!rig) { d.mode = m; keep(); v.redraw(); return; } open(m).catch((e) => app.stage.fail(e)); };
    const go = app.run(async () => {
      wakeSound(); if (!rig) { await open(d.mode); return; } const other = onAir(app); if (other && other.id !== id && hostOf(other) !== app.me) { app.toast('「' + titleOf(app, other) + '」還在播，等它結束再開。'); return; }
      let lid = id; if (!lid) { const p = s.add('live', { title: d.title.trim(), data: { host: app.me, mode: d.mode } }); lid = p.id; await p; }
      const m = await import('./stage.mjs'); let page; try { page = await m.airPage(ctx, lid, { rig, only: d.only }); } catch (e) { if (!id) s.drop(lid).catch(() => {}); throw e; }
      if (!page) return; given = true; if (!id) { d.title = ''; keep(); } v.close();
    });
    v.title(id ? '回到直播' : '開台', { sub: id ? '畫面先停著，按下面接著播' : '現在還沒有人看得到你' });
    v.draw(() => {
      const ask = ASK[d.mode], on = !!rig && rig.mode === d.mode;
      v.foot(btn(!on ? ask[0] : id ? '接著播' : '開始直播', !on ? () => open(d.mode).catch((e) => app.stage.fail(e)) : go, { kind: 'main', icon: on ? 'radio' : ask[2], disabled: busy, class: on && 'live-red' }));
      return h('div.live-prep', finder({ key: 'f', tall: d.mode !== 'screen', off: !on }, pic, on && d.mode === 'voice' ? h('div.mid', needle.el, avatar(app.room.person(app.me), 44)) : !on ? h('div.mid', { key: 'ask' }, icon(ask[2]), h('p', busy ? '等你在系統的視窗裡按允許…' : ask[1])) : null, on ? h('div.lv', lamps.el) : null, on && d.mode === 'cam' ? iconBtn('rotate', '換前後鏡頭', app.run(() => open('cam', !rig.front)), { class: 'turn' }) : null),
        h('div.set', segmented(MODES, d.mode, pick, { label: '播什麼' }), !id && h('label.live-ti', h('span', '標題'), h('input', { value: d.title, maxlength: 40, placeholder: '今天播什麼', 'aria-label': '標題', autocomplete: 'off', oninput: (e) => { d.title = e.currentTarget.value; keep(); } })),
          on && rig.hasMic ? list(switchRow({ title: '收音', sub: rig.micOn ? '大家聽得到你' : '現在是靜音', on: rig.micOn, onchange: (x) => { rig.mute(!x); v.redraw(); } })) : on ? h('p.so-note', '沒有拿到麥克風，這場不會有你的聲音。') : null,
          list(switchRow({ title: '只走中繼', sub: '看的人不會知道你的網路位址，畫面會慢一點', on: d.only, onchange: (x) => { d.only = x; keep(); } })), h('p.so-note', '最多六個人同時看，不會錄影。離開這個畫面就停止。')));
    });
    v.on(() => { cancelAnimationFrame(raf); lv?.stop(); video.srcObject = null; if (!given) rig?.close(); }); const hide = () => { if (!document.hidden) loop(); }; document.addEventListener('visibilitychange', hide); v.on(() => document.removeEventListener('visibilitychange', hide));
  });
}

// ---------- 結束之後 ----------
export function donePage(ctx, id) {
  const { app } = ctx, s = app.store; if (!s.get(id)) return; const pics = new Map();
  app.push((v) => {
    v.el.classList.add('live-done'); let text = '';
    const load = (b) => { if (pics.has(b)) return pics.get(b); pics.set(b, null); blobURL(b).then((u) => { pics.set(b, u); v.redraw(); }, () => { pics.set(b, ''); v.redraw(); }); return null; }, run = (p) => p.catch((e) => app.stage.fail(e));
    const say = app.run(async () => { const t = text.trim(); if (!t) return; const x = s.get(id); text = ''; v.redraw(); try { await s.add('say', { parent: id, body: t, pos: (x.data.secs || 0) + 1, data: { after: true } }); } catch (e) { text = t; v.redraw(); throw e; } });
    v.right(app.more(() => { const x = s.get(id); return x ? [{ icon: 'send', label: '把這一場發到聊天', run: () => run(app.share(x, titleOf(app, x))) }, (app.lead || x.author === app.me) && { icon: 'trash', label: '拿掉這一場', sub: '留言和照片也會一起拿掉', bad: true, run: async () => { try { await s.drop(id); v.close(); app.toast('拿掉了', { action: { label: '復原', run: () => run(s.restore(id)) } }); } catch (e) { app.stage.fail(e); } } }].filter(Boolean) : []; }));
    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ icon: 'radio', title: '這一場已經拿掉了' }); const c = says(s, id), d = x.data, seen = (d.seen || []).filter((p) => p !== hostOf(x)), hosts = [...new Set((d.hosts || []).map((q) => q.p).concat(hostOf(x)))], n = marks(x, 'like').length, on = !!myMark(x, 'like'); v.title('節目單', { sub: time.date(d.began || x.made) });
      const line = (k, t) => h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, t));
      return h('div.live-sheet', h('header', h('time', time.clock(d.began || x.made), h('small', '到 ' + time.clock(d.over || x.changed))), h('div', h('h2', { 'data-no-hans': '' }, titleOf(app, x)), h('p', hosts.map((p) => nameOf(app, p)).join('，然後是')))),
        h('dl', line('播了', time.span((d.secs || 0) * 1000)), seen.length ? line('看過的人', seen.slice(0, 12).map((p) => nameOf(app, p)).join('、')) : null, d.peak > 1 ? line('最多同時', d.peak + ' 個人') : null),
        h('button.live-like', { key: 'like', 'aria-pressed': String(on), class: on && 'on', disabled: !!ctx.locked, onclick: () => run(s.mark(id, 'like', on ? null : true)) }, icon('heart', on && 'fill'), n ? n + ' 個人喜歡這一場' : '喜歡這一場'),
        d.shots?.length ? h('div.live-shots', { key: 'shots' }, d.shots.map((q, i) => { const u = load(q.id); return h('button', { key: q.id, 'aria-label': '第 ' + (i + 1) + ' 張', onclick: () => app.stage.viewer(d.shots.map((z) => ({ src: () => blobURL(z.id), text: time.track(z.s) })), i) }, u ? h('img', { src: u, alt: '' }) : h('span', u === '' ? '讀不到' : ''), h('small', time.track(q.s))); })) : null,
        h('section.live-talk', { key: 'talk' }, h('h3', c.length ? '留言' : '沒有人留言'), c.slice(-(ctx.more || 200)).map((m) => sayLine(app, s, m))), c.length > (ctx.more || 200) && btn('全部 ' + c.length + ' 則', () => { ctx.more = 1e6; v.redraw(); }, { kind: 'text' }),
        !ctx.locked && h('form.live-after', { key: 'form', onsubmit: (e) => { e.preventDefault(); say(e); } }, area({ value: text, rows: 1, max: 200, label: '補一句', placeholder: '看完想說的話', oninput: (t) => { text = t; v.redraw(); } }), text.trim() ? btn('送出', say, { kind: 'main', small: true }) : null));
    });
    v.on(s.on(() => v.redraw()));
  });
}
/** 一則留言：時間、誰、說了什麼。點一下可以喜歡、拿掉 */
export function sayLine(app, s, m) {
  const n = marks(m, 'like').length, on = !!myMark(m, 'like'), run = (p) => p.catch((e) => app.stage.fail(e));
  return h('button.live-line', { key: m.id, onclick: (e) => app.stage.menu(e.currentTarget, [{ icon: 'heart', label: on ? '收回喜歡' : '喜歡這句', run: () => run(s.mark(m.id, 'like', on ? null : true)) }, (m.author === app.me || app.lead) && { icon: 'trash', label: '拿掉', bad: true, run: async () => { try { await s.drop(m.id); app.toast('拿掉了', { action: { label: '復原', run: () => run(s.restore(m.id)) } }); } catch (x) { app.stage.fail(x); } } }]) }, h('time', m.data.after ? '播完' : time.track(m.pos)), avatar(app.room.person(m.author), 24), h('span', h('b', { 'data-no-hans': '' }, nameOf(app, m.author)), h('span', { 'data-no-hans': '' }, m.body)), n ? h('i', { class: on && 'on' }, icon('heart', 'fill'), n > 1 ? String(n) : null) : null);
}
