/* 餘溫・桌遊工坊 — 批次 AI 對戰的 Worker（os/bgw-worker.js）
 * 測試室按「批次對戰」時開這個 Worker：一局一局跑（同一個規則引擎、同一個 AI），每局回報一次，畫面不會卡。取消＝主執行緒 terminate()。
 * 收：{ project, games, seed, seats:[人數…] }　回：{ type:'one', i, rep } … { type:'done' }｜{ type:'error', message }
 * 只載入白名單的規則引擎檔（同一個資料夾）；企劃是純資料，不會被當成程式執行。
 */
/* global importScripts, self */
'use strict';
importScripts('bg-engine.js', 'bg-nodes.js', 'bg-validate.js', 'bg-rules.js', 'bg-ai.js', 'bgw-core.js');
self.onmessage = function (e) {
  var m = e.data || {};
  try {
    var W = self.BGWorkshop, n = Math.max(1, Math.min(500, m.games | 0)), seats = m.seats && m.seats.length ? m.seats : [2];
    for (var i = 0; i < n; i++) {
      var rep = W.lab.batchOne(m.project, (m.seed | 0) + i, seats[i % seats.length]);
      self.postMessage({ type: 'one', i: i, rep: rep });
    }
    self.postMessage({ type: 'done' });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err).slice(0, 300) });
  }
};
