/* APP 工坊（os/AppLab.html）
 * 流程：描述 → AI 寫成單檔 HTML（或離線範本）→ 沙盒預覽 → 再描述一次修改（可以退回上一版）→ 存成我的 App → 放到主畫面／打開。
 * 草稿存在 warmth.applab.draft（換頁回來還在）；存好的 App 見 os/myapps.js。 */
(function () {
  'use strict';
  var W = window.WOS || {}, M = window.YWMaker, A = window.YWApps, TPL = window.YWAppTpl, R = window.YWLabRun;   // R：打開網頁檔、執行記錄、截圖、傳給 TA（os/lab-run.js）
  var DK = 'warmth.applab.draft';
  var EMOJI = ['💧', '⏳', '🎋', '🔢', '📝', '🍅', '🎯', '🌙', '🌱', '🐱', '🎵', '📚', '💪', '🍱', '💰', '✨'];
  var COLORS = ['#4F9BFF', '#9D8CFF', '#FF8FB8', '#2FD0A6', '#FFB45C', '#FF6B6B', '#5C6B8A', '#C9A15E'];
  var CHIPS = ['喝水紀錄', '倒數日', '抽籤', '番茄鐘', '記分板', '今天吃什麼', '習慣打卡', '心情小卡'];
  var EXPECT = 3500;   // 預估 AI 寫出來的字數（拿來估價）
  var $ = function (id) { return document.getElementById(id); };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { try { if (W.toast) W.toast(t); } catch (e) { /* 略過 */ } }
  function ago(t) { var d = (Date.now() - t) / 1000; return d < 60 ? '剛剛' : d < 3600 ? Math.floor(d / 60) + ' 分鐘前' : d < 86400 ? Math.floor(d / 3600) + ' 小時前' : Math.floor(d / 86400) + ' 天前'; }

  // 草稿：{ id（改的是哪個已存的 App）, name, emoji, color, html, q, prev:[前幾版 html], src:'ai'|'tpl' }
  var D = null;
  try { D = JSON.parse(lsGet(DK) || 'null'); } catch (e) { D = null; }
  if (!D || typeof D !== 'object' || typeof D.html !== 'string') D = null;
  function saveDraft() { if (D) lsSet(DK, JSON.stringify(D)); else try { localStorage.removeItem(DK); } catch (e) { /* 略過 */ } }

  var inf = null, busy = false, runner = null, bug = '';

  // ---------- 模式說明、估價 ----------
  function ready() { return !!(inf && inf.ready && M); }
  function drawMode() {
    var el = $('al-mode');
    if (!M || !M.live) { el.dataset.k = 'kw'; el.innerHTML = '<b>離線範本版</b>不在餘溫主畫面裡打開，只能用內建的範本（喝水紀錄、倒數日、抽籤、計數器）。'; }
    else if (!inf) { el.dataset.k = ''; el.innerHTML = '<b>正在確認 AI 設定…</b>馬上好。'; }
    else if (!ready()) { el.dataset.k = 'kw'; el.innerHTML = '<b>離線範本版（還沒設定 AI）</b>現在只能用內建的範本：喝水紀錄、倒數日、抽籤、計數器。到「AI 服務」設定好之後，就能描述任何小 App 請 AI 寫。<button type="button" data-go="ai">去設定 AI</button>'; }
    else el.innerHTML = '<b>用「' + esc(inf.official ? '餘溫官方' : inf.name || 'AI') + '」寫 App' + (inf.model ? '（' + esc(inf.model) + '）' : '') + '</b>描述越具體越好：要記什麼、按鈕有哪些、畫面長怎樣。做出來的 App 在沙盒裡跑，不能連網、也碰不到你其他的資料。', el.dataset.k = 'ai';
    $('al-gol').textContent = busy ? 'AI 正在寫…' : ready() ? (D && D.html ? '照這段描述重新做' : '請 AI 做出來') : '用範本做出來';
    $('al-go').setAttribute('aria-busy', String(busy));
    $('al-go').disabled = busy; $('al-modgo').disabled = busy || !ready(); $('al-fix').disabled = busy || !ready();
    $('al-modgo').textContent = ready() ? '請 AI 修改' : '修改要先設定 AI';
    var c = ready() ? M.costText(EXPECT, false, inf) : '';
    $('al-cost').hidden = !c; $('al-cost').textContent = c;
  }

  // ---------- AI ----------
  var SYS = '你是手機小程式工程師，替「餘溫」虛擬手機做一個單檔 HTML 小 App。\n' +
    '硬性規則：\n' +
    '1. 只輸出一份完整的 HTML 文件，<!DOCTYPE html> 開頭、</html> 結尾；不要任何說明文字、不要 Markdown 程式碼框。\n' +
    '2. CSS 和 JavaScript 都寫在同一個檔案裡（<style>、<script>）。不能引用任何外部檔案、字體、圖片、CDN，也不能連網（fetch、XMLHttpRequest、WebSocket、外部圖片都會被擋）。圖示用 emoji、CSS 或內嵌 SVG。\n' +
    '3. 不能用 alert、confirm、prompt、window.open、表單送出；要提示就顯示在畫面上，要確認就做成畫面上的按鈕。\n' +
    '4. 要記住的資料用 localStorage（會存在這台手機）；讀取時要處理沒有資料、資料壞掉的情況。\n' +
    '5. 手機直式、寬度約 360px：字體用 system-ui，按鈕至少 44px 高，文字和背景對比要清楚，配色柔和好看。\n' +
    '6. 畫面上的文字一律繁體中文、白話。<title> 寫 App 的名稱。\n' +
    '7. 程式要精簡、能直接執行，整份盡量在 3500 字以內；不要用 import、模組或框架。\n' +
    '8. 不做戀愛、成人、賭博或付款相關內容，不收集個人資料。使用者的要求違反這些規則時，就做一個最接近、但符合規則的版本。';
  function setErr(t) { $('al-err').hidden = !t; $('al-err').textContent = t || ''; }
  function ask(prompt, done) {
    if (busy) return;
    busy = true; setErr(''); drawMode();
    M.ask({ system: SYS, prompt: prompt, long: true, maxTokens: 6000, timeoutMs: 180000 }).then(function (r) {
      busy = false;
      var h = M.html(r.text);
      if (!h || !/<script|<body|<div/i.test(h)) { drawMode(); setErr('AI 回的內容不是一份 App，再試一次，或把描述寫具體一點'); return; }
      var open = (h.match(/<script\b/gi) || []).length, shut = (h.match(/<\/script>/gi) || []).length;
      drawMode(); done(h, !!r.truncated || open > shut);
    }, function (e) { busy = false; drawMode(); setErr((e && e.message) || 'AI 沒有回應，等一下再試'); });
  }
  function nameOf(h, q) {
    var m = String(h || '').match(/<title>([^<]{1,30})<\/title>/i);
    return (m ? m[1].trim() : String(q || '').replace(/[，。,.!！?？\n].*$/, '').trim()).slice(0, 16) || '我的 App';
  }
  function pickEmoji(q) {
    var map = [[/水|喝/, '💧'], [/倒數|紀念|生日/, '⏳'], [/抽|籤|隨機|吃什麼/, '🎋'], [/計數|記分|分數/, '🔢'], [/番茄|專注|計時/, '🍅'], [/習慣|打卡/, '🌱'], [/心情|日記/, '🌙'], [/記帳|錢/, '💰'], [/運動|健身/, '💪'], [/書|讀/, '📚'], [/貓|狗|寵物/, '🐱'], [/音樂|歌/, '🎵'], [/目標/, '🎯'], [/待辦|清單|筆記/, '📝']];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(q)) return map[i][1];
    return '✨';
  }

  function make() {
    var q = $('al-q').value.trim();
    if (!ready()) {
      var t = TPL && (TPL.match(q) || (q ? null : TPL.list[0]));
      if (!t) { setErr('沒設定 AI 時只能用範本：試試「喝水紀錄」「倒數日」「抽籤」「計數器」，或先到「AI 服務」設定 AI'); return; }
      setErr('');
      D = { id: D && D.id && D.name === t.n ? D.id : '', name: t.n, emoji: t.e, color: t.c, html: t.h, q: q || t.n, prev: [], src: 'tpl' };
      saveDraft(); showDraft(true); return;
    }
    if (!q) { setErr('先寫一句想要什麼小 App'); $('al-q').focus(); return; }
    ask('請做一個小 App：' + q, function (h, cut) {
      var keep = D && D.id ? D : null;
      D = { id: keep ? keep.id : '', name: keep ? keep.name : nameOf(h, q), emoji: keep ? keep.emoji : pickEmoji(q), color: keep ? keep.color : COLORS[Math.floor(Math.random() * COLORS.length)], html: h, q: q, prev: keep && keep.html ? [keep.html].concat(keep.prev || []).slice(0, 4) : [], src: 'ai' };
      saveDraft(); showDraft(true);
      if (cut) setErr('AI 的回覆被截斷了（可能超過模型的長度上限），App 可能不完整：可以請 AI「精簡一點重寫」。');
    });
  }
  function modify(req) {
    if (!D || !D.html || !ready()) return;
    req = String(req || '').trim();
    if (!req) { setErr('先寫想改哪裡'); $('al-mod').focus(); return; }
    var cur = D.html;
    if (cur.length > 26000) { setErr('這個 App 太長了，AI 一次看不完；可以先請它「精簡重寫」'); return; }
    ask('這是目前的 App（完整 HTML）：\n' + cur + '\n\n使用者想改：' + req + '\n\n照上面的規則，輸出修改後的完整 HTML（整份，不要只給改的部分）。沒提到的功能和資料格式（localStorage 的鍵）都要保留。', function (h, cut) {
      D.prev = [cur].concat(D.prev || []).slice(0, 4); D.html = h; D.q = (D.q ? D.q + '；' : '') + req; D.src = 'ai';
      saveDraft(); showDraft(false); $('al-mod').value = '';
      if (cut) setErr('AI 的回覆被截斷了，App 可能不完整：可以按「退回上一版」。'); else toast('改好了，看看預覽');
    });
  }

  // ---------- 預覽 ----------
  function stage() {
    if (runner) runner.stop();
    bug = ''; $('al-bug').hidden = true; if (R) R.reset();
    runner = A.run($('al-stage'), D.html, {
      title: D.name + '（預覽）', probe: R && R.probe, onProbe: R && R.onProbe,
      onError: function (m) { if (bug) return; bug = m; $('al-bugt').textContent = 'App 出錯了：' + m; $('al-bug').hidden = false; $('al-fix').hidden = !ready(); },
      onBlocked: function (u) { if (!bug) { bug = 'blocked'; $('al-bugt').textContent = '這個 App 想連網或載入外部資源（' + (u || '外部網址') + '），已經擋掉了。'; $('al-bug').hidden = false; $('al-fix').hidden = !ready(); } }
    });
  }
  function drawIdent() {
    if (!D) return;
    var ic = A.icon(D.emoji, D.color);
    $('al-icon').style.backgroundImage = 'url(' + ic + ')'; $('al-pvic').style.backgroundImage = 'url(' + ic + ')';
    $('al-pvn').textContent = D.name;
    $('al-pvtag').textContent = D.src === 'tpl' ? '範本' : D.id ? '修改中' : D.src === 'file' ? '網頁檔' : '新的';
    $('al-name').value = D.name;
    $('al-emojis').innerHTML = EMOJI.concat(EMOJI.indexOf(D.emoji) < 0 ? [D.emoji] : []).map(function (e) { return '<button type="button" role="radio" aria-checked="' + (e === D.emoji) + '" data-e="' + esc(e) + '" aria-label="' + esc(e) + '">' + esc(e) + '</button>'; }).join('');
    $('al-colors').innerHTML = COLORS.map(function (c) { return '<button type="button" role="radio" aria-checked="' + (c === D.color) + '" data-c="' + c + '" aria-label="顏色 ' + c + '" style="background:' + c + '"></button>'; }).join('');
    $('al-undo').disabled = !(D.prev && D.prev.length);
    var saved = D.id && A.meta(D.id);
    $('al-save').textContent = saved ? '存成新版本（第 ' + ((saved.ver || 1) + 1) + ' 版）' : '存成我的 App';
    $('al-after').hidden = !saved;
    if (saved) $('al-home').textContent = saved.home ? '從主畫面拿掉' : '放到主畫面';
  }
  function showDraft(scroll) {
    $('al-pv').hidden = !D;
    if (!D) { if (runner) runner.stop(); runner = null; drawMode(); return; }
    $('al-src').value = D.html;
    drawIdent(); stage(); drawMode();
    if (scroll) setTimeout(function () { try { $('al-pv').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* 略過 */ } }, 60);
  }

  // ---------- 存檔、主畫面 ----------
  function saveApp() {
    if (!D) return;
    var nm = $('al-name').value.trim(); if (nm) D.name = nm.slice(0, 16);
    var r = A.save({ id: D.id || null, name: D.name, emoji: D.emoji, color: D.color, html: D.html, q: D.q });
    if (!r.ok) { setErr(r.msg); return; }
    D.id = r.id; saveDraft(); drawIdent(); drawList();
    toast('已存成「' + r.app.name + '」（第 ' + r.app.ver + ' 版）');
  }
  function toggleHome(id) {
    var m = A.meta(id); if (!m) return;
    A.patch(id, { home: !m.home });
    toast(m.home ? '已從主畫面拿掉「' + m.name + '」' : '已放到主畫面：回主畫面最後一頁就看得到「' + m.name + '」');
    drawIdent(); drawList();
  }
  function go(p) { try { if (W.go) W.go(p); else location.href = p; } catch (e) { location.href = p; } }
  function openApp(id) { try { if (W.go) W.go('MyApp.html#' + id); else location.href = 'MyApp.html#' + id; } catch (e) { location.href = 'MyApp.html#' + id; } }
  function download(name, text) {
    try {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    } catch (e) { toast('下載失敗'); }
  }

  // ---------- 我的 App ----------
  function drawList() {
    var a = A.list(), el = $('al-list');
    if (!a.length) { el.innerHTML = '<li class="al-empty">還沒有存任何 App。到「做一個」描述你想要的小 App 吧。</li>'; return; }
    el.innerHTML = a.map(function (m) {
      return '<li class="al-li" data-id="' + esc(m.id) + '"><div class="al-li-h"><span class="al-li-ic" style="background-image:url(' + m.icon + ')"></span><span class="al-li-t"><b>' + esc(m.name) + '</b><small>第 ' + (m.ver || 1) + ' 版 · ' + ago(m.at) + (m.home ? ' · 在主畫面' : '') + '</small></span></div>' +
        '<div class="al-li-a"><button type="button" data-a="open">打開</button><button type="button" data-a="edit">' + (m.sdk?'開發者控制台':'修改') + '</button><button type="button" data-a="home" class="' + (m.home ? 'on' : '') + '" aria-pressed="' + !!m.home + '">' + (m.home ? '在主畫面' : '放到主畫面') + '</button><button type="button" data-a="exp">匯出</button>' + (m.sdk?'':'<button type="button" data-a="mk">上傳到市場</button><button type="button" data-a="del" class="bad">刪除</button>') + '</div></li>';
    }).join('');
  }
  var delArm = '';
  $('al-list').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-a]'), li = e.target.closest('[data-id]'); if (!b || !li) return;
    var id = li.getAttribute('data-id'), a = b.getAttribute('data-a'), app = A.get(id);
    if (!app) { drawList(); return; }
    if (a === 'open') openApp(id);
    else if (app.sdk && app.seal && a==='exp')go('Developer.html#'+id);
    else if (app.sdk && ['edit','del','mk'].includes(a))go('Developer.html#'+id);
    else if (a === 'home') toggleHome(id);
    else if (a === 'mk') go('Market.html#upload=app:' + id);   // 應用市場的上傳面板會把這個 App 帶進去（os/market.js 的 fromHash）
    else if (a === 'exp') { download((app.name || 'app').replace(/[\\/:*?"<>|\s]+/g, '-') + '.warmth-app.json', A.exportText(id)); toast('已匯出 App 檔'); }
    else if (a === 'edit') { D = { id: id, name: app.name, emoji: app.emoji, color: app.color, html: app.html, q: app.q || '', prev: (app.hist || []).map(function (h) { return h.html; }), src: 'ai' }; saveDraft(); tab('make'); showDraft(true); }
    else if (a === 'del') {
      if (delArm !== id) { delArm = id; b.textContent = '再按一次刪除'; setTimeout(function () { if (delArm === id) { delArm = ''; drawList(); } }, 3000); return; }
      delArm = ''; A.remove(id); if (D && D.id === id) { D.id = ''; saveDraft(); drawIdent(); }
      toast('已刪除「' + app.name + '」和它存的資料'); drawList();
    }
  });

  // ---------- 分頁 ----------
  function tab(v) {
    Array.prototype.forEach.call($('al-tab').querySelectorAll('button'), function (b) { b.setAttribute('aria-selected', String(b.dataset.v === v)); });
    $('al-make').hidden = v !== 'make'; $('al-mine').hidden = v !== 'mine';
    if (v === 'mine') drawList();
    $('al-scroll').scrollTop = 0;
  }
  $('al-mine').addEventListener('click', function (e) { if (e.target.closest('[data-go-market]')) { e.preventDefault(); go('Market.html'); } });
  $('al-tab').addEventListener('click', function (e) { var b = e.target.closest('button[data-v]'); if (b) tab(b.dataset.v); });

  // ---------- 事件 ----------
  $('al-back').addEventListener('click', function () { if (W.back) W.back(); else history.back(); });
  $('al-mode').addEventListener('click', function (e) { if (e.target.closest('[data-go="ai"]')) { try { W.go('AI.html'); } catch (x) { /* 略過 */ } } });
  $('al-chips').innerHTML = CHIPS.map(function (c) { return '<button type="button">' + esc(c) + '</button>'; }).join('');
  $('al-chips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; $('al-q').value = b.textContent; if (!ready()) make(); else $('al-q').focus(); });
  $('al-go').addEventListener('click', make);
  $('al-modgo').addEventListener('click', function () { modify($('al-mod').value); });
  $('al-fix').addEventListener('click', function () { if (bug && bug !== 'blocked') modify('執行時出現錯誤：「' + bug + '」，請修好，其他功能不要變。'); else modify('不要連網、不要載入任何外部資源（圖片、字體、程式），改用 emoji、CSS 或內嵌 SVG，其他功能不要變。'); });
  $('al-reload').addEventListener('click', function () { if (D) stage(); });
  $('al-undo').addEventListener('click', function () { if (!D || !D.prev || !D.prev.length) return; D.html = D.prev[0]; D.prev = D.prev.slice(1); saveDraft(); showDraft(false); toast('已退回上一版'); });
  $('al-srcgo').addEventListener('click', function () {
    var h = $('al-src').value;
    if (!h.trim()) return;
    if (h.length > A.MAX_HTML) { setErr('程式碼太長了（150 KB 以內）'); return; }
    if (h !== D.html) { D.prev = [D.html].concat(D.prev || []).slice(0, 4); D.html = h; saveDraft(); }
    showDraft(false); toast('已用這份程式碼更新預覽');
  });
  $('al-name').addEventListener('input', function () { if (!D) return; D.name = this.value.slice(0, 16) || D.name; $('al-pvn').textContent = D.name; saveDraft(); });
  $('al-emojis').addEventListener('click', function (e) { var b = e.target.closest('[data-e]'); if (!b || !D) return; D.emoji = b.dataset.e; saveDraft(); drawIdent(); });
  $('al-colors').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (!b || !D) return; D.color = b.dataset.c; saveDraft(); drawIdent(); });
  $('al-save').addEventListener('click', saveApp);
  $('al-home').addEventListener('click', function () { if (D && D.id) toggleHome(D.id); });
  $('al-open').addEventListener('click', function () { if (D && D.id) openApp(D.id); });
  $('al-new').addEventListener('click', function () { D = null; saveDraft(); $('al-q').value = ''; $('al-mod').value = ''; setErr(''); showDraft(false); $('al-scroll').scrollTop = 0; });
  $('al-developer').addEventListener('click',function(){go('Developer.html');});
  W.onVisibility?.(visible=>{if(visible&&!$('al-mine').hidden)drawList();});
  $('al-imp').addEventListener('click', function () { $('al-impf').click(); });
  $('al-impf').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    if (R && /\.html?$/i.test(f.name)) { R.openFile(f); return; }
    if (f.size > 400000) { toast('檔案太大了'); return; }
    f.text().then(function (t) { var r = A.importText(t); if (!r.ok) { toast(r.msg); return; } toast('已匯入「' + r.app.name + '」'); tab('mine'); });
  });
  window.addEventListener('yw-myapps', function () { if (!$('al-mine').hidden) drawList(); });

  // 打開一份網頁檔（os/lab-run.js 先問過草稿要不要留）
  function openPage(name, code) {
    name = String(name || '').replace(/\.html?$/i, '').trim();
    D = { id: '', name: (name || nameOf(code, '')).slice(0, 16), emoji: '📄', color: COLORS[6], html: code, q: '', prev: [], src: 'file' };
    saveDraft(); setErr(''); $('al-q').value = ''; tab('make'); showDraft(true);
  }
  if (R) R.mount({
    open: openPage, save: function () { saveApp(); return !!(D && D.id); }, toast: toast, error: setErr, go: go,
    draft: function () { return D && { name: D.name, html: D.html, saved: !!(D.id && (A.get(D.id) || {}).html === D.html), plain: (D.src === 'file' || D.src === 'tpl') && !(D.prev || []).length }; },
    runner: function () { return runner; }
  });

  // ---------- 開始 ----------
  if (/^#edit=/.test(location.hash)) {
    var eid = decodeURIComponent(location.hash.slice(6)), ea = A.get(eid);
    if(ea?.sdk){go('Developer.html#'+eid);return;}
    if (ea) D = { id: eid, name: ea.name, emoji: ea.emoji, color: ea.color, html: ea.html, q: ea.q || '', prev: (ea.hist || []).map(function (h) { return h.html; }), src: 'ai' };
    saveDraft();
  }
  tab(location.hash === '#mine' ? 'mine' : 'make');
  if (D) { $('al-q').value = D.q || ''; showDraft(false); }
  drawMode();
  if (R) R.pick();   // 從檔案或聊天按「執行」帶過來的網頁
  if (M && M.live) M.info().then(function (i) { inf = i; drawMode(); });
})();
