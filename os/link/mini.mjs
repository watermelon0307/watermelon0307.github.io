// 聊天室裡的小程式：＋面板的「小程式」開抽屜，聊天裡的小程式卡片點了直接打開那一個。
// 有些小程式的卡片可以直接在聊天裡動作（投票、回覆約定）：在 CARDS 登記一行，那個檔案 export
//   card(app, x, open) → 卡片裡面的節點（資料一變就重畫）· box 外框的類別 · kind 是哪一種內容（別種用一般的卡片）
// app＝{ store, room, stage, me, lead, share(x), toast, open(鍵, 編號) }，整個聊天室共用一份資料；要在聊天裡用同一份：await X.miniLive('calendar')
import { h, icon, paint } from '../social/kit.mjs';
import { APPS, kindName } from '../mini/apps.mjs';

const CARDS = { calendar: () => import('../mini/calendar-card.mjs'), poll: () => import('../mini/poll-card.mjs'), todo: () => import('../mini/todo-card.mjs') };

export default function (X) {
  let host = null, css = null;
  const style = () => (css ||= new Promise((r) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'mini/mini.css'; l.onload = l.onerror = r; document.head.append(l); }));
  const get = async (C) => {
    const { MiniHost } = await import('../mini/host.mjs'); if (X.S.chat !== C) return null;
    await style();
    // 頻道裡的小程式屬於整個群組
    return (stage) => (host && host.stage === stage ? host : (host = new MiniHost({ stage, room: C.id, info: C.info, chat: { sent: () => C.watcher?.now(), jump: (msg, room) => { X.over.close(true); if (room !== C.id) { X.openRoom(room); X.S.chat.want = { msg }; } else X.locate(msg).catch(X.fail); },
      // 聊天室的 AI：paused 還有人沒同意（讀不到、不會回）· say 帶一段話回到輸入框，要不要送出由使用者決定 · invite 沒有 AI 的時候先邀請
      paused: () => !!C.scope && !C.scope.enabled,
      say: (text) => { X.over.close(true); const i = X.S.chat === C && C.dom?.inp; if (!i) return; i.value = (i.value.trim() ? i.value.replace(/\s*$/, '\n') : '') + text; X.draft(C, i.value); X.setPanel(''); X.grow(); i.focus(); },
      invite: () => { X.over.close(true); X.call('guest-new'); } } })));
  };
  /** 聊天裡直接用的那一份資料：開一次，之後都是同一個；離開聊天室就關掉 */
  X.miniLive = (key) => {
    const C = X.S.chat; if (!C?.info) return Promise.reject(new Error('沒有開著的聊天室')); C.lives ||= {};
    return (C.lives[key] ||= (async () => {
      const [{ MiniRoom }, { MiniStore }, { rpc, pid, uuid }, mod] = await Promise.all([import('../mini/host.mjs'), import('../mini/store.mjs'), import('../social/net.mjs'), CARDS[key](), style()]);
      const room = new MiniRoom(C.id, C.info), store = new MiniStore(C.id, key), boxes = new Map(); await store.open();
      if (X.S.chat !== C) { store.close(); throw new Error('離開了'); }
      const app = { key, store, room, mod, boxes, get stage() { return X.sheets(); }, get me() { return pid(); }, get lead() { return store.lead || room.lead; }, toast: (t) => app.stage.toast(t), open: (k, id) => X.mini(k, id),
        async share(x) { await rpc('mini_share', { p_room: C.id, p_app: key, p_item: x.id, p_title: x.title, p_client: uuid() }); C.watcher?.now(); } };
      app.fresh = () => { if (room.info !== C.info) room.set(C.info); return app; };
      store.on(() => { for (const f of boxes.values()) f(); X.emit('mini-live', C); });
      return (C.live ||= {})[key] = app;
    })().catch((e) => { delete C.lives[key]; throw e; }));
  };
  X.on('close', (C) => { for (const p of Object.values(C?.lives || {})) p.then((a) => a.store.close(), () => {}); });
  /** X.mini('calendar', 項目編號)；不給名字就開抽屜 */
  let going = false;   // 第一次打開要先載程式，這時候連點兩下不能疊兩層
  X.mini = async (app, item, then) => {
    const C = X.S.chat; if (!C?.info || going) return; going = true;
    try { const make = await get(C); if (!make || X.S.chat !== C) return; X.setPanel(''); X.over.open((stage) => { const m = make(stage); if (app) m.open(app, item).then((a) => a && then?.(a)); else m.drawer(); }, { onClose: () => { host?.destroy(); host = null; for (const a of Object.values(C.live || {})) a.store.sync().catch(() => {}); } }); } catch (e) { X.fail(e); } finally { going = false; }
  };
  X.act('mini', () => X.mini());
  for (const k of ['calendar', 'music', 'draw', 'todo', 'poll']) X.act('mini-' + k, () => X.mini(k));
  X.act('mini-open', (b) => X.mini(b.dataset.app, b.dataset.item || null));
  const plain = (m) => {
    const { app, kind, item } = m.meta, a = APPS[app];
    return h('button.lk-minicard', { 'data-a': 'mini-open', 'data-menu': '1', 'data-app': app, 'data-item': item || '' },
      h('span.so-tile', { class: a?.tone || 't7' }, icon(a?.icon || 'package')), h('span', h('small', a ? (item && kindName(app, kind) !== a.name ? a.name + ' · ' + kindName(app, kind) : a.name) : '新的小程式'), h('b', m.body || a?.name || '打開看看')));
  };
  X.card('mini', (m, C) => {
    const { app: key, item, kind } = m.meta; if (!CARDS[key] || !item) return plain(m);
    const box = h('div.lk-live', { 'data-menu': '1', tabindex: '-1' }, plain(m)), ready = C.live?.[key];
    const show = (app) => {
      if (app.mod.kind !== kind) return;
      const draw = () => { const x = app.fresh().store.get(item); if (x) { box.className = 'lk-live ' + app.mod.box; paint(box, app.mod.card(app, x, () => X.mini(key, item))); } else if (app.store.loaded === true) { box.className = 'lk-live'; paint(box, h('div.lk-minicard.gone', h('span.so-tile.t7', icon(APPS[key].icon)), h('span', h('small', APPS[key].name), h('b', '已經刪除')))); } };
      app.boxes.set(m.id || m.cid, draw); draw();
    };
    if (ready) show(ready); else X.miniLive(key).then((app) => X.S.chat === C && show(app), () => {});
    return box;
  });
  // 長按一則訊息：貼到這個聊天室共用的便利貼（文字、網址、圖片）
  X.menu(({ C, m, push }) => {
    if (m.room !== C.id || m.pending || m.recalled || !(m.kind === 'text' && m.body && !m.meta?.to_guest || m.kind === 'image' || m.kind === 'asset' && /^image\//.test(m.meta?.mime || '')) || C.info?.kind === 'direct' && C.info.peer && !C.info.peer.friend) return;
    push('貼到便利貼', async () => { try { await (await import('../mini/board-paste.mjs')).paste(X, C, m); } catch (e) { X.sheets().fail(e); } }, { id: 'stick', icon: 'sticky-note' });
  });
  // 長按一則訊息：轉成共同待辦，帶著出處（點了跳回那一則）
  X.menu(({ C, m, push }) => {
    const text = m.kind === 'text' && !m.meta?.to_guest ? String(m.body || '').replace(/\s+/g, ' ').trim() : ''; if (!text || !m.id || m.pending || m.recalled || C.info?.kind === 'direct' && C.info.peer && !C.info.peer.friend) return;
    push('轉成待辦', async () => { try { await (await import('../mini/todo-from.mjs')).toTodo(X, C, m, text); } catch (e) { X.fail(e); } }, { id: 'todo', icon: 'circle-check' });
  });
  // 長按一則訊息：收進共同記憶（先開好寫的那一頁，大家簽名才算收進去）
  X.menu(({ C, m, push }) => {
    const text = m.kind === 'text' && !m.meta?.to_guest ? String(m.body || '').trim() : '', pic = m.kind === 'image' || m.kind === 'asset' && /^image\//.test(m.meta?.mime || '');
    if (m.room !== C.id || !m.id || m.pending || m.recalled || !(text || pic) || C.info?.kind === 'direct' && C.info.peer && !C.info.peer.friend) return;
    push('收進共同記憶', async () => {
      try {
        let photo = null; if (pic) { const [{ bytesOf }, { shrink }] = await Promise.all([import('../mini/keep.mjs'), import('../social/media.mjs')]); photo = (await shrink(await bytesOf(X, m), { side: 1440 })).data; }
        const d = new Date(m.at || Date.now()), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        X.mini('memory', null, (a) => a.keep({ p: m.sender, day, text, pic: photo }));
      } catch (e) { X.fail(e); }
    }, { id: 'memory', icon: 'heart-handshake' });
  });
  // 長按一則訊息：存到這個聊天室的筆記、收藏夾或檔案庫
  X.menu(({ C, m, push }) => {
    if (m.room !== C.id || m.pending || m.recalled || !m.id || !(m.kind === 'text' && m.body && !m.meta?.to_guest || m.kind === 'image' || m.kind === 'asset') || C.info?.kind === 'direct' && C.info.peer && !C.info.peer.friend) return;
    push('存到…', async () => { try { await (await import('../mini/keep.mjs')).keep(X, C, m); } catch (e) { X.fail(e); } }, { id: 'keep', icon: 'archive' });
  });
}
