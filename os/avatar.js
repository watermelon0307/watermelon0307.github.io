/* 形象（os/Avatar.html）：視訊通話時角色的樣子——內建、我的 Live2D、我的 VRM。
   進來的路：聊天室資料卡「形象」→ sessionStorage「warmth.avatar.char」＝角色 id（os/char-plus.js 寫）；沒有就先選角色。
   資料都在這台裝置（os/avatar-store.js，IndexedDB＋localStorage），不上傳。預覽用 os/avatar-stage.html（iframe）。
   通話時套用：最上層的 yw-call-avatar.js 讀同一份綁定。 */
(function () {
  'use strict';
  var W = window.WOS, A = window.YWAvatars;
  var root = document.getElementById('avroot'), view = document.getElementById('avview');
  var busyEl = document.getElementById('avbusy'), sheetWrap = document.getElementById('avsheet'), toastEl = document.getElementById('avtoast');
  var fZip = document.getElementById('avf-zip'), fDir = document.getElementById('avf-dir'), fVrm = document.getElementById('avf-vrm'), fBg = document.getElementById('avf-bg');
  if (!root || !A) return;

  var S = { chars: [], loaded: false, err: '', cid: '', tab: 'builtin', models: [], usage: null, builtin: null, pv: null, stage: null, stageState: '', emo: 'neutral', busy: false };
  var EMOS = [['neutral', '平常'], ['happy', '開心'], ['angry', '生氣'], ['sad', '難過'], ['surprised', '驚訝'], ['shy', '害羞'], ['relaxed', '放鬆'], ['think', '思考']];
  var BGS = [['none', '通話原本的', 'linear-gradient(135deg,#4a3f52,#1d2233)'], ['warm', '暖光', 'linear-gradient(135deg,#6b4a3c,#2a1d19)'], ['night', '夜空', 'linear-gradient(135deg,#2d3c78,#0b1024)'], ['pink', '粉霧', 'linear-gradient(135deg,#f3d6e2,#c9a9c8)'], ['mint', '薄荷', 'linear-gradient(135deg,#d3ede4,#9fc6bc)'], ['room', '房間', 'linear-gradient(180deg,#e9dccb 60%,#4a3428 60%)'], ['black', '黑', '#000']];
  var SAMPLES = ['欸，你來啦！今天過得怎麼樣？我一直在等你喔。', '哼，你又這麼晚才打來……算了，看到你就好。', '真的嗎？好厲害！你要再多說一點給我聽！', '嗯……讓我想想看，這個問題有點難耶。'];

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var IC = { chev: 'M9 6l6 6-6 6', more: 'M6 12h.01M12 12h.01M18 12h.01', up: 'M12 16V5M7 10l5-5 5 5M5 19h14', folder: 'M3.5 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', img: 'M4 5h16v14H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01' };
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2800); }
  function busy(on, t, p, pct) {
    S.busy = !!on; busyEl.hidden = !on;
    if (on) { document.getElementById('avbusyt').textContent = t || '正在處理…'; document.getElementById('avbusyp').textContent = p || ''; document.getElementById('avbar').style.width = Math.round((pct || 0) * 100) + '%'; }
  }
  function setHead(t, s) { document.getElementById('avtitle').textContent = t; document.getElementById('avsub').textContent = s || ''; }
  function ago(t) { var d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function chOf(id) { return S.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function face(c) {
    var n = c && c.name ? String(c.name).charAt(0) : '？';
    return '<span class="av-face">' + (c && c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>';
  }
  function curBind() { return S.cid ? A.binding(S.cid) : null; }
  function modelName(id) { var m = S.models.filter(function (x) { return x.id === id; })[0]; return m ? m.name : ''; }

  // ---------- 資料 ----------
  function loadChars() {
    if (!W || !W.api) { S.loaded = true; S.err = '要從餘溫主畫面打開才讀得到角色'; render(); return; }
    W.api('/api/characters').then(function (l) {
      S.chars = (Array.isArray(l) ? l : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
      S.loaded = true;
      // 已經在某位角色的畫面：只補名字，不要整頁重畫（預覽正在載入）
      if (S.cid && document.getElementById('avbody')) { var c = chOf(S.cid); setHead('形象', (c ? c.name : '這位角色') + ' 視訊通話時的樣子'); renderBody(); }
      else render();
    }, function () { S.loaded = true; S.err = '角色清單讀不到，等一下再試'; render(); });
  }
  function loadModels() {
    return A.list().then(function (l) { S.models = l; return A.usage(); }).then(function (u) { S.usage = u; }, function (e) { S.err = e && e.message || '這台裝置存不了模型'; });
  }
  function loadBuiltin(id) {
    S.builtin = null;
    if (!W || !W.api) return;
    W.api('/api/characters/' + encodeURIComponent(id)).then(function (d) {
      if (S.cid !== id) return;
      var st = d && d.data && d.data.stage;
      S.builtin = { live2d: !!(st && st.type === 'live2d' && st.model) || id === 'official_songzhiyuan', poster: st && st.poster ? new URL('../' + st.poster, location.href).href : '' };
      if (S.tab === 'builtin') renderBody();
    }, function () { /* 讀不到就不說 */ });
  }

  // ---------- 畫面 ----------
  function render() {
    teardownPreview();
    if (!S.cid) return renderPick();
    var c = chOf(S.cid);
    setHead('形象', (c ? c.name : '這位角色') + ' 視訊通話時的樣子');
    view.innerHTML = '<div class="av-in">' +
      '<section class="av-sec"><div class="av-pv" id="avpv"></div></section>' +
      '<div id="avbody"></div></div>';
    renderBody();
  }
  function renderPick() {
    setHead('形象', '選一位角色');
    var h = '<div class="av-in"><section class="av-sec"><div class="av-h"><b>要幫誰換形象？</b></div>';
    if (!S.loaded) h += '<p class="av-note">讀取中…</p>';
    else if (S.err && !S.chars.length) h += '<p class="av-note">' + esc(S.err) + '</p>';
    else if (!S.chars.length) h += '<div class="av-empty">還沒有角色。先在聊天建立一位角色再來。</div>';
    else {
      h += '<div class="av-list">' + S.chars.map(function (c) {
        var b = A.binding(c.id), sub = b ? (b.kind === 'vrm' ? 'VRM：' : 'Live2D：') + (modelName(b.model) || '我的模型') : '內建';
        return '<button type="button" class="av-card" data-t="pick" data-id="' + esc(c.id) + '">' + face(c) + '<div><b>' + esc(c.name) + '</b><p>' + esc(sub) + '</p></div><svg class="av-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC.chev + '"/></svg></button>';
      }).join('') + '</div>';
    }
    h += '</section>' + helpSec() + '</div>';
    view.innerHTML = h;
  }
  function helpSec() {
    var u = S.usage;
    return '<section class="av-sec"><div class="av-h"><b>說明</b>' + (u ? '<span>這台裝置存了 ' + u.count + ' 個模型・' + A.mb(u.used) + '</span>' : '') + '</div>' +
      '<p class="av-note"><b>Live2D</b>：選 zip 壓縮檔或整個模型資料夾，裡面要有 <b>.model3.json</b>、<b>.moc3</b> 和貼圖（Cubism 3 以上輸出的；動作、表情有就一起帶進來）。</p>' +
      '<p class="av-note"><b>VRM</b>：選 <b>.vrm</b> 檔（VRoid Studio、VRoid Hub 下載的都可以，0.x 和 1.0 都支援）。</p>' +
      '<p class="av-note">單一檔案上限 <b>' + A.mb(A.LIMIT.file) + '</b>。模型只存在這台裝置的瀏覽器裡，不會上傳；換手機、清除瀏覽資料要重新匯入。用別人做的模型前，請先確認作者允許這樣使用。</p>' +
      '<p class="av-note">Live2D 用的 Cubism Core 是 Live2D 公司的程式，依<a href="https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_cn.html" target="_blank" rel="noopener">授權條款</a>使用。</p></section>';
  }
  function renderBody() {
    var body = document.getElementById('avbody'); if (!body) return;
    var b = curBind(), tab = S.tab;
    var h = '<section class="av-sec"><div class="av-seg" role="tablist" aria-label="形象來源">' +
      [['builtin', '內建'], ['live2d', '我的 Live2D'], ['vrm', '我的 VRM']].map(function (t) { return '<button type="button" role="tab" data-t="tab" data-k="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div></section>';
    if (tab === 'builtin') {
      var bi = S.builtin;
      h += '<section class="av-sec"><button type="button" class="av-mod' + (!b ? ' on' : '') + '" data-t="useBuiltin" style="width:100%;text-align:left"><span class="av-thumb">' + (bi && bi.poster ? '<img src="' + esc(bi.poster) + '" alt="">' : '內建') + '</span><div><b>用內建的樣子</b><small>' +
        (bi ? (bi.live2d ? '這位角色有內建的 Live2D 形象，通話時就用它' : '這位角色沒有內建形象，通話時用頭像') : '通話時用角色原本的樣子') + '</small></div><span class="av-use">' + (!b ? '用中' : '改回內建') + '</span></button></section>';
    } else {
      var mods = S.models.filter(function (m) { return m.kind === tab; });
      h += '<section class="av-sec"><div class="av-h"><b>' + (tab === 'vrm' ? '我的 VRM' : '我的 Live2D') + '</b><span>點「用這個」綁給這位角色</span></div>';
      if (!mods.length) h += '<div class="av-empty">' + (tab === 'vrm' ? '還沒有 VRM。匯入一個 .vrm 檔試試。' : '還沒有 Live2D 模型。匯入 zip 或整個模型資料夾。') + '</div>';
      else h += '<div class="av-mods">' + mods.map(function (m) {
        var on = b && b.model === m.id, others = A.boundTo(m.id).filter(function (k) { return k !== S.cid; }).map(function (k) { var c = chOf(k); return c ? c.name : ''; }).filter(Boolean);
        var sub = A.mb(m.size) + '・' + ago(m.at) + (m.kind === 'live2d' && m.info ? '・表情 ' + (m.info.expressions || []).length + ' 個' : '') + (others.length ? '・也給了 ' + others.join('、') : '');
        return '<div class="av-mod' + (on ? ' on' : '') + '"><span class="av-thumb">' + (m.thumb ? '<img src="' + esc(m.thumb) + '" alt="">' : (m.kind === 'vrm' ? 'VRM' : 'L2D')) + '</span><div><b>' + esc(m.name) + '</b><small>' + esc(sub) + '</small></div>' +
          '<button type="button" class="av-use" data-t="use" data-id="' + esc(m.id) + '">' + (on ? '用中' : '用這個') + '</button>' +
          '<button type="button" class="av-more" data-t="more" data-id="' + esc(m.id) + '" aria-label="' + esc(m.name) + '的更多動作">' + svg(IC.more) + '</button></div>';
      }).join('') + '</div>';
      h += tab === 'vrm'
        ? '<div class="av-btns one"><button type="button" class="av-btn" data-t="addVrm">' + svg(IC.up) + '匯入 VRM（.vrm）</button></div>'
        : '<div class="av-btns"><button type="button" class="av-btn" data-t="addZip">' + svg(IC.up) + '選 zip 檔</button><button type="button" class="av-ghost" data-t="addDir">' + svg(IC.folder) + '選資料夾</button></div>';
      h += '<p class="av-note">檔案上限 ' + A.mb(A.LIMIT.file) + '。' + (tab === 'vrm' ? 'VRM 會用到它設定好的表情（開心、生氣、難過、放鬆、驚訝）和嘴型（a i u e o）。' : '手機選不了資料夾的話，先在電腦把模型資料夾壓成 zip。') + '</p></section>';
    }
    if (b && tab === b.kind) h += adjustSec(b);
    h += helpSec();
    body.innerHTML = h;
    syncPreview();
  }
  function adjustSec(b) {
    var m = S.models.filter(function (x) { return x.id === b.model; })[0];
    var h = '<section class="av-sec"><div class="av-h"><b>位置與大小</b><span>也可以直接在預覽上拖曳、兩指縮放</span></div><div class="av-panel">' +
      '<div class="av-row"><span>鏡頭</span><div class="av-chips">' + [['face', '臉'], ['half', '半身'], ['full', '全身']].map(function (f) { return '<button type="button" class="av-chip" data-t="framing" data-k="' + f[0] + '" aria-pressed="' + (b.framing === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div></div>' +
      rng('scale', '大小', b.scale, 0.4, 3, 0.01) + rng('x', '左右', b.x, -0.6, 0.6, 0.01) + rng('y', '上下', b.y, -0.6, 0.6, 0.01) +
      '<button type="button" class="av-ghost" data-t="resetPos" style="margin-top:8px;height:40px">位置大小回到預設</button></div></section>';
    h += '<section class="av-sec"><div class="av-h"><b>通話背景</b></div><div class="av-chips">' +
      BGS.map(function (g) { return '<button type="button" class="av-chip" data-t="bg" data-k="' + g[0] + '" aria-pressed="' + (b.bg === g[0]) + '"><i style="background:' + g[2] + '"></i>' + g[1] + '</button>'; }).join('') +
      '<button type="button" class="av-chip" data-t="bgImg" aria-pressed="' + (b.bg === 'image') + '">' + svg(IC.img) + (b.bg === 'image' ? '換一張圖' : '自己的圖片') + '</button>' +
      (b.bg === 'image' ? '<button type="button" class="av-chip" data-t="bgClear">拿掉圖片</button>' : '') + '</div>' +
      '<p class="av-note">「通話原本的」是 TA 頭像糊開的底色。</p></section>';
    if (b.kind === 'live2d' && m) {
      var ex = (m.info && m.info.expressions) || [];
      h += '<section class="av-sec"><div class="av-h"><b>表情對應</b><span>聊天的情緒 → 模型的表情</span></div><div class="av-panel">';
      if (!ex.length) h += '<p class="av-note" style="margin:0">這個模型沒有表情檔（.exp3.json），會改用眉毛、嘴角、臉紅這些常見參數做出情緒（有的模型參數名不同就不會動）。</p>';
      else h += EMOS.slice(1).map(function (e) {
        var cur = (b.map || {})[e[0]] || '';
        return '<div class="av-row"><label for="avmap-' + e[0] + '">' + e[1] + '</label><select id="avmap-' + e[0] + '" data-t="map" data-k="' + e[0] + '"><option value="">（不換表情檔，用參數）</option>' +
          ex.map(function (n) { return '<option value="' + esc(n) + '"' + (n === cur ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></div>';
      }).join('');
      h += '</div><p class="av-note">在預覽下面點情緒，就能看到換上去的樣子。</p></section>';
    }
    if (m && ((m.warn && m.warn.length) || (m.kind === 'vrm' && m.info))) {
      h += '<section class="av-sec"><div class="av-h"><b>這個模型</b></div><div class="av-panel">';
      if (m.kind === 'vrm' && m.info) {
        h += '<p class="av-note" style="margin:0">' + (m.info.title ? '名稱：' + esc(m.info.title) + '　' : '') + (m.info.author ? '作者：' + esc(m.info.author) : '') + '（VRM ' + esc(m.info.version) + '）</p>';
        if (m.info.license && m.info.license.length) h += '<ul class="av-lic">' + m.info.license.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
      }
      (m.warn || []).forEach(function (w) { h += '<p class="av-warn">' + esc(w) + '</p>'; });
      h += '</div></section>';
    }
    return h;
  }
  function rng(k, label, v, lo, hi, st) {
    return '<div class="av-row"><label for="avr-' + k + '">' + label + '</label><input id="avr-' + k + '" type="range" data-t="rng" data-k="' + k + '" min="' + lo + '" max="' + hi + '" step="' + st + '" value="' + (+v || (k === 'scale' ? 1 : 0)) + '"><output id="avo-' + k + '">' + fmt(k, v) + '</output></div>';
  }
  function fmt(k, v) { v = +v || (k === 'scale' ? 1 : 0); return k === 'scale' ? Math.round(v * 100) + '%' : (v > 0 ? '+' : '') + Math.round(v * 100); }

  // ---------- 預覽（iframe 只開一個，換角色、離開才收） ----------
  function teardownPreview() {
    if (S.pv) { try { S.stage && S.stage.destroy(); } catch (e) { /* 略過 */ } S.pv.remove(); }
    S.pv = null; S.stage = null; S.stageState = ''; S.pvFor = '';
  }
  function syncPreview() {
    var box = document.getElementById('avpv'); if (!box) return;
    var b = curBind(), c = chOf(S.cid);
    var showMine = b && S.tab === b.kind;
    if (!showMine) {
      if (S.stage) { try { S.stage.destroy(); } catch (e) { /* 略過 */ } S.pvFor = ''; }
      if (S.pv) S.pv.hidden = true;
      var empty = box.querySelector('.av-pv-empty') || box.appendChild(document.createElement('div'));
      empty.className = 'av-pv-empty'; empty.hidden = false;
      if (S.tab === 'builtin') {
        var bi = S.builtin;
        empty.innerHTML = (bi && bi.poster ? '<span class="av-face" style="border-radius:24px;width:150px;height:200px"><img src="' + esc(bi.poster) + '" alt="" style="object-fit:contain"></span>' : face(c)) + '<b>' + (b ? '現在用的是「' + esc(modelName(b.model) || '我的模型') + '」' : '用內建的樣子') + '</b><span>' + (b ? '想改回內建，點下面「改回內建」。' : bi && bi.live2d ? '通話接通後，TA 會用內建的 Live2D 出現。' : '通話時顯示 TA 的頭像。') + '</span>';
      } else empty.innerHTML = '<b>' + (S.tab === 'vrm' ? '選一個 VRM' : '選一個 Live2D') + '</b><span>從下面選「用這個」，或匯入新的模型。<br>綁好之後，這裡可以預覽、試表情、試講話。</span>';
      var bar0 = box.querySelector('.av-pv-bar'); if (bar0) bar0.hidden = true;
      return;
    }
    var em = box.querySelector('.av-pv-empty'); if (em) em.hidden = true;
    if (!S.pv) {
      var f = document.createElement('iframe');
      f.title = '形象預覽'; f.setAttribute('allowtransparency', 'true');
      f.src = 'avatar-stage.html?mode=preview';
      box.appendChild(f); S.pv = f;
      var tip = document.createElement('span'); tip.className = 'av-pv-tip'; tip.id = 'avpvtip'; tip.textContent = '拖曳移動・兩指／滾輪縮放'; box.appendChild(tip);
      var bar = document.createElement('div'); bar.className = 'av-pv-bar'; bar.id = 'avpvbar';
      bar.innerHTML = '<button type="button" class="say" data-t="say">試講話</button>' + EMOS.map(function (e) { return '<button type="button" data-t="emo" data-k="' + e[0] + '" aria-pressed="false">' + e[1] + '</button>'; }).join('');
      box.appendChild(bar);
      f.addEventListener('load', function () { S.stage = f.contentWindow && f.contentWindow.YWAvatarStage; openStage(); });
    } else { S.pv.hidden = false; openStage(); }
    var bar1 = box.querySelector('.av-pv-bar'); if (bar1) bar1.hidden = false;
    markEmo();
  }
  function openStage() {
    var st = S.stage, b = curBind(); if (!st || !b) return;
    var key = b.model;
    if (S.pvFor === key) return;
    S.pvFor = key; S.emo = 'neutral'; markEmo();
    st.onstate = function (d) {
      S.stageState = d.state;
      if (d.state === 'ready') {
        // 還沒有縮圖（Live2D 匯入時拍不到）：載好一下下之後拍一張
        var m = S.models.filter(function (x) { return x.id === key; })[0];
        if (m && !m.thumb) setTimeout(function () {
          if (!S.stage || S.pvFor !== key) return;
          var t = S.stage.snapshot(192);
          if (t) A.setThumb(key, t).then(function () { m.thumb = t; });
        }, 1100);
      }
    };
    st.onmove = function (p) {
      var nb = A.update(S.cid, p); if (!nb) return;
      ['scale', 'x', 'y'].forEach(function (k) { var i = document.getElementById('avr-' + k), o = document.getElementById('avo-' + k); if (i) i.value = nb[k]; if (o) o.textContent = fmt(k, nb[k]); });
    };
    st.open(b.model, b, { charId: S.cid, edit: true, inset: { top: 0.04, bottom: 0.14 } });
  }
  function markEmo() { Array.prototype.forEach.call(document.querySelectorAll('#avpvbar [data-t=emo]'), function (x) { x.setAttribute('aria-pressed', String(x.dataset.k === S.emo)); }); }

  // ---------- 匯入 ----------
  var STEP = { unzip: '正在解壓縮…', read: '正在讀檔…', check: '正在檢查格式…', save: '正在存到這台裝置…', done: '好了' };
  function doImport(kind, files) {
    if (!files || !files.length || S.busy) return;
    var first = files[0], label = kind === 'vrm' ? 'VRM' : 'Live2D';
    busy(true, '正在匯入 ' + label + '…', (first.name || '') + (files.length > 1 ? ' 等 ' + files.length + ' 個檔' : ''), 0.03);
    var onProgress = function (p) { busy(true, STEP[p.step] || '處理中…', first.name || '', p.step === 'save' ? 0.85 : p.step === 'check' ? 0.6 : Math.max(0.05, p.p * 0.55)); };
    var job = kind === 'vrm' ? A.importVRM(first, { onProgress: onProgress }) : A.importLive2D(files.length === 1 ? first : files, { onProgress: onProgress });
    job.then(function (meta) {
      busy(false);
      if (S.cid) A.bind(S.cid, meta);
      return loadModels().then(function () {
        S.tab = kind; renderBody();
        var c = chOf(S.cid);
        toast('匯入好了' + (c ? '，已經換給 ' + c.name : ''));
        if (meta.warn && meta.warn.length) sheet('<h2>匯入好了，有幾件事提醒你</h2><ul>' + meta.warn.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul><button type="button" class="av-btn" data-t="close">知道了</button>');
      });
    }, function (e) {
      busy(false);
      console.warn('[形象] 匯入失敗', e);
      sheet('<h2>' + label + ' 沒有匯入成功</h2><p>' + esc(e && e.human ? e.message : '讀檔的時候出了問題：' + String(e && e.message || e).slice(0, 120)) + '</p><button type="button" class="av-btn" data-t="close">好</button>');
    });
  }
  fZip.addEventListener('change', function () { var f = Array.prototype.slice.call(fZip.files || []); fZip.value = ''; doImport('live2d', f); });
  fDir.addEventListener('change', function () { var f = Array.prototype.slice.call(fDir.files || []); fDir.value = ''; doImport('live2d', f); });
  fVrm.addEventListener('change', function () { var f = Array.prototype.slice.call(fVrm.files || []); fVrm.value = ''; doImport('vrm', f); });
  fBg.addEventListener('change', function () {
    var f = fBg.files && fBg.files[0]; fBg.value = ''; if (!f || !S.cid) return;
    busy(true, '正在換背景…', '', 0.5);
    A.setBgImage(S.cid, f).then(function () {
      busy(false); A.update(S.cid, { bg: 'image' }); renderBody();
      if (S.stage) S.stage.config({ bg: 'image', bgRev: Date.now() });
    }, function (e) { busy(false); toast(e && e.message || '背景沒有換成功'); });
  });

  // ---------- 表單 ----------
  function sheet(html) {
    sheetWrap.innerHTML = '<div class="av-scrim" data-t="close"></div><div class="av-sheet" role="dialog" aria-modal="true">' + html + '</div>';
    sheetWrap.hidden = false;
    var f = sheetWrap.querySelector('input, .av-btn'); if (f) setTimeout(function () { try { f.focus(); } catch (e) { /* 略過 */ } }, 60);
  }
  function closeSheet() { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; }
  function moreSheet(id) {
    var m = S.models.filter(function (x) { return x.id === id; })[0]; if (!m) return;
    var users = A.boundTo(id).map(function (k) { var c = chOf(k); return c ? c.name : ''; }).filter(Boolean);
    sheet('<h2>' + esc(m.name) + '</h2><p>' + (m.kind === 'vrm' ? 'VRM' : 'Live2D') + '・' + A.mb(m.size) + '・' + ago(m.at) + (users.length ? '<br>用在：' + esc(users.join('、')) : '') + '</p>' +
      '<input type="text" id="avrename" maxlength="40" value="' + esc(m.name) + '" aria-label="名字">' +
      '<button type="button" class="av-btn" data-t="rename" data-id="' + esc(id) + '">改名字</button>' +
      '<button type="button" class="av-ghost danger" data-t="del" data-id="' + esc(id) + '">刪掉這個模型</button>' +
      '<button type="button" class="av-ghost" data-t="close">取消</button>');
  }
  function delSheet(id) {
    var m = S.models.filter(function (x) { return x.id === id; })[0]; if (!m) return;
    var users = A.boundTo(id).map(function (k) { var c = chOf(k); return c ? c.name : ''; }).filter(Boolean);
    sheet('<h2>刪掉「' + esc(m.name) + '」？</h2><p>會從這台裝置移除，空出 ' + A.mb(m.size) + '。' + (users.length ? esc(users.join('、')) + ' 會改回內建的樣子。' : '') + '刪掉之後要重新匯入才能再用。</p>' +
      '<button type="button" class="av-btn" data-t="delYes" data-id="' + esc(id) + '" style="background:var(--bad);color:#2a0a0a">刪掉</button><button type="button" class="av-ghost" data-t="close">先不要</button>');
  }

  // ---------- 動作 ----------
  var saveT = 0;
  function patch(p) {
    if (!S.cid) return;
    var nb = A.update(S.cid, p);
    if (S.stage && nb) S.stage.config(p);
    return nb;
  }
  root.addEventListener('click', function (e) {
    var el = e.target.closest('[data-t]'); if (!el || !root.contains(el)) return;
    var t = el.dataset.t, k = el.dataset.k, id = el.dataset.id;
    if (S.busy && t !== 'back') return;
    switch (t) {
      case 'back':
        if (!sheetWrap.hidden) { closeSheet(); return; }
        if (S.cid && !S.fixed) { S.cid = ''; render(); return; }
        if (W) W.back(); else history.back();
        break;
      case 'close': closeSheet(); break;
      case 'pick': S.cid = id; var bb = A.binding(id); S.tab = bb ? bb.kind : 'builtin'; loadBuiltin(id); render(); break;
      case 'tab': S.tab = k; renderBody(); break;
      case 'useBuiltin': if (curBind()) { A.unbind(S.cid); toast('改回內建了'); } renderBody(); break;
      case 'use': {
        var m = S.models.filter(function (x) { return x.id === id; })[0]; if (!m) return;
        var was = curBind();
        if (was && was.model === id) return;
        A.bind(S.cid, m); S.pvFor = '';
        var c = chOf(S.cid); toast((c ? c.name : 'TA') + ' 的形象換成「' + m.name + '」');
        renderBody();
        break;
      }
      case 'more': moreSheet(id); break;
      case 'rename': { var v = (document.getElementById('avrename') || {}).value || ''; v = v.trim(); if (!v) { toast('名字不能空白'); return; } A.rename(id, v).then(loadModels).then(function () { closeSheet(); renderBody(); }); break; }
      case 'del': delSheet(id); break;
      case 'delYes':
        busy(true, '正在刪除…', '', 0.5);
        A.remove(id).then(loadModels).then(function () { busy(false); closeSheet(); S.pvFor = ''; renderBody(); toast('刪掉了'); }, function (er) { busy(false); toast(er && er.message || '沒有刪成功'); });
        break;
      case 'addZip': fZip.click(); break;
      case 'addDir': fDir.click(); break;
      case 'addVrm': fVrm.click(); break;
      case 'framing': patch({ framing: k }); Array.prototype.forEach.call(root.querySelectorAll('[data-t=framing]'), function (x) { x.setAttribute('aria-pressed', String(x.dataset.k === k)); }); break;
      case 'resetPos': { var nb = patch({ x: 0, y: 0, scale: 1 }); if (nb) ['scale', 'x', 'y'].forEach(function (q) { var i = document.getElementById('avr-' + q), o = document.getElementById('avo-' + q); if (i) i.value = nb[q]; if (o) o.textContent = fmt(q, nb[q]); }); break; }
      case 'bg': patch({ bg: k }); renderBody(); break;
      case 'bgImg': fBg.click(); break;
      case 'bgClear': A.clearBgImage(S.cid).then(function () { patch({ bg: 'none' }); renderBody(); }); break;
      case 'emo': S.emo = k; markEmo(); if (S.stage) S.stage.emotion(k, { hold: 0 }); break;
      case 'say': {
        if (!S.stage) return;
        var line = SAMPLES[(S.sayN = ((S.sayN || 0) + 1)) % SAMPLES.length];
        var got = S.stage.react(line, { hold: 0 }); S.stage.talk(line);
        if (got) { S.emo = got; markEmo(); }
        toast('「' + line + '」', 3200);
        break;
      }
    }
  });
  root.addEventListener('input', function (e) {
    var el = e.target; if (!el || el.dataset.t !== 'rng') return;
    var k = el.dataset.k, v = +el.value, o = document.getElementById('avo-' + k);
    if (o) o.textContent = fmt(k, v);
    var p = {}; p[k] = v;
    if (S.stage) S.stage.config(p);
    clearTimeout(saveT); saveT = setTimeout(function () { A.update(S.cid, p); }, 200);
  });
  root.addEventListener('change', function (e) {
    var el = e.target; if (!el || el.dataset.t !== 'map') return;
    var b = curBind(); if (!b) return;
    var map = Object.assign({}, b.map || {}); if (el.value) map[el.dataset.k] = el.value; else delete map[el.dataset.k];
    patch({ map: map });
    if (S.stage) { S.emo = el.dataset.k; markEmo(); S.stage.emotion(el.dataset.k, { hold: 0 }); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheetWrap.hidden) closeSheet(); });
  // 別的地方改了（例如在通話裡拖曳過）：重新讀
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.avatar.rev' && !S.busy) loadModels().then(function () { if (S.cid) renderBody(); else render(); }); });
  window.addEventListener('pagehide', teardownPreview);

  // ---------- 開始 ----------
  var want = '';
  try { want = sessionStorage.getItem('warmth.avatar.char') || ''; sessionStorage.removeItem('warmth.avatar.char'); } catch (e) { want = ''; }
  if (!want) { try { want = new URLSearchParams(location.search).get('char') || ''; } catch (e) { want = ''; } }
  if (want) { S.cid = want; S.fixed = true; var b0 = A.binding(want); S.tab = b0 ? b0.kind : 'builtin'; loadBuiltin(want); }
  loadModels().then(function () { render(); loadChars(); });
})();
