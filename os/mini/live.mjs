// 直播間：分享螢幕、相機，或開畫板讓大家一起看。連線在 live-line.mjs；直播中的那一頁在 live-room.mjs。
// 一定要成立的事：開始之前先說清楚會被看到什麼；按了開始才會要權限；誰能開由伺服器照群組設定擋。
import { h, icon, btn, empty, section, switchRow, segmented, field, input, avatar, name, time, css } from '../social/kit.mjs';
import { rpc, uuid, watch, prefs, minor } from '../social/net.mjs';
import { blobURL } from '../social/media.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { canScreen, capture } from './live-line.mjs';
import { host, guest, leaveNote } from './live-room.mjs';
import { still as art } from './live-art.mjs';
await css(import.meta.url, './live.css');

const KIND = { screen: '分享螢幕', camera: '相機', board: '畫板' };
export default {
  async open(app, item) {
    const s = app.store;
    app.push((v) => {
      const fail = oops(app, () => v.redraw()), lock = () => locked(app); let now = null, shown = 12;
      v.el.classList.add('lv'); v.title('直播間', { sub: app.room.title }); v.on(s.on(() => v.redraw())); v.right(app.more(() => [app.room.lead && !app.room.direct && !lock() && { icon: 'shield', label: '誰能開直播', run: rule }]));
      v.on(watch(['stage'], async () => { now = await rpc('stage_now', { p_room: app.room.id }); v.redraw(); }, { live: 20000, poll: 10000, first: true }));
      const begin = () => start(app).then((x) => x && (x.data.src === 'board' ? board(x) : null), fail), board = (x) => app.open('draw', x.data.canvas || null);
      const on = (x) => x.state === 'on' && (x.data.src === 'board' ? x.made > s.now() - 6 * 36e5 : now?.live?.id === x.id), watch_ = (x) => (x.data.src === 'board' ? board(x) : guest(app, x.id));
      v.draw(() => {
        const all = s.list('live').sort((a, b) => b.made - a.made), live = all.find(on), old = all.filter((x) => x !== live && (x.state === 'done' || x.data.src !== 'board' && now)), mine = live?.author === app.me;
        v.foot(lock() || live || !all.length ? null : btn('開始直播', begin, { kind: 'main', block: true, icon: 'radio' }));
        if (!all.length) return [lockBar(app), art(), empty({ key: 'none', title: '還沒有直播', small: true, action: lock() ? null : { label: '開始直播', icon: 'radio', onclick: begin } })];
        return [lockBar(app), live ? h('div.lv-now', { key: live.id }, h('span.on', h('i'), '直播中'), h('div.who', avatar(app.room.person(live.author), 52), h('div', h('h2', name(live.title)), h('p', name(mine ? '你' : app.room.nameOf(live.author)) , '・' + KIND[live.data.src] + (now?.live && live.data.src !== 'board' ? '・' + now.live.n + ' 人在看' : '')))),
          mine ? (live.data.src === 'board' ? h('div.so-btns', btn('打開畫板', () => board(live)), btn('結束', () => leaveNote(app, live.id, []).catch(fail), { kind: 'main' })) : btn('結束直播', () => leaveNote(app, live.id, []).catch(fail), { block: true })) : btn(live.data.src === 'board' ? '一起畫' : '進去看', () => watch_(live), { kind: 'main', block: true, disabled: lock() })) : null,
          old.length ? section('紀錄', { key: 'old' }, h('div.lv-past', old.slice(0, shown).map((x) => h('article.so-card', { key: x.id }, h('header', avatar(app.room.person(x.author), 36), h('div', h('b', name(x.title)), h('small', name(x.author === app.me ? '我' : app.room.nameOf(x.author)), '・' + time.date(x.made))), (x.author === app.me || app.room.lead) && !lock() ? h('button.so-ib', { 'aria-label': x.title + ' 的選項', onclick: (e) => menu(e.currentTarget, x) }, icon('more')) : null),
            x.body && h('p', name(x.body)), x.data.pics?.length ? h('div.pics', { class: 'n' + Math.min(3, x.data.pics.length) }, x.data.pics.slice(0, 6).map((id, i) => shot(app, x, id, i))) : null, x.data.canvas ? btn('看那張畫', () => board(x), { small: true }) : null, !x.body && !x.data.pics?.length && x.author === app.me && !lock() ? btn('留一則', () => leaveNote(app, x.id, []).catch(fail), { small: true }) : null))), old.length > shown ? btn('更早的', () => { shown += 24; v.redraw(); }, { block: true }) : null) : null];
      });
      function menu(at, x) { app.stage.menu(at, [x.author === app.me && { icon: 'pencil', label: '改這一則', run: () => leaveNote(app, x.id, []).catch(fail) }, { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(fail) }, { icon: 'trash', label: '刪除', bad: true, run: async () => { if (await app.stage.confirm({ title: '刪除這則直播紀錄？', text: '留言和截圖會一起刪除。', ok: '刪除', danger: true })) s.drop(x.id).catch(fail); } }]); }
      function rule() { const l = app.stage.sheet({ title: '誰能開直播', body: () => segmented([['all', '所有人'], ['lead', '管理者']], app.config?.who || 'all', (k) => app.setConfig({ who: k }).then(() => l.redraw(), fail), { label: '誰能開直播' }) }); }
      if (item) queueMicrotask(() => { const x = s.get(item); if (x && x.state === 'on' && x.author !== app.me && !lock()) watch_(x); });
    });
  }
};
const shot = (app, x, id, i) => { const im = h('img', { alt: x.title + ' 截圖 ' + (i + 1) }); blobURL(id).then((u) => { im.src = u; im.classList.add('ok'); }, () => {}); return h('button.so-pic', { key: id, 'aria-label': '看截圖 ' + (i + 1), onclick: async () => app.stage.viewer((await Promise.allSettled(x.data.pics.map(blobURL))).filter((r) => r.value).map((r) => ({ src: r.value })), i) }, im); };

/** 選畫面、看過提醒、按開始。回傳那一場 */
async function start(app) {
  const kid = minor(); let kind = kid ? 'board' : canScreen() ? 'screen' : 'camera', title = '', voice = false, relay = !!prefs.peek('voice')?.relay, busy = false;
  const opts = [canScreen() && ['screen', 'monitor', '分享螢幕', '整個螢幕或一個視窗'], ['camera', 'camera', '相機', '對著紙、桌面或自己'], ['board', 'brush', '畫板', '大家看著你畫，也能一起畫']].filter((o) => o && (!kid || o[0] === 'board'));
  const l = app.stage.sheet({ title: '開始直播', body: () => [h('div.lv-src', { key: 'src', role: 'radiogroup', 'aria-label': '畫面' }, opts.map(([k, g, t, sub]) => h('button', { key: k, role: 'radio', 'aria-checked': kind === k, onclick: () => { kind = k; draw(); } }, icon(g), h('span', h('b', t), h('small', sub)), h('span.so-check', { class: kind === k && 'on' }, icon('check'))))),
    !canScreen() && !kid && h('p.so-note', { key: 'ios' }, '這台裝置的瀏覽器不能分享螢幕。'), kid && h('p.so-note', { key: 'kid' }, '帳號保護已限制螢幕和相機直播。'),
    field('標題', input({ id: 'lv-t', value: title, max: 60, placeholder: '例如：畫封面', oninput: (t) => { title = t; } }), { key: 'title' }),
    kind !== 'board' && h('div.so-list.flat', { key: 'opt', style: { marginTop: '10px' } }, switchRow({ key: 'mic', title: '開麥克風', on: voice, onchange: (on) => { voice = on; } }), switchRow({ key: 'relay', title: '隱藏網路位址', sub: '經過中繼，可能較慢', on: relay, onchange: (on) => { relay = on; } })),
    kind !== 'board' && h('div.lv-warn', { key: 'warn' }, icon('shield'), h('p', kind === 'screen' ? '畫面上的一切觀眾都看得到，包括通知、密碼和其他聊天。先關掉通知，只選要分享的視窗。' : '鏡頭拍到的都會被看到，先確認背景裡沒有地址、證件或其他人。', h('br'), '不會錄影；觀眾仍可能自己截圖。最多 8 人同時看。'))], foot: btn('開始', go, { kind: 'main' }) });
  const draw = () => l.redraw();
  async function go() {
    if (busy) return; busy = true; l.foot(btn('準備中…', null, { kind: 'main', disabled: true })); let cap = null, paper = null;
    try {
      if (kind !== 'board') { cap = await capture(kind, { voice }); prefs.set('voice', { relay }); }
      paper = null;   // 畫板直播：先拿一張新的紙，大家打開的是同一張
      if (kind === 'board') { const { PAPERS } = await import('./draw-model.mjs'), [, , w, hh] = PAPERS[0]; paper = uuid(); await rpc('mini_put', { p_room: app.room.id, p_app: 'draw', p_kind: 'canvas', p_id: paper, p_item: { title: title.trim(), data: { w, h: hh, paper: '#ffffff' } }, p_ver: null }); }
      const x = await app.store.add('live', { title: title.trim() || KIND[kind], data: { src: kind, ...(paper ? { canvas: paper } : {}) } }); paper = null; app.share(x).catch(() => {}); l.close(x); if (cap) host(app, x.id, cap, { kind, relay });
    } catch (e) { if (paper) rpc('mini_drop', { p_id: paper }).catch(() => {}); cap?.stream.getTracks().forEach((t) => t.stop()); busy = false; if (l.open) l.foot(btn('開始', go, { kind: 'main' })); app.stage.fail(e); }
  }
  const x = await l.done; return x?.id ? x : null;
}
