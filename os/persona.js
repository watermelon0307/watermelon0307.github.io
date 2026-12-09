/* PERSONA PERFUMERY 人格香水工坊（os/Persona.html）
 * 不用重新創角色：在保留外貌、身世、記憶、身份與說話習慣的前提下，把性格包調成一瓶「人格香水」，存成這位角色的人格存檔，一鍵切換。
 * - 資料與演算：../yw-persona.js（window.YWPersona）；配方存在 localStorage「warmth.persona.v1」
 * - 套用中的配方由外殼的聊天提示詞讀（index.app.js 的 ywPersonaP／ywPersonaG），下一則回覆就生效
 * - 從聊天資料卡進來：sessionStorage「warmth.persona.char」＝角色 id（os/char-plus.js 寫）
 * - 人格試香：POST /api/ai/design（用你目前的 AI 設定；官方模型照聊天計費），同一句話比較原本的 TA 和套用配方後的 TA
 * - 商店：內測期間全部開放、不扣虹幣，價格只是標示
 * - 調香流程：挑空瓶（36 款、容量、玻璃）→ 從香精櫃挑香精 → 滴管滴進瓶裡（長按吸取、拖到瓶口放開）→ 搖勻 → 試香 → 封瓶台換外觀、命名封瓶 → 套用到角色（原始人格永遠保留）
 * - 3D：persona-3d.js（開不了 WebGL 就用 persona-bottles.js 的 2D 瓶子）；列表裡的小瓶子是 3D 畫布拍下來的
 * - 音效是 WebAudio 即時合成的（玻璃、滴落、吸取、拔塞、搖晃、噴霧、木桌），開關存在 localStorage「warmth.persona.sfx」；手機會輕輕震動 */
(function () {
  'use strict';
  var W = window.WOS, P = window.YWPersona, B = window.PSBottles;
  var root = document.getElementById('psroot'), view = document.getElementById('psview'), tabsEl = document.getElementById('pstabs');
  var sheetWrap = document.getElementById('pssheet'), toastEl = document.getElementById('pstoast'), whoEl = document.getElementById('pswho');
  if (!root || !W || !P || !B) return;

  var TABS = [['mix', '調香台'], ['cab', '收藏櫃'], ['dex', '香精庫'], ['recipes', '配方'], ['shop', '商店']];
  var ROLES = ['主香', '副香', '輔香', '點綴', '微量'];
  var MODES = [['simple', '簡易', 3], ['adv', '進階', 5], ['expert', '專家', 5]];
  var LAYERS = [['mask', '表人格 MASK', '公開場合、社群、初次見面時的樣子'], ['core', '內在人格 CORE', '私下的思考、興趣、日記風格'], ['shadow', '隱藏劇情人格 SHADOW', '只在病嬌模式等指定劇情裡出現']];
  var STEPS = [['s-bottle', '空瓶'], ['s-ess', '香精'], ['s-drop', '滴管'], ['s-mix', '搖勻'], ['s-test', '試香'], ['s-seal', '封瓶'], ['s-apply', '套用']];
  var THEMES = [['cream', '奶油白'], ['goth', '黑粉哥德'], ['aqua', '水色界隈'], ['forest', '森林魔女'], ['star', '星空魔法']];
  // 介面風格：[id, 名字, 說明, 頁面外框底色, 是不是暗色]；id 跟場景同名，換介面時場景一起換
  var SKINS = [['goth', '黑粉哥德', '暗色 · 黑絲絨配玫瑰粉、玫瑰金框', '#120A0F', 1], ['star', '星空魔法', '暗色 · 午夜藍、金色星塵', '#0A0C24', 1], ['forest', '森林魔女', '暗色 · 苔綠、黃銅、珊瑚紅', '#0E1611', 1],
    ['cream', '奶油白', '亮色 · 象牙白洛可可、描金框', '#FBEFEA', 0], ['aqua', '水色界隈', '亮色 · 天空藍、薰衣草、銀框', '#E8F3FA', 0]];
  var CTABS = [['bottle', '瓶身'], ['glass', '材質'], ['cap', '瓶蓋'], ['deco', '裝飾'], ['liq', '液體'], ['fx', '特效'], ['tag', '標籤'], ['finish', '金屬']];
  var THUMB_TR = { 1: ['B05', 'A05', 'B01'], 2: ['C14', 'B10', 'A02'], 3: ['E07', 'D06', 'D05'], 4: ['E12', 'C01', 'E06'], 5: ['A07', 'B10', 'B05'], 6: ['D01', 'D13', 'D05'] };
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function skinOf(k) { return SKINS.filter(function (x) { return x[0] === k; })[0]; }
  var UI0 = ls('warmth.persona.ui', 'goth'); if (!skinOf(UI0)) UI0 = 'goth';
  var S = { chars: [], cid: '', tab: 'mix', rc: P.blank(), slotId: '', slotName: '', dirty: false, dex: 'A', q: '', open: {}, pv: null, pvBusy: false, pvLine: '今天下雨了，你在做什麼？',
    mixed: false, sfx: ls('warmth.persona.sfx', '1') !== '0', ui: UI0, theme: ls('warmth.persona.theme', UI0), stab: 'bottle', bser: 0, fam: '', famView: false, cab: null, thumbs: {} };
  if (!THEMES.some(function (t) { return t[0] === S.theme; })) S.theme = UI0;
  applySkin(UI0);

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2400); }
  function charOf(id) { for (var i = 0; i < S.chars.length; i++) if (S.chars[i].id === id) return S.chars[i]; return null; }
  function cur() { return charOf(S.cid); }
  function avatarHtml(c, cls) { var src = c && (c.avatar || (c.data && c.data.avatar)); return '<span class="' + (cls || 'ps-av') + '">' + (src ? '<img src="' + esc(src) + '" alt="">' : esc((c && c.name || '？').slice(0, 1))) + '</span>'; }
  function limit() { for (var i = 0; i < MODES.length; i++) if (MODES[i][0] === S.rc.mode) return MODES[i][2]; return 3; }
  function packChip(id, extra) { var p = P.PACK[id]; return '<i class="ps-dot" style="background:' + P.packColor(id) + '"></i>' + esc(p ? p.n : id) + (extra || ''); }
  function fmt(t) { var d = new Date(t), z = function (n) { return (n < 10 ? '0' : '') + n; }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function touch() { S.dirty = true; S.pv = null; }
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function noteName(k) { for (var i = 0; i < P.NOTES.length; i++) if (P.NOTES[i].id === k) return P.NOTES[i].n; return ''; }
  function famOf(id) { var f = P.familyOf(id); for (var i = 0; i < P.FAMILIES.length; i++) if (P.FAMILIES[i].id === f) return P.FAMILIES[i]; return P.FAMILIES[0]; }
  function copy(text, ok) {
    var done = function () { toast(ok || '已複製'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, fallback); return; } } catch (e) { /* 往下 */ }
    fallback();
    function fallback() { var t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('複製不了，請長按選取'); } t.remove(); }
  }

  // ---------- 音效與震動（WebAudio 即時合成，不載入音檔） ----------
  var SFX = (function () {
    var ac = null, nb = null;
    function ctx() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
    function noise(c) { if (nb) return nb; nb = c.createBuffer(1, c.sampleRate, c.sampleRate); var d = nb.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return nb; }
    function tone(c, t, f0, f1, dur, peak, type) {
      var o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    function hiss(c, t, dur, peak, type, f0, f1, q) {
      var s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise(c); fl.type = type; fl.Q.value = q || 1; fl.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.03, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
    }
    var LIB = {
      clink: function (c, t) { tone(c, t, 2637, 2637, 0.6, 0.08); tone(c, t, 3951, 3951, 0.45, 0.05); tone(c, t + 0.004, 5274, 5274, 0.25, 0.025); },
      drip: function (c, t) { tone(c, t, 1500, 420, 0.09, 0.16); tone(c, t + 0.035, 900, 600, 0.07, 0.06); hiss(c, t, 0.05, 0.02, 'bandpass', 2400, 1800, 3); },
      sip: function (c, t) { hiss(c, t, 0.26, 0.06, 'bandpass', 380, 1500, 4); tone(c, t + 0.12, 620, 980, 0.08, 0.04); },
      pop: function (c, t) { hiss(c, t, 0.06, 0.12, 'lowpass', 2200, 900, 1); tone(c, t, 240, 90, 0.14, 0.14); },
      shake: function (c, t) { for (var i = 0; i < 7; i++) { var f = 500 + Math.random() * 500; hiss(c, t + i * 0.13, 0.16, 0.05, 'lowpass', f, f * 0.5, 2); tone(c, t + i * 0.13 + 0.05, 700 + Math.random() * 400, 400, 0.06, 0.02); } },
      spray: function (c, t) { hiss(c, t, 0.5, 0.07, 'highpass', 3200, 4200, 0.7); },
      knock: function (c, t) { tone(c, t, 170, 120, 0.09, 0.14, 'triangle'); hiss(c, t, 0.03, 0.05, 'lowpass', 700, 400, 1); }
    };
    return {
      play: function (n, delay) { if (!S.sfx || !LIB[n]) return; var c = ctx(); if (!c) return; try { LIB[n](c, c.currentTime + (delay || 0)); } catch (e) { /* 略過 */ } },
      unlock: function () { if (S.sfx) ctx(); }
    };
  })();
  function buzz(p) { try { if (S.sfx && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 略過 */ } }

  // ---------- 角色 ----------
  function loadChars() {
    return W.api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r)) || [];
      S.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    }, function () { S.chars = []; });
  }
  function pickChar(id) {
    S.cid = id; try { sessionStorage.setItem('warmth.persona.char', id); } catch (e) { /* 略過 */ }
    var a = P.store.active(id);
    if (a) { S.rc = P.norm(a.recipe); S.slotId = a.id; S.slotName = a.name; } else { var m = S.rc.mode; S.rc = P.blank(); S.rc.mode = m; S.slotId = ''; S.slotName = ''; }
    S.dirty = false; S.pv = null; S.mixed = !!a; paintWho();
  }
  function paintWho() { var c = cur(); whoEl.innerHTML = c ? avatarHtml(c, 'ps-av sm') + '<span>' + esc(c.name) + '</span>' : '<span>選角色</span>'; }

  // ---------- 外框 ----------
  function paintTabs() { tabsEl.innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-a="tab" data-k="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join(''); }
  function render(keep) {
    var y = view.scrollTop; paintTabs();
    var h = { mix: vMix, cab: vCab, dex: vDex, recipes: vRecipes, shop: vShop }[S.tab]();
    view.innerHTML = '<div class="ps-in' + (keep ? ' still' : '') + '">' + h + '</div>';
    if (keep) view.scrollTop = y; else view.scrollTop = 0;
    if (stageEl.hidden) mount3d();
    fillThumbs(view);
  }

  // ---------- 香水瓶：2D 小圖與 3D 拍的小圖 ----------
  function bottle(rc, size) { return B.svg(P, rc, size === true ? 'big' : size || 'mid'); }
  function thumbRc(id, glass) { var s = B.info(id).s.id; return P.norm({ bottle: id, glass: glass || B.DEF[id].g, finish: S.rc.finish, retain: 40, vol: 20, traits: THUMB_TR[s].map(function (x) { return { id: x, w: 33, d: 4 }; }) }); }
  // data-thumb 的格子：先放 2D 的，3D 拍好就換成圖片
  function thumbBox(key, rc, w, h, opt, cls) {
    S.thumbs[key] = { rc: rc, w: w, h: h, opt: opt || {} };
    var url = has3d() && window.PS3D.cached(key);
    return '<span class="ps-bimg ' + (cls || '') + '" data-thumb="' + esc(key) + '"' + (url ? ' data-done="1"' : '') + '>' + (url ? '<img alt="" src="' + url + '">' : bottle(rc, 'sm')) + '</span>';
  }
  function bottleThumb(id, glass, cls) { var g = glass || B.DEF[id].g; return thumbBox('b:' + id + ':' + g + ':' + S.rc.finish, thumbRc(id, g), 200, 260, {}, cls); }
  function fillThumbs(scope) {
    if (!has3d() || !scope) return;
    var items = [];
    scope.querySelectorAll('[data-thumb]:not([data-done])').forEach(function (el) { var k = el.getAttribute('data-thumb'), t = S.thumbs[k]; if (t) items.push({ key: k, rc: t.rc, w: t.w, h: t.h, opt: t.opt }); });
    if (!items.length) return;
    window.PS3D.thumbs(items, function (key, url) {
      if (!url) return;
      root.querySelectorAll('[data-thumb]').forEach(function (e) { if (e.getAttribute('data-thumb') === key && !e.getAttribute('data-done')) { e.innerHTML = '<img alt="" src="' + url + '">'; e.setAttribute('data-done', '1'); } });
    });
  }

  // ---------- 3D 香水 ----------
  var V3D = 'persona-3d.js?v=20261209d';
  function has3d() { return !!(window.PS3D && window.PS3D.ok); }
  function stageOpt() { var c = cur(); return { tag: true, sign: S.rc.tag.sign && c ? c.name : '' }; }
  function mount3d() {
    if (!has3d()) return;
    var inStage = !stageEl.hidden, el = inStage ? stageEl.querySelector('[data-3d]') : view.querySelector('[data-3d]');
    if (!el) { window.PS3D.detach(); return; }
    window.PS3D.set(S.rc, inStage ? stageOpt() : { tag: false }); window.PS3D.attach(el);
  }
  function set3d() { if (has3d()) window.PS3D.set(S.rc, stageEl.hidden ? { tag: false } : stageOpt()); }
  function load3d() {
    try {
      import('./' + V3D).then(function () { if (has3d()) { mount3d(); fillThumbs(view); if (!stageEl.hidden) { paintStage(); } } }, function (e) { console.warn('[persona] 3D 香水載入失敗，用 2D', e); });
    } catch (e) { /* 不支援動態載入：留在 2D */ }
  }
  document.addEventListener('ps3d-lost', function () { render(true); if (!stageEl.hidden) paintStage(); });
  document.addEventListener('ps3d-drop', function () { SFX.play('drip'); buzz(8); var b = root.querySelector('[data-live="capb"]'); if (b) { b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); } });
  document.addEventListener('ps3d-cork', function (e) { SFX.play('pop'); buzz(14); root.querySelectorAll('[data-a="cork"]').forEach(function (b) { b.setAttribute('aria-pressed', String(!!(e.detail && e.detail.open))); }); });

  // ---------- 調香步驟 ----------
  function stepDone() {
    var rc = S.rc, st = P.store.of(S.cid);
    return { 's-bottle': true, 's-ess': rc.traits.length > 0, 's-drop': P.dropsTotal(rc) > 0 || (rc.traits.length > 0 && !P.hasDrops(rc)), 's-mix': S.mixed, 's-test': !!S.pv, 's-seal': !!S.slotId && !S.dirty, 's-apply': !!S.slotId && !S.dirty && st.active === S.slotId };
  }
  function stepsHtml() {
    var d = stepDone(), now = -1;
    STEPS.forEach(function (s, i) { if (now < 0 && !d[s[0]]) now = i; });
    return '<nav class="ps-steps" aria-label="調香步驟" data-live="steps">' + STEPS.map(function (s, i) {
      return '<button type="button" data-a="step" data-k="' + s[0] + '" class="' + (d[s[0]] ? 'done' : '') + (i === now ? ' now' : '') + '"' + (i === now ? ' aria-current="step"' : '') + '><i>' + (d[s[0]] ? '✓' : i + 1) + '</i>' + s[1] + '</button>';
    }).join('') + '</nav>';
  }

  // ---------- 調香台 ----------
  function labNo() { var st = P.store.of(S.cid), i = -1; st.slots.forEach(function (s, k) { if (s.id === S.slotId) i = k; }); return ('00' + ((i < 0 ? st.slots.length : i) + 1)).slice(-3); }
  var vid = 0;
  function vialSvg(c) {
    var k = 'pv' + (++vid);
    return '<svg class="ps-vsvg" viewBox="0 0 40 64" aria-hidden="true"><defs><linearGradient id="' + k + 'l" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".32" stop-color="' + c + '"/><stop offset="1" stop-color="' + c + '" stop-opacity=".82"/></linearGradient>' +
      '<linearGradient id="' + k + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF3CC"/><stop offset=".5" stop-color="#D6AC5C"/><stop offset="1" stop-color="#94681F"/></linearGradient></defs>' +
      '<path d="M15.5 9h9v8.5c7.5 2.6 11.5 8.6 11.5 16.5v19.5c0 4.2-3 6.5-6.5 6.5h-19C7 60 4 57.7 4 53.5V34c0-7.9 4-13.9 11.5-16.5z" fill="rgba(255,255,255,.66)" stroke="rgba(150,105,115,.5)" stroke-width="1"/>' +
      '<path d="M5.4 33.5c4.6-1.6 9.6 1.6 14.6 0s10-1.6 14.6 0v20c0 3.2-2.3 5.1-5.1 5.1H10.5c-2.8 0-5.1-1.9-5.1-5.1z" fill="url(#' + k + 'l)"/>' +
      '<path d="M5.6 33.6c4.6-1.6 9.6 1.6 14.4 0s9.8-1.6 14.4 0" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".9"/>' +
      '<rect x="12.5" y="43" width="15" height="8.5" rx="1.6" fill="#FFFBF2" fill-opacity=".92" stroke="#C9A15A" stroke-width=".7"/><path d="M15.5 47.2h9" stroke="#C9A15A" stroke-width=".6"/>' +
      '<path d="M8.6 36.5v14" stroke="#fff" stroke-opacity=".85" stroke-width="2" stroke-linecap="round"/><path d="M17.2 11.5v5" stroke="#fff" stroke-opacity=".7" stroke-width="1.1" stroke-linecap="round"/>' +
      '<rect x="14" y="7" width="12" height="3.2" rx="1" fill="url(#' + k + 'g)"/><path d="M15 1.5h10c.8 0 1.4.6 1.4 1.4V7H13.6V2.9c0-.8.6-1.4 1.4-1.4z" fill="url(#' + k + 'g)" stroke="#94681F" stroke-width=".5"/></svg>';
  }
  // 容量圓環：每種香精佔幾滴就畫多長
  function ringBg() {
    var rc = S.rc, d = P.dropsOf(rc), a = 0, seg = [];
    rc.traits.forEach(function (t, i) { if (!d[i]) return; var b = a + d[i] / rc.vol * 100; seg.push(P.packColor(t.id) + ' ' + a.toFixed(2) + '% ' + b.toFixed(2) + '%'); a = b; });
    seg.push('rgba(188,144,71,.16) ' + a.toFixed(2) + '% 100%');
    return 'conic-gradient(' + seg.join(',') + ')';
  }
  function capBadge() { var rc = S.rc, n = sum(P.dropsOf(rc)); return '<i class="ps-ring" style="background:' + ringBg() + '"></i><span class="ps-capn"><small>香精</small><b>' + n + '</b><em>/ ' + rc.vol + ' 滴</em></span>'; }
  // 一排小水滴：滴了幾滴就有幾顆有顏色；新滴進去的那幾顆會掉下來
  var lastN = -1;
  function meterHtml() {
    var rc = S.rc, d = P.dropsOf(rc), n = sum(d), cols = [], h = '';
    rc.traits.forEach(function (t, i) { for (var k = 0; k < d[i]; k++) cols.push(P.packColor(t.id)); });
    for (var j = 0; j < rc.vol; j++) {
      var on = j < cols.length, nw = on && lastN >= 0 && j >= lastN;
      h += '<i' + (on ? ' class="f' + (nw ? ' new' : '') + '" style="--c:' + cols[j] + (nw ? ';animation-delay:' + ((j - lastN) * 0.17).toFixed(2) + 's' : '') + '"' : '') + '></i>';
    }
    lastN = n;
    return '<div class="ps-drops" role="img" aria-label="香精容量 ' + n + ' / ' + rc.vol + ' 滴">' + h + '</div><p class="ps-dcap"><span>CAPACITÉ · 香精容量</span><b>' + n + ' / ' + rc.vol + ' 滴</b><span>' + (n >= rc.vol ? '瓶子滿了' : '還能滴 ' + (rc.vol - n) + ' 滴') + '</span></p>';
  }
  function rackHtml() {
    var rc = S.rc, d = P.dropsOf(rc);
    return rc.traits.map(function (t, i) {
      var c = P.packColor(t.id);
      return '<div class="ps-vialw" style="--c:' + c + '"><button type="button" class="ps-vial" data-vial="' + i + '" aria-label="' + esc(P.scentOf(t.id)) + '：輕點滴一滴，長按吸取後拖到瓶口">' + vialSvg(c) + '</button><b>' + esc(P.scentOf(t.id)) + '</b><small data-live="dv' + i + '">' + d[i] + ' 滴 · ' + t.w + '%</small></div>';
    }).join('') + (rc.traits.length < limit() ? '<button type="button" class="ps-vialw add" data-a="pick" data-k="traits"><span class="ps-vial"><i>' + svg('M12 5v14M5 12h14') + '</i></span><b>加香精</b><small>香精櫃</small></button>' : '');
  }
  var IC = {
    cork: 'M9 3h6v5H9zM8 8h8l-1 4H9zM12 12v3', shake: 'M7 4l-3 3 3 3M17 14l3 3-3 3M4 7h11a5 5 0 0 1 0 10H9',
    sfxOn: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11', sfxOff: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
    theme: 'M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2', empty: 'M5 7h14M10 7V4h4v3M7 7l1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12'
  };
  function benchHtml() {
    var rc = S.rc;
    return '<section class="ps-bench" id="s-drop"><div class="ps-bh"><small>PERSONALITY LAB · No.' + labNo() + '</small><b>人格調香台</b></div>' +
      '<div class="ps-vit th-' + S.theme + '" data-pdrop><div class="ps-v3d2" data-3d="hero" data-live="bottle">' + (has3d() ? '' : bottle(rc, 'big')) + '</div>' +
      '<div class="ps-capb" data-live="capb">' + capBadge() + '</div>' +
      '<div class="ps-vtools">' + (has3d() ? '<button type="button" data-a="cork" aria-pressed="false" aria-label="拔開或蓋上瓶塞">' + svg(IC.cork) + '</button>' : '') + '<button type="button" data-a="shake" aria-label="搖一搖">' + svg(IC.shake) + '</button><button type="button" data-a="sfx" aria-pressed="' + S.sfx + '" aria-label="音效">' + svg(S.sfx ? IC.sfxOn : IC.sfxOff) + '</button><button type="button" data-a="theme" aria-label="換場景：' + esc(THEMES.filter(function (t) { return t[0] === S.theme; })[0][1]) + '">' + svg(IC.theme) + '</button></div>' +
      '</div>' +
      '<div class="ps-meter" data-live="meter">' + meterHtml() + '</div>' +
      '<div class="ps-rack" data-live="rack">' + rackHtml() + '</div>' +
      '<p class="ps-mini ps-rh">長按香精吸進滴管，拖到瓶口放開就會滴進去；輕點一下是一滴。' + (has3d() ? '<br>左右拖動可以轉瓶，點瓶蓋拔開瓶塞。' : '') + '</p>' +
      '<div class="ps-btns"><button type="button" class="ps-btn2 ico" data-a="clearDrops">' + svg(IC.empty) + '清空瓶子</button><button type="button" class="ps-btn2 ico" data-a="shake" id="s-mix">' + svg(IC.shake) + '搖一搖混合</button></div>' +
      '<label class="ps-namel"><small>NOM DU PARFUM · 香水名稱</small><input class="ps-namei" data-i="name" maxlength="24" placeholder="為這瓶香水命名" value="' + esc(rc.name) + '"></label>' +
      '<div class="ps-seg" role="group" aria-label="調香模式">' + MODES.map(function (m) { return '<button type="button" data-a="mode" data-k="' + m[0] + '" aria-pressed="' + (rc.mode === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<p class="ps-mini ps-mst">' + (rc.mode === 'simple' ? '最多三種香精，照滴數自動混合' : rc.mode === 'adv' ? '最多五種，還能調表現濃度、口癖和情緒' : '再分開設定表人格、內在人格、情境人格') + '<br>' + (S.slotId ? '正在編輯「' + esc(S.slotName) + '」' + (S.dirty ? '（有改動未封瓶）' : '') : '新的一瓶（還沒封瓶）') + '</p></section>';
  }
  function glassChips() {
    return B.GLASS.map(function (g) { return '<button type="button" class="ps-gl" role="radio" data-a="look" data-g="glass" data-k="' + g.id + '" aria-checked="' + (S.rc.glass === g.id) + '"><i style="background:linear-gradient(135deg,' + g.c[0] + ',' + g.c[1] + ')"></i>' + esc(g.n) + '</button>'; }).join('');
  }
  function flaskHtml() {
    var rc = S.rc, b = B.info(rc.bottle);
    return '<section class="ps-sec" id="s-bottle"><div class="ps-h"><b>挑選空香水瓶</b><span>36 款 · 6 個系列</span></div>' +
      '<div class="ps-flask" style="--c:' + b.s.c + '">' + bottleThumb(rc.bottle, rc.glass, 'lg') + '<div><small>' + b.id + ' · ' + esc(b.s.n) + ' ' + b.s.en + '</small><b>' + esc(b.n) + '</b><span>' + esc(b.k) + ' · ' + esc(B.find(B.GLASS, rc.glass).n) + '</span><button type="button" class="ps-btn2" data-a="bottles">換一只瓶子</button></div></div>' +
      '<div class="ps-row2"><span>容量</span><div class="ps-seg" role="group" aria-label="容量">' + P.VOLS.map(function (v) { return '<button type="button" data-a="vol" data-k="' + v + '" aria-pressed="' + (rc.vol === v) + '">' + v + ' 滴</button>'; }).join('') + '</div></div>' +
      '<h4 class="ps-gh">玻璃材質</h4><div class="ps-glasses" role="radiogroup" aria-label="玻璃材質">' + glassChips() + '</div>' +
      '<p class="ps-mini">瓶身造型不會限制人格配方：黑色哥德瓶也能裝很溫柔的人格。封瓶前還能換瓶蓋、裝飾、液體、特效和吊牌。</p></section>';
  }
  function vMix() {
    var c = cur(), rc = S.rc, L = limit();
    if (!c) return empty();
    var h = stepsHtml() + benchHtml() + flaskHtml();
    h += '<section class="ps-sec" id="s-ess"><div class="ps-h"><b>香精配方</b><span>' + rc.traits.length + ' / ' + L + ' 種</span></div><div class="ps-traits" data-live="traits">' + traitRows() + '</div>';
    if (rc.traits.length < L) h += '<button type="button" class="ps-add" data-a="pick" data-k="traits">' + svg('M12 5v14M5 12h14') + '從香精櫃挑一瓶</button>';
    h += '<div class="ps-row ps-ret"><span>原始人格（本香）</span><input type="range" min="0" max="100" step="5" data-r="retain" value="' + rc.retain + '" aria-label="原始人格保留度"><output data-live="retain">' + rc.retain + '%</output></div>';
    h += '<p class="ps-mini">瓶底先墊著角色原本的香（本香），滴進去的香精把剩下的空間補滿；百分比照滴數算。</p></section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>香調金字塔</b><span>NOTES</span></div><div data-live="notes">' + notesHtml() + '</div>' + fixHtml() + '</section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>最終人格構成</b></div><div data-live="comp">' + compHtml() + '</div><div data-live="compat">' + compatHtml() + '</div></section>';
    if (rc.mode !== 'simple') h += secParams() + secSpeech() + secEmo();
    if (rc.mode === 'expert') h += secLayers() + secCtx();
    h += secPreview();
    h += '<section class="ps-sec ps-acts" id="s-seal">' +
      '<button type="button" class="ps-btn ps-go" data-a="stage">完成調香 · 去封瓶<small>換瓶蓋、裝飾、液體、特效和吊牌，封瓶後套用到 ' + esc(c.name) + '</small></button>' +
      '<div class="ps-btns"><button type="button" class="ps-btn2" data-a="saveOnly">先存起來</button><button type="button" class="ps-btn2" data-a="fav">收藏配方</button><button type="button" class="ps-btn2" data-a="share">分享碼</button></div>' +
      '<div class="ps-btns"><button type="button" class="ps-btn2" data-a="json">匯出 JSON</button><button type="button" class="ps-btn2" data-a="reset">重新調一瓶</button></div>' +
      '<p class="ps-mini">香精只改說話和表現方式；身份、身世、外貌、記憶、核心價值觀和權限都不會變。套用後下一則回覆就生效，隨時可以在「收藏櫃」恢復原始人格。</p></section>';
    return h;
  }
  function empty() {
    return '<section class="ps-empty">' + bottle(P.blank(), true) + '<b>先選一位角色</b><p>人格香水是存在角色身上的：同一位 TA 可以封好幾瓶，一鍵切換。</p><button type="button" class="ps-btn" data-a="who">選角色</button></section>';
  }
  function traitRows() {
    var rc = S.rc, d = P.dropsOf(rc); if (!rc.traits.length) return '<p class="ps-mini ps-pad">香精架還是空的。從香精櫃挑一瓶，或到「配方」複製一款官方配方。</p>';
    return rc.traits.map(function (t, i) {
      var p = P.PACK[t.id];
      return '<div class="ps-trait" style="--c:' + P.packColor(t.id) + '"><div class="ps-trow"><span class="ps-role">' + ROLES[i] + '</span><button type="button" class="ps-tn" data-a="info" data-k="' + t.id + '">' + esc(P.scentOf(t.id)) + '<small>' + esc(p.n) + ' · ' + p.id + '</small></button><output data-live="w' + i + '">' + t.w + '%</output><button type="button" class="ps-x" data-a="rm" data-i="' + i + '" aria-label="從香精架拿掉' + esc(p.n) + '">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>' +
        '<div class="ps-drow"><span class="ps-acc">' + esc(P.accordOf(t.id).join('・')) + '</span><div class="ps-step" role="group" aria-label="' + esc(p.n) + '滴數"><button type="button" data-a="drop" data-i="' + i + '" data-k="-1" aria-label="少一滴">−</button><output data-live="d' + i + '">' + d[i] + ' 滴</output><button type="button" data-a="drop" data-i="' + i + '" data-k="1" aria-label="多一滴">＋</button></div></div>' +
        '<div class="ps-nrow"><span class="ps-sc">放在</span><div class="ps-nseg" role="group" aria-label="' + esc(p.n) + '放在哪一調">' + P.NOTES.map(function (N) { return '<button type="button" data-a="note" data-i="' + i + '" data-k="' + N.id + '" aria-pressed="' + (P.noteOf(t) === N.id) + '">' + N.n + '</button>'; }).join('') + '</div></div>' +
        (rc.mode !== 'simple' ? '<div class="ps-row ps-k"><span>表現濃度</span><input type="range" min="0" max="100" step="5" data-r="k" data-i="' + i + '" value="' + t.k + '" aria-label="' + esc(p.n) + '表現濃度"><output data-live="k' + i + '">' + t.k + '%</output></div><p class="ps-mini" data-live="kl' + i + '">' + P.level(t.k) + '</p>' : '') + '</div>';
    }).join('');
  }
  function fixLabel(v) { return v >= 70 ? '很穩定：不容易被一兩句話帶成別的角色，也比較不會 OOC' : v >= 40 ? '大致穩定：會隨對話自然變化，但核心不會跑掉' : '比較隨性：容易被氣氛帶著走，偶爾出乎意料'; }
  function dilLabel(v) { return v <= 0 ? '原液：香精表現最濃' : v < 30 ? '淡香精：表現略微收斂' : v < 60 ? '淡香水：香精只是淡淡的味道' : '古龍水：很淡，大多還是原本的 TA'; }
  function fixHtml() {
    var rc = S.rc;
    return '<div class="ps-fixw"><div class="ps-row"><span>定香劑<small>FIXATIVE · 人格穩定性</small></span><input type="range" min="0" max="100" step="5" data-r="fix" value="' + rc.fix + '" aria-label="定香劑"><output data-live="fix">' + rc.fix + '%</output></div><p class="ps-mini" data-live="fixl">' + fixLabel(rc.fix) + '</p>' +
      '<div class="ps-row"><span>稀釋液<small>SOLVENT · 表現強度</small></span><input type="range" min="0" max="100" step="5" data-r="dil" value="' + rc.dil + '" aria-label="稀釋液"><output data-live="dil">' + rc.dil + '%</output></div><p class="ps-mini" data-live="dill">' + dilLabel(rc.dil) + '</p></div>';
  }
  function notesHtml() {
    var nt = P.notes(S.rc);
    return '<div class="ps-pyr">' + P.NOTES.map(function (N, i) {
      var list = nt[N.id];
      return '<div class="ps-tier t' + i + '"><div class="ps-tl"><b>' + N.n + '</b><small>' + N.en + '</small></div><div class="ps-tc"><em class="ps-layer2">' + esc(N.layer) + '</em>' +
        (list.length ? list.map(function (x) { return '<span class="ps-nc" style="--c:' + (x.id ? P.packColor(x.id) : B.BASE_TINT) + '"><i></i>' + esc(x.scent) + '<small>' + esc(x.n) + ' ' + (Math.round(x.pct * 10) / 10) + '%</small></span>'; }).join('') : '<span class="ps-te">還空著</span>') + '</div></div>';
    }).join('') + '</div>' +
      '<dl class="ps-nd">' + P.NOTES.map(function (N) { return '<dt>' + N.n + '</dt><dd><b>' + esc(N.layer) + '</b>：' + esc(N.d) + '</dd>'; }).join('') + '</dl>' +
      '<p class="ps-mini">每種香精會先放在它天生的那一調，在上面的配方裡可以挪到別層。瓶裡的液體也照這個分層：後調沉在最下面，前調浮在最上面。</p>';
  }
  function compHtml() {
    var comp = P.composition(S.rc);
    return '<div class="ps-bar">' + comp.map(function (c) { return c.pct > 0 ? '<i style="flex:' + c.pct + ';background:' + (c.id ? P.packColor(c.id) : 'rgba(210,205,225,.35)') + '" title="' + esc(c.n) + '"></i>' : ''; }).join('') + '</div>' +
      '<ul class="ps-comp">' + comp.map(function (c) { return '<li><i class="ps-dot" style="background:' + (c.id ? P.packColor(c.id) : 'rgba(210,205,225,.5)') + '"></i><span>' + esc(c.n) + '</span><b>' + (Math.round(c.pct * 10) / 10) + '%</b></li>'; }).join('') + '</ul>';
  }
  function compatHtml() {
    var t = S.rc.traits; if (t.length < 2) return '';
    var worst = null;
    for (var i = 0; i < t.length; i++) for (var j = i + 1; j < t.length; j++) { var c = P.compat(t[i].id, t[j].id); c.a = t[i].id; c.b = t[j].id; if (!worst || c.score < worst.score) worst = c; }
    var cls = worst.score >= 85 ? 'good' : worst.score >= 70 ? 'ok' : 'warn';
    return '<div class="ps-compat ' + cls + '"><div class="ps-cs"><b>' + worst.score + '</b><small>/ 100</small></div><div><b>' + esc(P.PACK[worst.a].n) + ' × ' + esc(P.PACK[worst.b].n) + '</b><p>' + esc(worst.label) + (worst.score < 85 && worst.keyName ? '｜主要衝突：' + esc(worst.keyName) : '') + '</p>' + (worst.tip ? '<p>' + esc(worst.tip) + '</p>' : '') + '<p class="ps-mini">兼容度是遊戲設計參數，不是心理測驗結果。</p></div></div>';
  }
  function fold(id, title, sub, body, anchor) {
    var on = !!S.open[id];
    return '<section class="ps-sec ps-fold' + (on ? ' on' : '') + '"' + (anchor ? ' id="' + anchor + '"' : '') + '><button type="button" class="ps-fh" data-a="fold" data-k="' + id + '" aria-expanded="' + on + '"><b>' + title + '</b><span>' + sub + '</span>' + svg('M6 9l6 6 6-6') + '</button>' + (on ? '<div class="ps-fb">' + body() + '</div>' : '') + '</section>';
  }
  function secParams() {
    return fold('params', '深度人格參數', '40 項 · 0～100', function () {
      var V = P.compute(S.rc), h = '<p class="ps-mini">滑桿顯示混合後的值；拖過的會固定（有 ●），按 ↺ 交回配方計算。</p>';
      P.PARAM_GROUPS.forEach(function (g) {
        h += '<h4 class="ps-gh">' + g[0] + '</h4>';
        g[1].forEach(function (p) {
          var man = S.rc.params[p[0]] != null;
          h += '<div class="ps-row ps-prm"><span>' + (man ? '● ' : '') + esc(p[1]) + '</span><input type="range" min="0" max="100" data-r="prm" data-k="' + p[0] + '" value="' + V[p[0]] + '" aria-label="' + esc(p[1]) + '"><output data-live="p_' + p[0] + '">' + V[p[0]] + '</output>' + (man ? '<button type="button" class="ps-x" data-a="pfree" data-k="' + p[0] + '" aria-label="交回配方">↺</button>' : '<i class="ps-x0"></i>') + '</div>';
        });
      });
      return h + '<button type="button" class="ps-btn2 wide" data-a="pfreeAll">全部交回配方計算</button>';
    });
  }
  function sel(k, list, v, label) { return '<label class="ps-sl"><span>' + label + '</span><select data-s="' + k + '">' + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v || '') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
  function secSpeech() {
    return fold('speech', '口癖與語言工作室', '自稱、語氣、口癖…', function () {
      var sp = S.rc.speech, selfs = P.SPEECH.self.map(function (x) { return [x, x || '照原本']; }).concat([['custom', '自訂']]);
      return '<div class="ps-grid2">' + sel('self', selfs, sp.self, '自稱') + (sp.self === 'custom' ? '<label class="ps-sl"><span>自訂自稱</span><input data-i="selfCustom" maxlength="8" value="' + esc(sp.selfCustom || '') + '"></label>' : '') +
        '<label class="ps-sl"><span>稱呼你</span><input data-i="call" maxlength="12" placeholder="照原本" value="' + esc(sp.call || '') + '"></label>' +
        sel('len', P.SPEECH.len, sp.len, '語句長度') + sel('tone', P.SPEECH.tone, sp.tone, '語氣') + sel('cpf', P.SPEECH.cpf, sp.cpf, '口癖頻率') + sel('humor', P.SPEECH.humor, sp.humor, '幽默方式') +
        sel('honor', P.SPEECH.honor, sp.honor, '敬語程度') + sel('emoji', P.SPEECH.emoji, sp.emoji, '表情符號') + sel('act', P.SPEECH.act, sp.act, '動作描寫') + sel('mono', P.SPEECH.mono, sp.mono, '內心獨白') + sel('dialect', P.SPEECH.dialect, sp.dialect, '用語') + '</div>' +
        '<label class="ps-sl wide"><span>口癖（逗號分開）</span><input data-i="cp" maxlength="80" placeholder="嘛、哼、真是的" value="' + esc((sp.cp || []).join('、')) + '"></label>' +
        '<label class="ps-sl wide"><span>常用詞庫</span><input data-i="words" maxlength="120" placeholder="例如：笨蛋、才不是" value="' + esc((sp.words || []).join('、')) + '"></label>' +
        '<label class="ps-sl wide"><span>禁用詞庫（TA 絕對不說）</span><input data-i="ban" maxlength="120" placeholder="例如：寶貝、親愛的" value="' + esc((sp.ban || []).join('、')) + '"></label>' +
        '<label class="ps-sl wide"><span>專屬語氣範例</span><input data-i="sample" maxlength="120" placeholder="寫一句 TA 會說的話" value="' + esc(sp.sample || '') + '"></label>' +
        '<p class="ps-mini">兩個同樣是傲嬌的角色，一個冷淡簡短、一個活潑誇張，比例一樣，說出來就不一樣。</p>';
    });
  }
  function secEmo() {
    return fold('emo', '情緒反應研究室', 'EMOTION LAB', function () {
      var e = S.rc.emo, h = '<div class="ps-row"><span>情緒外露程度</span><input type="range" min="0" max="100" step="5" data-r="show" value="' + e.show + '"><output data-live="show">' + e.show + '%</output></div>' +
        '<div class="ps-row"><span>情緒波動程度</span><input type="range" min="0" max="100" step="5" data-r="swing" value="' + e.swing + '"><output data-live="swing">' + e.swing + '%</output></div><div class="ps-grid2">';
      P.EMOS.forEach(function (m) { h += '<label class="ps-sl"><span>' + m.n + '</span><select data-s="emo" data-k="' + m.id + '"><option value="">照原本</option>' + P.REACTS.map(function (r) { return '<option value="' + r.id + '"' + (e.r[m.id] === r.id ? ' selected' : '') + '>' + r.n + '</option>'; }).join('') + '</select></label>'; });
      return h + '</div><p class="ps-mini">情緒都是短暫的狀態，不會因為你沒上線或沒回覆而一直變糟。形象頁設定的 Live2D 表情對應也會跟著情緒走。</p>';
    });
  }
  function secLayers() {
    return fold('layers', '五層人格', 'BASE · MASK · CORE · STATE · SHADOW', function () {
      var c = cur(), d = (c && c.data) || {};
      var h = '<div class="ps-layer base"><b>01 原始人格 BASE</b><p>永久保留：身份、背景、核心價值觀、重要記憶。</p><p class="ps-quote">' + esc(String(d.persona || d.personaLine || '（這位角色沒有寫人設）').slice(0, 140)) + '</p></div>';
      LAYERS.forEach(function (Lr, n) {
        var list = S.rc.layers[Lr[0]];
        h += '<div class="ps-layer"><b>0' + (n === 2 ? 5 : n + 2) + ' ' + Lr[1] + '</b><p>' + Lr[2] + '</p><div class="ps-chips">' + list.map(function (t, i) { return '<span class="ps-chip">' + packChip(t.id) + '<button type="button" data-a="lrm" data-k="' + Lr[0] + '" data-i="' + i + '" aria-label="移除">×</button></span>'; }).join('') +
          (list.length < 3 ? '<button type="button" class="ps-chip add" data-a="pick" data-k="' + Lr[0] + '">＋ 性格包</button>' : '') + '</div></div>';
        if (n === 1) h += '<div class="ps-layer"><b>04 情境人格 STATE</b><p>在下面「情境人格」設定：疲倦、玩遊戲、被稱讚時的短暫變化。</p></div>';
      });
      return h + '<p class="ps-mini">SHADOW 只在你自己進入病嬌劇情時才會用到，平常聊天不會出現；也不能蓋過你的拉黑、退出、隱私與通知設定。</p>';
    });
  }
  function secCtx() {
    return fold('ctx', '情境人格與動態切換', '12 種情境', function () {
      var h = '<p class="ps-mini">例如：白天是冷淡理工系、玩遊戲時變毒舌、休息時變慵懶貓系。情境結束就自然回到基礎人格。</p>';
      P.CONTEXTS.forEach(function (c) {
        if (c.id === 'story') return;
        var x = S.rc.ctx[c.id] || { on: false, pack: '', note: '' };
        h += '<div class="ps-ctx' + (x.on ? ' on' : '') + '"><div class="ps-trow"><b>' + c.n + '</b><button type="button" class="ps-tog" data-a="ctx" data-k="' + c.id + '" role="switch" aria-checked="' + !!x.on + '" aria-label="' + c.n + '"><i></i></button></div>' +
          (x.on ? '<p class="ps-mini">' + esc(c.d) + '</p><div class="ps-grid2"><label class="ps-sl"><span>偏向</span><select data-s="ctxp" data-k="' + c.id + '"><option value="">不指定</option>' + P.PACKS.map(function (p) { return '<option value="' + p.id + '"' + (x.pack === p.id ? ' selected' : '') + '>' + esc(p.n) + '</option>'; }).join('') + '</select></label>' +
            '<label class="ps-sl"><span>怎麼變（可不填）</span><input data-i="ctxn" data-k="' + c.id + '" maxlength="60" value="' + esc(x.note || '') + '" placeholder="' + esc(c.d) + '"></label></div>' : '') + '</div>';
      });
      return h;
    });
  }
  function secPreview() {
    return fold('pv', '人格試香', '同一句話，比較前後', function () {
      var h = '<label class="ps-sl wide"><span>情境（你對 TA 說的話）</span><input data-i="pvLine" maxlength="80" value="' + esc(S.pvLine) + '"></label>' +
        '<button type="button" class="ps-btn2 wide" data-a="preview"' + (S.pvBusy ? ' disabled' : '') + '>' + (S.pvBusy ? '正在試香…' : '試聊一句（用你目前的 AI 設定）') + '</button>';
      if (S.pv) h += '<div class="ps-pv"><div><small>原本的 TA</small><p>' + esc(S.pv.a) + '</p></div><div class="on"><small>噴上這瓶之後</small><p>' + esc(S.pv.b) + '</p></div></div>';
      var txt = P.promptOf(S.rc, { name: S.rc.name || '自訂人格' });
      return h + '<details class="ps-prompt"><summary>這瓶香水實際交給 AI 的說明</summary><pre>' + esc(txt || '（目前沒有任何調整）') + '</pre></details><p class="ps-mini">官方模型照聊天計費；還沒接 AI 的示範模式會回示範文字。</p>';
    }, 's-test');
  }

  // ---------- 滴管：長按吸取、拖到瓶口、放開滴落 ----------
  var sip = null, pipEl = null;
  function room() { var rc = S.rc; return Math.max(0, rc.vol - sum(P.dropsOf(rc))); }
  function local(x, y) { var r = root.getBoundingClientRect(), k = r.width / 390 || 1; return [(x - r.left) / k, (y - r.top) / k]; }
  function pipShow() {
    if (!pipEl) { pipEl = document.createElement('div'); pipEl.className = 'ps-pip'; pipEl.setAttribute('aria-hidden', 'true'); root.appendChild(pipEl); }
    pipEl.innerHTML = '<svg viewBox="0 0 30 110"><ellipse cx="15" cy="16" rx="11" ry="15" fill="#D98BA5" stroke="#A85A78" stroke-width="1"/><rect x="8.5" y="28" width="13" height="5" rx="1.5" fill="#D6AC5C"/><path d="M10.5 33h9v52l-4.5 20-4.5-20z" fill="rgba(255,255,255,.55)" stroke="rgba(110,80,95,.55)" stroke-width="1"/><path class="lq" d="M11.5 85v-1h7v1l-3.5 16z" fill="' + sip.c + '"/><rect class="lv" x="11.5" y="84" width="7" height="0" fill="' + sip.c + '"/></svg><b></b>';
    pipEl.classList.add('on'); pipEl.classList.toggle('in3d', has3d()); pipMove(); pipPaint();
  }
  function pipPaint() { if (!pipEl || !sip) return; var h = Math.min(1, sip.n / 5) * 48, lv = pipEl.querySelector('.lv'); if (lv) { lv.setAttribute('y', String(84 - h)); lv.setAttribute('height', String(h)); } pipEl.querySelector('b').textContent = sip.n + ' 滴'; }
  function pipMove() { if (!pipEl || !sip) return; var p = local(sip.x, sip.y); pipEl.style.transform = 'translate(' + (p[0] - 15) + 'px,' + (p[1] - 128) + 'px)'; }
  function pipHide(drop) { if (!pipEl) return; pipEl.classList.remove('on', 'over'); pipEl.classList.toggle('gone', !!drop); }
  function overBottle(x, y) { var el = view.querySelector('[data-pdrop]'); if (!el) return false; var r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top - 30 && y <= r.bottom; }
  function startSip() {
    if (!sip || sip.on) return;
    if (room() <= 0) { toast('瓶子滿了：換大一點的容量，或先減掉幾滴'); sip = null; return; }
    sip.on = true; sip.n = 1; pipShow(); SFX.play('sip'); buzz(6);
    sip.iv = setInterval(function () { if (sip && sip.n < Math.min(5, room())) { sip.n++; pipPaint(); SFX.play('sip'); buzz(4); } }, 360);
  }
  function dripN(i, n) {
    var rc = S.rc; n = Math.min(n, room()); if (!rc.traits[i]) return;
    if (n <= 0) { toast('瓶子滿了：換大一點的容量，或先減掉幾滴'); return; }
    rc.traits = P.addDrop(rc, i, n); touch(); S.mixed = false;
    if (has3d()) window.PS3D.drip(P.packColor(rc.traits[i].id), n);
    else for (var k = 0; k < n; k++) setTimeout(function () { SFX.play('drip'); buzz(8); }, 120 + k * 170);
    live();
  }
  root.addEventListener('pointerdown', function (e) {
    SFX.unlock();
    var el = e.target.closest('[data-vial]'); if (!el || sip) return;
    var i = +el.getAttribute('data-vial'), t = S.rc.traits[i]; if (!t) return;
    e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    sip = { i: i, c: P.packColor(t.id), n: 0, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false, over: false, pid: e.pointerId };
    sip.timer = setTimeout(startSip, 260);
  });
  root.addEventListener('pointermove', function (e) {
    if (!sip || e.pointerId !== sip.pid) return;
    sip.x = e.clientX; sip.y = e.clientY;
    if (!sip.on) { if (Math.hypot(sip.x - sip.x0, sip.y - sip.y0) > 10) { clearTimeout(sip.timer); startSip(); } return; }
    pipMove(); var ov = overBottle(e.clientX, e.clientY);
    if (ov !== sip.over) { sip.over = ov; pipEl.classList.toggle('over', ov); var vt = view.querySelector('[data-pdrop]'); if (vt) vt.classList.toggle('drop-on', ov); if (has3d()) window.PS3D.hover(ov, sip.c); if (ov) buzz(5); }
  });
  function sipEnd(e) {
    if (!sip || e.pointerId !== sip.pid) return;
    var s = sip; sip = null; clearTimeout(s.timer); clearInterval(s.iv);
    if (!s.on) { if (e.type === 'pointerup') dripN(s.i, 1); return; }
    var ov = e.type === 'pointerup' && overBottle(e.clientX, e.clientY), vt = view.querySelector('[data-pdrop]'); if (vt) vt.classList.remove('drop-on');
    if (has3d()) window.PS3D.hover(false);
    if (ov && s.n > 0) { pipHide(true); dripN(s.i, s.n); } else { pipHide(false); toast('香精放回架上了'); }
  }
  root.addEventListener('pointerup', sipEnd); root.addEventListener('pointercancel', sipEnd);

  // ---------- 挑瓶子 ----------
  function seriesChips() {
    return '<div class="ps-seg wrap ps-sers" role="group" aria-label="系列">' + [{ id: 0, n: '全部', c: '#D6AC5C' }].concat(B.SERIES).map(function (s) { return '<button type="button" data-a="bser" data-k="' + s.id + '" aria-pressed="' + (S.bser === s.id) + '" style="--c:' + s.c + '"><i></i>' + esc(s.n) + '</button>'; }).join('') + '</div>';
  }
  function bottleGrid() {
    var rc = S.rc, h = '', last = 0;
    B.LIST.forEach(function (b) {
      if (S.bser && b.s !== S.bser) return;
      if (!S.bser && b.s !== last) { var s = B.find(B.SERIES, b.s); h += '<h4 class="ps-gh ps-serh" style="--c:' + s.c + '">' + esc(s.n) + ' <small>' + s.en + '</small></h4>'; last = b.s; }
      h += '<button type="button" class="ps-bcell" role="radio" data-a="bottle" data-k="' + b.id + '" aria-checked="' + (rc.bottle === b.id) + '">' + bottleThumb(b.id) + '<b>' + esc(b.n) + '</b><small>' + esc(b.k) + '</small></button>';
    });
    return h;
  }
  function bottlesSheet() {
    openSheet('<b class="ps-st">挑一只空香水瓶</b>' + seriesChips() + '<div class="ps-bgrid" data-live="bgrid">' + bottleGrid() + '</div>');
    fillThumbs(sheetWrap);
  }

  // ---------- 封瓶台 ----------
  var stageEl = document.createElement('div');
  stageEl.className = 'ps-stage'; stageEl.hidden = true; stageEl.setAttribute('role', 'dialog'); stageEl.setAttribute('aria-modal', 'true'); stageEl.setAttribute('aria-label', '封瓶台');
  root.appendChild(stageEl);
  function labelHtml(rc, c) {
    rc = rc || S.rc; c = c === undefined ? cur() : c;
    var nt = P.notes(rc), line = function (k) { return nt[k].map(function (x) { return esc(x.scent); }).join('、') || '—'; }, b = B.info(rc.bottle);
    return '<small class="ps-lb-k">EAU DE PERSONA · ' + b.id.replace('P', 'No.') + '</small><b class="ps-lb-n lf-' + rc.tag.font + '">' + esc(rc.name || '未命名的香') + '</b>' + (rc.tag.sign && c ? '<span class="ps-lb-for">pour ' + esc(c.name) + '</span>' : '') +
      '<dl class="ps-lb-dl"><dt>前調</dt><dd>' + line('t') + '</dd><dt>中調</dt><dd>' + line('h') + '</dd><dt>後調</dt><dd>' + line('b') + '</dd></dl>' +
      '<p class="ps-lb-f">定香 ' + rc.fix + '% · 稀釋 ' + rc.dil + '% · ' + esc(b.n) + '・' + esc(b.k) + '</p>';
  }
  var GLYPH = {
    cap: { auto: 'M10 3h4v3h-4zM12 6v2M8 8h8l1 3v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8zM18.5 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z', crown: 'M4 19h16M5 19L4 8l5 4 3-6 3 6 5-4-1 11', rose: 'M12 21v-6M12 15c-3 0-5-2-5-5 0-2.5 2-5 5-5s5 2.5 5 5c0 3-2 5-5 5zM10 10c0-1.2.9-2 2-2s2 .8 2 2-.9 2-2 2M12 18c-2 0-4-1-5-2.5', gem: 'M7 4h10l4 5-9 11L3 9zM3 9h18M10 4l-2 5 4 11 4-11-2-5', bow: 'M12 12c-3-4-8-5-8-1s5 3 8 1zm0 0c3-4 8-5 8-1s-5 3-8 1zM12 12l-3 8M12 12l3 8', metal: 'M8 3h8v4H8zM7 7h10v11a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zM7 11h10M7 15h10' },
    deco: { none: 'M6 6l12 12M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', ribbon: 'M12 10c-3-4-7-4-7-1s4 3 7 1zm0 0c3-4 7-4 7-1s-4 3-7 1zM10.5 11L7 20l2.5-1L11 21M13.5 11L17 20l-2.5-1L13 21', lace: 'M3 7h18M3 7a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M6 14v.01M12 14v.01M18 14v.01M9 18v.01M15 18v.01', chain: 'M10 14a3.5 3.5 0 0 1 0-5l2-2a3.5 3.5 0 0 1 5 5l-1 1M14 10a3.5 3.5 0 0 1 0 5l-2 2a3.5 3.5 0 0 1-5-5l1-1', pendant: 'M5 3l7 9 7-9M12 12c-2 0-3.5 1.5-3.5 3.2C8.5 17.5 12 21 12 21s3.5-3.5 3.5-5.8c0-1.7-1.5-3.2-3.5-3.2z', flower: 'M12 21V11M12 11c-2.2-1-3.3-3.2-2.2-5.6 2.4.3 3.3 2.6 2.2 5.6zM12 11c2.2-1 3.3-3.2 2.2-5.6-2.4.3-3.3 2.6-2.2 5.6zM12 16c-2.3 0-4.3-1.2-5.2-3.4 2.4-.8 4.4.4 5.2 3.4zM12 16c2.3 0 4.3-1.2 5.2-3.4-2.4-.8-4.4.4-5.2 3.4z' },
    fx: { none: 'M6 6l12 12M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', petals: 'M12 21c-5-3-7.5-8-4.5-13 1.2 2 2.8 3 4.5 3s3.3-1 4.5-3c3 5 .5 10-4.5 13zM12 11v6', stars: 'M12 3l1.9 5.6L19.5 10l-5.6 1.6L12 19l-1.9-7.4L4.5 10l5.6-1.4zM19 16l.5 1.5L21 18l-1.5.5L19 20l-.5-1.5L17 18l1.5-.5z', butterfly: 'M12 7v12M12 9c-2-4-8-6-8-2 0 3 3 5 8 4zm0 0c2-4 8-6 8-2 0 3-3 5-8 4zM12 13c-2 2-6 3.5-6 6 0 1.5 3 1 6-3zm0 0c2 2 6 3.5 6 6 0 1.5-3 1-6-3z', bubbles: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM17 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', magic: 'M5 19L15 9M14 3v3M12.5 4.5h3M19 8v2M18 9h2M18 14v3M16.5 15.5h3' }
  };
  // 液體樣式的色票：用這瓶配方的顏色畫
  function liqSwatch(id) {
    var L = B.layers(P, S.rc), mix = P.colorOf(S.rc) || '#C9B6E8', tot = 0, a = 0, st = [];
    L.forEach(function (x) { tot += x.pct; });
    L.forEach(function (x) { var b = a + x.pct / (tot || 1) * 100; st.push(id === 'layer' ? x.c + ' ' + a.toFixed(1) + '% ' + b.toFixed(1) + '%' : x.c + ' ' + ((a + b) / 2).toFixed(1) + '%'); a = b; });
    if (id === 'grad' || id === 'layer') return 'linear-gradient(0deg,' + (st.length > 1 ? st.join(',') : mix + ',' + mix) + ')';
    if (id === 'pearl') return 'radial-gradient(circle at 32% 28%,rgba(255,255,255,.95),transparent 38%),linear-gradient(135deg,#FDE7F1,' + mix + ' 40%,#E3F2FB 72%,' + mix + ')';
    if (id === 'glitter') return 'radial-gradient(circle,#fff 0 1px,transparent 1.5px) 0 0/7px 7px,radial-gradient(circle,rgba(255,240,200,.9) 0 .8px,transparent 1.2px) 3px 4px/7px 7px,' + mix;
    if (id === 'stars') return 'radial-gradient(circle,#FFF6C8 0 1.1px,transparent 1.6px) 0 0/9px 9px,radial-gradient(circle,#fff 0 .7px,transparent 1.1px) 4px 5px/9px 9px,linear-gradient(160deg,#25265E,' + mix + ')';
    return mix;
  }
  function swCards(list, g, v, bg) {
    return '<div class="ps-opts g' + (list.length === 4 ? ' c4' : '') + '" role="radiogroup">' + list.map(function (o) { return '<button type="button" class="ps-opt" role="radio" data-a="look" data-g="' + g + '" data-k="' + o.id + '" aria-checked="' + (v === o.id) + '"><i class="ps-og sw" style="background:' + bg(o) + '"></i><span>' + esc(o.n) + '</span></button>'; }).join('') + '</div>';
  }
  function optChips(list, g, v) {
    var gl = GLYPH[g];
    return '<div class="ps-opts g' + (list.length === 4 ? ' c4' : '') + '" role="radiogroup">' + list.map(function (o) {
      var ic = gl && gl[o.id] ? '<i class="ps-og">' + svg(gl[o.id]) + '</i>' : g === 'liq' ? '<i class="ps-og sw" style="background:' + liqSwatch(o.id) + '"></i>' : g === 'tag.font' ? '<i class="ps-og ps-fs lf-' + o.id + '">Aa 香</i>' : g === 'tag.pat' ? '<i class="ps-og pt-' + o.id + '"></i>' : '';
      return '<button type="button" class="ps-opt" role="radio" data-a="look" data-g="' + g + '" data-k="' + o.id + '" aria-checked="' + (v === o.id) + '">' + ic + '<span>' + esc(o.n) + '</span></button>';
    }).join('') + '</div>';
  }
  function cpanelHtml() {
    var rc = S.rc, k = S.stab;
    if (k === 'bottle') return seriesChips() + '<div class="ps-bgrid" data-live="bgrid">' + bottleGrid() + '</div>';
    if (k === 'glass') return swCards(B.GLASS, 'glass', rc.glass, function (g) { return 'radial-gradient(circle at 32% 28%,rgba(255,255,255,.95),transparent 42%),linear-gradient(135deg,' + g.c[0] + ',' + g.c[1] + ')'; }) + '<p class="ps-mini">換瓶身時會先換上那款的原廠材質，之後可以再改。</p>';
    if (k === 'cap') return optChips(B.CAPS, 'cap', rc.cap) + '<p class="ps-mini">原廠瓶蓋會跟著瓶身換（愛心瓶是愛心、蘑菇瓶是蘑菇傘）。點 3D 瓶蓋可以拔開。</p>';
    if (k === 'deco') return optChips(B.DECOS, 'deco', rc.deco);
    if (k === 'liq') return optChips(B.LIQS, 'liq', rc.liq) + '<p class="ps-mini">漸層和分層照香調由下往上排；自動混色是全部搖勻後的顏色。</p>';
    if (k === 'fx') return optChips(B.FXS, 'fx', rc.fx);
    if (k === 'tag') return '<h4 class="ps-gh">字體</h4>' + optChips(B.FONTS, 'tag.font', rc.tag.font) + '<h4 class="ps-gh">花紋</h4>' + optChips(B.PATS, 'tag.pat', rc.tag.pat) +
      '<div class="ps-trow ps-signr"><b>吊牌署名角色名字</b><button type="button" class="ps-tog" data-a="tagSign" role="switch" aria-checked="' + !!rc.tag.sign + '" aria-label="吊牌署名"><i></i></button></div><p class="ps-mini">吊牌寫的是香水名稱；名稱在調香台改。</p>';
    return swCards(B.FIN, 'finish', rc.finish, function (f) { return 'linear-gradient(135deg,' + f.c[0] + ',' + f.c[1] + ' 45%,' + f.c[2] + ' 70%,' + f.c[0] + ')'; });
  }
  function ctabsHtml() { return CTABS.map(function (t) { return '<button type="button" role="tab" data-a="stab" data-k="' + t[0] + '" aria-selected="' + (S.stab === t[0]) + '">' + t[1] + '</button>'; }).join(''); }
  function paintStage() {
    var c = cur(); if (!c) return;
    var th = THEMES.map(function (t) { return '<button type="button" role="radio" data-a="thm" data-k="' + t[0] + '" aria-checked="' + (S.theme === t[0]) + '" class="th-' + t[0] + '"><i></i>' + t[1] + '</button>'; }).join('');
    stageEl.innerHTML = '<header class="ps-top"><button type="button" class="ps-ic" data-a="stageClose" aria-label="回調香台">' + svg('M15 5l-7 7 7 7') + '</button><div class="ps-tt"><b>FLACONNAGE</b><small>封瓶台 · 挑外觀、命名、封瓶</small></div><button type="button" class="ps-ic" data-a="sfx" aria-pressed="' + S.sfx + '" aria-label="音效">' + svg(S.sfx ? 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6' : 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6') + '</button></header>' +
      '<div class="ps-stage-in"><div class="ps-vitrine th-' + S.theme + '" data-live="vit"><div class="ps-v3d" data-3d="stage" data-orbit="full" data-live="sbottle">' + (has3d() ? '' : bottle(S.rc, 'big')) + '</div>' +
      (has3d() ? '<div class="ps-vtools v"><button type="button" data-a="zoomIn" aria-label="放大">' + svg('M12 6v12M6 12h12') + '</button><button type="button" data-a="zoomOut" aria-label="縮小">' + svg('M6 12h12') + '</button><button type="button" data-a="cork" aria-pressed="false" aria-label="拔開或蓋上瓶塞">' + svg('M9 3h6v5H9zM8 8h8l-1 4H9zM12 12v3') + '</button><button type="button" data-a="shake" aria-label="搖一搖">' + svg('M7 4l-3 3 3 3M17 14l3 3-3 3M4 7h11a5 5 0 0 1 0 10H9') + '</button></div><p class="ps-hint">拖動旋轉 · 上下傾斜 · 雙指縮放 · 點瓶蓋拔開</p>' : '') + '</div>' +
      '<div class="ps-themes" role="radiogroup" aria-label="展示場景">' + th + '</div>' +
      '<div class="ps-label" data-live="label">' + labelHtml() + '</div>' +
      '<section class="ps-sec ps-custom"><div class="ps-ctabs" role="tablist" aria-label="外觀" data-live="ctabs">' + ctabsHtml() + '</div><div class="ps-cpanel" data-live="cpanel">' + cpanelHtml() + '</div></section>' +
      '<section class="ps-sec ps-acts"><button type="button" class="ps-btn" data-a="saveApply">封瓶，套用到 ' + esc(c.name) + '</button>' +
      '<div class="ps-btns"><button type="button" class="ps-btn2" data-a="saveOnly">' + (S.slotId ? '封瓶存回「' + esc(S.slotName) + '」' : '只封瓶不套用') + '</button>' + (S.slotId ? '<button type="button" class="ps-btn2" data-a="saveAs">另封一瓶</button>' : '') + '</div>' +
      '<p class="ps-mini">封瓶＝存成 ' + esc(c.name) + ' 的人格存檔，放進收藏櫃。外觀只是外觀，跟著配方一起存、一起分享，不會改變 TA 的性格；' + esc(c.name) + ' 的原始人格一直保留，隨時可以恢復。</p></section></div>';
    mount3d(); fillThumbs(stageEl);
  }
  function stageSet(sel, html) { var e = stageEl.querySelector('[data-live="' + sel + '"]'); if (e) e.innerHTML = html; }
  function openStage() {
    if (!cur()) { whoSheet(); return; }
    stageEl.hidden = false; paintStage(); var si = stageEl.querySelector('.ps-stage-in'); if (si) si.scrollTop = 0;
    requestAnimationFrame(function () { stageEl.classList.add('on'); });
    if (has3d()) window.PS3D.spin(5);
    SFX.play('clink');
  }
  function closeStage(rerender) {
    stageEl.classList.remove('on');
    setTimeout(function () { if (!stageEl.classList.contains('on')) { stageEl.hidden = true; stageEl.innerHTML = ''; if (rerender !== false) render(true); } }, 280);
  }

  // ---------- 香精櫃（挑香精） ----------
  function famChips(act) {
    return '<div class="ps-seg wrap ps-fams" role="group" aria-label="香系">' + [{ id: '', n: '全部' }].concat(P.FAMILIES).map(function (f) { return '<button type="button" data-a="' + act + '" data-k="' + f.id + '" aria-pressed="' + (S.fam === f.id) + '">' + esc(f.n.replace('系列', '')) + '</button>'; }).join('') + '</div>';
  }
  function essRow(p, have) {
    var on = have.indexOf(p.id) >= 0, c = P.packColor(p.id);
    return '<button type="button" class="ps-ess1" data-a="pickOne" data-k="' + p.id + '" style="--c:' + c + '"' + (on ? ' disabled' : '') + '><em>' + noteName(P.SCENT[p.id] ? P.SCENT[p.id][1] : 'h') + '</em><span class="ps-ev">' + vialSvg(c) + '</span><b>' + esc(P.scentOf(p.id)) + '</b><small>' + esc(P.accordOf(p.id).join('・')) + '</small><i>' + (on ? '已在架上' : esc(p.n) + ' · ' + p.id) + '</i></button>';
  }
  function essList(q) {
    var have = S.rc.traits.map(function (t) { return t.id; }), h = '';
    q = (q || '').toLowerCase();
    P.FAMILIES.forEach(function (f) {
      if (S.fam && f.id !== S.fam) return;
      var list = P.PACKS.filter(function (p) { return P.familyOf(p.id) === f.id && (!q || (p.n + p.en + p.d + P.accordOf(p.id).join('')).toLowerCase().indexOf(q) >= 0); });
      if (!list.length) return;
      h += '<h4 class="ps-famh"><span>' + esc(f.n) + '</span><small>' + f.en + '</small></h4><p class="ps-mini ps-famd">' + esc(f.d) + '</p><div class="ps-egrid">' + list.map(function (p) { return essRow(p, have); }).join('') + '</div>';
    });
    return h || '<p class="ps-mini">找不到。</p>';
  }
  function cabinetSheet() {
    S.pickFor = 'traits';
    openSheet('<b class="ps-st">香精櫃 · 挑一瓶人格香精</b>' + famChips('fam') + '<input class="ps-search" data-i="pq" placeholder="搜尋香材或人格：玫瑰、傲嬌、雨水…"><div class="ps-plist" id="psplist">' + essList('') + '</div>');
  }
  function pickSheet(target) {
    if (target === 'traits') { cabinetSheet(); return; }
    S.pickFor = target;
    openSheet('<b class="ps-st">加到' + LAYERS.filter(function (l) { return l[0] === target; })[0][1] + '</b><input class="ps-search" data-i="pq" placeholder="搜尋"><div class="ps-plist" id="psplist">' + pickList('') + '</div>');
  }
  function pickList(q) {
    var have = (S.rc.layers[S.pickFor] || []).map(function (t) { return t.id; });
    var h = ''; Object.keys(P.SERIES).forEach(function (k) {
      var list = P.PACKS.filter(function (p) { return p.s === k && (!q || (p.n + p.en + p.d).toLowerCase().indexOf(q.toLowerCase()) >= 0); }); if (!list.length) return;
      h += '<h4 class="ps-gh">' + k + ' ' + P.SERIES[k].n + '</h4>' + list.map(function (p) { var on = have.indexOf(p.id) >= 0; return '<button type="button" class="ps-pick" data-a="pickOne" data-k="' + p.id + '"' + (on ? ' disabled' : '') + '>' + packChip(p.id, '<small>' + esc(p.d) + '</small>') + '</button>'; }).join('');
    });
    return h || '<p class="ps-mini">找不到。</p>';
  }

  // ---------- 香精庫（圖鑑） ----------
  function vDex() {
    var used = P.store.used(), q = S.q.trim(), n = P.PACKS.filter(function (p) { return used[p.id]; }).length;
    var h = '<section class="ps-sec"><div class="ps-h"><b>人格香精庫</b><span>調過 ' + n + ' / ' + P.PACKS.length + '</span></div>' +
      '<input class="ps-search" data-i="q" placeholder="搜尋：傲嬌、貓、玫瑰、雨水…" value="' + esc(S.q) + '">' +
      '<div class="ps-seg" role="group" aria-label="分類方式"><button type="button" data-a="famView" data-k="0" aria-pressed="' + !S.famView + '">依人格系列</button><button type="button" data-a="famView" data-k="1" aria-pressed="' + S.famView + '">依香系</button></div>';
    var list;
    if (S.famView) {
      h += famChips('dexFam');
      var f = S.fam ? P.FAMILIES.filter(function (x) { return x.id === S.fam; })[0] : null; if (f && !q) h += '<p class="ps-mini">' + esc(f.d) + '</p>';
      list = P.PACKS.filter(function (p) { return (q ? (p.n + p.en + p.d + p.id + P.accordOf(p.id).join('')).toLowerCase().indexOf(q.toLowerCase()) >= 0 : true) && (!S.fam || P.familyOf(p.id) === S.fam); });
    } else {
      h += '<div class="ps-seg wrap">' + Object.keys(P.SERIES).map(function (k) { return '<button type="button" data-a="series" data-k="' + k + '" aria-pressed="' + (S.dex === k && !q) + '">' + k + ' ' + P.SERIES[k].n + '</button>'; }).join('') + '</div>';
      var se = P.SERIES[S.dex]; if (!q && se.note) h += '<p class="ps-mini">' + esc(se.note) + '</p>';
      list = P.PACKS.filter(function (p) { return q ? (p.n + p.en + p.d + p.id + P.accordOf(p.id).join('')).toLowerCase().indexOf(q.toLowerCase()) >= 0 : p.s === S.dex; });
    }
    h += '<div class="ps-dex">' + list.map(function (p) {
      return '<button type="button" class="ps-card" data-a="info" data-k="' + p.id + '" style="--c:' + P.packColor(p.id) + '"><span class="ps-cid">' + p.id + ' · ' + esc(famOf(p.id).n.replace('系列', '')) + (used[p.id] ? ' ✓' : '') + '</span><b>' + esc(p.n) + '</b><small>' + esc(p.en) + '</small><span class="ps-cs2">' + esc(P.accordOf(p.id).join('・')) + '</span><p>' + esc(p.d) + '</p>' + (p.core ? '<em>完整檔案</em>' : '') + '</button>';
    }).join('') + (list.length ? '' : '<p class="ps-mini">找不到。</p>') + '</div></section>';
    return h;
  }
  function infoSheet(id) {
    var p = P.PACK[id]; if (!p) return;
    var dev = P.PARAMS.filter(function (x) { return p.v[x.k] != null; }).sort(function (a, b) { return Math.abs(p.v[b.k] - 50) - Math.abs(p.v[a.k] - 50); }).slice(0, 8), f = famOf(id), nk = P.SCENT[id] ? P.SCENT[id][1] : 'h';
    var h = '<div class="ps-ih" style="--c:' + P.packColor(id) + '"><span>' + p.id + ' · ' + esc(p.series) + ' · ' + esc(f.n) + '</span><b>' + esc(p.n) + '</b><small>' + esc(p.en) + '</small></div>' +
      '<div class="ps-scent" style="--c:' + P.packColor(id) + '"><span class="ps-ev">' + vialSvg(P.packColor(id)) + '</span><div><b>' + esc(P.scentOf(id)) + '</b><small>' + esc(P.accordOf(id).join('・')) + '</small><em>天生在' + noteName(nk) + '（' + esc(P.NOTES.filter(function (N) { return N.id === nk; })[0].layer) + '）</em></div></div><p>' + esc(p.d) + '</p>';
    if (f.id === 'dk') h += '<p class="ps-mini">' + esc(f.d) + '</p>';
    if (p.core) h += '<dl class="ps-dl"><dt>思考模式</dt><dd>' + esc(p.think) + '</dd><dt>語言風格</dt><dd>' + esc(p.speech) + '</dd><dt>開心時</dt><dd>' + esc(p.happy) + '</dd><dt>生氣時</dt><dd>' + esc(p.angry) + '</dd><dt>日常習慣</dt><dd>' + esc(p.habit) + '</dd><dt>專屬事件</dt><dd>' + esc(p.event) + '</dd></dl>';
    h += '<p class="ps-quote">「' + esc(p.say) + '」</p><h4 class="ps-gh">參數特徵</h4>' + dev.map(function (x) { return '<div class="ps-pbar"><span>' + esc(x.n) + '</span><i><b style="width:' + p.v[x.k] + '%;background:' + P.packColor(id) + '"></b></i><em>' + p.v[x.k] + '</em></div>'; }).join('');
    var others = S.rc.traits.filter(function (t) { return t.id !== id; });
    if (others.length) h += '<h4 class="ps-gh">和目前配方的兼容</h4>' + others.map(function (t) { var c = P.compat(id, t.id); return '<p class="ps-mini">× ' + esc(P.PACK[t.id].n) + '：<b>' + c.score + '</b>　' + esc(c.label) + '</p>'; }).join('');
    var inRc = S.rc.traits.some(function (t) { return t.id === id; });
    h += '<div class="ps-btns">' + (cur() && !inRc && S.rc.traits.length < limit() ? '<button type="button" class="ps-btn" data-a="addPack" data-k="' + id + '">放上香精架</button>' : '') + '<button type="button" class="ps-btn2" data-a="close">關閉</button></div>';
    openSheet(h);
  }

  // ---------- 配方 ----------
  function offBottle(n) { return P.BOTTLES[(n * 7) % P.BOTTLES.length]; }
  function offFinish(n) { return P.FINISHES[n % P.FINISHES.length]; }
  function offRc(o, n) { var b = offBottle(n); return P.norm({ name: o.n, traits: o.traits, color: o.c, retain: 60, bottle: b, glass: B.DEF[b].g, finish: offFinish(n) }); }
  function vRecipes() {
    var h = '<section class="ps-sec"><div class="ps-h"><b>官方調香配方</b><span>20 款</span></div><div class="ps-recs">';
    P.OFFICIAL.forEach(function (o, n) {
      var rc = offRc(o, n);
      h += '<div class="ps-rec" style="--c:' + o.c + '">' + thumbBox('off:' + o.id + ':' + rc.finish, rc, 150, 200, {}, 'rec') + '<div><b>' + esc(o.n) + '</b><small>' + esc(o.en) + '</small><p>' + o.traits.map(function (t) { return esc(P.scentOf(t.id)) + '（' + esc(P.PACK[t.id].n) + '）' + t.w + '%'; }).join(' · ') + '</p><p class="ps-mini">' + esc(o.d) + '</p><button type="button" class="ps-btn2" data-a="useOff" data-k="' + o.id + '">複製配方到調香台</button></div></div>';
    });
    h += '</div></section>';
    var favs = P.store.favs();
    h += '<section class="ps-sec"><div class="ps-h"><b>我收藏的配方</b><span>' + favs.length + '</span></div>' + (favs.length ? '<div class="ps-list">' + favs.map(function (f) {
      return '<div class="ps-item"><i class="ps-sw">' + bottle(f.recipe, 'xs') + '</i><div><b>' + esc(f.recipe.name || '未命名') + '</b><small>' + f.recipe.traits.map(function (t) { return P.PACK[t.id].n; }).join('、') + '</small></div><button type="button" class="ps-btn2" data-a="useFav" data-k="' + f.id + '">使用</button><button type="button" class="ps-x" data-a="unfav" data-k="' + f.id + '" aria-label="刪除">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>';
    }).join('') + '</div>' : '<p class="ps-mini">在調香台按「收藏配方」就會出現在這裡，可以套到不同角色。</p>') + '</section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>匯入配方</b></div><textarea class="ps-ta" data-i="imp" rows="3" placeholder="貼上分享碼（WP1:…）或配方 JSON"></textarea><button type="button" class="ps-btn2 wide" data-a="import">匯入到調香台</button><p class="ps-mini">分享的配方只有性格和瓶子外觀，不包含任何聊天或記憶。</p></section>';
    return h;
  }

  // ---------- 收藏櫃 ----------
  function slotOf(cid, id) { return P.store.of(cid).slots.filter(function (s) { return s.id === id; })[0] || null; }
  function cabCell(ch, s, on) {
    var key = s ? 'slot:' + ch.id + ':' + s.id + ':' + s.at : 'orig:' + ch.id, rc = s ? s.recipe : P.norm({ bottle: 'P026', glass: 'clear', retain: 100 });
    return '<button type="button" class="ps-cbot' + (on ? ' on' : '') + (s ? '' : ' orig') + '" data-a="cabItem" data-c="' + esc(ch.id) + '" data-k="' + (s ? s.id : '') + '">' + (on ? '<em class="ps-onrib">使用中</em>' : '') + thumbBox(key, rc, 150, 200, {}) + '<b>' + esc(s ? s.name : '原始人格') + '</b><small>' + (s ? fmt(s.at) : '永遠保留') + '</small></button>';
  }
  function ghostCell() {
    return '<button type="button" class="ps-cbot ghost" data-a="tab" data-k="mix"><span class="ps-bimg"><svg viewBox="0 0 40 64" aria-hidden="true"><path d="M15.5 9h9v8.5c7.5 2.6 11.5 8.6 11.5 16.5v19.5c0 4.2-3 6.5-6.5 6.5h-19C7 60 4 57.7 4 53.5V34c0-7.9 4-13.9 11.5-16.5zM14 3h12v4H14z" stroke-dasharray="2.4 2.4" stroke-width="1"/><path d="M20 32v14M13 39h14" stroke-width="1.4"/></svg></span><b>調一瓶新的</b><small>去調香台</small></button>';
  }
  function vCab() {
    var c = cur(), order = c ? [c].concat(S.chars.filter(function (x) { return x.id !== c.id; })) : S.chars.slice(), h = '', sh = '', shown = 0;
    h += '<section class="ps-cabh"><small>PERSONA CABINET</small><b>人格香水收藏櫃</b><p>封好的每一瓶都是獨立的人格預設，永久保存。<br>點一瓶就能套用、分享或恢復原始人格。</p></section>';
    order.forEach(function (ch, i) {
      var st = P.store.of(ch.id); if (i > 0 && !st.slots.length) return; shown++;
      var act = st.slots.filter(function (s) { return s.id === st.active; })[0];
      sh += '<section class="ps-shelf"><div class="ps-plaque">' + avatarHtml(ch, 'ps-av sm') + '<span><b>' + esc(ch.name) + '</b><small>' + (act ? '正在用「' + esc(act.name) + '」' : '原始人格') + ' · ' + st.slots.length + ' / 30 瓶</small></span></div>' +
        '<div class="ps-shrow">' + cabCell(ch, null, !st.active) + st.slots.slice().sort(function (a, b) { return b.at - a.at; }).map(function (s) { return cabCell(ch, s, st.active === s.id); }).join('') + (i === 0 && c ? ghostCell() : '') + '</div></section>';
    });
    if (shown) h += '<div class="ps-cab">' + sh + '</div>';
    else h += '<section class="ps-empty"><b>收藏櫃還是空的</b><p>先選一位角色，在調香台調一瓶、封瓶，就會擺上來。</p><button type="button" class="ps-btn" data-a="who">選角色</button></section>';
    return h;
  }
  function cabSheet(cid, id) {
    var ch = charOf(cid); if (!ch) return; S.cab = { cid: cid, id: id };
    var st = P.store.of(cid), s = id ? slotOf(cid, id) : null;
    if (!s) {
      openSheet('<div class="ps-ih" style="--c:' + B.BASE_TINT + '"><span>' + esc(ch.name) + '</span><b>原始人格</b><small>ORIGINAL · 永遠保留</small></div><p>角色本來的樣子（官方或你寫的人設）。不管封了幾瓶、換了幾次，原始人格都在這裡，隨時可以恢復。</p><div class="ps-menu">' +
        (st.active ? '<button type="button" data-a="cabOrig">恢復 ' + esc(ch.name) + ' 的原始人格</button>' : '<button type="button" disabled>' + esc(ch.name) + ' 現在就是原始人格</button>') + '</div><button type="button" class="ps-btn2 wide" data-a="close">關閉</button>');
      return;
    }
    var on = st.active === s.id, key = 'big:' + cid + ':' + s.id + ':' + s.at;
    var h = '<div class="ps-cabbig">' + thumbBox(key, s.recipe, 360, 460, { tag: true, sign: s.recipe.tag.sign ? ch.name : '' }, 'xl') + '<div class="ps-label sm">' + labelHtml(s.recipe, ch) + '</div></div>' +
      '<div class="ps-menu">' + (on ? '<button type="button" disabled>' + esc(ch.name) + ' 正在用這瓶</button>' : '<button type="button" class="hi" data-a="cabApply">套用到 ' + esc(ch.name) + '</button>') +
      '<button type="button" data-a="editSlot">在調香台編輯</button><button type="button" data-a="cabOther">套用到其他角色…</button><button type="button" data-a="cabCard">做成分享卡</button><button type="button" data-a="slotShare">複製分享碼</button>' +
      '<button type="button" data-a="branch">複製成新分支</button><button type="button" data-a="rename">改名</button>' + (st.active ? '<button type="button" data-a="cabOrig">恢復 ' + esc(ch.name) + ' 的原始人格</button>' : '') + '<button type="button" class="bad" data-a="slotDel">刪除這瓶</button></div>';
    if (s.hist && s.hist.length) h += '<h4 class="ps-gh">版本紀錄</h4><div class="ps-list">' + s.hist.map(function (v, i) { return '<div class="ps-item"><div><b>' + fmt(v.at) + '</b><small>' + (v.recipe.traits.map(function (t) { return P.scentOf(t.id) + (t.d != null ? ' ' + t.d + '滴' : ' ' + t.w + '%'); }).join('、') || '只調了說話方式') + '</small></div><button type="button" class="ps-btn2" data-a="restore" data-i="' + i + '">恢復</button></div>'; }).join('') + '</div>';
    openSheet(h + '<button type="button" class="ps-btn2 wide" data-a="close">關閉</button>');
    fillThumbs(sheetWrap);
  }
  function otherSheet() {
    var cab = S.cab, s = cab && slotOf(cab.cid, cab.id); if (!s) return;
    var list = S.chars.filter(function (c) { return c.id !== cab.cid; });
    if (!list.length) { toast('還沒有其他角色'); return; }
    openSheet('<b class="ps-st">把「' + esc(s.name) + '」套到誰身上？</b><p class="ps-mini">會在那位角色的收藏櫃多一瓶並立刻套用；TA 原本的人格一樣保留，隨時可以恢復。</p><div class="ps-whos">' + list.map(function (c) { var a = P.store.active(c.id); return '<button type="button" class="ps-whob" data-a="cabTo" data-k="' + esc(c.id) + '">' + avatarHtml(c) + '<span>' + esc(c.name) + '</span><small>' + (a ? esc(a.name) : '原始人格') + '</small></button>'; }).join('') + '</div><button type="button" class="ps-btn2 wide" data-a="close">取消</button>');
  }
  // 分享卡：3D 瓶子＋名稱＋香調，畫成一張圖
  function shareCard(rc, ch) {
    var cv = document.createElement('canvas'), W0 = 720, H0 = 1040; cv.width = W0; cv.height = H0;
    var g = cv.getContext('2d'), nt = P.notes(rc), b = B.info(rc.bottle), fin = B.find(B.FIN, rc.finish).c, serif = '"Didot","Bodoni 72","Songti TC","Noto Serif TC",Georgia,serif';
    function draw(img) {
      var bg = g.createLinearGradient(0, 0, 0, H0); bg.addColorStop(0, '#FFF8F1'); bg.addColorStop(1, '#F8E6E6'); g.fillStyle = bg; g.fillRect(0, 0, W0, H0);
      var rg = g.createRadialGradient(W0 / 2, 330, 40, W0 / 2, 330, 330); rg.addColorStop(0, 'rgba(255,255,255,.95)'); rg.addColorStop(1, 'rgba(250,215,228,0)'); g.fillStyle = rg; g.fillRect(0, 0, W0, 700);
      g.strokeStyle = fin[1]; g.lineWidth = 4; g.strokeRect(24, 24, W0 - 48, H0 - 48); g.lineWidth = 1.5; g.strokeRect(36, 36, W0 - 72, H0 - 72);
      g.fillStyle = '#B08A50'; g.textAlign = 'center'; g.font = 'italic 600 20px ' + serif; g.fillText('W A R M T H   O S  ·  P E R S O N A   P E R F U M E R Y', W0 / 2, 84);
      if (img) g.drawImage(img, W0 / 2 - 210, 100, 420, 540); else { g.fillStyle = P.colorOf(rc); g.beginPath(); g.arc(W0 / 2, 380, 150, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#5B2A3A'; g.font = 'italic 700 54px ' + serif; g.fillText(rc.name || '未命名的香', W0 / 2, 712);
      if (ch) { g.fillStyle = '#C46F88'; g.font = 'italic 26px ' + serif; g.fillText('pour ' + ch.name, W0 / 2, 752); }
      g.fillStyle = '#8A6A50'; g.font = '22px ' + serif;
      [['TOP 前調', 't'], ['HEART 中調', 'h'], ['BASE 後調', 'b']].forEach(function (r, i) { g.fillText(r[0] + '　' + (nt[r[1]].map(function (x) { return x.scent; }).join('、') || '—'), W0 / 2, 810 + i * 38); });
      g.fillStyle = '#9C8291'; g.font = '19px ' + serif; g.fillText(b.id.replace('P', 'No.') + ' ' + b.n + '・' + b.k + '　·　定香 ' + rc.fix + '%　稀釋 ' + rc.dil + '%', W0 / 2, 950);
      var comp = P.composition(rc), x = 120, wAll = W0 - 240; comp.forEach(function (c) { var w = wAll * c.pct / 100; if (w <= 0) return; g.fillStyle = c.id ? P.packColor(c.id) : '#E3DCEB'; g.fillRect(x, 972, w, 12); x += w; });
      var url = cv.toDataURL('image/png');
      openSheet('<b class="ps-st">分享卡</b><img class="ps-card-img" alt="人格香水分享卡" src="' + url + '"><div class="ps-btns"><a class="ps-btn2 ps-alink" download="' + esc((rc.name || '人格香水') + '.png') + '" href="' + url + '">儲存圖片</a>' + (navigator.share ? '<button type="button" class="ps-btn2" data-a="cardShare">分享</button>' : '') + '</div><p class="ps-mini">卡片上只有香水名稱、香調和瓶子，沒有任何聊天或記憶。要讓別人拿到配方，記得也附上分享碼。</p><button type="button" class="ps-btn2 wide" data-a="close">關閉</button>');
      S.cardUrl = url; S.cardName = (rc.name || '人格香水') + '.png';
    }
    var shot = has3d() ? window.PS3D.snap(rc, 420, 540, { tag: false }) : '';
    if (shot) { var im = new Image(); im.onload = function () { draw(im); }; im.onerror = function () { draw(null); }; im.src = shot; } else draw(null);
  }

  // ---------- 商店 ----------
  var SHOP = [['基礎人格調配', 0], ['普通性格包', 3000], ['動物系性格包', 4000], ['稀有人格包', 6000], ['暗黑人格劇情包', 9000], ['特殊機制人格包', 14000], ['官方預設人格配方', 3000], ['進階人格工作室', 14000], ['專家人格工作室', 24000], ['額外十個配方存檔', 3000], ['經典二次元合集', 24000], ['動物人格合集', 29000], ['暗黑人格合集', 44000], ['高級機制合集', 64000]];
  function vShop() {
    var used = P.store.used(), n = P.PACKS.filter(function (p) { return used[p.id]; }).length;
    var h = '<section class="ps-pass"><small>WARMTH PERSONA · PREMIUM COLLECTION</small><b>人格研究所永久通行證</b><span>PERSONA ALL ACCESS</span>' +
      '<div class="ps-tiers"><div class="on"><em>內測限定</em><b>¥98</b><small>49,000 虹幣</small></div><div><em>上架首發</em><b>¥128</b><small>64,000 虹幣</small></div><div><em>正式原價</em><b>¥198</b><small>99,000 虹幣</small></div></div>' +
      '<ul><li>72 種人格香精</li><li>36 款香水瓶</li><li>20 款官方調香配方</li><li>40 項深度人格參數</li><li>五層人格獨立設定</li><li>進階及專家調香模式</li><li>口癖與語言工作室</li><li>情緒反應研究室</li><li>人格兼容檢測</li><li>無限自訂配方存檔</li><li>人格匯出與分享</li></ul>' +
      '<p class="ps-beta">內測期間全部開放，不扣虹幣。上面的價格只是之後的標示。</p></section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>單項價格</b><span>¥1 = 500 虹幣</span></div><div class="ps-price">' + SHOP.map(function (s) { return '<div><span>' + s[0] + '</span><b>' + (s[1] ? s[1].toLocaleString('en-US') + ' 虹幣' : '免費') + '</b></div>'; }).join('') + '</div><p class="ps-mini">買斷的是人格功能與素材；AI 對話、即時語音和額外生成仍照原本計費。</p></section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>人格成就圖鑑</b><span>' + n + ' / ' + P.PACKS.length + '</span></div><div class="ps-ach">' + Object.keys(P.SERIES).map(function (k) {
      var all = P.PACKS.filter(function (p) { return p.s === k; }), got = all.filter(function (p) { return used[p.id]; }).length;
      return '<div style="--c:' + P.SERIES[k].c + '"><b>' + P.SERIES[k].n + '</b><i><b style="width:' + Math.round(got / all.length * 100) + '%"></b></i><small>' + got + ' / ' + all.length + (got === all.length ? ' · 全收集' : '') + '</small></div>';
    }).join('') + '</div></section>';
    return h;
  }

  // ---------- 底板 ----------
  function openSheet(html) {
    sheetWrap.innerHTML = '<div class="ps-scrim" data-a="close"></div><div class="ps-sheet" role="dialog" aria-modal="true"><i class="ps-grab"></i>' + html + '</div>';
    sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
  }
  function closeSheet() { sheetWrap.classList.remove('on'); setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }
  function whoSheet() {
    if (!S.chars.length) { openSheet('<b class="ps-st">還沒有角色</b><p class="ps-mini">先到聊天加一位角色。</p><button type="button" class="ps-btn2 wide" data-a="close">好</button>'); return; }
    openSheet('<b class="ps-st">要調誰的人格香水？</b><div class="ps-whos">' + S.chars.map(function (c) { var a = P.store.active(c.id); return '<button type="button" class="ps-whob" data-a="setWho" data-k="' + esc(c.id) + '" aria-pressed="' + (c.id === S.cid) + '">' + avatarHtml(c) + '<span>' + esc(c.name) + '</span><small>' + (a ? esc(a.name) : '原始人格') + '</small></button>'; }).join('') + '</div>');
  }

  // ---------- 即時更新（滴香精、拖滑桿時不整頁重畫） ----------
  function live() {
    var rc = S.rc, d = P.dropsOf(rc);
    var set = function (sel, html) { root.querySelectorAll('[data-live="' + sel + '"]').forEach(function (e) { e.innerHTML = html; }); };
    rc.traits.forEach(function (t, i) {
      set('w' + i, t.w + '%'); set('d' + i, d[i] + ' 滴'); set('dv' + i, d[i] + ' 滴 · ' + t.w + '%');
      set('k' + i, t.k + '%'); set('kl' + i, P.level(t.k));
    });
    set('capb', capBadge()); set('meter', meterHtml());
    set('retain', rc.retain + '%'); set('comp', compHtml()); set('compat', compatHtml()); set('notes', notesHtml()); set('show', rc.emo.show + '%'); set('swing', rc.emo.swing + '%');
    set('fix', rc.fix + '%'); set('fixl', fixLabel(rc.fix)); set('dil', rc.dil + '%'); set('dill', dilLabel(rc.dil));
    if (!has3d()) { set('bottle', bottle(rc, true)); set('sbottle', bottle(rc, 'big')); } else set3d();
    var st = view.querySelector('[data-live="steps"]'); if (st) st.outerHTML = stepsHtml();
    if (!stageEl.hidden) stageSet('label', labelHtml());
    if (S.open.params) { var V = P.compute(rc); P.PARAMS.forEach(function (p) { set('p_' + p.k, String(V[p.k])); var r = view.querySelector('input[data-r="prm"][data-k="' + p.k + '"]'); if (r && document.activeElement !== r) r.value = V[p.k]; }); }
  }

  // ---------- 動作 ----------
  function saveSlot(apply, asNew) {
    var c = cur(); if (!c) return;
    var name = S.rc.name || (asNew || !S.slotId ? '' : S.slotName) || ('人格香水 ' + (P.store.of(c.id).slots.length + 1));
    var s = P.store.put(c.id, { id: asNew ? '' : S.slotId, name: name, recipe: S.rc });
    if (!s) { toast('收藏櫃滿了（每位角色最多 30 瓶），先刪掉幾瓶'); return; }
    S.slotId = s.id; S.slotName = s.name; S.dirty = false;
    var sealed = !stageEl.hidden;
    if (apply) { P.store.setActive(c.id, s.id); toast((sealed ? '封瓶好了，' : '') + '已套用「' + s.name + '」，下一則回覆就生效'); } else toast((sealed ? '封瓶好了：' : '已儲存') + '「' + s.name + '」，在收藏櫃裡');
    if (sealed) closeStage(); else render(true);
  }
  function seal(apply, asNew) {
    if (has3d() && !stageEl.hidden) { window.PS3D.cork(false); window.PS3D.spray(); }
    SFX.play('spray'); SFX.play('clink', 0.35); buzz([10, 40, 18]);
    setTimeout(function () { saveSlot(apply, asNew); }, has3d() && !stageEl.hidden ? 750 : 0);
  }
  function loadRecipe(rc, name) { var m = S.rc.mode; S.rc = P.norm(rc); if (!rc.mode) S.rc.mode = S.rc.traits.length > 3 ? 'adv' : m; if (name) S.rc.name = name; S.slotId = ''; S.slotName = ''; touch(); S.mixed = false; S.tab = 'mix'; render(); }
  function preview() {
    var c = cur(); if (!c || S.pvBusy) return;
    var d = c.data || {}, base = '你是「' + c.name + '」。' + (d.personaLine || '') + '\n人設：' + String(d.persona || '').slice(0, 600) + (d.speech && d.speech.catchphrases && d.speech.catchphrases.length ? '\n口頭禪：' + d.speech.catchphrases.join('、') : '');
    var tail = '\n只用繁體中文，像傳聊天訊息一樣回一到兩句，不要加引號、不要解釋。', line = S.pvLine || '今天下雨了，你在做什麼？';
    var ask = function (sys) { return W.api('/api/ai/design', { body: { system: sys + tail, prompt: '對方傳來：' + line, maxTokens: 220 } }).then(function (r) { return String((r && r.text) || '').trim() || '（沒有回覆）'; }); };
    S.pvBusy = true; render(true);
    Promise.all([ask(base), ask(base + '\n\n' + P.promptOf(S.rc, { name: S.rc.name || '自訂人格' }))]).then(function (x) { S.pv = { a: x[0], b: x[1] }; }, function (e) { toast((e && e.message) || '試香失敗，等一下再試'); }).then(function () { S.pvBusy = false; render(true); });
  }
  // 官方配方：照比例換成 T 滴（最大餘數法），留一點空間給滴管
  function fillDrops(rc, T) {
    var ws = rc.traits.map(function (t) { return t.w; }), tot = sum(ws) || 1, raw = ws.map(function (w) { return w / tot * T; }), d = raw.map(Math.floor), left = T - sum(d);
    raw.map(function (r, i) { return [r - Math.floor(r), i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, left).forEach(function (x) { d[x[1]]++; });
    var tr = rc.traits.map(function (t, i) { return Object.assign({}, t, { d: d[i] }); });
    return P.addDrop(Object.assign({}, rc, { traits: tr }), 0, 0);
  }
  function reweigh() { if (S.rc.traits.length) S.rc.traits = P.addDrop(S.rc, 0, 0); }
  function setTheme(k) {
    S.theme = k; lsSet('warmth.persona.theme', k);
    root.querySelectorAll('.ps-vit, .ps-vitrine').forEach(function (el) { THEMES.forEach(function (t) { el.classList.remove('th-' + t[0]); }); el.classList.add('th-' + k); });
    stageEl.querySelectorAll('[data-a="thm"]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-k') === k)); });
    var tb = view.querySelector('[data-a="theme"]'); if (tb) tb.setAttribute('aria-label', '換場景：' + THEMES.filter(function (t) { return t[0] === k; })[0][1]);
  }
  function applySkin(k) {
    var sk = skinOf(k) || SKINS[0]; S.ui = sk[0];
    SKINS.forEach(function (x) { root.classList.remove('ui-' + x[0]); });
    root.classList.add('ui-' + sk[0]); root.classList.toggle('dark', !!sk[4]);
    var de = document.documentElement; de.style.setProperty('--wos-bg', sk[3]); de.style.colorScheme = sk[4] ? 'dark' : 'light';
    var b = document.getElementById('psui'); if (b) b.setAttribute('aria-label', '介面風格：' + sk[1]);
  }
  function skinRows() {
    return SKINS.map(function (x) {
      return '<button type="button" class="ps-skin" role="radio" data-a="skin" data-k="' + x[0] + '" aria-checked="' + (S.ui === x[0]) + '"><span class="ps-skpv sk-' + x[0] + '" aria-hidden="true"><span></span><em></em></span>' +
        '<span><b>' + x[1] + '</b><small>' + x[2] + '</small></span><i aria-hidden="true">' + svg('M5 12.5l4.2 4.2L19 7') + '</i></button>';
    }).join('');
  }
  function skinSheet() {
    openSheet('<b class="ps-st">介面風格</b><p class="ps-mini">換整個調香沙龍的配色；香水瓶場景會跟著換，之後也能在調香台另外換。</p><div class="ps-skins" role="radiogroup" aria-label="介面風格">' + skinRows() + '</div>' +
      '<p class="ps-skhint">只換這一頁的外觀，不會動到角色、配方和任何設定。</p>');
  }
  function setSkin(k) {
    var sk = skinOf(k); if (!sk) return;
    lsSet('warmth.persona.ui', k); applySkin(k); setTheme(k);
    sheetWrap.querySelectorAll('[data-a="skin"]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-k') === k)); });
    SFX.play('clink'); buzz(8); toast('介面：' + sk[1]);
  }
  function look(g, k) {
    var rc = S.rc;
    if (g === 'tag.font' || g === 'tag.pat') { var f = g.slice(4); if (rc.tag[f] === k) return; rc.tag[f] = k; }
    else { if (rc[g] === k) return; rc[g] = k; }
    touch(); set3d(); SFX.play(g === 'finish' || g === 'glass' ? 'clink' : 'knock');
    if (!stageEl.hidden) { stageSet('cpanel', cpanelHtml()); stageSet('label', labelHtml()); fillThumbs(stageEl); var fb = stageEl.querySelector('[data-a="look"][data-g="' + g + '"][data-k="' + k + '"]'); if (fb) fb.focus(); }
    else render(true);
  }
  function scrollToId(id) { var el = document.getElementById(id); if (el) view.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: 'smooth' }); }
  function act(a, el) {
    var k = el.getAttribute('data-k'), i = +el.getAttribute('data-i'), rc = S.rc;
    if (a === 'back') { if (!sheetWrap.hidden) closeSheet(); else if (!stageEl.hidden) closeStage(); else W.back(); return; }
    if (a === 'close') { closeSheet(); return; }
    if (a === 'tab') { S.tab = k; render(); return; }
    if (a === 'who') { whoSheet(); return; }
    if (a === 'ui') { skinSheet(); return; }
    if (a === 'skin') { setSkin(k); return; }
    if (a === 'setWho') { closeSheet(); if (S.dirty && !confirm('目前這瓶還沒封瓶，換角色會清掉，確定嗎？')) return; pickChar(k); render(); return; }
    if (a === 'mode') { rc.mode = k; if (k === 'simple' && rc.traits.length > 3) { rc.traits = rc.traits.slice(0, 3); reweigh(); toast('簡易模式最多三種，多的先拿掉了'); } touch(); render(true); return; }
    if (a === 'pick') { pickSheet(k); return; }
    if (a === 'step') {
      if (k === 's-mix') { act('shake', el); return; }
      if (k === 's-seal' || k === 's-apply') { act('stage', el); return; }
      if (k === 's-test' && !S.open.pv) { S.open.pv = true; render(true); }
      scrollToId(k === 's-drop' ? 's-drop' : k); return;
    }
    if (a === 'drop') { if (+k > 0) dripN(i, 1); else { rc.traits = P.addDrop(rc, i, -1); touch(); live(); } return; }
    if (a === 'clearDrops') { if (!rc.traits.length) return; rc.traits = rc.traits.map(function (t) { return Object.assign({}, t, { d: 0, w: 0 }); }); S.mixed = false; touch(); live(); SFX.play('pop'); toast('瓶子倒空了（香精還在架上）'); return; }
    if (a === 'shake') { if (has3d()) window.PS3D.shake(); SFX.play('shake'); buzz([18, 50, 18, 50, 18, 50, 18]); if (rc.traits.length && P.dropsTotal(rc) > 0) { S.mixed = true; setTimeout(live, 1200); toast('搖勻了：香氣慢慢融合在一起'); } else toast('瓶子裡只有本香，先滴幾滴香精吧'); return; }
    if (a === 'cork') { if (has3d()) window.PS3D.cork(!window.PS3D.isOpen()); return; }
    if (a === 'sfx') { S.sfx = !S.sfx; lsSet('warmth.persona.sfx', S.sfx ? '1' : '0'); if (S.sfx) SFX.play('clink'); toast(S.sfx ? '音效和震動開了' : '音效和震動關了'); if (!stageEl.hidden) paintStage(); else render(true); return; }
    if (a === 'theme') { var ix = 0; THEMES.forEach(function (t, n) { if (t[0] === S.theme) ix = n; }); var nx = THEMES[(ix + 1) % THEMES.length]; setTheme(nx[0]); toast('場景：' + nx[1]); return; }
    if (a === 'thm') { setTheme(k); SFX.play('knock'); return; }
    if (a === 'vol') { var v = +k, n0 = sum(P.dropsOf(rc)); if (v < n0 && P.hasDrops(rc)) { toast('已經滴了 ' + n0 + ' 滴，先減到 ' + v + ' 滴以下'); return; } rc.vol = v; touch(); SFX.play('knock'); render(true); return; }
    if (a === 'look') { look(el.getAttribute('data-g'), k); return; }
    if (a === 'tagSign') { rc.tag.sign = !rc.tag.sign; touch(); set3d(); stageSet('cpanel', cpanelHtml()); stageSet('label', labelHtml()); return; }
    if (a === 'bottles') { bottlesSheet(); return; }
    if (a === 'bser') { S.bser = +k; var scope = !sheetWrap.hidden ? sheetWrap : stageEl; scope.querySelectorAll('[data-a="bser"]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-k') === S.bser)); }); var gr = scope.querySelector('[data-live="bgrid"]'); if (gr) { gr.innerHTML = bottleGrid(); fillThumbs(scope); } return; }
    if (a === 'bottle') {
      if (rc.bottle !== k) { rc.bottle = k; rc.glass = B.DEF[k].g; touch(); }
      SFX.play('knock'); SFX.play('clink', 0.12); buzz(10);
      var bi = B.info(k);
      if (!sheetWrap.hidden) { closeSheet(); render(true); toast('換成「' + bi.n + '・' + bi.k + '」'); }
      else if (!stageEl.hidden) { stageSet('cpanel', cpanelHtml()); stageSet('label', labelHtml()); fillThumbs(stageEl); }
      if (has3d()) { set3d(); window.PS3D.spin(4); } else stageSet('sbottle', bottle(rc, 'big'));
      return;
    }
    if (a === 'stab') { S.stab = k; stageSet('ctabs', ctabsHtml()); stageSet('cpanel', cpanelHtml()); fillThumbs(stageEl); return; }
    if (a === 'zoomIn' || a === 'zoomOut') { if (has3d()) window.PS3D.zoom(a === 'zoomIn' ? 1.15 : 1 / 1.15); return; }
    if (a === 'fam') { S.fam = k; sheetWrap.querySelectorAll('[data-a="fam"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-k') === k)); }); var pl = document.getElementById('psplist'), q0 = sheetWrap.querySelector('[data-i="pq"]'); if (pl) pl.innerHTML = essList(q0 ? q0.value.trim() : ''); return; }
    if (a === 'dexFam') { S.fam = k; render(true); return; }
    if (a === 'famView') { S.famView = k === '1'; S.fam = ''; render(true); return; }
    if (a === 'note') { var tn = rc.traits[i]; if (!tn) return; if (P.SCENT[tn.id] && P.SCENT[tn.id][1] === k) delete tn.n; else tn.n = k; touch(); render(true); return; }
    if (a === 'stage') { if (!rc.traits.length && !confirm('香精架是空的，瓶子裡只有角色原本的香。要直接去封瓶嗎？')) return; openStage(); return; }
    if (a === 'stageClose') { closeStage(); return; }
    if (a === 'pickOne' || a === 'addPack') {
      var tgt = a === 'addPack' ? 'traits' : S.pickFor;
      if (tgt === 'traits') {
        if (rc.traits.length >= limit()) { toast('這個模式最多 ' + limit() + ' 種'); return; }
        if (rc.traits.length && !P.hasDrops(rc)) { var dd = P.dropsOf(rc); rc.traits = rc.traits.map(function (t, n) { return Object.assign({}, t, { d: dd[n] }); }); }
        rc.traits.push({ id: k, w: 0, k: 70, d: 0 }); reweigh();
        toast('放上香精架了：' + P.scentOf(k) + '（' + P.PACK[k].n + '）· 長按吸取、拖到瓶口滴進去');
        SFX.play('clink');
      } else rc.layers[tgt].push({ id: k, w: 50, k: 70 });
      touch(); closeSheet(); if (a === 'addPack') S.tab = 'mix'; render(a !== 'addPack'); return;
    }
    if (a === 'rm') { rc.traits.splice(i, 1); reweigh(); touch(); render(true); return; }
    if (a === 'lrm') { rc.layers[k].splice(i, 1); touch(); render(true); return; }
    if (a === 'info') { infoSheet(k); return; }
    if (a === 'fold') { S.open[k] = !S.open[k]; render(true); return; }
    if (a === 'pfree') { delete rc.params[k]; touch(); render(true); return; }
    if (a === 'pfreeAll') { rc.params = {}; touch(); render(true); return; }
    if (a === 'ctx') { var x = rc.ctx[k] || (rc.ctx[k] = { on: false, pack: '', note: '' }); x.on = !x.on; if (x.on && !x.pack) { var c0 = P.CONTEXTS.filter(function (c) { return c.id === k; })[0]; x.pack = c0 && c0.def || ''; } touch(); render(true); return; }
    if (a === 'preview') { preview(); return; }
    if (a === 'saveApply') { seal(true); return; }
    if (a === 'saveOnly') { if (stageEl.hidden) saveSlot(false); else seal(false); return; }
    if (a === 'saveAs') { seal(false, true); return; }
    if (a === 'fav') { if (!rc.traits.length) { toast('先放一種香精'); return; } P.store.fav(rc); toast('收藏好了，在「配方」裡'); return; }
    if (a === 'share') { copy(P.shareCode(rc), '分享碼已複製（不含任何聊天和記憶）'); return; }
    if (a === 'json') { copy(JSON.stringify(P.exportJSON(rc), null, 2), '配方 JSON 已複製'); return; }
    if (a === 'reset') { if (!confirm('把調香台清空，重新調一瓶？（收藏櫃裡封好的不受影響）')) return; var m = rc.mode; S.rc = P.blank(); S.rc.mode = m; S.slotId = ''; S.slotName = ''; S.mixed = false; touch(); render(true); return; }
    if (a === 'series') { S.dex = k; S.q = ''; render(); return; }
    if (a === 'useOff') { var o = P.OFFICIAL.filter(function (y) { return y.id === k; })[0]; if (!o) return; if (!cur()) { toast('先選一位角色'); whoSheet(); return; } var on = P.OFFICIAL.indexOf(o), orc = offRc(o, on); orc.from = o.id; orc.traits = fillDrops(orc, Math.round(orc.vol * 0.65)); loadRecipe(orc); toast('已放到調香台：「' + o.n + '」· 瓶裡還有空間，可以再滴'); return; }
    if (a === 'useFav') { var f = P.store.favs().filter(function (y) { return y.id === k; })[0]; if (f) { if (!cur()) { whoSheet(); return; } loadRecipe(f.recipe); } return; }
    if (a === 'unfav') { P.store.unfav(k); render(true); return; }
    if (a === 'import') { var ta = view.querySelector('[data-i="imp"]'), r = P.parse(ta && ta.value); if (!r) { toast('看不懂這段，確認是分享碼或配方 JSON'); return; } if (!cur()) { whoSheet(); return; } loadRecipe(r); toast('匯入好了'); return; }
    if (a === 'cabItem') { cabSheet(el.getAttribute('data-c'), k); return; }
    if (a === 'cardShare') { if (!S.cardUrl || !navigator.share) return; fetch(S.cardUrl).then(function (r) { return r.blob(); }).then(function (bl) { var file = new File([bl], S.cardName, { type: 'image/png' }); var data = { files: [file], title: S.cardName }; if (navigator.canShare && !navigator.canShare(data)) data = { title: S.cardName, text: '我調的人格香水' }; return navigator.share(data); }).catch(function () { /* 使用者取消 */ }); return; }
    // 收藏櫃裡某一瓶（S.cab 記著是哪位角色的哪一瓶）
    var cab = S.cab || { cid: S.cid, id: '' }, ccid = cab.cid, slot = cab.id ? slotOf(ccid, cab.id) : null, cch = charOf(ccid);
    if (a === 'cabOrig') { if (!cch) return; P.store.setActive(ccid, ''); if (ccid === S.cid) pickChar(S.cid); closeSheet(); toast(cch.name + ' 恢復成原始人格了'); render(true); return; }
    if (a === 'cabApply' && slot) { P.store.setActive(ccid, slot.id); if (ccid === S.cid) pickChar(S.cid); closeSheet(); SFX.play('spray'); toast('已套用「' + slot.name + '」到 ' + cch.name + '，下一則回覆就生效'); render(true); return; }
    if (a === 'cabOther' && slot) { otherSheet(); return; }
    if (a === 'cabTo' && slot) { var to = charOf(k), ns = to && P.store.put(k, { name: slot.name, recipe: slot.recipe }); if (!ns) { toast('那位角色的收藏櫃滿了'); return; } P.store.setActive(k, ns.id); if (k === S.cid) pickChar(S.cid); closeSheet(); toast('「' + slot.name + '」已套用到 ' + to.name + '（原始人格保留）'); render(true); return; }
    if (a === 'cabCard' && slot) { closeSheet(); setTimeout(function () { shareCard(slot.recipe, cch); }, 280); return; }
    if (a === 'editSlot' && slot) { closeSheet(); if (ccid !== S.cid) { if (S.dirty && !confirm('目前這瓶還沒封瓶，換到 ' + cch.name + ' 會清掉，確定嗎？')) return; pickChar(ccid); } S.rc = P.norm(slot.recipe); S.slotId = slot.id; S.slotName = slot.name; S.dirty = false; S.mixed = true; S.tab = 'mix'; render(); return; }
    if (a === 'branch' && slot) { closeSheet(); var bb = P.store.put(ccid, { name: slot.name + ' 分支', recipe: slot.recipe }); toast(bb ? '複製好了：「' + bb.name + '」' : '收藏櫃滿了'); render(true); return; }
    if (a === 'rename' && slot) { var nn = prompt('新名字', slot.name); if (nn && nn.trim()) { P.store.put(ccid, { id: slot.id, name: nn.trim(), recipe: slot.recipe }); if (ccid === S.cid && S.slotId === slot.id) S.slotName = nn.trim(); } closeSheet(); render(true); return; }
    if (a === 'slotShare' && slot) { copy(P.shareCode(slot.recipe), '分享碼已複製'); return; }
    if (a === 'slotDel' && slot) { if (!confirm('刪掉「' + slot.name + '」？版本紀錄也會一起刪')) return; P.store.remove(ccid, slot.id); if (ccid === S.cid && S.slotId === slot.id) { S.slotId = ''; S.slotName = ''; } closeSheet(); render(true); return; }
    if (a === 'restore' && slot) { var vv = slot.hist[i]; if (!vv) return; P.store.put(ccid, { id: slot.id, name: slot.name, recipe: vv.recipe }); if (ccid === S.cid && S.slotId === slot.id) { S.rc = P.norm(vv.recipe); S.dirty = false; } closeSheet(); toast('恢復到 ' + fmt(vv.at) + ' 的版本'); render(true); return; }
  }
  root.addEventListener('click', function (e) {
    var v = e.target.closest('[data-vial]'); if (v && e.detail === 0) { dripN(+v.getAttribute('data-vial'), 1); return; }   // 鍵盤按 Enter／空白鍵：滴一滴
    var el = e.target.closest('[data-a]'); if (!el || el.disabled) return; act(el.getAttribute('data-a'), el);
  });
  root.addEventListener('input', function (e) {
    var t = e.target, r = t.getAttribute('data-r'), inp = t.getAttribute('data-i'), rc = S.rc, i = +t.getAttribute('data-i');
    if (r === 'k') { rc.traits[i].k = +t.value; touch(); live(); return; }
    if (r === 'retain') { rc.retain = +t.value; touch(); live(); return; }
    if (r === 'fix' || r === 'dil') { rc[r] = +t.value; touch(); live(); return; }
    if (r === 'show' || r === 'swing') { rc.emo[r] = +t.value; touch(); live(); return; }
    if (r === 'prm') { rc.params[t.getAttribute('data-k')] = +t.value; touch(); live(); return; }
    if (inp === 'name') { rc.name = t.value.slice(0, 24); touch(); return; }
    if (inp === 'q') { S.q = t.value; var y = t.selectionStart; render(true); var n = view.querySelector('[data-i="q"]'); if (n) { n.focus(); try { n.setSelectionRange(y, y); } catch (er) { /* 略過 */ } } return; }
    if (inp === 'pq') { var pl = document.getElementById('psplist'); if (pl) pl.innerHTML = S.pickFor === 'traits' ? essList(t.value.trim()) : pickList(t.value.trim()); return; }
    if (inp === 'pvLine') { S.pvLine = t.value; return; }
    if (inp === 'ctxn') { var cx = rc.ctx[t.getAttribute('data-k')]; if (cx) cx.note = t.value.slice(0, 60); touch(); return; }
    if (inp === 'cp' || inp === 'words' || inp === 'ban') { rc.speech[inp] = t.value.split(/[,，、\s]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 12); touch(); return; }
    if (inp === 'call' || inp === 'selfCustom' || inp === 'sample') { rc.speech[inp] = t.value; touch(); return; }
  });
  root.addEventListener('change', function (e) {
    var t = e.target, s = t.getAttribute('data-s'), rc = S.rc;
    if (t.getAttribute('data-r') === 'prm') { render(true); return; }
    if (t.getAttribute('data-i') === 'name') { set3d(); return; }
    if (!s) return;
    if (s === 'emo') { if (t.value) rc.emo.r[t.getAttribute('data-k')] = t.value; else delete rc.emo.r[t.getAttribute('data-k')]; }
    else if (s === 'ctxp') { var cx = rc.ctx[t.getAttribute('data-k')]; if (cx) cx.pack = t.value; }
    else { rc.speech[s] = t.value; if (s === 'self') { render(true); } }
    touch();
  });
  addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (!sheetWrap.hidden) closeSheet(); else if (!stageEl.hidden) closeStage(); });

  // ---------- 開始 ----------
  paintTabs(); view.innerHTML = '<p class="ps-mini ps-pad">讀取角色中…</p>';
  loadChars().then(function () {
    var want = ''; try { want = sessionStorage.getItem('warmth.persona.char') || ''; } catch (e) { /* 略過 */ }
    if (want && charOf(want)) pickChar(want); else if (S.chars.length === 1) pickChar(S.chars[0].id); else paintWho();
    render(); load3d();
  });
})();
