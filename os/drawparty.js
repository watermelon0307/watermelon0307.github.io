/* 傳話遊戲・入口（os/drawparty.js）：所有模組（dp-*.js）載入之後才開大廳。 */
(function () {
  'use strict';
  if (window.DP && window.DP.boot) window.DP.boot();
})();
