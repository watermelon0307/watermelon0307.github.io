// 一起看：排一場 → 等候室 → 同步播放和彈幕 → 散場打分。這裡是票根清單和「排一場」，放映的那一頁在 cinema-room.mjs。
// 片源只有四種：自己有權分享的檔案（上傳，或每個人自己打開同一個檔案）、YouTube、bilibili 的官方播放器。
import { h, icon, btn, empty, segmented, field, input, progress, section, explain, time, css } from '../social/kit.mjs';
import { pick } from '../social/media.mjs';
import { sendFile, dropFiles, bytes } from './files-store.mjs';
import { readLink, ytTitle, measure, mmss } from './stage-media.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { marks } from './store.mjs';
import { ticket, mine, score } from './cinema-art.mjs';
import { room } from './cinema-room.mjs';
await css(import.meta.url, './cinema.css');

export default {
  async open(app, item) {
    const s = app.store;
    app.push((v) => {
      v.el.classList.add('ci'); v.title('一起看', { sub: app.room.title }); const fail = oops(app, () => v.redraw()); let shown = 20;
      v.on(s.on(() => v.redraw())); const plan = (e, name) => arrange(app, name).then((x) => x && room(app, x.id), fail);
      v.draw(() => {
        const all = s.list('show'), t = s.now(), live = all.filter((x) => x.state !== 'done' && (x.state === 'play' || !x.due || x.due > t - 12 * 36e5)).sort((a, b) => (b.state === 'play') - (a.state === 'play') || (a.due || a.made) - (b.due || b.made)), old = all.filter((x) => !live.includes(x)).sort((a, b) => (b.due || b.made) - (a.due || a.made));
        v.foot(lockOf() || !all.length ? null : btn('排一場', plan, { kind: 'main', block: true, icon: 'plus' }));
        if (!all.length) return [lockBar(app), h('div.ci-none', { key: 'art', 'aria-hidden': 'true' }, ticket({ id: 'sea', title: '第一場', made: Date.now(), data: { src: 'own' } }, { big: true, sub: '　' })), empty({ key: 'none', title: '還沒有放映', small: true, action: lockOf() ? null : { label: '排一場', icon: 'plus', onclick: plan } })];
        const sub = (x) => { const come = marks(x, 'come').length; return x.state === 'play' ? '放映中' : come ? come + ' 人會到' : app.room.nameOf(x.author) + '排的'; };
        return [lockBar(app), live.length ? section('接下來', { key: 'live' }, h('div.ci-list', live.map((x) => ticket(x, { onclick: () => room(app, x.id), sub: sub(x), end: x.state === 'play' ? h('em', { class: 'on' }, '入場') : null })))) : null,
          old.length ? section('票根', { key: 'old' }, h('div.ci-list', old.slice(0, shown).map((x) => { const r = score(x); return ticket(x, { torn: true, onclick: () => room(app, x.id), sub: r ? r.n + ' 人打分' : x.state === 'done' ? '還沒打分' : '沒有開演', end: r ? h('em', String(r.avg)) : null }); })), old.length > shown ? btn('更早的票根', () => { shown += 40; v.redraw(); }, { block: true }) : null) : null];
      });
      const lockOf = () => locked(app);
      // 從觀影清單過來帶的是片名：直接排一場；從卡片過來帶的是那一場的編號
      if (item?.title) queueMicrotask(() => { if (!lockOf()) plan(null, item.title); }); else if (item && s.get(item)) queueMicrotask(() => room(app, item)); v.right(app.more(() => []));
    });
  },
  brief(app) { const t = app.store.now(), x = app.store.list('show').filter((q) => q.state === 'play' || q.state === '' && q.due > t).sort((a, b) => (a.due || 0) - (b.due || 0))[0]; return x ? (x.state === 'play' ? '放映中' : time.at(x.due)) + '・' + x.title : ''; }
};

/** 排一場。name：先填好的片名。回傳新的那一場 */
async function arrange(app, name = '') {
  const s = app.store; let tab = 'link', own = false, file = null, dur = 0, title = name.slice(0, 100), ok = false, link = '', got = null, bad = '', when = 'now', due = null, up = null, part = 0, busy = false;
  const l = app.stage.sheet({ title: '排一場', full: true, onClose: () => up?.stop(), body: () => [
    segmented([['link', '影片網址'], ['file', '檔案']], tab, (k) => { if (up) return; tab = k; bad = ''; draw(); }, { label: '片源', key: 'tab' }),
    tab === 'link' && h('div.ci-sec', { key: 'link' }, field('網址', input({ id: 'ci-u', type: 'url', mode: 'url', value: link, placeholder: 'YouTube 或 bilibili', oninput: (t) => { link = t; got = readLink(t); bad = got?.bad || ''; got = got?.ref ? got : null; draw(); if (got?.src === 'yt') ytTitle(got.ref).then((q) => { if (q && l.open && !title.trim()) { title = q.title; draw(); } }); } }), { error: link.trim() ? bad : '', hint: got?.src === 'bili' ? 'bilibili 不能自動同步，會倒數三秒一起按' : '' })),
    tab === 'file' && h('div.ci-sec', { key: 'file' }, !file ? h('button.ci-drop', { key: 'pick', onclick: choose }, icon('film'), h('span', '選影片檔')) : h('div.ci-file', { key: 'f' }, icon('film'), h('span.x', h('b', { 'data-no-hans': '' }, file.name), h('small', mmss(dur) + '・' + bytes(file.size))), !up && btn('換一個', choose, { small: true })),
      file && h('div.so-fld', { key: 'way' }, segmented([[false, '上傳給大家'], [true, '各自打開']], own, (k) => { if (up) return; if (!k && file.size > 20 * 1048576) { app.toast('超過 20 MB 只能各自打開'); return; } own = k; draw(); }, { label: '怎麼看' })),
      file && (own ? h('p.so-note', { key: 'n' }, '不會上傳。每個人在自己的裝置選同一個檔案。') : h('button.ci-ok', { key: 'ok', role: 'checkbox', 'aria-checked': ok, onclick: () => { ok = !ok; draw(); } }, h('span.so-check.sq', { class: ok && 'on' }, icon('check')), h('span', '我有權把它分享給這個聊天室'))),
      bad && h('p.ci-bad', { key: 'bad', role: 'alert' }, bad), up && h('div', { key: 'up', style: { marginTop: '16px' } }, h('p.so-note', '上傳 ' + Math.round(part * 100) + '%'), progress(part, 1, { label: '上傳進度' }))),
    field('片名', input({ id: 'ci-t', value: title, max: 100, oninput: (t) => { title = t; foot(); } }), { key: 'title' }),
    h('div.so-fld', { key: 'when' }, h('div.lb', '時間'), segmented([['now', '現在'], ['later', '約時間']], when, (k) => { when = k; if (k === 'later' && !due) { const d = new Date(Date.now() + 36e5); d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0); due = d.getTime(); } draw(); }, { label: '時間' }), when === 'later' && h('div', { style: { marginTop: '10px' } }, input({ id: 'ci-d', type: 'datetime-local', value: time.toInput(due), label: '開場時間', onchange: (t) => { due = time.fromInput(t); foot(); } })))] });
  const draw = () => { l.redraw(); foot(); }, foot = () => l.foot(btn(up ? '上傳中…' : '印票', submit, { kind: 'main', disabled: busy || !!up || !title.trim() || (when === 'later' && !due) || (tab === 'link' ? !got : !file || !own && !ok) }));
  foot();
  async function choose() {
    const [f] = await pick({ accept: 'video/*,.mp4,.webm,.mov,.m4v,.mkv' }); if (!f) return; bad = ''; const d = await measure(f, 'video');
    if (!d) bad = '這台裝置讀不出這個影片，換 MP4 試試'; else { file = f; dur = Math.round(d * 10) / 10; own = f.size > 20 * 1048576; if (!title.trim()) title = f.name.replace(/\.[^.]+$/, '').slice(0, 100); } draw();
  }
  async function submit() {
    if (when === 'later' && due < Date.now() - 6e4) { app.toast('開場時間已經過了'); return; }
    busy = true; foot(); let f = null; const base = { title: title.trim(), due: when === 'later' ? due : null };
    try {
      let data = tab === 'link' ? { src: got.src, ref: got.ref, ...(got.p > 1 ? { p: got.p } : {}) } : { src: 'own', dur, file: file.name.slice(0, 120) };
      if (tab === 'file' && !own) { up = sendFile(app.room.id, file.type ? file : new File([file], file.name, { type: 'video/mp4' }), (p) => { part = p; l.redraw(); }); draw(); f = await up.done; up = null; data = { src: 'file', ref: f.id, dur, ok: true }; }
      const x = await s.add('show', { ...base, data }); if (data.src === 'own') mine.set(x.id, file); if (base.due) app.share(x).catch(() => {}); l.close(x);
    } catch (e) { up = null; busy = false; if (f) dropFiles([f.id]).catch(() => {}); if (!l.open || e.code === 'CANCEL') return; if (tab === 'file') { bad = explain(e); draw(); } else { foot(); app.stage.fail(e); } }
  }
  const x = await l.done; return x && x.id ? x : null;
}
