// 從聊天的一則訊息剪下來。給訊息的長按選單用：先打開收藏夾，再把「剪一則」那張表填好，誰說的、哪一則都記著。
//
//   if (canKeep(m)) push('剪下來', () => X.mini('clips', null, (app) => keep(app, m)));   // m：聊天的一則 { id, kind, body, sender, meta }
import { imageOf } from '../album/chat.mjs';
import { addSheet, frozen } from './add.mjs';
import { sniff } from './read.mjs';

const isText = (m) => ['text', 'bot'].includes(m.kind) && !!m.body?.trim(), isImage = (m) => m.kind === 'image' || (m.kind === 'asset' && /^image\//.test(m.meta?.mime || ''));
export const canKeep = (m) => isText(m) || isImage(m);
/** app：X.mini 打開收藏夾之後給的那個。剪好了回傳新的那一則的編號，沒有剪就是 null */
export async function keep(app, m) {
  if (frozen(app)) return void app.toast('你們已經不是好友，收藏夾只能看'); let seed, file = null;
  if (isText(m)) { const x = sniff(m.body); seed = { ...x, by: x.by || (x.t === 'quote' ? app.room.nameOf(m.sender) : ''), msg: m.id }; }
  else if (isImage(m)) { try { const x = await imageOf(app.host.at, m); URL.revokeObjectURL(x.url); file = new File([x.file], 'chat.jpg', { type: x.file.type }); seed = { t: 'photo', msg: m.id }; } catch (e) { app.stage.fail(e); return null; } }
  else return null;
  let id = null; await addSheet(app, { seed, file, onDone: (n) => { id = n; } }).done; return id;
}
