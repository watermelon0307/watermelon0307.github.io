/* WARMTH OS 設定：分類總覽（os/settings-hub.js，在 adapters.js 之後載入）
   原本設定是一長串三十多列。現在第一頁只有：搜尋、介面工作室、七個分類；點分類才看到那一類的項目，搜尋可以直接找到任何一列。
     外觀與主題｜通知與聲音｜陪伴與聊天｜帳號與錢包｜連線與服務｜這台裝置與資料｜幫助與關於
   做法：不搬動 React 的列，只依分類把不屬於這一類的藏起來，分隔線重新排。adapters.js 加的列（不是 React 的）可以搬：頭像框、轉場、動效接到外觀的卡片後面。
   外觀與主題＝介面工作室（#sthero，配色、桌布、字體、圖示、鍵盤、聊天室都在裡面）＋系統配色＋裝扮＋動效，外觀的東西不放在別的地方。
   直接開到某一類：Settings.dc.html#notify（look｜notify｜companion｜account｜service｜device｜help）；設定已經開著時，寫 localStorage['warmth.settings.open']='notify' 再切過來。
   帳號與錢包的「雲端存檔」：top.YWCloud 有的時候才出現（status()／open()，狀態變了會收到 yw-cloud-change）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;

  var CATS = [
    { k: 'look', n: '外觀與主題', s: '介面工作室、系統配色、裝扮、動效', c: ['#C9A7FF', '#7B6BFF'], d: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01' },
    { k: 'notify', n: '通知與聲音', s: '訊息通知、通知預覽、深夜勿擾、鈴聲', c: ['#FFC15E', '#FF7A59'], d: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4' },
    { k: 'companion', n: '陪伴與聊天', s: '回覆長度、用語、18+、收藏、桌寵', c: ['#FF9EC0', '#E0609A'], d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' },
    { k: 'account', n: '帳號與錢包', s: '帳號與身分、雲端存檔、會員、語言', c: ['#F6EBD0', '#B8955A'], d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0' },
    { k: 'service', n: '連線與服務', s: 'AI 服務、外部服務、網易雲、診斷', c: ['#8FD3FF', '#4F7BFF'], d: 'M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0zM12 16v5' },
    { k: 'device', n: '這台裝置與資料', s: '加入主畫面、這台手機、備份與還原', c: ['#A8E6D8', '#3F9C8C'], d: 'M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5zM11 17.5h2' },
    { k: 'help', n: '幫助與關於', s: '問題回報、公告與更新、關於與安全', c: ['#C9F2E6', '#4FA88C'], d: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.6 9.4a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.1-2.4 3.6M12 17h.01' }
  ];
  var BY_ID = { studio: 'look', frames: 'look', trans: 'look', fx: 'look', tonecard: 'look',
    length: 'companion', tone: 'companion', agechk: 'companion', phone: 'companion', fav: 'companion', read: 'companion', pet: 'companion',
    identity: 'account', cloud: 'account', store: 'account', lang: 'account', logout: 'account', music: 'service', install: 'device', device: 'device', feedback: 'help', notice: 'help' };
  var BY_TEXT = [
    [/裝扮空間|装扮空间|流暢優先|流畅优先/, 'look'],
    [/訊息通知|通知預覽|深夜勿擾|來電鈴聲|主動訊息|主动消息|主动讯息|聲音與通話|声音与通话|App 配樂|App 配乐/, 'notify'],
    [/私下聊天|用語風格|用语风格|待辦|待办|桌面小組件|桌面小组件/, 'companion'],
    [/AI 服務|AI 服务|外部服務|外部服务|連線診斷|连线诊断|連接診斷/, 'service'],
    [/備份到檔案|备份到档案|备份到文件|從備份還原|从备份还原/, 'device'],
    [/關於與安全|关于与安全/, 'help']
  ];
  // 系統配色：霧（預設，淺色）、夜（柔和的深灰藍）、深夜（原本比較黑的夜）、跟隨系統；兩個完整主題「粉 · 草莓牛奶」「薄荷 · 薄荷牛奶」；以及只在霧上換底色與主色的三種淡色。
  // 值存在 warmth.ui.tone（霧＝不存）；外殼 warmth-os.js 與 bridge.js 照這個換（色票的值在 tools/skin/tones.mjs，這裡的色塊只是預覽）。
  // [值, 名字的 i18n 鍵, 中文名, 色塊 [底, 主色], 種類 base｜theme｜tint, 主題的預覽 {a 上, b 下, btn 按鈕, deep 按鈕暗部, fill 開關, line 細邊, pat 底紋}]
  var TONES = [
    ['mist', 'tone.mist', '霧', ['#F4F7FA', '#557DA6'], 'base'], ['night', 'tone.night', '夜', ['#252C38', '#A3C0DE'], 'base'], ['deep', 'tone.deep', '深夜', ['#121823', '#8FB2D6'], 'base'], ['auto', 'tone.auto', '跟隨系統', ['#F4F7FA', '#252C38'], 'base'],
    ['sakura', 'tone.sakura', '粉', ['#FFE4EC', '#E85F92'], 'theme', { sub: ['tone.sakura.sub', '草莓牛奶'], a: '#FFF6F9', b: '#FFE4EC', btn: '#FF9DBE', deep: '226,84,138', fill: '#E85F92', line: '194,51,107', pat: 'star', patC: '#FFB7CF' }],
    ['mint', 'tone.mint', '薄荷', ['#DDF3EA', '#2EA685'], 'theme', { sub: ['tone.mint.sub', '薄荷牛奶'], a: '#F4FBF8', b: '#DDF3EA', btn: '#8FDCC0', deep: '38,150,118', fill: '#2EA685', line: '26,122,99', pat: 'spark', patC: '#A9E3CC' }],
    ['violet', 'tone.violet', '紫藤', ['#ECE8F5', '#7468A8'], 'tint'], ['amber', 'tone.amber', '琥珀', ['#F2EADF', '#9A7448'], 'tint'], ['ocean', 'tone.ocean', '海藍', ['#E2EEF2', '#3D7A90'], 'tint']
  ];
  // 主題預覽的底紋：兩三顆很淡的星星／閃光（靜態 SVG）
  function patUrl(kind, c) {
    var star = function (x, y, r) { var d = ''; for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.5 : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * rr).toFixed(1) + ' ' + (y + Math.sin(a) * rr).toFixed(1); } return '<path d="' + d + 'Z" fill="' + c + '" stroke="' + c + '" stroke-width="' + (r * 0.34).toFixed(1) + '" stroke-linejoin="round"/>'; };
    var spark = function (x, y, r) { return '<path d="M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z" fill="' + c + '"/>'; };
    var f = kind === 'star' ? star : spark;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="56" viewBox="0 0 160 56"><g opacity=".75">' + f(14, 12, 5) + f(146, 44, 6) + f(122, 9, 3.4) + f(30, 46, 3) + '</g></svg>';
    return "url('data:image/svg+xml," + encodeURIComponent(svg) + "')";
  }
  function toneName(x) { var n = T(x[1], x[2]); return x[5] ? n + ' · ' + T(x[5].sub[0], x[5].sub[1]) : n; }
  function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icon(d) { return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"></path></svg>'; }
  var CHEV = '<svg class="sh-chev" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  function curTone() { var k = ''; try { k = localStorage.getItem('warmth.ui.tone') || ''; } catch (e) { k = ''; } return TONES.some(function (x) { return x[0] === k; }) ? k : 'mist'; }

  W.adapt('Settings', function () {
    var root = W.root(), sc = root && root.querySelector('#stmain');
    if (!sc || sc.__hub) return;
    sc.__hub = true;
    css();
    var mode = 'hub', cat = '', q = '';
    var hero = sc.querySelector('#sthero') || sc.querySelector('a[href="Studio.dc.html"].tap');
    if (hero) hero.classList.add('sh-hero');

    // 系統配色卡（屬於外觀）
    var toneCard = document.createElement('div');
    toneCard.className = 'gc sh-tonecard';
    toneCard.setAttribute('data-sh', 'look');
    function toneBtn(x, t) {
      var on = x[0] === t, n = T(x[1], x[2]), a = ' type="button" role="radio" data-tone="' + x[0] + '" aria-checked="' + on + '" aria-pressed="' + on + '"';
      if (x[4] === 'theme') {
        var v = x[5];
        // 小預覽：主題的底＋底紋、一顆果凍按鈕、一個打開的開關
        return '<button class="sh-th"' + a + ' aria-label="' + esc(toneName(x)) + '"><span class="sh-pv" aria-hidden="true" style="background:' + patUrl(v.pat, v.patC) + ' center/100% 100% no-repeat,linear-gradient(180deg,' + v.a + ',' + v.b + ');box-shadow:inset 0 0 0 1px rgba(' + v.line + ',.14)">' +
          '<i class="sh-pvb" style="background:' + v.btn + ';box-shadow:inset 0 -3px 5px rgba(' + v.deep + ',.38),inset 0 1.5px 1px rgba(255,255,255,.45),0 4px 8px -4px rgba(' + v.deep + ',.6)"></i>' +
          '<i class="sh-pvs" style="background:' + v.fill + ';box-shadow:inset 0 2px 4px rgba(' + v.deep + ',.35)"></i></span>' +
          '<b>' + esc(n) + '</b><small>' + esc(T(v.sub[0], v.sub[1])) + '</small></button>';
      }
      return '<button class="sh-' + x[4] + '"' + a + '><i style="background:linear-gradient(135deg,' + x[3][0] + ' 0 50%,' + x[3][1] + ' 50%)"></i><b>' + esc(n) +
        (x[0] === 'mist' ? '<small> · ' + esc(T('tone.default', '預設')) + '</small>' : '') + '</b></button>';
    }
    function toneHtml() {
      var t = curTone();
      // 一排選一個 → 流體膠囊（os/skin/motion.js）：選中的那一個後面是淡淡凹下去的主色膠囊，換的時候像水滴流過去
      return '<div class="row sh-on" data-wos="tonecard" style="cursor:default"><span class="tile">' + icon(CATS[0].d) + '</span>' +
        '<span style="flex:1;min-width:0"><span class="rt">' + esc(T('tone.title', '系統配色')) + '</span><span class="rs">' + esc(T('tone.sub', '整個 App 一起換；照片、頭像、封面維持原色')) + '</span></span></div>' +
        '<div class="sh-tones wk-cap-soft" data-wk-capsule="sh-tone" role="radiogroup" aria-label="' + esc(T('tone.title', '系統配色')) + '">' + TONES.map(function (x) { return toneBtn(x, t); }).join('') + '</div>';
    }
    toneCard.innerHTML = toneHtml();
    toneCard.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tone]'); if (!b) return;
      var k = b.getAttribute('data-tone');
      try { if (k === 'mist') localStorage.removeItem('warmth.ui.tone'); else localStorage.setItem('warmth.ui.tone', k); } catch (er) { /* 存不了 */ }
      try { window.dispatchEvent(new StorageEvent('storage', { key: 'warmth.ui.tone' })); } catch (er) { /* 舊瀏覽器 */ }
      // 只改選中的標記（不整個重畫），膠囊才會從舊的位置流過去
      Array.prototype.forEach.call(toneCard.querySelectorAll('[data-tone]'), function (el) { var on = el === b; el.setAttribute('aria-checked', String(on)); el.setAttribute('aria-pressed', String(on)); });
      var x = TONES.filter(function (r) { return r[0] === k; })[0];
      if (W.toast && x) W.toast(T('tone.done', '已換成「{n}」').replace('{n}', toneName(x)));
    });

    // 總覽：搜尋＋分類
    var hub = document.createElement('div');
    hub.className = 'sh-hub';
    hub.innerHTML = '<label class="sh-search"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' +
      '<input type="search" placeholder="搜尋設定，例如：勿擾、鍵盤、備份" enterkeyhint="search" autocomplete="off"><button type="button" class="sh-x" aria-label="清除搜尋"><svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></label>';
    var grid = document.createElement('div');
    grid.className = 'sh-grid';
    grid.innerHTML = CATS.map(function (c) {
      return '<button type="button" class="sh-cat" data-cat="' + c.k + '"><span class="tile">' + icon(c.d) + '</span>' +
        '<span class="sh-tx"><b>' + c.n + '</b><small>' + c.s + '</small></span>' + CHEV + '</button>';
    }).join('');
    var bar = document.createElement('div');
    bar.className = 'sh-bar';
    bar.innerHTML = '<button type="button" class="sh-back"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>全部設定</button><b></b>';
    var none = document.createElement('p');
    none.className = 'sh-none';
    none.textContent = '找不到符合的設定，換個說法試試看';

    // 順序：標題 → 搜尋 → （分類頁的返回列）→ 介面工作室 → 分類列表｜系統配色 → 各張卡片。介面工作室是 React 的元素，不搬它，其他的插在它前後
    var anchor = hero ? hero.nextSibling : sc.children[3] || null;
    sc.insertBefore(hub, hero || anchor);
    sc.insertBefore(bar, hero || anchor);
    sc.insertBefore(grid, anchor);
    sc.insertBefore(toneCard, grid.nextSibling);
    var secs = Array.prototype.filter.call(sc.children, function (e) { return e.classList.contains('sec'); });
    var dangerSec = secs.filter(function (e) { return /危險區|危险区/.test(e.textContent); })[0];
    var danger = dangerSec ? dangerSec.nextElementSibling : null;
    if (danger) danger.setAttribute('data-sh', 'device');
    var footer = sc.lastElementChild;
    sc.insertBefore(none, footer);

    function catOf(row) {
      var id = row.getAttribute('data-wos');
      if (id && BY_ID[id]) return BY_ID[id];
      var t = row.textContent || '';
      for (var i = 0; i < BY_TEXT.length; i++) if (BY_TEXT[i][0].test(t)) return BY_TEXT[i][1];
      return 'device';
    }
    function rowText(el) {   // 這一列加上它下面的展開區（例如「來電鈴聲」「勿擾時段」）
      var t = el.textContent || '', n = el.nextElementSibling;
      while (n && !n.classList.contains('row')) { if (!n.classList.contains('dv')) t += ' ' + (n.textContent || ''); n = n.nextElementSibling; }
      return t;
    }
    // adapters.js 加的列（不是 React 的）：頭像框工坊接在「裝扮空間」後面、轉場與動效接在「流暢優先」後面；
    // 「鍵盤・組件・Icon」那一列只是指回介面工作室的第二個入口，拿掉（工作室卡片上已經有圖示、鍵盤的捷徑）
    function adopt() {
      var dress = sc.querySelector('#stdress'), motion = sc.querySelector('#stmotion');
      function move(id, card) {
        var r = sc.querySelector('button.row[data-wos="' + id + '"]');
        if (!r || !card || r.parentNode === card) return;
        var dv = document.createElement('div'); dv.className = 'dv';
        card.appendChild(dv); card.appendChild(r);
      }
      move('frames', dress); move('trans', motion); move('fx', motion);
      var st = sc.querySelector('button.row[data-wos="studio"]');
      if (st && dress) { var nx = st.nextElementSibling; if (nx && nx.classList.contains('dv')) nx.remove(); st.remove(); }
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
        if (card === toneCard) { var tOn = mode === 'cat' ? cat === 'look' : mode === 'q' ? /配色|顏色|颜色|主題|主题|色/.test(ql) || '系統配色'.indexOf(ql) >= 0 : false; any = tOn; if (tOn) shown++; }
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
      bar.querySelector('b').textContent = mode === 'cat' && c0 ? c0.n : mode === 'q' ? '搜尋「' + q.trim() + '」' : '';
      none.classList.toggle('on', filt && shown === 0);
    }
    function setMode(m, c) {
      mode = m; cat = c || '';
      if (m !== 'q') { q = ''; hub.querySelector('input').value = ''; }
      apply();
      if (m !== 'q') sc.scrollTop = 0;
    }
    grid.addEventListener('click', function (e) { var b = e.target.closest('.sh-cat'); if (b) setMode('cat', b.getAttribute('data-cat')); });
    hub.addEventListener('click', function (e) { if (e.target.closest('.sh-x')) setMode('hub'); });
    hub.querySelector('input').addEventListener('input', function (e) { q = e.target.value; if (q.trim()) { mode = 'q'; apply(); } else setMode('hub'); });
    bar.querySelector('.sh-back').addEventListener('click', function () { setMode('hub'); });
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
      return at ? T('set.cloud.synced', '已同步 · {t}').replace('{t}', at) : T('set.cloud.on', '已開啟 · 還沒同步過');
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
    var onCloud = function () {
      if (!sc.isConnected) { try { window.top.removeEventListener('yw-cloud-change', onCloud); } catch (e) { /* 略過 */ } return; }
      apply();
    };
    try { window.top.addEventListener('yw-cloud-change', onCloud); } catch (e) { /* 不同源：沒有雲端存檔 */ }

    // ---------- 直接開到某一類（Settings.dc.html#notify；或 warmth.settings.open） ----------
    var ALIAS = { notifications: 'notify', notification: 'notify', dnd: 'notify', sound: 'notify', appearance: 'look', theme: 'look', ui: 'look', cloud: 'account', wallet: 'account', data: 'device', about: 'help' };
    function openLink(v) {
      v = String(v || '').replace(/^#/, '').trim().toLowerCase(); if (!v) return false;
      v = ALIAS[v] || v;
      if (!CATS.some(function (x) { return x.k === v; })) return false;
      setMode('cat', v); return true;
    }
    function takeIntent() { var v = ''; try { v = localStorage.getItem('warmth.settings.open') || ''; if (v) localStorage.removeItem('warmth.settings.open'); } catch (e) { v = ''; } return v; }
    function onIntent() { openLink(takeIntent()); cloudRow(); }
    window.addEventListener('hashchange', function () { openLink(location.hash); });
    window.addEventListener('storage', onIntent);
    document.addEventListener('wos:shown', onIntent);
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
      '#stmain.sh-mode-f > .sh-hero { margin-top: 12px !important; }',
      '#stmain.sh-mode-hub > .sh-hero { margin-top: 16px !important; }',
      '#stmain.sh-mode-hub #stherolinks { display: none !important; }',          // 第一頁保持安靜：捷徑只在「外觀與主題」裡出現
      '#stmain.sh-mode-hub #sthero > a { padding-bottom: 22px !important; }',
      '#stmain.sh-mode-f > .gc { margin-top: 12px; }',
      '#stmain.sh-mode-f > .gc.sh-empty { display: none !important; }',
      '#stmain.sh-mode-f > .gc > :not(.sh-on) { display: none !important; }',
      '#stmain.sh-mode-f > [data-sh="device"]:not(.gc):not(.sh-on) { display: none !important; }',
      '#stmain.sh-mode-f > [data-sh="device"]:not(.gc) { margin-top: 16px; }',
      '#stmain .sh-bar { display: none; }',
      '#stmain.sh-mode-f .sh-bar { display: flex; align-items: center; gap: 8px; margin: 16px 0 4px; }',
      '.sh-bar b { font: 700 19px/1.3 var(--wk-serif); letter-spacing: .02em; color: var(--wk-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.sh-back { flex: none; display: flex; align-items: center; gap: 2px; height: 34px; padding: 0 12px 0 8px; border: 0; border-radius: 17px; font: 500 14px/1 inherit; color: var(--wk-acc); background: var(--wk-acc-soft); cursor: pointer; }',
      '.sh-hub { margin-top: 20px; }',
      '.sh-search { position: relative; display: flex; align-items: center; gap: 8px; height: 46px; padding: 0 12px 0 16px; border-radius: 23px; color: var(--wk-ink-3); background: var(--wk-well); box-shadow: var(--wk-inset); }',
      '.sh-search input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--wk-ink); font: 400 16px/1 inherit; -webkit-appearance: none; appearance: none; }',
      '.sh-search input::placeholder { color: var(--wk-ink-3); opacity: 1; }',
      '.sh-search input::-webkit-search-cancel-button { display: none; }',
      '.sh-x { display: none; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 14px; background: var(--wk-surface-2); color: var(--wk-ink-2); cursor: pointer; }',
      '#stmain.sh-mode-q .sh-x { display: flex; }',                              // 有打字才出現；分類頁已經有「全部設定」可以回去
      '.sh-grid { display: block; margin-top: 16px; border-radius: 24px; background: var(--wk-surface); -webkit-backdrop-filter: var(--wk-blur); backdrop-filter: var(--wk-blur); box-shadow: var(--wk-edge), var(--wk-shadow); overflow: hidden; }',
      '.sh-cat { position: relative; width: 100%; display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 12px 16px 12px 18px; border: 0; border-radius: 0; text-align: left; color: var(--wk-ink); cursor: pointer; background: none; box-shadow: none; transition: background .18s; box-sizing: border-box; }',
      '.sh-cat + .sh-cat::before { content: ""; position: absolute; left: 60px; right: 0; top: 0; height: 1px; background: var(--wk-line); }',
      '.sh-cat:active { background: var(--wk-surface-2); }',
      '.sh-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }',
      '.sh-cat b { font-size: 16px; line-height: 22px; font-weight: 500; }',
      '.sh-cat small { font-size: 13px; line-height: 18px; color: var(--wk-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.sh-chev { flex: none; color: var(--wk-ink-3); }',
      '.sh-none { display: none; margin: 40px 20px 10px; text-align: left; font-size: 15px; color: var(--wk-ink-2); }',
      '.sh-none.on { display: block; }',
      '.sh-tonecard { border-radius: 24px; overflow: hidden; }',
      '.sh-tonecard .rt { display: block; font-size: 16px; font-weight: 400; }',
      '.sh-tonecard .rs { display: block; margin-top: 2px; font-size: 13px; line-height: 1.4; color: var(--wk-ink-2); }',
      '.sh-tones { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 6px 4px; padding: 4px 12px 16px; }',   // 12 欄：基本四個一排（各 3 欄）、主題兩個一排（各 6 欄）、淡色三個一排（各 4 欄）
      '.sh-tones button { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; min-height: 68px; padding: 8px 0 7px; border: 0; border-radius: 16px; background: none; color: var(--wk-ink-2); cursor: pointer; grid-column: span 4; }',
      '.sh-tones button.sh-base { grid-column: span 3; }',
      '.sh-tones .sh-base b { white-space: normal; text-align: center; line-height: 1.25; }',
      '.sh-tones button.sh-th { grid-column: span 6; gap: 4px; padding: 6px 6px 9px; border-radius: 20px; }',
      '.sh-tones i { display: block; width: 32px; height: 32px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--wk-line-2); }',
      '.sh-tones b { font-size: 12.5px; font-weight: 500; white-space: nowrap; }',
      '.sh-tones small { font-size: 11px; font-weight: 400; color: var(--wk-ink-2); }',
      '.sh-tones .sh-th b { margin-top: 4px; font: 600 14px/1.2 var(--wk-serif); letter-spacing: .04em; color: var(--wk-ink); }',
      '.sh-tones .sh-th small { font-size: 11.5px; color: var(--wk-ink-2); }',
      '.sh-pv { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; height: 50px; border-radius: 15px; }',
      '.sh-pv i { flex: none; width: auto; height: auto; box-shadow: none; }',
      '.sh-pv .sh-pvb { width: 42px; height: 18px; border-radius: 9px; }',
      '.sh-pv .sh-pvs { position: relative; width: 32px; height: 19px; border-radius: 10px; }',
      '.sh-pv .sh-pvs::after { content: ""; position: absolute; right: 2px; top: 2px; width: 15px; height: 15px; border-radius: 50%; background: #FFFFFF; box-shadow: inset 0 -1.5px 2px rgba(0,0,0,.12), 0 1.5px 3px rgba(0,0,0,.22); }',
      '.sh-tones button[aria-checked="true"] { color: var(--sel-ink, var(--wk-acc)); }',
      '.sh-tones button[aria-checked="true"] b { font-weight: 600; }',
      '.sh-tones .sh-th[aria-checked="true"] b { color: var(--sel-ink, var(--wk-acc)); }',
      '#stmain.sh-mode-hub > .sh-tonecard { display: none !important; }'
    ].join('\n');
    document.head.appendChild(s);
  }
})();
