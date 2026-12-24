// 小程式的獨立頁：os/Mini.html#room=<聊天室>&app=<小程式>&item=<哪一個>。
// 從主畫面、行事曆、通知點進來用這一頁；在聊天室裡打開是疊在聊天上面（os/link/mini.mjs）。
import { Stage, empty } from '../social/kit.mjs';
import { enter } from '../social/net.mjs';
import { vault } from '../social/media.mjs';
import { MiniHost, MiniRoom } from './host.mjs';

const stage = new Stage(document.getElementById('stage'), { exit: () => window.WOS.back() }), UUID = /^[0-9a-f-]{36}$/i;
let host = null;
function open() {
  const q = new URLSearchParams(location.hash.slice(1)), room = q.get('room'), app = q.get('app'), item = q.get('item');
  if (!UUID.test(room || '')) { stage.push((v) => { v.title('小程式'); v.draw(() => empty({ icon: 'messages', title: '從聊天室打開', text: '小程式屬於某一個聊天室。到聊天裡點「＋」，再點「小程式」。', action: { label: '回聊天', onclick: () => window.WOS.go('Main') } })); }); return; }
  host = new MiniHost({ stage, room });
  if (app) host.open(app, UUID.test(item || '') ? item : null); else host.drawer();
}
let ready = false;
// 已經開著的時候，再從別的地方點進來只會換掉 # 後面
window.addEventListener('hashchange', () => { if (!ready) return; host?.destroy(); host = null; stage.reset(); const old = stage.top; open(); if (old && stage.top !== old) stage.pop(old); });   // 上一個小程式已經關掉，不留在底下：不然按返回會回到一頁不會動的舊畫面
// 沒網路：這台裝置看過這個聊天室，就先打開上次存的
enter(stage, '小程式', () => { ready = true; open(); }, { away: async () => !!(await vault.get('kv', MiniRoom.key(new URLSearchParams(location.hash.slice(1)).get('room')))) });
