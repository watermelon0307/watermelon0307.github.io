/* 模型調配台 WARMTH MODEL STUDIO（AI 服務頁裡的一層畫面）
   調整拾光／雙星／失序的運行模式和八個風格偏好；狀態動畫、提示音的開關也在這裡。
   設定本身由外殼的 yw-cores.js（window.top.YWCores）保管：送出聊天時寫成提示詞，不換底層模型。
   window.YWStudio.open({ key, current, use(id) → Promise })、close()、isOpen() */
(function () {
  'use strict';
  var C = (function () { try { return window.top.YWCores || null; } catch (e) { return null; } })();
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var el = null, st = null;
  var GLYPH = {
    afterglow: '<circle cx="16" cy="16" r="6.5" fill="#FFF3D6"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.2"/><path d="M16 2.8v3.4M16 25.8v3.4M2.8 16h3.4M25.8 16h3.4" stroke="rgba(255,255,255,.6)" stroke-width="1.4" stroke-linecap="round"/>',
    binary: '<ellipse cx="16" cy="16" rx="12.5" ry="5" transform="rotate(-24 16 16)" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.3"/><circle cx="11.2" cy="18.2" r="4.4" fill="#fff"/><circle cx="21.4" cy="13.4" r="3" fill="rgba(255,255,255,.85)"/>',
    chaos: '<path d="M18 3.5 8 17.4h6.6l-2.2 11.1 11.6-15.1h-6.9z" fill="#fff"/><path d="M5 9h4M23 23h4M24 6.5h3" stroke="rgba(255,255,255,.55)" stroke-width="1.4" stroke-linecap="round"/>'
  };

  function toast(t) { var tt = $('#toast'); if (!tt) return; tt.textContent = t; tt.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { tt.classList.remove('on'); }, 2600); }
  function sw(id, label, sub, on) { return '<label class="switch"><span>' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span><input class="sw" id="' + id + '" type="checkbox" role="switch"' + (on ? ' checked' : '') + '></label>'; }

  function render(keepScroll) {
    if (!el || !st) return;
    var body = el.querySelector('.ed-body'), top = keepScroll && body ? body.scrollTop : 0;
    var cores = C.list(), c = C.byId(st.key) || cores[0], v = C.get(c.key), P = C.prefs();
    var mode = C.MODES.filter(function (m) { return m[0] === v.mode; })[0] || C.MODES[0];
    var h = '<div class="ed-bar"><button type="button" class="pill" data-cs="close" aria-label="回到 AI 服務"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>返回</button><h2 id="cs-title" tabindex="-1">模型調配台</h2><span class="bar-gap" aria-hidden="true"></span></div>';
    h += '<div class="ed-body cs" style="--c1:' + c.c1 + ';--c2:' + c.c2 + '">';
    h += '<p class="cs-kick">WARMTH MODEL STUDIO</p><p class="lead">不用換模型，也能調整 TA 回覆的寫法。設定只存在這台裝置。</p>';
    h += '<div class="cs-tabs" role="tablist" aria-label="智能核心">' + cores.map(function (x) {
      var on = x.key === c.key;
      return '<button type="button" role="tab" data-cs="tab" data-k="' + x.key + '" aria-selected="' + on + '" style="--c1:' + x.c1 + ';--c2:' + x.c2 + '"><b>' + esc(x.short) + '</b><small>' + esc(x.en) + '</small>' + (st.current === x.id ? '<i aria-label="使用中"></i>' : '') + '</button>';
    }).join('') + '</div>';
    // 核心介紹
    h += '<section class="cs-hero" aria-labelledby="cs-name"><div class="cs-em" aria-hidden="true"><svg viewBox="0 0 32 32">' + GLYPH[c.key] + '</svg></div>' +
      '<div class="cs-id"><small>WARMTH INTELLIGENCE SYSTEM · ' + esc(c.no) + '</small><b id="cs-name">' + esc(c.name) + '</b><span class="cs-en">' + esc(c.en.split('').join(' ')) + '</span></div>' +
      '<p class="cs-line">' + esc(c.line) + '</p><p class="cs-zh">' + esc(c.kind) + '・' + esc(c.zh) + '</p>' +
      '<div class="cs-acts"><button type="button" class="btn" data-cs="preview">試看動畫與音效</button>' +
      (st.use ? (st.current === c.id ? '<span class="cs-now">角色現在用這個回覆</span>' : '<button type="button" class="btn p" data-cs="use">改用' + esc(c.short) + '回覆</button>') : '') + '</div></section>';
    // 運行模式
    h += '<h2 class="sec"><i></i>運行模式<b></b></h2><div class="gc cs-card"><div class="chips" role="radiogroup" aria-label="運行模式">' + C.MODES.map(function (m) {
      var on = m[0] === v.mode;
      return '<button type="button" class="chip" role="radio" data-cs="mode" data-v="' + m[0] + '" aria-checked="' + on + '" aria-pressed="' + on + '">' + esc(m[1]) + '模式</button>';
    }).join('') + '</div><p class="note" id="cs-mode-n">' + esc(mode[2]) + '</p></div>';
    // 風格偏好
    h += '<h2 class="sec"><i></i>風格偏好<b></b></h2><div class="gc cs-card">' + C.SLIDERS.map(function (s) {
      var x = v[s[0]];
      return '<label class="cs-sl"><span class="cs-sl-h"><b>' + esc(s[1]) + '</b><output id="cs-o-' + s[0] + '">' + x + '%</output></span>' +
        '<input type="range" min="0" max="100" step="5" value="' + x + '" data-sl="' + s[0] + '" style="--p:' + x + '%" aria-label="' + esc(s[1]) + '">' +
        '<small id="cs-d-' + s[0] + '">' + esc(x <= 40 ? s[2] : x > 60 ? s[3] : '照' + c.short + '原本的寫法') + '</small></label>';
    }).join('') +
      '<div class="cs-row"><button type="button" class="btn" data-cs="reset">恢復預設</button><button type="button" class="btn" data-cs="export">匯出模型配置</button><button type="button" class="btn" data-cs="import">匯入</button></div>' +
      '<p class="note">百分比為餘溫的風格偏好設定，不代表模型實際能力評分。角色設定、聊天長度和你當下的要求都比這裡優先。</p></div>';
    // 顯示與聲音（三個核心共用）
    h += '<h2 class="sec"><i></i>動畫與聲音<em>三個核心共用</em><b></b></h2><div class="gc cs-card">' +
      sw('cs-on', '套用風格偏好', '關掉的話，三個核心都照原本的寫法回覆', P.on) +
      '<p class="cs-lab" id="cs-fx-t">回覆時的狀態動畫</p><div class="seg" role="radiogroup" aria-labelledby="cs-fx-t">' + [['full', '動畫＋文字'], ['quiet', '只有動畫'], ['off', '關閉']].map(function (x) {
        return '<button type="button" role="radio" data-cs="fx" data-v="' + x[0] + '" aria-checked="' + (P.fx === x[0]) + '" aria-pressed="' + (P.fx === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      sw('cs-reduce', '減少動態效果', '不閃爍、不位移（失序的訊號擾動也會停）', P.reduce) +
      sw('cs-sound', '回覆完成的提示音', '拾光：風鈴　雙星：合成器　失序：電子訊號', P.sound) +
      '<label class="cs-sl' + (P.sound ? '' : ' off') + '" id="cs-vol-w"><span class="cs-sl-h"><b>音量</b><output id="cs-o-vol">' + Math.round(P.vol * 100) + '%</output></span><input type="range" min="0" max="100" step="5" value="' + Math.round(P.vol * 100) + '" data-pref="vol" style="--p:' + Math.round(P.vol * 100) + '%" aria-label="提示音音量"' + (P.sound ? '' : ' disabled') + '></label>' +
      '</div><div class="cs-pad"></div></div>';
    el.innerHTML = h;
    if (top) el.querySelector('.ed-body').scrollTop = top;
  }

  function slDesc(k, x) {
    var s = C.SLIDERS.filter(function (y) { return y[0] === k; })[0], c = C.byId(st.key);
    return x <= 40 ? s[2] : x > 60 ? s[3] : '照' + c.short + '原本的寫法';
  }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-cs]'); if (!b || !el.contains(b)) return;
    var a = b.getAttribute('data-cs');
    if (a === 'close') close();
    else if (a === 'tab') { st.key = b.getAttribute('data-k'); render(false); var t = el.querySelector('[data-cs=tab][aria-selected=true]'); if (t) t.focus(); }
    else if (a === 'mode') {
      C.set(st.key, { mode: b.getAttribute('data-v') });
      Array.prototype.forEach.call(el.querySelectorAll('[data-cs=mode]'), function (x) { var on = x === b; x.setAttribute('aria-checked', String(on)); x.setAttribute('aria-pressed', String(on)); });
      var m = C.MODES.filter(function (x) { return x[0] === b.getAttribute('data-v'); })[0]; $('#cs-mode-n').textContent = m ? m[2] : '';
    }
    else if (a === 'fx') {
      C.setPrefs({ fx: b.getAttribute('data-v') });
      Array.prototype.forEach.call(el.querySelectorAll('[data-cs=fx]'), function (x) { var on = x === b; x.setAttribute('aria-checked', String(on)); x.setAttribute('aria-pressed', String(on)); });
    }
    else if (a === 'preview') {
      var P = C.prefs();
      if (P.fx === 'off') toast('狀態動畫目前是關閉的，只放提示音');
      C.preview(st.key); if (!P.sound) C.play(st.key);
    }
    else if (a === 'use') {
      var c = C.byId(st.key); b.disabled = true;
      Promise.resolve(st.use(c.id)).then(function () { st.current = c.id; toast('之後改用' + c.name + '回覆'); render(true); }, function (er) { b.disabled = false; toast((er && er.message) || '沒有換成功'); });
    }
    else if (a === 'reset') {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '再按一次恢復'; setTimeout(function () { if (b.isConnected) { b.dataset.sure = ''; b.textContent = '恢復預設'; } }, 3000); return; }
      C.reset(st.key); render(true); toast(C.byId(st.key).short + '已恢復預設');
    }
    else if (a === 'export') {
      var c2 = C.byId(st.key), data = JSON.stringify(C.exportConfig(), null, 2);
      try {
        var url = URL.createObjectURL(new Blob([data], { type: 'application/json' })), lk = document.createElement('a');
        lk.href = url; lk.download = 'WARMTH-model-config.json'; document.body.appendChild(lk); lk.click(); lk.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        toast('已匯出三個核心的配置（' + c2.short + '在內）');
      } catch (er) { toast('這台裝置不能下載檔案'); }
    }
    else if (a === 'import') {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        if (f.size > 200000) { toast('檔案太大了，不像模型配置檔'); return; }
        f.text().then(function (t) { var n = C.importConfig(JSON.parse(t)); render(true); toast('已匯入 ' + n + ' 個核心的配置'); }).catch(function (er) { toast(er && er.message && !/JSON/.test(er.message) ? er.message : '讀不懂這個檔案'); });
      };
      inp.click();
    }
  }
  function onInput(e) {
    var t = e.target; if (!t || !el.contains(t)) return;
    if (t.getAttribute('data-sl')) {
      var k = t.getAttribute('data-sl'), x = +t.value;
      t.style.setProperty('--p', x + '%'); $('#cs-o-' + k).textContent = x + '%'; $('#cs-d-' + k).textContent = slDesc(k, x);
      var p = {}; p[k] = x; C.set(st.key, p);
    } else if (t.getAttribute('data-pref') === 'vol') {
      t.style.setProperty('--p', t.value + '%'); $('#cs-o-vol').textContent = t.value + '%'; C.setPrefs({ vol: +t.value / 100 });
    }
  }
  function onChange(e) {
    var t = e.target; if (!t || !el.contains(t)) return;
    if (t.id === 'cs-on') C.setPrefs({ on: t.checked });
    else if (t.id === 'cs-reduce') C.setPrefs({ reduce: t.checked });
    else if (t.id === 'cs-sound') {
      C.setPrefs({ sound: t.checked });
      var w = $('#cs-vol-w'), r = w && w.querySelector('input'); if (w) w.classList.toggle('off', !t.checked); if (r) r.disabled = !t.checked;
      if (t.checked) C.play(st.key);
    }
    else if (t.getAttribute('data-pref') === 'vol') C.play(st.key);   // 放開滑桿時聽一下音量
  }
  function onKey(e) {
    if (!isOpen()) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    var tab = e.target.closest && e.target.closest('[data-cs=tab]');
    if (tab && /^Arrow(Left|Right)$/.test(e.key)) {
      e.preventDefault();
      var ks = C.list().map(function (x) { return x.key; }), i = ks.indexOf(tab.getAttribute('data-k'));
      st.key = ks[(i + (e.key === 'ArrowLeft' ? -1 : 1) + ks.length) % ks.length]; render(true);
      var t2 = el.querySelector('[data-cs=tab][aria-selected=true]'); if (t2) t2.focus();
    }
  }

  function open(o) {
    if (!C) { toast('智能核心還沒載入，重新打開 App 再試'); return; }
    el = $('#studio');
    st = { key: (o && o.key) || 'binary', current: (o && o.current) || '', use: (o && o.use) || null };
    if (C.byId(st.key)) st.key = C.byId(st.key).key;
    if (!el.__cs) { el.__cs = 1; el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onChange); document.addEventListener('keydown', onKey, true); }
    el.hidden = false; el.classList.add('in'); void el.offsetWidth; el.classList.remove('in');
    render(false);
    var h2 = $('#cs-title'); if (h2) h2.focus();
  }
  function close() {
    if (!isOpen()) return;
    el.classList.add('in');
    setTimeout(function () { el.hidden = true; el.classList.remove('in'); el.innerHTML = ''; }, 300);
    var back = document.querySelector('[data-act=studio]'); if (back) back.focus();
  }
  function isOpen() { return !!(el && !el.hidden); }
  window.YWStudio = { open: open, close: close, isOpen: isOpen, ready: !!C };
})();
