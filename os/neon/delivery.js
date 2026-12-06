// 新霓市・delivery 模組（尚未實作的空殼；接口見 docs/neon-city/modules.md）
(function () {
  'use strict';
  var M = { id: 'delivery', init: function (H) { M.H = H; } };
  (window.NeonMods = window.NeonMods || []).push(M);
  if (window.NeonHost) window.NeonHost.register(M);
})();
