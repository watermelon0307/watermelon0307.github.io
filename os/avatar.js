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

  var S = { chars: [], loaded: false, err: '', cid: '', tab: 'builtin', models: [], usage: null, builtin: null, pv: null, stage: null, stageState: '', emo: 'neutral', busy: false,
    info: null, pvTab: 'emo', curExp: '', pq: '', partQ: '' };
  // 整體色調的預設組合
  var TONES = [['orig', '原色', { hue: 0, sat: 1, bri: 1 }, 'linear-gradient(135deg,#f6d7c8,#c9a6d8)'], ['warm', '暖陽', { hue: -12, sat: 1.12, bri: 1.04 }, 'linear-gradient(135deg,#ffd29a,#e08a6a)'],
    ['cool', '冷調', { hue: 24, sat: 0.92, bri: 1 }, 'linear-gradient(135deg,#bfe3ff,#7c9de0)'], ['pink', '粉嫩', { hue: -28, sat: 1.18, bri: 1.06 }, 'linear-gradient(135deg,#ffd0e4,#f08cb8)'],
    ['night', '夜晚', { hue: 12, sat: 0.8, bri: 0.82 }, 'linear-gradient(135deg,#5b6aa8,#1d2347)'], ['mono', '黑白', { hue: 0, sat: 0, bri: 1 }, 'linear-gradient(135deg,#eee,#555)'],
    ['vivid', '鮮豔', { hue: 0, sat: 1.5, bri: 1.02 }, 'linear-gradient(135deg,#ff6b8a,#5fd3ff)']];
  // 部位：名字猜得到的先列成快捷鍵
  var PARTS_GUESS = [['hair', '頭髮', /hair|髮|发|頭髮|头发|前髪|後髪|后发|前发|髪/i, '#E8A0BF'], ['eye', '眼睛', /eye(?!brow|lash|lid)|眼球|瞳|眼珠|虹彩|目(?!.?[眉蓋])/i, '#7FB3FF'],
    ['cloth', '衣服', /cloth|shirt|dress|coat|skirt|衣|服|裙|外套|上衣|制服/i, '#9FD6B8'], ['acc', '飾品', /acc|ribbon|bow|hat|飾|饰|蝴蝶結|帽|髮飾|头饰|頭飾/i, '#FFD27F'],
    ['skin', '皮膚', /skin|face(?!.?shadow)|膚|肤|臉|脸|顔|身体|身體/i, '#FFD9C7']];
  var TOUCH_EMO = [['f:happy', '開心'], ['f:shy', '害羞'], ['f:surprised', '驚訝'], ['f:angry', '生氣'], ['f:sad', '難過'], ['f:think', '思考']];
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
  var pend = null, pendT = 0;   // 拉桿拉動中的設定：先套到預覽，停一下才存（不要每一格都寫 localStorage）
  var visible = true, studio = null;
  // Keep one selection through file-picker, decode and foreground
  // transitions. A replacement character can reuse the original id.
  var selection=null, roster=0, choosing=null, libraryOnly=false;
  function select(id) {
    libraryOnly=false;
    selection=id ? A.ticket(id) : null;
    S.cid=selection?id:'';
    return !!selection;
  }
  function selected(access) {
    return !!access && access===selection && access.current() && W?.isCurrentProfile?.()!==false;
  }
  function write(fn) {
    try {
      const result=fn();
      if(result)return result;
    } catch { /* the previous saved binding stays in effect */ }
    toast(window.WarmthI18n?.t('looks.lookStorage') || '設定沒有儲存');
    return null;
  }
  function retire(id) {
    if (!id)return;
    roster++;
    S.chars=S.chars.filter(c=>c.id!==id);
    if (id===S.cid) {
      clearTimeout(pendT); pend=null;
      select(''); S.fixed=false; S.builtin=null; S.info=null;
      closet?.close(); closeStudio(true); closeSheet();
      render();
      toast('角色已變更，已收起原本的形象。');
    } else if (!S.cid) render();
  }
  function removed(event) { retire(event.detail?.id); }
  try { window.top.addEventListener('yw-char-gone',removed); } catch {}
  window.addEventListener('pagehide',function(event){
    if (!event.persisted) try {window.top.removeEventListener('yw-char-gone',removed);}catch{}
  });
  function intent(el) {
    return {el,access:selection,libraryOnly,before:JSON.stringify(A.binding(S.cid))};
  }
  function beginPicker(el) {
    choosing=intent(el);
    el.click();
  }
  function picked(el) {
    const saved=choosing?.el===el ? choosing : intent(el);
    choosing=null;
    return saved;
  }

  // Capacitor passes target=_blank to the OS. An external browser can't
  // resolve capacitor://localhost or see this profile's IndexedDB.
  function inApp() {
    try {
      var app = window.top;
      return location.protocol === 'capacitor:' || app.Capacitor?.isNativePlatform?.() ||
        app.navigator.standalone === true || app.matchMedia?.('(display-mode: standalone)').matches;
    } catch (_) { return false; }
  }
  function closeStudio(leavePage) {
    if (!studio) return false;
    var current = studio;
    if (!leavePage && current.back && current.back()) return true;
    studio = null;
    current.suspend?.();
    current.frame.remove();
    current.panel.close();
    current.panel.remove();
    if (!leavePage && W?.isCurrentProfile?.() !== false) {
      syncPreview();
      if (current.trigger.isConnected) current.trigger.focus({ preventScroll: true });
    }
    return true;
  }
  function releaseAfterShare(fs, folder) {
    // Android can finish the chooser while the receiving app is still
    // reading the file. Keep only the expiry task, not the WebGL frame.
    if (!/^oc-studio-\d+-\d+-\d+$/.test(folder)) return;
    window.top.setTimeout(function () {
      fs.rmdir({ path: folder, directory: 'CACHE', recursive: true }).catch(function () {});
    }, 5 * 60 * 1000);
  }
  function enterStudio(link, target) {
    if (studio || S.busy || !visible || W?.isCurrentProfile?.() === false || !flush()) return;
    var panel = document.createElement('dialog');
    panel.className = 'av-oc-window';
    panel.setAttribute('aria-label', 'OC Studio 3D');
    panel.innerHTML = '<div class="av-oc-wait"><button type="button">‹ 返回形象</button><span role="status">正在載入工作室…</span></div>';
    var frame = document.createElement('iframe');
    frame.title = 'OC Studio 3D 角色工作室';
    frame.allow = "camera 'self'; fullscreen 'self'; microphone 'none'";
    // Use a file path, not a directory that could resolve to the app shell.
    target.pathname += 'index.html';
    var current = { panel: panel, frame: frame, trigger: link };
    frame.ocStudioHost = {
      releaseAfterShare: releaseAfterShare,
      active: function () { return studio === current && visible && W?.isCurrentProfile?.() !== false; },
      close: function () { if (studio === current) closeStudio(false); },
      ready: function (hooks) {
        if (studio !== current) return;
        current.suspend = hooks.suspend;
        current.resume = hooks.resume;
        current.back = hooks.back;
        panel.firstElementChild.hidden = true;
        if (visible) frame.focus(); else current.suspend();
      }
    };
    panel.querySelector('button').onclick = frame.ocStudioHost.close;
    panel.oncancel = function (e) { e.preventDefault(); closeStudio(false); };
    panel.onclose = function () { if (studio === current) closeStudio(false); };
    root.appendChild(panel);
    studio = current;
    panel.showModal();
    // Drop the viewer's model before allocating a second WebGL context.
    if (S.stage) { S.stage.pause(true); S.stage.destroy(); S.pvFor = ''; }
    frame.src = target.href;
    panel.appendChild(frame);
    frame.addEventListener('load', function () {
      if (!current.suspend) panel.querySelector('span').textContent = '若工作室未顯示，請連網後重新開啟。';
    });
  }
  root.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target.closest('a[href]');
    if (!link || !inApp()) return;
    var target = new URL(link.href);
    if (target.protocol !== location.protocol || target.host !== location.host ||
        target.pathname !== new URL('../oc-studio/', location.href).pathname) return;
    e.preventDefault();
    enterStudio(link, target);
  });
  if (W && typeof W.handleBack === 'function') {
    var originalBack = W.handleBack;
    W.handleBack = function () { return closeStudio(false) || originalBack.apply(this, arguments); };
  }
  function pendingFor(b) { return b && pend && selected(pend.access) && pend.owner === S.cid && pend.model === b.model && pend.since === b.at; }
  function curBind() { var b = S.cid ? A.binding(S.cid) : null; return pendingFor(b) ? Object.assign(b, pend.patch) : b; }
  function live(p) {
    var b = S.cid && A.binding(S.cid);
    if (!b || !selected(selection)) return;
    if (S.stage) S.stage.config(p);
    if (!pendingFor(b)) pend = { owner:S.cid, access:selection, model:b.model, since:b.at, patch:{} };
    Object.assign(pend.patch, p);
    clearTimeout(pendT); pendT = setTimeout(flush, 260);
  }
  function flush() {
    clearTimeout(pendT);
    if (!pend) return true;
    var x = pend, same = pendingFor(A.binding(x.owner));
    pend = null;
    if (!same || W?.isCurrentProfile?.() === false) return false;
    var saved = write(()=>A.update(x.owner, x.patch));
    if (saved && Object.keys(x.patch).every(k=>JSON.stringify(saved[k])===JSON.stringify(x.patch[k]))) return true;
    toast(window.WarmthI18n?.t('looks.lookStorage') || '設定沒有儲存');
    return false;
  }
  function modelName(id) { var m = S.models.filter(function (x) { return x.id === id; })[0]; return m ? m.name : ''; }

  // ---------- 資料 ----------
  function loadChars() {
    if (!W || !W.api) { S.loaded = true; S.err = '要從餘溫主畫面打開才讀得到角色'; render(); return; }
    var seq=++roster;
    W.api('/api/characters?view=avatar').then(function (l) {
      if (seq!==roster || W.isCurrentProfile?.()===false)return;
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
    W.api('/api/characters?view=avatar&who=' + encodeURIComponent(id)).then(function (d) {
      if (S.cid !== id || !selected(selection)) return;
      var st = d && d.builtin;
      S.builtin = { live2d: !!st?.live2d || id === 'official_songzhiyuan', poster: st && st.poster ? new URL('../' + st.poster, location.href).href : '' };
      if (S.tab === 'builtin') renderBody();
    }, function () { /* 讀不到就不說 */ });
  }

  var closet = window.YWWardrobe && window.YWWardrobe.init({
    cid: function () { return selected(selection) ? S.cid : ''; }, actor: function () { return chOf(S.cid); },
    pause: function (on) { if (S.stage) S.stage.pause(on || !visible); },
    apply: function () {
      var look = A.binding(S.cid);
      S.tab = look ? look.kind : 'builtin'; S.info = null;
      render();
    },
    esc: esc, toast: toast, flush: flush
  });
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
      const assigned = A.bindings();
      h += '<div class="av-list">' + S.chars.map(function (c) {
        var b = Object.hasOwn(assigned,c.id) && assigned[c.id], sub = b ? (b.kind === 'vrm' ? 'VRM：' : 'Live2D：') + (modelName(b.model) || '我的模型') : '內建';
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
    if (S.cid && !selected(selection))return retire(S.cid);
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
      const othersByModel = new Map();
      if (mods.length) {
        const names = new Map(S.chars.map(c=>[c.id,c.name]));
        for (const [cid,look] of Object.entries(A.bindings())) {
          if (cid===S.cid || !names.get(cid)) continue;
          if (!othersByModel.has(look.model)) othersByModel.set(look.model,[]);
          othersByModel.get(look.model).push(names.get(cid));
        }
      }
      h += '<section class="av-sec"><div class="av-h"><b>' + (tab === 'vrm' ? '我的 VRM' : '我的 Live2D') + '</b><span>點「用這個」綁給這位角色</span></div>';
      if (!mods.length) h += '<div class="av-empty">' + (tab === 'vrm' ? '還沒有 VRM。可直接匯入 .vrm 檔，或<a href="../oc-studio/?v=6.3.0#face-pro-vrm" target="_blank" rel="noopener">用星芋試試面捕 PRO ↗</a>。' : '還沒有 Live2D 模型。匯入 zip 或整個模型資料夾。') + '</div>';
      else h += '<div class="av-mods">' + mods.map(function (m) {
        var on = b && b.model === m.id, others = othersByModel.get(m.id) || [];
        var sub = A.mb(m.size) + '・' + ago(m.at) + (m.kind === 'live2d' && m.info ? '・表情 ' + (m.info.expressions || []).length + ' 個' : '') + (others.length ? '・也給了 ' + others.join('、') : '');
        var capture = m.kind === 'vrm' ? '<a class="av-face-link" target="_blank" rel="noopener" href="../oc-studio/?v=6.3.0#face-pro/' + encodeURIComponent(m.id) + '" aria-label="在面捕 PRO 開啟 ' + esc(m.name) + '">面捕 PRO ↗</a>' : '';
        return '<div class="av-mod' + (on ? ' on' : '') + '"><span class="av-thumb">' + (m.thumb ? '<img src="' + esc(m.thumb) + '" alt="">' : (m.kind === 'vrm' ? 'VRM' : 'L2D')) + '</span><div><b>' + esc(m.name) + '</b><small>' + esc(sub) + '</small>' + capture + '</div>' +
          '<button type="button" class="av-use" data-t="use" data-id="' + esc(m.id) + '">' + (on ? '用中' : '用這個') + '</button>' +
          '<button type="button" class="av-more" data-t="more" data-id="' + esc(m.id) + '" aria-label="' + esc(m.name) + '的更多動作">' + svg(IC.more) + '</button></div>';
      }).join('') + '</div>';
      h += '<label class="av-library-only"><input id="av-library-only" type="checkbox"'+(libraryOnly?' checked':'')+'>'+esc(window.WarmthI18n.t('looks.libraryOnly'))+'</label>';
      h += tab === 'vrm'
        ? '<div class="av-btns one"><button type="button" class="av-btn" data-t="addVrm">' + svg(IC.up) + '匯入 VRM（.vrm / .zip）</button></div>'
        : '<div class="av-btns"><button type="button" class="av-btn" data-t="addZip">' + svg(IC.up) + '選 zip 檔</button><button type="button" class="av-ghost" data-t="addDir">' + svg(IC.folder) + '選資料夾</button></div>';
      h += '<p class="av-note">檔案上限 ' + A.mb(A.LIMIT.file) + '。' + (tab === 'vrm' ? '若 .vrm 呈灰色，請在「檔案」長按模型，選「壓縮」，再匯入只有一個 VRM 的 ZIP。表情和嘴型依模型設定。' : '手機選不了資料夾的話，先在電腦把模型資料夾壓成 zip。') + '</p></section>';
    }
    if (closet) h += '<section class="av-sec" id="avlooks"></section>';
    if (b && tab === b.kind) h += adjustSec(b);
    h += helpSec();
    body.innerHTML = h;
    if (closet) closet.render(document.getElementById('avlooks'));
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
    if (b.kind === 'live2d' && m) h += '<div id="avl2d">' + l2dHtml(b, m) + '</div>';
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
  // ---------- Live2D：表情、顏色、點她的反應、參數（預覽載好、讀到模型資訊之後才畫完整） ----------
  function renderL2D() {
    var box = document.getElementById('avl2d'), b = curBind(); if (!box || !b || b.kind !== 'live2d') return;
    var m = S.models.filter(function (x) { return x.id === b.model; })[0]; if (!m) return;
    var y = view.scrollTop; box.innerHTML = l2dHtml(b, m); view.scrollTop = y;
  }
  function partName(p) { return p.name || p.id; }
  function guessParts() {
    var inf = S.info; if (!inf || !inf.parts) return [];
    return PARTS_GUESS.map(function (g) {
      // 名字對得上的部件裡，最上層那幾個（前髮、後髮常常是兄弟）一起改
      var hits = inf.parts.filter(function (p) { return g[2].test(p.name || '') || g[2].test(p.id); });
      if (!hits.length) return null;
      var top = Math.min.apply(null, hits.map(function (p) { return p.depth; }));
      var ids = hits.filter(function (p) { return p.depth === top; }).slice(0, 8).map(function (p) { return p.id; });
      return { key: g[0], label: g[1], id: ids.join(','), ids: ids, def: g[3] };
    }).filter(Boolean);
  }
  // 表情設定、顏色、點 TA 的反應：可以收起來（預設收著），開關記在 localStorage「warmth.avatar.fold」
  var FOLD = (function () { try { return JSON.parse(localStorage.getItem('warmth.avatar.fold') || '{}') || {}; } catch (e) { return {}; } })();
  function fopen(k) { return FOLD[k] ? ' open' : ''; }
  function l2dHtml(b, m) {
    var inf = S.info, ex = inf ? inf.expressions : ((m.info && m.info.expressions) || []), h = '';
    var wait = !inf ? '<p class="av-note" style="margin:0">預覽載好之後，這裡會列出這個模型的部件和參數。</p>' : '';
    // 表情
    h += '<section class="av-sec"><details class="av-adv" data-fold="exp"' + fopen('exp') + '><summary><b>表情設定</b><span>' + (ex.length ? '偵測到 ' + ex.length + ' 個表情檔' : '這個模型沒有表情檔') + '</span></summary><div class="av-panel">';
    if (!ex.length) h += '<p class="av-note" style="margin:0">沒有表情檔（.exp3.json）：會改用眉毛、嘴角、臉紅這些常見參數做出情緒（有的模型參數名不同就不會動）。</p>';
    else {
      h += '<div class="av-chips av-exps">' + ex.map(function (n) { return '<button type="button" class="av-chip" data-t="expTry" data-k="' + esc(n) + '" aria-pressed="' + (S.curExp === n) + '">' + esc(expLabel(b, n)) + '</button>'; }).join('') + '</div>' +
        '<p class="av-note">點一下在預覽試看，再點一次回到平常。</p>' +
        '<div class="av-row" style="margin-top:6px"><label for="avbase">平常就帶著</label><select id="avbase" data-t="baseExp"><option value="">（不帶表情）</option>' + ex.map(function (n) { return '<option value="' + esc(n) + '"' + (b.baseExp === n ? ' selected' : '') + '>' + esc(expLabel(b, n)) + '</option>'; }).join('') + '</select></div>' +
        '<div class="av-sub">聊天的情緒 → 換成哪個表情</div>' +
        EMOS.slice(1).map(function (e) {
          var cur = (b.map || {})[e[0]] || '';
          return '<div class="av-row"><label for="avmap-' + e[0] + '">' + e[1] + '</label><select id="avmap-' + e[0] + '" data-t="map" data-k="' + e[0] + '"><option value="">（不換表情檔，用參數）</option>' +
            ex.map(function (n) { return '<option value="' + esc(n) + '"' + (n === cur ? ' selected' : '') + '>' + esc(expLabel(b, n)) + '</option>'; }).join('') + '</select></div>';
        }).join('') +
        '<button type="button" class="av-ghost" data-t="labels" style="margin-top:10px;height:40px">幫表情取名字</button>';
    }
    h += '</div></details></section>';
    // 顏色
    var t = b.tone || {}, parts = b.parts || {}, hide = b.hide || {}, pids = Object.keys(parts), hids = Object.keys(hide).filter(function (k) { return hide[k]; });
    var pById = {}; if (inf) inf.parts.forEach(function (p) { pById[p.id] = p; });
    h += '<section class="av-sec"><details class="av-adv" data-fold="col"' + fopen('col') + '><summary><b>顏色</b><span>' + (pids.length || hids.length || t.hue ? '改過了・' : '') + '只改這位角色的</span></summary><div class="av-panel">' +
      '<div class="av-chips">' + TONES.map(function (x) { var on = Math.abs((+t.hue || 0) - x[2].hue) < 1 && Math.abs((t.sat == null ? 1 : +t.sat) - x[2].sat) < 0.02 && Math.abs((t.bri == null ? 1 : +t.bri) - x[2].bri) < 0.02; return '<button type="button" class="av-chip" data-t="tonePre" data-k="' + x[0] + '" aria-pressed="' + on + '"><i style="background:' + x[3] + '"></i>' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div style="margin-top:8px">' + rngT('hue', '色相', +t.hue || 0, -180, 180, 1) + rngT('sat', '飽和', t.sat == null ? 1 : +t.sat, 0, 2, 0.01) + rngT('bri', '亮度', t.bri == null ? 1 : +t.bri, 0.5, 1.5, 0.01) + '</div>' +
      '<div class="av-sub">部位顏色<em>例如只換髮色、眼睛、衣服</em></div>';
    if (wait) h += wait;
    else {
      var gs = guessParts().filter(function (g) { return !g.ids.some(function (x) { return parts[x]; }); });
      if (gs.length) h += '<div class="av-chips">' + gs.map(function (g) { return '<button type="button" class="av-chip" data-t="paddq" data-id="' + esc(g.id) + '" data-c="' + g.def + '">＋' + g.label + '</button>'; }).join('') + '</div>';
      h += pids.length ? '<div class="av-parts">' + pids.map(function (id) {
        var o = parts[id] || {}, p = pById[id], k = o.k == null ? 0.85 : +o.k;
        return '<div class="av-part"><label class="av-sw" style="background:' + esc(o.c || '#ffffff') + '"><input type="color" data-t="pcol" data-id="' + esc(id) + '" value="' + esc(o.c || '#ffffff') + '" aria-label="' + esc(p ? partName(p) : id) + '的顏色"></label>' +
          '<div class="av-part-m"><button type="button" class="av-part-n" data-t="pflash" data-id="' + esc(id) + '">' + esc(p ? partName(p) : id) + '</button>' +
          '<div class="av-part-c"><input type="range" data-t="pk" data-id="' + esc(id) + '" min="0" max="1" step="0.01" value="' + k + '" aria-label="濃淡"><button type="button" class="av-mini" data-t="pm" data-id="' + esc(id) + '" aria-pressed="' + (o.m === 'paint') + '">' + (o.m === 'paint' ? '覆色' : '染色') + '</button></div></div>' +
          '<button type="button" class="av-x" data-t="pdel" data-id="' + esc(id) + '" aria-label="拿掉這個部位的顏色">×</button></div>';
      }).join('') + '</div><p class="av-note">「染色」疊在原本的顏色上（淺色部位效果好）；深色的頭髮、衣服換「覆色」才換得過去。點部位名字會在預覽上閃一下。</p>' : '';
      h += '<button type="button" class="av-ghost" data-t="partPick" style="margin-top:8px;height:40px">選部位改色、藏起來（' + inf.parts.length + ' 個部件）</button>';
      if (hids.length) h += '<div class="av-sub">藏起來的部件</div><div class="av-chips">' + hids.map(function (id) { var p = pById[id]; return '<button type="button" class="av-chip" data-t="unhide" data-id="' + esc(id) + '">' + esc(p ? partName(p) : id) + ' ・顯示</button>'; }).join('') + '</div>';
    }
    if (pids.length || hids.length || t.hue || (t.sat != null && t.sat != 1) || (t.bri != null && t.bri != 1)) h += '<button type="button" class="av-ghost" data-t="colReset" style="margin-top:8px;height:40px">顏色全部還原</button>';
    h += '</div></details></section>';
    // 點她的反應
    var tc = b.touch || {}, areas = [['head', '摸頭'], ['body', '戳身體']];
    if (inf && inf.hitAreas.length) inf.hitAreas.forEach(function (a) { if (!/^(head|body)$/i.test(a.name)) areas.push([a.name, '點「' + a.name + '」']); });
    var mg = inf ? Object.keys(inf.motions || {}).filter(function (g) { return !/idle/i.test(g); }) : [];
    h += '<section class="av-sec"><details class="av-adv" data-fold="touch"' + fopen('touch') + '><summary><b>點 TA 的反應</b><span>預覽、視訊通話裡都能點</span></summary><div class="av-panel">' +
      areas.map(function (a) {
        var cur = tc[a[0]] || '';
        var opts = '<option value="">自動</option><option value="none"' + (cur === 'none' ? ' selected' : '') + '>不反應</option>' +
          '<optgroup label="情緒">' + TOUCH_EMO.map(function (x) { return '<option value="' + x[0] + '"' + (cur === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</optgroup>' +
          (ex.length ? '<optgroup label="表情">' + ex.map(function (n) { return '<option value="e:' + esc(n) + '"' + (cur === 'e:' + n ? ' selected' : '') + '>' + esc(expLabel(b, n)) + '</option>'; }).join('') + '</optgroup>' : '') +
          (mg.length ? '<optgroup label="動作">' + mg.map(function (g) { var n = inf.motions[g], o = '<option value="m:' + esc(g) + '"' + (cur === 'm:' + g ? ' selected' : '') + '>' + esc(g) + (n > 1 ? '（隨機）' : '') + '</option>'; for (var i = 0; n > 1 && i < Math.min(n, 8); i++) o += '<option value="m:' + esc(g) + '#' + i + '"' + (cur === 'm:' + g + '#' + i ? ' selected' : '') + '>' + esc(g) + ' ' + (i + 1) + '</option>'; return o; }).join('') + '</optgroup>' : '');
        return '<div class="av-row"><label for="avtc-' + esc(a[0]) + '">' + esc(a[1]) + '</label><select id="avtc-' + esc(a[0]) + '" data-t="touch" data-k="' + esc(a[0]) + '">' + opts + '</select></div>';
      }).join('') +
      '<p class="av-note" style="margin:2px 0 0">「自動」：模型有對應的動作（例如 TapBody）就播，沒有就' + '摸頭害羞、戳身體開心。</p>' +
      tog('follow', '視線跟著你', '手指按著、滑鼠移過去，TA 會看過來', b.follow !== false) +
      tog('lock', '固定位置', '拖曳不會移動 TA，改成讓 TA 看著你的手指', !!b.lock) +
      '</div></details></section>';
    // 參數（進階）
    if (inf && inf.params.length) {
      var fixed = b.params || {}, nf = Object.keys(fixed).length, q = S.pq.trim().toLowerCase();
      var list = inf.params.filter(function (p) { return !q || (p.name + ' ' + p.id).toLowerCase().indexOf(q) >= 0; });
      list.sort(function (a, c) { return (fixed[c.id] != null) - (fixed[a.id] != null); });
      h += '<section class="av-sec"><details class="av-adv"' + (S.advOpen ? ' open' : '') + ' data-t="adv"><summary><b>參數（進階）</b><span>' + inf.params.length + ' 個' + (nf ? '・固定了 ' + nf + ' 個' : '') + '</span></summary><div class="av-panel">' +
        '<p class="av-note" style="margin:0 0 8px">拉了就固定在那個值（蓋過待機動作），例如換裝、手勢、髮型的切換參數。按 ↺ 放開。</p>' +
        '<input type="search" class="av-search" data-t="pq" value="' + esc(S.pq) + '" placeholder="搜尋參數名稱，例如 眼、Angle、衣" aria-label="搜尋參數">' +
        '<div id="avplist">' + paramRows(list.slice(0, 40), fixed) + '</div>' +
        (list.length > 40 ? '<p class="av-note">還有 ' + (list.length - 40) + ' 個，用搜尋找。</p>' : '') +
        (nf ? '<button type="button" class="av-ghost" data-t="paramReset" style="margin-top:8px;height:40px">全部放開</button>' : '') +
        '</div></details></section>';
    }
    return h;
  }
  function paramRows(list, fixed) {
    return list.map(function (p) {
      var f = fixed[p.id] != null, v = f ? +fixed[p.id] : p.def, st = Math.max(0.001, (p.max - p.min) / 100);
      return '<div class="av-prm' + (f ? ' on' : '') + '"><div class="av-prm-h"><b>' + esc(p.name || p.id) + '</b>' + (p.name ? '<small>' + esc(p.id) + '</small>' : '') + '<output>' + (+v).toFixed(2) + '</output>' +
        (f ? '<button type="button" class="av-mini" data-t="pfree" data-id="' + esc(p.id) + '" aria-label="放開">↺</button>' : '') + '</div>' +
        '<input type="range" data-t="prm" data-id="' + esc(p.id) + '" min="' + p.min + '" max="' + p.max + '" step="' + st + '" value="' + v + '" aria-label="' + esc(p.name || p.id) + '"></div>';
    }).join('');
  }
  function rngT(k, label, v, lo, hi, st) {
    var o = k === 'hue' ? (v > 0 ? '+' : '') + Math.round(v) + '°' : Math.round(v * 100) + '%';
    return '<div class="av-row"><label for="avt-' + k + '">' + label + '</label><input id="avt-' + k + '" type="range" data-t="tone" data-k="' + k + '" min="' + lo + '" max="' + hi + '" step="' + st + '" value="' + v + '"><output id="avto-' + k + '">' + o + '</output></div>';
  }
  function tog(k, label, sub, on) {
    return '<button type="button" class="av-tog" data-t="tog" data-k="' + k + '" role="switch" aria-checked="' + on + '"><span><b>' + label + '</b><small>' + sub + '</small></span><i aria-hidden="true"></i></button>';
  }
  // 選部位：搜尋、點一下閃一下、改色、藏起來
  function partSheet() {
    var inf = S.info, b = curBind(); if (!inf || !b) return;
    var paint = function () {
      var q = S.partQ.trim().toLowerCase(), parts = b.parts || {}, hide = b.hide || {};
      var list = inf.parts.filter(function (p) { return !q || (p.name + ' ' + p.id).toLowerCase().indexOf(q) >= 0; });
      return list.slice(0, 120).map(function (p) {
        return '<div class="av-pick" style="padding-left:' + (10 + Math.min(p.depth, 6) * 12) + 'px"><button type="button" class="av-pick-n" data-t="pflash" data-id="' + esc(p.id) + '"><b>' + esc(partName(p)) + '</b><small>' + esc(p.name ? p.id + '・' : '') + p.n + ' 個圖層</small></button>' +
          '<button type="button" class="av-mini" data-t="padd" data-id="' + esc(p.id) + '" aria-pressed="' + !!parts[p.id] + '">' + (parts[p.id] ? '已改色' : '改色') + '</button>' +
          '<button type="button" class="av-mini" data-t="phide" data-id="' + esc(p.id) + '" aria-pressed="' + !!hide[p.id] + '">' + (hide[p.id] ? '顯示' : '藏起來') + '</button></div>';
      }).join('') + (list.length > 120 ? '<p class="av-note">還有 ' + (list.length - 120) + ' 個，用搜尋找。</p>' : '') + (!list.length ? '<p class="av-note">找不到</p>' : '');
    };
    sheet('<h2>選部位</h2><p>點名字會在預覽上閃一下，看看是哪一塊。' + (inf.named ? '' : '這個模型沒有附部件名稱，只能看代號。') + '</p>' +
      '<input type="search" class="av-search" id="avpq" data-t="partq" value="' + esc(S.partQ) + '" placeholder="搜尋，例如 髮、hair、眼、衣" aria-label="搜尋部件">' +
      '<div class="av-picks" id="avpicks">' + paint() + '</div><button type="button" class="av-btn" data-t="close">好了</button>');
    S.partPaint = paint;
  }
  function labelSheet() {
    var b = curBind(), inf = S.info, ex = inf ? inf.expressions : []; if (!b || !ex.length) return;
    sheet('<h2>幫表情取名字</h2><p>表情檔的名字常常是英文或代號，取個看得懂的名字，預覽按鍵和選單都會用它。</p><div class="av-labels">' +
      ex.map(function (n, i) { return '<label class="av-lab"><span>' + esc(n) + '</span><input type="text" maxlength="12" data-n="' + esc(n) + '" id="avlab' + i + '" value="' + esc((b.label || {})[n] || '') + '" placeholder="' + esc(n) + '"></label>'; }).join('') +
      '</div><button type="button" class="av-btn" data-t="labelSave">存好</button><button type="button" class="av-ghost" data-t="close">取消</button>');
  }
  function patchL2D(p, redraw) { var nb = patch(p); if (redraw) renderL2D(); return nb; }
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
    if (studio) return;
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
      var tip = document.createElement('span'); tip.className = 'av-pv-tip'; tip.id = 'avpvtip'; box.appendChild(tip);
      var bar = document.createElement('div'); bar.className = 'av-pv-bar'; bar.id = 'avpvbar';
      box.appendChild(bar);
      renderBar();
      f.addEventListener('load', function () { S.stage = f.contentWindow && f.contentWindow.YWAvatarStage; openStage(); });
    } else { S.pv.hidden = false; openStage(); }
    var bar1 = box.querySelector('.av-pv-bar'); if (bar1) bar1.hidden = false;
    renderBar();
  }
  // 預覽下面的按鍵：情緒／這個模型自己的表情／動作
  function renderBar() {
    var bar = document.getElementById('avpvbar'), tip = document.getElementById('avpvtip'); if (!bar) return;
    var b = curBind(), inf = S.info, l2d = b && b.kind === 'live2d' && inf;
    var nE = l2d ? inf.expressions.length : 0, mg = l2d ? Object.keys(inf.motions || {}) : [];
    if (!l2d || (S.pvTab === 'exp' && !nE) || (S.pvTab === 'mot' && !mg.length)) S.pvTab = l2d ? S.pvTab : 'emo';
    if ((S.pvTab === 'exp' && !nE) || (S.pvTab === 'mot' && !mg.length)) S.pvTab = 'emo';
    if (tip) tip.textContent = b && b.lock ? '位置固定中・拖曳讓 TA 看你・點 TA 有反應' : '拖曳移動・兩指／滾輪縮放・點 TA 有反應';
    var h = '';
    if (l2d && (nE || mg.length)) {
      h += '<div class="av-pv-tabs" role="tablist" aria-label="預覽按鍵">' + [['emo', '情緒'], ['exp', '表情 ' + nE], ['mot', '動作 ' + mg.length]].filter(function (t) { return t[0] === 'emo' || (t[0] === 'exp' ? nE : mg.length); })
        .map(function (t) { return '<button type="button" role="tab" data-t="pvtab" data-k="' + t[0] + '" aria-selected="' + (S.pvTab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>';
    }
    h += '<div class="av-pv-row">';
    if (S.pvTab === 'exp') {
      h += '<button type="button" data-t="exp" data-k="" aria-pressed="' + (!S.curExp) + '">平常</button>' + inf.expressions.map(function (n) { return '<button type="button" data-t="exp" data-k="' + esc(n) + '" aria-pressed="' + (S.curExp === n) + '">' + esc(expLabel(b, n)) + '</button>'; }).join('');
    } else if (S.pvTab === 'mot') {
      mg.forEach(function (g) { var n = inf.motions[g]; for (var i = 0; i < Math.min(n, 12); i++) h += '<button type="button" data-t="mot" data-k="' + esc(g) + '" data-i="' + i + '">' + esc(g) + (n > 1 ? ' ' + (i + 1) : '') + '</button>'; });
    } else {
      h += '<button type="button" class="say" data-t="say">試講話</button>' + EMOS.map(function (e) { return '<button type="button" data-t="emo" data-k="' + e[0] + '" aria-pressed="' + (S.emo === e[0]) + '">' + e[1] + '</button>'; }).join('');
    }
    bar.innerHTML = h + '</div>';
  }
  function expLabel(b, n) { var l = b && b.label && b.label[n]; return l ? l : n; }
  function openStage() {
    if (studio) return;
    var st = S.stage, b = curBind(); if (!st || !b) return;
    var key = b.model, owner = S.cid;
    st.pause(!visible || !!root.querySelector('dialog[open]'));
    if (S.pvFor === key) return;
    S.pvFor = key; S.emo = 'neutral'; S.curExp = ''; S.info = null; markEmo();
    st.onstate = function (d) {
      S.stageState = d.state;
      if (d.state === 'ready') {
        S.info = d.info || null; renderBar(); renderL2D();
        // 還沒有縮圖（Live2D 匯入時拍不到）：載好一下下之後拍一張
        var m = S.models.filter(function (x) { return x.id === key; })[0];
        if (m && !m.thumb) setTimeout(function () {
          if (!S.stage || S.pvFor !== key) return;
          var t = S.stage.snapshot(192);
          if (t) A.setThumb(key, t).then(function () { m.thumb = t; });
        }, 1100);
      }
    };
    st.ontap = function (r) {
      if (!r || r.did === 'none') return;
      toast(r.area === 'head' ? '摸摸頭' : r.area === 'body' ? '戳了 TA 一下' : '點了「' + r.area + '」', 1100);
    };
    st.onmove = function (p) {
      if (!selected(selection) || st!==S.stage || owner!==S.cid || key!==A.binding(owner)?.model || W?.isCurrentProfile?.()===false) return;
      var nb = write(()=>A.update(owner, p)); if (!nb) return;
      ['scale', 'x', 'y'].forEach(function (k) { var i = document.getElementById('avr-' + k), o = document.getElementById('avo-' + k); if (i) i.value = nb[k]; if (o) o.textContent = fmt(k, nb[k]); });
    };
    st.open(b.model, b, { charId: S.cid, edit: true, inset: { top: 0.04, bottom: 0.14 } });
  }
  function markEmo() { Array.prototype.forEach.call(document.querySelectorAll('#avpvbar [data-t=emo]'), function (x) { x.setAttribute('aria-pressed', String(x.dataset.k === S.emo)); }); }
  function markExp() { Array.prototype.forEach.call(document.querySelectorAll('#avpvbar [data-t=exp]'), function (x) { x.setAttribute('aria-pressed', String(x.dataset.k === S.curExp)); }); }

  // ---------- 匯入 ----------
  var STEP = { unzip: '正在解壓縮…', read: '正在讀檔…', check: '正在檢查格式…', save: '正在存到這台裝置…', done: '好了' };
  async function importVrmOrZip(file, onProgress) {
    // File providers can supply a generic extension or an inaccurate MIME type.
    if ((await file.slice(0, 2).text()) === 'PK') {
      onProgress({ step: 'unzip', p: 0.1 });
      var reader = await import('../oc-studio/vrm-zip.min.js?v=1').catch(function () {
        throw new Error('無法載入 ZIP 工具。請檢查連線或先解壓，再選取 .vrm。');
      });
      file = await reader.unpackVRM(file);
    }
    if (W?.isCurrentProfile?.() === false) throw new Error('目前身分已變更，請重新匯入。');
    return A.importVRM(file, { onProgress: onProgress });
  }
  function doImport(kind, files, input) {
    const {access,libraryOnly:keep,before}=picked(input);
    if (!files || !files.length || S.busy) return;
    var first = files[0], label = kind === 'vrm' ? 'VRM' : 'Live2D';
    busy(true, '正在匯入 ' + label + '…', (first.name || '') + (files.length > 1 ? ' 等 ' + files.length + ' 個檔' : ''), 0.03);
    var onProgress = function (p) { busy(true, STEP[p.step] || '處理中…', first.name || '', p.step === 'save' ? 0.85 : p.step === 'check' ? 0.6 : Math.max(0.05, p.p * 0.55)); };
    var job = kind === 'vrm' ? importVrmOrZip(first, onProgress) : A.importLive2D(files.length === 1 ? first : files, { onProgress: onProgress });
    job.then(function (meta) {
      busy(false);
      if (W?.isCurrentProfile?.()===false)return;
      // A long file selection or decode can overlap a change in another
      // window. Never silently replace a call look chosen in the meantime.
      var bound=!keep && selected(access) && before===JSON.stringify(A.binding(S.cid)) && write(()=>A.bind(S.cid, meta));
      return loadModels().then(function () {
        if (W?.isCurrentProfile?.()===false)return;
        if (!bound || !selected(access)) {
          if (!S.cid)render();
          if (!selected(access))return;
          renderBody();
          toast(window.WarmthI18n.t('looks.imported'));
        } else {
          S.tab = kind; renderBody();
          var c = chOf(S.cid);
          toast('匯入好了' + (c ? '，已經換給 ' + c.name : ''));
        }
        if (meta.warn && meta.warn.length) sheet('<h2>匯入好了，有幾件事提醒你</h2><ul>' + meta.warn.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul><button type="button" class="av-btn" data-t="close">知道了</button>');
      });
    }, function (e) {
      busy(false);
      console.warn('[形象] 匯入失敗', e);
      sheet('<h2>' + label + ' 沒有匯入成功</h2><p>' + esc(e && e.human ? e.message : '讀檔的時候出了問題：' + String(e && e.message || e).slice(0, 120)) + '</p><button type="button" class="av-btn" data-t="close">好</button>');
    });
  }
  fZip.addEventListener('change', function () { var f = Array.prototype.slice.call(fZip.files || []); fZip.value = ''; doImport('live2d', f, fZip); });
  fDir.addEventListener('change', function () { var f = Array.prototype.slice.call(fDir.files || []); fDir.value = ''; doImport('live2d', f, fDir); });
  fVrm.addEventListener('change', function () { var f = Array.prototype.slice.call(fVrm.files || []); fVrm.value = ''; doImport('vrm', f, fVrm); });
  fBg.addEventListener('change', function () {
    var f = fBg.files && fBg.files[0]; fBg.value = ''; if (!f || !S.cid) return;
    var access=picked(fBg).access;
    if(!selected(access))return toast('請重新選擇角色。');
    busy(true, '正在換背景…', '', 0.5);
    A.setBgImage(S.cid, f).then(function () {
      busy(false);
      if (!selected(access) || !write(()=>A.update(S.cid,{bg:'image'})))return;
      renderBody();
      if (S.stage) S.stage.config({ bg: 'image', bgRev: Date.now() });
    }, function (e) { busy(false); toast(e && e.message || '背景沒有換成功'); });
  });

  // ---------- 表單 ----------
  function sheet(html) {
    clearTimeout(tT); toastEl.classList.remove('on');
    sheetWrap.innerHTML = '<div class="av-scrim" data-t="close"></div><div class="av-sheet" role="dialog" aria-modal="true">' + html + '</div>';
    sheetWrap.hidden = false;
    var f = sheetWrap.querySelector('input, .av-btn'); if (f) setTimeout(function () { try { f.focus(); } catch (e) { /* 略過 */ } }, 60);
  }
  let deletion = null;
  function closeSheet() { deletion = null; sheetWrap.hidden = true; sheetWrap.innerHTML = ''; }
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
    if (!flush())return;
    try {deletion={...A.removalPlan(id),name:m.name};}
    catch {deletion=null;toast('讀不到形象設定，已取消刪除。');return;}
    var users = deletion.roles.map(k=>chOf(k)?.name||'未載入的角色');
    sheet('<h2>刪掉「' + esc(m.name) + '」？</h2><p>會從這台裝置移除，空出 ' + A.mb(m.size) + '。' + (users.length ? esc(users.join('、')) + ' 會改回內建的樣子。' : '') + '刪掉之後要重新匯入才能再用。</p>' +
      '<button type="button" class="av-btn" data-t="delYes" data-id="' + esc(id) + '" style="background:var(--bad);color:#2a0a0a">刪掉</button><button type="button" class="av-ghost" data-t="close">先不要</button>');
  }

  // ---------- 動作 ----------
  function patch(p) {
    if (!S.cid || !selected(selection) || !flush()) return;
    var nb = write(()=>A.update(S.cid, p));
    if (S.stage && nb) S.stage.config(p);
    return nb;
  }
  root.addEventListener('click', function (e) {
    var el = e.target.closest('[data-t]'); if (!el || !root.contains(el)) return;
    var t = el.dataset.t, k = el.dataset.k, id = el.dataset.id;
    if (S.busy && t !== 'back') return;
    if (S.cid && !selected(selection))return retire(S.cid);
    if (['back','pick','use','useBuiltin','delYes','addZip','addVrm','addDir'].includes(t) && !flush() && t==='delYes') {
      closeSheet(); return;
    }
    switch (t) {
      case 'back':
        if (!sheetWrap.hidden) { closeSheet(); return; }
        if (S.cid && !S.fixed) { select(''); render(); return; }
        if (W) W.back(); else history.back();
        break;
      case 'close': closeSheet(); break;
      case 'pick': if (!select(id))return retire(id); var bb = A.binding(id); S.tab = bb ? bb.kind : 'builtin'; loadBuiltin(id); render(); break;
      case 'tab': S.tab = k; renderBody(); break;
      case 'useBuiltin': if (curBind() && write(()=>{A.unbind(S.cid);return !A.binding(S.cid);})) toast('改回內建了'); renderBody(); break;
      case 'use': {
        var m = S.models.filter(function (x) { return x.id === id; })[0]; if (!m) return;
        var was = curBind();
        if (was && was.model === id) return;
        if (!write(()=>A.bind(S.cid, m))) return; S.pvFor = '';
        var c = chOf(S.cid); toast((c ? c.name : 'TA') + ' 的形象換成「' + m.name + '」');
        renderBody();
        break;
      }
      case 'more': moreSheet(id); break;
      case 'rename': { var v = (document.getElementById('avrename') || {}).value || ''; v = v.trim(); if (!v) { toast('名字不能空白'); return; } A.rename(id, v).then(loadModels).then(function () { closeSheet(); renderBody(); }); break; }
      case 'del': delSheet(id); break;
      case 'delYes':
        busy(true, '正在刪除…', '', 0.5);
        if (!deletion || deletion.id!==id) {busy(false);closeSheet();return;}
        A.remove(id,deletion).then(loadModels).then(function () {
          busy(false); closeSheet(); S.pvFor = ''; renderBody(); toast('刪掉了');
        }, function (er) {
          busy(false); closeSheet(); toast(er && er.message || '沒有刪成功');
          loadModels().then(function(){if (S.cid && selected(selection))renderBody();});
        });
        break;
      case 'addZip': beginPicker(fZip); break;
      case 'addDir': beginPicker(fDir); break;
      case 'addVrm': beginPicker(fVrm); break;
      case 'framing': patch({ framing: k }); Array.prototype.forEach.call(root.querySelectorAll('[data-t=framing]'), function (x) { x.setAttribute('aria-pressed', String(x.dataset.k === k)); }); break;
      case 'resetPos': { var nb = patch({ x: 0, y: 0, scale: 1 }); if (nb) ['scale', 'x', 'y'].forEach(function (q) { var i = document.getElementById('avr-' + q), o = document.getElementById('avo-' + q); if (i) i.value = nb[q]; if (o) o.textContent = fmt(q, nb[q]); }); break; }
      case 'bg': patch({ bg: k }); renderBody(); break;
      case 'bgImg': beginPicker(fBg); break;
      case 'bgClear': {
        const access=selection;
        A.clearBgImage(S.cid).then(function () {
          if (selected(access)) { patch({ bg:'none' }); renderBody(); }
        },()=>toast('沒有更新背景，請重新選擇。'));
        break;
      }
      case 'emo': S.emo = k; markEmo(); if (S.stage) S.stage.emotion(k, { hold: 0 }); break;
      case 'pvtab': S.pvTab = k; renderBar(); break;
      case 'exp': case 'expTry': {
        var nx = t === 'expTry' && S.curExp === k ? '' : k;
        S.curExp = S.stage ? S.stage.expression(nx) : nx; markExp();
        Array.prototype.forEach.call(root.querySelectorAll('[data-t=expTry]'), function (x) { x.setAttribute('aria-pressed', String(x.dataset.k === S.curExp)); });
        break;
      }
      case 'mot': if (S.stage && !S.stage.motion(k, +el.dataset.i)) toast('這個動作放不出來'); break;
      case 'labels': labelSheet(); break;
      case 'labelSave': {
        var lab = {}; Array.prototype.forEach.call(sheetWrap.querySelectorAll('input[data-n]'), function (x) { var v = x.value.trim(); if (v) lab[x.dataset.n] = v.slice(0, 12); });
        patch({ label: lab }); closeSheet(); renderL2D(); renderBar(); toast('名字存好了');
        break;
      }
      case 'tonePre': { var tp = TONES.filter(function (x) { return x[0] === k; })[0]; if (tp) { patch({ tone: Object.assign({}, tp[2]) }); renderL2D(); } break; }
      case 'paddq': case 'padd': {
        var cb = curBind(), ps = Object.assign({}, cb.parts || {});
        if (t === 'padd' && ps[id]) delete ps[id];
        else String(id).split(',').forEach(function (x) { ps[x] = { c: el.dataset.c || '#E8A0BF', k: 0.85, m: 'tint' }; if (S.stage) setTimeout(function () { S.stage.flashPart(x); }, 50); });
        patch({ parts: ps }); renderL2D();
        if (t === 'padd' && S.partPaint) { var pk0 = document.getElementById('avpicks'); if (pk0) pk0.innerHTML = S.partPaint(); }
        break;
      }
      case 'phide': {
        var hb = curBind(), hs = Object.assign({}, hb.hide || {});
        if (hs[id]) delete hs[id]; else hs[id] = 1;
        patch({ hide: hs }); renderL2D();
        var pk1 = document.getElementById('avpicks'); if (pk1 && S.partPaint) pk1.innerHTML = S.partPaint();
        break;
      }
      case 'unhide': { var ub = curBind(), us = Object.assign({}, ub.hide || {}); delete us[id]; patch({ hide: us }); renderL2D(); break; }
      case 'pflash': if (S.stage) S.stage.flashPart(id); break;
      case 'pm': { var mb0 = curBind(), mp = Object.assign({}, mb0.parts || {}); if (mp[id]) { mp[id] = Object.assign({}, mp[id], { m: mp[id].m === 'paint' ? 'tint' : 'paint' }); patch({ parts: mp }); renderL2D(); } break; }
      case 'pdel': { var db = curBind(), dp = Object.assign({}, db.parts || {}); delete dp[id]; patch({ parts: dp }); renderL2D(); break; }
      case 'partPick': partSheet(); break;
      case 'colReset': patch({ tone: {}, parts: {}, hide: {} }); renderL2D(); toast('顏色還原了'); break;
      case 'tog': { var tb = curBind(), pv = {}; pv[k] = k === 'follow' ? tb.follow === false : !tb[k]; patch(pv); renderL2D(); renderBar(); break; }
      case 'pfree': { var fb = curBind(), fp = Object.assign({}, fb.params || {}); delete fp[id]; patch({ params: fp }); renderL2D(); break; }
      case 'paramReset': patch({ params: {} }); renderL2D(); break;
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
    var el = e.target; if (!el) return;
    var t = el.dataset.t, b, o;
    if (t === 'tone') {
      b = curBind(); var tn = Object.assign({}, b.tone || {}); tn[el.dataset.k] = +el.value;
      o = document.getElementById('avto-' + el.dataset.k); if (o) o.textContent = el.dataset.k === 'hue' ? (tn.hue > 0 ? '+' : '') + Math.round(tn.hue) + '°' : Math.round(+el.value * 100) + '%';
      live({ tone: tn }); return;
    }
    if (t === 'pk' || t === 'pcol') {
      b = curBind(); var ps = Object.assign({}, b.parts || {}), cur = Object.assign({}, ps[el.dataset.id] || { c: '#ffffff', k: 0.85 });
      if (t === 'pk') cur.k = +el.value; else { cur.c = el.value; if (el.parentNode) el.parentNode.style.background = el.value; }
      ps[el.dataset.id] = cur; live({ parts: ps }); return;
    }
    if (t === 'prm') {
      b = curBind(); var pr = Object.assign({}, b.params || {}); pr[el.dataset.id] = +el.value;
      var row = el.closest('.av-prm'); if (row) { row.classList.add('on'); var out = row.querySelector('output'); if (out) out.textContent = (+el.value).toFixed(2); }
      live({ params: pr }); return;
    }
    if (t === 'pq') {
      S.pq = el.value; var inf = S.info, q = S.pq.trim().toLowerCase(), fx = (curBind() || {}).params || {};
      var l = inf ? inf.params.filter(function (p) { return !q || (p.name + ' ' + p.id).toLowerCase().indexOf(q) >= 0; }) : [];
      var box = document.getElementById('avplist'); if (box) box.innerHTML = paramRows(l.slice(0, 40), fx);
      return;
    }
    if (t === 'partq') { S.partQ = el.value; var pk = document.getElementById('avpicks'); if (pk && S.partPaint) pk.innerHTML = S.partPaint(); return; }
    if (t !== 'rng') return;
    var k = el.dataset.k, v = +el.value, o = document.getElementById('avo-' + k);
    if (o) o.textContent = fmt(k, v);
    var p = {}; p[k] = v;
    live(p);
  });
  root.addEventListener('change', function (e) {
    var el = e.target; if (!el) return;
    if (el.id==='av-library-only') {libraryOnly=el.checked; return;}
    if (el.dataset.t === 'baseExp') { patch({ baseExp: el.value }); return; }
    if (el.dataset.t === 'touch') { var tb = curBind(), tc = Object.assign({}, tb.touch || {}); if (el.value) tc[el.dataset.k] = el.value; else delete tc[el.dataset.k]; patch({ touch: tc }); toast('在預覽上點 TA 試試看', 1600); return; }
    if (el.dataset.t === 'prm') { flush(); var y = view.scrollTop; renderL2D(); view.scrollTop = y; return; }
    if (el.dataset.t === 'pcol' || el.dataset.t === 'pk') { flush(); return; }
    if (el.dataset.t !== 'map') return;
    var b = curBind(); if (!b) return;
    var map = Object.assign({}, b.map || {}); if (el.value) map[el.dataset.k] = el.value; else delete map[el.dataset.k];
    patch({ map: map });
    if (S.stage) { S.emo = el.dataset.k; markEmo(); S.stage.emotion(el.dataset.k, { hold: 0 }); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheetWrap.hidden) closeSheet(); });
  root.addEventListener('toggle', function (e) {
    var d = e.target; if (!d || !d.classList || !d.classList.contains('av-adv')) return;
    var k = d.getAttribute('data-fold');
    if (!k) { S.advOpen = d.open; return; }
    if (!!FOLD[k] === d.open) return;
    FOLD[k] = d.open; try { localStorage.setItem('warmth.avatar.fold', JSON.stringify(FOLD)); } catch (er) { /* 略過 */ }
  }, true);
  // 別的地方改了（例如在通話裡拖曳過）：重新讀
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.avatar.rev' && !S.busy) loadModels().then(function () { if (S.cid) renderBody(); else render(); }); });
  window.addEventListener('pagehide', function () { flush(); closeStudio(true); teardownPreview(); });

  if (W?.onVisibility) W.onVisibility(function (on) {
    visible=on;
    if (!on) { flush();studio?.suspend?.(); }
    else if (S.cid && !selected(selection))return retire(S.cid);
    else studio?.resume?.();
    closet?.visibility(on);
    if (S.stage) S.stage.pause(!on || !!studio || !!root.querySelector('.av-closet[open] .av-costume'));
  });
  if (W?.onOwnerChange) W.onOwnerChange(function () {
    closeStudio(true);
    if (closet) closet.close();
    clearTimeout(pendT); pend = null;
    teardownPreview(); closeSheet();
    roster++; select(''); S.chars = []; S.models = [];
    view.replaceChildren(); setHead('形象', '');
  });
  // ---------- 開始 ----------
  var want = '';
  try { want = sessionStorage.getItem('warmth.avatar.char') || ''; sessionStorage.removeItem('warmth.avatar.char'); } catch (e) { want = ''; }
  if (!want) { try { want = new URLSearchParams(location.search).get('char') || ''; } catch (e) { want = ''; } }
  if (want && select(want)) { S.fixed = true; var b0 = A.binding(want); S.tab = b0 ? b0.kind : 'builtin'; loadBuiltin(want); }
  loadModels().then(function () { render(); loadChars(); });
})();
