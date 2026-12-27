/* 應用中心的內建 App。組合包只記一個解鎖狀態。
 * 按「取得」→ 記在 warmth.market.builtin（陣列），主畫面（os/Home.dc.html 的 offHome／mktDef）就會把圖示放回來；
 * 按「移除」→ 從清單拿掉，主畫面跟著收起。App 本身的資料（存檔、回憶）不會被刪。
 * 主畫面在別的畫面裡開著時，靠 storage 事件即時重排（Home 的 myAppsSync）。 */
(function () {
  'use strict';
  var KEY = 'warmth.market.builtin';
  var LIST = [
    { id: 'talkpack', n: '聊天組合包', en: 'CHAT PACK', s: '解鎖後，四個 App 會放進主畫面的同一個資料夾。', tags: ['聊天', '情侶空間', 'ANGEL.NET', 'ANGEL NET', 'AEGEL NET', 'AEGEL.NET', '社群', '通信', '簡訊', 'SMS', '情侣空间', '电话', '信箱', '通訊', '電話', '短信'],
      pack: [['couple', '情侶空間', 'Couple.html'], ['angel', 'ANGEL.NET', 'Angel.html'], ['mail', '信箱', 'Letters.dc.html'], ['phone', '通信', 'Home.dc.html#phone']] },   // 裡面有哪些也寫在 os/desk.js 的 PACKS
    { id: 'buddy', n: '遊戲搭子', href: 'Buddy.html', s: '你玩遊戲，角色坐在旁邊陪你：看得到畫面、會吐槽會安慰、卡關給提示，還能連麥聊天。', tags: ['陪玩', '連麥', '遊戲'] },
    { id: 'roundtable', n: '圓桌會議', href: 'RoundTable.html', s: '把好幾個角色請到同一張圓桌，丟一個題目，大家一起討論。', tags: ['多角色', '討論'] },
    { id: 'paint', n: '流光畫室', href: 'Paint.html', img: 'lumina/lumina-icon-256.webp', s: '筆刷、圖層與繪畫回放；畫好的作品收在自己的作品庫。', tags: ['繪畫', '圖層'] },
    { id: 'timelab', n: '時光研究所', en: 'TIME LAB', feat: 1, href: 'TimeLab.html', s: '手繪治癒系的專注研究室：十種計時模式、黑貓和白兔監督員、陪讀角色；音境工作室有 150 多種能自由混音的環境音和 3D 空間聲場；任務、時間區塊、習慣打卡。專注換時光露珠，在花園種花、養寵物、布置 3D 房間，每月還有限定生物，手帳幫你記下每一天。', tags: ['番茄鐘', '專注', '任務', '環境音', '花園', '手帳'] },
  ];
  function read() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (id) { return !['festival','drawparty','hop'].includes(id); }) : []; } catch (e) { return []; } }
  function write(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
  function ok(id) { return LIST.some(function (x) { return x.id === id; }); }
  window.YWBuiltin = {
    LIST: LIST,
    get: function (id) { return LIST.filter(function (x) { return x.id === id; })[0] || null; },
    has: function (id) { return ok(id) && read().indexOf(id) >= 0; },
    got: function () { var a = read(); return LIST.filter(function (x) { return a.indexOf(x.id) >= 0; }); },
    add: function (id) { if (!ok(id)) return false; var a = read(); if (a.indexOf(id) < 0) a.push(id); return write(a); },
    remove: function (id) { return ok(id) && write(read().filter(function (x) { return x !== id; })); }
  };
})();
