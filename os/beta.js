/* 內測說明（os/Beta.html）：這次內測是什麼、遇到問題怎麼回報、想請你試什麼、已經知道的問題。
 * 從這裡打開：設定最上面的「內測版」那一列、設定 › 幫助與關於 › 內測說明、第一次登入時的內測歡迎卡（warmth-os.js）。
 *
 * ★ 「想請你試」（TRY）和「已經知道的問題」（KNOWN）只寫在這個檔案：這裡就是唯一的來源。
 *   docs/beta/README.md 的同名清單是照這裡抄的，改了這裡就照著改那份（那份開頭也寫著）。
 *   KNOWN 的 live：畫面打開時再確認一次，已經不是問題就不顯示（official＝官方對話後端回報 ready 了）。
 *
 * 「回報問題」打開錯誤回報（Feedback.html#bug&from=頁名）：類型先選「錯誤回報」、診斷資訊預設關閉，
 * 「畫面」填你來這裡之前在的那個畫面（YWDiag 記的最近開過的畫面，跳過設定、內測說明、錯誤回報）。
 * 試過的打勾只記在這台裝置（warmth.beta.tried），方便自己記得試到哪裡，不會送出去。 */
(function () {
  'use strict';
  var W = window.WOS;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var DIAG = (function () { try { return TOP.YWDiag || null; } catch (e) { return null; } })();
  var OF = (function () { try { return TOP.YWOfficial || null; } catch (e) { return null; } })();
  var root = document.getElementById('btroot'), view = document.getElementById('btview'), toastEl = document.getElementById('bttoast');

  // ---------- 這次想請你試（照順序；go＝「打開」要去的畫面） ----------
  var TRY = [
    { k: 'create', t: '建立角色／從 DeepSeek 匯入', d: '快速、詳細、AI 創作助手都可以試；「從 DeepSeek 匯入」選 DeepSeek 匯出的 ZIP，或直接貼一段聊天。', go: 'Create.html' },
    { k: 'chat', t: '聊天與語音', d: '傳訊息、長按訊息（引用、重說、編輯、撤回）、按住說話、打一通電話。', go: 'Main.dc.html' },
    { k: 'script', t: '劇本', d: '角色創建裡的「新建劇本」或「匯入劇本」，寫好之後開始演一段。', go: 'Create.html' },
    { k: 'closet', t: '衣櫃', d: '整理衣服和分類、拍照匯入一件、逛逛願望清單。', go: 'Closet.dc.html' },
    { k: 'mcp', t: '萬物互聯（MCP）', d: '看看能接哪些服務、自己加一個 MCP 服務、調整權限。', go: 'Connect.html' },
    { k: 'eats', t: '外賣', d: '點一份外賣（商品和配送都是虛擬的，用虹幣付）。', go: 'Eats.html' },
    { k: 'lock', t: 'TA 鎖機（Android）', d: '「TA 與裝置」裡讓 TA 鎖住餘溫裡的手機；Android App 版可以另外打開「鎖機時也鎖住真的手機螢幕」（要你自己授權）。', go: 'PhoneAgent.html' }
  ];

  // ---------- 已經知道的問題（不用另外回報） ----------
  var KNOWN = [
    { k: 'official', live: 'official', t: '官方對話服務還沒開通', d: '營運方還沒在後端設好模型。在那之前，要先在 AI 設定填你自己的 API 金鑰才能聊天。', go: 'AI.html', goT: '去 AI 設定' },
    { k: 'backend', t: 'MCP 轉送、B 站、MOSS-Live 通話的後端還沒部署', d: '萬物互聯裡要經過餘溫後端轉送的服務（例如滴滴）和 B 站公開資料會顯示「未連接」；通話選 MOSS-Live 即時語音會跳提示，照舊用原本的通話方式。' },
    { k: 'pay', t: '真的付款還沒在真的商戶上跑過', d: '支付寶、微信支付、Stripe 的程式都寫好了，但還沒在真的商戶帳號上跑過。內測期間請不要付真錢。' },
    { k: 'ios', t: 'iPhone 版還沒上 TestFlight', d: 'iPhone、iPad 先用網頁版：用 Safari 打開，分享 →「加入主畫面」，從主畫面打開就是全螢幕。' },
    { k: 'native', t: 'Android 的兩個原生功能還沒在真機上測過', d: '「TA 鎖機也關掉真的螢幕」和 WARMTH Remote 的原生工具（讓 TA 真的操作這台手機）都寫好了，但還沒在真的手機上跑過。想試很歡迎，有狀況請回報。' },
    { k: 'assets', t: '買到的家具、桌面素材還套不到 3D 房間與桌面', d: '商城裡這類素材現在只能預覽；目前用得到的是筆刷、頭像框和極光 Widget。' },
    { k: 'files', t: '聊天還不能傳一般檔案', d: '現在只能傳照片和語音。' }
  ];

  var TIPS = [
    ['在哪裡、做了什麼', '在哪個畫面、按了什麼。用「回報問題」打開的話，畫面會自動附上。'],
    ['以為會怎樣、結果怎樣', '「按送出以為 TA 會回，結果轉了一分鐘沒反應」比「不能用」有用很多。'],
    ['能重複的話寫步驟，附一張截圖', '第一步、第二步……照著做會再發生一次的問題，最快修好。']
  ];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }
  function tried() { try { return JSON.parse(lsGet('warmth.beta.tried', '{}')) || {}; } catch (e) { return {}; } }
  var DONE = tried();
  var hidden = {};   // KNOWN 裡經過現場確認、已經不是問題的

  var IC = {
    bug: '<path d="M8 9a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM12 9v9M4 12h4M16 12h4M5 7l3 2M19 7l-3 2M5 18l3-2M19 18l-3-2"/>',
    inbox: '<path d="M4 13.5l2.5-8h11l2.5 8v5H4zM4 13.5h5l1 2h4l1-2h5"/>',
    idea: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    check: '<path d="M5.5 12.5l4 4 9-9"/>',
    next: '<path d="M9 6l6 6-6 6"/>'
  };

  var lab = window.WarmthExperiments;
  var state, query = '';
  function experiments() {
    if (!lab) return '<p class="bt-note">實驗功能中心暫時無法載入，仍可使用原有清單。</p>';
    return '<section id="btlab" class="bt-card" aria-labelledby="bt-lab-title">' +
      '<div class="bt-lab-head"><h2 id="bt-lab-title">實驗功能中心</h2><span class="bt-chip" id="btenv"></span></div>' +
      '<p>功能仍在測試，預設關閉。開啟後可在下方清單試用，設定只留在這台裝置的目前身分。</p>' +
      '<p id="btstatus" role="status"></p>' +
      lab.snapshot().items.map(function (x) {
        return '<div class="bt-exp" id="exp-' + x.id + '">' +
          '<button type="button" role="switch" aria-checked="false" aria-describedby="info-' + x.id + '" data-b="flag" data-k="' + x.id + '" disabled>' +
            '<b>' + esc(x.title) + '</b><i aria-hidden="true"></i></button>' +
          '<div id="info-' + x.id + '"><small></small><p></p><p>已知限制　' + esc(x.issue) + '</p></div></div>';
      }).join('') +
      '<div class="bt-links"><button type="button" data-b="reset" disabled>全部還原</button>' +
      '<button type="button" data-b="labIdea">回饋實驗功能</button></div></section>';
  }
  function paintFlags(s) {
    state = s;
    var tag = document.getElementById('btenv');
    tag.hidden = !s.environment;
    tag.textContent = s.environment + '環境';
    document.getElementById('btstatus').textContent = s.message;
    view.querySelector('[data-b=reset]').disabled = !s.canReset;
    s.items.forEach(function (item) {
      var row = document.getElementById('exp-' + item.id), button = row.querySelector('button');
      button.disabled = !item.eligible;
      button.setAttribute('aria-checked', String(item.on));
      row.querySelector('small').textContent = item.eligible ? 'v' + item.version + ' · 可試用' : (s.message ? '未啟用' : '此環境未開放');
      row.querySelector('p').textContent = item.note;
    });
    var search = document.getElementById('btfind');
    search.hidden = !version('finder');
    if (search.hidden) search.value = query = '';
    filterLists();
  }
  function version(key) {
    var item = state && state.items.find(function (x) { return x.id === key; });
    return item && item.on ? item.version : 0;
  }
  function filterLists() {
    var needle = query.trim().toLowerCase(), remaining = version('remaining'), finder = version('finder');
    function filter(selector, entries) {
      var count = 0;
      view.querySelectorAll(selector + ' li').forEach(function (el) {
        var x = entries.find(function (e) { return e.k === el.dataset.item; });
        var value = x.t + (finder === 2 ? ' ' + x.d : '');
        el.hidden = !!((entries === TRY && remaining && DONE[x.k]) || (finder && !value.toLowerCase().includes(needle)));
        if (!el.hidden) count++;
      });
      return count;
    }
    var n = filter('.bt-try', TRY), m = filter('.bt-known', KNOWN);
    var label = document.getElementById('btresults');
    label.hidden = !remaining && !needle;
    label.textContent = (remaining ? '未試 ' : '試用 ') + n + ' 項 · 已知問題 ' + m + ' 項';
    document.getElementById('bt-empty').hidden = n > 0;
    document.getElementById('bt-no-issues').hidden = m > 0;
  }
  view.addEventListener('input', function (e) {
    if (e.target.id === 'btfind') { query = e.target.value; filterLists(); }
  });


  function render() {
    var n = TRY.filter(function (x) { return DONE[x.k]; }).length;
    var known = KNOWN.filter(function (x) { return !hidden[x.k]; });
    view.innerHTML = '<div>' +
      '<div class="bt-hero"><span class="bt-chip">內測版</span><h1>謝謝你先來試</h1>' +
        '<p>這是《餘溫》還在做的版本。大部分功能都能用，但有些還沒接好，也可能出錯。歡迎回報使用時遇到的問題。</p>' +
        '<p class="bt-ver" id="btver" hidden></p></div>' +

      experiments() +
      '<section class="bt-card bt-report" aria-labelledby="bt-h-rep"><h2 id="bt-h-rep">遇到問題時</h2>' +
        '<p>「回報問題」會先選好錯誤回報類別。診斷資訊預設關閉，你可以先預覽，再決定要不要附上。</p>' +
        '<button type="button" class="bt-go" data-b="report">' + svg(IC.bug) + '回報問題</button>' +
        '<div class="bt-links"><button type="button" data-b="mine">' + svg(IC.inbox) + '我的回報與回覆</button><button type="button" data-b="idea">' + svg(IC.idea) + '提建議</button></div></section>' +

      '<div class="bt-h"><h2 id="bt-h-try">這次想請你試</h2><small id="btcount">試過 ' + n + ' / ' + TRY.length + '</small></div>' +
      '<input id="btfind" type="search" aria-label="搜尋試用項目和已知問題" placeholder="搜尋試用項目和已知問題" hidden>' +
      '<p class="bt-sub" id="btresults" aria-live="polite" hidden></p><p class="bt-note" id="bt-empty" tabindex="-1" hidden>沒有符合的試用項目。</p>' +
      '<ol class="bt-list bt-try" aria-labelledby="bt-h-try">' + TRY.map(function (x, i) {
        var on = !!DONE[x.k];
        return '<li data-item="' + x.k + '" class="' + (on ? 'on' : '') + '"><button type="button" class="bt-chk" role="checkbox" aria-checked="' + on + '" data-b="tick" data-k="' + x.k + '" aria-label="試過了：' + esc(x.t) + '">' + svg(IC.check) + '</button>' +
          '<div class="bt-tx"><b><em>' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</em>' + esc(x.t) + '</b><p>' + esc(x.d) + '</p></div>' +
          '<button type="button" class="bt-open" data-b="open" data-go="' + esc(x.go) + '" aria-label="打開' + esc(x.t) + '">打開' + svg(IC.next) + '</button></li>';
      }).join('') + '</ol>' +
      '<p class="bt-note">打勾只記在這台裝置，方便你記得試到哪裡，不會送出去。</p>' +

      '<div class="bt-h"><h2 id="bt-h-known">已經知道的問題</h2><small id="btissues">' + known.length + ' 項</small></div>' +
      '<p class="bt-sub">這些我們已經知道，不用另外回報。遇到的狀況跟這裡寫的不一樣，還是請告訴我們。</p>' +
      '<p class="bt-note" id="bt-no-issues" hidden>沒有符合的已知問題。</p>' +
      '<ul class="bt-list bt-known" aria-labelledby="bt-h-known">' + known.map(function (x) {
        return '<li data-item="' + x.k + '"><div class="bt-tx"><b>' + esc(x.t) + '</b><p>' + esc(x.d) + '</p>' + (x.go ? '<button type="button" class="bt-inl" data-b="open" data-go="' + esc(x.go) + '">' + esc(x.goT || '打開') + svg(IC.next) + '</button>' : '') + '</div></li>';
      }).join('') + '</ul>' +

      '<div class="bt-h"><h2 id="bt-h-tips">怎麼寫最有幫助</h2></div>' +
      '<ol class="bt-tips" aria-labelledby="bt-h-tips">' + TIPS.map(function (x, i) {
        return '<li><i>' + ['i.', 'ii.', 'iii.'][i] + '</i><div><b>' + esc(x[0]) + '</b><p>' + esc(x[1]) + '</p></div></li>';
      }).join('') + '</ol>' +
      '<button type="button" class="bt-go bt-go2" data-b="report">' + svg(IC.bug) + '回報問題</button>' +
    '</div>';
    if (state) paintFlags(state);
    paintVersion();
  }

  // 版本：網頁版本＋（App 裡才有的）App 第幾版
  function paintVersion() {
    if (!DIAG || !DIAG.build) return;
    DIAG.build().then(function (b) {
      var l = DIAG.label(b), el = document.getElementById('btver');
      if (!el) return;
      var parts = [l.web, l.app].filter(Boolean);
      if (!parts.length) return;
      el.textContent = parts.join(' · ');
      el.hidden = false;
    }, function () { /* 讀不到就不顯示 */ });
  }
  // 已知問題的現場確認：官方對話後端說好了，那一項就拿掉
  function liveCheck() {
    if (OF && typeof OF.status === 'function') {
      OF.status().then(function (s) { if (s && s.ready === true && !hidden.official) { hidden.official = true;
        view.querySelector('.bt-known [data-item=official]')?.remove();
        document.getElementById('btissues').textContent = view.querySelectorAll('.bt-known li').length + ' 項';
        filterLists(); } }, function () {});
    }
  }
  function report(kind) {
    var from = '';
    try { from = DIAG && DIAG.lastPage ? DIAG.lastPage(['Beta', 'Settings', 'Feedback']) : ''; } catch (e) { from = ''; }
    W.go('Feedback.html#' + kind + (from ? '&from=' + encodeURIComponent(from) : ''));
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-b]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-b');
    if (a === 'back') W.back();
    else if (a === 'report') report('bug');
    else if (a === 'idea') report('idea');
    else if (a === 'labIdea') W.go('Feedback.html#idea&from=Beta&experiment');
    else if (a === 'flag') {
      var enable = b.getAttribute('aria-checked') !== 'true';
      if (!lab.set(b.dataset.k, enable)) toast('未能變更設定');
      else toast(enable ? '已開啟，請到下方清單試用' : '已關閉');
    }
    else if (a === 'reset') toast(lab.reset() ? '已還原清單，保留勾選進度' : '這次開啟已停用實驗');
    else if (a === 'mine') W.go('Feedback.html#mine');
    else if (a === 'open') W.go(b.getAttribute('data-go'), b);
    else if (a === 'tick') {
      var k = b.getAttribute('data-k'), on = !DONE[k];
      if (on) DONE[k] = Date.now(); else delete DONE[k];
      lsSet('warmth.beta.tried', JSON.stringify(DONE));
      b.setAttribute('aria-checked', String(on));
      b.closest('li').classList.toggle('on', on);
      var n = TRY.filter(function (x) { return DONE[x.k]; }).length, c = document.getElementById('btcount');
      if (c) c.textContent = '試過 ' + n + ' / ' + TRY.length;
      filterLists();
      if (b.closest('li').hidden) (view.querySelector('.bt-try li:not([hidden]) .bt-chk') || document.getElementById('bt-empty')).focus();
      if (on && n === TRY.length) toast('全部試過了，謝謝你！');
    }
  });

  render();
  if (lab) lab.subscribe(paintFlags);
  liveCheck();
  window.__beta = { TRY: TRY, KNOWN: KNOWN, render: render };
})();
