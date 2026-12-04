/* WARMTH OS 主畫面：App 資料庫（os/home-library.js，在 adapters.js 之後載入）
   主畫面右上角的放大鏡 → 整頁玻璃面板：搜尋＋依用途分好類的所有 App（聊天與社交、生活、世界與遊戲、創作與回憶、系統）。
   主畫面原本的排列（頁面、資料夾、自己拖過的位置）完全不動；這裡只是「找得到」的另一個入口。
   圖示用主畫面同一份 App 清單（inst.A）的名字、連結與圖形。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;
  var GROUPS = [
    ['social', '聊天與社交', ['chat', 'moments', 'mail', 'sms', 'forum', 'library', 'buddy']],
    ['life', '生活', ['me', 'mood', 'cycle', 'diary', 'notes', 'clock', 'ledger', 'eats', 'wallet', 'store', 'closet']],
    ['world', '世界與遊戲', ['neon', 'map', 'wander', 'space', 'roundtable', 'debate', 'werewolf', 'boardclub', 'tycoon', 'gamecreator']],
    ['create', '創作與回憶', ['photos', 'camera', 'music', 'paint', 'embroidery', 'gallery', 'memory', 'anima']],
    ['system', '系統', ['settings', 'connect']]
  ];
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function solid(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return c || '#CFE0FF'; var p = m[1].split(','); return 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')'; }

  W.adapt('Home', function (inst) {
    var root = W.root();
    if (!root || !inst || !inst.A || root.__hl) return;
    root.__hl = true;
    css();
    var A = inst.A;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'hl-btn'; btn.setAttribute('aria-label', '搜尋 App（App 資料庫）');
    btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>';
    root.appendChild(btn);

    var pane = document.createElement('div');
    pane.className = 'hl-pane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-label', 'App 資料庫'); pane.hidden = true;
    root.appendChild(pane);

    function tile(id) {
      var a = A[id]; if (!a || !a.href) return '';
      var col = solid(a.glow);
      return '<button type="button" class="hl-app" data-id="' + id + '" data-n="' + esc(a.n) + '"><span class="hl-ic" style="--c:' + col + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(a.d || '') + '"/></svg></span><b>' + esc(a.n) + '</b></button>';
    }
    function build() {
      var used = {}, html = '<div class="hl-top"><label class="hl-q"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input type="search" placeholder="搜尋 App" enterkeyhint="search" autocomplete="off"></label><button type="button" class="hl-close">完成</button></div><div class="hl-scroll">';
      GROUPS.forEach(function (g) {
        var t = g[2].map(function (id) { used[id] = 1; return tile(id); }).join('');
        if (t) html += '<section class="hl-g" data-g="' + g[0] + '"><h4>' + g[1] + '</h4><div class="hl-grid">' + t + '</div></section>';
      });
      var rest = Object.keys(A).filter(function (id) { return !used[id] && A[id] && A[id].href && !/^tel:/.test(A[id].href); }).map(tile).join('');
      if (rest) html += '<section class="hl-g" data-g="other"><h4>其他</h4><div class="hl-grid">' + rest + '</div></section>';
      html += '<p class="hl-none">找不到這個 App</p></div>';
      pane.innerHTML = html;
      pane.querySelector('input').addEventListener('input', filter);
    }
    function filter() {
      var q = pane.querySelector('input').value.trim().toLowerCase(), any = false;
      Array.prototype.forEach.call(pane.querySelectorAll('.hl-g'), function (g) {
        var n = 0;
        Array.prototype.forEach.call(g.querySelectorAll('.hl-app'), function (b) { var on = !q || b.getAttribute('data-n').toLowerCase().indexOf(q) >= 0; b.hidden = !on; if (on) n++; });
        g.hidden = !n; if (n) any = true;
      });
      pane.querySelector('.hl-none').classList.toggle('on', !any);
    }
    function open() { build(); pane.hidden = false; void pane.offsetWidth; pane.classList.add('on'); }
    function close() { pane.classList.remove('on'); setTimeout(function () { if (!pane.classList.contains('on')) pane.hidden = true; }, 320); }
    btn.addEventListener('click', open);
    pane.addEventListener('click', function (e) {
      if (e.target.closest('.hl-close')) { close(); return; }
      var b = e.target.closest('.hl-app'); if (!b) return;
      var a = A[b.getAttribute('data-id')]; if (!a) return;
      close();
      setTimeout(function () { if (W.go) W.go(a.href, b); else location.href = a.href; }, 60);
    });
    document.addEventListener('wos:shown', function () { if (!pane.hidden) close(); });
  });

  function css() {
    if (document.getElementById('hl-css')) return;
    var s = document.createElement('style');
    s.id = 'hl-css';
    s.textContent = [
      '.hl-btn{position:absolute;right:18px;top:42px;z-index:30;width:34px;height:34px;border:0;border-radius:17px;display:flex;align-items:center;justify-content:center;color:#DCE6FF;cursor:pointer;',
      ' background:linear-gradient(rgba(255,255,255,.14),rgba(255,255,255,.04));-webkit-backdrop-filter:blur(16px) saturate(1.5);backdrop-filter:blur(16px) saturate(1.5);box-shadow:inset 0 0 0 1px rgba(220,230,255,.22),0 8px 18px -8px rgba(0,0,0,.6)}',
      '.hl-btn:active{transform:scale(.92)}',
      '.hl-pane{position:absolute;left:0;top:0;width:100%;height:100%;z-index:60;box-sizing:border-box;padding:52px 14px 24px;display:flex;flex-direction:column;color:#EAF1FF;opacity:0;transform:translateY(24px) scale(.98);transition:opacity .28s ease,transform .36s cubic-bezier(.2,.9,.2,1);',
      ' background:linear-gradient(180deg,rgba(14,20,46,.55),rgba(8,12,30,.78));-webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6)}',
      '.hl-pane.on{opacity:1;transform:none}',
      '.hl-top{display:flex;align-items:center;gap:10px}',
      '.hl-q{flex:1;display:flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:20px;color:#9FB0D6;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(220,230,255,.16)}',
      '.hl-q input{flex:1;min-width:0;border:0;outline:0;background:none;color:#fff;font:500 15px/1 -apple-system,"PingFang TC",sans-serif;-webkit-appearance:none;appearance:none}',
      '.hl-q input::placeholder{color:#8B9BC2}.hl-q input::-webkit-search-cancel-button{display:none}',
      '.hl-close{flex:none;border:0;background:none;color:#BFD3FF;font:700 14px/1 -apple-system,"PingFang TC",sans-serif;padding:8px 2px;cursor:pointer}',
      '.hl-scroll{flex:1;min-height:0;overflow-y:auto;margin:12px -14px 0;padding:0 14px 20px;scrollbar-width:none}.hl-scroll::-webkit-scrollbar{display:none}',
      '.hl-g{margin-top:12px;padding:12px 8px 6px;border-radius:24px;background:linear-gradient(rgba(255,255,255,.08),rgba(255,255,255,.02) 80px),rgba(30,42,86,.35);box-shadow:inset 0 0 0 1px rgba(200,215,255,.12),inset 0 1px 0 rgba(255,255,255,.1)}',
      '.hl-g h4{margin:0 0 8px 8px;font-size:12.5px;font-weight:800;letter-spacing:.12em;color:#AFC0E8}',
      '.hl-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 0}',
      '.hl-app{display:flex;flex-direction:column;align-items:center;gap:6px;padding:6px 0 8px;border:0;background:none;color:#E6EDFF;cursor:pointer;border-radius:16px}',
      '.hl-app:active{background:rgba(255,255,255,.08)}',
      '.hl-ic{width:54px;height:54px;border-radius:17px;display:flex;align-items:center;justify-content:center;color:var(--c);',
      ' background:linear-gradient(160deg,rgba(255,255,255,.2),rgba(255,255,255,.04) 60%),rgba(40,52,100,.55);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2),inset 0 -8px 16px rgba(0,0,0,.18),0 10px 18px -10px rgba(0,0,0,.7)}',
      '.hl-ic svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 6px var(--c))}',
      '.hl-app b{max-width:78px;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.hl-app[hidden],.hl-g[hidden]{display:none}',
      '.hl-none{display:none;margin:40px 0;text-align:center;font-size:13px;color:#8B9BC2}.hl-none.on{display:block}',
      '@media (prefers-reduced-motion:reduce){.hl-pane{transition:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }
})();
