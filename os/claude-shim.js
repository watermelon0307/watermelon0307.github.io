/* WARMTH OS：附帶的小遊戲（餘溫大富翁、遊戲工坊）原本是做給 Claude 頁面用的，會呼叫 window.claude.use('sample')。
 * 在 WARMTH OS 裡打開時，這個檔案把它接到 App 自己的 AI 設定（POST /api/ai/design），存檔改成瀏覽器下載。
 * 只在：① 頁面在 WARMTH OS 外殼裡 ② 頁面本來沒有 window.claude ③ 使用者有設定 AI（不是示範模式）時才提供 AI；
 * 否則遊戲照原本的離線模板運作。 */
(function () {
  'use strict';
  if (window.claude) return;
  var host = null;
  try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) host = window.parent.WarmthOS; } catch (e) { host = null; }
  if (!host || typeof host.fetch !== 'function') return;

  function call(path, body) {
    var init = body === undefined ? { method: 'GET' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return host.fetch(path, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) { var er = new Error((d && d.error) || ('HTTP ' + r.status)); er.code = r.status === 429 ? 'rate_limited' : 'unavailable'; throw er; }
        return d;
      });
    });
  }
  var aiReady = call('/api/providers').then(function (p) { return !(p && p.active && p.active.provider === 'mock'); }, function () { return false; });

  var SYS = '你是遊戲內容產生器。嚴格照使用者的指示產生內容。只輸出一個合法的 JSON 值：不要任何說明文字、不要 Markdown 程式碼框。';
  function json(prompt, opt) {
    opt = opt || {};
    var text = typeof prompt === 'string' ? prompt : JSON.stringify(prompt);
    // /api/ai/design 的上限：system 8000 字、prompt 4000 字；太長的指示放進 system
    if (text.length > 11500) return Promise.reject({ code: 'prompt_too_large' });
    var body = text.length > 3900
      ? { system: (SYS + '\n\n' + text).slice(0, 8000), prompt: text.length > 7900 ? text.slice(7900 - SYS.length) : '照上面的指示，只輸出 JSON。', maxTokens: 2000 }
      : { system: SYS, prompt: text, maxTokens: 2000 };
    var job = call('/api/ai/design', body).then(function (r) {
      var t = String((r && r.text) || '').trim();
      if (!t) throw { code: 'empty_completion' };
      t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
      var i = t.search(/[\[{]/), j = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
      if (i < 0 || j < i) throw { code: 'invalid_json' };
      var out;
      try { out = JSON.parse(t.slice(i, j + 1)); } catch (e) { throw { code: 'invalid_json' }; }
      if (typeof opt.onText === 'function') { try { opt.onText({ text: t }); } catch (e) { /* 略過 */ } }
      return out;
    }, function (e) { throw (e && e.code) ? e : { code: 'unavailable' }; });
    if (!opt.signal) return job;
    return new Promise(function (res, rej) {
      if (opt.signal.aborted) { rej({ code: 'cancelled' }); return; }
      opt.signal.addEventListener('abort', function () { rej({ code: 'cancelled' }); });
      job.then(res, rej);
    });
  }
  var downloads = {
    save: function (o) {
      return new Promise(function (res, rej) {
        try {
          var data = o && o.data, name = (o && o.filename) || 'download';
          var blob = data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], { type: /\.html?$/i.test(name) ? 'text/html' : /\.json$/i.test(name) ? 'application/json' : 'application/octet-stream' });
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
          res(true);
        } catch (e) { rej({ code: 'host_unavailable' }); }
      });
    }
  };
  window.claude = {
    use: function (name) {
      if (name === 'sample') return aiReady.then(function (ok) { return ok ? { json: json } : null; });
      if (name === 'downloads') return Promise.resolve(downloads);
      return Promise.resolve(null);
    }
  };
})();
