/* 時光研究所「挑戰」分頁：本月生物（故事、進度、六個里程碑、五個可選主題任務）、每日挑戰、每週挑戰、彈性休息日、十二個月的限定收藏
 * 進度和獎勵都由 ../yw-timelab.js 自動結算（monOpt／rest 兩個 act）：完成就自動領，不用手動按領取。
 * 每月活動沒有怪物、不戰鬥、錯過不扣分；好友一起和社群合力要雲端帳號，這個版本還沒接上，頁面上照實說。 */
(function () {
  'use strict';
  var App = window.TLApp; if (!App) return;
  var TL = App.TL, A = App.A, esc = App.esc, svg = App.svg, dew = App.dew, p2 = App.p2;
  var MODEK = 'warmth.timelab.monmode';
  var MODES = [['solo', '個人', 'user'], ['friend', '好友一起', 'heart'], ['world', '社群合力', 'star']];
  var GO = { f25: 'focus', f60: 'focus', f2: 'focus', am: 'focus', t2: 'tasks', h1: 'habit', n1: 'note', md: 'mood', snd: 'sound', lng: 'lang', w5: 'focus', w300: 'focus', wt10: 'tasks' };
  var DIC = { f25: 'clock', f60: 'clock', f2: 'focus', t2: 'tasks', h1: 'stamp', n1: 'write', md: 'mood', am: 'sun', snd: 'sound', lng: 'chat', w5: 'calendar', w300: 'clock', wt10: 'tasks' };
  function st() { return App.st; }
  function mi() { return new Date().getMonth(); }
  function word(i) { var M = TL.MONTHS[i]; return M[11] || '活動進度'; }
  function pct(v, g) { return Math.max(0, Math.min(100, Math.round(v / g * 100))); }

  // 每日挑戰的進度：[目前, 目標, 單位]
  function dprog(s, id, k) {
    var d = s.days[k] || { m: 0, n: 0, c: {} }, L = TL.dayLog(s, k);
    switch (id) {
      case 'f25': return [d.m || 0, 25, '分'];
      case 'f60': return [d.m || 0, 60, '分'];
      case 'f2': return [d.n || 0, 2, '次'];
      case 't2': return [s.tdone[k] || 0, 2, '個'];
      case 'h1': return [s.habits.filter(function (h) { return h.m && h.m[k]; }).length, 1, '個'];
      case 'n1': return [L.filter(function (x) { return x.note; }).length, 1, '則'];
      case 'md': return [s.mood[k] ? 1 : 0, 1, ''];
      case 'am': return [L.some(function (x) { return new Date(x.e).getHours() < 12; }) ? 1 : 0, 1, ''];
      case 'snd': return [L.filter(function (x) { return x.snd; }).reduce(function (a, x) { return a + (x.m || 0); }, 0), 15, '分'];
      case 'lng': return [((d.c || {}).lang) || 0, 15, '分'];
      default: return [0, 1, ''];
    }
  }
  function wunit(id) { return id === 'w5' ? '天' : id === 'w300' ? '分' : '個'; }

  // 里程碑的獎勵：[圖, 名稱]
  function mileArt(i, x) {
    var n = i + 1, M = TL.MONTHS[i];
    if (x[1] === 'stk') return [A.sticker('stk-' + n), '限定貼紙「' + M[9] + '」'];
    if (x[1] === 'dew') return ['<i class="tl-dew big"></i>', x[2] + ' 滴時光露珠'];
    if (x[1] === 'ttl') return [svg('crown'), '稱號「' + M[8] + '」'];
    if (x[1] === 'acc') return [A.acc('acc-' + n), '寵物飾品「' + M[10] + '」'];
    return [mainArt(i, true), '限定收藏「' + M[5] + '」'];
  }
  function mainArt(i, small) {
    var M = TL.MONTHS[i];
    if (M[6] === 'face') return A.face(M[7], small ? 0.7 : 0.55, small ? 'xs' : 'sm');
    if (M[6] === 'decor') return A.decor(M[7]);
    if (small) return svg('flag');
    var sc = A.scene(M[7], false, '', {});
    return '<div class="tl-scmini ' + sc.cls + '" style="' + sc.style + '">' + sc.html + '</div>';
  }

  // ---------- 本月生物 ----------
  function vMonth() {
    var s = st(), i = mi(), M = TL.MONTHS[i], ms = TL.monState(s), p = ms.p || 0, md = App.ls(MODEK, 'solo');
    var next = TL.MILE.filter(function (x) { return p < x[0]; })[0], left = new Date(new Date().getFullYear(), i + 1, 1) - Date.now(), days = Math.max(1, Math.ceil(left / 864e5));
    var nodes = TL.MILE.map(function (x, k) {
      var got = !!ms.got[k], a = mileArt(i, x), nx = next === x;
      return '<button type="button" class="tl-mnode' + (got ? ' got' : '') + (nx ? ' next' : '') + '" style="--x:' + (x[0] / TL.MON_MAX * 100) + '%" data-a="mileInfo" data-k="' + k + '" aria-label="' + x[0] + '：' + esc(a[1]) + (got ? '（已得到）' : '') + '"><i>' + (got ? svg('check') : a[0]) + '</i><small>' + x[0] + '</small></button>';
    }).join('');
    var done = !!s.monDone[TL.monKey()];
    return '<section class="tl-card tl-boss" style="--mc:' + M[2] + '">' +
      '<div class="tl-bossh"><div class="tl-bossart' + (done ? ' awake' : '') + '">' + A.boss(i, M[2]) + '</div><div class="tl-bossi"><small>' + (i + 1) + ' 月 · ' + esc(M[1]) + '</small><b>' + esc(M[0]) + '</b>' +
      '<span class="tl-bossd">' + (done ? '這個月的心願完成了，謝謝你的陪伴' : '還有 ' + days + ' 天 · 已完成 ' + (ms.n || 0) + ' 個挑戰') + '</span></div></div>' +
      '<p class="tl-story">' + esc(M[3]) + '</p>' +
      '<div class="tl-mbar"><div class="tl-mbarh"><span>' + esc(word(i)) + '</span><b>' + p + '<small> / ' + TL.MON_MAX + '</small></b></div><div class="tl-mtrack"><i style="width:' + pct(p, TL.MON_MAX) + '%"></i>' + nodes + '</div></div>' +
      '<p class="tl-sub tl-mhint">' + (done ? '主獎「' + esc(M[5]) + '」已經放進收藏。之後的專注一樣會記錄，但這個月的進度已經滿了。' : next ? '下一個獎勵：' + esc(mileArt(i, next)[1]) + '（還差 ' + (next[0] - p) + '）。專注 1 分鐘＝1 點，每日挑戰 +20、每週挑戰 +30、待辦 +10、主題任務 +30。' : '') + '</p>' +
      '<div class="tl-segs tl-mmode" role="radiogroup" aria-label="活動方式">' + MODES.map(function (m) { return '<button type="button" class="tl-mini" data-a="monMode" data-k="' + m[0] + '"' + App.sel(m[0], md) + '>' + svg(m[2]) + m[1] + '</button>'; }).join('') + '</div>' +
      (md !== 'solo' ? '<p class="tl-note">' + svg('info') + (md === 'friend' ? '和好友一起累積進度' : '和全站研究員合力完成') + '需要雲端帳號同步，這個版本還沒有接上。現在的進度只算你自己的，存在這台裝置上；接上之後會直接沿用。</p>' : '') +
      '</section>';
  }
  function vOpt() {
    var s = st(), i = mi(), M = TL.MONTHS[i], ms = TL.monState(s), og = ms.og || {};
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('sparkle') + '本月主題任務</b><small>可選，做幾個都可以</small></div><div class="tl-chk">' + M[4].map(function (t, k) {
      var on = !!ms.opt[k];
      return '<button type="button" class="tl-crow" data-a="monOpt" data-k="' + k + '"' + App.chk(on) + '><i class="tl-cbox">' + (on ? svg('check') : '') + '</i><span>' + esc(t) + '</span><small>' + (og[k] ? (on ? '已完成' : '已計入') : '+30') + '</small></button>';
    }).join('') + '</div><p class="tl-sub">做完自己打勾就好，沒人會檢查。取消打勾不會扣掉已經加上的進度。</p></section>';
  }

  // ---------- 每日／每週 ----------
  function vDaily() {
    var s = st(), k = TL.dayKey(), dq = s.dq[k] || {}, picks = TL.dailyPicks(k), n = picks.filter(function (x) { return dq[x[0]]; }).length;
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('sun') + '今日挑戰</b><small>' + n + ' / ' + picks.length + ' · 明天換一組</small></div><div class="tl-qlist">' + picks.map(function (x) {
      var pr = dprog(s, x[0], k), ok = !!dq[x[0]], w = ok ? 100 : pct(pr[0], pr[1]);
      return '<div class="tl-q' + (ok ? ' ok' : '') + '"><i class="tl-qic">' + svg(ok ? 'check' : DIC[x[0]] || 'star') + '</i><div class="tl-qb"><b>' + esc(x[1]) + '</b><div class="tl-bar sm"><i style="width:' + w + '%"></i></div><small>' +
        (ok ? '完成了，已經自動領取' : pr[2] ? Math.min(pr[0], pr[1]) + ' / ' + pr[1] + ' ' + pr[2] : '還沒完成') + ' · ' + dew('+' + x[2]) + ' · 進度 +20</small></div>' +
        (ok ? '' : '<button type="button" class="tl-mini" data-a="qGo" data-k="' + x[0] + '">去做</button>') + '</div>';
    }).join('') + '</div></section>';
  }
  function vWeekly() {
    var s = st(), wk = TL.weekKey(), wq = s.wq[wk] || {}, end = TL.addDays(wk, 6);
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('calendar') + '本週挑戰</b><small>' + wk.slice(5).replace('-', '/') + '～' + end.slice(5).replace('-', '/') + '</small></div><div class="tl-qlist">' + TL.WEEKLY.map(function (x) {
      var v = TL.weeklyVal(s, x[0], wk), g = TL.weeklyGoal(x[0]), ok = !!wq[x[0]];
      return '<div class="tl-q' + (ok ? ' ok' : '') + '"><i class="tl-qic">' + svg(ok ? 'check' : DIC[x[0]] || 'star') + '</i><div class="tl-qb"><b>' + esc(x[1]) + '</b><div class="tl-bar sm"><i style="width:' + (ok ? 100 : pct(v, g)) + '%"></i></div><small>' +
        Math.min(v, g) + ' / ' + g + ' ' + wunit(x[0]) + ' · ' + dew('+' + x[2]) + ' · 進度 +30</small></div>' + (ok ? '' : '<button type="button" class="tl-mini" data-a="qGo" data-k="' + x[0] + '">去做</button>') + '</div>';
    }).join('') + '</div></section>';
  }

  // ---------- 彈性休息日 ----------
  function vRest() {
    var s = st(), now = new Date(), y = now.getFullYear(), m = now.getMonth(), mk = y + '-' + p2(m + 1), n = new Date(y, m + 1, 0).getDate(), first = (new Date(y, m, 1).getDay() + 6) % 7, today = TL.dayKey();
    var used = Object.keys(s.rest).filter(function (x) { return x.indexOf(mk) === 0; }).length, cells = '', d;
    for (d = 0; d < first; d++) cells += '<i></i>';
    for (d = 1; d <= n; d++) {
      var k = mk + '-' + p2(d), f = s.days[k] && s.days[k].m > 0, r = !!s.rest[k];
      cells += '<button type="button" class="tl-rd' + (f ? ' f' : '') + (r ? ' r' : '') + (k === today ? ' td' : '') + (k > today ? ' fut' : '') + '" data-a="restDay" data-k="' + k + '" aria-label="' + (m + 1) + ' 月 ' + d + ' 日' + (f ? '，有專注' : r ? '，休息日' : '') + '"' + App.chk(r) + '><span>' + d + '</span>' + (f ? svg('leaf') : r ? svg('moon') : '') + '</button>';
    }
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('moon') + '彈性休息日</b><small>還可以排 ' + Math.max(0, 8 - used) + ' 天</small></div>' +
      '<div class="tl-rcal"><div class="tl-rwk">' + '一二三四五六日'.split('').map(function (w) { return '<i>' + w + '</i>'; }).join('') + '</div><div class="tl-rgridd">' + cells + '</div></div>' +
      '<p class="tl-sub">每個月最多 8 天。排了休息日的那天不專注，連續天數也不會斷（現在連續 ' + TL.streak(s) + ' 天）。有專注紀錄的日子不用排。</p></section>';
  }

  // ---------- 十二個月 ----------
  function vYear() {
    var s = st(), y = new Date().getFullYear(), cur = mi();
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('gift') + '十二個月的限定收藏</b><small>已完成 ' + Object.keys(s.monDone).length + ' 個月</small></div><div class="tl-yr">' + TL.MONTHS.map(function (M, i) {
      var k = y + '-' + p2(i + 1), done = !!s.monDone[k], ms = s.mon[k], p = ms ? ms.p : 0, state = done ? '完成' : i === cur ? p + '/' + TL.MON_MAX : i > cur ? '即將到來' : (TL.owns(s, M[7]) ? '收藏了' : '已結束');
      return '<button type="button" class="tl-ym' + (i === cur ? ' cur' : '') + (done || TL.owns(s, M[7]) ? ' done' : '') + (i > cur ? ' fut' : '') + '" style="--mc:' + M[2] + '" data-a="monInfo" data-k="' + i + '"><span class="tl-yma">' + A.boss(i, M[2]) + '</span><b>' + (i + 1) + ' 月</b><small>' + esc(M[0]) + '</small><em>' + state + '</em></button>';
    }).join('') + '</div><p class="tl-sub">每個月的生物和收藏只在那個月出現；錯過的月份明年會再來，已經得到的永遠留著。</p></section>';
  }
  function monSheet(i) {
    var s = st(), M = TL.MONTHS[i], y = new Date().getFullYear(), k = y + '-' + p2(i + 1), ms = s.mon[k] || { p: 0, got: {} }, cur = i === mi();
    return '<div class="tl-monsh" style="--mc:' + M[2] + '"><div class="tl-bossart">' + A.boss(i, M[2]) + '</div><b class="tl-st2">' + (i + 1) + ' 月 · ' + esc(M[0]) + '</b><p class="tl-sub">' + esc(M[1]) + '</p><p class="tl-story">' + esc(M[3]) + '</p>' +
      '<div class="tl-mainp">' + mainArt(i) + '<span><small>主獎（' + TL.MON_MAX + '）</small><b>' + esc(M[5]) + '</b>' + (TL.owns(s, M[7]) ? '<em>已收藏</em>' : '') + '</span></div>' +
      '<div class="tl-miles">' + TL.MILE.map(function (x, j) {
        var a = mileArt(i, x), got = cur || s.monDone[k] ? !!ms.got[j] : false, own = x[1] === 'stk' ? TL.owns(s, 'stk-' + (i + 1)) : x[1] === 'ttl' ? TL.owns(s, 'ttl-' + (i + 1)) : x[1] === 'acc' ? TL.owns(s, 'acc-' + (i + 1)) : x[1] === 'main' ? TL.owns(s, M[7]) : got;
        return '<div class="tl-mile' + (own ? ' got' : '') + '"><i>' + a[0] + '</i><span><b>' + esc(a[1]) + '</b><small>' + esc(word(i)) + ' ' + x[0] + '</small></span>' + (own ? svg('check') : '') + '</div>';
      }).join('') + '</div>' +
      '<p class="tl-sub">主題任務：' + M[4].map(esc).join('、') + '</p></div>';
  }
  function mileSheet(k) {
    var s = st(), i = mi(), x = TL.MILE[k], a = mileArt(i, x), ms = TL.monState(s), got = !!ms.got[k];
    return '<div class="tl-mileinfo"><i class="tl-milebig">' + (x[1] === 'main' ? mainArt(i) : a[0]) + '</i><b class="tl-st2">' + esc(a[1]) + '</b><p class="tl-sub">' + esc(word(i)) + '到 ' + x[0] + ' 就會自動得到' + (got ? '，已經放進收藏了。' : '，現在 ' + (ms.p || 0) + '，還差 ' + Math.max(0, x[0] - (ms.p || 0)) + '。') + '</p>' +
      (x[1] === 'ttl' && got ? '<button type="button" class="tl-btn" data-a="useTitle" data-k="ttl-' + (i + 1) + '">' + svg('crown') + (st().me.title === 'ttl-' + (i + 1) ? '已經戴上這個稱號' : '戴上這個稱號') + '</button>' : '') +
      (x[1] === 'acc' && got ? '<button type="button" class="tl-btn ghost" data-a="gotoPet">' + svg('paw') + '到寵物那裡戴上</button>' : '') + '</div>';
  }

  function vQuest() { return vMonth() + vDaily() + vWeekly() + vOpt() + vRest() + vYear(); }
  App.view('quest', vQuest);
  App.monWord = word;

  App.on({
    monMode: function (el, k) { App.lsSet(MODEK, k === 'solo' ? null : k); App.render(); },
    monOpt: function (el, k) { var r = TL.act('monOpt', +k); if (r.ev.some(function (e) { return e.k === 'chal'; })) App.sfx('stamp'); else App.sfx('tap'); App.buzz(10); },
    restDay: function (el, k) {
      var s = st();
      if (s.days[k] && s.days[k].m > 0 && !s.rest[k]) { App.toast('這天有專注紀錄了，不用排休息日'); return; }
      var r = TL.act('rest', k); if (r.ev.some(function (e) { return e.k === 'err'; })) return;
      App.toast(r.s.rest[k] ? k.slice(5).replace('-', '/') + ' 排成休息日，好好休息' : '取消休息日');
    },
    qGo: function (el, k) {
      var g = GO[k] || 'focus';
      if (g === 'note') { var L = st().log, last = L[L.length - 1]; if (last && App.noteSheet) App.noteSheet(last.id); else { App.toast('先專注一次，結束時就能寫記錄'); App.go('focus'); } return; }
      if (g === 'mood') { if (App.moodSheet) App.moodSheet(); else App.go('book'); return; }
      if (g === 'habit') { App.go('tasks'); setTimeout(function () { var h = document.querySelector('#tlview [data-sec="habit"]'); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); return; }
      if (g === 'lang') { TL.act('cat', 'lang'); App.go('focus'); App.toast('分類換成「語言」了，按開始就好'); return; }
      App.go(g);
    },
    monInfo: function (el, k) { var i = +k; App.openSheet(function () { return monSheet(i); }); },
    mileInfo: function (el, k) { var i = +k; App.openSheet(function () { return mileSheet(i); }); },
    useTitle: function (el, k) { TL.act('title', st().me.title === k ? '' : k); },
    gotoPet: function () { App.S.gsub = 'pet'; App.go('garden'); }
  });
  App.acts.monOpt.quiet = true;
})();
