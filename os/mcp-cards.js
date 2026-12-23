/* 餘溫 · 聊天內嵌工具卡片（window.WMCPCards）
   ------------------------------------------------------------------
   聊天室裡 TA 用了工具之後，結果用一張卡片顯示，而不是一大段文字。
   這個檔只負責「畫卡片」：資料從哪裡來，由呼叫的人決定。

   WMCPCards.render(type, data, opt) → HTML 字串
     type：calendar 行程、weather 天氣、confirm 授權確認、progress 任務進度、music 音樂、route 路線、status 工具調用狀態
     data：卡片內容
     opt.demo = true    在卡片上標「示範資料」（沒有接上真的服務時一定要帶）
     opt.source = '…'   卡片角落寫資料來源（例如「Calendar MCP」）
   WMCPCards.css()    → 卡片的樣式（字串），聊天室可以自己插進 <style>
   WMCPCards.DEMO     → 每一種卡片的示範資料（只給示範頁用，永遠要配 demo: true）

   規則：工具還沒真的回傳結果之前，只能畫 status 卡（呼叫中／失敗），不能畫成「已完成」。 */
(function () {
  'use strict';
  if (window.WMCPCards) return;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var IC = {
    cal: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.2 9.6 4.2 4.2 0 0 0 7 18z"/>',
    rain: '<path d="M7 15h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.2 6.6 4.2 4.2 0 0 0 7 15z"/><path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'
  };
  var NEED = { search: '搜尋公開資訊', read: '讀取帳號資料', cart: '建立購物車', plan: '建立行程', order: '提交訂單', pay: '付款操作', post: '發文與傳訊息', account: '領券與帳號操作', music: '控制 Spotify', local: '安裝瀏覽器', del: '刪除資料' };

  function frame(type, icon, title, body, opt) {
    opt = opt || {};
    return '<div class="wmc-card wmc-' + type + (opt.demo ? ' is-demo' : '') + '">' +
      '<div class="wmc-hd">' + svg(IC[icon] || IC.gear) + '<b>' + esc(title) + '</b>' +
      (opt.demo ? '<span class="wmc-demo">示範資料</span>' : '') + '</div>' +
      body +
      (opt.source ? '<div class="wmc-src">' + esc(opt.source) + (opt.demo ? ' · 未連接' : '') + '</div>' : '') +
      '</div>';
  }

  var R = {
    calendar: function (d, o) {
      var items = (d && d.items) || [];
      var body = items.length ? '<ol class="wmc-tl">' + items.map(function (it) {
        return '<li><time>' + esc(it.time) + '</time><span>' + esc(it.title) + (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</span></li>';
      }).join('') + '</ol>' : '<p class="wmc-empty">這一天沒有行程</p>';
      return frame('calendar', 'cal', (d && d.title) || '今日行程', body, o);
    },
    weather: function (d, o) {
      d = d || {};
      var ic = /雨|rain/i.test(d.sky || '') ? 'rain' : /雲|陰|cloud/i.test(d.sky || '') ? 'cloud' : 'sun';
      var body = '<div class="wmc-wx"><div class="wmc-wxi">' + svg(IC[ic]) + '</div><div><b class="wmc-deg">' + esc(d.temp) + '°</b><span>' + esc(d.sky) + '</span></div>' +
        '<dl><dt>最高／最低</dt><dd>' + esc(d.hi) + '° / ' + esc(d.lo) + '°</dd><dt>降雨機率</dt><dd>' + esc(d.rain) + '%</dd></dl></div>';
      return frame('weather', ic, (d.place || '') + ' 天氣', body, o);
    },
    confirm: function (d, o) {
      d = d || {};
      var body = '<p class="wmc-ask">' + esc(d.who || 'TA') + ' 想用 <b>' + esc(d.tool) + '</b></p>' +
        '<p class="wmc-need">需要權限：' + esc(NEED[d.need] || d.need || '') + '</p>' +
        // 傳給誰／對誰做：收件人、群號、QQ 號。一次傳給好幾個人時寫出人數，一個一個列出來
        (d.to && d.to.length ? '<p class="wmc-to">' + esc(d.toLabel || '傳給誰') + (d.to.length > 1 ? '（' + d.to.length + ' 個）' : '') + '：<b>' + d.to.map(esc).join('</b>、<b>') + '</b></p>' : '') +
        (d.args ? '<pre class="wmc-args">' + esc(typeof d.args === 'string' ? d.args : JSON.stringify(d.args, null, 2)) + '</pre>' : '') +
        '<p class="wmc-warn">' + esc(d.warning || '請核對這次操作的內容和參數。') + '</p>' +
        '<div class="wmc-acts"><button type="button" data-wmc="deny">不要</button><button type="button" class="pri" data-wmc="allow">確認這一次</button></div>';
      return frame('confirm', 'lock', '授權確認', body, o);
    },
    progress: function (d, o) {
      var steps = (d && d.steps) || [];
      var body = '<ol class="wmc-steps">' + steps.map(function (s) {
        return '<li class="st-' + esc(s.state || 'wait') + '"><i></i><span>' + esc(s.title) + '</span><em>' + esc({ wait: '等待', run: '執行中', done: '完成', fail: '失敗', ask: '等你確認', skip: '已取消' }[s.state || 'wait']) + '</em></li>';
      }).join('') + '</ol>';
      return frame('progress', 'gear', (d && d.title) || '任務進度', body, o);
    },
    music: function (d, o) {
      d = d || {};
      var body = '<div class="wmc-mu"><div class="wmc-cover">' + svg(IC.play) + '</div><div><b>' + esc(d.song) + '</b><span>' + esc(d.artist) + '</span>' +
        '<div class="wmc-bar"><i style="width:' + Math.max(0, Math.min(100, +d.pct || 0)) + '%"></i></div></div></div>';
      return frame('music', 'play', '正在播放', body, o);
    },
    route: function (d, o) {
      d = d || {};
      var body = '<div class="wmc-rt"><span>' + esc(d.from) + '</span><i></i><span>' + esc(d.to) + '</span></div>' +
        '<dl class="wmc-rtd"><dt>方式</dt><dd>' + esc(d.mode) + '</dd><dt>預計</dt><dd>' + esc(d.mins) + ' 分鐘</dd><dt>距離</dt><dd>' + esc(d.km) + ' 公里</dd></dl>';
      return frame('route', 'pin', '路線', body, o);
    },
    // 工具調用狀態：呼叫中／完成／失敗——這是唯一可以在結果回來之前出現的卡
    status: function (d, o) {
      d = d || {};
      var st = d.state || 'run';
      var txt = { run: '正在呼叫…', done: '已拿到結果', fail: '失敗', ask: '等你確認', blocked: '沒有權限' }[st] || st;
      var body = '<div class="wmc-stat st-' + esc(st) + '"><i></i><span><b>' + esc(d.tool) + '</b><small>' + esc(d.server || '') + '</small></span><em>' + esc(txt) + '</em></div>' +
        (d.error ? '<p class="wmc-err">' + esc(d.error) + '</p>' : '') + (d.ms ? '<p class="wmc-ms">' + esc(d.ms) + ' ms</p>' : '');
      return frame('status', 'gear', '工具調用', body, o);
    }
  };

  var DEMO = {
    calendar: { title: '今日行程', items: [{ time: '09:00', title: '日語學習' }, { time: '14:00', title: '專案開發' }, { time: '19:30', title: '遊戲時間' }] },
    weather: { place: '新霓市', temp: 18, sky: '多雲', hi: 21, lo: 14, rain: 30 },
    confirm: { who: '宋知遠', tool: 'create_order', need: 'order', args: { restaurant: '示範餐廳', items: 2 } },
    progress: { title: '幫你整理週末行程', steps: [{ title: '讀取日曆', state: 'done' }, { title: '查詢天氣', state: 'done' }, { title: '建立行程草稿', state: 'run' }, { title: '等你確認寫入', state: 'wait' }] },
    music: { song: '示範歌曲', artist: '示範歌手', pct: 42 },
    route: { from: '舊巷市集', to: '海堤濱海區', mode: '捷運＋步行', mins: 26, km: 7.4 },
    status: { tool: 'get_weather', server: 'Weather MCP', state: 'run' }
  };

  function css() {
    return [
      '.wmc-card{--wa:#AEC8F5;--wg:#CDB58A;position:relative;border-radius:20px;padding:14px 16px 12px;color:#E8EDF6;background:linear-gradient(160deg,rgba(255,255,255,.09),rgba(255,255,255,.025));box-shadow:inset 0 0 0 1px rgba(174,200,245,.18),0 10px 30px rgba(0,0,0,.28);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);font:400 13px/1.55 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;max-width:320px}',
      '.wmc-card svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;flex:none}',
      '.wmc-hd{display:flex;align-items:center;gap:8px;color:var(--wa);margin-bottom:10px}.wmc-hd b{flex:1;font:600 14px "Noto Serif TC",serif;color:#E8EDF6;letter-spacing:.06em}',
      '.wmc-demo{font:600 10px/1 "JetBrains Mono",monospace;letter-spacing:.08em;padding:5px 7px;border-radius:999px;color:#0B1220;background:var(--wg)}',
      '.wmc-src{margin-top:10px;font:500 10px "JetBrains Mono",monospace;letter-spacing:.06em;color:#9AAAC3;text-align:right}',
      '.wmc-tl{list-style:none;margin:0;padding:0}.wmc-tl li{display:grid;grid-template-columns:52px 1fr;gap:10px;padding:7px 0;border-top:1px solid rgba(174,200,245,.1)}.wmc-tl li:first-child{border-top:0}',
      '.wmc-tl time{font:500 12px "JetBrains Mono",monospace;color:var(--wa)}.wmc-tl small{display:block;color:#9AAAC3;font-size:11px}',
      '.wmc-empty{margin:0;color:#9AAAC3}',
      '.wmc-wx{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;align-items:center}.wmc-wxi svg{width:40px;height:40px;color:var(--wg)}.wmc-deg{display:block;font:300 30px/1 "Cormorant Garamond",serif}.wmc-wx span{color:#9AAAC3}',
      '.wmc-wx dl,.wmc-rtd{grid-column:1/-1;display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:6px 0 0}.wmc-card dt{color:#9AAAC3}.wmc-card dd{margin:0;text-align:right}',
      '.wmc-ask{margin:0 0 4px}.wmc-need{margin:0;color:var(--wg);font-size:12px}.wmc-to{margin:6px 0 0;font-size:13px;overflow-wrap:anywhere}.wmc-args{margin:8px 0;padding:8px 10px;border-radius:12px;background:rgba(0,0,0,.25);font:11px/1.5 "JetBrains Mono",monospace;white-space:pre-wrap;max-height:120px;overflow:auto}',
      '.wmc-warn{margin:6px 0 10px;font-size:11px;color:#9AAAC3}.wmc-acts{display:flex;gap:8px}.wmc-acts button{flex:1;height:38px;border-radius:12px;border:0;font:inherit;color:#E8EDF6;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(174,200,245,.2);cursor:pointer}.wmc-acts .pri{background:var(--wa);color:#0B1220;font-weight:600}',
      '.wmc-steps{list-style:none;margin:0;padding:0}.wmc-steps li{display:grid;grid-template-columns:14px 1fr auto;gap:10px;align-items:center;padding:6px 0}.wmc-steps i{width:9px;height:9px;border-radius:50%;background:rgba(154,170,195,.4)}',
      '.wmc-steps .st-done i,.wmc-stat.st-done i{background:#7FC9A4}.wmc-steps .st-run i,.wmc-stat.st-run i{background:var(--wa);box-shadow:0 0 0 4px rgba(174,200,245,.18);animation:wmcP 1.2s infinite}.wmc-steps .st-fail i,.wmc-stat.st-fail i,.wmc-stat.st-blocked i{background:#E58C8C}.wmc-steps .st-ask i,.wmc-stat.st-ask i{background:var(--wg)}',
      '.wmc-steps em,.wmc-stat em{font-style:normal;font-size:11px;color:#9AAAC3}@keyframes wmcP{50%{opacity:.4}}',
      '.wmc-mu{display:grid;grid-template-columns:54px 1fr;gap:12px;align-items:center}.wmc-cover{width:54px;height:54px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg,#2A3A5E,#131B2B);color:var(--wa)}.wmc-mu b{display:block}.wmc-mu span{color:#9AAAC3;font-size:12px}',
      '.wmc-bar{height:3px;border-radius:2px;margin-top:8px;background:rgba(255,255,255,.1)}.wmc-bar i{display:block;height:100%;border-radius:2px;background:var(--wa)}',
      '.wmc-rt{display:flex;align-items:center;gap:10px}.wmc-rt span{white-space:nowrap}.wmc-rt i{flex:1;height:1px;background:linear-gradient(90deg,var(--wa),var(--wg))}',
      '.wmc-stat{display:grid;grid-template-columns:14px 1fr auto;gap:10px;align-items:center}.wmc-stat i{width:9px;height:9px;border-radius:50%}.wmc-stat b{display:block;font:500 13px "JetBrains Mono",monospace}.wmc-stat small{color:#9AAAC3;font-size:11px}',
      '.wmc-err{margin:8px 0 0;color:#E58C8C;font-size:12px}.wmc-ms{margin:4px 0 0;color:#9AAAC3;font:11px "JetBrains Mono",monospace}'
    ].join('\n');
  }

  function render(type, data, opt) { var f = R[type]; return f ? f(data, opt || {}) : ''; }
  window.WMCPCards = { render: render, css: css, DEMO: DEMO, TYPES: Object.keys(R) };
})();
