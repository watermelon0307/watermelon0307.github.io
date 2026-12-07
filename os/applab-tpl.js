/* APP 工坊的離線範本（沒設定 AI 時用；也是 AI 生成的參考樣子）：window.YWAppTpl
 * 每個範本都是單檔 HTML，只用 localStorage 存資料，不連網、不用外部檔案。 */
(function () {
  'use strict';
  if (window.YWAppTpl) return;
  var BASE = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{T}</title><style>' +
    '*{box-sizing:border-box}body{margin:0;min-height:100vh;font:15px/1.6 system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif;color:#24303F;background:linear-gradient(180deg,{A},{B});padding:20px 18px 32px}' +
    'h1{margin:4px 0 14px;font-size:22px;letter-spacing:.04em}.card{background:rgba(255,255,255,.86);border-radius:20px;padding:16px;box-shadow:0 10px 30px -18px rgba(30,40,70,.45);margin-bottom:12px}' +
    'button{font:inherit;border:0;border-radius:14px;min-height:44px;padding:0 16px;cursor:pointer;background:{C};color:#fff;font-weight:700}button.g{background:rgba(36,48,63,.08);color:#24303F}' +
    'input{font:inherit;width:100%;min-height:44px;border:1px solid rgba(36,48,63,.16);border-radius:12px;padding:0 12px;background:#fff;color:#24303F}.row{display:flex;gap:8px;align-items:center}.mut{color:#5E6B7C;font-size:13px}' +
    '</style></head><body>';
  var T = [
    {
      k: '喝水', n: '喝水紀錄', e: '💧', c: '#4F9BFF', d: '一天喝幾杯水，點一下記一杯，每天自動歸零',
      h: BASE.replace('{T}', '喝水紀錄').replace('{A}', '#E8F3FF').replace('{B}', '#F7FBFF').replace('{C}', '#3E86E8') +
        '<h1>💧 喝水紀錄</h1><div class="card" style="text-align:center"><div class="mut">今天喝了</div><div id="n" style="font-size:56px;font-weight:800;color:#2F6FC4">0</div><div class="mut">杯 · 目標 <b id="g">8</b> 杯</div>' +
        '<div style="height:12px;border-radius:6px;background:#DDE9F8;margin:14px 0;overflow:hidden"><div id="bar" style="height:100%;width:0;background:#4F9BFF;transition:width .3s"></div></div>' +
        '<div class="row" style="justify-content:center"><button class="g" id="minus" aria-label="少一杯">－</button><button id="add" style="flex:1">喝了一杯 🥤</button></div></div>' +
        '<div class="card"><div class="row"><span style="flex:1">每天目標</span><button class="g" id="gm">－</button><b id="g2" style="min-width:2em;text-align:center">8</b><button class="g" id="gp">＋</button></div></div>' +
        '<div class="card"><b>最近七天</b><div id="wk" class="row" style="align-items:flex-end;height:90px;margin-top:10px"></div></div>' +
        '<script>var K="water",d=JSON.parse(localStorage.getItem(K)||"{}");d.log=d.log||{};d.goal=d.goal||8;function day(o){var t=new Date(Date.now()-(o||0)*864e5);return t.getFullYear()+"-"+(t.getMonth()+1)+"-"+t.getDate()}' +
        'function save(){localStorage.setItem(K,JSON.stringify(d))}function draw(){var n=d.log[day()]||0;document.getElementById("n").textContent=n;g.textContent=g2.textContent=d.goal;bar.style.width=Math.min(100,n/d.goal*100)+"%";' +
        'var h="";for(var i=6;i>=0;i--){var v=d.log[day(i)]||0;h+="<div style=\\"flex:1;text-align:center;font-size:11px;color:#5E6B7C\\"><div style=\\"margin:0 auto 4px;width:18px;border-radius:6px;background:"+(v>=d.goal?"#4F9BFF":"#BFD6F2")+";height:"+Math.max(4,Math.min(60,v/d.goal*60))+"px\\"></div>"+v+"</div>"}wk.innerHTML=h}' +
        'add.onclick=function(){d.log[day()]=(d.log[day()]||0)+1;save();draw()};minus.onclick=function(){d.log[day()]=Math.max(0,(d.log[day()]||0)-1);save();draw()};gm.onclick=function(){d.goal=Math.max(1,d.goal-1);save();draw()};gp.onclick=function(){d.goal=Math.min(20,d.goal+1);save();draw()};draw()<\/script></body></html>'
    },
    {
      k: '倒數|倒计|紀念日|生日', n: '倒數日', e: '⏳', c: '#9D8CFF', d: '記下重要的日子，看還有幾天',
      h: BASE.replace('{T}', '倒數日').replace('{A}', '#F1EDFF').replace('{B}', '#FBFAFF').replace('{C}', '#7A68E6') +
        '<h1>⏳ 倒數日</h1><div class="card"><input id="t" placeholder="要倒數什麼？例如：去旅行" maxlength="20"><div class="row" style="margin-top:8px"><input id="dt" type="date" style="flex:1"><button id="add">加入</button></div><div id="msg" class="mut" style="margin-top:6px"></div></div><div id="list"></div>' +
        '<script>var K="days",a=JSON.parse(localStorage.getItem(K)||"[]");function left(s){var p=s.split("-"),t=new Date(+p[0],p[1]-1,+p[2]),n=new Date();n.setHours(0,0,0,0);return Math.round((t-n)/864e5)}' +
        'function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
        'function draw(){a.sort(function(x,y){return left(x.d)-left(y.d)});list.innerHTML=a.length?a.map(function(x,i){var l=left(x.d);return "<div class=card><div class=row><div style=\\"flex:1\\"><b>"+esc(x.t)+"</b><div class=mut>"+x.d+"</div></div><div style=\\"text-align:right\\"><div style=\\"font-size:30px;font-weight:800;color:#6A58D6\\">"+Math.abs(l)+"</div><div class=mut>"+(l>0?"天後":l<0?"天前":"就是今天")+"</div></div><button class=g data-i="+i+" aria-label=\\"刪除\\">✕</button></div></div>"}).join(""):"<p class=mut style=\\"text-align:center\\">還沒有要倒數的日子</p>"}' +
        'list.onclick=function(e){var b=e.target.closest("[data-i]");if(b){a.splice(+b.dataset.i,1);localStorage.setItem(K,JSON.stringify(a));draw()}};' +
        'add.onclick=function(){if(!t.value.trim()||!dt.value){msg.textContent="名稱和日期都要填";return}a.push({t:t.value.trim(),d:dt.value});localStorage.setItem(K,JSON.stringify(a));t.value="";msg.textContent="";draw()};draw()<\/script></body></html>'
    },
    {
      k: '抽籤|抽|籤|隨機|轉盤|吃什麼', n: '抽籤', e: '🎋', c: '#FF8FB8', d: '把選項寫進去，搖一搖幫你決定',
      h: BASE.replace('{T}', '抽籤').replace('{A}', '#FFEFF5').replace('{B}', '#FFFAFC').replace('{C}', '#E86C9A') +
        '<h1>🎋 抽籤</h1><div class="card" style="text-align:center"><div id="res" style="font-size:30px;font-weight:800;min-height:56px;display:flex;align-items:center;justify-content:center;color:#C24F7C">按下面抽一支</div><button id="go" style="width:100%;margin-top:8px">抽！</button></div>' +
        '<div class="card"><div class="row"><input id="in" placeholder="加一個選項" maxlength="20"><button id="add">加入</button></div><div id="opts" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px"></div></div>' +
        '<script>var K="lots",a=JSON.parse(localStorage.getItem(K)||"null")||["拉麵","便當","火鍋","沙拉"];function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
        'function save(){localStorage.setItem(K,JSON.stringify(a))}function draw(){opts.innerHTML=a.map(function(x,i){return "<button class=g data-i="+i+" style=\\"min-height:36px;padding:0 12px\\">"+esc(x)+" ✕</button>"}).join("")}' +
        'opts.onclick=function(e){var b=e.target.closest("[data-i]");if(b){a.splice(+b.dataset.i,1);save();draw()}};add.onclick=function(){var v=document.getElementById("in").value.trim();if(v){a.push(v);document.getElementById("in").value="";save();draw()}};' +
        'go.onclick=function(){if(!a.length){res.textContent="先加幾個選項";return}var n=0,t=setInterval(function(){res.textContent=a[Math.floor(Math.random()*a.length)];if(++n>12)clearInterval(t)},70)};draw()<\/script></body></html>'
    },
    {
      k: '計數|計分|記分|數數|counter', n: '計數器', e: '🔢', c: '#2FD0A6', d: '點一下加一，可以有好幾個計數',
      h: BASE.replace('{T}', '計數器').replace('{A}', '#E6FBF4').replace('{B}', '#F8FFFC').replace('{C}', '#1FA883') +
        '<h1>🔢 計數器</h1><div id="list"></div><div class="card row"><input id="nm" placeholder="新的計數名稱" maxlength="16"><button id="add">新增</button></div>' +
        '<script>var K="counts",a=JSON.parse(localStorage.getItem(K)||"null")||[{n:"今天的好事",v:0}];function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
        'function save(){localStorage.setItem(K,JSON.stringify(a))}function draw(){list.innerHTML=a.map(function(x,i){return "<div class=card><div class=row><b style=\\"flex:1\\">"+esc(x.n)+"</b><button class=g data-d="+i+" aria-label=\\"刪除\\">✕</button></div><div class=row style=\\"margin-top:8px\\"><button class=g data-m="+i+">－</button><div style=\\"flex:1;text-align:center;font-size:40px;font-weight:800;color:#178A6B\\">"+x.v+"</div><button data-p="+i+">＋</button></div></div>"}).join("")}' +
        'list.onclick=function(e){var b=e.target.closest("button");if(!b)return;var d=b.dataset;if(d.p)a[+d.p].v++;else if(d.m)a[+d.m].v=Math.max(0,a[+d.m].v-1);else if(d.d)a.splice(+d.d,1);save();draw()};add.onclick=function(){var v=nm.value.trim();if(v){a.push({n:v,v:0});nm.value="";save();draw()}};draw()<\/script></body></html>'
    }
  ];
  function match(q) {
    q = String(q || '');
    for (var i = 0; i < T.length; i++) if (new RegExp(T[i].k, 'i').test(q)) return T[i];
    return null;
  }
  window.YWAppTpl = { list: T, match: match };
})();
