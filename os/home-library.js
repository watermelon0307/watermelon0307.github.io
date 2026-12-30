/* WARMTH OS 主畫面：App 資料庫（os/home-library.js，在 adapters.js 之後載入）
   主畫面右上角的放大鏡 → 整頁玻璃面板：搜尋＋依用途分好類的所有 App（分類與桌面「＋」同一份：os/desk.js）。
   主畫面原本的排列（頁面、資料夾、自己拖過的位置）完全不動；這裡只是「找得到」的另一個入口。
   圖示用主畫面同一份 App 清單（inst.A）與桌面目錄的名字、連結與圖形。「＋」面板（desk/panel.mjs）也從這裡打開。 */
(function () {
  'use strict';
  var W = window.WOS;
  var D = window.WarmthDesk;   // 桌面目錄：可以放上桌面的 App 與捷徑
  if (!W || !D || typeof W.adapt !== 'function') return;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function solid(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return c || '#CFE0FF'; var p = m[1].split(','); return 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')'; }

  W.adapt('Home', function (inst) {
    var root = W.root();
    if (!root || !inst || !inst.A || root.__hl) return;
    root.__hl = true;
    D.RETIRED.forEach(function (id) { delete inst.A[id]; });
    if (inst.A.notes) inst.A.notes.href = 'Chizu.html#/notes?view=memo';
    if (inst.A.phone) { inst.A.phone.n = '通信'; inst.A.phone.k += ' 通訊 SMS'; }
    // 舊版模板會另加預設元件。只過濾實際呈現的清單，使用者的備忘、訊息和信件仍留在原處。
    var order = inst.WORDER.slice(), loadWidgets = inst.wLoad.bind(inst);
    inst.wLoad = function () {
      var state = loadWidgets();
      state.wl = D.visibleWidgets(state.wl);
      return state;
    };
    function refreshWidgets() {
      var open = D.unlocked('phone');
      inst.WORDER = order.filter(function (k) { return open || (k !== 'mail' && k !== 'sms'); });
      var state = inst.state, wl = D.visibleWidgets(state.wl);
      if (wl.length !== state.wl.length || !open && state.phone) {
        inst.setState({ wl: wl, phone: open && state.phone });
      }
    }
    refreshWidgets();
    inst.openDesk = function (tab) { import('./desk/panel.mjs').then(function (m) { m.open(inst, W, tab); }).catch(function () { W.toast('現在打不開，請稍後再試'); }); };
    // 拿掉一個圖示：底下說一聲，可以復原
    inst.removed = function (n, was) { import('./desk/picker.mjs').then(function (m) { m.snack(m.T('gone', { n: n }), m.T('undo'), function () { inst.deskUndo(was); }); }).catch(function () { /* 只是少一行提示 */ }); };
    // 聊天組合包（2026-12）：原本桌面上有信箱、電話等，第一次打開時說一聲去哪裡取得，只說一次
    try {
      var lay = D.stored(), had = lay && (+lay.sc || 0) < 2 && D.ids(lay).some(function (id) { return D.PACKS.talkpack.indexOf(id) >= 0; });
      if (had && D.got().indexOf('phone') < 0 && !localStorage.getItem('warmth.home.pack')) {
        localStorage.setItem('warmth.home.pack', '1');
        import('./desk/picker.mjs').then(function (m) { m.snack(m.T('moved'), m.T('pack.go'), function () { W.go('Market.html#talkpack'); }, 9000); }).catch(function () { /* 只是少一行提示 */ });
      }
    } catch (e) { /* 讀不到排版 */ }
    // 平板、電腦的虛擬桌面可以放哪些 App：就是這份 A 表裡有自己頁面的那些（不帶 #、? 的入口），交給外殼；
    // 外殼再扣掉遊戲、3D 這類不留在背景的頁面。舊外殼沒有 setAppCatalog 時，桌面照舊只放常用的五個。
    // A link can point inside an app. Never add those aliases as separate
    // resident windows. Resolve the current name and availability on demand.
    inst.searchLinks = function () {
      var entries = [], hidden = inst.offHome();
      var ids = new Set(Object.keys(inst.A).concat(Object.keys(D.SC || {})));
      ids.forEach(function (id) {
        var descriptor = inst.A[id] || D.SC[id];
        if (hidden[id] || !descriptor || !String(descriptor.href || '').includes('#')) return;
        var entry = app(id);
        if (entry && entry.href) entries.push({id:id, name:entry.n, href:entry.href, keys:[id,descriptor.n,entry.k].join(' ')});
      });
      return entries;
    };
    function catalogSync() {
      try {
      var catalog = [], hidden = inst.offHome();
      Object.keys(inst.A).forEach(function (id) {
        if (hidden[id]) return;
        var a = inst.A[id], href = a && a.href;
        if (typeof href !== 'string' || !/^[A-Za-z0-9_-]+(\.dc)?\.html$/.test(href)) return;
        catalog.push({ page: href.replace(/(\.dc)?\.html$/, ''), file: href, name: String(a.n || ''), keys: String(a.k || '') });
      });
      catalog.push({page:'Widgets',file:'Widgets.html',name:'小組件',keys:'桌面 小組件 Widget 工作空間'});
      if (!hidden.phone) catalog.push({page:'Messages',file:'Messages.dc.html',name:'通信',keys:'電話 通訊 簡訊 短信 SMS 聯絡人'});
      var shell = window.parent !== window && window.parent.WarmthOS;
      if (shell && typeof shell.setAppCatalog === 'function') shell.setAppCatalog(catalog);
      } catch (e) { /* 外殼不在或不同源：略過 */ }
    }
    catalogSync();
    window.addEventListener('storage', function (e) {
      if (!e.key || /(^|:)warmth\.market\.builtin$/.test(e.key)) {
        refreshWidgets();
        catalogSync();
        if (inst.state.fo && !D.unlocked('phone') && !inst.state.F[inst.state.fo]) inst.setState({fo:null});
      }
    });
    let folderPending;
    inst.loadFolderDrag=()=>{
      if(inst.pressFolder || folderPending)return;
      folderPending=import('./desk/folders.mjs').then(({press})=>{
        if(!root.isConnected)return;
        inst.pressFolder=press;
        if(inst.state.fo)inst.setState({});
      }).catch(()=>{
        if(root.isConnected && inst.state.fo)inst.flash('暫時無法拖曳，可點「移出 App」');
      }).finally(()=>{folderPending=null;});
    };
    import('./context-menu.js').then(({registerMenu,openMenuFor})=>{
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
      const names={};   // 原本的名字：改名時留空就用回它
      for(const id of Object.keys(inst.A))names[id]=inst.A[id].n;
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
      inst.canHoldMenu=g=>g.node && (g.wid || g.id && (Object.hasOwn(inst.A,g.id)||Object.hasOwn(inst.state.F,g.id)));
      function pressed(node) {
        clearTimeout(inst.lpT);
        const g=inst.g;
        if (g?.mode==='lift' && g.node?.contains(node)) {
          queueMicrotask(()=>{
            if (inst.g===g) g.menu=document.querySelector('dialog.warmth-context[open]');
          });
        } else inst.cancelHomePointer();
      }
      const appActions=node=>{
        const id=node.closest('[data-app]').dataset.app;
        const {L,edit}=inst.state;
        const at=inst.where(L,id);
        if (!edit && at && inst.state.F[id]) {
          const folder=inst.state.F[id];
          pressed(node);
          return [
            {label:'打開資料夾',run:()=>inst.openFolder(id)},
            {label:'重新命名',run:()=>inst.openFolder(id,false,'rename')},
            {label:'更換外觀',run:()=>inst.openFolder(id,false,'style')},
            {label:'進入拖曳編輯',run:()=>inst.setState({edit:true})},
            {label:'解散資料夾',confirm:'解散「'+folder.n+'」？所有 App 都會留在桌面。',run:()=>{
              if(inst.state.F[id]===folder) inst.dissolveFolder(id);
            }}
          ];
        }
        if(edit||!at||!Object.hasOwn(inst.A,id))return [];
        pressed(node);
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
        const last=at.z==='dock'?-1:inst.state.L.pages.length-1;
        return [
          {label:'開啟',icon:'↗',run:()=>app.href?W.go(app.href,node):inst.tapApp(id)},
          {label:'重新命名',icon:'✎',run:()=>{
            const name=prompt('圖示名稱（最多 20 字，留空＝原本的名稱）',app.n)?.trim();
            if(name===undefined)return;
            if(name.length>20)return inst.flash('名稱請限制在 20 字以內');
            const all=read();
            if(name)all[id]=name;else delete all[id];
            try{localStorage.setItem(key,JSON.stringify(all));}
            catch{return inst.flash('無法保存名稱');}
            app.n=name||D.item(id)?.n0||names[id]||app.n;
            inst.setState({});
            publish();
          }},
          {label:'更換圖示',icon:'◇',hidden:!window.WarmthIcons?.APPS[id],run:()=>W.go('IconStudio.html?app='+id,node)},
          {label:'移動',children:[
            {label:'往前一格',disabled:at.i===0?'已在最前面':'',run:()=>move(-1)},
            {label:'往後一格',disabled:at.i===group.length-1?'已在最後面':'',run:()=>move(1)},
            {label:'移到上一頁',hidden:last<0,disabled:at.p===0?'已在第一頁':'',run:()=>inst.toPage(id,at.p-1)},
            {label:'移到下一頁',hidden:last<0,disabled:at.p===last&&(last>=4||group.length<2)?'沒有下一頁':'',run:()=>inst.toPage(id,at.p+1)},
            {label:'進入拖曳編輯',run:()=>inst.setState({edit:true})}
          ]},
          {label:'從桌面移除',confirm:'移除「'+app.n+'」？只拿掉圖示，功能與資料都會保留。',run:()=>{
            if(inst.where(inst.state.L,id))inst.removeApp(id);
          }}
        ];
      };
      const widgetActions=node=>{
        const id=node.dataset.wg;
        const {wl,edit}=inst.state;
        const widget=wl.find(w=>w.id===id);
        if(edit||!widget)return [];
        pressed(node);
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
      };
      registerMenu('[data-app] .app',appActions);
      registerMenu('.wgw[data-wg]',widgetActions);
      inst.openHeldMenu=g=>{
        const node=g.wid?g.node:g.node?.querySelector('.app');
        if (node?.isConnected) openMenuFor(node,g.wid?widgetActions:appActions);
      };
      root.dataset.iconMenus='ready';
    }).catch(()=>{ /* 舊離線快取仍使用原本的桌面手勢 */ });
    // 主畫面上的「通信」：短信頁的分頁、應用中心與 App 資料庫用 Home.dc.html#phone/<分頁> 打開
    function fromHash() {
      var m = /^#phone(?:\/(recent|contacts|keypad))?$/.exec(location.hash); if (!m) return;
      history.replaceState(history.state, '', location.pathname + location.search);
      if (!D.unlocked('phone')) { W.go('Market.html#talkpack'); return; }
      inst.setState({ phone: true, missed: 0, contact: null, fo: null, tab: m[1] || inst.state.tab });
    }
    window.addEventListener('hashchange', fromHash); fromHash();
    css();
    var manor = D.SC.sc_manor, atlas = D.SC.sc_atlas, widgets = D.SC.sc_widgets;
    function app(id) { return inst.A[id] || D.app(id); }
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
    shortcut.hidden=true;shortcut.setAttribute('aria-label',window.WarmthI18n?.t('widget.title')||widgets.n);
    shortcut.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="'+widgets.d+'"/></svg>';
    shortcut.addEventListener('click',function(){ W.go(widgets.href,shortcut); });
    // 打開電話、App、資料夾或來電時，放大鏡不要浮在那些畫面上面；整理桌面時上方是編輯列，也先收起來。
    // 宅邸、主題地圖可以在「我的 → 桌面與捷徑」關掉（warmth.home.top：{ manor: 0, atlas: 0 }），關掉後照樣能從「＋」加成捷徑
    var tops = {};
    function readTops() { try { tops = JSON.parse(localStorage.getItem('warmth.home.top')) || {}; } catch (e) { tops = {}; } }
    readTops();
    window.addEventListener('storage', function (e) { if (!e.key || e.key === 'warmth.home.top') { readTops(); sync(); } });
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
    function sync() {
      var st = inst.state || {}, hide = !!(st.phone || st.fo != null || st.call || st.edit);
      function set(b, off) { if (b.hidden !== off) b.hidden = off; }
      set(btn, hide); set(map, hide || tops.manor === 0); set(themes, hide || tops.atlas === 0); set(shortcut, !pinned || hide || !!st.page);
    }
    if (typeof inst.watchHomeOverlays === 'function') inst.watchHomeOverlays(sync);
    else setInterval(sync, 300); // An older cached Home can load a newer adapter.

    var pane = document.createElement('div');
    pane.className = 'hl-pane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-modal','true'); pane.setAttribute('aria-label', '搜尋與 App 資料庫'); pane.hidden = true;
    root.appendChild(pane);

    function tile(id) {
      var a = app(id); if (!a || (!a.href && id !== 'phone') || off[id]) return '';   // 不放主畫面的 App（錢包、還沒從應用中心取得的）不列出來
      var col = solid(a.glow);
      return '<button type="button" class="hl-app" data-id="' + id + '" data-n="' + esc(a.n + (a.k ? ' ' + a.k : '')) + '"><span class="hl-ic" style="--c:' + col + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(a.d || '') + '"/></svg></span><b>' + esc(a.n) + '</b></button>';
    }
    var off = {}, lastLayout;
    function build() {
      off = inst.offHome ? inst.offHome() : {};
      var used = {}, html = '', header = '<div class="hl-top"><label class="hl-q"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input type="search" aria-label="搜尋 App" spellcheck="false" autocorrect="off" autocapitalize="none" maxlength="96" placeholder="搜尋 App" enterkeyhint="search" autocomplete="off"></label><button type="button" class="hl-close">完成</button></div>';
      D.groups().forEach(function (g) {
        if (g[0] === 'pick') return;   // 「常加的」是給「＋」用的，這裡照用途分就好
        var t = g[2].map(function (id) { used[id] = 1; return tile(id); }).join('');
        if (t) html += '<section class="hl-g" data-g="' + g[0] + '"><h4>' + g[1] + '</h4><div class="hl-grid">' + t + '</div></section>';
      });
      var rest = Object.keys(inst.A).filter(function (id) { return !used[id] && inst.A[id] && inst.A[id].href && !/^tel:/.test(inst.A[id].href); }).map(tile).join('');
      if (rest) html += '<section class="hl-g" data-g="other"><h4>其他</h4><div class="hl-grid">' + rest + '</div></section>';
      html += '<p class="hl-none">找不到這個 App</p>';
      const scroll = pane.querySelector('.hl-scroll'), top = pane.querySelector('.hl-top');
      // Reuse only app tiles, after checking every name, icon and visibility
      // rule again. Always replace the search field so a late lookup or
      // previous input listener cannot affect this opening.
      if (html === lastLayout && scroll && top && !pane.querySelector('.hl-results,.hl-filters')) {
        top.outerHTML = header;
        for (const el of scroll.querySelectorAll('.hl-app[hidden],.hl-g[hidden]')) el.hidden = false;
        scroll.querySelector('.hl-none').classList.remove('on');
      } else {
        pane.innerHTML = header + '<div class="hl-scroll">' + html + '</div>';
        lastLayout = html;
      }
      var input = pane.querySelector('input');
      var fold = window.top.WarmthSearch?.fold || function(s){return s.normalize('NFKC').toLowerCase();};
      var groups = Array.from(pane.querySelectorAll('.hl-g'),g=>({
        g, tiles:Array.from(g.querySelectorAll('.hl-app'),b=>({b,name:b.textContent,key:fold(b.getAttribute('data-n'))}))
      }));
      var empty = pane.querySelector('.hl-none');
      var composing = false, turn = 0;
      function paint(q,spell) {
        var any=false;
        for(const {g,tiles} of groups){
          var shown=false;
          for(const {b,name,key} of tiles){
            var on=!q || key.includes(q) || !!spell?.(name);
            if(b.hidden===on)b.hidden=!on;
            if(on)shown=true;
          }
          if(g.hidden===shown)g.hidden=!shown;
          if(shown)any=true;
        }
        empty.classList.toggle('on',!any);
      }
      function filter(e){
        const id=++turn;
        const q=fold(input.value.trim());
        const spell=!composing&&!e?.isComposing&&window.top.WarmthSearch?.nameMatcher?.(q);
        paint(q,typeof spell==='function'?spell:null);
        if(spell?.then)spell.then(result=>{
          if(result&&turn===id&&input.isConnected&&pane.classList.contains('on')&&q===fold(input.value.trim()))
            paint(q,result);
        });
      }
      input.addEventListener('input',filter);
      input.addEventListener('compositionstart',()=>{turn++;composing=true;});
      input.addEventListener('compositionend',()=>{composing=false;filter();});
    }
    var hideTimer, returnFocus = false, finder;
    // The list is usable before Finder arrives. Reserve the same wrapping
    // rows so a late response never moves a tile out from under a finger.
    function reserveFilters() {
      var locale;
      try { locale = window.WarmthI18n?.lang?.() || localStorage.getItem('warmth.lang'); } catch {}
      var lang = [locale, ...(navigator.languages || [navigator.language])]
        .find(code => /^(zh|ja|ko|en)/i.test(code))?.slice(0,2).toLowerCase() || 'zh';
      pane.classList.toggle('hl-wide-labels', lang !== 'zh');
      var reserved = document.createElement('div');
      reserved.className = 'hl-finder-reserve';
      reserved.setAttribute('aria-hidden','true');
      for (var n=0;n<7;n++) reserved.append(document.createElement('span'));
      pane.querySelector('.hl-scroll').before(reserved);
      return function finish(failed) {
        if (!failed) { reserved.remove(); return; }
        var note = document.createElement('div');
        note.className='hl-finder-error';
        note.setAttribute('role','status');
        note.textContent = ({en:'Only app search is available right now.',ja:'現在はアプリのみ検索できます。',ko:'현재는 앱만 검색할 수 있어요.'})[lang]
          || (locale==='zh-Hans'?'目前只能搜索 App':'目前只能搜尋 App');
        reserved.removeAttribute('aria-hidden');
        reserved.append(note);
      };
    }
    // Keep the actual Home document alive while its full-screen dialog
    // covers it. A quick reopen cancels the pending close notification.
    function coverHome(on) {
      var root = document.documentElement;
      if (root.hasAttribute('data-wos-home-library') === on) return;
      if (on) root.setAttribute('data-wos-home-library', '');
      else root.removeAttribute('data-wos-home-library');
      document.dispatchEvent(new Event('wos:home-library'));
    }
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
      pane.querySelector('.hl-finder-reserve')?.remove();
      build();
      var settle = W.live && reserveFilters();
      pane.inert = false; pane.hidden = false;
      pane.querySelector('.hl-scroll').scrollTop = 0;
      void pane.offsetWidth;
      pane.classList.add('on');
      coverHome(true);
      document.dispatchEvent(new Event('wos:library'));
      btn.setAttribute('aria-expanded', 'true');
      // 鍵盤開啟時可直接搜尋。觸控開啟時不主動叫出螢幕鍵盤。
      var input = pane.querySelector('input');
      if (e.detail === 0) input.focus({ preventScroll: true });
      if (settle) import('./finder/panel.mjs').then(function (mod) {
        if (!input.isConnected || !pane.classList.contains('on')) return;
        finder = mod.mount({W,pane,esc,visit});
        settle(false);
      }).catch(function () {
        if (input.isConnected && pane.classList.contains('on')) settle(true);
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
      hideTimer = setTimeout(function () { pane.hidden = true; coverHome(false); }, 320);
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
      var a = app(b.getAttribute('data-id')); if (!a) return;
      // 讓外殼在面板收合前取得正確的圖示位置。收合動效可與開窗同時進行。
      returnFocus = e.detail === 0;
      try { if (!a.href) inst.tapApp(b.getAttribute('data-id')); else if (W.go) W.go(a.href, b); else location.href = a.href; }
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
      // A centered focus/scroll request must move the app list alone. The
      // hidden Home canvas also overflows, and snapping it back a frame later
      // can put a different tile under a tap that is already on its way.
      'html[data-wos-home-library] .hroot{overflow:clip!important}',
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
.hl-filters,.hl-task-filters,.hl-finder-reserve{display:flex;gap:2px;margin-top:12px;flex:none;flex-wrap:wrap;overflow-x:auto;scrollbar-width:none}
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
.hl-finder-reserve{position:relative}
.hl-finder-reserve span{flex:1 0 auto;min-width:var(--hl-hit-size);height:var(--hl-hit-size);border-radius:14px;background:var(--wk-surface)}
.hl-finder-error{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font:500 13px/1.4 var(--wk-sans);background:var(--wk-bg1);color:var(--wk-ink-2)}
.hl-pane.hl-wide-labels :is(.hl-filters button,.hl-finder-reserve span){flex-basis:22%}
@media(max-width:365px){.hl-pane :is(.hl-filters button,.hl-finder-reserve span){flex-basis:22%}}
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
    document.head.appendChild(s);
  }
})();
