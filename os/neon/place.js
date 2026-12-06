// 新霓市・交互引擎：住宅家具、公寓大堂、便利商店（購物、打工）、背包（模組）
// 怎麼跟新霓市溝通：見 docs/neon-city/modules.md。數值一律用 H.apply() 改，規則程式會檢查。
(function () {
  'use strict';
  var M = {
    id: 'place',
    init: function (H) { M.H = H; },
    on: function (type, snap) { return false; }
  };
  (window.NeonMods = window.NeonMods || []).push(M);
  if (window.NeonHost) window.NeonHost.register(M);
})();
