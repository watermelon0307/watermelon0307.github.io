/* 桌寵捏人（os/PetMaker.html）：把精靈捏成 Q 版小人。
 * - 造型存在 PetStore 的槽位（localStorage warmth.pet2.looks，最多 12 個）；精靈身上的 p.look＝穿著哪個槽位。改了會自動存，穿著的那隻在桌面、桌寵小屋、3D 房間都會跟著換。
 * - 畫法在 os/pet-look.js（掛在 PetRig 上）；預覽用 PetAnims 播動作，確定 300 種動作都能用。
 * - 復原／重做：記在這一頁（最多 60 步）；隨機一下、AI 建議、匯入也都能復原。
 * - 上傳圖片當部件：縮到 384 px 以內、轉成 WebP（不支援就 PNG），一張上限 320 KB、整套 1.4 MB，存在造型裡（base64）。
 * - 匯出／匯入：JSON 檔（{ app: 'warmth-pet-look', v: 1, name, look }），匯入時每個欄位都會檢查，不合法的丟掉。
 * - 照角色捏：用使用者目前的 AI（POST /api/ai/design；示範模式時隱藏按鈕、在選單裡說明）。 */
(function () {
  'use strict';
  var W = window.WOS || null, S = window.PetStore, A = window.PetAnims, RIG = window.PetRig, LK = window.PetLook;
  var root = document.getElementById('pmroot');
  if (!S || !A || !RIG || !LK) { root.innerHTML = '<p style="padding:80px 24px;text-align:center">桌寵引擎沒有載入，請重新打開這一頁。</p>'; return; }
  var TOP = (function () { try { return window.top; } catch (e) { return null; } })();
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // 深拷貝（字串共用，圖片的 base64 不會被複製很多份）
  function clone(o) { if (!o || typeof o !== 'object') return o; if (Array.isArray(o)) return o.map(clone); var r = {}; Object.keys(o).forEach(function (k) { r[k] = clone(o[k]); }); return r; }
  function getP(o, path) { var p = path.split('.'); return o[p[0]] ? o[p[0]][p[1]] : undefined; }
  function setP(o, path, v) { var p = path.split('.'); o[p[0]] = o[p[0]] || {}; o[p[0]][p[1]] = v; }
  var tT = 0;
  function toast(m, ms) { var el = $('#pmtoast'); el.textContent = m; el.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { el.classList.remove('on'); }, ms || 2400); }
  function petNotify() { try { if (TOP && TOP.WarmthPet) TOP.WarmthPet.reload(); } catch (e) { /* 單獨開這頁時沒有外殼 */ } }
  function kb(n) { return n <= 0 ? '0 KB' : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }

  // ---------------------------------------------------------------- 狀態
  var st = { tab: 'face', slot: '', look: null, undo: [], redo: [], pend: false, pid: '', anim: 0, layer: '', ai: null, chars: null, busy: false };
  var D = S.load();
  function pet() { return D.pets.filter(function (p) { return p.id === st.pid; })[0] || null; }
  function slots() { return S.looks().slots; }
  function slotOf(id) { return slots().filter(function (x) { return x.id === id; })[0] || null; }
  function wornBy(id) { return D.pets.filter(function (p) { return p.look === id; }); }
  function newId() { return 'lk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function nextName() { var n = slots().length + 1, names = slots().map(function (x) { return x.name; }); while (names.indexOf('造型 ' + n) >= 0) n++; return '造型 ' + n; }
  function addSlot(name, look) {
    var L = S.looks(); if (L.slots.length >= S.MAX_SLOTS) { toast('最多 ' + S.MAX_SLOTS + ' 個造型，先刪掉一個再新增'); return null; }
    var sl = { id: newId(), name: name || nextName(), at: Date.now(), look: look || LK.make() };
    L.slots.push(sl);
    if (!S.saveLooks(L)) { toast('存不進去：這台裝置的空間不夠'); return null; }
    return sl;
  }
  function useSlot(id) {
    flush();
    var sl = slotOf(id); if (!sl) return;
    st.slot = id; st.look = LK.clean(sl.look).look; st.undo = []; st.redo = []; st.pend = false; st.layer = (st.look.layers[0] || {}).id || '';
    LK.preload(st.look);
    renderAll();
  }
  function init() {
    D = S.load();
    st.pid = (D.pets.filter(function (p) { return p.id === D.active; })[0] || D.pets[0] || {}).id || '';
    var p = pet(), L = S.looks();
    if (!L.slots.length) addSlot('造型 1', LK.make());
    var id = p && p.look && slotOf(p.look) ? p.look : (slots()[0] || {}).id;
    var h = String(location.hash || '').replace('#', ''); if (h && slotOf(h)) id = h;
    useSlot(id);
  }

  // ---------------------------------------------------------------- 存檔、復原
  var saveT = 0, dirty = false;
  function commit() { dirty = true; clearTimeout(saveT); saveT = setTimeout(flush, 400); }
  function flush() {
    clearTimeout(saveT); if (!dirty || !st.slot) return; dirty = false;
    var L = S.looks(), sl = L.slots.filter(function (x) { return x.id === st.slot; })[0]; if (!sl) return;
    sl.look = clone(st.look); sl.at = Date.now();
    if (!S.saveLooks(L)) { toast('存不進去：這台裝置的空間不夠。刪掉幾張上傳的圖片或幾個造型再試', 4000); return; }
    D = S.load();
    if (wornBy(st.slot).length) petNotify();
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  function snap() { st.undo.push(clone(st.look)); if (st.undo.length > 60) st.undo.shift(); st.redo = []; }
  // merge＝拖拉中（滑桿、取色器）：同一次拖拉只記一步
  function change(fn, merge) { if (!merge || !st.pend) snap(); st.pend = !!merge; fn(st.look); after(!merge); }
  function endDrag() { if (st.pend) { st.pend = false; paintTiles(); } }
  function after(tiles) { commit(); if (tiles !== false) paintTiles(); undoBtns(); }
  function undoBtns() { $('#pmundo').disabled = !st.undo.length; $('#pmredo').disabled = !st.redo.length; }
  function undo() { if (!st.undo.length) return; st.redo.push(clone(st.look)); st.look = st.undo.pop(); st.pend = false; fixLayer(); commit(); renderPanel(); undoBtns(); }
  function redo() { if (!st.redo.length) return; st.undo.push(clone(st.look)); st.look = st.redo.pop(); st.pend = false; fixLayer(); commit(); renderPanel(); undoBtns(); }
  function fixLayer() { var ls = st.look.layers || []; if (!ls.some(function (l) { return l.id === st.layer; })) st.layer = (ls[0] || {}).id || ''; }

  // ---------------------------------------------------------------- 分類與面板
  var TABS = [['face', '臉'], ['eyes', '眼睛'], ['feat', '眉與嘴'], ['hair', '頭髮'], ['beast', '耳角尾'], ['wear', '服裝'], ['acc', '帽與飾品'], ['body', '體型'], ['img', '我的圖片']];
  var N = {}; Object.keys(LK.OPT).forEach(function (k) { N[k] = {}; LK.OPT[k].forEach(function (o) { N[k][o[0]] = o[1]; }); });
  function tiles(title, key, opt, zoom, sub) {
    var cur = getP(st.look, key);
    return '<div class="pm-sec"><h3>' + title + (sub ? '<small>' + sub + '</small>' : '') + '</h3><div class="pm-tiles">' + LK.OPT[opt].map(function (o) {
      return '<button type="button" class="pm-tile" data-set="' + key + '" data-v="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '"><canvas data-tz="' + zoom + '" data-tk="' + key + '" data-tv="' + o[0] + '" aria-hidden="true"></canvas>' + o[1] + '</button>';
    }).join('') + '</div></div>';
  }
  function colors(label, key, pal, auto) {
    var cur = String(getP(st.look, key) || '').toUpperCase();
    return '<p class="pm-lbl">' + label + '</p><div class="pm-cols" role="group" aria-label="' + esc(label) + '">' +
      (auto ? '<button type="button" class="pm-sw auto" data-col="' + key + '" data-v="" aria-pressed="' + !cur + '">' + auto + '</button>' : '') +
      pal.map(function (c) { return '<button type="button" class="pm-sw" data-col="' + key + '" data-v="' + c + '" style="background:' + c + '" aria-label="' + esc(label) + ' ' + c + '" aria-pressed="' + (cur === c.toUpperCase()) + '"></button>'; }).join('') +
      '<label class="pm-pick" aria-label="' + esc(label) + '：自己選顏色"><input type="color" data-colin="' + key + '" value="' + (/^#[0-9A-F]{6}$/.test(cur) ? cur.toLowerCase() : '#888888') + '"></label></div>';
  }
  function slider(label, key, min, max, step, fmt) {
    var v = Number(getP(st.look, key)); if (!isFinite(v)) v = (min + max) / 2;
    return '<label class="pm-rng"><span>' + label + '</span><input type="range" data-rng="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"><output>' + (fmt ? fmt(v) : v) + '</output></label>';
  }
  function toggle(label, key) { return '<label class="pm-tog"><span>' + label + '</span><input type="checkbox" data-tog="' + key + '"' + (getP(st.look, key) ? ' checked' : '') + '></label>'; }
  var pct = function (v) { return Math.round(v * 100) + '%'; };
  var SW = LK.SWATCH;
  var PANELS = {
    face: function () { return tiles('臉型', 'face.shape', 'face', 'head') + '<div class="pm-sec"><h3>膚色</h3>' + colors('膚色', 'face.skin', SW.skin) + '</div>' + tiles('腮紅', 'blush.shape', 'blush', 'face') + '<div class="pm-sec">' + colors('腮紅顏色', 'blush.color', SW.blush) + '</div>'; },
    eyes: function () { return tiles('眼睛形狀', 'eyes.shape', 'eyes', 'eyes') + '<div class="pm-sec"><h3>眼睛顏色</h3>' + colors('瞳孔顏色', 'eyes.color', SW.eye) + '</div><div class="pm-sec"><h3>大小與位置</h3>' + slider('大小', 'eyes.size', 0.6, 1.5, 0.01, pct) + slider('間距', 'eyes.gap', 0.7, 1.35, 0.01, pct) + '</div>'; },
    feat: function () { return tiles('眉毛', 'brows.shape', 'brows', 'eyes') + '<div class="pm-sec">' + colors('眉毛顏色', 'brows.color', SW.hair, '跟著髮色') + '</div>' + tiles('嘴巴', 'mouth.shape', 'mouth', 'face', '做動作時會換表情'); },
    hair: function () {
      return tiles('前髮', 'hair.front', 'front', 'head') + tiles('後髮', 'hair.back', 'back', 'full') +
        '<div class="pm-sec"><h3>髮色</h3>' + colors('主要髮色', 'hair.color', SW.hair) + toggle('漸層（髮尾換成第二個顏色）', 'hair.grad') + (st.look.hair.grad ? colors('髮尾顏色', 'hair.color2', SW.hair) : '') + toggle('呆毛', 'hair.ahoge') + '</div>';
    },
    beast: function () {
      return tiles('耳朵', 'ears.kind', 'ears', 'head') + '<div class="pm-sec">' + colors('動物耳朵的顏色', 'ears.color', SW.hair, '跟著髮色') + '</div>' +
        tiles('角', 'horns.kind', 'horns', 'head') + '<div class="pm-sec">' + colors('角的顏色', 'horns.color', ['#FFF3D6', '#E8E0FF', '#FFC0E3', '#BFF3FF', '#2E2A3A', '#C9A36B']) + '</div>' +
        tiles('尾巴', 'tail.kind', 'tail', 'full') + '<div class="pm-sec">' + colors('尾巴顏色', 'tail.color', SW.hair, '跟著髮色') + '</div>' +
        tiles('翅膀', 'wings.kind', 'wings', 'full') + '<div class="pm-sec">' + colors('翅膀顏色', 'wings.color', ['#FFFFFF', '#FFE6F2', '#E8E0FF', '#BFF3FF', '#3A2B56', '#2E2A3A']) + '</div>';
    },
    wear: function () {
      return tiles('上衣', 'top.kind', 'top', 'full') + '<div class="pm-sec">' + colors('上衣主色', 'top.color', SW.cloth) + colors('上衣配色（領子、圖案、腰帶）', 'top.color2', SW.cloth) + '</div>' +
        tiles('下身', 'bottom.kind', 'bottom', 'full', st.look.top.kind === 'dress' || st.look.top.kind === 'kimono' ? '穿洋裝、浴衣時被蓋住' : '') + '<div class="pm-sec">' + colors('下身顏色', 'bottom.color', SW.cloth) + '</div>' +
        tiles('鞋子', 'shoes.kind', 'shoes', 'feet') + '<div class="pm-sec">' + colors('鞋子顏色', 'shoes.color', SW.cloth) + '</div>';
    },
    acc: function () {
      var l = st.look.acc.list || [];
      return tiles('帽子', 'hat.kind', 'hat', 'head') + '<div class="pm-sec">' + colors('帽子顏色', 'hat.color', SW.cloth) + '</div>' +
        '<div class="pm-sec"><h3>飾品<small>可以多選（最多 5 個）</small></h3><div class="pm-chips">' + LK.OPT.acc.map(function (o) { return '<button type="button" class="pm-chip" data-acc="' + o[0] + '" aria-pressed="' + (l.indexOf(o[0]) >= 0) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
        colors('飾品顏色', 'acc.color', ['#FFE38A', '#E8758F', '#8FB3E8', '#B49CFF', '#7FC39A', '#FFFFFF', '#2E2A3A']) +
        '<p class="pm-hint">桌寵小屋「換裝」選的小王冠、眼鏡、圍巾這些，也會戴在捏好的小人身上。</p></div>';
    },
    body: function () {
      return '<div class="pm-sec"><h3>體型比例</h3>' + slider('頭身比', 'body.ratio', 1.7, 3.2, 0.05, function (v) { return Number(v).toFixed(1); }) + slider('身高', 'body.height', 0.82, 1.18, 0.01, pct) + slider('體格', 'body.build', 0.8, 1.25, 0.01, pct) +
        '<p class="pm-hint">頭身比越小越 Q（2 頭身最可愛）；身高會影響在桌面上的大小。</p></div>';
    },
    img: function () {
      var ls = st.look.layers || [], cur = ls.filter(function (l) { return l.id === st.layer; })[0], used = ls.reduce(function (n, l) { return n + l.src.length * 0.75; }, 0);
      var Z = ['最後面', '身體前', '頭髮前', '最上層'];
      var h = '<div class="pm-sec"><h3>上傳自己的圖片當部件<small>' + ls.length + '/' + LK.LIM.layers + ' 張・' + kb(used) + '</small></h3>' +
        '<p class="pm-hint" style="margin:0 0 10px">例如自己畫的頭髮、帽子、翅膀（透明背景的 PNG 最好）。會縮到 384 px 以內，一張上限 ' + kb(LK.LIM.img) + '、整套 ' + kb(LK.LIM.total) + '。可以搭配把前髮、後髮換成「露額頭／不要」。</p>' +
        '<div class="pm-row"><button type="button" class="pm-btn pri" data-a="upload"' + (ls.length >= LK.LIM.layers ? ' disabled' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>上傳圖片</button></div>';
      if (ls.length) h += '<div class="pm-layers">' + ls.map(function (l, i) { return '<button type="button" class="pm-layer" data-lay="' + l.id + '" aria-pressed="' + (l.id === st.layer) + '"><img src="' + l.src + '" alt=""><span><b>' + esc(l.name) + '</b><small>' + Z[l.z] + '・第 ' + (i + 1) + ' 張</small></span><span aria-hidden="true">›</span></button>'; }).join('') + '</div>';
      h += '</div>';
      if (cur) {
        h += '<div class="pm-sec"><h3>調整「' + esc(cur.name) + '」</h3>' +
          '<p class="pm-lbl">圖層</p><div class="pm-seg" role="group" aria-label="圖層">' + Z.map(function (z, i) { return '<button type="button" data-lz="' + i + '" aria-pressed="' + (cur.z === i) + '">' + z + '</button>'; }).join('') + '</div>' +
          lslider('左右', 'x', -240, 240, 1) + lslider('上下', 'y', -440, 40, 1) + lslider('大小', 's', 0.1, 3, 0.01, pct) + lslider('旋轉', 'r', -180, 180, 1, function (v) { return Math.round(v) + '°'; }) + lslider('透明度', 'a', 0.1, 1, 0.01, pct) +
          '<div class="pm-row" style="margin-top:8px"><button type="button" class="pm-btn" data-a="lflip">左右翻轉</button><button type="button" class="pm-btn" data-a="lup">往前一層</button><button type="button" class="pm-btn" data-a="ldown">往後一層</button><button type="button" class="pm-btn" data-a="ldel" style="color:#C2416B">刪除</button></div></div>';
      }
      return h;
    }
  };
  function lslider(label, k, min, max, step, fmt) {
    var l = (st.look.layers || []).filter(function (x) { return x.id === st.layer; })[0]; if (!l) return '';
    return '<label class="pm-rng"><span>' + label + '</span><input type="range" data-lrng="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + l[k] + '"><output>' + (fmt ? fmt(l[k]) : Math.round(l[k])) + '</output></label>';
  }
  function renderTabs() { $('#pmtabs').innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (st.tab === t[0]) + '">' + t[1] + '</button>'; }).join(''); }
  function renderPanel() {
    var pn = $('#pmpanel'), top = pn.scrollTop;
    pn.innerHTML = PANELS[st.tab]();
    pn.scrollTop = top;
    $('#pmstage').classList.toggle('drag', st.tab === 'img' && !!st.layer);
    $('#pmdrag').hidden = !(st.tab === 'img' && st.layer);
    paintTiles();
  }
  function renderSlots() {
    var worn = {}; D.pets.forEach(function (p) { if (p.look) worn[p.look] = 1; });
    $('#pmslots').innerHTML = slots().map(function (x) { return '<button type="button" class="pm-slot" role="tab" data-slot="' + x.id + '" aria-selected="' + (x.id === st.slot) + '">' + (worn[x.id] ? '<i title="有精靈穿著"></i>' : '') + esc(x.name) + '</button>'; }).join('') +
      (slots().length < S.MAX_SLOTS ? '<button type="button" class="pm-slot add" data-a="newSlot" aria-label="新增造型">＋ 新造型</button>' : '');
    var sl = slotOf(st.slot); $('#pmsub').textContent = sl ? sl.name + (wornBy(sl.id).length ? '・' + wornBy(sl.id).map(function (p) { return p.nick || p.name; }).join('、') + ' 正穿著' : '') : '';
    var on = $('.pm-slot[aria-selected="true"]'); if (on && on.scrollIntoView) try { on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* 略過 */ }
  }
  function renderFoot() {
    var f = $('#pmfoot');
    if (!D.pets.length) { f.innerHTML = '<span class="none">還沒有精靈。先到桌寵小屋孵一隻，捏好的造型才能穿在桌面的精靈身上。</span><button type="button" class="pm-btn pri" data-a="goPet">去孵蛋</button>'; return; }
    var p = pet(), on = p && p.look === st.slot;
    var who = D.pets.length > 1 ? '<select data-pick aria-label="要換造型的精靈">' + D.pets.map(function (x) { return '<option value="' + x.id + '"' + (x.id === st.pid ? ' selected' : '') + '>' + esc(x.nick || x.name) + '</option>'; }).join('') + '</select>' : '<b>' + esc(p.nick || p.name) + '</b>';
    var sub = on ? '正穿著這個造型' : p.look && slotOf(p.look) ? '正穿著「' + esc(slotOf(p.look).name) + '」' : '原本的樣子';
    f.innerHTML = '<div class="who"><canvas id="pmwho" aria-hidden="true"></canvas><div>' + who + '<small>' + sub + '</small></div></div>' +
      (on ? '<button type="button" class="pm-btn" data-a="takeOff">換回原本的樣子</button>' : '<button type="button" class="pm-btn pri" data-a="wear">穿上這個造型</button>');
    var cv = $('#pmwho'); if (cv) { var c = prep(cv); var k = Math.min(c.w, c.h) / 330; c.g.setTransform(c.d * k, 0, 0, c.d * k, c.d * (c.w / 2 - 256 * k), c.d * (c.h + 2 - 448 * k)); RIG.draw(c.g, S.spec(p), { shadow: 0 }, 1.2); }
  }
  function renderAll() { renderTabs(); renderSlots(); renderPanel(); renderFoot(); undoBtns(); }

  // ---------------------------------------------------------------- 畫布
  function prep(cv) {
    var r = cv.getBoundingClientRect(), d = Math.min(2.5, window.devicePixelRatio || 1), w = Math.max(1, r.width), h = Math.max(1, r.height);
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    var g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    return { g: g, w: w, h: h, d: d };
  }
  function specFor(look) { var p = pet(); return { sp: p ? p.sp : 'mimi', form: p ? p.form : 'mimi01', pal: p ? p.pal : {}, look: look }; }
  // 選項小圖：把這個選項套上去畫，依分類放大到頭、臉、腳或全身
  var tileQ = 0;
  function paintTiles() { if (tileQ) return; tileQ = requestAnimationFrame(function () { tileQ = 0; $$('canvas[data-tz]', $('#pmpanel')).forEach(paintTile); }); }
  function paintTile(cv) {
    var look = clone(st.look); setP(look, cv.getAttribute('data-tk'), cv.getAttribute('data-tv'));
    var key = cv.getAttribute('data-tk');
    if (key === 'hair.back' || key === 'tail.kind' || key === 'wings.kind') look.layers = [];
    var c = prep(cv), sc = LK.scaleOf(look), g = LK.geo(look, 292 * sc, 250 * sc), z = cv.getAttribute('data-tz'), cx, cy, span;
    if (z === 'head') { cx = 0; cy = g.hcY - g.hh * 0.15; span = g.headH * 1.9; }
    else if (z === 'face') { cx = 0; cy = g.ey + g.er * 0.8; span = g.headW * 1.05; }
    else if (z === 'eyes') { cx = 0; cy = g.ey - g.er * 0.5; span = (g.ex * 2 + g.er * 5.5) * 1.12; }
    else if (z === 'feet') { cx = 0; cy = -g.legH * 0.6; span = g.bw * 2.4; }
    else { cx = 0; cy = -g.Ht * 0.5 - 12; span = g.Ht * 1.28; }
    var k = Math.min(c.w, c.h) / span;
    c.g.setTransform(c.d * k, 0, 0, c.d * k, c.d * (c.w / 2 - (256 + cx) * k), c.d * (c.h / 2 - (448 + cy) * k));
    var pose = { shadow: 0, eyes: 'open', mouth: 'smile' };
    if (key === 'tail.kind' || key === 'wings.kind') pose.facing = key === 'tail.kind' ? -1 : 1;
    try { LK.draw(c.g, specFor(look), Object.assign({}, RIG.POSE0, pose), 1.2, { noShadow: true }); } catch (e) { /* 單張畫壞不影響其他 */ }
  }
  // 預覽動作
  var ANIMS = [['待機', 'A001'], ['打招呼', '打招呼'], ['走路', '走路'], ['慶祝', '慶祝'], ['拍手', '拍手'], ['吃蛋糕', '吃蛋糕'], ['看書', '看書'], ['唱歌', '唱歌'], ['跳繩', '跳繩'], ['打哈欠', '打哈欠']];
  var BYN = {}; A.list.forEach(function (d) { BYN[d.n] = d.id; });
  var view = { k: 1, ox: 0, oy: 0 }, t0 = performance.now();
  function frame() {
    var cv = $('#pmcv'), c = prep(cv), k = Math.min(c.w / 340, c.h / 392);
    view = { k: k, ox: c.w / 2 - 256 * k, oy: c.h - 14 - 448 * k };
    c.g.setTransform(c.d * k, 0, 0, c.d * k, c.d * view.ox, c.d * view.oy);
    var p = pet(), sp = specFor(st.look), t = (performance.now() - t0) / 1000;
    try {
      if (st.tab === 'img' && st.layer) {   // 調圖片時站好不動，比較好對位置
        RIG.draw(c.g, sp, { blink: (t % 4) < 0.12 ? 1 : 0 }, t);
        var l = (st.look.layers || []).filter(function (x) { return x.id === st.layer; })[0], im = l && imgOf(l.src);
        if (l && im) { var s0 = 200 / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * s0 * l.s, h = im.naturalHeight * s0 * l.s; c.g.save(); c.g.translate(256 + l.x, 448 + l.y); c.g.rotate(l.r * Math.PI / 180); c.g.setLineDash([8, 6]); c.g.lineWidth = 2.5 / k * 0.5; c.g.strokeStyle = 'rgba(122,62,158,.85)'; c.g.strokeRect(-w / 2, -h / 2, w, h); c.g.restore(); }
      } else {
        var a = ANIMS[st.anim], id = BYN[a[1]] || a[1];
        A.draw(c.g, sp, id, t, { inPlace: a[1] !== '走路', wear: p ? p.wear || '' : '', noScene: false });
      }
    } catch (e) { /* 一格畫壞就跳過 */ }
    requestAnimationFrame(frame);
  }
  var IMGS = new Map();
  function imgOf(src) { var m = IMGS.get(src); if (!m) { m = new Image(); m.src = src; IMGS.set(src, m); } return m.complete && m.naturalWidth ? m : null; }

  // ---------------------------------------------------------------- 上傳圖片
  function fileToData(file) {
    return new Promise(function (res, rej) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { rej(new Error('只支援 PNG、JPG、WebP、GIF')); return; }
      if (file.size > 12 * 1024 * 1024) { rej(new Error('這張圖太大了（超過 12 MB）')); return; }
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(url);
        var tries = [[384, 0.9], [320, 0.85], [256, 0.8], [200, 0.75]], out = '';
        for (var i = 0; i < tries.length; i++) {
          var m = tries[i][0], k = Math.min(1, m / Math.max(im.naturalWidth, im.naturalHeight)), cw = Math.max(1, Math.round(im.naturalWidth * k)), ch = Math.max(1, Math.round(im.naturalHeight * k));
          var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; cv.getContext('2d').drawImage(im, 0, 0, cw, ch);
          out = cv.toDataURL('image/webp', tries[i][1]); if (!/^data:image\/webp/.test(out)) out = cv.toDataURL('image/png');
          if (out.length * 0.75 <= LK.LIM.img) { res(out); return; }
        }
        rej(new Error('壓縮後還是超過 ' + kb(LK.LIM.img) + '，換一張小一點的圖'));
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('讀不了這張圖')); };
      im.src = url;
    });
  }
  $('#pmimg').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    fileToData(f).then(function (src) {
      var ls = st.look.layers || [], used = ls.reduce(function (n, l) { return n + l.src.length; }, 0);
      if (ls.length >= LK.LIM.layers) throw new Error('最多 ' + LK.LIM.layers + ' 張圖片');
      if ((used + src.length) * 0.75 > LK.LIM.total) throw new Error('整套造型的圖片超過 ' + kb(LK.LIM.total) + '，先刪掉一張');
      var g = LK.geo(st.look, 292, 250), id = 'L' + Date.now().toString(36);
      var name = String(f.name || '圖片').replace(/\.[a-z0-9]+$/i, '').slice(0, 16) || '圖片';
      change(function (L) { L.layers = (L.layers || []).concat([{ id: id, name: name, src: src, x: 0, y: Math.round(g.hcY - 10), s: 0.8, r: 0, z: 2, flip: false, a: 1 }]); });
      st.layer = id; renderPanel(); toast('放上去了：拖曳預覽可以移動，下面可以調大小和圖層');
    }).catch(function (er) { toast(er && er.message ? er.message : '上傳失敗', 3200); });
  });
  function curLayer() { return (st.look.layers || []).filter(function (x) { return x.id === st.layer; })[0] || null; }
  // 在預覽上拖曳圖片
  (function () {
    var cv = $('#pmcv'), drag = null;
    function at(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left - view.ox) / view.k - 256, (e.clientY - r.top - view.oy) / view.k - 448]; }
    cv.addEventListener('pointerdown', function (e) {
      if (st.tab !== 'img' || !curLayer()) return;
      var l = curLayer(), p = at(e); drag = { dx: l.x - p[0], dy: l.y - p[1] }; snap(); undoBtns();
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    });
    cv.addEventListener('pointermove', function (e) { if (!drag) return; var l = curLayer(); if (!l) return; var p = at(e); l.x = Math.round(clamp(p[0] + drag.dx, -240, 240)); l.y = Math.round(clamp(p[1] + drag.dy, -440, 40)); commit(); });
    function end() { if (!drag) return; drag = null; renderPanel(); }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  })();

  // ---------------------------------------------------------------- 匯出／匯入
  function exportLook() {
    flush();
    var sl = slotOf(st.slot), data = { app: 'warmth-pet-look', v: 1, name: sl ? sl.name : '造型', at: new Date().toISOString(), look: st.look };
    var txt = JSON.stringify(data, null, 1);
    if (txt.length > 2.2 * 1024 * 1024) { toast('這個造型太大，匯不出來（圖片太多）'); return; }
    try {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); var d = new Date(); a.download = 'warmth-pet-look-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '.json';   // 檔名用英數字（有些瀏覽器的中文檔名會變成 download）；造型名稱在檔案裡
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('匯出了（' + kb(txt.length) + '）');
    } catch (e) { toast('這個裝置不能下載檔案'); }
  }
  function importText(txt, fname) {
    if (txt.length > 3 * 1024 * 1024) { toast('檔案太大（上限 3 MB）'); return; }
    var o; try { o = JSON.parse(txt); } catch (e) { toast('不是正確的 JSON 檔'); return; }
    var src = o && o.look && typeof o.look === 'object' ? o.look : o;
    if (!src || typeof src !== 'object' || (!src.face && !src.hair && !src.eyes && !src.top)) { toast('這不是桌寵造型檔'); return; }
    var r = LK.clean(src);
    var name = String((o && o.name) || fname || '匯入的造型').replace(/\.json$/i, '').slice(0, 12) || '匯入的造型';
    var sl = addSlot(name, r.look); if (!sl) return;
    useSlot(sl.id);
    toast(r.dropped.length ? '匯入了「' + name + '」；有 ' + r.dropped.length + ' 個欄位不合法，已經略過' : '匯入了「' + name + '」', 3400);
  }
  $('#pmjson').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 3 * 1024 * 1024) { toast('檔案太大（上限 3 MB）'); return; }
    var rd = new FileReader(); rd.onload = function () { importText(String(rd.result || ''), f.name); }; rd.onerror = function () { toast('讀不了這個檔案'); }; rd.readAsText(f);
  });

  // ---------------------------------------------------------------- 底部面板
  function sheet(html, after) {
    var box = $('#pmsheet');
    box.innerHTML = '<div class="pm-scrim" data-a="close"></div><section class="pm-pnl" role="dialog" aria-modal="true"><span class="grab" aria-hidden="true"></span>' + html + '</section>';
    box.hidden = false; if (after) after(box);
    var f = box.querySelector('.pm-pnl button, .pm-pnl input'); if (f) f.focus({ preventScroll: true });
  }
  function closeSheet() { var box = $('#pmsheet'); box.hidden = true; box.innerHTML = ''; st.busy = false; }
  var IC = {
    ai: '<path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3z"/>',
    out: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', in: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', reset: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>', del: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>'
  };
  function ico(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; }
  function menu() {
    var ai = st.ai;
    sheet('<h2>造型選單</h2><div class="pm-menu">' +
      '<button type="button" data-a="ai">' + ico('ai') + '<span>照角色捏<small>' + (ai === true ? '用你目前的 AI，照角色的頭像和設定給一組建議' : ai === false ? '要先接上 AI 才能用（現在是示範模式）' : '正在確認 AI 設定…') + '</small></span></button>' +
      '<button type="button" data-a="export">' + ico('out') + '<span>匯出造型<small>存成 JSON 檔，上傳的圖片也會一起帶走</small></span></button>' +
      '<button type="button" data-a="import">' + ico('in') + '<span>匯入造型<small>讀進來會新增一個造型槽位</small></span></button>' +
      '<button type="button" data-a="dup">' + ico('copy') + '<span>複製這個造型</span></button>' +
      '<button type="button" data-a="rename">' + ico('pen') + '<span>重新命名</span></button>' +
      '<button type="button" data-a="reset">' + ico('reset') + '<span>回到預設造型<small>可以按復原救回來</small></span></button>' +
      '<button type="button" class="danger" data-a="delSlot">' + ico('del') + '<span>刪除這個造型</span></button>' +
      '</div>');
  }
  function renameSheet() {
    var sl = slotOf(st.slot); if (!sl) return;
    sheet('<h2>重新命名</h2><input class="pm-in" id="pmname" maxlength="12" value="' + esc(sl.name) + '" aria-label="造型名稱"><div class="pm-row" style="margin-top:12px;justify-content:flex-end"><button type="button" class="pm-btn" data-a="close">取消</button><button type="button" class="pm-btn pri" data-a="renameOk">好</button></div>');
  }

  // ---------------------------------------------------------------- 照角色捏（AI）
  function checkAI() {
    if (!W || !W.api) { st.ai = false; return Promise.resolve(false); }
    return W.api('/api/providers').then(function (p) { st.ai = !!(p && p.active && p.active.provider && p.active.provider !== 'mock'); }, function () { st.ai = false; })
      .then(function () { $('#pmaibtn').hidden = !st.ai; return st.ai; });
  }
  function charPic(c) {
    var a = c && typeof c.avatar === 'string' ? c.avatar.trim() : '';
    if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a)) return '';
    try { return new URL(a, TOP ? TOP.location.href : location.href).href; } catch (e) { return ''; }
  }
  function aiSheet() {
    if (st.ai === false) { sheet('<h2>照角色捏</h2><p>這個功能要用 AI 看角色的頭像和設定，再建議一組捏人參數。你現在是示範模式（沒有接 AI），所以先收起來了。</p><p>到「我的 › 連線與服務 › AI 設定」選餘溫官方，或填自己的模型之後，回來就能用。</p><div class="pm-row" style="justify-content:flex-end"><button type="button" class="pm-btn pri" data-a="close">知道了</button></div>'); return; }
    if (st.ai == null) { toast('正在確認 AI 設定，等一下再試'); checkAI(); return; }
    sheet('<h2>照誰的樣子捏？</h2><p>挑一位角色：AI 會看頭像（模型看得懂圖片的話）和外貌設定，建議一組參數。不喜歡可以按復原。</p><div class="pm-chars" id="pmchars"><div class="pm-busy" style="grid-column:1/-1"><i></i>讀取角色中…</div></div>');
    var go = function (list) {
      var box = $('#pmchars'); if (!box) return;
      if (!list.length) { box.innerHTML = '<p style="grid-column:1/-1">還沒有角色。先去建立一位角色再回來。</p>'; return; }
      box.innerHTML = list.map(function (c) { var u = charPic(c); return '<button type="button" class="pm-char" data-char="' + esc(c.id) + '"><span class="av">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : esc(Array.from(String(c.name || '?'))[0])) + '</span><b>' + esc(c.name || '角色') + '</b></button>'; }).join('');
    };
    if (st.chars) { go(st.chars); return; }
    W.api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r)) || [];
      st.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
      go(st.chars);
    }, function () { var b = $('#pmchars'); if (b) b.innerHTML = '<p style="grid-column:1/-1">讀不到角色清單，等一下再試。</p>'; });
  }
  // 頭像轉成小張 JPEG（給看得懂圖片的模型）；讀不到就只用文字設定
  function avatarData(url) {
    return new Promise(function (res) {
      if (!url) { res(null); return; }
      var im = new Image(), done = false, end = function (v) { if (!done) { done = true; res(v); } };
      if (!/^data:/.test(url)) im.crossOrigin = 'anonymous';
      im.onload = function () {
        try {
          var k = Math.min(1, 384 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
          var g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
          var d = cv.toDataURL('image/jpeg', 0.82); end(d.length < 1.2e6 ? { mime: 'image/jpeg', data: d.split(',')[1] } : null);
        } catch (e) { end(null); }
      };
      im.onerror = function () { end(null); };
      setTimeout(function () { end(null); }, 6000);
      im.src = url;
    });
  }
  function optLine(k) { return LK.OPT[k].map(function (o) { return o[0] + '=' + o[1]; }).join('、'); }
  var AI_SYS = ['你是 Q 版小人捏臉師。根據角色的頭像與外貌設定，挑出最接近的捏人參數。只輸出一個 JSON 物件，不要任何說明文字、不要 Markdown。',
    '顏色一律用 #RRGGBB。只能用下面列出的代號（等號後面是意思），沒把握的欄位就不要寫。',
    'face.shape：' + optLine('face') + '；face.skin：膚色',
    'eyes.shape：' + optLine('eyes') + '；eyes.color：瞳孔顏色；eyes.size：0.6～1.5；eyes.gap：0.7～1.35',
    'brows.shape：' + optLine('brows') + '；brows.color（可留空字串＝跟髮色）',
    'mouth.shape：' + optLine('mouth'),
    'blush.shape：' + optLine('blush') + '；blush.color',
    'hair.front（前髮）：' + optLine('front') + '；hair.back（後髮）：' + optLine('back') + '；hair.color；hair.color2（髮尾顏色）；hair.grad（true＝漸層）；hair.ahoge（true＝有呆毛）',
    'ears.kind：' + optLine('ears') + '；horns.kind：' + optLine('horns') + '；horns.color；tail.kind：' + optLine('tail') + '；wings.kind：' + optLine('wings') + '；wings.color',
    'top.kind：' + optLine('top') + '；top.color；top.color2（領子、圖案、腰帶）',
    'bottom.kind：' + optLine('bottom') + '；bottom.color',
    'shoes.kind：' + optLine('shoes') + '；shoes.color',
    'hat.kind：' + optLine('hat') + '；hat.color',
    'acc.list：陣列，可放 ' + optLine('acc') + '（最多 3 個）；acc.color',
    'body.ratio（頭身比，1.7～3.2，越小越 Q）；body.height（0.82～1.18）；body.build（0.8～1.25）',
    '格式範例：{"face":{"shape":"oval","skin":"#FFE0CC"},"eyes":{"shape":"almond","color":"#3E7BD6"},"hair":{"front":"side","back":"long","color":"#2A2230","grad":false},"top":{"kind":"shirt","color":"#FFFFFF","color2":"#5B6B8C"},"note":"一句話說你為什麼這樣捏"}',
    '人類角色就用 ears.kind=human、不要角和尾巴；設定裡明確寫了獸耳、角、尾巴、翅膀才加。服裝挑最接近角色平常穿著、適合全年齡的。'].join('\n');
  function aiGo(cid) {
    var c = (st.chars || []).filter(function (x) { return x.id === cid; })[0]; if (!c || st.busy) return;
    st.busy = true;
    $('.pm-pnl').innerHTML = '<span class="grab" aria-hidden="true"></span><h2>照「' + esc(c.name) + '」捏</h2><div class="pm-busy"><i></i>AI 正在看 ' + esc(c.name) + ' 的樣子…<br><small>通常十幾秒</small></div>';
    var d = c.data || {}, txt = [];
    ['appearance', 'description', 'looks', 'outfit', 'personality', 'species', 'gender', 'age'].forEach(function (k) { var v = c[k] != null ? c[k] : d[k]; if (v != null && v !== '' && typeof v !== 'object') txt.push(k + '：' + String(v).slice(0, 500)); });
    if (c.persona && typeof c.persona === 'string') txt.push('設定：' + c.persona.slice(0, 900));
    else if (d.persona && typeof d.persona === 'string') txt.push('設定：' + d.persona.slice(0, 900));
    var prompt = '角色名字：' + String(c.name || '').slice(0, 40) + '\n' + (txt.join('\n').slice(0, 2600) || '（沒有寫外貌設定，請看頭像判斷）') + '\n\n照這位角色挑捏人參數，只輸出 JSON。';
    avatarData(charPic(c)).then(function (im) {
      var body = { system: AI_SYS, prompt: prompt, maxTokens: 900 }; if (im) body.image = im;
      return W.api('/api/ai/design', { body: body });
    }).then(function (r) {
      if (!st.busy) return;
      var t = String((r && r.text) || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
      var i = t.indexOf('{'), j = t.lastIndexOf('}'), o = null;
      if (i >= 0 && j > i) { try { o = JSON.parse(t.slice(i, j + 1)); } catch (e) { o = null; } }
      if (!o) throw new Error('AI 回的不是正確的格式，再試一次');
      var res = LK.clean(o, true);
      if (!res.applied) throw new Error('AI 給的參數都不合法，再試一次');
      change(function (L) { var m = LK.merge(L, res.look); Object.keys(m).forEach(function (k) { L[k] = m[k]; }); });
      var note = typeof o.note === 'string' ? o.note.slice(0, 120) : '';
      $('.pm-pnl').innerHTML = '<span class="grab" aria-hidden="true"></span><h2>照「' + esc(c.name) + '」捏好了</h2>' + (note ? '<p>' + esc(note) + '</p>' : '') +
        '<p>套用了 ' + res.applied + ' 個參數' + (res.dropped.length ? '，有 ' + res.dropped.length + ' 個不合法的丟掉了' : '') + (r && r.noImage ? '（目前的模型看不了圖片，只照文字設定）' : '') + '。可以繼續微調，不喜歡就按復原。</p>' +
        '<div class="pm-row" style="justify-content:flex-end"><button type="button" class="pm-btn" data-a="undoClose">復原</button><button type="button" class="pm-btn pri" data-a="close">好</button></div>';
      st.busy = false; renderPanel();
    }).catch(function (e) {
      if (!st.busy) return; st.busy = false;
      var m = e && e.status === 402 ? '虹幣不夠了' : e && e.message ? e.message : '生成失敗';
      $('.pm-pnl').innerHTML = '<span class="grab" aria-hidden="true"></span><h2>沒有捏成功</h2><p>' + esc(m) + '</p><div class="pm-row" style="justify-content:flex-end"><button type="button" class="pm-btn" data-a="close">關閉</button><button type="button" class="pm-btn pri" data-a="ai">換一位試試</button></div>';
    });
  }

  // ---------------------------------------------------------------- 事件
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a],[data-set],[data-col],[data-acc],[data-tab],[data-slot],[data-lay],[data-lz],[data-char]'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-set')) { var k = b.getAttribute('data-set'), v = b.getAttribute('data-v'); if (getP(st.look, k) === v) return; change(function (L) { setP(L, k, v); }); $$('[data-set="' + k + '"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); if (k === 'top.kind') renderPanel(); return; }
    if (b.hasAttribute('data-col')) { var ck = b.getAttribute('data-col'), cv = b.getAttribute('data-v'); change(function (L) { setP(L, ck, cv); }); $$('[data-col="' + ck + '"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); var inp = $('[data-colin="' + ck + '"]'); if (inp && cv) inp.value = cv.toLowerCase(); return; }
    if (b.hasAttribute('data-acc')) { var ak = b.getAttribute('data-acc'), l = (st.look.acc.list || []).slice(), ix = l.indexOf(ak); if (ix >= 0) l.splice(ix, 1); else if (l.length >= 5) { toast('飾品最多 5 個'); return; } else l.push(ak); change(function (L) { L.acc.list = l; }); b.setAttribute('aria-pressed', ix < 0); return; }
    if (b.hasAttribute('data-tab')) { st.tab = b.getAttribute('data-tab'); renderTabs(); $('#pmpanel').scrollTop = 0; renderPanel(); return; }
    if (b.hasAttribute('data-slot')) { if (b.getAttribute('data-slot') !== st.slot) useSlot(b.getAttribute('data-slot')); return; }
    if (b.hasAttribute('data-lay')) { st.layer = b.getAttribute('data-lay'); renderPanel(); return; }
    if (b.hasAttribute('data-lz')) { var z = +b.getAttribute('data-lz'); change(function () { var cl = curLayer(); if (cl) cl.z = z; }); renderPanel(); return; }
    if (b.hasAttribute('data-char')) { aiGo(b.getAttribute('data-char')); return; }
    var a = b.getAttribute('data-a'), sl;
    switch (a) {
      case 'back': flush(); if (W && W.back) W.back(); else history.back(); break;
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'menu': menu(); break;
      case 'close': closeSheet(); break;
      case 'undoClose': closeSheet(); undo(); break;
      case 'random': change(function (L) { var r = LK.random(), keep = L.layers; Object.keys(r).forEach(function (k) { L[k] = r[k]; }); L.layers = keep; }); renderPanel(); break;
      case 'anim': st.anim = (st.anim + 1) % ANIMS.length; t0 = performance.now(); $('#pmanim span').textContent = ANIMS[st.anim][0]; if (st.tab === 'img' && st.layer) toast('調圖片時預覽站著不動；換到其他分類就會播動作'); break;
      case 'ai': closeSheet(); aiSheet(); break;
      case 'export': closeSheet(); exportLook(); break;
      case 'import': closeSheet(); $('#pmjson').click(); break;
      case 'upload': $('#pmimg').click(); break;
      case 'dup': closeSheet(); flush(); sl = slotOf(st.slot); var cp = addSlot(((sl && sl.name) || '造型').slice(0, 9) + ' 複本', clone(st.look)); if (cp) { useSlot(cp.id); toast('複製好了'); } break;
      case 'rename': renameSheet(); break;
      case 'renameOk': { var nm = String(($('#pmname') || {}).value || '').trim().slice(0, 12); if (!nm) { toast('名字不能空白'); break; } flush(); var L2 = S.looks(), s2 = L2.slots.filter(function (x) { return x.id === st.slot; })[0]; if (s2) { s2.name = nm; S.saveLooks(L2); } closeSheet(); renderSlots(); break; }
      case 'reset': closeSheet(); change(function (L) { var r = LK.make(); Object.keys(r).forEach(function (k) { L[k] = r[k]; }); }); renderPanel(); toast('回到預設了，按復原可以救回來'); break;
      case 'delSlot': {
        closeSheet();
        if (slots().length <= 1) { toast('至少要留一個造型'); break; }
        sl = slotOf(st.slot); if (!sl) break;
        var who = wornBy(sl.id);
        if (!confirm('刪除「' + sl.name + '」？' + (who.length ? who.map(function (p) { return p.nick || p.name; }).join('、') + ' 會換回原本的樣子。' : '') + '刪掉就救不回來了。')) break;
        clearTimeout(saveT); dirty = false;
        who.forEach(function (p) { S.update(p.id, { look: '' }); });
        var L3 = S.looks(); L3.slots = L3.slots.filter(function (x) { return x.id !== sl.id; }); S.saveLooks(L3); D = S.load(); petNotify();
        st.slot = ''; useSlot(slots()[0].id); toast('刪掉了'); break;
      }
      case 'newSlot': { flush(); var ns = addSlot(nextName(), LK.make()); if (ns) { useSlot(ns.id); toast('新增了「' + ns.name + '」'); } break; }
      case 'wear': { flush(); var p = pet(); if (!p) break; S.update(p.id, { look: st.slot }); D = S.load(); petNotify(); renderSlots(); renderFoot(); toast((p.nick || p.name) + ' 換上新造型了：桌面、桌寵小屋、3D 房間都會看到'); break; }
      case 'takeOff': { var p2 = pet(); if (!p2) break; S.update(p2.id, { look: '' }); D = S.load(); petNotify(); renderSlots(); renderFoot(); toast((p2.nick || p2.name) + ' 換回原本的樣子了（造型還留著）'); break; }
      case 'goPet': flush(); if (W && W.go) W.go('Pet.html'); else location.href = 'Pet.html'; break;
      case 'lflip': change(function () { var cl = curLayer(); if (cl) cl.flip = !cl.flip; }); break;
      case 'lup': case 'ldown': change(function (L) { var ls = L.layers, i = ls.findIndex(function (x) { return x.id === st.layer; }), j = a === 'lup' ? i + 1 : i - 1; if (i < 0 || j < 0 || j >= ls.length) return; var tmp = ls[i]; ls[i] = ls[j]; ls[j] = tmp; }); renderPanel(); break;
      case 'ldel': { var cl2 = curLayer(); if (!cl2) break; change(function (L) { L.layers = L.layers.filter(function (x) { return x.id !== cl2.id; }); }); fixLayer(); renderPanel(); toast('刪掉了，按復原可以救回來'); break; }
    }
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-colin')) { var k = t.getAttribute('data-colin'), v = t.value.toUpperCase(); change(function (L) { setP(L, k, v); }, true); $$('[data-col="' + k + '"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v')).toUpperCase() === v); }); return; }
    if (t.hasAttribute('data-rng')) { var rk = t.getAttribute('data-rng'), rv = Number(t.value); change(function (L) { setP(L, rk, rv); }, true); var o = t.nextElementSibling; if (o) o.textContent = rk === 'body.ratio' ? rv.toFixed(1) : Math.round(rv * 100) + '%'; return; }
    if (t.hasAttribute('data-lrng')) { var lk = t.getAttribute('data-lrng'), lv = Number(t.value); change(function () { var cl = curLayer(); if (cl) cl[lk] = lv; }, true); var o2 = t.nextElementSibling; if (o2) o2.textContent = lk === 's' || lk === 'a' ? Math.round(lv * 100) + '%' : lk === 'r' ? Math.round(lv) + '°' : Math.round(lv); return; }
  });
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-tog')) { var k = t.getAttribute('data-tog'), v = !!t.checked; change(function (L) { setP(L, k, v); if (k === 'hair.grad' && v && (!L.hair.color2 || L.hair.color2 === L.hair.color)) L.hair.color2 = LK.SWATCH.hair[3]; }); if (k === 'hair.grad') renderPanel(); return; }
    if (t.hasAttribute('data-pick')) { st.pid = t.value; renderFoot(); return; }
    if (t.hasAttribute('data-colin') || t.hasAttribute('data-rng') || t.hasAttribute('data-lrng')) endDrag();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('#pmsheet').hidden) { closeSheet(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^z$/i.test(e.key) && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
  });
  // 別的地方（桌寵小屋、另一個分頁）改了精靈或造型：重新讀
  S.subscribe(function (d, why) { if (why === 'storage') { D = S.load(); if (!pet()) st.pid = (D.pets[0] || {}).id || ''; renderSlots(); renderFoot(); } });

  init();
  checkAI();
  requestAnimationFrame(frame);
  window.PetMaker = { state: st, flush: flush, importText: importText, exportData: function () { flush(); return { app: 'warmth-pet-look', v: 1, name: (slotOf(st.slot) || {}).name, look: st.look }; } };   // 給測試用
})();
