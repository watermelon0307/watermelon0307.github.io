/* 應用中心的「內建 App」（os/market-builtin.js）：本來在主畫面上的四個 App，2026-12 起改到應用中心取得；之後新做的時光研究所（timelab）也從這裡取得，並放在「官方精選」最上面當官方推薦（feat）；傳話遊戲（drawparty）也是從這裡取得；兔兔跳跳（hop，2026-12-18）也從這裡取得，不是 feat（feat 只顯示第一個，而且不會出現在一般清單）。
 * 按「取得」→ 記在 warmth.market.builtin（陣列），主畫面（os/Home.dc.html 的 offHome／mktDef）就會把圖示放回來；
 * 按「移除」→ 從清單拿掉，主畫面跟著收起。App 本身的資料（存檔、回憶）不會被刪。
 * 主畫面在別的畫面裡開著時，靠 storage 事件即時重排（Home 的 myAppsSync）。 */
(function () {
  'use strict';
  var KEY = 'warmth.market.builtin';
  var LIST = [
    { id: 'talkpack', n: '聊天組合包', en: 'CHAT PACK', s: '四個聊天 App 一次取得，在主畫面收成一個資料夾。', tags: ['聊天', '情侶空間', 'ANGEL.NET', '社群', '信箱', '通訊', '電話', '短信'],
      pack: [['couple', '情侶空間', 'Couple.html'], ['angel', 'ANGEL.NET', 'Angel.html'], ['mail', '信箱', 'Letters.dc.html'], ['phone', '通訊', 'Home.dc.html#phone']] },   // 裡面有哪些也寫在 os/desk.js 的 PACKS
    { id: 'buddy', n: '遊戲搭子', href: 'Buddy.html', s: '你玩遊戲，角色坐在旁邊陪你：看得到畫面、會吐槽會安慰、卡關給提示，還能連麥聊天。', tags: ['陪玩', '連麥', '遊戲'] },
    { id: 'roundtable', n: '圓桌會議', href: 'RoundTable.html', s: '把好幾個角色請到同一張圓桌，丟一個題目，大家一起討論。', tags: ['多角色', '討論'] },
    { id: 'paint', n: '流光畫室', href: 'Paint.html', img: 'lumina/lumina-icon-256.webp', s: '筆刷、圖層與繪畫回放；畫好的作品收在自己的作品庫。', tags: ['繪畫', '圖層'] },
    { id: 'timelab', n: '時光研究所', en: 'TIME LAB', feat: 1, href: 'TimeLab.html', s: '手繪治癒系的專注研究室：十種計時模式、黑貓和白兔監督員、陪讀角色；音境工作室有 150 多種能自由混音的環境音和 3D 空間聲場；任務、時間區塊、習慣打卡。專注換時光露珠，在花園種花、養寵物、布置 3D 房間，每月還有限定生物，手帳幫你記下每一天。', tags: ['番茄鐘', '專注', '任務', '環境音', '花園', '手帳'] },
    { id: 'festival', n: '公開展演', en: 'ANGEL Festival', href: 'Festival.html', s: '將多角色劇場的作品送審、預告與演出。觀眾可以投票決定下一幕，或回看已演出的故事。', tags: ['展演','文化祭','公開舞台','劇本','直播','社交','回放','投票'] },
    { id: 'drawparty', n: '傳話遊戲', en: 'DRAW PARTY', href: 'DrawParty.html', s: '日系手帳風的畫畫派對：畫畫傳話十二種玩法（經典傳話、動畫接龍、漫畫接龍、一筆到底…）和你畫我猜；AI 角色會一筆一筆畫、會看圖猜。可以和角色在這台裝置上玩，也能用房間碼和真人朋友聯機；畫冊回放、表情、留言、投票，匯出 GIF、PNG。', tags: ['派對', '畫畫', '你畫我猜', '聯機', 'AI 角色'] },
    { id: 'hop', n: '兔兔跳跳', href: 'Hop.html', s: '按住蓄力、放開就跳的療癒 3D 小遊戲：九種玩法、六個主題世界，角色會陪你跳、幫你加油；同一支手機能跟朋友輪流比，用挑戰碼還能跟好友隔空對決。', tags: ['遊戲', '休閒', '陪玩'] }
  ];
  function read() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function write(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
  function ok(id) { return LIST.some(function (x) { return x.id === id; }); }
  window.YWBuiltin = {
    LIST: LIST,
    get: function (id) { return LIST.filter(function (x) { return x.id === id; })[0] || null; },
    has: function (id) { return read().indexOf(id) >= 0; },
    got: function () { var a = read(); return LIST.filter(function (x) { return a.indexOf(x.id) >= 0; }); },
    add: function (id) { if (!ok(id)) return false; var a = read(); if (a.indexOf(id) < 0) a.push(id); return write(a); },
    remove: function (id) { return write(read().filter(function (x) { return x !== id; })); }
  };
})();
