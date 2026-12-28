/* 使用指南與幫助（os/Help.html）：新手教學（外殼的 YWTutorial，yw-tutorial.js）的管理頁。
 * 重看任一章、跳過全部、聊天入門八項清單、第一次使用的小提示開關、新功能導覽、功能搜尋、小幫手、進度同步、獎勵領取紀錄。
 * 這一頁只是畫面：進度、獎勵、教學內容都在外殼的 YWTutorial（內容是 os/tutorial.json）。 */
(function () {
  'use strict';
  var W = window.WOS;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var T = TOP.YWTutorial || null;
  var view = document.getElementById('hpview'), toastEl = document.getElementById('hptoast');

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2400); }
  function day(t) { if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  var IC = {
    hi: '<path d="M12 21s-7-4.4-7-10a4.2 4.2 0 0 1 7-3 4.2 4.2 0 0 1 7 3c0 5.6-7 10-7 10z"/>',
    chat: '<path d="M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3v1a3 3 0 0 0-2 5 3 3 0 0 0 3 4 3 3 0 0 0 5 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3v1a3 3 0 0 1 2 5 3 3 0 0 1-3 4 3 3 0 0 1-5 1"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 0 1 0 5.5M18 14.5c2 .7 3.5 2.8 3.5 5.5"/>',
    note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    life: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    play: '<path d="M8 5l11 7-11 7z"/>',
    brush: '<path d="M4 20c4 0 5-2 5-4M9 16L19 5l1.5 1.5L11 18M4 20h5"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M9.5 9.5h4a1.7 1.7 0 0 1 0 3.4h-3a1.7 1.7 0 0 0 0 3.4h4"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    sync: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M4 13h16M12 9v11M12 9c-2-4-6-3-5 0M12 9c2-4 6-3 5 0"/>',
    next: '<path d="M9 6l6 6-6 6"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (IC[k] || IC.hi) + '</svg>'; }
  function stateTxt(c) { return c.state === 'done' ? '完成' : c.state === 'skip' ? '已跳過' : c.done ? '進行中 ' + c.done + '/' + c.total : '還沒開始'; }

  var q = '', askA = null, loading = false;
  function requestGuide(retry) {
    if (loading) return;
    loading = true;
    paint(); // Keep the standalone FirstChat actions available immediately.
    var request = retry && T.retryGuide ? T.retryGuide() : T.ready;
    request.then(function () { loading = false; paint(); });
  }
  function paint() {
    // A separate, self-contained handout. Pass no identity, tutorial state or progress.
    var manual = '<a class="hp-btn hp-manual" href="../docs/warmth-recore.html" target="_blank" rel="noopener noreferrer" hreflang="zh-Hant" aria-label="手機手冊與 24 項驗收清單（另開分頁）">手機手冊 <span aria-hidden="true">↗</span></a>';
    if (!T) { view.innerHTML = '<p class="hp-wait">這一頁要在餘溫裡打開才有教學資料。</p>' + manual; return; }
    var chs = T.chapters(), all = T.progress(), s = T.state(), run = T.running, news = T.news(), changed = T.changedSteps ? T.changedSteps() : [];
    var chat = chs.filter(function (c) { return c.checklist; })[0];
    var cur = s.cur && chs.filter(function (c) { return c.id === s.cur.ch; })[0];
    var R = Math.PI * 2 * 26, off = R * (1 - all.pct / 100);
    var html = '';
    if (T.startChat) {
      html += '<button type="button" class="hp-resume" data-h="first-chat">' + svg('play') +
        '<span><b>新手聊天教學</b><small>9 組固定問答 · 可續看，不扣虹幣</small></span></button>' +
        '<div class="hp-acts"><button type="button" data-h="first-replay" class="hp-btn">重新體驗教學</button>' + manual + '</div>';
    }
    if (!T.startChat) html += manual;
    if (loading || !chs.length) {
      view.innerHTML = html + (loading ? '<p class="hp-wait" role="status">正在讀取進階練習…</p>' :
        '<p class="hp-wait" role="status">進階練習暫時無法載入，先前的進度會保留。</p>' +
        '<div class="hp-acts"><button type="button" class="hp-btn" data-h="retry">重新載入進階練習</button></div>');
      return;
    }
    // 總進度
    html += '<section class="hp-hero"><div class="hp-ring"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26" class="bg"/><circle cx="30" cy="30" r="26" class="fg" style="stroke-dasharray:' + R.toFixed(1) + ';stroke-dashoffset:' + off.toFixed(1) + '"/></svg><b>' + all.pct + '<small>%</small></b></div>' +
      '<div class="hp-hi"><h1>進階操作練習</h1><p>' + chs.length + ' 個章節，做完 ' + chs.filter(function (c) { return c.state === 'done'; }).length + ' 章。每一章都能隨時重看；不做完也能正常使用所有功能。</p>' +
      (s.off ? '<p class="hp-note">你選擇了跳過教學。想學的時候點下面任一章就好。</p>' : '') + '</div></section>';
    if (cur && !run) html += '<button type="button" class="hp-resume" data-h="resume">' + svg('play') + '<span><b>繼續教學</b><small>' + esc(cur.title) + ' · 第 ' + (s.cur.i + 1) + ' 步</small></span>' + svg('next') + '</button>';
    html += '<p class="hp-sub small">以下是獨立的進階練習。實作聊天會在角色列表建立練習角色「小溫」，可在本頁移除。</p>';
    // 聊天入門：八項清單
    if (chat) {
      html += '<section class="hp-card"><div class="hp-h2"><h2>' + esc(chat.title) + '</h2><span class="hp-pct">' + chat.pct + '%</span></div>' +
        '<p class="hp-sub">每一項都要真的做一次才會打勾（也可以跳過）。在練習聊天室做，不花虹幣。</p><div class="hp-pbar"><i style="width:' + chat.pct + '%"></i></div><ol class="hp-check">' +
        chat.steps.map(function (st, i) { var ok = st.state === 'done', sk = st.state === 'skip'; return '<li><button type="button" data-h="step" data-ch="' + chat.id + '" data-i="' + i + '" class="' + (ok ? 'ok' : sk ? 'sk' : '') + '"><i>' + (ok ? svg('check') : sk ? '–' : i + 1) + '</i><span>' + esc(st.title) + '</span><em>' + (ok ? '完成' : sk ? '跳過' : '去做') + '</em></button></li>'; }).join('') +
        '</ol><button type="button" class="hp-btn p" data-h="start" data-ch="' + chat.id + '">' + (chat.done ? (chat.done >= chat.total ? '再練一次' : '接著練習') : '開始練習') + '</button></section>';
    }
    // 新功能導覽
    if (news.length || changed.length) {
      html += '<section class="hp-card hp-new"><div class="hp-h2"><h2>' + svg('spark') + '新功能導覽</h2><button type="button" class="hp-lnk" data-h="newsok">知道了</button></div>' +
        news.map(function (n) { return '<div class="hp-news"><b>' + esc(n.title) + '</b><small>' + esc(n.date || '') + '</small><ul>' + (n.items || []).map(function (it) { return '<li><button type="button" data-h="start" data-ch="' + esc(it.ch || '') + '">' + esc(it.text) + svg('next') + '</button></li>'; }).join('') + '</ul></div>'; }).join('') +
        (changed.length ? '<div class="hp-news"><b>教學內容有更新</b><ul>' + changed.slice(0, 6).map(function (c) { return '<li><button type="button" data-h="start" data-ch="' + esc(c.ch) + '">' + esc(c.title) + svg('next') + '</button></li>'; }).join('') + '</ul></div>' : '') + '</section>';
    }
    // 功能搜尋與小幫手
    html += '<section class="hp-card"><div class="hp-h2"><h2>' + svg('search') + '找功能、問問題</h2></div>' +
      '<form class="hp-search" data-h="form"><input id="hpq" type="search" enterkeyhint="search" placeholder="例如：引用、虹幣、換手機、封鎖" value="' + esc(q) + '" aria-label="搜尋功能或輸入問題"><button type="submit" class="hp-btn">問</button></form>' +
      '<p class="hp-sub small">小幫手從教學和常見問題裡找答案（在手機上比對，不叫 AI、不花虹幣）。</p><div id="hpres">' + results() + '</div></section>';
    // 全部章節
    html += '<section class="hp-card"><div class="hp-h2"><h2>全部章節</h2></div><ul class="hp-chs">' + chs.map(function (c) {
      return '<li><button type="button" data-h="start" data-ch="' + c.id + '" class="' + esc(c.state) + '"><span class="hp-n">' + ('0' + c.n).slice(-2) + '</span><span class="hp-cico">' + svg(c.icon) + '</span>' +
        '<span class="hp-ct"><b>' + esc(c.title) + (c.sandbox ? '<em class="hp-sb">沙盒</em>' : '') + '</b><small>' + esc(c.sum) + '</small><i class="hp-mini"><i style="width:' + c.pct + '%"></i></i></span>' +
        '<span class="hp-cs">' + stateTxt(c) + '</span></button>' + (c.done ? '<button type="button" class="hp-re" data-h="restart" data-ch="' + c.id + '" aria-label="從頭重看' + esc(c.title) + '">從頭</button>' : '') + '</li>';
    }).join('') + '</ul></section>';
    // 設定
    var cloud = null; try { cloud = TOP.YWCloud && TOP.YWCloud.status ? TOP.YWCloud.status() : null; } catch (e) { cloud = null; }
    html += '<section class="hp-card"><div class="hp-h2"><h2>設定</h2></div>' +
      '<div class="hp-row"><span><b>第一次使用的小提示</b><small>第一次打開某些功能時，下面跳出一句說明</small></span><button type="button" class="hp-sw" role="switch" aria-checked="' + (s.hints !== false) + '" data-h="hints" aria-label="第一次使用的小提示"><i></i></button></div>' +
      '<div class="hp-row"><span><b>' + svg('sync') + '進度同步</b><small>' + (cloud && cloud.on ? '雲端存檔開著：教學進度跟著帳號，換裝置也接得上（' + esc(cloud.label || '') + '）' : '進度存在這台裝置。打開雲端存檔，進度就會跟著帳號同步到其他裝置。') + '</small></span>' +
      (TOP.YWCloud && !(cloud && cloud.on) ? '<button type="button" class="hp-btn sm" data-h="cloud">打開</button>' : '') + '</div>' +
      '<div class="hp-row"><span><b>圖文版新手引導</b><small>一頁一頁看功能介紹、虹幣怎麼算</small></span><button type="button" class="hp-btn sm" data-h="guide">看看</button></div>' +
      (s.sandbox ? '<div class="hp-row"><span><b>練習角色「小溫」</b><small>教學用的練習聊天室，照劇本回覆、不花虹幣</small></span><button type="button" class="hp-btn sm" data-h="rmsb">移除</button></div>' : '') +
      '<div class="hp-acts"><button type="button" class="hp-btn" data-h="skipall">跳過全部教學</button><button type="button" class="hp-btn" data-h="reset">重設教學進度</button></div></section>';
    // 獎勵領取紀錄
    var rw = s.rewards || {}, keys = Object.keys(rw).sort(function (a, b) { return (rw[b].at || 0) - (rw[a].at || 0); });
    html += '<section class="hp-card"><div class="hp-h2"><h2>' + svg('gift') + '獎勵領取紀錄</h2></div>' +
      (keys.length ? '<ul class="hp-rw">' + keys.map(function (k) { var r = rw[k]; return '<li><span><b>' + esc(r.label || k) + '</b><small>' + day(r.at) + ' · ' + (r.src === 'server' ? '伺服器入帳' : '本機徽章') + (r.already ? '（之前就領過）' : '') + '</small></span><em>' + (r.amount ? '+' + Number(r.amount).toLocaleString('en-US') : '') + '</em></li>'; }).join('') + '</ul>' : '<p class="hp-sub">還沒有領過教學獎勵。</p>') +
      '<p class="hp-sub small">新人見面禮、每日簽到由伺服器發放並防止重複領取：同一個帳號只會入帳一次，重設教學進度也不會再發。</p></section>';
    view.innerHTML = html;
  }
  function results() {
    if (!q) return '';
    var a = askA, hits = T.search(q), out = '';
    if (a) out += '<div class="hp-ans"><b>' + esc(a.q) + '</b><p>' + esc(a.a) + '</p>' + (a.ch ? '<button type="button" class="hp-lnk" data-h="start" data-ch="' + esc(a.ch) + '">看這段教學</button>' : '') + '</div>';
    hits = hits.filter(function (h) { return !a || h.title !== a.q; }).slice(0, 8);
    if (hits.length) out += '<ul class="hp-hits">' + hits.map(function (h) { return '<li><button type="button" data-h="' + (h.type === 'step' ? 'step' : 'start') + '" data-ch="' + esc(h.ch || '') + '" data-i="' + (h.at || 0) + '"><b>' + esc(h.title) + '</b><small>' + esc(h.text) + '</small></button></li>'; }).join('') + '</ul>';
    if (!out) out = '<p class="hp-sub">找不到相關的說明。可以到「我的 › 幫助與關於 › 錯誤回報與建議」問我們。</p>';
    return out;
  }

  function go(ch, i, restart) {
    if (!ch) return;
    T.start(ch, { practice: true, at: typeof i === 'number' ? i : undefined, restart: !!restart });
  }
  view.addEventListener('click', function (e) {
    var b = e.target.closest('[data-h]'); if (!b || b.tagName === 'FORM') return;
    var k = b.getAttribute('data-h'), ch = b.getAttribute('data-ch');
    if (k === 'first-chat' || k === 'first-replay') {
      T.startChat({restart:k === 'first-replay'}).then(function (ok) { if (!ok) toast('暫時打不開教學，請再試一次。'); });
    }
    else if (k === 'retry') requestGuide(true);
    else if (k === 'start') go(ch);
    else if (k === 'restart') go(ch, null, true);
    else if (k === 'step') go(ch, +b.getAttribute('data-i') || 0);
    else if (k === 'resume') T.resume();
    else if (k === 'newsok') { T.markNewsSeen(); paint(); }
    else if (k === 'hints') { var on = b.getAttribute('aria-checked') !== 'true'; T.setHints(on); toast(on ? '小提示開了' : '小提示關了'); paint(); }
    else if (k === 'cloud') { try { TOP.YWCloud.open(); } catch (er) { toast('雲端存檔打不開'); } }
    else if (k === 'guide') W.go('Guide.html', b);
    else if (k === 'rmsb') { if (confirm('移除練習角色「小溫」和練習聊天紀錄？之後開始教學會再建立一個。')) T.removeSandbox().then(function () { toast('移除了'); paint(); }); }
    else if (k === 'skipall') { T.skipAll(); toast('跳過了。想學的時候回來點任一章就好'); paint(); }
    else if (k === 'reset') { if (confirm('把教學進度全部清掉，從頭開始？（領過的獎勵不會再發）')) { T.reset(); toast('教學進度清掉了'); paint(); } }
  });
  view.addEventListener('submit', function (e) {
    e.preventDefault();
    var inp = document.getElementById('hpq'); q = inp ? inp.value.trim() : '';
    askA = q ? T.ask(q) : null;
    var box = document.getElementById('hpres'); if (box) box.innerHTML = results();
  });
  view.addEventListener('input', function (e) {
    if (e.target.id !== 'hpq') return;
    q = e.target.value.trim(); askA = null;
    var box = document.getElementById('hpres'); if (box) box.innerHTML = results();
  });
  document.querySelector('[data-h="back"]').addEventListener('click', function () { W.back(); });

  if (!T) { paint(); return; }
  requestGuide();
  // 教學在別處有進展（例如從這裡開始一章、做完又回來）：重畫，但正在打字時不打斷
  var off = T.on(function (ev) { if (!loading && (ev.type === 'change' || ev.type === 'ready')) { var a = document.activeElement; if (a && a.id === 'hpq') return; clearTimeout(paint.t); paint.t = setTimeout(paint, 120); } });
  window.addEventListener('pagehide', function () { try { off(); } catch (e) { /* 略過 */ } });
})();
