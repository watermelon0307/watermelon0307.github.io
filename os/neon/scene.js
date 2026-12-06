// 新霓市・scene 模組（2.5D 等距像素場景；尚未實作的空殼）
(function () {
  'use strict';
  var M = { id: 'scene', init: function (H) { M.H = H; } };
  (window.NeonMods = window.NeonMods || []).push(M);
  if (window.NeonHost) window.NeonHost.register(M);
})();
