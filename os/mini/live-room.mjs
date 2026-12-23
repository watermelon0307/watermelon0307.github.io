// 直播中的那一頁：主播（預覽、誰在看、截圖、結束）與觀眾（看、喜歡、留言）；結束後留一則「剛剛畫了什麼」。
import { h, icon, btn, iconBtn, avatars, area, field, name, explain, css } from '../social/kit.mjs';
import { putBlob, dropBlob, pickPhotos, blobURL } from '../social/media.mjs';
import { Line, capture, still } from './live-line.mjs';
import { mmss } from './stage-media.mjs';
import { oops } from './parts.mjs';
await css(import.meta.url, './stage-dark.css');

const line = (app, v, s, id, state) => {   // 留言與喜歡：主播、觀眾共用
  let text = ''; const send = app.run(async () => { const t = text.trim(); if (!t) return; text = ''; const i = v.f?.querySelector('input'); if (i) i.value = ''; await s.add('say', { parent: id, body: t }); });
  return { send, says: () => { const all = s.list('say', { parent: id }).sort((a, b) => a.made - b.made).slice(-40); if (state.n !== all.length) { state.n = all.length; requestAnimationFrame(() => { const b = v.inner.querySelector('.lv-says'); if (b) b.scrollTop = b.scrollHeight; }); } return h('div.lv-says', { key: 'says', role: 'log', 'aria-label': '留言' }, all.map((x) => h('p', { key: x.id }, h('b', name(x.author === app.me ? '我' : app.room.nameOf(x.author))), name(x.body)))); },
    box: () => h('div.lv-say', { key: 'say' }, h('input', { 'aria-label': '留言', placeholder: '說點什麼', maxlength: 120, enterkeyhint: 'send', value: text, oninput: (e) => { text = e.currentTarget.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } } }), iconBtn('send', '送出', send)) };
};
const hearts = (v, n) => { const box = v.inner.querySelector('.lv-hearts'); if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return; for (let i = 0; i < Math.min(6, n); i++) setTimeout(() => { if (box.childElementCount > 18) return; const e = h('i', { style: { '--x': Math.round(Math.random() * 44 - 22) + 'px', '--r': Math.round(Math.random() * 40 - 20) + 'deg' } }, icon('heart')); box.append(e); setTimeout(() => e.remove(), 2200); }, i * 130); };
const top = (x, l, t0, crowd) => h('div.lv-top', { key: 'top' }, h('span.on', h('i'), '直播中'), h('span.t', mmss((Date.now() - t0) / 1000)), h('span.n', { 'aria-label': crowd.length + ' 人在看' }, icon('eye'), String(crowd.length)), h('span.n', { 'aria-label': l.likes + ' 個喜歡' }, icon('heart'), String(l.likes)));

/** 主播 */
export function host(app, id, cap, { kind, relay }) {
  const s = app.store; let stream = cap.stream, mic = cap.voice, face = 'environment', on = true, liked = 0;
  return app.push((v) => {
    const fail = oops(app), t0 = Date.now(), state = {}, shots = []; v.el.classList.add('lv', 'lv-room', 'st-dark'); v.title(s.get(id)?.title || '直播', {});
    const l = new Line({ item: id, stream, relay, say: (what, e) => { if (what === 'end' && on) { on = false; stopAll(); if (e && e.code !== 'LINK_GONE') { app.stage.fail(e); s.save(id, { state: 'done' }).catch(() => {}); } v.close('cut'); } if (l_.likes > liked) { hearts(v, l_.likes - liked); liked = l_.likes; } v.redraw(); } }), l_ = l;
    const stopAll = () => stream.getTracks().forEach((t) => t.stop()), chat = line(app, v, s, id, state), video = () => v.inner.querySelector('video');
    const ended = () => { const t = stream.getVideoTracks()[0]; t.onended = () => { if (on) finish(true); }; }; ended();
    l.enter().then(() => v.redraw(), (e) => { fail(e); on = false; stopAll(); s.save(id, { state: 'done' }).catch(() => {}); v.close('cut'); });
    const bye = () => l.leave(); addEventListener('pagehide', bye); const tick = setInterval(() => v.redraw(), 1000);
    v.on(() => { removeEventListener('pagehide', bye); clearInterval(tick); on = false; l.leave(); stopAll(); if (v.result !== 'cut') setTimeout(() => leaveNote(app, id, shots).catch(fail), 60); }); v.on(s.on(() => { if (!s.get(id) || s.get(id).state === 'done') { if (on) v.close('cut'); } else v.redraw(); }));
    async function finish(now) { if (!on) return; if (!now && !await app.stage.confirm({ title: '結束直播？', text: '觀眾會看到直播已結束。', ok: '結束', danger: true })) return; v.ask = null; v.close(); }
    v.guard(async () => { await finish(); return false; });
    const change = app.run(async () => {
      const next = kind === 'camera' ? (face = face === 'environment' ? 'user' : 'environment') : null; if (kind === 'camera') stream.getVideoTracks()[0].stop();   // 手機同時只能開一顆鏡頭
      const got = await capture(kind, { face: next || 'environment' }); const old = stream, tr = got.stream.getVideoTracks()[0]; old.getVideoTracks().forEach((t) => { t.onended = null; t.stop(); }); stream = new MediaStream([tr, ...(mic ? [mic] : [])]); ended(); await l.swap(stream); const e = video(); if (e) { e.srcObject = stream; e.play().catch(() => {}); }
    });
    const voice = app.run(async () => { if (mic) { mic.enabled = !mic.enabled; v.redraw(); return; } let a; try { a = (await navigator.mediaDevices.getUserMedia({ audio: true })).getAudioTracks()[0]; } catch { throw new Error('沒有麥克風權限，請到瀏覽器設定開啟'); } mic = a; stream.addTrack(a); await l.swap(stream); v.redraw(); });
    v.draw(() => {
      const x = s.get(id); if (!x) return null; const talk = !!mic?.enabled, bad = [...l.peers.values()].filter((p) => p.dead).length;
      v.right(btn('結束', () => finish(), { small: true, kind: 'bad' })); v.foot(chat.box());
      return [h('div.lv-screen', { key: 'screen' }, h('video', { key: 'v', playsinline: '', muted: true, class: kind === 'camera' && face === 'user' && 'flip', ref: (e) => { if (e.srcObject !== stream) { e.srcObject = stream; e.muted = true; e.play().catch(() => {}); } } }), h('div.lv-hearts', { key: 'h', keep: true }), top(x, l, t0, l.crowd)),
        h('div.lv-tools', { key: 'tools' }, h('span.who', l.fails ? h('small', '連線不穩，正在重試') : l.crowd.length ? [avatars(l.crowd.map((p) => app.room.person(p)), 28, 5), bad ? h('small', bad + ' 人還在連線') : null] : h('small', '等觀眾進來')), iconBtn(talk ? 'mic' : 'mic-off', talk ? '關麥克風' : '開麥克風', voice, { on: talk }), iconBtn(kind === 'camera' ? 'switch-camera' : 'monitor-up', kind === 'camera' ? '換鏡頭' : '換分享內容', change), iconBtn('image', '截一張', () => { const u = still(video()); if (!u) return; if (shots.length >= 6) { app.toast('最多 6 張'); return; } shots.push(u); app.toast('截好了 ' + shots.length + ' 張，結束後再選'); })), chat.says()];
    });
  });
}

/** 觀眾 */
export function guest(app, id) {
  const s = app.store;
  return app.push((v) => {
    const fail = oops(app), t0 = s.get(id)?.made || Date.now(), state = {}; let l = null, off = '', silent = false, wait = 0, sendT = 0, liked = 0, tries = 0; v.el.classList.add('lv', 'lv-room', 'st-dark'); v.title(s.get(id)?.title || '直播', {});
    const chat = line(app, v, s, id, state), video = () => v.inner.querySelector('video');
    const join = () => { off = ''; const me = (l = new Line({ item: id, say: (what, e) => { if (l !== me) return; if (what === 'stream') show(e); if (what === 'lost') { if (tries++ < 3) { me.leave({ code: 'AGAIN' }); setTimeout(() => v.alive && join(), 1200); } else off = '連不上主播，換個網路再試'; } if (what === 'end' && e?.code !== 'AGAIN') off = off || (['LINK_GONE', 'LINK_NOT_FOUND'].includes(e?.code) ? '直播結束了' : e ? explain(e) : '直播結束了'); if (me.likes > liked) { if (liked) hearts(v, me.likes - liked); liked = me.likes; } v.redraw(); } })); me.enter().then(() => v.redraw(), (e) => { if (l !== me) return; off = e.code === 'LINK_GONE' || e.code === 'LINK_NOT_FOUND' ? '直播結束了' : explain(e); v.redraw(); }); v.redraw(); };
    const show = (m) => { const e = video(); if (!e) { requestAnimationFrame(() => show(m)); return; } if (e.srcObject !== m) e.srcObject = m; e.muted = silent; e.play().catch((x) => { if (x.name === 'NotAllowedError') { silent = true; e.muted = true; e.play().catch(() => {}); v.redraw(); } }); };
    const bye = () => l?.leave(); addEventListener('pagehide', bye); const tick = setInterval(() => { if (!off) v.redraw(); }, 1000); v.on(() => { removeEventListener('pagehide', bye); clearInterval(tick); clearTimeout(sendT); l?.leave(); });
    v.on(s.on(() => { const x = s.get(id); if (!x || x.state === 'done') { off = '直播結束了'; l?.leave({ code: 'LINK_GONE' }); } v.redraw(); })); join();
    const like = () => { wait++; hearts(v, 1); liked++; l.likes++; v.redraw(); clearTimeout(sendT); sendT = setTimeout(() => { const n = Math.min(30, wait); wait = 0; l.likes -= n; l.like(n).catch(fail); }, 700); };
    v.draw(() => {
      const x = s.get(id); if (!x) return null; const p = [...l.peers.values()][0], who = app.room.person(x.author); v.right(null);
      v.foot(off ? null : [chat.box(), iconBtn('heart', '喜歡', like, { class: 'lv-like' })].map((n, i) => (i ? h('div.fit', { key: 'like' }, n) : n)));
      return [h('div.lv-screen', { key: 'screen' }, h('video', { key: 'v', playsinline: '', autoplay: '' }), h('div.lv-hearts', { key: 'h', keep: true }), off ? h('div.lv-off', { key: 'off' }, h('b', off), off === '直播結束了' ? btn('回直播間', () => v.close()) : btn('再試一次', () => { tries = 0; l?.leave({ code: 'AGAIN' }); join(); }, { kind: 'main' })) : !p?.ok ? h('div.lv-off.quiet', { key: 'wait' }, h('b', tries ? '重新連線中' : '連線中')) : null, silent && p?.ok ? h('button.lv-un', { key: 'un', onclick: () => { silent = false; video().muted = false; v.redraw(); } }, icon('volume-off'), '開聲音') : null, !off && top(x, l, t0, l.crowd)),
        h('div.lv-tools', { key: 'tools' }, h('span.who', avatars([who], 28), h('small.host', name(app.room.nameOf(x.author))), l.crowd.length ? avatars(l.crowd.map((q) => app.room.person(q)), 24, 4) : null)), chat.says()];
    });
  });
}

/** 結束，留一則：寫一句、挑截圖或照片。關掉不留也會結束 */
export async function leaveNote(app, id, shots) {
  const s = app.store, x = s.get(id); if (!x) return; if (x.state === 'on') await s.save(id, { state: 'done' });
  let body = x.body || '', have = (x.data.pics || []).map((b) => ({ id: b })), pics = [...have.map((q) => ({ ...q, on: true })), ...shots.map((u) => ({ u, on: false }))], busy = false;
  for (const q of have) blobURL(q.id).then((u) => { const t = pics.find((k) => k.id === q.id); if (t) { t.u = u; l?.redraw(); } }, () => {});
  const l = app.stage.sheet({ title: '剛剛做了什麼', body: () => [field(null, area({ id: 'lv-note', label: '一句話', value: body, max: 300, rows: 3, placeholder: '例如：畫完封面草稿', oninput: (t) => { body = t; } })),
    h('div.lv-pick', { key: 'pics' }, pics.map((q, i) => h('button', { key: q.id || 's' + i, role: 'checkbox', 'aria-checked': q.on, 'aria-label': '截圖 ' + (i + 1), onclick: () => { q.on = !q.on; l.redraw(); } }, h('img', { src: q.u, alt: '' }), h('span.so-check', { class: q.on && 'on' }, icon('check')))), pics.length < 9 && h('button.add', { key: 'add', 'aria-label': '加照片', onclick: async () => { for (const p of await pickPhotos({ max: 9 - pics.length })) pics.push({ u: p.data, on: true }); l.redraw(); } }, icon('plus')))], foot: [btn('不用了', () => l.close()), btn('留下', save, { kind: 'main' })] });
  async function save() {
    if (busy) return; const chosen = pics.filter((q) => q.on); if (!body.trim() && !chosen.length) { app.toast('寫一句，或選一張圖'); return; } busy = true; l.foot(btn('儲存中…', null, { kind: 'main', disabled: true })); const made = [];
    try { const ids = []; for (const q of chosen.slice(0, 6)) { if (q.id) ids.push(q.id); else { const r = await putBlob(app.room.id, q.u, 'live'); made.push(r); ids.push(r); } } await s.save(id, { body: body.trim(), data: { pics: ids } }); for (const q of have) if (!ids.includes(q.id)) dropBlob(q.id).catch(() => {}); l.close(true); } catch (e) { made.forEach((r) => dropBlob(r).catch(() => {})); busy = false; if (l.open) l.foot(btn('不用了', () => l.close()), btn('留下', save, { kind: 'main' })); app.stage.fail(e); }
  }
  return l.done;
}
