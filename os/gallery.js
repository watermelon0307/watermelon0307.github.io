/* 心象美術館 INNER GALLERY — 介面
 * 角色模擬狀態的 3D 藝術化展示（不用好感度面板、雷達圖、進度條）。數值來自 WarmthState（state-engine.js）。
 * 這是角色的模擬參數，不是心理診斷，也不代表 AI 有真實的情緒——畫面上一直寫著。
 */
(function () {
  'use strict';
  var W = window.WOS, WS = window.WarmthState;
  var root = document.getElementById('igroot');
  var sheetWrap = document.getElementById('igsheet');
  var toastEl = document.getElementById('igtoast');
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DEFS = WS ? WS.DEFS : [];
  var GROUPS = WS ? WS.GROUPS : [];

  var HALLS = [
    { k: 'midnight', en: 'Midnight Overture', zh: '午夜序曲', open: true, sw: ['#080E1C', '#192D4E', '#42699D', '#95B9E7', '#E2EFFF', '#E8D1A4'], p: '光學玻璃的水晶星芒。21 簇晶體依數值長短、透明度不同；拉開是解構的爆炸視圖，長按只看一種情緒。',
      tools: [['auto', '旋轉', '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>'], ['explode', '解構', '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.2 3.2M15.2 15.2l3.2 3.2M5.6 18.4l3.2-3.2M15.2 8.8l3.2-3.2"/>'], ['light', '光源', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>'], ['xray', '透視', '<path d="M12 3l8 5v8l-8 5-8-5V8z"/><path d="M12 3v18M4 8l16 8M20 8L4 16"/>'], ['fav', '收藏', '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>']] },
    { k: 'sculpture', en: 'Black Sculpture', zh: '黑色雕塑', open: true, sw: ['#101012', '#292B31', '#484951', '#737781', '#D0C9BD', '#E4E5E8'], p: '黑曜石錯位切層。21 層的寬窄跟著數值，穩定度決定對齊，喚醒度決定呼吸，愉悅度決定聚光燈的色溫。',
      tools: [['auto', '旋轉', '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>'], ['explode', '解構', '<path d="M4 6h16M6 10h12M4 14h16M7 18h10"/>'], ['shuffle', '重組', '<path d="M4 7h4l8 10h4M4 17h4l2.5-3M14 10l2-3h4M18 5l2 2-2 2M18 15l2 2-2 2"/>'], ['material', '材質', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'], ['fav', '收藏', '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>']] },
    { k: 'galaxy', en: 'Liquid Galaxy', zh: '液態銀河', open: false, sw: ['#090F1D', '#365F9E', '#84A5DF', '#CBD5E5', '#F4E8DC', '#A99BD3'], p: '液態金屬的流體螺旋與鏡面水池。籌備中。' },
    { k: 'conservatory', en: 'Glass Conservatory', zh: '玻璃花房', open: false, sw: ['#192522', '#779A89', '#A7C7AC', '#B78DA7', '#D9C3A0', '#F4DDBA'], p: '新藝術風格的彩繪玻璃花窗。籌備中。' }
  ];
  var HBY = {}; HALLS.forEach(function (h) { HBY[h.k] = h; });
  var STYLES = [['star', '星芒節點＋小數'], ['plaque', '藝術銘牌'], ['percent', '百分比'], ['decimal', '小數'], ['text', '文字'], ['none', '無數值']];

  var S = { chars: [], cid: null, ch: null, snap: null, prev: null, hall: 'midnight', day: false, cat: 'basic', sel: -1, style: 'star', hideName: false, view: null, mode: 'whole', tools: { auto: true } };
  try { var saved = JSON.parse(localStorage.getItem('warmth.gallery') || '{}') || {}; if (saved.hall && HBY[saved.hall] && HBY[saved.hall].open) S.hall = saved.hall; if (saved.style) S.style = saved.style; S.day = !!saved.day; S.hideName = !!saved.hideName; } catch (e) { /* 略過 */ }
  function persist() { try { localStorage.setItem('warmth.gallery', JSON.stringify({ hall: S.hall, style: S.style, day: S.day, hideName: S.hideName })); } catch (e) { /* 略過 */ } }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  var tT = null;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2400); }
  function api(p, o) { return W.api(p, o); }

  // ---------- 數值的六種顯示方式 ----------
  function starSvg(v, c) {
    var k = 0.35 + v / 100 * 0.65, a = 16 * k, b = 4 * k;
    return '<svg viewBox="-17 -17 34 34" aria-hidden="true"><circle r="' + (6 + v / 100 * 9) + '" fill="' + c + '" opacity=".14"/><path d="M0 ' + (-a) + 'L' + b + ' ' + (-b) + 'L' + a + ' 0L' + b + ' ' + b + 'L0 ' + a + 'L' + (-b) + ' ' + b + 'L' + (-a) + ' 0L' + (-b) + ' ' + (-b) + 'Z" fill="' + c + '"/><circle r="' + (1.4 + k) + '" fill="#fff" opacity=".85"/></svg>';
  }
  function valText(v) {
    if (S.style === 'none') return '';
    if (S.style === 'percent') return v + '%';
    if (S.style === 'text') return WS.band(v);
    if (S.style === 'plaque') return 'No.' + pad(v);
    return (v / 100).toFixed(2);
  }
  function dirOf(i) { var d = S.snap && S.snap.dir ? S.snap.dir[i] : 'flat'; return d === 'up' ? '↑' : d === 'down' ? '↓' : '→'; }

  // ---------- 畫面 ----------
  function paintHead() {
    var H = HBY[S.hall];
    root.setAttribute('data-hall', S.hall); root.setAttribute('data-day', S.day ? '1' : '0');
    document.getElementById('ighen').textContent = H.en.toUpperCase();
    document.getElementById('ighzh').textContent = H.zh;
    document.getElementById('igdayic').innerHTML = S.day ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>' : '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>';
    var cap = document.getElementById('igcap');
    if (S.ch && S.snap) cap.innerHTML = '<div class="n">' + esc(S.hideName ? 'Untitled' : S.ch.name) + '</div><div class="m">' + esc(S.snap.moodEmoji || '') + ' ' + esc(S.snap.mood || '') + (S.snap.doing && S.snap.doing.label ? ' · 正在' + esc(S.snap.doing.label) : '') + '</div><div class="m" style="margin-top:2px;font-family:var(--mono);font-size:10px;letter-spacing:.1em">' + fmt(S.snap.at) + (S.view ? ' · 收藏的快照' : '') + '</div><span class="t">SIMULATED · 模擬參數</span>';
    document.getElementById('igcats').innerHTML = GROUPS.map(function (g) { return '<button class="ig-cat' + (S.cat === g.key ? ' on' : '') + '" data-g="cat" data-v="' + g.key + '">' + esc(g.zh) + '<small>' + g.en + '</small></button>'; }).join('');
    paintVals();
    document.getElementById('igtools').innerHTML = (H.tools || []).map(function (t) {
      var on = t[0] === 'auto' ? S.tools.auto : t[0] === 'explode' ? S.mode === 'explode' : t[0] === 'shuffle' ? S.mode === 'shuffle' : !!S.tools[t[0]];
      return '<button class="ig-tool' + (on ? ' on' : '') + '" data-g="tool" data-v="' + t[0] + '" aria-pressed="' + on + '"><svg viewBox="0 0 24 24">' + t[2] + '</svg>' + t[1] + '</button>';
    }).join('');
  }
  function paintVals() {
    if (!S.snap) return;
    var box = document.getElementById('igvals');
    box.innerHTML = DEFS.map(function (d, i) {
      if (d.g !== S.cat) return '';
      var v = S.snap.values[i], vt = valText(v);
      return '<button class="ig-val' + (S.sel === i ? ' on' : '') + '" role="listitem" style="--c:' + d.c + '" data-g="val" data-v="' + i + '" aria-label="' + esc(d.zh + ' ' + (v / 100).toFixed(2)) + '">' +
        '<span class="ig-star">' + starSvg(v, d.c) + '</span><span class="nm">' + esc(d.zh) + '</span>' +
        (vt ? '<span class="vv' + (S.style === 'plaque' ? ' plq' : '') + '">' + esc(vt) + (S.style !== 'plaque' && S.style !== 'text' ? '<i>' + dirOf(i) + '</i>' : '') + '</span>' : '<span class="en">' + d.en + '</span>') + '</button>';
    }).join('');
  }

  // ---------- 3D ----------
  function mount() {
    var el = document.getElementById('igstage');
    var run = function () {
      if (!window.IG3D || !S.snap) return;
      var ok = window.IG3D.mount(el, S.hall, S.snap, { day: S.day }, {
        pick: function (i) { openVal(i); },
        iso: function (i) { if (i >= 0) toast('只看「' + DEFS[i].zh + '」，再長按一次或點空白處恢復'); },
        mode: function (m) { S.mode = m; paintHead(); labelsOn(m !== 'whole'); },
        labels: function (list) { drawLabels(list); }
      });
      if (!ok) { el.insertAdjacentHTML('beforeend', '<p class="ig-note" style="position:absolute;top:40%;left:0;right:0;text-align:center">這台裝置沒辦法顯示 3D 作品，數值仍然可以在下面查看。</p>'); return; }
      window.IG3D.set('auto', S.tools.auto); window.IG3D.set('day', S.day);
      S.mode = 'whole'; labelsOn(false);
    };
    if (window.IG3D) run(); else window.addEventListener('ig3d-ready', run, { once: true });
  }
  var labs = null, labOn = false;
  function labelsOn(on) { labOn = on; labs = null; var b = document.getElementById('iglabels'); b.innerHTML = ''; b.classList.toggle('on', on); }
  function drawLabels(list) {
    if (!labOn || !S.snap) return;
    var b = document.getElementById('iglabels');
    if (!labs) {
      b.innerHTML = list.map(function (o) { var d = DEFS[o.i]; return '<span class="ig-lab" data-i="' + o.i + '"><b>' + esc(d.zh) + '</b>' + (S.snap.values[o.i] / 100).toFixed(2) + '</span>'; }).join('');
      labs = b.querySelectorAll('.ig-lab');
    }
    list.forEach(function (o, k) { var e = labs[k]; if (!e) return; e.style.left = (o.x * 100) + '%'; e.style.top = (o.y * 100) + '%'; e.style.visibility = o.z > 1 ? 'hidden' : ''; });
  }

  // ---------- 數值抽屜 ----------
  function openVal(i) {
    S.sel = i; paintVals();
    var d = DEFS[i], v = S.snap.values[i], src = (S.snap.sources && S.snap.sources[i]) || [];
    var h = '<div class="ig-k">' + d.en + ' · ' + esc((GROUPS.filter(function (g) { return g.key === d.g; })[0] || {}).zh || '') + '</div>' +
      '<div class="ig-h" style="color:' + d.c + '"><span class="dot" style="background:' + d.c + '"></span><span style="color:var(--ink)">' + esc(d.zh) + '</span></div>' +
      '<div class="ig-big"><b>' + (v / 100).toFixed(2) + '</b><span>' + esc(WS.band(v)) + ' · ' + ({ '↑': '比上一筆高', '↓': '比上一筆低', '→': '和上一筆差不多' })[dirOf(i)] + '<br>更新於 ' + fmt(S.snap.at) + '</span></div>';
    h += '<p class="ig-p">' + (src.length ? esc(d.zh) + esc(WS.band(v)) + '。主要是從 ' + esc(src.slice(0, 3).join('、')) + ' 推算出來的。' : '暫無摘要') + '</p>';
    h += '<div class="ig-box"><h4>24 HOURS · 近 24 小時</h4><svg class="ig-chart" id="igc24" viewBox="0 0 340 120" preserveAspectRatio="none"></svg></div>';
    h += '<div class="ig-box"><h4>7 DAYS · 近 7 天</h4><svg class="ig-chart" id="igc7" viewBox="0 0 340 120" preserveAspectRatio="none"></svg></div>';
    h += '<div class="ig-box"><h4>RELATED · 相關事件</h4><ul id="igev"><li>讀取中…</li></ul></div>';
    h += '<p class="ig-note">' + esc(WS.NOTICE) + ' 曲線用的是存下來的快照；中間沒有資料的時段會標成灰色，線條只是視覺上的連接。</p>';
    openSheet(h, d.zh);
    var now = Date.now();
    WS.history(S.cid, now - 7 * 864e5, now).then(function (hs) {
      chart(document.getElementById('igc24'), hs.filter(function (x) { return x.at >= now - 864e5; }), i, now - 864e5, now, 2 * 3600e3, d.c);
      chart(document.getElementById('igc7'), hs, i, now - 7 * 864e5, now, 12 * 3600e3, d.c);
      var ev = [], last = null;
      hs.forEach(function (x) { if (last && Math.abs((x.v[i] || 0) - (last.v[i] || 0)) >= 4) ev.push({ at: x.at, d: (x.v[i] || 0) - (last.v[i] || 0), why: x.why }); last = x; });
      var ul = document.getElementById('igev'); if (!ul) return;
      ul.innerHTML = ev.slice(-6).reverse().map(function (e) { return '<li><span>' + esc(e.why || '狀態更新') + '・' + (e.d > 0 ? '上升 ' : '下降 ') + Math.abs(e.d) + '</span><span style="font-family:var(--mono);font-size:11px">' + fmt(e.at) + '</span></li>'; }).join('') ||
        src.map(function (s2) { return '<li><span>' + esc(s2) + '</span></li>'; }).join('') || '<li>暫無摘要</li>';
    });
  }
  // 折線圖：缺口（間隔超過 gap）畫成灰帶＋虛線
  function chart(svg, hs, i, from, to, gap, color) {
    if (!svg) return;
    if (hs.length < 2) { svg.innerHTML = '<text x="170" y="64" text-anchor="middle">資料還不夠，多聊一會兒就會有曲線</text>'; return; }
    var X = function (t) { return 4 + (t - from) / (to - from) * 332; }, Y = function (v) { return 108 - v / 100 * 96; };
    var out = '<line x1="4" x2="336" y1="' + Y(50) + '" y2="' + Y(50) + '" stroke="rgba(255,255,255,.08)" stroke-dasharray="2 4"/>';
    var seg = [], solid = [], dashed = [];
    for (var k = 0; k < hs.length; k++) {
      var p = hs[k], q = hs[k - 1];
      if (q && p.at - q.at > gap) { out += '<rect class="gap" x="' + X(q.at) + '" y="8" width="' + Math.max(1, X(p.at) - X(q.at)) + '" height="100"/>'; dashed.push('M' + X(q.at) + ' ' + Y(q.v[i]) + 'L' + X(p.at) + ' ' + Y(p.v[i])); if (seg.length) solid.push(seg); seg = []; }
      seg.push(X(p.at).toFixed(1) + ' ' + Y(p.v[i] || 0).toFixed(1));
    }
    if (seg.length) solid.push(seg);
    out += dashed.map(function (dd) { return '<path d="' + dd + '" stroke="' + color + '" stroke-opacity=".4" stroke-dasharray="3 4" fill="none" stroke-width="1.4"/>'; }).join('');
    out += solid.map(function (s2) { return s2.length > 1 ? '<path d="M' + s2.join('L') + '" stroke="' + color + '" fill="none" stroke-width="1.8" stroke-linejoin="round"/>' : '<circle cx="' + s2[0].split(' ')[0] + '" cy="' + s2[0].split(' ')[1] + '" r="2.4" fill="' + color + '"/>'; }).join('');
    var lp = hs[hs.length - 1];
    out += '<circle cx="' + X(lp.at) + '" cy="' + Y(lp.v[i]) + '" r="3.2" fill="' + color + '"/><text x="4" y="118">' + fmt(from) + '</text><text x="336" y="118" text-anchor="end">現在</text>';
    svg.innerHTML = out;
  }

  // ---------- 展館 ----------
  function openHalls() {
    var h = '<div class="ig-k">EXHIBITIONS · 展館</div><div class="ig-h">選一座展館</div><p class="ig-note" style="margin-top:6px">同一份狀態，在不同展館會長成不同的作品。</p>' + HALLS.map(function (x) {
      return '<button class="ig-hall' + (S.hall === x.k ? ' on' : '') + '" data-g="hall" data-v="' + x.k + '"' + (x.open ? '' : ' disabled aria-disabled="true"') + ' style="background:linear-gradient(150deg,' + x.sw[1] + '55,' + x.sw[0] + 'cc)">' +
        (x.open ? '' : '<span class="soon">COMING SOON · 籌備中</span>') + '<div class="en">' + esc(x.en) + '</div><div class="zh">' + esc(x.zh) + '</div><p>' + esc(x.p) + '</p><div class="sw">' + x.sw.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</div></button>';
    }).join('');
    openSheet(h, '展館');
  }

  // ---------- 時間軸 CHRONICLE ----------
  var chron = { range: 7, key: 21 };
  function openChron() {
    var now = Date.now(), from = now - chron.range * 864e5;
    var h = '<div class="ig-k">CHRONICLE · 時間軸</div><div class="ig-h">' + esc(S.ch.name) + ' 的心象紀錄</div>' +
      '<div class="ig-row" style="margin-top:12px">' + [[1, '24 小時'], [7, '7 天'], [30, '30 天'], [90, '90 天']].map(function (r) { return '<button class="ig-chip' + (chron.range === r[0] ? ' on' : '') + '" data-g="cr" data-v="' + r[0] + '">' + r[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ig-row" style="margin-top:8px">' + DEFS.map(function (d, i) { return i >= 21 || [0, 9, 13, 17].indexOf(i) >= 0 ? '<button class="ig-chip' + (chron.key === i ? ' on' : '') + '" data-g="ck" data-v="' + i + '">' + esc(d.zh) + '</button>' : ''; }).join('') + '<button class="ig-chip" data-g="ckmore">更多…</button></div>' +
      '<div class="ig-box"><h4 id="igchk">' + DEFS[chron.key].en + ' · ' + esc(DEFS[chron.key].zh) + '</h4><svg class="ig-chart" id="igcr" viewBox="0 0 340 120" preserveAspectRatio="none" style="height:150px"></svg><p class="ig-note" id="igcrn" style="margin-top:6px"></p></div>' +
      '<div class="ig-box"><h4>CALENDAR · 心象日曆（這個月）</h4><div class="ig-cal" id="igcal"></div><p class="ig-note" style="margin-top:8px">每天的顏色是那天最突出的狀態；點一天可以用那天的平均值重新展出。</p></div>' +
      '<p class="ig-note">只用真的存下來的快照；沒有資料的時段標成灰色，中間的連線只是視覺。</p>';
    openSheet(h, '時間軸', true);
    WS.history(S.cid, Math.min(from, monthStart()), now).then(function (hs) {
      var inRange = hs.filter(function (x) { return x.at >= from; });
      chart(document.getElementById('igcr'), inRange, chron.key, from, now, chron.range === 1 ? 2 * 3600e3 : 12 * 3600e3, DEFS[chron.key].c);
      var n = document.getElementById('igcrn'); if (n) n.textContent = '這段時間有 ' + inRange.length + ' 筆快照' + (inRange.length ? '，最早 ' + fmt(inRange[0].at) : '') + '。';
      calendar(hs);
    });
  }
  function monthStart() { var d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); }
  var dayAvg = {};
  function calendar(hs) {
    var box = document.getElementById('igcal'); if (!box) return;
    var d0 = new Date(monthStart()), y = d0.getFullYear(), m = d0.getMonth(), days = new Date(y, m + 1, 0).getDate(), lead = d0.getDay();
    var by = {}; dayAvg = {};
    hs.forEach(function (x) { var dd = new Date(x.at); if (dd.getMonth() !== m) return; var k = dd.getDate(); (by[k] = by[k] || []).push(x.v); });
    var h = '日一二三四五六'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('');
    for (var i = 0; i < lead; i++) h += '<i></i>';
    var today = new Date().getDate();
    for (var k = 1; k <= days; k++) {
      var arr = by[k];
      if (arr) {
        var avg = DEFS.map(function (_, j) { return Math.round(arr.reduce(function (a, v) { return a + (v[j] || 0); }, 0) / arr.length); });
        dayAvg[k] = avg;
        var top = 0; for (var j = 1; j < 21; j++) if (avg[j] > avg[top]) top = j;
        h += '<button class="ig-day has' + (k === today ? ' today' : '') + '" data-g="day-pick" data-v="' + k + '" style="background:' + DEFS[top].c + ';opacity:' + (0.55 + Math.min(1, arr.length / 6) * 0.45) + '" aria-label="' + (m + 1) + '月' + k + '日，最突出的是' + DEFS[top].zh + '">' + k + '</button>';
      } else h += '<span class="ig-day' + (k === today ? ' today' : '') + '">' + k + '</span>';
    }
    box.innerHTML = h;
  }

  // ---------- 收藏 COLLECTION 與匯出 CAPTURE ----------
  function collList() { try { return JSON.parse(localStorage.getItem('warmth.gallery.coll') || '[]') || []; } catch (e) { return []; } }
  function collSave(list) { try { localStorage.setItem('warmth.gallery.coll', JSON.stringify(list.slice(0, 30))); return true; } catch (e) { return false; } }
  function favorite() {
    if (!window.IG3D || !S.snap) return;
    var url = window.IG3D.capture(480, 600);
    var list = collList();
    list.unshift({ id: 'c' + Date.now(), cid: S.cid, name: S.ch.name, hall: S.hall, at: S.snap.at, v: S.snap.values, img: url });
    if (!collSave(list)) { list.forEach(function (x, k) { if (k > 8) x.img = null; }); collSave(list); }
    toast('收進收藏了：' + HBY[S.hall].zh);
  }
  function openColl() {
    var list = collList();
    var h = '<div class="ig-k">COLLECTION · 藝術圖錄</div><div class="ig-h">收藏的作品</div><p class="ig-note" style="margin-top:6px">點一件作品，會用當時的快照重新展出；換一座展館看，同一份狀態會長成另一個樣子。</p>';
    h += list.length ? '<div class="ig-coll">' + list.map(function (x) { return '<button class="ig-ci" data-g="coll-open" data-v="' + x.id + '">' + (x.img ? '<img src="' + x.img + '" alt="">' : '') + '<span>' + esc(x.name) + ' · ' + esc(HBY[x.hall] ? HBY[x.hall].zh : '') + '<br>' + fmt(x.at) + '</span><span class="x" data-g="coll-del" data-v="' + x.id + '" role="button" aria-label="刪除">×</span></button>'; }).join('') + '</div>' : '<p class="ig-p" style="color:var(--sub)">還沒有收藏。按工具列的「收藏」把此刻的作品留下來。</p>';
    openSheet(h, '收藏', true);
  }
  function openCapture() {
    var h = '<div class="ig-k">CAPTURE STUDIO · 匯出</div><div class="ig-h">把這件作品帶走</div>' +
      '<div class="ig-row" style="margin-top:14px"><button class="ig-chip on" data-g="cap-fmt" data-v="card">收藏卡 1080×1350</button><button class="ig-chip" data-g="cap-fmt" data-v="wall">手機桌布 1080×2340</button><button class="ig-chip" data-g="cap-fmt" data-v="square">方形 2048²</button></div>' +
      '<div class="ig-row" style="margin-top:10px"><button class="ig-chip' + (capOpt.name ? ' on' : '') + '" data-g="cap-name">顯示角色名</button><button class="ig-chip' + (capOpt.vals ? ' on' : '') + '" data-g="cap-vals">顯示數值</button></div>' +
      '<p class="ig-note">匯出的圖不含聊天內容或私人資料。</p><div class="ig-foot2"><button class="ig-btn" data-g="close">取消</button><button class="ig-btn pri" data-g="cap-go">匯出 PNG</button></div>';
    openSheet(h, '匯出');
  }
  var capOpt = { fmt: 'card', name: true, vals: true };
  function doCapture() {
    if (!window.IG3D) return;
    var size = capOpt.fmt === 'wall' ? [1080, 2340] : capOpt.fmt === 'square' ? [2048, 2048] : [1080, 1350];
    var art = window.IG3D.capture(size[0], Math.round(size[1] * (capOpt.fmt === 'wall' ? 0.6 : capOpt.fmt === 'square' ? 0.7 : 0.66)));
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas'); c.width = size[0]; c.height = size[1];
      var x = c.getContext('2d'), H = HBY[S.hall];
      var g = x.createLinearGradient(0, 0, 0, size[1]); g.addColorStop(0, H.sw[1]); g.addColorStop(.6, H.sw[0]); g.addColorStop(1, '#05070C');
      x.fillStyle = g; x.fillRect(0, 0, size[0], size[1]);
      var top = capOpt.fmt === 'wall' ? size[1] * 0.16 : 0;
      // 作品下緣淡出到底色，不留硬邊
      var ac = document.createElement('canvas'); ac.width = img.width; ac.height = img.height;
      var ax = ac.getContext('2d'); ax.drawImage(img, 0, 0); ax.globalCompositeOperation = 'destination-in';
      var mg = ax.createLinearGradient(0, 0, 0, img.height); mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.06, '#000'); mg.addColorStop(0.8, '#000'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      ax.fillStyle = mg; ax.fillRect(0, 0, img.width, img.height);
      x.drawImage(ac, 0, top);
      var u = size[0] / 1080, y0 = top + img.height + 40 * u;
      x.fillStyle = H.sw[4]; x.font = 500 * 1 + ' ' + Math.round(22 * u) + 'px "JetBrains Mono", monospace'; x.textAlign = 'left';
      x.fillText('INNER GALLERY · ' + H.en.toUpperCase(), 80 * u, y0);
      x.fillStyle = '#F2F4F8'; x.font = '600 ' + Math.round(52 * u) + 'px "Noto Serif TC", "Songti TC", serif';
      x.fillText(capOpt.name ? S.ch.name + ' · ' + H.zh : H.zh, 80 * u, y0 + 72 * u);
      if (capOpt.vals) {
        x.font = '500 ' + Math.round(24 * u) + 'px "JetBrains Mono", monospace';
        var idx = S.snap.values.map(function (v, i) { return i; }).filter(function (i) { return i < 21; }).sort(function (a, b) { return S.snap.values[b] - S.snap.values[a]; }).slice(0, 3);
        idx.forEach(function (i, k) { x.fillStyle = DEFS[i].c; x.fillText(DEFS[i].en + '  ' + (S.snap.values[i] / 100).toFixed(2), 80 * u, y0 + (130 + k * 40) * u); });
      }
      x.fillStyle = 'rgba(255,255,255,.45)'; x.font = '400 ' + Math.round(20 * u) + 'px "Noto Sans TC", sans-serif';
      x.fillText('角色模擬參數，不是心理診斷 · ' + fmt(S.snap.at), 80 * u, size[1] - 60 * u);
      c.toBlob(function (b) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '心象-' + (capOpt.name ? S.ch.name + '-' : '') + H.zh + '.png'; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        closeSheet(); toast('已匯出 ' + size[0] + '×' + size[1]);
      }, 'image/png');
    };
    img.src = art;
  }
  function openSettings() {
    var h = '<div class="ig-k">SETTINGS · 設定</div><div class="ig-h">數值怎麼顯示</div><div class="ig-row" style="margin-top:12px">' + STYLES.map(function (s) { return '<button class="ig-chip' + (S.style === s[0] ? ' on' : '') + '" data-g="style" data-v="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ig-h" style="font-size:16px;margin-top:22px">隱私</div><div class="ig-row" style="margin-top:10px"><button class="ig-chip' + (S.hideName ? ' on' : '') + '" data-g="hidename">畫面上隱藏角色名</button></div>' +
      '<div class="ig-box"><h4>ABOUT · 關於這些數值</h4><p class="ig-note" style="margin:0">' + esc(WS.NOTICE) + ' 數值由角色的心情、精力、需求、關係與記憶推算，每次角色回話後更新一次快照，保留 90 天。這裡不做排名，也不會把任何狀態變成你的責任。</p></div>';
    openSheet(h, '設定');
  }

  // ---------- 抽屜 ----------
  function openSheet(html, label, full) {
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="ig-dim" data-g="close"></div><div class="ig-sheet' + (full ? ' full' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(label || '') + '">' + (full ? '<div style="display:flex;justify-content:flex-end;padding:14px 14px 0"><button class="ig-ic" data-g="close" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' : '<div class="ig-grab"></div>') + '<div class="ig-sbody">' + html + '</div></div>';
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.add('out');
    setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; sheetWrap.classList.remove('out'); }, REDUCE ? 10 : 300);
    if (S.sel >= 0) { S.sel = -1; paintVals(); }
  }

  // ---------- 動作 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-g]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-g'), v = b.getAttribute('data-v');
    switch (a) {
      case 'back': if (!sheetWrap.hidden) closeSheet(); else W.back(); break;
      case 'close': closeSheet(); break;
      case 'halls': openHalls(); break;
      case 'hall': if (!HBY[v].open) { toast('這座展館還在籌備'); break; } S.hall = v; persist(); closeSheet(); S.mode = 'whole'; S.tools = { auto: true }; paintHead(); mount(); break;
      case 'day': S.day = !S.day; persist(); paintHead(); if (window.IG3D) window.IG3D.set('day', S.day); break;
      case 'who': pickChar(); break;
      case 'pick-char': closeSheet(); setChar(S.chars.filter(function (c) { return c.id === b.getAttribute('data-id'); })[0]); break;
      case 'cat': S.cat = v; paintHead(); break;
      case 'val': openVal(+v); break;
      case 'tool':
        if (!window.IG3D) break;
        if (v === 'auto') { S.tools.auto = !S.tools.auto; window.IG3D.set('auto', S.tools.auto); }
        else if (v === 'explode') window.IG3D.set('mode', S.mode === 'explode' ? 'whole' : 'explode');
        else if (v === 'shuffle') { window.IG3D.set('mode', S.mode === 'shuffle' ? 'whole' : 'shuffle'); toast(S.mode === 'shuffle' ? '重組是沙盒：只改排列，不改數值' : '回到原本的樣子'); }
        else if (v === 'light') { S.tools.light = !S.tools.light; window.IG3D.set('light', S.tools.light); toast(S.tools.light ? '拖曳畫面移動光源' : '回到旋轉'); }
        else if (v === 'xray') { S.tools.xray = !S.tools.xray; window.IG3D.set('xray', S.tools.xray); }
        else if (v === 'material') { S.tools.matIdx = ((S.tools.matIdx || 0) + 1) % 3; toast('材質：' + window.IG3D.set('material', S.tools.matIdx)); }
        else if (v === 'fav') favorite();
        paintHead();
        break;
      case 'chron': openChron(); break;
      case 'cr': chron.range = +v; openChron(); break;
      case 'ck': chron.key = +v; openChron(); break;
      case 'ckmore': var hb = '<div class="ig-k">CHOOSE · 選一項</div><div class="ig-row" style="margin-top:12px">' + DEFS.map(function (d, i) { return '<button class="ig-chip' + (chron.key === i ? ' on' : '') + '" data-g="ck" data-v="' + i + '">' + esc(d.zh) + '</button>'; }).join('') + '</div>'; openSheet(hb, '選擇狀態'); break;
      case 'day-pick':
        var avg = dayAvg[+v]; if (!avg) break;
        S.view = { at: new Date(new Date().getFullYear(), new Date().getMonth(), +v, 12).getTime() };
        show(Object.assign({}, S.snap, { values: avg, at: S.view.at, dir: avg.map(function () { return 'flat'; }) }));
        closeSheet(); toast('用那天的平均值展出；點右上角的角色可以回到現在');
        break;
      case 'coll': openColl(); break;
      case 'coll-del': e.stopPropagation(); collSave(collList().filter(function (x) { return x.id !== v; })); openColl(); break;
      case 'coll-open':
        var it = collList().filter(function (x) { return x.id === v; })[0]; if (!it) break;
        closeSheet();
        var go = function () { S.view = { at: it.at }; if (HBY[it.hall]) S.hall = it.hall; show(Object.assign({}, S.snap, { values: it.v, at: it.at, dir: it.v.map(function () { return 'flat'; }) }), true); toast('收藏的快照：' + fmt(it.at)); };
        if (it.cid !== S.cid) setChar(S.chars.filter(function (c) { return c.id === it.cid; })[0]).then(go); else go();
        break;
      case 'capture': openCapture(); break;
      case 'cap-fmt': capOpt.fmt = v; b.parentNode.querySelectorAll('.ig-chip').forEach(function (x) { x.classList.toggle('on', x === b); }); break;
      case 'cap-name': capOpt.name = !capOpt.name; b.classList.toggle('on', capOpt.name); break;
      case 'cap-vals': capOpt.vals = !capOpt.vals; b.classList.toggle('on', capOpt.vals); break;
      case 'cap-go': doCapture(); break;
      case 'settings': openSettings(); break;
      case 'more': openMore(); break;
      case 'mod': closeSheet(); var md = MODS.filter(function (x) { return x.key === v; })[0]; if (md && md.open) setTimeout(function () { md.open(); }, 320); break;
      case 'style': S.style = v; persist(); paintVals(); openSettings(); break;
      case 'hidename': S.hideName = !S.hideName; persist(); paintHead(); openSettings(); break;
      case 'enter': var intro = root.querySelector('.ig-intro'); if (intro) intro.remove(); try { localStorage.setItem('warmth.gallery.intro', '1'); } catch (er) { /* 略過 */ } break;
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  // ---------- 外掛模組（美化工坊、光影實驗室、平行展館、情緒圖鑑……各自在自己的檔案裡註冊） ----------
  var MODS = [];
  function openMore() {
    var h = '<div class="ig-k">MODULES · 更多展廳</div><div class="ig-h">心象美術館</div>' + (MODS.length ? MODS.map(function (m) {
      return '<button class="ig-hall" data-g="mod" data-v="' + esc(m.key) + '"><div class="en">' + esc(m.en || '') + '</div><div class="zh">' + esc(m.zh || '') + '</div><p>' + esc(m.desc || '') + '</p></button>';
    }).join('') : '<p class="ig-note">還沒有其他展廳。</p>');
    openSheet(h, '更多展廳');
  }
  window.IGX = {
    register: function (m) { if (m && m.key && !MODS.some(function (x) { return x.key === m.key; })) MODS.push(m); },
    S: S, DEFS: DEFS, GROUPS: GROUPS, HALLS: HALLS, HBY: HBY, esc: esc, fmt: fmt, toast: toast,
    openSheet: openSheet, closeSheet: closeSheet, show: show, mount: mount, paint: paintHead, setChar: setChar,
    chars: function () { return S.chars; }, snap: function () { return S.snap; }
  };

  function pickChar() {
    var h = '<div class="ig-k">GALLERIES · 誰的展館</div><div class="ig-h">要看誰的心象？</div>' + S.chars.map(function (c) {
      return '<button class="ig-hall' + (c.id === S.cid ? ' on' : '') + '" data-g="pick-char" data-id="' + esc(c.id) + '" style="display:flex;align-items:center;gap:12px;padding:10px 14px"><img src="' + esc(c.avatar || '') + '" alt="" style="width:40px;height:40px;border-radius:20px;object-fit:cover"><span class="zh">' + esc(c.name) + '</span></button>';
    }).join('');
    openSheet(h, '選擇角色');
  }
  function show(snap, remount) {
    var hallChanged = remount;
    S.snap = snap; paintHead();
    if (window.IG3D && !hallChanged && document.querySelector('#igstage canvas')) window.IG3D.update(snap); else mount();
  }
  function setChar(c) {
    if (!c) return Promise.resolve();
    S.cid = c.id; S.ch = c; S.view = null;
    try { sessionStorage.setItem('warmth.gallery.char', c.id); } catch (e) { /* 略過 */ }
    document.getElementById('igav').src = c.avatar || '';
    return WS.capture(c.id, '打開心象美術館').then(function (snap) { S.snap = snap; paintHead(); mount(); });
  }

  // ---------- 啟動 ----------
  paintHead();
  if (!W || !W.live || !WS) { document.getElementById('igcap').innerHTML = '<div class="m">心象美術館要在 WARMTH OS 裡打開，才讀得到角色的狀態。</div>'; return; }
  var seenIntro = false; try { seenIntro = localStorage.getItem('warmth.gallery.intro') === '1'; } catch (e) { /* 略過 */ }
  if (!seenIntro) root.insertAdjacentHTML('beforeend', '<div class="ig-intro" role="dialog" aria-label="心象美術館"><small>INNER GALLERY</small><h1>The shape of an <i>unseen</i> feeling.</h1><h2>心象美術館</h2><p>這裡把角色的模擬狀態，做成可以走進去看的藝術品。<br>這些是角色的模擬參數，不是心理診斷，<br>也不代表 AI 有真實的情緒。</p><button class="ig-btn pri" data-g="enter">走進展館</button></div>');
  api('/api/characters').then(function (r) {
    S.chars = ((r && (r.characters || r)) || []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    var want = null; try { want = sessionStorage.getItem('warmth.gallery.char') || sessionStorage.getItem('warmth.memory.char'); } catch (e) { /* 略過 */ }
    if (location.hash) want = decodeURIComponent(location.hash.slice(1));
    setChar(S.chars.filter(function (c) { return c.id === want; })[0] || S.chars[0]);
  });
  if (W.on) W.on(function (ev) {
    if (!ev || ev.type !== 'message' || !ev.message || ev.message.sender !== S.cid || S.view) return;
    clearTimeout(W.__igT); W.__igT = setTimeout(function () { WS.capture(S.cid, '聊天').then(function (s) { if (!S.view) show(s); }); }, 6000);
  });
})();
