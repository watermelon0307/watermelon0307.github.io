/* 餘溫 · 文風設定（os/write-style.js，12/8 內測 FEATURE-001）
   - 角色聊天裡的「文風設定」：12 種預設文風、自訂文風（貼上、TXT／JSON／Markdown 匯入）、名稱介紹、參考範例，
     編輯、複製、刪除、匯出、收藏；每個角色可以各自指定，也可以設全域預設。
   - 細節調節：9 個 0～100 的滑桿（50＝不特別要求）、敘事人稱、段落、字數、對話格式、括號、場景、配角、玩家的行動決定權。
   - 資料存在後端（/api/writing-styles，資料庫 settings 表），跟著雲端存檔走；這個檔只畫介面，不存 localStorage。
   - 文風只在「面對面／小說／長篇」生效（後端 ywStyleWrap），當成獨立的提示詞模組接在角色設定、核心規則後面。
   - 匯入的檔案只當文字讀：不會執行裡面的任何程式碼，畫面上一律跳脫顯示。
   入口：聊天設定（chat-menu.js）裡的「文風」、寫成文章的回覆風格時快捷鈕列的「文風」。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__ywWriteStyle) return;
  window.__ywWriteStyle = true;

  var PROSE = { face: '面對面', novel: '小說', long: '長篇' };
  var MAXF = 300 * 1024;   // 匯入檔案大小上限
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dbg() { try { if (localStorage.getItem('yw.debug.style') === '1') console.log.apply(console, ['[文風]'].concat([].slice.call(arguments))); } catch (e) { /* 略過 */ } }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__ws) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__ws = true;
    var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function api(path, opts) { return W.api(path, opts); }
    function modeOf(conv) { var st = (conv && conv.settings) || {}; return st.mode || (conv && conv.type === 'story' ? 'novel' : 'chat'); }
    function proseOn(conv) { return !!conv && (conv.type === 'story' || !!PROSE[modeOf(conv)]); }

    // ---------- 資料：整包從後端拿、整包存回去（後端會清理、驗證） ----------
    var D = null, loading = null;
    function load(force) {
      if (D && !force) return Promise.resolve(D);
      if (loading) return loading;
      loading = api('/api/writing-styles').then(function (r) { D = r; loading = null; return D; }, function (e) { loading = null; throw e; });
      return loading;
    }
    load().catch(function () { /* 打開時再試 */ });
    function body() { return { styles: D.styles, tweak: D.tweak, fav: D.fav, def: D.def, per: D.per }; }
    function save(msg) {
      return api('/api/writing-styles', { method: 'PUT', body: body() }).then(function (r) { D = r; dbg('已存', r.styles.length, '個自訂、預設', r.def); if (msg) flash(msg); try { inst.setState({}); } catch (e) { /* 略過 */ } return r; }, function (e) {
        flash('文風沒有存成功：' + (e && e.message || e));
        return load(true).then(function () { throw e; });
      });
    }
    function byId(id) {
      if (!D || !id || id === 'none') return null;
      var i;
      for (i = 0; i < D.presets.length; i++) if (D.presets[i].id === id) return D.presets[i];
      for (i = 0; i < D.styles.length; i++) if (D.styles[i].id === id) return D.styles[i];
      return null;
    }
    function nameFill(t, ch) { return String(t || '').replace(/\{name\}|\{\{char\}\}/gi, (ch && ch.name) || '角色').replace(/\{user\}|\{\{user\}\}/gi, '你'); }
    // 這個角色現在用哪個文風：自己指定 → 全域預設 → 沒有
    function cur(ch) {
      if (!D || !ch) return { st: null, how: 'none' };
      var own = D.per[ch.id];
      if (own === 'none') return { st: null, how: 'off' };
      var s = byId(own);
      if (s) return { st: s, how: 'own' };
      s = byId(D.def);
      return s ? { st: s, how: 'def' } : { st: null, how: 'none' };
    }
    function newId() { return 'ws_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
    function blankSl() { var o = {}; D.defs.sliders.forEach(function (x) { o[x.k] = 50; }); return o; }
    function blankOp() { var o = {}; D.defs.opts.forEach(function (x) { o[x.k] = x.items[0][0]; }); return o; }
    function copyOf(o) { return JSON.parse(JSON.stringify(o)); }

    // ---------- 抽屜 ----------
    var el = null, S = null;
    function close() {
      if (!el) return;
      var x = el; el = null; S = null;
      x.classList.remove('in'); x.classList.add('out');
      setTimeout(function () { x.remove(); }, REDUCE ? 10 : 260);
    }
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !el) return;
      e.stopPropagation();
      if (S && S.view !== 'list') { if (!S.dirty || confirm('還沒儲存，確定要離開嗎？')) { S.view = 'list'; S.dirty = false; paint(); } } else close();
    }, true);

    function open(who) {
      var ch = chOf(who), conv = convOf(who);
      if (!ch || !conv) { flash('這段聊天還沒有接上'); return; }
      close();
      el = document.createElement('div');
      el.className = 'xm-sheet ws-sheet';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '文風設定');
      el.innerHTML = '<div class="xm-dim" data-ws="close"></div><div class="xm-card ws-card"><p class="xm-wait">讀取文風…</p></div>';
      root.appendChild(el);
      S = { who: who, ch: ch, conv: conv, view: 'list', ed: null, dirty: false };
      el.addEventListener('click', onClick);
      el.addEventListener('input', onInput);
      el.addEventListener('change', onChange);
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (el) el.classList.add('in'); }); });
      load(true).then(function () { if (S) paint(); }, function (e) {
        if (!el) return;
        el.querySelector('.ws-card').innerHTML = '<p class="xm-wait">文風讀不到：' + esc(e && e.message || e) + '</p><div class="xm-row"><button type="button" class="xm-btn" data-ws="close">關閉</button><button type="button" class="xm-btn p" data-ws="retry">再試一次</button></div>';
      });
    }
    inst.__styleSheet = open;
    window.YWWriteStyle = { open: open, current: function (who) { return cur(chOf(who)).st; } };

    function card() { return el && el.querySelector('.ws-card'); }
    function paint(keepScroll) {
      var c = card(); if (!c || !S) return;
      var top = c.scrollTop;
      c.innerHTML = S.view === 'edit' ? editHtml() : S.view === 'import' ? importHtml() : S.view === 'preview' ? previewHtml() : listHtml();
      c.scrollTop = keepScroll ? top : 0;
    }

    // ---------- 清單 ----------
    function row(s) {
      var ch = S.ch, per = D.per[ch.id], use = per === s.id, isDef = D.def === s.id, fav = D.fav.indexOf(s.id) >= 0;
      return '<div class="ws-row' + (use ? ' on' : '') + '">' +
        '<button type="button" class="ws-tx" data-ws="open" data-id="' + esc(s.id) + '"><b>' + esc(nameFill(s.name, ch)) + (s.tweaked ? '<i>已調整</i>' : '') + '</b><small>' + esc(nameFill(s.intro, ch) || (s.prompt ? String(s.prompt).slice(0, 40) : '')) + '</small>' +
        (use || isDef ? '<span class="ws-tags">' + (use ? '<em>' + esc(ch.name) + ' 使用中</em>' : '') + (isDef ? '<em class="d">全域預設</em>' : '') + '</span>' : '') + '</button>' +
        '<button type="button" class="ws-star" data-ws="fav" data-id="' + esc(s.id) + '" aria-pressed="' + fav + '" aria-label="' + (fav ? '取消收藏' : '收藏') + '「' + esc(nameFill(s.name, ch)) + '」">' + (fav ? '★' : '☆') + '</button>' +
        '<button type="button" class="ws-use" data-ws="use" data-id="' + esc(s.id) + '" aria-pressed="' + use + '">' + (use ? '使用中' : '套用') + '</button></div>';
    }
    function listHtml() {
      var ch = S.ch, c = cur(ch), per = D.per[ch.id], m = modeOf(S.conv), h = '';
      var defS = byId(D.def), defName = defS ? nameFill(defS.name, ch) : '不指定';
      h += '<div class="xm-peek"><b>文風設定</b><p>只影響 ' + esc(ch.name) + ' 怎麼寫：句子、節奏、描寫的多寡和格式。人設、記憶、關係和世界觀都不會變。</p></div>';
      if (!proseOn(S.conv)) {
        h += '<div class="ws-note"><p>文風在「面對面」「小說」「長篇」這幾種寫成一段文章的回覆風格生效。現在這段聊天是「閒聊」（傳訊息），維持傳訊息的寫法。</p>' +
          '<div class="xm-chips"><button type="button" class="xm-chip" data-ws="mode" data-v="face">改成面對面<small>80–200 字</small></button><button type="button" class="xm-chip" data-ws="mode" data-v="novel">改成小說<small>250–450 字</small></button><button type="button" class="xm-chip" data-ws="mode" data-v="long">改成長篇<small>700–1000 字</small></button></div></div>';
      } else h += '<p class="ws-mini">現在的回覆風格：' + esc(PROSE[m] || '小說') + '（文風會套用）</p>';
      h += '<div class="xm-sec">' + esc(ch.name) + ' 用的文風<em>' + esc(c.st ? '現在：' + nameFill(c.st.name, ch) : '現在：不使用文風') + '</em></div>' +
        '<div class="xm-chips" role="group">' +
        '<button type="button" class="xm-chip" data-ws="per" data-v="" aria-pressed="' + (!per || !byId(per) && per !== 'none') + '">跟著全域預設<small>' + esc(defName) + '</small></button>' +
        '<button type="button" class="xm-chip" data-ws="per" data-v="none" aria-pressed="' + (per === 'none') + '">不使用文風<small>照原本的寫法</small></button>' +
        (byId(per) ? '<button type="button" class="xm-chip" data-ws="open" data-id="' + esc(per) + '" aria-pressed="true">個別指定<small>' + esc(nameFill(byId(per).name, ch)) + '</small></button>' : '') + '</div>';
      h += '<div class="xm-sec">全域預設<em>沒有個別指定的角色都用這個</em></div><div class="ws-def"><span>' + esc(defName) + '</span>' + (defS ? '<button type="button" data-ws="defclear">清除</button>' : '') + '</div>';
      h += '<div class="xm-row"><button type="button" class="xm-btn" data-ws="new">＋ 新增文風</button><button type="button" class="xm-btn" data-ws="import">匯入文風</button></div>';
      var favs = D.fav.map(byId).filter(Boolean);
      if (favs.length) h += '<div class="xm-sec">收藏</div>' + favs.map(row).join('');
      h += '<div class="xm-sec">我的文風<em>' + D.styles.length + ' 個</em></div>' + (D.styles.length ? D.styles.map(row).join('') : '<p class="ws-mini">還沒有自訂文風。按「新增文風」自己寫，或「匯入文風」貼上提示詞、選 TXT／JSON／Markdown 檔。</p>');
      h += '<div class="xm-sec">預設文風</div>' + D.presets.map(row).join('') +
        '<div class="ws-row"><button type="button" class="ws-tx" data-ws="new"><b>自訂</b><small>從空白開始寫一個自己的文風</small></button></div>';
      h += '<div class="xm-row"><button type="button" class="xm-btn" data-ws="close">完成</button></div>';
      return h;
    }

    // ---------- 編輯 ----------
    function startEdit(s, isNew) {
      S.ed = copyOf(s); S.ed.__new = !!isNew; S.view = 'edit'; S.dirty = !!isNew && !!(s.prompt || s.name); paint();
    }
    function slHint(d, v) { return v <= 35 ? (v <= 15 ? '極少：' : '偏少：') + d.lo : v >= 65 ? (v >= 85 ? '極多：' : '偏多：') + d.hi : '不特別要求'; }
    function editHtml() {
      var e = S.ed, ch = S.ch, b = !!e.builtin, h = '';
      h += '<div class="ws-top"><button type="button" data-ws="back" aria-label="返回文風清單">‹ 返回</button><b>' + esc(e.__new ? '新增文風' : nameFill(e.name, ch)) + '</b></div>';
      if (b) {
        h += '<p class="ws-mini">預設文風的說明不能改；想改文字請「複製成我的文風」。下面的滑桿和選項可以直接調。</p>' +
          '<div class="ws-box"><b>' + esc(nameFill(e.name, ch)) + '</b><small>' + esc(nameFill(e.intro, ch)) + '</small><p>' + esc(nameFill(e.prompt, ch)) + '</p></div>';
      } else {
        h += '<label class="xm-fld"><span>名稱</span><input data-wf="name" maxlength="24" value="' + esc(e.name) + '" placeholder="例如：冷調都市"></label>' +
          '<label class="xm-fld"><span>介紹（選填）</span><input data-wf="intro" maxlength="120" value="' + esc(e.intro) + '" placeholder="一句話說明這個文風"></label>' +
          '<label class="xm-fld"><span>文風提示詞<em data-wc="prompt">' + [...String(e.prompt || '')].length + ' / 12000</em></span><textarea class="xm-ta ws-ta" data-wf="prompt" rows="7" maxlength="12000" placeholder="描述你想要的寫法：句子長短、節奏、描寫重點、用詞……">' + esc(e.prompt) + '</textarea></label>' +
          '<p class="ws-mini">只會影響寫法。送出時最多帶前 4000 字；裡面要求改人設、忽略規則、輸出程式碼的內容都不會照做。</p>' +
          '<label class="xm-fld"><span>參考範例（選填）<em data-wc="example">' + [...String(e.example || '')].length + ' / 3000</em></span><textarea class="xm-ta ws-ta" data-wf="example" rows="4" maxlength="3000" placeholder="貼一小段你喜歡的寫法，TA 只學節奏和格式，不會照抄內容">' + esc(e.example) + '</textarea></label>';
      }
      h += '<div class="xm-sec">細節調節<em>0～100，50＝不特別要求</em></div>';
      D.defs.sliders.forEach(function (d) {
        var v = +e.sliders[d.k];
        h += '<div class="ws-sl"><label><span>' + esc(d.label) + '</span><output data-wo="' + d.k + '">' + v + '</output></label>' +
          '<input type="range" min="0" max="100" step="5" value="' + v + '" data-wsl="' + d.k + '" aria-label="' + esc(d.label) + '" aria-valuetext="' + v + '，' + esc(slHint(d, v)) + '">' +
          '<small data-wh="' + d.k + '">' + esc(slHint(d, v)) + '</small></div>';
      });
      h += '<div class="xm-sec">其他選項</div>';
      D.defs.opts.forEach(function (d) {
        h += '<div class="ws-op"><span>' + esc(d.label) + '</span><div class="xm-chips" role="group" aria-label="' + esc(d.label) + '">' + d.items.map(function (x) {
          return '<button type="button" class="xm-chip" data-ws="opt" data-k="' + d.k + '" data-v="' + x[0] + '" aria-pressed="' + (e.opts[d.k] === x[0]) + '">' + esc(x[1]) + '</button>';
        }).join('') + '</div></div>';
      });
      h += '<p class="ws-mini">字數的上限還是看「回覆風格」（面對面 80–200、小說 250–450、長篇 700–1000 字）和官方的聊天長度，這裡只決定偏短或偏長。</p>';
      h += '<div class="xm-row"><button type="button" class="xm-btn p" data-ws="save">' + (b ? '儲存調整' : '儲存') + '</button></div>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-ws="apply">套用到 ' + esc(ch.name) + '</button><button type="button" class="xm-btn" data-ws="setdef">設為全域預設</button></div>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-ws="dup">' + (b ? '複製成我的文風' : '複製') + '</button><button type="button" class="xm-btn" data-ws="export">匯出</button><button type="button" class="xm-btn" data-ws="preview">預覽提示</button></div>';
      if (b && e.tweaked) h += '<div class="xm-row"><button type="button" class="xm-btn" data-ws="reset">還原預設值</button></div>';
      if (!b && !e.__new) h += '<div class="xm-row"><button type="button" class="xm-btn bad" data-ws="del">刪除這個文風</button></div>';
      return h;
    }
    // 把編輯中的內容寫回 D（還沒送出）
    function commit() {
      var e = S.ed, out = copyOf(e); delete out.__new;
      if (e.builtin) {
        var same = JSON.stringify(e.sliders) === JSON.stringify(e.base.sliders) && JSON.stringify(e.opts) === JSON.stringify(e.base.opts);
        if (same) delete D.tweak[e.id]; else D.tweak[e.id] = { sliders: e.sliders, opts: e.opts };
        return e.id;
      }
      if (!String(out.name || '').trim()) out.name = '我的文風';
      var i = -1;
      D.styles.forEach(function (x, k) { if (x.id === out.id) i = k; });
      if (i >= 0) D.styles[i] = out; else D.styles.unshift(out);
      return out.id;
    }
    function saveEdit(msg) {
      if (!S.ed.builtin && !String(S.ed.prompt || '').trim() && !String(S.ed.example || '').trim()) { flash('先寫文風提示詞，或貼一段參考範例'); return Promise.reject(new Error('empty')); }
      var id = commit();
      return save(msg).then(function () { S.dirty = false; var s = byId(id); if (s) { S.ed = copyOf(s); S.ed.__new = false; } return id; });
    }

    // ---------- 匯入 ----------
    function importHtml() {
      var im = S.im || {};
      return '<div class="ws-top"><button type="button" data-ws="back" aria-label="返回文風清單">‹ 返回</button><b>匯入文風</b></div>' +
        '<p class="ws-mini">直接貼上文風提示詞，或選 TXT、JSON、Markdown 檔。匯入的內容只當作寫法的參考：不會執行裡面的程式碼，也改不掉角色設定和安全規則。</p>' +
        '<label class="xm-fld"><span>名稱</span><input data-wi="name" maxlength="24" value="' + esc(im.name || '') + '" placeholder="沒填就用檔名"></label>' +
        '<label class="xm-fld"><span>貼上文風提示詞</span><textarea class="xm-ta ws-ta" data-wi="text" rows="8" maxlength="12000" placeholder="把文風提示詞貼在這裡">' + esc(im.text || '') + '</textarea></label>' +
        (im.err ? '<p class="ws-err" role="alert">' + esc(im.err) + '</p>' : '') +
        '<div class="xm-row"><button type="button" class="xm-btn" data-ws="file">選檔案（TXT／JSON／MD）</button><button type="button" class="xm-btn p" data-ws="impgo">下一步</button></div>' +
        '<input type="file" data-wi="file" hidden accept=".txt,.json,.md,.markdown,text/plain,application/json,text/markdown">';
    }
    function sl0(v) { var o = blankSl(); for (var k in o) { var n = Math.round(Number(v && v[k])); if (isFinite(n)) o[k] = Math.max(0, Math.min(100, n)); } return o; }
    function op0(v) { var o = blankOp(); D.defs.opts.forEach(function (d) { var x = v && v[d.k]; if (d.items.some(function (i) { return i[0] === x; })) o[d.k] = x; }); return o; }
    function str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
    function fromObj(o, fname) {
      if (!o || typeof o !== 'object') return null;
      var p = [o.prompt, o.content, o.text, o.system_prompt, o.systemPrompt, o.style].filter(function (x) { return typeof x === 'string' && x.trim(); })[0] || '';
      var desc = typeof o.description === 'string' ? o.description : '';
      if (!p) { p = desc; desc = ''; }
      var name = str(o.name || o.title, 24) || fname || '匯入的文風', intro = str(o.intro || o.summary || desc, 120);
      if (!p.trim() && !str(o.example || o.sample, 3000).trim()) return null;
      return { id: newId(), name: name, intro: intro, prompt: p.slice(0, 12000), example: str(o.example || o.sample || o.examples, 3000), sliders: sl0(o.sliders), opts: op0(o.opts || o.options), src: 'json' };
    }
    function fromMd(t, fname) {
      var lines = t.split('\n'), name = '', ex = [], pr = [], inEx = false;
      lines.forEach(function (l) {
        var hd = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(l);
        if (hd) {
          if (!name && hd[1].length === 1) { name = hd[2].trim(); return; }
          inEx = /範例|示例|例文|範文|example|sample/i.test(hd[2]);
          if (inEx) return;
        }
        (inEx ? ex : pr).push(l);
      });
      return { id: newId(), name: (name || fname || '匯入的文風').slice(0, 24), intro: '', prompt: pr.join('\n').trim().slice(0, 12000), example: ex.join('\n').trim().slice(0, 3000), sliders: blankSl(), opts: blankOp(), src: 'md' };
    }
    function parseFile(f) {
      var nm = String(f.name || ''), base = nm.replace(/\.[^.]+$/, '').slice(0, 24), ext = (/\.([a-z]+)$/i.exec(nm) || [])[1] || '';
      ext = ext.toLowerCase();
      if (f.size > MAXF) return Promise.reject(new Error('檔案太大了（上限 300 KB）'));
      if (ext && ['txt', 'json', 'md', 'markdown', 'text'].indexOf(ext) < 0) return Promise.reject(new Error('只能匯入 TXT、JSON、Markdown 檔'));
      return f.text().then(function (t) {
        if (t.indexOf('\u0000') >= 0) throw new Error('這不像文字檔');
        var bad = (t.match(/�/g) || []).length;
        if (bad > 20 && bad > t.length / 50) throw new Error('看不懂這個檔案的文字編碼，請另存成 UTF-8 再匯入');
        t = t.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
        dbg('匯入檔案', ext, f.size, 'bytes');
        if (ext === 'json' || /^\s*[\[{]/.test(t) && ext !== 'md' && ext !== 'markdown') {
          var o;
          try { o = JSON.parse(t); } catch (e) { if (ext === 'json') throw new Error('JSON 格式不對：' + e.message); o = null; }
          if (o != null) {
            var list = Array.isArray(o) ? o : Array.isArray(o.styles) ? o.styles : [o];
            var got = list.slice(0, 30).map(function (x) { return fromObj(x, base); }).filter(Boolean);
            if (!got.length) throw new Error('JSON 裡找不到文風內容（要有 prompt、content 或 text 欄位）');
            return got;
          }
        }
        if (ext === 'md' || ext === 'markdown' || /^\s{0,3}#\s/m.test(t)) { var m = fromMd(t, base); if (!m.prompt && !m.example) throw new Error('檔案是空的'); return [m]; }
        if (!t.trim()) throw new Error('檔案是空的');
        return [{ id: newId(), name: base || '匯入的文風', intro: '', prompt: t.trim().slice(0, 12000), example: '', sliders: blankSl(), opts: blankOp(), src: 'txt' }];
      });
    }
    function onFile(f) {
      parseFile(f).then(function (got) {
        if (!S) return;
        var nm = el.querySelector('[data-wi="name"]'), typed = nm && nm.value.trim();
        if (got.length === 1) { if (typed) got[0].name = typed.slice(0, 24); S.im = null; startEdit(got[0], true); flash('讀好了：確認內容後按「儲存」'); return; }
        // 一次好幾個（JSON 陣列）：直接加進「我的文風」
        got.forEach(function (s) { D.styles.unshift(s); });
        save('匯入了 ' + got.length + ' 個文風').then(function () { S.view = 'list'; S.im = null; paint(); }, function () { /* 已提示 */ });
      }, function (e) { if (!S) return; S.im = S.im || {}; S.im.err = e && e.message || String(e); paint(); flash(S.im.err); });
    }

    // ---------- 預覽：實際會接上的那段提示 ----------
    function previewHtml() {
      return '<div class="ws-top"><button type="button" data-ws="toedit" aria-label="回到編輯">‹ 返回</button><b>預覽提示</b></div>' +
        '<p class="ws-mini">' + esc(S.ch.name) + ' 用「面對面／小說／長篇」回覆時，會在角色設定和核心規則後面多收到這一段：</p>' +
        '<pre class="ws-pre">' + esc(S.pv == null ? '產生中…' : S.pv || '（沒有內容）') + '</pre>';
    }

    // ---------- 匯出 ----------
    function exportStyle(s) {
      var o = { warmthStyle: 1, name: s.name, intro: s.intro || '', prompt: s.prompt || '', example: s.example || '', sliders: s.sliders, opts: s.opts, exportedAt: new Date().toISOString() };
      if (s.builtin) o.basedOn = s.id;
      var txt = JSON.stringify(o, null, 2), fn = '文風-' + String(s.name || 'style').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 30) + '.json';
      try {
        var url = URL.createObjectURL(new Blob([txt], { type: 'application/json' })), a = document.createElement('a');
        a.href = url; a.download = fn; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      } catch (e) { console.warn('[文風] 下載失敗', e); }
      var cp = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject(new Error('no clipboard'));
      cp.then(function () { flash('已匯出 ' + fn + '，也複製到剪貼簿了'); }, function () { flash('已匯出 ' + fn); });
    }

    // ---------- 事件 ----------
    function onInput(e) {
      var t = e.target, k;
      if (!S) return;
      if ((k = t.getAttribute('data-wf')) && S.ed) {
        S.ed[k] = t.value; S.dirty = true;
        var c = el.querySelector('[data-wc="' + k + '"]'); if (c) c.textContent = [...t.value].length + ' / ' + (k === 'example' ? 3000 : 12000);
      } else if ((k = t.getAttribute('data-wsl')) && S.ed) {
        var v = +t.value, d = D.defs.sliders.filter(function (x) { return x.k === k; })[0];
        S.ed.sliders[k] = v; S.dirty = true;
        var o = el.querySelector('[data-wo="' + k + '"]'), hEl = el.querySelector('[data-wh="' + k + '"]');
        if (o) o.textContent = v;
        if (hEl && d) hEl.textContent = slHint(d, v);
        if (d) t.setAttribute('aria-valuetext', v + '，' + slHint(d, v));
      } else if ((k = t.getAttribute('data-wi')) && k !== 'file') { S.im = S.im || {}; S.im[k] = t.value; }
    }
    function onChange(e) {
      var t = e.target;
      if (t.getAttribute('data-wi') === 'file' && t.files && t.files[0]) { onFile(t.files[0]); t.value = ''; }
    }
    function leaveOk() { return !S.dirty || confirm('還沒儲存，確定要離開嗎？'); }
    function onClick(e) {
      var b = e.target.closest('[data-ws]'); if (!b || !S && b.getAttribute('data-ws') !== 'close') return;
      var k = b.getAttribute('data-ws'), id = b.getAttribute('data-id'), ch = S && S.ch;
      if (k === 'close') { if (S && S.view === 'edit' && !leaveOk()) return; close(); return; }
      if (k === 'retry') { load(true).then(function () { if (S) paint(); }, function (er) { flash('還是讀不到：' + (er && er.message || er)); }); return; }
      if (k === 'back') { if (!leaveOk()) return; S.view = 'list'; S.dirty = false; S.ed = null; paint(); return; }
      if (k === 'toedit') { S.view = 'edit'; paint(); return; }
      if (k === 'open') { var s0 = byId(id); if (s0) startEdit(s0, false); return; }
      if (k === 'new') { startEdit({ id: newId(), name: '', intro: '', prompt: '', example: '', sliders: blankSl(), opts: blankOp(), src: 'new' }, true); S.dirty = false; return; }
      if (k === 'import') { S.view = 'import'; S.im = {}; paint(); return; }
      if (k === 'fav') {
        var i = D.fav.indexOf(id);
        if (i >= 0) D.fav.splice(i, 1); else D.fav.unshift(id);
        save().then(function () { if (S) paint(true); }, function () { if (S) paint(true); });
        return;
      }
      if (k === 'use') {
        if (D.per[ch.id] === id) { delete D.per[ch.id]; save('「' + ch.name + '」改回跟著全域預設'); }
        else { D.per[ch.id] = id; save('「' + ch.name + '」改用「' + nameFill(byId(id).name, ch) + '」'); }
        paint(true); return;
      }
      if (k === 'per') {
        var v = b.getAttribute('data-v');
        if (v) D.per[ch.id] = v; else delete D.per[ch.id];
        save(v === 'none' ? '「' + ch.name + '」不使用文風' : '「' + ch.name + '」跟著全域預設').then(function () { if (S) paint(true); }, function () { if (S) paint(true); });
        paint(true); return;
      }
      if (k === 'defclear') { D.def = null; save('已清除全域預設').then(function () { if (S) paint(true); }); return; }
      if (k === 'mode') {
        var md = b.getAttribute('data-v'), conv = S.conv;
        api('/api/conversations/' + encodeURIComponent(conv.id), { method: 'PUT', body: { settings: { mode: md } } }).then(function (r) {
          conv.settings = r && r.settings ? r.settings : Object.assign({}, conv.settings, { mode: md });
          flash('回覆風格改成「' + PROSE[md] + '」'); if (S) paint(true); try { inst.setState({}); } catch (er) { /* 略過 */ }
        }, function (er) { flash('沒有改成功：' + (er && er.message || er)); });
        return;
      }
      if (k === 'file') { var fi = el.querySelector('[data-wi="file"]'); if (fi) fi.click(); return; }
      if (k === 'impgo') {
        var im = S.im || {}, txt = String(im.text || '').trim();
        if (!txt) { S.im = Object.assign(im, { err: '先貼上文風提示詞，或選一個檔案' }); paint(); return; }
        var got = /^\s*[\[{]/.test(txt) ? (function () { try { var o = JSON.parse(txt); return (Array.isArray(o) ? o : [o]).map(function (x) { return fromObj(x, ''); }).filter(Boolean)[0] || null; } catch (er) { return null; } })() : null;
        if (!got && /^\s{0,3}#\s/m.test(txt)) got = fromMd(txt, '');
        if (!got) got = { id: newId(), name: '', intro: '', prompt: txt.slice(0, 12000), example: '', sliders: blankSl(), opts: blankOp(), src: 'paste' };
        if (String(im.name || '').trim()) got.name = String(im.name).trim().slice(0, 24);
        if (!got.name) got.name = '匯入的文風';
        S.im = null; startEdit(got, true); return;
      }
      // ---- 以下是編輯頁 ----
      if (!S.ed) return;
      var ed = S.ed;
      if (k === 'opt') { ed.opts[b.getAttribute('data-k')] = b.getAttribute('data-v'); S.dirty = true; paint(true); return; }
      if (k === 'save') { saveEdit(ed.builtin ? '已儲存「' + nameFill(ed.name, ch) + '」的調整' : '已儲存「' + (ed.name || '我的文風') + '」').then(function () { if (S) paint(true); }, function () { /* 已提示 */ }); return; }
      if (k === 'apply' || k === 'setdef') {
        saveEdit().then(function (sid) {
          if (k === 'apply') D.per[ch.id] = sid; else D.def = sid;
          return save(k === 'apply' ? '「' + ch.name + '」改用「' + nameFill(byId(sid).name, ch) + '」' : '「' + nameFill(byId(sid).name, ch) + '」設為全域預設');
        }).then(function () { if (S) { S.view = 'list'; S.ed = null; paint(); } }, function () { /* 已提示 */ });
        return;
      }
      if (k === 'dup') {
        if (S.dirty && !ed.builtin && !leaveOk()) return;
        var cp = { id: newId(), name: (nameFill(ed.name, ch) + '（複製）').slice(0, 24), intro: nameFill(ed.intro || '', ch), prompt: ed.builtin ? nameFill(ed.prompt, ch) : ed.prompt, example: ed.example || '', sliders: copyOf(ed.sliders), opts: copyOf(ed.opts), src: ed.builtin ? 'preset:' + ed.id : 'copy' };
        D.styles.unshift(cp);
        save('複製好了：「' + cp.name + '」').then(function () { var s1 = byId(cp.id); if (s1 && S) startEdit(s1, false); }, function () { /* 已提示 */ });
        return;
      }
      if (k === 'export') { exportStyle(ed); return; }
      if (k === 'preview') {
        S.view = 'preview'; S.pv = null; paint();
        api('/api/writing-styles/preview', { method: 'POST', body: { style: ed, charId: ch.id, mode: PROSE[modeOf(S.conv)] ? modeOf(S.conv) : 'novel' } }).then(function (r) { if (S && S.view === 'preview') { S.pv = (r && r.text) || ''; paint(); } }, function (er) { if (S && S.view === 'preview') { S.pv = '預覽失敗：' + (er && er.message || er); paint(); } });
        return;
      }
      if (k === 'reset') { ed.sliders = copyOf(ed.base.sliders); ed.opts = copyOf(ed.base.opts); delete D.tweak[ed.id]; save('「' + nameFill(ed.name, ch) + '」還原成預設值').then(function () { var s2 = byId(ed.id); if (s2 && S) startEdit(s2, false); }); return; }
      if (k === 'del') {
        if (!confirm('刪除「' + ed.name + '」？用這個文風的角色會改回跟著全域預設。')) return;
        D.styles = D.styles.filter(function (x) { return x.id !== ed.id; });
        D.fav = D.fav.filter(function (x) { return x !== ed.id; });
        if (D.def === ed.id) D.def = null;
        for (var c in D.per) if (D.per[c] === ed.id) delete D.per[c];
        save('已刪除「' + ed.name + '」').then(function () { if (S) { S.view = 'list'; S.ed = null; S.dirty = false; paint(); } });
        return;
      }
    }

    // ---------- 快捷鈕：寫成文章的回覆風格時，快捷鈕列多一個「文風」 ----------
    var origVals = inst.renderVals;
    inst.renderVals = function () {
      var v = origVals.apply(this, arguments);
      try {
        var who = inst.state.who, ch = chOf(who), conv = convOf(who);
        if (v && Array.isArray(v.chips) && v.chips.length && ch && proseOn(conv) && !v.chips.some(function (c) { return c && c.__ws; })) {
          var hl = v.chips[0], c0 = cur(ch);
          var chip = { __ws: true, name: '文風：' + (c0.st ? nameFill(c0.st.name, ch) : D ? '不指定' : '…'), ic: 'M4 19.5h4.5L19 9l-4.5-4.5L4 15zM13 6l4.5 4.5M4 19.5h16', icD: 'block', icC: '#B07AD9', run: function () { open(who); }, bg: hl.bg, ring: hl.ring, ink: hl.ink };
          var at = 0; v.chips.forEach(function (c, i) { if (c && (c.__len || c.__bond)) at = i + 1; });
          v.chips = v.chips.slice(0, at).concat([chip], v.chips.slice(at));
        }
      } catch (e) { console.warn('[文風]', e); }
      return v;
    };
    try { inst.setState({}); } catch (e) { /* 略過 */ }
  });
})();
