/* 情侶空間「我們」分頁（os/Couple.html；由 couple.js 呼叫 window.CoupleUs(工具) 接上）
 * 首頁是今天的幾張卡片，點進去是各自的畫面：
 *   日子：在一起的日子可以改；第 100／200／300… 天和週年自己排進來，也能加自己的紀念日，每個都有倒數
 *   心情：你和 TA 今天的心情（八種小圖＋一句話）、一週、月曆，點一天看兩個人寫的
 *   每日一問：一天一題，兩個人都回答後才看得到對方寫的；以前的題目收在下面
 *   約定：你們的約法三章（最多十條），TA 在聊天裡記得
 *   兌換券：TA 送你的可以撕下使用（會在聊天裡說一聲，TA 會回）；你也可以做給 TA
 *   信箱：你寫信，TA 過幾個小時才回
 * TA 寫的東西都是後端請模型用 TA 的口吻寫的；沒有模型時這裡只會寫「還沒寫」，不會自己編。
 * 天數、倒數都是後端算好的（sp.dates），這裡不拿裝置的時鐘算日子。 */
(function () {
  'use strict';
  window.CoupleUs = function (C) {
    var S = C.S, ART = C.ART, esc = C.esc, IC = C.IC, sheet = C.sheet;
    S.us = { day: '', month: '', wallet: 'me', open: '', mood: null, edit: null };
    function $(s, r) { return (r || document).querySelector(s); }
    function ic(d) { return '<svg class="us-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
    var I = {
      chev: 'M9 6l6 6-6 6', prev: 'M15 6l-6 6 6 6',
      cal: 'M5 6.5h14v13H5zM5 10.5h14M9 4v4M15 4v4',
      vow: 'M7 4h10v16l-5-3.6L7 20zM10 9.5l1.6 1.6 2.8-3',
      ticket: 'M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v2.6a1.4 1.4 0 0 0 0 2.8V16a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-2.6a1.4 1.4 0 0 0 0-2.8zM14.5 8.5v1.2M14.5 11.4v1.2M14.5 14.3v1.2',
      mail: 'M4 6.5h16v11H4zM4.5 7l7.5 6 7.5-6',
      send: 'M5 12h13M13 6.5l5.5 5.5-5.5 5.5',
      quill: 'M5 19c1-7 5-12 14-14-1 8-6 12-12 12.5M5 19l5-6',
      chat: 'M5 5.5h14v10.5h-7.5L7 19.5V16H5z'
    };
    // ---------- 日期（只做字串換算；「今天」是後端給的 sp.dates.today） ----------
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function dn(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; }
    function ds(n) { var d = new Date(n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
    function wd(s) { return '日一二三四五六'.charAt(new Date(dn(s) * 864e5).getUTCDay()); }
    function dots(s) { var p = String(s).split('-'); return p[0] + '.' + +p[1] + '.' + +p[2]; }
    function mdd(s) { var p = String(s).split('-'); return +p[1] + '.' + +p[2]; }
    function zh(s) { var p = String(s).split('-'); return +p[1] + ' 月 ' + +p[2] + ' 日'; }
    function stamp(t) { var d = new Date(t); return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(); }
    function clock(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    function leaf(date) { var p = String(date).split('-'); return '<time class="us-leaf" datetime="' + esc(date) + '"><b class="wk-num">' + +p[1] + '/' + +p[2] + '</b><small class="wk-num">' + esc(p[0]) + '</small></time>'; }
    function dBadge(n, hot) { return '<em class="us-d wk-num' + (hot ? ' hot' : '') + '">' + (n === 0 ? '今天' : 'D-' + n) + '</em>'; }
    function inWords(n) { return n === 0 ? '就是今天' : '還有 ' + n + ' 天'; }
    function noAI(sp, what) { return '<p class="us-noai">現在沒有接上 AI 服務，' + esc(sp.name) + ' 沒辦法自己' + what + '。接上之後 TA 才會寫，這裡不會替 TA 編。</p>'; }
    function head(t, more) { return '<span class="us-ch"><b>' + t + '</b>' + (more ? '<span class="us-more">' + more + ic(I.chev) + '</span>' : '') + '</span>'; }

    // ---------- 首頁 ----------
    function moodSide(sp, who, m) {
      var name = who === 'ta' ? sp.name : '你';
      if (m) return '<i class="us-mi">' + ART.mood(m.mood) + '</i><span class="us-st"><small>' + esc(name) + '・' + esc(ART.moodName(m.mood)) + '</small><b>' + (m.line ? esc(m.line) : '<span class="q">沒有多寫什麼</span>') + '</b></span>';
      var none = who === 'me' ? '寫下心情' : sp.writing ? '正在寫…' : '今天還沒寫';
      return '<i class="us-mi none" aria-hidden="true"></i><span class="us-st"><small>' + esc(name) + '</small><b class="q">' + none + '</b></span>';
    }
    function weekHTML(sp, sel) {
      var md = sp.mood, tn = dn(md.today), h = '<div class="us-week" role="group" aria-label="最近七天的心情">';
      for (var i = 6; i >= 0; i--) {
        var d = ds(tn - i), e = md.days[d] || {};
        h += '<button type="button" data-a="us-day" data-d="' + d + '"' + (sel === d ? ' aria-current="date"' : '') + ' aria-label="' + zh(d) + '星期' + wd(d) + '，' + esc(sp.name) + (e.ta ? '：' + ART.moodName(e.ta.mood) : '沒寫') + '，你' + (e.me ? '：' + ART.moodName(e.me.mood) : '沒寫') + '">' +
          '<small>' + (i === 0 ? '今天' : wd(d)) + '</small><b class="wk-num">' + +d.slice(8) + '</b><span class="us-marks"><i class="ta' + (e.ta ? ' on' : '') + '"></i><i class="me' + (e.me ? ' on' : '') + '"></i></span></button>';
      }
      return h + '</div>';
    }
    function hub(sp) {
      var d = sp.dates, nx = d.upcoming[0], md = sp.mood, td = md.days[md.today] || {}, qa = sp.qa.today, h = '<div class="us-hub">';
      // 日子
      if (nx) h += '<button type="button" class="us-card us-tap" data-a="us-go" data-t="dates" aria-label="日子。下一個：' + esc(nx.title) + '，' + inWords(nx.in) + '">' + head('日子', '全部') +
        '<span class="us-drow">' + leaf(nx.date) + '<span class="us-dt"><b>' + esc(nx.title) + '</b><small>星期' + wd(nx.date) + '</small></span>' + dBadge(nx.in, true) + '</span></button>';
      // 心情
      h += '<section class="us-card" aria-label="今天的心情"><button type="button" class="us-chb" data-a="us-go" data-t="mood">' + head('今天的心情', '月曆') + '</button>' +
        '<div class="us-duo"><div class="us-side">' + moodSide(sp, 'ta', td.ta) + '</div><button type="button" class="us-side" data-a="us-mood-edit" aria-label="' + (td.me ? '改今天的心情' : '寫下今天的心情') + '">' + moodSide(sp, 'me', td.me) + '</button></div>' +
        weekHTML(sp, '') + '</section>';
      // 每日一問
      var both = qa.me && qa.ta;
      h += '<section class="us-card us-qac" aria-label="每日一問"><span class="us-ch"><b>每日一問</b><small class="wk-num">' + mdd(qa.day) + '</small></span><p class="us-q">' + esc(qa.q) + '</p>' +
        '<p class="us-qs"><span class="' + (qa.taDone ? 'on' : '') + '">' + esc(sp.name) + (qa.taDone ? ' 寫好了' : sp.writing ? ' 正在寫' : ' 還沒回答') + '</span><span class="' + (qa.me ? 'on' : '') + '">你' + (qa.me ? '回答了' : '還沒回答') + '</span></p>' +
        '<button type="button" class="' + (qa.me ? 'cp-ghost' : 'cp-btn') + ' wide" data-a="us-go" data-t="qa">' + (both ? '看兩個人的回答' : qa.me ? '看我的回答' : '去回答') + '</button></section>';
      // 約定、兌換券、信箱
      var mine = sp.vouchers.filter(function (v) { return v.from === 'ta' && v.state === 'new'; }).length;
      h += '<div class="us-tiles">' +
        tile('vows', I.vow, '約定', sp.vows.length ? sp.vows.length + ' 條' : '還沒有') +
        tile('vouchers', I.ticket, '兌換券', mine ? mine + ' 張可以用' : sp.vouchers.length ? '券夾' : '還沒有') +
        tile('letters', I.mail, '信箱', sp.unread ? sp.unread + ' 封新的' : sp.letters.length ? sp.letters.length + ' 封' : '還沒有信', sp.unread) + '</div>';
      return h + '</div>';
    }
    function tile(t, icon, name, sub, dot) { return '<button type="button" class="us-tile" data-a="us-go" data-t="' + t + '"><i>' + ic(icon) + (dot ? '<em class="us-dot" aria-hidden="true"></em>' : '') + '</i><b>' + name + '</b><small>' + esc(sub) + '</small></button>'; }

    // ---------- 日子 ----------
    function dateRow(x, hot, past) {
      var inner = leaf(x.date) + '<span class="us-dt"><b>' + esc(x.title) + (x.kind === 'user' && x.yearly ? '<i class="us-tag">每年</i>' : '') + '</b><small>' + dots(x.date) + '・星期' + wd(x.date) + '</small></span>' +
        (past ? '<em class="us-ago wk-num">' + (x.ago === 0 ? '今天' : x.ago + ' 天前') + '</em>' : dBadge(x.in, hot));
      return x.kind === 'user' ? '<li><button type="button" class="us-drow" data-a="us-date-edit" data-id="' + esc(x.id) + '" aria-label="' + esc(x.title) + '，' + (past ? x.ago + ' 天前' : inWords(x.in)) + '，點一下編輯">' + inner + '</button></li>' : '<li><span class="us-drow">' + inner + '</span></li>';
    }
    function datesHTML(sp) {
      var d = sp.dates;
      return '<section class="us-card us-startc"><span class="us-st"><small>在一起的日子</small><b class="wk-num">' + dots(d.start) + '</b><span>星期' + wd(d.start) + '・今天是第 <b class="wk-num">' + d.days + '</b> 天</span></span>' +
        '<button type="button" class="cp-ghost" data-a="us-start">' + C.svg(IC.edit) + '改日期</button></section>' +
        '<h2 class="cp-h">接下來</h2><ul class="us-list">' + d.upcoming.map(function (x, i) { return dateRow(x, i === 0, false); }).join('') + '</ul>' +
        '<button type="button" class="cp-btn wide" data-a="us-date-new">' + C.svg(IC.plus) + '加一個紀念日</button>' +
        '<h2 class="cp-h">走過的</h2><ul class="us-list">' + d.past.map(function (x) { return dateRow(x, false, true); }).join('') + '</ul>' +
        '<p class="cp-fine">第 100、200、300… 天和週年會照「在一起的日子」自己排進來。你加的紀念日點一下可以改；選「每年都過」就會一直倒數到下一次。</p>';
    }
    function startSheet(sp) {
      var d = sp.dates;
      C.openSheet('<h2 id="cpsh-t">在一起的日子</h2><p class="cp-sh-text">從哪一天開始算？改了之後，天數和第 100 天、週年這些日子都會跟著重算。</p>' +
        '<label class="cp-f" style="margin-top:14px"><span>日期</span><input class="cp-in" id="us-start" type="date" max="' + esc(d.today) + '" value="' + esc(d.start) + '"></label>' +
        '<button type="button" class="cp-btn wide" data-a="us-start-save">存起來</button>' +
        (d.auto ? '' : '<button type="button" class="cp-ghost wide" data-a="us-start-reset">改回接受邀請那天（' + dots(d.acceptDay) + '）</button>'));
    }
    function dateSheet(sp, x) {
      S.us.edit = x ? x.id : '';
      C.openSheet('<h2 id="cpsh-t">' + (x ? '編輯紀念日' : '加一個紀念日') + '</h2>' +
        '<label class="cp-f"><span>名字</span><input class="cp-in" id="us-d-title" maxlength="20" placeholder="例：第一次見面、你的生日" value="' + esc(x ? x.title : '') + '"></label>' +
        '<label class="cp-f"><span>日期</span><input class="cp-in" id="us-d-date" type="date" value="' + esc(x ? x.date : sp.dates.today) + '"></label>' +
        '<label class="cp-chk"><input type="checkbox" id="us-d-yearly"' + (x && x.yearly ? ' checked' : '') + '><span><b>每年都過</b><small>生日、紀念日這種每年都有的日子；會倒數到下一次。</small></span></label>' +
        '<button type="button" class="cp-btn wide" data-a="us-date-save">存起來</button>' +
        (x ? '<button type="button" class="cp-ghost danger wide" data-a="us-date-del">' + C.svg(IC.trash) + '<span>刪掉這個紀念日</span></button>' : ''));
    }

    // ---------- 心情 ----------
    function dayCard(sp, day) {
      var md = sp.mood, e = md.days[day] || {}, today = day === md.today, h = '<section class="us-card us-dayc" aria-live="polite"><span class="us-ch"><b>' + zh(day) + '<i>星期' + wd(day) + '</i></b>' + (today ? '<small>今天</small>' : '') + '</span>';
      function row(who, m) {
        var name = who === 'ta' ? sp.name : '你';
        if (!m) return '<div class="us-mrow"><i class="us-mi none" aria-hidden="true"></i><span class="us-st"><small>' + esc(name) + '</small><b class="q">' + (!today ? '這天沒有寫' : who === 'me' ? '還沒寫' : sp.writing ? '正在寫…' : '今天還沒寫') + '</b></span></div>';
        return '<div class="us-mrow"><i class="us-mi">' + ART.mood(m.mood) + '</i><span class="us-st"><small>' + esc(name) + '・' + esc(ART.moodName(m.mood)) + '<time class="wk-num">' + clock(m.at) + '</time></small><b>' + (m.line ? esc(m.line) : '<span class="q">沒有多寫什麼</span>') + '</b></span></div>';
      }
      h += row('ta', e.ta) + row('me', e.me);
      if (today) h += '<button type="button" class="' + (e.me ? 'cp-ghost' : 'cp-btn') + ' wide" data-a="us-mood-edit">' + (e.me ? C.svg(IC.edit) + '改一下我的心情' : C.svg(IC.plus) + '寫下今天的心情') + '</button>';
      if (today && !e.ta && !sp.model) h += noAI(sp, '寫心情');
      return h + '</section>';
    }
    function monthHTML(sp, ym) {
      var md = sp.mood, y = +ym.slice(0, 4), m = +ym.slice(5, 7), first = dn(ym + '-01'), lead = new Date(first * 864e5).getUTCDay(), len = new Date(Date.UTC(y, m, 0)).getUTCDate(), tn = dn(md.today), sel = S.us.day || md.today;
      var keys = Object.keys(md.days).sort(), minYm = (keys[0] || md.today).slice(0, 7) < sp.dates.start.slice(0, 7) ? (keys[0] || md.today).slice(0, 7) : sp.dates.start.slice(0, 7);
      if (minYm < ds(tn - 400).slice(0, 7)) minYm = ds(tn - 400).slice(0, 7);
      var h = '<section class="us-card us-cal"><header><button type="button" class="us-nav" data-a="us-month" data-m="-1" aria-label="上個月"' + (ym <= minYm ? ' aria-disabled="true"' : '') + '>' + ic(I.prev) + '</button><b class="wk-num">' + y + ' 年 ' + m + ' 月</b>' +
        '<button type="button" class="us-nav" data-a="us-month" data-m="1" aria-label="下個月"' + (ym >= md.today.slice(0, 7) ? ' aria-disabled="true"' : '') + '>' + ic(I.chev) + '</button></header><div class="us-grid" role="grid" aria-label="' + y + ' 年 ' + m + ' 月的心情">';
      '日一二三四五六'.split('').forEach(function (w) { h += '<span class="us-wd" aria-hidden="true">' + w + '</span>'; });
      for (var i = 0; i < lead; i++) h += '<span></span>';
      for (var k = 1; k <= len; k++) {
        var d = ym + '-' + pad(k), e = md.days[d] || {}, fut = first + k - 1 > tn;
        h += '<button type="button" data-a="us-day" data-d="' + d + '"' + (fut ? ' aria-disabled="true"' : '') + (d === sel ? ' aria-current="date"' : '') + (d === md.today ? ' class="today"' : '') + ' aria-label="' + zh(d) + (fut ? '' : '，' + esc(sp.name) + (e.ta ? '：' + ART.moodName(e.ta.mood) : '沒寫') + '，你' + (e.me ? '：' + ART.moodName(e.me.mood) : '沒寫')) + '"><b class="wk-num">' + k + '</b><span class="us-marks"><i class="ta' + (e.ta ? ' on' : '') + '"></i><i class="me' + (e.me ? ' on' : '') + '"></i></span></button>';
      }
      return h + '</div><p class="us-legend"><span><i class="ta on"></i>' + esc(sp.name) + '</span><span><i class="me on"></i>你</span></p></section>';
    }
    function moodHTML(sp) {
      var md = sp.mood, day = dn(S.us.day) != null && dn(S.us.day) <= dn(md.today) ? S.us.day : md.today, ym = S.us.month || day.slice(0, 7);
      return weekHTML(sp, day) + dayCard(sp, day) + monthHTML(sp, ym);
    }
    function moodSheet(sp) {
      var cur = (sp.mood.days[sp.mood.today] || {}).me;
      S.us.mood = cur ? cur.mood : 'smile';
      C.openSheet('<h2 id="cpsh-t">今天的心情</h2><div class="cp-f"><span>挑一個最接近的</span><div class="cp-moods" role="radiogroup" aria-label="心情">' + ART.moods.map(function (k) { return '<button type="button" role="radio" data-a="us-mood-pick" data-k="' + k + '" aria-checked="' + (S.us.mood === k) + '" aria-label="' + ART.moodName(k) + '">' + ART.mood(k) + '<small>' + ART.moodName(k) + '</small></button>'; }).join('') + '</div></div>' +
        '<label class="cp-f"><span>一句話<em>可以不寫</em></span><input class="cp-in" id="us-m-line" maxlength="60" placeholder="今天怎麼了" value="' + esc(cur ? cur.line : '') + '"></label>' +
        '<button type="button" class="cp-btn wide" data-a="us-mood-save">存起來</button>');
    }

    // ---------- 每日一問 ----------
    function ansHTML(sp, x, today) {
      var h = '';
      // TA 的
      h += '<div class="us-ans ta"><small>' + esc(sp.name) + (x.ta ? '<time class="wk-num">' + clock(x.ta.at) + '</time>' : '') + '</small>';
      if (x.ta) h += '<p>' + esc(x.ta.text) + '</p>';
      else if (!x.me) h += '<p class="q lock">' + C.svg(IC.lock) + (x.taDone ? '已經寫好了。你回答之後就看得到。' : today ? (sp.writing ? '正在寫…' : '還沒回答。') : '這天沒有回答。') + '</p>';
      else h += '<p class="q">' + (today ? (sp.writing ? '正在寫…' : '還沒回答。') : '這天沒有回答。') + '</p>';
      h += '</div><div class="us-ans me"><small>你' + (x.me ? '<time class="wk-num">' + clock(x.me.at) + '</time>' : '') + '</small>' + (x.me ? '<p>' + esc(x.me.text) + '</p>' : '<p class="q">' + (today ? '還沒回答。' : '這天沒有回答。') + '</p>') + '</div>';
      return h;
    }
    function qaHTML(sp) {
      var t = sp.qa.today, h = '<section class="us-card us-qat"><p class="cp-kick">Question<span class="wk-num">' + mdd(t.day) + '</span></p><h2 class="us-q big">' + esc(t.q) + '</h2>' + ansHTML(sp, t, true) +
        '<button type="button" class="' + (t.me ? 'cp-ghost' : 'cp-btn') + ' wide" data-a="us-qa-write" data-d="' + esc(t.day) + '">' + C.svg(IC.edit) + (t.me ? '改一下我的回答' : '寫下我的回答') + '</button>' +
        (!sp.model && !t.taDone ? noAI(sp, '回答') : '') + '</section><p class="cp-fine center">兩個人都回答之後，才看得到對方寫的。</p>';
      var ar = sp.qa.archive;
      if (ar.length) h += '<h2 class="cp-h">以前的題目<small class="wk-num">' + ar.length + ' 天</small></h2><ul class="us-arch">' + ar.map(function (x) {
        var open = S.us.open === x.day;
        return '<li class="us-card' + (open ? ' open' : '') + '"><button type="button" class="us-arh" data-a="us-qa-open" data-d="' + esc(x.day) + '" aria-expanded="' + open + '"><time class="wk-num">' + mdd(x.day) + '</time><b>' + esc(x.q) + '</b>' + ic(I.chev) + '</button>' +
          (open ? '<div class="us-arb">' + ansHTML(sp, x, false) + (!x.me && x.taDone ? '<button type="button" class="cp-ghost wide" data-a="us-qa-write" data-d="' + esc(x.day) + '">補上我的回答</button>' : '') + '</div>' : '') + '</li>';
      }).join('') + '</ul>';
      return h;
    }
    function qaSheet(sp, day) {
      var x = day === sp.qa.today.day ? sp.qa.today : sp.qa.archive.filter(function (a) { return a.day === day; })[0];
      if (!x) return;
      S.us.edit = day;
      C.openSheet('<p class="cp-sh-k wk-num">' + dots(x.day) + ' 的每日一問</p><h2 id="cpsh-t" class="us-q big">' + esc(x.q) + '</h2>' +
        '<label class="cp-f"><span>我的回答</span><textarea class="cp-in cp-ta" id="us-q-text" maxlength="200" placeholder="想到什麼就寫什麼" autofocus>' + esc(x.me ? x.me.text : '') + '</textarea></label>' +
        '<button type="button" class="cp-btn wide" data-a="us-qa-save">送出</button><p class="cp-fine center">' + (x.taDone ? esc(sp.name) + ' 已經寫好了，送出之後就看得到。' : '送出之後，' + esc(sp.name) + ' 寫好的時候你就看得到。') + '</p>');
    }

    // ---------- 約定 ----------
    function vowsHTML(sp) {
      var v = sp.vows, h = '<section class="us-hero"><p class="cp-kick">Our promises</p><h2>約法三章</h2><p>說好的事寫在這裡。' + esc(sp.name) + ' 都知道，聊天的時候會記得。</p></section>';
      if (v.length) h += '<ol class="us-vows us-card">' + v.map(function (x, i) {
        return '<li><i class="wk-num" aria-hidden="true">' + pad(i + 1) + '</i><p>' + esc(x.text) + '</p><button type="button" class="us-mini" data-a="us-vow-edit" data-id="' + esc(x.id) + '" aria-label="編輯第 ' + (i + 1) + ' 條約定">' + ic(IC.edit) + '</button></li>';
      }).join('') + '</ol>';
      else h += '<div class="cp-empty"><b>還沒有約定</b><p>例如「吵架不過夜」「出門要報備」「每天說一次晚安」。</p></div>';
      h += '<button type="button" class="cp-btn wide" data-a="us-vow-new"' + (v.length >= 10 ? ' aria-disabled="true"' : '') + '>' + C.svg(IC.plus) + '加一條約定</button><p class="cp-fine center">最多十條' + (v.length ? '，現在 ' + v.length + ' 條' : '') + '。</p>';
      return h;
    }
    function vowSheet(x) {
      S.us.edit = x ? x.id : '';
      C.openSheet('<h2 id="cpsh-t">' + (x ? '編輯約定' : '加一條約定') + '</h2><label class="cp-f"><span>我們說好</span><textarea class="cp-in cp-ta us-ta-s" id="us-v-text" maxlength="50" placeholder="例：吵架不過夜" autofocus>' + esc(x ? x.text : '') + '</textarea></label>' +
        '<button type="button" class="cp-btn wide" data-a="us-vow-save">存起來</button>' + (x ? '<button type="button" class="cp-ghost danger wide" data-a="us-vow-del">' + C.svg(IC.trash) + '<span>拿掉這條約定</span></button>' : ''));
    }

    // ---------- 兌換券 ----------
    function ticket(sp, v) {
      var mine = v.from === 'ta', foot = v.state === 'used' ? stamp(v.usedAt) + ' 用掉了' : v.expires ? (v.state === 'expired' ? dots(v.expires) + ' 過期了' : '到 ' + dots(v.expires) + ' 前有效') : '沒有期限';
      var body = '<small>' + (mine ? esc(sp.name) + ' 送你的' : '你送 ' + esc(sp.name) + ' 的') + '</small><b>' + esc(v.title) + '</b>' + (v.note ? '<p>' + esc(v.note) + '</p>' : '') + '<em class="wk-num">' + foot + '</em>';
      var stub = v.state === 'used' ? '<span class="us-stamp">已使用</span>' : v.state === 'expired' ? '<span class="us-stamp off">過期</span>'
        : mine ? '<button type="button" class="us-tear" data-a="us-vch-redeem" data-id="' + esc(v.id) + '" aria-label="撕下使用：' + esc(v.title) + '">撕下<br>使用</button>' : '<span class="us-hold">還沒用</span>';
      return '<li class="us-tk ' + v.state + '" id="tk-' + esc(v.id) + '">' + (mine ? '<div class="us-tkb">' + body + '</div>' : '<button type="button" class="us-tkb" data-a="us-vch-open" data-id="' + esc(v.id) + '" aria-label="' + esc(v.title) + '，點一下管理這張券">' + body + '</button>') + '<div class="us-stub">' + stub + '</div></li>';
    }
    function vouchersHTML(sp) {
      var w = S.us.wallet === 'ta' ? 'ta' : 'me', mine = sp.vouchers.filter(function (v) { return v.from === 'ta'; }), theirs = sp.vouchers.filter(function (v) { return v.from === 'me'; }), list = w === 'me' ? mine : theirs;
      var h = '<div class="cp-chips us-seg wk-cap-soft" role="group" aria-label="誰的券夾" data-wk-capsule="us-wallet"><button type="button" data-a="us-wallet" data-t="me" aria-pressed="' + (w === 'me') + '">我的<small class="wk-num">' + mine.length + '</small></button><button type="button" data-a="us-wallet" data-t="ta" aria-pressed="' + (w === 'ta') + '">' + esc(sp.name) + ' 的<small class="wk-num">' + theirs.length + '</small></button></div>';
      if (w === 'ta') h += '<button type="button" class="cp-btn wide" data-a="us-vch-new">' + C.svg(IC.plus) + '做一張給 ' + esc(sp.name) + '</button>';
      if (list.length) h += '<ul class="us-tks">' + list.map(function (v) { return ticket(sp, v); }).join('') + '</ul>';
      else h += w === 'me' ? '<div class="cp-empty"><b>還沒有收到兌換券</b><p>' + (sp.model ? esc(sp.name) + ' 想到的時候會送你一張，收到就放在這裡。' : '現在沒有接上 AI 服務，' + esc(sp.name) + ' 沒辦法自己寫券送你。') + '</p></div>'
        : '<div class="cp-empty"><b>還沒有做給 ' + esc(sp.name) + ' 的券</b><p>一次按摩、一頓晚餐、一個不問理由的擁抱…寫一張送 TA。</p></div>';
      h += '<p class="cp-fine">' + (w === 'me' ? '「撕下使用」會把這張券記成用掉，並在聊天裡告訴 ' + esc(sp.name) + '，TA 會回你。' : esc(sp.name) + ' 知道自己有這些券。TA 在聊天裡說要用的時候，點那張券記成「用掉了」。') + '</p>';
      return h;
    }
    function findV(sp, id) { return sp.vouchers.filter(function (v) { return v.id === id; })[0] || null; }
    function vchSheet(sp, v) {
      S.us.edit = v ? v.id : '';
      C.openSheet('<h2 id="cpsh-t">' + (v ? '改這張券' : '做一張給 ' + esc(sp.name)) + '</h2>' +
        '<label class="cp-f"><span>這張券可以換</span><input class="cp-in" id="us-k-title" maxlength="24" placeholder="例：一次肩頸按摩" value="' + esc(v ? v.title : '') + '"></label>' +
        '<label class="cp-f"><span>附一句話<em>可以不寫</em></span><input class="cp-in" id="us-k-note" maxlength="80" placeholder="例：累的時候拿出來用" value="' + esc(v ? v.note : '') + '"></label>' +
        '<label class="cp-f"><span>有效期限<em>不填就沒有期限</em></span><input class="cp-in" id="us-k-exp" type="date" min="' + esc(sp.dates.today) + '" value="' + esc(v && v.expires ? v.expires : '') + '"></label>' +
        '<button type="button" class="cp-btn wide" data-a="us-vch-save">' + (v ? '存起來' : '送給 ' + esc(sp.name)) + '</button>');
    }
    function vchManage(sp, v) {
      S.us.edit = v.id;
      C.openSheet('<p class="cp-sh-k">你送 ' + esc(sp.name) + ' 的兌換券</p><h2 id="cpsh-t" class="cp-sh-title">' + esc(v.title) + '</h2>' + (v.note ? '<p class="cp-sh-text">' + esc(v.note) + '</p>' : '') +
        (v.state === 'used' ? '<button type="button" class="cp-ghost wide" data-a="us-vch-used" data-v="0">改回還沒用</button>' : '<button type="button" class="cp-btn wide" data-a="us-vch-used" data-v="1">' + C.svg(IC.check) + esc(sp.name) + ' 用掉了</button><button type="button" class="cp-ghost wide" data-a="us-vch-edit">' + C.svg(IC.edit) + '改內容</button>') +
        '<button type="button" class="cp-ghost danger wide" data-a="us-vch-del">' + C.svg(IC.trash) + '<span>收回這張券</span></button>');
    }
    function redeemSheet(sp, v) {
      S.us.edit = v.id;
      C.openSheet('<p class="cp-sh-k">' + esc(sp.name) + ' 送你的兌換券</p><h2 id="cpsh-t" class="cp-sh-title">' + esc(v.title) + '</h2>' + (v.note ? '<blockquote class="us-vq">' + esc(v.note) + '</blockquote>' : '') +
        '<p class="cp-sh-text">撕下來就算用掉了，不能復原。會在聊天裡告訴 ' + esc(sp.name) + '，TA 會回你。</p>' +
        '<button type="button" class="cp-btn wide" data-a="us-vch-redeem-go">撕下使用</button><button type="button" class="cp-ghost wide" data-a="close">先留著</button>');
    }

    // ---------- 信箱 ----------
    function findL(sp, id) { return sp.letters.filter(function (l) { return l.id === id; })[0] || null; }
    function lettersHTML(sp) {
      var ls = sp.letters, wait = ls.some(function (l) { return l.from === 'me' && !l.replied; });
      var h = '<button type="button" class="cp-btn wide" data-a="us-let-new">' + C.svg(I.quill) + '寫一封信給 ' + esc(sp.name) + '</button>';
      if (wait) h += '<p class="us-wait">' + ic(I.mail) + '<span>' + (sp.model ? '信在路上。' + esc(sp.name) + ' 讀完會回信，通常要幾個小時；回了會放在這裡。' : '信收著了。現在沒有接上 AI 服務，' + esc(sp.name) + ' 還沒辦法回信；接上之後 TA 才會回，這裡不會替 TA 編。') + '</span></p>';
      if (!ls.length) return h + '<div class="cp-empty"><b>信箱是空的</b><p>有些話用信寫比較好。寫一封給 ' + esc(sp.name) + '，TA 會過一陣子再回，不是馬上。</p></div>';
      return h + '<ul class="us-lets">' + ls.map(function (l) {
        var lines = l.text.split('\n'), first = l.title || lines[0], rest = (l.title ? l.text : lines.slice(1).join(' ')).replace(/\s+/g, ' ').trim().slice(0, 80);   // 沒有標題時拿第一行當標題，下面就不再重複那一行
        return '<li><button type="button" class="us-let' + (l.read ? '' : ' unread') + ' ' + l.from + '" data-a="us-let-open" data-id="' + esc(l.id) + '"><i class="us-env" aria-hidden="true">' + ic(I.mail) + '</i><span class="us-st"><small>' + (l.from === 'ta' ? esc(sp.name) + ' 寫給你' : '你寫給 ' + esc(sp.name)) + '<time class="wk-num">' + stamp(l.createdAt) + '</time></small><b>' + esc(first) + '</b>' + (rest ? '<span>' + esc(rest) + '</span>' : '') + '</span>' + (l.read ? '' : '<em class="us-dot" role="img" aria-label="還沒讀"></em>') + '</button></li>';
      }).join('') + '</ul><p class="cp-fine center">最多留著最近的 60 封。</p>';
    }
    function letterSheet(sp, l) {
      S.us.edit = l.id;
      C.openSheet('<article class="us-paper"><p class="cp-sh-k wk-num">' + stamp(l.createdAt) + '・' + (l.from === 'ta' ? esc(sp.name) + ' 寫給你' : '你寫給 ' + esc(sp.name)) + '</p><h2 id="cpsh-t" class="cp-sh-title">' + esc(l.title || (l.from === 'ta' ? '給你的信' : '給 ' + sp.name + ' 的信')) + '</h2><div class="us-ptext">' + esc(l.text) + '</div><p class="us-sign">— ' + esc(l.from === 'ta' ? sp.name : S.st.user.name) + '</p></article>' +
        (l.from === 'me' ? '<p class="cp-fine center">' + (l.replied ? esc(sp.name) + ' 回過這封信了。' : sp.model ? esc(sp.name) + ' 還沒回。信要過幾個小時才會有回音。' : '現在沒有接上 AI 服務，' + esc(sp.name) + ' 還沒辦法回信。') + '</p>' : '') +
        '<div class="cp-row2 us-row2">' + (l.from === 'ta' ? '<button type="button" class="cp-btn" data-a="us-let-new">' + C.svg(I.quill) + '回信</button>' : '<button type="button" class="cp-ghost" data-a="close">收起來</button>') + '<button type="button" class="cp-ghost danger" data-a="us-let-del">' + C.svg(IC.trash) + '<span>刪除</span></button></div>');
    }
    function writeSheet(sp) {
      C.openSheet('<h2 id="cpsh-t">寫信給 ' + esc(sp.name) + '</h2>' +
        '<label class="cp-f"><span>標題<em>可以不寫</em></span><input class="cp-in" id="us-l-title" maxlength="20" placeholder="例：想跟你說的事"></label>' +
        '<label class="cp-f"><span>信</span><textarea class="cp-in cp-ta us-ta-l" id="us-l-text" maxlength="1200" placeholder="慢慢寫。' + esc(sp.name) + ' 會讀完再回。" autofocus></textarea></label>' +
        '<button type="button" class="cp-btn wide" data-a="us-let-send">' + C.svg(I.send) + '寄出</button><p class="cp-fine center">' + (sp.model ? '信不會馬上有回音：' + esc(sp.name) + ' 通常過幾個小時才回。' : '現在沒有接上 AI 服務：信會收著，但 ' + esc(sp.name) + ' 還沒辦法回。') + '</p>');
    }

    // ---------- 對外 ----------
    var SUBS = { dates: ['日子', datesHTML], mood: ['心情', moodHTML], qa: ['每日一問', qaHTML], vows: ['約定', vowsHTML], vouchers: ['兌換券', vouchersHTML], letters: ['信箱', lettersHTML] };
    function sub(sp) { var s = SUBS[S.sub]; return '<div class="us-sub us-p-' + esc(S.sub) + ' cp-pane">' + (s ? s[1](sp) : '') + '</div>'; }
    function go(t) { S.sub = SUBS[t] ? t : ''; C.ss('cp.sub', S.sub); S.us.open = ''; C.view.scrollTop = 0; C.render(); }
    function val(id) { var el = $('#' + id, sheet); return el ? String(el.value || '').trim() : ''; }
    function fail(er) { C.toast((er && er.message) || '沒有成功，等一下再試'); }
    function done(msg) { C.closeSheet(); if (msg) C.toast(msg); return C.load(false); }
    function sure(b, text) { if (b.getAttribute('data-sure') === '1') return true; b.setAttribute('data-sure', '1'); (b.querySelector('span') || b).textContent = text; return false; }
    function click(a, b, sp) {
      var base = '/api/couple/' + encodeURIComponent(sp.characterId), id = b.getAttribute('data-id') || '', U = S.us;
      if (a === 'us-go') { go(b.getAttribute('data-t')); return; }
      // 心情
      if (a === 'us-day') { U.day = b.getAttribute('data-d'); U.month = U.day.slice(0, 7); if (S.sub !== 'mood') go('mood'); else C.render(); return; }
      if (a === 'us-month') {
        var cur = U.month || (U.day || sp.mood.today).slice(0, 7), y = +cur.slice(0, 4), m = +cur.slice(5, 7) + +b.getAttribute('data-m');
        if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
        U.month = y + '-' + pad(m); C.render(); return;
      }
      if (a === 'us-mood-edit') { moodSheet(sp); return; }
      if (a === 'us-mood-pick') { U.mood = b.getAttribute('data-k'); Array.prototype.forEach.call(sheet.querySelectorAll('[data-a="us-mood-pick"]'), function (x) { x.setAttribute('aria-checked', String(x === b)); }); return; }
      if (a === 'us-mood-save') { C.api(base + '/mood', { method: 'PUT', body: { mood: U.mood, line: val('us-m-line') } }).then(function () { U.day = sp.mood.today; U.month = ''; return done('今天的心情存好了'); }, fail); return; }
      // 日子
      if (a === 'us-start') { startSheet(sp); return; }
      if (a === 'us-start-save' || a === 'us-start-reset') {
        var dv = a === 'us-start-reset' ? '' : val('us-start');
        if (a === 'us-start-save' && !dv) { C.toast('選一個日期'); return; }
        C.api(base + '/start', { method: 'PUT', body: { date: dv } }).then(function (r) { return done('改好了，今天是第 ' + r.days + ' 天'); }, fail); return;
      }
      if (a === 'us-date-new') { dateSheet(sp, null); return; }
      if (a === 'us-date-edit') { var dx = sp.dates.custom.filter(function (x) { return x.id === id; })[0]; if (dx) dateSheet(sp, dx); return; }
      if (a === 'us-date-save') {
        var body = { title: val('us-d-title'), date: val('us-d-date'), yearly: !!($('#us-d-yearly', sheet) || {}).checked };
        if (!body.title) { C.toast('幫這個日子取個名字'); return; }
        (U.edit ? C.api(base + '/dates/' + encodeURIComponent(U.edit), { method: 'PUT', body: body }) : C.api(base + '/dates', { method: 'POST', body: body })).then(function () { return done(U.edit ? '改好了' : '加進日子裡了'); }, fail); return;
      }
      if (a === 'us-date-del') { if (sure(b, '確定刪掉？')) C.api(base + '/dates/' + encodeURIComponent(U.edit), { method: 'DELETE' }).then(function () { return done('刪掉了'); }, fail); return; }
      // 每日一問
      if (a === 'us-qa-open') { var qd = b.getAttribute('data-d'); U.open = U.open === qd ? '' : qd; C.render(); return; }
      if (a === 'us-qa-write') { qaSheet(sp, b.getAttribute('data-d')); return; }
      if (a === 'us-qa-save') {
        var qt = val('us-q-text');
        if (!qt) { C.toast('寫一點什麼再送出'); return; }
        C.api(base + '/qa', { method: 'POST', body: { text: qt, day: U.edit } }).then(function () { return done('回答送出了'); }, fail); return;
      }
      // 約定
      if (a === 'us-vow-new') { vowSheet(null); return; }
      if (a === 'us-vow-edit') { var vx = sp.vows.filter(function (x) { return x.id === id; })[0]; if (vx) vowSheet(vx); return; }
      if (a === 'us-vow-save') {
        var vt = val('us-v-text');
        if (vt.length < 2) { C.toast('約定寫清楚一點'); return; }
        (U.edit ? C.api(base + '/vows/' + encodeURIComponent(U.edit), { method: 'PUT', body: { text: vt } }) : C.api(base + '/vows', { method: 'POST', body: { text: vt } })).then(function () { return done(U.edit ? '改好了' : '說好了'); }, fail); return;
      }
      if (a === 'us-vow-del') { if (sure(b, '確定拿掉？')) C.api(base + '/vows/' + encodeURIComponent(U.edit), { method: 'DELETE' }).then(function () { return done('拿掉了'); }, fail); return; }
      // 兌換券
      if (a === 'us-wallet') { U.wallet = b.getAttribute('data-t'); C.render(); return; }
      if (a === 'us-vch-new') { vchSheet(sp, null); return; }
      if (a === 'us-vch-open') { var v0 = findV(sp, id); if (v0) vchManage(sp, v0); return; }
      if (a === 'us-vch-edit') { var v1 = findV(sp, U.edit); if (v1) vchSheet(sp, v1); return; }
      if (a === 'us-vch-save') {
        var kb = { title: val('us-k-title'), note: val('us-k-note'), expires: val('us-k-exp') || null };
        if (kb.title.length < 2) { C.toast('寫上這張券可以換什麼'); return; }
        (U.edit ? C.api(base + '/vouchers/' + encodeURIComponent(U.edit), { method: 'PUT', body: kb }) : C.api(base + '/vouchers', { method: 'POST', body: kb })).then(function () { U.wallet = 'ta'; return done(U.edit ? '改好了' : '送給 ' + sp.name + ' 了'); }, fail); return;
      }
      if (a === 'us-vch-used') { C.api(base + '/vouchers/' + encodeURIComponent(U.edit), { method: 'PUT', body: { used: b.getAttribute('data-v') === '1' } }).then(function () { return done(b.getAttribute('data-v') === '1' ? '記成用掉了' : '改回還沒用'); }, fail); return; }
      if (a === 'us-vch-del') { if (sure(b, '確定收回？')) C.api(base + '/vouchers/' + encodeURIComponent(U.edit), { method: 'DELETE' }).then(function () { return done('收回了'); }, fail); return; }
      if (a === 'us-vch-redeem') { var v2 = findV(sp, id); if (v2) redeemSheet(sp, v2); return; }
      if (a === 'us-vch-redeem-go') {
        b.setAttribute('aria-disabled', 'true');
        C.api(base + '/vouchers/' + encodeURIComponent(U.edit) + '/redeem', { method: 'POST', body: {} }).then(function (r) {
          var el = document.getElementById('tk-' + U.edit), v3 = findV(sp, U.edit);
          U.conv = r.conversationId || '';
          C.closeSheet();
          if (el) el.classList.add('torn');
          setTimeout(function () {
            C.load(false).then(function () {
              C.openSheet('<h2 id="cpsh-t">用掉了</h2><p class="cp-sh-text">「' + esc(v3 ? v3.title : '') + '」已經撕下來了，也在聊天裡告訴 ' + esc(sp.name) + ' 了。去看看 TA 怎麼說。</p><button type="button" class="cp-btn wide" data-a="us-chat">' + C.svg(I.chat) + '去聊天</button><button type="button" class="cp-ghost wide" data-a="close">留在這裡</button>');
            });
          }, el ? 520 : 0);
        }, function (er) { b.removeAttribute('aria-disabled'); fail(er); });
        return;
      }
      if (a === 'us-chat') {
        try { if (U.conv) localStorage.setItem('warmth.openConv', JSON.stringify({ id: U.conv, t: Date.now() })); } catch (e) { /* 略過 */ }
        C.closeSheet();
        if (C.W && C.W.go) C.W.go('Main.dc.html');
        return;
      }
      // 信箱
      if (a === 'us-let-new') { writeSheet(sp); return; }
      if (a === 'us-let-open') {
        var l = findL(sp, id);
        if (!l) return;
        letterSheet(sp, l);
        if (!l.read) { l.read = true; sp.unread = Math.max(0, (sp.unread || 0) - 1); C.api(base + '/letters/' + encodeURIComponent(id) + '/read', { method: 'POST', body: {} }).then(function () { b.classList.remove('unread'); var dt = b.querySelector('.us-dot'); if (dt) dt.remove(); }, function () { /* 下次再標 */ }); }
        return;
      }
      if (a === 'us-let-send') {
        var lt = val('us-l-text');
        if (lt.length < 5) { C.toast('信太短了，多寫幾句'); return; }
        b.setAttribute('aria-disabled', 'true');
        C.api(base + '/letters', { method: 'POST', body: { title: val('us-l-title'), text: lt } }).then(function () { return done('信寄出了'); }, function (er) { b.removeAttribute('aria-disabled'); fail(er); }); return;
      }
      if (a === 'us-let-del') { if (sure(b, '確定刪除？')) C.api(base + '/letters/' + encodeURIComponent(U.edit), { method: 'DELETE' }).then(function () { return done('刪掉了'); }, fail); return; }
    }
    return { hub: hub, sub: sub, click: click, go: go, title: function (k) { return SUBS[k] ? SUBS[k][0] : ''; }, has: function (k) { return !!SUBS[k]; } };
  };
})();
