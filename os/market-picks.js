/* 應用市場的「官方精選」：跟著 App 一起下載，沒網路也能裝。window.YWMarketPicks
 * 每一件的格式跟雲端的作品一樣：{ id, kind, title, desc, tags, version, author, content }；content 照 os/market-kit.js 的白名單。
 * App 範本：APP 工坊的離線範本（os/applab-tpl.js）＋這裡的兩個；全部是單檔 HTML，只用 localStorage，不連網、不用外部檔案。 */
(function () {
  'use strict';
  if (window.YWMarketPicks) return;
  var A = '餘溫官方';
  var BASE = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{T}</title><style>' +
    '*{box-sizing:border-box}body{margin:0;min-height:100vh;font:15px/1.6 system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif;color:#24303F;background:linear-gradient(180deg,{A},{B});padding:20px 18px 32px}' +
    'h1{margin:4px 0 14px;font-size:22px;letter-spacing:.04em}.card{background:rgba(255,255,255,.86);border-radius:20px;padding:16px;box-shadow:0 10px 30px -18px rgba(30,40,70,.45);margin-bottom:12px}' +
    'button{font:inherit;border:0;border-radius:14px;min-height:44px;padding:0 16px;cursor:pointer;background:{C};color:#fff;font-weight:700}button.g{background:rgba(36,48,63,.08);color:#24303F}' +
    '.row{display:flex;gap:8px;align-items:center}.mut{color:#5E6B7C;font-size:13px}</style></head><body>';
  function page(t, a, b, c, body) { return BASE.replace('{T}', t).replace('{A}', a).replace('{B}', b).replace('{C}', c) + body + '</body></html>'; }

  var POMO = page('番茄鐘', '#FFF1EC', '#FFFAF7', '#E8674A',
    '<h1>🍅 番茄鐘</h1><div class="card" style="text-align:center"><div class="mut" id="ph">專心時間</div><div id="tm" style="font-size:64px;font-weight:800;color:#C94F35;font-variant-numeric:tabular-nums">25:00</div>' +
    '<div class="row" style="justify-content:center;margin-top:6px"><button id="go" style="flex:1">開始</button><button class="g" id="rs">重來</button></div></div>' +
    '<div class="card"><div class="row"><span style="flex:1">專心幾分鐘</span><button class="g" id="m1">－</button><b id="mv" style="min-width:2em;text-align:center">25</b><button class="g" id="p1">＋</button></div>' +
    '<div class="row" style="margin-top:8px"><span style="flex:1">休息幾分鐘</span><button class="g" id="m2">－</button><b id="bv" style="min-width:2em;text-align:center">5</b><button class="g" id="p2">＋</button></div></div>' +
    '<div class="card"><b>今天完成</b> <span id="dn" style="font-size:22px;font-weight:800;color:#C94F35">0</span> 個番茄 <span id="dots"></span></div>' +
    '<script>var K="pomo",d=JSON.parse(localStorage.getItem(K)||"{}");d.w=d.w||25;d.b=d.b||5;d.log=d.log||{};var left=d.w*60,run=0,rest=false,t=0;' +
    'function day(){var n=new Date();return n.getFullYear()+"-"+(n.getMonth()+1)+"-"+n.getDate()}function save(){localStorage.setItem(K,JSON.stringify(d))}' +
    'function p(n){return(n<10?"0":"")+n}function draw(){tm.textContent=p(Math.floor(left/60))+":"+p(left%60);mv.textContent=d.w;bv.textContent=d.b;ph.textContent=rest?"休息一下":"專心時間";go.textContent=run?"暫停":"開始";var n=d.log[day()]||0;dn.textContent=n;dots.textContent="🍅".repeat(Math.min(n,8))}' +
    'function tick(){left--;if(left<=0){if(!rest){d.log[day()]=(d.log[day()]||0)+1;save();rest=true;left=d.b*60;alert("完成一個番茄，休息一下")}else{rest=false;left=d.w*60;alert("休息結束，繼續加油")}}draw()}' +
    'go.onclick=function(){run=!run;clearInterval(t);if(run)t=setInterval(tick,1000);draw()};rs.onclick=function(){run=0;clearInterval(t);rest=false;left=d.w*60;draw()};' +
    'm1.onclick=function(){d.w=Math.max(5,d.w-5);if(!run&&!rest)left=d.w*60;save();draw()};p1.onclick=function(){d.w=Math.min(90,d.w+5);if(!run&&!rest)left=d.w*60;save();draw()};' +
    'm2.onclick=function(){d.b=Math.max(1,d.b-1);save();draw()};p2.onclick=function(){d.b=Math.min(30,d.b+1);save();draw()};left=d.w*60;draw()</script>');

  var BREATH = page('呼吸練習', '#E9F6F2', '#F7FCFA', '#3E9C86',
    '<h1>🌿 呼吸練習</h1><div class="card" style="text-align:center"><div style="height:220px;display:grid;place-items:center"><div id="ball" style="width:90px;height:90px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#BFEBDD,#3E9C86);transition:transform 4s ease-in-out;box-shadow:0 18px 40px -16px rgba(30,110,90,.6)"></div></div>' +
    '<div id="say" style="font-size:20px;font-weight:700;color:#2C7462">準備好就按開始</div><div class="mut" id="cnt">吸 4 秒・停 4 秒・吐 4 秒・停 4 秒</div>' +
    '<div class="row" style="justify-content:center;margin-top:12px"><button id="go" style="flex:1">開始</button></div></div>' +
    '<div class="card"><b>累計</b> <span id="tot">0</span> 輪 · 今天 <span id="td">0</span> 輪</div>' +
    '<script>var K="breath",d=JSON.parse(localStorage.getItem(K)||"{}");d.tot=d.tot||0;d.log=d.log||{};var on=0,step=0,t=0,S=[["吸氣",1.9],["停住",1.9],["吐氣",1],["停住",1]];' +
    'function day(){var n=new Date();return n.getFullYear()+"-"+(n.getMonth()+1)+"-"+n.getDate()}function save(){localStorage.setItem(K,JSON.stringify(d))}' +
    'function draw(){tot.textContent=d.tot;td.textContent=d.log[day()]||0;go.textContent=on?"停下來":"開始"}' +
    'function next(){var s=S[step];say.textContent=s[0];ball.style.transform="scale("+s[1]+")";step=(step+1)%4;if(step===0){d.tot++;d.log[day()]=(d.log[day()]||0)+1;save();draw()}}' +
    'go.onclick=function(){on=!on;clearInterval(t);if(on){step=0;next();t=setInterval(next,4000)}else{say.textContent="做得很好";ball.style.transform="scale(1)"}draw()};draw()</script>');

  function app(id, name, emoji, color, html, desc, tags) {
    return { id: id, kind: 'app', title: name, desc: desc, tags: tags, version: '1', author: A,
      content: { schema: 'warmth.app', schemaVersion: 1, name: name, icon: { emoji: emoji, color: color, png: '' }, version: '1', html: html, author: A, description: desc } };
  }
  function sb(id, title, desc, tags, style) { return { id: id, kind: 'statusbar', title: title, desc: desc, tags: tags, version: '1', author: A, content: { schema: 'warmth.statusbar', schemaVersion: 1, name: title, style: style } }; }
  function wall(id, title, desc, tags, colors, angle) { return { id: id, kind: 'wallpaper', title: title, desc: desc, tags: tags, version: '1', author: A, content: { schema: 'warmth.wallpaper', schemaVersion: 1, name: title, type: 'gradient', colors: colors, angle: angle } }; }
  function icons(id, title, desc, tags, o) { return { id: id, kind: 'icons', title: title, desc: desc, tags: tags, version: '1', author: A, content: Object.assign({ schema: 'warmth.icons', schemaVersion: 1, name: title, label: true }, o) }; }
  function bubble(id, title, desc, tags, o) { return { id: id, kind: 'bubble', title: title, desc: desc, tags: tags, version: '1', author: A, content: Object.assign({ schema: 'warmth.bubble', schemaVersion: 1, name: title, mono: false }, o) }; }
  function theme(id, title, desc, tags, o) { return { id: id, kind: 'theme', title: title, desc: desc, tags: tags, version: '1', author: A, content: Object.assign({ schema: 'warmth.theme', schemaVersion: 1, name: title }, o) }; }

  var SB_NIGHT = { layout: 'split', bg: 'none', color: '#EAF1FF', font: 'sans', size: 1, weight: '600', time: '24', date: 'off', battery: 'bar', signal: 'bars', wifi: true, text: '', emoji: '' };
  var SB_BEAR = { layout: 'center', bg: 'glass', color: '#5A3550', font: 'round', size: 1, weight: '600', radius: 14, time: '12', date: 'off', battery: 'heart', signal: 'dots', wifi: false, text: '今天也要好好的', emoji: '🐻' };
  var SB_NOTE = { layout: 'left', bg: 'solid', bgColor: '#F4ECDF', color: '#5A4632', font: 'serif', size: 1, weight: '600', radius: 0, time: '24', date: 'full', battery: 'num', signal: 'off', wifi: true, text: '', emoji: '📎' };
  var SB_PIXEL = { layout: 'split', bg: 'gradient', bgColor: '#1B0A33', bgColor2: '#3A0F4E', color: '#7CF5FF', font: 'pixel', size: 1, weight: '400', radius: 0, time: '24', seconds: true, date: 'off', battery: 'pill', signal: 'bars', wifi: true, text: 'NEON', emoji: '' };
  var SB_PILL = { layout: 'split', bg: 'glass', color: '#FFFFFF', font: 'sans', size: 0.95, weight: '800', radius: 18, time: '24', date: 'week', battery: 'pill', signal: 'bars', wifi: true, text: '', emoji: '✨' };
  var SB_MINT = { layout: 'split', bg: 'none', color: '#28443C', font: 'round', size: 1, weight: '600', time: '24', date: 'md', battery: 'bar', signal: 'dots', wifi: true, text: '', emoji: '🌿' };

  var list = [
    app('p-pomo', '番茄鐘', '🍅', '#E8674A', POMO, '專心 25 分鐘、休息 5 分鐘，記下今天完成幾個番茄', ['工具', '專注']),
    app('p-breath', '呼吸練習', '🌿', '#3E9C86', BREATH, '跟著圓圈吸氣、停住、吐氣，四四四四的方塊呼吸', ['放鬆', '健康']),

    theme('p-th-night', '夜藍玻璃', '深夜的玻璃藍：夜色系統配色、星空漸層桌布、液態玻璃圖示、月光湖聊天', ['夜', '玻璃', '藍'], {
      base: 'star-glass', tokens: { tpl: 'star-glass' }, tone: 'night', wallpaper: { type: 'gradient', colors: ['#0B1026', '#1F2C66', '#4B3F8F'], angle: 170 },
      icons: { style: 'glass', shape: 'squircle', deco: 'none', color: '', label: true }, bubble: { theme: 'moonlake', style: 'warmth', mono: false }, statusbar: SB_NIGHT }),
    theme('p-th-sakura', '櫻花牛奶', '奶白到淡粉：粉色系統配色、粉霧桌布、透明果凍圖示、櫻花信箋聊天、小熊狀態欄', ['粉', '可愛', '甜'], {
      base: 'pink-fog', tokens: { tpl: 'pink-fog' }, tone: 'sakura', wallpaper: { type: 'gradient', colors: ['#FFF6F9', '#FFD9E6', '#F7C3D3'], angle: 180 },
      icons: { style: 'jelly', shape: 'circle', deco: 'heart', color: '', label: true }, bubble: { theme: 'sakura', style: 'warmth', mono: false }, statusbar: SB_BEAR }),
    theme('p-th-mint', '薄荷手帳', '薄荷格線與手寫字：薄荷系統配色、清新桌布、手帳拼貼圖示、森林晨霧聊天', ['綠', '手帳', '清新'], {
      base: 'mint-diary', tokens: { tpl: 'mint-diary' }, tone: 'mint', wallpaper: { type: 'gradient', colors: ['#F4FBF8', '#D6EFE4', '#B9E3D2'], angle: 165 },
      icons: { style: 'paper', shape: 'squircle', deco: 'none', color: '', label: true }, bubble: { theme: 'forest', style: 'warmth', mono: false }, statusbar: SB_MINT }),
    theme('p-th-amber', '琥珀午後', '杏色暖光：琥珀系統配色、午後漸層桌布、軟陶公仔圖示、拍立得檔案聊天、手帳狀態欄', ['暖', '復古', '奶茶'], {
      base: 'apricot', tokens: { tpl: 'apricot' }, tone: 'amber', wallpaper: { type: 'gradient', colors: ['#FFF3EA', '#F6D9BE', '#E9B98F'], angle: 160 },
      icons: { style: 'clay', shape: 'squircle', deco: 'none', color: '', label: true }, bubble: { theme: 'archive', style: 'warmth', mono: false }, statusbar: SB_NOTE }),
    theme('p-th-ink', '墨色極簡', '黑白灰：灰階系統配色、石墨桌布、黑白極簡圖示、墨韻聊天', ['黑白', '極簡'], {
      base: 'moonlight', tokens: { tpl: 'moonlight' }, tone: 'graphite', wallpaper: { type: 'gradient', colors: ['#1A1C20', '#3A3D44'], angle: 180 },
      icons: { style: 'mono', shape: 'circle', deco: 'none', color: '', label: true }, bubble: { theme: 'ink', style: 'warmth', mono: false } }),

    sb('p-sb-night', '簡單白字', '時間在左、訊號電量在右，最乾淨的樣子', ['簡單'], SB_NIGHT),
    sb('p-sb-bear', '小熊愛心', '時間置中、愛心電量、一句給自己的話', ['可愛', '粉'], SB_BEAR),
    sb('p-sb-note', '手帳膠帶', '奶茶色紙條，日期寫完整', ['手帳', '復古'], SB_NOTE),
    sb('p-sb-pixel', '霓虹像素', '像素字、秒數跳動、霓虹漸層底', ['像素', '賽博'], SB_PIXEL),
    sb('p-sb-pill', '玻璃膠囊', '浮起來的玻璃膠囊，週幾一眼看到', ['玻璃'], SB_PILL),

    wall('p-wp-fog', '晨霧藍', '清晨的霧，淡淡的藍', ['藍', '淺色'], ['#EAF2FD', '#C9DAF5', '#A9C1EA'], 180),
    wall('p-wp-sunset', '落日橘粉', '傍晚天空從橘到粉', ['暖', '粉'], ['#FFB88C', '#FF8FAB', '#B98CFF'], 160),
    wall('p-wp-forest', '森林薄荷', '綠葉間的光', ['綠'], ['#E3F5EC', '#9FD8BE', '#4E9C7F'], 150),
    wall('p-wp-aurora', '午夜極光', '深夜裡的一抹極光', ['夜', '極光'], ['#050B1E', '#123A5A', '#2BB59A', '#7A5CFF'], 200),

    icons('p-ic-clay', '軟陶公仔', '圓潤膨脹、柔軟陰影、手捏質感', ['立體'], { style: 'clay', shape: 'squircle', deco: 'none', color: '' }),
    icons('p-ic-jelly', '透明果凍', '半透明、晶瑩高光，配圓形底座', ['透明'], { style: 'jelly', shape: 'circle', deco: 'none', color: '' }),
    icons('p-ic-mono', '黑白極簡', '純黑白、精密線條', ['極簡', '黑白'], { style: 'mono', shape: 'squircle', deco: 'none', color: '' }),
    icons('p-ic-sticker', '愛心貼紙', '白邊貼紙＋愛心底座＋小蝴蝶結', ['可愛', '貼紙'], { style: 'sticker', shape: 'heart', deco: 'bow', color: '' }),

    bubble('p-bb-sakura', '櫻花信箋', '粉色雲朵氣泡、櫻花底紋', ['粉', '可愛'], { theme: 'sakura', style: 'warmth' }),
    bubble('p-bb-moon', '月光湖', '星空藍、雲朵氣泡', ['夜', '藍'], { theme: 'moonlake', style: 'warmth' }),
    bubble('p-bb-archive', '拍立得檔案', '便條紙氣泡、復古紙紋', ['復古'], { theme: 'archive', style: 'warmth' }),
    bubble('p-bb-green', '綠泡泡排版', '熟悉的綠色泡泡排版（不帶插畫主題）', ['排版'], { theme: '', style: 'green', mono: true })
  ];
  // APP 工坊的離線範本也放進來（喝水、倒數日、抽籤、計數器）
  try {
    (window.YWAppTpl && window.YWAppTpl.list || []).forEach(function (t, i) {
      list.splice(2 + i, 0, app('p-tpl-' + i, t.n, t.e, t.c, t.h, t.d, ['範本']));
    });
  } catch (e) { /* 範本沒載入就算了 */ }
  window.YWMarketPicks = { list: list, get: function (id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; } };
})();
