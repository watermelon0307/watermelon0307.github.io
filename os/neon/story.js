// 新霓市・日常事件、訪客門鈴、宿舍、藝人安全事件、地區事件、節慶、地區聲望、隱藏地點（模組）
// 怎麼跟新霓市溝通：見 docs/neon-city/modules.md。數值一律用 H.apply() 改，規則程式會檢查。
(function () {
  'use strict';
  var M = {
    id: 'story',
    init: function (H) { M.H = H; },
    on: function (type, snap) { return false; }
  };
  (window.NeonMods = window.NeonMods || []).push(M);
  if (window.NeonHost) window.NeonHost.register(M);
})();
