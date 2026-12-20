/* 營運後台 ·「市場審核」（應用市場：os/Market.html、supabase/migrations/20261230_warmth_market.sql）
 * 分類：
 *   審核中  玩家剛上傳的作品，營運看過才上架（App 一律要審）。
 *   被檢舉  有待處理檢舉的作品。3 位不同玩家檢舉會自動先下架；看過沒問題就「上架」（檢舉駁回）。
 *   已上架／被退回／已下架／最近全部。
 * 動作：上架／退回（要寫原因，作者看得到）／下架（要寫原因）／刪除（找不回來，要再按一次確認）。
 * 看內容：App 可以看原始碼，也可以在沙盒裡試跑（不能連網、不能碰後台）；主題、狀態欄等看整份設定。
 * 後端：llm 函式 GET /admin/market?status=、/admin/market/counts、/admin/market/item?id=，POST /admin/market/review（x-admin-token）。
 * ops.js 只留掛勾：OpsMarket.show(box, hooks)、OpsMarket.click(a, b)、OpsMarket.counts(api)、OpsMarket.open(分類)。
 */
(function () {
  'use strict';
  var H = null;   // { api, toast, esc, when, oops }
  var revision = 0;
  function stop() {
    revision++;
    S.list = null;
    S.sure = {};
    S.full = {};
    S.c = null;
  }
  var S = { st: 'pending', list: null, c: null, sure: {}, full: {} };
  var TABS = [['pending', '審核中'], ['reported', '被檢舉'], ['approved', '已上架'], ['rejected', '被退回'], ['hidden', '已下架'], ['', '最近全部']];
  var ST = { pending: ['審核中', 'pending'], approved: ['已上架', 'approved'], rejected: ['被退回', 'rejected'], hidden: ['已下架', 'hidden'] };
  var KIND = { sdk: 'SDK 應用', stage: '展演劇本', table: '跑團模組', app: 'App', theme: '主題', statusbar: '狀態欄', wallpaper: '桌布', icons: '圖示包', bubble: '聊天氣泡' };
  var BY = { reports: '玩家檢舉（3 人）', ops: '營運', review: '自動審核' };
  var REP = { malware: '偷資料、惡意程式', sexual: '色情或露骨', minor: '涉及未成年', hate: '仇恨或歧視', harass: '騷擾、霸凌', spam: '廣告、洗版', privacy: '洩露個人資料', copyright: '抄襲、侵權', other: '其他' };   // 跟 os/market.js 的 REPORTS 一樣
  // App 試跑的沙盒：沒有 allow-same-origin（碰不到後台的登入資料），CSP 不准連網、不准載外部東西
  var CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
  function esc(s) { return H ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function UI() { return window.WarmthOpsUI; }
  function say(e) { if (H.oops) H.oops(e); else H.toast(e.message); }
  function okImg(a) { return /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(String(a || '')) ? a : ''; }
  function kb(n) { n = +n || 0; return n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB'; }
  // 跟後端 marketScanApp 一樣的提醒（只是幫營運看，後端上傳時已經擋過一次）
  function scan(html) {
    var s = String(html || ''), w = [];
    if (/localStorage|sessionStorage|indexedDB/i.test(s)) w.push('會用到儲存空間（在沙盒裡只碰得到自己的資料）');
    if (/\bprompt\s*\(|\bconfirm\s*\(|\balert\s*\(/.test(s)) w.push('有跳出視窗');
    if (/password|密碼|信用卡|card\s*number|身分證/i.test(s)) w.push('畫面提到密碼／信用卡／身分證：確認不是在騙玩家填資料');
    if (/https?:\/\//i.test(s)) w.push('原始碼裡有網址文字（不能載入，但看一下是不是廣告）');
    if (/atob\s*\(|eval\s*\(|new\s+Function/i.test(s)) w.push('有 eval／atob／new Function：可能在藏程式碼，仔細看');
    return w;
  }

  function counts(api) { var f = api || (H && H.api); return f ? f('/admin/market/counts').catch(function () { return null; }) : Promise.resolve(null); }
  function show(box, hooks) {
    H = hooks; S.sure = {}; S.full = {};
    box.innerHTML = '<div class="op-chips" id="mktabs" role="group" aria-label="作品的狀態"></div>' +
      '<p class="ol-hint">應用市場是<b>全年齡</b>的。App 要看：有沒有騙玩家輸入密碼或卡號、有沒有藏程式碼、內容是否露骨或仇恨。主題、狀態欄、桌布等只會帶白名單裡的設定，主要看名稱、說明、圖片。退回或下架一定要寫原因，作者看得到；刪除找不回來。</p>' +
      '<div id="mkstat" class="op-meta"></div><div id="mklist"></div>';
    chips(); load();
  }
  function chips() {
    var el = document.getElementById('mktabs'); if (!el) return;
    var c = S.c || {};
    el.innerHTML = TABS.map(function (t) { var n = t[0] === 'pending' || t[0] === 'reported' ? c[t[0]] : 0; return '<button type="button" data-o="mk-st" data-k="' + t[0] + '" aria-pressed="' + (S.st === t[0]) + '">' + t[1] + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('');
    var st = document.getElementById('mkstat');
    if (st) st.innerHTML = S.c ? '<span>已上架 ' + (c.approved || 0) + ' 件</span><span>今天新上傳 ' + (c.today || 0) + ' 件</span><span>總下載 ' + (c.downloads || 0) + ' 次</span>' : '';
  }
  function load() {
    var el = document.getElementById('mklist'); if (!el) return;
    // Retire manuscripts on a filter switch, review or manual reload.
    var generation = ++revision;
    function active() { return generation === revision && el.isConnected; }
    S.full = {}; S.list = null; S.sure = {};
    el.innerHTML = UI().loading('作品讀取中');
    counts().then(function (c) { if (active() && c) { S.c = c; chips(); } });
    H.api('/admin/market?status=' + encodeURIComponent(S.st) + '&limit=60').then(function (r) {
      if (!active()) return;
      S.list = Array.isArray(r) ? r : (r && r.list) || []; draw();
    }, function (e) { if (active()) el.innerHTML = UI().state(e, 'data-o="mk-re"', '市場的作品讀不到'); });
  }
  function draw() {
    var el = document.getElementById('mklist'); if (!el) return;
    if (!S.list.length) {
      el.innerHTML = S.st === 'pending' ? UI().empty('沒有等你審核的作品', '玩家上傳的 App、主題、狀態欄會先出現在這裡。') :
        S.st === 'reported' ? UI().empty('沒有被檢舉的作品', '有玩家檢舉時會出現在這裡。') : UI().empty('這個分類沒有作品', '');
      return;
    }
    el.innerHTML = S.list.map(item).join('');
  }
  function item(x) {
    var rp = x.open_reports || [], pv = okImg(x.preview), st = ST[x.status] || [x.status, ''], id = String(x.id);
    var h = '<article class="op-item ol-item" id="mk' + esc(id) + '"><header>' + (pv ? '<img class="ol-av" src="' + esc(pv) + '" alt="作品的預覽圖">' : '<span class="ol-av none">' + esc((KIND[x.kind] || '?').slice(0, 1)) + '</span>') +
      '<div class="ol-hd"><b>' + esc(x.title || '（沒有名字）') + '</b><div class="op-meta"><span class="op-tag ' + esc(st[1]) + '">' + esc(st[0]) + '</span><span class="op-tag plan">' + esc(KIND[x.kind] || x.kind) + '</span><span>版本 ' + esc(x.version || '1') + '</span><span>' + esc(H.when(x.created_at)) + '</span></div></div></header>';
    h += '<div class="op-meta"><span>作者：' + esc(x.author_name || '玩家') + '</span><span>帳號：' + esc(x.email || '（找不到）') + '</span><span>' + kb(x.size) + '</span><span>↓' + (x.downloads || 0) + '・♥' + (x.likes || 0) + '</span><span>檢舉 ' + (x.reports || 0) + '</span></div>';
    if (x.status !== 'approved' && x.review_note) h += '<div class="op-reply">' + esc((BY[x.hidden_by] ? BY[x.hidden_by] + '：' : '') + x.review_note) + '</div>';
    if (rp.length) h += '<div class="ol-reports"><b>待處理的檢舉（' + rp.length + '）</b>' + rp.map(function (r) { return '<div><span class="op-tag bug">' + esc(REP[r.kind] || r.kind) + '</span> ' + esc(r.reason || '（沒有補充）') + ' <small>' + esc(H.when(r.at)) + '</small></div>'; }).join('') + '</div>';
    h += '<div class="op-body" style="white-space:pre-wrap">' + esc(x.descr || '（作者沒有寫說明）') + (x.tags && x.tags.length ? '\n' + x.tags.map(function (t) { return esc('#' + t); }).join(' ') : '') + '</div>';
    h += '<div id="mkc' + esc(id) + '">' + (S.full[id] ? content(id) : '<button type="button" class="op-btn" data-o="mk-see" data-id="' + esc(id) + '">' + (x.kind === 'app' ? '看原始碼、試跑' : '看完整內容') + '</button>') + '</div>';
    var acts = [];
    if (x.status !== 'approved' || rp.length) acts.push('<button type="button" class="op-btn ok" data-o="mk-ok" data-id="' + esc(id) + '">' + (rp.length ? '沒問題，駁回檢舉並上架' : '沒問題，上架') + '</button>');
    if (x.status === 'pending') acts.push('<button type="button" class="op-btn no" data-o="mk-no" data-id="' + esc(id) + '">退回</button>');
    if (x.status !== 'hidden' && x.status !== 'pending') acts.push('<button type="button" class="op-btn no" data-o="mk-hide" data-id="' + esc(id) + '">下架</button>');
    acts.push('<button type="button" class="op-btn no" data-o="mk-del" data-id="' + esc(id) + '">' + (S.sure[id] ? '確定刪除（找不回來）' : '刪除') + '</button>');
    h += '<label class="op-lab" for="mkwhy' + esc(id) + '">原因（退回、下架時必填；作者會看到）</label><textarea class="op-ta ol-why" id="mkwhy' + esc(id) + '" maxlength="300" placeholder="例如：畫面要玩家輸入密碼；名稱不雅；抄別人的作品"></textarea>';
    h += '<div class="op-row">' + acts.join('') + '</div></article>';
    return h;
  }
  function content(id) {
    var r = S.full[id], c = r && r.content || {}, h = '';
    var rights = r.rights === 'original' ? '作者聲明原創' : r.rights === 'licensed' ? '作者聲明已取得分享授權' : '未提供授權聲明';
    h += '<p class="op-fine">' + rights + (r.version ? ' · ' + esc(/^v/i.test(r.version)?r.version:'v'+r.version) : '') +
      (r.previous_id ? ' · 前一版 #' + esc(r.previous_id) + (r.previous_version ? ' ' + esc(/^v/i.test(r.previous_version)?r.previous_version:'v'+r.previous_version) : '（已移除）') : '') + '</p>';
    if (r.kind === 'sdk') {
      if (!c.pkg || !c.pkg.sdk || !c.seal || !c.manifest || c.manifest.format!=='warmth.sdk.edition/1' ||
          c.manifest.sha!==c.seal.pin || r.rights!==c.seal.rights) {
        return h+'<p class="ol-reports">發行資料不完整，無法核對這個版本。</p>';
      }
      h += '<p class="op-fine">請檢查程式、署名與申請的能力。留意私人資料、外部資源、混淆程式及索取帳密的表單。</p>' +
        '<pre>'+esc(JSON.stringify(c.pkg,null,2))+'</pre><details><summary>發行資訊</summary><code class="op-fine">'+esc(JSON.stringify(c.seal,null,2))+'</code></details>';
      if (c.withdrawn) return h+'<p class="ol-reports">作者已撤回這一版，不能重新上架。</p>';
      return h+'<label><input type="checkbox" id="mkreview'+esc(id)+'"> 已核對原始碼、權限、署名、全年齡規範與散布權</label>';
    }
    if (r.kind === 'stage') {
      if (!c.script || !c.manifest || c.manifest.format!=='warmth.stage.edition/1' || !Array.isArray(c.script.scenes)) {
        return h+'<p class="ol-reports">缺少完整劇本，請重新載入。</p>';
      }
      h += '<p class="op-fine">公開展演。請核對所有分支、舞台名、簡介與公開演出授權。不得含有聯絡方式、私人對話或引導離站的內容。</p>' +
        '<pre>'+esc(JSON.stringify(c.script,null,2))+'</pre><p class="op-fine">SHA-256 · '+esc(c.manifest.sha)+'</p>';
      if (c.withdrawn) return h+'<p class="ol-reports">作者已撤回，不能重新開放演出。</p>';
      return h+'<label><input type="checkbox" id="mkreview'+esc(id)+'"> 已核對原稿、署名、全年齡規範與公開演出授權</label>';
    }
    if (r.kind === 'table') {
      var doc=c.module, stamp=c.manifest;
      if (!doc || !stamp || stamp.format!=='warmth.table.edition/1') return h+'<p class="ol-reports">原稿不完整，請重新載入。</p>';
      h += '<p class="op-fine">主持人完整劇本，含未公開真相。請核對公開簡介有無劇透、內容分級、個人資料與散布權。</p>' +
        '<p class="op-body">署名　'+esc(doc.author)+'<br>授權　'+esc(doc.license)+'</p>' +
        '<pre>'+esc(JSON.stringify(doc,null,2))+'</pre><p class="op-fine">SHA-256 · '+esc(stamp.sha)+'</p>';
      if (c.withdrawn) return h+'<p class="ol-reports">作者已撤回這一版，不能重新上架。</p>';
      return h+'<label><input type="checkbox" id="mkreview'+esc(id)+'"> 已核對原稿、署名、全年齡規範與散布權</label>';
    }
    if (r.kind === 'app') {
      var w = scan(c.html);
      h += w.length ? '<div class="ol-reports"><b>要留意</b>' + w.map(function (t) { return '<div>' + esc(t) + '</div>'; }).join('') + '</div>' : '<p class="op-fine">沒有看到需要特別留意的寫法。</p>';
      h += '<div class="op-row"><button type="button" class="op-btn" data-o="mk-run" data-id="' + esc(id) + '">在沙盒裡試跑</button></div><div id="mkrun' + esc(id) + '"></div>';
      h += '<label class="op-lab">原始碼（' + kb(String(c.html || '').length) + '）</label><pre>' + esc(c.html || '') + '</pre>';
    } else {
      var o = {}; Object.keys(c).forEach(function (k) { o[k] = k === 'image' && typeof c[k] === 'string' ? '（圖片 ' + kb(c[k].length) + '）' : k === 'wallpaper' && c[k] && c[k].image ? Object.assign({}, c[k], { image: '（圖片 ' + kb(c[k].image.length) + '）' }) : c[k]; });
      var img = okImg(c.image) || okImg(c.wallpaper && c.wallpaper.image);
      if (img) h += '<img class="op-shot" src="' + img + '" alt="作品裡的圖片">';
      h += '<label class="op-lab">設定內容（只會帶白名單裡的欄位）</label><pre>' + esc(JSON.stringify(o, null, 2)) + '</pre>';
    }
    return h;
  }
  function see(b) {
    var id = b.getAttribute('data-id'), generation = revision; b.disabled = true;
    H.api('/admin/market/item?id=' + encodeURIComponent(id)).then(function (r) {
      if (generation !== revision || !b.isConnected) return;
      S.full[id] = r || { kind: '', content: {} };
      var el = document.getElementById('mkc' + id); if (el) el.innerHTML = content(id);
    }, function (e) { if (generation !== revision || !b.isConnected) return; b.disabled = false; say(e); });
  }
  function run(b) {
    var id = b.getAttribute('data-id'), r = S.full[id], el = document.getElementById('mkrun' + id); if (!r || !el) return;
    var html = String((r.content && r.content.html) || '');
    var doc = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + CSP + '"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + html + '</body></html>';
    if (/<html[\s>]/i.test(html)) doc = html.replace(/<head([^>]*)>/i, '<head$1><meta http-equiv="Content-Security-Policy" content="' + CSP + '">');
    if (doc.indexOf('Content-Security-Policy') < 0) doc = '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">' + doc;
    el.innerHTML = '<iframe title="App 試跑" sandbox="allow-scripts" referrerpolicy="no-referrer" style="width:100%;max-width:390px;height:520px;border:0;border-radius:14px;background:#fff;display:block;margin:8px 0"></iframe><p class="op-fine">沙盒：不能連網、碰不到後台、存的東西關掉就沒了。</p>';
    el.querySelector('iframe').srcdoc = doc;
    b.textContent = '重新試跑';
  }
  function review(b, action) {
    var id = Number(b.getAttribute('data-id')), k = String(id), ta = document.getElementById('mkwhy' + k), why = ta ? ta.value.trim() : '';
    var target=(S.list||[]).find(function (x){return String(x.id)===k;});
    if (!target || !b.isConnected) return;
    if (action==='approve' && (target.kind==='table'||target.kind==='stage'||target.kind==='sdk')) {
      var copy=S.full[k], ack=document.getElementById('mkreview'+k);
      if (!copy || copy.kind!==target.kind || copy.content.withdrawn || !ack || !ack.checked) {
        H.toast(target.kind==='sdk'?'請先查看原始碼並核對授權。已撤回的版本無法重新上架。':'請先查看完整劇本，核對授權與分級。已撤回的版本無法重新上架。');
        if (ack) ack.focus();
        return;
      }
    }
    if ((action === 'reject' || action === 'hide') && !why) { H.toast('要寫原因：作者會在「我的上傳」看到'); if (ta) ta.focus(); return; }
    if (action === 'delete' && !S.sure[k]) { S.sure[k] = true; b.textContent = '確定刪除（找不回來）'; b.focus(); return; }
    var generation = revision;
    b.disabled = true;
    H.api('/admin/market/review', { id: id, action: action, reason: why }).then(function () {
      if (generation !== revision || !b.isConnected) return;
      delete S.sure[k]; delete S.full[k];
      H.toast(action === 'approve' ? '上架了' : action === 'reject' ? '退回了，作者看得到原因' : action === 'hide' ? '下架了，作者看得到原因' : '刪掉了');
      load();
    }, function (e) { if (generation !== revision || !b.isConnected) return; b.disabled = false; say(e); if (e.status === 404) load(); });
  }
  function click(a, b) {
    if (a === 'mk-st') { S.st = b.getAttribute('data-k'); S.sure = {}; chips(); load(); var f = document.querySelector('#mktabs [data-k="' + S.st + '"]'); if (f) f.focus(); return true; }
    if (a === 'mk-re') { load(); return true; }
    if (a === 'mk-see') { see(b); return true; }
    if (a === 'mk-run') { run(b); return true; }
    if (a === 'mk-ok') { review(b, 'approve'); return true; }
    if (a === 'mk-no') { review(b, 'reject'); return true; }
    if (a === 'mk-hide') { review(b, 'hide'); return true; }
    if (a === 'mk-del') { review(b, 'delete'); return true; }
    return false;
  }
  window.OpsMarket = { stop: stop, show: show, click: click, counts: counts, open: function (st) { S.st = st; } };   // open：從「舉報」頁點過來時先選好分類
})();
