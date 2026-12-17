/* 手寫辨識只在本機處理。這支 worker 只向同目錄載入辨識器，不存筆跡。 */
'use strict';
importScripts('./hw.js');
let model;
self.onmessage = function (event) {
  const msg = event.data;
  if (msg.type === 'open') {
    model = self.WarmthIMEHw.open(msg.data);
    self.postMessage({type:'ready'});
    return;
  }
  if (msg.type === 'recognize' && model) {
    const choices = model.recognize(msg.strokes, msg.options);
    self.postMessage({type:'result', id:msg.id, choices});
  }
};
