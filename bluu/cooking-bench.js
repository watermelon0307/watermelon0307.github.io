'use strict';
/* The food desk shares the atlas and freezer. Chips refer to atlas IDs.
   Editing slots does not reserve a real ingredient or edit a shopping list. */
(()=>{
 const C=BluuCounter,methods=C.methods,byId=Pantry.get;
 const names=ids=>ids.map(id=>byId(id).n).join('、');
 const palette=[
   ['stew','tomato','carrot','shiitake'],['bake','pumpkin','cheese','broccoli'],['serve','strawberry','blueberry','mint'],
   ['wok','bell','chicken','onion'],['steam','salmon','ginger','scallion'],['stew','brisket','daikon','tomato'],
   ['wok','tomato','egg','scallion'],['wok','broccoli','garlic','shiitake'],['steam','taro','pumpkin','sweetpotato'],
   ['serve','pineapple','mango','kiwi'],['steam','luffa','ginger','prawn'],['stew','cabbage','porkbelly','broth'],
   ['serve','tomato','cucumber','lettuce'],['wok','lotus','celery','carrot'],['bake','bread','tomato','cheese'],
   ['serve','banana','strawberry','milk'],['wok','asparagus','prawn','garlic'],['stew','napa','shiitake','glassnoodles'],
   ['steam','cornstarch','ribs','garlic'],['bake','potato','rosemary','onion'],['steam','abalone','ginger','garlic']
 ];
 const category=['全部','有庫存','已收藏',...new Set(Pantry.rows.map(d=>d.cat))];
 const canShow=ids=>!avoid({ing:ids.map(id=>({n:byId(id).n}))}).length;
 const picture=(id,cls='')=>greenhouse(byId(id),false,cls);
 const current={ids:[],method:'stew',q:'',group:0,slot:-1,prior:-1};
 const saved=()=>DB.pref('theaterFav',[]).filter(C.isKey).map(C.resolve).filter(Boolean).reverse();
 const clearSearch=()=>{current.q='';current.group=0;current.slot=-1};
 const fill=(ids,method)=>{
   current.ids=ids.slice(0,3);current.method=method;
   if(current.method==='serve'&&!current.ids.every(C.cool))current.method='stew'
 };
 const look=()=>current.ids.length?C.resolve(C.encode(current.method,current.ids)):null;
 function suggest(){
   // An explicit user action. Prefer their current choice, then pantry items.
   const fixed=current.ids.length===3?[]:current.ids;
   const stocked=new Set(DB.all('fridge').filter(x=>x.q>0&&(!x.exp||x.exp>=today())).map(x=>Pantry.find(x.n)?.id).filter(Boolean));
   const rows=palette.flatMap(([tech,...base],i)=>{
     const ids=[...new Set([...fixed,...base])].slice(0,3);
     if(tech==='serve'&&!ids.every(C.cool)||i===current.prior||!canShow(ids)||ids.join()===current.ids.join())return [];
     const grade=ids.reduce((p,id)=>p+2*Number(stocked.has(id))+4*Number(fixed.includes(id)&&base.includes(id)),0);
     return [{ids,tech,grade,i}]
   });
   if(!rows.length){toast('可以換一樣食材，再試一次');return}
   const best=Math.max(...rows.map(x=>x.grade)),list=rows.filter(x=>x.grade===best);
   const result=list[Math.floor(Math.random()*list.length)];
   current.prior=result.i;fill(result.ids,result.tech);current.slot=-1;
   refresh();toast(result.ids.every(id=>stocked.has(id))?'這一組都在冰箱裡':'布嚕配好一組囉')
 }
 function slot(id,k){
   const active=k===current.slot;
   if(!id)return h`<button class="benchBlank" data-a="benchPick:${k}" aria-label="選第 ${k+1} 樣食材">${ic('plus')}<span>選食材</span></button>`;
   const item=byId(id);
   return h`<div class="benchChoice"><button class="benchSwap" data-a="benchPick:${k}" aria-pressed="${String(active)}" aria-label="替換${item.n}">
     ${picture(id)}<b>${item.n}</b></button>
     <button class="benchMinus" data-a="benchRemove:${id}" aria-label="拿走${item.n}">${ic('x')}</button></div>`
 }
 function board(){
   const {method,ids}=current,d=look(),title=d?.title||'今天，換你掌廚';
   const warnings=avoid({ing:ids.map(id=>({n:byId(id).n}))});
   const cold=ids.every(C.cool);
   return h`<div class="benchHead"><div><small>BLUU COOKING STUDIO</small><h1>自由料理台</h1></div>
       <button data-a="benchSuggest">${ic('spark')}${ids.length===3?'換一組':'布嚕幫我配'}</button></div>
     <div class="benchTray" data-style="${method}">
       <div class="benchLine"><strong>${title}</strong><span>${ids.length} / 3</span></div>
       <div class="benchSlots">${[0,1,2].map(i=>slot(ids[i],i))}</div>
     </div>
     <div class="benchTypes" role="group" aria-label="料理方式">${C.names.map(id=>h`<button data-a="benchMethod:${id}" aria-pressed="${String(method===id)}" ${id==='serve'&&!cold?new Raw('disabled'):''}>${ic(methods[id].icon)}${methods[id].n}</button>`)}</div>
     ${!cold?h`<p class="benchHint">拌盤可選水果、生菜等圖鑑中的指定食材。</p>`:''}
     ${warnings.length?h`<aside class="foodWarning">選到你設定避開的${warnings.join('、')}。這裡只提供虛擬演出。</aside>`:''}
     <div class="benchWatch">${ids.length?h`<button class="benchClear" data-a="benchClear">清空</button>`:''}
       <button data-a="benchPlay" class="btn" ${!d?new Raw('disabled'):''}>${ic('play')}${!d?'先選 1 到 3 樣食材':Life.noGL?'查看料理分鏡':'看布嚕做菜'}${d?h`<small>${d.sec} 秒</small>`:''}</button>
     </div>
     <div class="benchFine">只演出虛擬料理，不扣庫存、不記錄飲食。請勿依照動畫判斷熟度或過敏風險。</div>`
 }
 function aisle(){
   const tokens=current.q.split(/\s+/).map(Pantry.key).filter(Boolean),group=category[current.group];
   const rows=Market.all.filter(d=>(!current.group||group==='有庫存'&&PantryStock.stock(d).length||group==='已收藏'&&Market.people(d).fav||group===d.cat)&&tokens.every(s=>d.terms.includes(s)));
   const target=current.ids[current.slot];
   return h`<div class="benchLine"><b>${target?'要把'+byId(target).n+'換成什麼？':current.ids.length===3?'已選滿，輕點托盤食材可替換':'挑選食材'}</b>
     ${target?h`<button data-a="benchPick:-1">取消替換</button>`:h`<small>${rows.length} 樣</small>`}</div>
     <div class="benchGrid">${rows.map(d=>{
       const i=current.ids.indexOf(d.id);
       return h`<button data-a="benchItem:${d.id}" aria-pressed="${String(i>=0)}">
       ${i>=0?h`<span>${ic('check')}</span>`:''}${greenhouse(d)}<b>${d.n}</b></button>`
     })}</div>
     ${rows.length?'':h`<div class="harvestEmpty">${picture('pumpkin')}<p>這裡還沒有符合的食材</p>${btn('benchAll','顯示所有食材','s sm')}</div>`}`
 }


 function favorites(){
   const list=saved();
   return list.length?h`<section class="benchSaved"><h3>收藏的組合</h3>${list.map(d=>h`<div class="benchRecipe">
      <button data-a="counterEdit:${d.id}"><span>${d.mix.ids.map(id=>picture(id))}</span>
      <b>${d.title}<small>${names(d.mix.ids)}</small></b></button>
      ${icoBtn('ctDish:'+d.id,'play','重播'+names(d.mix.ids))}
     </div>`)}</section>`:''
 }
 function menu(){
    return h`<div class="marketRow" id="benchMenu">${category.map((label,i)=>h`<button data-a="benchGroup:${i}" aria-pressed="${String(current.group===i)}">${label}</button>`)}</div>`
 }
 function refresh(full=true){
   const node=$('#benchAisle');if(!node)return;
   const active=document.activeElement?.dataset?.a;
   const y=node.scrollTop;
   if(full)$('#benchBoard').innerHTML=val(board());
   node.innerHTML=val(aisle());node.scrollTop=y;
   if(active)$$('[data-a]',$('#benchDesk')).find(el=>el.dataset.a===active)?.focus({preventScroll:true})
 }
 function resetAisle(){
   const input=$('#benchQ');if(!input)return;
   input.value=current.q;
   $$('#benchMenu button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===current.group)));
   refresh();$('#benchAisle').scrollTop=0
 }
 PAGES['kitchen-counter']=()=>h`<div id="benchDesk">
   <div class="marketSpread">${back('bk:kitchen','小廚房')}<button class="back" data-a="go:kitchen:market">${ic('book')}食材大全</button></div>
   <div class="benchSplit"><div class="benchLeft"><section id="benchBoard">${board()}</section>${favorites()}</div>
     <section class="benchProduce"><div class="marketSearch">${ic('search')}<input id="benchQ" type="search" data-i="benchSearch" value="${current.q}" placeholder="找食材、別名或分類" aria-label="搜尋料理台食材" autocomplete="off"></div>
     ${menu()}<div id="benchAisle">${aisle()}</div></section>
   </div></div>`;
 ACTS.counterEdit=key=>{
   const d=C.resolve(key);if(!d)return;
   fill(d.mix.ids,d.mix.method);clearSearch();
   UI.go('kitchen','counter','',{top:true})
 };
 ACTS.benchFrom=id=>{
   const item=byId(id);if(!item)return;
   const suggested=item.cat==='水果'?'serve':item.cat==='魚肉水產'?'steam':item.cat==='蔬菜'?'wok':'stew';
   fill([id],suggested);clearSearch();
   UI.go('kitchen','counter','',{top:true})
 };
 ACTS.benchPick=i=>{
   current.slot=(+i===current.slot||!current.ids[+i])?-1:+i;
   clearQuery();
   if(innerWidth<840&&+i>=0)$('#benchDesk .benchProduce')?.scrollIntoView({block:'start',behavior:Life.reduced()?'instant':'smooth'})
 };
 function clearQuery(){current.q='';current.group=0;resetAisle()}
 ACTS.benchRemove=id=>{
   current.ids=current.ids.filter(x=>x!==id);current.slot=-1;refresh()
 };
 ACTS.benchItem=id=>{
   if(!byId(id))return;
   const a=[...current.ids],n=a.indexOf(id);
   if(current.slot>=0){
     if(n>=0)[a[current.slot],a[n]]=[a[n],a[current.slot]];
     else a[current.slot]=id
   }else if(n>=0)a.splice(n,1);
   else if(a.length<3)a.push(id);
   else {toast('托盤已滿，輕點上方食材就能替換');return}
   const was=current.method;
   fill(a,was);current.slot=-1;refresh();
   if(was!==current.method)toast('這項食材不適用拌盤，已改為燉煮');
   else if(current.ids.length===3&&$('#benchBoard').getBoundingClientRect().top<0)window.scrollTo({top:0,behavior:Life.reduced()?'instant':'smooth'})
 };
 ACTS.benchMethod=k=>{
   if(!C.names.includes(k)||k==='serve'&&!current.ids.every(C.cool))return;
   current.method=k;refresh()
 };
 ACTS.benchClear=()=>{current.ids=[];current.slot=-1;refresh()};
 ACTS.benchGroup=i=>{current.group=+i;resetAisle()};
 ACTS.benchSearch=s=>{current.q=s;refresh(false);$('#benchAisle').scrollTop=0};
 ACTS.benchAll=clearQuery;
 ACTS.benchSuggest=suggest;
 ACTS.benchPlay=()=>{const d=look();if(d)UI.go('kitchen','theater',d.id,{top:true})};
 C.fromRecipe=r=>{
   if(avoid(r).length)return '';
   const key=C.link(r),d=C.resolve(key);
   return d?h`<button class="ctReturn benchFrom" data-a="counterEdit:${key}">${picture(d.icon)}
     <span><small>帶進自由料理台 · 獨立演出</small><b>${names(d.mix.ids)}</b></span>${ic('right')}</button>`:''
 };
 C.enter=()=>h`<button class="benchDoor" data-a="go:kitchen:counter">
   <span class="benchMini">${picture('carrot')}${picture('tomato')}${picture('broccoli')}</span>
   <span><small>BLUU COOKING STUDIO</small><strong>自由料理台</strong><b>選食材，和布嚕一起做菜</b></span>
   ${ic('right')}</button>`;
})();
