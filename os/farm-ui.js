/* 小小田園 PIXEL FARM · 介面（window.FarmUI）
 *
 * 標題、建立世界的七個步驟、捏臉、遊戲中的 HUD（狀態、日期天氣、快捷欄、任務追蹤、小地圖、成員、訊息欄）、
 * 手機的虛擬搖桿與按鍵、所有面板（背包、商店、出貨箱、倉庫、料理、製作、床、成員與權限、和居民說話、釣魚小遊戲）。
 * 全部是 DOM：字清楚、讀屏讀得到。這裡不改世界，按鈕只呼叫 PixelFarm.do(動作)，畫面照 FarmSim 的狀態重畫。
 */
(function () {
  'use strict';
  var D = window.FarmData, S = window.FarmSim, A = window.FarmArt, F = window.PixelFarm, Store = window.FarmStore, Sfx = window.FarmSfx;
  var root, hud, panelEl = null, panelKind = '', tutCount = { till: 0, plant: 0, water: 0 }, feedT = [];
  var TOUCH = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;

  // ───────── 小工具 ─────────
  function h(sel, attrs, kids) {
    var m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(sel), el = document.createElement(m[1] || 'div');
    (m[2].match(/[.#][\w-]+/g) || []).forEach(function (t) { if (t[0] === '#') el.id = t.slice(1); else el.classList.add(t.slice(1)); });
    if (attrs) Object.keys(attrs).forEach(function (k) { var v = attrs[k]; if (v == null || v === false) return; if (k === 'text') el.textContent = v; else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v); else el.setAttribute(k, v === true ? '' : v); });
    (Array.isArray(kids) ? kids : kids == null ? [] : [kids]).forEach(function (c) { if (c != null && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function btn(label, fn, cls) { return h('button.fb' + (cls ? '.' + cls : ''), { type: 'button', text: label, onclick: function (e) { Sfx.unlock(); Sfx.play('ui'); fn(e); } }); }
  function copyCanvas(src, w, h2, sx, sy, sw, sh) { var c = document.createElement('canvas'); c.width = sw || src.width; c.height = sh || src.height; c.getContext('2d').drawImage(src, sx || 0, sy || 0, c.width, c.height, 0, 0, c.width, c.height); c.className = 'px'; if (w) { c.style.width = w + 'px'; c.style.height = (h2 || w) + 'px'; } return c; }
  function icon(id, size) { return copyCanvas(A.icon(id), size || 32); }
  function face(look, size) { return copyCanvas(A.portrait(look), size || 48); }
  function body(look, dir, scale) { return copyCanvas(A.character(look), 48 * (scale || 2), 64 * (scale || 2), 0, (dir || 0) * 64, 48, 64); }
  function star(q) { return q ? h('i.fq.fq' + q, { title: D.QUALITY[q], 'aria-label': D.QUALITY[q] }) : null; }
  function slotEl(sl, opt) {
    opt = opt || {}; var el = h('button.fslot' + (opt.on ? '.on' : '') + (opt.cls ? '.' + opt.cls : ''), { type: 'button', 'aria-label': sl ? D.ITEMS[sl.id].name + (sl.n > 1 ? ' ' + sl.n + ' 個' : '') + (sl.q ? '（' + D.QUALITY[sl.q] + '）' : '') : '空的', onclick: opt.onclick });
    if (sl) { el.appendChild(icon(sl.id, opt.size || 32)); if (sl.n > 1) el.appendChild(h('b', { text: String(sl.n) })); var st = star(sl.q); if (st) el.appendChild(st); }
    if (opt.key) el.appendChild(h('kbd', { text: opt.key }));
    return el;
  }
  function gold(n) { return h('span.fgold', null, [h('i'), String(n)]); }
  function toast(text, o) { o = o || {}; var box = document.getElementById('ftoast'); if (!box) return; var t = h('div.ft' + (o.bad ? '.bad' : '') + (o.big ? '.big' : ''), { text: text, role: 'status' }); box.appendChild(t); while (box.children.length > 3) box.removeChild(box.firstChild); setTimeout(function () { t.classList.add('out'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, o.big ? 3200 : 2200); }

  // ───────── 面板 ─────────
  function closePanel() { if (!panelEl) return; panelEl.parentNode.removeChild(panelEl); panelEl = null; panelKind = ''; F.paused = Math.max(0, F.paused - 1); if (F.state) drawHud(); }
  function openPanel(kind, title, bodyEl, o) {
    o = o || {}; if (panelEl) closePanel(); F.paused++; panelKind = kind;
    var card = h('section.fpanel.k-' + kind, { role: 'dialog', 'aria-label': title }, [h('header', null, [h('h2', { text: title }), o.noClose ? null : btn('✕', closePanel, 'x')]), h('div.fbody', null, bodyEl)]);
    panelEl = h('div.fscrim', { onclick: function (e) { if (e.target === panelEl && !o.noClose) closePanel(); } }, card);
    root.appendChild(panelEl); var f = card.querySelector('button:not(.x), input'); if (f && !TOUCH) f.focus();
    return card;
  }
  function redraw(kind, fn) { if (panelKind === kind && panelEl) { var bd = panelEl.querySelector('.fbody'), sc = bd.scrollTop; bd.textContent = ''; [].concat(fn()).forEach(function (c) { if (c) bd.appendChild(c); }); bd.scrollTop = sc; } }

  // ───────── 標題 ─────────
  function showTitle() {
    F.stop(); document.body.setAttribute('data-screen', 'title'); if (panelEl) closePanel(); F.paused = 0;
    var saves = Store.list(), box = document.getElementById('ftitle'); box.textContent = '';
    var art = h('div.ft-art'); try { var sc = sceneCanvas(); art.appendChild(sc); } catch (e) { /* 圖畫不出來不影響進遊戲 */ }
    box.appendChild(art);
    box.appendChild(h('div.ft-main', null, [
      h('p.ft-sub', { text: '餘溫・像素農場' }), h('h1', { text: '小小田園' }), h('p.ft-en', { text: 'PIXEL FARM' }),
      h('div.ft-btns', null, [saves.length ? btn('繼續：' + saves[0].farmName + '（' + dayText(saves[0].day) + '）', function () { loadWorld(saves[0].id); }, 'pri') : null, btn('建立新的田園', function () { wizard(); }, saves.length ? '' : 'pri'), saves.length ? btn('所有存檔（' + saves.length + '）', showSaves) : null, window.WOS && window.WOS.live ? btn('回餘溫', function () { window.WOS.back(); }) : null]),
      h('p.ft-note', { text: '這一版：種植、釣魚、採集、料理、製作、住宅、村莊商店、四季天氣、AI 居民。真人好友聯機還在做，做好之前不會出現假的聯機按鈕。' })
    ]));
  }
  function dayText(day) { var c = S.clock({ day: day, min: 360, weather: 'sun' }); return '第 ' + c.year + ' 年 ' + c.seasonName + ' ' + c.dom + ' 日'; }
  function sceneCanvas() {   // 標題用的小風景：用同一套圖塊與物件現場拼
    var ts = A.tileset('spring'), W = 12, H = 6, c = document.createElement('canvas'); c.width = W * 32; c.height = H * 32; var x = c.getContext('2d');
    function tile(k, tx, ty) { var i = ts.index[k]; if (i != null) x.drawImage(ts.canvas, (i % ts.cols) * 32, Math.floor(i / ts.cols) * 32, 32, 32, tx * 32, ty * 32, 32, 32); }
    for (var ty = 0; ty < H; ty++) for (var tx = 0; tx < W; tx++) tile('grass.' + ((tx * 7 + ty * 3) % 4), tx, ty);
    for (tx = 7; tx < 10; tx++) for (ty = 3; ty < 5; ty++) { tile('soil.' + ((ty > 3 ? 1 : 0) | (tx < 9 ? 2 : 0) | (ty < 4 ? 4 : 0) | (tx > 7 ? 8 : 0)), tx, ty); x.drawImage(A.crop(['turnip', 'strawberry', 'tulip'][tx - 7], ty === 3 ? 4 : 2), tx * 32, ty * 32 + 32 - 6 - 44); }
    function obj(k, tx2, ty2, hh) { var o = A.object(k, 'spring'); x.drawImage(o.canvas, tx2 * 32 - o.ax, (ty2 + (hh || 1)) * 32 - o.ay); }
    obj('house', 1, 0, 4); obj('sakuratree', 10, 2); obj('bin', 6, 3); obj('flower.1', 0, 5); obj('flower.2', 11, 5);
    var ch = A.character(D.defaultLook(77)); x.drawImage(ch, 0, 0, 48, 64, 6 * 32 - 8, 4 * 32 - 30, 48, 64);
    c.className = 'px'; return c;
  }
  function showSaves() {
    function draw() {
      var list = Store.list(); if (!list.length) return [h('p.fnote', { text: '沒有存檔。' })];
      return [h('div.flist', null, list.map(function (sv) {
        return h('div.frow', null, [h('div.fgrow', null, [h('b', { text: sv.farmName + '・' + sv.name }), h('small', { text: D.FARM_TYPES[sv.type].name + '・' + dayText(sv.day) + '・' + sv.gold + ' 金幣' })]),
          btn('進入', function () { closePanel(); loadWorld(sv.id); }, 'pri'),
          Store.hasBackup(sv.id) ? btn('回到前一天', function () { if (confirm('用前一天早上的備份開始？今天的進度會留在原本的存檔，直到你在備份裡存檔。')) { closePanel(); loadWorld(sv.id, true); } }) : null,
          btn('刪除', function () { if (confirm('刪除「' + sv.farmName + '」？這個存檔會永久消失。')) { Store.remove(sv.id); redraw('saves', draw); if (!Store.list().length) { closePanel(); showTitle(); } } }, 'bad')]);
      }))];
    }
    openPanel('saves', '所有存檔', draw());
  }
  function loadWorld(id, backup) {
    var st = Store.load(id, backup); if (!st) { toast('這個存檔讀不出來' + (Store.hasBackup(id) && !backup ? '，可以從「所有存檔」回到前一天' : ''), { bad: true }); return; }
    enter(st, st.order.filter(function (x) { return st.roles[x] === 'owner'; })[0] || st.order[0]);
  }
  function enter(st, meId) { document.body.setAttribute('data-screen', 'game'); tutCount = { till: 0, plant: 0, water: 0 }; F.start(st, meId); Sfx.set(Store.settings()); drawHud(); buildHotbar(); }

  // ───────── 建立世界（七步） ─────────
  function wizard() {
    var W = { step: 0, name: '我的田園', type: 'field', player: '', look: D.defaultLook(Math.floor(Math.random() * 1e9)), farmName: '小小田園', ai: [], cast: null, dir: 0 };
    var STEPS = ['建立世界存檔', '選擇農場地形', '自訂像素角色', '命名農場與家園', '邀請居民', '確認'];
    function next() { if (W.step === 0 && !W.name.trim()) return toast('幫世界取個名字', { bad: true }); if (W.step === 2 && !W.player.trim()) return toast('幫角色取個名字', { bad: true }); if (W.step === 3 && !W.farmName.trim()) return toast('幫農場取個名字', { bad: true }); if (W.step < STEPS.length - 1) { W.step++; paint(); } else create(); }
    function create() {
      var seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0, st = S.newWorld({ seed: seed, name: W.name.trim(), farmName: W.farmName.trim(), type: W.type, owner: { id: 'p1', name: W.player.trim(), look: W.look } });
      W.ai.forEach(function (c) { S.addActor(st, { id: 'ai_' + c.id, kind: 'ai', name: c.name, charId: c.id, look: c.look, role: 'member' }); if (window.FarmAI) window.FarmAI.remember(st, 'ai_' + c.id, c); });
      if (!Store.save(st)) return toast('存檔失敗：這台裝置的儲存空間滿了', { bad: true });
      closePanel(); enter(st, 'p1');
    }
    function field(label, key, max, ph) { return h('label.ffield', null, [h('span', { text: label }), h('input', { type: 'text', maxlength: max, value: W[key], placeholder: ph || '', oninput: function (e) { W[key] = e.target.value; } })]); }
    function paint() {
      var b = [], st = W.step;
      b.push(h('ol.fsteps', null, STEPS.map(function (t, i) { return h('li' + (i === st ? '.on' : i < st ? '.done' : ''), { text: (i + 1) + ' ' + t }); })));
      if (st === 0) b.push(field('世界的名字', 'name', 16), h('p.fnote', { text: '存檔放在這台裝置上，每天早上自動存一次，也留一份前一天的備份。沒有結局，想玩多久都可以。' }));
      if (st === 1) b.push(h('div.ftypes', null, Object.keys(D.FARM_TYPES).map(function (k) { var t = D.FARM_TYPES[k]; return h('button.ftype' + (W.type === k ? '.on' : ''), { type: 'button', 'aria-pressed': W.type === k, onclick: function () { W.type = k; paint(); } }, [typeThumb(k), h('b', { text: t.name }), h('small', { text: t.tip })]); })));
      if (st === 2) b.push(field('角色的名字', 'player', 12, '例如：小田'), lookEditor(W));
      if (st === 3) b.push(field('農場的名字', 'farmName', 16), h('p.fnote', { text: '「' + (W.player || '你') + '」會住在「' + (W.farmName || '…') + '」的小木屋裡。' }));
      if (st === 4) b.push(aiPicker(W, paint));
      if (st === 5) b.push(h('div.fsum', null, [body(W.look, 0, 2), h('div', null, [h('p', null, [h('b', { text: W.farmName }), '（' + D.FARM_TYPES[W.type].name + '）']), h('p', { text: '主人：' + W.player }), h('p', { text: '居民：' + (W.ai.length ? W.ai.map(function (c) { return c.name; }).join('、') : '先一個人住') }), h('p.fnote', { text: '進去之後左上角的任務會帶你做第一天的事：鋤地、播種、澆水、逛村莊、睡覺。' })])]));
      b.push(h('div.fnav', null, [st > 0 ? btn('上一步', function () { W.step--; paint(); }) : btn('取消', function () { closePanel(); }), btn(st === STEPS.length - 1 ? '開始第一天' : '下一步', next, 'pri')]));
      if (panelKind === 'wizard') redraw('wizard', function () { return b; }); else openPanel('wizard', '建立新的田園', b, { noClose: true });
    }
    paint();
  }
  function typeThumb(type) {   // 地形縮圖：真的把那種地形生成一次，畫成小地圖
    var st = S.newWorld({ seed: 7, type: type }); return miniCanvas(st, 'farm', 2, null);
  }
  var MINI = { 0: '#7fb866', 1: '#b08a5a', 2: '#cfc7b4', 3: '#e9d9a6', 4: '#5aa6d6', 5: '#b98a5c', 6: '#6b5a4c', 7: '#7d7468', 8: '#9a7448', 9: '#1b1620', 10: '#3f8fc8', 11: '#c9c48a' };
  function miniCanvas(st, mapKey, px, meId) {
    var m = st.maps[mapKey], c = document.createElement('canvas'); c.width = m.w * px; c.height = m.h * px; var x = c.getContext('2d'), i;
    for (i = 0; i < m.g.length; i++) { x.fillStyle = MINI[m.g[i]]; x.fillRect((i % m.w) * px, Math.floor(i / m.w) * px, px, px); }
    Object.keys(m.o).forEach(function (k) { var o = m.o[k], kk = o.k, col = /tree|pine|bush/.test(kk) ? '#3f7a45' : /rock/.test(kk) ? '#8d8a84' : /house|shop/.test(kk) ? '#a8503c' : null; if (!col) return; var def = D.OBJECTS[kk] || {}; x.fillStyle = col; x.fillRect((k % m.w) * px, Math.floor(k / m.w) * px, px * (def.w || 1), px * (def.h || 1)); });
    Object.keys(m.soil).forEach(function (k) { x.fillStyle = m.soil[k].c ? '#4f9a3e' : '#6e4f34'; x.fillRect((k % m.w) * px, Math.floor(k / m.w) * px, px, px); });
    if (meId) st.order.forEach(function (id) { var a = st.actors[id]; if (a.map !== mapKey) return; x.fillStyle = id === meId ? '#fff' : a.kind === 'ai' ? '#ffd24a' : '#ff8fb0'; x.fillRect(Math.floor(a.x) * px - 1, Math.floor(a.y) * px - 1, px + 2, px + 2); });
    c.className = 'px'; return c;
  }
  function lookEditor(W, onchange) {
    var L = D.LOOKS, prev = h('div.flookprev'), wrap = h('div.flook', null, prev);
    function paintPrev() { prev.textContent = ''; prev.appendChild(body(W.look, W.dir || 0, 3)); prev.appendChild(h('div.fturn', null, [btn('◀', function () { W.dir = ((W.dir || 0) + 7) % 8; paintPrev(); }), btn('▶', function () { W.dir = ((W.dir || 0) + 1) % 8; paintPrev(); }), btn('隨機', function () { var hc = W.look.hat; W.look = D.defaultLook(Math.floor(Math.random() * 1e9)); W.look.hat = Math.floor(Math.random() * L.hat.length); W.look.hatColor = Math.floor(Math.random() * L.hatColor.length); paintAll(); })])); if (onchange) onchange(); }
    var rows = h('div.flookrows');
    function cyc(label, key, names) { var n = names.length, cur = W.look[key] | 0; return h('div.frowopt', null, [h('span', { text: label }), btn('◀', function () { W.look[key] = (cur + n - 1) % n; paintAll(); }), h('b', { text: names[cur] }), btn('▶', function () { W.look[key] = (cur + 1) % n; paintAll(); })]); }
    function sw(label, key, colors, custom) {
      var cur = W.look[key];
      return h('div.frowopt.col', null, [h('span', { text: label }), h('div.fsw', null, colors.map(function (c, i) { return h('button' + (cur === i ? '.on' : ''), { type: 'button', 'aria-label': label + ' ' + (i + 1), 'aria-pressed': cur === i, style: { background: c }, onclick: function () { W.look[key] = i; paintAll(); } }); }).concat(custom ? [h('label.fcustom' + (typeof cur === 'string' ? '.on' : ''), { title: '自訂顏色' }, [h('input', { type: 'color', value: typeof cur === 'string' ? cur : colors[cur | 0], 'aria-label': '自訂' + label, oninput: function (e) { W.look[key] = e.target.value; paintPrev(); } }), '自訂'])] : []))]);
    }
    function paintAll() { rows.textContent = ''; [sw('膚色', 'skin', L.skin), cyc('髮型', 'hair', L.hairNames), sw('髮色', 'hairColor', L.hairColor, true), sw('眼睛', 'eyes', L.eyes), cyc('上衣', 'top', L.topNames), sw('上衣顏色', 'topColor', L.topColor), cyc('下身', 'bottom', L.bottomNames), sw('下身顏色', 'bottomColor', L.bottomColor), cyc('帽子', 'hat', L.hatNames), W.look.hat ? sw('帽子顏色', 'hatColor', L.hatColor) : null].forEach(function (r) { if (r) rows.appendChild(r); }); paintPrev(); }
    wrap.appendChild(rows); paintAll(); return wrap;
  }
  function aiPicker(W, repaint) {
    var box = h('div.faipick'), AI = window.FarmAI;
    if (!W.cast) { box.appendChild(h('p.fnote', { text: '讀取你的角色…' })); AI.cast().then(function (list) { W.cast = list; if (panelKind === 'wizard' || panelKind === 'members') repaint(); }); return box; }
    box.appendChild(h('p.fnote', { text: W.castNote || (AI.live() ? '邀請你在餘溫的角色搬進農場（最多 4 位）。他們是真的住在這裡：會走路、有體力和背包，用和你一樣的工具做事。' : '現在不是在餘溫 App 裡打開，讀不到你的角色；可以先請內建的幫手，之後在「成員」再邀請。') }));
    box.appendChild(h('div.fcast', null, W.cast.map(function (c) {
      var on = W.ai.some(function (x) { return x.id === c.id; });
      return h('button.fcastc' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': on, onclick: function () { if (on) W.ai = W.ai.filter(function (x) { return x.id !== c.id; }); else if (W.ai.length >= 4) return toast('最多先邀請 4 位', { bad: true }); else W.ai.push(c); repaint(); } }, [face(c.look, 48), h('b', { text: c.name }), h('small', { text: c.builtin ? '內建幫手' : (c.occupation || '餘溫角色') })]);
    })));
    return box;
  }

  // ───────── HUD ─────────
  function buildHud() {
    hud = h('div#fhud', null, [
      h('div#fstat', null, [h('div#fface'), h('div.fgrow', null, [h('b#fname'), h('div.fbar', { role: 'progressbar', 'aria-label': '體力', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i#fenergy')), h('div#fwallet')])]),
      h('div#fdate', null, [h('b#fday'), h('span#ftime'), h('span#fweather')]),
      h('div#ftools', null, [btn('背包', function () { openBag(); }, 'sm'), btn('成員', function () { openMembers(); }, 'sm'), btn('地圖', function () { var mm = document.getElementById('fmini'); mm.hidden = !mm.hidden; drawMini(); }, 'sm'), btn('選單', function () { openMenu(); }, 'sm')]),
      h('div#fmini', { hidden: true }),
      h('div#fquest'),
      h('div#ffeed', { 'aria-live': 'polite' }),
      h('div#flabels', { 'aria-hidden': 'true' }),
      h('div#fcharge', { hidden: true }, [h('span', { text: '力道' }), h('div', null, h('i'))]),
      h('div#fbite', { hidden: true, text: '！上鉤了，快按' }),
      h('div#fhot', null, [h('div#fhotname'), h('div#fhotbar', { role: 'toolbar', 'aria-label': '快捷欄' })]),
      h('div#fpad', { hidden: !TOUCH }, [h('div#fstick', null, h('i')), h('button#fbtnA', { type: 'button' }, '動作'), h('button#fbtnB', { type: 'button' }, '背包')])
    ]);
    root.appendChild(hud); bindPad();
  }
  function buildHotbar() {
    var a = F.me(), bar = document.getElementById('fhotbar'); if (!a || !bar) return; bar.textContent = '';
    for (var i = 0; i < D.HOTBAR; i++) (function (i) { bar.appendChild(slotEl(a.inv[i], { on: a.slot === i, key: TOUCH ? null : String(i + 1), onclick: function () { Sfx.unlock(); F.do({ t: 'slot', i: i }); } })); })(i);
    var sl = a.inv[a.slot]; document.getElementById('fhotname').textContent = sl ? D.ITEMS[sl.id].name + (sl.id === 'can' ? '（水 ' + a.water + '/' + D.ITEMS.can.cap + '）' : '') + (sl.q ? '・' + D.QUALITY[sl.q] : '') : '';
  }
  var lastFace = '';
  function drawHud() {
    var s = F.state, a = F.me(); if (!s || !a || !hud) return;
    var lk = JSON.stringify(a.look); if (lk !== lastFace) { lastFace = lk; var fb = document.getElementById('fface'); fb.textContent = ''; fb.appendChild(face(a.look, 48)); }
    document.getElementById('fname').textContent = a.name;
    var en = document.getElementById('fenergy'); en.style.width = Math.round(a.energy) + '%'; en.className = a.energy < 20 ? 'low' : a.energy < 50 ? 'mid' : ''; en.parentNode.setAttribute('aria-valuenow', Math.round(a.energy));
    var w = document.getElementById('fwallet'); w.textContent = ''; w.appendChild(gold(s.gold));
    drawClock(); buildHotbar(); drawQuest(); if (!document.getElementById('fmini').hidden) drawMini();
  }
  function drawClock() {
    var s = F.state; if (!s) return; var c = S.clock(s);
    document.getElementById('fday').textContent = '第 ' + c.year + ' 年 ' + c.seasonName + ' ' + c.dom + ' 日';
    document.getElementById('ftime').textContent = c.text; document.getElementById('fweather').textContent = c.weatherName; document.getElementById('fweather').className = 'w-' + c.weather;
  }
  function drawMini() { var mm = document.getElementById('fmini'), a = F.me(); if (!a || mm.hidden) return; mm.textContent = ''; mm.appendChild(miniCanvas(F.state, a.map, a.map === 'house' ? 6 : 3, F.meId)); mm.appendChild(h('small', { text: ({ farm: F.state.farmName, house: '家', village: '村莊' })[a.map] })); }
  var TUT = [
    function () { return '走出家門（往下走到門口的踏墊）'; },
    function () { return '選鋤頭，在門前左邊的田鋤 3 格（' + Math.min(3, tutCount.till) + '/3）'; },
    function () { return '選種子，播在鋤好的田裡 3 格（' + Math.min(3, tutCount.plant) + '/3）'; },
    function () { return '選澆水壺，把種子澆濕 3 格（' + Math.min(3, tutCount.water) + '/3）'; },
    function () { return '沿著石板路往右走，去村莊看看'; },
    function () { return '回家，在床邊按「' + (TOUCH ? '動作' : '空白鍵') + '」睡到明天'; }
  ];
  function drawQuest() {
    var s = F.state, a = F.me(), q = document.getElementById('fquest'); if (!q || !a) return; q.textContent = '';
    var step = a.tut | 0;
    if (step < TUT.length) { q.appendChild(h('b', { text: '新手教學 ' + (step + 1) + '/' + TUT.length })); q.appendChild(h('p', { text: TUT[step]() })); q.appendChild(h('button.flink', { type: 'button', text: '跳過教學', onclick: function () { F.do({ t: 'note', k: 'tut', v: TUT.length }); drawQuest(); } })); return; }
    var m = s.maps.farm, dry = 0, ripe = 0, growing = 0; Object.keys(m.soil).forEach(function (k) { var so = m.soil[k]; if (so.c && !so.c.dead) { if (so.c.st === 4) ripe++; else { growing++; if (!so.w) dry++; } } });
    q.appendChild(h('b', { text: '今天的農場' }));
    q.appendChild(h('p', { text: (ripe ? '可以採收 ' + ripe + ' 格・' : '') + (dry ? '還沒澆水 ' + dry + ' 格' : growing ? '都澆過水了' : ripe ? '' : '田裡沒有作物') + (s.bin.length ? '・出貨箱 ' + s.bin.reduce(function (t, b) { return t + S.sellPrice(b) * b.n; }, 0) + ' 金' : '') }));
    q.appendChild(h('small', { text: '明天：' + D.WEATHER[s.tomorrow] }));
  }
  function tutAdvance(to) { var a = F.me(); if (a && (a.tut | 0) === to - 1) { F.do({ t: 'note', k: 'tut', v: to }, true); Sfx.play('harvest'); toast(to >= TUT.length ? '新手教學完成！接下來想做什麼都可以。' : '完成！下一步：' + TUT[to]().replace(/（.*）/, ''), { big: true }); drawQuest(); } }
  function feed(e) { var box = document.getElementById('ffeed'); if (!box) return; var it = D.ITEMS[e.item]; var row = h('div.ffi', null, [icon(e.item, 20), it.name + (e.q ? '（' + D.QUALITY[e.q] + '）' : '') + ' ×' + e.n]); box.appendChild(row); while (box.children.length > 4) box.removeChild(box.firstChild); setTimeout(function () { if (row.parentNode) row.parentNode.removeChild(row); }, 2600); }

  // 手機：搖桿與按鍵
  function bindPad() {
    var st = document.getElementById('fstick'), knob = st.firstChild, id = null, cx = 0, cy = 0, R = 44;
    function set(e) { var dx = e.clientX - cx, dy = e.clientY - cy, l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; F.stick.x = dx / R; F.stick.y = dy / R; }
    st.addEventListener('pointerdown', function (e) { Sfx.unlock(); id = e.pointerId; var r = st.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; try { st.setPointerCapture(id); } catch (x) { /* 略過 */ } set(e); e.preventDefault(); });
    st.addEventListener('pointermove', function (e) { if (e.pointerId === id) set(e); });
    function end(e) { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; F.stick.x = F.stick.y = 0; }
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    var a = document.getElementById('fbtnA');
    a.addEventListener('pointerdown', function (e) { Sfx.unlock(); F.pressUse(true); a.classList.add('dn'); e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { a.addEventListener(t, function () { if (a.classList.contains('dn')) { a.classList.remove('dn'); F.pressUse(false); } }); });
    document.getElementById('fbtnB').addEventListener('click', function () { Sfx.unlock(); openBag(); });
  }

  // ───────── 背包 ─────────
  function openBag(tab) {
    var sel = -1, view = tab || 'bag';
    function draw() {
      var a = F.me(), out = [h('div.ftabs', null, [['bag', '背包'], ['skill', '技能'], ['book', '圖鑑']].map(function (t) { return h('button' + (view === t[0] ? '.on' : ''), { type: 'button', text: t[1], onclick: function () { view = t[0]; redraw('bag', draw); } }); }))];
      if (view === 'skill') {
        out.push(h('div.fskills', null, Object.keys(D.SKILLS).map(function (k) { var xp = a.xp[k] || 0, lv = D.levelOf(xp), lo = D.xpFor(lv), hi = D.xpFor(lv + 1); return h('div.fskill', null, [h('b', { text: D.SKILLS[k] }), h('span', { text: 'Lv.' + lv }), h('div.fbar', null, h('i', { style: { width: (lv >= D.MAX_LEVEL ? 100 : Math.round((xp - lo) / (hi - lo) * 100)) + '%' } })), h('small', { text: lv >= D.MAX_LEVEL ? '滿級' : (xp - lo) + ' / ' + (hi - lo) })]); })));
        out.push(h('p.fnote', { text: '農業：比較容易種出銀星、金星。釣魚：稀有魚比較常上鉤、拉線的範圍變大。採集：撿到銀星的機會變高。料理、製作：解鎖新的做法。' }));
        return out;
      }
      if (view === 'book') {
        var s = F.state; out.push(h('h3', { text: '釣到過的魚 ' + Object.keys(s.stats.caught).length + ' / ' + Object.keys(D.FISH).length }));
        out.push(h('div.fbook', null, Object.keys(D.FISH).map(function (id) { var got = s.stats.caught[id]; return h('div' + (got ? '' : '.unk'), { title: got ? D.FISH[id].name : '？？？' }, [icon(id, 32), h('small', { text: got ? D.FISH[id].name + ' ×' + got : '？？？' })]); })));
        out.push(h('h3', { text: '賣出過的東西 ' + Object.keys(s.stats.shipped).length + ' 種・總收入 ' + s.stats.earned + ' 金' }));
        out.push(h('div.fbook', null, Object.keys(s.stats.shipped).map(function (id) { return h('div', null, [icon(id, 32), h('small', { text: D.ITEMS[id].name + ' ×' + s.stats.shipped[id] })]); })));
        return out;
      }
      out.push(h('div.fgrid', null, a.inv.map(function (sl, i) { return slotEl(sl, { on: sel === i, cls: i < D.HOTBAR ? 'hot' : '', onclick: function () { if (sel >= 0 && sel !== i) { F.do({ t: 'swap', a: sel, b: i }); sel = -1; } else sel = sel === i ? -1 : (sl ? i : -1); redraw('bag', draw); } }); })));
      var sl = sel >= 0 ? a.inv[sel] : null;
      if (sl) { var it = D.ITEMS[sl.id], p = S.sellPrice(sl);
        out.push(h('div.fdetail', null, [icon(sl.id, 48), h('div.fgrow', null, [h('b', { text: it.name + (sl.q ? '・' + D.QUALITY[sl.q] : '') }), h('small', { text: (it.tip || kindName(it)) + (p ? '・賣 ' + p + ' 金' : '') + (it.eat ? '・體力 +' + Math.round(it.eat * (1 + 0.15 * (sl.q || 0))) : '') }), h('small.dim', { text: '再點另一格可以交換位置（第一排是快捷欄）' })]),
          it.eat ? btn('吃', function () { F.do({ t: 'eat', i: sel }); if (!F.me().inv[sel]) sel = -1; redraw('bag', draw); }, 'pri') : null,
          it.kind !== 'tool' ? btn('丟掉', function () { if (confirm('把 ' + it.name + ' ×' + sl.n + ' 丟掉？')) { F.do({ t: 'trash', i: sel }); sel = -1; redraw('bag', draw); } }, 'bad') : null]));
      } else out.push(h('p.fnote', { text: '點一格看說明；先點一格、再點另一格可以交換位置。' }));
      return out;
    }
    openPanel('bag', '背包', draw());
  }
  function kindName(it) { return ({ tool: '工具', seed: '種子', crop: '作物', fish: '魚', res: '材料', fert: '肥料', place: '可以放在農場', food: '料理', forage: '採集物' })[it.kind] || ''; }

  // ───────── 商店、出貨箱、倉庫 ─────────
  function sellables(a) { var out = []; a.inv.forEach(function (sl, i) { if (sl && S.sellPrice(sl) > 0 && D.ITEMS[sl.id].kind !== 'tool') out.push(i); }); return out; }
  function openShop(shopId) {
    var sh = D.SHOPS[shopId], view = 'buy';
    function draw() {
      var s = F.state, a = F.me(), out = [h('div.fshophead', null, [h('p', { text: sh.keeper + '：「' + (view === 'buy' ? '歡迎光臨，這一季能種的都在這裡。' : '有東西要賣嗎？我照行情收。') + '」' }), gold(s.gold)]),
        h('div.ftabs', null, [['buy', '買'], ['sell', '賣']].map(function (t) { return h('button' + (view === t[0] ? '.on' : ''), { type: 'button', text: t[1], onclick: function () { view = t[0]; redraw('shop', draw); } }); }))];
      if (view === 'buy') out.push(h('div.flist', null, sh.stock(S.season(s)).map(function (id) { var it = D.ITEMS[id]; return h('div.frow', null, [icon(id, 32), h('div.fgrow', null, [h('b', { text: it.name }), h('small', { text: it.tip || '' })]), gold(it.buy),
        btn('買 1', function () { F.do({ t: 'buy', shop: shopId, item: id, n: 1 }); redraw('shop', draw); }, s.gold >= it.buy ? 'pri' : 'off'), btn('買 5', function () { F.do({ t: 'buy', shop: shopId, item: id, n: 5 }); redraw('shop', draw); }, s.gold >= it.buy * 5 ? '' : 'off')]); })));
      else { var idx = sellables(a); out.push(idx.length ? h('div.flist', null, idx.map(function (i) { var sl = a.inv[i], p = S.sellPrice(sl); return h('div.frow', null, [icon(sl.id, 32), h('div.fgrow', null, [h('b', { text: D.ITEMS[sl.id].name + (sl.q ? '・' + D.QUALITY[sl.q] : '') + ' ×' + sl.n }), h('small', { text: '一個 ' + p + ' 金' })]), btn('賣 1', function () { F.do({ t: 'sell', shop: shopId, i: i, n: 1 }); redraw('shop', draw); }), btn('全賣 ' + p * sl.n, function () { F.do({ t: 'sell', shop: shopId, i: i, n: sl.n }); redraw('shop', draw); }, 'pri')]); })) : h('p.fnote', { text: '背包裡沒有能賣的東西。' })); }
      return out;
    }
    openPanel('shop', sh.name, draw());
  }
  function openBin() {
    function draw() {
      var s = F.state, a = F.me(), idx = sellables(a), total = s.bin.reduce(function (t, b) { return t + S.sellPrice(b) * b.n; }, 0);
      return [h('p.fnote', { text: '放進出貨箱的東西，明天早上會賣掉、金幣入帳。還沒過夜之前可以拿回來。' }),
        h('h3', { text: '箱子裡（明天入帳 ' + total + ' 金）' }), s.bin.length ? h('div.fgrid', null, s.bin.map(function (b, i) { return slotEl(b, { onclick: function () { F.do({ t: 'unship', i: i }); redraw('bin', draw); } }); })) : h('p.fnote', { text: '空的' }),
        h('h3', { text: '背包（點一下放進去）' }), idx.length ? h('div.fgrid', null, idx.map(function (i) { return slotEl(a.inv[i], { onclick: function () { F.do({ t: 'ship', i: i, n: a.inv[i].n }); redraw('bin', draw); } }); })) : h('p.fnote', { text: '沒有能賣的東西' })];
    }
    openPanel('bin', '出貨箱', draw());
  }
  function openChest(e) {
    function draw() {
      var s = F.state, a = F.me(), o = s.maps[e.map].o[e.key]; if (!o) return [h('p.fnote', { text: '箱子不見了' })];
      return [h('h3', { text: '箱子裡（' + o.inv.length + '/36，大家共用）' }), o.inv.length ? h('div.fgrid', null, o.inv.map(function (b, i) { return slotEl(b, { onclick: function () { F.do({ t: 'chest', map: e.map, key: e.key, op: 'take', i: i }); redraw('chest', draw); } }); })) : h('p.fnote', { text: '空的' }),
        h('h3', { text: '背包（點一下放進去）' }), h('div.fgrid', null, a.inv.map(function (sl, i) { return sl && D.ITEMS[sl.id].kind !== 'tool' ? slotEl(sl, { onclick: function () { F.do({ t: 'chest', map: e.map, key: e.key, op: 'put', i: i, n: sl.n }); redraw('chest', draw); } }) : null; }))];
    }
    openPanel('chest', '共享倉庫', draw());
  }
  function needText(need) { return Object.keys(need).map(function (k) { return (k === '@fish' ? '任何魚' : k === '@veg' ? '任何蔬菜' : k === '@forage' ? '任何採集物' : D.ITEMS[k].name) + ' ×' + need[k]; }).join('、'); }
  function openMake(kind) {
    var table = kind === 'craft' ? D.CRAFTS : D.RECIPES;
    function draw() {
      var a = F.me(), lv = D.levelOf(a.xp[kind] || 0);
      return [h('p.fnote', { text: (kind === 'craft' ? '製作' : '料理') + ' Lv.' + lv + '。等級越高會的越多。' }), h('div.flist', null, Object.keys(table).map(function (id) {
        var r = table[id], chk = S.recipeOk(F.state, F.meId, kind, id), it = D.ITEMS[id];
        return h('div.frow' + (chk.locked ? '.lock' : ''), null, [icon(id, 32), h('div.fgrow', null, [h('b', { text: it.name + (r.n > 1 ? ' ×' + r.n : '') }), h('small', { text: chk.locked ? chk.why : needText(r.need) + (it.eat ? '・體力 +' + it.eat : '') + (it.tip ? '・' + it.tip : '') })]),
          chk.locked ? null : btn(kind === 'craft' ? '做' : '煮', function () { F.do({ t: kind, id: id }); redraw(kind, draw); }, chk.ok ? 'pri' : 'off')]);
      }))];
    }
    openPanel(kind, kind === 'craft' ? '工作檯' : '廚房', draw());
  }
  function openBed() {
    var s = F.state, c = S.clock(s);
    openPanel('bed', '睡覺', [h('p', { text: '現在 ' + c.text + '。要睡到明天早上嗎？' }), h('p.fnote', { text: '睡覺會存檔、回滿體力、結算出貨箱。明天的天氣：' + D.WEATHER[s.tomorrow] + '。' }), h('div.fnav', null, [btn('再等等', closePanel), btn('睡覺', function () { closePanel(); F.do({ t: 'sleep' }); }, 'pri')])]);
  }
  function openDay(e) {
    var s = F.state, c = S.clock(s), sale = e.sale || { items: [], total: 0 };
    var b = [h('p.fdaybig', { text: '第 ' + c.year + ' 年 ' + c.seasonName + ' ' + c.dom + ' 日・' + c.weatherName }), e.forced ? h('p.fnote.bad', { text: '昨天撐到凌晨兩點才倒下，今天體力只有一半。' }) : null];
    if (sale.items.length) { b.push(h('h3', { text: '出貨結算' })); b.push(h('div.flist', null, sale.items.map(function (it) { return h('div.frow', null, [icon(it.id, 32), h('div.fgrow', null, h('b', { text: D.ITEMS[it.id].name + (it.q ? '・' + D.QUALITY[it.q] : '') + ' ×' + it.n })), gold(it.gold)]); }))); b.push(h('p.ftotal', null, ['合計 ', gold(sale.total)])); }
    else b.push(h('p.fnote', { text: '昨天沒有出貨。' }));
    b.push(h('p.fnote', { text: '已經存檔。明天的天氣預報：' + D.WEATHER[s.tomorrow] + (S.wet(s.weather) ? '。今天下' + (s.weather === 'snow' ? '雪' : '雨') + '，田不用澆。' : '') }));
    b.push(h('div.fnav', null, [btn('開始這一天', closePanel, 'pri')]));
    openPanel('day', '早安', b);
  }
  function openMenu() {
    function draw() { var st = Store.settings(); return [h('div.flist', null, [
      h('div.frow', null, [h('div.fgrow', null, h('b', { text: '音效' })), btn(st.sfx ? '開' : '關', function () { Sfx.set(Store.setSettings({ sfx: !st.sfx })); redraw('menu', draw); }, st.sfx ? 'pri' : '')]),
      h('div.frow', null, [h('div.fgrow', null, h('b', { text: '背景音樂' })), btn(st.music ? '開' : '關', function () { Sfx.set(Store.setSettings({ music: !st.music })); redraw('menu', draw); }, st.music ? 'pri' : '')]),
      h('div.frow', null, [h('div.fgrow', null, [h('b', { text: '現在存檔' }), h('small', { text: '每天早上會自動存，離開畫面時也會存' })]), btn('存檔', function () { if (F.save(false)) toast('存好了'); })]),
      h('div.frow', null, [h('div.fgrow', null, [h('b', { text: '操作方式' }), h('small', { text: TOUCH ? '左下搖桿走路；「動作」鍵對著面前那一格做事（按住可以連續）；直接點附近的格子也可以。' : 'WASD／方向鍵走路；空白鍵或 J 動作（按住連續）；E 互動；1–8 換快捷欄；B 背包；M 成員；Esc 選單。也可以用滑鼠點附近的格子。' })])]),
      h('div.frow', null, [h('div.fgrow', null, h('b', { text: '回到標題' })), btn('存檔並離開', function () { F.save(false); closePanel(); showTitle(); })])
    ])]; }
    openPanel('menu', '選單', draw());
  }

  // ───────── 成員與權限 ─────────
  function openMembers() {
    var W = { ai: [], cast: null, adding: false };
    function draw() {
      var s = F.state, AI = window.FarmAI, owner = s.roles[F.meId] === 'owner', out = [];
      out.push(h('div.flist', null, s.order.map(function (id) {
        var a = s.actors[id], lv = Object.keys(D.SKILLS).map(function (k) { return [D.SKILLS[k], D.levelOf(a.xp[k] || 0)]; }).sort(function (p, q) { return q[1] - p[1]; })[0];
        return h('div.frow', null, [face(a.look, 40), h('div.fgrow', null, [h('b', { text: a.name + (id === F.meId ? '（你）' : '') }), h('small', { text: ({ owner: '所有者', admin: '管理員', member: '成員', guest: '訪客' })[s.roles[id]] + (a.kind === 'ai' ? '・AI 居民' : '') + '・' + lv[0] + ' Lv.' + lv[1] + '・體力 ' + Math.round(a.energy) }), h('small.dim', { text: a.kind === 'ai' ? AI.status(s, id) : ({ farm: '在農場', house: '在家裡', village: '在村莊' })[a.map] })]),
          a.kind === 'ai' ? btn('交代', function () { closePanel(); openTalk(id); }) : null,
          a.kind === 'ai' && owner ? btn('請回', function () { if (confirm('請 ' + a.name + ' 離開農場？他背包裡的東西會放進家裡的箱子。')) { AI.dismiss(s, id); F.dirty = true; if (F.scene) F.scene.syncActors(true); redraw('members', draw); } }, 'bad') : null]);
      })));
      var nAi = s.order.filter(function (id) { return s.actors[id].kind === 'ai'; }).length;
      if (owner && nAi < 4) {
        if (!W.adding) out.push(btn('邀請 AI 居民', function () { W.adding = true; redraw('members', draw); }, 'pri'));
        else { W.ai = []; var pick = aiPicker({ ai: W.ai, cast: W.cast && W.cast.filter(function (c) { return !s.actors['ai_' + c.id]; }), castNote: '點一位就邀請進來。' }, function () { redraw('members', draw); });
          if (!W.cast) AI.cast().then(function (l) { W.cast = l; redraw('members', draw); });
          pick.addEventListener('click', function () { setTimeout(function () { var c = W.ai[0]; if (!c) return; var a = S.addActor(s, { id: 'ai_' + c.id, kind: 'ai', name: c.name, charId: c.id, look: c.look, role: 'member' }); if (a) { AI.remember(s, a.id, c); F.dirty = true; toast(c.name + ' 搬進來了'); if (F.scene) F.scene.syncActors(true); } W.adding = false; redraw('members', draw); }, 0); });
          out.push(pick); }
      }
      out.push(h('h3', { text: '真人好友' })); out.push(h('p.fnote', { text: '1–8 人聯機還沒開放：共享世界要由伺服器保管狀態，這一版還沒有接上。接好之後會在這裡用好友碼邀請，下面的權限就是到時候套用在好友身上的規則。' }));
      out.push(h('h3', { text: '共享農場權限' }));
      var P = [['memberChest', '成員可以用共享倉庫'], ['memberBuild', '成員可以放置與拆除'], ['memberInvite', '成員可以邀請別人'], ['adminSell', '管理員可以出售公共資產'], ['guestFarm', '訪客可以種植採集']];
      out.push(h('div.flist', null, P.map(function (p) { return h('label.frow', null, [h('div.fgrow', null, h('b', { text: p[1] })), h('input', { type: 'checkbox', checked: s.perm[p[0]] ? true : null, disabled: owner ? null : true, onchange: function (e) { s.perm[p[0]] = !!e.target.checked; F.dirty = true; } })]); })));
      out.push(h('p.fnote', { text: '所有者永遠可以做所有事；只有所有者能刪除世界。AI 居民算成員。' }));
      return out;
    }
    openPanel('members', '成員', draw());
  }
  function openTalk(id) {
    var s = F.state, a = s.actors[id], AI = window.FarmAI, log = h('div.ftalklog'), busy = false;
    function line(who, text, cls) { log.appendChild(h('p' + (cls ? '.' + cls : ''), null, [h('b', { text: who + '：' }), text])); log.scrollTop = log.scrollHeight; Sfx.play('talk'); }
    function ask(text, order) {
      if (busy) return; busy = true; if (text) line(F.me().name, text, 'me');
      var wait = h('p.dim', { text: a.name + ' 想了一下…' }); log.appendChild(wait);
      AI.talk(s, id, text, order).then(function (r) { if (wait.parentNode) wait.parentNode.removeChild(wait); busy = false; line(a.name, r.text); if (r.note) log.appendChild(h('p.dim', { text: r.note })); st.textContent = '現在：' + AI.status(s, id); F.dirty = true; });
    }
    var st = h('p.fnote', { text: '現在：' + AI.status(s, id) }), inp = h('input', { type: 'text', maxlength: 120, placeholder: AI.live() ? '跟 ' + a.name + ' 說話…' : '（在餘溫 App 裡才能自由對話）', disabled: AI.live() ? null : true, onkeydown: function (e) { if (e.key === 'Enter' && inp.value.trim()) { ask(inp.value.trim()); inp.value = ''; } e.stopPropagation(); } });
    openPanel('talk', a.name, [h('div.ftalkhead', null, [face(a.look, 48), h('div.fgrow', null, [h('b', { text: a.name }), st])]), log,
      h('div.forders', null, AI.ORDERS.map(function (o) { return btn(o.label, function () { ask('', o.id); }); })),
      h('div.ftalkin', null, [inp, btn('說', function () { if (inp.value.trim()) { ask(inp.value.trim()); inp.value = ''; } }, 'pri')])]);
    line(a.name, AI.greet(s, id));
  }

  // ───────── 釣魚小遊戲 ─────────
  function fishGame(ev) {
    var f = D.FISH[ev.fish], lv = D.levelOf(F.me().xp.fish || 0), H = 220, barH = Math.max(34, 78 - ev.diff * 5 + lv * 3), bar = 0, vel = 0, fy = 60, target = 80, tT = 0, prog = 30, perfect = true, t0 = performance.now(), last = t0, hold = false, done = false, raf = 0;
    var barEl = h('i.fgbar', { style: { height: barH + 'px' } }), fishEl = h('i.fgfish', null, icon(ev.fish, 24)), progEl = h('i'), tip = h('p.fnote', { text: TOUCH ? '按住畫面讓綠色框往上，放開往下。把魚框住，右邊的條滿了就釣起來。' : '按住空白鍵（或滑鼠）讓綠色框往上，放開往下。把魚框住，右邊的條滿了就釣起來。' });
    var box = h('div.fgame', null, [h('div.fgtrack', { style: { height: H + 'px' } }, [barEl, fishEl]), h('div.fgprog', { style: { height: H + 'px' } }, progEl)]);
    var card = openPanel('fishgame', '上鉤了！', [h('p', { text: '有東西在拉…（難度 ' + ev.diff + '/10）' }), box, tip], { noClose: true });
    function down(e) { hold = true; if (e && e.preventDefault) e.preventDefault(); } function up() { hold = false; }
    function key(e) { if (e.key === ' ' || e.key === 'j') { hold = e.type === 'keydown'; e.preventDefault(); } }
    card.addEventListener('pointerdown', down); window.addEventListener('pointerup', up); window.addEventListener('keydown', key); window.addEventListener('keyup', key);
    function finish(ok) {
      if (done) return; done = true; cancelAnimationFrame(raf); card.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      panelEl.parentNode.removeChild(panelEl); panelEl = null; panelKind = ''; F.paused = Math.max(0, F.paused - 1);   // 面板佔的一格暫停
      F.reel(ok, ok && perfect);                                                                                   // 釣魚佔的一格暫停在 reel 裡放掉
    }
    FarmUI._fishFinish = finish;
    function frame(now) {
      if (done) return; var dt = Math.min(50, now - last) / 1000; last = now;
      vel += (hold ? 520 : -420) * dt; vel = Math.max(-260, Math.min(260, vel)); bar += vel * dt; if (bar < 0) { bar = 0; vel = 0; } if (bar > H - barH) { bar = H - barH; vel = -vel * 0.3; }
      tT -= dt; if (tT <= 0) { target = 12 + Math.random() * (H - 36); tT = Math.max(0.35, 1.6 - ev.diff * 0.12) * (0.5 + Math.random()); }
      fy += (target - fy) * Math.min(1, dt * (1.2 + ev.diff * 0.45));
      var inside = fy >= bar - 4 && fy <= bar + barH + 4; prog += (inside ? 26 : -(14 + ev.diff * 1.6)) * dt; if (!inside && now - t0 > 700) perfect = false;
      barEl.style.bottom = bar + 'px'; fishEl.style.bottom = (fy - 12) + 'px'; progEl.style.height = Math.max(0, Math.min(100, prog)) + '%'; barEl.classList.toggle('in', inside);
      if (prog >= 100) return finish(true); if (prog <= 0) return finish(false);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
  }

  // ───────── 接上遊戲事件 ─────────
  function wire() {
    F.on('hud', drawHud); F.on('clock', function () { drawClock(); var ch = document.getElementById('fcharge'); if (F.fish && F.fish.phase === 'charge') { ch.hidden = false; ch.querySelector('i').style.width = Math.round(F.chargePower() * 100) + '%'; } else ch.hidden = true; document.getElementById('fbite').hidden = !(F.fish && F.fish.phase === 'bite'); });
    F.on('toast', function (t) { toast(t.text, t); });
    F.on('gain', feed);
    F.on('hint', function (hn) { var a = document.getElementById('fbtnA'); if (a) a.textContent = hn.interact || hn.use || '動作'; });
    F.on('labels', function (list) { var box = document.getElementById('flabels'); if (!box) return; while (box.children.length > list.length) box.removeChild(box.lastChild); list.forEach(function (l, i) { var el = box.children[i] || box.appendChild(h('span')); if (el.textContent !== l.name) el.textContent = l.name; el.className = l.ai ? 'ai' : ''; el.style.transform = 'translate(' + Math.round(l.x) + 'px,' + Math.round(l.y) + 'px) translate(-50%,-100%)'; }); });
    F.on('open', function (e) { if (panelEl && e.ui !== 'bag') return; if (e.ui === 'bag') { if (panelKind === 'bag') closePanel(); else if (!panelEl) openBag(); } else if (e.ui === 'shop') openShop(e.shop); else if (e.ui === 'bin') openBin(); else if (e.ui === 'chest') openChest(e); else if (e.ui === 'cook') openMake('cook'); else if (e.ui === 'craft') openMake('craft'); else if (e.ui === 'bed') openBed(); else if (e.ui === 'members') openMembers(); else if (e.ui === 'menu') openMenu(); else if (e.ui === 'mail') openMail(); });
    F.on('talk', function (e) { var a = F.state.actors[e.to]; if (a && a.kind === 'ai') openTalk(e.to); });
    F.on('day', function (e) { if (panelEl) closePanel(); tutAdvance(6); openDay(e); drawHud(); });
    F.on('map', function (e) { if (e.map === 'farm') tutAdvance(1); if (e.map === 'village') tutAdvance(5); drawMini(); });
    F.on('fishgame', fishGame);
    F.on('asleep', function () { document.body.classList.add('fsleep'); setTimeout(function () { document.body.classList.remove('fsleep'); }, 900); });
    // 教學進度：看真的發生的事件
    var origDo = F.do; F.do = function (action, quiet, actorId) {
      var r = origDo(action, quiet, actorId); if (!r.ok || (actorId && actorId !== F.meId)) return r; var a = F.me(), step = a ? a.tut | 0 : 99;
      r.ev.forEach(function (e) { if (e.t === 'till' && step === 1) { if (++tutCount.till >= 3) tutAdvance(2); else drawQuest(); } if (e.t === 'plant' && step === 2) { if (++tutCount.plant >= 3) tutAdvance(3); else drawQuest(); } if (e.t === 'water' && step === 3) { if (++tutCount.water >= 3) tutAdvance(4); else drawQuest(); } });
      return r;
    };
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panelEl && panelKind !== 'wizard' && panelKind !== 'fishgame' && panelKind !== 'day') { closePanel(); e.stopImmediatePropagation(); } }, true);
  }
  function openMail() {
    var s = F.state, sale = s.lastSale;
    openPanel('mail', '信箱', [h('p', { text: '天氣預報：明天' + D.WEATHER[s.tomorrow] + '。' }), sale && sale.items.length ? h('p', { text: '上一次出貨收入 ' + sale.total + ' 金。' }) : h('p.fnote', { text: '還沒有出貨紀錄。' }), h('p.fnote', { text: '種子行 ' + hours('seed') + '、漁具店 ' + hours('tackle') + ' 營業。' })]);
  }
  function hours(k) { var hh = D.SHOPS[k].hours; return Math.floor(hh[0] / 60) + ':00–' + Math.floor(hh[1] / 60) + ':00'; }

  function init() {
    root = document.getElementById('farm'); buildHud(); wire(); showTitle();
    // 外殼的返回鍵：有面板先關面板，在遊戲裡回標題
    var W = window.WOS; if (W) { var oldBack = W.handleBack; W.handleBack = function () { return window.FarmBack() || (oldBack ? !!oldBack.call(W) : false); }; }
    window.FarmBack = function () { if (panelEl && panelKind !== 'wizard' && panelKind !== 'fishgame') { closePanel(); return true; } if (panelKind === 'wizard') { closePanel(); return true; } if (document.body.getAttribute('data-screen') === 'game') { F.save(false); showTitle(); return true; } return false; };
  }
  var FarmUI = window.FarmUI = { init: init, toast: toast, showTitle: showTitle, openBag: openBag, closePanel: closePanel, panel: function () { return panelKind; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
