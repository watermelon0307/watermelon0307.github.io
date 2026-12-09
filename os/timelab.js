/* 時光番茄鐘（os/TimeLab.html）主程式
 * 分頁：專注（場景、陪讀角色、像素寵物、計時器）／任務（今日冒險任務、每週習慣打卡）／音景（12 軌環境音混音）／冒險（等級、職業、每月 BOSS、徽章、場景與寵物）／統計。
 * 資料和計時規則都在 ../yw-timelab.js（桌面組件共用同一份）；聲音在 timelab-sound.js；圖在 timelab-art.js。
 * 專注限制只做網頁做得到的：離開頁面時提醒、沉浸畫面、考試模式要長按才能退出。封鎖別的 App 要等手機 App 版（見最下面的說明）。 */
(function () {
  'use strict';
  var W = window.WOS, TL = window.YWTimeLab, SND = window.TLSound, A = window.TLArt;
  var root = document.getElementById('tlroot'), view = document.getElementById('tlview'), nav = document.getElementById('tlnav');
  var sheetWrap = document.getElementById('tlsheet'), toastEl = document.getElementById('tltoast'), imm = document.getElementById('tlimm'), styleBtn = document.getElementById('tlstyle');
  if (!root || !TL || !A) return;

  var TABS = [['focus', '專注'], ['tasks', '任務'], ['sound', '音景'], ['quest', '冒險'], ['stats', '統計']];
  var GUARDS = [['free', '自由模式', '不限制，想離開就離開'], ['light', '輕度模式', '離開這一頁再回來時提醒你'], ['deep', '深度模式', '開始專注自動進沉浸畫面，減少提示'], ['exam', '考試模式', '沉浸畫面裡只剩計時；長按才能緊急退出']];
  var CMODES = [['quiet', '安靜自習', '角色只陪著做自己的事，不說話'], ['cheer', '完成時打氣', '每一段結束時說一句鼓勵（本機準備好的話，不用 AI）'], ['chat', '休息時間聊天', '一樣會打氣；休息時還可以跟 TA 聊兩句（會用到 AI 額度）']];
  var CSTATE = { read: '看書中', write: '寫字中', pc: '用電腦', tea: '喝茶', tidy: '整理桌面', music: '聽音樂', plant: '照顧植物', doze: '打瞌睡', wait: '等你開始' };
  var PRESETS = [['雨夜書房', { cat: 45, rain: 62, fire: 34 }], ['下雨的深夜圖書館', { rain: 55, library: 45, page: 30, clock: 20 }], ['貓咪午睡時間', { cat: 60, clock: 25, wind: 15 }],
    ['魔女的秘密書房', { fire: 45, page: 35, thunder: 25, rain: 30 }], ['海邊咖啡廳', { waves: 50, cafe: 45 }], ['森林小屋', { wind: 45, birds: 50, fire: 20 }], ['深夜趕工', { keys: 45, rain: 35, clock: 20 }]];
  var LINES = { focus: ['辛苦了，喝口水吧。', '這一輪好專注，我都看到了。', '休息一下，等等再一起努力。', '做得很好，眼睛也要休息喔。', '又前進了一點點，很棒。'], brk: ['休息結束囉，準備好了嗎？', '回來了！下一輪也一起。', '伸個懶腰，我們繼續。'] };

  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var svg = A.svg;
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(ms) { var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + p2(m) : p2(m)) + ':' + p2(s % 60); }
  function hm(min) { min = Math.round(min); var h = Math.floor(min / 60), m = min % 60; return h ? h + ' 小時' + (m ? ' ' + m + ' 分' : '') : m + ' 分鐘'; }
  function cat(id) { return TL.find(TL.CATS, id) || TL.CATS[0]; }
  function mode(id) { return TL.find(TL.MODES, id) || TL.MODES[2]; }

  var st = TL.get();
  var S = { tab: ls('warmth.timelab.tab', 'focus'), chars: [], bub: '', bubT: 0, mixName: '', habEdit: false, saveMix: false, awayAt: 0, immOn: false, chatBusy: false, hurt: 0 };
  if (!TL.find(TABS, S.tab)) S.tab = 'focus';

  // ---------- 外觀 ----------
  function applyStyle() {
    var px = st.cfg.style === 'pixel';
    root.classList.toggle('st-pixel', px); root.classList.toggle('st-hand', !px);
    styleBtn.innerHTML = svg(px ? 'pal' : 'pixel'); styleBtn.setAttribute('aria-label', px ? '換成手繪治癒風格' : '換成像素 RPG 風格');
    var de = document.documentElement; de.style.setProperty('--wos-bg', px ? '#171933' : '#FBF6EC'); de.style.colorScheme = px ? 'dark' : 'light';
  }
  function toast(m) {
    toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }
  var queue = [];
  function say(m) { queue.push(m); if (queue.length === 1) next(); }
  function next() { if (!queue.length) return; toast(queue[0]); setTimeout(function () { queue.shift(); next(); }, 2300); }
  function buzz(p) { try { if (st.cfg.vib && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 略過 */ } }

  // ---------- 角色 ----------
  function loadChars() {
    if (!W || !W.api) return Promise.resolve();
    return W.api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r)) || [];
      S.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    }, function () { S.chars = []; });
  }
  function comp() { var id = st.cfg.comp; return id ? S.chars.filter(function (c) { return c.id === id; })[0] || null : null; }
  function avatar(c, cls) { var src = c && (c.avatar || (c.data && c.data.avatar)); return '<span class="' + (cls || 'tl-av') + '">' + (src ? '<img src="' + esc(src) + '" alt="">' : esc((c && c.name || '？').slice(0, 1))) + '</span>'; }
  function hash(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function compState() {
    var t = st.t, run = TL.running(t);
    if (!t || (!run && !(t.acc > 0))) return 'wait';
    var L = t.ph === 'focus' ? ['read', 'write', 'pc', 'tea', 'tidy', 'music', 'plant'] : ['tea', 'music', 'doze', 'plant'];
    return L[(Math.floor(Date.now() / 45000) + hash(st.cfg.comp)) % L.length];
  }

  // ---------- 外框 ----------
  function paintNav() {
    nav.innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-a="tab" data-k="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + svg(t[0]) + '<span>' + t[1] + '</span></button>'; }).join('');
  }
  function render() {
    applyStyle(); paintNav();
    var a = document.activeElement, keep = a && view.contains(a) && a.getAttribute('data-i') ? { i: a.getAttribute('data-i'), v: a.value, s: a.selectionStart } : null;
    view.innerHTML = ({ focus: vFocus, tasks: vTasks, sound: vSound, quest: vQuest, stats: vStats })[S.tab]();
    if (keep) { var el = view.querySelector('[data-i="' + keep.i + '"]'); if (el && 'value' in el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch (e) { /* 略過 */ } } }
    view.querySelectorAll('input[type="range"]').forEach(paintRange);
    live(); paintImm();
  }
  function paintRange(r) { var lo = +r.min || 0, hi = +r.max || 100; r.style.setProperty('--p', ((r.value - lo) / (hi - lo) * 100) + '%'); }

  // ---------- 專注 ----------
  function sceneHtml(big) {
    var night = (function (h) { return h >= 18 || h < 6; })(new Date().getHours()), sc = A.scene(st.me.scene, night), c = comp(), cs = compState();
    var info = TL.find(TL.SCENES, st.me.scene) || TL.SCENES[0];
    var cm = c ? '<div class="tl-comp' + (cs === 'doze' ? ' doze' : '') + '" data-live="comp">' + avatar(c) + '<span class="tl-cstate">' + svg(cs) + CSTATE[cs] + '</span></div>' : '';
    var bub = S.bub && Date.now() < S.bubT ? '<div class="tl-cbub" data-live="bub">' + esc(S.bub) + '</div>' : '';
    return '<div class="tl-scene ' + sc.cls + '" style="' + sc.style + '">' + sc.html + cm + bub +
      '<button type="button" class="tl-pet" data-a="pet" aria-label="摸摸寵物">' + A.pet(st.me.pet) + '</button>' +
      '<span class="tl-sc-tag">' + esc(info[1]) + (night ? ' · 夜' : ' · 晝') + '</span>' +
      (big ? '' : '<div class="tl-sc-btns"><button type="button" data-a="comp" aria-label="陪讀角色">' + svg('user') + '</button><button type="button" data-a="sceneSnd" aria-label="播放這個場景的環境音">' + svg('note') + '</button><button type="button" data-a="imm" aria-label="沉浸專注">' + svg('full') + '</button></div>') + '</div>';
  }
  function ringPct() { var t = st.t; if (!t) return 0; if (t.up) return (TL.elapsed(t) % 3600000) / 3600000; return t.dur ? TL.elapsed(t) / t.dur : 0; }
  function phLabel() { var t = st.t; if (!t) return '準備開始'; var run = TL.running(t), p = t.acc > 0 && !run; return (t.ph === 'focus' ? (t.up ? '正計時' : '專注') : t.ph === 'long' ? '長休息' : '短休息') + (p ? ' · 暫停中' : run ? '' : ' · 待機'); }
  function timeNow() { var t = st.t; if (!t) return mmss(TL.phaseMin(st, 'focus') * 60000); return t.up ? mmss(TL.elapsed(t)) : mmss(TL.remain(t)); }
  function vFocus() {
    var t = st.t, run = TL.running(t), paused = t && !run && t.acc > 0, every = Math.max(1, st.cfg.every), cyc = t ? (t.cyc || 0) % every : 0;
    var tdk = TL.dayKey(), d = st.days[tdk] || { m: 0, n: 0 }, goal = st.cfg.goal;
    var task = t && t.task ? st.tasks.filter(function (x) { return x.id === t.task; })[0] : null, cc = cat(task ? task.cat : t ? t.cat : st.cfg.cat);
    var C = 2 * Math.PI * 76, curMode = t && t.ph === 'focus' ? t.mode : st.cfg.mode;
    var chips = TL.MODES.map(function (m) { return '<button type="button" class="tl-mini" data-a="mode" data-k="' + m[0] + '" aria-pressed="' + (curMode === m[0]) + '">' + m[1] + (m[2] ? ' ' + m[2] : '') + '</button>'; }).join('');
    var last = t && t.last && !t.last.seen && t.last.ph === 'focus' && Date.now() - t.last.at < 6 * 3600000 ? '<div class="tl-last">' + svg('check') + '<span>' + (Date.now() - t.last.at > 90000 ? '你離開時完成了一輪 ' : '完成一輪 ') + t.last.min + ' 分鐘專注 · <b>+' + t.last.exp + ' EXP</b> · +' + t.last.gem + ' 寶石</span><button type="button" class="tl-mini" data-a="seen" style="margin-left:auto">好</button></div>' : '';
    var guard = TL.find(GUARDS, st.cfg.guard) || GUARDS[1], playing = SND && SND.playing().length;
    var free = curMode === 'free' && (!t || t.ph === 'focus') && !run && !paused ? '<div class="tl-row" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="tl-mini" data-a="freeUp" aria-pressed="' + st.cfg.freeUp + '">正計時</button><button type="button" class="tl-mini" data-a="freeDn" aria-pressed="' + !st.cfg.freeUp + '">倒數</button>' +
      (st.cfg.freeUp ? '<span class="tl-sub">不設上限，按「結束」就記下來</span>' : '<span class="tl-stepper"><button type="button" data-a="freeMin" data-k="-5" aria-label="少 5 分鐘">−</button><output>' + st.cfg.free + ' 分</output><button type="button" data-a="freeMin" data-k="5" aria-label="多 5 分鐘">＋</button></span>') + '</div>' : '';
    return sceneHtml(false) +
      '<div class="tl-chips" style="margin-top:12px">' + chips + '</div>' + free +
      '<div class="tl-timer"><div class="tl-ring' + (t && t.ph !== 'focus' ? ' brk' : '') + '" data-live="ringw"><svg viewBox="0 0 176 176"><circle class="trk" cx="88" cy="88" r="76"/><circle class="prg" data-live="ring" cx="88" cy="88" r="76" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - ringPct())).toFixed(1) + '"/></svg>' +
        '<div class="tl-ring-in"><small data-live="ph">' + phLabel() + '</small><span class="tl-time" data-live="time">' + timeNow() + '</span><span class="tl-cyc" aria-label="這一循環第 ' + (cyc + 1) + ' 輪">' + Array.apply(null, Array(every)).map(function (_, i) { return '<i class="' + (i < cyc ? 'on' : '') + '"></i>'; }).join('') + '</span><em>' + (every - cyc) + ' 輪後長休息</em></div></div>' +
        '<div class="tl-side"><div class="tl-ctrl"><button type="button" class="rd" data-a="stop" aria-label="結束這一輪"' + (t && (run || paused) ? '' : ' disabled') + '>' + svg('stop') + '</button>' +
          '<button type="button" class="tl-btn' + (run ? ' pink' : '') + '" data-a="toggle">' + svg(run ? 'pause' : 'play') + (run ? '暫停' : paused ? '繼續' : '開始') + '</button>' +
          '<button type="button" class="rd" data-a="skip" aria-label="跳過這一段"' + (t ? '' : ' disabled') + '>' + svg('skip') + '</button></div>' +
          '<button type="button" class="tl-bind" data-a="bindSheet"><i style="background:' + cc[2] + '"></i><span>' + (task ? '正在做：' + esc(task.t) : '分類：' + cc[1] + ' · 沒綁任務') + '</span>' + svg('edit') + '</button>' +
          '<div><div class="tl-today"><span>今天 <b>' + d.n + '</b> 顆番茄</span><span><b>' + Math.round(d.m) + '</b> / ' + goal + ' 分</span></div><div class="tl-bar"><i style="width:' + Math.min(100, d.m / goal * 100) + '%"></i></div></div>' +
        '</div></div>' + last +
      '<div class="tl-qrow"><button type="button" class="tl-q" data-a="guard">' + svg('shield') + '<span><b>專注限制</b><small>' + guard[1] + '</small></span></button>' +
        '<button type="button" class="tl-q" data-a="tab" data-k="sound">' + svg('sound') + '<span><b>音景</b><small>' + (playing ? '播放中 · ' + playing + ' 軌' : (S.mixName || '還沒播放')) + '</small></span></button></div>' +
      '<p class="tl-note">計時用時間戳記錄：切到別的 App、關掉這一頁也照算；回來時會補上結算。休息、暫停、中斷都不會扣分。</p>';
  }

  // 每 250ms：只改數字和圓環，不整頁重畫
  function live() {
    var t = st.t;
    view.querySelectorAll('[data-live="time"]').forEach(function (e) { e.textContent = timeNow(); });
    imm.querySelectorAll('[data-live="time"]').forEach(function (e) { e.textContent = timeNow(); });
    view.querySelectorAll('[data-live="ph"]').forEach(function (e) { e.textContent = phLabel(); });
    var r = view.querySelector('[data-live="ring"]'); if (r) { var C = 2 * Math.PI * 76; r.setAttribute('stroke-dashoffset', (C * (1 - ringPct())).toFixed(1)); }
    if (t && TL.running(t) && !t.up && TL.remain(t) <= 0) { TL.get(); return; }   // 到點：結算（會觸發重畫）
    var bub = view.querySelector('[data-live="bub"]'); if (bub && Date.now() > S.bubT) bub.remove();
    document.title = t && TL.running(t) ? timeNow() + ' · 時光番茄鐘' : '時光番茄鐘';
  }

  // ---------- 任務 ----------
  function taskRow(x) {
    var dn = TL.taskDone(x, Date.now()), c = cat(x.cat), rep = x.rep === 'daily' ? '每日' : x.rep === 'weekly' ? '每週' : '單次';
    var sub = x.sub && x.sub.length ? ' · ' + x.sub.filter(function (y) { return y.d; }).length + '/' + x.sub.length : '';
    return '<div class="tl-task' + (dn ? ' done' : '') + '"><button type="button" class="tl-ck" role="checkbox" aria-checked="' + dn + '" data-a="task" data-k="' + x.id + '" aria-label="完成「' + esc(x.t) + '」">' + svg('check') + '</button>' +
      '<button type="button" class="tl-tb" data-a="editTask" data-k="' + x.id + '"><b>' + (x.pri === 2 ? '★ ' : '') + esc(x.t) + '</b><small><i style="background:' + c[2] + '"></i>' + c[1] + (x.min ? ' · ' + x.min + ' 分鐘' : '') + sub + ' <span class="tl-tag">' + rep + '</span></small></button>' +
      (dn ? '<span></span>' : '<button type="button" class="tl-play" data-a="playTask" data-k="' + x.id + '" aria-label="開始專注做「' + esc(x.t) + '」">' + svg('play') + '</button>') + '</div>';
  }
  var STAMP = { stamp: '印章', star: '星星', flower: '花朵', heart: '愛心', pixel: '像素', check: '勾選' };
  function stampIc(k) {
    var d = { stamp: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><text x="12" y="16" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor" stroke="none">完</text>',
      star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor" stroke="none"/>',
      flower: '<g fill="currentColor" stroke="none"><circle cx="12" cy="7" r="3.6"/><circle cx="17" cy="11" r="3.6"/><circle cx="15" cy="17" r="3.6"/><circle cx="9" cy="17" r="3.6"/><circle cx="7" cy="11" r="3.6"/></g><circle cx="12" cy="12.5" r="2.6" fill="#FFE7A8" stroke="none"/>',
      heart: '<path d="M12 20C5 15 3.5 11.8 3.5 9a4.3 4.3 0 0 1 8.5-1.6A4.3 4.3 0 0 1 20.5 9c0 2.8-1.5 6-8.5 11z" fill="currentColor" stroke="none"/>',
      pixel: '<path d="M6 6h12v12H6z" fill="currentColor" stroke="none" shape-rendering="crispEdges"/><path d="M9 12h2v2h2v-2h2v-2h-2v2h-2v-2H9z" fill="#fff" stroke="none" shape-rendering="crispEdges"/>',
      check: '<path d="M5 12.5l4.2 4.2L19 7"/>' }[k] || '';
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  }
  function vTasks() {
    var L = TL.todayTasks(st, Date.now()), done = L.filter(function (x) { return TL.taskDone(x, Date.now()); }).length;
    L = L.slice().sort(function (a, b) { var da = TL.taskDone(a, Date.now()), db = TL.taskDone(b, Date.now()); return da - db || (b.pri || 0) - (a.pri || 0); });
    var wk = TL.weekKey(), td = TL.dayKey(), days = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return TL.addDays(wk, i); }), tot = 0;
    var grid = '<span></span>' + ['一', '二', '三', '四', '五', '六', '日'].map(function (n, i) { return '<span class="' + (days[i] === td ? 'td' : '') + '">' + n + '</span>'; }).join('');
    st.habits.forEach(function (h, hi) {
      grid += S.habEdit ? '<input class="tl-in" style="height:32px;grid-column:span 1;padding:0 6px;font-size:12px" data-i="hab' + hi + '" data-h="' + hi + '" value="' + esc(h.n) + '" maxlength="10" aria-label="習慣名稱">' : '<b title="' + esc(h.n) + '">' + esc(h.n) + '</b>';
      days.forEach(function (k) {
        var on = !!h.m[k], rest = !!(h.rest && h.rest[k]); if (on) tot++;
        grid += '<button type="button" class="tl-st' + (on ? ' on' : rest ? ' rest' : '') + '" data-a="stamp" data-h="' + hi + '" data-k="' + k + '"' + (k > td ? ' disabled' : '') + ' aria-label="' + esc(h.n) + ' ' + k + (on ? ' 已打卡' : rest ? ' 休息日' : '') + '">' + (on ? stampIc(st.cfg.stamp) : rest ? '休' : '·') + '</button>';
      });
    });
    return '<div class="tl-card"><div class="tl-h"><b>今日冒險任務</b><small>' + done + '/' + L.length + ' · 完成一個 +10 EXP</small></div>' +
      '<div class="tl-add"><input class="tl-in" data-i="newTask" placeholder="新增任務，例如：背 30 個單字" maxlength="40" enterkeyhint="done"><button type="button" class="tl-btn" data-a="addTask" aria-label="新增任務">' + svg('plus') + '</button></div>' +
      '<div style="margin-top:4px">' + (L.length ? L.map(taskRow).join('') : '<p class="tl-note">今天還沒有任務。加一個，按右邊的播放鍵就能直接開始專注。</p>') + '</div>' +
      '<p class="tl-note">任務可以是單次、每日或每週循環；點任務名稱可以改分類、時間、優先級和子任務。綁定任務的專注會算進那個分類。</p></div>' +
      '<div class="tl-card"><div class="tl-h"><b>本週習慣打卡</b><small><button type="button" class="tl-mini" data-a="habEdit" aria-pressed="' + S.habEdit + '">' + (S.habEdit ? '完成' : '編輯') + '</button></small></div>' +
      '<p class="tl-sub" style="margin-bottom:8px">點圓圈打卡，再點一次標成休息日；不會因為中斷扣分。</p>' +
      '<div class="tl-hab">' + grid + '</div>' +
      (S.habEdit ? '<div class="tl-row" style="margin-top:10px;flex-wrap:wrap">' + st.habits.map(function (h, i) { return '<button type="button" class="tl-mini" data-a="habDel" data-h="' + i + '">' + svg('x') + esc(h.n) + '</button>'; }).join('') + (st.habits.length < 8 ? '<button type="button" class="tl-mini" data-a="habAdd">' + svg('plus') + '新增習慣</button>' : '') + '</div>' : '') +
      '<div class="tl-hsum"><span>本週已完成 <b>' + tot + ' / ' + st.habits.length * 7 + '</b></span><button type="button" class="tl-mini" data-a="exportHab">' + svg('export') + '匯出打卡記錄</button></div>' +
      '<div class="tl-chips" style="margin-top:10px">' + Object.keys(STAMP).map(function (k) { return '<button type="button" class="tl-mini" data-a="stampStyle" data-k="' + k + '" aria-pressed="' + (st.cfg.stamp === k) + '">' + STAMP[k] + '</button>'; }).join('') + '</div></div>';
  }

  // ---------- 音景 ----------
  function vSound() {
    var tr = st.mix.tr, on = SND ? SND.playing() : [], saved = Object.keys(tr).filter(function (k) { return tr[k] > 0; });
    var rows = (SND ? SND.TRACKS : []).map(function (x) {
      var v = tr[x[0]] || 0, act = on.indexOf(x[0]) >= 0, pan = (st.mix.pan || {})[x[0]] || 0;
      return '<div class="tl-trk' + (act ? ' on' : '') + '"><button type="button" class="ico" data-a="trk" data-k="' + x[0] + '" aria-label="' + (act ? '關掉' : '打開') + x[1] + '">' + svg('t_' + x[0]) + '</button>' +
        '<b>' + x[1] + '</b><input type="range" min="0" max="100" step="1" value="' + v + '" data-r="vol" data-k="' + x[0] + '" aria-label="' + x[1] + '音量"><output data-o="' + x[0] + '">' + v + '%</output>' +
        (S['pan_' + x[0]] ? '<div class="tl-pan"><span>左</span><input type="range" min="-100" max="100" step="5" value="' + Math.round(pan * 100) + '" data-r="pan" data-k="' + x[0] + '" aria-label="' + x[1] + '左右聲道"><span>右</span></div>' : '') + '</div>';
    }).join('');
    var all = PRESETS.map(function (p, i) { return '<button type="button" class="tl-mini" data-a="preset" data-k="b' + i + '" aria-pressed="' + (S.mixName === p[0]) + '">' + p[0] + '</button>'; })
      .concat((st.mix.presets || []).map(function (p, i) { return '<button type="button" class="tl-mini" data-a="preset" data-k="u' + i + '" aria-pressed="' + (S.mixName === p.n) + '">♪ ' + esc(p.n) + '</button>'; })).join('');
    return '<div class="tl-card"><div class="tl-mixh"><span><b>' + esc(S.mixName || '我的混音') + '</b><br><small class="tl-sub">' + on.length + '/12 音軌播放中' + (!on.length && saved.length ? ' · 上次的設定還在' : '') + '</small></span>' +
        '<button type="button" class="tl-btn' + (on.length ? ' ghost' : '') + '" style="margin-left:auto;min-height:38px;padding:0 14px" data-a="' + (on.length ? 'mute' : 'playMix') + '">' + svg(on.length ? 'pause' : 'play') + (on.length ? '全部靜音' : '播放') + '</button></div>' +
        '<div class="tl-row" style="margin-top:10px"><span class="tl-sub" style="width:58px">總音量</span><input type="range" min="0" max="100" value="' + st.mix.master + '" data-r="master" aria-label="總音量"></div>' +
        '<div style="margin-top:6px">' + rows + '</div>' +
        '<div class="tl-row" style="margin-top:6px;flex-wrap:wrap">' + (SND ? SND.TRACKS : []).filter(function (x) { return tr[x[0]] > 0; }).map(function (x) { return '<button type="button" class="tl-mini" data-a="panT" data-k="' + x[0] + '" aria-pressed="' + !!S['pan_' + x[0]] + '">' + x[1] + ' 聲道</button>'; }).join('') + '</div>' +
        (SND && SND.ok() ? '' : '<p class="tl-note">這個瀏覽器不支援網頁音訊，環境音沒辦法播放。</p>') + '</div>' +
      '<div class="tl-card"><div class="tl-h"><b>音效配方</b><small>' + (st.mix.presets || []).length + '/12 個自己的</small></div><div class="tl-row" style="flex-wrap:wrap;gap:6px">' + all + '</div>' +
        (S.saveMix ? '<div class="tl-add" style="margin-top:10px"><input class="tl-in" data-i="mixName" placeholder="幫這組聲音取名，例如：貓咪午睡時間" maxlength="16"><button type="button" class="tl-btn" data-a="saveMixOk">存</button></div>'
          : '<div class="tl-row" style="margin-top:10px"><button type="button" class="tl-mini" data-a="saveMix"' + (saved.length ? '' : ' disabled') + '>' + svg('plus') + '把現在的混音存成配方</button>' + ((st.mix.presets || []).length ? '<button type="button" class="tl-mini" data-a="delMix">刪掉一個自己的配方</button>' : '') + '</div>') +
        '<p class="tl-note">12 種聲音都是即時合成的，可以無限循環、不佔下載空間。只在這一頁開著時播放；離開時光番茄鐘就會停。</p></div>';
  }

  // ---------- 冒險 ----------
  function vQuest() {
    var me = st.me, L = TL.level(me.exp), j = TL.find(TL.JOBS, me.job) || TL.JOBS[0], b = st.boss, mo = new Date().getMonth(), B = TL.BOSSES[mo];
    var nb = Object.keys(me.badges).length, bossOn = b && b.m === TL.monKey() && !b.ended;
    var jobs = TL.JOBS.map(function (x) { return '<button type="button" class="tl-job" role="radio" data-a="job" data-k="' + x[0] + '" aria-checked="' + (me.job === x[0]) + '">' + svg(x[0]) + x[1] + '</button>'; }).join('');
    var boss;
    if (bossOn) {
      var left = Math.max(0, b.len - TL.bossDay(st) + 1);
      boss = '<div class="tl-boss' + (b.won ? ' won' : Date.now() - S.hurt < 600 ? ' hurt' : '') + '" style="--bc:' + B[2] + '"><div class="px-boss">' + A.boss(mo, B[2]) + '</div><div><b>' + esc(b.n) + '</b><div class="tl-sub">' + B[1] + ' · ' + b.len + ' 天挑戰</div>' +
        '<div class="tl-hp"><div class="tl-exp"><span>HP</span><span>' + b.hp + ' / ' + b.max + '</span></div><div class="tl-bar"><i style="width:' + (b.hp / b.max * 100) + '%"></i></div></div>' +
        '<div class="tl-sub" style="margin-top:6px">' + (b.won ? '已經打倒了！+500 EXP、+100 寶石' : '專注 1 分鐘＝1 點傷害，完成任務＝10 點 · ' + (left ? '還有 ' + left + ' 天' : '挑戰期過了，月底前打完都算')) + '</div></div></div>';
    } else {
      boss = '<div class="tl-boss" style="--bc:' + B[2] + '"><div class="px-boss">' + A.boss(mo, B[2]) + '</div><div><b>' + B[0] + '</b><div class="tl-sub">' + (mo + 1) + ' 月 BOSS · ' + B[1] + '</div>' +
        '<div class="tl-sub" style="margin:6px 0">選一個挑戰長度。可以安排休息日、補做任務，沒打完也不會有懲罰。</div><div class="tl-row">' + [7, 14, 21, 30].map(function (n) { return '<button type="button" class="tl-mini" data-a="boss" data-k="' + n + '">' + n + ' 天</button>'; }).join('') + '</div></div></div>';
    }
    var months = TL.BOSSES.map(function (x, i) { var k = new Date().getFullYear() + '-' + p2(i + 1); return '<span class="' + (i === mo ? 'now' : '') + (st.bossWon[k] ? ' won' : '') + '" title="' + x[0] + '">' + (i + 1) + '月</span>'; }).join('');
    var badges = TL.BADGES.map(function (x) { var on = !!me.badges[x[0]]; return '<div class="tl-bdg' + (on ? ' on' : '') + '" title="' + x[2] + '"><i>' + svg(A.BADGE_IC[x[0]]) + '</i>' + x[1] + '</div>'; }).join('');
    var shop = TL.SCENES.map(function (x) {
      var own = !!me.owned[x[0]], use = me.scene === x[0], sc = A.scene(x[0], false);
      return '<button type="button" class="tl-item" data-a="buy" data-k="s:' + x[0] + '" aria-pressed="' + use + '"><span class="pv tl-scene ' + sc.cls + '" style="' + sc.style + ';margin:0 0 6px;height:64px">' + sc.html + '</span>' + (!own && L.lv < x[3] ? '<span class="lock">Lv.' + x[3] + '</span>' : '') +
        '<b>' + x[1] + '</b><small>' + (use ? '使用中' : own ? '點一下使用' : '<i class="tl-gem"></i>' + x[2] + (x[3] > 1 ? ' · Lv.' + x[3] : '')) + '</small></button>';
    }).join('');
    var pets = TL.PETS.map(function (x) {
      var own = !!me.owned[x[0]], use = me.pet === x[0];
      return '<button type="button" class="tl-item" data-a="buy" data-k="p:' + x[0] + '" aria-pressed="' + use + '"><span class="pv" style="background:var(--soft)">' + A.pet(x[0]) + '</span>' + (!own && L.lv < x[3] ? '<span class="lock">Lv.' + x[3] + '</span>' : '') +
        '<b>' + x[1] + '</b><small>' + (use ? '陪你中' : own ? '點一下換牠陪你' : '<i class="tl-gem"></i>' + x[2] + (x[3] > 1 ? ' · Lv.' + x[3] : '')) + '</small></button>';
    }).join('');
    return '<div class="tl-card"><div class="tl-hero"><div class="px-av">' + A.hero(L.lv) + '</div><div><input data-i="heroName" data-r="name" value="' + esc(me.name) + '" maxlength="12" aria-label="冒險者名字"><div class="tl-ttl">Lv.' + L.lv + ' ' + L.tier + j[1] + '</div>' +
        '<div class="tl-exp"><span>EXP</span><span>' + (L.max ? 'MAX' : L.cur + ' / ' + L.need) + '</span></div><div class="tl-bar"><i style="width:' + (L.max ? 100 : L.cur / L.need * 100) + '%"></i></div></div></div>' +
        '<div class="tl-stats"><div><b><i class="tl-gem"></i>' + me.gem + '</b><small>專注寶石</small></div><div><b>' + (me.tasks || 0) + '</b><small>完成任務</small></div><div><b>' + nb + '</b><small>收藏徽章</small></div></div>' +
        '<p class="tl-note">每十級換一套冒險服。專注寶石是遊戲裡的貨幣，只能換場景和寵物，不能跟虹幣互換。</p></div>' +
      '<div class="tl-card"><div class="tl-h"><b>職業</b><small>對應的分類 EXP +20%</small></div><div class="tl-jobs">' + jobs + '</div><p class="tl-note">' + j[1] + '：' + j[2] + '。最高 Lv.100。</p></div>' +
      '<div class="tl-card"><div class="tl-h"><b>每月 BOSS 挑戰</b><small>' + Object.keys(st.bossWon).length + ' 隻已討伐</small></div>' + boss + '<div class="tl-months">' + months + '</div></div>' +
      '<div class="tl-card"><div class="tl-h"><b>徽章</b><small>' + nb + '/' + TL.BADGES.length + '</small></div><div class="tl-badges">' + badges + '</div></div>' +
      '<div class="tl-card"><div class="tl-h"><b>專注場景</b><small><i class="tl-gem"></i>' + me.gem + '</small></div><div class="tl-shop">' + shop + '</div></div>' +
      '<div class="tl-card"><div class="tl-h"><b>像素寵物</b><small>點寵物會跳一下</small></div><div class="tl-shop">' + pets + '</div></div>' +
      '<div class="tl-card"><div class="tl-h"><b>獎勵規則</b></div><table class="tl-rules"><tr><td>專注 5 分鐘</td><td>5 EXP</td><td>1 寶石</td></tr><tr><td>專注 25 分鐘（經典番茄）</td><td>25 EXP</td><td>5 寶石</td></tr><tr><td>專注 45 分鐘</td><td>45 EXP</td><td>9 寶石</td></tr><tr><td>完成一個任務</td><td>10 EXP</td><td>2 寶石</td></tr>' +
        '<tr><td>達成每日專注目標（' + st.cfg.goal + ' 分）</td><td>30 EXP</td><td>10 寶石</td></tr><tr><td>每週挑戰：一週專注滿 5 天</td><td>100 EXP</td><td>30 寶石</td></tr><tr><td>打倒每月 BOSS</td><td>500 EXP</td><td>100 寶石</td></tr></table>' +
        '<p class="tl-note">休息、漏打卡、暫停都不會讓角色受傷、寵物消失或扣掉已經拿到的獎勵。</p></div>';
  }

  // ---------- 統計 ----------
  function vStats() {
    var td = TL.dayKey(), wk = TL.weekKey(), days = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return TL.addDays(wk, i); });
    var wm = days.map(function (k) { return (st.days[k] || {}).m || 0; }), wsum = wm.reduce(function (a, b) { return a + b; }, 0), wmax = Math.max(30, Math.max.apply(null, wm));
    var cats = {}; days.forEach(function (k) { var c = (st.days[k] || {}).c || {}; for (var x in c) cats[x] = (cats[x] || 0) + c[x]; });
    var ck = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; }), ctot = ck.reduce(function (a, k) { return a + cats[k]; }, 0) || 1;
    var heat = '', N = 26 * 7, start = TL.addDays(wk, -25 * 7);
    for (var i = 0; i < N; i++) { var k = TL.addDays(start, i), m = (st.days[k] || {}).m || 0, l = m <= 0 ? '' : m < 25 ? 'l1' : m < 60 ? 'l2' : m < 120 ? 'l3' : 'l4'; heat += '<i class="' + l + (k === td ? ' td' : '') + '"' + (k > td ? ' style="opacity:.25"' : '') + ' title="' + k + ' · ' + Math.round(m) + ' 分"></i>'; }
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var today = st.log.filter(function (x) { return x.e >= d0.getTime(); });
    var line = today.map(function (x) { var a = (x.s - d0.getTime()) / 864e5 * 100, w = (x.e - x.s) / 864e5 * 100; return '<i style="left:' + a.toFixed(2) + '%;width:' + Math.max(0.6, w).toFixed(2) + '%;background:' + cat(x.cat)[2] + '" title="' + x.m + ' 分"></i>'; }).join('');
    var tasksAll = TL.todayTasks(st, Date.now()), tdone = tasksAll.filter(function (x) { return TL.taskDone(x, Date.now()); }).length;
    var y = String(new Date().getFullYear()), ym = 0, best = ['', 0];
    for (var dk in st.days) { var mm = st.days[dk].m || 0; if (dk.indexOf(y) === 0) ym += mm; if (mm > best[1]) best = [dk, mm]; }
    var recent = st.log.slice(-8).reverse().map(function (x) { var d = new Date(x.e); return '<div class="tl-sess"><span>' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + '</span><b>' + esc(x.task || cat(x.cat)[1]) + (x.ok ? '' : '（提早結束）') + '</b><em>' + Math.round(x.m) + ' 分</em></div>'; }).join('');
    return '<div class="tl-card"><div class="tl-h"><b>本週專注時間</b><small>' + days[0].slice(5).replace('-', '/') + '～' + days[6].slice(5).replace('-', '/') + '</small></div><div class="tl-big">' + (function (m) { var h = Math.floor(m / 60); return (h ? h + '<small>小時</small>' : '') + Math.round(m % 60) + '<small>分</small>'; })(wsum) + '</div>' +
        '<div class="tl-week">' + days.map(function (k, i) { return '<div class="' + (k === td ? 'td' : '') + '"><em>' + (wm[i] ? Math.round(wm[i]) : '') + '</em><i style="height:' + (wm[i] / wmax * 86).toFixed(1) + 'px"></i>' + '一二三四五六日'[i] + '</div>'; }).join('') + '</div></div>' +
      '<div class="tl-card"><div class="tl-h"><b>專注分類</b><small>本週</small></div>' + (ck.length ? '<div class="tl-cats">' + ck.map(function (k) { return '<i style="width:' + (cats[k] / ctot * 100).toFixed(1) + '%;background:' + cat(k)[2] + '"></i>'; }).join('') + '</div><div class="tl-catl">' + ck.map(function (k) { return '<div><i style="background:' + cat(k)[2] + '"></i>' + cat(k)[1] + '<span>' + Math.round(cats[k] / ctot * 100) + '%</span></div>'; }).join('') + '</div>' : '<p class="tl-note">這週還沒有專注紀錄。</p>') + '</div>' +
      '<div class="tl-card"><div class="tl-h"><b>專注熱力圖</b><small>最近 26 週</small></div><div class="tl-heat">' + heat + '</div><div class="tl-heatk">少<i style="background:var(--soft)"></i><i class="l1" style="background:color-mix(in srgb,var(--acc) 35%,transparent)"></i><i style="background:color-mix(in srgb,var(--acc) 60%,transparent)"></i><i style="background:var(--acc)"></i><i style="background:var(--acc-d)"></i>多</div></div>' +
      '<div class="tl-card"><div class="tl-h"><b>今天的時間軸</b><small>' + today.length + ' 段</small></div><div class="tl-line">' + line + '</div><div class="tl-linek"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></div>' +
      '<div class="tl-card"><div class="tl-nums"><div><b>' + hm(TL.totalMin(st)) + '</b><small>累計專注</small></div><div><b>' + TL.sessions(st) + ' 次</b><small>累計番茄</small></div>' +
        '<div><b>' + TL.streak(st) + ' 天</b><small>目前連續專注</small></div><div><b>' + (tasksAll.length ? Math.round(tdone / tasksAll.length * 100) : 0) + '%</b><small>今日任務完成率</small></div>' +
        '<div><b>' + hm(ym) + '</b><small>' + y + ' 年度專注</small></div><div><b>' + (best[0] ? best[0].slice(5).replace('-', '/') : '—') + '</b><small>最專注的一天' + (best[1] ? ' · ' + hm(best[1]) : '') + '</small></div></div></div>' +
      '<div class="tl-card"><div class="tl-h"><b>最近的專注</b></div>' + (recent || '<p class="tl-note">完成第一顆番茄後，這裡會出現紀錄。</p>') + '</div>';
  }

  // ---------- 面板 ----------
  function openSheet(html) {
    sheetWrap.innerHTML = '<div class="tl-scrim" data-a="close"></div><div class="tl-sheet" role="dialog" aria-modal="true"><i class="tl-grab"></i>' + html + '</div>';
    sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
    sheetWrap.querySelectorAll('input[type="range"]').forEach(paintRange);
  }
  function closeSheet() { sheetWrap.classList.remove('on'); setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }
  function stepper(k, v, unit) { return '<span class="tl-stepper"><button type="button" data-a="cfgStep" data-k="' + k + '" data-d="-1" aria-label="減少">−</button><output>' + v + unit + '</output><button type="button" data-a="cfgStep" data-k="' + k + '" data-d="1" aria-label="增加">＋</button></span>'; }
  function tog(k, on) { return '<button type="button" class="tl-tog" role="switch" data-a="cfgTog" data-k="' + k + '" aria-checked="' + !!on + '"><i></i></button>'; }
  function settingsSheet() {
    var c = st.cfg, nt = typeof Notification !== 'undefined';
    openSheet('<b class="tl-st2">設定</b>' +
      '<div class="tl-set"><span><b>自由計時倒數</b><small>1～120 分鐘</small></span>' + stepper('free', c.free, ' 分') + '</div>' +
      '<div class="tl-set"><span><b>短休息</b><small>5～15 分鐘</small></span>' + stepper('sb', c.sb, ' 分') + '</div>' +
      '<div class="tl-set"><span><b>長休息</b><small>15～30 分鐘</small></span>' + stepper('lb', c.lb, ' 分') + '</div>' +
      '<div class="tl-set"><span><b>幾輪後長休息</b><small>2～8 輪</small></span>' + stepper('every', c.every, ' 輪') + '</div>' +
      '<div class="tl-set"><span><b>每日專注目標</b><small>達成 +30 EXP、+10 寶石</small></span>' + stepper('goal', c.goal, ' 分') + '</div>' +
      '<div class="tl-set"><span><b>自動接休息</b><small>專注結束時你在看，就直接開始休息</small></span>' + tog('auto', c.auto) + '</div>' +
      '<div class="tl-set"><span><b>休息完自動開始下一輪</b><small>關掉的話，休息完會停下來等你</small></span>' + tog('autoFocus', c.autoFocus) + '</div>' +
      '<div class="tl-set"><span><b>結束鈴聲</b></span>' + tog('chime', c.chime) + '</div>' +
      '<div class="tl-set"><span><b>震動</b><small>手機支援時</small></span>' + tog('vib', c.vib) + '</div>' +
      '<div class="tl-set"><span><b>結束通知</b><small>' + (nt ? (Notification.permission === 'denied' ? '瀏覽器已封鎖通知，要到瀏覽器設定打開' : '頁面在背景時跳系統通知') : '這個瀏覽器不支援通知') + '</small></span>' + (nt && Notification.permission !== 'denied' ? tog('notify', c.notify && Notification.permission === 'granted') : '') + '</div>' +
      '<div class="tl-set"><span><b>風格</b><small>手繪治癒／像素 RPG</small></span><span class="tl-row"><button type="button" class="tl-mini" data-a="setStyle" data-k="hand" aria-pressed="' + (c.style === 'hand') + '">手繪</button><button type="button" class="tl-mini" data-a="setStyle" data-k="pixel" aria-pressed="' + (c.style === 'pixel') + '">像素</button></span></div>' +
      '<b class="tl-st2" style="margin-top:16px;font-size:15px">資料</b>' +
      '<div class="tl-row" style="flex-wrap:wrap;margin-top:6px"><button type="button" class="tl-mini" data-a="export">' + svg('export') + '匯出 JSON</button><label class="tl-mini" style="cursor:pointer">' + svg('import') + '匯入 JSON<input type="file" accept="application/json,.json" data-r="import" hidden></label><button type="button" class="tl-mini" data-a="reset">清除時光番茄鐘的資料</button></div>' +
      '<p class="tl-note">資料存在這台裝置上；開了雲端存檔的話會跟著一起備份。匯出的檔案可以在別台裝置匯入。<br>網頁版不能封鎖手機上的其他 App（黑名單／白名單模式）：iOS 要用 Screen Time 的 FamilyControls 授權、Android 要使用狀態權限，要等手機 App 版。</p>' +
      '<button type="button" class="tl-btn wide" data-a="close" style="margin-top:12px">好</button>');
  }
  function guardSheet() {
    openSheet('<b class="tl-st2">專注限制</b><p class="tl-sub">所有模式都可以隨時休息、緊急退出，不會擋住通訊。</p><div class="tl-opts">' + GUARDS.map(function (g) { return '<button type="button" class="tl-opt" role="radio" data-a="setGuard" data-k="' + g[0] + '" aria-checked="' + (st.cfg.guard === g[0]) + '"><span><b>' + g[1] + '</b><small>' + g[2] + '</small></span></button>'; }).join('') + '</div>' +
      '<p class="tl-note">封鎖其他 App 的黑名單／白名單模式要手機 App 版才做得到（iOS Screen Time、Android 使用狀態權限），網頁版先不放這兩個開關。</p>');
  }
  function compSheet() {
    var c = st.cfg;
    openSheet('<b class="tl-st2">陪讀角色</b><p class="tl-sub">從你的角色裡挑一位陪你。專注時的動作是在這台裝置上播的動畫，不會呼叫 AI。</p>' +
      '<div class="tl-chars"><button type="button" role="radio" data-a="setComp" data-k="" aria-checked="' + !c.comp + '"><span class="tl-av" style="background:var(--soft);color:var(--sub)">—</span><span>不要陪讀</span></button>' +
      S.chars.map(function (x) { return '<button type="button" role="radio" data-a="setComp" data-k="' + esc(x.id) + '" aria-checked="' + (c.comp === x.id) + '">' + avatar(x) + '<span>' + esc(x.name) + '</span></button>'; }).join('') + '</div>' +
      (S.chars.length ? '' : '<p class="tl-note">還沒有角色，或沒有連上伺服器。先到聊天加一位角色。</p>') +
      '<div class="tl-opts" style="margin-top:12px">' + CMODES.map(function (m) { return '<button type="button" class="tl-opt" role="radio" data-a="setCMode" data-k="' + m[0] + '" aria-checked="' + (c.cmode === m[0]) + '"><span><b>' + m[1] + '</b><small>' + m[2] + '</small></span></button>'; }).join('') + '</div>' +
      (comp() && c.cmode === 'chat' ? '<div class="tl-row" style="margin-top:12px;flex-wrap:wrap"><button type="button" class="tl-btn ghost" data-a="chatNow"' + (S.chatBusy ? ' disabled' : '') + '>' + svg('chat') + '跟 TA 聊兩句</button>' + (W && W.openApp ? '<button type="button" class="tl-btn ghost" data-a="openChat">問問題、練口說：去聊天</button>' : '') + '</div>' : ''));
  }
  function bindSheet() {
    var t = st.t, L = TL.todayTasks(st, Date.now()).filter(function (x) { return !TL.taskDone(x, Date.now()); }), cur = t ? t.task : '';
    openSheet('<b class="tl-st2">這一輪要做什麼？</b><div class="tl-opts"><button type="button" class="tl-opt" role="radio" data-a="bind" data-k="" aria-checked="' + !cur + '"><span><b>不綁任務</b><small>用下面的分類記錄</small></span></button>' +
      L.map(function (x) { var c = cat(x.cat); return '<button type="button" class="tl-opt" role="radio" data-a="bind" data-k="' + x.id + '" aria-checked="' + (cur === x.id) + '"><span><b>' + esc(x.t) + '</b><small>' + c[1] + (x.min ? ' · ' + x.min + ' 分鐘' : '') + '</small></span></button>'; }).join('') + '</div>' +
      '<b class="tl-st2" style="margin-top:14px;font-size:14px">分類</b><div class="tl-row" style="flex-wrap:wrap;gap:6px">' + TL.CATS.map(function (c) { return '<button type="button" class="tl-mini" data-a="setCat" data-k="' + c[0] + '" aria-pressed="' + ((t ? t.cat : st.cfg.cat) === c[0]) + '"><i style="width:8px;height:8px;border-radius:50%;background:' + c[2] + '"></i>' + c[1] + '</button>'; }).join('') + '</div>');
  }
  function taskSheet(id) {
    var x = st.tasks.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    S.edit = JSON.parse(JSON.stringify(x));
    paintTaskSheet();
  }
  function paintTaskSheet() {
    var x = S.edit; if (!x) return;
    openSheet('<b class="tl-st2">編輯任務</b><label class="tl-f"><span>名稱</span><input class="tl-in" data-i="tname" data-r="tname" value="' + esc(x.t) + '" maxlength="40"></label>' +
      '<div class="tl-f"><span>分類</span><div class="tl-row" style="flex-wrap:wrap;gap:6px">' + TL.CATS.map(function (c) { return '<button type="button" class="tl-mini" data-a="te" data-g="cat" data-k="' + c[0] + '" aria-pressed="' + (x.cat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>預計專注</span><div class="tl-row" style="flex-wrap:wrap;gap:6px">' + [0, 5, 15, 25, 45, 60].map(function (m) { return '<button type="button" class="tl-mini" data-a="te" data-g="min" data-k="' + m + '" aria-pressed="' + (x.min === m) + '">' + (m ? m + ' 分' : '不計時') + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>重複</span><div class="tl-row" style="gap:6px">' + [['once', '單次'], ['daily', '每日'], ['weekly', '每週']].map(function (r) { return '<button type="button" class="tl-mini" data-a="te" data-g="rep" data-k="' + r[0] + '" aria-pressed="' + (x.rep === r[0]) + '">' + r[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>優先級</span><div class="tl-row" style="gap:6px">' + [[0, '低'], [1, '普通'], [2, '重要 ★']].map(function (r) { return '<button type="button" class="tl-mini" data-a="te" data-g="pri" data-k="' + r[0] + '" aria-pressed="' + ((x.pri || 0) === r[0]) + '">' + r[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>子任務</span>' + (x.sub || []).map(function (s, i) { return '<div class="tl-task" style="grid-template-columns:30px 1fr 34px;padding:6px 0"><button type="button" class="tl-ck" role="checkbox" aria-checked="' + !!s.d + '" data-a="subT" data-k="' + i + '">' + svg('check') + '</button><span>' + esc(s.t) + '</span><button type="button" class="tl-play" data-a="subDel" data-k="' + i + '" aria-label="刪除子任務">' + svg('x') + '</button></div>'; }).join('') +
        '<div class="tl-add" style="margin-top:6px"><input class="tl-in" data-i="subNew" placeholder="新增子任務" maxlength="30"><button type="button" class="tl-btn ghost" data-a="subAdd" aria-label="新增子任務">' + svg('plus') + '</button></div></div>' +
      '<div class="tl-row" style="margin-top:16px"><button type="button" class="tl-btn ghost" data-a="taskDel">' + svg('trash') + '刪除</button><button type="button" class="tl-btn" style="flex:1" data-a="taskSave">儲存</button></div>');
  }

  // ---------- 沉浸畫面 ----------
  function paintImm() {
    var t = st.t, want = S.immOn && t && (TL.running(t) || t.acc > 0);
    if (!want) { if (!imm.hidden) { imm.hidden = true; imm.innerHTML = ''; } S.immOn = S.immOn && !!t && (TL.running(t) || t.acc > 0); return; }
    var run = TL.running(t), exam = st.cfg.guard === 'exam', task = t.task ? st.tasks.filter(function (x) { return x.id === t.task; })[0] : null;
    imm.hidden = false;
    imm.innerHTML = sceneHtml(true) + '<small>' + phLabel() + (task ? ' · ' + esc(task.t) : '') + '</small><span class="tl-time" data-live="time">' + timeNow() + '</span>' +
      '<div class="tl-row"><button type="button" class="tl-btn" data-a="toggle">' + svg(run ? 'pause' : 'play') + (run ? '暫停' : '繼續') + '</button>' +
      (exam ? '<button type="button" class="tl-btn ghost tl-exit" data-hold="exit"><i></i>長按緊急退出</button>' : '<button type="button" class="tl-btn ghost" data-a="immOff">離開沉浸</button>') + '</div>' +
      '<p>' + (exam ? '考試模式：聊天和其他入口都先收起來了。計時還在跑，退出沉浸畫面不會中斷這一輪。' : '計時在背景照跑。需要的話隨時可以暫停或離開。') + '</p>';
  }

  // ---------- 事件 ----------
  function handle(ev) {
    var msgs = [], doneF = false, doneB = false;
    ev.forEach(function (e) {
      if (e.k === 'done' && e.ph === 'focus') { doneF = true; if (!e.late && !e.stop) msgs.unshift('專注完成！' + (e.auto ? '休息一下吧' : '')); }
      if (e.k === 'done' && e.ph !== 'focus') { doneB = true; if (!e.late) msgs.push(e.auto ? '休息結束，下一輪開始' : '休息結束，準備好就按開始'); }
      if (e.k === 'gain' && e.exp > 0) msgs.push('+' + e.exp + ' EXP' + (e.gem ? '　+' + e.gem + ' 寶石' : '') + (e.why ? '（' + e.why + '）' : ''));
      if (e.k === 'lv') msgs.push('升級！Lv.' + e.lv + (e.outfit ? '，解鎖新的冒險服' : ''));
      if (e.k === 'badge') msgs.push('獲得徽章「' + e.n + '」');
      if (e.k === 'boss') msgs.push('打倒了 ' + e.n + '！');
      if (e.k === 'hit') S.hurt = Date.now();
    });
    var late = ev.some(function (e) { return e.k === 'done' && e.late; });
    if ((doneF || doneB) && !late) {
      if (st.cfg.chime && SND) SND.chime(doneF ? 'focus' : 'break');
      buzz(doneF ? [60, 80, 60, 80, 120] : [40, 60, 40]);
      notify(doneF ? '專注完成 🍅' : '休息結束', doneF ? '休息一下，喝口水。' : '準備開始下一輪。');
      if (comp() && st.cfg.cmode !== 'quiet') { var L = doneF ? LINES.focus : LINES.brk; S.bub = L[Math.floor(Math.random() * L.length)]; S.bubT = Date.now() + 7000; }
    }
    msgs.forEach(say);
  }
  function notify(title, body) {
    if (!st.cfg.notify || typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(function (r) { r.showNotification(title, { body: body, tag: 'timelab' }); }, function () { new Notification(title, { body: body }); });
      else new Notification(title, { body: body });
    } catch (e) { /* 通知失敗不影響計時 */ }
  }
  var rT = 0;
  TL.on(function (s, ev) { st = s; if (ev && ev.length) handle(ev); clearTimeout(rT); rT = setTimeout(render, 16); });
  setInterval(live, 250);
  setInterval(function () { if (S.tab === 'focus' && !sheetWrap.classList.contains('on')) { var cmp = view.querySelector('[data-live="comp"]'); if (cmp) { var cs = compState(); if (cmp.className.indexOf(cs === 'doze' ? 'doze' : '') < 0 || !cmp.textContent.match(CSTATE[cs])) render(); } } }, 15000);

  // 離開頁面提醒（輕度以上）
  document.addEventListener('visibilitychange', function () {
    var t = st.t;
    if (document.visibilityState === 'hidden') { if (t && TL.running(t) && t.ph === 'focus') S.awayAt = Date.now(); return; }
    st = TL.get();
    if (S.awayAt) {
      var ms = Date.now() - S.awayAt; S.awayAt = 0;
      if (st.cfg.guard !== 'free' && ms > 4000 && st.t && TL.running(st.t) && st.t.ph === 'focus') { TL.act('away', ms); say('剛剛離開了 ' + Math.round(ms / 1000) + ' 秒，回來繼續吧'); }
    }
    render();
  });

  function startFocus(opt) {
    if (SND) SND.ready();
    var r = TL.act('start', opt || {});
    if (TL.running(r.s.t) && r.s.t.ph === 'focus' && (st.cfg.guard === 'deep' || st.cfg.guard === 'exam')) { S.immOn = true; paintImm(); }
    buzz(15);
  }
  function closestMode(min) { if (!min) return null; var best = null, d = 1e9; TL.MODES.forEach(function (m) { if (m[2] && Math.abs(m[2] - min) < d) { d = Math.abs(m[2] - min); best = m[0]; } }); return best; }
  function applyMix(tr, name) {
    if (SND) SND.ready();
    TL.update(function (s) { s.mix.tr = Object.assign({}, tr); });
    (SND ? SND.TRACKS : []).forEach(function (x) { if (SND) SND.set(x[0], tr[x[0]] || 0); });
    S.mixName = name || ''; if (SND) SND.master(st.mix.master);
  }
  function download(name, obj) {
    try {
      var b = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 500);
      toast('已匯出 ' + name);
    } catch (e) { toast('匯出失敗：' + (e && e.message || e)); }
  }
  function chatNow() {
    var c = comp(); if (!c || S.chatBusy) return;
    if (!W || !W.api) { toast('要從餘溫主畫面打開才能聊天'); return; }
    if (st.t && TL.running(st.t) && st.t.ph === 'focus') { toast('專注中先不聊，休息時再說'); return; }
    var d = c.data || {}, td = st.days[TL.dayKey()] || { m: 0, n: 0 }, last = st.log[st.log.length - 1];
    var sys = '你是「' + c.name + '」。' + (d.personaLine || '') + '\n人設：' + String(d.persona || '').slice(0, 500) + '\n你正在用「時光番茄鐘」陪使用者自習，現在是休息時間。只用繁體中文，像傳訊息一樣說一到兩句，關心或鼓勵對方，不要說教、不要問太多問題。';
    var ask = '使用者今天專注了 ' + Math.round(td.m) + ' 分鐘、' + td.n + ' 顆番茄' + (last ? '，剛剛做的是「' + (last.task || cat(last.cat)[1]) + '」' + Math.round(last.m) + ' 分鐘' : '') + '。跟 TA 說句話。';
    S.chatBusy = true; closeSheet(); toast(c.name + ' 正在想要說什麼…');
    W.api('/api/ai/design', { body: { system: sys, prompt: ask, maxTokens: 160 } }).then(function (r) {
      var t = String((r && r.text) || '').trim(); if (!t) throw new Error('沒有回覆');
      S.bub = t.slice(0, 120); S.bubT = Date.now() + 15000; S.tab = 'focus'; lsSet('warmth.timelab.tab', 'focus');
    }, function (e) { toast((e && e.message) || '連不上，等一下再試'); }).then(function () { S.chatBusy = false; render(); });
  }

  function act(a, el) {
    var k = el.getAttribute('data-k');
    if (a === 'back') { if (!sheetWrap.hidden) { closeSheet(); return; } if (W && W.back) W.back(); else history.back(); return; }
    if (a === 'close') { closeSheet(); return; }
    if (a === 'tab') { S.tab = k; lsSet('warmth.timelab.tab', k); view.scrollTop = 0; render(); return; }
    if (a === 'style') { TL.update(function (s) { s.cfg.style = s.cfg.style === 'pixel' ? 'hand' : 'pixel'; }); toast(st.cfg.style === 'pixel' ? '像素 RPG 風格' : '手繪治癒風格'); return; }
    if (a === 'setStyle') { TL.update(function (s) { s.cfg.style = k; }); settingsSheet(); return; }
    if (a === 'settings') { settingsSheet(); return; }
    // 計時
    if (a === 'toggle') { if (TL.running(st.t)) { TL.act('pause'); buzz(10); } else startFocus(); return; }
    if (a === 'stop') { TL.act('stop'); S.immOn = false; return; }
    if (a === 'skip') { TL.act('skip'); return; }
    if (a === 'mode') { if (TL.running(st.t) || (st.t && st.t.acc > 0)) { toast('先結束或跳過這一輪再換模式'); return; } TL.act('mode', k); return; }
    if (a === 'freeUp' || a === 'freeDn') { TL.update(function (s) { s.cfg.freeUp = a === 'freeUp'; if (s.t && s.t.ph === 'focus' && !TL.running(s.t) && !s.t.acc) s.t = null; }); return; }
    if (a === 'freeMin') { TL.update(function (s) { s.cfg.free = TL.clamp(s.cfg.free + +k, 1, 120); if (s.t && s.t.ph === 'focus' && !TL.running(s.t) && !s.t.acc) s.t = null; }); return; }
    if (a === 'bindSheet') { bindSheet(); return; }
    if (a === 'bind') { TL.act('bind', k); closeSheet(); return; }
    if (a === 'setCat') { TL.act('cat', k); bindSheet(); return; }
    if (a === 'seen') { TL.act('seen'); return; }
    if (a === 'imm') { if (!st.t || (!TL.running(st.t) && !(st.t.acc > 0))) startFocus(); S.immOn = true; paintImm(); return; }
    if (a === 'immOff') { S.immOn = false; paintImm(); return; }
    if (a === 'guard') { guardSheet(); return; }
    if (a === 'setGuard') { TL.update(function (s) { s.cfg.guard = k; }); guardSheet(); return; }
    if (a === 'pet') { el.classList.remove('jump'); void el.offsetWidth; el.classList.add('jump'); buzz(8); if (SND) SND.tick(); return; }
    if (a === 'sceneSnd') { var sc = TL.find(TL.SCENES, st.me.scene); if (sc) { applyMix(sc[4], sc[1]); toast('播放「' + sc[1] + '」的環境音'); } render(); return; }
    // 陪讀
    if (a === 'comp') { compSheet(); if (!S.chars.length) loadChars().then(function () { if (sheetWrap.querySelector('.tl-chars')) compSheet(); }); return; }
    if (a === 'setComp') { TL.update(function (s) { s.cfg.comp = k; }); compSheet(); return; }
    if (a === 'setCMode') { TL.update(function (s) { s.cfg.cmode = k; }); compSheet(); return; }
    if (a === 'chatNow') { chatNow(); return; }
    if (a === 'openChat') { var cc = comp(); if (cc && W && W.openApp) W.openApp('#/chat/' + encodeURIComponent(cc.id)); return; }
    // 任務
    if (a === 'task') { TL.act('task', k); return; }
    if (a === 'addTask') { var inp = view.querySelector('[data-i="newTask"]'), tx = inp && inp.value.trim(); if (!tx) { if (inp) inp.focus(); return; } TL.update(function (s) { s.tasks.push({ id: TL.uid(), t: tx.slice(0, 40), cat: s.cfg.cat, min: 25, rep: 'once', pri: 1, sub: [], done: {}, doneAt: 0, at: Date.now(), arch: false }); }); inp.value = ''; return; }
    if (a === 'playTask') { var tk = st.tasks.filter(function (x) { return x.id === k; })[0]; if (!tk) return; if (TL.running(st.t)) { TL.act('bind', k); toast('這一輪改成做「' + tk.t + '」'); return; } startFocus({ mode: closestMode(tk.min) || st.cfg.mode, task: k }); S.tab = 'focus'; lsSet('warmth.timelab.tab', 'focus'); render(); return; }
    if (a === 'editTask') { taskSheet(k); return; }
    if (a === 'te') { var g = el.getAttribute('data-g'); S.edit[g] = g === 'min' || g === 'pri' ? +k : k; paintTaskSheet(); return; }
    if (a === 'subT') { S.edit.sub[+k].d = !S.edit.sub[+k].d; paintTaskSheet(); return; }
    if (a === 'subDel') { S.edit.sub.splice(+k, 1); paintTaskSheet(); return; }
    if (a === 'subAdd') { var si = sheetWrap.querySelector('[data-i="subNew"]'), sv = si && si.value.trim(); if (!sv) return; S.edit.sub = (S.edit.sub || []).concat([{ t: sv.slice(0, 30), d: false }]).slice(0, 12); paintTaskSheet(); var n2 = sheetWrap.querySelector('[data-i="subNew"]'); if (n2) n2.focus(); return; }
    if (a === 'taskSave') { var e = S.edit, nm = sheetWrap.querySelector('[data-i="tname"]'); if (nm && nm.value.trim()) e.t = nm.value.trim().slice(0, 40); TL.update(function (s) { s.tasks = s.tasks.map(function (x) { return x.id === e.id ? Object.assign(x, { t: e.t, cat: e.cat, min: e.min, rep: e.rep, pri: e.pri, sub: e.sub }) : x; }); }); S.edit = null; closeSheet(); return; }
    if (a === 'taskDel') { var de = S.edit; if (!de || !confirm('刪除「' + de.t + '」？')) return; TL.update(function (s) { s.tasks = s.tasks.filter(function (x) { return x.id !== de.id; }); if (s.t && s.t.task === de.id) s.t.task = ''; }); S.edit = null; closeSheet(); return; }
    // 習慣
    if (a === 'stamp') { var hi = +el.getAttribute('data-h'); TL.update(function (s) { var h = s.habits[hi]; if (!h) return; h.rest = h.rest || {}; if (h.m[k]) { delete h.m[k]; h.rest[k] = 1; } else if (h.rest[k]) delete h.rest[k]; else h.m[k] = 1; }); buzz(10); return; }
    if (a === 'habEdit') { if (S.habEdit) saveHabNames(); S.habEdit = !S.habEdit; render(); return; }
    if (a === 'habDel') { var di = +el.getAttribute('data-h'); if (!confirm('刪除習慣「' + st.habits[di].n + '」和它的打卡紀錄？')) return; saveHabNames(); TL.update(function (s) { s.habits.splice(di, 1); }); return; }
    if (a === 'habAdd') { saveHabNames(); TL.update(function (s) { s.habits.push({ id: TL.uid(), n: '新習慣', m: {}, rest: {} }); }); return; }
    if (a === 'stampStyle') { TL.update(function (s) { s.cfg.stamp = k; }); return; }
    if (a === 'exportHab') { download('時光番茄鐘-習慣打卡-' + TL.dayKey() + '.json', { habits: st.habits, exported: new Date().toISOString() }); return; }
    // 音景
    if (a === 'trk') { if (SND) SND.ready(); var on = SND && SND.playing().indexOf(k) >= 0, cur = st.mix.tr[k] || 0, nv = on ? 0 : cur || 50; if (on) SND.set(k, 0); else if (SND) { SND.master(st.mix.master); SND.set(k, nv); } TL.update(function (s) { if (!on) s.mix.tr[k] = nv; else s.mix.tr[k] = 0; }); return; }
    if (a === 'playMix') { var tr = st.mix.tr, any = Object.keys(tr).some(function (x) { return tr[x] > 0; }); applyMix(any ? tr : PRESETS[0][1], any ? S.mixName : PRESETS[0][0]); render(); return; }
    if (a === 'mute') { if (SND) SND.stopAll(); setTimeout(render, 50); return; }
    if (a === 'preset') { var p = k[0] === 'b' ? PRESETS[+k.slice(1)] : null, u = k[0] === 'u' ? st.mix.presets[+k.slice(1)] : null; if (p) applyMix(p[1], p[0]); else if (u) applyMix(u.tr, u.n); render(); return; }
    if (a === 'panT') { S['pan_' + k] = !S['pan_' + k]; render(); return; }
    if (a === 'saveMix') { S.saveMix = true; render(); var mi = view.querySelector('[data-i="mixName"]'); if (mi) mi.focus(); return; }
    if (a === 'saveMixOk') { var mn = view.querySelector('[data-i="mixName"]'), name = mn && mn.value.trim(); if (!name) { toast('先取個名字'); return; } TL.update(function (s, ev) { s.mix.presets = (s.mix.presets || []).concat([{ n: name.slice(0, 16), tr: Object.assign({}, s.mix.tr) }]).slice(-12); if (!s.me.badges.mixer) { s.me.badges.mixer = Date.now(); ev.push({ k: 'badge', n: '調音師' }); } }); S.mixName = name; S.saveMix = false; return; }
    if (a === 'delMix') { var Ls = st.mix.presets || []; if (!Ls.length) return; var nm2 = prompt('要刪掉哪一個？輸入名字：\n' + Ls.map(function (x) { return x.n; }).join('、')); if (!nm2) return; TL.update(function (s) { s.mix.presets = s.mix.presets.filter(function (x) { return x.n !== nm2.trim(); }); }); return; }
    // 冒險
    if (a === 'job') { TL.update(function (s) { s.me.job = k; }); return; }
    if (a === 'boss') { if (!confirm('開始 ' + k + ' 天的 BOSS 挑戰？（這個月內完成就好，沒打完也不會怎樣）')) return; TL.act('boss', +k); toast(TL.bossOf()[0] + ' 出現了！'); return; }
    if (a === 'buy') {
      var kind = k[0], id = k.slice(2), item = TL.find(kind === 's' ? TL.SCENES : TL.PETS, id), me = st.me, lv = TL.level(me.exp).lv; if (!item) return;
      if (me.owned[id]) { TL.update(function (s) { if (kind === 's') s.me.scene = id; else s.me.pet = id; }); toast(kind === 's' ? '換成「' + item[1] + '」' : item[1] + '來陪你了'); return; }
      if (lv < item[3]) { toast('需要 Lv.' + item[3] + ' 才能解鎖'); return; }
      if (me.gem < item[2]) { toast('專注寶石還差 ' + (item[2] - me.gem) + ' 顆，再專注一下吧'); return; }
      if (!confirm('用 ' + item[2] + ' 顆專注寶石換「' + item[1] + '」？')) return;
      TL.update(function (s) { if (s.me.gem < item[2]) return; s.me.gem -= item[2]; s.me.owned[id] = 1; if (kind === 's') s.me.scene = id; else s.me.pet = id; }); toast('得到「' + item[1] + '」！'); return;
    }
    // 設定
    if (a === 'cfgStep') {
      var R = { free: [1, 120, 5], sb: [5, 15, 1], lb: [15, 30, 1], every: [2, 8, 1], goal: [10, 300, 10] }[k], dd = +el.getAttribute('data-d');
      TL.update(function (s) { var v = s.cfg[k] + dd * R[2]; if (k === 'free' && s.cfg[k] < 5 && dd > 0) v = 5; s.cfg[k] = TL.clamp(v, R[0], R[1]); if (s.t && !TL.running(s.t) && !s.t.acc) s.t = null; }); settingsSheet(); return;
    }
    if (a === 'cfgTog') {
      if (k === 'notify' && !st.cfg.notify) { Notification.requestPermission().then(function (p) { TL.update(function (s) { s.cfg.notify = p === 'granted'; }); if (p !== 'granted') toast('沒有拿到通知權限'); settingsSheet(); }); return; }
      TL.update(function (s) { s.cfg[k] = !s.cfg[k]; }); settingsSheet(); return;
    }
    if (a === 'export') { download('時光番茄鐘-' + TL.dayKey() + '.json', TL.load()); return; }
    if (a === 'reset') { if (!confirm('清除時光番茄鐘的所有資料（任務、紀錄、等級、寶石）？這個動作不能復原。建議先匯出一份。')) return; try { localStorage.removeItem(TL.KEY); } catch (e) { /* 略過 */ } st = TL.get(); closeSheet(); render(); toast('已經清除'); return; }
  }
  function saveHabNames() {
    var ins = view.querySelectorAll('[data-h][data-i^="hab"]'); if (!ins.length) return;
    var names = {}; ins.forEach(function (i) { names[i.getAttribute('data-h')] = i.value.trim().slice(0, 10); });
    TL.update(function (s) { s.habits.forEach(function (h, i) { if (names[i]) h.n = names[i]; }); });
  }

  root.addEventListener('click', function (e) { var el = e.target.closest('[data-a]'); if (!el || el.disabled || !root.contains(el)) return; act(el.getAttribute('data-a'), el); });
  root.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return; var i = e.target.getAttribute && e.target.getAttribute('data-i');
    if (i === 'newTask') act('addTask', e.target); else if (i === 'subNew') act('subAdd', e.target); else if (i === 'mixName') act('saveMixOk', e.target); else if (i === 'heroName') e.target.blur();
  });
  root.addEventListener('input', function (e) {
    var r = e.target.getAttribute('data-r'), k = e.target.getAttribute('data-k'); if (!r) return;
    if (e.target.type === 'range') paintRange(e.target);
    if (r === 'vol') { var o = view.querySelector('[data-o="' + k + '"]'); if (o) o.textContent = e.target.value + '%'; if (SND) { SND.ready(); SND.master(st.mix.master); SND.set(k, +e.target.value); } var row = e.target.closest('.tl-trk'); if (row) row.classList.toggle('on', +e.target.value > 0); }
    if (r === 'pan' && SND) SND.pan(k, +e.target.value / 100);
    if (r === 'master' && SND) SND.master(+e.target.value);
  });
  root.addEventListener('change', function (e) {
    var r = e.target.getAttribute('data-r'), k = e.target.getAttribute('data-k'), v = e.target.value;
    if (r === 'vol') { S.mixName = ''; TL.update(function (s) { s.mix.tr[k] = +v; }); }
    if (r === 'pan') TL.update(function (s) { s.mix.pan = s.mix.pan || {}; s.mix.pan[k] = +v / 100; });
    if (r === 'master') TL.update(function (s) { s.mix.master = +v; });
    if (r === 'name') TL.update(function (s) { s.me.name = String(v).trim().slice(0, 12) || '冒險者'; });
    if (r === 'import') {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var obj = null; try { obj = JSON.parse(fr.result); } catch (x) { obj = null; }
        if (!obj || obj.v !== 1 || !obj.me) { toast('看不懂這個檔案，要用時光番茄鐘匯出的 JSON'); return; }
        if (!confirm('用這個檔案取代目前的時光番茄鐘資料？')) return;
        TL.save(TL.norm(obj)); st = TL.get(); closeSheet(); render(); toast('匯入完成');
      };
      fr.readAsText(f);
    }
  });
  // 考試模式：長按才退出沉浸畫面
  var holdT = 0;
  root.addEventListener('pointerdown', function (e) { var h = e.target.closest('[data-hold="exit"]'); if (!h) return; h.classList.add('hold'); holdT = setTimeout(function () { S.immOn = false; paintImm(); toast('已退出沉浸畫面，計時還在跑'); }, 1200); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { root.addEventListener(n, function (e) { var h = e.target.closest && e.target.closest('[data-hold="exit"]'); if (h) h.classList.remove('hold'); clearTimeout(holdT); }, true); });

  render();
  loadChars().then(function () { if (comp() && S.tab === 'focus') render(); });
})();
