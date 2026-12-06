/* 營運後台：訪客（ops.js 的「訪客」分區）
 * 資料：GET /llm/admin/visits?days=N（supabase/migrations/20261220_warmth_visits.sql 的 warmth_admin_visits）。
 * 一位訪客＝一台裝置（瀏覽器／App 自己產生的隨機代號，見 yw-visit.js），跟帳號無關；日期是北京／台北時間。
 * 版面：期間（7／30／90 天）→ 數字（每格寫單位、算哪段時間、跟前一段比）→ 每天的訪客長條圖 → 用什麼開、從哪裡來、最常看的頁面。
 * 跟前一段比：另外再要一次 days=2N，只拿它前半段每天的訪客數來算「平均每天」；這一次失敗就寫「沒辦法比」，不影響主要的數字。
 * 圖：單一系列、一條 Y 軸（訪客，位）；今天那一根還沒過完，用斜線＋文字標出來（不只靠顏色）；滑過、點一下、鍵盤左右鍵都能看當天數值，下面有表格。
 * 讀取中／失敗／沒資料的說法用 window.WarmthOpsUI（ops.js）。
 */
(function () {
  'use strict';
  var DAYS = [7, 30, 90], state = { days: 30, data: null, prev: null, prevFor: 0, api: null, at: 0 };
  var PF = { web: '瀏覽器直接開網頁', pwa: '加到手機主畫面', android: 'Android App', ios: 'iPhone App' };
  // 頁名 → 中文（跟 warmth-os.js 的 NAMES 一樣；沒列到的就顯示原本的名字）
  var PAGE = { app: '打開餘溫（首頁）', intro: '介紹／登入頁',
    Home: '主畫面', Main: '聊天', Messages: '短信', Moments: '朋友圈', Forum: 'ANGEL TALK', Closet: '衣櫃', Mood: '心情日曆', Me: '我的', Photos: '相簿', Music: '音樂',
    Cycle: '月汐', NeonCity: '新霓市', Notes: '備忘錄', Wallet: '錢包', Clock: '時鐘', Settings: '設定', Favorites: '收藏夾', Read: '一起看書', Diary: '手帳', Keyboard: '鍵盤',
    Components: '組件', Studio: '介面工作室', StudioPro: '工作室 PRO', Letters: '信箱', Arrival: '新霓市', IconStudio: 'Icon 工坊', Anima: '次元小窩', AI: 'AI 服務', Frames: '頭像框工坊',
    Pet: '桌寵小屋', NeonEntry: '新霓市入境', Gashapon: '扭蛋機', OST: 'App 配樂', Camera: '相機', Create: '角色創建', Memory: '記憶館', Group: '群聊', Voice: '語音', Gallery: '心象美術館',
    Abyss: '開場', Device: '這台手機', Shortcuts: '捷徑與收件匣', SingLab: '試唱實驗', Wander: '平行漫遊', Identity: '身分中心', Creator: '創作者收益', Beta: '內測說明',
    World: '世界頻道', Couple: '情侶空間', Connect: '萬物互聯', Library: '角色庫', Feedback: '錯誤回報與建議' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 1 }); }
  function md(d) { var p = String(d).split('-'); return Number(p[1]) + '/' + Number(p[2]); }
  function wk(d) { var t = new Date(String(d) + 'T00:00:00Z'); return '日一二三四五六'.charAt(t.getUTCDay()); }
  function hm(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function UI() { return window.WarmthOpsUI; }

  function render(box, api) {
    state.api = api;
    box.innerHTML = '<div class="vs-bar" role="group" aria-label="要看多久的資料">' +
      DAYS.map(function (d) { return '<button type="button" data-vd="' + d + '" aria-pressed="' + (state.days === d) + '">近 ' + d + ' 天</button>'; }).join('') +
      '<button type="button" class="vs-re" data-vd="re"><i aria-hidden="true">↻</i> 重新整理</button></div><p class="vs-at" id="vsat" aria-live="polite"></p><div id="vsbody"></div>';
    box.onclick = function (e) {
      var b = e.target.closest('[data-vd]'); if (!b) return;
      var v = b.getAttribute('data-vd');
      if (v !== 're') { state.days = Number(v); box.querySelectorAll('[data-vd]').forEach(function (x) { if (x.getAttribute('data-vd') !== 're') x.setAttribute('aria-pressed', String(x === b)); }); }
      load();
    };
    if (state.data && state.data.days === state.days) draw(state.data);
    load();
  }
  function load() {
    var body = document.getElementById('vsbody'), api = state.api, n = state.days; if (!body) return;
    if (!api) { body.innerHTML = UI().empty('登入之後才看得到訪客', ''); return; }
    if (state.data && state.data.days === n) body.classList.add('vs-wait'); else { body.classList.remove('vs-wait'); body.innerHTML = UI().loading('訪客資料讀取中'); }
    var at = document.getElementById('vsat'); if (at) at.textContent = '更新中…';
    api('/admin/visits?days=' + n).then(function (d) {
      if (state.days !== n || !document.getElementById('vsbody')) return;
      state.data = d; state.at = Date.now(); if (state.prevFor !== n) { state.prev = null; state.prevFor = 0; }
      draw(d);
      // 前一段（再往前 N 天）：只為了比較；失敗就不比
      api('/admin/visits?days=' + (n * 2)).then(function (p) {
        if (state.days !== n) return;
        var first = (p.daily || []).slice(0, Math.max(0, (p.daily || []).length - n));
        state.prev = first.length === n ? first : null; state.prevFor = n; if (document.getElementById('vsbody')) draw(d);
      }, function () { state.prev = null; state.prevFor = n; if (state.days === n && document.getElementById('vsbody')) draw(d); });
    }, function (e) {
      if (!document.getElementById('vsbody')) return;
      body.classList.remove('vs-wait'); if (at) at.textContent = '';
      body.innerHTML = UI().state(e, 'data-vd="re"', '訪客資料讀不到');
    });
  }

  function cmp(cur, prev, than) {
    if (prev == null) return '';
    var d = Math.round((cur - prev) * 10) / 10, pct = prev > 0 ? Math.round(Math.abs(d) / prev * 100) : null;
    if (!d) return '<em class="op-cmp same">＝ 跟' + than + '一樣</em>';
    return '<em class="op-cmp ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '▲ 比' + than + '多 ' : '▼ 比' + than + '少 ') + num(Math.abs(d)) + ' 位' + (pct != null ? '（' + (d > 0 ? '+' : '−') + pct + '%）' : '') + '</em>';
  }
  function tile(o) { return '<div class="op-stat' + (o.hot ? ' hot' : '') + '"><small>' + o.label + '</small><b>' + o.value + '<u>' + o.unit + '</u></b><span class="op-per">' + o.period + '</span>' + (o.cmp || '') + (o.note ? '<span class="op-note">' + o.note + '</span>' : '') + '</div>'; }

  function draw(d) {
    var body = document.getElementById('vsbody'); if (!body) return;
    body.classList.remove('vs-wait');
    var at = document.getElementById('vsat'); if (at) at.textContent = '資料更新於 ' + hm(state.at || Date.now()) + '。不會自己更新，要看最新的請按「重新整理」。日期都是台北時間。';
    var daily = d.daily || [], n = d.days || daily.length;
    var sum = function (l) { return l.reduce(function (s, r) { return s + (Number(r.uv) || 0); }, 0); };
    var avg = daily.length ? Math.round(sum(daily) / daily.length * 10) / 10 : 0, prevAvg = state.prev && state.prevFor === n ? Math.round(sum(state.prev) / state.prev.length * 10) / 10 : null;
    var nothing = !Number(d.uv_range) && !sum(daily) && !Number(d.online);
    if (nothing) {
      body.innerHTML = '<section class="op-card" data-state="empty"><h2>近 ' + n + ' 天沒有任何訪客紀錄</h2><p>這不是讀取失敗，是後端回報這段期間一筆都沒有。可能是訪客統計才剛開通（開通那天才開始算），也可能真的沒有人來。</p><p><b>想確認統計有沒有在動：</b>自己用手機或另一個分頁打開餘溫一次，等幾秒回來按「重新整理」，「今天的訪客」應該會變成 1。</p></section>';
      return;
    }
    var prevNote = state.prevFor !== n ? '正在算前 ' + n + ' 天…' : prevAvg == null ? '前 ' + n + ' 天的資料拿不到，沒辦法比' : '';
    body.innerHTML =
      '<div class="op-stats vs-tiles">' + [
        tile({ label: '現在正在用', value: num(d.online), unit: '台裝置', hot: d.online > 0, period: '最近 5 分鐘內打開過餘溫的', note: '按「重新整理」才會更新' }),
        tile({ label: '今天的訪客', value: num(d.uv_today), unit: '位', period: '今天 0 點到現在', cmp: cmp(Number(d.uv_today) || 0, Number(d.uv_yesterday) || 0, '昨天整天'), note: '其中 ' + num(d.new_today) + ' 位是第一次來；今天還沒過完' }),
        tile({ label: '今天打開了幾次', value: num(d.pv_today), unit: '次', period: '今天 0 點到現在', note: '同一位訪客每換一頁、每重開一次都算一次' }),
        tile({ label: '昨天的訪客', value: num(d.uv_yesterday), unit: '位', period: '昨天一整天' }),
        tile({ label: '近 ' + n + ' 天的訪客', value: num(d.uv_range), unit: '位', period: '含今天的 ' + n + ' 天，同一位只算一次' }),
        tile({ label: '平均每天', value: num(avg), unit: '位', period: '近 ' + n + ' 天，每天的訪客數平均', cmp: cmp(avg, prevAvg, '前 ' + n + ' 天'), note: prevNote })
      ].join('') + '</div>' +
      '<section class="op-card vs-card"><h2>每天有幾位訪客</h2><p>近 ' + n + ' 天，一根長條＝一天。滑過去、點一下，或用鍵盤左右鍵看當天的數字。</p>' +
      chart(daily, Math.max(280, Math.round((body.clientWidth || 700) - 34)), d.today) +
      '<details class="vs-tbl"><summary>用表格看每一天的數字</summary><div class="op-calc" tabindex="0" role="region" aria-label="每天的訪客表格"><table><thead><tr><th>日期</th><th>訪客（位）</th><th>打開次數（次）</th></tr></thead><tbody>' +
      daily.slice().reverse().map(function (r) { return '<tr><td>' + md(r.day) + '（' + wk(r.day) + '）' + (r.day === d.today ? ' 今天' : '') + '</td><td>' + num(r.uv) + '</td><td>' + num(r.pv) + '</td></tr>'; }).join('') +
      '</tbody></table></div></details></section>' +
      '<div class="vs-split">' +
      list('用什麼打開的', '近 ' + n + ' 天，各有幾位訪客', '位', d.platforms, function (k) { return PF[k] || k; }, '還沒有紀錄') +
      list('從哪個網站點進來的', '近 ' + n + ' 天，第一次是從別的網站點連結進來的訪客', '位', d.refs, function (k) { return k; }, '沒有從別的網站點進來的紀錄。大部分人是直接打開（書籤、App、自己打網址），那種不會列在這裡。') +
      '</div>' +
      list('最常看的頁面', '近 ' + n + ' 天，每一頁被打開幾次（最多列 15 頁）', '次', d.pages, function (k) { return PAGE[k] || k; }, '還沒有紀錄');
    bindChart(body, d.today);
  }

  // 單一系列的長條圖：一根＝一天的訪客；只有一條 Y 軸（訪客，位）
  function chart(rows, W, today) {
    if (!rows.length) return UI().empty('這段期間沒有資料', '');
    var H = 236, L = 40, R = 8, T = 26, B = 42, iw = W - L - R, ih = H - T - B;
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return Number(r.uv) || 0; })));
    var step = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / step) * step;
    if (top / step > 5) step *= 2; if (top / step < 2) step /= 2;
    step = Math.max(1, Math.round(step)); top = Math.ceil(max / step) * step;
    var bw = iw / rows.length, gap = Math.min(4, Math.max(1, bw * 0.25)), w = Math.max(1, bw - gap);
    var y = function (v) { return T + ih - (v / top) * ih; };
    var grid = '';
    for (var v = 0; v <= top; v += step) grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="vs-grid' + (v === 0 ? ' base' : '') + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 3.5) + '" text-anchor="end" class="vs-ax">' + num(v) + '</text>';
    var every = Math.ceil(rows.length / (W < 420 ? 6 : 8)), bars = '', labs = '';
    rows.forEach(function (r, i) {
      var uv = Number(r.uv) || 0, x = L + i * bw + gap / 2, h = Math.max(uv ? 2 : 0, ih * uv / top), yy = T + ih - h, rad = Math.min(4, w / 2, h), now = r.day === today;
      var path = h ? 'M' + x + ',' + (T + ih) + 'V' + (yy + rad) + 'Q' + x + ',' + yy + ' ' + (x + rad) + ',' + yy + 'H' + (x + w - rad) + 'Q' + (x + w) + ',' + yy + ' ' + (x + w) + ',' + (yy + rad) + 'V' + (T + ih) + 'Z' : '';
      bars += '<g class="vs-b' + (now ? ' now' : '') + '" data-i="' + i + '"><rect x="' + (L + i * bw) + '" y="' + T + '" width="' + bw + '" height="' + ih + '" class="vs-hit"/>' + (path ? '<path d="' + path + '"/>' : '') + '</g>';
      if ((rows.length - 1 - i) % every === 0) labs += '<text x="' + (L + i * bw + bw / 2) + '" y="' + (T + ih + 15) + '" text-anchor="middle" class="vs-ax">' + md(r.day) + '</text>';
    });
    return '<div class="vs-chart" tabindex="0" role="group" aria-label="每天訪客的長條圖，共 ' + rows.length + ' 天。按左右鍵一天一天看。"><svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">' +
      '<defs><pattern id="vshatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#6F9BEB"/><rect width="2.5" height="6" fill="#0E1528"/></pattern></defs>' +
      '<text x="' + 2 + '" y="12" class="vs-axt">訪客（位）</text>' + grid + bars + labs +
      '<text x="' + (L + iw / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="vs-axt">日期（月/日，台北時間）</text></svg>' +
      '<div class="vs-tip" hidden></div><p class="vs-live" aria-live="polite"></p></div>' +
      '<p class="vs-legend"><span><i class="solid"></i>一整天的訪客</span><span><i class="hatch"></i>今天（斜線）：還沒過完，數字還會往上</span></p>';
  }
  function bindChart(body, today) {
    var wrap = body.querySelector('.vs-chart'); if (!wrap) return;
    var tip = wrap.querySelector('.vs-tip'), live = wrap.querySelector('.vs-live'), rows = (state.data && state.data.daily) || [], on = null, cur = -1;
    var gs = wrap.querySelectorAll('.vs-b');
    function show(i, say) {
      var g = gs[i], r = rows[i]; if (!g || !r) return;
      if (on) on.classList.remove('on'); on = g; cur = i; g.classList.add('on');
      tip.textContent = '';
      var a = document.createElement('b'); a.textContent = num(r.uv) + ' 位訪客';
      var b = document.createElement('span'); b.textContent = md(r.day) + '（' + wk(r.day) + '）' + (r.day === today ? '今天，還沒過完' : '') + ' · 打開 ' + num(r.pv) + ' 次';
      tip.append(a, b); tip.hidden = false;
      var wr = wrap.getBoundingClientRect(), gr = g.getBoundingClientRect(), tw = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(wr.width - tw, gr.left - wr.left + gr.width / 2 - tw / 2)) + 'px';
      if (say) live.textContent = md(r.day) + '（' + wk(r.day) + '）' + (r.day === today ? '今天，' : '') + num(r.uv) + ' 位訪客，打開 ' + num(r.pv) + ' 次';
    }
    function hide() { if (on) on.classList.remove('on'); on = null; tip.hidden = true; }
    wrap.addEventListener('pointerover', function (e) { var g = e.target.closest('.vs-b'); if (g) show(Number(g.getAttribute('data-i'))); });
    wrap.addEventListener('click', function (e) { var g = e.target.closest('.vs-b'); if (g) show(Number(g.getAttribute('data-i'))); });
    wrap.addEventListener('pointerleave', function () { if (document.activeElement !== wrap) hide(); });
    wrap.addEventListener('focus', function () { show(cur >= 0 ? cur : rows.length - 1, true); });
    wrap.addEventListener('blur', hide);
    wrap.addEventListener('keydown', function (e) {
      var k = e.key, i = cur < 0 ? rows.length - 1 : cur;
      if (k === 'ArrowLeft') i = Math.max(0, i - 1); else if (k === 'ArrowRight') i = Math.min(rows.length - 1, i + 1); else if (k === 'Home') i = 0; else if (k === 'End') i = rows.length - 1; else return;
      e.preventDefault(); show(i, true);
    });
  }
  function list(title, sub, unit, rows, label, empty) {
    rows = rows || [];
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return Number(r.n) || 0; }).concat([1])));
    return '<section class="op-card vs-list"><h2>' + title + '</h2><p>' + sub + '</p>' + (rows.length ? rows.map(function (r) {
      return '<div class="vs-row"><span title="' + esc(r.k) + '">' + esc(label(r.k)) + '</span><b>' + num(r.n) + '<u>' + unit + '</u></b><i style="width:' + Math.max(1.5, 100 * r.n / max).toFixed(1) + '%"></i></div>';
    }).join('') : '<p class="vs-none">' + esc(empty) + '</p>') + '</section>';
  }

  var rt = 0;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (document.getElementById('vsbody') && state.data && state.data.days === state.days && !document.querySelector('#vsbody .op-state')) draw(state.data); }, 200); });
  window.WarmthOpsVisits = { render: render };
})();
