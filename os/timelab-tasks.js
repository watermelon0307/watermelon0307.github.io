/* 時光研究所「任務」分頁：待辦（單次／每日／每週、優先、截止日、子任務、預計專注時間）、習慣打卡、今日時間表
 * 待辦的完成、露珠、挑戰都在 ../yw-timelab.js 的 act('task')；這裡只管清單的編輯和畫面。
 * 時間表存在 st.sched：{id, k: 日期（每天的話是空字串）, d: 每天, s: 開始 HH:MM, e: 結束 HH:MM, t: 要做的事, task: 綁的待辦, cat}。 */
(function () {
  'use strict';
  var App = window.TLApp; if (!App) return;
  var TL = App.TL, esc = App.esc, svg = App.svg;
  var U = { f: 'today', c: '', edit: null, habEdit: false, sch: null };
  var FILTERS = [['today', '今天'], ['rep', '循環'], ['all', '全部'], ['done', '已完成'], ['arch', '封存']];
  var MINS = [0, 5, 10, 15, 20, 25, 30, 45, 60, 90];
  var WD = ['一', '二', '三', '四', '五', '六', '日'];
  var STAMP = [['stamp', '印章'], ['star', '星星'], ['flower', '花朵'], ['heart', '愛心'], ['sakura', '櫻花'], ['check', '勾選']];
  function st() { return App.st; }
  function now() { return Date.now(); }
  function stampIc(k) {
    var d = { stamp: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><text x="12" y="16" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor" stroke="none">完</text>',
      star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor" stroke="none"/>',
      flower: '<g fill="currentColor" stroke="none"><circle cx="12" cy="7" r="3.6"/><circle cx="17" cy="11" r="3.6"/><circle cx="15" cy="17" r="3.6"/><circle cx="9" cy="17" r="3.6"/><circle cx="7" cy="11" r="3.6"/></g><circle cx="12" cy="12.5" r="2.6" fill="#FFE7A8" stroke="none"/>',
      heart: '<path d="M12 20C5 15 3.5 11.8 3.5 9a4.3 4.3 0 0 1 8.5-1.6A4.3 4.3 0 0 1 20.5 9c0 2.8-1.5 6-8.5 11z" fill="currentColor" stroke="none"/>',
      sakura: '<g fill="currentColor" stroke="none" opacity=".92"><path d="M12 12C8.6 10 7.8 5.6 10.4 4.2L12 5.6l1.6-1.4c2.6 1.4 1.8 5.8-1.6 7.8z"/><path d="M12 12c3.9-.6 7.2 2.3 6.2 5.1l-2.1-.1-.8 2c-2.9.3-4.6-3.9-3.3-7z"/><path d="M12 12c1.3 3.7-1 7.4-3.9 7l-.5-2.1-2.1-.4c-.8-2.9 3-5.4 6.5-4.5z"/><path d="M12 12c-3 2.4-7.4 1.4-7.8-1.5l1.8-1.1-.4-2.1c2.4-1.7 5.8 1.2 6.4 4.7z"/><path d="M12 12c-1.8-3.5.2-7.5 3.1-7.4l.7 2 2.2.2c1 2.8-2.6 5.6-6 5.2z" opacity=".85"/></g><circle cx="12" cy="12" r="1.6" fill="#FFF3C4" stroke="none"/>',
      check: '<path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' }[k] || '';
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  }
  App.stampIc = stampIc;

  // ---------- 快速新增：「背單字 15分 每天 #語言 !」 ----------
  function parse(raw) {
    var s = ' ' + String(raw || '') + ' ', o = { min: 0, rep: 'once', pri: 1, cat: '', due: '' }, m;
    m = s.match(/(\d{1,3})\s*(分鐘|分|min|m)(?=[\s，,]|$)/i); if (m) { o.min = TL.clamp(+m[1], 1, 240); s = s.replace(m[0], ' '); }
    if (/每天|每日|daily/i.test(s)) { o.rep = 'daily'; s = s.replace(/每天|每日|daily/ig, ' '); } else if (/每週|每周|weekly/i.test(s)) { o.rep = 'weekly'; s = s.replace(/每週|每周|weekly/ig, ' '); }
    if (/[!！]|重要/.test(s)) { o.pri = 2; s = s.replace(/[!！]+|重要/g, ' '); }
    m = s.match(/[#＃](\S+)/);
    if (m) { var c = TL.CATS.filter(function (x) { return x[1] === m[1] || x[0] === m[1].toLowerCase(); })[0]; if (c) { o.cat = c[0]; s = s.replace(m[0], ' '); } }
    var td = TL.dayKey();
    if (/明天/.test(s)) { o.due = TL.addDays(td, 1); s = s.replace('明天', ' '); } else if (/後天/.test(s)) { o.due = TL.addDays(td, 2); s = s.replace('後天', ' '); } else if (/今天/.test(s)) { o.due = td; s = s.replace('今天', ' '); }
    m = s.match(/(\d{1,2})[\/月](\d{1,2})日?(前|截止)?/);
    if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) {
      var y = new Date().getFullYear(), k = y + '-' + App.p2(+m[1]) + '-' + App.p2(+m[2]); if (k < td) k = (y + 1) + k.slice(4);
      o.due = k; s = s.replace(m[0], ' ');
    }
    o.t = s.replace(/\s+/g, ' ').trim().slice(0, 40);
    return o;
  }
  function addTask(raw) {
    var o = parse(raw); if (!o.t) { App.toast('先寫要做什麼'); return false; }
    var c = o.cat || (U.c || st().cfg.cat);
    TL.update(function (s) { s.tasks.unshift({ id: TL.uid(), t: o.t, cat: c, min: o.min, rep: o.rep, pri: o.pri, sub: [], done: {}, doneAt: 0, at: now(), arch: false, due: o.due }); });
    App.sfx('stamp');
    var bits = [App.cat(c)[1]]; if (o.min) bits.push(o.min + ' 分鐘'); if (o.rep !== 'once') bits.push(o.rep === 'daily' ? '每日' : '每週'); if (o.due) bits.push(dueTxt(o.due, false)); if (o.pri === 2) bits.push('重要');
    App.toast('加入「' + o.t + '」（' + bits.join('、') + '）');
    return true;
  }

  // ---------- 待辦 ----------
  function dueTxt(k, done) {
    if (!k) return ''; var td = TL.dayKey();
    if (!done && k < td) return '已過期 ' + k.slice(5).replace('-', '/');
    if (k === td) return '今天截止'; if (k === TL.addDays(td, 1)) return '明天截止';
    return k.slice(5).replace('-', '/') + ' 截止';
  }
  function focusOf(x) { var m = 0, n = 0; st().log.forEach(function (e) { if (e.task === x.t) { m += e.m; n++; } }); return { m: Math.round(m), n: n }; }
  function list() {
    var s = st(), at = now(), L;
    if (U.f === 'today') L = TL.todayTasks(s, at);
    else if (U.f === 'rep') L = s.tasks.filter(function (x) { return !x.arch && x.rep !== 'once'; });
    else if (U.f === 'done') L = s.tasks.filter(function (x) { return !x.arch && x.rep === 'once' && x.doneAt; });
    else if (U.f === 'arch') L = s.tasks.filter(function (x) { return x.arch; });
    else L = s.tasks.filter(function (x) { return !x.arch; });
    if (U.c) L = L.filter(function (x) { return x.cat === U.c; });
    var big = '9999-99-99';
    return L.slice().sort(function (a, b) {
      if (U.f === 'done') return (b.doneAt || 0) - (a.doneAt || 0);
      var da = TL.taskDone(a, at) ? 1 : 0, db = TL.taskDone(b, at) ? 1 : 0;
      return da - db || (b.pri || 0) - (a.pri || 0) || (a.due || big).localeCompare(b.due || big) || (b.at || 0) - (a.at || 0);
    });
  }
  function taskRow(x) {
    var at = now(), dn = TL.taskDone(x, at), c = App.cat(x.cat), rep = x.rep === 'daily' ? '每日' : x.rep === 'weekly' ? '每週' : '', bound = st().t && st().t.task === x.id;
    var subs = x.sub || [], sd = subs.filter(function (y) { return y.d; }).length, due = dueTxt(x.due, dn), over = !dn && x.due && x.due < TL.dayKey(), f = focusOf(x);
    var meta = [c[1]]; if (x.min) meta.push(x.min + ' 分'); if (subs.length) meta.push(sd + '/' + subs.length); if (f.m) meta.push('已專注 ' + App.hm(f.m));
    return '<div class="tl-task' + (dn ? ' done' : '') + (x.pri === 2 ? ' pri' : '') + (bound ? ' bound' : '') + '">' +
      '<button type="button" class="tl-ck" role="checkbox" aria-checked="' + dn + '" data-a="task" data-k="' + x.id + '" aria-label="完成「' + esc(x.t) + '」">' + svg('check') + '</button>' +
      '<button type="button" class="tl-tb" data-a="editTask" data-k="' + x.id + '"><b>' + (x.pri === 2 ? '<em class="pri">!</em>' : '') + esc(x.t) + '</b><small><i style="background:' + c[2] + '"></i>' + esc(meta.join(' · ')) +
      (rep ? ' <span class="tl-tag">' + rep + '</span>' : '') + (due ? ' <span class="tl-tag' + (over ? ' over' : '') + '">' + esc(due) + '</span>' : '') + '</small></button>' +
      (dn || x.arch ? '<span></span>' : '<button type="button" class="tl-play" data-a="playTask" data-k="' + x.id + '" aria-label="開始專注做「' + esc(x.t) + '」">' + svg(bound ? 'focus' : 'play') + '</button>') +
      (subs.length && !dn && !x.arch ? '<div class="tl-subl">' + subs.slice(0, 4).map(function (y, i) { return '<button type="button" class="tl-sub-i' + (y.d ? ' d' : '') + '" role="checkbox" aria-checked="' + !!y.d + '" data-a="subQuick" data-k="' + x.id + ':' + i + '">' + svg(y.d ? 'check' : 'dot') + '<span>' + esc(y.t) + '</span></button>'; }).join('') + (subs.length > 4 ? '<small>還有 ' + (subs.length - 4) + ' 個</small>' : '') + '</div>' : '') + '</div>';
  }
  function tasksCard() {
    var s = st(), at = now(), today = TL.todayTasks(s, at), done = today.filter(function (x) { return TL.taskDone(x, at); }).length, L = list();
    var pct = today.length ? done / today.length : 0, td = s.tdone[TL.dayKey()] || 0;
    var cats = TL.CATS.filter(function (c) { return s.tasks.some(function (x) { return !x.arch && x.cat === c[0]; }); });
    return '<section class="tl-card tl-tasks"><div class="tl-tsum"><span class="tl-tring" style="--p:' + Math.round(pct * 100) + '"><b>' + done + '</b><small>/' + today.length + '</small></span>' +
      '<div><b>今天的待辦</b><small>完成一個 +10 EXP、' + App.dew(TL.DEWS.task) + '（今天完成 ' + td + ' 個）</small></div></div>' +
      '<div class="tl-add"><input class="tl-in" data-i="newTask" placeholder="新增待辦…" maxlength="60" enterkeyhint="done" aria-label="新增待辦"><button type="button" class="tl-btn" data-a="addTask" aria-label="新增">' + svg('plus') + '</button></div>' +
      '<p class="tl-hint">可以這樣寫：背單字 15分 每天 #語言 !　（! 是重要，也可以寫「明天」「12/20」當截止日）</p>' +
      '<div class="tl-chips tl-tfil">' + FILTERS.map(function (f) { return '<button type="button" class="tl-mini" data-a="tFil" data-k="' + f[0] + '"' + App.sel(U.f, f[0]) + '>' + f[1] + '</button>'; }).join('') + '</div>' +
      (cats.length > 1 ? '<div class="tl-chips tl-tcat"><button type="button" class="tl-mini" data-a="tCat" data-k=""' + App.sel(U.c, '') + '>全部分類</button>' + cats.map(function (c) { return '<button type="button" class="tl-mini" data-a="tCat" data-k="' + c[0] + '"' + App.sel(U.c, c[0]) + '><i class="tl-cdot" style="background:' + c[2] + '"></i>' + c[1] + '</button>'; }).join('') + '</div>' : '') +
      '<div class="tl-tlist">' + (L.length ? L.map(taskRow).join('') : '<p class="tl-sub tl-empty">' + ({ today: '今天沒有待辦。加一個，按右邊的播放鍵就能直接開始專注。', rep: '還沒有每日、每週的循環待辦。', done: '還沒有完成的單次待辦。', arch: '封存區是空的。', all: '還沒有待辦。' }[U.f]) + '</p>') + '</div>' +
      (U.f === 'done' && L.length ? '<button type="button" class="tl-mini" data-a="archDone" style="margin-top:8px">' + svg('tidy') + '把已完成的收進封存</button>' : '') + '</section>';
  }

  // ---------- 習慣 ----------
  function habTarget(h, wk) { if (h.cyc === 'week') return h.n7 || 3; if (h.cyc === 'days') return (h.days || []).length || 0; var n = 0; for (var i = 0; i < 7; i++) if (!h.rest[TL.addDays(wk, i)]) n++; return n; }
  function habCycTxt(h) { if (h.cyc === 'week') return '每週 ' + (h.n7 || 3) + ' 次'; if (h.cyc === 'days') return (h.days || []).length ? '每週' + h.days.slice().sort().map(function (d) { return WD[d - 1]; }).join('') : '還沒選星期'; return '每天'; }
  function habStreak(h) { var n = 0, k = TL.dayKey(), g = 0; if (!h.m[k]) k = TL.addDays(k, -1); while (g++ < 1000) { if (h.m[k]) n++; else if (!(h.rest[k] || !TL.habitDue(h, k))) break; k = TL.addDays(k, -1); } return n; }
  function habitsCard() {
    var s = st(), wk = TL.weekKey(), td = TL.dayKey(), days = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return TL.addDays(wk, i); }), tot = 0, goal = 0;
    var head = '<span></span>' + WD.map(function (n, i) { return '<span class="' + (days[i] === td ? 'td' : '') + '">' + n + '<small>' + +days[i].slice(8) + '</small></span>'; }).join('');
    var rows = s.habits.map(function (h, hi) {
      var c = TL.habitWeek(h, wk), g = habTarget(h, wk), sk = habStreak(h); tot += Math.min(c, g || c); goal += g;
      return '<span class="tl-hn"><b>' + esc(h.n) + '</b><small>' + habCycTxt(h) + ' · ' + c + '/' + g + (sk > 1 ? ' · 連續 ' + sk + ' 天' : '') + '</small></span>' + days.map(function (k) {
        var on = !!h.m[k], rest = !!h.rest[k], due = TL.habitDue(h, k);
        return '<button type="button" class="tl-st' + (on ? ' on' : rest ? ' rest' : '') + (due ? '' : ' off') + (k === td ? ' td' : '') + '" data-a="stamp" data-h="' + hi + '" data-k="' + k + '"' + (k > td ? ' disabled' : '') + ' aria-label="' + esc(h.n) + ' ' + k + (on ? ' 已打卡' : rest ? ' 休息' : '') + '">' + (on ? stampIc(s.cfg.stamp) : rest ? '休' : '') + '</button>';
      }).join('');
    }).join('');
    var edit = U.habEdit ? '<div class="tl-hedit">' + s.habits.map(function (h, i) {
      return '<div class="tl-he"><div class="tl-row"><input class="tl-in" data-i="hab' + i + '" data-r="habName" data-k="' + i + '" value="' + esc(h.n) + '" maxlength="12" aria-label="習慣名稱"><button type="button" class="rd sm" data-a="habDel" data-k="' + i + '" aria-label="刪除「' + esc(h.n) + '」">' + svg('trash') + '</button></div>' +
        App.seg('habCyc', String(i), [['daily', '每天'], ['week', '每週幾次'], ['days', '指定星期']], h.cyc) +
        (h.cyc === 'week' ? '<div class="tl-set"><span><b>一週幾次</b></span>' + App.stepper('habN7', String(i), (h.n7 || 3) + ' 次') + '</div>' : '') +
        (h.cyc === 'days' ? '<div class="tl-chips">' + WD.map(function (n, d) { return '<button type="button" class="tl-mini" data-a="habDay" data-k="' + i + ':' + (d + 1) + '"' + App.sel((h.days || []).indexOf(d + 1) >= 0, true) + '>' + n + '</button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('') + (s.habits.length < 12 ? '<button type="button" class="tl-mini" data-a="habAdd">' + svg('plus') + '新增習慣</button>' : '') + '</div>' : '';
    return '<section class="tl-card tl-habits" data-sec="habit"><div class="tl-h"><b>習慣打卡</b><small>本週 ' + tot + '/' + goal + '</small><button type="button" class="tl-link" data-a="habEdit">' + (U.habEdit ? '完成' : '編輯') + '</button></div>' +
      '<p class="tl-sub">點一下打卡，再點一下標成休息，第三下清掉。沒打卡不會扣分。</p>' +
      (s.habits.length ? '<div class="tl-hab">' + head + rows + '</div>' : '<p class="tl-sub tl-empty">還沒有習慣，按「編輯」新增一個。</p>') + edit +
      '<div class="tl-row tl-stamps"><span class="tl-sub">打卡圖案</span>' + STAMP.map(function (x) { return '<button type="button" class="tl-stp" data-a="stampStyle" data-k="' + x[0] + '"' + App.sel(s.cfg.stamp, x[0]) + ' aria-label="' + x[1] + '">' + stampIc(x[0]) + '</button>'; }).join('') + '</div></section>';
  }

  // ---------- 今日時間表 ----------
  function hmNow() { var d = new Date(); return App.p2(d.getHours()) + ':' + App.p2(d.getMinutes()); }
  function minsOf(a, b) { var x = a.split(':'), y = b.split(':'); return (+y[0] * 60 + +y[1]) - (+x[0] * 60 + +x[1]); }
  function todaySched() { var td = TL.dayKey(); return st().sched.filter(function (x) { return x.d || x.k === td; }).sort(function (a, b) { return a.s.localeCompare(b.s); }); }
  function schedCard() {
    var L = todaySched(), n = hmNow();
    return '<section class="tl-card tl-sched"><div class="tl-h"><b>今日時間表</b><small>把今天切成幾個時段</small><button type="button" class="tl-link" data-a="schAdd">' + svg('plus') + '新增</button></div>' +
      (L.length ? '<div class="tl-tline">' + L.map(function (x) {
        var tk = App.taskOf(x.task), c = App.cat(tk ? tk.cat : x.cat || st().cfg.cat), len = Math.max(0, minsOf(x.s, x.e)), on = n >= x.s && n < x.e, past = n >= x.e;
        return '<div class="tl-blk' + (on ? ' now' : past ? ' past' : '') + '" style="--c:' + c[2] + '"><button type="button" class="tl-blk-m" data-a="schEdit" data-k="' + x.id + '"><span class="tm">' + x.s + '<i></i>' + x.e + '</span><span class="bd"><b>' + esc(tk ? tk.t : x.t || '專注時段') + '</b><small>' + c[1] + ' · ' + len + ' 分' + (x.d ? ' · 每天' : '') + (on ? ' · 進行中' : '') + '</small></span></button>' +
          (past ? '' : '<button type="button" class="tl-play" data-a="schPlay" data-k="' + x.id + '" aria-label="開始這個時段">' + svg('play') + '</button>') + '</div>';
      }).join('') + '</div>' : '<p class="tl-sub tl-empty">還沒有排時段。例如 09:00–10:30 讀書、14:00–15:00 背單字，時間到按播放就開始。</p>') + '</section>';
  }
  function schSheet() {
    var x = U.sch; if (!x) return '';
    var at = now(), L = TL.todayTasks(st(), at).filter(function (y) { return !TL.taskDone(y, at); });
    return '<b class="tl-st2">' + (x.id ? '編輯時段' : '新增時段') + '</b>' +
      '<div class="tl-row tl-times"><label class="tl-f"><span>開始</span><input class="tl-in" type="time" data-i="schS" value="' + esc(x.s) + '"></label><label class="tl-f"><span>結束</span><input class="tl-in" type="time" data-i="schE" value="' + esc(x.e) + '"></label></div>' +
      '<label class="tl-f"><span>要做什麼</span><input class="tl-in" data-i="schT" maxlength="30" value="' + esc(x.t || '') + '" placeholder="例如：讀第三章"></label>' +
      (L.length ? '<div class="tl-f"><span>或綁一個待辦</span><div class="tl-chips wrap"><button type="button" class="tl-mini" data-a="schTask" data-k=""' + App.sel(x.task || '', '') + '>不綁</button>' + L.map(function (y) { return '<button type="button" class="tl-mini" data-a="schTask" data-k="' + y.id + '"' + App.sel(x.task, y.id) + '>' + esc(y.t) + '</button>'; }).join('') + '</div></div>' : '') +
      '<div class="tl-f"><span>分類</span><div class="tl-chips wrap">' + TL.CATS.map(function (c) { return '<button type="button" class="tl-mini" data-a="schCat" data-k="' + c[0] + '"' + App.sel(x.cat || st().cfg.cat, c[0]) + '><i class="tl-cdot" style="background:' + c[2] + '"></i>' + c[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-set"><span><b>每天都有這個時段</b></span>' + App.tog('schDaily', 'd', !!x.d, '每天') + '</div>' +
      '<div class="tl-row" style="margin-top:14px">' + (x.id ? '<button type="button" class="tl-btn ghost" data-a="schDel">' + svg('trash') + '刪除</button>' : '') + '<button type="button" class="tl-btn" data-a="schSave" style="flex:1">' + svg('check') + '儲存</button></div>';
  }
  function readSch() { var q = function (i) { var e = document.querySelector('#tlsheet [data-i="' + i + '"]'); return e ? e.value : ''; }; var x = U.sch; if (!x) return; x.s = q('schS') || x.s; x.e = q('schE') || x.e; x.t = q('schT').trim().slice(0, 30); }

  // ---------- 編輯待辦 ----------
  function taskSheet() {
    var x = U.edit; if (!x) return '<p class="tl-sub">找不到這個待辦。</p>';
    var f = focusOf(x), orig = App.taskOf(x.id);
    return '<b class="tl-st2">編輯待辦</b>' + (f.n ? '<p class="tl-sub">已經為它專注 ' + f.n + ' 次、共 ' + App.hm(f.m) + '</p>' : '') +
      '<label class="tl-f"><span>名稱</span><input class="tl-in" data-i="tname" value="' + esc(x.t) + '" maxlength="40"></label>' +
      '<div class="tl-f"><span>分類</span><div class="tl-chips wrap">' + TL.CATS.map(function (c) { return '<button type="button" class="tl-mini" data-a="te" data-g="cat" data-k="' + c[0] + '"' + App.sel(x.cat, c[0]) + '><i class="tl-cdot" style="background:' + c[2] + '"></i>' + c[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>預計專注</span><div class="tl-chips wrap">' + MINS.map(function (m) { return '<button type="button" class="tl-mini" data-a="te" data-g="min" data-k="' + m + '"' + App.sel(x.min || 0, m) + '>' + (m ? m + ' 分' : '不計時') + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>重複</span>' + App.seg('te2', 'rep', [['once', '單次'], ['daily', '每日'], ['weekly', '每週']], x.rep) + '</div>' +
      '<div class="tl-f"><span>優先</span>' + App.seg('te2', 'pri', [['0', '低'], ['1', '普通'], ['2', '重要']], String(x.pri || 0)) + '</div>' +
      '<div class="tl-f"><span>截止日</span><div class="tl-row"><input class="tl-in" type="date" data-i="tdue" data-r="tdue" value="' + esc(x.due || '') + '" aria-label="截止日">' + (x.due ? '<button type="button" class="tl-mini" data-a="te" data-g="due" data-k="">清掉</button>' : '') + '</div></div>' +
      '<div class="tl-f"><span>子任務</span>' + (x.sub || []).map(function (y, i) {
        return '<div class="tl-subr"><button type="button" class="tl-ck" role="checkbox" aria-checked="' + !!y.d + '" data-a="subT" data-k="' + i + '">' + svg('check') + '</button><span>' + esc(y.t) + '</span>' +
          '<button type="button" class="rd sm" data-a="subUp" data-k="' + i + '" aria-label="往上"' + (i ? '' : ' disabled') + '>' + svg('up') + '</button><button type="button" class="rd sm" data-a="subDel" data-k="' + i + '" aria-label="刪掉子任務">' + svg('x') + '</button></div>';
      }).join('') + '<div class="tl-add"><input class="tl-in" data-i="subNew" placeholder="新增子任務" maxlength="30" enterkeyhint="done"><button type="button" class="tl-btn ghost" data-a="subAdd" aria-label="新增子任務">' + svg('plus') + '</button></div></div>' +
      '<div class="tl-row wrap" style="margin-top:16px"><button type="button" class="tl-btn ghost" data-a="taskDel">' + svg('trash') + '刪除</button><button type="button" class="tl-btn ghost" data-a="taskArch">' + svg('tidy') + (orig && orig.arch ? '拿出封存' : '封存') + '</button>' +
      '<button type="button" class="tl-btn" data-a="taskSave" style="flex:1">' + svg('check') + '儲存</button></div>' +
      (orig && !orig.arch && !TL.taskDone(orig, now()) ? '<button type="button" class="tl-btn ghost wide" data-a="taskFocus" style="margin-top:8px">' + svg('play') + '存好就開始專注</button>' : '');
  }
  function readName() { var nm = document.querySelector('#tlsheet [data-i="tname"]'); if (nm && nm.value.trim() && U.edit) U.edit.t = nm.value.trim().slice(0, 40); }
  function saveEdit() {
    readName(); var e = U.edit; if (!e) return;
    TL.update(function (s) { s.tasks.forEach(function (x) { if (x.id === e.id) Object.assign(x, { t: e.t, cat: e.cat, min: e.min, rep: e.rep, pri: e.pri, sub: e.sub, due: e.due || '' }); }); });
  }

  function vTasks() { return tasksCard() + schedCard() + habitsCard(); }
  App.view('tasks', vTasks);

  App.on({
    addTask: function () { var el = document.querySelector('#tlview [data-i="newTask"]'); if (el && addTask(el.value)) { el.value = ''; setTimeout(function () { var n = document.querySelector('#tlview [data-i="newTask"]'); if (n) n.focus(); }, 40); } },
    tFil: function (el, k) { U.f = k; App.render(); },
    tCat: function (el, k) { U.c = k; App.render(); },
    editTask: function (el, id) { var x = App.taskOf(id); if (!x) return; U.edit = JSON.parse(JSON.stringify(x)); App.openSheet(taskSheet); },
    te: function (el, k) { var g = el.getAttribute('data-g'); readName(); U.edit[g] = g === 'min' ? +k : k; App.paintSheet(); },
    te2: function (el, k, v) { readName(); U.edit[k] = k === 'pri' ? +v : v; App.paintSheet(); },
    subT: function (el, k) { readName(); U.edit.sub[+k].d = !U.edit.sub[+k].d; App.paintSheet(); },
    subDel: function (el, k) { readName(); U.edit.sub.splice(+k, 1); App.paintSheet(); },
    subUp: function (el, k) { readName(); var i = +k, L = U.edit.sub; if (i > 0) { var t = L[i - 1]; L[i - 1] = L[i]; L[i] = t; } App.paintSheet(); },
    subAdd: function () {
      readName(); var si = document.querySelector('#tlsheet [data-i="subNew"]'), v = si && si.value.trim(); if (!v) return;
      U.edit.sub = (U.edit.sub || []).concat([{ t: v.slice(0, 30), d: false }]).slice(0, 20); si.value = ''; App.paintSheet();
      setTimeout(function () { var n = document.querySelector('#tlsheet [data-i="subNew"]'); if (n) n.focus(); }, 30);
    },
    subQuick: function (el, k) { var p = String(k).split(':'), i = +p[1]; TL.update(function (s) { s.tasks.forEach(function (x) { if (x.id === p[0] && x.sub[i]) x.sub[i].d = !x.sub[i].d; }); }); App.sfx('tap'); },
    taskSave: function () { saveEdit(); U.edit = null; App.closeSheet(); App.toast('存好了'); },
    taskFocus: function () { var id = U.edit && U.edit.id; saveEdit(); U.edit = null; App.closeSheet(); if (id) App.act('playTask', { getAttribute: function (n) { return n === 'data-k' ? id : null; } }); },
    taskDel: function () {
      var de = U.edit; if (!de || !confirm('刪除「' + de.t + '」？專注紀錄會留著。')) return;
      TL.update(function (s) { s.tasks = s.tasks.filter(function (x) { return x.id !== de.id; }); if (s.t && s.t.task === de.id) s.t.task = ''; s.sched.forEach(function (y) { if (y.task === de.id) y.task = ''; }); });
      U.edit = null; App.closeSheet();
    },
    taskArch: function () { var e = U.edit; if (!e) return; saveEdit(); TL.update(function (s) { s.tasks.forEach(function (x) { if (x.id === e.id) x.arch = !x.arch; }); if (s.t && s.t.task === e.id) s.t.task = ''; }); U.edit = null; App.closeSheet(); },
    archDone: function () { TL.update(function (s) { s.tasks.forEach(function (x) { if (x.rep === 'once' && x.doneAt) x.arch = true; }); }); App.toast('收進封存了'); },
    // 習慣
    stamp: function (el, k) {
      var hi = +el.getAttribute('data-h');
      TL.update(function (s) { var h = s.habits[hi]; if (!h) return; if (h.m[k]) { delete h.m[k]; h.rest[k] = 1; } else if (h.rest[k]) delete h.rest[k]; else h.m[k] = 1; });
      var h2 = st().habits[hi]; if (h2 && h2.m[k]) { App.sfx('stamp'); App.buzz(10); }
    },
    habEdit: function () { U.habEdit = !U.habEdit; App.render(); },
    habAdd: function () { TL.update(function (s) { s.habits.push({ id: TL.uid(), n: '新習慣', m: {}, rest: {}, cyc: 'daily', n7: 3, days: [] }); }); },
    habDel: function (el, k) { var h = st().habits[+k]; if (!h || !confirm('刪除習慣「' + h.n + '」和它的打卡紀錄？')) return; TL.update(function (s) { s.habits.splice(+k, 1); }); },
    habCyc: function (el, k, v) { TL.update(function (s) { var h = s.habits[+k]; if (h) { h.cyc = v; if (v === 'days' && !h.days.length) h.days = [1, 3, 5]; } }); },
    habN7: function (el, k, v, d) { TL.update(function (s) { var h = s.habits[+k]; if (h) h.n7 = TL.clamp((h.n7 || 3) + d, 1, 7); }); },
    habDay: function (el, k) { var p = String(k).split(':'), d = +p[1]; TL.update(function (s) { var h = s.habits[+p[0]]; if (!h) return; var i = h.days.indexOf(d); if (i >= 0) h.days.splice(i, 1); else h.days.push(d); }); },
    stampStyle: function (el, k) { TL.update(function (s) { s.cfg.stamp = k; }); },
    // 時間表
    schAdd: function () {
      var L = todaySched(), last = L.length ? L[L.length - 1].e : null, d = new Date(), s0 = last && last > hmNow() ? last : App.p2(Math.min(23, d.getHours() + (d.getMinutes() > 30 ? 1 : 0))) + ':' + (d.getMinutes() > 30 || d.getMinutes() === 0 ? '00' : '30');
      var h = +s0.slice(0, 2), e0 = h >= 23 ? '23:59' : App.p2(h + 1) + s0.slice(2);
      U.sch = { id: '', s: s0, e: e0, t: '', task: '', cat: st().cfg.cat, d: 0 }; App.openSheet(schSheet);
    },
    schEdit: function (el, id) { var x = st().sched.filter(function (y) { return y.id === id; })[0]; if (!x) return; U.sch = JSON.parse(JSON.stringify(x)); App.openSheet(schSheet); },
    schTask: function (el, k) { readSch(); U.sch.task = k; var tk = App.taskOf(k); if (tk) U.sch.cat = tk.cat; App.paintSheet(); },
    schCat: function (el, k) { readSch(); U.sch.cat = k; App.paintSheet(); },
    schDaily: function () { readSch(); U.sch.d = U.sch.d ? 0 : 1; App.paintSheet(); },
    schSave: function () {
      readSch(); var x = U.sch; if (!x) return;
      if (!/^\d\d:\d\d$/.test(x.s) || !/^\d\d:\d\d$/.test(x.e) || x.e <= x.s) { App.toast('結束時間要比開始晚'); return; }
      var rec = { id: x.id || TL.uid(), k: x.d ? '' : TL.dayKey(), d: x.d ? 1 : 0, s: x.s, e: x.e, t: x.t, task: x.task || '', cat: x.cat || '' };
      TL.update(function (s) { var i = s.sched.map(function (y) { return y.id; }).indexOf(rec.id); if (i >= 0) s.sched[i] = rec; else s.sched.push(rec); var td = TL.dayKey(); s.sched = s.sched.filter(function (y) { return y.d || y.k >= TL.addDays(td, -30); }).slice(-200); });
      U.sch = null; App.closeSheet();
    },
    schDel: function () { var x = U.sch; if (!x || !x.id) return; TL.update(function (s) { s.sched = s.sched.filter(function (y) { return y.id !== x.id; }); }); U.sch = null; App.closeSheet(); },
    schPlay: function (el, id) {
      var x = st().sched.filter(function (y) { return y.id === id; })[0]; if (!x) return;
      var n = hmNow(), from = n > x.s ? n : x.s, len = TL.clamp(minsOf(from, x.e), 1, 180), tk = App.taskOf(x.task);
      if (st().t && TL.running(st().t) && st().t.ph === 'focus') { App.toast('先結束目前這一段'); return; }
      if (st().t && !App.isIdle(st().t)) TL.act('stop');
      App.startFocus({ mode: 'custom', min: len, task: tk ? tk.id : '', cat: x.cat || undefined, label: tk ? undefined : (x.t || '') });
      App.go('focus'); App.toast('開始「' + (tk ? tk.t : x.t || '專注時段') + '」，' + len + ' 分鐘');
    }
  });
  ['stamp', 'addTask', 'subQuick'].forEach(function (k) { App.acts[k].quiet = true; });
  App.change({
    habName: function (el) { var i = +el.getAttribute('data-k'), v = el.value.trim().slice(0, 12); if (!v) return; TL.update(function (s) { if (s.habits[i]) s.habits[i].n = v; }); },
    tdue: function (el) { if (U.edit) { readName(); U.edit.due = el.value || ''; App.paintSheet(); } }
  });
  App.enter({ newTask: function () { App.act('addTask'); }, subNew: function () { App.act('subAdd'); }, tname: function (el) { el.blur(); }, schT: function (el) { el.blur(); } });
})();
