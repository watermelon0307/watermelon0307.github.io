/* ANIMA 主題執行層：把 AnimaThemes 算出的主題套到畫面上。
   - CSS 變數（配色、紋樣、字體、圓角、不透明度）
   - 卡片材質、頭像框、導覽列、按鈕、播放器樣式：同一份定義同時產生 App 用與預覽縮圖用的 CSS
   - 背景動態特效（canvas，依畫質／省電／減少動態調整）與按鍵音效
   - 預覽縮圖（mock）：一個縮小的小窩主頁，主題設定都在它自己的變數上，不會影響 App */
(function () {
  'use strict';
  if (window.AnimaLook) return;
  var AT = window.AnimaThemes;

  var DEF = {
    v: 1, theme: 'forest-02', favs: [], mine: [], recent: [],
    auto: { mode: 'manual', day: '', night: '', dayAt: '07:00', nightAt: '19:00', slots: [], fromFavs: true },
    quality: 'mid', power: false, reduce: false, sound: false, draft: null
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  function validId(look, id) { return !!(AT.BYID[id] || (/^my-/.test(id || '') && look.mine.some(function (m) { return m.id === id; }))); }

  /** 讀進來的設定一律整理過：未知欄位丟掉、值不合法就用預設 */
  function norm(raw, legacyTheme) {
    var L = clone(DEF), r = raw && typeof raw === 'object' ? raw : {};
    L.mine = (Array.isArray(r.mine) ? r.mine : []).filter(function (m) { return m && /^my-[\w-]{2,40}$/.test(m.id || '') && AT.BYID[m.base]; }).slice(0, 200).map(function (m) {
      return { id: m.id, name: String(m.name || '我的主題').slice(0, 30), base: m.base, ov: AT.cleanOv(m.ov), at: +m.at || Date.now() };
    });
    var th = r.theme || (legacyTheme && AT.LEGACY[legacyTheme]) || DEF.theme;
    L.theme = validId(L, th) ? th : DEF.theme;
    L.favs = (Array.isArray(r.favs) ? r.favs : []).filter(function (id) { return validId(L, id); }).slice(0, 300);
    L.recent = (Array.isArray(r.recent) ? r.recent : []).filter(function (id) { return validId(L, id); }).slice(0, 16);
    var a = r.auto && typeof r.auto === 'object' ? r.auto : {};
    L.auto.mode = ['manual', 'daynight', 'season', 'festival', 'random', 'schedule'].indexOf(a.mode) >= 0 ? a.mode : 'manual';
    L.auto.day = validId(L, a.day) ? a.day : '';
    L.auto.night = validId(L, a.night) ? a.night : '';
    L.auto.dayAt = TIME.test(a.dayAt || '') ? a.dayAt : '07:00';
    L.auto.nightAt = TIME.test(a.nightAt || '') ? a.nightAt : '19:00';
    L.auto.fromFavs = a.fromFavs !== false;
    L.auto.slots = (Array.isArray(a.slots) ? a.slots : []).filter(function (s) { return s && TIME.test(s.at || '') && validId(L, s.theme); }).slice(0, 12).map(function (s) { return { at: s.at, theme: s.theme }; });
    L.quality = ['low', 'mid', 'high'].indexOf(r.quality) >= 0 ? r.quality : 'mid';
    L.power = r.power === true; L.reduce = r.reduce === true; L.sound = r.sound === true;
    if (r.draft && AT.BYID[r.draft.base]) L.draft = { base: r.draft.base, ov: AT.cleanOv(r.draft.ov), edit: /^my-/.test(r.draft.edit || '') ? r.draft.edit : '', name: String(r.draft.name || '').slice(0, 30), at: +r.draft.at || Date.now() };
    return L;
  }

  /** 主題 id（官方或 my-）→ { id, name, t, custom } */
  function byId(look, id) {
    if (/^my-/.test(id || '')) {
      var m = look.mine.filter(function (x) { return x.id === id; })[0];
      if (m) { var t = AT.compile(m.base, m.ov); t = Object.assign({}, t, { id: m.id, name: m.name, baseName: AT.BYID[m.base].name }); return { id: m.id, name: m.name, t: t, custom: true, base: m.base }; }
    }
    var meta = AT.BYID[id] || AT.BYID[DEF.theme];
    return { id: meta.id, name: meta.name, t: AT.compile(meta.id), custom: false, base: meta.id };
  }
  function activeId(look, now) {
    var favs = look.favs.filter(function (id) { return validId(look, id); });
    var id = AT.resolve(look.auto, look.theme, favs, now);
    return validId(look, id) ? id : look.theme;
  }
  function active(look, now) { return byId(look, activeId(look, now)); }

  // ============================================================
  // 產生的 CSS（App ＋預覽縮圖共用定義）
  // ============================================================
  var CARDS = ':is(.paper,.oshi .o,.ticket,.idx .c,.stats>div,.igrid>button,.fc,.occ)';
  var MAT = {
    paper: 'background:var(--card-bg);box-shadow:0 0 0 1px var(--line),0 10px 22px -16px var(--shadow)',
    sticker: 'background:var(--card-bg);box-shadow:0 0 0 3px var(--tape-b),0 0 0 4px var(--line),0 8px 16px -8px var(--shadow)',
    jelly: 'background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0) 46%),var(--card-bg);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 -10px 16px -12px var(--accent-glow),0 0 0 1px var(--line),0 12px 22px -14px var(--accent-glow)',
    lace: 'background:var(--card-bg);box-shadow:0 0 0 1px var(--line),0 10px 20px -16px var(--shadow);outline:2px dotted var(--petal);outline-offset:3px',
    velvet: 'background:radial-gradient(130% 90% at 25% 0,rgba(255,255,255,.14),transparent 55%),var(--card-bg);box-shadow:inset 0 0 0 1px rgba(255,255,255,.07),0 16px 28px -16px rgba(0,0,0,.6)',
    satin: 'background:linear-gradient(112deg,transparent 30%,rgba(255,255,255,.42) 44%,transparent 58%),var(--card-bg);box-shadow:0 0 0 1px var(--line),0 10px 22px -16px var(--shadow)',
    pearl: 'background:linear-gradient(135deg,rgba(255,226,244,.5),rgba(222,240,255,.45) 50%,rgba(255,248,220,.5)),var(--card-bg);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 1px var(--line),0 10px 22px -16px var(--shadow)',
    frost: 'background:var(--card-bg);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);box-shadow:inset 0 0 0 1px rgba(255,255,255,.35),0 10px 24px -16px var(--shadow)',
    glass: 'background:linear-gradient(160deg,rgba(255,255,255,.5),rgba(255,255,255,.06) 42%,rgba(255,255,255,.18)),var(--card-bg);-webkit-backdrop-filter:blur(18px) saturate(1.6);backdrop-filter:blur(18px) saturate(1.6);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 0 0 1px rgba(255,255,255,.3),0 14px 30px -18px var(--shadow)',
    enamel: 'background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 40%),var(--card-bg);box-shadow:0 0 0 2.5px var(--accent),0 5px 0 0 var(--shelf),0 14px 22px -12px var(--shadow)',
    gold: 'background:var(--card-bg);box-shadow:0 0 0 1px #C9A45C,0 0 0 4px var(--card-bg),0 0 0 5px #B8913F,0 12px 24px -14px var(--shadow)',
    parchment: 'background:radial-gradient(120% 120% at 50% 50%,transparent 58%,rgba(120,80,30,.16)),var(--card-bg);box-shadow:0 0 0 1px rgba(120,86,40,.35),0 8px 18px -12px var(--shadow)',
    leather: 'background:radial-gradient(120% 80% at 30% 0,rgba(255,255,255,.12),transparent 60%),var(--card-bg);box-shadow:0 0 0 1px var(--line),0 12px 22px -14px var(--shadow);outline:1.5px dashed var(--accent);outline-offset:-7px',
    stitch: 'background:var(--card-bg);box-shadow:0 0 0 1px var(--line),0 8px 18px -12px var(--shadow);outline:1.5px dashed var(--accent);outline-offset:-6px',
    chrome: 'background:linear-gradient(180deg,rgba(255,255,255,.75),rgba(255,255,255,.1) 48%,rgba(0,0,0,.06) 52%,rgba(255,255,255,.35)),var(--card-bg);box-shadow:0 0 0 1px rgba(140,150,170,.7),inset 0 1px 0 #fff,0 10px 20px -12px var(--shadow)',
    window: 'background:linear-gradient(var(--accent) 0 7px,var(--card-bg) 7px);box-shadow:0 0 0 1.5px var(--ink),4px 4px 0 0 var(--ink);border-radius:4px!important',
    pixel: 'background:var(--card-bg);box-shadow:0 0 0 2px var(--ink),4px 4px 0 2px var(--ink);border-radius:0!important',
    neon: 'background:var(--card-bg);box-shadow:0 0 0 1px var(--accent),0 0 16px -2px var(--accent-glow),inset 0 0 14px -6px var(--accent-glow)',
    washi: 'background:repeating-linear-gradient(90deg,var(--tape-a) 0 6px,rgba(255,255,255,.55) 6px 8px) no-repeat 18px 0/58px 11px,var(--card-bg);box-shadow:0 0 0 1px var(--line),0 10px 20px -14px var(--shadow)',
    film: 'background:repeating-linear-gradient(90deg,transparent 0 6px,var(--card-bg) 6px 12px) 0 3px/100% 4px no-repeat,repeating-linear-gradient(90deg,transparent 0 6px,var(--card-bg) 6px 12px) 0 calc(100% - 3px)/100% 4px no-repeat,linear-gradient(var(--ink),var(--ink)) top/100% 10px no-repeat,linear-gradient(var(--ink),var(--ink)) bottom/100% 10px no-repeat,var(--card-bg);box-shadow:0 10px 20px -14px var(--shadow)',
    polaroid: 'background:var(--card-bg);box-shadow:inset 0 0 0 5px #FFFFFF,0 0 0 1px rgba(0,0,0,.07),0 12px 22px -12px var(--shadow)',
    ticket: 'background:var(--card-bg);box-shadow:inset 0 0 0 1px var(--line);-webkit-mask:radial-gradient(circle 7px at 0 50%,#0000 98%,#000) left/51% 100% no-repeat,radial-gradient(circle 7px at 100% 50%,#0000 98%,#000) right/51% 100% no-repeat;mask:radial-gradient(circle 7px at 0 50%,#0000 98%,#000) left/51% 100% no-repeat,radial-gradient(circle 7px at 100% 50%,#0000 98%,#000) right/51% 100% no-repeat',
    gem: 'background:linear-gradient(var(--card-bg),var(--card-bg)) padding-box,conic-gradient(from 30deg,var(--accent),#FFFFFF,var(--petal),#FFFFFF,var(--accent)) border-box;border:2px solid transparent;box-shadow:0 10px 22px -14px var(--accent-glow)',
    flat: 'background:var(--card-bg);box-shadow:0 0 0 1px var(--line)'
  };
  // 頭像框：a＝頭像本身，b／c＝外框的 ::before／::after。--u 是比例單位、--ring 是框內留白的顏色
  var RING = '0 0 0 calc(5*var(--u)) var(--ring),0 0 0 calc(7*var(--u)) var(--line)';
  var PSEUDO = 'content:"";position:absolute;pointer-events:none;';
  var ANNULUS = function (w) { return '-webkit-mask:radial-gradient(farthest-side,#0000 calc(100% - ' + w + '),#000 calc(100% - ' + w + '));mask:radial-gradient(farthest-side,#0000 calc(100% - ' + w + '),#000 calc(100% - ' + w + '));'; };
  var FLOWER = (function () {
    var pos = ['50% 0', '85.4% 14.6%', '100% 50%', '85.4% 85.4%', '50% 100%', '14.6% 85.4%', '0 50%', '14.6% 14.6%'];
    var m = pos.map(function (p) { return 'var(--flower-url) ' + p + '/24% 24% no-repeat'; }).join(',');
    return '-webkit-mask:' + m + ';mask:' + m + ';';
  })();
  var FR = {
    none: { a: 'box-shadow:none' },
    ring: { a: 'box-shadow:' + RING },
    double: { a: 'box-shadow:0 0 0 calc(4*var(--u)) var(--ring),0 0 0 calc(6*var(--u)) var(--accent),0 0 0 calc(9*var(--u)) var(--ring),0 0 0 calc(10.5*var(--u)) var(--accent)' },
    dashed: { a: 'box-shadow:0 0 0 calc(5*var(--u)) var(--ring)', b: PSEUDO + 'inset:calc(-10*var(--u));border-radius:50%;border:calc(2*var(--u)) dashed var(--accent)' },
    lace: { a: 'box-shadow:0 0 0 calc(4*var(--u)) var(--ring)', b: PSEUDO + 'inset:calc(-14*var(--u));border-radius:50%;background:repeating-conic-gradient(var(--petal) 0 7deg,transparent 7deg 15deg);' + ANNULUS('calc(9*var(--u))') },
    star: { a: 'box-shadow:0 0 0 calc(5*var(--u)) var(--ring),0 0 0 calc(7*var(--u)) var(--accent)', c: PSEUDO + 'right:calc(-4*var(--u));bottom:calc(-2*var(--u));width:calc(32*var(--u));height:calc(32*var(--u));background:var(--accent);-webkit-mask:var(--star-url) center/contain no-repeat;mask:var(--star-url) center/contain no-repeat;filter:drop-shadow(0 calc(2*var(--u)) calc(3*var(--u)) var(--shadow))' },
    halo: { a: 'box-shadow:0 0 0 calc(5*var(--u)) var(--ring),0 0 calc(22*var(--u)) calc(4*var(--u)) var(--accent-glow)', b: PSEUDO + 'top:calc(-18*var(--u));left:24%;right:24%;height:calc(14*var(--u));border-radius:50%;border:calc(3*var(--u)) solid #FFE9A8;box-shadow:0 0 calc(10*var(--u)) #FFE9A8,inset 0 0 calc(6*var(--u)) #FFE9A8' },
    pixel: { a: 'border-radius:0!important;box-shadow:0 0 0 calc(4*var(--u)) var(--ring),0 0 0 calc(7*var(--u)) var(--ink),calc(6*var(--u)) calc(6*var(--u)) 0 calc(7*var(--u)) var(--ink)' },
    flower: { a: 'box-shadow:0 0 0 calc(4*var(--u)) var(--ring)', b: PSEUDO + 'inset:calc(-16*var(--u));background:var(--petal);' + FLOWER },
    gem: { a: 'box-shadow:0 0 0 calc(3*var(--u)) var(--ring)', b: PSEUDO + 'inset:calc(-8*var(--u));border-radius:50%;background:conic-gradient(from 20deg,var(--accent),#FFFFFF,var(--petal),#FFFFFF,var(--accent),#FFFFFF,var(--petal));' + ANNULUS('calc(5*var(--u))') },
    neon: { a: 'box-shadow:0 0 0 calc(3*var(--u)) var(--accent),0 0 calc(14*var(--u)) calc(2*var(--u)) var(--accent-glow),0 0 calc(30*var(--u)) calc(6*var(--u)) var(--accent-a)' },
    square: { a: 'border-radius:28%!important;box-shadow:' + RING }
  };
  var NAV = {
    bar: { tabs: '', ind: 'top:-1px;left:50%;width:34px;height:5px;margin-left:-17px;border-radius:0 0 5px 5px;background:var(--accent)' },
    float: { tabs: 'left:12px;right:12px;bottom:12px;height:64px;padding:6px;border-radius:32px;background:var(--card-bg);box-shadow:0 0 0 1px var(--line),0 16px 30px -16px var(--shadow);-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3)', ind: 'top:0;bottom:0;left:3px;right:3px;border-radius:26px;background:var(--accent-a);box-shadow:inset 0 0 0 1px var(--accent-a)' },
    pixel: { tabs: 'box-shadow:0 -3px 0 var(--ink);border-radius:0', ind: 'top:2px;bottom:18px;left:6px;right:6px;border-radius:0;background:var(--ink)' }
  };
  var BTN = {
    pill: '', soft: '--rb:12px;--rf:18px', square: '--rb:6px;--rf:10px',
    pixel: '--rb:0px;--rf:0px'
  };
  function genCss() {
    var css = [];
    var star = AT.motifMask('star'), flower = AT.motifMask('sakura');
    css.push('#anroot,.mk{--star-url:' + star + ';--flower-url:' + flower + '}');
    Object.keys(MAT).forEach(function (k) {
      css.push('#anroot[data-mat="' + k + '"] ' + CARDS + '{' + MAT[k] + '}');
      css.push('.mk[data-m="' + k + '"] .mkc{' + MAT[k] + '}');
      css.push('.tsmat[data-m="' + k + '"]>i{' + MAT[k] + '}');
    });
    Object.keys(FR).forEach(function (k) {
      var f = FR[k];
      ['#anroot[data-frame="' + k + '"] .avf', '.mk[data-f="' + k + '"] .mk-avf', '.tsfr[data-f="' + k + '"] .mk-avf'].forEach(function (w) {
        css.push(w + '>:first-child{' + f.a + '}');
        if (f.b) css.push(w + '::before{' + f.b + '}');
        if (f.c) css.push(w + '::after{' + f.c + '}');
      });
      css.push('#anroot[data-frame="' + k + '"] .fc .av{' + f.a + '}');
    });
    Object.keys(NAV).forEach(function (k) {
      if (NAV[k].tabs) css.push('#anroot[data-nav="' + k + '"] .tabs{' + NAV[k].tabs + '}');
      css.push('#anroot[data-nav="' + k + '"] .tind::after{' + NAV[k].ind + '}');
      if (NAV[k].tabs) css.push('.mk[data-n="' + k + '"] .mk-nav{' + NAV[k].tabs + '}');
      css.push('.mk[data-n="' + k + '"] .mk-nav .on::after{' + NAV[k].ind + '}');
    });
    css.push('#anroot[data-nav="float"] .tind{top:6px;bottom:6px;height:auto;left:6px;width:calc((100% - 12px)/5)}');
    css.push('#anroot[data-nav="pixel"] .tabs button[aria-current="page"]{color:var(--paper)}');
    css.push('.mk[data-n="float"] .mk-nav .on::after,.mk[data-n="pixel"] .mk-nav .on::after{top:6px;bottom:6px}');
    css.push('.mk[data-n="pixel"] .mk-nav .on{color:var(--paper)}');
    Object.keys(BTN).forEach(function (k) {
      if (BTN[k]) { css.push('#anroot[data-btn="' + k + '"]{' + BTN[k] + '}'); css.push('.mk[data-b="' + k + '"]{' + BTN[k] + '}'); }
    });
    css.push('#anroot[data-btn="pixel"] :is(.btn,.ib,.fab,.chip){box-shadow:0 0 0 2px var(--ink),3px 3px 0 2px var(--ink)!important}');
    css.push('.mk[data-b="pixel"] .mk-btn{box-shadow:0 0 0 2px var(--ink),3px 3px 0 2px var(--ink)}');
    var el = document.getElementById('anima-look-css') || document.createElement('style');
    el.id = 'anima-look-css';
    el.textContent = css.join('\n');
    if (!el.parentNode) document.head.appendChild(el);
  }

  // ============================================================
  // 字體
  // ============================================================
  var loadedFonts = {};
  function loadFonts(t) {
    [t.font, t.display].forEach(function (id) {
      if (!id || loadedFonts[id]) return;
      var href = AT.fontHref(id);
      loadedFonts[id] = true;
      if (!href) return;
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-anf', id);
      document.head.appendChild(l);
    });
  }

  // ============================================================
  // 背景動態特效
  // ============================================================
  var PI2 = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function heartPath(g, s) { g.beginPath(); g.moveTo(0, s * 0.35); g.bezierCurveTo(-s * 1.1, -s * 0.3, -s * 0.45, -s * 1.05, 0, -s * 0.45); g.bezierCurveTo(s * 0.45, -s * 1.05, s * 1.1, -s * 0.3, 0, s * 0.35); g.closePath(); }
  function sparklePath(g, s) { g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.12, -s * 0.12, s, 0); g.quadraticCurveTo(s * 0.12, s * 0.12, 0, s); g.quadraticCurveTo(-s * 0.12, s * 0.12, -s, 0); g.quadraticCurveTo(-s * 0.12, -s * 0.12, 0, -s); g.closePath(); }
  function petalPath(g, s) { g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.7, s * 0.7, 0, s); g.bezierCurveTo(-s * 0.7, s * 0.7, -s * 0.9, -s * 0.6, 0, -s); g.closePath(); }
  function leafPath(g, s) { g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.9, s, 0); g.quadraticCurveTo(0, s * 0.9, -s, 0); g.closePath(); }
  var KIND = {
    sparkle: { n: 1, init: function (p, W, H) { p.x = rnd(0, W); p.y = rnd(0, H); p.s = rnd(3, 7); p.ph = rnd(0, PI2); p.v = rnd(0.6, 1.4); p.dx = rnd(-4, 4); },
      step: function (p, dt, W, H) { p.ph += dt * p.v * 2; p.x += p.dx * dt; if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10; },
      draw: function (g, p) { var k = 0.5 + 0.5 * Math.sin(p.ph); g.globalAlpha = 0.15 + 0.6 * k; g.save(); g.translate(p.x, p.y); g.scale(0.5 + k * 0.6, 0.5 + k * 0.6); sparklePath(g, p.s); g.fill(); g.restore(); } },
    stars: { n: 1.6, init: function (p, W, H) { p.x = rnd(0, W); p.y = rnd(0, H); p.s = rnd(0.7, 1.8); p.ph = rnd(0, PI2); p.v = rnd(0.5, 1.6); },
      step: function (p, dt) { p.ph += dt * p.v * 1.6; },
      draw: function (g, p) { var k = 0.5 + 0.5 * Math.sin(p.ph); g.globalAlpha = 0.2 + 0.7 * k; g.beginPath(); g.arc(p.x, p.y, p.s, 0, PI2); g.fill(); if (p.s > 1.5 && k > 0.8) { g.globalAlpha = (k - 0.8) * 2; g.fillRect(p.x - p.s * 4, p.y - 0.4, p.s * 8, 0.8); g.fillRect(p.x - 0.4, p.y - p.s * 4, 0.8, p.s * 8); } } },
    hearts: { n: 0.8, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : H + 20; p.s = rnd(5, 10); p.v = rnd(14, 30); p.ph = rnd(0, PI2); },
      step: function (p, dt, W, H) { p.y -= p.v * dt; p.ph += dt * 1.6; if (p.y < -20) { p.y = H + 20; p.x = rnd(0, W); } },
      draw: function (g, p, H) { g.globalAlpha = Math.min(0.55, Math.max(0, p.y / H) * 0.7); g.save(); g.translate(p.x + Math.sin(p.ph) * 10, p.y); heartPath(g, p.s); g.fill(); g.restore(); } },
    snow: { n: 1.3, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : -10; p.s = rnd(1.2, 3.4); p.v = rnd(18, 42); p.ph = rnd(0, PI2); },
      step: function (p, dt, W, H) { p.y += p.v * dt; p.ph += dt; if (p.y > H + 10) { p.y = -10; p.x = rnd(0, W); } },
      draw: function (g, p) { g.globalAlpha = 0.65; g.beginPath(); g.arc(p.x + Math.sin(p.ph) * 12, p.y, p.s, 0, PI2); g.fill(); } },
    petals: { n: 0.9, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : -14; p.s = rnd(4, 7); p.v = rnd(20, 40); p.r = rnd(0, PI2); p.vr = rnd(-1.5, 1.5); p.ph = rnd(0, PI2); },
      step: function (p, dt, W, H) { p.y += p.v * dt; p.x += Math.sin(p.ph) * 18 * dt; p.ph += dt * 1.2; p.r += p.vr * dt; if (p.y > H + 14) { p.y = -14; p.x = rnd(0, W); } },
      draw: function (g, p) { g.globalAlpha = 0.7; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(p.ph * 1.7))); petalPath(g, p.s); g.fill(); g.restore(); } },
    leaves: { n: 0.7, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : -16; p.s = rnd(5, 9); p.v = rnd(22, 40); p.r = rnd(0, PI2); p.vr = rnd(-2, 2); p.ph = rnd(0, PI2); },
      step: function (p, dt, W, H) { p.y += p.v * dt; p.x += Math.sin(p.ph) * 24 * dt; p.ph += dt; p.r += p.vr * dt; if (p.y > H + 16) { p.y = -16; p.x = rnd(0, W); } },
      draw: function (g, p) { g.globalAlpha = 0.7; g.save(); g.translate(p.x, p.y); g.rotate(p.r); leafPath(g, p.s); g.fill(); g.restore(); } },
    bubbles: { n: 0.9, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : H + 16; p.s = rnd(3, 10); p.v = rnd(16, 34); p.ph = rnd(0, PI2); },
      step: function (p, dt, W, H) { p.y -= p.v * dt; p.ph += dt * 1.4; if (p.y < -16) { p.y = H + 16; p.x = rnd(0, W); } },
      draw: function (g, p) { var x = p.x + Math.sin(p.ph) * 6; g.globalAlpha = 0.5; g.lineWidth = 1.2; g.beginPath(); g.arc(x, p.y, p.s, 0, PI2); g.stroke(); g.globalAlpha = 0.6; g.beginPath(); g.arc(x - p.s * 0.35, p.y - p.s * 0.35, p.s * 0.22, 0, PI2); g.fill(); } },
    rain: { n: 1.4, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : -20; p.l = rnd(8, 16); p.v = rnd(260, 420); },
      step: function (p, dt, W, H) { p.y += p.v * dt; p.x -= p.v * 0.12 * dt; if (p.y > H + 20) { p.y = -20; p.x = rnd(0, W + 40); } },
      draw: function (g, p) { g.globalAlpha = 0.28; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + p.l * 0.12, p.y - p.l); g.stroke(); } },
    notes: { n: 0.6, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : H + 20; p.s = rnd(12, 18); p.v = rnd(16, 28); p.ph = rnd(0, PI2); p.c = Math.random() < 0.5 ? '♪' : '♫'; },
      step: function (p, dt, W, H) { p.y -= p.v * dt; p.ph += dt * 1.3; if (p.y < -20) { p.y = H + 20; p.x = rnd(0, W); } },
      draw: function (g, p, H) { g.globalAlpha = Math.min(0.55, Math.max(0, p.y / H) * 0.8); g.font = p.s + 'px serif'; g.fillText(p.c, p.x + Math.sin(p.ph) * 10, p.y); } },
    confetti: { n: 1.1, init: function (p, W, H, first) { p.x = rnd(0, W); p.y = first ? rnd(0, H) : -10; p.w = rnd(4, 7); p.h = rnd(2, 4); p.v = rnd(30, 60); p.r = rnd(0, PI2); p.vr = rnd(-4, 4); p.k = Math.floor(rnd(0, 5)); },
      step: function (p, dt, W, H) { p.y += p.v * dt; p.r += p.vr * dt; if (p.y > H + 10) { p.y = -10; p.x = rnd(0, W); } },
      draw: function (g, p, H, cols) { g.globalAlpha = 0.75; g.fillStyle = cols[p.k % cols.length]; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.r * 1.3)); g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); } },
    fireflies: { n: 0.6, init: function (p, W, H) { p.x = rnd(0, W); p.y = rnd(H * 0.2, H); p.s = rnd(1.5, 3); p.a = rnd(0, PI2); p.v = rnd(8, 18); p.ph = rnd(0, PI2); },
      step: function (p, dt, W, H) { p.a += rnd(-1, 1) * dt * 2; p.x += Math.cos(p.a) * p.v * dt; p.y += Math.sin(p.a) * p.v * dt; p.ph += dt * 2; if (p.x < 0 || p.x > W) p.a = Math.PI - p.a; if (p.y < 0 || p.y > H) p.a = -p.a; },
      draw: function (g, p) { var k = 0.5 + 0.5 * Math.sin(p.ph); g.globalAlpha = 0.25 + 0.6 * k; var gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * 5); gr.addColorStop(0, g.fillStyle); gr.addColorStop(1, 'rgba(0,0,0,0)'); var old = g.fillStyle; g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, p.s * 5, 0, PI2); g.fill(); g.fillStyle = old; } }
  };
  var COUNT = { low: 9, mid: 16, high: 26 };
  /** 一個 canvas 一個特效引擎（App 背景一個、預覽一個） */
  function makeFx(canvas) {
    var g = canvas.getContext('2d'), parts = [], kind = null, raf = 0, last = 0, W = 0, H = 0, color = '#fff', cols = [], q = 'mid', skip = false, on = false, paused = false;
    function size() {
      var r = canvas.parentNode ? canvas.parentNode.getBoundingClientRect() : null;
      var w = canvas.offsetWidth || (r && r.width) || 390, h = canvas.offsetHeight || (r && r.height) || 844;
      var dpr = Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'mid' ? 1.5 : 1);
      W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function frame(ts) {
      raf = 0;
      if (!on || paused) return;
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
      skip = !skip;
      if (q !== 'low' || !skip) {
        g.clearRect(0, 0, W, H);
        g.fillStyle = color; g.strokeStyle = color;
        for (var i = 0; i < parts.length; i++) { kind.step(parts[i], q === 'low' ? dt * 2 : dt, W, H); g.fillStyle = color; g.strokeStyle = color; kind.draw(g, parts[i], H, cols); }
        g.globalAlpha = 1;
      }
      raf = requestAnimationFrame(frame);
    }
    function stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; g.clearRect(0, 0, W || canvas.width, H || canvas.height); canvas.hidden = true; }
    return {
      set: function (t, opt) {
        opt = opt || {};
        var type = t && t.fx;
        q = opt.quality || 'mid';
        if (!type || type === 'none' || !KIND[type] || opt.off) { stop(); kind = null; return; }
        canvas.hidden = false;
        size();
        kind = KIND[type];
        color = t.dark ? (type === 'rain' ? '#DDE6FF' : '#FFFFFF') : (type === 'snow' ? '#FFFFFF' : t.decoColor || t.petal);
        if (!t.dark && (type === 'sparkle' || type === 'stars')) color = t.accent;
        if (t.dark && (type === 'hearts' || type === 'petals' || type === 'leaves' || type === 'fireflies')) color = type === 'fireflies' ? '#FFF3A6' : AT.mix(t.petal, '#FFFFFF', 0.25);
        cols = [t.accent, t.petal, '#FFD23F', '#7ED6FF', '#FF8FB1'];
        var n = Math.round(COUNT[q] * kind.n * (opt.scale || 1));
        parts = [];
        for (var i = 0; i < n; i++) { var p = {}; kind.init(p, W, H, true); parts.push(p); }
        on = true; last = 0;
        if (!raf) raf = requestAnimationFrame(frame);
      },
      pause: function (v) { paused = !!v; if (!paused && on && !raf) { last = 0; raf = requestAnimationFrame(frame); } },
      stop: stop,
      resize: function () { if (on) size(); }
    };
  }

  // ============================================================
  // 按鍵音效（只在使用者打開「按鍵音效」時發聲）
  // ============================================================
  var actx = null;
  function sound(type) {
    if (!type) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var t0 = actx.currentTime, out = actx.createGain();
      out.gain.value = 0.0001; out.connect(actx.destination);
      var tone = function (f0, f1, dur, shape, at, vol) {
        var o = actx.createOscillator(), gg = actx.createGain();
        o.type = shape; o.frequency.setValueAtTime(f0, t0 + at); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
        gg.gain.setValueAtTime(0.0001, t0 + at); gg.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.008); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
        o.connect(gg); gg.connect(actx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.02);
      };
      if (type === 'pop') tone(620, 280, 0.09, 'sine', 0, 0.08);
      else if (type === 'chime') { tone(1318, 0, 0.32, 'sine', 0, 0.05); tone(1976, 0, 0.26, 'sine', 0.05, 0.03); }
      else if (type === 'tick') tone(2200, 1400, 0.03, 'square', 0, 0.025);
      else if (type === 'blip') { tone(440, 880, 0.06, 'square', 0, 0.03); }
    } catch (e) { /* 沒有聲音也沒關係 */ }
  }

  // ============================================================
  // 套用到 App
  // ============================================================
  var appFx = null, mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced(look) { return !!(look.reduce || (mq && mq.matches)); }
  function apply(root, t, look) {
    var v = AT.vars(t);
    Object.keys(v).forEach(function (k) { root.style.setProperty(k, v[k]); });
    root.setAttribute('data-mat', t.mat); root.setAttribute('data-nav', t.nav); root.setAttribute('data-btn', t.btn);
    root.setAttribute('data-frame', t.frame); root.setAttribute('data-music', t.music);
    root.setAttribute('data-deco', t.motifs && t.motifs.length ? 'on' : 'none');
    root.setAttribute('data-dark', t.dark ? '1' : '0');
    root.setAttribute('data-q', look.power ? 'low' : look.quality);
    root.classList.toggle('lk-reduce', reduced(look));
    root.classList.toggle('lk-power', !!look.power);
    root.removeAttribute('data-theme');
    try { document.body.style.background = t.paper; document.documentElement.style.background = t.paper; } catch (e) {}
    loadFonts(t);
    if (!appFx) {
      var cv = document.createElement('canvas');
      cv.className = 'fxl'; cv.setAttribute('aria-hidden', 'true');
      var bg = root.querySelector('.bgl');
      root.insertBefore(cv, bg ? bg.nextSibling : root.firstChild);
      appFx = makeFx(cv);
    }
    appFx.set(t, { quality: look.power ? 'low' : look.quality, off: look.power || reduced(look) });
  }
  document.addEventListener('visibilitychange', function () { if (appFx) appFx.pause(document.hidden); });

  // ============================================================
  // 預覽縮圖：縮小的小窩主頁
  // ============================================================
  var DECO = [[7, 16, 26, -14, 1], [40, 24, 15, 12, 2], [74, 12, 22, 10, 2], [88, 46, 30, -8, 1], [60, 62, 14, 22, 1]];
  function decoHtml(cls) {
    return DECO.map(function (d) { return '<i class="' + cls + (d[4] === 2 ? ' b' : '') + '" style="left:' + d[0] + '%;top:' + d[1] + '%;width:' + d[2] + 'px;height:' + d[2] + 'px;--r:' + d[3] + 'deg"></i>'; }).join('');
  }
  /** 主題 → 預覽 HTML。o.w：寬度（px），o.name：顯示名字 */
  function mock(t, o) {
    o = o || {};
    var w = o.w || 120, k = w / 390, v = AT.vars(t);
    var st = Object.keys(v).map(function (n) { return n + ':' + v[n]; }).join(';') + ';--mks:' + k.toFixed(4) + ';width:' + w + 'px';
    var nm = esc(o.name || '小窩主人');
    var inner = '<div class="mk-in">' +
      '<div class="mk-bg"></div>' +
      '<div class="mk-top"><span class="mk-ib"></span><b>anima<i>.</i></b><span class="mk-ib"></span></div>' +
      '<div class="mk-cover">' + decoHtml('mk-dc') + '</div>' +
      '<div class="mk-who"><span class="mk-avf"><span class="mk-ava"></span></span><span class="mk-nm"><b>' + nm + '</b><small>@anima_home</small></span></div>' +
      '<p class="mk-bio">今天也在小窩裡收集喜歡的東西</p>' +
      '<div class="mk-stks"><span style="--r:-3deg">推し</span><span style="--r:2deg">原創 OC</span><span style="--r:-1deg">谷子</span></div>' +
      '<div class="mk-row"><span class="mk-btn p">布置小窩</span><span class="mk-btn">分享</span></div>' +
      '<div class="mk-h"><i></i>正在聽</div>' +
      '<div class="mkc mk-tk"><div class="l"><b>夜に駆ける</b><small>YOASOBI</small></div><div class="r"><span></span></div></div>' +
      '<div class="mk-h"><i></i>收藏精選</div>' +
      '<div class="mk-cards"><div class="mkc"><span></span><b></b></div><div class="mkc"><span></span><b></b></div><div class="mkc"><span></span><b></b></div></div>' +
      '<div class="mk-nav"><i class="on"></i><i></i><i></i><i></i><i></i></div>' +
      '</div>';
    return '<div class="mk' + (o.cls ? ' ' + o.cls : '') + '" style="' + esc(st) + '" data-m="' + t.mat + '" data-f="' + t.frame + '" data-n="' + t.nav + '" data-b="' + t.btn + '" data-mu="' + t.music + '" data-dk="' + (t.motifs && t.motifs.length ? 'on' : 'none') + '" data-dark="' + (t.dark ? 1 : 0) + '" aria-hidden="true">' + inner + '</div>';
  }

  genCss();
  window.AnimaLook = { pauseApp: function (v) { if (appFx) appFx.pause(!!v); }, DEF: DEF, norm: norm, byId: byId, active: active, activeId: activeId, validId: validId, apply: apply, mock: mock, loadFonts: loadFonts, makeFx: makeFx, sound: sound, decoHtml: decoHtml, reduced: reduced, MAT: MAT, FR: FR };
})();
