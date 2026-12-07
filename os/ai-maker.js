/* 內建工作助手的 AI 接頭（window.YWMaker）：介面工作室 PRO 的「AI 設計師」和「APP 工坊」共用。
 * - 用使用者目前選的 AI（/api/providers 的預設服務商）；呼叫 POST /api/ai/design（index.app.js 的頁內後端），不放任何金鑰。
 * - 沒設定 AI（mock）時 ready＝false，呼叫的頁面要改用自己的離線做法，並在畫面上標示。
 * - 官方 AI（餘溫官方）會用額度／虹幣：cost(字數, 有沒有附圖) 用主畫面 yw-len.js 的價格表（window.YWLen）估算，不寫死數字。
 * - 附圖：image＝{ mime, data(base64) }；目前的模型看不到圖時後端會略過圖片，回應帶 noImage。
 * YWMaker.info(force)、cost(chars, image)、costText(chars, image, info)、ask(opt)、json(text)、html(text)、shrink(file, max) */
(function () {
  'use strict';
  if (window.YWMaker) return;
  var host = null;
  try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) host = window.parent.WarmthOS; } catch (e) { host = null; }
  function top() { try { return window.top || window; } catch (e) { return window; } }

  function call(path, body) {
    if (!host || typeof host.fetch !== 'function') return Promise.reject(Object.assign(new Error('請從餘溫主畫面打開，才能使用 AI'), { code: 'offline' }));
    var init = body === undefined ? { method: 'GET' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return host.fetch(path, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) { var er = new Error((d && d.error) || ('HTTP ' + r.status)); er.status = r.status; er.code = r.status === 402 ? 'quota' : r.status === 504 ? 'timeout' : 'unavailable'; er.data = d; throw er; }
        return d;
      });
    });
  }

  // 目前的 AI：{ ready, official, vision, name, model }
  var infoP = null;
  function info(force) {
    if (infoP && !force) return infoP;
    infoP = call('/api/providers').then(function (p) {
      var act = (p && p.active) || {}, list = (p && p.providers) || [], cur = null;
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === p.defaultId) { cur = list[i]; break; }
      var O = null; try { O = top().YWOfficial || null; } catch (e) { O = null; }
      var base = String((cur && cur.baseUrl) || '');
      var official = !!cur && (cur.preset === 'warmth' || (!!(O && O.base) && base.indexOf(O.base) === 0));
      return { ready: !!act.provider && act.provider !== 'mock', official: official, vision: !cur || cur.vision !== false, name: String((cur && cur.name) || act.provider || ''), model: String(act.model || (cur && cur.model) || '') };
    }, function () { return { ready: false, official: false, vision: false, name: '', model: '' }; });
    return infoP;
  }

  // 大約花費：回覆字數 → 額度次數（附圖 +1）、額度用完改用虹幣時的上限（照聊天長度的價格）
  function cost(chars, image) {
    var L = null; try { L = top().YWLen || null; } catch (e) { L = null; }
    if (!L || typeof L.ptsFor !== 'function' || !Array.isArray(L.lens) || !L.lens.length) return null;
    var lens = L.lens, l = lens[lens.length - 1];
    for (var i = 0; i < lens.length; i++) if (chars <= lens[i].max) { l = lens[i]; break; }
    return { chars: chars, pts: Math.max(1, L.ptsFor(chars)) + (image ? 1 : 0), rc: l.rc, len: l.name };
  }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function costText(chars, image, inf) {
    if (!inf || !inf.ready) return '';
    if (!inf.official) return '用你自己接的「' + (inf.name || 'AI') + '」：費用照你跟服務商的方案算，餘溫不收虹幣。';
    var c = cost(chars, image);
    if (!c) return '用餘溫官方 AI：會用到對話額度（額度用完會改用虹幣，先問過你）。';
    return '用餘溫官方 AI：這次大約寫 ' + num(c.chars) + ' 字，約用 ' + c.pts + ' 次額度' + (image ? '（含附圖 1 次）' : '') + '；額度用完時改用虹幣，最多約 ' + num(c.rc) + ' 虹幣（照「' + c.len + '」的價格）。實際以帳單為準。';
  }

  // 叫模型：opt＝{ system, prompt, image, maxTokens, long, timeoutMs }
  function ask(opt) {
    opt = opt || {};
    var body = { system: String(opt.system || '').slice(0, 8000), prompt: String(opt.prompt || ''), maxTokens: opt.maxTokens || 1600 };
    if (opt.long) { body.long = true; body.timeoutMs = opt.timeoutMs || 180000; }
    else if (opt.timeoutMs) body.timeoutMs = opt.timeoutMs;
    if (!opt.long && body.prompt.length > 3900) body.prompt = body.prompt.slice(0, 3900);
    if (opt.image && opt.image.data) body.image = { mime: opt.image.mime, data: opt.image.data };
    return call('/api/ai/design', body).then(function (r) {
      var t = String((r && r.text) || '');
      if (!t.trim()) throw Object.assign(new Error('AI 沒有回任何內容，再試一次'), { code: 'empty' });
      return { text: t, truncated: !!(r && r.truncated), noImage: !!(r && r.noImage) };
    });
  }

  // 從回覆裡挖出 JSON（可能包在 ``` 裡、前後有說明文字）
  function json(t) {
    t = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
    var i = t.indexOf('{'), j = t.lastIndexOf('}');
    if (i < 0 || j < i) return null;
    try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
  }
  // 從回覆裡挖出一份 HTML
  function html(t) {
    t = String(t || '');
    var m = t.match(/```(?:html)?\s*([\s\S]*?)```/i);
    if (m && /<(html|body|div|script|style|!doctype)/i.test(m[1])) t = m[1];
    else if (/```(?:html)?\s*/i.test(t)) t = t.replace(/^[\s\S]*?```(?:html)?\s*/i, '');   // 被截斷、沒有收尾的程式碼框
    var s = t.search(/<!doctype html|<html[\s>]/i);
    if (s > 0) t = t.slice(s);
    var e = t.search(/<\/html>/i);
    if (e >= 0) t = t.slice(0, e + 7);
    t = t.trim();
    return /<[a-z!]/i.test(t) ? t : '';
  }

  // 把使用者選的圖片縮小成 JPEG（給 AI 看的參考圖）：回傳 { url, mime, data }
  function shrink(file, max) {
    max = max || 768;
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type || '')) { rej(new Error('請選一張圖片')); return; }
      if (file.size > 15 * 1024 * 1024) { rej(new Error('圖片太大了（15 MB 以內）')); return; }
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error('讀不到這張圖片')); };
      fr.onload = function () {
        var im = new Image();
        im.onerror = function () { rej(new Error('看不懂這張圖片的格式')); };
        im.onload = function () {
          try {
            var k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
            var g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
            var url = c.toDataURL('image/jpeg', 0.82);
            res({ url: url, mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) });
          } catch (e) { rej(new Error('處理圖片失敗')); }
        };
        im.src = String(fr.result || '');
      };
      fr.readAsDataURL(file);
    });
  }

  window.YWMaker = { live: !!host, info: info, cost: cost, costText: costText, ask: ask, json: json, html: html, shrink: shrink };
})();
