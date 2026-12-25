/* 唱歌服務的連線（WARMTH OS · 2026-12-12）—— window.YWSingSvc
   「唱歌服務」是玩家自己架在有顯示卡的電腦上的小服務（tools/sing-server）：RVC 換聲＋人聲分離，練聲音用 VoxCPM。
   這一支只管「跟那台電腦說話」，畫面在 Sing.html（sing.js：設定、練聲音）和聊天室（chat-sing.js：請 TA 唱歌）。

   存在哪裡（只在這台裝置）
   ・warmth.sing.server  { url, token }：網址和服務密碼。密碼比照 API 金鑰：只在這台裝置的 localStorage，
     雲端存檔把 token 欄位拿掉（yw-cloud-save.js 的 SECRET），不送到餘溫的後端、不寫進任何紀錄（console 也不印）。
   ・warmth.sing.voices  { 角色 id: { id, name, state, job, at, src } }：每位角色用服務上的哪一個聲音（聲音本身在服務那台電腦）。
   ・warmth.sing.pending { 工作 id: { cid, title, pitch, mode, at } }：送出去、還沒唱完的歌；聊天室重新打開會接著等。

   所有請求都帶 Authorization: Bearer <服務密碼>，直接從這台裝置連到玩家的電腦（不經過任何伺服器）。
   錯誤一律變成白話（連不到、密碼不對、網址不對、http 被擋……），畫面直接顯示 err.message。 */
(function () {
  'use strict';
  if (window.YWSingSvc) return;
  var K_CFG = 'warmth.sing.server', K_VO = 'warmth.sing.voices', K_PEND = 'warmth.sing.pending';
  var DOC = 'https://github.com/watermelon0307/watermelon0307.github.io/blob/main/tools/sing-server/README.md';

  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  // ---------- 設定 ----------
  function normURL(u) {
    u = String(u || '').trim().replace(/\s+/g, '');
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    u = u.replace(/\/+$/, '').replace(/\/(health|voices|jobs)(\/.*)?$/i, '');
    return u;
  }
  function cfg() { var c = jget(K_CFG, {}); return { url: normURL(c.url), token: String(c.token || '') }; }
  function save(url, token) {
    var c = { url: normURL(url), token: String(token || '').trim() };
    if (!c.url && !c.token) { try { localStorage.removeItem(K_CFG); } catch (e) { /* 略過 */ } return c; }
    jset(K_CFG, c);
    try { window.dispatchEvent(new CustomEvent('warmth:sing-cfg')); } catch (e) { /* 略過 */ }
    return c;
  }
  function configured() { var c = cfg(); return !!(c.url && c.token); }

  // ---------- 白話錯誤 ----------
  var HOW = '（在服務那台電腦執行 sudo warmth-sing url 可以看到要填的網址）';
  function bad(msg, code) { var e = new Error(msg); e.code = code || 'bad'; return e; }
  function urlProblem(u) {
    if (!u) return '還沒填唱歌服務的網址：到「我的 → 連線與服務 → 唱歌服務」填。';
    var p; try { p = new URL(u); } catch (e) { return '網址的格式不對，應該像 https://你的電腦.xxxx.ts.net/sing' + HOW; }
    if (!/^https?:$/.test(p.protocol)) return '網址要是 https:// 開頭' + HOW;
    var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(p.hostname);
    if (p.protocol === 'http:' && location.protocol === 'https:' && !local) {
      return '網址是 http:// 開頭，App 是 https 的網頁，手機會直接擋掉這種連線。請在服務那台電腦執行 sudo warmth-sing tailscale，改填它給的 https:// 網址。';
    }
    if (p.username || p.password) return '網址裡不要放帳號密碼，密碼填在下面「服務密碼」那一格。';
    return '';
  }
  function fromStatus(st, data, path) {
    var m = data && typeof data === 'object' && typeof data.error === 'string' ? data.error : '';
    if (st === 401) return bad('服務密碼不對：到「我的 → 連線與服務 → 唱歌服務」重新填。忘了的話，在服務那台電腦執行 sudo warmth-sing password --show 看。', 'auth');
    if (m) return bad(m, st === 404 ? 'notfound' : st === 409 ? 'busy' : 'srv');
    if (st === 404) return bad(/^\/health/.test(path) ? '這個網址有回應，但不是唱歌服務。網址最後應該是 /sing' + HOW : '唱歌服務找不到這個東西（可能已經被刪掉了）。', 'notfound');
    if (st === 502 || st === 503 || st === 504) return bad('連到那台電腦了，但唱歌服務沒有在跑：在那台電腦執行 sudo warmth-sing start（或 sudo warmth-sing status 看看）。', 'down');
    if (st === 413) return bad('檔案太大了，唱歌服務收不下。', 'big');
    return bad('唱歌服務出錯了（' + st + '）。稍後再試；一直這樣的話，在那台電腦執行 sudo warmth-sing logs 看原因。', 'srv');
  }
  var NET = '連不到唱歌服務。請確認：① 那台電腦開著、服務在跑（在那台電腦執行 sudo warmth-sing status）；② 手機的 Tailscale 有打開、登入同一個帳號；③ 網址照 sudo warmth-sing url 給的填。';

  // ---------- 送請求（XHR：上傳大檔時看得到進度，也可以取消） ----------
  function req(path, o) {
    o = o || {};
    var c = o.cfg || cfg(), prob = urlProblem(c.url);
    if (prob) return Promise.reject(bad(prob, 'url'));
    if (!c.token) return Promise.reject(bad('還沒填服務密碼：到「我的 → 連線與服務 → 唱歌服務」填。', 'auth'));
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest(), done = false;
      function fin(f, v) { if (done) return; done = true; if (o.signal) o.signal.removeEventListener('abort', ab); f(v); }
      function ab() { try { x.abort(); } catch (e) { /* 略過 */ } fin(rej, bad('已取消', 'abort')); }
      x.open(o.method || (o.body ? 'POST' : 'GET'), c.url + path, true);
      x.setRequestHeader('Authorization', 'Bearer ' + c.token);
      x.responseType = o.blob ? 'blob' : 'text';
      x.timeout = o.timeout || 0;
      if (o.onUp && x.upload) x.upload.onprogress = function (e) { if (e.lengthComputable) o.onUp(e.loaded / e.total); };
      x.onload = function () {
        if (o.blob && x.status >= 200 && x.status < 300) return fin(res, { blob: x.response, sec: +x.getResponseHeader('x-duration') || 0, mime: x.getResponseHeader('content-type') || '' });
        var finish = function (txt) {
          var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }
          if (x.status >= 200 && x.status < 300) return fin(res, data);
          fin(rej, fromStatus(x.status, data, path));
        };
        if (o.blob && x.response && x.response.text) x.response.text().then(finish, function () { finish(''); });
        else finish(x.responseText);
      };
      x.onerror = function () { fin(rej, bad(NET, 'net')); };
      x.ontimeout = function () { fin(rej, bad('唱歌服務太久沒回應：那台電腦可能睡著了，或網路太慢。', 'net')); };
      if (o.signal) { if (o.signal.aborted) return ab(); o.signal.addEventListener('abort', ab); }
      x.send(o.body || null);
    });
  }

  function health(c) { return req('/health', { cfg: c, timeout: 12000 }); }
  // 一句話說明這台服務能做什麼
  function healthLine(h) {
    if (!h) return '';
    var g = h.gpu || {}, can = h.can_train ? '可以唱歌、可以練聲音' : h.can_sing ? '可以唱歌（這台不能練聲音，要用匯入的模型）' : '還不能唱（模型還沒裝好）';
    return (h.mock ? '測試模式 · ' : '') + (g.cuda && g.name ? g.name + (g.vram_gb ? '（' + g.vram_gb + ' GB）' : '') : '沒有顯示卡（CPU，比較慢）') + ' · ' + can;
  }

  // 等一件工作做完：每隔幾秒問一次，onTick(job) 更新畫面；signal 停止等待（不會取消服務上的工作）
  function wait(jid, onTick, signal, every) {
    return new Promise(function (res, rej) {
      var fails = 0, t = 0;
      function stop() { clearTimeout(t); rej(bad('已停止等待', 'abort')); }
      if (signal) { if (signal.aborted) return stop(); signal.addEventListener('abort', stop); }
      (function tick() {
        req('/jobs/' + encodeURIComponent(jid), { timeout: 15000, signal: signal }).then(function (j) {
          fails = 0;
          if (onTick) try { onTick(j); } catch (e) { /* 畫面的事 */ }
          if (j.state === 'done' || j.state === 'error' || j.state === 'canceled') { if (signal) signal.removeEventListener('abort', stop); return res(j); }
          t = setTimeout(tick, (typeof every === 'function' ? every() : every) || 1500);
        }, function (e) {
          if (e.code === 'abort') return;
          // 網路一時斷掉：再等一下；連續斷很多次才說出來（工作還在服務上跑）
          if ((e.code === 'net' || e.code === 'down') && ++fails < 8) { if (onTick) try { onTick(null, e); } catch (er) { /* 略過 */ } t = setTimeout(tick, 4000); return; }
          if (signal) signal.removeEventListener('abort', stop);
          rej(e);
        });
      })();
    });
  }
  function cancel(jid) { return req('/jobs/' + encodeURIComponent(jid) + '/cancel', { method: 'POST', timeout: 15000 }); }
  function result(jid) { return req('/jobs/' + encodeURIComponent(jid) + '/result', { blob: true }); }
  function forget(jid) { return req('/jobs/' + encodeURIComponent(jid), { method: 'DELETE', timeout: 15000 }).catch(function () { return null; }); }

  // ---------- 每位角色的聲音 ----------
  function voices() { return jget(K_VO, {}); }
  function voiceOf(cid) { var v = voices()[cid]; return v && v.id ? v : null; }
  function setVoice(cid, v) {
    var all = voices();
    if (v) all[cid] = Object.assign({ at: Date.now(), src: cfg().url }, v); else delete all[cid];
    jset(K_VO, all);
    try { window.dispatchEvent(new CustomEvent('warmth:sing-voice', { detail: { cid: cid } })); } catch (e) { /* 略過 */ }
  }

  // ---------- 還沒唱完的歌 ----------
  function pending() { return jget(K_PEND, {}); }
  function setPending(jid, o) {
    var all = pending();
    if (o) all[jid] = o; else delete all[jid];
    // 太舊的（三天前送出的）就不等了
    Object.keys(all).forEach(function (k) { if (!all[k] || Date.now() - (+all[k].at || 0) > 3 * 864e5) delete all[k]; });
    jset(K_PEND, all);
  }

  function fmtSec(s) { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function fmtEta(s) {
    s = Math.round(+s || 0);
    if (!s) return '';
    if (s < 60) return '大約再 ' + Math.max(5, Math.round(s / 5) * 5) + ' 秒';
    if (s < 3600) return '大約再 ' + Math.round(s / 60) + ' 分鐘';
    return '大約再 ' + (Math.round(s / 360) / 10) + ' 小時';
  }
  function jobLine(j) {
    if (!j) return '';
    if (j.state === 'queued') return '排隊中' + (j.queue_pos > 1 ? '（前面還有 ' + (j.queue_pos - 1) + ' 件）' : '');
    if (j.state === 'running') return (j.stage || '處理中') + (j.eta_sec ? ' · ' + fmtEta(j.eta_sec) : '');
    if (j.state === 'done') return '完成了';
    if (j.state === 'canceled') return '取消了';
    return j.error || '失敗了';
  }

  window.YWSingSvc = {
    DOC: DOC, cfg: cfg, save: save, configured: configured, normURL: normURL, urlProblem: urlProblem,
    req: req, health: health, healthLine: healthLine, wait: wait, cancel: cancel, result: result, forget: forget,
    voices: voices, voiceOf: voiceOf, setVoice: setVoice, pending: pending, setPending: setPending,
    fmtSec: fmtSec, fmtEta: fmtEta, jobLine: jobLine
  };
})();
