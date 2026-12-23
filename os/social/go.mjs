// 所有「從別的地方也打得開」的畫面都登記在這裡。聊天室、朋友圈、名片、通知要開別組的畫面，一律：
//
//   import { go } from '../social/go.mjs';
//   go(stage, 'person', { id });        // 在現在這個舞台上往裡面走一頁，返回就回來
//
// 每個畫面是一個 open(stage, 參數) 函式：不管在好友中心、聊天室疊的那一層、個人主頁還是朋友圈，都是同一支。
// 要加新的畫面：寫好檔案，在這裡加一行。還沒做好或舊版快取載不到，會跳一句話，不會白畫面。
const S = {
  // ---- 好友（os/social）----
  contacts: () => import('./contacts.mjs').then((m) => m.openContacts),        // 通訊錄
  stars: () => import('./contacts.mjs').then((m) => m.openStars),              // 星標朋友
  buddies: () => import('./contacts.mjs').then((m) => m.openBuddies),          // 遊戲搭子
  hidden: () => import('./contacts.mjs').then((m) => m.openHidden),            // 隱藏的聊天
  remark: () => import('./contacts.mjs').then((m) => m.openRemarkOf),          // { id }：直接設備註與標籤
  newgroup: () => import('./contacts.mjs').then((m) => m.startGroup),          // 發起群聊
  code: () => import('./add.mjs').then((m) => m.myCode),                       // 我的二維碼
  me: () => import('./add.mjs').then((m) => m.openMe),                         // 我的資料：頭像、暱稱、虹信號、個性簽名
  add: () => import('./add.mjs').then((m) => m.openAdd),                        // 新增好友（參數：邀請碼字串或不給）
  person: () => import('./person.mjs').then((m) => m.openPerson),               // { person | id | by, key }：名片；是好友就會帶到 friend
  friend: () => import('./friend.mjs').then((m) => m.openFriend),               // { id }：好友資料與設定、關係卡、時間軸
  line: () => import('./days.mjs').then((m) => m.openLine),                     // { id, open }：認識時間軸
  days: () => import('./days.mjs').then((m) => m.openDays),                     // { id }：和這位好友的紀念日
  entry: () => import('./days.mjs').then((m) => m.openEntry),                   // { id, kind: 'day' | 'event' }：記一筆、新增紀念日
  rings: () => import('./ringpage.mjs').then((m) => m.openRings),               // { id }：專屬鈴聲；不給 id＝全部人的預設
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
  gifts: () => import('../link/gifts.mjs').then((m) => m.openGifts),            // { user }：收到的禮物；不給 user 是我的
  favorites: () => import('./favorites.mjs').then((m) => m.openFavorites),      // 我的收藏
  bookmarks: () => import('./bookmarks.mjs').then((m) => m.openBookmarks),      // { room }：書籤目錄
  group: () => import('./group.mjs').then((m) => m.openGroup),                  // { room }：群組設定、頻道、身分組、審核
  joingroup: () => import('./group-join.mjs').then((m) => m.openJoin),           // { code }：從群連結、群二維碼進來的入群申請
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
  studio: () => import('../profile/studio.mjs').then((m) => m.openStudio),      // { id }：名片工坊的自由排版；{ card, onsave } 從編輯名片進來
  kept: () => import('../profile/kept.mjs').then((m) => m.openKept),            // 收藏的名片
  keptone: () => import('../profile/kept.mjs').then((m) => m.openKeptOne),      // { id }：名片夾裡的一張
  cardswaps: () => import('../profile/kept.mjs').then((m) => m.openSwaps),      // 交換名片：等我回的、已遞出的
  cardpast: () => import('../profile/history.mjs').then((m) => m.openPast),     // { id }：一張名片的版本紀錄
  cardnow: () => import('../profile/now.mjs').then((m) => m.openNow),           // 最近在看、在玩、在聽
  hundred: () => import('../profile/hundred.mjs').then((m) => m.openHundred),   // 100 問
  asks: () => import('../profile/asks.mjs').then((m) => m.openAsks),            // { id, msg } 一份問卷；不給就是我的問卷；{ create }
  outfit: () => import('../profile/outfit.mjs').then((m) => m.openOutfit),      // { tab }：頭像框、氣泡、背景、進場特效、像素形象、表情包
  workshop: () => import('../profile/workshop.mjs').then((m) => m.openWorkshop),
  theme: () => import('../profile/workshop.mjs').then((m) => m.openTheme),      // { id }
  // ---- 朋友圈（os/moments）----
  moment: () => import('../moments/post.mjs').then((m) => m.openMoment),        // { id }：看一則真人動態
  compose: () => import('../moments/compose.mjs').then((m) => m.openCompose),   // { type, … }：發動態（遊戲成績、OC、進度會帶內容進來）
  wall: () => import('../moments/wall.mjs').then((m) => m.openWall),            // { user }：一個人的動態；{ kept:true } 我的收藏
  joint: () => import('../moments/joint.mjs').then((m) => m.openJoint),         // { id }：一份共同動態；不給就是發起新的；{ list:true } 全部
  anon: () => import('../moments/anon.mjs').then((m) => m.openAnon),            // { user }：匿名箱
  review: () => import('../moments/review.mjs').then((m) => m.openReview),      // 年度回顧
  // ---- 次元小窩（os/den）----
  nest: () => import('../den/nest.mjs').then((m) => m.openNest),                // 我的小窩；{ user }：他讓我看的小窩
  oc: () => import('../den/oc.mjs').then((m) => m.openOc),                      // OC 圖鑑；{ user }
  library: () => import('../den/library.mjs').then((m) => m.openLibrary),       // 我的坑單；{ user }：他讓我看的坑單
  list: () => import('../den/list.mjs').then((m) => m.openList),                // { id | code }：一份坑單（自己的或別人公開的）
  recognise: () => import('../den/recognise.mjs').then((m) => m.openRecognise), // { text | images | file }：辨識成坑單，一定要本人確認
  archive: () => import('../den/archive.mjs').then((m) => m.openArchive),       // 個人興趣檔案
  oshi: () => import('../den/oshi.mjs').then((m) => m.openOshi),                // 推角圖鑑
  goods: () => import('../den/goods.mjs').then((m) => m.openGoods),             // 周邊、記帳
  vault: () => import('../den/vault.mjs').then((m) => m.openVault),             // 虛擬收藏：痛包、書櫃、票根、郵票…
  match: () => import('../den/match.mjs').then((m) => m.openMatch),             // 同好匹配
  arcade: () => import('../den/arcade.mjs').then((m) => m.openArcade)           // 二次元小遊戲
};
/** 開一個畫面；回傳它回傳的東西（通常是那一頁的 View）。打不開回 null */
export async function go(stage, key, params) {
  if (!S[key]) { console.warn('[social] 沒有登記這個畫面：' + key); return null; }
  try { const fn = await S[key](); if (typeof fn !== 'function') throw new Error('沒有 ' + key); return await fn(stage, params); } catch (e) { console.warn('[social] 打不開 ' + key, e); stage.toast('這一頁還沒載入，重新整理一次再試。'); return null; }
}
export const has = (key) => !!S[key];
