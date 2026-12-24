// 自訂小程式：描述想要的工具，做一個只給這個聊天室用的。
//
// ── 寫小程式的人、和產生程式碼的 AI，看這一段 ──
// 一個小程式是一份完整的 HTML（<!doctype html> 開頭，不超過 150 KB）。它跑在沒有網路、沒有儲存空間、碰不到外面的框裡（forge/box.mjs）。
// 要知道有誰在、要存東西，只能用 window.mini；它在你的程式碼之前就準備好了：
//
//   mini.me                     { id, name }  現在用的人
//   mini.people                 [{ id, name }]  這個聊天室的人，含自己。id 是只在這個小程式裡有用的代號
//   mini.items()                [{ id, by, at, data }]  存過的東西，舊的在前。by 是誰存的（people 的 id，人離開了是 null），at 是毫秒
//   await mini.save(data)       存一筆新的，回傳 { id, by, at, data }
//   await mini.save(data, id)   改那一筆：整個 data 換掉
//   await mini.drop(id)         刪掉一筆
//   mini.on(fn)                 內容變了就叫 fn(items)，別人改的也會；登記之後（畫面準備好時）先叫一次。回傳取消用的函式
//   mini.toast('存好了')         在下面說一句話
//   mini.theme                  { night, ink, ink2, ink3, line, paper, card, well, accent, onAccent }
//                               同時也是 CSS 變數：var(--ink)、var(--on-accent) …；夜晚的時候 <html> 有 class="night"
//   mini.now()                  伺服器的時間（毫秒）
//
// 限制：data 轉成 JSON 最多 6000 字；一個小程式最多 300 筆、一分鐘最多寫 60 次。超過、斷線、找不到，save 和 drop 都會丟出 Error，message 可以直接給人看。
// 沒有 fetch、localStorage、cookie、confirm、prompt、外部的圖片與字型。圖用 SVG 畫。
// <form> 的 submit 事件照樣會發（按按鈕或 Enter），但是永遠不會真的送到哪裡去。
// 寬 320 到 820，會上下捲。底是透明的（聊天室的底色），要襯底用 var(--paper)。大數字用 var(--serif)。按得到的東西至少 44 高，輸入框的字至少 16。
//
// ── 資料 ──
//   app    一個小程式：title 名字、body 目前的程式碼（舊的在版本紀錄）、state ''|'off' 暫停、data { about, tone, art 標籤的圖, from: 'tpl:…'|'ask'|'hand', n 第幾版 }
//   store  小程式存的一筆：parent＝哪個小程式，data { j: 轉成字串的內容 }（字串才不會被資料庫拿掉 null）
import { css } from '../social/kit.mjs';

export default {
  async open(app, item) {
    const [{ shelf }, { launch }] = await Promise.all([import('./forge/shelf.mjs'), import('./forge/run.mjs'), css(import.meta.url, './forge.css')]);
    shelf(app); if (!item) return;
    const x = app.store.get(item), it = x?.kind === 'store' ? app.store.get(x.parent) : x;
    if (it) launch(app, it.id); else app.toast('這個小程式已經被刪掉了');
  },
  brief(app) { const n = app.store.list('app', { state: '' }); return n.length ? n.slice(-2).map((x) => x.title).join('、') + (n.length > 2 ? '等 ' + n.length + ' 個' : '') : ''; }
};
