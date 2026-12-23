// 好友中心 os/Social.html：#路徑 → 畫面。每個畫面是一個 open(stage, 參數) 函式，別的頁也能直接拿去用
// （例如聊天室：X.over.open((stage) => import('../social/person.mjs').then((m) => m.openPerson(stage, { id })))）。
//
//   #（空的）通訊錄   #add 添加好友（#add=邀請碼）   #u=<編號> 名片   #requests 新的朋友   #strangers 陌生訊息
//   #scan #meet #invite #phones #members   #tags #folders #groups #blocked
//   #privacy 隱私   #ai AI 權限中心   #safety 登入裝置與兩步驟驗證   #export 匯出   #close 註銷帳號
import { Stage, empty } from './kit.mjs';
import { enter } from './net.mjs';

export const ROUTES = {
  '': ['通訊錄', () => import('./contacts.mjs').then((m) => m.openContacts)],
  add: ['添加好友', () => import('./add.mjs').then((m) => m.openAdd)],
  u: ['名片', () => import('./person.mjs').then((m) => (stage, id) => m.openPerson(stage, { id }))],
  requests: ['新的朋友', () => import('./requests.mjs').then((m) => m.openRequests)],
  strangers: ['陌生訊息', () => import('./requests.mjs').then((m) => m.openStrangers)],
  scan: ['掃一掃', () => import('./scan.mjs').then((m) => m.openScan)],
  meet: ['面對面添加', () => import('./meet.mjs').then((m) => m.openMeet)],
  invite: ['邀請連結', () => import('./invite.mjs').then((m) => m.openInvites)],
  phones: ['手機聯絡人', () => import('./phones.mjs').then((m) => m.openPhones)],
  members: ['群聊好友', () => import('./members.mjs').then((m) => m.openMembers)],
  tags: ['好友標籤', () => import('./tags.mjs').then((m) => m.openTags)],
  folders: ['好友分組', () => import('./tags.mjs').then((m) => m.openFolders)],
  groups: ['群聊', () => import('./groups.mjs').then((m) => m.openGroups)],
  blocked: ['黑名單', () => import('./privacy.mjs').then((m) => m.openBlocked)],
  privacy: ['隱私', () => import('./privacy.mjs').then((m) => m.openPrivacy)],
  ai: ['AI 權限中心', () => import('./aiaccess.mjs').then((m) => m.openAccess)],
  safety: ['帳號安全', () => import('./safety.mjs').then((m) => m.openSafety)],
  export: ['匯出資料', () => import('./export.mjs').then((m) => m.openExport)],
  close: ['註銷帳號', () => import('./closing.mjs').then((m) => m.openClosing)]
};
/** 開一個畫面；檔案還沒有（舊版快取）就說清楚，不留白 */
export async function open(stage, hash) {
  const [key, value] = String(hash || '').replace(/^#/, '').split('='), route = ROUTES[key] || ROUTES[''];
  try { const fn = await route[1](); if (typeof fn !== 'function') throw new Error('沒有這個畫面'); return fn(stage, value ? decodeURIComponent(value) : undefined); } catch (e) {
    console.warn('[social]', key, e);
    return stage.push((v) => { v.title(route[0]); v.draw(() => empty({ icon: 'refresh', title: '這一頁還沒載入', text: '重新整理一次再試。', action: { label: '重新整理', onclick: () => location.reload() } })); });
  }
}
const root = document.getElementById('stage');
if (root && document.getElementById('social')) {
  const stage = new Stage(root, { exit: () => window.WOS.back() });
  enter(stage, (ROUTES[location.hash.slice(1).split('=')[0]] || ROUTES[''])[0], () => open(stage, location.hash));
  addEventListener('hashchange', () => { stage.reset(); open(stage, location.hash); });   // 已經開著又從別的地方點進來
}
