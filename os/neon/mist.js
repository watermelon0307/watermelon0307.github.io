// 新霓市・地下灰線・迷霧事件簿（調查案件）（模組）
// 怎麼跟新霓市溝通：見 docs/neon-city/modules.md。數值一律用 H.apply() 改，規則程式會檢查。
(function () {
  'use strict';
  var M = {
    id: 'mist',
    init: function (H) { M.H = H; },
    on: function (type, snap) { return false; }
  };
  (window.NeonMods = window.NeonMods || []).push(M);
  if (window.NeonHost) window.NeonHost.register(M);
})();
