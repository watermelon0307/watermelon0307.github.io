/* 餘溫桌遊俱樂部 · 西洋棋 —— AI 的 Web Worker（os/chess-worker.js）
 * 畫面開這個 Worker 跑搜尋，主執行緒不會卡；要中途停止就 terminate()，不需要 stop 指令。
 * 收：{ id, cmd: 'think'|'analyse'|'hint'|'review', args: [...] }（args 原樣傳給 CCAI 同名函式）
 * 回：{ id, ok: true, result } ｜ { id, ok: false, error }；review 過程中另外回 { id, progress: [完成數, 總數] }
 */
/* global importScripts, self, CCAI */
'use strict';
importScripts('chess-engine.js', 'chess-ai.js');
self.onmessage = function (e) {
  var d = e.data || {}, id = d.id, args = Array.isArray(d.args) ? d.args : [];
  try {
    var r;
    if (d.cmd === 'think') r = CCAI.think(args[0], args[1]);
    else if (d.cmd === 'analyse') r = CCAI.analyse(args[0], args[1]);
    else if (d.cmd === 'hint') r = CCAI.hint(args[0], args[1]);
    else if (d.cmd === 'review') {
      var o = {}, src = args[2] || {};
      for (var k in src) if (k !== 'onProgress') o[k] = src[k];
      o.onProgress = function (i, n) { self.postMessage({ id: id, progress: [i, n] }); };
      r = CCAI.review(args[0], args[1], o);
    } else throw new Error('不支援的指令：' + d.cmd);
    self.postMessage({ id: id, ok: true, result: r });
  } catch (err) {
    self.postMessage({ id: id, ok: false, error: String((err && err.message) || err).slice(0, 300) });
  }
};
