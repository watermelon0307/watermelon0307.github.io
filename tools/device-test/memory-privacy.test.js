'use strict';
module.exports = function (t) {
  const {secrets} = require('../../yw-mind.js').pm;
  for (const prefix of ['Bearer ', 'Basic ', 'API 金鑰：', 'access_token=', '"client_secret":"', 'refresh-token: ', 'apiKey=']) {
    const s = secrets(prefix + 'sample_TOKEN.abc+/==');
    t.ok(s.hard && !s.clean.includes('sample_TOKEN') && !s.clean.includes('abc'), '遮掉整段 ' + prefix);
  }
  for (const text of ['我忘了 API 金鑰', '學習 Basic 語法', 'access_token 已過期']) {
    t.ok(!secrets(text).hard, '普通說明不誤擋');
  }
};
