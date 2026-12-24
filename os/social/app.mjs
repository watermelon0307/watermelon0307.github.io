// 好友中心 os/Social.html：#路徑 → 畫面。每個畫面是一個 open(stage, 參數) 函式，別的頁也能直接拿去用
// （例如聊天室：X.over.open((stage) => import('../social/person.mjs').then((m) => m.openPerson(stage, { id })))）。
//
//   #（空的）通訊錄   #me 我   #profile 我的資料   #add 新增好友（#add=邀請碼）   #u=<編號> 名片   #friend=<編號> 好友資料   #requests 新的朋友   #strangers 陌生訊息
//   #scan #meet #invite #phones #members=<群組>   #tags #folders #groups #blocked #mood
//   #search=<聊天室> #favorites #bookmarks=<聊天室> #schedule=<聊天室> #group=<群組> #join=<邀請碼>
//   #privacy 隱私   #ai AI 權限中心   #notify 通知   #safety 登入裝置與兩步驟驗證   #export 匯出   #close 註銷帳號
//   #anon 我的匿名箱   #anon=<連結代碼或編號> 投給別人   #anon=sent 我投出去的   #review=<年> 年度回顧
import { Stage } from './kit.mjs';
import { enter } from './net.mjs';
import { go } from './go.mjs';

const same = () => undefined, room = (v) => (v ? { room: v } : {});
/** 路徑 → [標題, go.mjs 裡的名字, 路徑後面的字變成參數] */
export const ROUTES = {
  '': ['通訊錄', 'contacts', same], add: ['新增好友', 'add', (v) => v], u: ['名片', 'person', (v) => ({ id: v })], friend: ['好友', 'friend', (v) => ({ id: v })],
  me: ['我', 'me', same], profile: ['我的資料', 'profile', same],
  requests: ['新的朋友', 'requests', same], strangers: ['陌生訊息', 'strangers', same], scan: ['掃一掃', 'scan', same], meet: ['面對面添加', 'meet', same], invite: ['邀請連結', 'invites', same],
  phones: ['手機聯絡人', 'phones', same], members: ['群聊好友', 'members', room], tags: ['好友標籤', 'tags', same], folders: ['好友分組', 'folders', same], groups: ['群聊', 'groups', same],
  mood: ['我的狀態', 'mood', same], search: ['查找聊天記錄', 'search', room], favorites: ['收藏', 'favorites', same], bookmarks: ['書籤', 'bookmarks', room], group: ['群組', 'group', room], join: ['加入群聊', 'join', (v) => ({ code: v })], schedule: ['提醒與定時', 'schedule', room],
  blocked: ['黑名單', 'blocked', same], privacy: ['隱私', 'privacy', same], ai: ['AI 權限中心', 'ai', same], notify: ['通知', 'notify', same], safety: ['帳號安全', 'safety', same],
  export: ['匯出資料', 'export', same], close: ['註銷帳號', 'close', same],
  card: ['自我介紹卡', 'card', (v) => (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(v || '') ? { id: v } : { code: v })],   // 名片的分享連結：index.html?yw_open=/link/social/card=<代碼>
  list: ['坑單', 'list', (v) => (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(v || '') ? { id: v } : { code: v })],   // 坑單清單的分享連結：index.html?yw_open=/link/social/list=<代碼>
  anon: ['匿名箱', 'anon', (v) => (v === 'sent' ? { to: v } : /^[0-9a-f]{8}-/.test(v || '') ? { user: v } : v ? { code: v } : {})], review: ['年度回顧', 'review', (v) => (v ? { year: +v } : {})],
  home: ['個人主頁', 'home', (v) => ({ user: v })], guestbook: ['留言板', 'guestbook', (v) => ({ user: v })],   // 主頁的分享連結、留言的通知點進來
  gifts: ['禮物櫃', 'gifts', (v) => (v === 'sent' ? { sent: true } : { user: v })],   // 約好時間的禮物沒送到，通知點進來看送出的
  oshi: ['推角圖鑑', 'oshi', (v) => ({ id: v })], goods: ['周邊收藏', 'goods', (v) => (v === 'due' ? { tab: 'book' } : { id: v })]   // 生日、尾款的通知點進來
};
const parse = (hash) => { const [k, v] = String(hash || '').replace(/^#/, '').split('='), r = ROUTES[k] || ROUTES['']; return { title: r[0], key: r[1], params: r[2](v ? decodeURIComponent(v) : undefined) }; };
/** 開一個畫面；檔案還沒有（舊版快取）就說清楚，不留白 */
export const open = (stage, hash) => { const r = parse(hash); return go(stage, r.key, r.params); };
const root = document.getElementById('stage');
if (root && document.getElementById('social')) {
  const stage = new Stage(root, { exit: () => window.WOS.back() }); let ready = false, base = '';
  const start = () => enter(stage, parse(location.hash).title, () => { ready = true; base = parse(location.hash).key; return open(stage, location.hash); }); start();
  // 已經開著又從別的地方點進來；還沒連上就重新確認一次。通訊錄留在底下，按返回回得去；其他單獨開的頁面換成新的那一頁，不疊舊的
  addEventListener('hashchange', async () => {
    stage.reset(); if (!ready) { start(); return; } const key = parse(location.hash).key, main = ROUTES[''][1]; if (base === main && key === main) { for (const f of stage.top?.shows || []) f(); return; }   // 回到通訊錄：順便看有沒有新的
    const old = stage.top; await open(stage, location.hash); if (base !== main) { base = key; if (old && stage.top !== old) stage.pop(old); }
  });
}
