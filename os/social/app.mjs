// 好友中心 os/Social.html：#路徑 → 畫面。每個畫面是一個 open(stage, 參數) 函式，別的頁也能直接拿去用
// （例如聊天室：X.over.open((stage) => import('../social/person.mjs').then((m) => m.openPerson(stage, { id })))）。
//
//   #（空的）通訊錄   #add 新增好友（#add=邀請碼）   #u=<編號> 名片   #friend=<編號> 好友資料   #requests 新的朋友   #strangers 陌生訊息
//   #stars 星標朋友   #buddies 遊戲搭子   #hidden 隱藏的聊天   #remark=<編號> 備註與標籤   #newgroup 發起群聊   #code 我的二維碼
//   #scan #meet #invite #phones #members=<群組>   #tags #folders #groups #blocked #mood
//   #gifts 收到的禮物（=<編號> 看好友的）  #search=<聊天室>（後面加 /關鍵字 就直接找） #favorites #bookmarks=<聊天室> #group=<群組> #joingroup=<群連結代碼>
//   #privacy 隱私   #ai AI 權限中心   #notify 通知   #safety 登入裝置與兩步驟驗證   #export 匯出   #close 註銷帳號
import { Stage } from './kit.mjs';
import { enter } from './net.mjs';
import { go } from './go.mjs';

const same = () => undefined, room = (v) => (v ? { room: v } : {});
/** 路徑 → [標題, go.mjs 裡的名字, 路徑後面的字變成參數] */
export const ROUTES = {
  '': ['通訊錄', 'contacts', same], add: ['新增好友', 'add', (v) => v], u: ['名片', 'person', (v) => ({ id: v })], friend: ['好友', 'friend', (v) => ({ id: v })],
  requests: ['新的朋友', 'requests', same], strangers: ['陌生訊息', 'strangers', same], scan: ['掃一掃', 'scan', same], meet: ['面對面添加', 'meet', same], invite: ['邀請連結', 'invites', same],
  phones: ['手機聯絡人', 'phones', same], members: ['群聊好友', 'members', room], tags: ['好友標籤', 'tags', same], folders: ['好友分組', 'folders', same], groups: ['群聊', 'groups', same],
  stars: ['星標朋友', 'stars', same], buddies: ['遊戲搭子', 'buddies', same], hidden: ['隱藏的聊天', 'hidden', same], remark: ['備註與標籤', 'remark', (v) => ({ id: v })], newgroup: ['發起群聊', 'newgroup', same], code: ['我的二維碼', 'code', same], me: ['我的資料', 'me', same],
  mood: ['我的狀態', 'mood', same], search: ['查找聊天記錄', 'search', (v) => { const i = (v || '').indexOf('/'); return i < 0 ? room(v) : { room: v.slice(0, i), q: v.slice(i + 1) }; }], favorites: ['我的收藏', 'favorites', same], bookmarks: ['書籤', 'bookmarks', room], group: ['群組', 'group', room], joingroup: ['加入群聊', 'joingroup', (v) => ({ code: v })],
  blocked: ['黑名單', 'blocked', same], privacy: ['隱私', 'privacy', same], ai: ['AI 權限中心', 'ai', same], notify: ['通知', 'notify', same], safety: ['帳號安全', 'safety', same],
  gifts: ['收到的禮物', 'gifts', (v) => (v ? { user: v } : {})],
  asks: ['自介問卷', 'asks', (v) => (v ? { id: v } : {})],
  joint: ['共同動態', 'joint', (v) => (v ? { id: v } : { list: true })], anon: ['匿名箱', 'anon', (v) => (v === 'sent' ? { tab: 'sent' } : v ? { code: v } : {})], review: ['年度回顧', 'review', same],
  export: ['匯出資料', 'export', same], close: ['註銷帳號', 'close', same]
};
const parse = (hash) => { const [k, v] = String(hash || '').replace(/^#/, '').split('='), r = ROUTES[k] || ROUTES['']; return { title: r[0], key: r[1], params: r[2](v ? decodeURIComponent(v) : undefined) }; };
/** 開一個畫面；檔案還沒有（舊版快取）就說清楚，不留白 */
export const open = (stage, hash) => { const r = parse(hash); return go(stage, r.key, r.params); };
const root = document.getElementById('stage');
if (root && document.getElementById('social')) {
  const stage = new Stage(root, { exit: () => window.WOS.back() });
  // 帳號安全、通知、匯出、註銷是帳號自己的事：好友功能被停用、還沒開通時也要打得開
  const own = ['safety', 'notify', 'export', 'close'].includes(parse(location.hash).key) && window.WarmthLink?.session();
  if (own) open(stage, location.hash); else enter(stage, parse(location.hash).title, () => open(stage, location.hash));
  try { window.top.document.dispatchEvent(new Event('warmth:friends')); } catch { /* 單獨開這一頁 */ }   // 正在加人：外殼開始盯著，對方一申請就跳出來
  let at = 0;   // 網址說的那一頁在第幾層
  addEventListener('hashchange', () => { stage.reset(); at = stage.views.length; open(stage, location.hash); });   // 已經開著又從別的地方點進來
  addEventListener('wos:again', () => { if (!stage.again(at)) open(stage, location.hash); });
}
