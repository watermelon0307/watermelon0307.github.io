/* 營運方送的禮物（主畫面最上層）
   營運後台「贈送」送出的禮物（虹幣、會員 N 天、日卡）：登入後打開 App、或回到 App 時問一次後端（GET /llm/gifts），
   有還沒領的就跳一張禮物卡。按「收下」才入帳（POST /llm/gifts/claim；後端同一份只給領一次），按「等一下再說」下次打開會再出現。
   贈品都是 App 內的權益：虹幣是「贈送虹幣」，不能提現、不能換成現金。
   不會蓋在開機遮罩、開場、登入、官方公告、內測歡迎卡上面（跟 yw-notice.js 用一樣的判斷）。
   後端：supabase/migrations/20261226_warmth_ops_monitor_gifts.sql；還沒開通時什麼都不顯示。
   window.YWGift：check()（馬上問一次）、open(list)、tierName(id) */
(function () {
  'use strict';
  var W = window;
  if (W.YWGift) return;
  try { if (W.top !== W) return; } catch (e) { return; }

  var TIER = { lite: '晨曦', plus: '微光', twilight: '暮光', premium: '星語', pro: '星環', infinity: '無垠' };
  function cfg() { return W.YOWEN_AUTH_CONFIG || {}; }
  function base() { var u = String(cfg().supabaseUrl || '').replace(/\/+$/, ''); return u ? u + '/functions/v1/llm' : ''; }
  function storedToken() {
    try { var s = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null'); var t = s && (s.access_token || (s.currentSession && s.currentSession.access_token)); return t ? String(t) : ''; } catch (e) { return ''; }
  }
  function token() {
    try { var Y = W.YowenID; if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).then(function (t) { return t || storedToken(); }, storedToken); } catch (e) { /* 略過 */ }
    return Promise.resolve(storedToken());
  }
  function call(path, body) {
    return token().then(function (tk) {
      if (!tk || !base()) return null;
      return W.fetch(base() + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tk }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, status: r.status, j: j || {} }; }); });
    });
  }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nf(n) { return Number(n || 0).toLocaleString('en-US'); }
  function what(g) {
    var l = [];
    if (g.coins > 0) l.push(nf(g.coins) + ' 贈送虹幣');
    if (g.member_tier) l.push((TIER[g.member_tier] || g.member_tier) + '會員 ' + g.member_days + ' 天');
    if (g.pass_tier) l.push((TIER[g.pass_tier] || g.pass_tier) + '日卡（24 小時）');
    return l.join('＋');
  }
  function until(t) { var d = new Date(t); return isNaN(d) ? '' : (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }

  // ---------- 畫面 ----------
  var CSS = '#ywgift{position:fixed;inset:0;z-index:2147483050;display:flex;align-items:center;justify-content:center;padding:18px;font:400 14px/1.7 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6}' +
    '#ywgift .dim{position:absolute;inset:0;background:radial-gradient(60% 40% at 50% 35%,rgba(205,181,138,.18),transparent 70%),rgba(4,7,14,.82)}' +
    '#ywgift .cd{position:relative;box-sizing:border-box;width:min(360px,100%);max-height:calc(100dvh - 36px);overflow:auto;padding:26px 20px 18px;border-radius:28px;text-align:center;background:linear-gradient(180deg,#1B2236,#121827);box-shadow:inset 0 0 0 1px rgba(205,181,138,.32),0 30px 80px -20px rgba(0,0,0,.7)}' +
    '#ywgift .bx{width:64px;height:64px;margin:0 auto 10px;border-radius:20px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#F6EBD0,#CDB58A);color:#3A2A10}' +
    '#ywgift small{display:block;font-size:11px;letter-spacing:.3em;color:#CDB58A}#ywgift h2{margin:4px 0 6px;font:600 20px/1.4 "Noto Serif TC",serif;letter-spacing:.08em;color:#F6EBD0}' +
    '#ywgift .what{margin:12px 0 6px;padding:12px;border-radius:16px;font-size:17px;font-weight:700;color:#F6EBD0;background:rgba(205,181,138,.1);box-shadow:inset 0 0 0 1px rgba(205,181,138,.25)}' +
    '#ywgift .msg{margin:10px 0 4px;font-size:14.5px;color:#DCE3F0;white-space:pre-wrap;word-break:break-word}#ywgift .fine{margin:8px 0 0;font-size:12px;color:#93A0B8}' +
    '#ywgift .err{margin:10px 0 0;font-size:13px;color:#F0A39A}#ywgift .done{margin:10px 0 0;font-size:14px;color:#9FE0C4;font-weight:700}' +
    '#ywgift button{display:block;width:100%;min-height:48px;margin-top:10px;border:0;border-radius:24px;font:700 15px inherit;font-family:inherit;letter-spacing:.12em;cursor:pointer}' +
    '#ywgift .pri{color:#14110A;background:linear-gradient(120deg,#F6EBD0,#CDB58A)}#ywgift .pri:disabled{opacity:.6;cursor:default}' +
    '#ywgift .ghost{color:#C9D3E6;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}' +
    '#ywgift button:focus-visible{outline:2px solid #F6EBD0;outline-offset:3px}';
  var list = [], idx = 0, el = null;
  function open(l) {
    list = (l || []).slice(); idx = 0;
    if (!list.length || document.getElementById('ywgift')) return;
    if (!document.getElementById('ywgift-css')) { var st = document.createElement('style'); st.id = 'ywgift-css'; st.textContent = CSS; document.head.appendChild(st); }
    el = document.createElement('div'); el.id = 'ywgift'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ywgift-t');
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    document.body.appendChild(el);
    draw();
  }
  function draw(state, msg) {
    var g = list[idx]; if (!g || !el) return;
    el.innerHTML = '<div class="dim"></div><div class="cd"><div class="bx" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5S10.5 3.5 8 3.8 6.6 7.5 12 7.5zM12 7.5s1.5-4 4-3.7 1.4 3.7-4 3.7z"/></svg></div>' +
      '<small>WARMTH · GIFT' + (list.length > 1 ? '　' + (idx + 1) + ' / ' + list.length : '') + '</small><h2 id="ywgift-t">餘溫送你一份禮物</h2>' +
      '<div class="what">' + esc(what(g)) + '</div>' + (g.message ? '<p class="msg">「' + esc(g.message) + '」</p>' : '') +
      '<p class="fine">' + (g.expires_at ? '請在 ' + until(g.expires_at) + ' 前收下。' : '') + '這是 App 裡的權益，不能換成現金。</p>' +
      (state === 'done' ? '<p class="done" role="status">收下了！' + (g.coins > 0 ? '虹幣已經放進錢包。' : '已經開通。') + '</p>' : '') +
      (state === 'err' ? '<p class="err" role="alert">' + esc(msg) + '</p>' : '') +
      (state === 'done' ? '<button type="button" class="pri" data-g="next">' + (idx + 1 < list.length ? '看下一份' : '好') + '</button>'
        : '<button type="button" class="pri" data-g="claim"' + (state === 'busy' ? ' disabled' : '') + '>' + (state === 'busy' ? '收下中…' : '收下') + '</button><button type="button" class="ghost" data-g="later">等一下再說</button>') + '</div>';
    var b = el.querySelector('.pri'); try { b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function close() { if (el) { el.remove(); el = null; } }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-g]'); if (!b) return;
    var a = b.getAttribute('data-g'), g = list[idx];
    if (a === 'later') { close(); return; }
    if (a === 'next') { idx++; if (idx < list.length) draw(); else close(); return; }
    if (a === 'claim' && g) {
      draw('busy');
      call('/gifts/claim', { id: g.id }).then(function (r) {
        if (!r) { draw('err', '要先登入才能收下'); return; }
        if (r.ok) { draw('done'); try { W.dispatchEvent(new CustomEvent('yw-gift-claimed', { detail: { gift: g, already: !!r.j.already } })); } catch (er) { /* 略過 */ } return; }
        if (r.status === 410 || r.status === 400) { draw('err', (r.j && r.j.error) || '這份禮物已經不能領了'); list.splice(idx, 1); setTimeout(function () { if (idx < list.length) draw(); else close(); }, 2400); return; }
        draw('err', '沒有收下成功，等一下再試一次');
      }, function () { draw('err', '連不上，等一下再試一次'); });
    }
  }

  // ---------- 什麼時候問 ----------
  function blocked() {
    var h = document.documentElement.classList;
    if (h.contains('wos-boot') || h.contains('wos-dreaming')) return true;
    if (document.getElementById('wos-splash') || document.getElementById('ywlock') || document.querySelector('.wos-opening.front, .yid-gate, .wos-beta')) return true;
    if (document.getElementById('ywn') || document.getElementById('ywcn')) return true;    // 官方公告、聊天告知還開著：等它關掉
    var os = W.WarmthOS;
    if (os && h.contains('wos-on') && os.homeReady === false) return true;
    return false;
  }
  var askedAt = 0, waitN = 0;
  function check(force) {
    if (!base() || el) return Promise.resolve([]);
    if (!force && Date.now() - askedAt < 10 * 60000) return Promise.resolve([]);   // 同一次打開最多 10 分鐘問一次
    askedAt = Date.now();
    return call('/gifts').then(function (r) {
      if (r === null) { askedAt = 0; setTimeout(function () { check(false); }, 15000); return []; }   // 還沒登入：登入之後再問
      var l = r && r.ok && Array.isArray(r.j.list) ? r.j.list : [];
      if (l.length) show(l);
      return l;
    }, function () { return []; });
  }
  function show(l) {
    if (blocked() && waitN++ < 120) { setTimeout(function () { show(l); }, 1000); return; }
    waitN = 0; open(l);
  }
  setTimeout(function () { check(true); }, 4000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(false); });

  W.YWGift = { check: check, open: open, tierName: function (t) { return TIER[t] || t; } };
})();
