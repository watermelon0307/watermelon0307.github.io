/* 時光研究所（os/TimeLab.html）主程式：外框、六個分頁、共用面板、「專注」分頁
 * 分頁：專注（番茄鐘、場景、陪讀）／任務（待辦、習慣、日程）／音境（環境音混合）／花園（植物、寵物、房間、收藏）／挑戰（每日、每週、每月）／手帳（統計、日記、計畫、成就、回顧）。
 *   其他分頁在各自的檔案：timelab-tasks.js、timelab-studio.js、timelab-garden.js、timelab-quest.js、timelab-book.js；陪讀角色與監督員在 timelab-comp.js。
 *   它們透過 window.TLApp 註冊畫面（view）、按鈕（on）、輸入（input／change／enter）、每 250ms 的更新（tick）和事件（hook）。
 *   這支檔案在它們之前載入，DOMContentLoaded 之後才開始畫，所以後面載入的分頁都來得及註冊。
 * 資料和計時規則在 ../yw-timelab.js（主畫面組件共用同一份）；聲音在 timelab-sound.js；圖在 timelab-art.js。
 * 風格：日系手繪 × 治癒系，十三種主題（cfg.theme）、十七種番茄鐘造型（cfg.face）。全站不用像素圖、像素字、8-bit 音效、馬賽克、復古街機按鈕。
 * 網頁做得到的專注限制：離開這一頁再回來時監督員提醒、沉浸畫面（可設定長按才能退出）、在 WARMTH OS 裡擋黑名單／白名單的 App（os/timelab-guard.js）。
 *   擋手機上其他 App、鎖定畫面即時動態，要原生 App 的系統權限，網頁版做不到（設定裡有說明）。 */
(function () {
  'use strict';
  var W = window.WOS, TL = window.YWTimeLab, SND = window.TLSound, A = window.TLArt;
  var root = document.getElementById('tlroot');
  if (!root || !TL || !A) return;
  var view = byId('tlview'), nav = byId('tlnav'), sheetWrap = byId('tlsheet'), toastEl = byId('tltoast'), imm = byId('tlimm');
  function byId(id) { return document.getElementById(id); }

  var TABS = [['focus', '專注', 'focus'], ['tasks', '任務', 'tasks'], ['sound', '音境', 'sound'], ['garden', '花園', 'garden'], ['quest', '挑戰', 'trophy'], ['book', '手帳', 'book']];
  // [id, 名稱, 說明, 預覽背景, 主色, 狀態列底色, 深色?]（點按音效的主題名稱和 id 一樣，見 timelab-sound.js 的 TH）
  var THEMES = [['forest', '森林來信', '鼠尾草綠、奶油白、手寫信紙', 'linear-gradient(160deg,#FBF6EC,#E6EEDB)', '#8FA98B', '#FBF6EC', 0],
    ['berry', '草莓日記', '淡粉色、蝴蝶結、草莓甜點', 'linear-gradient(160deg,#FFF0F4,#FFE1EA)', '#F09AB5', '#FFF0F4', 0],
    ['mint', '薄荷午後', '薄荷綠、白瓷杯、午後的光', 'linear-gradient(160deg,#F3FBF7,#D3EFE4)', '#5DBB9C', '#F3FBF7', 0],
    ['goth', '午夜薔薇', '黑與玫瑰粉、蕾絲、緞帶', 'linear-gradient(160deg,#2A1A26,#17111A)', '#F08DB5', '#17111A', 1],
    ['aqua', '水色夢境', '水藍、玻璃、水母和流動的光', 'linear-gradient(160deg,#CFF1FA,#DDE4FF 60%,#F0E4FF)', '#5FB8D6', '#CFF1FA', 0],
    ['tea', '白兔茶會', '奶茶色、格紋桌巾、茶杯', 'linear-gradient(160deg,#FFF8EF,#F0DFCB)', '#C8936A', '#FFF8EF', 0],
    ['star', '星空來信', '深藍夜空、金色的星星與信封', 'linear-gradient(160deg,#25306A,#121636)', '#F2D48A', '#151A3C', 1],
    ['sakura', '櫻花物語', '櫻花粉、和紙、飄落的花瓣', 'linear-gradient(160deg,#FFF6F8,#FADBE4)', '#E68AA6', '#FFF6F8', 0],
    ['snow', '雪夜小屋', '霧藍、白雪、暖爐的光', 'linear-gradient(160deg,#F1F5FA,#D5E1EE)', '#7C9CBF', '#F1F5FA', 0],
    ['witch', '魔女工坊', '薰衣草紫、藥水瓶、星光', 'linear-gradient(160deg,#33284A,#1B1528)', '#B99CE6', '#1E1830', 1],
    ['neon', '新霓市夜景', '雨夜城市、柔和的霓虹', 'linear-gradient(160deg,#211A3C,#0E0B1C)', '#FF7AB8', '#110D20', 1],
    ['glass', '液態玻璃', '半透明視窗、漸層、光的折射', 'radial-gradient(60% 60% at 20% 20%,#FF9FC8,transparent),radial-gradient(60% 60% at 90% 70%,#8FB0FF,transparent),#E8DEFF', '#7A6FF0', '#F0E6FF', 0],
    ['rainy', '雨夜書房', '暖暖的檯燈、窗外下著雨', 'linear-gradient(160deg,#3A3240,#1E1C26)', '#E3B76A', '#2A2733', 1]];
  // 專注限制：[id, 名稱, 說明, {leave 離開提醒, imm 自動沉浸, hold 長按才能退出, list 名單}]（自訂模式用 cfg.gopt）
  var GUARDS = [['free', '寬鬆模式', '不限制，想離開就離開', { leave: false, imm: false, hold: false, list: 'none' }],
    ['light', '輕度模式', '離開這一頁再回來時，監督員會提醒你', { leave: true, imm: false, hold: false, list: 'none' }],
    ['black', '黑名單模式', '專注時，打開名單裡的 App 會先被監督員攔下來', { leave: true, imm: false, hold: false, list: 'black' }],
    ['white', '白名單模式', '專注時，只有名單裡的 App 可以直接打開', { leave: true, imm: false, hold: false, list: 'white' }],
    ['deep', '沉浸模式', '開始就進全螢幕沉浸畫面，要長按才能離開', { leave: true, imm: true, hold: true, list: 'none' }],
    ['custom', '自訂模式', '自己搭配下面的規則', null]];
  // 可以放進名單的 App（WARMTH OS 的頁面代號）。短信、語音、設定、說明永遠可以打開，不放進來
  var APPS = [['Main', '聊天'], ['Moments', '朋友圈'], ['Forum', 'ANGEL TALK'], ['World', '世界頻道'], ['Music', '音樂'], ['Photos', '相簿'], ['NeonCity', '新霓市'], ['Watch', '一起看'],
    ['Gashapon', '扭蛋機'], ['Eats', '外賣'], ['Tycoon', '餘溫大富翁'], ['Werewolf', '狼人殺'], ['Chizu', '芝芝 AI'], ['Games', '遊戲大廳'], ['BoardClub', '桌遊俱樂部'], ['Theater', '小劇場'], ['Dream', '夢境'], ['Couple', '情侶空間'],
    ['Pet', '桌寵小屋'], ['Space', '3D 房間'], ['Market', '應用中心'], ['Store', '錢包'], ['Library', '角色搜尋'], ['Scripts', '劇本庫'], ['Academy', '語伴學院'], ['Notes', '備忘錄'],
    ['Diary', '手帳'], ['Read', '一起看書'], ['Clock', '時鐘'], ['Mood', '心情日曆'], ['Paint', '流光畫室']];
  // 內建的環境音配方：[名稱, {音軌: 音量}, 說明]
  var RECIPES = [['雨夜書房', { cat: 45, rainglass: 62, fire: 34, page: 15 }, '貓咪呼嚕、雨打玻璃、壁爐、翻書'], ['深夜圖書館', { rain: 50, library: 45, page: 25, clock: 18 }, '下雨的閱覽室'],
    ['貓咪午睡', { cat: 55, clock: 22, wind: 15 }, '呼嚕呼嚕的下午'], ['魔女的書房', { fire: 40, page: 30, thunder: 20, cauldron: 25 }, '坩堝咕嘟、遠處的雷'],
    ['海邊咖啡廳', { waves: 45, cafe: 40, gulls: 12 }, '浪聲和杯盤'], ['森林小屋', { wind: 40, birds: 45, fire: 22, stream: 20 }, '鳥鳴、溪水、柴火'],
    ['雪夜木屋', { snowwind: 40, fire: 45, clock: 15 }, '窗外風雪，屋裡暖爐'], ['深夜趕工', { keys: 40, rain: 30, clock: 18 }, '鍵盤和雨'],
    ['京都茶室', { bamboo: 40, teapour: 25, windchime: 20 }, '竹林、倒茶、風鈴'], ['星空圖書館', { magiclib: 45, page: 30, stars: 20 }, '魔法書頁和星光'],
    ['夏夜祭典', { cicada: 28, festival: 35, crickets: 20 }, '蟬聲、太鼓、蟲鳴'], ['專注白噪音', { pinknoise: 45, rain: 20 }, '粉紅噪音加一點雨']];
  // 首頁可以排列的區塊
  var FMODS = { scene: ['場景與陪讀', 'flag'], timer: ['番茄鐘', 'focus'], quick: ['快速開始', 'bolt'], today: ['今日進度', 'stats'], tasks: ['今日待辦', 'tasks'], mix: ['正在播放的音境', 'sound'] };
  // 外觀工坊（cfg.fopt）的選項
  var FOPT = {
    bg: [['soft', '柔光'], ['none', '透明'], ['card', '卡片'], ['glass', '玻璃']],
    font: [['theme', '跟主題'], ['round', '圓體'], ['serif', '明體'], ['hand', '手寫'], ['thin', '細黑']],
    size: [['s', '小'], ['m', '中'], ['l', '大']],
    mat: [['none', '無'], ['glass', '玻璃'], ['paper', '紙張'], ['metal', '金屬'], ['pearl', '珍珠']],
    start: [['ripple', '漣漪'], ['bloom', '綻放'], ['spark', '閃光'], ['none', '無']],
    anim: [['petal', '花瓣'], ['star', '星星'], ['bubble', '泡泡'], ['heart', '愛心'], ['paper', '紙花'], ['none', '無']]
  };
  var ACCENTS = ['#8FA98B', '#E39AAC', '#F09AB5', '#5DBB9C', '#5FB8D6', '#7C9CBF', '#7A6FF0', '#B99CE6', '#C8936A', '#E3B76A', '#E3735F', '#4A3F35'];
  var LAMPK = { warm: '#FFD39A', soft: '#FFE9C6', cool: '#D9E8FF', pink: '#FFC7DA' };
  var QUICK = [[15, 'light'], [25, 'classic'], [45, 'deep'], [60, 'custom']];
  var FSTATE = { idle: '待機', start: '開始', run: '計時中', pause: '暫停', done: '完成', brk: '休息' };

  // ---------- 小工具 ----------
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var svg = A.svg;
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(ms) { var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + p2(m) : p2(m)) + ':' + p2(s % 60); }
  function hm(min) { min = Math.round(min || 0); var h = Math.floor(min / 60), m = min % 60; return h ? h + ' 小時' + (m ? ' ' + m + ' 分' : '') : m + ' 分鐘'; }
  function clock(ts) { var d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function cat(id) { return TL.find(TL.CATS, id) || TL.CATS[0]; }
  function mode(id) { return TL.modeOf(id); }
  function dew(n) { return '<i class="tl-dew"></i>' + n; }
  function sel(v, cur) { return ' aria-pressed="' + (v === cur) + '"'; }
  function chk(on) { return ' aria-checked="' + !!on + '"'; }
  function night() { var h = new Date().getHours(); return h >= 18 || h < 6; }
  function taskOf(id) { return id ? st.tasks.filter(function (x) { return x.id === id; })[0] || null : null; }

  var st = TL.get();
  var S = { tab: ls('warmth.timelab.tab', 'focus'), immOn: false, awayAt: 0, startAt: 0, doneAt: 0, pauseAt: 0, ap: 'theme', noteFor: '', noteFl: null, remindN: 0, pip: null, pipV: null, pipFace: '', mixAt: 0, fxSeed: 0, label: '', fprev: 'run', gsub: '' };
  if (!TL.find(TABS, S.tab)) S.tab = 'focus';

  // ---------- 給其他分頁用的介面 ----------
  var App = window.TLApp = {
    TL: TL, SND: SND, A: A, W: W, S: S, TABS: TABS, THEMES: THEMES, GUARDS: GUARDS, APPS: APPS, RECIPES: RECIPES, LAMPK: LAMPK,
    views: {}, acts: {}, inputs: {}, changes: {}, enters: {}, ticks: [], afters: [], hooks: {},
    get st() { return st; },
    view: function (name, fn) { App.views[name] = fn; },
    on: function (map) { Object.assign(App.acts, map); },
    input: function (map) { Object.assign(App.inputs, map); },
    change: function (map) { Object.assign(App.changes, map); },
    enter: function (map) { Object.assign(App.enters, map); },
    tick: function (fn) { App.ticks.push(fn); },
    after: function (fn) { App.afters.push(fn); },
    hook: function (name, fn) { (App.hooks[name] = App.hooks[name] || []).push(fn); },
    fire: function (name, a, b) { var r; (App.hooks[name] || []).forEach(function (f) { try { var x = f(a, b); if (x !== undefined) r = x; } catch (e) { console.warn('[timelab]', name, e); } }); return r; },
    esc: esc, svg: svg, dew: dew, p2: p2, mmss: mmss, hm: hm, clock: clock, cat: cat, mode: mode, sel: sel, chk: chk, ls: ls, lsSet: lsSet, night: night, taskOf: taskOf,
    toast: toast, say: say, sfx: sfx, buzz: buzz, render: render, go: go, openSheet: openSheet, closeSheet: closeSheet, paintSheet: paintSheet, sheetOpen: function () { return !!sheetFn; },
    stepper: stepper, tog: tog, seg: segBtns, startFocus: startFocus, applyMix: applyMix, syncMix: syncMix, optFor: optFor, download: download, theme: theme, sceneOpt: sceneOpt,
    pickImage: pickImage, paintRange: paintRange, faceState: faceState, timeNow: timeNow, phLabel: phLabel, ringPct: ringPct, imgKey: imgKey, guardEff: guardEff, isIdle: isIdle
  };

  // ---------- 外觀 ----------
  function theme() { return TL.find(THEMES, st.cfg.theme) || THEMES[0]; }
  var lastBg = null;
  function applyTheme() {
    var th = theme(), c = st.cfg, fo = c.fopt || {};
    THEMES.forEach(function (x) { root.classList.toggle('th-' + x[0], x === th); });
    root.classList.toggle('lowpow', !!c.lowpow);
    ['round', 'serif', 'hand', 'thin'].forEach(function (k) { root.classList.toggle('tf-' + k, fo.font === k); });
    ['s', 'l'].forEach(function (k) { root.classList.toggle('tz-' + k, fo.size === k); });
    if (c.accent) { root.style.setProperty('--acc', c.accent); root.style.setProperty('--acc-d', 'color-mix(in srgb, ' + c.accent + ' 80%, #000)'); }
    else { root.style.removeProperty('--acc'); root.style.removeProperty('--acc-d'); }
    var img = c.bg === 'img' ? ls(imgKey('bg'), '') : '', bg = c.bg === 'color' ? c.bgc : img ? 'url("' + img + '") center / cover no-repeat, ' + c.bgc : '';
    if (bg !== lastBg) { if (bg) root.style.setProperty('--bg', bg); else root.style.removeProperty('--bg'); lastBg = bg; }
    var de = document.documentElement; de.style.setProperty('--wos-bg', th[5]); de.style.colorScheme = th[6] ? 'dark' : 'light';
  }
  // 自己上傳的圖（背景、自訂房間、陪讀 PNG）放在另外的 key，不塞進主存檔（雲端存檔不帶，換裝置要重新上傳）
  function imgKey(k) { return 'warmth.timelab.img.' + k; }
  // 介面音效（設定裡可以關）：跟著主題換音色
  function sfx(name) { if (SND && st.cfg.sfx) SND.cue(name, st.cfg.theme); }
  function toast(m) {
    toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }
  var queue = [];
  function say(m) { if (!m) return; queue.push(m); if (queue.length === 1) next(); }
  function next() { if (!queue.length) return; toast(queue[0]); setTimeout(function () { queue.shift(); next(); }, 2300); }
  function buzz(p) { try { if (st.cfg.vib && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 略過 */ } }
  function go(tab) { if (!TL.find(TABS, tab)) return; S.tab = tab; lsSet('warmth.timelab.tab', tab); view.scrollTop = 0; closeSheet(); render(); }

  // ---------- 面板（從下面滑上來） ----------
  var sheetFn = null, sheetCls = '';
  function openSheet(fn, cls) {
    sheetFn = fn; sheetCls = cls || ''; sheetWrap.hidden = false; paintSheet(true);
    requestAnimationFrame(function () { requestAnimationFrame(function () { sheetWrap.classList.add('on'); }); });
  }
  function paintSheet(first) {
    if (!sheetFn) return;
    var box = sheetWrap.querySelector('.tl-sheet'), y = box && first !== true ? box.scrollTop : 0, a = document.activeElement;
    var keep = a && sheetWrap.contains(a) && a.getAttribute('data-i') ? { i: a.getAttribute('data-i'), v: a.value, s: a.selectionStart } : null, html;
    try { html = sheetFn(); } catch (e) { console.error('[timelab]', e); html = '<p class="tl-sub">這個面板出了問題：' + esc(e && e.message || e) + '</p>'; }
    sheetWrap.innerHTML = '<div class="tl-scrim" data-a="close"></div><div class="tl-sheet ' + sheetCls + '" role="dialog" aria-modal="true"><i class="tl-grab"></i>' + html + '</div>';
    sheetWrap.querySelector('.tl-sheet').scrollTop = y;
    A.hydrate(sheetWrap); sheetWrap.querySelectorAll('input[type="range"]').forEach(paintRange);
    if (keep) { var el = sheetWrap.querySelector('[data-i="' + keep.i + '"]'); if (el && 'value' in el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch (e) { /* 略過 */ } } }
  }
  function closeSheet() {
    if (!sheetFn) return; sheetFn = null; sheetWrap.classList.remove('on'); App.fire('sheetClose');
    setTimeout(function () { if (!sheetFn) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 300);
  }
  function stepper(act, k, val) { return '<span class="tl-stepper"><button type="button" data-a="' + act + '" data-k="' + k + '" data-d="-1" aria-label="減少">−</button><output>' + val + '</output><button type="button" data-a="' + act + '" data-k="' + k + '" data-d="1" aria-label="增加">＋</button></span>'; }
  function tog(act, k, on, label) { return '<button type="button" class="tl-tog" role="switch" data-a="' + act + '" data-k="' + k + '"' + chk(on) + ' aria-label="' + esc(label || '') + '"><i></i></button>'; }
  // 一排小按鈕（單選）：opts [[值, 名稱]]
  function segBtns(act, k, opts, cur) { return '<div class="tl-segs">' + opts.map(function (o) { return '<button type="button" class="tl-mini" data-a="' + act + '" data-k="' + k + '" data-v="' + o[0] + '"' + sel(String(o[0]), String(cur)) + '>' + o[1] + '</button>'; }).join('') + '</div>'; }
  function paintRange(r) { var lo = +r.min || 0, hi = +r.max || 100; r.style.setProperty('--p', ((r.value - lo) / (hi - lo) * 100) + '%'); }

  // ---------- 外框 ----------
  function tabs() { return TABS.filter(function (t) { return t[0] === 'focus' || !st.cfg.tabsOff[t[0]]; }); }
  function paintNav() {
    var T = tabs(); nav.style.setProperty('--n', T.length);
    nav.innerHTML = T.map(function (t) { return '<button type="button" role="tab" data-a="tab" data-k="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + svg(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
  }
  function render() {
    st = TL.get();
    if (S.tab !== 'focus' && st.cfg.tabsOff[S.tab]) S.tab = 'focus';
    applyTheme(); paintNav();
    var a = document.activeElement, keep = a && view.contains(a) && a.getAttribute('data-i') ? { i: a.getAttribute('data-i'), v: a.value, s: a.selectionStart } : null;
    var fn = S.tab === 'focus' ? vFocus : App.views[S.tab], y = view.getAttribute('data-tab') === S.tab ? view.scrollTop : 0;
    view.innerHTML = fn ? safe(fn) : '<div class="tl-card"><p class="tl-sub">這一頁還在準備中。</p></div>';
    view.setAttribute('data-tab', S.tab); view.scrollTop = y;
    A.hydrate(view);
    if (keep) { var el = view.querySelector('[data-i="' + keep.i + '"]'); if (el && 'value' in el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch (e) { /* 略過 */ } } }
    view.querySelectorAll('input[type="range"]').forEach(paintRange);
    App.afters.forEach(function (f) { try { f(S.tab); } catch (e) { console.warn('[timelab]', e); } });
    if (sheetFn) paintSheet();
    live(); paintImm(); wake();
  }
  function safe(fn) { try { return fn(); } catch (e) { console.error('[timelab]', e); return '<div class="tl-card"><p class="tl-sub">這一頁畫的時候出了問題：' + esc(e && e.message || e) + '</p></div>'; } }

  // ---------- 計時的狀態 ----------
  function ringPct() { var t = st.t; if (!t) return 0; if (t.up) return (TL.elapsed(t) % 3600000) / 3600000; return t.dur ? Math.min(1, TL.elapsed(t) / t.dur) : 0; }
  function isIdle(t) { return !t || (!TL.running(t) && !(t.acc > 0)); }
  // 六種狀態：待機、開始、計時中、暫停、完成、休息
  function faceState() {
    var t = st.t, now = Date.now();
    if (now - S.doneAt < 5000) return 'done';
    if (!t) return 'idle';
    if (t.ph !== 'focus') return 'brk';
    if (TL.running(t)) return now - S.startAt < 1600 ? 'start' : 'run';
    return t.acc > 0 ? 'pause' : 'idle';
  }
  function faceCls() { var t = st.t; return (t && TL.running(t) ? ' run' : '') + (t && t.ph !== 'focus' ? ' brk' : ''); }
  function phLabel() {
    var t = st.t, M = mode(t ? t.mode : st.cfg.mode);
    if (!t) return '準備開始 · ' + M[1];
    var run = TL.running(t), paused = !run && t.acc > 0, s;
    if (t.segs) s = (t.ex ? t.ex + ' · ' : '') + '第 ' + ((t.si || 0) + 1) + '／' + t.segs.length + ' 段 · ' + t.sn;
    else if (t.ph === 'focus') s = t.up ? (t.mode === 'study' ? '自由自習' : '正向計時') : t.mode === 'loop' ? '循環計時 · 第 ' + Math.min(st.cfg.cycles, (t.lp || 0) + 1) + '／' + st.cfg.cycles + ' 輪' : run || paused ? '專注中' : '準備開始 · ' + M[1];
    else s = t.ph === 'long' ? '長休息' : '短休息';
    return s + (paused ? ' · 暫停中' : !run && t.ph !== 'focus' ? ' · 等你開始' : '');
  }
  function timeNow() { var t = st.t; if (!t) { var m = TL.modeMin(st); return m ? mmss(m * 60000) : '00:00'; } return t.up ? mmss(TL.elapsed(t)) : mmss(TL.remain(t)); }
  function dotsHtml() {
    var t = st.t, M = mode(t ? t.mode : st.cfg.mode), i, out = '';
    if (t && t.segs) { for (i = 0; i < t.segs.length; i++) out += '<i class="' + (i < (t.si || 0) ? 'on' : i === (t.si || 0) ? 'now' : '') + (t.segs[i][2] ? ' rest' : '') + '"></i>'; return out + '<em>' + esc(t.ex || '分段計時') + '</em>'; }
    if (M[4] === 'loop') { var lp = t ? t.lp || 0 : 0; for (i = 0; i < st.cfg.cycles; i++) out += '<i class="' + (i < lp ? 'on' : i === lp ? 'now' : '') + '"></i>'; return out + '<em>' + st.cfg.cycles + ' 輪</em>'; }
    if (M[4] === 'up') return '<em>' + (M[0] === 'study' ? (st.cfg.studyRemind ? '每 ' + st.cfg.studyRemind + ' 分鐘提醒你動一動' : '不設提醒') : '按「完成」就記下來') + '</em>';
    var every = Math.max(1, st.cfg.every), cyc = t ? (t.cyc || 0) % every : 0;
    for (i = 0; i < every; i++) out += '<i class="' + (i < cyc ? 'on' : i === cyc && t && t.ph === 'focus' ? 'now' : '') + '"></i>';
    return out + '<em>' + (every - cyc) + ' 輪後長休息</em>';
  }

  // ---------- 專注：場景 ----------
  function roomObj() { return st.me.room.obj || {}; }
  function sceneOpt() {
    var o = roomObj(), r = st.me.room;
    return { win: o.win && o.win !== 'auto' ? o.win : null, lamp: o.lamp == null ? null : !!o.lamp, lampB: o.lampB == null ? null : o.lampB, lampK: LAMPK[o.lampK] || '',
      curtain: o.curtain == null ? null : o.curtain, room: { wall: r.wall, desk: r.desk, win: r.win }, img: r.img ? ls(imgKey('room'), '') : '' };
  }
  function decName(id) { var d = TL.find(TL.DECOR, id); return d ? d[1] : ''; }
  function sceneHtml(big) {
    var nt = night(), sc = A.scene(st.me.scene, nt, st.me.decor, sceneOpt()), info = TL.find(TL.SCENES, st.me.scene) || TL.SCENES[0], D = st.me.decor;
    var pet = TL.find(TL.PETS, st.me.pet) || TL.PETS[0], pp = st.me.pets[st.me.pet] || {}, compH = App.fire('compHtml', big) || '';
    var hot = '<button type="button" class="tl-hot h-win" data-a="obj" data-k="window" aria-label="窗戶"></button><button type="button" class="tl-hot h-lamp" data-a="obj" data-k="lamp" aria-label="檯燈"></button>' +
      (D.wall && D.wall !== 'garland' ? '<button type="button" class="tl-hot h-wall" data-a="obj" data-k="' + D.wall + '" aria-label="' + esc(decName(D.wall)) + '"></button>' : '') +
      (D.d1 ? '<button type="button" class="tl-hot h-d1" data-a="obj" data-k="' + D.d1 + '" aria-label="' + esc(decName(D.d1)) + '"></button>' : '') +
      (D.d2 ? '<button type="button" class="tl-hot h-d2" data-a="obj" data-k="' + D.d2 + '" aria-label="' + esc(decName(D.d2)) + '"></button>' : '');
    return '<div class="tl-scene ' + sc.cls + (big ? ' tl-imm-sc' : '') + '" style="' + sc.style + '">' + sc.html + (big ? '' : hot) + compH +
      '<button type="button" class="tl-pet" data-a="petTap" aria-label="摸摸' + esc(pp.n || pet[1]) + '">' + A.pet(st.me.pet, '', pp.acc) + '</button>' +
      (big ? '' : '<span class="tl-sc-tag">' + esc(info[1]) + (nt ? ' · 夜' : ' · 晝') + '</span>' +
        '<div class="tl-sc-btns"><button type="button" data-a="compSheet" aria-label="陪讀角色">' + svg('user') + '</button><button type="button" data-a="sceneSnd" aria-label="播放這個場景的環境音">' + svg('note') + '</button><button type="button" data-a="imm" aria-label="沉浸專注">' + svg('full') + '</button>' +
        '<button type="button" data-a="pip" aria-label="浮動計時">' + svg('pip') + '</button></div>') + '</div>';
  }

  // ---------- 專注：番茄鐘 ----------
  function faceBox(cls) {
    var fo = st.cfg.fopt || {}, fs = faceState(), F = TL.find(TL.FACES, st.cfg.face) || TL.FACES[0];
    return '<div class="tl-faceb fb-' + (fo.bg || 'soft') + ' mat-' + (fo.mat || 'none') + ' fs-' + fs + ' fsa-' + (fo.start || 'ripple') + (fo.hands === false ? ' no-hands' : '') + (cls ? ' ' + cls : '') + '" data-live="fbox">' +
      '<button type="button" class="tl-facebtn" data-a="facePick" aria-label="番茄鐘造型：' + esc(F[1]) + '（點一下打開外觀工坊）">' + A.face(F[0], ringPct(), faceCls()).replace('class="tl-face', 'data-live="face" class="tl-face') + '</button>' +
      '<span class="tl-ring" aria-hidden="true"></span><span class="tl-fx fx-' + (fo.anim || 'petal') + '" data-live="fx" aria-hidden="true"></span>' +
      '<span class="tl-fstate" data-live="fstate">' + FSTATE[fs] + '</span></div>';
  }
  function ctrlHtml() {
    var t = st.t, run = TL.running(t), paused = t && !run && t.acc > 0, idle = isIdle(t), brk = t && t.ph !== 'focus';
    var main = run ? '<button type="button" class="tl-btn pink" data-a="toggle">' + svg('pause') + '暫停</button>' : '<button type="button" class="tl-btn" data-a="toggle">' + svg('play') + (paused ? '繼續' : brk ? '開始休息' : '開始') + '</button>';
    return '<div class="tl-ctrl"><button type="button" class="rd" data-a="stop" aria-label="結束這一輪"' + (t && (run || paused) ? '' : ' disabled') + '>' + svg('stop') + '</button>' + main +
      '<button type="button" class="rd" data-a="skip" aria-label="' + (brk ? '跳過休息' : '跳過這一段') + '"' + (t && (!idle || brk) ? '' : ' disabled') + '>' + svg('skip') + '</button></div>';
  }
  function timerHtml() {
    var t = st.t, task = taskOf(t && t.task), cc = cat(task ? task.cat : t ? t.cat : st.cfg.cat), lb = (t && t.tlabel) || S.label;
    var bind = task ? '正在做：' + esc(task.t) : lb ? '正在做：' + esc(lb) : '分類：' + cc[1] + ' · 沒有綁任務';
    return '<section class="tl-card tl-tcard"><div class="tl-tgrid">' + faceBox() +
      '<div class="tl-side"><div class="tl-tm"><small data-live="ph">' + phLabel() + '</small><span class="tl-time" data-live="time">' + timeNow() + '</span><span class="tl-cyc" data-live="dots">' + dotsHtml() + '</span></div>' + ctrlHtml() +
      '<button type="button" class="tl-bind" data-a="bindSheet"><i style="background:' + cc[2] + '"></i><span>' + bind + '</span>' + svg('edit') + '</button></div></div></section>';
  }
  function quickOn() { var min = TL.modeMin(st); return QUICK.filter(function (q) { return st.cfg.mode === q[1] && min === q[0]; })[0] || null; }
  function quickHtml() {
    var t = st.t, run = TL.running(t), paused = t && !run && t.acc > 0, idle = isIdle(t), brk = t && t.ph !== 'focus';
    var sc = TL.find(TL.SCENES, st.me.scene) || TL.SCENES[0], G = TL.find(GUARDS, st.cfg.guard) || GUARDS[1];
    var pills = '<div class="tl-pills"><button type="button" class="tl-pill" data-a="sceneSheet">' + svg('flag') + '<span>' + esc(sc[1]) + '</span>' + svg('chev') + '</button>' +
      '<button type="button" class="tl-pill" data-a="guard">' + svg('shield') + '<span>' + G[1] + '</span>' + svg('chev') + '</button></div>';
    if (idle && !brk) {
      var M = mode(st.cfg.mode), qo = quickOn();
      var chips = QUICK.map(function (q) { return '<button type="button" class="tl-qc" data-a="quick" data-k="' + q[0] + '"' + sel(qo === q, true) + '><b>' + q[0] + '</b><small>分</small></button>'; }).join('') +
        '<button type="button" class="tl-qc more" data-a="modes"' + sel(!qo, true) + '>' + svg('more') + '<small>' + (qo ? '更多' : esc(M[1].replace(/專注|計時/g, '') || M[1])) + '</small></button>';
      return '<section class="tl-card tl-qcard"><div class="tl-qchips">' + chips + '</div>' + pills +
        '<button type="button" class="tl-go" data-a="go">' + svg('play') + '開始專注</button><p class="tl-qdesc">' + esc(M[1]) + ' · ' + esc(M[3]) + '</p></section>';
    }
    var acts = brk ? '<button type="button" class="tl-mini" data-a="extend">' + svg('plus') + '多休息 5 分</button><button type="button" class="tl-mini" data-a="skip">' + svg('skip') + '跳過休息</button>' :
      (t.up ? '<button type="button" class="tl-mini on" data-a="finish">' + svg('check') + '完成，記下來</button>' : '<button type="button" class="tl-mini" data-a="extend">' + svg('plus') + '延長 5 分</button><button type="button" class="tl-mini" data-a="finish">' + svg('check') + '提前完成</button>') +
      '<button type="button" class="tl-mini" data-a="imm">' + svg('full') + '沉浸</button>';
    return '<section class="tl-card tl-qcard run"><div class="tl-qact">' + acts + '</div>' + pills + (paused ? '<p class="tl-qdesc">暫停中，計時停在這裡；休息、暫停都不會扣分。</p>' : '') + '</section>';
  }
  function todayHtml() {
    var tdk = TL.dayKey(), d = st.days[tdk] || { m: 0, n: 0 }, goal = st.cfg.goal, sk = TL.streak(st), left = TL.dewLeft(st), t = st.t;
    var dq = st.dq[tdk] || {}, picks = TL.dailyPicks(tdk);
    var last = t && t.last && !t.last.seen && t.last.ph === 'focus' && Date.now() - t.last.at < 6 * 3600000 ? t.last : null, lr = last && last.id ? st.log.filter(function (x) { return x.id === last.id; })[0] : null;
    return '<section class="tl-card tl-tdcard"><div class="tl-h"><b>今天</b><small>' + (sk ? '連續 ' + sk + ' 天 · ' : '') + '露珠還能拿 ' + (left === Infinity ? '不限' : left) + '</small></div>' +
      '<div class="tl-today"><span><b>' + d.n + '</b> 顆番茄 · <b>' + hm(d.m) + '</b></span><span><b>' + Math.round(d.m) + '</b> / ' + goal + ' 分</span></div><div class="tl-bar"><i style="width:' + Math.min(100, d.m / goal * 100) + '%"></i></div>' +
      '<div class="tl-dq">' + picks.map(function (x) { var ok = !!dq[x[0]]; return '<button type="button" class="tl-dqi' + (ok ? ' ok' : '') + '" data-a="tab" data-k="quest">' + svg(ok ? 'check' : 'dot') + '<span>' + esc(x[1]) + '</span><em>' + dew(x[2]) + '</em></button>'; }).join('') + '</div>' +
      (last ? '<div class="tl-last">' + svg('check') + '<span>' + (Date.now() - last.at > 90000 ? '你離開時完成了 ' : '完成 ') + last.min + ' 分鐘 · <b>+' + (last.exp || 0) + ' EXP</b> · ' + dew('+' + (last.gem || 0)) + (lr && lr.note ? '<br><small>「' + esc(lr.note) + '」</small>' : '') + '</span>' +
        (lr && !lr.note ? '<button type="button" class="tl-mini" data-a="note" data-k="' + lr.id + '">寫紀錄</button>' : '') + '<button type="button" class="tl-mini" data-a="seen">好</button></div>' : '') + '</section>';
  }
  function tasksMini() {
    var now = Date.now(), all = TL.todayTasks(st, now), L = all.filter(function (x) { return !TL.taskDone(x, now); }), done = all.length - L.length;
    L = L.sort(function (a, b) { return (b.pri || 0) - (a.pri || 0); }).slice(0, 4);
    return '<section class="tl-card tl-mt"><div class="tl-h"><b>今日待辦</b><small>完成 ' + done + '／' + all.length + '</small><button type="button" class="tl-link" data-a="tab" data-k="tasks">全部' + svg('chev') + '</button></div>' +
      (L.length ? L.map(function (x) {
        var c = cat(x.cat), bound = st.t && st.t.task === x.id;
        return '<div class="tl-mti' + (bound ? ' bound' : '') + '"><button type="button" class="tl-ck" role="checkbox" aria-checked="false" data-a="task" data-k="' + x.id + '" aria-label="完成「' + esc(x.t) + '」">' + svg('check') + '</button>' +
          '<span><b>' + (x.pri === 2 ? '<em class="pri">!</em>' : '') + esc(x.t) + '</b><small><i style="background:' + c[2] + '"></i>' + c[1] + (x.min ? ' · ' + x.min + ' 分' : '') + (x.due ? ' · ' + x.due.slice(5).replace('-', '/') + ' 截止' : '') + '</small></span>' +
          '<button type="button" class="tl-play" data-a="playTask" data-k="' + x.id + '" aria-label="開始專注做「' + esc(x.t) + '」">' + svg(bound ? 'focus' : 'play') + '</button></div>';
      }).join('') : '<p class="tl-sub">今天的待辦都完成了，好好休息吧。</p>') + '</section>';
  }
  function trackName(id) { var x = SND && SND.find(id); if (x) return x[1]; if (id.indexOf('u:') === 0) { var u = (st.mix.mine || []).filter(function (y) { return 'u:' + y.id === id; })[0]; return u ? u.n : '我的音檔'; } return id; }
  App.trackName = trackName;
  function mixMini() {
    var on = SND ? SND.playing() : [], m = st.mix, sc = TL.find(TL.SCENES, st.me.scene) || TL.SCENES[0], saved = Object.keys(m.tr).filter(function (k) { return m.tr[k] > 0; });
    var chips = (saved.length ? '<button type="button" class="tl-mini on" data-a="playMix">' + svg('play') + '繼續上次' + (m.cur ? '「' + esc(m.cur) + '」' : '') + '</button>' : '') +
      '<button type="button" class="tl-mini' + (saved.length ? '' : ' on') + '" data-a="sceneSnd">' + svg('note') + esc(sc[1]) + '</button>' + RECIPES.map(function (r, i) { return [r, i]; }).filter(function (x) { return x[0][0] !== sc[1]; }).slice(0, 5).map(function (x) { return '<button type="button" class="tl-mini" data-a="recipe" data-k="' + x[1] + '">' + esc(x[0][0]) + '</button>'; }).join('');
    return '<section class="tl-card tl-mm"><div class="tl-h"><b>音境</b><small>' + (on.length ? '播放中 · ' + on.length + ' 軌 · 總音量 ' + m.master + '%' : '還沒播放') + '</small><button type="button" class="tl-link" data-a="tab" data-k="sound">混音' + svg('chev') + '</button></div>' +
      (on.length ? '<div class="tl-mmnow"><span class="tl-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>' + (m.cur ? '<b>' + esc(m.cur) + '</b> · ' : '') + esc(on.slice(0, 4).map(trackName).join('、')) + (on.length > 4 ? '…' : '') + '</span><button type="button" class="tl-mini" data-a="stopMix">' + svg('stop') + '停止</button></div>' :
        '<div class="tl-chips">' + chips + '</div>') + '</section>';
  }
  function hello() {
    var h = new Date().getHours(), g = h < 5 ? '夜深了' : h < 11 ? '早安' : h < 14 ? '午安' : h < 18 ? '午後好' : h < 23 ? '晚安' : '夜深了';
    var ttl = st.me.title ? TL.MONTHS[(+String(st.me.title).split('-')[1] || 1) - 1] : null;
    return '<div class="tl-hello"><div><b>' + g + '，' + esc(st.me.name) + '</b><small>' + (ttl ? '「' + esc(ttl[8]) + '」 · ' : '') + '給自己一段安靜的時間</small></div><button type="button" class="tl-ic sm" data-a="homeEdit" aria-label="排列首頁">' + svg('grip') + '</button></div>';
  }
  function vFocus() {
    var parts = { scene: function () { return sceneHtml(false); }, timer: timerHtml, quick: quickHtml, today: todayHtml, tasks: tasksMini, mix: mixMini };
    return hello() + st.cfg.fmods.filter(function (k) { return parts[k] && !st.cfg.fmodsOff[k]; }).map(function (k) { return '<div class="tl-mod m-' + k + '">' + parts[k]() + '</div>'; }).join('') +
      '<p class="tl-note">計時只記開始和暫停的時間：切到別的 App、關掉這一頁也照算，回來時補上結算。休息、暫停、中斷都不會扣分，花不會枯萎。</p>';
  }

  // ---------- 每 250ms：只改數字和插畫進度，不整頁重畫 ----------
  var lastFs = '';
  function live() {
    var t = st.t, run = !!(t && TL.running(t)), brk = !!(t && t.ph !== 'focus'), p = ringPct(), now = Date.now(), tn = timeNow(), fs = faceState(), ph = phLabel();
    [view, imm].forEach(function (box) {
      box.querySelectorAll('[data-live="time"]').forEach(function (e) { if (e.textContent !== tn) e.textContent = tn; });
      box.querySelectorAll('[data-live="ph"]').forEach(function (e) { if (e.textContent !== ph) e.textContent = ph; });
      box.querySelectorAll('[data-live="face"]').forEach(function (e) { e.classList.toggle('run', run); e.classList.toggle('brk', brk); A.faceSet(e, p, { run: run }); });
      box.querySelectorAll('[data-live="fbox"]').forEach(function (e) { if (!e.classList.contains('fs-' + fs)) { Object.keys(FSTATE).forEach(function (k) { e.classList.toggle('fs-' + k, k === fs); }); var l = e.querySelector('[data-live="fstate"]'); if (l) l.textContent = FSTATE[fs]; } });
    });
    if (fs !== lastFs) { if (fs === 'done') burst(); lastFs = fs; }
    if (t && run && !t.up && TL.remain(t) <= 0) { st = TL.get(); return; }   // 到點：結算（會觸發重畫）
    // 自由自習：每 studyRemind 分鐘提醒起來動一動
    var rem = st.cfg.studyRemind;
    if (t && t.mode === 'study' && rem > 0) { var n = Math.floor(TL.elapsed(t) / (rem * 60000)); if (run && n > S.remindN) { say('已經自習 ' + n * rem + ' 分鐘了，起來動一動、喝口水吧'); sfx('brk'); buzz([30, 60, 30]); } S.remindN = n; } else S.remindN = 0;
    mixTimer(now);
    App.ticks.forEach(function (f) { try { f(now); } catch (e) { console.warn('[timelab]', e); } });
    pipPaint();
    document.title = t && run ? tn + ' · 時光研究所' : '時光研究所';
  }
  // 完成動畫：造型上飄出花瓣／星星／泡泡／愛心／紙花
  function fxHtml(spread) { var h = ''; for (var i = 0; i < 14; i++) h += '<i style="--x:' + Math.round(Math.cos(i * 0.9 + S.fxSeed) * spread) + 'px;--y:' + Math.round(-40 - Math.abs(Math.sin(i * 1.7 + S.fxSeed)) * spread) + 'px;--r:' + (i * 47 % 360) + 'deg;--d:' + (i * 0.06).toFixed(2) + 's"></i>'; S.fxSeed += 1.3; return h; }
  function burst() {
    var kind = (st.cfg.fopt || {}).anim || 'petal'; if (kind === 'none' || st.cfg.lowpow) return;
    [view, imm].forEach(function (box) { box.querySelectorAll('[data-live="fx"]').forEach(function (e) { e.innerHTML = fxHtml(90); setTimeout(function () { e.innerHTML = ''; }, 2600); }); });
  }
  function previewBurst() { setTimeout(function () { var e = sheetWrap.querySelector('[data-live="fprev"] [data-live="fx"]'); if (e) e.innerHTML = fxHtml(70); }, 60); }

  // ---------- 沉浸畫面 ----------
  function guardEff() { var G = TL.find(GUARDS, st.cfg.guard) || GUARDS[1]; return Object.assign({ leave: true, imm: false, hold: false, list: 'none' }, G[3] || st.cfg.gopt); }
  function paintImm() {
    var t = st.t, want = S.immOn && t && !(isIdle(t) && t.ph === 'focus');
    if (!want) { if (S.immOn && (!t || (isIdle(t) && t.ph === 'focus'))) S.immOn = false; if (!imm.hidden) { imm.hidden = true; imm.innerHTML = ''; } return; }
    var run = TL.running(t), hold = guardEff().hold, task = taskOf(t.task);
    imm.hidden = false;
    imm.innerHTML = sceneHtml(true) + faceBox('big') + '<small data-live="ph">' + phLabel() + '</small><span class="tl-time" data-live="time">' + timeNow() + '</span>' + (task ? '<small class="tl-immtask">' + esc(task.t) + '</small>' : '') +
      '<div class="tl-row"><button type="button" class="tl-btn" data-a="toggle">' + svg(run ? 'pause' : 'play') + (run ? '暫停' : t.ph !== 'focus' && !(t.acc > 0) ? '開始休息' : '繼續') + '</button>' +
      (hold ? '<button type="button" class="tl-btn ghost tl-exit" data-hold="exit"><i></i>長按離開沉浸</button>' : '<button type="button" class="tl-btn ghost" data-a="immOff">離開沉浸</button>') + '</div>' +
      '<p>' + (hold ? '計時還在跑。長按一秒才會離開這個畫面，避免不小心滑走；結束專注、緊急聯絡永遠可以。' : '計時在背景照跑，離開沉浸畫面不會中斷這一輪。') + '</p>';
    A.hydrate(imm);
  }

  // ---------- 核心傳來的事件 ----------
  function handle(ev) {
    var msgs = [], doneF = null, doneB = null, cueQ = [], exp = 0, gem = 0, capped = false, why = [];
    ev.forEach(function (e) {
      if (e.k === 'done' && e.ph === 'focus') doneF = e;
      if (e.k === 'done' && e.ph !== 'focus') doneB = e;
      if (e.k === 'gain') { exp += e.exp || 0; gem += e.gem || 0; if (e.cap) capped = true; if (e.why && (e.exp || e.gem)) why.push(e.why); }
      if (e.k === 'lv') { msgs.push('升級！Lv.' + e.lv + (e.seeds ? '，解鎖 ' + e.seeds + ' 種新的花種' : '')); cueQ.push('level'); }
      if (e.k === 'badge') { msgs.push('獲得徽章「' + e.n + '」'); cueQ.push('bloom'); }
      if (e.k === 'goal') { msgs.push('達成今天的專注目標！'); cueQ.push('level'); }
      if (e.k === 'chal') msgs.push((e.w ? '每週挑戰完成：' : e.o ? '主題任務：' : '每日挑戰完成：') + e.t);
      if (e.k === 'mile') { msgs.push((TL.monthOf()[11] || '每月活動進度') + ' ' + e.p + '：得到' + e.what); cueQ.push('unlock'); }
      if (e.k === 'boss') { msgs.push('「' + e.n + '」的心願完成了！得到「' + e.r + '」'); cueQ.push('level'); }
      if (e.k === 'bloom') { msgs.push('「' + e.n + '」長大了，到花園收成吧'); cueQ.push('bloom'); }
      if (e.k === 'plant') { msgs.push('種下「' + e.n + '」，專注的時候它會跟著長大'); cueQ.push('plant'); }
      if (e.k === 'harvest') { msgs.push('收成「' + e.n + '」' + (e.first ? '，新的花收進圖鑑了！' : '')); cueQ.push('harvest'); }
      if (e.k === 'unlock') { msgs.push('得到「' + e.n + '」！'); cueQ.push('unlock'); }
      if (e.k === 'extend') msgs.push('這一段多了 ' + e.min + ' 分鐘');
      if (e.k === 'love') cueQ.push('love');
      if (e.k === 'err') msgs.push(e.m);
    });
    var late = !!((doneF && doneF.late) || (doneB && doneB.late)), fresh = doneF && !late && !doneF.stop;
    if (fresh) {
      S.doneAt = Date.now(); S.label = '';
      msgs.unshift(doneF.all ? (doneF.ex ? doneF.ex + ' 模擬考跑完了，辛苦了！' : '分段計時全部完成！') : '專注完成 ' + doneF.min + ' 分鐘' + (doneF.auto && doneF.next !== 'focus' ? '，休息一下吧' : ''));
      if (st.cfg.chime && SND) { SND.cue('done', st.cfg.theme); if (doneF.auto && doneF.next !== 'focus') setTimeout(function () { sfx('brk'); }, 1800); }
      buzz([60, 80, 60, 80, 120]);
      notify('專注完成', doneF.next === 'focus' ? '這一段記下來了。' : '休息一下，喝口水。');
      if (doneF.id && st.cfg.noteAsk) setTimeout(function () { if (!sheetFn) noteSheet(doneF.id); }, 1500);
      if (SND && st.mix.stop && st.mix.stop.k === 'focus' && SND.playing().length) setTimeout(function () { SND.fadeAll(8); TL.update(function (s) { s.mix.tr = {}; }); S.mixAt = 0; }, 0);
    } else if (doneB && !late) {
      msgs.push(doneB.loopEnd ? '循環計時跑完了，好好休息' : doneB.auto ? '休息結束，下一輪開始' : '休息結束，準備好就按開始');
      if (st.cfg.chime && SND) SND.cue('resume', st.cfg.theme);
      buzz([40, 60, 40]); notify('休息結束', '準備開始下一輪。');
      if (doneB.auto) S.startAt = Date.now();
    }
    if (exp || gem) msgs.splice(fresh ? 1 : 0, 0, '+' + exp + ' EXP' + (gem ? '　' + (gem > 0 ? '+' : '') + gem + ' 時光露珠' : '') + (capped ? '（今天專注、待辦的露珠到上限了）' : why.length === 1 && !doneF ? '（' + why[0] + '）' : ''));
    App.fire('events', ev, { doneF: doneF, doneB: doneB, late: late });
    cueQ.forEach(function (c, i) { setTimeout(function () { sfx(c); }, (fresh ? 2200 : 0) + i * 500); });
    msgs.forEach(say);
  }
  function notify(title, body) {
    if (!st.cfg.notify || typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(function (r) { r.showNotification(title, { body: body, tag: 'timelab' }); }, function () { new Notification(title, { body: body }); });
      else new Notification(title, { body: body });
    } catch (e) { /* 通知失敗不影響計時 */ }
  }

  // ---------- 開始、音境、螢幕常亮、浮動計時 ----------
  function startFocus(opt) {
    if (SND) SND.ready();
    opt = opt || {};
    var t0 = st.t, wasPaused = t0 && !TL.running(t0) && t0.acc > 0;
    if (opt.label == null && !wasPaused) { var lb = (t0 && t0.tlabel) || S.label; if (lb) opt.label = lb; }
    var r = TL.act('start', opt), t = r.s.t;
    if (TL.running(t)) {
      S.startAt = Date.now(); sfx(wasPaused ? 'resume' : t.ph === 'focus' ? 'start' : 'brk');
      if (t.ph === 'focus' && guardEff().imm) { S.immOn = true; paintImm(); }
      if (t.ph === 'focus' && SND && SND.playing().length) TL.act('snd');
      App.fire('start', t, wasPaused);
    }
    buzz(15);
  }
  // 一軌的設定：存檔裡的 opt（舊存檔的 pan 另外放），開 3D 聲場時沒拖過的音軌用預設位置（雨在前面、壁爐在左邊、動物在右後方）
  function optFor(id) {
    var o = Object.assign({}, st.mix.opt[id] || {}); if (st.mix.pan[id] != null && o.pan == null) o.pan = st.mix.pan[id];
    if (o.x == null && App.defPos) { var p = App.defPos(id); o.x = p.x; o.y = p.y; }
    return o;
  }
  // 把存檔裡的混音（音量、每一軌的設定、殘響、總音量）套到聲音引擎
  function syncMix() {
    if (!SND) return; var m = st.mix;
    SND.master(m.master); SND.reverb(m.rev, m.wet); SND.balance(m.bal !== false); SND.space(!!m.sp3d);
    var ids = Object.keys(m.tr).concat(SND.playing()).filter(function (x, i, a) { return a.indexOf(x) === i; });
    ids.forEach(function (id) { if (id.indexOf('u:') === 0 && !SND.hasUser(id)) { if ((m.tr[id] || 0) > 0) App.fire('needUser', id); return; } SND.set(id, m.tr[id] || 0, optFor(id)); });
    if (SND.playing().length && !S.mixAt) S.mixAt = Date.now();
    if (!SND.playing().length) S.mixAt = 0;
  }
  function applyMix(tr, name) {
    if (!SND || !SND.ok()) { toast('這個瀏覽器不能播放網頁音效'); return; }
    SND.ready();
    TL.update(function (s) { s.mix.tr = Object.assign({}, tr); s.mix.cur = name || ''; });
    S.mixAt = Date.now(); syncMix();
    if (st.t && TL.running(st.t) && st.t.ph === 'focus' && !st.t.snd) TL.act('snd');
  }
  // 定時停止：mix.stop {k: off／min／focus, min}
  function mixTimer(now) {
    var s = st.mix.stop; if (!SND || !s || s.k !== 'min' || !S.mixAt) return;
    if (now - S.mixAt >= s.min * 60000) { S.mixAt = 0; SND.fadeAll(10); TL.update(function (x) { x.mix.tr = {}; }); say('音境播了 ' + s.min + ' 分鐘，慢慢淡出了'); }
  }
  var wl = null, wlBusy = false;
  function wake() {
    var want = !!(st.cfg.wake && st.t && TL.running(st.t) && document.visibilityState === 'visible');
    if (want && !wl && !wlBusy && navigator.wakeLock) { wlBusy = true; navigator.wakeLock.request('screen').then(function (l) { wl = l; wlBusy = false; l.addEventListener('release', function () { wl = null; }); }, function () { wlBusy = false; }); }
    if (!want && wl) { try { wl.release(); } catch (e) { /* 略過 */ } wl = null; }
  }
  // 浮動計時：Document Picture-in-Picture（電腦版 Chrome、Edge）；不支援的話用影片畫中畫（畫在 canvas 上）
  function pipOpen() {
    if (S.pip || S.pipV) { pipClose(); return; }
    var dpip = window.documentPictureInPicture;
    if (dpip && dpip.requestWindow) {
      dpip.requestWindow({ width: 260, height: 300 }).then(function (pw) {
        S.pip = pw; var d = pw.document, css = d.createElement('link');
        css.rel = 'stylesheet'; css.href = new URL('timelab.css', location.href).href; d.head.appendChild(css);
        d.body.innerHTML = '<div id="tlroot" class="tl-pipw th-' + st.cfg.theme + '"><div class="tl-pipf" id="pf"></div><b class="tl-time" id="pt"></b><small id="pp"></small><div class="tl-row"><button type="button" class="tl-btn" id="pb"></button></div></div>';
        d.getElementById('pb').addEventListener('click', function () { act('toggle'); });
        pw.addEventListener('pagehide', function () { S.pip = null; });
        S.pipFace = ''; pipPaint();
      }, function () { toast('沒有打開浮動視窗'); });
      return;
    }
    if (document.pictureInPictureEnabled && HTMLCanvasElement.prototype.captureStream) {
      var cv = document.createElement('canvas'), v = document.createElement('video'); cv.width = 320; cv.height = 180;
      v.muted = true; v.playsInline = true; v.srcObject = cv.captureStream(4); S.pipV = { cv: cv, v: v }; pipPaint();
      v.play().then(function () { return v.requestPictureInPicture(); }).then(function () { v.addEventListener('leavepictureinpicture', function () { S.pipV = null; }); }, function () { S.pipV = null; toast('這個瀏覽器不讓計時浮出來'); });
      return;
    }
    toast('這個瀏覽器還不支援浮動計時（電腦版 Chrome、Edge 可以）');
  }
  function pipClose() { try { if (S.pip) S.pip.close(); if (S.pipV && document.pictureInPictureElement) document.exitPictureInPicture(); } catch (e) { /* 略過 */ } S.pip = null; S.pipV = null; }
  function pipPaint() {
    var t = st.t, run = !!(t && TL.running(t));
    if (S.pip) {
      var d = S.pip.document, pf = d.getElementById('pf'); if (!pf) return;
      if (S.pipFace !== st.cfg.face) { pf.innerHTML = A.face(st.cfg.face, ringPct(), faceCls()); S.pipFace = st.cfg.face; A.hydrate(pf); }
      var fe = pf.querySelector('.tl-face'); if (fe) { fe.classList.toggle('run', run); A.faceSet(fe, ringPct(), { run: run }); }
      d.getElementById('pt').textContent = timeNow(); d.getElementById('pp').textContent = phLabel(); d.getElementById('pb').textContent = run ? '暫停' : '繼續';
    }
    if (S.pipV) {
      var c = S.pipV.cv.getContext('2d'), th = theme(), dark = th[6];
      c.fillStyle = dark ? '#221E2A' : '#FFFDF7'; c.fillRect(0, 0, 320, 180);
      c.strokeStyle = dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)'; c.lineWidth = 8; c.beginPath(); c.arc(70, 90, 46, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = th[4]; c.lineCap = 'round'; c.beginPath(); c.arc(70, 90, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, ringPct())); c.stroke();
      c.fillStyle = dark ? '#F6EEE2' : '#4A3F35'; c.font = '600 44px Jost, sans-serif'; c.fillText(timeNow(), 132, 100); c.font = '15px sans-serif'; c.fillText(phLabel().slice(0, 14), 134, 130);
    }
  }

  // ---------- 面板：計時模式 ----------
  function modesSheet() {
    var cur = st.cfg.mode, busy = !isIdle(st.t), K = mode(cur)[4];
    var list = TL.MODES.map(function (m) {
      var mm = m[4] === 'cd' || m[4] === 'loop' ? TL.modeMin(st, m[0]) + ' 分' : m[4] === 'up' ? '不限' : m[4] === 'exam' ? TL.examOf(st).n : TL.segsFor(st, 'seg').length + ' 段';
      return '<button type="button" class="tl-mode-o" data-a="setMode" data-k="' + m[0] + '"' + chk(cur === m[0]) + '>' + svg({ cd: 'focus', up: m[0] === 'study' ? 'inf' : 'up', loop: 'loop', seg: 'seg', exam: 'exam' }[m[4]] || 'focus') + '<span><b>' + m[1] + '</b><small>' + esc(m[3]) + '</small></span><em>' + esc(mm) + '</em></button>';
    }).join('');
    var M = mode(cur), extra = '';
    if (K === 'cd' && M[5] !== M[6]) extra = '<div class="tl-set"><span><b>這個模式的長度</b><small>' + M[5] + '～' + M[6] + ' 分鐘</small></span>' + stepper('modeMin', cur, TL.modeMin(st) + ' 分') + '</div>';
    if (K === 'loop') extra = '<div class="tl-set"><span><b>每一輪專注</b><small>' + M[5] + '～' + M[6] + ' 分鐘</small></span>' + stepper('modeMin', cur, TL.modeMin(st) + ' 分') + '</div><div class="tl-set"><span><b>總共幾輪</b><small>休息 ' + st.cfg.sb + ' 分，每 ' + st.cfg.every + ' 輪長休息 ' + st.cfg.lb + ' 分</small></span>' + stepper('cfgStep', 'cycles', st.cfg.cycles + ' 輪') + '</div>';
    if (cur === 'study') extra = '<div class="tl-set"><span><b>提醒起來動一動</b><small>0 是不提醒</small></span>' + stepper('cfgStep', 'studyRemind', st.cfg.studyRemind ? st.cfg.studyRemind + ' 分' : '不提醒') + '</div>';
    if (K === 'seg') extra = segEditor('segs', st.cfg.segs) + '<div class="tl-chips">' + TL.SEGS.map(function (p, i) { return '<button type="button" class="tl-mini" data-a="segPreset" data-k="' + i + '">' + esc(p[0]) + '</button>'; }).join('') + '</div>';
    if (K === 'exam') extra = '<div class="tl-chips wrap">' + TL.EXAMS.map(function (e) { return '<button type="button" class="tl-mini" data-a="setExam" data-k="' + e[0] + '"' + sel(st.cfg.exam, e[0]) + '>' + esc(e[1]) + '</button>'; }).join('') + '</div>' +
      (st.cfg.exam === 'custom' ? segEditor('examC', st.cfg.examC) : '<div class="tl-segl">' + TL.examOf(st).segs.map(function (x) { return '<div class="' + (x[2] ? 'rest' : '') + '"><span>' + esc(x[0]) + '</span><em>' + x[1] + ' 分</em></div>'; }).join('') + '</div>') +
      '<p class="tl-note">時間是參考值，以當次考試的公告為準。考試模擬會照順序自己跑完每一節（休息也是）；建議搭配沉浸模式。</p>';
    return '<b class="tl-st2">計時模式</b><p class="tl-sub">' + (busy ? '計時中不能換模式，先結束或跳過這一段。' : '選一種適合現在的節奏。') + '</p><div class="tl-modes">' + list + '</div>' + (extra ? '<div class="tl-mx">' + extra + '</div>' : '') +
      '<button type="button" class="tl-btn wide" data-a="go" style="margin-top:14px"' + (busy ? ' disabled' : '') + '>' + svg('play') + '用「' + esc(M[1]) + '」開始</button>';
  }
  function segEditor(key, L) {
    return '<div class="tl-sege">' + L.map(function (x, i) {
      return '<div class="tl-segr' + (x[2] ? ' rest' : '') + '"><input class="tl-in" data-i="' + key + 'n' + i + '" data-r="segName" data-g="' + key + '" data-k="' + i + '" value="' + esc(x[0]) + '" maxlength="24" aria-label="第 ' + (i + 1) + ' 段做什麼">' +
        stepper('segMin', key + ':' + i, x[1] + ' 分') + '<button type="button" class="tl-mini" data-a="segRest" data-k="' + key + ':' + i + '"' + sel(!!x[2], true) + (i === 0 ? ' disabled' : '') + '>休息</button><button type="button" class="rd sm" data-a="segDel" data-k="' + key + ':' + i + '" aria-label="刪掉這一段"' + (L.length < 2 ? ' disabled' : '') + '>' + svg('x') + '</button></div>';
    }).join('') + '<button type="button" class="tl-mini" data-a="segAdd" data-k="' + key + '"' + (L.length >= 12 ? ' disabled' : '') + '>' + svg('plus') + '加一段</button></div>';
  }

  // ---------- 面板：綁定任務、場景 ----------
  function bindSheet() {
    var now = Date.now(), L = TL.todayTasks(st, now).filter(function (x) { return !TL.taskDone(x, now); }), cur = st.t ? st.t.task : '';
    return '<b class="tl-st2">這一輪要做什麼</b><p class="tl-sub">綁定任務：專注紀錄會寫上它，也會算進它的分類。</p>' +
      '<div class="tl-opts"><button type="button" class="tl-opt" data-a="bind" data-k=""' + chk(!cur) + '><span><b>不綁任務</b><small>只記分類</small></span></button>' +
      L.map(function (x) { var c = cat(x.cat); return '<button type="button" class="tl-opt" data-a="bind" data-k="' + x.id + '"' + chk(cur === x.id) + '><span><b><i class="tl-cdot" style="background:' + c[2] + '"></i>' + esc(x.t) + '</b><small>' + c[1] + (x.min ? ' · 建議 ' + x.min + ' 分鐘' : '') + '</small></span></button>'; }).join('') + '</div>' +
      '<label class="tl-f"><span>或者寫一句這輪要做的事（不建立待辦）</span><input class="tl-in" data-i="tlabel" data-r="tlabel" maxlength="40" placeholder="例如：讀完第三章" value="' + esc((st.t && st.t.tlabel) || S.label || '') + '"></label>' +
      '<div class="tl-f"><span>分類</span><div class="tl-chips wrap">' + TL.CATS.map(function (c) { return '<button type="button" class="tl-mini" data-a="setCat" data-k="' + c[0] + '"' + sel(st.cfg.cat, c[0]) + '><i class="tl-cdot" style="background:' + c[2] + '"></i>' + c[1] + '</button>'; }).join('') + '</div></div>';
  }
  function sceneSheet() {
    var nt = night();
    return '<b class="tl-st2">專注場景</b><p class="tl-sub">換場景時，如果正在播音境，會一起換成這個場景的配方。新的場景在花園的「房間」用時光露珠換。</p><div class="tl-shop c2">' +
      TL.SCENES.filter(function (x) { return TL.owns(st, x[0]); }).map(function (x) {
        var sc = A.scene(x[0], nt, null, {});
        return '<button type="button" class="tl-item" data-a="setScene" data-k="' + x[0] + '"' + sel(st.me.scene, x[0]) + '><span class="pv scpv"><span class="tl-scene ' + sc.cls + '" style="' + sc.style + '">' + sc.html + '</span></span><b>' + esc(x[1]) + '</b><small>' + Object.keys(x[4]).map(trackName).join('、') + '</small></button>';
      }).join('') + '</div><button type="button" class="tl-btn ghost wide" data-a="goRoom" style="margin-top:12px">' + svg('garden') + '去花園換新的場景</button>';
  }

  // ---------- 面板：專注限制與監督員 ----------
  function guardSheet() {
    var g = st.cfg.guard, eff = guardEff(), o = st.cfg.gopt, lst = eff.list;
    var opts = GUARDS.map(function (x) { return '<button type="button" class="tl-opt" data-a="setGuard" data-k="' + x[0] + '"' + chk(g === x[0]) + '><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></button>'; }).join('');
    var custom = g === 'custom' ? '<div class="tl-mx"><div class="tl-set"><span><b>離開這一頁時提醒</b><small>回來時監督員會出來問一下</small></span>' + tog('gopt', 'leave', o.leave) + '</div>' +
      '<div class="tl-set"><span><b>開始就進沉浸畫面</b></span>' + tog('gopt', 'imm', o.imm) + '</div><div class="tl-set"><span><b>沉浸畫面要長按才能離開</b></span>' + tog('gopt', 'hold', o.hold) + '</div>' +
      '<div class="tl-set col"><span><b>App 名單</b><small>在 WARMTH OS 裡打開別的 App 時</small></span>' + segBtns('goptList', 'list', [['none', '不用'], ['black', '黑名單'], ['white', '白名單']], o.list) + '</div></div>' : '';
    var apps = lst === 'black' || lst === 'white' ? '<div class="tl-f"><span>' + (lst === 'black' ? '黑名單：專注時打開這些 App 會被攔下來' : '白名單：專注時只有這些 App 可以直接打開') + '</span><div class="tl-chips wrap">' +
      APPS.map(function (x) { var on = st.cfg.glist[lst].indexOf(x[0]) >= 0; return '<button type="button" class="tl-mini" data-a="glist" data-k="' + x[0] + '"' + sel(on, true) + '>' + esc(x[1]) + '</button>'; }).join('') + '</div><p class="tl-note">短信、語音、設定、說明永遠可以打開，緊急聯絡不會被擋。</p></div>' : '';
    var dl = supDefault();
    var sup = '<h4 class="tl-sh">監督員</h4><div class="tl-sups">' + [['cat', '黑貓監督員'], ['rabbit', '白兔時間管理員']].map(function (x) { return '<button type="button" class="tl-supo" data-a="setSup" data-k="' + x[0] + '"' + chk(st.cfg.sup === x[0]) + '>' + A.sup(x[0]) + '<b>' + x[1] + '</b></button>'; }).join('') + '</div>' +
      '<label class="tl-f"><span>第一句（留白用預設）</span><input class="tl-in" data-i="sup0" data-r="supLine" data-k="0" maxlength="40" placeholder="' + esc(dl[0]) + '" value="' + esc(st.cfg.supLines[0] || '') + '"></label>' +
      '<label class="tl-f"><span>第二句</span><input class="tl-in" data-i="sup1" data-r="supLine" data-k="1" maxlength="60" placeholder="' + esc(dl[1]) + '" value="' + esc(st.cfg.supLines[1] || '') + '"></label>' +
      '<div class="tl-set"><span><b>用語音唸出來</b><small>這台裝置的語音合成</small></span>' + tog('supVoice', 'v', st.cfg.supVoice, '用語音唸出來') + '</div>' +
      '<div class="tl-set col"><span><b>出場動畫</b></span>' + segBtns('supAnim', 'a', [['pop', '彈出'], ['slide', '滑入'], ['fade', '淡入']], st.cfg.supAnim) + '</div>' +
      '<button type="button" class="tl-btn ghost wide" data-a="supPreview" style="margin-top:10px">' + svg('eye') + '預覽監督員</button>';
    return '<b class="tl-st2">專注限制</b><p class="tl-sub">網頁版管得到 WARMTH OS 裡面：離開這一頁的提醒、沉浸畫面、擋 OS 裡的 App。手機上其他 App 要原生 App 的系統權限，網頁做不到。</p><div class="tl-opts">' + opts + '</div>' + custom + apps + sup;
  }
  function supDefault() { return st.cfg.sup === 'rabbit' ? ['時間正在慢慢流逝呢。', '先完成手上的事情，或者休息一下吧。'] : ['現在是專注時間喔。', '需要暫時離開嗎？記得儲存目前的進度。']; }
  App.supDefault = supDefault;

  // ---------- 面板：外觀工坊 ----------
  function apSheet() {
    var tabsH = '<div class="tl-gsub c4">' + [['theme', '主題', 'pal'], ['color', '顏色背景', 'brush'], ['face', '計時器', 'face'], ['home', '首頁', 'grip']].map(function (x) { return '<button type="button" data-a="ap" data-k="' + x[0] + '" aria-selected="' + (S.ap === x[0]) + '">' + svg(x[2]) + x[1] + '</button>'; }).join('') + '</div>';
    var body = { theme: apTheme, color: apColor, face: apFace, home: apHome }[S.ap] || apTheme;
    return '<b class="tl-st2">外觀工坊</b>' + tabsH + body();
  }
  function apTheme() {
    return '<div class="tl-themes">' + THEMES.map(function (x) { return '<button type="button" class="tl-theme" data-a="setTheme" data-k="' + x[0] + '"' + chk(st.cfg.theme === x[0]) + ' style="--c:' + x[4] + '"><i style="background:' + x[3] + '"></i><b>' + x[1] + '</b><small>' + x[2] + '</small></button>'; }).join('') + '</div>';
  }
  function apColor() {
    var c = st.cfg, has = !!ls(imgKey('bg'), '');
    return '<div class="tl-f"><span>主色</span><div class="tl-swrow"><button type="button" class="tl-swc auto" data-a="accent" data-k=""' + chk(!c.accent) + ' aria-label="跟主題">' + svg('reset') + '</button>' +
      ACCENTS.map(function (a) { return '<button type="button" class="tl-swc" data-a="accent" data-k="' + a + '"' + chk(c.accent === a) + ' style="background:' + a + '" aria-label="' + a + '"></button>'; }).join('') +
      '<label class="tl-swc pick" aria-label="自己選顏色"><input type="color" data-r="accentPick" value="' + esc(c.accent || theme()[4]) + '">' + svg('plus') + '</label></div></div>' +
      '<div class="tl-f"><span>背景</span>' + segBtns('bgMode', 'bg', [['theme', '主題預設'], ['color', '純色'], ['img', '自己的圖片']], c.bg) + '</div>' +
      (c.bg === 'color' || c.bg === 'img' ? '<div class="tl-set"><span><b>' + (c.bg === 'img' ? '圖片外面的底色' : '背景顏色') + '</b></span><input type="color" class="tl-color" data-r="bgc" value="' + esc(c.bgc) + '"></div>' : '') +
      (c.bg === 'img' ? '<div class="tl-row" style="margin-top:8px"><button type="button" class="tl-btn ghost" data-a="bgImg">' + svg('img') + (has ? '換一張' : '選一張圖片') + '</button>' + (has ? '<button type="button" class="tl-mini" data-a="bgClear">拿掉圖片</button>' : '') + '</div><p class="tl-note">圖片只存在這台裝置，雲端存檔不會帶走。</p>' : '');
  }
  function apFace() {
    var fo = st.cfg.fopt, lv = TL.level(st.me.exp).lv, fs = S.fprev || 'run';
    var grid = '<div class="tl-faces">' + TL.FACES.map(function (f) {
      var own = TL.owns(st, f[0]), lim = f[2] < 0;
      return '<button type="button" class="tl-fopt" data-a="setFace" data-k="' + f[0] + '"' + chk(st.cfg.face === f[0]) + '>' + A.face(f[0], 0.4, 'run') + '<b>' + esc(f[1]) + '</b><small>' + (own ? '已擁有' : lim ? TL.MONTHS[f[4] - 1][0].replace(/^沉睡的/, '') + '限定' : lv < f[3] ? 'Lv.' + f[3] : dew(f[2])) + '</small>' + (own ? '' : '<span class="lock">' + svg('lock') + '</span>') + '</button>';
    }).join('') + '</div>';
    var row = function (k, label) { return '<div class="tl-set col"><span><b>' + label + '</b></span>' + segBtns('fopt', k, FOPT[k], fo[k]) + '</div>'; };
    var prev = '<div class="tl-fprev">' + faceBoxPreview(fs) + '<div class="tl-chips wrap">' + Object.keys(FSTATE).map(function (k) { return '<button type="button" class="tl-mini" data-a="fprev" data-k="' + k + '"' + sel(fs, k) + '>' + FSTATE[k] + '</button>'; }).join('') + '</div></div>';
    return prev + grid + '<div class="tl-mx">' + row('bg', '背景') + row('font', '數字字型') + row('size', '大小') + row('mat', '材質') + row('start', '開始動畫') + row('anim', '完成動畫') +
      '<div class="tl-set"><span><b>顯示指針</b><small>有指針的造型才看得到</small></span>' + tog('foptHands', 'hands', fo.hands !== false, '顯示指針') + '</div></div>';
  }
  function faceBoxPreview(fs) {
    var fo = st.cfg.fopt, run = fs === 'run' || fs === 'start', p = fs === 'idle' ? 0 : fs === 'done' ? 1 : 0.42;
    return '<div class="tl-faceb fb-' + (fo.bg || 'soft') + ' mat-' + (fo.mat || 'none') + ' fs-' + fs + ' fsa-' + (fo.start || 'ripple') + (fo.hands === false ? ' no-hands' : '') + '" data-live="fprev">' + A.face(st.cfg.face, p, (run ? 'run' : '') + (fs === 'brk' ? ' run brk' : '')) +
      '<span class="tl-ring" aria-hidden="true"></span><span class="tl-fx fx-' + (fo.anim || 'petal') + '" data-live="fx" aria-hidden="true"></span><span class="tl-fstate">' + FSTATE[fs] + '</span></div>';
  }
  function apHome() {
    var F = st.cfg.fmods, off = st.cfg.fmodsOff;
    return '<div class="tl-f"><span>專注首頁的區塊（上下排列、隱藏）</span><div class="tl-fmods">' + F.map(function (k, i) {
      var m = FMODS[k] || [k, 'dot'];
      return '<div class="tl-fm' + (off[k] ? ' off' : '') + '">' + svg(m[1]) + '<b>' + m[0] + '</b><button type="button" class="rd sm" data-a="fmod" data-k="' + k + '" data-d="-1" aria-label="往上"' + (i ? '' : ' disabled') + '>' + svg('up') + '</button>' +
        '<button type="button" class="rd sm flip" data-a="fmod" data-k="' + k + '" data-d="1" aria-label="往下"' + (i < F.length - 1 ? '' : ' disabled') + '>' + svg('up') + '</button>' +
        '<button type="button" class="rd sm" data-a="fmodTog" data-k="' + k + '" aria-label="' + (off[k] ? '顯示' : '隱藏') + '">' + svg(off[k] ? 'eyeoff' : 'eye') + '</button></div>';
    }).join('') + '</div></div>' +
      '<div class="tl-f"><span>底下的分頁（不用的可以收起來）</span><div class="tl-fmods">' + TABS.slice(1).map(function (t) { var on = !st.cfg.tabsOff[t[0]]; return '<div class="tl-fm' + (on ? '' : ' off') + '">' + svg(t[2]) + '<b>' + t[1] + '</b>' + tog('tabTog', t[0], on, t[1]) + '</div>'; }).join('') + '</div></div>';
  }

  // ---------- 面板：設定 ----------
  var STEP = { sb: [1, 30, 1], lb: [5, 60, 1], every: [2, 8, 1], goal: [10, 600, 10], cycles: [1, 12, 1], studyRemind: [0, 180, 10], dewCap: [0, 1000, 10] };
  function settingsSheet() {
    var c = st.cfg, row = function (k, label, sub, val) { return '<div class="tl-set"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + stepper('cfgStep', k, val) + '</div>'; };
    var tg = function (k, label, sub) { return '<div class="tl-set"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + tog('cfgTog', k, c[k], label) + '</div>'; };
    return '<b class="tl-st2">設定</b>' +
      '<h4 class="tl-sh">計時</h4>' + row('sb', '短休息', '', c.sb + ' 分') + row('lb', '長休息', '', c.lb + ' 分') + row('every', '幾輪後長休息', '', c.every + ' 輪') +
      tg('auto', '專注結束自動開始休息', '開著這一頁時才會自動接') + tg('autoFocus', '休息結束自動開始專注') + row('goal', '每日專注目標', '達成可以拿 15 滴露珠', c.goal + ' 分') +
      '<h4 class="tl-sh">提醒</h4>' + tg('chime', '完成音效', '跟著主題換音色') + tg('sfx', '介面音效') + tg('vib', '震動', '手機支援才有') + tg('notify', '系統通知', '頁面不在前面時通知你') + tg('noteAsk', '完成後寫專注紀錄', '自動整理這一段的時間、任務、場景') +
      '<h4 class="tl-sh">螢幕</h4>' + tg('wake', '專注時螢幕常亮', '瀏覽器支援才有（Screen Wake Lock）') + tg('lowpow', '低耗電模式', '關掉大部分動畫和模糊效果') +
      '<div class="tl-set"><span><b>浮動計時</b><small>電腦版 Chrome、Edge 可以把計時器浮在其他視窗上</small></span><button type="button" class="tl-mini" data-a="pip">' + svg('pip') + '打開</button></div>' +
      '<h4 class="tl-sh">獎勵</h4>' + row('dewCap', '每天專注和待辦的露珠上限', '目標、挑戰、每月活動不算在內；0 是不限', c.dewCap ? c.dewCap + ' 滴' : '不限') +
      '<table class="tl-rules"><tr><td>專注 5 分鐘</td><td>' + dew(2) + '</td></tr><tr><td>專注 15 分鐘</td><td>' + dew(5) + '</td></tr><tr><td>專注 25 分鐘</td><td>' + dew(10) + '</td></tr><tr><td>完成一個待辦</td><td>' + dew(5) + '</td></tr><tr><td>每日目標</td><td>' + dew(15) + '</td></tr><tr><td>每週挑戰</td><td>' + dew(50) + '</td></tr><tr><td>每月活動</td><td>' + dew(150) + '</td></tr></table>' +
      '<p class="tl-note">時光露珠只能在時光研究所裡用，不能換成現金或虹幣，也沒有販售。</p>' +
      '<h4 class="tl-sh">資料與同步</h4><p class="tl-note">資料存在這台裝置；登入後雲端存檔會一起帶走，換裝置登入同一個帳號就能接著用（自己上傳的圖片和音檔除外）。</p>' +
      '<div class="tl-row wrap"><button type="button" class="tl-mini" data-a="export">' + svg('export') + '匯出</button><label class="tl-mini">' + svg('import') + '匯入<input type="file" accept="application/json,.json" data-r="import" hidden></label><button type="button" class="tl-mini danger" data-a="reset">' + svg('trash') + '清除全部</button></div>' +
      '<h4 class="tl-sh">網頁版做不到的事</h4><p class="tl-note">鎖定畫面的即時動態、擋手機上其他 App，都需要原生 App 的系統權限（例如 iOS 的螢幕使用時間、Android 的無障礙權限），網頁版做不到。網頁版能做的是：WARMTH OS 裡的 App 黑名單／白名單、離開頁面提醒、沉浸畫面、螢幕常亮、浮動計時。</p>';
  }

  // ---------- 面板：專注紀錄 ----------
  function noteSheet(id) { S.noteFor = id; S.noteFl = null; openSheet(noteBody, 'note'); }
  function noteBody() {
    var e = st.log.filter(function (x) { return x.id === S.noteFor; })[0]; if (!e) return '<p class="tl-sub">找不到這一筆紀錄。</p>';
    var M = mode(e.mode), c = cat(e.cat), fl = S.noteFl == null ? e.fl || '' : S.noteFl, own = TL.STICKERS.filter(function (x) { return !x[2] || TL.owns(st, x[0]); }).concat((st.stickers || []).map(function (x) { return ['u:' + x.id, x.n || '我的貼紙', 0]; }));
    var sc = TL.find(TL.SCENES, st.me.scene);
    return '<b class="tl-st2">專注紀錄</b><p class="tl-sub">' + new Date(e.e).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'short' }) + ' ' + clock(e.s) + '–' + clock(e.e) + '</p>' +
      '<div class="tl-rec"><div><b>' + Math.round(e.m) + '</b><small>分鐘</small></div><div><b>' + esc(M[1]) + '</b><small>' + (e.sn ? esc(e.sn) : '模式') + '</small></div><div><b><i class="tl-cdot" style="background:' + c[2] + '"></i>' + c[1] + '</b><small>分類</small></div></div>' +
      '<ul class="tl-recl">' + (e.task ? '<li>' + svg('tasks') + '做的是「' + esc(e.task) + '」</li>' : '') + (sc ? '<li>' + svg('flag') + '在「' + esc(sc[1]) + '」</li>' : '') + (e.snd ? '<li>' + svg('sound') + '開著音境</li>' : '') +
      '<li>' + svg('shield') + (e.away ? '中間離開了 ' + e.away + ' 次' : '一次都沒有離開') + '</li>' + (e.early ? '<li>' + svg('check') + '提前完成</li>' : '') + (e.ex ? '<li>' + svg('exam') + esc(e.ex) + ' 模擬</li>' : '') + '</ul>' +
      '<label class="tl-f"><span>寫一句給這段時間</span><textarea class="tl-in ta" data-i="note" maxlength="200" rows="3" placeholder="例如：終於把第三章讀完了">' + esc(e.note || '') + '</textarea></label>' +
      '<div class="tl-f"><span>貼一張貼紙</span><div class="tl-stks">' + own.map(function (x) { return '<button type="button" class="tl-stk" data-a="noteFl" data-k="' + x[0] + '"' + chk(fl === x[0]) + ' aria-label="' + esc(x[1]) + '">' + stkHtml(x[0]) + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-row" style="margin-top:14px"><button type="button" class="tl-btn ghost" data-a="close">之後再說</button><button type="button" class="tl-btn" data-a="noteSave" style="flex:1">' + svg('check') + '存進手帳</button></div>';
  }
  App.noteSheet = noteSheet;
  // 貼紙：內建的畫成向量圖；手帳「貼紙工坊」自己畫的（u:代號）是存在另外 key 的 PNG
  function stkHtml(id) { id = String(id || ''); if (id.indexOf('u:') === 0) { var u = ls(imgKey('stk-' + id.slice(2)), ''); return u ? '<img class="tl-stkimg" src="' + esc(u) + '" alt="">' : svg('sticker'); } return A.sticker(id); }
  App.stkHtml = stkHtml;

  // ---------- 匯出、選圖片 ----------
  function download(name, obj) {
    try {
      var txt = typeof obj === 'string', b = new Blob([txt ? obj : JSON.stringify(obj, null, 2)], { type: txt ? 'text/plain' : 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 500);
      toast('已匯出 ' + name);
    } catch (e) { toast('匯出失敗：' + (e && e.message || e)); }
  }
  // 選一張圖片，縮到最長邊 maxW 再存成 JPEG（png＝true 時存 PNG，保留透明）的 data URL：cb(dataUrl)
  function pickImage(maxW, cb, png) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var im = new Image();
        im.onload = function () {
          var k = Math.min(1, maxW / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          try { cb(png ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.82)); } catch (e) { toast('這張圖片讀不了'); }
        };
        im.onerror = function () { toast('這張圖片讀不了'); };
        im.src = fr.result;
      };
      fr.readAsDataURL(f);
    };
    inp.click();
  }

  // ---------- 房間裡的物件（專注頁的場景、花園的房間都用） ----------
  var DRINK = [['tea', '紅茶'], ['coffee', '咖啡'], ['cocoa', '熱可可'], ['matcha', '抹茶'], ['milk', '熱牛奶']];
  App.DRINK = DRINK;
  function objAct(k) {
    var o = roomObj(), nt = night(), D = TL.find(TL.DECOR, k);
    if (k === 'lamp') { var on = o.lamp == null ? !nt : !o.lamp; setObj({ lamp: on ? 1 : 0 }); sfx('page'); toast(on ? '檯燈打開了' : '檯燈關掉了'); return; }
    if (k === 'window' || k === 'curtain') { openSheet(windowSheet); return; }
    if (k === 'fishbowl' || k === 'aquarium') { trackToggle('aquarium', 40, '水族箱的聲音'); return; }
    if (k === 'radio' || k === 'vinyl') { trackToggle('vinyl', 45, '唱片機'); return; }
    if (k === 'candle') { trackToggle('candle', 40, '燭火'); return; }
    if (k === 'clock' || k === 'wclock') { trackToggle(k, 30, '時鐘滴答'); return; }
    if (k === 'perfume') { var sc = TL.find(TL.SCENES, st.me.scene); if (sc) { applyMix(sc[4], sc[1]); toast('香水瓶打開了：「' + sc[1] + '」的味道'); } return; }
    if (k === 'calendar') { App.S.bsub = 'cal'; go('book'); return; }
    if (k === 'pc') { go('tasks'); return; }
    if (k === 'mug' || k === 'teapot' || k === 'mapletea' || k === 'cup') { var i = DRINK.map(function (x) { return x[0]; }).indexOf(o.drink || 'tea'), nx = DRINK[(i + 1) % DRINK.length]; setObj({ drink: nx[0] }); toast('換成一杯' + nx[1]); sfx('love'); return; }
    if (k === 'books' || k === 'starshelf' || k === 'shelf') { App.S.bsub = 'diary'; go('book'); return; }
    if (k === 'succulent' || k === 'vase' || k === 'ivy' || k === 'wreath' || k === 'pot') { App.S.gsub = 'plant'; go('garden'); return; }
    if (k === 'frame') { pickImage(640, function (u) { if (lsSet(imgKey('room'), u)) { TL.update(function (s) { s.me.room = Object.assign({}, s.me.room, { img: 1 }); }); toast('相框換好了' + (st.me.scene === 'custom' ? '' : '（在「自訂專注房間」看得到）')); } else toast('這張圖太大了，換小一點的'); }); return; }
    if (D) toast(D[1]);
  }
  function setObj(p) { TL.update(function (s) { s.me.room = Object.assign({}, s.me.room, { obj: Object.assign({}, s.me.room.obj || {}, p) }); }); }
  App.setObj = setObj; App.objAct = objAct; App.roomObj = roomObj;
  function trackToggle(id, v, name) {
    if (!SND || !SND.find(id)) { toast(name); return; }
    SND.ready(); var on = (st.mix.tr[id] || 0) > 0 && SND.playing().indexOf(id) >= 0;
    TL.update(function (s) { s.mix.tr[id] = on ? 0 : v; }); syncMix(); toast(on ? '關掉' + name : '打開' + name);
  }
  function windowSheet() {
    var o = roomObj(), w = o.win || 'auto', cu = Math.round((o.curtain || 0) * 100), lb = Math.round((o.lampB == null ? 1 : o.lampB) * 100);
    return '<b class="tl-st2">窗戶與燈光</b><p class="tl-sub">窗外的天氣、窗簾、檯燈。只是畫面，不會改真的天氣。</p>' +
      '<div class="tl-f"><span>窗外</span>' + segBtns('winSet', 'win', [['auto', '跟場景'], ['rain', '下雨'], ['snow', '下雪'], ['petal', '櫻花'], ['star', '星空'], ['leaf', '落葉'], ['bubble', '泡泡'], ['clear', '晴朗']], w) + '</div>' +
      '<div class="tl-f"><span data-o="curtain">窗簾 ' + cu + '%</span><input type="range" min="0" max="100" step="5" value="' + cu + '" data-r="curtain" aria-label="窗簾"></div>' +
      '<div class="tl-f"><span>檯燈</span>' + segBtns('lampSet', 'lamp', [['auto', '自動（晚上開）'], ['1', '開'], ['0', '關']], o.lamp == null ? 'auto' : String(o.lamp)) + '</div>' +
      '<div class="tl-f"><span data-o="lampB">燈光亮度 ' + lb + '%</span><input type="range" min="20" max="100" step="5" value="' + lb + '" data-r="lampB" aria-label="燈光亮度"></div>' +
      '<div class="tl-f"><span>色溫</span>' + segBtns('lampK', 'k', [['warm', '暖黃'], ['soft', '柔白'], ['cool', '冷白'], ['pink', '粉紅']], o.lampK || 'warm') + '</div>';
  }

  // ---------- 按鈕 ----------
  function act(a, el, e) {
    el = el || { getAttribute: function () { return null; } };
    var k = el.getAttribute('data-k'), v = el.getAttribute('data-v'), d = +el.getAttribute('data-d') || 0, f = App.acts[a];
    if (f) { f(el, k, v, d, e); return; }
    switch (a) {
      case 'back': if (sheetFn) { closeSheet(); return; } if (S.immOn) { if (!guardEff().hold) { S.immOn = false; paintImm(); } return; } if (W && W.back) W.back(); else history.back(); return;
      case 'close': closeSheet(); return;
      case 'tab': go(k); return;
      // 外觀
      case 'theme': openSheet(apSheet); return;
      case 'facePick': S.ap = 'face'; openSheet(apSheet); return;
      case 'homeEdit': S.ap = 'home'; openSheet(apSheet); return;
      case 'ap': S.ap = k; paintSheet(true); return;
      case 'setTheme': TL.update(function (s) { s.cfg.theme = k; }); sfx('tap'); return;
      case 'accent': TL.update(function (s) { s.cfg.accent = k || ''; }); return;
      case 'bgMode': TL.update(function (s) { s.cfg.bg = v; }); if (v === 'img' && !ls(imgKey('bg'), '')) act('bgImg'); return;
      case 'bgImg': pickImage(1100, function (u) { if (lsSet(imgKey('bg'), u)) { lastBg = null; TL.update(function (s) { s.cfg.bg = 'img'; }); toast('背景換好了'); } else toast('這張圖太大了，換小一點的'); }); return;
      case 'bgClear': lsSet(imgKey('bg'), null); lastBg = null; TL.update(function (s) { s.cfg.bg = 'theme'; }); return;
      case 'setFace': {
        var F = TL.find(TL.FACES, k); if (!F) return;
        if (!TL.owns(st, k)) {
          if (F[2] < 0) { toast('這是「' + TL.MONTHS[F[4] - 1][0] + '」的限定造型，完成那個月的活動就會得到'); return; }
          if (TL.level(st.me.exp).lv < F[3]) { toast('要 Lv.' + F[3] + ' 才能換'); return; }
          if (st.me.gem < F[2]) { toast('時光露珠還差 ' + (F[2] - st.me.gem) + ' 滴'); return; }
          if (!confirm('用 ' + F[2] + ' 滴時光露珠換「' + F[1] + '」？')) return;
        }
        TL.act('buy', { k: 'face', id: k }); return;
      }
      case 'fopt': S.fprev = k === 'anim' ? 'done' : k === 'start' ? 'start' : S.fprev; TL.update(function (s) { s.cfg.fopt = Object.assign({}, s.cfg.fopt); s.cfg.fopt[k] = v; }); if (k === 'anim') previewBurst(); return;
      case 'foptHands': TL.update(function (s) { s.cfg.fopt = Object.assign({}, s.cfg.fopt, { hands: s.cfg.fopt.hands === false }); }); return;
      case 'fprev': S.fprev = k; paintSheet(); if (k === 'done') previewBurst(); return;
      case 'fmod': TL.update(function (s) { var L = s.cfg.fmods, i = L.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= L.length) return; L.splice(i, 1); L.splice(j, 0, k); }); return;
      case 'fmodTog': TL.update(function (s) { if (s.cfg.fmodsOff[k]) delete s.cfg.fmodsOff[k]; else s.cfg.fmodsOff[k] = 1; }); return;
      case 'tabTog': TL.update(function (s) { if (s.cfg.tabsOff[k]) delete s.cfg.tabsOff[k]; else s.cfg.tabsOff[k] = 1; }); return;
      // 計時
      case 'toggle': if (st.t && TL.running(st.t)) { TL.act('pause'); S.pauseAt = Date.now(); sfx('pause'); buzz(10); App.fire('pause'); } else startFocus(); return;
      case 'go': closeSheet(); startFocus({ mode: st.cfg.mode }); return;
      case 'stop': {
        var t = st.t; if (!t) return;
        if (t.ph === 'focus' && TL.elapsed(t) > 60000 && !confirm('結束這一輪？跑過的 ' + Math.floor(TL.elapsed(t) / 60000) + ' 分鐘會照樣記下來。')) return;
        TL.act('stop'); S.immOn = false; sfx('pause'); App.fire('stop'); return;
      }
      case 'skip': TL.act('skip'); S.startAt = Date.now(); sfx('page'); return;
      case 'extend': TL.act('extend', 5); sfx('tap'); return;
      case 'finish': { var r = TL.act('finish'); if (!r.ev.some(function (x) { return x.k === 'done'; })) toast('要專注滿 1 分鐘才會記下來'); return; }
      case 'quick': { var q = QUICK.filter(function (x) { return String(x[0]) === k; })[0]; if (!q) return; if (!isIdle(st.t)) { toast('先結束目前這一段'); return; } TL.act('mode', q[1]); TL.act('setMin', { mode: q[1], min: q[0] }); sfx('tap'); return; }
      case 'modes': openSheet(modesSheet); return;
      case 'setMode': if (!isIdle(st.t)) { toast('先結束或跳過這一段再換模式'); return; } TL.act('mode', k); return;
      case 'modeMin': { var M = mode(k); TL.act('setMin', { mode: k, min: TL.clamp(TL.modeMin(st, k) + d * (M[6] - M[5] > 40 ? 5 : 1), M[5], M[6]) }); return; }
      case 'segPreset': TL.update(function (s) { s.cfg.segs = TL.SEGS[+k][1].map(function (x) { return x.slice(); }); }); TL.act('refresh'); return;
      case 'segAdd': TL.update(function (s) { var L = s.cfg[k]; if (L.length < 12) L.push(L[L.length - 1][2] ? ['專注', 20, 0] : ['休息', 5, 1]); }); TL.act('refresh'); return;
      case 'segDel': case 'segRest': case 'segMin': {
        var sp = String(k).split(':'), key = sp[0], i2 = +sp[1];
        TL.update(function (s) { var L = s.cfg[key], x = L[i2]; if (!x) return; if (a === 'segDel' && L.length > 1) L.splice(i2, 1); if (a === 'segRest' && i2 > 0) x[2] = x[2] ? 0 : 1; if (a === 'segMin') x[1] = TL.clamp(x[1] + d * 5, 1, 240); s.cfg[key] = TL.cleanSegs(L, L); });
        TL.act('refresh'); return;
      }
      case 'setExam': TL.update(function (s) { s.cfg.exam = k; }); TL.act('refresh'); return;
      case 'imm': if (isIdle(st.t) && (!st.t || st.t.ph === 'focus')) startFocus(); S.immOn = true; paintImm(); return;
      case 'immOff': S.immOn = false; paintImm(); return;
      case 'pip': pipOpen(); return;
      case 'bindSheet': openSheet(bindSheet); return;
      case 'bind': TL.act('bind', k); closeSheet(); return;
      case 'setCat': TL.act('cat', k); return;
      case 'sceneSheet': openSheet(sceneSheet); return;
      case 'setScene': { var sc = TL.find(TL.SCENES, k); TL.act('buy', { k: 'scene', id: k }); if (sc && SND && SND.playing().length) applyMix(sc[4], sc[1]); closeSheet(); toast('換到「' + (sc ? sc[1] : '') + '」'); return; }
      case 'goRoom': App.S.gsub = 'room'; go('garden'); return;
      case 'sceneSnd': { var s2 = TL.find(TL.SCENES, st.me.scene); if (s2) { applyMix(s2[4], s2[1]); toast('播放「' + s2[1] + '」的環境音'); } return; }
      case 'recipe': { var R = RECIPES[+k]; if (R) { applyMix(R[1], R[0]); toast('播放「' + R[0] + '」'); } return; }
      case 'playMix': if (SND) { SND.ready(); S.mixAt = Date.now(); syncMix(); setTimeout(render, 60); } return;
      case 'stopMix': if (SND) SND.stopAll(); TL.update(function (s) { s.mix.tr = {}; s.mix.cur = ''; }); S.mixAt = 0; return;
      case 'seen': TL.act('seen'); return;
      case 'note': noteSheet(k); return;
      case 'noteFl': S.noteFl = S.noteFl === k ? '' : k; paintSheet(); return;
      case 'noteSave': { var ta = sheetWrap.querySelector('[data-i="note"]'), ex = st.log.filter(function (x) { return x.id === S.noteFor; })[0]; TL.act('note', { id: S.noteFor, note: ta ? ta.value.trim() : '', fl: S.noteFl == null ? (ex && ex.fl) || '' : S.noteFl }); TL.act('seen'); closeSheet(); sfx('stamp'); toast('寫進手帳了'); return; }
      case 'obj': objAct(k); return;
      case 'winSet': setObj({ win: v }); return;
      case 'lampSet': setObj({ lamp: v === 'auto' ? null : +v }); return;
      case 'lampK': setObj({ lampK: v }); return;
      case 'petTap': { if (el.classList) { el.classList.remove('jump'); void el.offsetWidth; el.classList.add('jump'); } TL.act('pet'); buzz(8); App.fire('pet'); return; }
      // 任務（專注頁的小清單也用）
      case 'task': { var tk = taskOf(k), was = tk && TL.taskDone(tk, Date.now()); TL.act('task', k); if (tk && !was) { sfx('task'); buzz(12); } return; }
      case 'playTask': {
        var tt = taskOf(k); if (!tt) return;
        if (st.t && TL.running(st.t) && st.t.ph === 'focus') { TL.act('bind', k); toast('這一輪改成做「' + tt.t + '」'); return; }
        if (!isIdle(st.t) && st.t.ph === 'focus') { TL.act('bind', k); startFocus(); go('focus'); return; }
        var md = !tt.min ? st.cfg.mode : tt.min <= 10 ? 'quick' : tt.min <= 20 ? 'light' : tt.min === 25 ? 'classic' : tt.min >= 40 && tt.min <= 50 ? 'deep' : 'custom';
        var mm = mode(md); if (mm[4] !== 'cd') md = 'classic';
        startFocus({ mode: md, min: tt.min || undefined, task: k }); go('focus'); return;
      }
      // 專注限制、監督員
      case 'guard': openSheet(guardSheet); return;
      case 'setGuard': TL.update(function (s) { s.cfg.guard = k; }); return;
      case 'gopt': TL.update(function (s) { s.cfg.gopt = Object.assign({}, s.cfg.gopt); s.cfg.gopt[k] = !s.cfg.gopt[k]; }); return;
      case 'goptList': TL.update(function (s) { s.cfg.gopt = Object.assign({}, s.cfg.gopt, { list: v }); }); return;
      case 'glist': { var lst = guardEff().list; if (lst !== 'black' && lst !== 'white') return; TL.update(function (s) { var L = s.cfg.glist[lst], i = L.indexOf(k); if (i >= 0) L.splice(i, 1); else L.push(k); }); return; }
      case 'setSup': TL.update(function (s) { s.cfg.sup = k; }); return;
      case 'supVoice': TL.update(function (s) { s.cfg.supVoice = !s.cfg.supVoice; }); return;
      case 'supAnim': TL.update(function (s) { s.cfg.supAnim = v; }); return;
      case 'supPreview': closeSheet(); setTimeout(function () { if (App.fire('supShow', { preview: true }) === undefined) toast(supDefault()[0]); }, 320); return;
      // 設定
      case 'settings': openSheet(settingsSheet); return;
      case 'cfgStep': { var R2 = STEP[k]; if (!R2) return; TL.update(function (s) { s.cfg[k] = TL.clamp((+s.cfg[k] || 0) + d * R2[2], R2[0], R2[1]); }); TL.act('refresh'); return; }
      case 'cfgTog':
        if (k === 'notify' && !st.cfg.notify) { if (typeof Notification === 'undefined') { toast('這個瀏覽器不支援通知'); return; } Notification.requestPermission().then(function (p) { TL.update(function (s) { s.cfg.notify = p === 'granted'; }); if (p !== 'granted') toast('沒有拿到通知權限'); }); return; }
        if (k === 'wake' && !st.cfg.wake && !navigator.wakeLock) toast('這個瀏覽器不支援螢幕常亮，可能沒有效果');
        TL.update(function (s) { s.cfg[k] = !s.cfg[k]; }); return;
      case 'export': download('時光研究所-' + TL.dayKey() + '.json', TL.load()); return;
      case 'reset':
        if (!confirm('清除時光研究所的所有資料（任務、紀錄、等級、花園、收藏）？這個動作不能復原，建議先匯出一份。')) return;
        try { localStorage.removeItem(TL.KEY); localStorage.removeItem(TL.GKEY); } catch (x) { /* 略過 */ }
        if (SND) SND.stopAll(); closeSheet(); render(); toast('已經清除'); return;
      default: break;
    }
  }
  App.act = act;

  // ---------- 輸入：拖拉滑桿時只改畫面，放開才存（存檔會重畫面板，拖到一半重畫會斷掉） ----------
  function liveVar(name, val, label, txt) {
    [view, sheetWrap].forEach(function (box) { box.querySelectorAll('.tl-scene').forEach(function (s) { s.style.setProperty(name, val); }); });
    var o = sheetWrap.querySelector('[data-o="' + label + '"]'); if (o) o.textContent = txt;
  }
  var INPUT = {
    curtain: function (el) { liveVar('--curtain', el.value / 100, 'curtain', '窗簾 ' + el.value + '%'); },
    lampB: function (el) { liveVar('--lampb', el.value / 100, 'lampB', '燈光亮度 ' + el.value + '%'); },
    accentPick: function (el) { root.style.setProperty('--acc', el.value); }
  };
  var CHANGE = {
    curtain: function (el) { setObj({ curtain: +el.value / 100 }); },
    lampB: function (el) { setObj({ lampB: +el.value / 100 }); },
    tlabel: function (el) { var v = el.value.trim().slice(0, 40); S.label = v; if (st.t) TL.update(function (s) { if (s.t) s.t.tlabel = v; }); else render(); },
    segName: function (el) { var key = el.getAttribute('data-g'), i = +el.getAttribute('data-k'); TL.update(function (s) { var x = s.cfg[key][i]; if (x) x[0] = el.value.trim().slice(0, 24) || '這一段'; }); TL.act('refresh'); },
    supLine: function (el) { var i = +el.getAttribute('data-k'); TL.update(function (s) { s.cfg.supLines[i] = el.value.trim(); }); },
    accentPick: function (el) { TL.update(function (s) { s.cfg.accent = el.value; }); },
    bgc: function (el) { lastBg = null; TL.update(function (s) { s.cfg.bgc = el.value; }); },
    import: function (el) {
      var fl = el.files && el.files[0]; if (!fl) return;
      var fr = new FileReader();
      fr.onload = function () {
        var obj = null; try { obj = JSON.parse(fr.result); } catch (x) { obj = null; }
        if (!obj || obj.v !== 1 || !obj.me) { toast('看不懂這個檔案，要用時光研究所匯出的 JSON'); return; }
        if (!confirm('用這個檔案取代目前的時光研究所資料？')) return;
        TL.save(TL.norm(obj)); closeSheet(); render(); toast('匯入完成');
      };
      fr.readAsText(fl);
    }
  };

  // ---------- 事件委派 ----------
  var OWN_SFX = { toggle: 1, task: 1, back: 1, tab: 1, setTheme: 1, go: 1, stop: 1, skip: 1, quick: 1, extend: 1, petTap: 1, obj: 1, noteSave: 1, ap: 1 };
  root.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]'); if (!el || el.disabled || !root.contains(el)) return;
    var a = el.getAttribute('data-a'), f = App.acts[a];
    if (a === 'tab' || a === 'ap') sfx('page'); else if (!OWN_SFX[a] && !(f && f.quiet)) sfx('tap');
    act(a, el, e);
  });
  root.addEventListener('keydown', function (e) {
    var i = e.target.getAttribute && e.target.getAttribute('data-i');
    if (e.key !== 'Enter' || !i || e.target.tagName === 'TEXTAREA' || e.isComposing) return;
    var base = i.replace(/\d+$/, ''), f = App.enters[i] || App.enters[base];
    e.preventDefault(); if (f) f(e.target); else e.target.blur();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (sheetFn) closeSheet(); else if (App.fire('escape') === undefined && S.immOn && !guardEff().hold) { S.immOn = false; paintImm(); } return; }
    var tg = e.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
    if (e.code === 'Space' && !typing && !sheetFn && S.tab === 'focus' && !e.repeat) { e.preventDefault(); act('toggle'); }
  });
  root.addEventListener('input', function (e) {
    var r = e.target.getAttribute('data-r'); if (!r) return;
    if (e.target.type === 'range') paintRange(e.target);
    var f = App.inputs[r] || INPUT[r]; if (f) f(e.target, e.target.value, e.target.getAttribute('data-k'), e);
  });
  root.addEventListener('change', function (e) {
    var r = e.target.getAttribute('data-r'); if (!r) return;
    var f = App.changes[r] || CHANGE[r]; if (f) f(e.target, e.target.value, e.target.getAttribute('data-k'), e);
  });
  // 長按才離開沉浸畫面
  var holdT = 0;
  root.addEventListener('pointerdown', function (e) { var h = e.target.closest('[data-hold="exit"]'); if (!h) return; h.classList.add('hold'); holdT = setTimeout(function () { S.immOn = false; paintImm(); toast('離開沉浸畫面了，計時還在跑'); }, 1200); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { root.addEventListener(n, function (e) { var h = e.target.closest && e.target.closest('[data-hold="exit"]'); if (h) h.classList.remove('hold'); clearTimeout(holdT); }, true); });

  // 離開這一頁再回來：監督員提醒（輕度以上；暫時解鎖的幾分鐘內不提醒）
  document.addEventListener('visibilitychange', function () {
    var t = st.t;
    if (document.visibilityState === 'hidden') { if (t && TL.running(t) && t.ph === 'focus') S.awayAt = Date.now(); wake(); return; }
    st = TL.get();
    if (S.awayAt) {
      var ms = Date.now() - S.awayAt; S.awayAt = 0;
      if (guardEff().leave && ms > 3000 && st.t && TL.running(st.t) && st.t.ph === 'focus' && Date.now() >= (st.grace || 0)) {
        TL.act('away', ms);
        if (App.fire('supShow', { away: ms }) === undefined) say('剛剛離開了 ' + Math.round(ms / 1000) + ' 秒，回來繼續吧');
      }
    }
    render();
  });

  var rT = 0;
  TL.on(function (s, ev) { st = s; if (ev && ev.length) handle(ev); clearTimeout(rT); rT = setTimeout(render, 16); });
  var liveT = 0;
  function loop() { live(); clearTimeout(liveT); liveT = setTimeout(loop, st.cfg.lowpow ? 1000 : 250); }
  if (SND) SND.onend = function (id) { TL.update(function (s) { s.mix.tr[id] = 0; }); };

  function boot() { render(); loop(); App.fire('boot'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})();
