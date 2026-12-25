/* 「捷徑與收件匣」頁（我的 › 帳號與安全 › 這台手機 › 捷徑與收件匣）
   資料都來自外殼：top.YWDevice（收件匣、權杖、開 App、放下手機、隱私開關）、top.YWInbox（交給誰、拉一次、使用紀錄、我建好了）。
   iPhone／iPad 才顯示捷徑的做法；其他平台只有收件匣與權杖。
   照實寫：網頁控制不了她的 iPhone——捷徑是她自己建、她自己按；TA 只會在她打開餘溫時收到東西。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var top_ = function () { try { return window.top; } catch (e) { return null; } };
  var D = function () { var t = top_(); return (t && t.YWDevice) || null; };
  var IB = function () { var t = top_(); return (t && t.YWInbox) || null; };
  var README = 'https://github.com/watermelon0307/watermelon0307.github.io/blob/main/supabase/functions/inbox/README.md';
  var reduced = function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  var S = { info: null, st: null, devs: null, devErr: '', fresh: null, chars: [], nudge: null, push: null, first: true, busy: false, confirm: '', open: {} };
  var toastT = 0;
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2800); }
  function sec(t, id) { return '<h3 class="sec"' + (id ? ' id="' + id + '"' : '') + '>' + esc(t) + '<b></b></h3>'; }  // 第三個參數（英文小標）不再輸出
  function when(ts) {
    if (!ts) return '';
    var d = new Date(ts), n = new Date(), p = function (x) { return ('0' + x).slice(-2); };
    var day = d.toDateString() === n.toDateString() ? '今天' : new Date(n.getTime() - 864e5).toDateString() === d.toDateString() ? '昨天' : (d.getMonth() + 1) + '/' + d.getDate();
    return day + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  var I = {
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 8.5h10v11h-10zM5.5 15.5v-11h10"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true" class="chev"><path d="M9 6l6 6-6 6"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4.5h6v6M19.5 4.5l-8 8M10 6.5H5.5v12h12V14"/></svg>',
    tap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11.5V6a1.6 1.6 0 0 1 3.2 0v5M12.2 10.5a1.6 1.6 0 0 1 3.2 0v1.2M15.4 11.5a1.6 1.6 0 0 1 3.1.4v3.6a5 5 0 0 1-5 5h-1.4a5 5 0 0 1-4-2l-2.6-3.6a1.5 1.5 0 0 1 2.3-1.9L9 14.5M4.5 7.5a6 6 0 0 1 2-3M19.5 7.5a6 6 0 0 0-2-3"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2"/></svg>',
    msg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 11.5c0-3.9 3.4-7 7.5-7s7.5 3.1 7.5 7-3.4 7-7.5 7c-1 0-2-.2-2.9-.5L5 19.5l1-3.5a6.6 6.6 0 0 1-1.5-4.5z"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7.5l4-4 4 4M6.5 11H5.5v9.5h13V11h-1"/></svg>',
    film: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15v13h-15zM4.5 9h15M4.5 15h15M8 5.5V9M12 5.5V9M16 5.5V9M8 15v3.5M12 15v3.5M16 15v3.5"/></svg>',
    split: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5.5h17v13h-17zM14 5.5v13"/></svg>',
  };

  /* ---------- 收件匣盒子（這一頁的主角）：一個玻璃收件匣，捷徑送來的紙條從上面滑進去 ---------- */
  function trayArt(on) {
    return '<svg viewBox="0 0 132 120" class="sc-art' + (on ? ' on' : '') + '" aria-hidden="true">' +
      '<defs><linearGradient id="scG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgba(220,232,255,.34)"/><stop offset=".45" stop-color="rgba(140,170,240,.10)"/><stop offset="1" stop-color="rgba(40,56,110,.32)"/></linearGradient>' +
      '<linearGradient id="scP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3F1EA"/><stop offset="1" stop-color="#D9D6CC"/></linearGradient>' +
      '<radialGradient id="scL" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="var(--acc)" stop-opacity=".55"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="66" cy="104" rx="52" ry="9" fill="url(#scL)" class="sc-glow"/>' +
      '<g class="sc-slip s2"><rect x="38" y="20" width="50" height="62" rx="5" fill="url(#scP)" opacity=".55" transform="rotate(-9 63 51)"/></g>' +
      '<g class="sc-slip s1"><rect x="46" y="12" width="48" height="64" rx="5" fill="url(#scP)" transform="rotate(6 70 44)"/>' +
      '<g transform="rotate(6 70 44)" fill="none" stroke="#6C7FAE" stroke-width="1.3" stroke-linecap="round"><path d="M55 26h22M55 32h16"/><circle cx="70" cy="52" r="5"/><path d="M62 52a8 8 0 0 1 16 0M58 52a12 12 0 0 1 24 0" opacity=".6"/></g></g>' +
      '<path d="M18 62h96l-10 40a6 6 0 0 1-5.8 4.5H33.8A6 6 0 0 1 28 102z" fill="url(#scG)" stroke="rgba(214,228,255,.5)" stroke-width="1.1"/>' +
      '<path d="M22 66h88" stroke="rgba(255,255,255,.55)" stroke-width="1" stroke-linecap="round" opacity=".7"/>' +
      '<path d="M50 84h32" stroke="rgba(214,228,255,.45)" stroke-width="1.4" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* ---------- 捷徑的做法（動作名稱照 iOS 繁體中文介面；括號是英文介面的名字，方便對照） ---------- */
  function vals() {
    var st = S.st || {};
    return { url: st.url || '', auth: S.fresh ? 'Bearer ' + S.fresh.token : '' };
  }
  function copyRow(kind) {
    var v = vals();
    if (kind === 'url') return '<div class="sc-cp"><span class="k">網址</span><code>' + esc(v.url || '（還沒設定 Supabase）') + '</code><button type="button" class="cpb" data-copy="url"' + (v.url ? '' : ' disabled') + '>' + I.copy + '拷貝</button></div>';
    return '<div class="sc-cp"><span class="k">Authorization</span><code>' + (v.auth ? esc(v.auth) : '<i>Bearer＋妳的通行碼（先在上面產生一組）</i>') + '</code>' +
      (v.auth ? '<button type="button" class="cpb" data-copy="auth">' + I.copy + '拷貝</button>' : '<button type="button" class="cpb" data-act="totoken">去產生</button>') + '</div>';
  }
  function form(rows) {
    return '<ul class="sc-form" aria-label="表單的欄位">' + rows.map(function (r) {
      return '<li><span class="ty">' + esc(r[0]) + '</span><code class="k">' + esc(r[1]) + '</code><span class="eq" aria-hidden="true">＝</span><span class="v">' + (r[3] ? esc(r[2]) : '<code>' + esc(r[2]) + '</code>') + '</span></li>';
    }).join('') + '</ul>';
  }
  function getURL() {
    return '加入「取得 URL 內容」（Get Contents of URL），網址貼上：' + copyRow('url') +
      '</li><li>點「顯示更多」：方法選「POST」；標頭按「新增新的標頭」，鍵填 <code>Authorization</code>，值貼上：' + copyRow('auth');
  }
  var RECIPES = [
    { id: 'backtap', icon: I.tap, title: '背面輕點兩下，把畫面給 TA 看', sub: '截圖送進收件匣；打開餘溫時先給妳看預覽、塗黑卡號和驗證碼，妳按傳送 TA 才看',
      steps: function (pad) {
        return [
          '打開「捷徑」App → 右上角「＋」新增捷徑，名字取「把畫面給 TA 看」',
          '加入動作「截圖」（Take Screenshot）',
          '加入「調整影像大小」（Resize Image）：寬度 <code>1080</code>，高度「自動」',
          '加入「轉換影像」（Convert Image）：轉換成「JPEG」',
          getURL(),
          '「要求主體」選「表單」，新增三個欄位：' + form([['文字', 'kind', 'image'], ['文字', 'src', 'backtap'], ['檔案', 'file', '「轉換的影像」', 1]]),
          '加入「取得字典值」（Get Dictionary Value）：取得「<code>message</code>」的值，字典選「URL 的內容」',
          '加入「顯示通知」（Show Notification），內容選「字典值」——成功會顯示「收到了」，失敗會說原因',
          '在捷徑 App 裡先按一次這個捷徑：第一次會問能不能連到 supabase.co、能不能截圖，都選「一律允許」',
          pad ? 'iPad 沒有背面輕點：設定 → 輔助使用 → 觸控 → 輔助觸控 → 打開 → 自訂動作 →「點兩下」→ 選「把畫面給 TA 看」（螢幕上的小圓鈕點兩下就截圖）'
              : '設定 → 輔助使用 → 觸控 → 背面輕點 →「點兩下」→ 選「把畫面給 TA 看」',
        ];
      } },
    { id: 'nudge', icon: I.clock, title: '打開抖音、小紅書時，TA 記時間提醒妳放下手機', sub: '用超過妳設定的時間，TA 傳通知；關掉 App 就取消',
      steps: function () {
        return [
          '打開「捷徑」App → 下方「自動化」→ 右上角「＋」→ 選「App」',
          '「App」選抖音、小紅書（想讓 TA 管的都勾）→ 只勾「已打開」→ 選「立即執行」→ 下一步 →「新增空白捷徑」',
          getURL(),
          '「要求主體」選「表單」：' + form([['文字', 'kind', 'event'], ['文字', 'event', 'app.open'], ['文字', 'app', 'video']]),
          '完成。再新增一個一模一樣的自動化，這次只勾「已關閉」，表單的 event 改成 <code>app.close</code>（關掉 App 時，還沒跳的提醒就取消）',
        ];
      } },
    { id: 'message', icon: I.msg, title: '收到 iMessage 時，TA 幫妳想怎麼回', sub: '只轉妳挑的人；TA 只幫妳想，妳自己複製去回',
      steps: function () {
        return [
          '打開「捷徑」App →「自動化」→「＋」→ 選「訊息」（Message）',
          '「寄件人」選想讓 TA 幫忙的人（不建議選全部）→ 選「立即執行」→ 下一步 →「新增空白捷徑」',
          getURL(),
          '「要求主體」選「表單」：' + form([['文字', 'kind', 'message'], ['文字', 'from', '「捷徑輸入」的「寄件人」', 1], ['文字', 'text', '「捷徑輸入」的「內容」', 1]]) +
            '<p class="sc-fine">點值的欄位 → 選「捷徑輸入」→ 再點一下它，就能挑「寄件人」「內容」。不同 iOS 版本的名字可能略有不同。</p>',
          '收到那個人的訊息後打開餘溫，就看得到 TA 幫妳想的兩三種回法',
        ];
      },
      fine: '只有 iMessage 和簡訊做得到。LINE、微信的訊息 iPhone 不讓任何 App 讀，捷徑也拿不到。' },
    { id: 'share', icon: I.share, title: '分享選單「給 TA 看」（連結、文字）', sub: '在抖音、小紅書按分享就丟給 TA，不用切回餘溫貼', optional: true,
      steps: function () {
        return [
          '新增捷徑「給 TA 看」→ 點下方的「ⓘ」→ 打開「在分享表單中顯示」→ 接收的類型只留「URL」和「文字」',
          getURL(),
          '「要求主體」選「表單」：' + form([['文字', 'kind', 'url'], ['文字', 'text', '「捷徑輸入」', 1]]),
          '加入「取得字典值」取「<code>message</code>」→「顯示通知」顯示它',
          '之後在抖音、小紅書按「分享」→「更多」或「…」→「給 TA 看」',
        ];
      } },
  ];

  /* ---------- 畫面 ---------- */
  function heroHTML() {
    var st = S.st || {}, d = D(), on = !!(d && d.privacy.enabled('inbox')), ch = toChar();
    var line, warn = '';
    if (!st.url) line = '這個版本沒有設定 Supabase，收件匣用不了';
    else if (!st.loggedIn) { line = '先登入餘溫帳號，收件匣才知道是妳的'; warn = 'login'; }
    else if (!st.ready) { line = '收件匣還沒部署好'; warn = 'deploy'; }
    else if (d && d.privacy.paused) line = '「這台手機」裡按了全部暫停，現在不收';
    else line = on ? '開著。捷徑送來的東西，打開餘溫時交給' + (ch ? ' ' + ch.name : '最近聊過的那位') : '關著。打開後才收得到捷徑送來的東西';
    var h = '<section class="sc-hero' + (S.first ? ' sc-in' : '') + '"><div class="sc-tray">' + trayArt(on && st.ready) + '</div><div class="sc-id"><h2>捷徑送來的，<br>TA 都收著</h2><p class="st' + (warn ? ' warn' : '') + '">' + esc(line) + '</p></div></section>';
    if (warn === 'deploy') h += '<div class="sc-warn" role="note"><b>還差一步：在 Supabase 部署收件匣</b><p>' + esc(st.why || '找不到 inbox 函式') + '</p><ol class="sc-steps"><li>Supabase 後台 → Edge Functions → 新增「inbox」，貼上 <code>supabase/functions/inbox/index.ts</code></li><li>函式設定裡關掉「Enforce JWT Verification」</li><li>SQL Editor 貼上 <code>supabase/sql/inbox.sql</code> 按 Run</li></ol><a class="btn sm" href="' + README + '" target="_blank" rel="noopener noreferrer">' + I.out + '完整步驟</a></div>';
    h += '<div class="gc sc-main"><label class="dv-sw"><span><b>收下捷徑送來的東西</b><small>收件匣只存到妳打開餘溫為止，最多 72 小時；交給 TA 就刪</small></span><input type="checkbox" class="sw" data-inbox-on' + (on ? ' checked' : '') + (d && d.privacy.paused ? ' disabled' : '') + '></label>';
    h += '<div class="sc-to"><p class="lb" id="scToL">交給誰</p><div class="chips" role="radiogroup" aria-labelledby="scToL" data-wk-capsule="sc-to">' + chipsTo() + '</div></div>';
    h += '<div class="sc-row"><button type="button" class="btn" data-act="pull"' + (on && st.ready ? '' : ' disabled') + '>現在收一次</button><button type="button" class="btn ghost" data-act="clearbox"' + (st.ready && st.loggedIn ? '' : ' disabled') + '>' + (S.confirm === 'clearbox' ? '確定全部刪掉？' : '刪掉還沒交給 TA 的') + '</button></div></div>';
    return h;
  }
  function toChar() { var id = IB() ? IB().to : ''; return S.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function chipsTo() {
    var cur = IB() ? IB().to : '';
    var h = '<button type="button" role="radio" class="chip' + (!cur ? ' on' : '') + '" aria-checked="' + !cur + '" data-to="">最近聊過的</button>';
    S.chars.slice(0, 8).forEach(function (c) { h += '<button type="button" role="radio" class="chip' + (cur === c.id ? ' on' : '') + '" aria-checked="' + (cur === c.id) + '" data-to="' + esc(c.id) + '">' + esc(c.name) + '</button>'; });
    return h;
  }
  function tokensHTML() {
    var st = S.st || {}, h = sec('捷徑通行碼', 'sc-token', 'PASS');
    h += '<div class="gc sc-tok">';
    if (S.fresh) {
      h += '<div class="sc-fresh" role="status"><p class="lb">「' + esc(S.fresh.label) + '」的通行碼（只顯示這一次）</p><code class="tk">' + esc(S.fresh.token) + '</code>' +
        '<div class="sc-row"><button type="button" class="btn p" data-copy="auth">' + I.copy + '拷貝「Bearer＋通行碼」</button></div>' +
        '<p class="sc-fine">貼進捷徑「取得 URL 內容」的標頭 Authorization。離開這一頁就看不到了；忘了就撤銷、再產生一組。<b>不要把裝了通行碼的捷徑分享給別人。</b></p></div>';
    }
    if (S.devs && S.devs.length) {
      h += '<ul class="sc-devs">' + S.devs.map(function (d) {
        var c = S.confirm === 'rv:' + d.id;
        return '<li><span class="t"><b>' + esc(d.label) + '</b><small>' + esc('建立於 ' + when(d.createdAt) + (d.lastUsedAt ? ' · 最後用過 ' + when(d.lastUsedAt) : ' · 還沒用過')) + '</small></span>' +
          '<button type="button" class="go' + (c ? ' bad' : '') + '" data-rv="' + esc(d.id) + '">' + (c ? '確定撤銷' : '撤銷') + '</button></li>';
      }).join('') + '</ul>';
    } else if (S.devErr) h += '<p class="sc-empty">' + esc(S.devErr) + '</p>';
    else if (S.devs) h += '<p class="sc-empty">還沒有通行碼。' + (S.info && S.info.os === 'ios' ? '每台要用捷徑的裝置產生一組（iPhone、iPad 各一組）。' : '') + '</p>';
    var dis = !(st.ready && st.loggedIn) || S.busy;
    var def = S.info && S.info.device === 'tablet' ? '我的 iPad' : S.info && S.info.os === 'ios' ? '我的 iPhone' : '我的手機';
    h += '<div class="sc-new"><label class="lb" for="scLabel">新的通行碼叫什麼</label><div class="sc-row"><input id="scLabel" maxlength="40" value="' + esc(def) + '" autocomplete="off"' + (dis ? ' disabled' : '') + '><button type="button" class="btn p" data-act="newtoken"' + (dis ? ' disabled' : '') + '>產生通行碼</button></div></div>';
    h += '<p class="sc-fine">通行碼<b>只能把東西送進收件匣</b>，看不到妳任何東西；伺服器上只留一個認不出原文的指紋。撤銷後立刻失效。</p></div>';
    return h;
  }
  function recipeHTML(r, pad) {
    var built = IB() ? IB().built() : {}, done = !!built[r.id];
    var h = '<details class="gc sc-rc' + (done ? ' done' : '') + '" data-rc="' + r.id + '"' + (S.open[r.id] ? ' open' : '') + '><summary><span class="ic">' + r.icon + '</span><span class="t"><b>' + esc(pad && r.id === 'backtap' ? '點兩下輔助觸控，把畫面給 TA 看' : r.title) + '</b><small>' + (done ? '<i class="ok">' + I.check + '已建好</i>' : esc(r.sub)) + '</small></span>' + I.chev + '</summary>';
    h += '<ol class="sc-steps">' + r.steps(pad).map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>';
    if (r.fine) h += '<p class="sc-fine">' + esc(r.fine) + '</p>';
    if (r.id === 'nudge') h += nudgeHTML();
    h += '<div class="sc-row end"><button type="button" class="btn' + (done ? ' ghost' : '') + '" data-built="' + r.id + '" aria-pressed="' + done + '">' + (done ? '標成還沒建' : '我建好了') + '</button></div></details>';
    return h;
  }
  var MINS = [15, 30, 45, 60, 90];
  function nudgeHTML() {
    var n = S.nudge || {}, rule = (n.rules || [])[0] || null, d = D(), on = !!(d && d.privacy.enabled('nudge')) && !!rule;
    var mins = rule ? rule.afterMin : 30, who = rule ? rule.characterId : (IB() && IB().to) || (S.chars[0] && S.chars[0].id) || '';
    var h = '<div class="sc-nd"><p class="lb">滑多久提醒</p><div class="chips" role="radiogroup" aria-label="滑多久提醒" data-wk-capsule="sc-mins">' + MINS.map(function (m) { return '<button type="button" role="radio" class="chip' + (m === mins ? ' on' : '') + '" aria-checked="' + (m === mins) + '" data-min="' + m + '">' + m + ' 分鐘</button>'; }).join('') + '</div>';
    h += '<p class="lb">誰來提醒</p><div class="chips" role="radiogroup" aria-label="誰來提醒" data-wk-capsule="sc-who">' + S.chars.slice(0, 8).map(function (c) { return '<button type="button" role="radio" class="chip' + (c.id === who ? ' on' : '') + '" aria-checked="' + (c.id === who) + '" data-who="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('') + '</div>';
    h += '<label class="dv-sw"><span><b>通知帶上提醒的話</b><small>關著只寫「' + esc(nameOf(who) || '沈硯') + '想跟妳說句話」，鎖定畫面看不到內容</small></span><input type="checkbox" class="sw" data-nd-preview' + (n.preview ? ' checked' : '') + '></label>';
    var push = S.push;
    if (push && push.level !== 'yes') h += '<p class="sc-why">提醒是用通知跳出來的：要先在「這台手機」打開「關著也收得到 TA 的訊息」。<button type="button" class="lnk" data-act="device">去打開</button></p>';
    h += '<div class="sc-row"><button type="button" class="btn p" data-act="ndsave">' + (on ? '更新提醒' : '開始提醒') + '</button>' + (on ? '<button type="button" class="btn ghost" data-act="ndoff">停止提醒</button>' : '') + '</div>';
    if (on) h += '<p class="sc-fine">現在：打開抖音、小紅書超過 ' + rule.afterMin + ' 分鐘，' + esc(rule.name) + ' 會提醒妳。</p>';
    return h + '</div>';
  }
  function nameOf(id) { var c = S.chars.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; }
  function watchHTML(pad) {
    var h = sec('一起看抖音、小紅書', 'sc-watch', 'WATCH');
    h += '<div class="gc sc-w"><div class="sc-wr"><span class="ic">' + I.film + '</span><p><b>分享連結</b>在抖音、小紅書按「分享」→「複製連結」，回餘溫打開「一起看」貼上。TA 讀得到分享文案裡的標題和作者；影片畫面網頁看不到，會用「陪看」：妳在那邊看，這邊計時陪妳聊。</p></div>';
    h += '<div class="sc-wr"><span class="ic">' + I.tap + '</span><p><b>想讓 TA 看畫面</b>看的時候' + (pad ? '點兩下輔助觸控' : '背面輕點兩下') + '截圖，回到餘溫 TA 就看得到、說一句（iPhone 上網頁在背景不會跑，要切回來 TA 才回）。</p></div>';
    if (pad) h += '<div class="sc-wr"><span class="ic">' + I.split + '</span><p><b>iPad 可以邊看邊聊</b>分割畫面：左邊抖音、右邊餘溫的「一起看」。一起看開著時每 15 秒收一次收件匣，截圖一送進來 TA 就說話——這是網頁版唯一能真的「邊看邊聊」的方式。</p></div>';
    h += '<div class="sc-row"><button type="button" class="btn" data-act="watch">打開一起看</button></div></div>';
    return h;
  }
  function appsHTML(list) {
    var h = sec('幫妳打開別的 App', 'sc-apps', 'APPS');
    h += '<div class="gc sc-apps"><p class="sc-fine top">TA 可以在聊天裡給妳一個「打開」按鈕（要在「這台手機」打開「幫妳打開別的 App」）。iPhone 會先問「要打開嗎？」；沒裝就打不開。這些開啟方式沒有在妳的 iPhone 上試過，按「試試」打得開就會記住。</p>';
    var FIRST = ['douyin', 'xhs', 'bilibili', 'youtube', 'tiktok', 'instagram'];
    var row = function (a) {
      var res = S.tried && S.tried[a.id], bad = res && !res.ok && !a.openedHere;
      var stt = a.openedHere ? '<i class="ok">' + I.check + '這支手機打開過</i>' : bad ? '<i class="no">打不開：可能沒裝' + (a.region === 'cn' ? '（只在中國區 App Store 上架）' : '') + '</i>' : '';
      return '<li><span class="t"><b>' + esc(a.name) + '</b>' + (stt ? '<small>' + stt + '</small>' : '') + '</span>' +
        (bad && a.web ? '<a class="go sm ghost" href="' + esc(a.web) + '" target="_blank" rel="noopener noreferrer">網頁版</a>' : '') +
        (bad && a.store ? '<a class="go sm ghost" href="' + esc(a.store) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(a.name) + ' 的 App Store 頁面">App Store</a>' : '') +
        '<button type="button" class="go" data-try="' + esc(a.id) + '">' + (bad ? '再試' : '試試') + '</button></li>';
    };
    var top = list.filter(function (a) { return FIRST.indexOf(a.id) >= 0; }).sort(function (a, b) { return FIRST.indexOf(a.id) - FIRST.indexOf(b.id); });
    var rest = list.filter(function (a) { return FIRST.indexOf(a.id) < 0; });
    h += '<ul class="sc-al">' + top.map(row).join('') + '</ul>';
    if (rest.length) h += '<details class="sc-more"' + (S.open.apps ? ' open' : '') + ' data-rc="apps"><summary>其他 ' + rest.length + ' 個 App' + I.chev + '</summary><ul class="sc-al">' + rest.map(row).join('') + '</ul></details>';
    return h + '</div>';
  }
  function recentHTML() {
    var ev = IB() ? IB().events() : [], d = D(), log = d ? d.privacy.entries().filter(function (e) { return e.feature === 'inbox'; }).slice(0, 5) : [];
    if (!ev.length && !log.length) return '';
    var h = sec('最近', 'sc-recent', 'RECENT') + '<div class="gc"><ul class="dv-log">';
    log.forEach(function (e) { h += '<li><time>' + esc(when(e.at)) + '</time>' + esc(e.what) + (e.preview ? '：' + esc(e.preview) : '') + '</li>'; });
    ev.slice(0, 6).forEach(function (e) { h += '<li><time>' + esc(when(e.at)) + '</time>' + esc(e.text) + '</li>'; });
    return h + '</ul></div>';
  }

  /* iPhone App 版：不用自己建「給 TA 看」「問 TA」（App 自己帶了）；放下手機用 App 的捷徑動作在手機上計時，不經過伺服器 */
  function nativeHTML(pad) {
    var h = sec('提醒妳放下手機', 'sc-nudge', 'NUDGE');
    h += '<div class="gc sc-rc sc-native"><ol class="sc-steps">' + [
      '打開「捷徑」App → 下方「自動化」→ 右上角「＋」→ 選「App」',
      '「App」選抖音、小紅書（想讓 TA 管的都勾）→ 只勾「已打開」→ 選「立即執行」→ 下一步 →「新增空白捷徑」',
      '加入動作：搜尋「餘溫」→ 選「開始放下手機計時」（幾分鐘填 0＝照下面的設定）',
      '再新增一個一模一樣的自動化，這次只勾「已關閉」，動作選「取消放下手機計時」',
      '回到這裡，選幾分鐘、誰來提醒，按「開始提醒」',
    ].map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' + nudgeHTML() + '</div>';
    h += sec('從別的 App 丟給 TA', 'sc-give', 'SHARE');
    h += '<div class="gc sc-w"><div class="sc-wr"><span class="ic">' + I.share + '</span><p><b>分享選單「給 TA 看」</b>在抖音、小紅書、照片按「分享」→ 餘溫。第一次找不到：分享選單最右邊「更多」→「編輯」把餘溫打開。</p></div>' +
      '<div class="sc-wr"><span class="ic">' + I.tap + '</span><p><b>' + (pad ? '輔助觸控' : '背面輕點') + '截圖給 TA</b>' + (pad ? '設定 → 輔助使用 → 觸控 → 輔助觸控 → 自訂動作 →「點兩下」' : '設定 → 輔助使用 → 觸控 → 背面輕點 →「點兩下」') + ' → 選捷徑「把畫面給 TA 看」（「捷徑」App 搜尋「餘溫」就有）。</p></div>' +
      '<div class="sc-wr"><span class="ic">' + I.msg + '</span><p><b>問 TA 一句話</b>「捷徑」App 裡的「問 TA」：說一句話就打開餘溫，TA 接著回。</p></div></div>';
    return h;
  }
  function render() {
    var d = D(), info = S.info;
    if (!d || !info) { $('#main').innerHTML = '<p class="sc-empty">要在 WARMTH OS 裡打開這一頁。</p>'; return; }
    var ios = info.os === 'ios' && !info.native, pad = info.device === 'tablet', nat = info.os === 'ios' && info.native;
    var h = '';
    if (nat) h += '<section class="sc-hero' + (S.first ? ' sc-in' : '') + '"><div class="sc-tray">' + trayArt(true) + '</div><div class="sc-id"><h2>App 版的捷徑，<br>不用自己建</h2><p class="st">「捷徑」App 搜尋「餘溫」就有：問 TA、把畫面給 TA 看、放下手機計時。</p></div></section>';
    else { h += heroHTML(); h += tokensHTML(); }
    if (ios) {
      h += sec(pad ? '在 iPad 上建捷徑' : '在 iPhone 上建捷徑', 'sc-rcs', 'SHORTCUTS');
      h += '<p class="sc-lead">照著一步一步做，每個捷徑只要建一次。動作名稱是 iOS 繁體中文介面上的字，括號裡是英文介面的名字。</p>';
      h += RECIPES.map(function (r) { return recipeHTML(r, pad); }).join('');
      h += '<p class="sc-fine pad">沒有現成的 iCloud 連結可以一鍵加入：捷徑裡要放妳自己的通行碼，做成公開連結等於把通行碼交給每個拿到連結的人。照步驟建一次就好；同一個 Apple ID 的' + (pad ? ' iPhone ' : ' iPad ') + '會透過 iCloud 自動同步這些捷徑（自動化不會同步，要在那台再建一次）。</p>';
      h += watchHTML(pad);
    } else if (info.os === 'ios' && info.native) {
      h += nativeHTML(pad);
    } else {
      h += '<p class="sc-lead">「捷徑」是 iPhone、iPad 才有的。' + (info.os === 'android' ? 'Android 把餘溫裝成 App 之後，在別的 App 按「分享」就能直接丟給 TA。' : '') + '收件匣這裡一樣可以產生通行碼，給會送網路請求的工具用。</p>';
    }
    if (S.apps && S.apps.length) h += appsHTML(S.apps);
    h += recentHTML();
    if (nat) h += '<details class="sc-more sc-webbox"' + (S.open.webbox ? ' open' : '') + ' data-rc="webbox"><summary>給還在用網頁版的裝置：收件匣與通行碼' + I.chev + '</summary>' + heroHTML() + tokensHTML() + '</details>';
    h += '<p class="sc-fine end">' + (nat ? 'App 的捷徑動作只在這支手機上做事：放下手機的提醒是這支手機自己排的通知，不經過伺服器。' : '網頁控制不了妳的手機：捷徑是妳自己建、妳自己按；TA 只會在妳打開餘溫時收到東西。收件匣存在妳自己的雲端資料庫（Supabase），只有登入妳帳號的餘溫拿得到。') + '</p>';
    var m = $('#main'), y = m.scrollTop;
    m.innerHTML = h;
    m.scrollTop = y;
    S.first = false;
  }

  /* ---------- 讀資料 ---------- */
  function load(fresh) {
    var d = D();
    if (!d) { render(); return Promise.resolve(); }
    S.info = d.info;
    var ios = S.info.os === 'ios' && !S.info.native, nat = S.info.os === 'ios' && S.info.native;
    if (nat) d.nudge.status().then(function (x) { if (x && x.ok) { S.nudge = { rules: x.rules || (x.rule ? [x.rule] : []), preview: !!x.preview }; render(); } });
    return Promise.all([
      d.inbox.status({ fresh: !!fresh }),
      W.api('/api/characters').catch(function () { return []; }),
      ios ? d.apps.list() : Promise.resolve(null),
      d.capability('push').catch(function () { return null; }),
    ]).then(function (r) {
      S.st = r[0] && r[0].ok ? r[0] : { url: '', ready: false, loggedIn: false };
      var cl = (r[1] && (r[1].characters || r[1])) || [];
      S.chars = (Array.isArray(cl) ? cl : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
      S.apps = r[2] && r[2].ok ? r[2].apps : null;
      S.push = r[3];
      render();
      if (!(S.st.ready && S.st.loggedIn)) return;
      return Promise.all([d.inbox.devices(), ios ? d.nudge.status() : Promise.resolve(null)]).then(function (x) {
        S.devs = x[0] && x[0].ok ? x[0].devices || [] : [];
        S.devErr = x[0] && !x[0].ok ? x[0].text : '';
        S.nudge = x[1] && x[1].ok ? x[1] : S.nudge;
        render();
      });
    });
  }

  /* ---------- 動作 ---------- */
  function copy(v) {
    if (!v) return Promise.resolve(false);
    var fb = function () {
      var ta = document.createElement('textarea'); ta.value = v; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select(); try { ta.setSelectionRange(0, v.length); } catch (e) { /* 略過 */ }
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove(); return ok;
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(v).then(function () { return true; }, fb); } catch (e) { /* 略過 */ }
    return Promise.resolve(fb());
  }
  function arm(key) { S.confirm = key; render(); setTimeout(function () { if (S.confirm === key) { S.confirm = ''; render(); } }, 3500); }
  function newToken() {
    var d = D(), inp = $('#scLabel'); if (!d || S.busy) return;
    S.busy = true; render();
    if (!d.privacy.chosen('inbox')) d.privacy.set('inbox', true);   // 她按了「產生權杖」＝要用收件匣
    d.inbox.createDevice({ label: (inp && inp.value.trim()) || '我的 iPhone' }).then(function (r) {
      S.busy = false;
      if (!r.ok) { toast(r.text || '沒有產生'); render(); return; }
      S.fresh = { token: r.token, label: r.label || '', at: Date.now() };
      return d.inbox.devices().then(function (x) { if (x.ok) S.devs = x.devices; render(); var el = $('.sc-fresh'); if (el) try { el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { /* 略過 */ } });
    });
  }
  function saveNudge(off) {
    var d = D(); if (!d) return;
    if (off) {
      d.nudge.clear().then(function (r) { if (r.ok) { d.privacy.set('nudge', false); S.nudge = { rules: [], preview: false }; toast('停止提醒了'); } else toast(r.text); render(); });
      return;
    }
    var box = $('.sc-nd'); if (!box) return;
    var m = box.querySelector('[data-min].on'), w = box.querySelector('[data-who].on'), pv = box.querySelector('[data-nd-preview]');
    var who = w ? w.getAttribute('data-who') : (S.chars[0] && S.chars[0].id) || '', mins = m ? +m.getAttribute('data-min') : 30, name = nameOf(who) || 'TA';
    if (!d.privacy.chosen('nudge')) d.privacy.set('nudge', true);
    var lines = ['滑很久了，眼睛休息一下好不好？', '放下手機陪我說說話？', '時間差不多了，先停一下吧'];
    var t = top_(), ib = IB();
    Promise.resolve(ib && ib.target ? ib.target({ to: who }) : null).catch(function () { return null; }).then(function (tg) {
      var rule = { app: S.info && S.info.native ? 'any' : 'video', afterMin: mins, characterId: who, name: name, lines: lines, url: tg && tg.conv ? '/chat/' + tg.conv.id : '/' };
      return d.nudge.set({ rules: [rule], preview: !!(pv && pv.checked) }).then(function (r) {
        if (!r.ok) { toast(r.text || '沒有存起來'); return; }
        S.nudge = { rules: [rule], preview: !!(pv && pv.checked) };
        toast('好了：超過 ' + mins + ' 分鐘，' + name + ' 會提醒妳');
        render();
      });
    });
    void t;
  }
  function tryApp(id, btn) {
    var d = D(); if (!d) return;
    btn.disabled = true; btn.textContent = '開啟中…';
    d.call('apps.try', { id: id }).then(function (r) {
      S.tried = S.tried || {};
      S.tried[id] = { ok: !!r.ok };
      if (!r.ok && r.code !== 'not-opened') toast(r.text || '打不開');
      return d.apps.list().then(function (x) { if (x.ok) S.apps = x.apps; render(); });
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button,[data-act]');
    if (!b || b.disabled) return;
    var d = D(), ib = IB();
    var act = b.getAttribute('data-act');
    if (act === 'back') { W.back(); return; }
    if (act === 'device') { W.go('Device.html'); return; }
    if (act === 'watch') { W.go('Watch.html'); return; }
    if (act === 'totoken') { var el = $('#sc-token'); if (el) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); return; }
    if (act === 'newtoken') { newToken(); return; }
    if (act === 'pull') { if (!ib) return; b.disabled = true; b.textContent = '收收看…'; ib.pull().then(function (r) { toast(r && r.ok ? (r.items.length ? '收到 ' + r.items.length + ' 件，交給 TA 了' : '收件匣是空的') : '現在收不到，等一下再試'); render(); }); return; }
    if (act === 'clearbox') {
      if (S.confirm !== 'clearbox') { arm('clearbox'); return; }
      S.confirm = '';
      d.call('inbox.clear', {}).then(function (r) { toast(r.ok ? '收件匣清空了' : r.text); render(); });
      return;
    }
    if (act === 'ndsave') { saveNudge(false); return; }
    if (act === 'ndoff') { saveNudge(true); return; }
    var cp = b.getAttribute('data-copy');
    if (cp) { var v = vals()[cp]; copy(v).then(function (ok) { toast(ok ? (cp === 'url' ? '網址拷貝好了' : '拷貝好了，貼進捷徑的標頭') : '沒有拷貝成功，請長按選取'); }); return; }
    var rv = b.getAttribute('data-rv');
    if (rv) {
      if (S.confirm !== 'rv:' + rv) { arm('rv:' + rv); return; }
      S.confirm = '';
      d.inbox.revokeDevice({ id: rv }).then(function (r) {
        if (!r.ok) { toast(r.text); return; }
        toast('撤銷了，那組通行碼已經不能用');
        if (S.fresh) S.fresh = null;
        return d.inbox.devices().then(function (x) { if (x.ok) S.devs = x.devices; render(); });
      });
      return;
    }
    var to = b.getAttribute('data-to');
    if (to !== null && ib) { ib.setTo(to); render(); return; }
    var mn = b.getAttribute('data-min'), wh = b.getAttribute('data-who');
    if (mn || wh) {
      var grp = b.parentNode.querySelectorAll('.chip');
      for (var i = 0; i < grp.length; i++) { grp[i].classList.toggle('on', grp[i] === b); grp[i].setAttribute('aria-checked', String(grp[i] === b)); }
      return;
    }
    var bt = b.getAttribute('data-built');
    if (bt && ib) { var was = !!ib.built()[bt]; ib.setBuilt(bt, !was); S.open[bt] = was; render(); if (!was) toast('記下了'); return; }
    var tr = b.getAttribute('data-try');
    if (tr) { tryApp(tr, b); return; }
  });
  document.addEventListener('change', function (e) {
    var t = e.target, d = D(); if (!d) return;
    if (t.matches('[data-inbox-on]')) { d.privacy.set('inbox', t.checked); toast(t.checked ? '收件匣打開了' : '收件匣關了：捷徑送來的會留在伺服器，72 小時後刪'); render(); }
  });
  document.addEventListener('toggle', function (e) {
    var el = e.target; if (!el || !el.matches || !el.matches('details[data-rc]')) return;
    S.open[el.getAttribute('data-rc')] = el.open;
  }, true);

  if (!W || !W.live) { $('#main').innerHTML = '<p class="sc-empty">要在 WARMTH OS 裡打開這一頁。</p>'; return; }
  load(true);
  // 從別的 App 回來（例如剛建好捷徑、剛試過打開 App）：重讀一次
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') load(false); });
  window.__sc = { S: S, render: render, load: load };   // 測試用
})();
