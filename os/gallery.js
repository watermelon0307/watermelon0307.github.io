/* 心象美術館 — 介面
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
  var UI = window.IGUI || null;   // 情緒介面（gallery-ui.js）：分類、數值譜、工具列、節點、抽屜、曲線
  var GROUPS = WS ? WS.GROUPS : [];

  var HALLS = [
    { k: 'midnight', en: 'Midnight Overture', zh: '午夜序曲', open: true, sw: ['#080E1C', '#192D4E', '#42699D', '#95B9E7', '#E2EFFF', '#E8D1A4'], p: '光學玻璃的水晶星芒。21 簇晶體依數值長短、透明度不同；拉開是解構的爆炸視圖，長按只看一種情緒。',
      tools: [['auto', '旋轉', '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>'], ['explode', '解構', '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.2 3.2M15.2 15.2l3.2 3.2M5.6 18.4l3.2-3.2M15.2 8.8l3.2-3.2"/>'], ['light', '光源', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>'], ['xray', '透視', '<path d="M12 3l8 5v8l-8 5-8-5V8z"/><path d="M12 3v18M4 8l16 8M20 8L4 16"/>'], ['fav', '收藏', '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>']] },
    { k: 'sculpture', en: 'Black Sculpture', zh: '黑色雕塑', open: true, sw: ['#101012', '#292B31', '#484951', '#737781', '#D0C9BD', '#E4E5E8'], p: '黑曜石錯位切層。21 層的寬窄跟著數值，穩定度決定對齊，喚醒度決定呼吸，愉悅度決定聚光燈的色溫。',
      tools: [['auto', '旋轉', '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>'], ['explode', '解構', '<path d="M4 6h16M6 10h12M4 14h16M7 18h10"/>'], ['shuffle', '重組', '<path d="M4 7h4l8 10h4M4 17h4l2.5-3M14 10l2-3h4M18 5l2 2-2 2M18 15l2 2-2 2"/>'], ['material', '材質', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'], ['fav', '收藏', '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>']] },
    { k: 'galaxy', en: 'Liquid Galaxy', zh: '液態銀河', open: true, sw: ['#090F1D', '#365F9E', '#84A5DF', '#CBD5E5', '#F4E8DC', '#A99BD3'], p: '懸在鏡面水池上的液態金屬螺旋。五道螺旋臂由 21 顆液珠串成，越飽滿數值越高；三條金色軌道是三條全局軸。點流體會凹陷泛起漣漪，點水面起波紋，長按背景放慢時間。',
      tools: [['auto', '旋轉', '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>'], ['fluid', '流體', '<path d="M12 3c3.5 4.2 5.5 7.4 5.5 10.2a5.5 5.5 0 0 1-11 0C6.5 10.4 8.5 7.2 12 3z"/><path d="M9.5 14.5a2.6 2.6 0 0 0 2.6 2.4"/>'], ['gravity', '引力', '<circle cx="12" cy="12" r="2.4"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(-24 12 12)"/><circle cx="19.2" cy="8.6" r="1.1"/>'], ['gloss', '光澤', '<path d="M12 3.5c4.7 0 8.5 3.8 8.5 8.5s-3.8 8.5-8.5 8.5S3.5 16.7 3.5 12 7.3 3.5 12 3.5z"/><path d="M7.6 9.2c.8-1.7 2.4-2.9 4.4-3.2"/><path d="M15.5 16.8c1.6-.9 2.7-2.4 3-4.2"/>'], ['fav', '收藏', '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>']] },
    { k: 'conservatory', en: 'Glass Conservatory', zh: '玻璃花房', open: true, sw: ['#192522', '#779A89', '#A7C7AC', '#B78DA7', '#D9C3A0', '#F4DDBA', '#829DB8', '#DCC6E3'], p: '新藝術風格的拱形彩繪玻璃花窗：主花冠是基礎情緒，左藤蔓社交、右葉片心理、上方尖拱思維、下方花枝生活，外框是三條全局軸。點亮、滑過、長按浮出；拖曳日光，彩色光斑會落在地上。',
      tools: [['window', '花窗', '<path d="M5 21V10a7 7 0 0 1 14 0v11z"/><path d="M12 3v18M5 13h14M8.5 21v-5M15.5 21v-5"/>'], ['sun', '日照', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>'], ['weather', '天氣', '<path d="M7 17.5h9.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.6 9.6 4 4 0 0 0 7 17.5z"/><path d="M9 20.5l-.6 1M13 20.5l-.6 1M17 20.5l-.6 1"/>'], ['stitch', '拼接', '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'], ['fav', '收藏', '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>']] }
  ];
  HALLS.push(HALLS.splice(1, 1)[0]);   // 企劃的展館順序：01 午夜序曲、02 液態銀河、03 玻璃花房、04 黑色雕塑
  var HBY = {}; HALLS.forEach(function (h) { HBY[h.k] = h; });
  // 液態銀河／玻璃花房：工具列下的子選項（形態、光澤、光影、天氣、花紋）。模式類工具彼此互斥。
  var SUBS = {
    fluid: { rows: [{ k: 'form', lb: '外形', items: [['vortex', '單向螺旋'], ['double', '雙重螺旋'], ['crown', '流體花冠'], ['ring', '環狀銀河'], ['fall', '失重瀑布'], ['multi', '多中心流體'], ['mobius', '莫比烏斯環']] }], toggles: [['stretch', '延展'], ['slow', '慢動作']], hint: '流體：拖曳液面牽引出細長的曲線；雙指拉開延展、捏合聚合' },
    gravity: { hint: '' },
    gloss: { rows: [{ k: 'mat', items: [['silver', '液態銀'], ['gold', '液態金'], ['rose', '玫瑰金'], ['platinum', '液態鉑金'], ['iris', '虹彩金屬'], ['black', '黑色液態金屬'], ['stardust', '星塵流體'], ['pearl', '珍珠流體'], ['blue', '藍色鏡面金屬'], ['clear', '透明銀河']] }, { k: 'refl', items: [['soft', '柔光'], ['mirror', '鏡面'], ['vivid', '強反射']] }], hint: '' },
    window: { rows: [{ k: 'face', items: [['front', '正面'], ['back', '背面']] }], hint: '花窗：翻到背面看看另一面——霧面玻璃、焊點和更柔的透光' },
    sun: { rows: [{ k: 'light', items: [['dawn', '晨曦'], ['noon', '正午'], ['dusk', '黃昏'], ['rain', '細雨'], ['moon', '月夜']] }], hint: '日照：拖曳畫面移動陽光，地上的彩色光斑會跟著走' },
    weather: { rows: [{ k: 'weather', items: [['clear', '晴天'], ['rain', '細雨'], ['mist', '水霧'], ['snow', '雪景']] }], hint: '' },
    stitch: { rows: [{ k: 'style', items: [['rose', '薔薇'], ['lily', '百合'], ['iris', '鳶尾'], ['camellia', '山茶'], ['ginkgo', '銀杏'], ['wisteria', '紫藤'], ['hydrangea', '繡球'], ['frost', '冬日霜花'], ['geo', '抽象幾何']] }, { k: 'came', items: [['brass', '古董黃銅'], ['rosegold', '玫瑰金'], ['silver', '純銀'], ['iron', '黑鐵'], ['platinum', '白金']] }], toggles: [['recolor-reset', '還原花色']], hint: '拼接工坊：點一片玻璃換顏色，或換整窗的花紋與鑲邊——只改樣子，不改數值' }
  };
  // 午夜序曲的子選項：旋轉（節奏、慢動作、凍結、情緒回放）、解構（外形）、光源（玻璃類型、質感、聲音）
  var HSUBS = {
    midnight: {
      auto: { rows: [{ k: 'pace', lb: '節奏', items: [['calm', '緩'], ['normal', '常'], ['fast', '快']] }], toggles: [['slow', '慢動作'], ['freeze', '凍結'], ['replay', '情緒回放']] },
      explode: { rows: [{ k: 'form', items: [['radial', '放射'], ['asym', '不對稱'], ['cluster', '聚合'], ['ring', '環繞'], ['float', '懸浮碎片'], ['vertical', '縱向生長']] }] },
      light: { rows: [{ k: 'glass', lb: '玻璃', items: [['auto', '依情緒'], ['clear', '清透'], ['disp', '色散'], ['frost', '霧面'], ['coat', '鍍膜']] }, { k: 'finish', lb: '質感', items: [['clear', '水晶'], ['frost', '冰晶'], ['smoke', '煙霧'], ['iris', '虹彩'], ['champagne', '香檳'], ['sapphire', '藍寶石'], ['amber', '琥珀'], ['black', '黑玻璃']] }], toggles: [['sound', '聲音']] }
    }
  };
  HSUBS.sculpture = { shuffle: { rows: [], toggles: [['freezeComp', '凍結構圖'], ['restoreComp', '還原構圖']], hint: '重組：按住一層拖到別處，放開後換順序，其餘自動歸位' } };
  var HALL_HINT = {
    midnight: ['輕點晶體：發光並顯示展覽牌；長按只看一種情緒', '雙指大幅拉開解構、捏合聚合；「光源」可換玻璃'],
    galaxy: ['點流體起漣漪、打開那一項', '點水面起波紋 · 長按背景放慢時間', '工具列的「流體」可以牽引、拉伸'],
    conservatory: ['點一片玻璃點亮、打開那一項', '在花窗上滑過 · 長按讓那一區浮出', '「日照」可以拖曳陽光、換光影']
  };
  var OVER = {}, HOOK = {};   // 外掛（gallery-settings／chronicle／archive）用來接管某個頁面或動作
  var HP = {}; try { HP = JSON.parse(localStorage.getItem('warmth.gallery.halls') || '{}') || {}; } catch (e) { HP = {}; }
  function hp(k) { return (HP[S.hall] || {})[k]; }
  function hpSet(k, v) { HP[S.hall] = HP[S.hall] || {}; HP[S.hall][k] = v; try { localStorage.setItem('warmth.gallery.halls', JSON.stringify(HP)); } catch (e) { /* 略過 */ } }
  (function () { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'gallery-halls.css'; document.head.appendChild(l); })();
  // 藝術形態解釋（PART 05 跨展館映射）
  var FORM = {
    midnight: ['晶體外展', '藍晶下垂', '銳利切面', '碎晶分散', '規律排列', '晶枝伸展', '結晶共鳴', '晶簇相連', '晶體沉積', '透明包層', '晶柱生長', '切面交疊', '結晶密集', '晶枝分岔', '多重折射', '核心聚光', '虹彩晶簇', '霧面結晶', '星芒擴散', '晶體霧化', '圓潤晶面', '折射色溫', '粒子活動', '結晶對稱'],
    galaxy: ['流體擴張', '液滴沉降', '局部波動', '液滴分離', '平滑流動', '液滴散開', '流體交錯', '流體融合', '流體層次', '外部液膜', '螺旋升高', '曲面扭轉', '流體壓縮', '流體延伸', '向內迴旋', '中央聚合', '新生曲面', '流速下降', '循環加速', '液面柔化', '飽滿液滴', '金屬色溫', '流動頻率', '流體規律'],
    conservatory: ['金色花瓣', '藍紫垂花', '深紅尖葉', '虹彩放射', '對稱花瓣', '小花延伸', '藤蔓交織', '葉片相嵌', '古典紋樣', '包覆花苞', '金色枝葉', '不規則細紋', '密集鑲嵌', '嫩芽生長', '鏡像花紋', '放射花心', '多色花紋', '透光降低', '明亮碎片', '玻璃水霧', '珍珠花瓣', '整體色彩', '光影頻率', '紋樣對稱'],
    sculpture: ['切片展開', '向下傾斜', '尖銳錯位', '局部突出', '切層整齊', '切層外移', '層間共振', '結構嵌合', '表面紋理', '外層包覆', '垂直延伸', '方向偏移', '間距縮短', '幾何延展', '內層折疊', '重心集中', '形態重組', '重心下移', '動態增強', '反光減弱', '平滑曲面', '燈光冷暖', '旋轉速度', '結構平衡']
  };
  function formNote(i) {
    var f = FORM[S.hall] && FORM[S.hall][i]; if (!f) return '';
    var g = DEFS[i] ? (GROUPS.filter(function (x) { return x.key === DEFS[i].g; })[0] || {}).zh : '';
    var more = '';
    if (S.hall === 'galaxy') more = i < 21 ? '它是「' + g + '」那道螺旋臂上的一顆液珠，數值越高越飽滿、越長、越亮。' : '它是一條金色軌道，數值越高越粗、越亮。';
    if (S.hall === 'conservatory') more = '它是花窗' + (i < 5 ? '主花冠的一片花瓣' : i < 9 ? '左側藤蔓上的玻璃' : i < 13 ? '右側的葉片' : i < 17 ? '上方尖拱裡的玻璃' : i < 21 ? '下方花枝上的玻璃' : '外框的一段鑲邊寶石') + '，數值越高越飽和、越透光，花紋也越細密。';
    return '<div class="ig-box ig-form"><h4>藝術形態</h4><p class="ig-note" style="margin:0">在「' + esc(HBY[S.hall].zh) + '」裡表現為<b>' + esc(f) + '</b>。' + esc(more) + '</p></div>';
  }
  function formWord(i) { return (FORM[S.hall] && FORM[S.hall][i]) || ''; }
  function formMore(i) {
    if (S.hall === 'galaxy') return i < 21 ? '它是「' + ((GROUPS.filter(function (x) { return x.key === DEFS[i].g; })[0] || {}).zh || '') + '」那道螺旋臂上的一顆液珠，數值越高越飽滿、越長、越亮。' : '它是一條金色軌道，數值越高越粗、越亮。';
    if (S.hall === 'conservatory') return '它是花窗' + (i < 5 ? '主花冠的一片花瓣' : i < 9 ? '左側藤蔓上的玻璃' : i < 13 ? '右側的葉片' : i < 17 ? '上方尖拱裡的玻璃' : i < 21 ? '下方花枝上的玻璃' : '外框的一段鑲邊寶石') + '，數值越高越飽和、越透光，花紋也越細密。';
    if (S.hall === 'midnight') return i < 21 ? '它是星芒裡的一片光學玻璃，數值越高越長、越透亮。' : '它控制整件作品的' + (i === 21 ? '折射色溫' : i === 22 ? '粒子與晶體的活動' : '結晶的對稱') + '。';
    if (S.hall === 'sculpture') return i < 21 ? '它是雕塑裡的一層切片，數值越高越寬、越深。' : '它控制整座雕塑的' + (i === 21 ? '燈光冷暖' : i === 22 ? '旋轉速度' : '結構平衡') + '。';
    return '';
  }
  var STYLES = [['star', '星芒節點＋小數'], ['plaque', '藝術銘牌'], ['percent', '百分比'], ['decimal', '小數'], ['text', '文字'], ['none', '無數值']];

  var S = { chars: [], cid: null, ch: null, snap: null, prev: null, hall: 'midnight', day: false, cat: 'basic', sel: -1, style: 'star', hideName: false, view: null, mode: 'whole', tools: { auto: true } };
  try { var saved = JSON.parse(localStorage.getItem('warmth.gallery') || '{}') || {}; if (saved.hall && HBY[saved.hall] && HBY[saved.hall].open) S.hall = saved.hall; if (saved.style) S.style = saved.style; S.day = !!saved.day; S.hideName = !!saved.hideName; } catch (e) { /* 略過 */ }
  function persist() { try { localStorage.setItem('warmth.gallery', JSON.stringify({ hall: S.hall, style: S.style, day: S.day, hideName: S.hideName })); } catch (e) { /* 略過 */ } }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  var tT = null;
  // 停留時間跟著字數：長一點的提示要讀得完
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, Math.max(2400, Math.min(5200, String(m).length * 130))); }
  function api(p, o) { return W.api(p, o); }

  // ---------- 數值的六種顯示方式 ----------
  function starSvg(v, c) {
    var k = 0.35 + v / 100 * 0.65, a = 16 * k, b = 4 * k;
    return '<svg viewBox="-17 -17 34 34" aria-hidden="true"><circle r="' + (6 + v / 100 * 9) + '" fill="' + c + '" opacity=".14"/><path d="M0 ' + (-a) + 'L' + b + ' ' + (-b) + 'L' + a + ' 0L' + b + ' ' + b + 'L0 ' + a + 'L' + (-b) + ' ' + b + 'L' + (-a) + ' 0L' + (-b) + ' ' + (-b) + 'Z" fill="' + c + '"/><circle r="' + (1.4 + k) + '" fill="#fff" opacity=".85"/></svg>';
  }
  function valText(v) {
    if (S.style === 'none') return '';
    if (S.style === 'percent') return v + '%';
    if (S.style === 'text') return WS.band(v) + (window.IGX && window.IGX.A11Y && window.IGX.A11Y.textMode ? ' ' + (v / 100).toFixed(2) : '');
    if (S.style === 'plaque') return (v / 100).toFixed(2);
    return (v / 100).toFixed(2);
  }
  function dirOf(i) { var d = S.snap && S.snap.dir ? S.snap.dir[i] : 'flat'; return d === 'up' ? '↑' : d === 'down' ? '↓' : '→'; }

  // ---------- 畫面 ----------
  function paintHead() {
    var H = HBY[S.hall];
    root.setAttribute('data-hall', S.hall); root.setAttribute('data-mode', S.mode || 'whole'); root.setAttribute('data-day', S.day ? '1' : '0');
    document.getElementById('ighen').textContent = '心象美術館';
    document.getElementById('ighno').textContent = '';
    document.getElementById('ighzh').textContent = H.zh;
    document.getElementById('igdayic').innerHTML = S.day ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>' : '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>';
    var cap = document.getElementById('igcap');
    if (S.ch && S.snap) cap.innerHTML = '<div class="n">' + esc(S.hideName ? 'Untitled' : S.ch.name) + '</div><div class="m mood"><i class="mk" aria-hidden="true"></i>' + esc(S.snap.mood || '') + (S.snap.doing && S.snap.doing.label ? ' · 正在' + esc(S.snap.doing.label) : '') + '</div><div class="m tm">' + fmt(S.snap.at) + (S.view ? ' · ' + (S.view.label || '收藏的快照') : '') + '</div><span class="t"><i aria-hidden="true"></i>Simulated<em>模擬參數</em></span>';
    if (UI) UI.cats(); else document.getElementById('igcats').innerHTML = GROUPS.map(function (g) { return '<button class="ig-cat' + (S.cat === g.key ? ' on' : '') + '" data-g="cat" data-v="' + g.key + '">' + esc(g.zh) + '<small>' + g.en + '</small></button>'; }).join('');
    paintVals();
    if (UI) UI.tools(H); else document.getElementById('igtools').innerHTML = (H.tools || []).map(function (t) {
      var on = t[0] === 'auto' ? S.tools.auto : t[0] === 'explode' ? S.mode === 'explode' : t[0] === 'shuffle' ? S.mode === 'shuffle' : !!S.tools[t[0]];
      return '<button class="ig-tool' + (on ? ' on' : '') + '" data-g="tool" data-v="' + t[0] + '" aria-pressed="' + on + '"><svg viewBox="0 0 24 24">' + t[2] + '</svg>' + t[1] + '</button>';
    }).join('');
    paintSub();
    if (UI) UI.subPost();
    if (HOOK.painted) HOOK.painted();
  }
  // 子選項列（只有液態銀河、玻璃花房的模式工具會用到）
  function paintSub() {
    var box = document.getElementById('igsub');
    if (!box) { box = document.createElement('div'); box.id = 'igsub'; box.className = 'ig-sub'; box.setAttribute('role', 'toolbar'); root.insertBefore(box, document.getElementById('igcats')); }
    var SB = HSUBS[S.hall] || SUBS, key = null;
    Object.keys(SB).forEach(function (k) { var on = (k === 'explode' || k === 'shuffle') && HSUBS[S.hall] ? S.mode === k : !!S.tools[k]; if (on && SB[k].rows) key = k; });
    if (!key) { box.classList.remove('on'); box.innerHTML = ''; box.removeAttribute('data-k'); return; }
    var sb = SB[key], h = '', info = (window.IG3D && window.IG3D.info && window.IG3D.info()) || {};
    sb.rows.forEach(function (row, ri) {
      if (ri) h += '<i class="ig-subd" aria-hidden="true"></i>';
      if (row.lb) h += '<span class="ig-subl">' + esc(row.lb) + '</span>';
      // 亮起的項目以展館實際的狀態為準（例如夜晚預設是「月夜」、選「細雨」光影會連帶把天氣改成雨）
      var cur = info[row.k] || hp(row.k) || row.items[0][0];
      h += row.items.map(function (it) { return '<button class="ig-subc' + (cur === it[0] ? ' on' : '') + '" data-g="sub" data-k="' + row.k + '" data-v="' + it[0] + '" aria-pressed="' + (cur === it[0]) + '">' + esc(it[1]) + '</button>'; }).join('');
    });
    (sb.toggles || []).forEach(function (t, k) { if (!k) h += '<i class="ig-subd" aria-hidden="true"></i>'; var on = t[0] === 'stretch' ? S.mode === 'explode' : t[0] === 'sound' ? !!(window.IGAudio && window.IGAudio.get().on) : !!(S.subt && S.subt[t[0]]); h += '<button class="ig-subc tg' + (on ? ' on' : '') + '" data-g="subt" data-v="' + t[0] + '" aria-pressed="' + on + '">' + esc(t[1]) + '</button>'; });
    var fresh = box.getAttribute('data-k') !== key, sl = box.scrollLeft;
    box.innerHTML = h; box.classList.add('on'); box.setAttribute('data-k', key); box.scrollLeft = fresh ? 0 : sl;
    // 剛打開時，亮起的項目若在畫面外就捲進來
    var on = box.querySelector('.ig-subc.on');
    if (fresh && on && on.offsetLeft + on.offsetWidth > box.clientWidth) box.scrollLeft = Math.max(0, on.offsetLeft - 24);
  }
  function paintVals() {
    if (!S.snap) return;
    if (UI) return UI.vals();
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
  let loadingStage = null;
  function mount() {
    var el = document.getElementById('igstage');
    var run = function () {
      if (!window.IG3D || !S.snap) return;
      if (window.IGAudio) window.IGAudio.setHall(S.hall, S.day);
      var ok = window.IG3D.mount(el, S.hall, S.snap, {
        day: S.day, prefs: HP[S.hall] || {},
        history: function (from, to) { return WS.history(S.cid, from, to); }
      }, {
        pick: function (i) { openVal(i); },
        replayEnd: function () { S.subt = S.subt || {}; S.subt.replay = false; paintSub(); },
        replayVals: function (v) {   // 回放時，數值卡只「顯示」回放中的數字（不改原始狀態）；結束就還原
          if (UI) { UI.display(v || null); return; }
          var vv = v || (S.snap && S.snap.values); if (!vv) return;
          [].forEach.call(document.querySelectorAll('#igvals .ig-val'), function (b) { var i = +b.getAttribute('data-v'), e = b.querySelector('.vv'); if (e && e.firstChild && e.firstChild.nodeType === 3) e.firstChild.nodeValue = valText(vv[i]); });
        },
        iso: function (i) { if (i >= 0) toast('只看「' + DEFS[i].zh + '」，再長按一次或點空白處恢復'); },
        mode: function (m) { S.mode = m; paintHead(); labelsOn(m !== 'whole'); },
        labels: function (list) { drawLabels(list); }
      });
      root.classList.toggle('no3d', !ok);
      if (!ok) { el.insertAdjacentHTML('beforeend', '<p class="ig-note" style="position:absolute;top:40%;left:0;right:0;text-align:center;padding:0 24px">這台裝置沒辦法顯示 3D 作品。下面的 24 項數值與「設定」裡的文字總覽仍然可以使用。</p>'); return; }
      window.IG3D.set('auto', S.tools.auto); window.IG3D.set('day', S.day);
      S.mode = 'whole'; labelsOn(false);
      if (HOOK.mounted) HOOK.mounted();
      hintBar(null);
      if (HALL_HINT[S.hall]) { var seen = {}; try { seen = JSON.parse(localStorage.getItem('warmth.gallery.hints') || '{}') || {}; } catch (er) { /* 略過 */ } if (!seen[S.hall]) { seen[S.hall] = 1; try { localStorage.setItem('warmth.gallery.hints', JSON.stringify(seen)); } catch (er) { /* 略過 */ } var hk = S.hall; setTimeout(function () { if (S.hall === hk) hintBar(HALL_HINT[hk]); }, 1100); } }
    };
    if (loadingStage) {
      window.removeEventListener('ig3d-ready', loadingStage);
      loadingStage=null;
    }
    if (window.IG3D) run();
    else {
      loadingStage=()=>{ loadingStage=null;run(); };
      window.addEventListener('ig3d-ready',loadingStage,{once:true});
    }
  }
  // 首次進館的操作提示：放在作品下緣、可以手動關掉，停留夠久讀得完
  var hbT = null;
  function hintBar(lines) {
    var old = root.querySelector('.ig-hintbar'); clearTimeout(hbT);
    if (old) { old.classList.remove('on'); setTimeout(function () { if (old.parentNode) old.remove(); }, 400); }
    if (!lines) return;
    var el = document.createElement('div'); el.className = 'ig-hintbar'; el.setAttribute('role', 'note');
    el.innerHTML = '<ul>' + lines.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul><button class="ig-hbx" data-g="hint-x" aria-label="關閉提示"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button>';
    root.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('on'); });
    hbT = setTimeout(function () { hintBar(null); }, 9000);
  }
  var labs = null, labOn = false, labW = [];
  function labelsOn(on) { if (UI) { labOn = true; UI.labelsMode(S.mode || 'whole'); return; } labOn = on; labs = null; var b = document.getElementById('iglabels'); b.innerHTML = ''; b.classList.toggle('on', on); }
  // 液態銀河、玻璃花房：銘牌放在作品兩側，彼此推開不重疊、不壓到標題區，再用細引線連回那一段液流或那片玻璃
  var LEAD = { galaxy: 1, conservatory: 1, midnight: 1, sculpture: 1 };
  function drawLabels(list) {
    if (UI) return UI.labels(list);
    if (!labOn || !S.snap) return;
    var b = document.getElementById('iglabels'), lead = !!LEAD[S.hall];
    if (!labs) {
      b.innerHTML = (lead ? '<svg class="ig-leads" aria-hidden="true">' + list.map(function () { return '<g><line/><circle r="2.2"/></g>'; }).join('') + '</svg>' : '') +
        list.map(function (o) { var d = DEFS[o.i]; return '<span class="ig-lab' + (lead ? ' lead' : '') + '" data-i="' + o.i + '" style="--c:' + d.c + '"><b>' + esc(d.zh) + '</b>' + (S.snap.values[o.i] / 100).toFixed(2) + '</span>'; }).join('');
      labs = b.querySelectorAll('.ig-lab'); labW = [].map.call(labs, function (e) { return e.offsetWidth || 80; });
    }
    if (!lead) { list.forEach(function (o, k) { var e = labs[k]; if (!e) return; e.style.left = (o.x * 100) + '%'; e.style.top = (o.y * 100) + '%'; e.style.visibility = o.z > 1 ? 'hidden' : ''; }); return; }
    var W2 = b.clientWidth || 390, H2 = b.clientHeight || 470, YMIN = 86, YMAX = H2 - 78, GAP = 23, cx = W2 / 2;
    var gs = b.querySelectorAll('.ig-leads g');
    var pts = [];
    list.forEach(function (o, k) {
      var vis = o.z <= 1 && o.x > -0.2 && o.x < 1.2;
      labs[k].style.visibility = vis ? '' : 'hidden'; if (gs[k]) gs[k].style.visibility = vis ? '' : 'hidden';
      if (vis) pts.push({ k: k, ax: o.x * W2, ay: o.y * H2, side: o.side || (o.x * W2 < cx ? -1 : 1) });
    });
    // 左右兩欄的數量盡量平均（每欄的垂直空間有限），多出來的挪給另一側（挑最靠近中線的）
    var nL = pts.filter(function (p) { return p.side < 0; }).length, nR = pts.length - nL;
    if (Math.abs(nL - nR) > 1) {
      var from = nL > nR ? -1 : 1, mv = Math.floor(Math.abs(nL - nR) / 2);
      pts.filter(function (p) { return p.side === from; }).sort(function (a, c) { return from < 0 ? c.ax - a.ax : a.ax - c.ax; }).slice(0, mv).forEach(function (p) { p.side = -from; });
    }
    [-1, 1].forEach(function (side) {
      var col = pts.filter(function (p) { return p.side === side; }).sort(function (a, c) { return a.ay - c.ay; });
      col.forEach(function (p, j) { p.y = Math.max(YMIN, p.ay - 8); if (j) p.y = Math.max(p.y, col[j - 1].y + GAP); });
      for (var j = col.length - 1; j >= 0; j--) { var lim = j === col.length - 1 ? YMAX : col[j + 1].y - GAP; if (col[j].y > lim) col[j].y = lim; }
      col.forEach(function (p) {
        var w = labW[p.k], half = w / 2;
        // 銘牌貼在作品外側，留一段引線
        var x = side < 0 ? Math.min(p.ax - 34 - half, cx - 40 - half) : Math.max(p.ax + 34 + half, cx + 40 + half);
        x = Math.max(8 + half, Math.min(W2 - 8 - half, x));
        var e = labs[p.k]; e.style.left = x + 'px'; e.style.top = p.y + 'px';
        var g = gs[p.k]; if (!g) return;
        var ex = side < 0 ? x + half : x - half, ln = g.firstChild, dot = g.lastChild;
        ln.setAttribute('x1', ex); ln.setAttribute('y1', p.y); ln.setAttribute('x2', p.ax); ln.setAttribute('y2', p.ay);
        dot.setAttribute('cx', p.ax); dot.setAttribute('cy', p.ay);
      });
    });
  }

  // ---------- 數值抽屜 ----------
  function openVal(i, src) {
    if (UI) return UI.openVal(i, src);
    S.sel = i; paintVals();
    var d = DEFS[i], v = S.snap.values[i], src = (S.snap.sources && S.snap.sources[i]) || [];
    var h = '<div class="ig-k">' + esc((GROUPS.filter(function (g) { return g.key === d.g; })[0] || {}).zh || '') + '</div>' +
      '<div class="ig-h" style="color:' + d.c + '"><span class="dot" style="background:' + d.c + '"></span><span style="color:var(--ink)">' + esc(d.zh) + '</span></div>' +
      '<div class="ig-big"><b>' + (v / 100).toFixed(2) + '</b><span>' + esc(WS.band(v)) + ' · ' + ({ '↑': '比上一筆高', '↓': '比上一筆低', '→': '和上一筆差不多' })[dirOf(i)] + '<br>更新於 ' + fmt(S.snap.at) + '</span></div>';
    h += '<p class="ig-p">' + (src.length ? esc(d.zh) + esc(WS.band(v)) + '。主要是從' + esc(src.slice(0, 3).join('、')) + '推算出來的。' : '暫無摘要') + '</p>';
    h += formNote(i);
    h += '<div class="ig-box"><h4>24 HOURS · 近 24 小時</h4><svg class="ig-chart" id="igc24" viewBox="0 0 340 120" preserveAspectRatio="none"></svg></div>';
    h += '<div class="ig-box"><h4>7 DAYS · 近 7 天</h4><svg class="ig-chart" id="igc7" viewBox="0 0 340 120" preserveAspectRatio="none"></svg></div>';
    h += '<div class="ig-box"><h4>相關事件</h4><ul id="igev"><li>讀取中…</li></ul></div>';
    h += '<p class="ig-note">' + esc(WS.NOTICE) + ' 曲線用的是存下來的快照；中間沒有資料的時段會標成灰色，線條只是視覺上的連接。</p>';
    openSheet(h, d.zh);
    var now = Date.now();
    var version = selection, id = S.cid;
    WS.history(id, now - 7 * 864e5, now).then(function (hs) {
      if (!current(version, id)) return;
      chart(document.getElementById('igc24'), hs.filter(function (x) { return x.at >= now - 864e5; }), i, now - 864e5, now, 2 * 3600e3, d.c);
      chart(document.getElementById('igc7'), hs, i, now - 7 * 864e5, now, 12 * 3600e3, d.c);
      var ev = [], last = null;
      hs.forEach(function (x) { if (last && Math.abs((x.v[i] || 0) - (last.v[i] || 0)) >= 4) ev.push({ at: x.at, d: (x.v[i] || 0) - (last.v[i] || 0), why: x.why }); last = x; });
      var ul = document.getElementById('igev'); if (!ul) return;
      // 提交給狀態引擎的合法模擬事件（聊天、稱讚、休息…）：列出事件本身與它發生時這項數值的變化
      var sub = (WS.events ? WS.events(S.cid, now - 7 * 864e5, now) : []).filter(function (e2) { var def = WS.EVENTS && WS.EVENTS[e2.kind]; return def && def.d && def.d[d.key] != null; });
      sub.forEach(function (e2) { ev.push({ at: e2.at, d: WS.EVENTS[e2.kind].d[d.key], why: '事件：' + e2.text, evt: true }); });
      ev.sort(function (a, b) { return a.at - b.at; });
      ul.innerHTML = ev.slice(-6).reverse().map(function (e) { return '<li><span>' + esc(e.why || '狀態更新') + '・' + (e.evt ? (e.d > 0 ? '推高' : '拉低') : (e.d > 0 ? '上升 ' : '下降 ') + Math.abs(e.d)) + '</span><span style="font-family:var(--mono);font-size:11px">' + fmt(e.at) + '</span></li>'; }).join('') ||
        src.map(function (s2) { return '<li><span>' + esc(s2) + '</span></li>'; }).join('') || '<li>暫無摘要</li>';
    });
  }
  // 折線圖：缺口（間隔超過 gap）畫成灰帶＋虛線
  function chart(svg, hs, i, from, to, gap, color) {
    if (!svg) return;
    if (UI) return UI.chart(svg, hs, i, from, to, gap, color, { h: svg.clientHeight || 150 });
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
    if (OVER.halls) return OVER.halls();
    var h = '<div class="ig-k">展館</div><div class="ig-h">選一座展館</div><p class="ig-note" style="margin-top:6px">同一份狀態，在不同展館會長成不同的作品。</p>' + HALLS.map(function (x) {
      return '<button class="ig-hall' + (S.hall === x.k ? ' on' : '') + '" data-g="hall" data-v="' + x.k + '"' + (x.open ? '' : ' disabled aria-disabled="true"') + ' style="background:linear-gradient(150deg,' + x.sw[1] + '55,' + x.sw[0] + 'cc)">' +
        (x.open ? '' : '<span class="soon">COMING SOON · 籌備中</span>') + '<div class="en">' + esc(x.en) + '</div><div class="zh">' + esc(x.zh) + '</div><p>' + esc(x.p) + '</p><div class="sw">' + x.sw.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</div></button>';
    }).join('');
    openSheet(h, '展館');
  }

  // ---------- 時間軸 CHRONICLE ----------
  var chron = { range: 7, key: 21 };
  function openChron() {
    if (OVER.chron) return OVER.chron();
    var now = Date.now(), from = now - chron.range * 864e5;
    var h = '<div class="ig-k">時間軸</div><div class="ig-h">' + esc(S.hideName?'這位角色':S.ch.name) + ' 的心象紀錄</div>' +
      '<div class="ig-row" data-wk-capsule="ig-cr" data-wk-capsule-on="#igroot[data-hall=midnight] .on" style="margin-top:12px">' + [[1, '24 小時'], [7, '7 天'], [30, '30 天'], [90, '90 天']].map(function (r) { return '<button class="ig-chip' + (chron.range === r[0] ? ' on' : '') + '" data-g="cr" data-v="' + r[0] + '">' + r[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ig-row" data-wk-capsule="ig-ck" data-wk-capsule-on="#igroot[data-hall=midnight] .on" style="margin-top:8px">' + DEFS.map(function (d, i) { return i >= 21 || [0, 9, 13, 17].indexOf(i) >= 0 ? '<button class="ig-chip' + (chron.key === i ? ' on' : '') + '" data-g="ck" data-v="' + i + '">' + esc(d.zh) + '</button>' : ''; }).join('') + '<button class="ig-chip" data-g="ckmore">更多…</button></div>' +
      '<div class="ig-box"><h4 id="igchk">' + DEFS[chron.key].en + ' · ' + esc(DEFS[chron.key].zh) + '</h4><svg class="ig-chart" id="igcr" viewBox="0 0 340 120" preserveAspectRatio="none" style="height:150px"></svg><p class="ig-note" id="igcrn" style="margin-top:6px"></p></div>' +
      '<div class="ig-box"><h4>心象日曆（最近五週）</h4><div class="ig-cal" id="igcal"></div><p class="ig-note" style="margin-top:8px">每天的顏色是那天最突出的狀態；點一天可以用那天的平均值重新展出。</p></div>' +
      '<p class="ig-note">只用真的存下來的快照；沒有資料的時段標成灰色，中間的連線只是視覺。</p>';
    openSheet(h, '時間軸', true);
    var version = selection, id = S.cid;
    WS.history(id, Math.min(from, monthStart()), now).then(function (hs) {
      if (!current(version, id)) return;
      var inRange = hs.filter(function (x) { return x.at >= from; });
      chart(document.getElementById('igcr'), inRange, chron.key, from, now, chron.range === 1 ? 2 * 3600e3 : 12 * 3600e3, DEFS[chron.key].c);
      var n = document.getElementById('igcrn'); if (n) n.textContent = '這段時間有 ' + inRange.length + ' 筆快照' + (inRange.length ? '，最早 ' + fmt(inRange[0].at) : '') + '。';
      calendar(hs);
    });
  }
  // 心象日曆：最近五週（月初打開也不會一片空白），跨月的那天標上月份
  function monthStart() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay() - 28); return d.getTime(); }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  var dayAvg = {};
  function calendar(hs) {
    var box = document.getElementById('igcal'); if (!box) return;
    var start = new Date(monthStart()), by = {}; dayAvg = {};
    hs.forEach(function (x) { var k = dayKey(x.at); (by[k] = by[k] || []).push(x.v); });
    var h = '日一二三四五六'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('');
    var todayK = dayKey(Date.now());
    for (var n = 0; n < 35; n++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + n, 12), k = dayKey(d.getTime()), arr = by[k];
      var lab = d.getDate() === 1 || n === 0 ? '<small>' + (d.getMonth() + 1) + '月</small>' + d.getDate() : d.getDate();
      var fut = k > todayK;
      if (arr) {
        var avg = DEFS.map(function (_, j) { return Math.round(arr.reduce(function (a, v) { return a + (v[j] || 0); }, 0) / arr.length); });
        dayAvg[k] = { v: avg, at: d.getTime() };
        var top = 0; for (var j = 1; j < 21; j++) if (avg[j] > avg[top]) top = j;
        h += '<button class="ig-day has' + (k === todayK ? ' today' : '') + '" data-g="day-pick" data-v="' + k + '" style="background:' + DEFS[top].c + ';opacity:' + (0.55 + Math.min(1, arr.length / 6) * 0.45) + '" aria-label="' + (d.getMonth() + 1) + '月' + d.getDate() + '日，最突出的是' + DEFS[top].zh + '">' + lab + '</button>';
      } else h += '<span class="ig-day' + (k === todayK ? ' today' : '') + (fut ? ' fut' : '') + '">' + lab + '</span>';
    }
    box.innerHTML = h;
  }

  // ---------- 收藏 COLLECTION 與匯出 CAPTURE ----------
  // 收藏存在 IndexedDB（縮圖是 240×300 的 JPEG，約 20–40KB）；舊版存在 localStorage 的會搬過來。
  // 存不進去時誠實告訴使用者，不假裝成功。
  var COLL_MAX = 40, LS_COLL = 'warmth.gallery.coll', idbP = null, collCache = [];
  function collDB() {
    if (idbP) return idbP;
    if (window.IGX && window.IGX.archive) { idbP = window.IGX.archive.db(); return idbP; }
    idbP = new Promise(function (res, rej) {
      try {
        var q = indexedDB.open('warmth-gallery', 1);
        q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains('coll')) q.result.createObjectStore('coll', { keyPath: 'id' }); };
        q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; q.onblocked = function () { rej(new Error('blocked')); };
      } catch (e) { rej(e); }
    });
    idbP.catch(function () { idbP = null; });
    return idbP;
  }
  function idbTx(mode, fn) {
    return collDB().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('coll', mode), st = tx.objectStore('coll'), out = fn(st);
        tx.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; tx.onerror = function () { rej(tx.error); }; tx.onabort = function () { rej(tx.error || new Error('abort')); };
      });
    });
  }
  function lsList() { try { return JSON.parse(localStorage.getItem(LS_COLL) || '[]') || []; } catch (e) { return []; } }
  // Legacy fallback when the archive module has not loaded. Keep old
  // items in their original store until the transactional importer runs.
  var localCopies=new WeakSet();
  function collList() {
    return idbTx('readonly',function(st){return st.getAll();}).catch(function(){return [];}).then(function(rows){
      var used=new Set(rows.map(function(x){return x.id;}));
      var old=lsList();
      if (Array.isArray(old)) old.forEach(function(x){
        if (x && x.id && !used.has(x.id)) {used.add(x.id);localCopies.add(x);rows.push(x);}
      });
      collCache=rows.filter(function(x){return !x.locked;});
      return collCache.sort(function(a,b){return a.id<b.id?1:a.id>b.id?-1:0;});
    });
  }
  function collPut(item) {
    return idbTx('readwrite',function(st){
      var request=st.count();
      request.onsuccess=function(){if(request.result<COLL_MAX) st.add(item);};
      return request;
    }).then(function(total){return total<COLL_MAX;},function(){
      try {
        var rows=JSON.parse(localStorage.getItem(LS_COLL)||'[]');
        if (!Array.isArray(rows) || rows.length>=12 || rows.some(function(x){return !x || x.id===item.id;})) return false;
        rows.unshift(item);
        localStorage.setItem(LS_COLL,JSON.stringify(rows));
        return true;
      } catch (_) { return false; }
    });
  }
  function collDel(id) {
    var selected=collCache.find(function(x){return x.id===id;});
    if (!selected || selected.locked || !window.confirm('刪除這件作品？無法復原。')) return;
    // Remove one matching copy only. A storage error must not redirect
    // deletion to a different work that happens to have the same ID.
    var json=JSON.stringify(selected);
    var removing;
    if (localCopies.has(selected)) {
      removing=Promise.resolve().then(function(){
        var rows=lsList();
        var index=rows.findIndex(function(x){return x.id===id && JSON.stringify(x)===json;});
        if (index<0) throw Error('changed');
        rows.splice(index,1);
        localStorage.setItem(LS_COLL,JSON.stringify(rows));
      });
    } else {
      removing=idbTx('readwrite',function(st){
        var request=st.get(id);
        request.onsuccess=function(){
          if (JSON.stringify(request.result)===json) st.delete(id);
          else request.transaction.abort();
        };
      });
    }
    return removing.then(openColl,function(){toast('尚未刪除作品，請重新開啟圖錄');});
  }
  // 匯出、縮圖共用的底色：和展館畫面的背景一致（白天、夜晚各一組）
  var CAPBG = {
    galaxy: [['#0C1630', '#090F1D', '#05080F'], ['#84A5DF', '#4F76B5', '#233F6E']],
    conservatory: [['#22332D', '#192522', '#0D1412'], ['#A7C7AC', '#6E9282', '#2C4038']]
  };
  function paintBg(x, w, h) {
    var H = HBY[S.hall], st = CAPBG[S.hall] ? CAPBG[S.hall][S.day ? 1 : 0] : [H.sw[1], H.sw[0], '#05070C'];
    var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, st[0]); g.addColorStop(.55, st[1]); g.addColorStop(1, st[2]);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  // 美化工坊會把 IG3D.capture 包起來（回傳 data URL）；要畫布時退回展館自己的 capture
  function artCap(w, h, o) {
    o = Object.assign({ canvas: true }, o || {});
    var a = window.IG3D.capture(w, h, o);
    if (a && a.getContext) return a;
    var c = window.IG3D.ctx && window.IG3D.ctx();
    return c ? c.capture(w, h, o) : null;
  }
  function thumb() {
    var W2 = 320, H2 = 400, art = artCap(W2, H2);
    if (!art || !art.getContext) return null;
    var c = document.createElement('canvas'); c.width = W2; c.height = H2;
    var x = c.getContext('2d'); paintBg(x, W2, H2); x.drawImage(art, 0, 0, W2, H2);
    try { return c.toDataURL('image/jpeg', 0.8); } catch (e) { return null; }
  }
  var favBusy = false;
  function favorite() {
    if (OVER.favorite) return OVER.favorite();
    if (!window.IG3D || !S.snap || favBusy) return;
    favBusy = true;
    var img = null; try { img = thumb(); } catch (e) { img = null; }
    var item = { id: 'c' + Date.now(), cid: S.cid, name: S.ch.name, hall: S.hall, day: S.day, at: S.snap.at, v: S.snap.values, img: img };
    collPut(item).then(function (ok) {
      favBusy = false;
      toast(ok ? '收進收藏了：' + HBY[S.hall].zh : '收藏空間不足，這件沒有存進去；請先到「收藏」刪除幾件');
    }, function () { favBusy = false; toast('收藏空間不足，這件沒有存進去；請先到「收藏」刪除幾件'); });
  }
  function openColl() {
    if (OVER.coll) return OVER.coll();
    collList().then(function (list) {
      var h = '<div class="ig-k">藝術圖錄</div><div class="ig-h">收藏的作品</div><p class="ig-note" style="margin-top:6px">點一件作品，會用當時的快照重新展出；換一座展館看，同一份狀態會長成另一個樣子。最多保留 ' + COLL_MAX + ' 件。</p>';
      h += list.length ? '<div class="ig-coll">' + list.map(function (x) { if(x.locked)return ''; return '<button class="ig-ci" data-g="coll-open" data-v="' + esc(x.id) + '">' + (x.img ? '<img src="' + esc(x.img) + '" alt="">' : '') + '<span>' + esc(S.hideName?'—':x.name) + ' · ' + esc(HBY[x.hall] ? HBY[x.hall].zh : '') + '<br>' + fmt(x.at) + '</span><span class="x" data-g="coll-del" data-v="' + esc(x.id) + '" role="button" aria-label="刪除">×</span></button>'; }).join('') + '</div>' : '<p class="ig-p" style="color:var(--sub)">還沒有收藏。按工具列的「收藏」把此刻的作品留下來。</p>';
      openSheet(h, '收藏', true);
    });
  }
  function openCapture() {
    if (OVER.capture) return OVER.capture();
    var h = '<div class="ig-k">匯出</div><div class="ig-h">把這件作品帶走</div>' +
      '<div class="ig-row" data-wk-capsule="ig-capfmt" data-wk-capsule-on="#igroot[data-hall=midnight] .on" style="margin-top:14px"><button class="ig-chip on" data-g="cap-fmt" data-v="card">收藏卡 1080×1350</button><button class="ig-chip" data-g="cap-fmt" data-v="wall">手機桌布 1080×2340</button><button class="ig-chip" data-g="cap-fmt" data-v="square">方形 2048²</button></div>' +
      '<div class="ig-row" style="margin-top:10px"><button class="ig-chip' + (capOpt.name ? ' on' : '') + '" data-g="cap-name">顯示角色名</button><button class="ig-chip' + (capOpt.vals ? ' on' : '') + '" data-g="cap-vals">顯示數值</button></div>' +
      '<p class="ig-note">匯出的圖不含聊天內容或私人資料。</p><div class="ig-foot2"><button class="ig-btn" data-g="close">取消</button><button class="ig-btn pri" data-g="cap-go">匯出 PNG</button></div>';
    openSheet(h, '匯出');
  }
  var capOpt = { fmt: 'card', name: true, vals: true };
  function doCapture() {
    if (!window.IG3D) return;
    var size = capOpt.fmt === 'wall' ? [1080, 2340] : capOpt.fmt === 'square' ? [2048, 2048] : [1080, 1350];
    var artH = Math.round(size[1] * (capOpt.fmt === 'wall' ? 0.6 : capOpt.fmt === 'square' ? 0.7 : 0.66));
    // 作品一律用像素比 1 畫成剛好 size[0]×artH 的畫布（手機的像素比 2～3 也不會被切）
    var art = artCap(size[0], artH);
    if (!art || !art.getContext) { toast('這台裝置沒辦法匯出 3D 作品'); return; }
    (function () {
      var c = document.createElement('canvas'); c.width = size[0]; c.height = size[1];
      var x = c.getContext('2d'), H = HBY[S.hall];
      if (CAPBG[S.hall]) paintBg(x, size[0], size[1]);
      else { var g = x.createLinearGradient(0, 0, 0, size[1]); g.addColorStop(0, H.sw[1]); g.addColorStop(.6, H.sw[0]); g.addColorStop(1, '#05070C'); x.fillStyle = g; x.fillRect(0, 0, size[0], size[1]); }
      var top = capOpt.fmt === 'wall' ? size[1] * 0.16 : 0;
      // 作品下緣淡出到底色，不留硬邊
      var ac = document.createElement('canvas'); ac.width = size[0]; ac.height = artH;
      var ax = ac.getContext('2d'); ax.drawImage(art, 0, 0, size[0], artH); ax.globalCompositeOperation = 'destination-in';
      var mg = ax.createLinearGradient(0, 0, 0, artH); mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.06, '#000'); mg.addColorStop(0.8, '#000'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      ax.fillStyle = mg; ax.fillRect(0, 0, size[0], artH);
      x.drawImage(ac, 0, top, size[0], artH);
      var u = size[0] / 1080, y0 = top + artH + 40 * u;
      x.fillStyle = H.sw[4]; x.font = 500 * 1 + ' ' + Math.round(22 * u) + 'px "JetBrains Mono", monospace'; x.textAlign = 'left';
      x.fillText('INNER GALLERY · ' + H.en.toUpperCase(), 80 * u, y0);
      x.fillStyle = '#F2F4F8'; x.font = '600 ' + Math.round(52 * u) + 'px "Noto Serif TC", "Songti TC", serif';
      x.fillText(capOpt.name && !S.hideName ? S.ch.name + ' · ' + H.zh : H.zh, 80 * u, y0 + 72 * u);
      if (capOpt.vals) {
        x.font = '500 ' + Math.round(24 * u) + 'px "JetBrains Mono", monospace';
        var idx = S.snap.values.map(function (v, i) { return i; }).filter(function (i) { return i < 21; }).sort(function (a, b) { return S.snap.values[b] - S.snap.values[a]; }).slice(0, 3);
        idx.forEach(function (i, k) { x.fillStyle = DEFS[i].c; x.fillText(DEFS[i].en + '  ' + (S.snap.values[i] / 100).toFixed(2), 80 * u, y0 + (130 + k * 40) * u); });
      }
      x.fillStyle = 'rgba(255,255,255,.45)'; x.font = '400 ' + Math.round(20 * u) + 'px "Noto Sans TC", sans-serif';
      x.fillText('角色模擬參數，不是心理診斷 · ' + fmt(S.snap.at), 80 * u, size[1] - 60 * u);
      c.toBlob(function (b) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '心象-' + (capOpt.name && !S.hideName ? S.ch.name + '-' : '') + H.zh + '.png'; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        closeSheet(); toast('已匯出 ' + size[0] + '×' + size[1]);
      }, 'image/png');
    })();
  }
  function openSettings() {
    if (OVER.settings) return OVER.settings();
    var h = '<div class="ig-k">設定</div><div class="ig-h">數值怎麼顯示</div><div class="ig-row" data-wk-capsule="ig-style" data-wk-capsule-on="#igroot[data-hall=midnight] .on" style="margin-top:12px">' + STYLES.map(function (s) { return '<button class="ig-chip' + (S.style === s[0] ? ' on' : '') + '" data-g="style" data-v="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ig-h" style="font-size:16px;margin-top:22px">隱私</div><div class="ig-row" style="margin-top:10px"><button class="ig-chip' + (S.hideName ? ' on' : '') + '" data-g="hidename">畫面上隱藏角色名</button></div>' +
      '<div class="ig-box"><h4>關於這些數值</h4><p class="ig-note" style="margin:0">' + esc(WS.NOTICE) + ' 數值由角色的心情、精力、需求、關係與記憶推算，每次角色回話後更新一次快照，保留 90 天。這裡不做排名，也不會把任何狀態變成你的責任。</p></div>';
    openSheet(h, '設定');
  }

  // ---------- 抽屜 ----------
  var closeT = null;
  function openSheet(html, label, full, options) {
    if (UI) return UI.openSheet(html, label, full, options);
    sheetWrap.toggleAttribute('data-ig-opaque',!!(full && options && options.opaque));
    clearTimeout(closeT);
    sheetWrap.hidden = false; sheetWrap.className = 'ig-sheetwrap';
    sheetWrap.innerHTML = '<div class="ig-dim" data-g="close"></div><div class="ig-sheet' + (full ? ' full' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(label || '') + '">' + (full ? '<div style="display:flex;justify-content:flex-end;padding:14px 14px 0"><button class="ig-ic" data-g="close" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' : '<div class="ig-grab"></div>') + '<div class="ig-sbody">' + html + '</div></div>';
  }
  function closeSheet(o) {
    if (sheetWrap.hidden) return;
    if (UI) {
      if (UI.closeSheet(o) !== false && HOOK.sheet_closed) HOOK.sheet_closed();
      if (S.sel >= 0) { S.sel = -1; paintVals(); }
      return;
    }
    sheetWrap.classList.add('out'); if (HOOK.sheet_closed) HOOK.sheet_closed();
    clearTimeout(closeT); closeT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; sheetWrap.classList.remove('out'); }, REDUCE ? 10 : 300);
    if (S.sel >= 0) { S.sel = -1; paintVals(); }
  }

  // ---------- 動作 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-g]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-g'), v = b.getAttribute('data-v');
    if (HOOK[a] && HOOK[a](b, v, e) !== false) return;
    switch (a) {
      case 'back': if (!sheetWrap.hidden) closeSheet(); else W.back(); break;
      case 'close': closeSheet(); break;
      case 'halls': openHalls(); break;
      case 'hall': if (!HBY[v].open) { toast('這座展館還在籌備'); break; } S.hall = v; persist(); closeSheet(); S.mode = 'whole'; S.tools = { auto: true }; S.subt = {}; if (HOOK.dock_off) HOOK.dock_off(); paintHead(); mount(); break;
      case 'day': S.day = !S.day; persist(); if (window.IG3D) window.IG3D.set('day', S.day); if (window.IGAudio) window.IGAudio.setHall(S.hall, S.day); paintHead(); break;
      case 'hint-x': hintBar(null); break;
      case 'who': pickChar(); break;
      case 'pick-char': closeSheet(); setChar(S.chars.filter(function (c) { return c.id === b.getAttribute('data-id'); })[0]); break;
      case 'cat': S.cat = v; paintHead(); break;
      case 'val': openVal(+v, b); break;
      case 'tool':
        if (!window.IG3D) break;
        if (v === 'auto') { S.tools.auto = !S.tools.auto; window.IG3D.set('auto', S.tools.auto); }
        else if (v === 'explode') window.IG3D.set('mode', S.mode === 'explode' ? 'whole' : 'explode');
        else if (v === 'shuffle') { window.IG3D.set('mode', S.mode === 'shuffle' ? 'whole' : 'shuffle'); toast(S.mode === 'shuffle' ? '重組是沙盒：只改排列，不改數值' : '回到原本的樣子'); }
        else if (v === 'light') { S.tools.light = !S.tools.light; window.IG3D.set('light', S.tools.light); toast(S.tools.light ? '拖曳畫面移動光源' : '回到旋轉'); }
        else if (v === 'xray') { S.tools.xray = !S.tools.xray; window.IG3D.set('xray', S.tools.xray); }
        else if (v === 'material') { S.tools.matIdx = ((S.tools.matIdx || 0) + 1) % 3; toast('材質：' + window.IG3D.set('material', S.tools.matIdx)); }
        else if (v === 'fav') { favorite(); if (UI) UI.flashTool('fav'); }
        else if (SUBS[v]) {
          // 液態銀河：流體／引力／光澤；玻璃花房：日照／天氣／拼接（彼此互斥，開一個就關掉其他）
          var wasOn = !!S.tools[v];
          Object.keys(SUBS).forEach(function (k) { if (S.tools[k]) { S.tools[k] = false; window.IG3D.set(k, false); } });
          if (v === 'stitch' && wasOn) toast('離開拼接工坊');
          if (!wasOn) { S.tools[v] = true; window.IG3D.set(v, true); if (SUBS[v].hint) toast(SUBS[v].hint); }
        }
        else if (v === 'window') { S.tools.window = !S.tools.window; window.IG3D.set('flip', S.tools.window); toast(S.tools.window ? '翻到花窗背面：看看另一面的透光' : '回到花窗正面'); }
        paintHead();
        break;
      case 'sub':
        var kk = b.getAttribute('data-k'), nm = window.IG3D ? window.IG3D.set(kk, v) : null;
        // 光影分白天、夜晚各記一份；光影連帶改了天氣，也一起記下
        if (kk === 'light') { hpSet(S.day ? 'lightDay' : 'lightNight', v); var inf0 = window.IG3D.info ? window.IG3D.info() : {}; if (inf0.weather) hpSet('weather', inf0.weather); }
        else if (kk !== 'face') hpSet(kk, v);
        paintSub();
        if (typeof nm === 'string') toast(nm);
        break;
      case 'subt':
        S.subt = S.subt || {};
        if (v === 'freezeComp' || v === 'restoreComp') { var fm = window.IG3D ? window.IG3D.set(v, true) : null; if (typeof fm === 'string') toast(fm); break; }
        if (v === 'recolor-reset') { var rn = window.IG3D ? window.IG3D.set(v, true) : null; S.subt[v] = false; if (typeof rn === 'string') toast(rn); paintSub(); break; }
        S.subt[v] = v === 'stretch' ? S.mode !== 'explode' : v === 'sound' ? !(window.IGAudio && window.IGAudio.get().on) : !S.subt[v];
        if (window.IG3D) window.IG3D.set(v, S.subt[v]);
        if (v === 'slow') toast(S.subt[v] ? '慢動作：流體放慢下來' : '恢復原本的流速');
        paintSub();
        break;
      case 'chron': openChron(); break;
      case 'cr': chron.range = +v; openChron(); break;
      case 'ck': chron.key = +v; openChron(); break;
      case 'ckmore': var hb = '<div class="ig-k">選一項</div><div class="ig-row" style="margin-top:12px">' + DEFS.map(function (d, i) { return '<button class="ig-chip' + (chron.key === i ? ' on' : '') + '" data-g="ck" data-v="' + i + '">' + esc(d.zh) + '</button>'; }).join('') + '</div>'; openSheet(hb, '選擇狀態'); break;
      case 'day-pick':
        var dv = dayAvg[+v]; if (!dv) break;
        var avg = dv.v;
        S.view = { at: dv.at };
        show(Object.assign({}, S.snap, { values: avg, at: S.view.at, dir: avg.map(function () { return 'flat'; }) }));
        closeSheet(); toast('用那天的平均值展出；點右上角的角色可以回到現在');
        break;
      case 'coll': openColl(); break;
      case 'coll-del': e.stopPropagation(); collDel(v); break;
      case 'coll-open':
        var it = collCache.filter(function (x) { return x.id === v; })[0]; if (!it) break;
        closeSheet();
        var go = function () { S.view = { at: it.at }; if (HBY[it.hall]) S.hall = it.hall; show(Object.assign({}, S.snap, { values: it.v, at: it.at, dir: it.v.map(function () { return 'flat'; }) }), true); toast('收藏的快照：' + fmt(it.at)); };
        if (it.cid !== S.cid) setChar(S.chars.filter(function (c) { return c.id === it.cid; })[0]).then(function (ready) {
          if (ready && it.cid === S.cid) go();
        }); else go();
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
      case 'hidename': S.hideName = !S.hideName; persist();
        if (S.hideName) {
          try {
            var widget=JSON.parse(localStorage.getItem('warmth.gallery.widget')||'null');
            if (widget && widget.name) {
              widget.name='';
              localStorage.setItem('warmth.gallery.widget',JSON.stringify(widget));
            }
          } catch (_) {}
        }
        paintHead(); openSettings(); break;
      case 'enter': var intro = root.querySelector('.ig-intro'); if (intro) intro.remove(); try { localStorage.setItem('warmth.gallery.intro', '1'); } catch (er) { /* 略過 */ } break;
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
  window.addEventListener('ig3d-say', function (e) { if (e && e.detail) toast(e.detail); });

  // ---------- 外掛模組（美化工坊、光影實驗室、平行展館、情緒圖鑑……各自在自己的檔案裡註冊） ----------
  var MODS = [];
  function openMore() {
    var h = '<div class="ig-k">更多展廳</div><div class="ig-h">心象美術館</div>' + (MODS.length ? MODS.map(function (m) {
      return '<button class="ig-hall" data-g="mod" data-v="' + esc(m.key) + '"><div class="en">' + esc(m.en || '') + '</div><div class="zh">' + esc(m.zh || '') + '</div><p>' + esc(m.desc || '') + '</p></button>';
    }).join('') : '<p class="ig-note">還沒有其他展廳。</p>');
    openSheet(h, '更多展廳');
  }
  window.IGX = {
    register: function (m) { if (m && m.key && !MODS.some(function (x) { return x.key === m.key; })) MODS.push(m); },
    S: S, DEFS: DEFS, GROUPS: GROUPS, HALLS: HALLS, HBY: HBY, esc: esc, fmt: fmt, toast: toast,
    openSheet: openSheet, closeSheet: closeSheet, show: show, mount: mount, paint: paintHead, setChar: setChar,
    over: OVER, hook: HOOK, HP: HP, hpSet: hpSet, persist: persist, valText: valText, pad: pad, chart: chart, artCap: artCap, paintBg: paintBg, CAPBG: CAPBG, REDUCE: REDUCE, paintVals: paintVals, hint: hintBar, dayAvg: function () { return dayAvg; },
    chars: function () { return S.chars; }, snap: function () { return S.snap; }
  };
  if (UI) UI.attach({ root: root, S: S, DEFS: DEFS, GROUPS: GROUPS, HBY: HBY, HALLS: HALLS, WS: WS, esc: esc, fmt: fmt, toast: toast, hook: HOOK, formWord: formWord, formMore: formMore, closeSheet: closeSheet, disp: null });

  function pickChar() {
    var h = '<div class="ig-k">誰的展館</div><div class="ig-h">要看誰的心象？</div>' + S.chars.map(function (c, index) {
      return '<button class="ig-hall' + (c.id === S.cid ? ' on' : '') + '" data-g="pick-char" data-id="' + esc(c.id) + '" style="display:flex;align-items:center;gap:12px;padding:10px 14px"><img src="' + esc(c.avatar || '') + '" alt="" style="width:40px;height:40px;border-radius:20px;object-fit:cover"><span class="zh">' + esc(S.hideName ? '角色 '+(index+1) : c.name) + '</span></button>';
    }).join('');
    openSheet(h, '選擇角色');
  }
  var selection = 0;
  function current(version, id) {
    return selection === version && (id === undefined || S.cid === id) &&
      (!window.YWIdn || !window.YWIdn.isCurrent || window.YWIdn.isCurrent());
  }
  function show(snap, remount) {
    if (!snap || snap.incomplete || (snap.characterId && snap.characterId !== S.cid)) return;
    var hallChanged = remount;
    S.snap = snap; paintHead();
    if (window.IG3D && !hallChanged && document.querySelector('#igstage canvas')) window.IG3D.update(snap); else mount();
  }
  function setChar(c) {
    if (!c) return Promise.resolve(false);
    var version = ++selection, pending = document.getElementById('igav').parentNode;
    clearTimeout(W.__igT);
    pending.setAttribute('aria-busy', 'true');
    pending.setAttribute('aria-label', '讀取角色中，可重新選擇');
    // 讀取時保留上一份完整畫面，姓名與數值一起交接。舊請求不能改掉新選擇。
    return WS.capture(c.id, '打開心象美術館').then(function (snap) {
      if (!current(version)) return false;
      if (!snap || snap.incomplete || snap.characterId !== c.id) {
        toast('角色狀態讀取不完整，請重新選擇角色');
        return false;
      }
      S.cid = c.id; S.ch = c; S.view = null; S.snap = snap;
      try { sessionStorage.setItem('warmth.gallery.char', c.id); } catch (e) { /* 略過 */ }
      document.getElementById('igav').src = c.avatar || '';
      paintHead(); mount();
      return true;
    }, function () {
      if (selection === version) toast('無法讀取角色狀態，請重新選擇角色');
      return false;
    }).finally(function () {
      if (selection === version) {
        pending.removeAttribute('aria-busy');
        pending.setAttribute('aria-label', '選擇角色');
      }
    });
  }

  // ---------- 啟動 ----------
  paintHead();
  if (!W || !W.live || !WS) { document.getElementById('igcap').innerHTML = '<div class="m">心象美術館要在 WARMTH OS 裡打開，才讀得到角色的狀態。</div>'; return; }
  var seenIntro = false; try { seenIntro = localStorage.getItem('warmth.gallery.intro') === '1'; } catch (e) { /* 略過 */ }
  if (!seenIntro) root.insertAdjacentHTML('beforeend', '<div class="ig-intro" role="dialog" aria-label="心象美術館"><h2>心象美術館</h2><p>這裡把角色的模擬狀態，做成可以走進去看的藝術品。<br>這些是角色的模擬參數，不是心理診斷，<br>也不代表 AI 有真實的情緒。</p><button class="ig-btn pri" data-g="enter">走進展館</button></div>');
  api('/api/characters?view=duo').then(function (r) {
    S.chars = ((r && (r.characters || r)) || []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    var want = null; try { want = sessionStorage.getItem('warmth.gallery.char') || sessionStorage.getItem('warmth.memory.char'); } catch (e) { /* 略過 */ }
    if (location.hash) want = decodeURIComponent(location.hash.slice(1));
    if (!S.chars.length) {
      document.getElementById('igcap').textContent = '還沒有角色。請先建立一位角色再開啟展館。';
      return;
    }
    setChar(S.chars.filter(function (c) { return c.id === want; })[0] || S.chars[0]).then(function (ready) { if (ready) deepLink(); });
  }, function () {
    document.getElementById('igcap').textContent = '角色清單讀取失敗，請返回後再試。';
  });
  // 從別的 App 帶進來的連結：記憶博物館「那時的心象」（warmth.gallery.at＝時間）、交換日記的作品（warmth.gallery.open＝作品 id）
  function deepLink() {
    var at = null, art = null, version = selection, id = S.cid;
    try { at = +sessionStorage.getItem('warmth.gallery.at') || null; art = sessionStorage.getItem('warmth.gallery.open'); sessionStorage.removeItem('warmth.gallery.at'); sessionStorage.removeItem('warmth.gallery.open'); } catch (e) { /* 略過 */ }
    if (at) WS.history(id, at - 12 * 36e5, at + 12 * 36e5).then(function (hs) {
      if (!current(version, id)) return;
      if (!hs.length) { toast('那個時間點附近沒有存下的心象快照'); return; }
      var best = hs.reduce(function (a, b) { return Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a; });
      S.view = { at: best.at, label: '那時的心象' }; show(Object.assign({}, S.snap, { values: best.v, at: best.at, dir: best.v.map(function () { return 'flat'; }) }));
      toast('這是 ' + fmt(best.at) + ' 存下的心象，點右上角的角色回到現在');
    });
    else if (art && window.IGX.archive) window.IGX.archive.get('coll',art).then(function (a) { if (!current(version, id)) return; if (a) window.IGX.archive.reopen(a); else toast('找不到這件作品'); });
  }
  if (W.on) W.on(function (ev) {
    if (!ev || ev.type !== 'message' || !ev.message || ev.message.sender !== S.cid || S.view) return;
    var id = ev.message.sender, version = selection;
    clearTimeout(W.__igT);
    W.__igT = setTimeout(function () {
      if (!current(version, id) || S.view) return;
      (WS.event ? WS.event(id, { kind: 'chat', text: '聊天' }).then(function (r) { return r.snap; }) : WS.capture(id, '聊天'))
        .then(function (s) { if (s && current(version, id) && !S.view) show(s); })
        .catch(function () { if (current(version, id)) toast('角色狀態更新失敗，已保留原有畫面'); });
    }, 6000);
  });
})();
