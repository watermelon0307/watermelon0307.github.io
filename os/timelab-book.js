/* 時光研究所「手帳」分頁：統計、專注日記與心情、月曆（事件、休息日）、計畫（考試倒數、學習計畫、學習筆記、語伴學院同步）、手作（貼紙工坊、自由畫布）、年度回顧
 * 資料都在 ../yw-timelab.js 的存檔裡（events／exams／plans／stickers／pages／mood）；自己畫的貼紙和畫布是圖片，跟背景圖一樣存在另外的 key（App.imgKey），不塞進主存檔。
 * 語伴學院只讀它的進度（localStorage「warmth.academy.v1」），不會改它；「加到今天的任務」是在時光研究所這邊新增一個待辦。 */
(function () {
  'use strict';
  var App = window.TLApp; if (!App) return;
  var TL = App.TL, A = App.A, esc = App.esc, svg = App.svg, p2 = App.p2, hm = App.hm;
  var BSUB = [['stat', '統計', 'stats'], ['diary', '日記', 'write'], ['cal', '月曆', 'calendar'], ['plan', '計畫', 'plan'], ['craft', '手作', 'sticker'], ['year', '回顧', 'star']];
  var PER = [['day', '今天'], ['week', '本週'], ['month', '本月'], ['all', '全部']];
  var SLOT = [['清晨', 5, 8], ['上午', 8, 12], ['下午', 12, 17], ['傍晚', 17, 20], ['晚上', 20, 24], ['深夜', 0, 5]];
  var EVC = ['#E39AAC', '#7FA37A', '#6FA6CF', '#E3A35F', '#9C8BD6', '#D98D74'];
  var WD = '日一二三四五六';
  var U = { per: 'week', cm: '', dlim: 14, dcat: '', ev: null, ex: null, pl: null, pg: '', yr: 0 };
  App.S.bsub = App.S.bsub || App.ls('warmth.timelab.bsub', 'stat');
  if (!TL.find(BSUB, App.S.bsub)) App.S.bsub = 'stat';
  function st() { return App.st; }
  function today() { return TL.dayKey(); }
  function md(k) { return +k.slice(5, 7) + '/' + +k.slice(8, 10); }
  function wdOf(k) { return WD.charAt(new Date(TL.keyTime(k)).getDay()); }
  function daysTo(k) { return Math.round((TL.keyTime(k) - TL.keyTime(today())) / 864e5); }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function catOf(id) { return App.cat(id); }
  function moodOf(k) { return TL.find(A.MOODS, k); }
  function sub(list, act, cur) { return '<div class="tl-chips">' + list.map(function (x) { return '<button type="button" class="tl-chip" data-a="' + act + '" data-k="' + x[0] + '"' + App.sel(x[0], cur) + '>' + (x[2] ? svg(x[2]) : '') + x[1] + '</button>'; }).join('') + '</div>'; }

  // ---------- 統計 ----------
  function range(per) {
    var now = new Date(), td = today();
    if (per === 'day') return [td, td];
    if (per === 'week') { var wk = TL.weekKey(); return [wk, TL.addDays(wk, 6)]; }
    if (per === 'month') { var mk = TL.monKey(); return [mk + '-01', mk + '-' + p2(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate())]; }
    return null;
  }
  function inR(k, R) { return !R || (k >= R[0] && k <= R[1]); }
  function agg(s, R) {
    var o = { m: 0, n: 0, c: {}, d: 0, goal: 0 };
    Object.keys(s.days).forEach(function (k) {
      if (!inR(k, R)) return; var d = s.days[k]; if (!d) return;
      o.m += d.m || 0; o.n += d.n || 0; if (d.m > 0) o.d++; if (d.m >= s.cfg.goal) o.goal++;
      var c = d.c || {}; for (var x in c) o.c[x] = (o.c[x] || 0) + c[x];
    });
    return o;
  }
  function logsIn(s, R) { if (!R) return s.log.slice(); var a = TL.keyTime(R[0]), b = TL.keyTime(R[1]) + 864e5; return s.log.filter(function (x) { return x.e >= a && x.e < b; }); }
  function slotOf(h) { for (var i = 0; i < SLOT.length; i++) if (h >= SLOT[i][1] && h < SLOT[i][2]) return i; return 5; }
  function bars(list, max, td) {   // list: [[標籤, 分鐘, 是不是今天/現在]]
    max = Math.max(30, max);
    return '<div class="tl-week n' + list.length + '">' + list.map(function (x) { return '<div class="' + (x[2] ? 'td' : '') + '"><em>' + (x[1] && list.length <= 12 ? Math.round(x[1]) : '') + '</em><i style="height:' + (x[1] / max * 86).toFixed(1) + 'px"></i>' + x[0] + '</div>'; }).join('') + '</div>';
  }
  function chart(s, per) {
    var td = today(), L, i;
    if (per === 'day') {
      var d0 = TL.keyTime(td), lg = logsIn(s, [td, td]);
      return '<div class="tl-line">' + lg.map(function (x) { var a = (x.s - d0) / 864e5 * 100, w = (x.e - x.s) / 864e5 * 100; return '<i style="left:' + Math.max(0, a).toFixed(2) + '%;width:' + Math.max(0.6, w).toFixed(2) + '%;background:' + catOf(x.cat)[2] + '" title="' + App.clock(x.s) + ' · ' + Math.round(x.m) + ' 分"></i>'; }).join('') + '</div><div class="tl-linek"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>';
    }
    if (per === 'week') { var wk = TL.weekKey(); L = []; for (i = 0; i < 7; i++) { var k = TL.addDays(wk, i); L.push(['一二三四五六日'.charAt(i), (s.days[k] || {}).m || 0, k === td]); } return bars(L, Math.max.apply(null, L.map(function (x) { return x[1]; }))); }
    if (per === 'month') { var R = range('month'), n = +R[1].slice(8); L = []; for (i = 1; i <= n; i++) { var k2 = R[0].slice(0, 8) + p2(i); L.push([i % 5 === 1 || i === n ? String(i) : '', (s.days[k2] || {}).m || 0, k2 === td]); } return bars(L, Math.max.apply(null, L.map(function (x) { return x[1]; }))); }
    var now = new Date(), M = {}; Object.keys(s.days).forEach(function (k) { M[k.slice(0, 7)] = (M[k.slice(0, 7)] || 0) + (s.days[k].m || 0); });
    L = []; for (i = 11; i >= 0; i--) { var d = new Date(now.getFullYear(), now.getMonth() - i, 1), mk = d.getFullYear() + '-' + p2(d.getMonth() + 1); L.push([String(d.getMonth() + 1), M[mk] || 0, i === 0]); }
    return bars(L, Math.max.apply(null, L.map(function (x) { return x[1]; })));
  }
  function catBlock(c) {
    var ck = Object.keys(c).filter(function (k) { return c[k] > 0; }).sort(function (a, b) { return c[b] - c[a]; }), tot = sum(ck.map(function (k) { return c[k]; })) || 1;
    if (!ck.length) return '<p class="tl-note">這段時間還沒有專注紀錄。</p>';
    return '<div class="tl-cats">' + ck.map(function (k) { return '<i style="width:' + (c[k] / tot * 100).toFixed(1) + '%;background:' + catOf(k)[2] + '"></i>'; }).join('') + '</div><div class="tl-catl">' +
      ck.map(function (k) { return '<div><i style="background:' + catOf(k)[2] + '"></i>' + catOf(k)[1] + '<span>' + hm(c[k]) + ' · ' + Math.round(c[k] / tot * 100) + '%</span></div>'; }).join('') + '</div>';
  }
  function heat(s) {
    var td = today(), wk = TL.weekKey(), N = 26 * 7, start = TL.addDays(wk, -25 * 7), h = '';
    for (var i = 0; i < N; i++) { var k = TL.addDays(start, i), m = (s.days[k] || {}).m || 0, l = m <= 0 ? '' : m < 25 ? 'l1' : m < 60 ? 'l2' : m < 120 ? 'l3' : 'l4'; h += '<i class="' + l + (k === td ? ' td' : '') + (k > td ? ' fut' : '') + (s.rest[k] ? ' rest' : '') + '" title="' + k + ' · ' + Math.round(m) + ' 分"></i>'; }
    return '<div class="tl-heat">' + h + '</div><div class="tl-heatk">少<i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i>多</div>';
  }
  function vStat() {
    var s = st(), R = range(U.per), o = agg(s, R), lg = logsIn(s, R), longest = lg.reduce(function (a, x) { return Math.max(a, x.m || 0); }, 0);
    var sl = SLOT.map(function () { return 0; }); lg.forEach(function (x) { sl[slotOf(new Date(x.s).getHours())] += x.m || 0; });
    var slMax = Math.max.apply(null, sl), best = slMax > 0 ? SLOT[sl.indexOf(slMax)][0] : '';
    var full = lg.filter(function (x) { return x.ok; }).length, cut = lg.length - full, away = sum(lg.map(function (x) { return x.away || 0; }));
    var nb = TL.BADGES.filter(function (b) { return s.me.badges[b[0]]; }).length, ttl = TL.MONTHS.map(function (M, i) { return ['ttl-' + (i + 1), M[8]]; }).filter(function (x) { return TL.owns(s, x[0]); });
    return sub(PER, 'bPer', U.per) +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('clock') + '專注時間</b><small>' + (R ? (R[0] === R[1] ? md(R[0]) : md(R[0]) + '～' + md(R[1])) : '全部紀錄') + '</small></div>' +
      '<div class="tl-big">' + (function (m) { var h = Math.floor(m / 60); return (h ? h + '<small>小時</small>' : '') + Math.round(m % 60) + '<small>分</small>'; })(o.m) + '</div>' + chart(s, U.per) + '</section>' +
      '<section class="tl-card"><div class="tl-nums">' +
        '<div><b>' + o.n + ' 次</b><small>專注次數</small></div><div><b>' + (o.n ? Math.round(o.m / o.n) : 0) + ' 分</b><small>平均每次</small></div><div><b>' + Math.round(longest) + ' 分</b><small>最長的一次</small></div>' +
        '<div><b>' + TL.streak(s) + ' 天</b><small>目前連續</small></div><div><b>' + o.goal + ' 天</b><small>達成每日目標（' + s.cfg.goal + ' 分）</small></div><div><b>' + o.d + ' 天</b><small>有專注的日子</small></div></div></section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('pal') + '專注分類</b></div>' + catBlock(o.c) + '</section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('sun') + '專注時段</b><small>' + (best ? '最常在' + best : '') + '</small></div><div class="tl-tslots">' + SLOT.map(function (x, i) { return '<div><span>' + x[0] + '</span><i><b style="width:' + (slMax ? sl[i] / slMax * 100 : 0).toFixed(1) + '%"></b></i><em>' + (sl[i] ? hm(sl[i]) : '—') + '</em></div>'; }).join('') + '</div>' +
        '<p class="tl-sub">完整完成 ' + full + ' 次 · 提早結束 ' + cut + ' 次 · 中途離開 ' + away + ' 次' + (lg.length < o.n ? '（詳細紀錄只留最近 1500 次）' : '') + '</p></section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('calendar') + '專注熱力圖</b><small>最近 26 週</small></div>' + heat(s) + '</section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('trophy') + '徽章</b><small>' + nb + ' / ' + TL.BADGES.length + '</small></div><div class="tl-badges">' + TL.BADGES.map(function (b) {
        var on = !!s.me.badges[b[0]];
        return '<button type="button" class="tl-bdg' + (on ? ' on' : '') + '" data-a="bdgInfo" data-k="' + b[0] + '" aria-label="' + esc(b[1] + '：' + b[2] + (on ? '（已得到）' : '')) + '"><i>' + svg(A.BADGE_IC[b[0]] || 'b_star') + '</i><span>' + esc(b[1]) + '</span></button>';
      }).join('') + '</div>' +
      (ttl.length ? '<div class="tl-f"><span>稱號（顯示在研究員資料上）</span><div class="tl-chips">' + ttl.map(function (x) { return '<button type="button" class="tl-chip" data-a="bTitle" data-k="' + x[0] + '"' + App.sel(x[0], s.me.title) + '>' + svg('crown') + esc(x[1]) + '</button>'; }).join('') + '</div></div>' : '<p class="tl-sub">完成每月活動的「稱號」里程碑，就能在這裡戴上稱號。</p>') + '</section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('export') + '匯出紀錄</b></div><p class="tl-sub">把專注紀錄存成 CSV（Excel、Numbers、Google 試算表都能開），或整份資料存成 JSON 備份。</p><div class="tl-row wrap"><button type="button" class="tl-mini" data-a="bCsv">' + svg('export') + '專注紀錄 CSV</button><button type="button" class="tl-mini" data-a="export">' + svg('export') + '完整備份 JSON</button></div></section>';
  }
  function csv() {
    var s = st(), q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['日期', '開始', '結束', '分鐘', '模式', '分類', '任務', '完整完成', '離開次數', '筆記']].concat(s.log.map(function (x) {
      return [TL.dayKey(x.e), App.clock(x.s), App.clock(x.e), Math.round(x.m), App.mode(x.mode)[1], catOf(x.cat)[1], x.task || '', x.ok ? '是' : '否', x.away || 0, x.note || ''];
    }));
    return '﻿' + rows.map(function (r) { return r.map(q).join(','); }).join('\n');
  }

  // ---------- 日記與心情 ----------
  function moodPick(k, cur) {
    return '<div class="tl-moods" role="radiogroup" aria-label="心情">' + A.MOODS.map(function (m) { return '<button type="button" class="tl-mood" data-a="bMood" data-k="' + m[0] + '" data-d="' + k + '"' + App.chk(cur === m[0]) + ' role="radio">' + A.mood(m[0]) + '<span>' + m[1] + '</span></button>'; }).join('') + '</div>';
  }
  function moodBody(k, ph) { var m = st().mood[k] || {}; return moodPick(k, m.f) + '<textarea class="tl-in ta" rows="2" maxlength="300" data-i="moodT" data-r="moodT" data-k="' + k + '" placeholder="' + (ph || '想記下什麼？一句話也可以') + '">' + esc(m.t || '') + '</textarea>'; }
  function moodCard(k) {
    var s = st(), m = s.mood[k] || {}, wk = [];
    for (var i = 6; i >= 0; i--) { var d = TL.addDays(today(), -i), x = s.mood[d]; wk.push('<span class="' + (d === k ? 'on' : '') + '">' + (x && x.f && moodOf(x.f) ? A.mood(x.f) : '<i></i>') + '<small>' + wdOf(d) + '</small></span>'); }
    return '<section class="tl-card tl-moodc"><div class="tl-h"><b>' + svg('mood') + '今天的心情</b><small>' + (m.f && moodOf(m.f) ? moodOf(m.f)[1] : '還沒記錄') + '</small></div>' + moodBody(k) + '<div class="tl-mweek">' + wk.join('') + '</div></section>';
  }
  function moodSheet(k) { k = k || today(); App.openSheet(function () { return '<b class="tl-st2">' + (k === today() ? '今天的心情' : md(k) + ' 的心情') + '</b><p class="tl-sub">選一個最接近的，不用很準確。</p>' + moodBody(k) + '<button type="button" class="tl-btn wide" data-a="close" style="margin-top:10px">' + svg('check') + '好了</button>'; }); }
  App.moodSheet = moodSheet;
  function diaryRow(x) {
    var c = catOf(x.cat), M = App.mode(x.mode);
    return '<button type="button" class="tl-di" data-a="bNote" data-k="' + x.id + '"><span class="tl-dit"><b>' + App.clock(x.s) + '</b><small>' + Math.round(x.m) + ' 分</small></span><i class="tl-dibar" style="background:' + c[2] + '"></i>' +
      '<span class="tl-dib"><b>' + esc(x.task || c[1] + '專注') + '</b><small>' + esc(M[1]) + ' · ' + c[1] + (x.ok ? '' : ' · 提早結束') + (x.away ? ' · 離開 ' + x.away + ' 次' : '') + '</small>' + (x.note ? '<em>' + esc(x.note) + '</em>' : '') + '</span>' +
      (x.fl ? '<span class="tl-difl">' + App.stkHtml(x.fl) + '</span>' : '') + '</button>';
  }
  function vDiary() {
    var s = st(), L = s.log.filter(function (x) { return !U.dcat || x.cat === U.dcat; }), G = {}, keys = [];
    for (var i = L.length - 1; i >= 0; i--) { var k = TL.dayKey(L[i].e); if (!G[k]) { G[k] = []; keys.push(k); } G[k].push(L[i]); }
    var used = {}; s.log.forEach(function (x) { used[x.cat] = 1; });
    var cats = [['', '全部']].concat(TL.CATS.filter(function (c) { return used[c[0]]; }).map(function (c) { return [c[0], c[1]]; }));
    var shown = keys.slice(0, U.dlim);
    return moodCard(today()) +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('write') + '專注日記</b><small>' + L.length + ' 則紀錄</small></div>' + (cats.length > 2 ? sub(cats, 'bDcat', U.dcat) : '') +
      (shown.length ? shown.map(function (k) {
        var mo = s.mood[k], tot = sum(G[k].map(function (x) { return x.m || 0; }));
        return '<div class="tl-dday"><div class="tl-ddh"><b>' + md(k) + '</b><small>星期' + wdOf(k) + (k === today() ? ' · 今天' : '') + ' · ' + hm(tot) + '</small>' + (mo && mo.f && moodOf(mo.f) ? '<span class="tl-ddm" title="' + moodOf(mo.f)[1] + '">' + A.mood(mo.f) + '</span>' : '') + '</div>' +
          (mo && mo.t ? '<p class="tl-ddt">' + esc(mo.t) + '</p>' : '') + G[k].map(diaryRow).join('') + '</div>';
      }).join('') + (keys.length > shown.length ? '<button type="button" class="tl-btn ghost wide" data-a="bMore">看更早的紀錄（還有 ' + (keys.length - shown.length) + ' 天）</button>' : '')
        : '<div class="tl-empty">' + A.sticker('book') + '<p>完成一次專注後，按「寫一句」就會出現在這裡。<br>每一則都可以貼貼紙、寫一句話。</p></div>') + '</section>';
  }

  // ---------- 月曆 ----------
  function curMonth() { if (!U.cm) U.cm = TL.monKey(); return U.cm; }
  function evOn(s, k) { return s.events.filter(function (e) { return e.d === k; }).sort(function (a, b) { return String(a.tm || '').localeCompare(String(b.tm || '')); }); }
  function vCal() {
    var s = st(), mk = curMonth(), y = +mk.slice(0, 4), m = +mk.slice(5) - 1, n = new Date(y, m + 1, 0).getDate(), first = (new Date(y, m, 1).getDay() + 6) % 7, td = today(), cells = '', d, tot = 0, fd = 0;
    var exd = {}; s.exams.forEach(function (e) { if (e.d) exd[e.d] = e; });
    for (d = 0; d < first; d++) cells += '<i></i>';
    for (d = 1; d <= n; d++) {
      var k = mk + '-' + p2(d), mm = (s.days[k] || {}).m || 0, l = mm <= 0 ? '' : mm < 25 ? 'l1' : mm < 60 ? 'l2' : mm < 120 ? 'l3' : 'l4', mo = s.mood[k], E = evOn(s, k);
      tot += mm; if (mm > 0) fd++;
      cells += '<button type="button" class="tl-cd ' + l + (k === td ? ' td' : '') + (s.rest[k] ? ' rest' : '') + (exd[k] ? ' exam' : '') + '" data-a="bDay" data-k="' + k + '" aria-label="' + (m + 1) + ' 月 ' + d + ' 日' + (mm ? '，專注 ' + Math.round(mm) + ' 分' : '') + (E.length ? '，' + E.length + ' 個事件' : '') + '">' +
        '<span>' + d + '</span>' + (mo && mo.f && moodOf(mo.f) ? '<b class="tl-cdm">' + A.mood(mo.f) + '</b>' : s.rest[k] ? svg('moon') : exd[k] ? svg('flag') : '') +
        (E.length ? '<em>' + E.slice(0, 3).map(function (e) { return '<i style="background:' + (EVC[e.c] || EVC[0]) + '"></i>'; }).join('') + '</em>' : '') + '</button>';
    }
    var up = s.events.filter(function (e) { return e.d >= td; }).sort(function (a, b) { return (a.d + (a.tm || '')).localeCompare(b.d + (b.tm || '')); }).slice(0, 6);
    return '<section class="tl-card"><div class="tl-calh"><button type="button" class="tl-ib" data-a="bMon" data-d="-1" aria-label="上個月">' + svg('back') + '</button><b>' + y + ' 年 ' + (m + 1) + ' 月</b><button type="button" class="tl-ib" data-a="bMon" data-d="1" aria-label="下個月">' + svg('chev') + '</button>' +
      (mk !== TL.monKey() ? '<button type="button" class="tl-mini" data-a="bMon" data-d="0">回到本月</button>' : '') + '</div>' +
      '<div class="tl-cal"><div class="tl-calw">' + '一二三四五六日'.split('').map(function (w) { return '<i>' + w + '</i>'; }).join('') + '</div><div class="tl-calg">' + cells + '</div></div>' +
      '<p class="tl-sub">這個月專注 ' + hm(tot) + '，有 ' + fd + ' 天。點一天可以看紀錄、記心情、加事件。</p></section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('bell') + '接下來</b><button type="button" class="tl-link" data-a="bEvNew">' + svg('plus') + '新增事件</button></div>' +
      (up.length ? '<div class="tl-evl">' + up.map(function (e) { var dt = daysTo(e.d); return '<button type="button" class="tl-ev" data-a="bEv" data-k="' + e.id + '"><i style="background:' + (EVC[e.c] || EVC[0]) + '"></i><span><b>' + esc(e.t) + '</b><small>' + md(e.d) + '（' + wdOf(e.d) + '）' + (e.tm ? ' ' + esc(e.tm) : '') + '</small></span><em>' + (dt === 0 ? '今天' : dt === 1 ? '明天' : dt + ' 天後') + '</em></button>'; }).join('') + '</div>' : '<p class="tl-note">還沒有排事件。考試、交報告、約會、生日都可以記在這裡。</p>') + '</section>';
  }
  function daySheet(k) {
    var s = st(), L = TL.dayLog(s, k), tot = sum(L.map(function (x) { return x.m || 0; })), E = evOn(s, k), past = k < today(), rest = !!s.rest[k];
    return '<b class="tl-st2">' + +k.slice(5, 7) + ' 月 ' + +k.slice(8) + ' 日（' + wdOf(k) + '）</b><p class="tl-sub">' + (L.length ? '專注 ' + hm(tot) + '，' + L.length + ' 段' : rest ? '這天是休息日' : past ? '這天沒有專注紀錄' : '還沒有專注紀錄') + '</p>' +
      (L.length ? '<div class="tl-dsess">' + L.map(diaryRow).join('') + '</div>' : '') +
      '<h4 class="tl-sh">心情</h4>' + moodBody(k, '這天想記下什麼？') +
      '<h4 class="tl-sh">事件</h4>' + (E.length ? '<div class="tl-evl">' + E.map(function (e) { return '<button type="button" class="tl-ev" data-a="bEv" data-k="' + e.id + '"><i style="background:' + (EVC[e.c] || EVC[0]) + '"></i><span><b>' + esc(e.t) + '</b><small>' + (e.tm ? esc(e.tm) : '整天') + '</small></span>' + svg('edit') + '</button>'; }).join('') + '</div>' : '') +
      '<div class="tl-row wrap"><button type="button" class="tl-mini" data-a="bEvNew" data-k="' + k + '">' + svg('plus') + '加一個事件</button>' + (L.length ? '' : '<button type="button" class="tl-mini" data-a="bRest" data-k="' + k + '"' + App.sel(true, rest) + '>' + svg('moon') + (rest ? '取消休息日' : '排成休息日') + '</button>') + '</div>';
  }
  function evSheet() {
    var e = U.ev; if (!e) return '';
    return '<b class="tl-st2">' + (e.isNew ? '新增事件' : '編輯事件') + '</b>' +
      '<label class="tl-f"><span>名稱</span><input class="tl-in" data-i="evT" maxlength="30" value="' + esc(e.t) + '" placeholder="例如：JLPT 報名截止"></label>' +
      '<div class="tl-row"><label class="tl-f" style="flex:1"><span>日期</span><input class="tl-in" type="date" data-i="evD" value="' + esc(e.d) + '"></label><label class="tl-f" style="flex:1"><span>時間（可不填）</span><input class="tl-in" type="time" data-i="evTm" value="' + esc(e.tm || '') + '"></label></div>' +
      '<div class="tl-f"><span>顏色</span><div class="tl-swatches">' + EVC.map(function (c, i) { return '<button type="button" class="tl-sw" data-a="bEvC" data-k="' + i + '" style="background:' + c + '"' + App.chk(e.c === i) + ' aria-label="顏色 ' + (i + 1) + '"></button>'; }).join('') + '</div></div>' +
      '<div class="tl-row" style="margin-top:12px">' + (e.isNew ? '' : '<button type="button" class="tl-btn ghost" data-a="bEvDel">' + svg('trash') + '刪除</button>') + '<button type="button" class="tl-btn" data-a="bEvSave" style="flex:1">' + svg('check') + '儲存</button></div>';
  }
  function readEv() { var q = function (i) { var el = document.querySelector('#tlsheet [data-i="' + i + '"]'); return el ? el.value : null; }, e = U.ev; if (!e) return; var t = q('evT'), d = q('evD'), tm = q('evTm'); if (t != null) e.t = t.trim().slice(0, 30); if (d) e.d = d; if (tm != null) e.tm = tm; }

  // ---------- 計畫 ----------
  function firstSun(y, m) { var d = new Date(y, m, 1); d.setDate(1 + (7 - d.getDay()) % 7); return TL.dayKey(d); }
  function nextJlpt() { var y = new Date().getFullYear(), td = today(), c = [firstSun(y, 6), firstSun(y, 11), firstSun(y + 1, 6)]; return c.filter(function (k) { return k > td; })[0]; }
  function minSince(s, from, to, cat) { var t = 0; Object.keys(s.days).forEach(function (k) { if (k < from || (to && k > to)) return; var d = s.days[k]; t += cat ? ((d.c || {})[cat] || 0) : (d.m || 0); }); return t; }
  function vExams() {
    var s = st(), L = s.exams.slice().sort(function (a, b) { return String(a.d).localeCompare(String(b.d)); });
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('exam') + '考試倒數</b><button type="button" class="tl-link" data-a="bExNew" data-k="custom">' + svg('plus') + '新增</button></div>' +
      (L.length ? '<div class="tl-exl">' + L.map(function (e) {
        var dt = daysTo(e.d), done = dt < 0, m = minSince(s, TL.dayKey(e.at || Date.now()), e.d, e.cat), tpl = TL.find(TL.EXAMS, e.tpl);
        return '<div class="tl-ex' + (done ? ' past' : dt <= 14 ? ' soon' : '') + '"><div class="tl-exn"><b>' + (done ? '—' : dt) + '</b><small>' + (done ? '已結束' : dt === 0 ? '就是今天' : '天') + '</small></div><div class="tl-exb"><b>' + esc(e.n) + '</b><small>' + e.d.replace(/-/g, '/') + '（' + wdOf(e.d) + '）· 已準備 ' + hm(m) + (e.cat ? '（' + catOf(e.cat)[1] + '）' : '') + '</small>' +
          '<div class="tl-row wrap">' + (tpl && tpl[2] && !done ? '<button type="button" class="tl-mini" data-a="bExMock" data-k="' + e.id + '">' + svg('play') + '模擬一次</button>' : '') + '<button type="button" class="tl-mini" data-a="bExEdit" data-k="' + e.id + '">' + svg('edit') + '編輯</button></div></div></div>';
      }).join('') + '</div>' : '<p class="tl-note">記下要考的試，每天打開都看得到還剩幾天。</p>') +
      '<div class="tl-row wrap"><button type="button" class="tl-mini" data-a="bExNew" data-k="jlpt">' + svg('plus') + 'JLPT 日檢</button><button type="button" class="tl-mini" data-a="bExNew" data-k="topik">' + svg('plus') + 'TOPIK 韓檢</button><button type="button" class="tl-mini" data-a="bExNew" data-k="custom">' + svg('plus') + '其他考試</button></div>' +
      '<p class="tl-sub">JLPT 預設是七月或十二月的第一個星期日，TOPIK 一年考很多次，日期請自己填；都以官方公告為準。</p></section>';
  }
  function exSheet() {
    var e = U.ex; if (!e) return '';
    var tpls = TL.EXAMS.filter(function (x) { return x[2]; });
    return '<b class="tl-st2">' + (e.isNew ? '新增考試' : '編輯考試') + '</b>' +
      '<label class="tl-f"><span>名稱</span><input class="tl-in" data-i="exN" maxlength="24" value="' + esc(e.n) + '" placeholder="例如：JLPT N2"></label>' +
      '<label class="tl-f"><span>考試日期</span><input class="tl-in" type="date" data-i="exD" value="' + esc(e.d) + '"></label>' +
      '<div class="tl-f"><span>考試模擬用的科目時間</span><div class="tl-chips">' + [['', '不用']].concat(tpls.map(function (x) { return [x[0], x[1]]; })).map(function (x) { return '<button type="button" class="tl-chip" data-a="bExTpl" data-k="' + x[0] + '"' + App.sel(x[0], e.tpl || '') + '>' + esc(x[1]) + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>準備時間算哪一類的專注</span><div class="tl-chips">' + [['', '全部']].concat(TL.CATS.map(function (c) { return [c[0], c[1]]; })).map(function (x) { return '<button type="button" class="tl-chip" data-a="bExCat" data-k="' + x[0] + '"' + App.sel(x[0], e.cat || '') + '>' + esc(x[1]) + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-row" style="margin-top:12px">' + (e.isNew ? '' : '<button type="button" class="tl-btn ghost" data-a="bExDel">' + svg('trash') + '刪除</button>') + '<button type="button" class="tl-btn" data-a="bExSave" style="flex:1">' + svg('check') + '儲存</button></div>';
  }
  function readEx() { var q = function (i) { var el = document.querySelector('#tlsheet [data-i="' + i + '"]'); return el ? el.value : null; }, e = U.ex; if (!e) return; var n = q('exN'), d = q('exD'); if (n != null) e.n = n.trim().slice(0, 24); if (d) e.d = d; }

  function vPlans() {
    var s = st(), td = today();
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('plan') + '學習計畫</b><button type="button" class="tl-link" data-a="bPlNew">' + svg('plus') + '新增</button></div>' +
      (s.plans.length ? s.plans.map(function (p) {
        var m = minSince(s, p.from, p.to, p.cat), g = (p.goal || 0) * 60, items = p.items || [], dn = items.filter(function (x) { return x.done; }).length, pc = g ? Math.min(100, Math.round(m / g * 100)) : items.length ? Math.round(dn / items.length * 100) : 0, left = p.to ? daysTo(p.to) : null;
        return '<div class="tl-plan' + (p.to && p.to < td ? ' past' : '') + '"><div class="tl-planh"><i class="tl-tring" style="--p:' + pc + '"><b>' + pc + '%</b></i><span><b>' + esc(p.t) + '</b><small>' + (p.from ? md(p.from) : '') + (p.to ? '～' + md(p.to) : '') + (left != null ? (left >= 0 ? ' · 還有 ' + left + ' 天' : ' · 已結束') : '') + ' · ' + (p.cat ? catOf(p.cat)[1] : '全部分類') + ' ' + hm(m) + (g ? ' / ' + p.goal + ' 小時' : '') + '</small></span><button type="button" class="tl-ib" data-a="bPlEdit" data-k="' + p.id + '" aria-label="編輯">' + svg('edit') + '</button></div>' +
          (items.length ? '<div class="tl-chk">' + items.map(function (x) { return '<button type="button" class="tl-crow" data-a="bPlItem" data-k="' + p.id + '" data-d="' + x.id + '"' + App.chk(x.done) + '><i class="tl-cbox">' + (x.done ? svg('check') : '') + '</i><span>' + esc(x.t) + '</span></button>'; }).join('') + '</div>' : '') + '</div>';
      }).join('') : '<p class="tl-note">例如「一個月讀完 N2 文法」：設好期間、目標時數和要做的小項目，專注時間會自動算進去。</p>') + '</section>';
  }
  function plSheet() {
    var p = U.pl; if (!p) return '';
    return '<b class="tl-st2">' + (p.isNew ? '新增學習計畫' : '編輯學習計畫') + '</b>' +
      '<label class="tl-f"><span>名稱</span><input class="tl-in" data-i="plT" maxlength="30" value="' + esc(p.t) + '" placeholder="例如：一個月讀完 N2 文法"></label>' +
      '<div class="tl-row"><label class="tl-f" style="flex:1"><span>開始</span><input class="tl-in" type="date" data-i="plF" value="' + esc(p.from) + '"></label><label class="tl-f" style="flex:1"><span>結束</span><input class="tl-in" type="date" data-i="plTo" value="' + esc(p.to || '') + '"></label></div>' +
      '<div class="tl-set"><span><b>目標時數</b><small>0＝不設，用小項目算進度</small></span>' + App.stepper('bPlGoal', 'goal', (p.goal || 0) + ' 小時') + '</div>' +
      '<div class="tl-f"><span>算哪一類的專注</span><div class="tl-chips">' + [['', '全部']].concat(TL.CATS.map(function (c) { return [c[0], c[1]]; })).map(function (x) { return '<button type="button" class="tl-chip" data-a="bPlCat" data-k="' + x[0] + '"' + App.sel(x[0], p.cat || '') + '>' + esc(x[1]) + '</button>'; }).join('') + '</div></div>' +
      '<div class="tl-f"><span>小項目</span><div class="tl-subl">' + (p.items || []).map(function (x, i) { return '<div class="tl-sub-i"><span>' + esc(x.t) + '</span><button type="button" class="tl-ib" data-a="bPlDelItem" data-k="' + i + '" aria-label="刪除">' + svg('x') + '</button></div>'; }).join('') +
        '<div class="tl-row"><input class="tl-in" data-i="plItem" data-r="plItem" maxlength="40" placeholder="例如：第 1～5 課" style="flex:1"><button type="button" class="tl-mini" data-a="bPlAddItem">' + svg('plus') + '加入</button></div></div></div>' +
      '<div class="tl-row" style="margin-top:12px">' + (p.isNew ? '' : '<button type="button" class="tl-btn ghost" data-a="bPlDel">' + svg('trash') + '刪除</button>') + '<button type="button" class="tl-btn" data-a="bPlSave" style="flex:1">' + svg('check') + '儲存</button></div>';
  }
  function readPl() { var q = function (i) { var el = document.querySelector('#tlsheet [data-i="' + i + '"]'); return el ? el.value : null; }, p = U.pl; if (!p) return; var t = q('plT'), f = q('plF'), to = q('plTo'); if (t != null) p.t = t.trim().slice(0, 30); if (f != null) p.from = f || today(); if (to != null) p.to = to; }

  function vNotes() {
    var s = st(), L = s.pages.filter(function (x) { return x.src !== 'canvas'; });
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('note') + '學習筆記</b><small>' + L.length + ' 則</small></div>' +
      (L.length ? '<div class="tl-notes">' + L.slice(0, 30).map(function (x) { return '<button type="button" class="tl-nt" data-a="bPage" data-k="' + x.id + '"><b>' + esc(x.t || '學習筆記') + '</b><small>' + (x.k ? md(x.k) : '') + ' · ' + ({ chat: '聊天', ask: '問題', note: '整理' }[x.src] || '筆記') + '</small><span>' + esc(String(x.body || '').slice(0, 60)) + '</span></button>'; }).join('') + '</div>'
        : '<p class="tl-note">在陪讀角色那裡「問問題」或「整理筆記」，按「存進手帳」就會放在這裡。</p>') + '</section>';
  }
  function pageSheet(id) {
    var x = st().pages.filter(function (p) { return p.id === id; })[0]; if (!x) return '<p class="tl-sub">找不到這則筆記。</p>';
    return '<b class="tl-st2">' + esc(x.t || '學習筆記') + '</b><p class="tl-sub">' + new Date(x.at || Date.now()).toLocaleString('zh-TW', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</p><div class="tl-aiout">' + esc(x.body || '').replace(/\n/g, '<br>') + '</div>' +
      '<div class="tl-row" style="margin-top:12px"><button type="button" class="tl-btn ghost" data-a="bPageDel" data-k="' + x.id + '">' + svg('trash') + '刪除</button><button type="button" class="tl-btn" data-a="bPageCopy" data-k="' + x.id + '" style="flex:1">' + svg('copy') + '複製</button></div>';
  }

  // 語伴學院：只讀它的進度
  var ACL = { ja: '日文', ko: '韓文', en: '英文', zh: '國文', fr: '法文', de: '德文', es: '西班牙文', it: '義大利文', pt: '葡萄牙文', ru: '俄文', th: '泰文', vi: '越南文', id: '印尼文', yue: '廣東話' };
  function academy() {
    var o; try { o = JSON.parse(localStorage.getItem('warmth.academy.v1') || 'null'); } catch (e) { o = null; }
    if (!o || !o.L) return [];
    var now = Date.now(), d = new Date(), tk = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    return Object.keys(o.L).map(function (id) {
      var p = o.L[id] || {}, v = p.v || {}, ids = Object.keys(v);
      return { id: id, n: ACL[id] || id, cur: o.cur === id, words: ids.length, mast: ids.filter(function (w) { return (v[w] || {}).b >= 2; }).length, due: ids.filter(function (w) { var x = v[w]; return x && x.due && x.due <= now; }).length, mis: Object.keys(p.mis || {}).length, days: Object.keys(p.days || {}).length, today: (p.days || {})[tk] || 0 };
    }).filter(function (x) { return x.words || x.days; }).sort(function (a, b) { return (b.cur ? 1 : 0) - (a.cur ? 1 : 0) || b.words - a.words; });
  }
  function vAcademy() {
    var L = academy(), s = st(), wk = TL.weekKey(), lang = 0;
    for (var i = 0; i < 7; i++) lang += ((s.days[TL.addDays(wk, i)] || {}).c || {}).lang || 0;
    return '<section class="tl-card tl-acad"><div class="tl-h"><b>' + svg('lingo') + '語伴學院</b><small>這週語言專注 ' + hm(lang) + '</small></div>' +
      (L.length ? '<div class="tl-acl">' + L.map(function (x) { return '<div class="tl-ac"><b>' + esc(x.n) + (x.cur ? '<small>正在學</small>' : '') + '</b><span>學過 ' + x.words + ' 字 · 已掌握 ' + x.mast + ' · 錯題 ' + x.mis + ' · 練習 ' + x.days + ' 天</span>' +
        (x.due ? '<button type="button" class="tl-mini" data-a="bAcTask" data-k="' + x.id + '" data-d="' + x.due + '">' + svg('plus') + '今天複習 ' + x.due + ' 個字</button>' : '<em>今天沒有要複習的字' + (x.today ? '，已練習 ' + x.today + ' 次' : '') + '</em>') + '</div>'; }).join('') + '</div>'
        : '<p class="tl-note">還沒有在語伴學院學習的紀錄。開始學之後，這裡會顯示每種語言學過的單字、要複習的數量。</p>') +
      '<div class="tl-row wrap"><button type="button" class="tl-mini" data-a="bAcGo">' + svg('lingo') + '打開語伴學院</button><button type="button" class="tl-mini" data-a="bAcFocus">' + svg('play') + '語言專注 25 分鐘</button></div>' +
      '<p class="tl-sub">兩邊各自存資料：這裡只讀語伴學院的進度，不會改它；在這裡用「語言」分類專注，會算進研究方向和每日挑戰。</p></section>';
  }
  function vPlan() { return vExams() + vPlans() + vAcademy() + vNotes(); }

  // ---------- 手作：貼紙工坊、自由畫布 ----------
  var INKS = ['#3B2E28', '#E2435E', '#F2838B', '#FFB65E', '#FFD45E', '#7FB46E', '#6FA4D8', '#9C8BD6', '#FFFFFF'];
  var PAPERS = [['plain', '素色'], ['grid', '方格'], ['line', '橫線'], ['dot', '點點']];
  var CV = null;   // 正在畫的畫布：{k: 'stk'|'page', id, el, ink, bg, tool, color, size, undo[], stamp, paper}
  function vCraft() {
    var s = st(), own = TL.STICKERS.filter(function (x) { return !x[2] || TL.owns(s, x[0]); }).length, mine = s.stickers || [], pages = s.pages.filter(function (x) { return x.src === 'canvas'; });
    return '<section class="tl-card"><div class="tl-h"><b>' + svg('sticker') + '貼紙收藏冊</b><small>' + own + ' / ' + TL.STICKERS.length + (mine.length ? ' · 自製 ' + mine.length : '') + '</small></div><div class="tl-stkbook">' +
      TL.STICKERS.map(function (x) { var on = !x[2] || TL.owns(s, x[0]); return '<button type="button" class="tl-stkc' + (on ? '' : ' lock') + '" data-a="bStk" data-k="' + x[0] + '" aria-label="' + esc(x[1]) + (on ? '' : '（' + x[2] + ' 月活動可得）') + '">' + A.sticker(x[0]) + '<small>' + esc(x[1]) + '</small>' + (x[2] && !on ? '<em>' + x[2] + '月</em>' : '') + '</button>'; }).join('') +
      mine.map(function (x) { return '<button type="button" class="tl-stkc mine" data-a="bMyStk" data-k="' + x.id + '" aria-label="' + esc(x.n) + '">' + App.stkHtml('u:' + x.id) + '<small>' + esc(x.n) + '</small></button>'; }).join('') + '</div>' +
      '<div class="tl-row wrap"><button type="button" class="tl-btn" data-a="bStkNew">' + svg('brush') + '畫一張貼紙</button><button type="button" class="tl-btn ghost" data-a="bStkImg">' + svg('img') + '用圖片做貼紙</button></div>' +
      '<p class="tl-sub">自製貼紙最多 24 張，可以貼在專注紀錄和畫布上。圖片只存在這台裝置。</p></section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('brush') + '自由畫布</b><small>' + pages.length + ' 頁</small></div>' +
      (pages.length ? '<div class="tl-pages">' + pages.map(function (x) { var u = App.ls(App.imgKey('page-' + x.id), ''); return '<button type="button" class="tl-pg" data-a="bPgOpen" data-k="' + x.id + '">' + (u ? '<img src="' + esc(u) + '" alt="">' : svg('img')) + '<small>' + esc(x.t || '畫布') + '</small></button>'; }).join('') + '</div>' : '<p class="tl-note">隨手畫、貼貼紙、寫一句話，像真的手帳一樣。</p>') +
      '<button type="button" class="tl-btn wide" data-a="bPgNew">' + svg('plus') + '新的一頁</button></section>';
  }
  function cvMake(k, w, h) {
    var wrap = document.createElement('div'); wrap.className = 'tl-cvwrap' + (k === 'stk' ? ' stk' : ''); wrap.style.aspectRatio = w + ' / ' + h;
    var bg = document.createElement('canvas'), ink = document.createElement('canvas');
    bg.width = ink.width = w; bg.height = ink.height = h; bg.className = 'bg'; ink.className = 'ink';
    wrap.appendChild(bg); wrap.appendChild(ink);
    var c = { k: k, el: wrap, bg: bg, ink: ink, tool: 'pen', color: INKS[0], size: k === 'stk' ? 7 : 4, undo: [], stamp: '', paper: 'plain', pc: '#FFFBF2' };
    var drawing = null;
    function pos(e) { var r = ink.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * w, (e.clientY - r.top) / r.height * h]; }
    function snap() { try { c.undo.push(ink.getContext('2d').getImageData(0, 0, w, h)); if (c.undo.length > 20) c.undo.shift(); } catch (x) { /* 略過 */ } }
    ink.addEventListener('pointerdown', function (e) {
      e.preventDefault(); var p = pos(e), g = ink.getContext('2d');
      if (c.tool === 'stamp' && c.stamp) { snap(); stampAt(c, p[0], p[1]); return; }
      if (c.tool === 'text') { var t = prompt('要寫什麼？'); if (!t) return; snap(); g.globalCompositeOperation = 'source-over'; g.fillStyle = c.color; g.font = (c.size * 4 + 8) + 'px "PingFang TC","Noto Sans TC",sans-serif'; g.textBaseline = 'middle'; g.fillText(t.slice(0, 40), p[0], p[1]); return; }
      snap(); drawing = p; try { ink.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      g.globalCompositeOperation = c.tool === 'eraser' ? 'destination-out' : 'source-over'; g.strokeStyle = c.color; g.lineWidth = c.tool === 'eraser' ? c.size * 3 : c.size; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + 0.01, p[1]); g.stroke();
    });
    ink.addEventListener('pointermove', function (e) { if (!drawing) return; var p = pos(e), g = ink.getContext('2d'); g.beginPath(); g.moveTo(drawing[0], drawing[1]); g.lineTo(p[0], p[1]); g.stroke(); drawing = p; });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { ink.addEventListener(n, function () { drawing = null; }); });
    return c;
  }
  function paper(c) {
    var g = c.bg.getContext('2d'), w = c.bg.width, h = c.bg.height; g.clearRect(0, 0, w, h);
    if (c.k === 'stk') return;
    g.fillStyle = c.pc; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(107,86,70,.16)'; g.fillStyle = 'rgba(107,86,70,.22)'; g.lineWidth = 1;
    var x, y;
    if (c.paper === 'grid') { for (x = 20; x < w; x += 20) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, h); g.stroke(); } for (y = 20; y < h; y += 20) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(w, y + .5); g.stroke(); } }
    if (c.paper === 'line') { for (y = 32; y < h; y += 28) { g.beginPath(); g.moveTo(14, y + .5); g.lineTo(w - 14, y + .5); g.stroke(); } }
    if (c.paper === 'dot') { for (x = 16; x < w; x += 18) for (y = 16; y < h; y += 18) { g.beginPath(); g.arc(x, y, 1.1, 0, 7); g.fill(); } }
  }
  function svgImg(id, cb) {
    if (String(id).indexOf('u:') === 0) { var im0 = new Image(); im0.onload = function () { cb(im0); }; im0.src = App.ls(App.imgKey('stk-' + id.slice(2)), ''); return; }
    var html = A.sticker(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ');
    var im = new Image(); im.onload = function () { cb(im); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(html);
  }
  function stampAt(c, x, y) {
    svgImg(c.stamp, function (im) {
      var g = c.ink.getContext('2d'), sz = 30 + c.size * 6; g.globalCompositeOperation = 'source-over';
      g.save(); g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 4; g.shadowOffsetY = 2; g.drawImage(im, x - sz / 2, y - sz / 2, sz, sz); g.restore();
    });
  }
  function mount() { Promise.resolve().then(function () { var h = document.querySelector('#tlsheet [data-cvhost]'); if (h && CV && CV.el.parentNode !== h) h.appendChild(CV.el); }); }
  function cvTools(stk) {
    var c = CV, own = stk ? [] : TL.STICKERS.filter(function (x) { return !x[2] || TL.owns(st(), x[0]); }).map(function (x) { return x[0]; }).concat((st().stickers || []).map(function (x) { return 'u:' + x.id; }));
    var tools = [['pen', '筆', 'brush'], ['eraser', '橡皮擦', 'x']].concat(stk ? [] : [['stamp', '貼紙', 'sticker'], ['text', '文字', 'write']]);
    return '<div class="tl-cvtools">' + tools.map(function (t) { return '<button type="button" class="tl-mini" data-a="cvTool" data-k="' + t[0] + '"' + App.sel(t[0], c.tool) + '>' + svg(t[2]) + t[1] + '</button>'; }).join('') +
      '<button type="button" class="tl-ib" data-a="cvUndo" aria-label="復原">' + svg('reset') + '</button><button type="button" class="tl-ib" data-a="cvClear" aria-label="清空">' + svg('trash') + '</button></div>' +
      '<div class="tl-swatches">' + INKS.map(function (x) { return '<button type="button" class="tl-sw" data-a="cvColor" data-k="' + x + '" style="background:' + x + '"' + App.chk(c.color === x) + ' aria-label="顏色"></button>'; }).join('') + '</div>' +
      '<div class="tl-set"><span><b>' + (c.tool === 'stamp' ? '貼紙大小' : c.tool === 'text' ? '字的大小' : '筆刷粗細') + '</b></span>' + App.seg('cvSize', 'size', [[2, '細'], [4, '中'], [7, '粗'], [11, '特粗']], c.size) + '</div>' +
      (c.tool === 'stamp' ? '<div class="tl-stks">' + own.map(function (id) { return '<button type="button" class="tl-stk" data-a="cvStamp" data-k="' + id + '"' + App.chk(c.stamp === id) + ' aria-label="貼紙">' + App.stkHtml(id) + '</button>'; }).join('') + '</div><p class="tl-sub">選一張，再點畫布貼上去。</p>' : '');
  }
  function stkSheet() {
    if (!CV) return '';
    return '<b class="tl-st2">貼紙工坊</b><p class="tl-sub">畫在透明的底上，存好就能貼。白邊會自動加上。</p><div class="tl-cvhost stk" data-cvhost></div>' + cvTools(true) +
      '<label class="tl-f"><span>貼紙名稱</span><input class="tl-in" data-i="cvName" maxlength="8" value="' + esc(CV.name || '') + '" placeholder="例如：加油"></label>' +
      '<div class="tl-row" style="margin-top:10px"><button type="button" class="tl-btn ghost" data-a="close">取消</button><button type="button" class="tl-btn" data-a="cvSave" style="flex:1">' + svg('check') + '存成貼紙</button></div>' + (mount(), '');
  }
  function pgSheet() {
    if (!CV) return '';
    return '<b class="tl-st2">' + (CV.id ? '編輯畫布' : '新的一頁') + '</b><div class="tl-cvhost" data-cvhost></div>' + cvTools(false) +
      '<div class="tl-f"><span>紙</span>' + App.seg('cvPaper', 'paper', PAPERS, CV.paper) + '</div>' +
      '<label class="tl-f"><span>標題</span><input class="tl-in" data-i="cvName" maxlength="16" value="' + esc(CV.name || '') + '" placeholder="例如：十二月的讀書計畫"></label>' +
      '<div class="tl-row" style="margin-top:10px">' + (CV.id ? '<button type="button" class="tl-btn ghost" data-a="cvDel">' + svg('trash') + '刪除</button>' : '<button type="button" class="tl-btn ghost" data-a="close">取消</button>') + '<button type="button" class="tl-btn" data-a="cvSave" style="flex:1">' + svg('check') + '存進手帳</button></div>' + (mount(), '');
  }
  function newId() { return Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4); }
  function cvSave() { try { cvSave0(); } catch (e) { App.toast('存不起來：' + (e && e.message || e)); } }
  function cvSave0() {
    var c = CV; if (!c) return; var nm = document.querySelector('#tlsheet [data-i="cvName"]'), name = nm ? nm.value.trim() : '';
    if (c.k === 'stk') {
      if ((st().stickers || []).length >= 24 && !c.id) { App.toast('自製貼紙最多 24 張，先刪掉一張再做'); return; }
      var out = document.createElement('canvas'); out.width = out.height = 160; out.getContext('2d').drawImage(c.ink, 0, 0, 160, 160);
      var id = c.id || newId(); if (!App.lsSet(App.imgKey('stk-' + id), out.toDataURL('image/png'))) { App.toast('這台裝置的空間不夠，貼紙沒存到'); return; }
      TL.update(function (s) { s.stickers = (s.stickers || []).filter(function (x) { return x.id !== id; }); s.stickers.push({ id: id, n: (name || '我的貼紙').slice(0, 8), at: Date.now() }); });
      App.toast('做好一張貼紙了'); App.sfx('stamp');
    } else {
      var m = document.createElement('canvas'); m.width = c.ink.width; m.height = c.ink.height; var g = m.getContext('2d'); g.drawImage(c.bg, 0, 0); g.drawImage(c.ink, 0, 0);
      var pid = c.id || TL.uid(); if (!App.lsSet(App.imgKey('page-' + pid), m.toDataURL('image/jpeg', 0.86))) { App.toast('這台裝置的空間不夠，畫布沒存到。可以先刪掉舊的畫布'); return; }
      try { App.lsSet(App.imgKey('pageink-' + pid), c.ink.toDataURL('image/png')); } catch (e) { /* 只存得下合成圖就算了 */ }
      TL.update(function (s) { var ex = s.pages.filter(function (x) { return x.id === pid; })[0]; if (ex) { ex.t = name.slice(0, 16) || ex.t; ex.paper = c.paper; ex.at = Date.now(); } else s.pages.unshift({ id: pid, k: today(), t: name.slice(0, 16) || md(today()) + ' 的手帳', src: 'canvas', paper: c.paper, at: Date.now() }); });
      App.toast('存進手帳了'); App.sfx('page');
    }
    CV = null; App.closeSheet();
  }
  function loadInto(c, url, cb) { if (!url) { if (cb) cb(); return; } var im = new Image(); im.onload = function () { c.ink.getContext('2d').drawImage(im, 0, 0, c.ink.width, c.ink.height); if (cb) cb(); }; im.src = url; }

  // ---------- 年度回顧 ----------
  function years(s) { var Y = {}; Object.keys(s.days).forEach(function (k) { Y[k.slice(0, 4)] = 1; }); Y[String(new Date().getFullYear())] = 1; return Object.keys(Y).sort().reverse(); }
  function review(s, y) {
    var o = { y: y, m: 0, n: 0, d: 0, mon: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], c: {}, best: ['', 0], run: 0, tasks: 0, moods: {}, boss: [], badges: 0, slot: SLOT.map(function () { return 0; }) };
    var ks = Object.keys(s.days).filter(function (k) { return k.indexOf(y) === 0; }).sort(), run = 0, prev = '';
    ks.forEach(function (k) {
      var d = s.days[k]; o.m += d.m || 0; o.n += d.n || 0; o.mon[+k.slice(5, 7) - 1] += d.m || 0; var c = d.c || {}; for (var x in c) o.c[x] = (o.c[x] || 0) + c[x];
      if (d.m > o.best[1]) o.best = [k, d.m];
      if (d.m > 0) { o.d++; run = prev && TL.addDays(prev, 1) === k ? run + 1 : 1; prev = k; o.run = Math.max(o.run, run); }
    });
    Object.keys(s.tdone).forEach(function (k) { if (k.indexOf(y) === 0) o.tasks += s.tdone[k] || 0; });
    Object.keys(s.mood).forEach(function (k) { var f = (s.mood[k] || {}).f; if (k.indexOf(y) === 0 && f) o.moods[f] = (o.moods[f] || 0) + 1; });
    o.boss = TL.MONTHS.map(function (M, i) { return !!s.monDone[y + '-' + p2(i + 1)]; });
    Object.keys(s.me.badges).forEach(function (b) { if (new Date(s.me.badges[b]).getFullYear() === +y) o.badges++; });
    s.log.forEach(function (x) { if (new Date(x.s).getFullYear() === +y) o.slot[slotOf(new Date(x.s).getHours())] += x.m || 0; });
    var bm = o.mon.indexOf(Math.max.apply(null, o.mon)), tc = Object.keys(o.c).sort(function (a, b) { return o.c[b] - o.c[a]; })[0], ts = o.slot.indexOf(Math.max.apply(null, o.slot));
    o.bestMon = o.mon[bm] > 0 ? bm + 1 : 0; o.topCat = tc ? catOf(tc) : null; o.topSlot = o.slot[ts] > 0 ? SLOT[ts][0] : '';
    o.topMood = Object.keys(o.moods).sort(function (a, b) { return o.moods[b] - o.moods[a]; })[0] || '';
    return o;
  }
  function vYear() {
    var s = st(), Y = years(s); if (!U.yr || Y.indexOf(String(U.yr)) < 0) U.yr = +Y[0];
    var o = review(s, String(U.yr)), mx = Math.max.apply(null, o.mon), mo = Object.keys(o.moods).sort(function (a, b) { return o.moods[b] - o.moods[a]; });
    return (Y.length > 1 ? sub(Y.map(function (y) { return [y, y + ' 年']; }), 'bYr', String(U.yr)) : '') +
      '<section class="tl-card tl-yrhero"><small>' + o.y + ' 年度回顧</small><b>' + (o.m >= 60 ? Math.floor(o.m / 60) + '<em>小時</em>' : '') + Math.round(o.m % 60) + '<em>分</em></b><p>' + (o.m ? '這一年你專注了 ' + o.n + ' 次，有 ' + o.d + ' 天和自己約好的時間都沒有缺席。' : '這一年還沒有專注紀錄，從今天開始也很好。') + '</p>' +
        bars(o.mon.map(function (m, i) { return [String(i + 1), m, String(new Date().getFullYear()) === o.y && i === new Date().getMonth()]; }), mx) + '</section>' +
      '<section class="tl-card"><div class="tl-nums">' +
        '<div><b>' + (o.best[0] ? md(o.best[0]) : '—') + '</b><small>最專注的一天' + (o.best[1] ? ' · ' + hm(o.best[1]) : '') + '</small></div>' +
        '<div><b>' + (o.bestMon ? o.bestMon + ' 月' : '—') + '</b><small>最專注的月份</small></div>' +
        '<div><b>' + (o.topCat ? o.topCat[1] : '—') + '</b><small>最常專注的分類</small></div>' +
        '<div><b>' + (o.topSlot || '—') + '</b><small>最常專注的時段</small></div>' +
        '<div><b>' + o.run + ' 天</b><small>最長連續專注</small></div>' +
        '<div><b>' + o.tasks + ' 個</b><small>完成的待辦</small></div></div></section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('pal') + '這一年做了什麼</b></div>' + catBlock(o.c) + '</section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('gift') + '每月活動</b><small>' + o.boss.filter(Boolean).length + ' / 12 · 徽章 +' + o.badges + '</small></div><div class="tl-yrboss">' + TL.MONTHS.map(function (M, i) { return '<span class="' + (o.boss[i] ? 'on' : '') + '" title="' + esc(M[0]) + '">' + A.boss(i, M[2]) + '<small>' + (i + 1) + '月</small></span>'; }).join('') + '</div></section>' +
      '<section class="tl-card"><div class="tl-h"><b>' + svg('mood') + '心情</b><small>記錄了 ' + sum(mo.map(function (k) { return o.moods[k]; })) + ' 天</small></div>' + (mo.length ? '<div class="tl-yrmood">' + mo.map(function (k) { var M = moodOf(k); return M ? '<span>' + A.mood(k) + '<b>' + o.moods[k] + '</b><small>' + M[1] + '</small></span>' : ''; }).join('') + '</div>' : '<p class="tl-note">在「日記」記錄心情，回顧時就會看到這一年的心情地圖。</p>') + '</section>' +
      '<button type="button" class="tl-btn wide" data-a="bYrPng">' + svg('img') + '存成一張回顧圖片</button>';
  }
  function yearPng() {
    var s = st(), o = review(s, String(U.yr || new Date().getFullYear())), W0 = 720, H0 = 1080, c = document.createElement('canvas'); c.width = W0; c.height = H0;
    var g = c.getContext('2d'), cs = getComputedStyle(document.getElementById('tlroot') || document.body), acc = (cs.getPropertyValue('--acc') || '#8FA98B').trim() || '#8FA98B', F = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
    var gr = g.createLinearGradient(0, 0, 0, H0); gr.addColorStop(0, '#FFF8EE'); gr.addColorStop(1, '#F3E7DA'); g.fillStyle = gr; g.fillRect(0, 0, W0, H0);
    g.fillStyle = '#6B5646'; g.textAlign = 'center'; g.font = '600 30px ' + F; g.fillText('時光研究所 · ' + o.y + ' 年度回顧', W0 / 2, 90);
    g.font = '700 120px ' + F; g.fillStyle = acc; g.fillText(String(Math.floor(o.m / 60)), W0 / 2 - 40, 250); g.font = '600 34px ' + F; g.fillStyle = '#6B5646'; g.textAlign = 'left'; g.fillText('小時', W0 / 2 + 30 + (String(Math.floor(o.m / 60)).length - 1) * 30, 250);
    g.textAlign = 'center'; g.font = '26px ' + F; g.fillText('專注 ' + o.n + ' 次 · ' + o.d + ' 天 · 最長連續 ' + o.run + ' 天', W0 / 2, 310);
    var mx = Math.max(30, Math.max.apply(null, o.mon)), bw = 36, gap = 14, x0 = (W0 - (bw * 12 + gap * 11)) / 2;
    o.mon.forEach(function (m, i) { var h = m / mx * 220, x = x0 + i * (bw + gap); g.fillStyle = 'rgba(107,86,70,.1)'; g.beginPath(); g.roundRect ? g.roundRect(x, 380, bw, 220, 10) : g.rect(x, 380, bw, 220); g.fill(); g.fillStyle = acc; g.beginPath(); g.roundRect ? g.roundRect(x, 600 - h, bw, Math.max(2, h), 10) : g.rect(x, 600 - h, bw, Math.max(2, h)); g.fill(); g.fillStyle = '#8A7666'; g.font = '20px ' + F; g.fillText(String(i + 1), x + bw / 2, 630); });
    var rows = [['最專注的一天', o.best[0] ? md(o.best[0]) + '（' + hm(o.best[1]) + '）' : '—'], ['最專注的月份', o.bestMon ? o.bestMon + ' 月' : '—'], ['最常專注的分類', o.topCat ? o.topCat[1] : '—'], ['最常專注的時段', o.topSlot || '—'], ['完成的待辦', o.tasks + ' 個'], ['完成的每月活動', o.boss.filter(Boolean).length + ' / 12'], ['最常有的心情', o.topMood && moodOf(o.topMood) ? moodOf(o.topMood)[1] : '—']];
    rows.forEach(function (r, i) { var y = 700 + i * 46; g.textAlign = 'left'; g.fillStyle = '#8A7666'; g.font = '24px ' + F; g.fillText(r[0], 110, y); g.textAlign = 'right'; g.fillStyle = '#4A3A30'; g.font = '600 26px ' + F; g.fillText(r[1], W0 - 110, y); });
    g.textAlign = 'center'; g.fillStyle = '#A08E7E'; g.font = '20px ' + F; g.fillText((s.me.name || '研究員') + ' · 餘溫 WARMTH OS', W0 / 2, H0 - 40);
    var a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = '時光研究所-' + o.y + '-年度回顧.png'; document.body.appendChild(a); a.click(); a.remove(); App.toast('回顧圖片存好了');
  }

  // ---------- 外框 ----------
  function vBook() {
    var b = App.S.bsub, fn = { stat: vStat, diary: vDiary, cal: vCal, plan: vPlan, craft: vCraft, year: vYear }[b] || vStat;
    return '<div class="tl-gsub c6" role="tablist">' + BSUB.map(function (x) { return '<button type="button" role="tab" data-a="bsub" data-k="' + x[0] + '" aria-selected="' + (b === x[0]) + '">' + svg(x[2]) + '<span>' + x[1] + '</span></button>'; }).join('') + '</div>' + fn();
  }
  App.view('book', vBook);

  function evNew(k) { U.ev = { isNew: true, id: TL.uid(), t: '', d: k || today(), tm: '', c: 0 }; App.openSheet(evSheet); }
  function exNew(kind) {
    var d = kind === 'jlpt' ? nextJlpt() : TL.addDays(today(), 60);
    U.ex = { isNew: true, id: TL.uid(), n: kind === 'jlpt' ? 'JLPT N2' : kind === 'topik' ? 'TOPIK II' : '', d: d, tpl: kind === 'jlpt' ? 'jlpt-n2' : kind === 'topik' ? 'topik-2' : '', cat: kind === 'custom' ? '' : 'lang', at: Date.now() };
    App.openSheet(exSheet);
  }
  App.on({
    bsub: function (el, k) { App.S.bsub = k; App.lsSet('warmth.timelab.bsub', k); var v = document.getElementById('tlview'); if (v) v.scrollTop = 0; App.render(); },
    bPer: function (el, k) { U.per = k; App.render(); },
    bTitle: function (el, k) { TL.act('title', st().me.title === k ? '' : k); },
    bdgInfo: function (el, k) { var b = TL.find(TL.BADGES, k), t = st().me.badges[k]; if (b) App.toast(b[1] + '：' + b[2] + (t ? '（' + new Date(t).toLocaleDateString('zh-TW') + ' 得到）' : '')); },
    bCsv: function () { if (!st().log.length) { App.toast('還沒有專注紀錄'); return; } App.download('時光研究所-專注紀錄-' + today() + '.csv', csv()); },
    bMood: function (el, k, v, d) {
      var day = el.getAttribute('data-d') || today(), cur = st().mood[day] || {}, ta = document.querySelector('[data-i="moodT"][data-k="' + day + '"]'), t = ta ? ta.value : cur.t || '';
      var off = cur.f === k; TL.act('mood', { k: day, f: off ? '' : k, t: t }); App.sfx(off ? 'tap' : 'stamp'); App.buzz(8);
      if (!off) { var M = moodOf(k); App.toast('記下了：' + (M ? M[1] : '')); }
    },
    bNote: function (el, k) { App.noteSheet(k); },
    bDcat: function (el, k) { U.dcat = k; U.dlim = 14; App.render(); },
    bMore: function () { U.dlim += 14; App.render(); },
    bMon: function (el, k, v, d) { var n = +el.getAttribute('data-d'); if (!n) U.cm = TL.monKey(); else { var mk = curMonth(), dt = new Date(+mk.slice(0, 4), +mk.slice(5) - 1 + n, 1); U.cm = dt.getFullYear() + '-' + p2(dt.getMonth() + 1); } App.render(); },
    bDay: function (el, k) { App.openSheet(function () { return daySheet(k); }); },
    bRest: function (el, k) { var r = TL.act('rest', k); if (!r.ev.some(function (e) { return e.k === 'err'; })) App.toast(r.s.rest[k] ? '排成休息日了，連續天數不會斷' : '取消休息日'); },
    bEvNew: function (el, k) { evNew(k); },
    bEv: function (el, k) { var e = st().events.filter(function (x) { return x.id === k; })[0]; if (!e) return; U.ev = Object.assign({}, e); App.openSheet(evSheet); },
    bEvC: function (el, k) { readEv(); U.ev.c = +k; App.paintSheet(); },
    bEvSave: function () {
      readEv(); var e = U.ev; if (!e) return; if (!e.t) { App.toast('先幫事件取個名字'); return; } if (!/^\d{4}-\d{2}-\d{2}$/.test(e.d)) { App.toast('日期看不懂'); return; }
      var o = { id: e.id, t: e.t, d: e.d, tm: e.tm || '', c: e.c || 0 };
      TL.update(function (s) { s.events = s.events.filter(function (x) { return x.id !== o.id; }); s.events.push(o); s.events.sort(function (a, b) { return (a.d + (a.tm || '')).localeCompare(b.d + (b.tm || '')); }); if (s.events.length > 400) s.events = s.events.slice(-400); });
      U.ev = null; App.closeSheet(); App.toast('事件存好了');
    },
    bEvDel: function () { var e = U.ev; if (!e || !confirm('刪除「' + e.t + '」？')) return; TL.update(function (s) { s.events = s.events.filter(function (x) { return x.id !== e.id; }); }); U.ev = null; App.closeSheet(); },
    bExNew: function (el, k) { exNew(k); },
    bExEdit: function (el, k) { var e = st().exams.filter(function (x) { return x.id === k; })[0]; if (!e) return; U.ex = Object.assign({}, e); App.openSheet(exSheet); },
    bExTpl: function (el, k) { readEx(); U.ex.tpl = k; var t = TL.find(TL.EXAMS, k); if (t && (!U.ex.n || /^(JLPT|TOPIK|多益|雅思)/.test(U.ex.n))) U.ex.n = t[1]; App.paintSheet(); },
    bExCat: function (el, k) { readEx(); U.ex.cat = k; App.paintSheet(); },
    bExSave: function () {
      readEx(); var e = U.ex; if (!e) return; if (!e.n) { App.toast('先寫上考試名稱'); return; } if (!/^\d{4}-\d{2}-\d{2}$/.test(e.d)) { App.toast('日期看不懂'); return; }
      var o = { id: e.id, n: e.n, d: e.d, tpl: e.tpl || '', cat: e.cat || '', at: e.at || Date.now() };
      TL.update(function (s) { s.exams = s.exams.filter(function (x) { return x.id !== o.id; }); s.exams.push(o); s.exams = s.exams.slice(-20); });
      U.ex = null; App.closeSheet(); App.toast('考試倒數存好了');
    },
    bExDel: function () { var e = U.ex; if (!e || !confirm('刪除「' + e.n + '」的倒數？')) return; TL.update(function (s) { s.exams = s.exams.filter(function (x) { return x.id !== e.id; }); }); U.ex = null; App.closeSheet(); },
    bExMock: function (el, k) {
      var e = st().exams.filter(function (x) { return x.id === k; })[0]; if (!e || !e.tpl) return;
      if (!App.isIdle(st().t) && !confirm('現在有計時在跑，要換成考試模擬嗎？')) return;
      TL.update(function (s) { s.cfg.exam = e.tpl; }); if (st().t && !App.isIdle(st().t)) TL.act('stop');
      App.go('focus'); App.startFocus({ mode: 'exam', cat: e.cat || 'lang', label: e.n + ' 模擬' });
    },
    bPlNew: function () { U.pl = { isNew: true, id: TL.uid(), t: '', from: today(), to: TL.addDays(today(), 30), goal: 10, cat: '', items: [] }; App.openSheet(plSheet); },
    bPlEdit: function (el, k) { var p = st().plans.filter(function (x) { return x.id === k; })[0]; if (!p) return; U.pl = JSON.parse(JSON.stringify(p)); App.openSheet(plSheet); },
    bPlGoal: function (el, k, v, d) { readPl(); U.pl.goal = TL.clamp((U.pl.goal || 0) + (+el.getAttribute('data-d') || 0) * (U.pl.goal >= 20 ? 5 : 1), 0, 500); App.paintSheet(); },
    bPlCat: function (el, k) { readPl(); U.pl.cat = k; App.paintSheet(); },
    bPlAddItem: function () { readPl(); var el = document.querySelector('#tlsheet [data-i="plItem"]'), t = el ? el.value.trim() : ''; if (!t) return; U.pl.items = (U.pl.items || []).concat([{ id: TL.uid(), t: t.slice(0, 40), done: false }]).slice(0, 30); if (el) el.value = ''; App.paintSheet(); var n = document.querySelector('#tlsheet [data-i="plItem"]'); if (n) n.focus(); },
    bPlDelItem: function (el, k) { readPl(); U.pl.items.splice(+k, 1); App.paintSheet(); },
    bPlSave: function () {
      readPl(); var p = U.pl; if (!p) return; if (!p.t) { App.toast('先幫計畫取個名字'); return; } if (p.to && p.from && p.to < p.from) { App.toast('結束日期比開始還早'); return; }
      var o = { id: p.id, t: p.t, from: p.from || today(), to: p.to || '', goal: p.goal || 0, cat: p.cat || '', items: p.items || [] };
      TL.update(function (s) { var i = s.plans.map(function (x) { return x.id; }).indexOf(o.id); if (i >= 0) s.plans[i] = o; else s.plans.unshift(o); s.plans = s.plans.slice(0, 30); });
      U.pl = null; App.closeSheet(); App.toast('學習計畫存好了');
    },
    bPlDel: function () { var p = U.pl; if (!p || !confirm('刪除「' + p.t + '」？')) return; TL.update(function (s) { s.plans = s.plans.filter(function (x) { return x.id !== p.id; }); }); U.pl = null; App.closeSheet(); },
    bPlItem: function (el, k) { var it = el.getAttribute('data-d'); TL.update(function (s) { s.plans.forEach(function (p) { if (p.id === k) (p.items || []).forEach(function (x) { if (x.id === it) x.done = !x.done; }); }); }); App.sfx('stamp'); },
    bPage: function (el, k) { App.openSheet(function () { return pageSheet(k); }); },
    bPageDel: function (el, k) { if (!confirm('刪除這則筆記？')) return; TL.update(function (s) { s.pages = s.pages.filter(function (x) { return x.id !== k; }); }); App.closeSheet(); },
    bPageCopy: function (el, k) { var x = st().pages.filter(function (p) { return p.id === k; })[0]; if (!x) return; try { navigator.clipboard.writeText((x.t ? x.t + '\n\n' : '') + (x.body || '')).then(function () { App.toast('複製好了'); }, function () { App.toast('這個瀏覽器不讓複製'); }); } catch (e) { App.toast('這個瀏覽器不讓複製'); } },
    bAcGo: function () { if (App.W && App.W.go) App.W.go('Academy'); else location.href = 'Academy.html'; },
    bAcFocus: function () { App.go('focus'); if (!App.isIdle(st().t)) { App.toast('現在已經在計時了'); return; } App.startFocus({ mode: 'classic', cat: 'lang', label: '語伴學院' }); },
    bAcTask: function (el, k) {
      var n = +el.getAttribute('data-d') || 0, t = '語伴學院：複習 ' + n + ' 個' + (ACL[k] || '') + '單字', td = today();
      if (st().tasks.some(function (x) { return !x.arch && x.t.indexOf('語伴學院：複習') === 0 && x.t.indexOf(ACL[k] || '') > 0 && (x.due === td || x.at >= TL.keyTime(td)); })) { App.toast('今天已經有這個複習任務了'); return; }
      TL.update(function (s) { s.tasks.unshift({ id: TL.uid(), t: t, cat: 'lang', min: Math.max(5, Math.min(30, Math.ceil(n / 4))), rep: 'once', pri: 0, sub: [], done: {}, doneAt: 0, at: Date.now(), arch: false, due: td }); });
      App.toast('加到今天的任務了'); App.sfx('stamp');
    },
    bStk: function (el, k) { var x = TL.find(TL.STICKERS, k); if (!x) return; App.toast(!x[2] || TL.owns(st(), k) ? '「' + x[1] + '」：在專注紀錄和畫布上都能貼' : '「' + x[1] + '」：' + x[2] + ' 月活動進度到 100 就會得到'); },
    bMyStk: function (el, k) {
      var x = (st().stickers || []).filter(function (y) { return y.id === k; })[0]; if (!x) return;
      if (confirm('刪除自製貼紙「' + x.n + '」？已經貼上的地方會變成空白。')) { App.lsSet(App.imgKey('stk-' + k), null); TL.update(function (s) { s.stickers = (s.stickers || []).filter(function (y) { return y.id !== k; }); }); }
    },
    bStkNew: function () { if ((st().stickers || []).length >= 24) { App.toast('自製貼紙最多 24 張，先刪掉一張再做'); return; } CV = cvMake('stk', 240, 240); App.openSheet(stkSheet, 'cv'); },
    bStkImg: function () {
      if ((st().stickers || []).length >= 24) { App.toast('自製貼紙最多 24 張，先刪掉一張再做'); return; }
      App.pickImage(240, function (u) { CV = cvMake('stk', 240, 240); var im = new Image(); im.onload = function () { var g = CV.ink.getContext('2d'), r = Math.min(240 / im.width, 240 / im.height), w = im.width * r, h = im.height * r; g.drawImage(im, (240 - w) / 2, (240 - h) / 2, w, h); }; im.src = u; App.openSheet(stkSheet, 'cv'); }, true);
    },
    bPgNew: function () { CV = cvMake('page', 360, 480); paper(CV); App.openSheet(pgSheet, 'cv'); },
    bPgOpen: function (el, k) {
      var x = st().pages.filter(function (p) { return p.id === k; })[0]; if (!x) return;
      CV = cvMake('page', 360, 480); CV.id = k; CV.name = x.t; CV.paper = x.paper || 'plain'; paper(CV);
      var inkU = App.ls(App.imgKey('pageink-' + k), ''); if (inkU) loadInto(CV, inkU); else { CV.paper = 'plain'; paper(CV); loadInto(CV, App.ls(App.imgKey('page-' + k), '')); }
      App.openSheet(pgSheet, 'cv');
    },
    cvTool: function (el, k) { if (!CV) return; CV.tool = k; if (k === 'stamp' && !CV.stamp) { var o = TL.STICKERS.filter(function (x) { return !x[2] || TL.owns(st(), x[0]); })[0]; CV.stamp = o ? o[0] : 'heart'; } keepName(); App.paintSheet(); },
    cvColor: function (el, k) { if (!CV) return; CV.color = k; keepName(); App.paintSheet(); },
    cvSize: function (el, k, v) { if (!CV) return; CV.size = +el.getAttribute('data-v') || 4; keepName(); App.paintSheet(); },
    cvStamp: function (el, k) { if (!CV) return; CV.stamp = k; keepName(); App.paintSheet(); },
    cvPaper: function (el, k, v) { if (!CV) return; CV.paper = el.getAttribute('data-v') || 'plain'; paper(CV); keepName(); App.paintSheet(); },
    cvUndo: function () { if (!CV || !CV.undo.length) return; CV.ink.getContext('2d').putImageData(CV.undo.pop(), 0, 0); },
    cvClear: function () { if (!CV) return; var g = CV.ink.getContext('2d'); try { CV.undo.push(g.getImageData(0, 0, CV.ink.width, CV.ink.height)); } catch (e) { /* 略過 */ } g.clearRect(0, 0, CV.ink.width, CV.ink.height); },
    cvSave: cvSave,
    cvDel: function () { var c = CV; if (!c || !c.id || !confirm('刪除這一頁？')) return; App.lsSet(App.imgKey('page-' + c.id), null); App.lsSet(App.imgKey('pageink-' + c.id), null); TL.update(function (s) { s.pages = s.pages.filter(function (x) { return x.id !== c.id; }); }); CV = null; App.closeSheet(); },
    bYr: function (el, k) { U.yr = +k; App.render(); },
    bYrPng: function () { try { yearPng(); } catch (e) { App.toast('圖片做不出來：' + (e && e.message || e)); } }
  });
  function keepName() { var el = document.querySelector('#tlsheet [data-i="cvName"]'); if (el && CV) CV.name = el.value; }
  ['bMood', 'bPlItem', 'bAcTask'].forEach(function (k) { App.acts[k].quiet = true; });
  App.change({
    moodT: function (el) { var k = el.getAttribute('data-k') || today(), v = el.value; setTimeout(function () { var cur = st().mood[k] || {}; if ((cur.t || '') === v) return; TL.act('mood', { k: k, f: cur.f || '', t: v }); }, 0); }
  });
  App.enter({ plItem: function () { App.acts.bPlAddItem(); } });
  App.hook('sheetClose', function () { CV = null; });
})();
