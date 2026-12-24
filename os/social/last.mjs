// 最近的聊天在這台裝置留一份：打開就先看得到，沒有網路也看得到；連上之後一律以伺服器為準。
// 放在 warmth-social 的 kv（跟聊天室小程式的快取同一個小資料庫，見 media.mjs），鍵都帶帳號，不進雲端存檔。
// 只留最近打開的 30 個聊天室、各 40 則（圖片很多時少留幾則）。
// 不該再看到的就刪：退群、被移出、刪除好友、對方註銷、清空過（在別台清空也算）的，列表一更新就刪掉那一份；
// 聊天室不在列表上了，小程式的內容、成員名單、拿過的照片也一起刪（sweep）；
// 登出之後整份刪掉（left.mjs）。
import { uid } from './net.mjs';
import { vault } from './media.mjs';

const ROOMS = 30, LINES = 40, SIZE = 1500000;
const key = (name, u = uid()) => 'last:' + u + ':' + name;
const read = async (name) => { const u = uid(), x = u && await vault.get('kv', key(name, u)); return x && uid() === u ? x : null; };
const had = {};   // 上次寫進去的那一份：沒有變就不重寫
const write = async (name, v) => { const u = uid(), slot = name.split(':')[0], text = JSON.stringify(v); if (!u || had[slot] === key(name, u) + text) return; await vault.set('kv', key(name, u), JSON.parse(text)); had[slot] = key(name, u) + text; };
const cutOff = async (id) => { had.room = ''; await vault.del('kv', key('room:' + id)); };
// 小程式留的那幾份（mini/store、mini/host）：列表上已經沒有那個聊天室的就刪。照片分不出是哪個聊天室的，有刪到就整批重來，之後要看再拿
let seen = '';
async function sweep(on) {
  const u = uid(), ids = u + '|' + [...on.keys()].sort().join(); if (!u || ids === seen) return; seen = ids; let n = 0;
  for (const start of ['mini:' + u + ':', 'room:' + u + ':']) for (const k of await vault.keys('kv', start)) {
    const id = k.slice(start.length).split(':')[0]; if (on.has(id)) continue;
    const top = start[0] === 'r' && (await vault.get('kv', k))?.parent; if (top && on.has(top)) continue;   // 頻道：看它的群還在不在
    await vault.del('kv', k); n++;
  }
  if (n) { await vault.wipe('blob'); for (const k of await vault.keys('kv', 'th:')) await vault.del('kv', k); }
}
let line = Promise.resolve(); const turn = (fn) => (line = line.then(fn, fn));   // 一次只改一個
const order = async () => (await read('order'))?.ids || [];   // 留著哪些：[聊天室, 它的群（頻道才跟自己不同）, 清空到第幾則]，最近的在前

export const last = {
  /** 聊天列表（伺服器 rooms 回的那一份） */
  rooms: async () => (await read('rooms'))?.list || null,
  keepRooms: (list) => turn(async () => {
    await write('rooms', { list: list.slice(0, 200) });
    const on = new Map(list.map((r) => [r.id, r])), was = await order(), ids = [];
    for (const x of was) { const [id, root, cut] = x, r = on.get(root); if (r && (id !== root || (r.last && !(r.cut > cut)))) ids.push(x); else await cutOff(id); }
    if (ids.length < was.length) await write('order', { ids });
    await sweep(on);
  }),
  /** 一個聊天室 → { info, msgs, seen, delivered, behind } 或 null。behind＝列表上已經有更新的一則，這一份還沒有 */
  room: async (id) => {
    const x = await read('room:' + id); if (!x) return null;
    const l = (await last.rooms())?.find((r) => r.id === id)?.last; return { ...x, behind: !!l && !l.chan && l.id > (x.msgs.at(-1)?.id || 0) };
  },
  keepRoom: (id, { info, msgs, seen, delivered, cleared: cut = 0 }) => turn(async () => {
    const some = []; let size = 0;
    for (const m of msgs.slice(-LINES).reverse()) { size += JSON.stringify(m).length; if (size > SIZE) break; some.unshift(m); }
    await write('room:' + id, { info, msgs: some, seen, delivered });
    const ids = [[id, info.parent || id, cut], ...(await order()).filter((x) => x[0] !== id)];
    for (const x of ids.splice(ROOMS)) await cutOff(x[0]);
    await write('order', { ids });
  }),
  drop: (id) => turn(() => cutOff(id)),
  /** 封鎖了一個人：留著的群聊裡，他說過的話拿掉 */
  hush: (who) => turn(async () => { for (const [id] of await order()) { const x = await read('room:' + id), msgs = x?.msgs.filter((m) => m.sender !== who || m.kind === 'system'); if (msgs && msgs.length < x.msgs.length) await write('room:' + id, { ...x, msgs }); } })
};
