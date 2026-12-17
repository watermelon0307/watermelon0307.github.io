/* 餘溫・聯網搜索（window.YWWebSearch）
 *
 * 聊天時角色用 web_search 工具查資料（index.app.js 的 ywWebSearch），真正去搜的是這裡。
 * 依序試：
 *   1. 餘溫官方搜尋（Supabase 函式 llm 的 POST /llm/search）：要登入；營運方在 Secrets 設了 TAVILY_API_KEY 或 BRAVE_SEARCH_KEY 才有。
 *      沒設定（回 501 code: nokey）、沒登入、函式還沒部署：這次開著的期間記住，不再每次去撞，直接用下一個。
 *   2. 維基百科（中文，不行再英文）：開放的 API、允許跨網域、不用金鑰。只查得到百科條目，查不到新聞。
 * 回傳 { engine, items: [{ t: 標題, u: 網址, s: 摘要, src: 來源網域, d: 日期 }] }；全部失敗就丟錯，訊息是「official:原因;wiki:原因」
 *（index.app.js 的 ywWebSearch、os/chat-live.js 的卡片照原因寫：今天次數用完、太頻繁、沒登入，其他才是「連不上」）。
 * 12/17：國內連不到 wikipedia.org，第 2 步在國內一定失敗；官方搜尋沒金鑰時，後端也會改由伺服器查維基百科（要部署 llm）。
 * 不記錄你查了什麼；查的字只送到上面這兩個地方。
 */
(function () {
  'use strict';
  if (window.YWWebSearch) return;
  var cache = {}, offOfficial = '';
  function cfg() {
    var a = null;
    try { a = window.YOWEN_AUTH_CONFIG || (window.top && window.top.YOWEN_AUTH_CONFIG) || null; } catch (e) { a = window.YOWEN_AUTH_CONFIG || null; }
    return a && a.supabaseUrl ? { url: String(a.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/llm/search', key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') } : null;
  }
  function token() {
    try { var Y = window.YowenID; if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).then(function (t) { return t || ''; }, function () { return ''; }); } catch (e) { /* 略過 */ }
    return Promise.resolve('');
  }
  function timeout(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, ms); })]); }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function plain(h) { var d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  // 介面是簡體就請維基百科回簡體（後端也照這個）
  function variant() { try { return localStorage.getItem('warmth.lang') === 'zh-Hans' ? 'zh-cn' : 'zh-tw'; } catch (e) { return 'zh-tw'; } }

  function official(q, n) {
    var c = cfg();
    if (!c || offOfficial) return Promise.reject(new Error(offOfficial || 'nocfg'));
    return token().then(function (t) {
      if (!t) throw new Error('login');
      var h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t };
      if (c.key) h.apikey = c.key;
      return timeout(fetch(c.url, { method: 'POST', headers: h, body: JSON.stringify({ q: q, n: n, v: variant() }) }), 16000);
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok && j && Array.isArray(j.items)) return { engine: j.engine || '餘溫搜尋', items: j.items };
        if (r.status === 501 || r.status === 404 || (j && j.code === 'nokey')) offOfficial = 'nokey';
        throw new Error((j && j.code) || ('http ' + r.status));
      });
    });
  }
  function wiki(q, n, lang) {
    var base = 'https://' + lang + '.wikipedia.org/w/api.php?origin=*&format=json&utf8=1';
    var u = base + '&action=query&list=search&srlimit=' + n + '&srprop=snippet|timestamp&srsearch=' + encodeURIComponent(q) + (lang === 'zh' ? '&variant=' + variant() : '');
    return timeout(fetch(u), 8000).then(function (r) { if (!r.ok) throw new Error('wiki ' + r.status); return r.json(); }).then(function (j) {
      var L = (j && j.query && j.query.search) || [];
      return {
        engine: lang === 'zh' ? '維基百科' : 'Wikipedia',
        items: L.map(function (x) {
          return { t: String(x.title || ''), u: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(String(x.title || '').replace(/ /g, '_')), s: plain(x.snippet) + '…', src: lang + '.wikipedia.org', d: String(x.timestamp || '').slice(0, 10) };
        })
      };
    });
  }
  function kw(q) {
    return String(q || '').replace(/什麼時候|什么时候|是什麼|是什么|是誰|是谁|誰是|谁是|多少錢|多少钱|哪一年|哪年|幾號|几号|幾點|几点|有沒有|有没有|是不是|怎麼樣|怎么样|怎麼|怎么|為什麼|为什么|什麼|什么|哪裡|哪里|最近|現在|现在|嗎|吗|呢|啊|了/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function search(q, opt) {
    q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    var n = Math.max(1, Math.min(8, (opt && opt.limit) || 5));
    if (!q) return Promise.resolve({ engine: '', items: [] });
    var k = n + '|' + q;
    if (cache[k] && Date.now() - cache[k].at < 6e5) return Promise.resolve(cache[k].r);
    var latin = !/[㐀-鿿]/.test(q), oErr = '';
    var p = official(q, n).catch(function (e) {
      oErr = String((e && e.message) || 'x').slice(0, 24);
      // 維基百科是關鍵字搜尋：整句問句找不到時，拿掉「什麼時候、是誰、多少錢…」這些問法再找一次
      return wiki(q, n, 'zh').then(function (r) {
        var kq = kw(q);
        return r.items.length || !kq || kq === q ? r : wiki(kq, n, 'zh');
      }).then(function (r) { return r.items.length || !latin ? r : wiki(q, n, 'en'); });
    }).then(function (r) {
      r.items = (r.items || []).filter(function (x) { return x && x.t && /^https:\/\//.test(String(x.u || '')); }).slice(0, n).map(function (x) {
        return { t: String(x.t), u: String(x.u), s: String(x.s || ''), src: String(x.src || host(x.u)), d: String(x.d || '') };
      });
      cache[k] = { at: Date.now(), r: r };
      return r;
    }, function (e) {
      throw new Error('official:' + (oErr || '?') + ';wiki:' + String((e && e.message) || 'x').slice(0, 40));
    });
    return p;
  }
  window.YWWebSearch = { search: search, v: 1 };
})();
