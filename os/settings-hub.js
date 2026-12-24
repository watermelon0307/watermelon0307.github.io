/* WARMTH OS 設定：分類總覽（os/settings-hub.js，在 adapters.js 之後載入）
   原本設定是一長串三十多列。現在第一頁只有：搜尋、介面工作室、七個分類；點分類才看到那一類的項目，搜尋可以直接找到任何一列。
     外觀與個人化｜通知與聲音｜陪伴與聊天｜帳號與錢包｜系統與裝置｜連線與服務｜幫助與關於
   文字：一列＝功能名稱（2～8 字）＋目前狀態或一句 12 字內的說明；單行列高 52、雙行 62（os/skin/DESIGN.md「文案與列高」）。詳細說明放到點進去的那一頁。
   做法：不搬動 React 的列，只依分類把不屬於這一類的藏起來，分隔線重新排。adapters.js 加的列（不是 React 的）可以搬：頭像框、轉場、動效接到外觀的卡片後面。
   外觀與個人化＝介面工作室（#sthero，配色、桌布、字體、圖示、鍵盤、聊天室都在裡面）＋系統配色（一列，連到工作室的配色分頁：Studio.dc.html#tone）＋裝扮＋動效，外觀的東西不放在別的地方。
   多語：分類、搜尋、這裡加的列都走 os/i18n.js（T）；列的分類看 data-wos／卡片的 data-sh，不看中文字（日文、英文介面也分得對）。
   直接開到某一類：Settings.dc.html#notify（look｜notify｜companion｜account｜service｜device｜help）；設定已經開著時，寫 localStorage['warmth.settings.open']='notify' 再切過來。
   帳號與錢包的「雲端存檔」：top.YWCloud 有的時候才出現（status()／open()，狀態變了會收到 yw-cloud-change）。
   內測期間（top.YWDiag.channel＝'beta'，yw-diag.js）：第一頁最上面一列「內測版 · 網頁版本」＋「回報問題」；幫助與關於多一列「內測說明」；
   關於與安全的版本換成真的網頁版本（App 裡再加 App 第幾版）。「回報問題」打開 Feedback.html#bug&from=你剛剛在的畫面。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;

  var CATS = [
    { k: 'look', n: '外觀與個人化', s: '配色・裝扮・動效', c: ['#C9A7FF', '#7B6BFF'], d: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01' },
    { k: 'notify', n: '通知與聲音', s: '通知・勿擾・鈴聲', c: ['#FFC15E', '#FF7A59'], d: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4' },
    { k: 'companion', n: '陪伴與聊天', s: '主動訊息・回覆・黑名單', c: ['#FF9EC0', '#E0609A'], d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' },
    { k: 'account', n: '帳號與錢包', s: '帳號・會員・語言', c: ['#F6EBD0', '#B8955A'], d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0' },
    { k: 'device', n: '系統與裝置', s: '權限・鎖屏・備份', c: ['#A8E6D8', '#3F9C8C'], d: 'M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5zM11 17.5h2' },
    { k: 'service', n: '連線與服務', s: 'AI・音樂・診斷', c: ['#8FD3FF', '#4F7BFF'], d: 'M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0zM12 16v5' },
    { k: 'help', n: '幫助與關於', s: '回饋・公告・版本', c: ['#C9F2E6', '#4FA88C'], d: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.6 9.4a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.1-2.4 3.6M12 17h.01' }
  ];
  function catN(c) { return T('set.cat.' + c.k, c.n); }
  function catS(c) { return T('set.cat.' + c.k + '.s', c.s); }
  var BY_ID = { fluid:'look', frames: 'look', trans: 'look', vautoplay: 'notify', fx: 'look', tonelink: 'look', artboards: 'look', widgets: 'look',
    length: 'companion', tone: 'companion', agechk: 'companion', phone: 'companion', fav: 'companion', read: 'companion', pet: 'companion',
    widgets: 'companion', todo: 'companion', priv: 'companion', speech: 'companion', blocklist: 'companion', initpolicy: 'companion', sendkey: 'companion', voicebars: 'companion', chathud: 'companion', chattools: 'companion',
    identity: 'account', security: 'account', cloud: 'account', store: 'account', lang: 'account', logout: 'account', music: 'service', sing: 'service', ai: 'service', mcp: 'service', diag: 'service',
    corehub: 'device', guide: 'device', ring: 'notify', install: 'device', device: 'device', screenlock: 'device', localdraft: 'device', recovery: 'device', backup: 'device', restore: 'device', perf: 'help', feedback: 'help', notice: 'help', about: 'help', beta: 'help' };
  var BY_TEXT = [
    [/裝扮空間|装扮空间|流暢優先|流畅优先/, 'look'],
    [/訊息通知|通知預覽|深夜勿擾|來電鈴聲|聲音與通話|声音与通话|App 配樂|App 配乐/, 'notify']
  ];
  // 系統配色：選色調的卡片在介面工作室的配色分頁（Studio.dc.html#tone）；這裡只放一列連過去，顯示目前用的是哪一個。值存在 warmth.ui.tone（霧＝不存）
  var TONE_ZH = { mist: '霧', night: '夜', deep: '深夜', graphite: '灰', auto: '跟隨系統', sakura: '粉', mint: '薄荷', violet: '紫藤', amber: '琥珀', ocean: '海藍', aero: '晴空水境', lagoon: '暮光潟湖',
    animeglass: 'Anime Glass', y2ksilver: 'Y2K Silver', darkroom: 'Darkroom', purewhite: 'Pure White', deardiary: 'Dear Diary', pixel: '像素機', magazine: '雜誌', capsule: '膠囊', snow: '淨白' };
  var TONE_KEYS = '配色 顏色 颜色 色調 主題 主题 系統配色 系统配色 深色 淺色 tone color colour theme dark light';
  function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icon(d) { return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"></path></svg>'; }
  var CHEV = '<svg class="sh-chev" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  var PICK = CHEV.replace('M9 6l6 6-6 6', 'M8 10l4-4 4 4M8 14l4 4 4-4');   // 點了就在原地換下一個值的列
  function diagApi() { try { var D = window.top.YWDiag; return D && typeof D.snapshot === 'function' ? D : null; } catch (e) { return null; } }
  function curTone() { var k = ''; try { k = localStorage.getItem('warmth.ui.tone') || ''; } catch (e) { k = ''; } return Object.prototype.hasOwnProperty.call(TONE_ZH,k) ? k : 'mist'; }
  function toneName(k) { return T('tone.' + k, TONE_ZH[k]); }

  W.adapt('Settings', function () {
    var root = W.root(), sc = root && root.querySelector('#stmain');
    if (!sc || sc.__hub) return;
    sc.__hub = true;
    css();
    var mode = 'hub', cat = '', q = '';
    var hero = sc.querySelector('#sthero') || sc.querySelector('a[href="Studio.dc.html"].tap');
    if (hero) hero.classList.add('sh-hero');

    // 系統配色：一列，接在「外觀」卡片（#stdress）最上面，點了開到介面工作室的配色分頁（工作室已經開著時，靠 warmth.studio.open 這張字條切過去）
    var toneRow = document.createElement('button');
    toneRow.type = 'button'; toneRow.className = 'row'; toneRow.setAttribute('data-wos', 'tonelink');
    toneRow.innerHTML = '<span class="tile">' + icon('M12 3.5s-6 6.4-6 10.5a6 6 0 0 0 12 0c0-4.1-6-10.5-6-10.5z') + '</span>' +
      '<span style="flex:1;min-width:0"><span class="rt"></span><span class="rs"></span></span>' + CHEV;
    function paintTone() {
      var k = curTone(), rt = toneRow.querySelector('.rt'), rs = toneRow.querySelector('.rs');
      rt.textContent = T('tone.title', '系統配色');
      rs.textContent = toneName(k);
      // 搜尋用的字：配色、主題…，加上每個色調在目前語言的名字
      toneRow.setAttribute('data-sh-keys', TONE_KEYS + ' ' + Object.keys(TONE_ZH).map(function (x) { return toneName(x) + ' ' + TONE_ZH[x]; }).join(' '));
    }
    paintTone();
    var artRow = toneRow.cloneNode(true);
    artRow.dataset.wos = 'artboards';
    artRow.dataset.shKeys = '主題 主題工作室 畫板 动态壁纸 桌布 動態桌布 動畫 桌面 桌布工坊 motion wallpaper theme studio 壁紙 배경화면';
    artRow.querySelector('.tile').innerHTML = icon('M3 6Q3 4 5 4H19Q21 4 21 6V18Q21 20 19 20H5Q3 20 3 18ZM3 16L9 10L14 15L17 12L21 16M15 9H15.1');
    artRow.querySelector('.rt').textContent = T('artwork.title','動態桌布工坊');
    artRow.querySelector('.rs').textContent = T('artwork.sub','圖層・動畫・配色');
    artRow.addEventListener('click',function(){W.openApp('#/studio?art=1');});
    var widgetsRow=artRow.cloneNode(true);
    widgetsRow.dataset.wos='widgets';
    widgetsRow.dataset.shKeys='widgets 桌面 小組件 小组件 ウィジェット 위젯';
    widgetsRow.querySelector('.tile').innerHTML=icon('M3 3H12V12H3ZM16 3H21V8H16ZM16 12H21V21H16ZM3 16H12V21H3Z');
    widgetsRow.querySelector('.rt').textContent=T('widget.title','小組件');
    widgetsRow.querySelector('.rs').textContent=T('widget.sub','排列與顯示權限');
    widgetsRow.addEventListener('click',function(){W.go('Widgets.html',widgetsRow);});
    toneRow.addEventListener('click', function () {
      try { localStorage.setItem('warmth.studio.open', 'quick:tone'); } catch (er) { /* 存不了就只靠網址 */ }
      W.go('Studio.dc.html#tone', toneRow);
    });
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.ui.tone') paintTone(); });

    // 總覽：搜尋＋分類
    var hub = document.createElement('div');
    hub.className = 'sh-hub';
    hub.innerHTML = '<label class="sh-search"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' +
      '<input type="search" placeholder="' + esc(T('set.search.ph', '搜尋設定')) + '" aria-label="' + esc(T('set.search.ph', '搜尋設定')) + '" enterkeyhint="search" autocomplete="off"><button type="button" class="sh-x" aria-label="' + esc(T('set.search.clear', '清除搜尋')) + '"><svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></label>';
    var grid = document.createElement('div');
    grid.className = 'sh-grid';
    grid.innerHTML = CATS.map(function (c) {
      return '<button type="button" class="sh-cat" data-cat="' + c.k + '"><span class="tile">' + icon(c.d) + '</span>' +
        '<span class="sh-tx"><b>' + esc(catN(c)) + '</b><small>' + esc(catS(c)) + '</small></span>' + CHEV + '</button>';
    }).join('');
    var bar = document.createElement('div');
    bar.className = 'sh-bar';
    bar.innerHTML = '<b role="heading" aria-level="1"></b>';
    var backBtn = document.createElement('button');
    backBtn.type = 'button'; backBtn.className = 'sh-back'; backBtn.setAttribute('aria-label', T('set.back', '返回設定'));
    backBtn.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
    var topRow = sc.firstElementChild; if (topRow) topRow.insertBefore(backBtn, topRow.firstChild);
    var none = document.createElement('p');
    none.className = 'sh-none';
    none.textContent = T('set.none', '找不到相關設定');

    // 順序：標題 → 搜尋 → （分類頁的返回列）→ 介面工作室 → 分類列表｜各張卡片。介面工作室是 React 的元素，不搬它，其他的插在它前後
    var anchor = hero ? hero.nextSibling : sc.children[3] || null;
    sc.insertBefore(hub, hero || anchor);
    sc.insertBefore(bar, hero || anchor);
    sc.insertBefore(grid, anchor);
    var secs = Array.prototype.filter.call(sc.children, function (e) { return e.classList.contains('sec'); });
    var dangerSec = secs.filter(function (e) { return /危險區|危险区/.test(e.textContent); })[0];   // 區段標題不翻譯（分類模式下都藏著），只拿來定位
    var danger = dangerSec ? dangerSec.nextElementSibling : null;
    if (danger) danger.setAttribute('data-sh', 'device');
    var footer = sc.lastElementChild;
    sc.insertBefore(none, footer);

    // ---------- 內測：最上面一列（只在第一頁）、幫助與關於的「內測說明」、關於與安全的版本 ----------
    var D = diagApi(), beta = !!(D && D.channel === 'beta'), verTxt = { web: '', app: '' };
    var betaBar = null, betaRow = null, betaDv = null;
    if (beta) {
      betaBar = document.createElement('div');
      betaBar.className = 'sh-beta';
      betaBar.innerHTML = '<button type="button" class="sh-beta-g" data-sb="guide">' +
        '<span class="sh-beta-tx"><b>' + esc(T('beta.guide', '內測說明')) + '</b><small></small></span></button>' +
        '<button type="button" class="sh-beta-r" data-sb="report">' + icon('M8 9a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM12 9v9M4 12h4M16 12h4M5 7l3 2M19 7l-3 2M5 18l3-2M19 18l-3-2') + esc(T('beta.report', '回報問題')) + '</button>';
      sc.insertBefore(betaBar, hub);
      betaBar.addEventListener('click', function (e) {
        var b = e.target.closest('[data-sb]'); if (!b) return;
        if (b.getAttribute('data-sb') === 'report') report(); else W.go('Beta.html', b);
      });
    }
    function report() {
      var from = '';
      try { var D2 = diagApi(); from = D2 && D2.lastPage ? D2.lastPage(['Settings', 'Beta', 'Feedback']) : ''; } catch (e) { from = ''; }
      W.go('Feedback.html#bug' + (from ? '&from=' + encodeURIComponent(from) : ''));
    }
    function shortVer(v) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(v || ''); return m ? m[1] + '.' + m[2] + '.' + m[3] : v || ''; }   // 2026-12-23m-route → 2026.12.23；完整的版本在「關於與安全」
    function betaSub() { return verTxt.short ? verTxt.short + (beta ? ' Beta' : '') : ''; }
    // 使用指南（所有版本都有），接在「意見回饋」前面
    var guideRow = null, guideDv = null;
    function guideRowPut() {
      var fb = sc.querySelector('button.row[data-wos="feedback"]');
      if (!fb || !fb.parentNode) return;
      if (!guideRow) {
        guideRow = document.createElement('button');
        guideRow.type = 'button'; guideRow.className = 'row'; guideRow.setAttribute('data-wos', 'guide');
        guideRow.setAttribute('data-sh-keys', '新手 引導 教學 教程 說明 怎麼用 入門 幫助 使用指南 小幫手 搜尋功能 獎勵 guide tutorial help 虹幣 儲值 會員');
        guideRow.innerHTML = '<span class="tile">' + icon('M12 21s-7-4.4-7-10a4.2 4.2 0 0 1 7-3 4.2 4.2 0 0 1 7 3c0 5.6-7 10-7 10z') + '</span>' +
          '<span style="flex:1;min-width:0"><span class="rt">' + esc(T('set.guide', '使用指南')) + '</span><span class="rs">' + esc(T('set.guide.sub', '教學・搜尋・獎勵')) + '</span></span>' + CHEV;
        guideRow.addEventListener('click', function () { W.go('Help.html', guideRow); });   // 使用指南（os/Help.html）；圖文版新手引導（Guide.html）在裡面
      }
      if (!guideDv) { guideDv = document.createElement('div'); guideDv.className = 'dv'; }
      var anchor = beta && betaRow && betaRow.parentNode === fb.parentNode ? betaRow : fb;   // 內測版：排在「內測說明」前面，兩個列才不會互相擠來擠去
      if (guideRow.nextElementSibling !== guideDv || guideDv.nextElementSibling !== anchor) {
        fb.parentNode.insertBefore(guideRow, anchor);
        fb.parentNode.insertBefore(guideDv, anchor);
      }
    }
    function betaRowPut() {   // 幫助與關於：接在「意見回饋」前面
      guideRowPut();
      if (!beta) return;
      var fb = sc.querySelector('button.row[data-wos="feedback"]');
      if (!fb || !fb.parentNode) return;
      if (!betaRow) {
        betaRow = document.createElement('button');
        betaRow.type = 'button'; betaRow.className = 'row'; betaRow.setAttribute('data-wos', 'beta');
        betaRow.setAttribute('data-sh-keys', '內測 内测 測試 测试 實驗功能中心 实验功能中心 beta 版本 version 已知問題 已知问题 回報 回报');
        betaRow.innerHTML = '<span class="tile">' + icon('M9 3.5h6M10 3.5v5.2L4.8 18a1.8 1.8 0 0 0 1.6 2.5h11.2a1.8 1.8 0 0 0 1.6-2.5L14 8.7V3.5M7.5 14h9') + '</span>' +
          '<span style="flex:1;min-width:0"><span class="rt">' + esc(T('beta.guide', '內測說明')) + '</span><span class="rs"></span></span>' + CHEV;
        betaRow.addEventListener('click', function () { W.go('Beta.html', betaRow); });
      }
      if (!betaDv) { betaDv = document.createElement('div'); betaDv.className = 'dv'; }
      if (betaRow.nextElementSibling !== betaDv || betaDv.nextElementSibling !== fb) {   // 還沒放、或被別的東西擠開：放回「意見回饋」正前面
        fb.parentNode.insertBefore(betaRow, fb);
        fb.parentNode.insertBefore(betaDv, fb);
      }
      var rs = betaRow.querySelector('.rs'); if (rs) rs.textContent = betaSub();
    }
    // 關於與安全：原本寫死的「版本 1.0.0（1127） · 原型」藏起來，換成真的版本（React 的元素不動，只在旁邊加一個）
    function aboutVer() {
      var bs = root.querySelectorAll('b'), hit = null;
      for (var i = 0; i < bs.length; i++) {
        var nx = bs[i].nextElementSibling;
        if (nx && nx.tagName === 'SPAN' && /1\.0\.0（1127）/.test(nx.textContent || '')) { hit = nx; break; }
      }
      if (!hit) return false;
      var box = hit.nextElementSibling && hit.nextElementSibling.classList.contains('sh-ver') ? hit.nextElementSibling : null;
      if (!box) {
        hit.style.display = 'none';
        box = document.createElement('span'); box.className = 'sh-ver';
        hit.parentNode.insertBefore(box, hit.nextSibling);
      }
      box.innerHTML = (beta ? '<span class="sh-beta-chip">' + esc(T('beta.badge', '內測版')) + '</span>' : '') +
        '<span>' + esc(verTxt.web || T('set.version', '版本')) + '</span>' + (verTxt.app ? '<span>' + esc(verTxt.app) + '</span>' : '');
      monPut(hit);
      return true;
    }
    // 關於與安全：「營運人員可能查看對話」那段說明（文字在最上層 yw-chat-sync.js）。
    // 只有 yowen-auth-config.js 的 chatMonitorNotice 是 true 才顯示（2026-12-09 起打開；內測期間曾經關著，見 docs/ops-monitor.md）
    function monPut(hit) {
      var cs = null; try { cs = window.top.YWChatSync; } catch (e) { cs = null; }
      var gc = hit.parentNode && hit.parentNode.nextElementSibling;
      if (!gc || !gc.parentNode) return;
      var old = gc.parentNode.querySelector('.sh-mon');
      if (!cs || !cs.noticeOn || !cs.noticeOn() || !cs.notice) { if (old) old.remove(); return; }
      if (old && old.previousElementSibling === gc) return;
      if (old) old.remove();
      var el = document.createElement('div'); el.className = 'gc sh-mon'; el.setAttribute('data-sh-mon', '1');
      el.innerHTML = '<b>' + esc(cs.notice.title) + '</b><p>' + esc(cs.notice.body) + '</p>';
      gc.parentNode.insertBefore(el, gc.nextSibling);
    }
    // 設定最底下那一行「餘溫 WARMTH 版本 1.0.0（1127）」也是寫死的：一樣藏起來，換成真的版本
    var footVer = null;
    function footPut() {   // 簡體時範本會把這一行重畫一次（換成新的元素），所以 adopt() 每次都再對一次
      if (!verTxt.web) return;
      var ft = Array.prototype.filter.call(sc.children, function (e) { return !e.querySelector('div, p, button') && /WARMTH/.test(e.textContent || '') && /1\.0\.0（1127）/.test(e.textContent || ''); })[0];   // 「版本」兩個字是範本插進來的 <span>，所以只排除區塊類的子元素
      if (!ft) return;
      ft.style.display = 'none';
      if (!footVer) { footVer = document.createElement('div'); footVer.className = 'sh-foot'; }
      if (footVer.previousElementSibling !== ft) sc.insertBefore(footVer, ft.nextSibling);
      footVer.textContent = 'WARMTH · ' + verTxt.short + (beta ? ' Beta' : '');
    }
    function aboutSoon() { var n = 0; (function tick() { if (aboutVer() || ++n > 20) return; setTimeout(tick, 100); })(); }
    sc.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button.row[data-wos="about"]')) aboutSoon(); });
    if (D && typeof D.build === 'function') {
      D.build().then(function (b) {
        var a = b && b.app, pn = a ? ({ android: 'Android', ios: 'iPhone' }[a.platform] || a.platform || '') : '';
        verTxt = { short: shortVer(b && b.web), web: b && b.web ? T('beta.ver.web', '網頁版本 {v}').replace('{v}', b.web) : '', app: a ? (a.build ? T('beta.ver.app', 'App 第 {n} 版（{p}）').replace('{n}', a.build).replace('{p}', pn) : pn + ' App') : '' };
        var sm = betaBar && betaBar.querySelector('.sh-beta-tx small');
        if (sm) sm.textContent = betaSub();
        betaRowPut(); aboutVer(); footPut();
      }, function () { /* 讀不到版本就照舊 */ });
    }

    function catOf(row) {
      var id = row.getAttribute('data-wos');
      if (id && BY_ID[id]) return BY_ID[id];
      var t = row.textContent || '';
      for (var i = 0; i < BY_TEXT.length; i++) if (BY_TEXT[i][0].test(t)) return BY_TEXT[i][1];
      return 'device';
    }
    // 換過名字的列：用以前的名字也搜得到
    var OLD_NAME = { fx: '動效、靈動島與開場 动效 灵动岛 開場', voicebars: '允許角色發語音條', sendkey: '聊天送出快捷鍵', initpolicy: '誰可以主動找你 谁可以主动找你', priv: '角色之間會私下聊天 角色之间会私下聊天', phone: 'TA 與裝置 TA 与设备', length: '聊天長度 聊天长度', tone: '18+ 模式 成人 用詞 粗話', blocklist: '黑名單管理 拉黑',
      recovery: '最近復原與草稿衝突', localdraft: '跨分頁保留聊天草稿與復原進度', device: '這台手機 这台手机', guide: '使用指南與幫助', backup: '備份到檔案 备份到文件', restore: '從備份還原 从备份还原', music: '網易雲播放器 网易云播放器', mcp: 'MCP 外部服務 外部服务', perf: '本機效能診斷', feedback: '錯誤回報與建議 错误反馈与建议 回報問題' };
    function rowText(el) {   // 這一列加上它下面的展開區（例如「勿擾時段」）
      var t = (el.textContent || '') + ' ' + (el.getAttribute('data-sh-keys') || '') + ' ' + (OLD_NAME[el.getAttribute('data-wos')] || ''), n = el.nextElementSibling;
      while (n && !n.classList.contains('row')) { if (!n.classList.contains('dv')) t += ' ' + (n.textContent || ''); n = n.nextElementSibling; }
      return t;
    }
    // adapters.js 加的列（不是 React 的）：頭像框工坊接在「裝扮空間」後面、轉場與動效接在「流暢優先」後面；系統配色那一列放在「外觀」卡片最上面
    // 陪伴與聊天：「主動訊息權限」（os/Proactive.html），放在「角色互聊」前面；說明寫現在允許幾位角色
    var sendRow, sendDv, draftRow, draftDv, recoverRow, recoverDv;
    var voiceRow, voiceDv, loadVoice, hudRow, hudDv, toolsRow, toolsDv;
    function makeVoiceRow(template) {
      voiceRow = template.cloneNode(true);
      voiceDv = initDv.cloneNode(false);
      voiceRow.dataset.wos = 'voicebars';
      voiceRow.dataset.shKeys = '語音條 语音条 語音訊息 语音消息 文字回覆 文字回复 禁止 角色 voice';
      voiceRow.querySelector('.tile').innerHTML = icon('M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4');
      const title = voiceRow.querySelector('.rt'), hint = voiceRow.querySelector('.rs');
      const toggle = voiceRow.querySelector('[role="switch"]');
      title.id = 'sh-voice-title';
      title.textContent = T('set.voicebars', '角色語音');
      hint.id = 'sh-voice-hint';
      hint.setAttribute('aria-live','polite');
      toggle.type = 'button';
      toggle.removeAttribute('aria-label');
      toggle.setAttribute('aria-labelledby',title.id);
      toggle.setAttribute('aria-describedby',hint.id);
      let enabled = null, busy = false;
      const paint = () => {
        toggle.setAttribute('aria-checked',String(enabled === true));
        toggle.style.background = enabled ? 'var(--wk-acc-fill)' : 'var(--wk-well)';
        toggle.firstElementChild.style.transform = 'translateX(' + (enabled ? 20 : 0) + 'px)';
        toggle.firstElementChild.style.transition = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform 160ms ease-out';
        hint.textContent = enabled ? T('set.on', '已開啟') : T('set.off', '已關閉');
      };
      loadVoice = async (save=false) => {
        if (busy || W.isCurrentProfile?.() === false) return;
        const owner = W.draftOwner();
        const current = () => owner === W.draftOwner() && W.isCurrentProfile?.() !== false;
        busy = true;
        toggle.disabled = true;
        toggle.setAttribute('aria-busy','true');
        if (enabled === null) toggle.style.opacity = '.45';
        hint.textContent = save ? '正在儲存…' : '正在讀取…';
        try {
          const opts = save ? {method:'PUT',body:{enabled:!enabled,previous:enabled}} : {};
          const data = await W.api('/api/settings/voice-messages',opts);
          if (!current()) return;
          if (typeof data?.enabled !== 'boolean' || (save && data.enabled === enabled)) throw Error();
          enabled = data.enabled;
          paint();
        } catch (error) {
          if (!current()) return;
          enabled = null;
          hint.textContent = error.status === 409 ? '設定已變更，點一下重讀' : '讀取失敗，點一下重試';
        } finally {
          busy = false;
          toggle.removeAttribute('aria-busy');
          toggle.style.opacity = enabled === null ? '.45' : '';
          toggle.disabled = !current();
        }
      };
      voiceRow.onclick = () => loadVoice(enabled !== null);
      loadVoice();
    }
    var coreRow, coreDv, agentRow, agentDv;
    var initRow = null, initDv = null, initSub = '';
    function initPaint() {
      if (!initRow) return;
      var rs = initRow.querySelector('.rs'); if (rs) rs.textContent = initSub;
    }
    function initLoad() {
      if (!W.api) return;
      window.YWPreferences.proactive().then(function (result) {
        if (result.stale) return;
        var r = result.data;
        var n = (r && r.chars || []).filter(function (c) { return c.ok; }).length;
        initSub = r && r.mode === 'none' ? T('set.init.none', '已全部關閉') : T('set.init.n', '已允許 {n} 位角色').replace('{n}', n);
        // 私下聊天那一列（存在這一頁的 localStorage）跟真正的開關對齊
        var I = W.instance && W.instance();
        if (I && I.state && typeof r.aiChats === 'boolean' && I.state.priv !== r.aiChats) I.setState({ priv: r.aiChats });
        initPaint();
      }, function () { /* 舊版後端：照預設的說明 */ });
    }
    function initRowPut() {
      var pv = sc.querySelector('[data-wos="priv"]');
      if (!pv || !pv.parentNode) return;
      if (!initRow) {
        initRow = document.createElement('button');
        initRow.type = 'button'; initRow.className = 'row'; initRow.setAttribute('data-wos', 'initpolicy');
        initRow.setAttribute('data-sh-keys', '主動 主動訊息 主动 主动消息 誰可以主動找你 省額度 省额度 額度 用量 API 禁止 角色主動 打電話 動態 串門 proactive');
        initRow.innerHTML = '<span class="tile">' + icon('M12 4.5a5.5 5.5 0 0 0-5.5 5.5v3.2L5 16h14l-1.5-2.8V10A5.5 5.5 0 0 0 12 4.5zM10 19a2 2 0 0 0 4 0M4 4l16 16') + '</span>' +
          '<span style="flex:1;min-width:0"><span class="rt">' + esc(T('set.init', '主動訊息權限')) + '</span><span class="rs"></span></span>' + CHEV;
        initRow.addEventListener('click', function () { W.go('Proactive.html', initRow); });
        initPaint(); initLoad();
      }
      if (!initDv) { initDv = document.createElement('div'); initDv.className = 'dv'; }
      if (initRow.nextElementSibling !== initDv || initDv.nextElementSibling !== pv) {
        pv.parentNode.insertBefore(initRow, pv);
        pv.parentNode.insertBefore(initDv, pv);
      }
      if (!sendRow) {
        sendDv = initDv.cloneNode(false);
        sendRow = document.createElement('button');
        sendRow.type = 'button';
        sendRow.className = 'row';
        sendRow.dataset.wos = 'sendkey';
        sendRow.dataset.shKeys = '快捷鍵 鍵盤 Enter Ctrl Command 換行 傳送';
        sendRow.innerHTML = '<span class="tile">' + icon('M19 5.5v5a3 3 0 0 1-3 3H5.5M9.5 9.5l-4 4 4 4') + '</span><span style="flex:1;min-width:0"><span class="rt">' + esc(T('set.sendkey', '送出快捷鍵')) + '</span><span class="rs"></span></span>' + PICK;
        const hint = sendRow.querySelector('.rs');
        const paint = mod => {
          sendRow.setAttribute('aria-pressed', String(mod));
          hint.textContent = mod ? T('set.sendkey.mod', 'Ctrl／⌘＋Enter 送出') : T('set.sendkey.enter', 'Enter 送出');
        };
        const chat=window.YWPreferences.chat;
        const refresh=()=>paint(chat.modifier());
        refresh();
        window.addEventListener('storage',e=>{if(!e.key || e.key.endsWith(chat.keys.send))refresh();});
        sendRow.onclick = () => {
          if (chat.setModifier(!chat.modifier())) refresh();
          else hint.textContent = T('set.save.err', '無法儲存，請檢查瀏覽器權限');
        };
      }
      if (!draftRow) {
        draftRow = sendRow.cloneNode(true);
        draftDv = sendDv.cloneNode(false);
        draftRow.dataset.wos = 'localdraft';
        draftRow.dataset.shKeys = '聊天 草稿 恢復 本機 保存';
        draftRow.querySelector('.tile').innerHTML = icon('M8.5 8.5H20V20H8.5zM15.5 8.5V4H4v11.5h4.5');
        draftRow.querySelector('.rt').textContent = T('set.tabs', '跨分頁同步');
        draftRow.lastElementChild.outerHTML = '<span class="sw" aria-hidden="true"><i></i></span>';
        const paintDraft = toggle => {
          const hint = draftRow.querySelector('.rs');
          try {
            let enabled = W.localDrafts();
            let dormant = enabled === false && W.dormantDrafts?.();
            if (toggle && dormant) {
              W.openRecovery?.();
              return;
            }
            if (toggle && enabled !== null) {
              const owner = W.draftOwner();
              if (!confirm(enabled ? '關閉並清除此帳號的本機草稿、待存書籤與匯入進度？目前分頁的文字仍保留。' : '之後編輯的私聊與群聊草稿（含上一版）、送出結果待核對的文字、待存的劇情書籤與角色卡、DeepSeek 匯入進度會以明文保留在此瀏覽器，登出後仍保留。匯入進度不含角色卡或聊天原文。共用裝置請勿開啟。')) return;
              if (owner !== W.draftOwner() || enabled !== W.localDrafts()) return paintDraft(false);
              enabled = W.localDrafts(!enabled);
              dormant = enabled === false && W.dormantDrafts?.();
            }
            draftRow.setAttribute('aria-pressed', String(!!enabled));
            hint.textContent = enabled === null ? T('set.tabs.signin', '登入後可啟用') : enabled ? T('set.on', '已開啟') :
              dormant ? T('set.tabs.old', '已關閉・有 {n} 筆舊紀錄').replace('{n}', dormant.count) : T('set.off', '已關閉');
            return !!dormant;
          } catch {
            // Removing the flag may succeed before clearing all records.
            // Reflect the actual permission and make the remaining keys discoverable.
            if (toggle && paintDraft(false)) return;
            if (!toggle) draftRow.removeAttribute('aria-pressed');
            hint.textContent = T('set.save.err', '無法儲存，請檢查瀏覽器權限');
          }
        };
        draftRow.onclick = () => paintDraft(true);
        let queued = false;
        window.addEventListener('storage', e => {
          if (!e.key || e.key === 'yowen_session' || (e.key.startsWith('yw.localDraft.') && e.key.endsWith('.enabled'))) {
            paintDraft(false);
          } else if (!queued && e.key.startsWith('yw.localDraft.') && draftRow.getAttribute('aria-pressed') === 'false') {
            // A peer may be clearing many keys after revoking permission.
            queued = true;
            requestAnimationFrame(() => { queued = false; paintDraft(false); });
          }
        });
        document.addEventListener('wos:draftchange', () => paintDraft(false));
        document.addEventListener('wos:shown', () => paintDraft(false));
        paintDraft(false);
      }
      if (!recoverRow && W.openRecovery) {
        recoverRow = sendRow.cloneNode(true);
        recoverDv = sendDv.cloneNode(false);
        recoverRow.removeAttribute('aria-pressed');
        recoverRow.setAttribute('aria-haspopup', 'dialog');
        recoverRow.dataset.wos = 'recovery';
        recoverRow.dataset.shKeys = '草稿 恢復 復原 版本 衝突 書籤 匯入 私聊 群聊';
        recoverRow.querySelector('.tile').innerHTML = icon('M4.5 5v5h5M5.2 9.7A7.5 7.5 0 1 1 4.6 14');
        recoverRow.querySelector('.rt').textContent = T('set.recovery', '草稿與復原');
        recoverRow.querySelector('.rs').textContent = T('set.recovery.sub', '衝突與復原進度');
        recoverRow.lastElementChild.outerHTML = CHEV;
        recoverRow.onclick = W.openRecovery;
      }
      if (!voiceRow) makeVoiceRow(pv);
      if (!hudRow && window.top.WarmthChatHUD) {
        hudRow = sendRow.cloneNode(true);
        hudDv = initDv.cloneNode(false);
        hudRow.removeAttribute('aria-pressed');
        hudRow.setAttribute('aria-haspopup','dialog');
        hudRow.dataset.wos = 'chathud';
        hudRow.dataset.shKeys = '對話浮窗 对话浮窗 懸浮窗 悬浮窗 AI HUD 工具進度';
        hudRow.querySelector('.tile').innerHTML = icon('M3 5h18v14H3zM10 10h8v6h-8z');
        hudRow.querySelector('.rt').textContent = T('set.hud', '對話浮窗');
        hudRow.querySelector('.rs').textContent = T('set.hud.sub', '回覆與工具進度');
        hudRow.lastElementChild.outerHTML = CHEV;
        hudRow.onclick = () => { if (W.isCurrentProfile?.() !== false) window.top.WarmthChatHUD.settings(); };
      }
      if (!toolsRow && window.top.WarmthToolbox) {
        toolsRow = sendRow.cloneNode(true);
        toolsDv = initDv.cloneNode(false);
        toolsRow.removeAttribute('aria-pressed');
        toolsRow.setAttribute('aria-haspopup','dialog');
        toolsRow.dataset.wos = 'chattools';
        toolsRow.dataset.shKeys = '擴充工具 扩充工具 系統鎖定 系统锁定 自動鎖定 休息 解鎖申請 表情包 貼圖 主動喚醒 想念 世界窗 鷹眼 禁詞 搜尋 視覺 bilibili';
        toolsRow.querySelector('.tile').innerHTML = icon('M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM17 14v7m-3.5-3.5h7');
        toolsRow.querySelector('.rt').textContent = T('set.tools', '擴充工具');
        toolsRow.querySelector('.rs').textContent = T('set.tools.sub', '問候・表情包・搜尋');
        toolsRow.lastElementChild.outerHTML = CHEV;
        toolsRow.onclick = () => { if (W.isCurrentProfile?.() !== false) window.top.WarmthToolbox.open(); };
      }
      if (sendRow.nextElementSibling !== sendDv || sendDv.nextElementSibling !== initRow) {
        initRow.before(sendRow, sendDv);
      }
      if (draftRow.nextElementSibling !== draftDv || draftDv.nextElementSibling !== sendRow) sendRow.before(draftRow, draftDv);
      if (recoverRow && (recoverRow.nextElementSibling !== recoverDv || recoverDv.nextElementSibling !== draftRow)) draftRow.before(recoverRow, recoverDv);
      if (!coreRow) {
        coreRow=initRow.cloneNode(true); coreDv=initDv.cloneNode(false);
        coreRow.dataset.wos='corehub';
        coreRow.dataset.shKeys='事件 事件簿 權限 权限 重試 重试 隱私 隐私 WARMTH CORE';
        coreRow.querySelector('.tile').innerHTML=icon('M5 4h14v16H5zM8 8h8M8 12h8M8 16h4');
        coreRow.querySelector('.rt').textContent=T('core.title','事件簿與權限');
        coreRow.querySelector('.rs').textContent=T('core.sub','記錄・重試・取消');
        coreRow.onclick=()=>W.go('Universe.html',coreRow);
      }
      if (!agentRow) {
        agentRow=initRow.cloneNode(true); agentDv=initDv.cloneNode(false);
        agentRow.dataset.wos='agenthub';
        agentRow.dataset.shKeys='代理 任務 任務中心 任务中心 核准 核对 審計 工作流 Flow Studio WARMTH Agent Task Center タスク 작업';
        agentRow.querySelector('.tile').innerHTML=icon('M6 3h12v15l-6 3-6-3zM9 11l2 2 4-5');
        agentRow.querySelector('.rt').textContent='WARMTH Agent';
        agentRow.querySelector('.rs').textContent=T('agent.sub','任務・授權・用量');
        agentRow.onclick=()=>W.go('Flow.html#tasks',agentRow);
      }
      const afterAgent=recoverRow || draftRow;
      if (agentRow.nextElementSibling!==agentDv || agentDv.nextElementSibling!==afterAgent) afterAgent.before(agentRow,agentDv);
      const afterCore=agentRow;
      if (coreRow.nextElementSibling!==coreDv || coreDv.nextElementSibling!==afterCore) afterCore.before(coreRow,coreDv);
      const first = coreRow;
      if (voiceRow.nextElementSibling !== voiceDv || voiceDv.nextElementSibling !== first) first.before(voiceRow, voiceDv);
      if (hudRow && (hudRow.nextElementSibling !== hudDv || hudDv.nextElementSibling !== voiceRow)) voiceRow.before(hudRow,hudDv);
      if (toolsRow && hudRow && (toolsRow.nextElementSibling !== toolsDv || toolsDv.nextElementSibling !== hudRow)) hudRow.before(toolsRow,toolsDv);
    }
    ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { if (initRow) initLoad(); if (loadVoice) loadVoice(); }); });
    function adopt() {
      betaRowPut(); footPut(); initRowPut();
      var dress = sc.querySelector('#stdress'), motion = sc.querySelector('#stmotion');
      if (dress && toneRow.parentNode !== dress) {
        var tdv = document.createElement('div'); tdv.className = 'dv';
        dress.insertBefore(tdv, dress.firstChild); dress.insertBefore(toneRow, tdv);
      }
      if (dress && artRow.parentNode !== dress) {
        var adv = document.createElement('div'); adv.className = 'dv';
        dress.insertBefore(artRow, toneRow); dress.insertBefore(adv, toneRow);
      }
      if (dress && widgetsRow.parentNode!==dress) {
        var wdv=document.createElement('div');wdv.className='dv';
        dress.insertBefore(widgetsRow,toneRow);dress.insertBefore(wdv,toneRow);
      }
      function move(id, card) {
        var r = sc.querySelector('button.row[data-wos="' + id + '"]');
        if (!r || !card || r.parentNode === card) return;
        var dv = document.createElement('div'); dv.className = 'dv';
        card.appendChild(dv); card.appendChild(r);
      }
      move('frames', dress); move('trans', motion); move('fx', motion);
      if (motion && window.WarmthFluid && !motion.querySelector('[data-wos="fluid"]')) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'row';
        row.dataset.wos = 'fluid';
        row.dataset.shKeys = '效能 性能 流暢度 動畫 省電 玻璃 預載 fps hz performance monitor';
        row.setAttribute('aria-haspopup','dialog');
        row.innerHTML = '<span class="tile">'+
          icon('M3 18a10 10 0 1 1 18 0M12 14l5-6M5 18h14')+'</span><span style="flex:1;min-width:0"><span class="rt">'+
          esc(T('fluid.title','性能與流暢度'))+'</span><span class="rs">'+esc(T('fluid.hint','畫質・幀率・診斷'))+'</span></span>'+CHEV;
        row.onclick = async () => {
          if (row.getAttribute('aria-busy') === 'true') return;
          row.setAttribute('aria-busy','true');
          try {
            const {openPanel} = await import('./fluid-panel.js');
            if (row.isConnected) openPanel();
          } catch { W.toast(T('fluid.error','無法載入，請再試一次')); }
          finally { row.removeAttribute('aria-busy'); }
        };
        const dv=document.createElement('div'); dv.className='dv';
        motion.append(dv,row);
      }
    }
    var HERO_KEYS = /工作室|外觀|外观|主題|主题|配色|顏色|颜色|桌布|壁紙|壁纸|字體|字体|字型|圖示|图标|icon|鍵盤|键盘|keyboard|聊天室|氣泡|气泡|材質|材质|玻璃|studio|theme/;
    function apply() {
      adopt();
      cloudRow();
      var filt = mode !== 'hub', ql = q.trim().toLowerCase(), counts = {}, shown = 0;
      sc.classList.toggle('sh-mode-hub', !filt);
      sc.classList.toggle('sh-mode-f', filt);
      sc.classList.toggle('sh-mode-look', mode === 'cat' && cat === 'look');
      sc.classList.toggle('sh-mode-q', mode === 'q');
      Array.prototype.forEach.call(sc.querySelectorAll(':scope > .gc'), function (card) {
        var any = false, last = null;
        Array.prototype.forEach.call(card.children, function (el) {
          if (el.classList.contains('dv')) { el.classList.remove('sh-on'); return; }
          var isRow = el.classList.contains('row');
          var owner = isRow ? el : last;              // 跟在某一列下面的展開區（例如勿擾、鈴聲）跟著那一列
          if (isRow) {
            var c = card.getAttribute('data-sh') || catOf(el);
            counts[c] = (counts[c] || 0) + 1;
            var on = mode === 'cat' ? c === cat : mode === 'q' ? rowText(el).toLowerCase().indexOf(ql) >= 0 : true;
            el.classList.toggle('sh-on', on);
            if (on) { if (any) { var p = el.previousElementSibling; while (p && !p.classList.contains('dv')) p = p.previousElementSibling; if (p) p.classList.add('sh-on'); } any = true; shown++; }
            last = el;
          } else if (owner) el.classList.toggle('sh-on', owner.classList.contains('sh-on'));
          else el.classList.add('sh-on');
        });
        card.classList.toggle('sh-empty', !any);
      });
      if (danger) {
        var dOn = mode === 'cat' ? cat === 'device' : mode === 'q' ? /清除|刪除|删除|危險|危险|重置/.test(ql) : false;
        danger.classList.toggle('sh-on', dOn); counts.device = (counts.device || 0) + 1;
        if (dOn) shown++;
      }
      if (hero) {   // 介面工作室：外觀分類裡一定在；搜尋外觀相關的字（鍵盤、圖示、桌布…）也找得到
        var hOn = mode === 'cat' ? cat === 'look' : mode === 'q' ? (hero.textContent || '').toLowerCase().indexOf(ql) >= 0 || HERO_KEYS.test(ql) : true;
        hero.classList.toggle('sh-on', hOn);
        if (filt && hOn) shown++;
      }
      var c0 = CATS.filter(function (x) { return x.k === cat; })[0];
      bar.querySelector('b').textContent = mode === 'cat' && c0 ? catN(c0) : '';
      sc.classList.toggle('sh-mode-cat', mode === 'cat');
      none.classList.toggle('on', filt && shown === 0);
    }
    function setMode(m, c) {
      mode = m; cat = c || '';
      if (m !== 'q') { q = ''; hub.querySelector('input').value = ''; }
      apply();
      if (m !== 'q') sc.scrollTop = 0;
    }
    // 手機的返回一次退一層：面板 → 子頁 → 分類 → 第一頁。別的地方直接開到某一類的，返回就是回到原本那裡
    var linked = '';
    grid.addEventListener('click', function (e) { var b = e.target.closest('.sh-cat'); if (b) { linked = ''; setMode('cat', b.getAttribute('data-cat')); } });
    var prevBack = W.handleBack, prevDrag = W.nestDrag;
    function stepBack(go) {
      var I = null, box = document.querySelector('dialog[open]'), over = document.querySelector('.st-over,.hs-dim'); try { I = W.instance(); } catch (e) { /* 還沒準備好 */ }
      var st = I && I.state || {};
      if (over) { if (go) over.click(); return true; }   // 語言、誰來留便利貼
      if (box) { if (go && box.dispatchEvent(new Event('cancel', { cancelable: true }))) box.close(); return true; }   // 性能與流暢度、草稿與復原…
      if (st.sheet) { if (go) I.setState({ sheet: '' }); return true; }
      if (st.page) { if (linked === st.page) return false; if (go) I.setState({ page: null }); return true; }
      if (mode !== 'cat' || linked) return false;
      if (go) setMode('hub'); return true;
    }
    W.handleBack = function () { return !!(prevBack && prevBack.call(W)) || stepBack(true); };
    // 從左緣往右拖也一樣：畫面裡還有上一層時，只跟著手指動一點、放開退那一層；都沒有才拉整個視窗
    W.nestDrag = function () {
      var d = prevDrag ? prevDrag.apply(W, arguments) : null; if (d || !stepBack(false)) return d;
      return {
        move: function (p) { sc.style.transform = 'translate3d(' + Math.min(26, p * 80).toFixed(1) + 'px,0,0)'; },
        end: function (p, v) { sc.style.transform = ''; if (p > 0.33 || v > 0.0009) W.handleBack(); }
      };
    };
    hub.addEventListener('click', function (e) { if (e.target.closest('.sh-x')) setMode('hub'); });
    hub.querySelector('input').addEventListener('input', function (e) { q = e.target.value; if (q.trim()) { mode = 'q'; apply(); } else setMode('hub'); });
    backBtn.addEventListener('click', function () { setMode('hub'); });
    // 有些列晚一點才加進來（例如「年齡需要重新確認」）：重新分類
    var busy = false;
    new MutationObserver(function () { if (busy) return; busy = true; setTimeout(function () { busy = false; apply(); }, 60); }).observe(sc, { childList: true });
    Array.prototype.forEach.call(sc.querySelectorAll(':scope > .gc'), function (g) { new MutationObserver(function () { if (busy) return; busy = true; setTimeout(function () { busy = false; apply(); }, 60); }).observe(g, { childList: true }); });

    // ---------- 雲端存檔（帳號與錢包）：top.YWCloud 有才出現；沒有就整列不放 ----------
    function cloudApi() { try { var C = window.top.YWCloud; return C && typeof C.status === 'function' ? C : null; } catch (e) { return null; } }
    function cloudAt(ms) {
      var d = new Date(Number(ms)); if (!ms || isNaN(d.getTime())) return '';
      var p = function (n) { return String(n).padStart(2, '0'); }, hm = p(d.getHours()) + ':' + p(d.getMinutes()), n = new Date();
      return d.toDateString() === n.toDateString() ? hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
    }
    function cloudSub(C) {
      var st = null; try { st = C.status(); } catch (e) { st = null; }
      if (!st) return T('set.cloud.off', '未開啟');
      // 先看狀態再看開關：沒登入時 on 一定是 false，但該說的是「需要登入」（跟雲端存檔自己的面板一致）
      if (st.state === 'syncing') return T('set.cloud.syncing', '同步中…');
      if (st.state === 'signedout') return T('set.cloud.signedout', '需要登入');
      if (st.state === 'error') return T('set.cloud.error', '同步失敗');
      // 雲端模組自己的其他狀態（還沒開通、等你選用哪一份…）：照它給的說法，不自己編
      if (st.state && st.state !== 'idle' && st.state !== 'off' && typeof st.label === 'string' && st.label) return st.label;
      if (!st.on || st.state === 'off') return T('set.cloud.off', '未開啟');
      var at = cloudAt(st.at);
      return at ? T('set.cloud.synced', '已同步 {t}').replace('{t}', at) : T('set.cloud.on', '尚未同步');
    }
    var cloudEl = null;
    function cloudRow() {
      var C = cloudApi();
      if (!C) { if (cloudEl) { var pv = cloudEl.previousElementSibling; if (pv && pv.classList.contains('dv') && pv.__shCloud) pv.remove(); cloudEl.remove(); cloudEl = null; } return; }
      if (!cloudEl) {
        var idn = sc.querySelector('button.row[data-wos="identity"]');
        if (!idn || !idn.parentNode) return;   // 帳號那張卡片還沒好，下一次再放
        cloudEl = document.createElement('button');
        cloudEl.type = 'button'; cloudEl.className = 'row'; cloudEl.setAttribute('data-wos', 'cloud');
        cloudEl.innerHTML = '<span class="tile">' + icon('M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a4 4 0 0 1 .5 7.97zM12 16.5v-5M9.8 13.6L12 11.4l2.2 2.2') + '</span>' +
          '<span style="flex:1;min-width:0"><span class="rt">' + esc(T('set.cloud', '雲端存檔')) + '</span><span class="rs"></span></span>' + CHEV;
        cloudEl.addEventListener('click', function () { var A = cloudApi(); if (A && typeof A.open === 'function') try { A.open(); } catch (e) { /* 略過 */ } });
        var dv = document.createElement('div'); dv.className = 'dv'; dv.__shCloud = true;
        idn.parentNode.insertBefore(dv, idn.nextSibling);
        idn.parentNode.insertBefore(cloudEl, dv.nextSibling);
      }
      var sub = cloudSub(C), el = cloudEl.querySelector('.rs');
      if (el && el.textContent !== sub) el.textContent = sub;
    }
    var offCloud, onCloud = function () {
      if (!sc.isConnected) { try { offCloud?.(); } catch (e) { /* 略過 */ } return; }
      apply();
    };
    try { offCloud=W.listenHost('yw-cloud-change', onCloud); } catch (e) { /* 不同源：沒有雲端存檔 */ }

    // ---------- 直接開到某一類（Settings.dc.html#notify；或 warmth.settings.open） ----------
    var ALIAS = { notifications: 'notify', notification: 'notify', dnd: 'notify', sound: 'notify', appearance: 'look', theme: 'look', ui: 'look', cloud: 'account', wallet: 'account', data: 'device', about: 'help' };
    function openLink(v) {
      v = String(v || '').replace(/^#/, '').trim().toLowerCase(); if (!v) return false;
      v = ALIAS[v] || v;
      // Settings.dc.html#todo：直接打開「待辦與行事曆」那一頁（工作空間的「全部待辦」用；2026-12-17）
      if (v === 'todo') { linked = 'todo'; setMode('cat', 'companion'); try { var I = W.instance(); if (I && I.push) I.push('todo'); } catch (e) { /* 留在陪伴與聊天 */ } return true; }
      if (!CATS.some(function (x) { return x.k === v; })) return false;
      linked = v; setMode('cat', v); return true;
    }
    function takeIntent() { var v = ''; try { v = localStorage.getItem('warmth.settings.open') || ''; if (v) localStorage.removeItem('warmth.settings.open'); } catch (e) { v = ''; } return v; }
    function onIntent() { openLink(takeIntent()); paintTone(); cloudRow(); }
    window.addEventListener('hashchange', function () { openLink(location.hash); });
    window.addEventListener('storage', function (e) {
      if (e.key === 'warmth.settings.open' && !document.documentElement.classList.contains('wos-parked')) onIntent();
    });
    document.addEventListener('wos:shown', function () {
      // A new launch reuses the parked iframe. Clear only navigation state.
      // A direct shortcut still wins. The original src distinguishes a
      // shortcut from a hash left over from an earlier in-place navigation.
      var entry = '';
      try { entry = new URL(window.frameElement?.src || location.href).hash; } catch (e) {}
      hub.querySelector('input').blur();
      paintTone();
      if (!openLink(takeIntent()) && !openLink(entry)) setMode('hub');
    });
    // Coming back from a child, e.g. Theme Studio, is not a fresh launch.
    document.addEventListener('wos:uncovered', onIntent);
    apply();
    if (!openLink(takeIntent())) openLink(location.hash);
  });

  function css() {
    if (document.getElementById('sh-css')) return;
    var s = document.createElement('style');
    s.id = 'sh-css';
    s.textContent = [
      '#stmain.sh-mode-hub > .sec, #stmain.sh-mode-hub > .gc, #stmain.sh-mode-hub > [data-sh="device"]:not(.gc) { display: none !important; }',
      '#stmain.sh-mode-f > .sec, #stmain.sh-mode-f > .sh-grid { display: none !important; }',
      '#stmain.sh-mode-f > .sh-hero:not(.sh-on) { display: none !important; }',
      '#stmain > .sh-hero { margin-top: 14px !important; }',
      '#stmain.sh-mode-hub #stherolinks { display: none !important; }',          // 第一頁保持安靜：捷徑只在「外觀與主題」裡出現
      '#stmain.sh-mode-f > .gc { margin-top: 12px; }',
      '#stmain.sh-mode-f > .gc.sh-empty { display: none !important; }',
      '#stmain.sh-mode-f > .gc > :not(.sh-on) { display: none !important; }',
      '#stmain.sh-mode-f > [data-sh="device"]:not(.gc):not(.sh-on) { display: none !important; }',
      '#stmain.sh-mode-f > [data-sh="device"]:not(.gc) { margin-top: 16px; }',
      '#stmain .sh-bar, #stmain .sh-back { display: none; }',
      '#stmain.sh-mode-cat > h1, #stmain.sh-mode-cat > .sh-hub, #stmain.sh-mode-cat > :first-child > a { display: none !important; }',   // 分類頁：分類名就是標題，搜尋留在第一頁
      '#stmain.sh-mode-cat > .sh-bar { display: block; margin: 20px 4px 0; }',
      '.sh-bar b { display: block; font: 700 28px/36px var(--wk-serif); letter-spacing: .02em; color: var(--wk-ink); text-wrap: balance; }',
      '#stmain.sh-mode-cat .sh-back { position: relative; display: flex; align-items: center; justify-content: center; width: 38px; height: 38px; padding: 0; border: 0; border-radius: 19px; color: var(--wk-ink-2); background: var(--wk-surface); box-shadow: var(--wk-edge), 0 4px 14px -8px var(--shc, rgba(60, 84, 110, .35)); cursor: pointer; }',
      '.sh-back::after { content: ""; position: absolute; inset: -4px; }',       // 看起來 38，按得到 46
      '#stmain .sw { flex: none; width: 52px; height: 32px; padding: 3px; box-sizing: border-box; border-radius: 16px; background: var(--wk-well); box-shadow: var(--wk-inset-deep); transition: background-color .25s var(--wk-ease); }',
      '#stmain .sw i { display: block; width: 26px; height: 26px; border-radius: 13px; background: var(--wk-cap); box-shadow: var(--wk-puff); transition: transform .44s var(--wk-spring); }',
      '#stmain :is([aria-checked="true"], [aria-pressed="true"]) > .sw { background: var(--wk-acc-fill); }',
      '#stmain :is([aria-checked="true"], [aria-pressed="true"]) > .sw i { transform: translateX(20px); }',
      '@media (prefers-reduced-motion: reduce) { #stmain .sw, #stmain .sw i { transition: none; } }',
      '.sh-hub { margin-top: 14px; }',
      '.sh-search { position: relative; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px 0 16px; border-radius: 16px; color: var(--wk-ink-3); background: var(--wk-well); box-shadow: var(--wk-inset); }',
      '.sh-search:focus-within { box-shadow: var(--wk-inset), 0 0 0 1.5px var(--wk-acc); }',
      '.sh-search input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0 !important; background: none; color: var(--wk-ink); font: 400 16px/1 inherit; -webkit-appearance: none; appearance: none; }',
      '.sh-search input::placeholder { color: var(--wk-ink-3); opacity: 1; }',
      '.sh-search input::-webkit-search-cancel-button { display: none; }',
      '.sh-x { display: none; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 14px; background: var(--wk-surface-2); color: var(--wk-ink-2); cursor: pointer; }',
      '#stmain.sh-mode-q .sh-x { display: flex; }',                              // 有打字才出現；分類頁已經有「全部設定」可以回去
      '.sh-grid { display: block; margin-top: 14px; border-radius: 24px; background: var(--wk-surface); -webkit-backdrop-filter: var(--wk-blur); backdrop-filter: var(--wk-blur); box-shadow: var(--wk-edge), var(--wk-shadow); overflow: hidden; }',
      '.sh-cat { position: relative; width: 100%; display: flex; align-items: center; gap: 14px; min-height: 62px; padding: 8px 16px 8px 18px; border: 0; border-radius: 0; text-align: left; color: var(--wk-ink); cursor: pointer; background: none; box-shadow: none; transition: background .18s; box-sizing: border-box; }',
      '.sh-cat + .sh-cat::before { content: ""; position: absolute; left: 60px; right: 0; top: 0; height: 1px; background: var(--wk-line); }',
      '.sh-cat:active { background: var(--wk-surface-2); }',
      '.sh-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }',
      '.sh-cat b { font-size: 16px; line-height: 22px; font-weight: 500; }',
      '.sh-cat small { font-size: 13px; line-height: 18px; color: var(--wk-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.sh-chev { flex: none; color: var(--wk-ink-3); }',
      '.sh-none { display: none; margin: 40px 20px 10px; text-align: left; font-size: 15px; color: var(--wk-ink-2); }',
      '.sh-none.on { display: block; }',
      // 內測：第一頁最上面一列（分類、搜尋裡不出現；那裡有「幫助與關於 › 內測說明」）
      '.sh-beta { display: flex; align-items: center; gap: 8px; margin-top: 14px; padding: 6px 6px 6px 12px; border-radius: 22px; background: var(--wk-surface); -webkit-backdrop-filter: var(--wk-blur); backdrop-filter: var(--wk-blur); box-shadow: var(--wk-edge), var(--wk-shadow); }',
      '#stmain.sh-mode-f > .sh-beta { display: none !important; }',
      '.sh-beta-g { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 6px; border: 0; border-radius: 16px; background: none; color: var(--wk-ink); text-align: left; cursor: pointer; }',
      '.sh-beta-chip { flex: none; display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 11px; font-size: 12px; font-weight: 600; line-height: 1; letter-spacing: .04em; color: var(--wk-sel-ink); background: var(--wk-acc-soft); }',
      '.sh-beta-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; }',
      '.sh-beta-tx b { font-size: 14.5px; line-height: 20px; font-weight: 500; }',
      '.sh-beta-tx small { font-size: 12px; line-height: 16px; color: var(--wk-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }',
      '.sh-beta-tx small:empty { display: none; }',
      '.sh-beta-r { flex: none; display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px 0 12px; border: 0; border-radius: max(20px, var(--wk-btn-r, 0px)); font: 600 14px/1 inherit; color: var(--wk-btn-ink); background: var(--wk-btn); box-shadow: var(--wk-btn-shadow); cursor: pointer; }',
      '.sh-beta-r svg { width: 17px; height: 17px; }',
      '.sh-ver { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 12.5px; line-height: 1.5; color: var(--wk-ink-2); text-align: center; font-variant-numeric: tabular-nums; }',
      '.sh-ver .sh-beta-chip { margin-bottom: 2px; }',
      '.sh-mon { margin-top: 12px; padding: 14px 16px; border-radius: 22px; }',
      '.sh-mon b { display: block; font-size: 14px; }',
      '.sh-mon p { margin: 4px 0 0; font-size: 12.5px; line-height: 19px; color: var(--wk-ink-2); }',
      '.sh-foot { margin-top: 24px; text-align: center; font-size: 12px; line-height: 1.5; color: var(--wk-ink-2); font-variant-numeric: tabular-nums; }'
    ].join('\n');
    document.head.appendChild(s);
  }
})();
