'use strict';
// Filter the entire catalogue before creating any DOM or fetching photos.
// Keep a different cursor for each shelf. Neither selection nor filters are health data.
const BluuCatalog=(()=>{
 const banks=new Map();
 // A heart already updates the shelf in-place. Suppress the queued full
 // repaint only during that exact synchronous commit, never on other writes.
 let patchKey=null;
 function saveHeart(sub,table,id,value){
   const previous=patchKey;
   try{
     if(UI.tab==='kitchen'&&UI.sub===sub)patchKey=table+'/'+id;
     return Health.save(table,id,value)
   }finally{patchKey=previous}
 }
 const boxes={journey:'#trResults',produce:'#marketResult',stock:'#fzResults',recipe:'#recipeResults'};
 const width=()=>innerWidth>=1080?2:innerWidth>=660?1:0;
 const flag=(name,on)=>on?new Raw(' '+name):'';
 const lengths={journey:[6,8,10],stock:[12,18,24],produce:[12,18,24],recipe:[8,12,16]};
 function slice(kind,items,filter,anchor=''){
   const cap=lengths[kind][width()];
   const stamp=JSON.stringify(filter);
   let st=banks.get(kind);
   if(!st||st.stamp!==stamp)st={stamp,page:0,cap};
   if(cap!==st.cap){st.page=Math.floor(st.page*st.cap/cap);st.cap=cap}
   if(anchor){
     const at=items.findIndex(x=>x.id===anchor);
     if(at!==-1)st.page=Math.floor(at/cap)
   }
   const pages=Math.ceil(items.length/cap);
   st.page=Math.max(0,Math.min(st.page,pages-1));st.pages=pages;
   // Only a cursor survives a turn. Never cache food matches or stock.
   st.total=items.length;st.visit=UI.visit;st.db=DB.revision;st.date=today();
   banks.set(kind,st);
   const start=st.page*cap;
   const list=items.slice(start,start+cap);
   const pager=position=>{
     if(pages<2)return '';
     const n=st.page+1;
     return h`<div class="catalogPages ${position}" role="group" aria-label="${kind==='recipe'?'食譜':kind==='journey'?'旅行':'食材'}頁碼">
       <button data-a="catalogTurn:${kind}:-1" aria-label="上一頁"${flag('disabled',n===1)}>${ic('left')}</button>
       ${pages>80?h`<label class="catalogNumber"><input type="number" min="1" max="${pages}" inputmode="numeric" value="${n}" aria-label="前往頁碼" data-c="catalogJump:${kind}"><span> / ${pages}</span></label>`:h`<label><span aria-live="polite">${n} / ${pages}</span>
        <select data-c="catalogPage:${kind}" aria-label="選擇頁碼">
         ${Array.from({length:pages},(_,i)=>h`<option value="${i}"${flag('selected',n===i+1)}>第 ${i+1} 頁</option>`)}
        </select></label>`}
       <button data-a="catalogTurn:${kind}:1" aria-label="下一頁"${flag('disabled',n===pages)}>${ic('right')}</button>
     </div>`
   };
   return {list,pager,flip:pages>1?kind:''}
 }
 // While paging a fixed selection, update just the tiles. Re-check the
 // current list and fall back to the complete view on any data or size change.
 function replaceTiles(kind,box,st){
   if(!['recipe','produce'].includes(kind)||st.visit!==UI.visit||st.db!==DB.revision||
      st.date!==today()||st.cap!==lengths[kind][width()])return false;
   const grid=box?.querySelector('[data-shelf="'+kind+'"]'),bars=box&&$$('.catalogPages',box);
   if(!grid||bars.length!==2)return false;
   const rows=kind==='recipe'?selectRecipes().list:Market.choices();
   if(rows.length!==st.total)return false;
   const i=st.page*st.cap,part=rows.slice(i,i+st.cap);
   grid.innerHTML=val(kind==='recipe'?recList(part):Market.tiles(part));
   for(const bar of bars){
      bar.firstElementChild.disabled=!i;
      bar.lastElementChild.disabled=st.page+1===st.pages;
      const el=$('select,input',bar);
      if(el.tagName==='SELECT'){
        el.selectedIndex=st.page;
        $('span',bar).textContent=(st.page+1)+' / '+st.pages
      }else el.value=String(st.page+1)
   }
   if(kind==='recipe')fillPhotos();
   return true
 }
 function turn(kind,page,gesture=false){
    const st=banks.get(kind);
    if(!st||!Number.isInteger(page)||page<0||page>=st.pages||page===st.page)return;
    if(kind==='journey'?(UI.tab!=='travel'||UI.sub||!$('#trResults')):(UI.tab!=='kitchen'||({produce:'market',stock:'fridge',recipe:'recipes'})[kind]!==UI.sub))return;
    const dir=Math.sign(page-st.page),box=$(boxes[kind]);
    if(!box)return;
    st.page=page;
    if(!replaceTiles(kind,box,st)){
      if(kind==='journey')BluuJournal.repaint();else if(kind==='produce')Market.repaint();else if(kind==='stock')Fz.refresh();else renderRecipes()
    }
    const line=box.querySelector('.catalogPages.top');
    if(!gesture)line?.querySelector('select,input')?.focus({preventScroll:true});
    if(!gesture||box.getBoundingClientRect().top<0)box.scrollIntoView({block:'start',behavior:'instant'});
    if(!Life.reduced()&&!document.body.classList.contains('low')){
      for(const el of $$('[data-shelf="'+kind+'"]',box))el.animate?.([{translate:dir*12+'px 0',opacity:.65},{translate:'0 0',opacity:1}],{duration:195,easing:'ease-out'})
    }
 }
 ACTS.catalogJump=(v,kind,input)=>{
   const st=banks.get(kind);if(!st)return;
   const n=Number(v);
   if(Number.isInteger(n)&&n>0&&n<=st.pages)turn(kind,n-1);
   else{input.value=st.page+1;toast('請輸入 1 到 '+st.pages+' 的頁碼')}
 };
 document.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&!e.isComposing&&e.target.matches?.('.catalogNumber input')){e.preventDefault();e.target.blur()}
 });
 ACTS.catalogTurn=(kind,dir)=>turn(kind,(banks.get(kind)?.page||0)+Number(dir));
 ACTS.catalogPage=(value,kind)=>turn(kind,Number(value));

 const clean=()=>({limit:'',difficulty:'',tool:'',meal:'',stock:'',taste:'',contains:'',omit:''});
 let filters=clean();
 const normalize=s=>String(s??'').normalize('NFKC').trim().toLowerCase();
 const tokens=s=>[...new Set(normalize(s).split(/[\s,，、;；]+/).filter(Boolean))];
 const terms=s=>tokens(s).map(word=>({word,id:window.BluuPantry?.find(word)?.id}));
 const active=()=>Object.values(filters).filter(Boolean).length;
 const mealTags=['早餐','便當','點心','一人食','家庭','宿舍'];
 const tastes=['酸甜','清爽','辛香','濃郁','甘甜'];
 const words=[/糖醋|酸甜|檸檬|鳳梨|醋|梅子/,/清爽|清蒸|涼拌|沙拉|清湯/,/辣|胡椒|咖哩|香料|孜然|辣醬|辣椒/,/濃郁|起司|奶油|椰奶|芝麻醬|味噌/,/蜂蜜|黑糖|楓糖|香蕉|巧克力|芒果/];
 const match=(ingredients,ids,t)=>ingredients.some(n=>n.includes(t.word))||!!t.id&&ids.has(t.id);
 const shelfNames=new WeakMap();
 let sorting='';
 function indexRecipe(r){
    let v=shelfNames.get(r);
    if(!v){
      const names=(r.ing||[]).map(i=>normalize(i.n));
      const text=normalize([r.n,r.cu,...(r.topics||[]),...names].join(' '));
      v={names,text,ids:new Set(names.map(n=>window.BluuPantry?.find(n)?.id).filter(Boolean))};
      shelfNames.set(r,v)
    }
    return v
 }
 function selectRecipes(options=filters){
   const filters=options;
   const fav=DB.pref('favr',[]),all=allRecipes(),safe=all.filter(r=>!avoid(r).length);
   const inc=terms(filters.contains),exc=terms(filters.omit),q=terms(K.q);
   const tone=tastes.indexOf(filters.taste);
   let list=safe.filter(r=>{
     if(K.cu==='收藏'?!fav.includes(r.id):K.cu==='我的'?!r.own:K.cu&&K.cu!==r.cu)return false;
     const topic=r.topics||[];
     if(K.tp&&!(K.tp==='當季'?inSeason(r):topic.includes(K.tp)))return false;
     if(filters.limit&&!(r.min>0&&r.min<=Number(filters.limit)))return false;
     if(filters.difficulty&&Number(filters.difficulty)!==Number(r.lv))return false;
     if(filters.tool&&!r.tools?.includes(filters.tool))return false;
     if(filters.meal&&!topic.includes(filters.meal))return false;
     const {names,text,ids}=indexRecipe(r);
     if(tone>=0&&!words[tone].test(text))return false;
     if(inc.length||exc.length||q.length){
       if(!inc.every(t=>match(names,ids,t))||exc.some(t=>match(names,ids,t)))return false;
       if(!q.every(t=>text.includes(t.word)||match(names,ids,t)))return false;
     }
     if(filters.stock){
       const total=needs(r).length,hits=haveN(r);
       if(!hits||filters.stock==='all'&&total!==hits)return false
     }
     return true
   });
   if(sorting==='min')list.sort((a,b)=>(a.min||Infinity)-(b.min||Infinity));
   if(sorting==='lv')list.sort((a,b)=>(a.lv||Infinity)-(b.lv||Infinity)||(a.min||Infinity)-(b.min||Infinity));
   if(K.fr){
     const near=fridgeIndex().nearKeys;
     list=list.map(r=>[r,haveN(r)/(needs(r).length||1)+(hasSoon(r,near) ? 0.15 : 0)])
              .sort((a,b)=>b[1]-a[1]).map(x=>x[0])
   }
   return {list,hidden:all.length-safe.length};
 }
 function recipeResults(){
   const {list,hidden}=selectRecipes(),tp=TOPIC.find(t=>t[0]===K.tp);
   const {list:visible,pager,flip}=slice('recipe',list,[K.cu,K.tp,K.q,K.fr,sorting,filters,DB.pref('allergy',[])]);
   const reset=!!(K.cu||K.tp||K.q||K.fr||active());
   return h`<div class="catalogSummary"><span role="status">共 ${list.length} 道</span>${reset?h`<button data-a="recipeReset" aria-label="清除篩選">清除</button>`:''}${pager('top')}</div>
    ${hidden?h`<button class="cookCaution" data-a="diet">${ic('info')}已依過敏設定隱藏 ${hidden} 道 ${ic('right')}</button>`:''}
    ${tp?h`<p class="note">${tp[2]}</p>`:''}
    <div class="grid2 rs" id="rl" data-shelf="${flip}">${recList(visible)}</div>${pager('bottom')}
    ${list.length?'':h`<div class="catalogEmpty">${img('s_think')}<h3>沒有符合的食譜</h3>
     ${btn('go:kitchen:chef','問小廚師','sm','spark')}</div>`}`
 }
 function renderRecipes(){
    const box=$('#recipeResults');if(box){box.innerHTML=val(recipeResults());fillPhotos()}
 }
 const pick=(name,label,rows)=>h`<label>${label}<select class="in" name="${name}"><option value="">不限</option>
   ${rows.map(row=>{
     const [k,n]=Array.isArray(row)?row:[row,row];
     return h`<option value="${k}"${flag('selected',filters[name]===k)}>${n}</option>`
   })}</select></label>`;
 function liveCount(){
   const owner=$('#recipeFind'),label=$('#rvShow');
   if(!owner||!label)return;
   const count=selectRecipes(Object.fromEntries(new FormData(owner))).list.length;
   label.textContent=count?'查看 '+count+' 道':'查看結果 · 0 道'
 }
 ACTS.recipeFilters=()=>Sheet.open({title:'篩選食譜',
   capture(){this.previous=$('#recipeFind')},
   after(){
     const form=$('#recipeFind');
     if(this.previous){form.replaceWith(this.previous);this.previous=null}
     else form.addEventListener('input',liveCount);
     liveCount()
   },body:()=>h`<form id="recipeFind" class="recipeFind" data-s="recipeApply">
    <label>需要的食材<input class="in" name="contains" maxlength="120" placeholder="番茄、雞蛋" value="${filters.contains}"></label>
    <label>排除的食材<input class="in" name="omit" maxlength="120" placeholder="例如洋蔥" value="${filters.omit}"></label>
    <small>多種食材用頓號或空格分開</small>
    <div class="recipePairs">
      ${pick('limit','料理時間',[10,15,20,30,45,60].map(n=>[String(n),n+' 分內']))}
      ${pick('difficulty','難度',[['1','簡單'],['2','一般'],['3','進階']])}
      ${pick('tool','用到的廚具',[...new Set(allRecipes().flatMap(r=>r.tools||[]))].filter(Boolean))}
      ${pick('meal','用餐情境',mealTags)}
      ${pick('taste','口味線索',tastes)}
      ${pick('stock','冰箱食材',[['any','有部分'],['all','種類齊全']])}
    </div>
    <small>口味依菜名和食材篩選</small>
    <small>庫存只比對種類，不含常備調料</small>
    <button type="button" class="cookCaution" data-a="diet">${ic('info')}過敏原設定 ${ic('right')}</button>
    <small>請另核對包裝和交叉接觸風險</small>
  </form>`,foot:()=>h`${btn('recipeDefaults','重設','s')}<button type="submit" id="rvShow" class="btn wide" form="recipeFind">查看食譜</button>`});
 ACTS.recipeDefaults=()=>{const f=$('#recipeFind');if(f)for(const k of Object.keys(clean()))f.elements[k].value='';liveCount()};
 ACTS.recipeApply=values=>{
   const data=clean();
   for(const k of Object.keys(data))data[k]=String(values[k]||'').trim();
   filters=data;Sheet.close();UI.render()
 };
 ACTS.recipeReset=()=>{filters=clean();Object.assign(K,{q:'',cu:'',tp:'',fr:false});UI.render()};
 ACTS.rq=v=>{K.q=v;renderRecipes()};
 ACTS.rvOrder=k=>{sorting=['min','lv'].includes(k)?k:'';renderRecipes()};
 document.addEventListener('keydown',e=>{
   if(e.target?.id!=='rq'||UI.sub!=='recipes'||Sheet.top()||e.key!=='Enter'||e.defaultPrevented||e.keyCode===229||e.isComposing)return;
   e.preventDefault();$('#rl .rec')?.focus()
 });
 // Keep both rails and the search field mounted. Replacing the whole page
 // would discard the other rail's scroll position, caret and keyboard focus.
 function reveal(button,initial){
    if(!button||!button.parentElement||initial&&!button.previousElementSibling)return;
    const bar=button.parentElement;
    BluuView.reveal(bar,button,'edge');
    if(initial)return;
    const a=button.getBoundingClientRect(),b=bar.getBoundingClientRect();
    if(a.right>b.right-2)bar.scrollLeft+=a.right-b.right+18;
    else if(a.left<b.left+2)bar.scrollLeft-=b.left-a.left+18
 }
 function choose(group,action){
   let current;
   for(const b of group){
     const on=b.dataset.a===action;
     if(on)current=b;
     if(b.getAttribute('aria-pressed')!==String(on))b.setAttribute('aria-pressed',String(on))
   }
   return current
 }
 function filter(id,action){
   const bar=$('.recipeShelf');
   if(!bar)return;
   const on=choose($$('button[data-a^="'+id+'"]',bar),action);
   if(on)reveal(on);
   renderRecipes()
 }
 ACTS.rcu=c=>{K.cu=typeof c==='string'?c:'';filter('rcu:','rcu:'+K.cu)};
 ACTS.rtp=t=>{K.tp=K.tp===t?'':t;filter('rtp:',K.tp?'rtp:'+K.tp:'')};
 ACTS.rfr=()=>{K.fr=!K.fr;filter('rfr',K.fr?'rfr':'')};
 function recipes(){
   return h`<div class="recipeShelf">
    <div class="marketSpread">${back('bk:kitchen','小廚房')}
      <button class="shelfFilter" data-a="recipeFilters" aria-label="篩選食譜">${ic('tune')}篩選${active()?h`<span>${active()}</span>`:''}</button>
    </div>
    <div class="rvHeading"><h1>食譜</h1><label>${ic('list')}<select data-c="rvOrder" aria-label="食譜排序">
     ${[['','推薦順序'],['min','時間最短'],['lv','簡單優先']].map(([k,v])=>h`<option value="${k}"${flag('selected',k===sorting)}>${v}</option>`)}
    </select></label></div>
    <div class="ask"><label class="sr" for="rq">搜尋食譜或食材</label>
      <input id="rq" type="search" data-i="rq" value="${K.q}" placeholder="食譜或食材" autocomplete="off" enterkeyhint="search">${ic('search')}</div>
    <div class="chips x">${chip('rcu:','全部',!K.cu)}${chip('rcu:收藏','收藏',K.cu==='收藏')}${DB.all('mine').length?chip('rcu:我的','我的',K.cu==='我的'):''}
      ${CUISINE.map(c=>chip('rcu:'+c,c,K.cu===c))}</div>
    <div class="chips x">${chip('rfr','庫存優先',K.fr)}${TOPIC.map(t=>chip('rtp:'+t[0],t[1],K.tp===t[0]))}</div>
    ${active()?h`<div class="filterSummary">${Object.entries(filters).filter(([,v])=>v).map(([key,v])=>h`<button data-a="recipeClear:${key}">${key==='limit'?v+' 分內':key==='difficulty'?['','簡單','一般','進階'][v]:key==='contains'?'有 '+v:key==='omit'?'無 '+v:key==='stock'?v==='all'?'庫存種類齊全':'有庫存':v}${ic('x')}</button>`)}</div>`:''}
    <div id="recipeResults">${recipeResults()}</div></div>`
 }
 ACTS.recipeClear=k=>{if(Object.hasOwn(filters,k)){filters[k]='';UI.render()}};
 function revealChips(){
   if(UI.sub==='market'){
     if(Market.cat!=='全部')reveal($('#marketFilter [aria-pressed=true]'),true);
     return
   }
   if(K.cu||K.tp)for(const selected of $$('.recipeShelf .chips [data-a^="rcu:"][aria-pressed=true],.recipeShelf .chips [data-a^="rtp:"][aria-pressed=true]'))reveal(selected,true)
 }
 const flip=(kind,step,gesture=true)=>turn(kind,(banks.get(kind)?.page||0)+step,gesture);
 return {slice,recipes,revealChips,choose,reveal,renderRecipes,flip,saveHeart,painted:key=>patchKey!==null&&key===patchKey}
})();
