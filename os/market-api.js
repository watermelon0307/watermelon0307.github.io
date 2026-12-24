/* 餘溫 WARMTH OS · 應用中心的資料層（連網）：window.WarmthMarket
 *
 * 後端：Supabase Edge Function「llm」的 /market/*（supabase/functions/llm/index.ts），資料表在 supabase/migrations/20261230_warmth_market.sql。
 *   沒登入：看得到已上架的作品、可以下載安裝；登入之後才能上傳、按讚、檢舉、刪自己的、看「我的上傳」。
 *   專案網址：YOWEN_AUTH_CONFIG；登入憑證：外殼（最上層頁面）的 YowenID.accessToken()（跟 os/forum-api.js 一樣）。
 *   後端還沒開通（遷移沒套、llm 沒部署）→ code 'not_ready'；這個版本沒有雲端 → 'nocloud'；連不上 → 'offline'。畫面照實說，絕不放假資料。
 *
 *   WarmthMarket.list({ kind, sort: new|hot, q, mine, offset, limit }) → Promise<{ list, signedIn }>
 *   WarmthMarket.get(id) → 一件（含 content）；download(id) → { downloads }（同一個帳號／裝置只算一次）
 *   WarmthMarket.upload({ kind, title, desc, tags, version, content, preview }) → { id, status }
 *   WarmthMarket.like(id, on) / report({ id, kind, reason }) / del(id)；account() / signedIn() / nick()
 *   WarmthMarket.shrink(file, max, limit) → Promise<dataURL>（預覽圖、桌布圖：壓成 webp，不支援就 jpeg）
 *   錯誤：Error，e.code＝login｜not_ready｜nocloud｜offline｜rate｜text｜unsafe｜field｜gone｜dup｜bad，e.message 是可以直接給使用者看的話
 */
(function (root) {
  'use strict';
  if (root.WarmthMarket) return;
  function top() { try { return root.top && root.top.document ? root.top : root; } catch (e) { return root; } }
  function cfg() {
    var c = root.YOWEN_AUTH_CONFIG;
    if (!c || !c.supabaseUrl) try { c = top().YOWEN_AUTH_CONFIG; } catch (e) { c = null; }
    c = c || {};
    return { url: String(c.supabaseUrl || '').replace(/\/+$/, '') };
  }
  function yid() { try { return top().YowenID || root.YowenID || null; } catch (e) { return root.YowenID || null; } }
  function token() {
    var Y = yid();
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve('');
    return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (x) { return x || ''; }, function () { return ''; });
  }
  function account() { try { var Y = yid(), a = Y && Y.session ? Y.session() : null; return a && typeof a === 'object' && a.id ? a : null; } catch (e) { return null; } }
  function signedIn() { return token().then(function (t) { return !!t; }); }
  function nick() { var a = account(); return String((a && (a.nick || a.login)) || '').replace(/@.*$/, '').trim().slice(0, 24); }
  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  var CODE = { MARKET_STALE:'stale', MARKET_SIGNER:'signer', MARKET_VERSION:'version', MARKET_SEAL:'seal', MARKET_AUTH: 'login', MARKET_RATE: 'rate', MARKET_TEXT: 'text', MARKET_UNSAFE: 'unsafe', MARKET_FIELD: 'field', MARKET_VALUE: 'field', MARKET_SHAPE: 'field', MARKET_SIZE: 'bad', MARKET_IMAGE: 'bad', MARKET_KIND: 'bad', MARKET_EMPTY: 'bad', MARKET_GONE: 'gone', MARKET_NONE: 'gone', MARKET_DUP: 'dup', MARKET_SELF: 'bad', not_ready: 'not_ready' };

  /** opt：{ method, body, auth: 'need'（一定要登入）| 'try'（有登入就帶） } */
  function owner() {
    var out = [String((account() || {}).id || '')];
    try { var idn = top().YWIdn; if (idn) out.push(String(idn.scope || '')); } catch (_) {}
    return JSON.stringify(out);
  }
  async function req(path, opt) {
    opt = opt || {};
    var c = cfg(), expect = owner(), signal = opt.signal;
    if (!c.url) throw fail('nocloud', '這個版本沒有連上餘溫雲端，玩家分享的作品要連上雲端才看得到');
    var ctl = new AbortController(), timedOut = false, end;
    var stopped = new Promise(function (_, reject) { end = reject; });
    function abort() {
      ctl.abort();
      end(fail(timedOut ? 'timeout' : 'cancelled', timedOut ? '應用中心回應逾時，請稍後再試' : '已取消等候'));
    }
    function check() {
      if (owner() !== expect) throw fail('account', '帳號已切換，請重新載入');
      if (ctl.signal.aborted) throw fail(timedOut ? 'timeout' : 'cancelled', timedOut ? '應用中心回應逾時，請稍後再試' : '已取消等候');
    }
    var timer = setTimeout(function () { timedOut = true; abort(); }, /\/(?:upload|submit)$/.test(path) ? 45000 : 12000);
    if (signal) signal.addEventListener('abort', abort, { once:true });
    try {
      if (signal && signal.aborted) throw fail('cancelled', '已取消等候');
      var tk = await Promise.race([token(), stopped]), method = opt.method || 'GET';
      check();
      if (opt.auth === 'need' && !tk) throw fail('login', '要登入餘溫帳號才能這樣做（設定 → 帳號與身分）');
      for (;;) {
        var h = { 'Content-Type': 'application/json' };
        if (tk) h.Authorization = 'Bearer ' + tk;
        var r = await Promise.race([fetch(c.url + '/functions/v1/llm' + path, { method: method, headers: h, signal:ctl.signal, body: opt.body === undefined ? undefined : JSON.stringify(opt.body), cache: 'no-store' }), stopped]);
        var txt = await Promise.race([r.text(), stopped]), d = null;
        check();
        try { d = txt ? JSON.parse(txt) : null; } catch (_) {}
        if (r.ok) {
          if (!d || typeof d !== 'object' || Array.isArray(d) ||
              (/^\/market\/list\?/.test(path) && !Array.isArray(d.list)) ||
              (/^\/market\/(?:submit|upload)$/.test(path) && (!Number.isSafeInteger(d.id) || d.id < 1 || !['pending','approved','rejected','hidden'].includes(d.status))))
            throw fail('invalid', '未取得完整回應，請先確認作品狀態');
          return d;
        }
        var code = d && d.code, msg = String((d && (d.error && d.error.message || d.error)) || '');
        if (r.status === 401 && tk && opt.auth !== 'need' && method === 'GET') { tk = ''; continue; }
        if (r.status === 401) throw fail('login', '登入已過期，請到設定重新登入');
        if (code && CODE[code]) throw fail(CODE[code], msg || '後端回了錯誤');
        if (r.status === 403) throw fail('forbidden', msg || '這個帳號沒有使用權限');
        if (r.status === 400 && !code && path.startsWith('/market/sdk/')) throw fail('not_ready','發行服務尚未開放');
        if (r.status === 404 && !code) throw fail('not_ready', '伺服器還沒有這項市場功能，請先更新後端');
        if (r.status === 503) throw fail('not_ready', msg || '應用中心暫時無法使用');
        if (r.status === 413) throw fail('bad', msg || '內容太大了');
        if (r.status === 429) throw fail('rate', msg || '太頻繁了，等一下再試');
        throw fail('error', msg || ('後端出錯了（HTTP ' + r.status + '）'));
      }
    } catch (err) {
      check();
      if (err && typeof err.code === 'string') throw err;
      throw fail('offline','連不上應用中心，檢查網路後再試一次');
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort',abort);
    }
  }
  function qs(o) {
    var a = [];
    Object.keys(o).forEach(function (k) { var v = o[k]; if (v !== undefined && v !== null && v !== '' && v !== false) a.push(k + '=' + encodeURIComponent(v === true ? '1' : v)); });
    return a.length ? '?' + a.join('&') : '';
  }
  function device() { try { return root.YWMarket ? root.YWMarket.device() : ''; } catch (e) { return ''; } }

  // ---------- 圖片：壓成 webp（不支援就 jpeg），長邊 max、大小 limit ----------
  function draw(img, max, q, type) {
    var s = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    var w = Math.max(1, Math.round((img.naturalWidth || img.width) * s)), h = Math.max(1, Math.round((img.naturalHeight || img.height) * s));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
    return cv.toDataURL(type, q);
  }
  function shrink(file, max, limit, signal) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type || '')) { rej(fail('bad', '只能選圖片')); return; }
      if (file.size > 20 * 1024 * 1024) { rej(fail('bad', '圖片超過 20MB，換一張小一點的')); return; }
      var url = URL.createObjectURL(file), img = new Image();
      function release() {
        if (signal) signal.removeEventListener('abort',abort);
        img.onload = img.onerror = null;
        URL.revokeObjectURL(url);
      }
      function abort() {
        release(); img.removeAttribute('src'); rej(fail('cancelled','已取消處理圖片'));
      }
      if (signal) { if (signal.aborted) { abort(); return; } signal.addEventListener('abort',abort,{once:true}); }
      img.decoding='async';
      img.onload = function () {
        try {
          var type = 'image/webp', out = draw(img, max, 0.82, type), q = 0.82, m = max;
          if (!/^data:image\/webp/.test(out)) { type = 'image/jpeg'; out = draw(img, max, 0.82, type); }
          while (out.length > limit && (q > 0.4 || m > 320)) { if (q > 0.4) q -= 0.12; else m = Math.round(m * 0.8); out = draw(img, m, q, type); }
          release();
          if (out.length > limit) { rej(fail('bad', '這張圖太大了，換一張小一點的')); return; }
          res(out);
        } catch (e) { release(); rej(fail('bad', '這張圖讀不出來，換一張試試')); }
      };
      img.onerror = function () { release(); rej(fail('bad', '這張圖讀不出來，換一張試試')); };
      img.src = url;
    });
  }

  root.WarmthMarket = {
    v: 2, owner: owner, account: account, signedIn: signedIn, nick: nick, shrink: shrink,
    sdk: function (name, body, signal) {
      if (!['catalog','submit','fetch','withdraw','station','handoff'].includes(name)) throw fail('bad','無法識別這項操作');
      return req('/market/sdk/' + name, { method:'POST', auth:'need', body:body, signal:signal });
    },
    list: function (o) { o = o || {}; return req('/market/list' + qs({ kind: o.kind, sort: o.sort, q: o.q, mine: !!o.mine, offset: o.offset || 0, limit: o.limit || 20 }), { auth: o.mine ? 'need' : 'try', signal: o.signal }); },
    get: function (id, opt) { return req('/market/item' + qs({ id: id }), { auth:'try', signal:opt && opt.signal }); },
    download: function (id) { return req('/market/download', { method: 'POST', auth: 'try', body: { id: id, d: device() } }); },
    upload: function (o, opt) { return req(o.operationId || o.rights || o.previousId ? '/market/submit' : '/market/upload', { method: 'POST', auth: 'need', signal:opt && opt.signal, body: Object.assign({ author_name: nick() }, o) }); },
    like: function (id, on) { return req('/market/like', { method: 'POST', auth: 'need', body: { id: id, on: !!on } }); },
    report: function (o, signal) { return req('/market/report', { method: 'POST', auth: 'need', body: o, signal: signal }); },
    del: function (id) { return req('/market/delete', { method: 'POST', auth: 'need', body: { id: id } }); }
  };
})(window);
