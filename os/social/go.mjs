// 所有「從別的地方也打得開」的畫面都登記在這裡。聊天室、朋友圈、名片、通知要開別組的畫面，一律：
//
//   import { go } from '../social/go.mjs';
//   go(stage, 'person', { id });        // 在現在這個舞台上往裡面走一頁，返回就回來
//
// 每個畫面是一個 open(stage, 參數) 函式：不管在好友中心、聊天室疊的那一層、個人主頁還是朋友圈，都是同一支。
// 要加新的畫面：寫好檔案，在這裡加一行。還沒做好或舊版快取載不到，會跳一句話，不會白畫面。
const S = {
  // ---- 好友（os/social）----
  me: () => import('./me.mjs').then((m) => m.openMe),                           // 我：資料、主頁、名片、裝扮、設定的總頁
  profile: () => import('./me.mjs').then((m) => m.openProfile),                 // 改頭像、暱稱、簽名、虹信號
  contacts: () => import('./contacts.mjs').then((m) => m.openContacts),        // 通訊錄
  add: () => import('./add.mjs').then((m) => m.openAdd),                        // 新增好友（參數：邀請碼字串或不給）
  person: () => import('./person.mjs').then((m) => m.openPerson),               // { person | id | by, key }：名片；是好友就會帶到 friend
  friend: () => import('./friend.mjs').then((m) => m.openFriend),               // { id }：好友資料與設定、關係卡、時間軸
  requests: () => import('./requests.mjs').then((m) => m.openRequests),
  strangers: () => import('./requests.mjs').then((m) => m.openStrangers),
  scan: () => import('./scan.mjs').then((m) => m.openScan),
  meet: () => import('./meet.mjs').then((m) => m.openMeet),
  invites: () => import('./invite.mjs').then((m) => m.openInvites),
  phones: () => import('./phones.mjs').then((m) => m.openPhones),
  members: () => import('./members.mjs').then((m) => m.openMembers),            // { room }：群聊成員
  tags: () => import('./tags.mjs').then((m) => m.openTags),
  folders: () => import('./tags.mjs').then((m) => m.openFolders),
  groups: () => import('./groups.mjs').then((m) => m.openGroups),
  mood: () => import('./mood.mjs').then((m) => m.openMood),                     // 我的狀態
  privacy: () => import('./privacy.mjs').then((m) => m.openPrivacy),
  blocked: () => import('./privacy.mjs').then((m) => m.openBlocked),
  report: () => import('./report.mjs').then((m) => m.openReport),               // { user, kind, ref, name }：檢舉（帳號、動態、名片、坑單…共用）
  // ---- 聊天（os/social，聊天組）----
  search: () => import('./search.mjs').then((m) => m.openSearch),               // { room }：查找聊天記錄；不給 room 就找全部
  favorites: () => import('./favorites.mjs').then((m) => m.openFavorites),      // 我的收藏
  bookmarks: () => import('./bookmarks.mjs').then((m) => m.openBookmarks),      // { room }：書籤目錄
  group: () => import('./group.mjs').then((m) => m.openGroup),                  // { room }：群組設定、頻道、身分組、審核
  join: () => import('./join.mjs').then((m) => m.openJoin),                     // { code }：用邀請連結加入群聊
  thread: () => import('./thread.mjs').then((m) => m.openThread),               // { room, id }：一則訊息底下的回覆串
  bundle: () => import('./bundle.mjs').then((m) => m.openBundle),               // { id }：合併轉發的聊天記錄
  schedule: () => import('./schedule.mjs').then((m) => m.openSchedule),         // { room }：定時訊息與提醒
  ticket: () => import('../mini/cinema/ticket.mjs').then((m) => m.openTicket),  // { id, room }：聊天裡的電影票，打開一起看的那一場
  // ---- 帳號與安全（os/social）----
  ai: () => import('./aiaccess.mjs').then((m) => m.openAccess),
  notify: () => import('./notify.mjs').then((m) => m.openNotify),
  safety: () => import('./safety.mjs').then((m) => m.openSafety),
  export: () => import('./export.mjs').then((m) => m.openExport),
  close: () => import('./closing.mjs').then((m) => m.openClosing),
  // ---- 自我介紹卡、主頁、裝扮（os/profile）----
  home: () => import('../profile/home.mjs').then((m) => m.openHome),            // { user }：個人主頁（不給就是我的）
  homeedit: () => import('../profile/homeedit.mjs').then((m) => m.openHomeEdit),
  card: () => import('../profile/card.mjs').then((m) => m.openCard),            // { id | code | user }：看一張自我介紹卡
  cards: () => import('../profile/cards.mjs').then((m) => m.openCards),         // 我的名片們
  cardedit: () => import('../profile/cardedit.mjs').then((m) => m.openCardEdit),// { id }
  kept: () => import('../profile/kept.mjs').then((m) => m.openKept),            // 收藏的名片
  outfit: () => import('../profile/outfit.mjs').then((m) => m.openOutfit),      // { tab }：頭像框、氣泡、背景、進場特效、像素形象、表情包
  workshop: () => import('../profile/workshop.mjs').then((m) => m.openWorkshop),// { id }：主題工坊；id＝看一套主題
  guestbook: () => import('../profile/guestbook.mjs').then((m) => m.openGuestbook),  // { user }：留言板
  visitors: () => import('../profile/visitors.mjs').then((m) => m.openVisitors),    // 最近來訪
  gifts: () => import('../profile/gifts.mjs').then((m) => m.openGifts),         // { user }：禮物櫃
  // ---- 朋友圈（os/moments）----
  feed: () => import('../moments/feed.mjs').then((m) => m.openFeed),            // { user }：好友動態；user＝只看一個人的
  moment: () => import('../moments/post.mjs').then((m) => m.openMoment),        // { id }：看一則真人動態
  compose: () => import('../moments/compose.mjs').then((m) => m.openCompose),   // { type, … }：發動態（遊戲成績、OC、進度會帶內容進來）
  anon: () => import('../moments/anon.mjs').then((m) => m.openAnon),            // { user }：匿名箱
  review: () => import('../moments/review.mjs').then((m) => m.openReview),      // 年度回顧
  // ---- 次元小窩（os/den）----
  den: () => import('../den/den.mjs').then((m) => m.openDen),                   // 次元小窩的首頁：在看的、推角、周邊、收藏
  library: () => import('../den/library.mjs').then((m) => m.openLibrary),       // 我的坑單
  list: () => import('../den/list.mjs').then((m) => m.openList),                // { id | code }：一份坑單（自己的或別人公開的）
  work: () => import('../den/work.mjs').then((m) => m.openWork),                // { id }：一部作品和我的進度
  recognise: () => import('../den/recognise.mjs').then((m) => m.openRecognise), // { text | images | file }：辨識成坑單，一定要本人確認
  archive: () => import('../den/archive.mjs').then((m) => m.openArchive),       // 個人興趣檔案
  oshi: () => import('../den/oshi.mjs').then((m) => m.openOshi),                // { id, user }：推角圖鑑；id＝直接看一位
  goods: () => import('../den/goods.mjs').then((m) => m.openGoods),             // { id, user }：周邊、記帳；id＝直接看一件
  vault: () => import('../den/vault.mjs').then((m) => m.openVault),             // 虛擬收藏：痛包、書櫃、票根、郵票…
  match: () => import('../den/match.mjs').then((m) => m.openMatch),             // 同好匹配
  arcade: () => import('../den/arcade.mjs').then((m) => m.openArcade)           // { game }：二次元小遊戲
};
/** 開一個畫面；回傳它回傳的東西（通常是那一頁的 View）。打不開回 null */
export async function go(stage, key, params) {
  if (!S[key]) { console.warn('[social] 沒有登記這個畫面：' + key); return null; }
  try { const fn = await S[key](); if (typeof fn !== 'function') throw new Error('沒有 ' + key); return await fn(stage, params); } catch (e) { console.warn('[social] 打不開 ' + key, e); stage.toast('這一頁還沒載入，重新整理一次再試。'); return null; }
}
export const has = (key) => !!S[key];
