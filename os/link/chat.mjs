// 聊天進階：長按選單、引用與編輯、多選與轉發、收藏、書籤、提醒、訊息串、定時與靜音、快速回覆、草稿、離線補送、查找。
// 一件事一個檔案（os/link/chat-*.mjs），這裡只負責共用的東西與載入順序。登記方式見 ext.mjs。
//
//   X.sheets()   現在該用哪個舞台放面板：上面疊著一層就用那一層，不然就是聊天室自己的（透明，只放面板與選單）
//   X.mine(C)    這個聊天室裡只有我看得到的記號（書籤、收藏、提醒、定時、訊息串未讀），見 chat-mine.mjs
//   X.locate(id) 跳到某一則；還沒載入就把它前後的訊息拿回來
import { Stage, h, css } from '../social/kit.mjs';
import menu from './chat-menu.mjs';
import mine from './chat-mine.mjs';
import forward from './chat-forward.mjs';
import later from './chat-later.mjs';
import threads from './chat-thread.mjs';
import outbox from './chat-outbox.mjs';
import read from './chat-read.mjs';
import { go } from '../social/go.mjs';

export default async function (X) {
  await css(import.meta.url, './chat.css');
  // 傳圖片、影片時順便做一張小圖（24 KB 以內），查找與收藏的九宮格就不用把原圖都拿回來
  X.ext.thumb = (src) => new Promise((ok) => {
    const url = typeof src === 'string' ? src : URL.createObjectURL(src), film = typeof src !== 'string' && /^video\//.test(src.type), el = document.createElement(film ? 'video' : 'img');
    const end = (v) => { clearTimeout(t); if (typeof src !== 'string') URL.revokeObjectURL(url); ok(v); }, t = setTimeout(() => end(''), 4000);
    const draw = () => { try { const w = el.videoWidth || el.naturalWidth, hh = el.videoHeight || el.naturalHeight, c = document.createElement('canvas'); let out = ''; for (const side of [300, 220, 150]) { const k = Math.min(1, side / Math.min(w, hh), 900 / Math.max(w, hh)); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k)); c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); for (const q of [.72, .5]) { out = c.toDataURL('image/jpeg', q); if (out.length <= 24000) return end(out); } } end(''); } catch { end(''); } };
    el.onerror = () => end(''); if (film) { el.muted = true; el.playsInline = true; el.preload = 'auto'; el.onloadeddata = () => { el.currentTime = Math.min(.5, (el.duration || 1) / 3); }; el.onseeked = draw; } else el.onload = draw;
    el.src = url;
  });
  let lay = null;
  X.sheets = () => {
    if (X.over.stage) return X.over.stage;
    if (!lay) { const box = h('div.lkc-lay'); X.root.append(box); lay = new Stage(box, { embedded: true }); }
    return lay;
  };
  X.onBack((look) => { if (X.over.stage || !lay?.layers.length) return null; if (!look) lay.back(); return true; });
  X.on('close', () => lay?.reset());
  for (const part of [mine, menu, forward, later, threads, outbox, read]) try { part(X); } catch (e) { console.warn('[link] 聊天進階', e); }

  // 從收藏、查找、推播帶著訊息編號進來：直接到那一則
  const want = (w) => {
    if (w.thread) return X.openThread({ id: w.thread, at: w.msg }); if (!w.msg) return;
    const call = w.call && X.findMsg(X.S.chat, w.msg)?.meta?.activity; if (call) X.calls.view(call).catch(X.fail); else X.locate(w.msg).catch(X.fail);
  };
  X.on('open', (C) => { const w = C.want; C.want = null; if (w) want(w); }); X.on('want', want);

  // 查找、收藏、書籤是共用的畫面（os/social）；在聊天室裡點了結果就關掉那一層，直接跳到那一則
  const jump = (x) => { if (x.room && x.room !== X.S.chat?.id) { X.over.close(true); X.openRoom(x.room); X.S.chat.want = { msg: x.id, thread: x.thread }; return; } X.over.close(true); if (x.thread) { X.openThread({ id: x.thread, at: x.id }); } else X.locate(x.id).catch(X.fail); };
  const page = (key, all) => () => { const C = X.S.chat; if (C?.info) X.over.open((stage) => go(stage, key, { room: all ? undefined : C.id, title: X.chatTitle(), people: C.info.members.map((m) => ({ ...m, name: m.me ? '我' : X.memName(m.id) })), jump, old: () => { X.over.close(true); X.go({ v: 'search' }); } })); };
  X.act('search', page('search')); X.act('bookmarks', page('bookmarks')); X.act('favorites', page('favorites', true)); X.act('threads', () => X.openThreads()); X.act('saved', page('favorites', true));
}
