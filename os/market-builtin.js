/* 應用市場的「內建 App」（os/market-builtin.js）：本來在主畫面上的四個 App，2026-12 起改到應用市場取得；之後新做的時光番茄鐘（timelab）也從這裡取得。
 * 按「取得」→ 記在 warmth.market.builtin（陣列），主畫面（os/Home.dc.html 的 offHome／mktDef）就會把圖示放回來；
 * 按「移除」→ 從清單拿掉，主畫面跟著收起。App 本身的資料（存檔、回憶）不會被刪。
 * 主畫面在別的畫面裡開著時，靠 storage 事件即時重排（Home 的 myAppsSync）。 */
(function () {
  'use strict';
  var KEY = 'warmth.market.builtin';
  var LIST = [
    { id: 'buddy', n: '遊戲搭子', href: 'Buddy.html', s: '你玩遊戲，角色坐在旁邊陪你：看得到畫面、會吐槽會安慰、卡關給提示，還能連麥聊天。', tags: ['陪玩', '連麥', '遊戲'] },
    { id: 'roundtable', n: '圓桌會議', href: 'RoundTable.html', s: '把好幾個角色請到同一張圓桌，丟一個題目，大家一起討論。', tags: ['多角色', '討論'] },
    { id: 'paint', n: '流光畫室', href: 'Paint.html', img: 'lumina/lumina-icon-256.webp', s: '筆刷、圖層與繪畫回放；畫好的作品收在自己的作品庫。', tags: ['繪畫', '圖層'] },
    { id: 'boardclub', n: '桌遊俱樂部', href: 'BoardClub.html', s: '跟角色一起玩牌、下棋和各種桌遊。', tags: ['桌遊', '牌', '棋類'] },
    { id: 'timelab', n: '時光番茄鐘', href: 'TimeLab.html', s: '日系手繪、治癒系的番茄鐘：13 種會跟著進度動起來的插畫計時器、六種介面風格、今日任務與習慣打卡、12 種環境音混音、角色陪讀。專注換來時光露珠，在時光花園種花、收集寵物和家具。取得後主畫面還能加「時光番茄鐘」小組件。', tags: ['番茄鐘', '專注', '習慣', '環境音', '花園'] }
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
