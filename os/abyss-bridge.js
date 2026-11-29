/* 深藍夢境／蒸汽夢境 × WARMTH OS
   Abyss.html 是使用者提供的夢境開場與動態桌面（three.js）：深藍夢境（湖面、月亮、蝴蝶）與蒸汽夢境（薰衣草、珍珠、復古視窗）兩種主題，
   主題存在 abyss.settings.theme（WARMTH 設定或夢境裡的「主題工作室」都能切換）。
   這支在它的程式之前載入，把它接到真的 WARMTH：
   - 已經用 WARMTH 帳號登入：跳過它的登入與「連結 AI」步驟（那兩步在這裡沒有真的後端），名字沿用 WARMTH 的暱稱
   - 桌面的圖示與 Dock 打開真的 WARMTH OS 畫面；模型膠囊打開「AI 與語音」；AI 小工具顯示真的預設模型與角色
   - 被其他畫面蓋住時暫停湖面繪製與聲音，回來再繼續（省電）
   資料存在 localStorage 的 abyss.*（不和其他 warmth.* 設定混在一起）。 */
(function () {
  'use strict';
  var host = null;
  try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) host = window.parent.WarmthOS; } catch (e) { host = null; }
  window.__ABYSS_HOST__ = host;
  var LS = null;
  try { LS = window.localStorage; } catch (e) { LS = null; }
  var get = function (k) { try { return JSON.parse((LS && LS.getItem(k)) || 'null'); } catch (e) { return null; } };
  var set = function (k, v) { try { LS && LS.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // ---------- 1. 名字與登入（在它的程式讀取之前先寫好） ----------
  var nick = '';
  try { nick = ((JSON.parse((LS && LS.getItem('yowen_session')) || 'null') || {}).nick) || ''; } catch (e) { nick = ''; }
  var prof = get('abyss.profile') || {};
  if (!prof.name) { prof.name = nick || '旅人'; if (!prof.preset && !prof.avatar) prof.preset = 'moon'; set('abyss.profile', prof); }
  if (!get('abyss.session')) set('abyss.session', { via: 'warmth', at: Date.now() });
  // 舊版只有深藍夢境：沒有選過主題的人維持深藍夢境（新版預設會變成蒸汽夢境）
  var st = get('abyss.settings');
  if (!st) set('abyss.settings', { intro: 'short', quality: 'auto', reduce: false, sound: true, theme: 'abyss' });
  else if (st.theme !== 'vapor' && st.theme !== 'abyss') { st.theme = 'abyss'; set('abyss.settings', st); }

  // 開場音樂（它原本用 fetch 讀同資料夾的 music.mp3／vapor.mp3）
  window.__WARMTH_MUSIC__ = new URL('abyss-music.mp3', location.href).href;
  window.__WARMTH_MUSIC_VAPOR__ = new URL('abyss-vapor.mp3', location.href).href;

  // ---------- 2. 被蓋住時暫停（繪製、音樂、音效） ----------
  var raf = window.requestAnimationFrame.bind(window), parked = [], covered = false;
  window.requestAnimationFrame = function (cb) { if (covered) { parked.push(cb); return 0; } return raf(cb); };
  var medias = new Set(), ctxs = new Set(), resumeMedia = [];
  var origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { medias.add(this); if (covered) return Promise.resolve(); return origPlay.apply(this, arguments); };
  ['AudioContext', 'webkitAudioContext'].forEach(function (n) {
    var AC = window[n];
    if (typeof AC !== 'function') return;
    var Wrapped = function () { var c = new (Function.prototype.bind.apply(AC, [null].concat([].slice.call(arguments))))(); ctxs.add(c); return c; };
    Wrapped.prototype = AC.prototype;
    try { window[n] = Wrapped; } catch (e) {}
  });
  function setCovered(v) {
    if (v === covered) return;
    covered = v;
    if (v) {
      resumeMedia = [];
      medias.forEach(function (m) { if (!m.paused) { resumeMedia.push(m); try { m.pause(); } catch (e) {} } });
      ctxs.forEach(function (c) { try { c.state === 'running' && c.suspend(); } catch (e) {} });
    } else {
      ctxs.forEach(function (c) { try { c.state === 'suspended' && c.resume(); } catch (e) {} });
      resumeMedia.forEach(function (m) { try { origPlay.call(m).catch(function () {}); } catch (e) {} });
      resumeMedia = [];
      var q = parked; parked = [];
      q.forEach(function (cb) { raf(cb); });
    }
  }
  function watchCover() {
    var fe = null;
    try { fe = window.frameElement; } catch (e) { fe = null; }
    var win = fe && fe.parentElement;
    if (!win) return;
    var check = function () { setCovered(win.classList.contains('hid')); };
    new MutationObserver(check).observe(win, { attributes: true, attributeFilter: ['class'] });
    check();
  }

  // ---------- 3. 打開真的畫面 ----------
  var PAGES = { letters: 'Letters', moments: 'Moments', mood: 'Mood', memories: 'Photos', closet: 'Closet', city: 'NeonCity', clock: 'Clock', companion: 'Main', phone: 'Home', music: 'Music', settings: 'Settings' };
  var lastRect = null;
  function rectOf(el) {
    var r = el.getBoundingClientRect(), f = { left: 0, top: 0 };
    try { if (window.frameElement) f = window.frameElement.getBoundingClientRect(); } catch (e) {}
    return { x: f.left + r.left, y: f.top + r.top, w: r.width, h: r.height };
  }
  function urlFor(page, q) { return new URL(page + (page === 'AI' || page === 'Abyss' ? '.html' : '.dc.html') + (q || ''), location.href).href; }
  function open(page, q) {
    if (!host || !host.nav) { location.href = urlFor(page, q); return; }
    host.nav(urlFor(page, q), { from: lastRect });
  }
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('#apps button, #dock button, #wAiGo, #modelPill');
    if (b) lastRect = rectOf(b);
  }, true);
  window.addEventListener('warmth:open', function (e) {
    var id = e.detail && e.detail.app;
    if (id === 'phone') { open('Home', '?app=phone'); return; }
    if (PAGES[id]) open(PAGES[id]);
  });
  window.addEventListener('warmth:theme-studio', function () { open('Studio'); });
  document.addEventListener('click', function (e) {
    var pill = e.target.closest && e.target.closest('#modelPill');
    if (!pill) return;
    e.preventDefault(); e.stopImmediatePropagation();
    open('AI');
  }, true);

  // ---------- 4. 真的 AI 與角色 ----------
  var real = { pill: '', name: '', sub: '', avatar: '' };
  function apply() {
    var pairs = [['#modelPill', real.pill], ['#wAiName', real.name], ['#wAiSub', real.sub]];
    pairs.forEach(function (p) { var el = document.querySelector(p[0]); if (el && p[1] && el.textContent !== p[1]) el.textContent = p[1]; });
    var av = document.querySelector('#wAiAvatar');
    if (av && real.avatar && av.getAttribute('src') !== real.avatar) av.setAttribute('src', real.avatar);
    var chips = document.querySelector('#welcomeChips');
    if (chips && real.pill && chips.textContent !== real.pill) { var sp = document.createElement('span'); sp.textContent = real.pill; chips.replaceChildren(sp); }
    var acct = document.querySelector('#acctLine');
    var line = '已用 WARMTH 帳號登入' + (nick ? '：' + nick : '');
    if (acct && acct.textContent !== line) acct.textContent = line;
    var lo = document.querySelector('#logoutBtn');
    if (lo && !lo.hidden) lo.hidden = true;
    // 「連結 AI」交給 WARMTH 的 AI 與語音，這兩顆按鈕只改名字與頭像
    ['#editProfile', '#welcomeEdit'].forEach(function (sel) { var b = document.querySelector(sel); if (b && b.textContent !== '修改名字與頭像') b.textContent = '修改名字與頭像'; });
  }
  function loadReal() {
    if (!host || !host.fetch) return;
    var j = function (r) { return r && r.ok ? r.json() : null; };
    Promise.all([host.fetch('/api/providers').then(j).catch(function () { return null; }), host.fetch('/api/characters').then(j).catch(function () { return null; })]).then(function (r) {
      var pv = r[0], list = (pv && pv.providers) || [], d = null;
      list.forEach(function (p) { if (p.id === (pv && pv.defaultId)) d = p; });
      var chars = Array.isArray(r[1]) ? r[1] : [], c = chars[0] || null;
      real.pill = d ? (d.name || 'AI') + ' · ' + (d.model || '') : '尚未連結 AI';
      real.name = c ? c.name : (d ? 'AI 陪伴' : '尚未連結 AI');
      real.sub = d ? 'TA 在月光下等你說話' : '在「設定 → AI 與語音」連結你的 AI';
      real.avatar = c && typeof c.avatar === 'string' && /^(https?:|data:image\/|blob:|\/)/.test(c.avatar) ? c.avatar : '';
      apply();
    });
  }

  // ---------- 5. 開好了就告訴外殼 ----------
  function ready() {
    if (host && host.screenReady) { try { host.screenReady('Abyss', document.title, window); } catch (e) {} }
  }
  document.addEventListener('DOMContentLoaded', function () {
    watchCover();
    loadReal();
    new MutationObserver(apply).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['src', 'hidden'] });
    setTimeout(ready, 60);
  });
  // 第一次完整播開場（可選有聲），之後開機只播短版
  window.addEventListener('warmth:enter', function () { try { LS && LS.setItem('abyss.seen', '1'); } catch (e) {} loadReal(); });
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.ai.rev') loadReal(); });
})();
