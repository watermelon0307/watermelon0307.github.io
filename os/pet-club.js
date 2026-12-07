/* WARMTH PET CLUB（桌寵小屋）：領養與孵化、養成首頁、照顧動作、外觀編輯、分支進化與進化動畫、圖鑑、動畫庫、桌面顯示設定。
   資料與規則在 pet-store.js（和桌面上的桌寵共用），角色在 pet-rig.js，動作在 pet-anims.js。 */
(function () {
  'use strict';
  var S = window.PetStore, A = window.PetAnims, RIG = window.PetRig, PR = window.PetProps;
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function n0(v) { return Math.round(v).toLocaleString('en-US'); }
  var reduced = function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  var ANIM = {}; A.list.forEach(function (d) { ANIM[d.n] = d.id; });
  var an = function (n) { return ANIM[n] || n; };
  var SPN = { mimi: RIG.SPECIES.mimi, noir: RIG.SPECIES.noir, lumi: RIG.SPECIES.lumi };
  var PERS_N = {}; S.PERS.forEach(function (p) { PERS_N[p[0]] = p[1]; });
  var FOOD_ANIM = { cake: '吃蛋糕', onigiri: '吃飯糰', strawberry: '吃草莓', cookie: '吃餅乾', fish: '吃魚', icecream: '吃冰淇淋', watermelon: '吃西瓜', donut: '吃甜甜圈', pudding: '吃布丁', tea: '喝熱茶', candy: '吃糖果', mooncake: '吃月餅' };
  var ROOMS = ['臥室', '客廳', '廚房', '浴室', '書房', '花園', '遊戲室', '衣帽間', '天文台', '音樂室', '工作室', '秘密基地'];
  var STAT_C = { full: '#FF9E6B', mood: '#FF7FB0', energy: '#7FC8FF', clean: '#7FD9A8' };
  var top = (function () { try { return window.top; } catch (e) { return null; } })();
  function petNotify() { try { if (top && top.WarmthPet) top.WarmthPet.reload(); } catch (e) { /* 單獨開這頁時沒有外殼 */ } }
  function toast(t) { try { if (window.WOS && WOS.toast) { WOS.toast(t); return; } } catch (e) { /* 略過 */ } sayHero(t); }

  // ---------------------------------------------------------------- 畫布
  function prep(cv) {
    var r = cv.getBoundingClientRect(), w = Math.max(1, r.width || cv.clientWidth || +cv.getAttribute('width') || 100), h = Math.max(1, r.height || cv.clientHeight || +cv.getAttribute('height') || 100);
    var d = Math.min(3, window.devicePixelRatio || 1), bw = Math.round(w * d), bh = Math.round(h * d);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    var g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, bw, bh);
    return { g: g, d: d, w: w, h: h };
  }
  // 把設計座標的一塊放進畫布：cx 中心、by 底（腳底下面一點）、rw/rh 要看到的寬高
  function fit(c, cx, by, rw, rh, align) {
    var s = Math.min(c.w / rw, c.h / rh), ox = c.w / 2 - cx * s, oy = (align === 'mid' ? (c.h + rh * s) / 2 : c.h) - by * s;
    c.g.setTransform(c.d * s, 0, 0, c.d * s, c.d * ox, c.d * oy); return s;
  }
  function portrait(cv, spec, id, t, opt) { var c = prep(cv); fit(c, 256, 470, 360, 340, 'mid'); A.draw(c.g, spec, id || 'A001', t == null ? 1.1 : t, Object.assign({ noShadow: false, noFx: true, inPlace: true }, opt || {})); return c; }
  function silhouette(cv, spec) {
    var c = portrait(cv, spec, 'A001', 1.1), g = c.g;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(70,50,90,.28)'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-over';
  }
  function floor(c, x, y, rx, col) { var g = c.g; g.save(); var gr = g.createRadialGradient(x, y, 0, x, y, rx); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.setTransform(c.d, 0, 0, c.d * 0.22, 0, c.d * y * 0.78); g.beginPath(); g.arc(x, y, rx, 0, Math.PI * 2); g.fill(); g.restore(); }
  function rgba(hex, a) { return RIG.util.rgba(hex, a); }

  // ---------------------------------------------------------------- 狀態
  var q = new URLSearchParams(location.search);
  var st = { tab: 'home', pid: q.get('pet') || '', over: null, auto: null, autoUntil: 0, face: 1, sheet: null, codexSeg: 'forms', libCat: 0, libQ: '', libSel: 'A001' };
  var D = S.load();
  function pet() { var p = D.pets.filter(function (x) { return x.id === st.pid; })[0] || D.pets.filter(function (x) { return x.id === D.active; })[0] || D.pets[0] || null; if (p) st.pid = p.id; return p; }
  function theme() {
    var p = pet(), root = document.documentElement.style;
    if (!p) { root.setProperty('--pa', '#FF8FB8'); root.setProperty('--pg', '#FFD1E5'); return; }
    var R = RIG.resolve(S.spec(p));
    root.setProperty('--pa', p.sp === 'lumi' ? RIG.util.mix(R.P.accent, '#5A6BD6', 0.25) : R.P.accent); root.setProperty('--pg', R.P.glow); root.setProperty('--pb', R.P.body);
  }
  S.subscribe(function (d, why) {
    D = S.load();
    if (why === 'tick') return;
    if (st.tab === 'home') updateHome(); else if (!st.busyRender) render();
  });

  // ---------------------------------------------------------------- 圖示
  var I = {
    back: '<path d="M15 6l-6 6 6 6"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>', desk: '<rect x="3" y="4" width="18" height="12" rx="3"/><path d="M8 20h8M12 16v4"/><path d="M9.5 11.5c.5-1.5 4.5-1.5 5 0"/><circle cx="10" cy="8.5" r=".8"/><circle cx="14" cy="8.5" r=".8"/>',
    shop: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8a3 3 0 0 1 6 0"/>', collect: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>', me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    feed: '<path class="f" d="M5 13h14a7 7 0 0 1-14 0z"/><path d="M3.5 13h17a8.5 8.5 0 0 1-17 0z"/><path d="M9 9.5c0-1.6 1.6-1.6 1.6-3.2M13.4 9.5c0-1.6 1.6-1.6 1.6-3.2"/>',
    bath: '<path class="f" d="M5 14h14v1a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5z"/><path d="M3.5 13.5h17v1.5a6 6 0 0 1-6 6h-5a6 6 0 0 1-6-6z"/><circle cx="9" cy="8" r="2.2"/><circle cx="14.5" cy="5.5" r="1.5"/><circle cx="16.5" cy="10" r="1.1"/>',
    play: '<circle class="f" cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="8.5"/><path d="M4 10c5.3 1.3 10.7 1.3 16 0M6 17.5c4-3 8-3 12 0"/>',
    wear: '<path class="f" d="M12 12L6 8v8zM12 12l6-4v8z"/><path d="M12 12L4.5 7v10zM12 12l7.5-5v10z"/><circle cx="12" cy="12" r="2.2"/>',
    house: '<path class="f" d="M6 12l6-5 6 5v7H6z"/><path d="M3.5 11.5l8.5-7.5 8.5 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
    color: '<path class="f" d="M12 5.5a6.5 6.5 0 1 0 0 13c1 0 1.5-.6 1.5-1.4s-.8-1.2-.8-2 .8-1.6 1.8-1.6h1.6a2.4 2.4 0 0 0 2.4-2.4C18.5 8 15.7 5.5 12 5.5z"/><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2.2-1 2.2-2s-1-1.6-1-2.5 1-2 2.2-2h2a3 3 0 0 0 3-3c0-4.3-3.8-7.5-8.4-7.5z"/><circle cx="7.8" cy="11.5" r="1"/><circle cx="10.5" cy="7.8" r="1"/><circle cx="15" cy="8.3" r="1"/>',
    evo: '<path class="f" d="M12 4.5l1.7 4.3 4.3 1.5-4.3 1.5L12 16l-1.7-4.2-4.3-1.5 4.3-1.5z"/><path d="M12 2.5l2 5.2 5.2 1.8-5.2 1.8-2 5.2-2-5.2-5.2-1.8 5.2-1.8z"/><path d="M5 19.5h14"/>',
    codex: '<path class="f" d="M6.5 5.5h7a2.5 2.5 0 0 1 2.5 2.5v9.5H9a2.5 2.5 0 0 1-2.5-2.5z"/><path d="M5 4h9.5A3.5 3.5 0 0 1 18 7.5V21H8.5A3.5 3.5 0 0 1 5 17.5z"/><path d="M5 17.5A3.5 3.5 0 0 1 8.5 14H18"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  function ico(k, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + I[k] + '</svg>'; }

  // ---------------------------------------------------------------- 外框
  function shell() {
    var d = new Date();
    $('#app').innerHTML = '<header class="bar"><button type="button" class="ib" data-a="back" aria-label="返回">' + ico('back') + '</button><h1>桌寵小屋</h1><span class="date">' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日</span></header>' +
      '<main id="view" tabindex="-1"></main>' +
      '<nav class="tabs wk-cap-soft" aria-label="桌寵小屋" data-wk-capsule="pet-tabs">' + [['home', '首頁'], ['desk', '桌寵'], ['shop', '商城'], ['collect', '收藏'], ['me', '我的']].map(function (t) { return '<button type="button" data-tab="' + t[0] + '">' + ico(t[0]) + '<span>' + t[1] + '</span></button>'; }).join('') + '</nav>';
  }
  function render() {
    theme();
    $$('.tabs button').forEach(function (b) { if (b.getAttribute('data-tab') === st.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var v = $('#view'), p = pet();
    stopHero();
    if (!p && st.tab !== 'shop' && st.tab !== 'desk') { v.innerHTML = '<div class="empty" style="padding-top:70px"><b>還沒有精靈</b>到精靈領養中心挑一顆蛋，孵出你的第一隻桌寵。<div style="margin-top:18px"><button type="button" class="btn pri" data-a="adopt">前往精靈領養中心</button></div></div>'; return; }
    if (st.tab === 'home') v.innerHTML = homeHTML(p), startHero(), updateHome();
    else if (st.tab === 'desk') v.innerHTML = deskHTML(), deskAfter();
    else if (st.tab === 'shop') v.innerHTML = '<div class="empty" style="padding-top:60px"><b>商城製作中</b>家具、服裝、食材和蛋的商城還在做，之後開放。<br>現在照顧精靈、進化、換裝與換色都不用花錢。</div>';
    else if (st.tab === 'collect') v.innerHTML = collectHTML(p), collectAfter(p);
    else if (st.tab === 'me') v.innerHTML = meHTML(p), meAfter(p);
  }

  // ---------------------------------------------------------------- 首頁
  function homeHTML(p) {
    var R = RIG.resolve(S.spec(p));
    var chips = D.pets.map(function (x) { return '<button type="button" class="chip" data-a="pick" data-v="' + x.id + '" aria-pressed="' + (x.id === p.id) + '"><canvas data-por="' + x.id + '" width="28" height="28" aria-hidden="true"></canvas>' + esc(x.nick || x.name) + '</button>'; }).join('') +
      (D.pets.length < S.MAX ? '<button type="button" class="chip add" data-a="adopt" aria-label="領養新精靈">＋ 領養</button>' : '');
    var acts = [['feed', '餵食'], ['bath', '洗澡'], ['play', '玩耍'], ['wear', '換裝'], ['house', '小屋'], ['color', '換色'], ['evo', '進化'], ['codex', '圖鑑']];
    return '<section class="stage" data-sp="' + p.sp + '" aria-label="' + esc(p.name) + ' 的舞台">' +
      '<div class="chips" data-wk-capsule="pet-pick">' + chips + '</div>' +
      '<canvas id="hero" role="img" aria-label="' + esc(p.name) + '，點一下摸摸頭"></canvas><div class="say" id="say" role="status" aria-live="polite"></div>' +
      '<div class="away" id="away" hidden></div>' +
      '<div class="plate"><h2 id="pn"></h2><span class="form" id="pf"></span><b class="lv" id="plv"></b></div>' +
      '<div class="comp"><div class="track"><i id="ctrack"></i></div><p><span id="ctext"></span><b id="cnext"></b></p></div>' +
      '<button type="button" class="evo-cta" id="evocta" data-a="sheet" data-v="evo" hidden>' + ico('evo') + '可以進化了</button>' +
      '</section>' +
      '<section class="sec"><h3>狀態<small id="moodline"></small></h3><div class="vitals" id="vitals"></div></section>' +
      '<section class="sec"><h3>成長方向<small>決定成熟期以後能選哪些形態</small></h3><div class="grow" id="grow"></div></section>' +
      '<section class="sec"><h3>照顧</h3><div class="acts">' + acts.map(function (a) { return '<button type="button" class="act" data-a="' + (a[0] === 'codex' ? 'codex' : 'sheet') + '" data-v="' + a[0] + '"><i>' + ico(a[0]) + '</i>' + a[1] + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="maker-cta" data-a="maker"><i>' + ico('wear') + '</i><span><b>自訂捏人' + (p.look ? '・穿著自訂造型' : '') + '</b><small>把 ' + esc(p.nick || p.name) + ' 捏成 Q 版小人：臉、髮型、服裝，還能上傳自己畫的部件</small></span><em aria-hidden="true">›</em></button></section>' +
      '<section class="sec"><h3>今日養成<small>陪伴值只會增加，離線也不會扣</small></h3><ul class="today" id="today"></ul></section>';
  }
  function gauge(k, v) {
    var r = 24, c = 2 * Math.PI * r, f = clamp(v, 0, 100) / 100;
    return '<div class="gauge" aria-label="' + S.STAT[k] + ' ' + Math.round(v) + '"><svg viewBox="0 0 58 58" aria-hidden="true"><circle class="bg" cx="29" cy="29" r="' + r + '"/><circle class="fg" cx="29" cy="29" r="' + r + '" stroke="' + STAT_C[k] + '" stroke-dasharray="' + (c * f).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg><b>' + Math.round(v) + '</b><span>' + S.STAT[k].slice(0, 2) + '</span></div>';
  }
  function updateHome() {
    var p = pet(); if (!p || !$('#pn')) return;
    S.tickStats(p);
    var f = RIG.FORM_BY[p.form], stg = S.stageOf(p), at = S.nextAt(p), prevAt = S.STAGES[stg].at;
    $('#pn').textContent = p.nick || p.name;
    $('#pf').textContent = (f ? f.n : '') + '・' + S.STAGES[stg].n;
    $('#plv').textContent = 'Lv.' + S.lv(p);
    var pct = at == null ? 100 : clamp((p.comp - prevAt) / (at - prevAt) * 100, 0, 100);
    $('#ctrack').style.width = pct + '%';
    $('#ctext').textContent = '陪伴值 ' + n0(p.comp);
    $('#cnext').textContent = at == null ? '已經是永恆期' : S.canEvolve(p) ? '可以進化到' + S.STAGES[stg + 1].n : '下一階段「' + S.STAGES[stg + 1].n + '」' + n0(at);
    $('#evocta').hidden = !S.canEvolve(p) || !!p.away;
    $('#vitals').innerHTML = ['full', 'mood', 'energy', 'clean'].map(function (k) { return gauge(k, p.st[k]); }).join('');
    $('#grow').innerHTML = ['explore', 'create', 'wisdom'].map(function (k) { return '<div><b>' + (p.gr[k] || 0) + '</b><span>' + S.GROW[k] + '</span></div>'; }).join('');
    var m = p.st, low = m.full < 35 ? '肚子餓了' : m.clean < 35 ? '想洗澡' : m.energy < 30 ? '有點累' : m.mood > 80 ? '心情很好' : '';
    $('#moodline').textContent = low;
    $('#today').innerHTML = S.SRC_ORDER.map(function (k) {
      var s = S.SRC[k];
      if (s.wip) return '<li class="off"><span class="n">' + s.n + '<small>+' + s.amt + '</small></span><span class="wip">製作中</span></li>';
      var used = (p.day && p.day.d === S.today() && p.day.c[k]) || 0, pips = '';
      for (var i = 0; i < s.cap; i++) pips += '<i class="' + (i < used ? 'on' : '') + '"></i>';
      var sub = k === 'special' ? '生日 ' + String(p.bday || '').slice(5).replace('-', '/') + '、領養紀念日 ' + S.today(new Date(p.born)).slice(5).replace('-', '/') : (s.scope === 'desk' ? '桌面上的精靈都會拿到' : s.scope === 'all' ? '每隻精靈都會拿到' : '');
      return '<li><span class="n">' + s.n + (sub ? '<small>' + sub + '</small>' : '') + '</span><span class="pips" aria-label="今天 ' + used + ' / ' + s.cap + '">' + pips + '</span><span class="amt">+' + s.amt + '</span></li>';
    }).join('');
    var aw = $('#away'), hero = $('#hero');
    if (p.away) { aw.hidden = false; aw.innerHTML = '<p>' + esc(p.name) + ' 出門探險中</p><b id="awayT">' + clock((p.away - Date.now()) / 1000) + '</b><p>回來的時候會帶一樣收藏品</p>'; hero.style.visibility = 'hidden'; }
    else { aw.hidden = true; hero.style.visibility = ''; }
    $$('[data-por]').forEach(function (cv) { var x = D.pets.filter(function (y) { return y.id === cv.getAttribute('data-por'); })[0]; if (x) { var c = prep(cv); fit(c, 256, 380, 260, 230, 'mid'); A.draw(c.g, S.spec(x), 'A001', 1.1, { noFx: true, noShadow: true, noScene: true, inPlace: true, wear: x.wear }); } });
  }
  function clock(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }

  // 舞台上的精靈（自己找事做；照顧動作會暫時接手）
  var raf = 0, heroT0 = performance.now(), sayT = 0;
  function startHero() { stopHero(); var cv = $('#hero'); if (!cv) return; cv.addEventListener('click', heroTap); raf = requestAnimationFrame(heroLoop); }
  function stopHero() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function heroAnim(p, now) {
    if (st.over && now < st.over.until) return st.over;
    if (st.over && st.over.then) { var n = st.over.then; st.over = null; n(); if (st.over) return st.over; }
    st.over = null;
    if (!st.auto || now > st.autoUntil) {
      var r = Math.random();
      st.auto = { id: reduced() ? an('自然呼吸') : p.st.full < 35 && r < 0.3 ? an('餓肚子') : p.st.energy < 30 && r < 0.3 ? an('打哈欠') : A.pick(p.sp, p.pers, st.auto && st.auto.id), t0: now };
      st.autoUntil = now + 6000 + Math.random() * 5000;
      if (Math.random() < 0.25) st.face = -st.face;
    }
    return st.auto;
  }
  var lastSettle = 0;
  function heroLoop() {
    raf = 0;
    var cv = $('#hero'); if (!cv || st.tab !== 'home') return;
    var p = pet(); if (!p) return;
    var now = performance.now();
    if (p.away) { var tt = $('#awayT'); if (tt) tt.textContent = clock((p.away - Date.now()) / 1000); if (Date.now() - lastSettle > 1000) { lastSettle = Date.now(); if (Date.now() >= p.away) backHome(); } raf = requestAnimationFrame(heroLoop); return; }
    var a = heroAnim(p, now), c = prep(cv);
    var s = Math.min(c.w / 470, c.h / 400);
    floor(c, c.w / 2, c.h - 30 * s, 170 * s, rgba(RIG.resolve(S.spec(p)).P.glow, p.sp === 'noir' ? 0.45 : 0.85));
    c.g.setTransform(c.d * s, 0, 0, c.d * s, c.d * (c.w / 2 - 256 * s), c.d * (c.h - 478 * s));
    A.draw(c.g, S.spec(p), a.id, reduced() ? 0.6 : (now - (a.t0 || heroT0)) / 1000, { q: a.q, wear: a.wear != null ? a.wear : p.wear, face: st.face, inPlace: true });
    raf = requestAnimationFrame(heroLoop);
  }
  function play(name, ms, text, extra) { st.over = Object.assign({ id: an(name), until: performance.now() + ms, t0: performance.now() }, extra || {}); if (text) sayHero(text, Math.min(4200, ms + 800)); }
  function sayHero(t, ms) { var b = $('#say'); if (!b) return; b.textContent = t; b.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(function () { b.classList.remove('on'); }, ms || 2600); }
  function heroTap() {
    var p = pet(); if (!p || p.away) return;
    var r = S.earn('pat', p.id); S.care('pat', p.id);
    var got = r[0] ? r[0].got : 0;
    play(p.pers === 'tsun' ? '鼓臉' : '摸頭回應', 1700, got ? ['嘿嘿', '好舒服～', '再摸一下', '最喜歡你了', '呼嚕嚕'][Math.floor(Math.random() * 5)] + '　+' + got : '今天摸好多次了，陪伴值明天再拿');
  }
  function backHome() {
    var r = S.settle(), mine = r.filter(function (x) { return x.id === st.pid; })[0];
    D = S.load(); updateHome();
    if (mine) { play('發現寶物', 4200); openSheet('found', mine); }
  }

  // ---------------------------------------------------------------- 面板
  function openSheet(kind, arg) {
    var p = pet(); if (!p && kind !== 'form' && kind !== 'item') return;
    st.sheet = kind;
    var box = $('#sheet');
    var body = SHEETS[kind](p, arg);
    box.innerHTML = '<div class="scrim" data-a="closeSheet"></div><section class="panel" role="dialog" aria-modal="true" aria-labelledby="shT"><span class="grab" aria-hidden="true"></span><div class="ph"><h3 id="shT">' + body.t + '</h3><button type="button" class="ib" data-a="closeSheet" aria-label="關閉">' + ico('close') + '</button></div><div class="pb">' + body.h + '</div></section>';
    box.hidden = false;
    if (body.after) body.after(box);
    var f = box.querySelector('.pb button, .pb input'); if (f) f.focus({ preventScroll: true });
  }
  function closeSheet() { var box = $('#sheet'); if (st.sheetStop) { st.sheetStop(); st.sheetStop = null; } box.hidden = true; box.innerHTML = ''; st.sheet = null; }
  function loop(fn) { var on = true, id = 0; function f(t) { if (!on) return; fn(t); id = requestAnimationFrame(f); } id = requestAnimationFrame(f); return function () { on = false; cancelAnimationFrame(id); }; }

  var SHEETS = {
    feed: function (p) {
      var cook = S.left(p, 'cook'), feed = S.left(p, 'feed');
      return { t: '餵食', h: '<div class="seg" role="group" aria-label="方式" data-wk-capsule="pet-feed"><button type="button" data-a="feedMode" data-v="feed" aria-pressed="true">直接餵 +10</button><button type="button" data-a="feedMode" data-v="cook" aria-pressed="false">做料理 +20</button></div>' +
        '<p class="hint" style="margin:6px 2px 12px">今天的陪伴值還能拿：直接餵 ' + feed + ' 次、做料理 ' + cook + ' 次。做料理會先戴上廚師帽做菜，再一起吃。</p>' +
        '<div class="grid g4" id="foods">' + S.FOODS.map(function (f) { return '<button type="button" class="tile" data-a="food" data-v="' + f[0] + '"><canvas data-food="' + f[0] + '" aria-hidden="true"></canvas>' + f[1] + '</button>'; }).join('') + '</div>' +
        '<p class="hint">吃東西會補飽食度、加一點心情。陪伴值每天有上限，超過還是可以餵，只是不加陪伴值。</p>',
        after: function (box) { $$('[data-food]', box).forEach(function (cv) { var c = prep(cv); fit(c, 0, 50, 180, 180, 'mid'); PR.held(c.g, 'food', { W: 170, H: 0, t: 0, P: {}, k: cv.getAttribute('data-food'), q: 0, z: 1.3 }); }); st.feedMode = 'feed'; } };
    },
    play: function (p) {
      var g = S.left(p, 'game');
      return { t: '玩耍', h: '<div class="opt"><span class="t"><b>接星星</b><small>20 秒內點掉落下來的星星（愛心加更多分），5 分以上 +25 陪伴值，今天還有 ' + g + ' 次</small></span><button type="button" class="btn acc" data-a="game">開始</button></div>' +
        '<div class="opt"><span class="t"><b>出門探險 3 分鐘</b><small>不在桌面上，回來帶一樣收藏品；新的收藏品 +30（今天還有 ' + S.left(p, 'find') + ' 次）。需要活力 25 以上</small></span><button type="button" class="btn" data-a="explore"' + (p.st.energy < 25 ? ' disabled' : '') + '>出發</button></div>' +
        '<div class="opt"><span class="t"><b>丟球</b><small>一起玩一下，心情 +20、活力 −10</small></span><button type="button" class="btn" data-a="ball">丟</button></div>' +
        '<div class="opt"><span class="t"><b>一起看星星</b><small>放鬆一下，心情 +20</small></span><button type="button" class="btn" data-a="stars">好</button></div>' };
    },
    wear: function (p) {
      return { t: '換裝', h: '<div class="grid g3">' + S.WEAR.map(function (w) { return '<button type="button" class="tile" data-a="wear" data-v="' + w[0] + '" aria-pressed="' + ((p.wear || '') === w[0]) + '"><canvas data-wear="' + w[0] + '" aria-hidden="true"></canvas>' + w[1] + '</button>'; }).join('') + '</div><p class="hint">戴著的配件也會出現在桌面上。做特定動作時（睡覺、施工…）會暫時換成那個動作的帽子。</p>',
        after: function (box) { $$('[data-wear]', box).forEach(function (cv) { portrait(cv, S.spec(p), 'A001', 1.1, { wear: cv.getAttribute('data-wear') }); }); } };
    },
    house: function () {
      return { t: '小屋', h: '<p class="lead" style="margin-top:0">十二間等距小屋和自由擺放家具還在製作中，下面是之後會開放的房間。現在還不能進去，也不能擺家具。</p><div class="grid g3">' + ROOMS.map(function (r) { return '<div class="tile dim" style="padding:14px 6px"><b style="font:400 15px/1.3 var(--f-d)">' + r + '</b><span class="wip" style="margin-top:4px">製作中</span></div>'; }).join('') + '</div>' };
    },
    color: function (p) { return colorSheet(p); },
    evo: function (p) { return evoSheet(p); },
    form: function (p, f) { return formSheet(p, f); },
    item: function (p, it) { return itemSheet(it); },
    found: function (p, r) {
      return { t: '探險回來了', h: '<div class="preview" style="height:180px;background:var(--paper2)"><canvas id="foundCv" aria-hidden="true"></canvas></div><p style="font:400 20px/1.3 var(--f-d);margin:0 0 4px">「' + esc(r.item[1]) + '」' + (r.isNew ? '<span class="wip" style="margin-left:6px;background:var(--pa);color:#fff">新收藏</span>' : '') + '</p><p class="hint" style="margin-top:0">' + esc(r.item[2]) + '</p><p class="hint">' + (r.isNew ? (r.got ? '陪伴值 +' + r.got : '今天「發現新收藏品」的陪伴值已經拿滿了') : '這個已經有了，探索值還是有增加') + '</p><div class="row" style="margin-top:12px"><button type="button" class="btn pri" data-a="closeSheet">收下</button></div>',
        after: function () { var c = prep($('#foundCv')); fit(c, 0, 40, 200, 200, 'mid'); PR.held(c.g, r.item[0], { W: 170, H: 0, t: 1, P: RIG.resolve(S.spec(pet())).P, z: 1.2 }); } };
    },
    cert: function (p, x) {
      return { t: '出生證明', h: '<canvas class="cert" id="certCv" width="720" height="1000" aria-label="' + esc(x.name) + ' 的出生證明"></canvas><div class="row" style="margin-top:14px"><button type="button" class="btn pri" data-a="saveCert" data-v="' + x.id + '">存成圖片</button></div>',
        after: function () { certDraw($('#certCv'), x); } };
    }
  };

  // ---------------------------------------------------------------- 換色（外觀編輯）：玩家的修改存成覆寫，不動官方預設
  var PARTS = [['body', '身體'], ['body2', '肚子與漸層'], ['ear', '耳朵'], ['earIn', '耳朵內側'], ['iris', '眼睛'], ['tail', '尾巴'], ['accent', '翅膀、龍角與配飾'], ['paw', '爪子'], ['blush', '腮紅'], ['glow', '光暈與粒子'], ['line', '描邊']];
  var SW = ['#FFF4F7', '#FFD9E6', '#FFB0C9', '#FF8FB8', '#E8456F', '#C2416B', '#FFE38A', '#FFB86B', '#F0A04B', '#C9EDB0', '#7FD9A8', '#B9F0E8', '#9FD8FF', '#5CC8FF', '#7C86E8', '#B49CFF', '#8C5BB5', '#3D3566', '#2B2545', '#EEF0F6', '#FFFFFF', '#2A2A2A'];
  function colorSheet(p) {
    var dr = { pal: Object.assign({}, p.pal || {}), mat: p.mat || '', gloss: p.gloss == null ? 0.55 : p.gloss, plate: p.plate || 'soft' }, seg = 'parts';
    st.draft = dr;
    var base = function () { var f = RIG.FORM_BY[p.form]; return Object.assign({}, RIG.SPECIES[p.sp].pal, f.pal || {}); };
    var spec = function (over) { return Object.assign({ sp: p.sp, form: p.form, pal: dr.pal, mat: dr.mat || null, gloss: dr.gloss }, over || {}); };
    function partsHTML() {
      var b = base();
      return '<div class="parts">' + PARTS.map(function (pt) {
        var cur = dr.pal[pt[0]] || b[pt[0]], list = [b[pt[0]]].concat(SW.filter(function (c) { return c.toLowerCase() !== String(b[pt[0]]).toLowerCase(); }));
        return '<div class="opt"><span class="t"><b>' + pt[1] + '</b>' + (dr.pal[pt[0]] ? '<small>已自訂・<button type="button" data-a="pal" data-k="' + pt[0] + '" data-v="" style="border:0;background:none;padding:0;color:var(--pa);font-weight:700">還原</button></small>' : '<small>預設</small>') + '</span>' +
          '<div class="sws" style="overflow-x:auto;max-width:58%;padding:4px 2px">' + list.slice(0, 9).map(function (c) { return '<button type="button" class="sw-c" data-a="pal" data-k="' + pt[0] + '" data-v="' + c + '" style="background:' + c + '" aria-label="' + pt[1] + ' ' + c + '" aria-pressed="' + (String(cur).toLowerCase() === c.toLowerCase()) + '"></button>'; }).join('') +
          '<label class="sw-in" aria-label="' + pt[1] + '自選顏色"><input type="color" data-k="' + pt[0] + '" value="' + toHex(cur) + '"></label></div></div>';
      }).join('') + '</div>';
    }
    function matsHTML() {
      return '<div class="opt" style="border:0"><span class="t"><b>光澤</b><small>越高越亮、反光越明顯</small></span></div><div class="rng" style="margin-bottom:12px"><input type="range" min="0" max="100" value="' + Math.round(dr.gloss * 100) + '" data-k="gloss" aria-label="光澤"><output>' + Math.round(dr.gloss * 100) + '%</output></div>' +
        '<div class="grid g4">' + RIG.MATS.map(function (m) { var on = (dr.mat || RIG.resolve({ sp: p.sp, form: p.form }).mat) === m[0]; return '<button type="button" class="tile" data-a="mat" data-v="' + m[0] + '" aria-pressed="' + on + '"><canvas data-mat="' + m[0] + '" aria-hidden="true"></canvas>' + m[1] + '</button>'; }).join('') + '</div>' +
        '<div class="row" style="margin-top:10px"><button type="button" class="btn" data-a="mat" data-v="">用形態原本的材質</button></div>';
    }
    function plateHTML() {
      return '<div class="grid g2">' + S.PLATES.map(function (x) { return '<button type="button" class="tile" style="padding:18px 6px" data-a="plate" data-v="' + x[0] + '" aria-pressed="' + (dr.plate === x[0]) + '"><span class="wpt-demo ' + x[0] + '" style="' + plateCSS(x[0]) + '">' + esc(p.nick || p.name) + ' <i style="font-style:normal;opacity:.7;font-size:10px">Lv.' + S.lv(p) + '</i></span>' + x[1] + '</button>'; }).join('') + '</div><p class="hint">名牌顯示在桌面精靈的腳下。要不要顯示名牌、粒子大小，在「桌寵」分頁設定。衣服和配件在「換裝」。</p>';
    }
    function body() { return seg === 'parts' ? partsHTML() : seg === 'mats' ? matsHTML() : plateHTML(); }
    var h = '<div class="preview" id="cpv" style="background:' + stageBG(p.sp) + '"><canvas aria-hidden="true"></canvas></div>' +
      '<div class="seg" role="group" aria-label="編輯項目" data-wk-capsule="pet-cs" style="margin-bottom:8px"><button type="button" data-cs="parts" aria-pressed="true">部位顏色</button><button type="button" data-cs="mats" aria-pressed="false">材質（20 種）</button><button type="button" data-cs="plate" aria-pressed="false">名牌</button></div>' +
      '<div id="cbody">' + body() + '</div><div class="row" style="margin-top:14px;position:sticky;bottom:0;background:var(--paper);padding:8px 0"><button type="button" class="btn" data-a="colorReset">全部恢復預設</button><button type="button" class="btn pri" data-a="colorSave">完成</button></div>';
    return { t: '換色與外觀', h: h, after: function (box) {
      var cv = $('#cpv canvas', box), t0 = performance.now();
      st.sheetStop = loop(function () { var c = prep(cv); var s = Math.min(c.w / 380, c.h / 330); c.g.setTransform(c.d * s, 0, 0, c.d * s, c.d * (c.w / 2 - 256 * s), c.d * (c.h - 470 * s)); A.draw(c.g, spec(), 'A018', (performance.now() - t0) / 1000, { inPlace: true, wear: p.wear }); });
      var redraw = function () { $('#cbody', box).innerHTML = body(); paintMats(); };
      var paintMats = function () { $$('[data-mat]', box).forEach(function (cv2) { portrait(cv2, spec({ mat: cv2.getAttribute('data-mat') }), 'A001', 1.1); }); };
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-cs],[data-a="pal"],[data-a="mat"],[data-a="plate"]'); if (!b) return;
        if (b.hasAttribute('data-cs')) { seg = b.getAttribute('data-cs'); $$('[data-cs]', box).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); redraw(); return; }
        var a = b.getAttribute('data-a'), v = b.getAttribute('data-v');
        if (a === 'pal') { var k = b.getAttribute('data-k'); if (v) dr.pal[k] = v; else delete dr.pal[k]; redraw(); }
        else if (a === 'mat') { dr.mat = v; $$('[data-a="mat"][data-v]', box).forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v && !!v); }); }
        else if (a === 'plate') { dr.plate = v; $$('[data-a="plate"]', box).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }
      });
      box.addEventListener('input', function (e) {
        var t = e.target;
        if (t.type === 'color') { dr.pal[t.getAttribute('data-k')] = t.value; }
        else if (t.getAttribute('data-k') === 'gloss') { dr.gloss = t.value / 100; t.nextElementSibling.textContent = t.value + '%'; }
      });
      box.addEventListener('change', function (e) { if (e.target.type === 'color') redraw(); else if (e.target.getAttribute('data-k') === 'gloss' && seg === 'mats') paintMats(); });
    } };
  }
  function toHex(c) { c = String(c || '#000000'); if (/^#[0-9a-f]{3}$/i.test(c)) c = '#' + c.slice(1).replace(/./g, '$&$&'); return /^#[0-9a-f]{6}$/i.test(c) ? c : '#000000'; }
  function plateCSS(k) { return { soft: 'display:inline-block;padding:3px 10px;border-radius:999px;font:400 12px/1.4 var(--f-d);color:#4A3550;background:#FFFAF6;box-shadow:0 2px 8px rgba(60,30,70,.14)', night: 'display:inline-block;padding:3px 10px;border-radius:999px;font:400 12px/1.4 var(--f-d);color:#EDE6FF;background:#1A142C', glass: 'display:inline-block;padding:3px 10px;border-radius:999px;font:400 12px/1.4 var(--f-d);color:#2D2540;background:rgba(255,255,255,.5);box-shadow:inset 0 0 0 1px rgba(150,120,170,.3)', tint: 'display:inline-block;padding:3px 10px;border-radius:999px;font:400 12px/1.4 var(--f-d);color:#fff;background:var(--pa)' }[k]; }
  function stageBG(sp) { return sp === 'noir' ? 'linear-gradient(180deg,#17132E,#3E3470)' : sp === 'lumi' ? 'linear-gradient(180deg,#D5F6F3,#E6E1FF)' : 'linear-gradient(180deg,#FFDDEB,#FFF6F1)'; }

  // ---------------------------------------------------------------- 進化
  function evoSheet(p) {
    var stg = S.stageOf(p), at = S.nextAt(p), can = S.canEvolve(p), opts = S.options(p, D), sel = '';
    var h = '';
    if (at == null) h += '<p class="lead" style="margin-top:0">' + esc(p.name) + ' 已經是永恆期了。下面可以切換已經解鎖的形態。</p>';
    else if (p.away) h += '<p class="lead" style="margin-top:0">' + esc(p.name) + ' 出門探險中，回來再進化。</p>';
    else if (!can) h += '<p class="lead" style="margin-top:0">陪伴值 ' + n0(p.comp) + ' / ' + n0(at) + '，再 ' + n0(at - p.comp) + ' 就能進化到「' + S.STAGES[stg + 1].n + '」。' + (opts.length > 1 ? '下面是之後可以選的方向，照顧方式會決定能選哪些。' : '') + '</p>';
    else h += '<p class="lead" style="margin-top:0">陪伴值夠了！' + (opts.length > 1 ? '選一個方向（達成條件的才能選）。之前的形態都會保留，之後隨時可以換回來。' : '準備好就開始。') + '</p>';
    if (at != null) h += opts.map(function (o) {
      var dis = !can || !o.ok || p.away;
      return '<button type="button" class="evo" data-a="evoPick" data-v="' + o.f.id + '" aria-pressed="false"' + (dis ? ' aria-disabled="true"' : '') + '><canvas data-evo="' + o.f.id + '" aria-hidden="true"></canvas><span><b>' + esc(o.f.n) + '</b>' + (o.fallback ? '<span class="wip" style="margin-left:6px">最接近的路線</span>' : '') + '<p>' + esc(o.f.d) + (o.f.hint ? '・' + esc(o.f.hint) : '') + '</p>' +
        (o.need.length ? '<span class="need">' + o.need.map(function (nd) { return '<div><span>' + esc(nd.n) + '</span><i style="--v:' + clamp(nd.have / nd.want * 100, 0, 100) + '%"></i><span>' + Math.min(nd.have, nd.want) + '/' + nd.want + '</span></div>'; }).join('') + '</span>' : '') + '</span></button>';
    }).join('');
    if (can && !p.away) h += '<div class="row" style="position:sticky;bottom:0;background:var(--paper);padding:10px 0"><button type="button" class="btn pri" id="evoGo" data-a="evoGo" disabled>選一個形態</button></div>';
    h += '<h4 style="font:400 15px/1.3 var(--f-d);margin:18px 0 8px">已經解鎖的形態<small style="font:500 12px var(--f-b);color:var(--ink2);margin-left:6px">點一下換成這個樣子</small></h4><div class="grid g4">' + p.forms.map(function (fid) { var f = RIG.FORM_BY[fid]; return '<button type="button" class="tile" data-a="formUse" data-v="' + fid + '" aria-pressed="' + (p.form === fid) + '"><canvas data-fu="' + fid + '" aria-hidden="true"></canvas>' + esc(f.n) + '<small>' + S.STAGES[f.stage].n + '</small></button>'; }).join('') + '</div>';
    return { t: '進化', h: h, after: function (box) {
      $$('[data-evo]', box).forEach(function (cv) { portrait(cv, Object.assign(S.spec(p), { form: cv.getAttribute('data-evo') }), 'A001', 1.1, { noFx: false }); });
      $$('[data-fu]', box).forEach(function (cv) { portrait(cv, Object.assign(S.spec(p), { form: cv.getAttribute('data-fu') }), 'A001', 1.1); });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a="evoPick"]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
        sel = b.getAttribute('data-v'); $$('[data-a="evoPick"]', box).forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        var go = $('#evoGo', box); if (go) { go.disabled = false; go.textContent = '進化成「' + RIG.FORM_BY[sel].n + '」'; go.setAttribute('data-v', sel); }
      });
      if (can && opts.length === 1 && opts[0].ok) { var only = $('[data-a="evoPick"]', box); if (only) only.click(); }
    } };
  }
  function formSheet(p, fid) {
    var f = RIG.FORM_BY[fid], owners = D.pets.filter(function (x) { return x.forms.indexOf(fid) >= 0; }), seen = owners.length > 0, mineHas = p && p.forms.indexOf(fid) >= 0;
    var need = f.need ? Object.keys(f.need).map(function (k) { return k === 'comp' ? '陪伴值 50,000' : (S.GROW[k] || k); }).join('、') : '';
    return { t: seen ? f.n : '？？？', h: '<div class="preview" style="background:' + stageBG(f.sp) + '"><canvas id="fcv" aria-hidden="true"></canvas></div>' +
      '<p style="margin:0 0 6px;font:400 15px/1.4 var(--f-d)">' + SPN[f.sp].n + '・' + S.STAGES[f.stage].n + '</p>' +
      '<p class="hint" style="margin-top:0">' + (seen ? esc(f.d) : '還沒有遇過這個形態。') + '</p>' +
      (f.stage >= 4 ? '<p class="hint">' + (f.hint ? '進化提示：' + esc(f.hint) : '') + (need ? '（看重：' + need + '）' : '') + '</p>' : '<p class="hint">每隻' + SPN[f.sp].n + '都會經過的形態。</p>') +
      (seen ? '<p class="hint">擁有的精靈：' + owners.map(function (o) { return esc(o.name); }).join('、') + '</p>' : '') +
      (mineHas && p.form !== fid ? '<div class="row" style="margin-top:12px"><button type="button" class="btn pri" data-a="formUse" data-v="' + fid + '">讓 ' + esc(p.name) + ' 換成這個形態</button></div>' : ''),
      after: function () { var cv = $('#fcv'), sp = { sp: f.sp, form: fid }; if (seen) { var t0 = performance.now(); st.sheetStop = loop(function () { var c = prep(cv), s = Math.min(c.w / 380, c.h / 330); c.g.setTransform(c.d * s, 0, 0, c.d * s, c.d * (c.w / 2 - 256 * s), c.d * (c.h - 470 * s)); A.draw(c.g, sp, 'A018', (performance.now() - t0) / 1000, { inPlace: true }); }); } else silhouette(cv, sp); } };
  }
  function itemSheet(it) {
    var got = D.items.filter(function (x) { return x.id === it[0]; })[0], who = got && D.pets.filter(function (x) { return x.id === got.by; })[0];
    return { t: got ? it[1] : '？？？', h: '<div class="preview" style="height:180px;background:var(--paper2)"><canvas id="icv" aria-hidden="true"></canvas></div><p class="hint" style="margin-top:0">' + (got ? esc(it[2]) : '還沒有找到。讓精靈出門探險，說不定會帶回來。') + '</p>' + (got ? '<p class="hint">' + new Date(got.t).toLocaleDateString('zh-TW') + (who ? '・' + esc(who.name) + ' 找到的' : '') + '</p>' : ''),
      after: function () { var cv = $('#icv'), c = prep(cv); fit(c, 0, 40, 200, 200, 'mid'); PR.held(c.g, it[0], { W: 170, H: 0, t: 1, P: pet() ? RIG.resolve(S.spec(pet())).P : {}, z: 1.2 }); if (!got) { c.g.setTransform(1, 0, 0, 1, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = 'rgba(70,50,90,.25)'; c.g.fillRect(0, 0, cv.width, cv.height); c.g.globalCompositeOperation = 'source-over'; } } };
  }

  // ---------------------------------------------------------------- 進化動畫（15 秒）：粒子聚集→漂浮→發光剪影→形態交替→爆發→揭曉與收藏卡
  function cinematic(p, from, to) {
    var full = $('#full'); full.className = 'dark'; full.hidden = false;
    var f1 = RIG.FORM_BY[from], f2 = RIG.FORM_BY[to];
    full.innerHTML = '<div class="fh"><h2>進化</h2><button type="button" class="btn" data-a="cineSkip" style="min-height:36px">略過</button></div><div class="cine"><canvas id="cine" aria-label="' + esc(p.name) + ' 從「' + esc(f1.n) + '」進化成「' + esc(f2.n) + '」"></canvas><div class="cap" id="cineCap"></div></div>' +
      '<div class="ff" id="cineEnd" hidden><button type="button" class="btn" data-a="cineReplay">重播</button><button type="button" class="btn" data-a="cineSave">存成圖片</button><button type="button" class="btn pri" data-a="cineDone">完成</button></div>';
    var cv = $('#cine'), cap = $('#cineCap'), off = document.createElement('canvas'), t0 = performance.now(), dur = 15000, done = false;
    var s1 = S.spec(p, from), s2 = S.spec(p, to), P2 = RIG.resolve(s2).P, P1 = RIG.resolve(s1).P;
    var parts = []; for (var i = 0; i < 90; i++) parts.push({ a: Math.random() * Math.PI * 2, r: 300 + Math.random() * 400, s: 2 + Math.random() * 5, k: Math.random() });
    function sil(c, spec, t, col, scale, y) {
      off.width = c.g.canvas.width; off.height = c.g.canvas.height; var o = off.getContext('2d'), s = Math.min(c.w / 420, c.h / 520) * scale;
      o.setTransform(c.d * s, 0, 0, c.d * s, c.d * (c.w / 2 - 256 * s), c.d * (c.h * 0.62 - 330 * s + y));
      A.draw(o, spec, 'A001', t, { noFx: true, noShadow: true, inPlace: true });
      if (col) { o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-in'; o.fillStyle = col; o.fillRect(0, 0, off.width, off.height); o.globalCompositeOperation = 'source-over'; }
      c.g.save(); c.g.setTransform(1, 0, 0, 1, 0, 0); if (col) { c.g.shadowColor = col; c.g.shadowBlur = 40 * c.d; } c.g.drawImage(off, 0, 0); c.g.restore();
    }
    function frame() {
      if (done) return;
      var c = prep(cv), g = c.g, ms = performance.now() - t0, t = ms / 1000, k = ms / dur, cx = c.w / 2, cy = c.h * 0.5;
      g.setTransform(c.d, 0, 0, c.d, 0, 0);
      var bg = g.createRadialGradient(cx, cy, 10, cx, cy, Math.max(c.w, c.h) * 0.8); bg.addColorStop(0, rgba(P2.glow, 0.25 + 0.35 * clamp((k - 0.25) * 2, 0, 1))); bg.addColorStop(1, '#120E22'); g.fillStyle = bg; g.fillRect(0, 0, c.w, c.h);
      // 粒子：0~4 秒往中心聚，10~12 秒往外爆開
      parts.forEach(function (q2, i) {
        var r = t < 4 ? q2.r * (1 - t / 4) + 40 : t < 10 ? 40 + Math.sin(t * 3 + i) * 12 : 40 + (t - 10) * (220 + q2.k * 300), a = q2.a + t * (0.6 + q2.k);
        if (t > 12.5) return;
        g.globalAlpha = t > 10 ? clamp(1 - (t - 10) / 2.5, 0, 1) : clamp(t / 1.2, 0, 1);
        g.fillStyle = i % 3 ? rgba(P2.glow, 1) : '#FFFFFF'; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, q2.s * (t > 10 ? 1.4 : 1), 0, Math.PI * 2); g.fill();
      });
      g.globalAlpha = 1;
      var lift = -60 * clamp((t - 2) / 2, 0, 1) * (t > 12 ? clamp(1 - (t - 12) / 1.5, 0, 1) : 1);
      if (t < 4) sil(c, s1, t, null, 1, lift);
      else if (t < 7) { sil(c, s1, t, null, 1, lift); g.globalAlpha = clamp((t - 4) / 1.5, 0, 1); sil(c, s1, t, '#FFFFFF', 1 + Math.sin(t * 6) * 0.02, lift); g.globalAlpha = 1; }
      else if (t < 10.5) { var fq = 1.2 + (t - 7) * 2.2, which = Math.sin((t - 7) * fq * Math.PI) > 0; sil(c, which ? s2 : s1, t, '#FFFFFF', 1 + (which ? 0.06 : 0) + Math.sin(t * 9) * 0.02, lift); }
      else if (t < 12) { sil(c, s2, t, '#FFFFFF', 1.06 - (t - 10.5) * 0.04, lift); var fl = clamp(1 - Math.abs(t - 10.6) * 3, 0, 1); if (fl > 0) { g.fillStyle = 'rgba(255,255,255,' + fl + ')'; g.fillRect(0, 0, c.w, c.h); } }
      else { sil(c, s2, t, null, 1, lift); var wa = clamp(1 - (t - 12) / 1.2, 0, 1); if (wa > 0) { g.globalAlpha = wa; sil(c, s2, t, '#FFFFFF', 1, lift); g.globalAlpha = 1; } }
      if (t > 12 && !cap.classList.contains('on')) { cap.innerHTML = '進化成「' + esc(f2.n) + '」<small>' + SPN[p.sp].n + '・' + S.STAGES[f2.stage].n + '　已收進圖鑑</small>'; cap.classList.add('on'); }
      if (ms >= dur) { end(); return; }
      requestAnimationFrame(frame);
    }
    function end() { done = true; $('#cineEnd').hidden = false; var sk = $('[data-a="cineSkip"]'); if (sk) sk.hidden = true; cardDraw(); cap.classList.remove('on'); }
    function cardDraw() {
      var c = prep(cv), g = c.g; g.setTransform(c.d, 0, 0, c.d, 0, 0);
      var bg = g.createRadialGradient(c.w / 2, c.h * 0.4, 10, c.w / 2, c.h * 0.4, c.h); bg.addColorStop(0, rgba(P2.glow, 0.5)); bg.addColorStop(1, '#120E22'); g.fillStyle = bg; g.fillRect(0, 0, c.w, c.h);
      var cw = Math.min(c.w - 48, 320), ch = cw * 1.36, x = (c.w - cw) / 2, y = Math.max(10, (c.h - ch) / 2);
      card(g, x, y, cw, ch, p, s2, f2);
    }
    st.cine = { replay: function () { done = false; t0 = performance.now(); $('#cineEnd').hidden = true; var sk = $('[data-a="cineSkip"]'); if (sk) sk.hidden = false; requestAnimationFrame(frame); }, skip: function () { end(); }, save: function () { var c2 = document.createElement('canvas'); c2.width = 640; c2.height = 870; var g2 = c2.getContext('2d'); g2.fillStyle = '#120E22'; g2.fillRect(0, 0, 640, 870); card(g2, 20, 20, 600, 830, p, s2, f2); saveCanvas(c2, p.name + '-' + f2.n + '.png'); } };
    if (reduced()) { t0 = performance.now() - 12000; }
    requestAnimationFrame(frame);
  }
  // 收藏卡（進化完成、圖鑑都用）
  function card(g, x, y, w, h, p, spec, f) {
    var R = RIG.resolve(spec), P = R.P;
    g.save();
    rr(g, x, y, w, h, w * 0.06); var gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.5, RIG.util.mix(P.glow, '#FFFFFF', 0.55)); gr.addColorStop(1, RIG.util.mix(P.accent, '#FFFFFF', 0.4)); g.fillStyle = gr; g.fill();
    g.lineWidth = w * 0.012; g.strokeStyle = rgba(P.accent, 0.8); g.stroke();
    rr(g, x + w * 0.05, y + w * 0.05, w * 0.9, w * 0.9, w * 0.05); g.fillStyle = f.sp === 'noir' ? '#221B44' : rgba(P.body2 || P.body, 0.55); g.fill();
    g.save(); g.beginPath(); rr(g, x + w * 0.05, y + w * 0.05, w * 0.9, w * 0.9, w * 0.05); g.clip();
    var s = w * 0.9 / 420; g.translate(x + w * 0.5 - 256 * s, y + w * 0.05 + w * 0.9 - 470 * s); g.scale(s, s); A.draw(g, spec, 'A018', 1.4, { inPlace: true }); g.restore();
    g.fillStyle = '#33263F'; g.textAlign = 'left';
    g.font = '400 ' + Math.round(w * 0.085) + 'px Huninn, "PingFang TC", sans-serif'; g.fillText(f.n, x + w * 0.07, y + w * 1.08);
    g.font = '500 ' + Math.round(w * 0.042) + 'px "PingFang TC", "Noto Sans TC", sans-serif'; g.fillStyle = '#6F5B78';
    g.fillText(SPN[f.sp].n + '・' + S.STAGES[f.stage].n + '・' + (p ? p.name : ''), x + w * 0.07, y + w * 1.15);
    wrap(g, f.d, x + w * 0.07, y + w * 1.23, w * 0.86, w * 0.055);
    g.font = '400 ' + Math.round(w * 0.036) + 'px Huninn, sans-serif'; g.fillStyle = rgba(P.accent, 0.95); g.textAlign = 'right'; g.fillText('WARMTH PET CLUB・' + f.id.toUpperCase(), x + w * 0.93, y + h - w * 0.05);
    g.restore();
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function wrap(g, text, x, y, mw, lh) { var line = ''; String(text).split('').forEach(function (ch) { if (g.measureText(line + ch).width > mw) { g.fillText(line, x, y); line = ch; y += lh; } else line += ch; }); if (line) g.fillText(line, x, y); }
  function saveCanvas(c, name) {
    try { c.toBlob(function (b) { if (!b) return; var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); toast('已經存成圖片'); }, 'image/png'); } catch (e) { toast('這個瀏覽器存不了圖片'); }
  }

  // ---------------------------------------------------------------- 出生證明
  function certDraw(cv, p) {
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, R = RIG.resolve(S.spec(p)), P = R.P, egg = p.egg || {};
    var go = function () {
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#FFFBF6'; g.fillRect(0, 0, W, H);
      g.strokeStyle = rgba(P.accent, 0.85); g.lineWidth = 6; rr(g, 22, 22, W - 44, H - 44, 34); g.stroke();
      g.lineWidth = 2; g.setLineDash([6, 8]); rr(g, 38, 38, W - 76, H - 76, 26); g.stroke(); g.setLineDash([]);
      g.textAlign = 'center'; g.fillStyle = '#33263F';
      g.font = '400 52px Huninn, "PingFang TC", sans-serif'; g.fillText('精靈出生證明', W / 2, 120);
      g.font = '400 20px Huninn, sans-serif'; g.fillStyle = rgba(P.accent, 1); g.fillText('WARMTH PET CLUB・精靈領養中心', W / 2, 156);
      g.save(); g.beginPath(); g.arc(W / 2, 330, 140, 0, Math.PI * 2); g.fillStyle = p.sp === 'noir' ? '#221B44' : rgba(P.glow, 0.45); g.fill(); g.clip();
      var s = 300 / 420; g.translate(W / 2 - 256 * s, 330 + 140 - 470 * s + 10); g.scale(s, s); A.draw(g, S.spec(p, p.sp + '01'), 'A001', 1.1, { inPlace: true, noFx: true }); g.restore();
      g.lineWidth = 4; g.strokeStyle = rgba(P.accent, 0.6); g.beginPath(); g.arc(W / 2, 330, 140, 0, Math.PI * 2); g.stroke();
      var rows = [['名字', p.name], ['暱稱', p.nick || '—'], ['種族', SPN[p.sp].n + '・' + SPN[p.sp].race], ['生日', String(p.bday || '').replace(/-/g, ' / ')], ['性格', (PERS_N[p.pers] || '') + '型'], ['孵化日', new Date(p.born).toLocaleDateString('zh-TW')], ['蛋', (S.EGGS[p.sp] || {}).n + (egg.pattern ? '・' + ({ dots: '圓點', hearts: '愛心', stripes: '條紋', stars: '星星', zigzag: '鋸齒', crystal: '晶面' }[egg.pattern] || '') : '') + (egg.gloss ? '・' + ((S.GLOSS.filter(function (x) { return x[0] === egg.gloss; })[0] || [0, ''])[1]) : '')], ['證書編號', p.cert || '']];
      g.textAlign = 'left';
      rows.forEach(function (r, i) {
        var y = 540 + i * 48;
        g.font = '600 20px "PingFang TC", "Noto Sans TC", sans-serif'; g.fillStyle = '#8B7894'; g.fillText(r[0], 110, y);
        g.font = '400 27px Huninn, "PingFang TC", sans-serif'; g.fillStyle = '#33263F'; g.fillText(r[1], 240, y);
        g.strokeStyle = 'rgba(110,70,120,.12)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(110, y + 16); g.lineTo(W - 110, y + 16); g.stroke();
        if (r[0] === '蛋' && egg.color) { g.beginPath(); g.ellipse(W - 140, y - 8, 12, 15, 0, 0, Math.PI * 2); g.fillStyle = egg.color; g.fill(); g.strokeStyle = 'rgba(60,40,70,.3)'; g.stroke(); }
      });
      g.save(); g.translate(W - 150, H - 130); g.rotate(-0.2); g.strokeStyle = rgba(P.accent, 0.75); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 58, 0, Math.PI * 2); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 48, 0, Math.PI * 2); g.stroke();
      g.textAlign = 'center'; g.fillStyle = rgba(P.accent, 0.85); g.font = '400 17px Huninn, sans-serif'; g.fillText('WARMTH', 0, -4); g.font = '400 14px Huninn, sans-serif'; g.fillText('精靈領養中心', 0, 18); g.restore();
    };
    go();
    try { document.fonts.load('400 30px Huninn').then(go, function () { /* 字型沒載到就用系統字 */ }); } catch (e) { /* 舊瀏覽器 */ }
  }

  // ---------------------------------------------------------------- 領養流程：選蛋→蛋的樣子→孵化→取名→性格→出生證明
  var ad = null;
  function adopt() {
    if (D.pets.length >= S.MAX) { toast('最多三隻精靈，先在「我的」送走一隻才能再領養'); return; }
    ad = { step: 0, sp: '', egg: null, name: '', nick: '', bday: S.today(), pal: {}, palK: 0, pers: '' };
    var full = $('#full'); full.className = ''; full.hidden = false; adStep();
  }
  var EGG_COPY = { mimi: '住在雲朵和甜點之間的夢境精靈，喜歡睡覺、花和手帳。', noir: '夜裡最有精神的幻影精靈，愛收藏、愛音樂，會一點魔法。', lumi: '身上會折射彩虹的虹晶精靈，好奇、愛冒險，也愛學新東西。' };
  var PAL_PRESETS = {
    mimi: [['原色', {}], ['薄荷', { body: '#F2FFF8', body2: '#CFF3E2', earIn: '#9FE0C0', accent: '#5CC8A0', glow: '#CFF7E6' }], ['奶茶', { body: '#FFF3E6', body2: '#F2D6B8', earIn: '#E8B48A', accent: '#C98A5A', glow: '#FFE6C9' }], ['薰衣草', { body: '#F6F0FF', body2: '#E2D6FF', earIn: '#C2A8FF', accent: '#9C7BFF', glow: '#E6DCFF' }]],
    noir: [['原色', {}], ['雪白', { body: '#F2F2F7', body2: '#DCDCE8', ear: '#F2F2F7', earIn: '#C9C2E8', eye: '#2B2F44', iris: '#6E7FD6', paw: '#E4E4EE', tail: '#F2F2F7', line: '#8D94AE' }], ['焦糖', { body: '#6B4A3A', body2: '#8A6250', ear: '#6B4A3A', earIn: '#E8A07A', paw: '#9A7260', tail: '#6B4A3A', iris: '#FFD36A' }], ['深海', { body: '#1E2B4A', body2: '#2E4170', ear: '#1E2B4A', earIn: '#5CC8FF', iris: '#7FF3FF', accent: '#5CC8FF', glow: '#7FD8FF' }]],
    lumi: [['原色', {}], ['蜜桃', { body: '#FFD9CC', body2: '#FFF2EC', earIn: '#FFB3A0', accent: '#FF8A7A', glow: '#FFE0D6', paw: '#FFC6B6', tail: '#FFCDBE' }], ['紫晶', { body: '#DCCBFF', body2: '#F4EEFF', earIn: '#B49CFF', accent: '#9C7BFF', glow: '#E2D6FF', paw: '#CDB8FF', tail: '#D4C2FF' }], ['檸檬', { body: '#FFF5B8', body2: '#FFFDE8', earIn: '#FFE070', accent: '#F0B428', glow: '#FFF3B0', paw: '#FFE98A', tail: '#FFF0A0' }]]
  };
  function adStep() {
    var full = $('#full'), n = ad.step, titles = ['精靈領養中心', '蛋的樣子', '孵化', '取名字', '性格', '出生證明'];
    stopAd();
    var steps = '<div class="steps" aria-hidden="true">' + titles.map(function (t, i) { return '<i class="' + (i <= n ? 'on' : '') + '"></i>'; }).join('') + '</div>';
    var head = '<div class="fh"><button type="button" class="ib" data-a="' + (n === 0 || n >= 3 ? 'adClose' : 'adBack') + '" aria-label="' + (n === 0 || n >= 3 ? '返回小屋' : '返回上一步') + '">' + ico(n === 0 || n >= 3 ? 'close' : 'back') + '</button><h2>' + titles[n] + '</h2>' + steps + '</div>';
    var b = '', f = '';
    if (n === 0) {
      b = '<p class="lead">選一顆蛋。三種精靈的個性、喜歡的事和進化路線都不一樣。</p><div class="eggs">' + ['mimi', 'noir', 'lumi'].map(function (sp) { var s = SPN[sp]; return '<button type="button" class="egg" data-a="adSp" data-v="' + sp + '" aria-pressed="' + (ad.sp === sp) + '"><canvas data-egg="' + sp + '" aria-hidden="true"></canvas><span><b>' + S.EGGS[sp].n + '</b><p>' + s.n + '・' + s.race + '　' + EGG_COPY[sp] + '</p><span class="tr">' + s.trait.map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</span></span></button>'; }).join('') + '</div>';
      f = '<button type="button" class="btn pri" data-a="adNext"' + (ad.sp ? '' : ' disabled') + '>下一步</button>';
    } else if (n === 1) {
      var E = S.EGGS[ad.sp]; ad.egg = ad.egg || { sp: ad.sp, color: E.colors[0], pattern: E.patterns[0], gloss: 'glossy', pcolor: '' };
      b = '<canvas class="bigc" id="eggCv" style="height:280px" aria-label="' + E.n + ' 預覽"></canvas>' +
        '<div class="field"><span>蛋殼顏色</span><div class="sws">' + E.colors.map(function (c) { return '<button type="button" class="sw-c" style="background:' + c + ';width:36px;height:36px" data-a="eggC" data-v="' + c + '" aria-label="顏色 ' + c + '" aria-pressed="' + (ad.egg.color === c) + '"></button>'; }).join('') + '<label class="sw-in" style="width:36px;height:36px" aria-label="自選顏色"><input type="color" id="eggIn" value="' + toHex(ad.egg.color) + '"></label></div></div>' +
        '<div class="field"><span>花紋</span><div class="chipset" data-wk-capsule="pet-eggp">' + E.patterns.map(function (pt) { return '<button type="button" data-a="eggP" data-v="' + pt + '" aria-pressed="' + (ad.egg.pattern === pt) + '">' + { dots: '圓點', hearts: '愛心', stripes: '條紋', stars: '星星', zigzag: '鋸齒', crystal: '晶面' }[pt] + '</button>'; }).join('') + '</div></div>' +
        '<div class="field"><span>光澤</span><div class="chipset" data-wk-capsule="pet-eggg">' + S.GLOSS.map(function (gl) { return '<button type="button" data-a="eggG" data-v="' + gl[0] + '" aria-pressed="' + (ad.egg.gloss === gl[0]) + '">' + gl[1] + '</button>'; }).join('') + '</div></div>';
      f = '<button type="button" class="btn pri" data-a="adNext">去孵化</button>';
    } else if (n === 2) {
      b = '<p class="lead" style="text-align:center">輕點蛋蛋，讓它醒過來</p><canvas class="bigc" id="hatchCv" role="button" tabindex="0" aria-label="點蛋，按 Enter 也可以"></canvas><p class="hatch-tip" id="hatchTip" role="status" aria-live="polite"></p>';
      f = '<button type="button" class="btn pri" data-a="adNext" id="hatchNext" disabled>孵化中…</button>';
    } else if (n === 3) {
      var ps = PAL_PRESETS[ad.sp];
      b = '<canvas class="bigc" id="nameCv" style="height:220px" aria-hidden="true"></canvas>' +
        '<label class="field"><span>名字（必填，最多 8 個字）</span><input type="text" id="adName" maxlength="8" value="' + esc(ad.name) + '" placeholder="例如：棉棉" autocomplete="off"></label>' +
        '<label class="field"><span>暱稱（顯示在名牌上，可以不填）</span><input type="text" id="adNick" maxlength="8" value="' + esc(ad.nick) + '" autocomplete="off"></label>' +
        '<label class="field"><span>生日</span><input type="date" id="adBday" value="' + esc(ad.bday) + '"></label>' +
        '<div class="field"><span>初始配色（之後在「換色」可以再細調）</span><div class="chipset" data-wk-capsule="pet-pal">' + ps.map(function (x, i) { return '<button type="button" data-a="adPal" data-v="' + i + '" aria-pressed="' + (ad.palK === i) + '">' + x[0] + '</button>'; }).join('') + '</div></div>';
      f = '<button type="button" class="btn pri" data-a="adNext" id="nameNext"' + (ad.name.trim() ? '' : ' disabled') + '>下一步</button>';
    } else if (n === 4) {
      b = '<p class="lead">性格會影響牠平常自己做的事、喜歡的點心和撒嬌的方式。</p><div class="pers">' + S.PERS.map(function (x) { return '<button type="button" data-a="adPers" data-v="' + x[0] + '" aria-pressed="' + (ad.pers === x[0]) + '"><b>' + x[1] + '</b><small>' + x[2] + '</small></button>'; }).join('') + '</div>' +
        '<div class="opt" style="margin-top:12px"><span class="t"><b>初始小屋</b><small>十二間小屋還在製作中，開放後再來選第一間房間。</small></span><span class="wip">製作中</span></div>';
      f = '<button type="button" class="btn pri" data-a="adNext"' + (ad.pers ? '' : ' disabled') + '>完成領養</button>';
    } else if (n === 5) {
      var np = S.pet(ad.id);
      b = '<p class="lead" style="text-align:center">' + esc(np.name) + ' 正式成為你的精靈了！</p><canvas class="cert" id="certCv" width="720" height="1000" aria-label="出生證明"></canvas>';
      f = '<button type="button" class="btn" data-a="saveCert" data-v="' + np.id + '">存成圖片</button><button type="button" class="btn" data-a="adStay">留在小屋</button><button type="button" class="btn pri" data-a="adDesk">送到桌面</button>';
    }
    full.innerHTML = head + '<div class="fb">' + b + '</div><div class="ff">' + f + '</div>';
    if (n === 0) $$('[data-egg]').forEach(function (cv) { var sp = cv.getAttribute('data-egg'), E = S.EGGS[sp]; var c = prep(cv); fit(c, 256, 470, 300, 360, 'mid'); RIG.drawEgg(c.g, { sp: sp, color: E.colors[0], pattern: E.patterns[0], gloss: 'glossy' }, { crack: 0, glow: 0, wobble: 0 }, 1); });
    if (n === 1) { var ec = $('#eggCv'); st.adStop = loop(function (ts) { var c = prep(ec); fit(c, 256, 470, 320, 380, 'mid'); RIG.drawEgg(c.g, ad.egg, { crack: 0, glow: 0, wobble: Math.sin(ts / 600) * 2 }, ts / 1000); }); $('#eggIn').addEventListener('input', function (e) { ad.egg.color = e.target.value; $$('[data-a="eggC"]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); }); }
    if (n === 2) hatch();
    if (n === 3) {
      var nc = $('#nameCv'), t0 = performance.now(), nm = $('#adName');
      st.adStop = loop(function () { var c = prep(nc); fit(c, 256, 470, 340, 330, 'mid'); A.draw(c.g, { sp: ad.sp, form: ad.sp + '01', pal: ad.pal }, 'A018', (performance.now() - t0) / 1000, { inPlace: true }); });
      nm.addEventListener('input', function () { ad.name = nm.value; $('#nameNext').disabled = !nm.value.trim(); });
      $('#adNick').addEventListener('input', function (e) { ad.nick = e.target.value; });
      $('#adBday').addEventListener('input', function (e) { ad.bday = e.target.value || S.today(); });
      setTimeout(function () { nm.focus(); }, 60);
    }
    if (n === 5) certDraw($('#certCv'), S.pet(ad.id));
  }
  function stopAd() { if (st.adStop) { st.adStop(); st.adStop = null; } }
  // 孵化：點幾下蛋會晃、裂開；裂滿之後發光、上半殼飛走、碎片掉下來、精靈探頭、第一次眨眼
  function hatch() {
    var cv = $('#hatchCv'), tip = $('#hatchTip'), crack = 0, wob = 0, burst = 0, taps = 0;
    var shards = [], born = { sp: ad.sp, form: ad.sp + '01', pal: ad.pal };
    var tips = ['', '咦？動了一下', '裡面有聲音…', '再一下！', '裂開了！', '快出來了…'];
    function tap() { if (burst) return; taps++; crack = Math.min(1, crack + 0.2); wob = 1; tip.textContent = tips[Math.min(taps, 5)]; try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* 不支援 */ } if (crack >= 1) { burst = performance.now(); tip.textContent = '要出來了！'; for (var i = 0; i < 16; i++) shards.push({ x: (Math.random() - 0.5) * 120, y: -190 - Math.random() * 60, vx: (Math.random() - 0.5) * 9, vy: -4 - Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, s: 10 + Math.random() * 14 }); } }
    cv.addEventListener('click', tap);
    cv.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } });
    st.adStop = loop(function (ts) {
      var c = prep(cv), g = c.g; fit(c, 256, 470, 340, 420, 'mid');
      var T = ts / 1000;
      wob *= 0.9;
      if (!burst) { RIG.drawEgg(g, ad.egg, { crack: crack, glow: crack * 0.4, wobble: Math.sin(T * 30) * 14 * wob + Math.sin(T * 2) * 2 }, T); return; }
      var k = (performance.now() - burst) / 1000;
      if (k < 1.2) { RIG.drawEgg(g, ad.egg, { crack: 1, glow: 0.4 + k * 0.5, wobble: Math.sin(T * 50) * 10 * (k / 1.2) }, T); return; }
      // 精靈（從殼裡升起來）
      var rise = clamp((k - 1.6) / 1.2, 0, 1), eyes = k < 3.3 ? 'closed' : k < 3.5 ? 'open' : k < 3.62 ? 'closed' : 'open';
      g.save(); g.translate(0, (1 - rise) * 90); A.draw(g, born, k > 4.4 ? 'A021' : 'A001', k, { inPlace: true, noShadow: true }); g.restore();
      if (k < 3.3 && k > 1.6) { /* 第一次眨眼前一直閉著眼：重畫臉 */ g.save(); g.translate(0, (1 - rise) * 90); RIG.draw(g, born, { eyes: eyes, blush: 0.9 }, k); g.restore(); }
      else if (k >= 3.3 && k < 3.62) { g.save(); RIG.draw(g, born, { eyes: eyes, blush: 0.9 }, k); g.restore(); }
      // 下半殼（還在前面，之後掉下去）
      var drop = clamp((k - 4.0) / 0.8, 0, 1);
      if (drop < 1) { g.save(); g.globalAlpha = 1 - drop; g.translate(0, drop * 60); g.beginPath(); g.rect(0, 330, 512, 300); g.clip(); RIG.drawEgg(g, ad.egg, { crack: 1, glow: Math.max(0, 0.9 - k * 0.15), wobble: 0 }, T); g.restore(); }
      // 上半殼飛走與碎片
      if (k < 3) { g.save(); var u = k - 1.2; g.translate(60 * u, -160 * u + 60 * u * u); g.rotate(0.6 * u); g.globalAlpha = clamp(1 - u / 1.6, 0, 1); g.beginPath(); g.rect(0, 0, 512, 330); g.clip(); RIG.drawEgg(g, ad.egg, { crack: 1, glow: 0.8, wobble: 0 }, T); g.restore(); }
      shards.forEach(function (s) { s.x += s.vx; s.y += s.vy; s.vy += 0.35; s.r += s.vr; if (s.y > 30) return; g.save(); g.translate(256 + s.x, 448 + s.y); g.rotate(s.r); g.beginPath(); g.moveTo(0, -s.s); g.lineTo(s.s * 0.8, s.s * 0.6); g.lineTo(-s.s * 0.7, s.s * 0.5); g.closePath(); g.fillStyle = ad.egg.color; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(60,40,70,.35)'; g.stroke(); g.restore(); });
      // 光
      if (k < 2.6) { g.save(); var gl = g.createRadialGradient(256, 330, 0, 256, 330, 260); gl.addColorStop(0, 'rgba(255,255,255,' + clamp(1.2 - Math.abs(k - 1.5), 0, 0.9) + ')'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, 512, 512); g.restore(); }
      if (k > 4.4) { if (tip.textContent !== '孵化成功！') { tip.textContent = '孵化成功！'; var nb = $('#hatchNext'); nb.disabled = false; nb.textContent = '幫牠取名字'; } PR.fx(g, 'sparkle', { W: 230, H: 200, t: k, n: 10, P: {} }); }
    });
  }
  function adAct(a, v) {
    if (a === 'adSp') { ad.sp = v; ad.egg = null; ad.pal = {}; ad.palK = 0; $$('[data-a="adSp"]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v); }); $('[data-a="adNext"]').disabled = false; }
    else if (a === 'eggC') { ad.egg.color = v; $$('[data-a="eggC"]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v); }); $('#eggIn').value = toHex(v); }
    else if (a === 'eggP') { ad.egg.pattern = v; $$('[data-a="eggP"]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v); }); }
    else if (a === 'eggG') { ad.egg.gloss = v; $$('[data-a="eggG"]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v); }); }
    else if (a === 'adPal') { ad.palK = +v; ad.pal = Object.assign({}, PAL_PRESETS[ad.sp][+v][1]); $$('[data-a="adPal"]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v); }); }
    else if (a === 'adPers') { ad.pers = v; $$('[data-a="adPers"]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v); }); $('[data-a="adNext"]').disabled = false; }
    else if (a === 'adBack') { ad.step = Math.max(0, ad.step - 1); adStep(); }
    else if (a === 'adNext') {
      if (ad.step === 4) {
        var p = S.adopt({ sp: ad.sp, name: ad.name.trim().slice(0, 8), nick: ad.nick.trim().slice(0, 8), bday: ad.bday, pers: ad.pers, pal: ad.pal, egg: ad.egg });
        if (!p) { toast('最多三隻精靈'); return; }
        ad.id = p.id; st.pid = p.id; S.earn('login'); D = S.load(); petNotify();
      }
      ad.step++; adStep();
    }
    else if (a === 'adClose') { if (ad.step === 3 || ad.step === 4) { if (!confirmLeave()) return; } stopAd(); $('#full').hidden = true; $('#full').innerHTML = ''; ad = null; render(); }
    else if (a === 'adStay') { stopAd(); $('#full').hidden = true; $('#full').innerHTML = ''; ad = null; st.tab = 'home'; render(); }
    else if (a === 'adDesk') { S.update(ad.id, { desk: true }); petNotify(); stopAd(); $('#full').hidden = true; $('#full').innerHTML = ''; ad = null; try { var fx = JSON.parse(localStorage.getItem('warmth.fx') || '{}'); if (fx.pet === false) { fx.pet = true; localStorage.setItem('warmth.fx', JSON.stringify(fx)); petNotify(); } } catch (e) { /* 略過 */ } if (window.WOS && WOS.home) WOS.home(); else render(); }
  }
  var leaveArm = 0;
  function confirmLeave() { if (Date.now() - leaveArm < 3000) return true; leaveArm = Date.now(); toast('還沒取完名字，再按一次關閉就會放棄這顆蛋'); return false; }

  // ---------------------------------------------------------------- 迷你遊戲：接星星
  function game() {
    var p = pet(); if (!p) return;
    var full = $('#full'); full.className = 'dark'; full.hidden = false;
    full.innerHTML = '<div class="fh"><button type="button" class="ib" data-a="gameQuit" aria-label="返回小屋">' + ico('close') + '</button><h2>接星星</h2></div><div class="cine"><canvas id="gameCv" aria-label="接星星遊戲：點掉落的星星"></canvas><div class="score"><span id="gS">0 分</span><span id="gT">20</span></div><div class="cap" id="gCap" style="bottom:auto;top:30%"></div></div><div class="ff" id="gEnd" hidden><button type="button" class="btn" data-a="gameAgain">再玩一次</button><button type="button" class="btn pri" data-a="gameQuit">回小屋</button></div>';
    var cv = $('#gameCv'), items = [], score = 0, t0 = performance.now(), last = t0, over = false, spawn = 0, pops = [];
    cv.addEventListener('pointerdown', function (e) {
      if (over) return; var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      for (var i = items.length - 1; i >= 0; i--) { var it = items[i]; if (Math.hypot(it.x - x, it.y - y) < it.s * 1.6) { score += it.h ? 3 : 1; pops.push({ x: it.x, y: it.y, t: performance.now(), h: it.h }); items.splice(i, 1); $('#gS').textContent = score + ' 分'; break; } }
    });
    var stop = loop(function (ts) {
      var c = prep(cv), g = c.g, now = performance.now(), dt = Math.min(50, now - last) / 1000, left = 20 - (now - t0) / 1000; last = now;
      g.setTransform(c.d, 0, 0, c.d, 0, 0);
      var bg = g.createLinearGradient(0, 0, 0, c.h); bg.addColorStop(0, '#17132E'); bg.addColorStop(1, '#3E3470'); g.fillStyle = bg; g.fillRect(0, 0, c.w, c.h);
      if (!over) { spawn -= dt; if (spawn <= 0) { spawn = 0.45 + Math.random() * 0.4; items.push({ x: 30 + Math.random() * (c.w - 60), y: -20, v: 90 + Math.random() * 120 + (20 - left) * 6, s: 16 + Math.random() * 8, h: Math.random() < 0.15, r: Math.random() * 6 }); } }
      items.forEach(function (it) { it.y += it.v * dt; it.r += dt * 2; g.save(); g.translate(it.x, it.y); g.rotate(it.r * 0.3); if (it.h) { RIG.util.heart(g, 0, 0, it.s); g.fillStyle = '#FF7FB0'; } else { RIG.util.star(g, 0, 0, it.s, it.s * 0.45, 5); g.fillStyle = '#FFE38A'; } g.shadowColor = '#fff'; g.shadowBlur = 12; g.fill(); g.restore(); });
      items = items.filter(function (it) { return it.y < c.h + 30; });
      pops = pops.filter(function (pp) { var k = (now - pp.t) / 500; if (k > 1) return false; g.save(); g.globalAlpha = 1 - k; g.fillStyle = '#fff'; g.font = '400 20px Huninn, sans-serif'; g.textAlign = 'center'; g.fillText(pp.h ? '+3' : '+1', pp.x, pp.y - k * 30); g.restore(); return true; });
      var s = Math.min(c.w / 700, c.h / 900); g.setTransform(c.d * s, 0, 0, c.d * s, c.d * (c.w / 2 - 256 * s), c.d * (c.h - 470 * s));
      A.draw(g, S.spec(p), over ? an('慶祝') : an('期待'), now / 1000, { inPlace: true, wear: p.wear });
      if (!over) { $('#gT').textContent = Math.max(0, Math.ceil(left)); if (left <= 0) finish(); }
    });
    function finish() {
      over = true; items = [];
      var gotTxt = '';
      if (score >= 5) { var r = S.earn('game', p.id); S.care('play', p.id); gotTxt = r[0] && r[0].got ? '陪伴值 +' + r[0].got : '今天的遊戲陪伴值滿了，心情還是有變好'; }
      else gotTxt = '5 分以上才有陪伴值，再試一次';
      $('#gCap').innerHTML = score + ' 分<small>' + gotTxt + '</small>'; $('#gCap').classList.add('on'); $('#gEnd').hidden = false;
    }
    st.gameStop = stop;
  }

  // ---------------------------------------------------------------- 桌寵（桌面顯示設定）
  var SIZES = [[32, '微型'], [48, '迷你'], [64, '標準'], [96, '中型'], [128, '大型'], [180, '特大型'], [256, '巨大'], [384, '展示型'], [512, '沉浸型']];
  function deskHTML() {
    var c = S.cfg(), on = (function () { try { return (JSON.parse(localStorage.getItem('warmth.fx') || '{}') || {}).pet !== false; } catch (e) { return true; } })();
    var sw = function (k, v, t, sub, dis) { return '<label class="opt"><span class="t"><b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" class="sw" role="switch" data-cfg="' + k + '"' + (v ? ' checked' : '') + (dis ? ' disabled' : '') + '></label>'; };
    var pets = D.pets.map(function (p) { return '<label class="opt"><span class="t"><b>' + esc(p.name) + '</b><small>' + (p.away ? '出門探險中，回來才會出現' : RIG.FORM_BY[p.form].n + '・Lv.' + S.lv(p)) + '</small></span><input type="checkbox" class="sw" role="switch" data-desk="' + p.id + '"' + (p.desk ? ' checked' : '') + '></label>'; }).join('') || '<p class="hint">還沒有精靈。</p>';
    return '<section class="sec" style="margin-top:8px"><h3>桌面上的精靈<small>最多三隻同時出現，各自行動</small></h3>' + sw('master', on, '顯示桌面桌寵', '關掉之後所有精靈都會回小屋') + pets + '</section>' +
      '<section class="sec"><h3>大小<small>精靈的身高，在桌面上兩指捏合也能調</small></h3><div class="size-demo"><canvas id="sizeCv" aria-hidden="true"></canvas></div>' +
      '<div class="rng"><input type="range" min="32" max="512" step="1" value="' + c.size + '" data-cfgn="size" aria-label="大小"><output>' + c.size + ' px</output></div>' +
      '<div class="chipset" data-wk-capsule="pet-size" style="margin-top:8px">' + SIZES.map(function (s) { return '<button type="button" data-a="sizeSet" data-v="' + s[0] + '" aria-pressed="' + (+c.size === s[0]) + '">' + s[1] + ' ' + s[0] + '</button>'; }).join('') + '</div><p class="hint">預設 64 px。初生期的精靈比較小，越進化會越大。</p></section>' +
      '<section class="sec"><h3>顯示</h3><div class="opt"><span class="t"><b>透明度</b></span><div class="rng" style="width:56%"><input type="range" min="20" max="100" value="' + Math.round(c.opacity * 100) + '" data-cfgn="opacity" aria-label="透明度"><output>' + Math.round(c.opacity * 100) + '%</output></div></div>' +
      sw('plate', c.plate, '名牌', '名字和等級') + sw('bubbles', c.bubbles, '對話泡泡', '跟著 App 換動作時說的話（收到訊息、計時完成一定會說）') + sw('stats', c.stats, '狀態條', '名牌下面的飽食、心情、活力、清潔') + sw('shadow', c.shadow, '影子') + sw('glow', c.glow, '光暈') +
      '<div class="opt"><span class="t"><b>粒子大小</b><small>星星、花瓣、音符這些特效</small></span><div class="seg" data-wk-capsule="pet-fx" style="width:56%">' + [[0, '關'], [0.6, '小'], [1, '中'], [1.4, '大']].map(function (o) { return '<button type="button" data-a="fxSet" data-v="' + o[0] + '" aria-pressed="' + (+c.fx === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div></div></section>' +
      '<section class="sec"><h3>移動</h3><div class="seg" role="group" aria-label="移動方式" data-wk-capsule="pet-move" style="margin-bottom:6px"><button type="button" data-a="moveSet" data-v="free" aria-pressed="' + (c.move === 'free') + '">自由走動</button><button type="button" data-a="moveSet" data-v="fixed" aria-pressed="' + (c.move === 'fixed') + '">固定位置</button></div>' +
      '<div class="opt"><span class="t"><b>走路速度</b></span><div class="rng" style="width:56%"><input type="range" min="40" max="250" step="10" value="' + Math.round(c.speed * 100) + '" data-cfgn="speed" aria-label="走路速度"><output>' + c.speed.toFixed(1) + '×</output></div></div>' +
      sw('avoidKb', c.avoidKb, '避開鍵盤', '打字的時候先躲起來') + sw('avoidBtn', c.avoidBtn, '避開重要按鈕', '走動時不停在按鈕、連結、輸入框上；換畫面後站在按鈕上會走到旁邊的空位') + sw('homeOnly', c.homeOnly, '只在主畫面出現', '打開 App 時先回小屋，不會擋到畫面') +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn" data-a="posReset">把精靈叫回預設位置</button></div></section>' +
      '<section class="sec"><h3>省電</h3>' + sw('low', c.low, '省電模式', '每秒 8 格、不畫粒子和場景') + sw('reduced', c.reduced, '減少動態', '不走動、動作放慢（系統開了「減少動態」也會套用）') + '</section>';
  }
  function deskAfter() {
    var drawSize = function () {
      var cv = $('#sizeCv'); if (!cv) return; var p = pet(), c = S.cfg(), z = +c.size, box = $('.size-demo'), maxH = box.clientHeight - 10, k = Math.min(z, maxH * 0.95) / 250;
      cv.style.width = Math.min(box.clientWidth, 560 * k) + 'px'; cv.style.height = Math.min(maxH, 470 * k) + 'px';
      if (!p) return; var cc = prep(cv); cc.g.setTransform(cc.d * k, 0, 0, cc.d * k, cc.d * (cc.w / 2 - 256 * k), cc.d * (cc.h - 470 * k)); A.draw(cc.g, S.spec(p), 'A001', 1.1, { inPlace: true, noFx: true, wear: p.wear });
      if (z > maxH * 0.95) { cc.g.setTransform(cc.d, 0, 0, cc.d, 0, 0); cc.g.fillStyle = 'rgba(51,38,63,.6)'; cc.g.font = '600 11px sans-serif'; cc.g.fillText('（實際更大）', 6, 14); }
    };
    drawSize();
    st.drawSize = drawSize;
  }

  // ---------------------------------------------------------------- 收藏：形態圖鑑、收藏品、動畫庫
  function collectHTML(p) {
    var seg = '<div class="seg" role="group" aria-label="收藏" data-wk-capsule="pet-coll" style="margin:8px 20px 14px">' + [['forms', '形態圖鑑'], ['items', '收藏品'], ['anims', '動畫庫']].map(function (s) { return '<button type="button" data-a="cseg" data-v="' + s[0] + '" aria-pressed="' + (st.codexSeg === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>';
    if (st.codexSeg === 'forms') {
      var seen = {}; D.pets.forEach(function (x) { x.forms.forEach(function (f) { seen[f] = 1; }); });
      return seg + ['mimi', 'noir', 'lumi'].map(function (sp) {
        var n = RIG.FORMS[sp].filter(function (f) { return seen[f.id]; }).length;
        return '<section class="sec" style="margin-top:6px"><h3>' + SPN[sp].n + '<small>' + SPN[sp].race + '・已收集 ' + n + ' / 16</small></h3><div class="grid g4">' + RIG.FORMS[sp].map(function (f) { var ok = !!seen[f.id]; return '<button type="button" class="tile' + (ok ? '' : ' dim') + '" data-a="form" data-v="' + f.id + '"><canvas data-cf="' + f.id + '" data-ok="' + (ok ? 1 : 0) + '" aria-hidden="true"></canvas>' + (ok ? esc(f.n) : '？？？') + '<small>' + S.STAGES[f.stage].n + '</small></button>'; }).join('') + '</div></section>';
      }).join('');
    }
    if (st.codexSeg === 'items') {
      var have = {}; D.items.forEach(function (i) { have[i.id] = 1; });
      return seg + '<section class="sec" style="margin-top:6px"><h3>收藏品<small>已收集 ' + Object.keys(have).length + ' / ' + S.ITEMS.length + '・讓精靈出門探險帶回來</small></h3><div class="grid g4">' + S.ITEMS.map(function (it, i) { var ok = !!have[it[0]]; return '<button type="button" class="tile' + (ok ? '' : ' dim') + '" data-a="item" data-v="' + i + '"><canvas data-ci="' + it[0] + '" data-ok="' + (ok ? 1 : 0) + '" aria-hidden="true"></canvas>' + (ok ? it[1] : '？？？') + '</button>'; }).join('') + '</div></section>';
    }
    var list = A.forSp(p.sp);
    return seg + '<section class="sec" style="margin-top:0"><div class="lib-player"><canvas id="libCv" aria-hidden="true"></canvas><p id="libName"></p></div>' +
      '<label class="field" style="margin-bottom:10px"><span class="sr">搜尋動作</span><input type="search" id="libQ" placeholder="搜尋 ' + list.length + ' 種動作，例如：睡覺、吃、跳" value="' + esc(st.libQ) + '"></label>' +
      '<div class="scroller chipset" role="group" aria-label="分類"><button type="button" data-a="libCat" data-v="0" aria-pressed="' + (st.libCat === 0) + '">全部</button>' + A.CATS.filter(function (c) { return c[0] <= 12 || c[0] === { mimi: 13, noir: 14, lumi: 15 }[p.sp]; }).map(function (c) { return '<button type="button" data-a="libCat" data-v="' + c[0] + '" aria-pressed="' + (st.libCat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      '<p class="hint" style="margin:0 0 8px">' + esc(p.name) + ' 會的動作：共享 240 種＋' + SPN[p.sp].n + '專屬 20 種。點一下預覽。</p><ul class="alist" id="libList"></ul></section>';
  }
  function collectAfter(p) {
    $$('[data-cf]').forEach(function (cv) { var f = RIG.FORM_BY[cv.getAttribute('data-cf')], spec = { sp: f.sp, form: f.id }; if (cv.getAttribute('data-ok') === '1') portrait(cv, spec, 'A001', 1.1); else silhouette(cv, spec); });
    $$('[data-ci]').forEach(function (cv) { var c = prep(cv); fit(c, 0, 40, 200, 200, 'mid'); PR.held(c.g, cv.getAttribute('data-ci'), { W: 170, H: 0, t: 1, P: RIG.resolve(S.spec(p)).P, z: 1.2 }); if (cv.getAttribute('data-ok') !== '1') { c.g.setTransform(1, 0, 0, 1, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = 'rgba(70,50,90,.22)'; c.g.fillRect(0, 0, cv.width, cv.height); c.g.globalCompositeOperation = 'source-over'; } });
    if (st.codexSeg === 'anims') {
      libList(p);
      var cv = $('#libCv'), t0 = performance.now(), sel = st.libSel;
      st.libT0 = t0;
      stopLib(); st.libStop = loop(function () { var d = A.by(st.libSel); if (!d) return; var c = prep(cv), s = Math.min(c.w / 560, c.h / 470); c.g.setTransform(c.d * s, 0, 0, c.d * s, c.d * (c.w / 2 - 256 * s), c.d * (c.h - 478 * s)); A.draw(c.g, S.spec(p), st.libSel, (performance.now() - st.libT0) / 1000, { inPlace: true, wear: p.wear }); });
      var name = function () { var d = A.by(st.libSel); $('#libName').innerHTML = d ? esc(d.n) + '<small>' + d.code + '・' + A.CATS[d.c - 1][1] + '</small>' : ''; };
      name(); st.libName = name;
      $('#libQ').addEventListener('input', function (e) { st.libQ = e.target.value.trim(); libList(p); });
    }
  }
  function stopLib() { if (st.libStop) { st.libStop(); st.libStop = null; } }
  function libList(p) {
    var qv = st.libQ, list = A.forSp(p.sp).filter(function (d) { return (!st.libCat || d.c === st.libCat) && (!qv || d.n.indexOf(qv) >= 0 || d.code.indexOf(qv.toUpperCase()) >= 0); });
    $('#libList').innerHTML = list.length ? list.map(function (d) { return '<li><button type="button" data-a="libPick" data-v="' + d.id + '" aria-pressed="' + (st.libSel === d.id) + '">' + esc(d.n) + '<small>' + d.code + '</small></button></li>'; }).join('') : '<li style="grid-column:span 2" class="hint">沒有找到「' + esc(qv) + '」</li>';
  }

  // ---------------------------------------------------------------- 我的
  function meHTML(p) {
    var mine = D.pets.map(function (x) { var f = RIG.FORM_BY[x.form]; return '<div class="mine"><canvas data-mp="' + x.id + '" aria-hidden="true"></canvas><div><b>' + esc(x.name) + (x.nick ? '<small style="font:500 12px var(--f-b);color:var(--ink2);margin-left:6px">' + esc(x.nick) + '</small>' : '') + '</b><p>' + SPN[x.sp].n + '・' + esc(f.n) + '・Lv.' + S.lv(x) + '・' + (PERS_N[x.pers] || '') + '</p><div class="row"><button type="button" class="btn" data-a="cert" data-v="' + x.id + '">出生證明</button>' + (x.id === p.id ? '<button type="button" class="btn" disabled>主角中</button>' : '<button type="button" class="btn" data-a="pick" data-v="' + x.id + '">設為主角</button>') + '<button type="button" class="btn warn" data-a="release" data-v="' + x.id + '">送走</button></div></div></div>'; }).join('');
    var log = (p.log || []).slice(0, 30).map(function (l) { var s = S.SRC[l.src]; var d = new Date(l.t); return '<li><time>' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + '</time><span>' + esc(s ? s.n.replace(/（.*）/, '') : '') + (l.note ? (s ? '・' : '') + esc(l.note) : '') + '</span>' + (l.amt ? '<b>+' + l.amt + '</b>' : '') + '</li>'; }).join('') || '<li>還沒有紀錄</li>';
    return '<section class="sec" style="margin-top:8px"><h3>我的精靈<small>' + D.pets.length + ' / ' + S.MAX + '</small></h3>' + mine + (D.pets.length < S.MAX ? '<button type="button" class="btn pri" data-a="adopt" style="width:100%">領養新精靈</button>' : '') + '</section>' +
      '<section class="sec"><h3>' + esc(p.name) + ' 的陪伴紀錄</h3><ul class="log">' + log + '</ul></section>' +
      '<section class="sec"><h3>進化階段</h3><ul class="today">' + S.STAGES.map(function (s, i) { return '<li' + (i <= S.stageOf(p) ? '' : ' class="off"') + '><span class="n">' + s.n + (i === 4 ? '<small>第一次分支進化</small>' : '') + '</span><span class="amt">' + (i === 0 ? '孵化前' : n0(s.at)) + '</span></li>'; }).join('') + '</ul></section>' +
      '<section class="sec"><p class="hint">精靈的資料只存在這台裝置的瀏覽器裡（localStorage），清除網站資料會一起消失。</p></section>';
  }
  function meAfter() { $$('[data-mp]').forEach(function (cv) { var x = D.pets.filter(function (y) { return y.id === cv.getAttribute('data-mp'); })[0]; if (x) portrait(cv, S.spec(x), 'A001', 1.1, { wear: x.wear }); }); }

  // ---------------------------------------------------------------- 點擊
  var releaseArm = { id: '', t: 0 };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-a],[data-tab]'); if (!b) return;
    if (b.hasAttribute('data-tab')) { stopLib(); st.tab = b.getAttribute('data-tab'); render(); $('#view').scrollTop = 0; return; }
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), p = pet();
    if (/^(ad|egg)[A-Z]/.test(a)) { adAct(a, v); return; }
    switch (a) {
      case 'back': if (window.WOS && WOS.back) WOS.back(); else history.back(); break;
      case 'pick': st.pid = v; D.active = v; S.mutate(function (d) { d.active = v; }, 'active'); st.over = null; st.auto = null; render(); break;
      case 'adopt': adopt(); break;
      case 'sheet':
        if (p && p.away && v !== 'house' && v !== 'evo') { toast(p.name + ' 出門探險中，回來再一起玩'); break; }
        if (v === 'bath') { S.care('bath', p.id); play(p.st.clean > 85 ? '梳毛' : '洗澡', 5000, p.st.clean > 85 ? '已經很乾淨了，梳梳毛就好' : '洗香香～'); break; }
        openSheet(v); break;
      case 'codex': st.tab = 'collect'; st.codexSeg = 'forms'; render(); break;
      case 'maker': if (window.WOS && WOS.go) WOS.go('PetMaker.html'); else location.href = 'PetMaker.html'; break;   // 桌寵捏人（os/PetMaker.html）
      case 'closeSheet': closeSheet(); break;
      case 'feedMode': st.feedMode = v; $$('[data-a="feedMode"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); break;
      case 'food': {
        var food = v, nm = (S.FOODS.filter(function (f) { return f[0] === food; })[0] || [0, ''])[1];
        closeSheet();
        if (st.feedMode === 'cook') {
          var rc = S.earn('cook', p.id); S.care('cook', p.id); var gc = rc[0] ? rc[0].got : 0;
          play('期待', 2600, '做' + nm + '中…', { wear: 'chefhat', then: function () { play(FOOD_ANIM[food] || '吃餅乾', 4000, gc ? '親手做的' + nm + '！+' + gc : '好好吃（今天做料理的陪伴值滿了）', { q: null }); } });
        } else {
          var rf = S.earn('feed', p.id); S.care('feed', p.id); var gf = rf[0] ? rf[0].got : 0;
          play(FOOD_ANIM[food] || '吃餅乾', 4200, gf ? '是' + nm + '！+' + gf : '吃飽飽（今天餵食的陪伴值滿了）');
        }
        break;
      }
      case 'game': closeSheet(); game(); break;
      case 'gameQuit': if (st.gameStop) st.gameStop(); $('#full').hidden = true; $('#full').innerHTML = ''; render(); break;
      case 'gameAgain': if (st.gameStop) st.gameStop(); game(); break;
      case 'explore': { var r = S.explore(p.id, 3); closeSheet(); if (r && r.tired) toast('太累了，先休息一下'); else if (r) { D = S.load(); petNotify(); toast(p.name + ' 出門探險了，3 分鐘後回來'); updateHome(); startHero(); } break; }
      case 'ball': closeSheet(); S.care('play', p.id); play('玩球', 4200, '接到了！'); break;
      case 'stars': closeSheet(); S.care('music', p.id); play('看星星', 5200, '好多星星'); break;
      case 'wear': S.update(p.id, { wear: v }); petNotify(); $$('[data-a="wear"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); break;
      case 'colorReset': if (st.draft) { st.draft.pal = {}; st.draft.mat = ''; st.draft.gloss = 0.55; var cb = $('#cbody'); if (cb) { var active = $('[data-cs][aria-pressed="true"]'); if (active) active.click(); } } break;
      case 'colorSave': if (st.draft) { S.update(p.id, { pal: st.draft.pal, mat: st.draft.mat || null, gloss: st.draft.gloss, plate: st.draft.plate }); petNotify(); st.draft = null; closeSheet(); play('照鏡子', 2600, '新樣子！'); } break;
      case 'evoGo': { var from = p.form, res = S.evolve(p.id, v); if (!res) { toast('現在還不能進化'); break; } closeSheet(); D = S.load(); petNotify(); cinematic(S.pet(p.id), from, v); break; }
      case 'cineSkip': if (st.cine) st.cine.skip(); break;
      case 'cineReplay': if (st.cine) st.cine.replay(); break;
      case 'cineSave': if (st.cine) st.cine.save(); break;
      case 'cineDone': $('#full').hidden = true; $('#full').innerHTML = ''; st.cine = null; st.tab = 'home'; render(); play('進化發光', 2400, '我變了！喜歡嗎？'); break;
      case 'formUse': S.update(p.id, { form: v }); petNotify(); closeSheet(); st.tab = 'home'; render(); play('進化發光', 1800, '換好了'); break;
      case 'form': openSheet('form', v); break;
      case 'item': openSheet('item', S.ITEMS[+v]); break;
      case 'cert': openSheet('cert', D.pets.filter(function (x) { return x.id === v; })[0]); break;
      case 'saveCert': { var cc = $('#certCv'), who = S.pet(v); if (cc && who) saveCanvas(cc, who.name + '-出生證明.png'); break; }
      case 'release': {
        var x = D.pets.filter(function (y) { return y.id === v; })[0]; if (!x) break;
        if (releaseArm.id === v && Date.now() - releaseArm.t < 4000) { S.release(v); releaseArm = { id: '', t: 0 }; petNotify(); toast(x.name + ' 回到精靈的世界了'); st.pid = ''; render(); }
        else { releaseArm = { id: v, t: Date.now() }; b.textContent = '再按一次確定送走'; setTimeout(function () { if (b.isConnected) b.textContent = '送走'; }, 4000); }
        break;
      }
      case 'cseg': stopLib(); st.codexSeg = v; render(); break;
      case 'libCat': st.libCat = +v; $$('[data-a="libCat"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); libList(p); break;
      case 'libPick': st.libSel = v; st.libT0 = performance.now(); $$('[data-a="libPick"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); if (st.libName) st.libName(); break;
      case 'sizeSet': S.setCfg({ size: +v }); petNotify(); render(); break;
      case 'fxSet': S.setCfg({ fx: +v }); petNotify(); $$('[data-a="fxSet"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); break;
      case 'moveSet': S.setCfg({ move: v }); petNotify(); $$('[data-a="moveSet"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); break;
      case 'posReset': S.setCfg({ pos: {} }); petNotify(); toast('精靈回到預設位置了'); break;
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-cfg')) {
      var k = t.getAttribute('data-cfg');
      if (k === 'master') { try { var fx = JSON.parse(localStorage.getItem('warmth.fx') || '{}'); fx.pet = t.checked; localStorage.setItem('warmth.fx', JSON.stringify(fx)); } catch (er) { /* 略過 */ } petNotify(); return; }
      var o = {}; o[k] = t.checked; st.busyRender = true; S.setCfg(o); st.busyRender = false; petNotify();
    } else if (t.hasAttribute('data-desk')) {
      var id = t.getAttribute('data-desk'), want = D.pets.filter(function (p) { return p.desk; }).length;
      if (t.checked && want >= 3) { t.checked = false; toast('桌面上最多三隻'); return; }
      st.busyRender = true; S.update(id, { desk: t.checked }); st.busyRender = false; petNotify();
    } else if (t.hasAttribute('data-cfgn')) { saveRange(t); }
  });
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t.hasAttribute || !t.hasAttribute('data-cfgn')) return;
    var k = t.getAttribute('data-cfgn'), v = +t.value, out = t.nextElementSibling;
    if (out) out.textContent = k === 'size' ? v + ' px' : k === 'opacity' ? v + '%' : (v / 100).toFixed(1) + '×';
    if (k === 'size') { st.busyRender = true; S.setCfg({ size: v }); st.busyRender = false; if (st.drawSize) st.drawSize(); $$('[data-a="sizeSet"]').forEach(function (x) { x.setAttribute('aria-pressed', +x.getAttribute('data-v') === v); }); }
  });
  function saveRange(t) {
    var k = t.getAttribute('data-cfgn'), v = +t.value, o = {};
    o[k] = k === 'opacity' ? v / 100 : k === 'speed' ? v / 100 : v;
    st.busyRender = true; S.setCfg(o); st.busyRender = false; petNotify();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  // ---------------------------------------------------------------- 開始
  shell();
  var gained = S.dailyLogin();
  D = S.load();
  S.settle(); D = S.load();
  if (q.get('adopt') === '1' || !D.pets.length) { render(); if (!D.pets.length) adopt(); }
  else render();
  if (gained.length) setTimeout(function () { var mine = gained.filter(function (g) { return g.id === st.pid && g.got; })[0]; if (mine) play(new Date().getHours() < 11 ? '早安' : '打卡簽到', 3000, (mine.special ? '今天是特別的日子！' : '今天也來看我了！') + ' +' + mine.got); }, 600);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && st.tab === 'home') { D = S.load(); updateHome(); if (!raf) startHero(); } });
  window.addEventListener('pagehide', function () { stopHero(); stopLib(); });
})();
