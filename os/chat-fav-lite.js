/* WARMTH OS 聊天：沒有連上後端時的長按選單（收藏、複製）
   - 連上後端時用的是 chat-menu.js（表情回應、重說、版本……），那份需要伺服器；這份只在離線／示範模式載入。
   - 手機長按約 450ms（手指移動超過 10px 或捲動就取消）、電腦按右鍵都會打開。
   - 收藏寫進 favorites.js 的 store（localStorage「warmth.favorites.v1」），收藏夾和時鐘事件都讀得到。 */
(function () {
  'use strict';
  var root = document;
  if (window.__ywFavLite) return; window.__ywFavLite = true;
  function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }

  function css() {
    if (document.getElementById('xfl-css')) return;
    var s = document.createElement('style'); s.id = 'xfl-css';
    s.textContent =
      '.xfl-pressing{transform:scale(.97);transition:transform .25s}' +
      '.xfl-ov{position:fixed;inset:0;z-index:9000;background:rgba(6,9,16,.32);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);animation:xflIn .18s ease-out}' +
      '.xfl-m{position:fixed;min-width:168px;padding:6px;border-radius:16px;background:rgba(28,34,48,.72);-webkit-backdrop-filter:blur(28px) saturate(1.4);backdrop-filter:blur(28px) saturate(1.4);' +
      'box-shadow:0 18px 40px rgba(0,0,0,.35),inset 0 0 0 1px rgba(255,255,255,.14);color:#E8EDF6;font:500 14px/1.2 "Noto Sans TC",system-ui,sans-serif;animation:xflPop .22s cubic-bezier(.2,.9,.3,1.2)}' +
      '.xfl-m button{display:flex;align-items:center;gap:10px;width:100%;padding:11px 12px;border:0;border-radius:11px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}' +
      '.xfl-m button:active,.xfl-m button:hover{background:rgba(255,255,255,.1)}' +
      '.xfl-m svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;opacity:.85}' +
      '.xfl-m .fv svg{stroke:#E3A3A8}' +
      '.xfl-pv{max-width:220px;padding:8px 12px 10px;font-size:12px;line-height:1.45;color:#9AAAC3;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:4px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}' +
      '.xfl-toast{position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9001;padding:9px 16px;border-radius:20px;background:rgba(20,26,40,.82);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);color:#E8EDF6;font:500 13px "Noto Sans TC",system-ui,sans-serif;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);animation:xflIn .2s}' +
      '@keyframes xflIn{from{opacity:0}}@keyframes xflPop{from{opacity:0;transform:scale(.9)}}';
    document.head.appendChild(s);
  }
  var IC = {
    fav: '<svg viewBox="0 0 24 24"><path d="M12 20.3s-7.4-4.6-7.4-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.4 2.6c0 5.5-7.4 10.1-7.4 10.1z"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>'
  };

  function bubbleOf(e) {
    var t = e.target && e.target.closest && e.target.closest('.xp-bub');
    if (!t || t.closest('.xfl-ov')) return null;
    return t;
  }
  function textOf(b) {
    var o = b.querySelector('.xs-orig');
    if (o) return o.textContent.trim();
    var c = b.cloneNode(true);
    c.querySelectorAll('.cr-im,.cr-tail,[aria-hidden="true"]').forEach(function (x) { x.remove(); });
    return c.textContent.replace(/\s+\n/g, '\n').trim();
  }
  function charName(b) {
    var row = b.closest('.cr-their'), n = row && row.querySelector('.cr-name');
    if (n && n.textContent.trim()) return n.textContent.trim();
    var card = document.querySelector('[aria-label^="查看 "][aria-label$=" 的資料卡"]');
    if (card) return card.getAttribute('aria-label').replace(/^查看 | 的資料卡$/g, '');
    var any = document.querySelector('.cr-their .cr-name');
    return any ? any.textContent.trim() : '';
  }

  function toast(msg) {
    var t = document.createElement('div'); t.className = 'xfl-toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 320); }, 1800);
  }
  function close() { var o = document.querySelector('.xfl-ov'); if (o) o.remove(); }

  function open(b, x, y) {
    css(); close();
    var txt = textOf(b); if (!txt) return;
    var mine = !!b.closest('.cr-mine'), name = charName(b);
    var ov = document.createElement('div'); ov.className = 'xfl-ov';
    var m = document.createElement('div'); m.className = 'xfl-m'; m.setAttribute('role', 'menu');
    m.innerHTML = '<div class="xfl-pv"></div>' +
      '<button type="button" class="fv" role="menuitem" data-k="fav">' + IC.fav + '<span></span></button>' +
      '<button type="button" role="menuitem" data-k="copy">' + IC.copy + '<span></span></button>';
    m.querySelector('.xfl-pv').textContent = txt;
    m.querySelector('[data-k=fav] span').textContent = T('chat.menu.fav', '收藏');
    m.querySelector('[data-k=copy] span').textContent = T('chat.menu.copy', '複製');
    ov.appendChild(m); document.body.appendChild(ov);
    var W = window.innerWidth, H = window.innerHeight, r = m.getBoundingClientRect();
    m.style.left = Math.max(10, Math.min(W - r.width - 10, x - r.width / 2)) + 'px';
    m.style.top = Math.max(10, Math.min(H - r.height - 10, y + 12)) + 'px';
    ov.addEventListener('click', function (e) {
      var k = e.target.closest && e.target.closest('[data-k]');
      if (!k) { close(); return; }
      k = k.getAttribute('data-k');
      if (k === 'fav') {
        var F = window.WarmthFavorites;
        var ok = F && F.add({ text: txt, from: mine ? 'me' : 'char', charId: name, charName: name, at: Date.now() });
        toast(ok ? T('chat.menu.faved', '已收藏，在「收藏夾」可以看到') : F ? F.lastError || T('chat.menu.faved.dup', '這則已經收藏過了') : T('chat.menu.fav.wait', '收藏夾還沒載入，再試一次'));
      } else if (k === 'copy') {
        var done = function () { toast(T('chat.menu.copied', '已複製')); };
        try { navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); done(); }); } catch (er) { fallbackCopy(txt); done(); }
      }
      close();
    });
  }
  function fallbackCopy(t) {
    var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select();
    try { document.execCommand('copy'); } catch (e) { /* 略過 */ } a.remove();
  }

  // 收藏已存在的同一則：favorites.js 用 text+charId+at 判斷重複，這裡 at 是收藏當下；再擋一次同文字同角色
  if (window.WarmthFavorites && !window.WarmthFavorites.__liteDup) {
    var F0 = window.WarmthFavorites, add0 = F0.add;
    F0.add = function (rec) {
      F0.lastError = "";
      if (rec && !rec.messageId && F0.list({ charId: rec.charId }).some(function (x) { return x.text === String(rec.text || '') && x.from === (rec.from === 'me' ? 'me' : 'char'); })) return null;
      return add0(rec);
    };
    F0.__liteDup = true;
  }

  // ---------- 長按偵測 ----------
  var press = null, suppressUntil = 0;
  function end() { if (press) { clearTimeout(press.t); press.el.classList.remove('xfl-pressing'); press = null; } }
  root.addEventListener('pointerdown', function (e) {
    if (e.button && e.button !== 0) return;
    var b = bubbleOf(e); if (!b) return;
    var x = e.clientX, y = e.clientY;
    press = { el: b, x: x, y: y, t: setTimeout(function () {
      if (!press || press.el !== b) return;
      end(); suppressUntil = Date.now() + 700;
      try { if (navigator.vibrate) navigator.vibrate(10); } catch (er) { /* 略過 */ }
      open(b, x, y);
    }, 450) };
    b.classList.add('xfl-pressing');
  }, true);
  root.addEventListener('pointermove', function (e) { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) end(); }, true);
  root.addEventListener('pointerup', end, true);
  root.addEventListener('pointercancel', end, true);
  root.addEventListener('scroll', end, true);
  // 長按後放開的那次 click（原本是「引用」）吞掉
  root.addEventListener('click', function (e) { if (suppressUntil > Date.now() && bubbleOf(e)) { e.stopPropagation(); e.preventDefault(); } }, true);
  root.addEventListener('contextmenu', function (e) {
    var b = bubbleOf(e); if (!b) return;
    e.preventDefault(); end(); suppressUntil = Date.now() + 400;
    open(b, e.clientX, e.clientY);
  });
  // iOS 長按會跳出系統的選字／放大鏡，泡泡上關掉
  css();
  var st = document.createElement('style'); st.textContent = '.xp-bub{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'; document.head.appendChild(st);
})();
