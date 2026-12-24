// 真人聊天室（os/Link.html、os/link.js）的擴充。新功能一個檔案，在下面的清單加一行，不要往 link.js 塞。
//
//   export default function (X) {
//     X.act('poll-new', (按鈕) => …);                     // <button data-a="poll-new"> 被點
//     X.card('card:person', (m, C) => 節點);              // kind 'card' 看 meta.card.t；kind 'activity' 看 meta.type（鍵不加 card:）
//     X.menu(({ C, m, push }) => push('書籤', () => …));  // 長按一則訊息
//     X.info((info, C) => ({ at: 'main', node }));        // 聊天資訊；at：head（最上面）main（成員下面）tail（清空、退出的上面）。node 是 div.lk-list 時，同一處的會收成一張卡
//     X.head((C, info) => 節點 或 null);                  // 頂列下面的一條
//     X.before((C, out) => { out.text = …; out.o.via = (p) => X.L.rpc(…); });  // 送出文字之前；回傳 false＝我接手了
//     X.salt((m, C) => 字串); X.look((節點, m, C) => …);  // 在訊息上加東西；每一列會重用，salt 變了那一則才會重做
//     X.format((m, C) => 節點陣列 或 null);               // 內文排版（Markdown、翻譯）
//     X.view('threads', (t) => …);  X.go({ v: 'threads', id });  // Link 自己的一整頁（畫在 X.main）
//     X.on('open', (C) => …);                             // open close info added(訊息們) changed(改過的那一則) composer input(C, 文字) panel(C, 名字) ready
//     X.wipe(C)                                           // 清空這個聊天室（只有自己這邊）
//     X.onBack((look) => …);                              // 返回鍵：我有東西可以收就收起來並回傳 true；look 是 true 時只回答「有沒有」，不要真的收（左緣右滑在問）
//     X.ext.panel / X.ext.member                          // ＋面板、點成員頭像：各只有一個主人（tools.mjs、person.mjs）
//   }
//
// C＝X.S.chat：{ id, info, msgs, pend, dom:{ list, inp, comp, panel, head, bg }, mem:{pid:成員}, seen, panel, reply }；沒有開聊天室時是 null。
//   await 之後一定要再檢查 X.S.chat === C（使用者可能已經離開）。
// 整頁的新畫面用 X.over.open((stage) => stage.push(…))：疊在聊天上面，返回鍵會一層一層退；元件用 os/social/kit.mjs。
// 別人傳來的字只能當文字放（el(…, { text })、h(…, 字串)），不准拼 HTML。
import over from './over.mjs';

const MODULES = [
  () => import('./tools.mjs'),      // ＋面板
  () => import('./mini.mjs'),       // 小程式：抽屜、卡片
  () => import('./play.mjs'),       // 一起玩：選單與邀請卡
  () => import('./stage.mjs'),      // 頂列一條：正在一起聽、放映、直播
  () => import('./flow.mjs'),       // 自動化：看得到有哪些規則
  () => import('./dates.mjs'),      // 說到的約定：加到共同日程
  () => import('./person.mjs'),     // 名片卡片、點頭像看名片
  () => import('./bond.mjs'),       // 關係卡、共同暱稱、一起留下；專屬鈴聲
  () => import('./profile.mjs'),    // 自我介紹卡、自介問卷的卡片
  () => import('./list.mjs'),       // 坑單卡片
  () => import('./arcade.mjs'),     // 小遊戲成績卡
  () => import('./moment.mjs'),     // 動態卡片
  () => import('./chat.mjs'),       // 引用轉發、書籤、提醒、翻譯、訊息串、定時、搜尋
  () => import('./rich.mjs'),       // Markdown、表格、公式、語音字幕、長截圖
  () => import('./group.mjs'),      // 頻道、角色、公告、審核、機器人
  () => import('./skin.mjs'),       // 氣泡、背景、進場特效
  () => import('./gifts.mjs'),      // 虛擬禮物
  () => import('./ai.mjs')          // AI 助手、摘要、翻譯官、權限
];
export async function install(X) {
  X.over = X.ext.over = over(X);
  for (const r of await Promise.allSettled(MODULES.map((m) => m()))) {
    if (r.status === 'rejected') { console.warn('[link] 擴充載入失敗', r.reason); continue; }
    try { await r.value.default?.(X); } catch (e) { console.warn('[link] 擴充安裝失敗', e); }
  }
}
