/* WARMTH OS 主畫面：App 資料庫（os/home-library.js，在 adapters.js 之後載入）
   主畫面右上角的放大鏡 → 整頁玻璃面板：搜尋＋依用途分好類的所有 App（聊天與社交、生活、世界與遊戲、創作與回憶、系統）。
   主畫面原本的排列（頁面、資料夾、自己拖過的位置）完全不動；這裡只是「找得到」的另一個入口。
   圖示用主畫面同一份 App 清單（inst.A）的名字、連結與圖形。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;
  // 2026-12-13：角色搜尋（library）＝聊天的「角色」分頁、身分中心（identity）併進「我的」，兩個都不再單獨列出
  var GROUPS = [
    ['social', '聊天與社交', ['chat', 'moments', 'mail', 'sms', 'forum', 'world', 'couple', 'buddy']],
    ['life', '生活', ['me', 'mood', 'cycle', 'diary', 'notes', 'clock', 'ledger', 'wallet', 'gifts', 'store', 'closet', 'weather', 'academy', 'timelab', 'workspace', 'widgets', 'knowledge']],
    ['world', '世界與遊戲', ['worldbook', 'atlas', 'manor', 'neon', 'map', 'travel', 'wander', 'space', 'roundtable', 'debate', 'werewolf', 'boardclub', 'cardclub', 'drawparty', 'hop', 'play', 'casebook', 'voyage', 'isles', 'tycoon', 'gamecreator', 'scripts', 'mystery']],
    ['create', '創作與回憶', ['photos', 'camera', 'music', 'nocturne', 'paint', 'gallery', 'memory', 'theater', 'anima', 'dream', 'quill', 'festival']],
    ['system', '系統', ['settings', 'connect', 'agent', 'developer']]
  ];
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function solid(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return c || '#CFE0FF'; var p = m[1].split(','); return 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')'; }

  W.adapt('Home', function (inst) {
    var root = W.root();
    if (!root || !inst || !inst.A || root.__hl) return;
    root.__hl = true;
    // 平板、電腦的虛擬桌面可以放哪些 App：就是這份 A 表裡有自己頁面的那些（不帶 #、? 的入口），交給外殼；
    // 外殼再扣掉遊戲、3D 這類不留在背景的頁面。舊外殼沒有 setAppCatalog 時，桌面照舊只放常用的五個。
    try {
      var catalog = [];
      Object.keys(inst.A).forEach(function (id) {
        var a = inst.A[id], href = a && a.href;
        if (typeof href !== 'string' || !/^[A-Za-z0-9_-]+(\.dc)?\.html$/.test(href)) return;
        catalog.push({ page: href.replace(/(\.dc)?\.html$/, ''), file: href, name: String(a.n || ''), keys: String(a.k || '') });
      });
      catalog.push({page:'Widgets',file:'Widgets.html',name:'小組件',keys:'桌面 小組件 Widget 工作空間'});
      var shell = window.parent !== window && window.parent.WarmthOS;
      if (shell && typeof shell.setAppCatalog === 'function') shell.setAppCatalog(catalog);
    } catch (e) { /* 外殼不在或不同源：略過 */ }
    import('./context-menu.js').then(({registerMenu})=>{
      const key='warmth.home.labels.v1';
      const read=()=>{
        try {
          const value=JSON.parse(localStorage.getItem(key));
          if(value&&typeof value==='object'&&!Array.isArray(value))return value;
        }catch{}
        return {};
      };
      const labels=read();
      let changed=false;
      for(const [id,name] of Object.entries(labels)){
        if(Object.hasOwn(inst.A,id)&&typeof name==='string'&&name.trim()&&inst.A[id].n!==name.slice(0,20)){
          inst.A[id].n=name.slice(0,20);
          changed=true;
        }
      }
      // 改過的名稱也告訴外殼：視窗標題、最近使用、拖曳列跟主畫面同一個名字（來源仍只有 warmth.home.labels.v1）
      const publish=()=>{
        const map={};
        for(const [id,name] of Object.entries(read())){
          const href=Object.hasOwn(inst.A,id)&&inst.A[id].href;
          const page=typeof href==='string'&&href.split(/[?#]/)[0].replace(/^.*\//,'').replace(/(\.dc)?\.html$/,'');
          if(page&&typeof name==='string'&&name.trim()&&!map[page])map[page]=name.trim().slice(0,20);
        }
        try{window.parent!==window&&window.parent.WarmthOS?.setAppNames?.(map);}catch{}
      };
      publish();
      if(changed)inst.setState({});
      const original=inst.longPress;
      inst.longPress=function(){
        if(!this.state.edit&&this.g?.wid)return;
        if(!this.state.edit&&this.g?.id&&Object.hasOwn(this.A,this.g.id))return;
        return original.call(this);
      };
      registerMenu('[data-app] .app',node=>{
        const id=node.closest('[data-app]').dataset.app;
        const {L,edit}=inst.state;
        const at=inst.where(L,id);
        if(edit||!at||!Object.hasOwn(inst.A,id))return [];
        clearTimeout(inst.lpT);
        inst.g=null;
        const app=inst.A[id];
        const group=at.z==='dock'?L.dock:L.pages[at.p];
        function move(delta){
          if(inst.state.L!==L)return;
          const order=group.slice();
          order.splice(at.i,1);
          order.splice(at.i+delta,0,id);
          const layout=at.z==='dock'?{...L,dock:order}:{...L,pages:L.pages.map((p,i)=>i===at.p?order:p)};
          inst.setState({L:layout});
          inst.saveLay(layout);
        }
        return [
          {label:'開啟',icon:'↗',run:()=>app.href?W.go(app.href,node):inst.tapApp(id)},
          {label:'重新命名',icon:'✎',run:()=>{
            const name=prompt('圖示名稱（最多 20 字）',app.n)?.trim();
            if(!name)return;
            if(name.length>20)return inst.flash('名稱請限制在 20 字以內');
            try{localStorage.setItem(key,JSON.stringify({...read(),[id]:name}));}
            catch{return inst.flash('無法保存名稱');}
            app.n=name;
            inst.setState({});
            publish();
          }},
          {label:'移動',children:[
            {label:'往前一格',disabled:at.i===0?'已在最前面':'',run:()=>move(-1)},
            {label:'往後一格',disabled:at.i===group.length-1?'已在最後面':'',run:()=>move(1)},
            {label:'進入拖曳編輯',run:()=>inst.setState({edit:true})}
          ]},
          {label:'從桌面移除',confirm:'收起「'+app.n+'」？應用資料會保留，可從「新增」加回。',run:()=>{
            if(inst.where(inst.state.L,id))inst.removeApp(id);
          }}
        ];
      });
      registerMenu('.wgw[data-wg]',node=>{
        const id=node.dataset.wg;
        const {wl,edit}=inst.state;
        const widget=wl.find(w=>w.id===id);
        if(edit||!widget)return [];
        clearTimeout(inst.lpT);
        inst.g=null;
        const [name,supported]=inst.WT[widget.k];
        const sizes=Object.entries({s:'小',m:'中',l:'大'}).map(([sz,label])=>{
          const onPage=inst.wOn(widget.p,wl).map(w=>w.id===id?{...w,sz}:w);
          const disabled=!supported.includes(sz)?'不支援':widget.sz===sz?'目前尺寸':
            !inst.wFits(widget.p,onPage)?'本頁空間不足':'';
          return {label,disabled,run:()=>inst.wSize(id,sz)};
        });
        const skins=inst.wSkins().map(([sk,label])=>({
          label,disabled:widget.st?.sk===sk?'目前樣式':'',
          run:()=>{if(inst.wSkins().some(k=>k[0]===sk))inst.wSt(id,{sk});}
        }));
        return [
          {label:'調整尺寸',children:sizes},
          {label:window.WarmthI18n?.t('widget.open')||'開啟桌面小組件',run:()=>W.go('Widgets.html',node)},
          {label:'更換樣式',children:skins,disabled:skins.length?'':'沒有可用樣式'},
          {label:'詳細設定',run:()=>inst.setState({wed:id})},
          {label:'進入拖曳編輯',run:()=>inst.setState({edit:true})},
          {label:'移除小組件',confirm:'移除「'+name+'」及其桌面設定？',run:()=>inst.wRm(id)}
        ];
      });
      root.dataset.iconMenus='ready';
    }).catch(()=>{ /* 舊離線快取仍使用原本的桌面手勢 */ });
    css();
    // 地圖是額外的入口，不改使用者桌面上 App 的排列。
    var manor = { n: '餘溫宅邸', k: '3D 房間 地圖 初雪公寓 藍潮水庭 雨夜書閣 晴海花房 星月樂廳 音樂廳', href: 'Manor.html', glow: '#FFE5AD',
      d: 'M3 21V8l3-5 3 5v3h6V8l3-5 3 5v13H3ZM10 21v-4a2 2 0 0 1 4 0v4M3 8h6m6 0h6M12 2v5m-2-2h4' };
    var atlas = { n: '主題地圖', k: '3D 滑動 房間 樓層 開場 深海夢遊 蒸氣夢境 蒸汽夢境 聖誕雪屋 巧克力信屋 薔薇夜宴', href: 'Atlas.html', glow: '#8EBBEA',
      d: 'M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21zM9 3v15.5M15 5.5V21' };
    var worldbook = { n:'世界書', k:'World Book Studio 世界觀 詞條 創作', href:'WorldBook.html', glow:'#C5B9E8', d:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20' };
    var widgets={n:window.WarmthI18n?.t('widget.title')||'小組件',k:'小組件 小组件 桌面 Widgets ウィジェット 위젯',href:'Widgets.html',
      glow:'#6CA6A4',d:'M3 3H12V12H3ZM16 3H21V8H16ZM16 12H21V21H16ZM3 16H12V21H3Z'};
    var agent={n:'WARMTH Agent',k:'任務中心 任务中心 代理 核准 Agent Flow Task Center 작업 タスク',href:'Flow.html#tasks',
      glow:'#728EDF',d:'M12 2L20 5V12Q20 18 12 22Q4 18 4 12V5ZM8 12L11 15L16 9'};
    function app(id) { return id === 'agent' ? agent : id === 'widgets' ? widgets : id === 'worldbook' ? worldbook : id === 'atlas' ? atlas : id === 'manor' ? manor : inst.A[id]; }
    var map = document.createElement('button');
    map.type = 'button'; map.className = 'hl-btn hl-manor'; map.setAttribute('aria-label', '餘溫宅邸地圖');
    map.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="' + manor.d + '"/></svg>宅邸';
    map.addEventListener('click', function () { W.go(manor.href, map); });
    root.appendChild(map);
    var themes = document.createElement('button');
    themes.type = 'button'; themes.className = 'hl-atlas'; themes.setAttribute('aria-label','主題地圖');
    themes.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="'+atlas.d+'"/></svg>';
    themes.addEventListener('click', function () { W.go(atlas.href, themes); });
    root.appendChild(themes);
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'hl-btn'; btn.setAttribute('aria-label', '搜尋 App、角色、檔案與訊息（App 資料庫）');
    btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>';
    root.appendChild(btn);
    // A shortcut is opt-in per desk and device. Its face never displays
    // tasks, titles or any private source, even while the app is unlocked.
    var shortcut=document.createElement('button');
    shortcut.type='button';shortcut.className='hl-btn hl-widgets';
    shortcut.hidden=true;shortcut.setAttribute('aria-label',widgets.n);
    shortcut.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="'+widgets.d+'"/></svg>';
    shortcut.addEventListener('click',function(){ W.go(widgets.href,shortcut); });
    var pinned=false;
    function pin(){
      try{
        var ctx=W.host.widgetContext();
        pinned=!!ctx&&localStorage.getItem('warmth.local.widget-view.v1.'+encodeURIComponent(ctx.owner)+'.'+ctx.active+'.shortcut')==='yes';
      }catch(e){pinned=false;}
      if(pinned&&!shortcut.parentNode)root.appendChild(shortcut);
      if(!pinned)shortcut.remove();
      sync();
    }
    W.on(function(e){if(e.type==='refresh'&&e.scope==='widgets:change')pin();});
    document.addEventListener('wos:shown',pin);document.addEventListener('wos:uncovered',pin);
    window.addEventListener('storage',function(e){if(!e.key||e.key.includes('warmth.local.widget-view.')||e.key.includes('warmth.vdesk.'))pin();});
    pin();
    // 打開電話、App、資料夾或來電時，放大鏡不要浮在那些畫面上面
    var syncCompact;
    function sync() { var st = inst.state || {}; var hide = !!(st.phone || st.aon || st.fo != null || st.call); if (btn.hidden !== hide) btn.hidden = map.hidden = themes.hidden = hide; var off=!pinned||hide||!!st.edit||!!st.page; if(shortcut.hidden!==off)shortcut.hidden=off; if(syncCompact)syncCompact(); }
    setInterval(sync, 300);

    var pane = document.createElement('div');
    pane.className = 'hl-pane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-modal','true'); pane.setAttribute('aria-label', '搜尋與 App 資料庫'); pane.hidden = true;
    root.appendChild(pane);

    function tile(id) {
      var a = app(id); if (!a || !a.href || off[id]) return '';   // 不放主畫面的 App（錢包、還沒從應用市場取得的）不列出來
      var col = solid(a.glow);
      return '<button type="button" class="hl-app" data-id="' + esc(id) + '" data-n="' + esc(a.n + (a.k ? ' ' + a.k : '')) + '"><span class="hl-ic" style="--c:' + col + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(a.d || '') + '"/></svg></span><b>' + esc(a.n) + '</b></button>';
    }
    var off = {};
    // Lazy-load only public game labels and pixel icons. Opening a library must
    // never start a game, install an app or create a cloud session.
    var playArt, loadingPlay;
    function canPlay(blocked) {
      return app('play')?.href==='Play.html' && !blocked.play;
    }
    function loadPlay() {
      if (!loadingPlay) loadingPlay=import('./play/art.mjs').then(function(m){
        playArt=m;
      }).catch(function(){ loadingPlay=null; });
      return loadingPlay;
    }
    function gameTiles() {
      if (!playArt || !canPlay(off)) return '';
      var colors={Tycoon:'#99c7aa',CardClub:'#9fd4d6',CatPanic:'#ffbf91',Guess:'#ebd579',Werewolf:'#a3aeea',EternalNight:'#d9aeeb'};
      return Object.keys(colors).map(function(id){
        var entry=playArt.quick.find(function(item){return item[0]===id;});
        if (!entry) return '';
        var icon=playArt.stamp(entry[2]).html;
        return '<button type="button" class="hl-app" data-play="'+id+'" data-n="'+esc(entry[1]+' '+entry[4])+'">'+
          '<span class="hl-ic" style="--c:'+colors[id]+'">'+icon+'</span><b>'+esc(entry[1])+'</b></button>';
      }).join('');
    }
    function destination(button) {
      var blocked=inst.offHome ? inst.offHome() : {};
      if (button.dataset.play) return canPlay(blocked) && playArt?.quickRoute(button.dataset.play);
      var id=button.dataset.id;
      return id && !blocked[id] && app(id)?.href;
    }
    // 矮螢幕不縮小 844 高的桌面。重用資料庫的圖示和安裝狀態，不重排已儲存的桌面。
    if (window.matchMedia) {
      var landscape = matchMedia('(min-width:480px) and (max-width:980px) and (max-height:540px) and (min-aspect-ratio:5/4)');
      var shelf, restore, area, compactTab='apps', compactClosed=false, wasInert=false;
      function drawShelf() {
        if (!shelf || shelf.hidden) return;
        var state=inst.state||{}, layout=state.L||{}, folders=state.F||{};
        var order=(layout.dock||[]).concat(...(layout.pages||[])).flatMap(function(id) {
          return folders[id]?.apps || [id];
        });
        var worlds=GROUPS.find(function(g){return g[0]==='world';})[2];
        var games=['play','hop','drawparty','tycoon','boardclub','cardclub','werewolf','farm'].concat(worlds,['market']);
        var all=order.concat(Object.keys(inst.A),['widgets','atlas','manor','worldbook','agent']);
        var ids=compactTab==='games'?games:all;
        off=inst.offHome ? inst.offHome() : {};
        var cards=Array.from(new Set(ids)).filter(function(id){
          var a=app(id);
          return a && a.href && !/^tel:/.test(a.href);
        }).map(tile).join('');
        area.innerHTML=gameTiles()+cards;
        if(canPlay(off) && !playArt)loadPlay().then(function(){
          if (!playArt || shelf.hidden || area.querySelector('[data-play]')) return;
          // Keep the current input, app buttons and keyboard focus in place.
          area.insertAdjacentHTML('afterbegin',gameTiles());
          filterShelf();
        });
        shelf.querySelectorAll('[data-shelf]').forEach(function(b) {
          b.setAttribute('aria-pressed', String(b.dataset.shelf===compactTab));
        });
        filterShelf();
      }
      function filterShelf(){
        var q=fold(shelf.querySelector('input').value.trim()), hits=0;
        area.querySelectorAll('.hl-app').forEach(function(b) {
          b.hidden=q ? !fold(b.dataset.n).includes(q) : !!b.dataset.play && compactTab!=='games';
          if (!b.hidden) hits++;
        });
        shelf.querySelector('p').hidden=!!hits;
      }
      function createShelf(){
        shelf=document.createElement('section');
        shelf.className='hl-land';shelf.hidden=true;shelf.setAttribute('aria-label','橫向 App 列表');
        shelf.innerHTML='<header><button type="button" data-shelf="apps">我的 App</button>'+
          '<button type="button" data-shelf="games">遊戲</button><i></i>'+
          '<label>'+btn.innerHTML+'<input type="search" aria-label="搜尋 App" placeholder="搜尋" enterkeyhint="search"></label>'+
          '<button type="button" data-origin>桌面</button></header><div class="hl-list"><div class="hl-grid"></div>'+
          '<p hidden>找不到這個 App</p></div>';
        area=shelf.querySelector('.hl-grid');
        var input=shelf.querySelector('input');
        input.addEventListener('input',filterShelf);
        shelf.addEventListener('click',function(e){
          var b=e.target.closest('button');if(!b)return;
          if(b.hasAttribute('data-origin')) {
            compactClosed=true;syncShelf();restore.focus({preventScroll:true});return;
          }
          if(b.dataset.shelf){
            compactTab=b.dataset.shelf;input.value='';drawShelf();area.parentNode.scrollTop=0;return;
          }
          if((b.dataset.id || b.dataset.play) && !b.hidden) {
            var href=destination(b);
            if (!href) {drawShelf();return;}
            W.go(href,b);
          }
        });
        restore=document.createElement('button'); restore.type='button'; restore.className='hl-land-back';
        restore.textContent='App 列表';restore.hidden=true;
        restore.onclick=function(){ compactClosed=false;syncShelf();shelf.querySelector('[aria-pressed=true]').focus({preventScroll:true}); };
        document.body.append(shelf,restore);
      }
      function syncShelf(){
        if (!landscape.matches && !shelf) return;
        var st=inst.state||{}, eligible=landscape.matches && !btn.hidden && !st.edit && !st.libOn && !st.wed && pane.hidden;
        if (!shelf && eligible) createShelf();
        if (!shelf) return;
        restore.hidden=!eligible || !compactClosed;
        var visible=eligible && !compactClosed;
        if (visible===!shelf.hidden) return;
        shelf.hidden=!visible;
        if (visible) {
          wasInert=root.inert;root.inert=true;drawShelf();
          document.dispatchEvent(new Event('wos:library'));
        }
        else root.inert=wasInert;
      }
      syncCompact=syncShelf;
      landscape.addEventListener('change',function(){
        compactClosed=false;
        if (shelf) shelf.querySelector('input').value='';
        syncShelf();
      });
      document.addEventListener('wos:uncovered',drawShelf);
      document.addEventListener('wos:shown',drawShelf);
      window.addEventListener('storage',function(e){
        if(!e.key || /warmth\.(?:market\.builtin|myapps|home\.)/.test(e.key))drawShelf();
      });
      syncShelf();
    }

    function build() {
      off = inst.offHome ? inst.offHome() : {};
      var used = {}, html = '<div class="hl-top"><label class="hl-q"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input type="search" aria-label="搜尋 App" spellcheck="false" autocorrect="off" autocapitalize="none" maxlength="96" placeholder="搜尋 App" enterkeyhint="search" autocomplete="off"></label><button type="button" class="hl-close">完成</button></div><div class="hl-scroll">';
      if (canPlay(off)) html+='<section class="hl-g" data-g="quick" hidden><h4>快速開玩</h4><div class="hl-grid"></div></section>';
      GROUPS.forEach(function (g) {
        var t = g[2].map(function (id) { used[id] = 1; return tile(id); }).join('');
        if (t) html += '<section class="hl-g" data-g="' + g[0] + '"><h4>' + g[1] + '</h4><div class="hl-grid">' + t + '</div></section>';
      });
      var rest = Object.keys(inst.A).filter(function (id) { return !used[id] && inst.A[id] && inst.A[id].href && !/^tel:/.test(inst.A[id].href); }).map(tile).join('');
      if (rest) html += '<section class="hl-g" data-g="other"><h4>其他</h4><div class="hl-grid">' + rest + '</div></section>';
      html += '<p class="hl-none">找不到這個 App</p></div>';
      pane.innerHTML = html;
      pane.querySelector('input').addEventListener('input', filter);
      var grid=pane.querySelector('[data-g=quick] .hl-grid');
      if (grid) loadPlay().then(function(){
        if (!grid.isConnected || pane.hidden) return;
        grid.innerHTML=gameTiles(); filter();
      });
    }
    function fold(value) {
      return window.top.WarmthSearch?.fold ? window.top.WarmthSearch.fold(value) : value.normalize('NFKC').toLowerCase();
    }
    function filter() {
      var q = fold(pane.querySelector('input').value.trim()), any = false;
      Array.prototype.forEach.call(pane.querySelectorAll('.hl-g'), function (g) {
        if (g.dataset.g==='quick' && !q) {g.hidden=true;return;}
        var n = 0;
        Array.prototype.forEach.call(g.querySelectorAll('.hl-app'), function (b) { var on = !q || fold(b.getAttribute('data-n')).indexOf(q) >= 0; b.hidden = !on; if (on) n++; });
        g.hidden = !n; if (n) any = true;
      });
      pane.querySelector('.hl-none').classList.toggle('on', !any);
    }
    var hideTimer, returnFocus = false, finder;
    function visit(page, button, keyboard) {
      returnFocus = keyboard;
      try { W.go(page, button); }
      finally { close(); }
    }
    W.onOwnerChange(function () { close(); });
    W.onVisibility(function (show) { if (!show) close(); });
    W.on(function (event) {
      if (finder && ['refresh','message','message_update','messages_removed'].includes(event.type)) finder.refresh();
    });
    function open(e) {
      if (pane.classList.contains('on')) return;
      clearTimeout(hideTimer);
      returnFocus = false;
      build();
      pane.inert = false; pane.hidden = false;
      void pane.offsetWidth;
      pane.classList.add('on');
      document.dispatchEvent(new Event('wos:library'));
      btn.setAttribute('aria-expanded', 'true');
      // 鍵盤開啟時可直接搜尋。觸控開啟時不主動叫出螢幕鍵盤。
      var input = pane.querySelector('input');
      if (e.detail === 0) input.focus({ preventScroll: true });
      if (W.live) import('./finder/panel.mjs').then(function (mod) {
        if (input.isConnected && pane.classList.contains('on')) finder = mod.mount({W,pane,esc,visit});
      }).catch(function () {
        if (input.isConnected && pane.classList.contains('on')) W.toast('暫時只能搜尋 App，請稍後重試');
      });
    }
    function close(focus) {
      if (!pane.classList.contains('on')) return;
      pane.classList.remove('on');
      if (finder) { finder.dispose(); finder = null; }
      pane.querySelector('input').value = '';
      pane.inert = true;
      btn.setAttribute('aria-expanded', 'false');
      if (focus && !btn.hidden) btn.focus({ preventScroll: true });
      hideTimer = setTimeout(function () { pane.hidden = true; }, 320);
    }
    btn.addEventListener('click', open);
    document.addEventListener('keydown', function (e) {
      if (!pane.classList.contains('on') || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Tab') {
        var views = Array.from(pane.querySelectorAll('input,button:not([disabled])')).filter(function (el) { return el.getClientRects().length; });
        if (!views.length) return;
        var first = views[0], last = views[views.length - 1];
        if (!pane.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
          e.preventDefault(); (e.shiftKey ? last : first).focus();
        }
        return;
      }
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      close(true);
    });
    pane.addEventListener('click', function (e) {
      if (!pane.classList.contains('on')) return;
      if (e.target.closest('.hl-close')) { close(true); return; }
      var b = e.target.closest('.hl-app'); if (!b || b.hidden) return;
      var href=destination(b); if (!href) return;
      // 讓外殼在面板收合前取得正確的圖示位置。收合動效可與開窗同時進行。
      returnFocus = e.detail === 0;
      try { if (W.go) W.go(href, b); else location.href = href; }
      finally { close(); }
    });
    document.addEventListener('wos:uncovered', function () {
      if (returnFocus && !btn.hidden) btn.focus({ preventScroll: true });
      returnFocus = false;
    });
    document.addEventListener('wos:shown', function () { if (!pane.hidden) close(); });
  });

  function css() {
    if (document.getElementById('hl-css')) return;
    var s = document.createElement('style');
    s.id = 'hl-css';
    s.textContent = [
      // 霧／夜都走 kit.css 的變數（放大鏡按鈕的玻璃用 Home 的 --hglass）
      '.hl-atlas,.hl-btn{position:absolute;right:18px;top:42px;z-index:30;width:36px;height:36px;border:0;border-radius:18px;display:flex;align-items:center;justify-content:center;color:var(--hw-sub,var(--wk-ink-2));cursor:pointer;',
      ' background:var(--hglass,var(--wk-glass));-webkit-backdrop-filter:var(--wk-glass-blur);backdrop-filter:var(--wk-glass-blur);box-shadow:var(--hw-edge,var(--wk-edge)),0 6px 16px -10px var(--hsc,rgba(30,44,62,.4))}',
      '.hl-atlas{right:62px}',
      '.hl-btn.hl-manor{left:18px;right:auto;width:78px;gap:5px;font-size:13px;font-weight:600;letter-spacing:1px}',
      '.hl-btn.hl-widgets{left:18px;right:auto;top:102px;width:44px;height:44px;border-radius:50%}',
      '.hl-atlas[hidden],.hl-btn[hidden]{display:none}',
      '.hl-pane{position:absolute;left:0;top:0;width:100%;height:100%;z-index:60;box-sizing:border-box;padding:52px 20px 24px;display:flex;flex-direction:column;color:var(--wk-ink);opacity:0;transition:opacity .2s var(--wk-ease);',
      ' background:color-mix(in srgb,var(--wk-bg1) 97%,transparent)}',  // 整頁面板不做背景模糊（裡面的清單會捲動）
      '.hl-pane.on{opacity:1}.hl-pane[hidden]{display:none}',
      '.hl-top{display:flex;align-items:center;gap:12px}',
      '.hl-q{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:44px;padding:0 16px;border-radius:22px;color:var(--wk-ink-3);background:var(--wk-surface);box-shadow:var(--wk-edge),var(--wk-shadow)}',
      '.hl-q input{flex:1;min-width:0;border:0;outline:0;background:none;color:var(--wk-ink);font:400 15px/1 var(--wk-sans);-webkit-appearance:none;appearance:none}',
      '.hl-q input::placeholder{color:var(--wk-ink-3)}.hl-q input::-webkit-search-cancel-button{display:none}',
      '.hl-close{flex:none;min-height:44px;min-width:44px;border:0;background:none;color:var(--wk-acc);font:500 15px/1 var(--wk-sans);padding:8px 2px;cursor:pointer}',
      '.hl-scroll{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;margin:8px -20px 0;padding:0 20px 24px;scrollbar-width:none}.hl-scroll::-webkit-scrollbar{display:none}',
      '.hl-g{margin-top:16px;padding:14px 8px 8px;border-radius:24px;background:var(--wk-surface);box-shadow:var(--wk-edge),var(--wk-shadow)}',
      '.hl-g h4{margin:2px 0 10px 12px;font:600 15px/1.3 var(--wk-serif);letter-spacing:.04em;color:var(--wk-ink)}',
      '.hl-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 0}',
      '.hl-app{display:flex;flex-direction:column;align-items:center;gap:7px;padding:6px 0 8px;border:0;background:none;color:var(--wk-ink);cursor:pointer;border-radius:16px}',
      '.hl-app:active{background:var(--wk-surface-2)}',
      '.hl-ic{width:52px;height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center;color:var(--wk-ink-2);',
      ' background:var(--wk-surface-solid);box-shadow:inset 0 0 0 1px var(--wk-line),0 6px 14px -10px var(--hsc,rgba(40,60,90,.35))}',
      '.hl-ic svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
      '.hl-app b{max-width:78px;font-size:11.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.hl-app[hidden],.hl-g[hidden]{display:none}',
      '.hl-none{display:none;margin:40px 0;text-align:center;font-size:13px;color:var(--wk-ink-2)}.hl-none.on{display:block}',
      `.hl-pane[data-find-mode]:not([data-find-mode=apps]){background:var(--wk-bg1)}
.hl-pane.on .hl-q input:focus-visible{outline:none!important}
.hl-filters,.hl-task-filters{display:flex;gap:2px;margin-top:12px;flex:none;flex-wrap:wrap;overflow-x:auto;scrollbar-width:none}
.hl-pane{--hl-hit-size:max(44px,calc(44px / var(--wos-s,1)))}
.hl-pane .hl-q,.hl-pane .hl-close{min-height:var(--hl-hit-size)}
.hl-pane .hl-close{min-width:var(--hl-hit-size)}
.hl-pane .hl-q input{font-size:max(16px,calc(16px / var(--wos-s,1)))}
.hl-task-filters[hidden]{display:none}
.hl-task-filters:not([hidden]){margin-top:6px;margin-inline:2px}
.hl-hit .hl-task-info{display:flex;flex-wrap:wrap;gap:4px 16px;font:400 12px/1.55 var(--wk-sans);color:var(--wk-ink-2);font-variant-numeric:tabular-nums}
.hl-hit .hl-task-state{font:500 12px/1.5 var(--wk-sans);color:var(--wk-acc);flex:none}
.hl-pane :is(.hl-filters,.hl-task-filters) button,.hl-results button,.hl-clear{border:0;background:none;font:500 13px/1.4 var(--wk-sans);color:var(--wk-acc);min-height:var(--hl-hit-size);min-width:var(--hl-hit-size);cursor:pointer;border-radius:14px;padding:0 8px}
.hl-pane :is(.hl-filters,.hl-task-filters) button{color:var(--wk-ink-2);flex:1 0 auto;white-space:nowrap;padding:0 4px}
@media(max-width:365px){.hl-pane .hl-filters button{flex-basis:22%}}
.hl-pane :is(.hl-filters,.hl-task-filters) button[aria-pressed=true]{color:var(--wk-ink);background:var(--wk-surface);box-shadow:inset 0 0 0 1px var(--wk-line);font-weight:650}
.hl-pane :is(.hl-filters,.hl-task-filters) button:focus-visible,.hl-pane .hl-results button:focus-visible,.hl-clear:focus-visible,.hl-q:focus-within{outline:2px solid var(--wk-acc);outline-offset:-2px}
.hl-pane[data-find-mode]:not([data-find-mode=apps]) .hl-none,.hl-pane[data-find-mode]:not([data-find-mode=apps]):not([data-find-mode=all]) .hl-g,.hl-clear[hidden]{display:none}
.hl-clear{padding:0;margin:0 -12px 0 -6px;font-size:22px;color:var(--wk-ink-2)}
.hl-live{position:absolute;clip-path:inset(50%);overflow:hidden;width:1px;height:1px;white-space:nowrap}
.hl-notice{display:flex;align-items:center;flex-direction:column;text-align:center;gap:10px;padding:22px 12px;font:400 14px/1.65 var(--wk-sans);color:var(--wk-ink-2)}
.hl-block{margin:12px 0;padding:0 6px 6px;border-radius:22px;background:var(--wk-surface);box-shadow:var(--wk-edge),var(--wk-shadow)}
.hl-row,.hl-first,.hl-pages{display:flex;align-items:center;justify-content:space-between;min-width:0;gap:8px}
.hl-row{min-height:44px;padding:0 4px 0 10px}
.hl-row h4{margin:0;font:600 15px/1.35 var(--wk-serif)}
.hl-results .hl-hit{color:var(--wk-ink);text-align:start;display:flex;flex-direction:column;gap:5px;width:100%;padding:10px}
.hl-results .hl-hit + .hl-hit{border-top:1px solid var(--wk-line);border-radius:0}
.hl-results button:active{background:var(--wk-surface-2)}
.hl-first{width:100%;align-items:baseline}
.hl-name,.hl-path,.hl-time{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.hl-name{font:600 15px/1.5 var(--wk-sans);display:flex;min-width:0}
.hl-name bdi{overflow:hidden;text-overflow:ellipsis}
.hl-name small{flex:none;margin-inline-start:4px}
.hl-time{flex:none;max-width:45%;font-variant-numeric:tabular-nums}
.hl-path,.hl-time,.hl-ordinal{color:var(--wk-ink-2);font:400 12px/1.5 var(--wk-sans)}
.hl-text{font:400 14px/1.5 var(--wk-sans);overflow-wrap:anywhere;max-width:100%}
.hl-text .hl-by{color:var(--wk-ink-2)}
.hl-results mark{color:inherit;background:color-mix(in srgb,var(--wk-acc) 22%,transparent);border-radius:3px;font-weight:600}
.hl-pages{padding:4px}
.hl-pages .hl-next{margin-inline-start:auto}`,
      '@media (prefers-reduced-motion:reduce){.hl-pane{transition:none}}'
    ].join('\n');
    s.textContent += `.hl-land,.hl-land-back{
  position:fixed;z-index:100;box-sizing:border-box;color:var(--wk-ink,#2B3F54);
  font:500 14px/1.3 var(--wk-sans,system-ui,sans-serif);
}
.hl-land{inset:0;display:flex;flex-direction:column;
  padding:calc(5px + env(safe-area-inset-top,0px)) max(14px,env(safe-area-inset-right,0px)) 0 max(14px,env(safe-area-inset-left,0px));
  background:var(--wk-bg,var(--wk-bg1,#F1F6FD));}
.hl-land-back{right:max(16px,env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));
  min-height:46px;padding:0 16px;border:0;border-radius:24px;background:var(--wk-surface-solid);box-shadow:var(--wk-shadow);}
.hl-land[hidden],.hl-land-back[hidden]{display:none}
.hl-land header{display:flex;align-items:center;gap:6px;flex:none;padding-bottom:6px}
.hl-land header i{flex:1;min-width:84px}
.hl-land header button,.hl-land header label{
  display:flex;align-items:center;justify-content:center;min-height:44px;font:600 14px/1 var(--wk-sans);color:inherit;
  background:var(--wk-surface);border:0;box-shadow:var(--wk-edge);border-radius:23px;padding:0 14px;white-space:nowrap;}
.hl-land header button[aria-pressed=true]{background:var(--wk-ink);color:var(--wk-bg1)}
.hl-land header label{gap:6px;min-width:0;flex:0 1 150px;padding:0 12px;}
.hl-land input{width:100%;min-width:0;border:0;background:none;color:inherit;font:inherit;font-size:16px;padding:0}
.hl-land header label svg{flex:none}
.hl-land .hl-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:6px 0 calc(16px + env(safe-area-inset-bottom,0px))}
.hl-ic svg.pixel{width:33px;height:33px;stroke:none;display:block}
.hl-land .hl-grid{grid-template-columns:repeat(auto-fit,minmax(82px,1fr));row-gap:10px}
.hl-land .hl-app{gap:6px;min-width:0;min-height:84px}
.hl-land .hl-app b{font-size:13px;max-width:min(96%,102px);}
.hl-land .hl-ic{background:linear-gradient(140deg,color-mix(in srgb,var(--c) 18%,var(--wk-surface-solid)),var(--wk-surface-solid))}
.hl-land p{text-align:center}
@media(max-width:650px){.hl-land header button{padding:0 10px;font-size:13px}.hl-land header i{min-width:76px}.hl-land header label{flex-basis:100px}}
`;
    document.head.appendChild(s);
  }
})();
