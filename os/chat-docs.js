/* 聊天裡的檔案卡：TA 做好或改好的檔案（訊息的 meta.action.type = 'docfile'，由 os/ws-tools.js 存工作區後送出）
   點開 → 看內容、下載、到虛擬檔案打開；.html 可以到 應用中心的沙盒裡執行。畫面沿用 chat-files.css 的檔案卡，預覽用 os/work-files.js（用到才載入）。 */
(function () {
  'use strict';
  if (window.YWChatDocs) return;
  window.YWChatDocs = true;
  var here = (document.currentScript && document.currentScript.src) || location.href, W = window.WOS, loading = null;
  if (!W || !W.adapt) return;
  function kit() {
    if (window.YWWork) return Promise.resolve(window.YWWork);
    return loading || (loading = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = new URL('work-files.js', here).href;
      s.onload = function () { loading = null; window.YWWork ? ok(window.YWWork) : no(new Error('文件工具沒有載入，請再試一次')); };
      s.onerror = function () { loading = null; s.remove(); no(new Error('文件工具載入失敗，請確認網路後再試一次')); };
      document.head.appendChild(s);
    }));
  }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function size(n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; }
  function ext(n) { var m = /\.([a-z0-9]{1,8})$/i.exec(String(n || '')); return m ? m[1].toLowerCase() : 'txt'; }
  function tone(n) { var e = ext(n); return e === 'pdf' ? 'pdf' : e === 'docx' ? 'word' : /^(xlsx|csv)$/.test(e) ? 'sheet' : /^(html?|json|js|css|xml|ya?ml)$/.test(e) ? 'code' : 'text'; }
  var DOC = 'M6.5 3.5H14l4.5 4.5v12.5h-12zM14 3.5V8h4.5M9 12.5h6M9 16h4.5';

  W.adapt('Main', function (inst) {
    var root = W.root();
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xdoc || !root || !W.live) return;
    inst.__xdoc = true;
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = (inst.state.threads && inst.state.threads[who]) || [];
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          if (vm && list[i] && list[i].icon === 'file') vm.sysIc = DOC;
          var cd = vm && list[i] && list[i].card;
          if (!cd || cd.kind !== 'docfile') return;
          Object.assign(vm, { xCardCls: 'xf-file xf-k-' + tone(cd.name), xCardIc: DOC, xCardArt: '', xCardT: cd.name || '檔案', xCardS: ext(cd.name).toUpperCase() + (cd.bytes ? ' · ' + size(cd.bytes) : ''),
            xCardF: (cd.act === 'edit' ? '改好了' : 'AI 產生') + ' · 點開看內容', xCardAria: (cd.act === 'edit' ? '改好的檔案：' : '做好的檔案：') + (cd.name || '') + '，AI 產生，點開看內容' });
        });
      } catch (e) { console.warn('[chat-docs]', e); }
      return v;
    };
    function open(cd) {
      var X = inst.__xmApi;
      if (!X) { flash('還在載入，等一下再試'); return; }
      var row = null, view = null, html = /^html?$/.test(ext(cd.name));
      var el = X.openSheet('<div class="xm-peek xf-peek"><b>' + esc(cd.name) + '</b><p>AI 產生，請自己核對內容</p></div><div class="xf-in xd-in"><div class="xf-body xf-scroll"><p class="xf-tip" role="status">正在讀…</p></div>' +
        (html ? '<div class="xm-row"><button type="button" class="xm-btn" data-xm="xd-run" disabled>在沙盒裡執行</button></div>' : '') +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="xd-go">到檔案打開</button><button type="button" class="xm-btn p" data-xm="xd-save" disabled>下載</button></div></div>', '檔案：' + (cd.name || ''), function (k, b) {
          if (k === 'xd-go') { try { sessionStorage.setItem('warmth.files.open', JSON.stringify({ id: cd.id, owner: W.draftOwner ? W.draftOwner() : '', at: Date.now() })); } catch (e) { /* 只打開檔案頁 */ } X.closeSheet(); W.go('Files.html', b); return; }
          if (!row) return;
          if (k === 'xd-run') { try { sessionStorage.setItem('warmth.applab.open', JSON.stringify({ name: row.title, code: view.text, at: Date.now() })); } catch (e) { flash('這份檔案太大，沒辦法帶過去'); return; } X.closeSheet(); W.go('Market.html#make', b); return; }
          if (k === 'xd-save') { b.disabled = true; kit().then(function (K) { return K.blob(row, get).then(function (x) { K.save(row.title, x); }); }).catch(function (e) { flash('沒有下載：' + ((e && e.message) || '請再試一次')); }).then(function () { b.disabled = false; }); }
        });
      var body = el.querySelector('.xf-body');
      Promise.all([kit(), W.api('/api/core/files/' + encodeURIComponent(cd.id))]).then(function (r) {
        if (r[1].removed != null) throw Object.assign(new Error('gone'), { status: 404 });
        row = r[1]; return r[0].preview(row, get);
      }).then(function (p) {
        if (!body.isConnected) { if (p.image) URL.revokeObjectURL(p.image); return; }
        view = p;
        body.innerHTML = (row.rev > (cd.rev || 1) ? '<p class="xf-tip">檔案後來又改過，這裡是最新的內容（第 ' + row.rev + ' 版）。</p>' : '') + '<div class="xd-paper" tabindex="0" role="group" aria-label="檔案內容">' + (p.image ? '<img alt="' + esc(row.title) + '" src="' + esc(p.image) + '">' : p.html || '<p class="xf-tip">這份檔案是空的。</p>') + '</div>' + (p.note ? '<p class="xf-tip">' + esc(p.note) + '</p>' : '');
        el.querySelectorAll('[data-xm="xd-save"],[data-xm="xd-run"]').forEach(function (b) { b.disabled = false; });
      }).catch(function (e) {
        if (!body.isConnected) return;
        body.innerHTML = '<p class="xf-sum xf-warn" role="alert">' + esc(e && e.status === 404 ? '這份檔案已經移到回收站或刪掉了。' : '讀不出來：' + ((e && e.message) || '請再試一次')) + '</p>';
        if (row) el.querySelector('[data-xm="xd-save"]').disabled = false;
      });
    }
    function get(p) { return W.host.fetch(p); }
    root.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      var b = e.target.closest && e.target.closest('.xp-card.xf-file[data-xmid]');
      if (!b || !root.contains(b) || (inst.__xops && inst.__xops.multiOn && inst.__xops.multiOn())) return;
      var id = b.getAttribute('data-xmid'), m = ((inst.state.threads && inst.state.threads[inst.state.who]) || []).filter(function (x) { return String(x.id) === id; })[0];
      if (!m || !m.card || m.card.kind !== 'docfile') return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      open(m.card);
    }, true);
  });
})();
