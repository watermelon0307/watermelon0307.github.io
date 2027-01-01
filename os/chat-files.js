/* 傳文件給 TA（WARMTH OS · 私聊與群聊共用，2026-12-22）
   - 入口：私聊 ＋ 面板的「文件」、把文件貼上或拖進輸入框、貼上超過 4,000 字的文字；群聊是「群文件 → 分享到群裡」。
   - 能讀：純文字、Markdown、CSV、JSON、各種程式碼、Word（.docx）、Excel（.xlsx）、PDF。全部用 os/doc-read.js 在這台裝置讀（第一次用到才下載）。
   - 一則最多 4 個檔案、合計最多 60,000 字；超過的從後面截掉，送出前、檔案卡、給 TA 的提示詞都寫明帶了幾個字、原檔共幾個字。
     額度的分法（share）跟後端 index.app.js 的 ywFdShare 一樣，所以畫面上寫的就是真的會帶的。
   - 送出：POST /api/conversations/:id/messages { files:[{ name, kind, size, total, text }], text }。後端把文字另存成檔案，訊息只記名稱與開頭；
     點檔案卡 → GET /api/messages/:id/files 讀全文；「之後只帶開頭」→ PUT 同一個路徑 { head:true }。
   對外（群聊用）：window.YWDocSend = { MAX, CAP, read, pack, share, compose, view, badge, meta, tone }。
   檔名與內容一律 esc 或 textContent 放進畫面。 */
(function () {
  'use strict';
  if (window.YWDocSend) return;
  var here = (document.currentScript && document.currentScript.src) || location.href;
  var MAX = 60000, CAP = 4, DRAFT = 4000;

  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { return String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+$)/g, ','); }
  function size(n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; }
  function cut(t, n) { return t.length <= n ? t : t.slice(0, n).replace(/[\uD800-\uDBFF]$/, ''); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var IC = { doc: 'M6.5 3.5H14l4.5 4.5v12.5h-12zM14 3.5V8h4.5M9 12.5h6M9 16h4.5', plus: 'M12 5v14M5 12h14', x: 'M6.5 6.5l11 11M17.5 6.5l-11 11', eye: 'M2.8 12S6 6 12 6s9.2 6 9.2 6-3.2 6-9.2 6-9.2-6-9.2-6zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z' };

  // ---------- 種類 ----------
  var CODE = /^(js|mjs|cjs|ts|tsx|jsx|py|java|kt|swift|c|h|cc|cpp|hpp|cs|go|rs|rb|php|lua|r|m|sh|bat|ps1|sql|html|htm|css|scss|less|vue|svelte|xml|yml|yaml|toml|ini|cfg|conf|dart|scala|pl|asm|tex|ipynb)$/;
  function ext(name) { var m = /\.([a-z0-9]{1,8})$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
  function tone(f) {
    var e = ext(f.name), k = f.kind;
    if (k === 'pdf' || e === 'pdf') return 'pdf';
    if (k === 'docx' || e === 'docx') return 'word';
    if (k === 'xlsx' || /^(xlsx|xlsm|csv|tsv)$/.test(e)) return 'sheet';
    if (k === 'json' || e === 'json' || CODE.test(e)) return 'code';
    return 'text';
  }
  var LABEL = { pdf: 'PDF', word: 'Word', sheet: '表格', code: '程式碼', text: '文字' };
  function badge(f) { return (ext(f.name) || (f.kind === 'txt' ? 'txt' : f.kind) || 'txt').slice(0, 4).toUpperCase(); }
  function amount(f) { var c = +f.chars || 0, t = +f.total || c; return c < t ? '只帶前 ' + num(c) + '／' + num(t) + ' 字' : num(t) + ' 字'; }
  function meta(f) { return [LABEL[tone(f)], f.size ? size(f.size) : '', amount(f)].filter(Boolean).join(' · '); }

  // ---------- 讀檔 ----------
  var loading = null;
  function reader() {
    if (window.YWDocRead) return Promise.resolve(window.YWDocRead);
    return loading || (loading = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = new URL('doc-read.js', here).href; s.async = true;
      s.onload = function () { if (window.YWDocRead) { ok(window.YWDocRead); return; } loading = null; s.remove(); no(new Error('讀檔工具沒有載入，請再試一次')); };
      s.onerror = function () { loading = null; s.remove(); no(new Error('讀檔工具載入失敗，請確認網路後再試一次')); };
      document.head.appendChild(s);
    }));
  }
  function read(file, onPage) {
    return reader().then(function (D) {
      if (D.kindOf(file) === 'image') throw new Error('這是照片，請用「照片」傳給 TA');
      return D.text(file, { onPage: onPage });
    }).then(function (r) {
      var t = String(r.text || '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '').replace(/^\uFEFF/, '');
      if (!t.trim()) throw new Error('這個檔案裡沒有文字');
      return { name: String(file.name || '未命名檔案'), kind: r.kind, size: file.size || 0, total: t.length, text: t };
    });
  }
  // 四個檔案共用一份額度：短的全帶，剩下的平均分給長的（和後端 ywFdShare 相同）
  function share(sizes, max) {
    var out = sizes.map(function () { return 0; }), order = sizes.map(function (n, i) { return i; }).sort(function (a, b) { return sizes[a] - sizes[b]; }), left = max || MAX;
    order.forEach(function (i, k) { out[i] = Math.min(sizes[i], Math.floor(left / (order.length - k))); left -= out[i]; });
    return out;
  }
  function pack(list) {
    var n = share(list.map(function (f) { return f.text.length; }));
    return list.map(function (f, i) { return { name: f.name, kind: f.kind, size: f.size, total: f.total, text: cut(f.text, n[i]) }; });
  }
  // 送出去的內容 → 畫面上的檔案卡資料（等後端回應前先用）
  function cardOf(p) { return { name: p.name, kind: p.kind, size: p.size, chars: p.text.length, total: p.total, head: cut(p.text, 300) }; }

  // ---------- 選檔、預覽、送出（host：外面那一層抽屜怎麼開，私聊和群聊各給一個） ----------
  // host = { attr, open(html, label, onAct) → el, close(), toast(t), head(title, sub), row, btn, go, ta }
  // o = { to, files:[File], ready:[已讀好的], caption, send(packed, caption) → Promise｜void }
  function compose(host, o) {
    var items = [], seq = 0, sending = false, A = host.attr, who = host.who || 'TA ';
    var el = host.open(host.head('傳文件給 ' + o.to, 'Word、Excel、PDF、文字或程式碼，最多 ' + CAP + ' 個') +
      '<div class="xf-in' + (host.wrap ? ' ' + host.wrap : '') + '"><div class="xf-scroll"><div class="xf-list" role="list" aria-live="polite"></div>' +
      '<button type="button" class="xf-add" ' + A + '="xf-pick" data-first>' + svg(IC.plus) + '<span></span></button><input type="file" class="xf-file-in" multiple hidden tabindex="-1" aria-hidden="true">' +
      '<p class="xf-sum" role="status"></p>' +
      '<textarea class="' + host.ta + ' xf-cap" rows="2" maxlength="' + DRAFT + '" aria-label="想說的話" placeholder="想說的話（可以不寫）">' + esc(o.caption || '') + '</textarea>' +
      '<p class="xf-tip">檔案在這台裝置讀取，只把文字交給你設定的 AI。最近傳的文件，' + who + '每次回覆都會重讀，文件越長，用掉的額度越多。</p></div>' +
      '<div class="' + host.row + '"><button type="button" class="' + host.btn + '" ' + A + '="close">取消</button><button type="button" class="' + host.go + '" ' + A + '="xf-send" disabled>傳送</button></div></div>', '傳文件', act), box = el.querySelector('.xf-in');
    var list = el.querySelector('.xf-list'), add = el.querySelector('.xf-add'), sum = el.querySelector('.xf-sum'), input = el.querySelector('.xf-file-in'), cap = el.querySelector('.xf-cap'), go = el.querySelector('[' + A + '="xf-send"]');
    function good() { return items.filter(function (x) { return x.doc; }); }
    function paint() {
      if (!box.isConnected) return;
      var ok = good(), n = share(ok.map(function (x) { return x.doc.text.length; })), busy = items.some(function (x) { return !x.doc && !x.err; });
      ok.forEach(function (x, i) { x.take = n[i]; });
      list.innerHTML = items.map(function (x) {
        var d = x.doc, f = d ? { name: d.name, kind: d.kind, size: d.size, chars: x.take, total: d.total } : { name: x.name, size: x.size };
        return '<div class="xf-row' + (x.err ? ' xf-bad' : '') + '" role="listitem"><span class="xf-b xf-t-' + tone(f) + '" aria-hidden="true">' + esc(badge(f)) + '</span><span class="xf-tx"><b>' + esc(x.name) + '</b><small' + (d && x.take < d.total ? ' class="xf-warn"' : '') + '>' +
          esc(x.err ? x.err : d ? meta(f) : x.page ? '正在讀第 ' + x.page + ' 頁…' : '正在讀…') + '</small></span>' +
          (d ? '<button type="button" class="xf-i" ' + A + '="xf-look" data-i="' + x.id + '" aria-expanded="' + !!x.open + '" aria-label="' + (x.open ? '收起' : '預覽') + ' ' + esc(x.name) + '">' + svg(IC.eye) + '</button>' : '') +
          '<button type="button" class="xf-i" ' + A + '="xf-del" data-i="' + x.id + '" aria-label="拿掉 ' + esc(x.name) + '">' + svg(IC.x) + '</button>' + (x.open && d ? '<pre class="xf-pre' + (tone(f) === 'code' ? ' xf-mono' : '') + '" tabindex="0" aria-label="' + esc(x.name) + ' 的內容"></pre>' : '') + '</div>';
      }).join('');
      items.filter(function (x) { return x.open && x.doc; }).forEach(function (x, i) { list.querySelectorAll('.xf-pre')[i].textContent = cut(x.doc.text, x.take); });
      add.hidden = items.length >= CAP; add.classList.toggle('xf-big', !items.length); add.querySelector('span').textContent = items.length ? '再加一個（還能加 ' + (CAP - items.length) + ' 個）' : '選擇檔案';
      var take = ok.reduce(function (s, x) { return s + x.take; }, 0), all = ok.reduce(function (s, x) { return s + x.doc.total; }, 0);
      sum.classList.toggle('xf-warn', take < all);
      sum.textContent = !ok.length ? '' : take < all ? '內容太長：一次最多帶 ' + num(MAX) + ' 字，' + who + '會看到 ' + num(take) + '／' + num(all) + ' 字，後面的不會送出。' : who + '會讀到全部 ' + num(all) + ' 字。';
      sum.hidden = !ok.length;
      go.disabled = sending || busy || !ok.length; go.textContent = sending ? '傳送中…' : '傳送';
    }
    function take(files) {
      files = Array.prototype.slice.call(files || []);
      var room = CAP - items.length;
      if (files.length > room) host.toast('一次最多 ' + CAP + ' 個檔案，多的先不加');
      files.slice(0, Math.max(0, room)).forEach(function (f) {
        var x = { id: ++seq, name: f.name || '未命名檔案', size: f.size || 0 };
        items.push(x);
        read(f, function (i, n) { x.page = i + '／' + n; if (i === n || i % 5 === 1) paint(); }).then(function (d) { x.doc = d; }, function (e) { x.err = (e && e.message) || '讀不出來'; }).then(paint);
      });
      paint();
    }
    function act(k, b) {
      var id = +(b && b.getAttribute('data-i')), x = items.filter(function (y) { return y.id === id; })[0];
      if (sending) return;
      if (k === 'xf-pick') input.click();
      else if (k === 'xf-del' && x) { items.splice(items.indexOf(x), 1); paint(); add.focus({ preventScroll: true }); }
      else if (k === 'xf-look' && x) { x.open = !x.open; paint(); var again = list.querySelector('[data-i="' + id + '"]'); if (again) again.focus({ preventScroll: true }); }
      else if (k === 'xf-send' && !go.disabled) {
        var packed = pack(good().map(function (y) { return y.doc; })), r = o.send(packed, cap.value.trim());
        if (!r || !r.then) return;
        sending = true; paint();
        r.then(function () { if (box.isConnected) host.close(); }, function (e) { sending = false; paint(); host.toast('文件沒有送出：' + ((e && e.message) || '連線失敗')); });
      }
    }
    input.addEventListener('change', function () { take(input.files); input.value = ''; });
    // 桌面、iPad 可以把檔案拖進來
    box.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.from(e.dataTransfer.types).indexOf('Files') >= 0) { e.preventDefault(); add.classList.add('xf-over'); } });
    box.addEventListener('dragleave', function () { add.classList.remove('xf-over'); });
    box.addEventListener('drop', function (e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); add.classList.remove('xf-over'); take(e.dataTransfer.files); });
    (o.ready || []).forEach(function (d) { items.push({ id: ++seq, name: d.name, size: d.size, doc: d, open: true }); });
    paint(); if (o.files && o.files.length) take(o.files);
    return el;
  }

  // ---------- 點開檔案卡 ----------
  // o = { at, load() → Promise<{ head, files }>, setHead(on) → Promise｜null, copy(t) }
  function view(host, o) {
    var A = host.attr, cur = 0, data = null, busy = false;
    var el = host.open(host.head('文件', '') + '<div class="xf-in' + (host.wrap ? ' ' + host.wrap : '') + '"><div class="xf-body xf-scroll"><p class="xf-tip">正在讀…</p></div><div class="' + host.row + '"><button type="button" class="' + host.btn + '" ' + A + '="close" data-first>關閉</button><button type="button" class="' + host.go + '" ' + A + '="xf-copy" disabled>複製文字</button></div></div>', '文件內容', act);
    var box = el.querySelector('.xf-in'), body = el.querySelector('.xf-body'), cp = el.querySelector('[' + A + '="xf-copy"]');
    function paint() {
      var f = data.files[cur], part = f.text.length < f.total;
      body.innerHTML = (data.files.length > 1 ? '<div class="xf-tabs" role="tablist" aria-label="檔案">' + data.files.map(function (x, i) { return '<button type="button" role="tab" class="xf-tab" ' + A + '="xf-tab" data-i="' + i + '" aria-selected="' + (i === cur) + '">' + esc(x.name) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="xf-row xf-hd"><span class="xf-b xf-t-' + tone(f) + '" aria-hidden="true">' + esc(badge(f)) + '</span><span class="xf-tx"><b>' + esc(f.name) + '</b><small>' + esc([LABEL[tone(f)], f.size ? size(f.size) : '', num(f.total) + ' 字'].filter(Boolean).join(' · ')) + '</small></span></div>' +
        (f.lost ? '<p class="xf-sum xf-warn">這份文件的內容已經不在這台裝置上，只剩開頭這一段。</p>' : part ? '<p class="xf-sum xf-warn">原檔共 ' + num(f.total) + ' 字，只帶了前 ' + num(f.text.length) + ' 字給 TA；後面的沒有存下來。</p>' : '') +
        '<pre class="xf-pre xf-full' + (tone(f) === 'code' ? ' xf-mono' : '') + '" tabindex="0" aria-label="' + esc(f.name) + ' 的內容"></pre>' +
        (o.setHead ? '<button type="button" class="xf-sw" role="switch" ' + A + '="xf-head" aria-checked="' + !data.head + '"><span><b>回覆時帶上文件內容</b><small>' + (data.head ? '現在只帶檔名和開頭 300 字，比較省額度' : '最近的文件合計最多帶 ' + num(MAX) + ' 字，更早的只帶開頭') + '</small></span><i aria-hidden="true"></i></button>' : '');
      body.querySelector('.xf-pre').textContent = f.text;
      cp.disabled = false;
    }
    function act(k, b) {
      if (!data) return;
      if (k === 'xf-tab') { cur = +b.getAttribute('data-i') || 0; paint(); var t = body.querySelectorAll('.xf-tab')[cur]; if (t) { t.focus({ preventScroll: true }); if (t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }
      else if (k === 'xf-copy') o.copy(data.files[cur].text);
      else if (k === 'xf-head' && !busy) {
        busy = true; var on = !data.head;
        o.setHead(on).then(function () { data.head = on; host.toast(on ? '之後只帶開頭' : '之後會帶上內容'); }, function (e) { host.toast('沒有改成：' + ((e && e.message) || '連線失敗')); }).then(function () { busy = false; if (box.isConnected) { var y = body.querySelector('.xf-pre').scrollTop; paint(); body.querySelector('.xf-pre').scrollTop = y; body.querySelector('.xf-sw').focus({ preventScroll: true }); } });
      }
    }
    o.load().then(function (r) { if (!box.isConnected) return; if (!r || !Array.isArray(r.files) || !r.files.length) throw new Error('找不到這個檔案'); data = r; paint(); }).catch(function (e) { if (box.isConnected) body.innerHTML = '<p class="xf-sum xf-warn">打不開：' + esc((e && e.message) || '連線失敗') + '</p>'; });
    return el;
  }
  window.YWDocSend = { MAX: MAX, CAP: CAP, read: read, pack: pack, share: share, compose: compose, view: view, badge: badge, meta: meta, tone: tone, esc: esc };

  // ============================================================
  // 私聊（Main）
  // ============================================================
  var W = window.WOS;
  if (!W || !W.adapt) return;
  W.adapt('Main', function (inst) {
    var root = W.root();
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xfile || !root || !W.live) return;
    inst.__xfile = true;
    var texts = new WeakMap();   // 還沒拿到訊息編號之前，點開卡片用這份
    function X() { return inst.__xmApi; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function convOf(who) { var L = inst.__live; return (L && L.convOf && L.convOf[who]) || null; }
    function nameOf(who) { var L = inst.__live, c = L && L.charOf && L.charOf[who]; return (c && c.name) || 'TA'; }
    function api(p, o) { return W.api(p, o); }
    function host() {
      return { attr: 'data-xm', row: 'xm-row', btn: 'xm-btn', go: 'xm-btn p', ta: 'xm-ta', toast: flash,
        open: function (h, l, f) { return X().openSheet(h, l, f); }, close: function () { X().closeSheet(); },
        head: function (t, s) { return '<div class="xm-peek xf-peek"><b>' + esc(t) + '</b>' + (s ? '<p>' + esc(s) + '</p>' : '') + '</div>'; } };
    }
    function open(who, files, ready, caption, sent) {
      if (!X()) { flash('還在載入，等一下再試'); return null; }
      if (!convOf(who)) { flash('這段聊天還沒有接上'); return null; }
      var h = host();
      return compose(h, { to: nameOf(who), files: files, ready: ready, caption: caption, send: function (packed, cap) {
        if (inst.state.who !== who || inst.state.view !== 'chat') { h.close(); flash('聊天已切換，文件沒有送出'); return; }
        h.close(); send(who, packed, cap); if (sent) sent();
      } });
    }
    inst.__xfOpen = open;
    function uuid() { return crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
    function send(who, packed, cap) {
      var conv = convOf(who), op = uuid(), owner = W.draftOwner ? W.draftOwner() : undefined, r = inst.state.replyTo, okId = function (x) { return /^m_[\w-]+$/.test(String(x || '')); };
      var body = { text: cap, files: packed, operationId: op, cid: op }, wh = inst.__whTake ? inst.__whTake(who) : '';
      var out = { from: 'me', text: cap, files: packed.map(cardOf), operationId: op, quote: r ? r.text : '' };
      if (wh) { body.whisper = wh; out.wh = { t: wh, keep: false }; }
      if (r) {
        if (Array.isArray(r.sids) && r.sids.filter(okId).length > 1) body.quoteIds = r.sids.filter(okId).slice(0, 5);
        else if (okId(r.sid)) { body.quoteId = String(r.sid); if (r.part) body.quoteText = String(r.part).slice(0, 300); }
        inst.setState({ replyTo: null });
      }
      texts.set(out.files, packed);
      var add = inst.push(who, [out]), local = add && add[0];
      try { var T = window.top; if (T && T.YWAudioUnlock) T.YWAudioUnlock(); } catch (e) { /* 略過 */ }
      if (inst.__postLocal) {
        inst.__postLocal(who,conv.id,local,body,owner,false).finally(()=>texts.delete(out.files));
        return;
      }
      // A cached chat adapter may predate the shared receipt handler.
      api('/api/conversations/' + encodeURIComponent(conv.id) + '/messages', { body: body }).then(function (msg) {
        if (!msg || !msg.id) throw new Error('沒有收到訊息編號');
        texts.delete(out.files);
        if (local) inst.msgUpd(who, local.id, msg.meta && msg.meta.rejected ? { sid: msg.id, srv: true, rejected: true } : { sid: msg.id, srv: true });
      }).catch(function (e) {
        texts.delete(out.files);
        // 同一個編號重送（長按 → 重送），後端只會收一次
        if (local) inst.msgUpd(who, local.id, { failed: true, failBody: body, failOwner: owner }, [{ from: 'sys', failed: true, text: '文件沒有確認送達：' + ((e && e.message) || '連線失敗') + '（長按那則訊息可以重送）' }]);
      });
    }

    // ---------- 檔案卡 ----------
    function fileVM(vm, m) {
      var L = m.files, one = L.length === 1, chars = L.reduce(function (s, f) { return s + f.chars; }, 0), total = L.reduce(function (s, f) { return s + f.total; }, 0);
      var foot = m.fdHead ? '只帶開頭 · 點開看內容' : chars < total ? '帶了前 ' + num(chars) + '／' + num(total) + ' 字' : '共 ' + num(total) + ' 字 · 點開看內容';
      Object.assign(vm, { xCard: true, bub: !!String(m.text || '').trim(), isImg: false, xPic: false, xVoice: false, xCardCls: 'xf-file xf-k-' + (one ? tone(L[0]) : 'many'), xCardIc: IC.doc, xCardArt: '',
        xCardT: one ? L[0].name : L.length + ' 個檔案', xCardS: one ? [LABEL[tone(L[0])], L[0].size ? size(L[0].size) : ''].filter(Boolean).join(' · ') : L.map(function (f) { return f.name; }).join('\n'), xCardF: foot,
        xCardAria: '文件：' + L.map(function (f) { return f.name; }).join('、') + '，' + foot });
    }
    function openMsg(m) {
      if (!X()) return;
      var url = m.sid ? '/api/messages/' + encodeURIComponent(m.sid) + '/files' : '';
      view(host(), { copy: X().copyText, load: function () { return url ? api(url) : Promise.resolve({ head: false, files: (texts.get(m.files) || (m.failBody && m.failBody.files) || m.files.map(function (f) { return Object.assign({ text: f.head, lost: true }, f); })) }); },
        setHead: url ? function (on) { return api(url, { method: 'PUT', body: { head: on } }); } : null });
    }
    root.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;   // 長按開了選單，放開時的那一下不算點（chat-menu.js 先收到）
      var b = e.target.closest && e.target.closest('.xp-card.xf-file[data-xmid]');
      if (!b || !root.contains(b) || (inst.__xops && inst.__xops.multiOn && inst.__xops.multiOn())) return;
      var id = b.getAttribute('data-xmid'), m = ((inst.state.threads && inst.state.threads[inst.state.who]) || []).filter(function (x) { return String(x.id) === id; })[0];
      if (!m || !m.files) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      openMsg(m);
    }, true);
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = (inst.state.threads && inst.state.threads[who]) || [];
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) { if (vm && list[i] && list[i].files) fileVM(vm, list[i]); });
        if (v && Array.isArray(v.tools) && convOf(who) && !v.tools.some(function (t) { return t && t.n === '文件'; })) {
          var at = v.tools.findIndex(function (t) { return t && t.n === '拍照'; }) + 1 || 1;
          v.tools.splice(at, 0, { n: '文件', icon: IC.doc, bg: 'rgba(140,162,255,.18)', ic: '#AFC0FF', btn: true, link: false, href: '', run: function () { inst.setState({ sheet: '' }); open(who); } });
        }
      } catch (e) { console.warn('[chat-files]', e); }
      return v;
    };

    // ---------- 輸入框：貼上檔案、貼上長文 ----------
    function pasted(who, el, text) {
      // 一則最多 4,000 字，貼不下就改成文件；輸入框裡原本的字留在原地
      text = text.replace(/\r\n?/g, '\n');
      open(who, null, [{ name: '貼上的文字.txt', kind: 'txt', size: new Blob([text]).size, total: text.length, text: text }]);
      flash('這段有 ' + num(text.length) + ' 字，超過一則 ' + num(DRAFT) + ' 字的上限，改用文件傳，不會被截斷');
    }
    document.addEventListener('paste', function (e) {
      var el = e.target, d = e.clipboardData; if (!el || el.id !== 'draft' || !d || e.defaultPrevented) return;
      var fs = Array.from(d.files || []), docs = fs.filter(function (f) { return !/^image\//.test(f.type); });
      if (docs.length && docs.length === fs.length) { e.preventDefault(); e.stopPropagation(); open(inst.state.who, docs); return; }
      if (fs.length) return;
      var t = d.getData('text/plain') || '', keep = el.value.length - Math.abs((el.selectionEnd || 0) - (el.selectionStart || 0));
      if (keep + t.replace(/\r\n?/g, '\n').length <= DRAFT) return;
      e.preventDefault(); e.stopPropagation();
      pasted(inst.state.who, el, t);
    }, true);
    // 聊天畫面任何地方都能放：不攔 dragover 的話，瀏覽器會離開 App 直接把檔案打開
    function dragFiles(e) { return inst.state.view === 'chat' && e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') >= 0 && !(e.target && e.target.closest && e.target.closest('.xm-sheet')); }
    document.addEventListener('dragover', function (e) { if (dragFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    document.addEventListener('drop', function (e) {
      if (!dragFiles(e) || e.defaultPrevented) return;
      e.preventDefault();
      var fs = Array.from(e.dataTransfer.files || []);
      if (!fs.length) return;
      if (fs.every(function (f) { return /^image\//.test(f.type); })) { flash('照片請從「＋ → 照片」傳給 TA'); return; }
      open(inst.state.who, fs);
    });
    var told = 0;
    document.addEventListener('input', function (e) {
      if (!e.target || e.target.id !== 'draft' || e.target.value.length < DRAFT || Date.now() - told < 6000) return;
      told = Date.now(); flash('一則最多 ' + num(DRAFT) + ' 字，已經寫滿了；更長的可以從「＋ → 文件」傳');
    });
  });
})();
