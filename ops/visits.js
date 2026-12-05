/* 營運後台：訪問人數（ops.js 的「訪問人數」分頁）
 * 資料：GET /llm/admin/visits?days=N（supabase/migrations/20261220_warmth_visits.sql 的 warmth_admin_visits）。
 * 一位訪客＝一台裝置（瀏覽器／App 自己產生的隨機代號，見 yw-visit.js），跟帳號無關；日期是北京／台北時間。
 * 版面：期間（7／30／90 天）→ 數字卡 → 每天的訪客長條圖（滑過／點一下看當天訪客與打開次數；下面有表格）→ 平台、來源、熱門頁面。
 */
(function () {
  'use strict';
  var DAYS = [7, 30, 90], state = { days: 30, data: null };
  var PF = { web: '網頁版', pwa: '加到主畫面', android: 'Android App', ios: 'iPhone App' };
  // 頁名 → 中文（跟 warmth-os.js 的 NAMES 一樣；沒列到的就顯示檔名）
  var PAGE = { app: '打開 App（首頁）', intro: '介紹／登入頁',
    Home: '主畫面', Main: '聊天', Messages: '短信', Moments: '朋友圈', Forum: 'ANGEL TALK', Closet: '衣櫃', Mood: '心情日曆', Me: '我的', Photos: '相簿', Music: '音樂',
    Cycle: '月汐', NeonCity: '新霓市', Notes: '備忘錄', Wallet: '錢包', Clock: '時鐘', Settings: '設定', Favorites: '收藏夾', Read: '一起看書', Diary: '手帳', Keyboard: '鍵盤',
    Components: '組件', Studio: '介面工作室', StudioPro: '工作室 PRO', Letters: '信箱', Arrival: '新霓市', IconStudio: 'Icon 工坊', Anima: '次元小窩', AI: 'AI 服務', Frames: '頭像框工坊',
    Pet: '桌寵小屋', NeonEntry: '新霓市入境', Gashapon: '扭蛋機', OST: 'App 配樂', Camera: '相機', Create: '角色創建', Memory: '記憶館', Group: '群聊', Voice: '語音', Gallery: '心象美術館',
    Abyss: '開場', Device: '這台手機', Shortcuts: '捷徑與收件匣', SingLab: '試唱實驗', Wander: '平行漫遊', Identity: '身分中心', Creator: '創作者收益', Beta: '內測說明',
    World: '世界頻道', Couple: '情侶空間', Connect: '萬物互聯', Library: '角色庫', Feedback: '錯誤回報與建議' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function md(d) { var p = String(d).split('-'); return Number(p[1]) + '/' + Number(p[2]); }
  function wk(d) { var t = new Date(String(d) + 'T00:00:00Z'); return '日一二三四五六'.charAt(t.getUTCDay()); }

  function render(box, api) {
    box.innerHTML = '<div class="vs-bar" role="group" aria-label="期間">' +
      DAYS.map(function (d) { return '<button type="button" data-vd="' + d + '" aria-pressed="' + (state.days === d) + '">近 ' + d + ' 天</button>'; }).join('') +
      '<button type="button" class="vs-re" data-vd="re" aria-label="重新整理">↻</button></div><div id="vsbody"><p class="op-empty">讀取中…</p></div>';
    box.onclick = function (e) {
      var b = e.target.closest('[data-vd]'); if (!b) return;
      var v = b.getAttribute('data-vd');
      if (v !== 're') { state.days = Number(v); box.querySelectorAll('[data-vd]').forEach(function (x) { if (x.getAttribute('data-vd') !== 're') x.setAttribute('aria-pressed', String(x === b)); }); }
      load(api);
    };
    if (state.data && state.data.days === state.days) draw(state.data);
    load(api);
  }
  function load(api) {
    var body = document.getElementById('vsbody'); if (!body) return;
    if (!api) { body.innerHTML = '<p class="op-empty">登入之後才看得到</p>'; return; }
    body.classList.add('vs-wait');
    api('/admin/visits?days=' + state.days).then(function (d) { state.data = d; draw(d); }, function (e) {
      body.classList.remove('vs-wait');
      var miss = /warmth_admin_visits|404|PGRST/.test(e.message) || e.status === 404;
      body.innerHTML = '<section class="op-card"><h2>還沒有資料</h2><p>' + (miss
        ? '後端還沒有訪問人數的功能。到 GitHub → Actions → 後端部署（Supabase），<code>functions</code> 填 <code>llm</code>、<code>migrations</code> 選 <b>apply</b> 跑一次，之後有人打開餘溫就會開始算。'
        : esc(e.message)) + '</p></section>';
    });
  }

  function draw(d) {
    var body = document.getElementById('vsbody'); if (!body) return;
    body.classList.remove('vs-wait');
    var daily = d.daily || [], n = d.days || daily.length;
    var tiles = [
      ['目前在線', d.online, '5 分鐘內有打開的裝置'],
      ['今天訪客', d.uv_today, '其中新訪客 ' + num(d.new_today)],
      ['今天打開次數', d.pv_today, '含 App 裡各頁'],
      ['昨天訪客', d.uv_yesterday, ''],
      ['近 7 天訪客', d.uv_7d, '不重複'],
      ['近 30 天訪客', d.uv_30d, '不重複']
    ];
    body.innerHTML =
      '<div class="op-stats vs-tiles">' + tiles.map(function (t, i) {
        return '<div class="op-stat' + (i === 0 && t[1] ? ' hot' : '') + '"><small>' + t[0] + '</small><b>' + num(t[1]) + '</b>' + (t[2] ? '<em>' + esc(t[2]) + '</em>' : '') + '</div>';
      }).join('') + '</div>' +
      '<section class="op-card vs-card"><h2>每天的訪客</h2><p>近 ' + n + ' 天共 ' + num(d.uv_range) + ' 位不重複訪客 · 北京／台北時間 · 一位＝一台裝置</p>' +
      chart(daily, Math.max(280, Math.round((body.clientWidth || 700) - 34))) +
      '<details class="vs-tbl"><summary>看表格</summary><div class="op-calc"><table><thead><tr><th>日期</th><th>訪客</th><th>打開次數</th></tr></thead><tbody>' +
      daily.slice().reverse().map(function (r) { return '<tr><td>' + md(r.day) + '（' + wk(r.day) + '）</td><td>' + num(r.uv) + '</td><td>' + num(r.pv) + '</td></tr>'; }).join('') +
      '</tbody></table></div></details></section>' +
      '<div class="vs-split">' +
      list('平台', '不重複訪客', d.platforms, function (k) { return PF[k] || k; }) +
      list('從哪裡來', '第一次點進來的網站', d.refs, function (k) { return k; }, '大多是直接打開（書籤、App、手打網址）') +
      '</div>' +
      list('熱門頁面', '打開次數', d.pages, function (k) { return PAGE[k] || k; });
    bindChart(body);
  }

  // 單一系列的長條圖：一根＝一天的訪客；沒有圖例（標題就是它）；數值在滑過／點選時顯示，表格裡也有
  function chart(rows, W) {
    if (!rows.length) return '<p class="op-empty">這段期間沒有資料</p>';
    var H = 200, L = 34, R = 8, T = 10, B = 24, iw = W - L - R, ih = H - T - B;
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return r.uv; })));
    var step = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / step) * step;
    if (top / step > 5) step *= 2; if (top / step < 2) step /= 2;
    step = Math.max(1, Math.round(step)); top = Math.ceil(max / step) * step;
    var bw = iw / rows.length, gap = Math.min(4, Math.max(1, bw * 0.25)), w = Math.max(1, bw - gap);
    var y = function (v) { return T + ih - (v / top) * ih; };
    var grid = '';
    for (var v = 0; v <= top; v += step) grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="vs-grid' + (v === 0 ? ' base' : '') + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 3.5) + '" text-anchor="end" class="vs-ax">' + num(v) + '</text>';
    var every = Math.ceil(rows.length / 8), bars = '', labs = '';
    rows.forEach(function (r, i) {
      var x = L + i * bw + gap / 2, h = Math.max(r.uv ? 2 : 0, ih * r.uv / top), yy = T + ih - h, rad = Math.min(4, w / 2, h);
      var path = h ? 'M' + x + ',' + (T + ih) + 'V' + (yy + rad) + 'Q' + x + ',' + yy + ' ' + (x + rad) + ',' + yy + 'H' + (x + w - rad) + 'Q' + (x + w) + ',' + yy + ' ' + (x + w) + ',' + (yy + rad) + 'V' + (T + ih) + 'Z' : '';
      bars += '<g class="vs-b" data-i="' + i + '" tabindex="0" role="img" aria-label="' + md(r.day) + ' 訪客 ' + r.uv + ' 位，打開 ' + r.pv + ' 次">' +
        '<rect x="' + (L + i * bw) + '" y="' + T + '" width="' + bw + '" height="' + ih + '" class="vs-hit"/>' + (path ? '<path d="' + path + '"/>' : '') + '</g>';
      if ((rows.length - 1 - i) % every === 0) labs += '<text x="' + (L + i * bw + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" class="vs-ax">' + md(r.day) + '</text>';
    });
    return '<div class="vs-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-label="每天的訪客長條圖">' + grid + bars + labs + '</svg><div class="vs-tip" hidden></div></div>';
  }
  function bindChart(body) {
    var wrap = body.querySelector('.vs-chart'); if (!wrap) return;
    var tip = wrap.querySelector('.vs-tip'), rows = (state.data && state.data.daily) || [], on = null;
    function show(g) {
      if (on) on.classList.remove('on'); on = g; g.classList.add('on');
      var r = rows[Number(g.getAttribute('data-i'))]; if (!r) return;
      tip.textContent = '';
      var a = document.createElement('b'); a.textContent = num(r.uv) + ' 位訪客';
      var b = document.createElement('span'); b.textContent = md(r.day) + '（' + wk(r.day) + '）· 打開 ' + num(r.pv) + ' 次';
      tip.append(a, b); tip.hidden = false;
      var wr = wrap.getBoundingClientRect(), gr = g.getBoundingClientRect(), tw = tip.offsetWidth;
      var cx = gr.left - wr.left + gr.width / 2;
      tip.style.left = Math.max(0, Math.min(wr.width - tw, cx - tw / 2)) + 'px';
    }
    function hide() { if (on) on.classList.remove('on'); on = null; tip.hidden = true; }
    wrap.addEventListener('pointerover', function (e) { var g = e.target.closest('.vs-b'); if (g) show(g); });
    wrap.addEventListener('pointerleave', hide);
    wrap.addEventListener('focusin', function (e) { var g = e.target.closest('.vs-b'); if (g) show(g); });
    wrap.addEventListener('focusout', hide);
  }
  function list(title, unit, rows, label, empty) {
    rows = rows || [];
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return r.n; }).concat([1])));
    return '<section class="op-card vs-list"><h2>' + title + '</h2><p>' + unit + '</p>' + (rows.length ? rows.map(function (r) {
      var t = label(r.k); return '<div class="vs-row"><span title="' + esc(r.k) + '">' + esc(t) + (t !== r.k && title === '熱門頁面' ? ' <small>' + esc(r.k) + '</small>' : '') + '</span><b>' + num(r.n) + '</b><i style="width:' + Math.max(1.5, 100 * r.n / max).toFixed(1) + '%"></i></div>';
    }).join('') : '<p class="op-empty">' + (empty || '還沒有資料') + '</p>') + '</section>';
  }

  window.WarmthOpsVisits = { render: render };
})();
