'use strict';
/* Food, cooking and pet galleries share the existing WebGL canvas. A route owns
   the stage for one visit, including when the page is restored from history. */
Object.assign(IC,{duo:'<rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="16" rx="2"/><path d="M6 15h1m10-5h1"/>'});
const BluuShowcase=window.BluuShowcase={
 live:null,pages:new Map(),points:new Map(),
 page(){if(UI.waiting)return null;const view=this.pages.get(UI.tab+'-'+UI.sub);return view?.available&&!view.available()?null:view},
 overlay(){
   const p=this.page();if(!p)return;
   if(this.live===p&&Stage.ok&&!Stage.running)Stage.schedule();
   $('#hud').replaceChildren();
   $('#sceneUI').innerHTML=val(p.overlay());
   if(Life.noGL)p.onPaper?.();
   $('#stage').setAttribute('aria-label',p.label());$('#gl').setAttribute('aria-label',p.label())
 },
 mount(){
   const p=this.page();if(!p||!Stage.ok)return;
   // A local edit can rebuild the panel while a paused 3D view is idle.
   if(this.live===p){p.rebind?.();return}
   this.live=p;
   Stage.size();p.mount()
 },
 leave(){
   const p=this.live;if(!p)return;
   this.live=null;this.points.clear();this.down=null;
   p.leave?.();BluuStudio.fit=1;BluuStudio.exit();
   $('#stage').setAttribute('aria-label','布嚕的 3D 小屋');
   $('#gl').setAttribute('aria-label','藍色小狗布嚕，可以點他、摸頭或點家具');
   if(Stage.ok)Stage.env(true)
 },
 gesture(){
   const cv=$('#gl'),P=this.points,span=()=>{
     const [a,b]=P.values();return [Math.hypot(b.x-a.x,b.y-a.y)||1,Math.atan2(b.y-a.y,b.x-a.x)]
   };
   const on=(type,fn)=>cv.addEventListener(type,e=>{
     if(!this.page())return;
     if(this.page().customGesture)return;
     e.stopImmediatePropagation();if(e.cancelable)e.preventDefault();
     if(this.live)fn(e)
   },{capture:true,passive:false});
   on('pointerdown',e=>{
     cv.setPointerCapture(e.pointerId);if(this.live.enlarged)this.live.drag?.();
     P.set(e.pointerId,{x:e.clientX,y:e.clientY});
     this.down=P.size===1?{x:e.clientX,y:e.clientY,t:performance.now()}:null
   });
   on('pointermove',e=>{
     const p=P.get(e.pointerId);if(!p)return;
     const prev=P.size===2?span():null,dx=e.clientX-p.x,dy=e.clientY-p.y;
     p.x=e.clientX;p.y=e.clientY;
     if(prev){const cur=span();BluuStudio.zoom(W.zmT*prev[0]/cur[0]);W.orbit.ty-=wrapAng(cur[1]-prev[1])}
     else if(P.size===1){W.orbit.ty-=dx*.012;W.orbit.tp=BluuStudio.floating?clamp(W.orbit.tp+dy*.009,-1.79,1.20):clamp(W.orbit.tp+dy*.009,-.54,.984)}
     W.orbit.idle=0;this.live.drag?.()
   });
   for(let type of ['pointerup','pointercancel','lostpointercapture'])on(type,e=>{
     P.delete(e.pointerId);const a=this.down;this.down=null;
     if(type==='pointerup'&&a&&Math.hypot(a.x-e.clientX,a.y-e.clientY)<6&&performance.now()-a.t<680){
       if(this.live.click)this.live.click(e);else W.orbit.ty+=piTurn;
     }
   });
   const piTurn=Math.PI*.42;
   on('wheel',e=>{if(this.live.enlarged)this.live.drag?.();BluuStudio.zoom(W.zmT*Math.exp(clamp(e.deltaY,-120,120)*.0018))})
 }
};
BluuShowcase.gesture();
Object.assign(IC,{
 macro:'<path d="M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4"/><circle cx="12" cy="12" r="4"/>',
 harvest:'<path d="M20 4C8 3 3 9 5 16c7 4 16 0 15-12Z"/><path d="m3 21 8-8 4-4M10 14h5M11 13V9"/>',
 turntable:'<path d="M4 7a11 5 0 1 1-1 10M4 7v5h5M9 3h6v4H9Z"/>',
 pantryBag:'<path d="M4 8h16l-1 13H5L4 8Zm5 1V6a3 3 0 1 1 6 0v3"/>',
 produceCube:'<path d="M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10"/>'
});
function greenhouse(d,photo=false,cls='',eager=false){
 return h`<img class="${cls}" src="${bluuAsset(Pantry.picture(d.id,photo))}" alt="${d.n}${photo?'實拍':'立體圖示'}" loading="${eager?'eager':'lazy'}" decoding="async" draggable="false">`
}
const PantryStock={
 personal:d=>DB.get('produce',d.id)||{},
 stock:d=>fridgeIndex().stock.get('id:'+d.id)?.slice()||[],
 log:(()=>{
   const byId=new Map();let stamp=-1;
   return d=>{
     const v=DB.version('flow');
     if(stamp!==v){
       byId.clear();
       for(const x of DB.all('flow').sort((a,b)=>b.d.localeCompare(a.d)||(b.at||0)-(a.at||0))){
         const id=Pantry.find(x.n)?.id;if(!id)continue;
         if(!byId.has(id))byId.set(id,[]);
         byId.get(id).push(x)
       }
       stamp=v
     }
     return byId.get(d.id)?.slice()||[]
   }
 })(),
 adjust(f,q){return {q,weight:f.weight>0&&f.q>0?+(f.weight*q/f.q).toFixed(2):null}},
 weight(f){return f.weight>0&&f.u!=='g'?' · '+Number(f.weight)+' g':''},
 price(f){return f.price==null?'':({TWD:'NT$',CNY:'CN¥',JPY:'JP¥',USD:'US$'}[f.currency]||'')+Number(f.price).toLocaleString('zh-TW',{maximumFractionDigits:2})},
 zone:f=>f.z==='乾貨'?'常溫櫃':f.z,
 select(name,list,current){
   return h`<select class="in" name="${name}">${list.map(x=>{
      const [v,n]=Array.isArray(x)?x:[x,x];
      return h`<option value="${v}" ${v===current?new Raw('selected'):''}>${n}</option>`
   })}</select>`
 },
 sum(list){
   const byUnit=new Map();
   for(let e of list)byUnit.set(e.u,(byUnit.get(e.u)||0)+Number(e.q));
   return [...byUnit].map(([u,q])=>nq(+q.toFixed(3),u)).join('、')
 }
};
const Market={
 traits(values){
   return h`<span class="foodTraits">${values.map(v=>h`<span>${v}</span>`)}</span>`
 },
 description(text){
   return text?.length>20&&text.includes('、')?this.traits(text.split('、')):text
 },
 descriptors(d){
   // Use the authored physical features. Keep punctuation inside ranges and names.
   const units=d.look.split(/[、，。；]/u).filter(Boolean);
   return this.traits(units)
 },
 q:'',cat:'全部',kind:'',tab:0,real:false,detailPhoto:false,study:0,back:'market',enlarged:false,spin:false,
 featured:'tomato broccoli strawberry carrot egg milk cheese bread salmon shiitake pumpkin mint'.split(' '),
 groups:['全部','蔬菜','水果','藻類','日常食材','魚肉水產','已收藏','有庫存','調味料','穀物雜糧','堅果種子','香草'],
 get food(){return Pantry.get(UI.arg)||Pantry.get('tomato')},
 label(){
   if(PrepStudy.active)return this.food.n+'備料，拖曳旋轉，點選查看';
   const d=this.food,m=window.BluuCutGuide.table[d.id];
   return d.n+(this.detailPhoto||Life.noGL?'・實拍照片':(this.study===1?'・'+m.section:this.study===2?'・'+m.slice:'')+'，拖曳旋轉，雙指縮放')
 },
 pose(){return this.study?HarvestCuts.pose(this.food.id,this.study):Harvest.pose(this.food.id)},
 observation(d){
   if(!this.study||this.detailPhoto||Life.noGL)return '';
   const m=window.BluuCutGuide.table[d.id],cut=this.study===2;
   return h`<div class="cutNote">${ic('harvest')}<p><b>${cut?m.slice:m.section}</b>${cut?m.cut:m.hint}</p>${cut?PrepStudy.entry(d.id):''}</div>`
 },
 inspect(value){
   if(![-1,0,1,2].includes(value)||!this.food)return;
   if(PrepStudy.active)PrepStudy.close();
   const needsMesh=value>=0&&this.study!==value;
   FoodLens.clear();
   const active=$('#sceneUI').contains(document.activeElement)&&document.activeElement?.dataset?.a;
   this.spin=false;
   this.detailPhoto=value<0;
   if(!this.detailPhoto)this.study=value;
   if(Stage.ok&&needsMesh)this.mount();
   this.dirty=true;BluuShowcase.overlay();
   if(active)$('#sceneUI [data-a="'+active+'"]')?.focus({preventScroll:true});
   const info=$('#foodStudy');
   if(info)info.innerHTML=val(this.observation(this.food))
 },
 tone(d){
   if(d.cat==='水果')return ['#fff0e3','#fae7ea','#e9e6f7','#fff1d1'][Number(d.no)%4];
   if(d.cat==='藻類')return '#dff0f4';
   if(d.cat==='蔬菜')return ['葉菜類','莖菜類','芽菜類','花菜類'].includes(d.kind)?'#e5f1df':'#ffecd7';
   return '#e5eefb'
 },
 people(d){return PantryStock.personal(d)},
 languages:{en:'英文',ja:'日文',ko:'韓文',kind:'細分類'},
 orders:{match:'推薦順序',serial:'食材編號',name:'名稱順序',date:'標示效期'},
 order:'match',onlyStock:false,onlyFav:false,
 get lang(){const v=DB.pref('produceCaption','en');return Object.hasOwn(this.languages,v)?v:'en'},
 get all(){
   if(!this.starter||this.rowCount!==Pantry.rows.length){
      const id=new Set(this.featured);
      this.rowCount=Pantry.rows.length;
      this.starter=[...this.featured.map(Pantry.get).filter(Boolean),...Pantry.rows.filter(x=>!id.has(x.id))];
      this.direct=new Map(this.starter.map(x=>[x.id,[x.n,x.en,x.ja,x.ko,x.no,'ING.'+x.no,x.id,...x.alias].map(Pantry.key)]))
   }
   return this.starter
 },
 choices(){
   const cat=this.cat,kind=this.kind,terms=Pantry.key(this.q).replace(/^ing[.]?(?=\d{3}$)/,'');
   const tokens=/^\d{3}$/.test(terms)?[terms]:this.q.trim().split(/[\s，、,]+/).map(Pantry.key).filter(Boolean);
   const scores=new Map(),dates=new Map(),due=this.order==='date';
   const rows=this.all.filter(x=>{
     if(!SeasonGuide.contains(x)||kind&&x.kind!==kind)return false;
     if(!['全部','已收藏','有庫存'].includes(cat)&&x.cat!==cat)return false;
     if((cat==='已收藏'||this.onlyFav)&&!this.people(x).fav)return false;
     if(cat==='有庫存'||this.onlyStock||due){
       const stock=PantryStock.stock(x).filter(f=>+f.q>0);
       if((cat==='有庫存'||this.onlyStock)&&!stock.length)return false;
       if(due)dates.set(x.id,stock.reduce((v,f)=>f.exp&&f.exp<v?f.exp:v,stock.length?'9999-12-31':'~'))
     }
     if(tokens.length){
       const labels=this.direct.get(x.id);
       const score=labels.includes(terms)?0:tokens.every(t=>labels.some(m=>m.includes(t)))?1:2;
       if(score===2&&!tokens.every(t=>x.terms.includes(t)))return false;
       scores.set(x.id,score)
     }
     return true
   });
   if(this.order==='serial')rows.sort((a,b)=>+a.no-Number(b.no));
   else if(this.order==='name'){
     const cmp=new Intl.Collator('zh-Hant',{numeric:true});
     rows.sort((a,b)=>cmp.compare(a.n,b.n))
   }
   else if(due)rows.sort((a,b)=>dates.get(a.id)<dates.get(b.id)?-1:dates.get(a.id)===dates.get(b.id)?0:1);
   else if(tokens.length)rows.sort((a,b)=>scores.get(a.id)-scores.get(b.id));
   return rows
 },
 settings(){
   const opt={marketView:true,title:'圖鑑顯示',lang:this.lang,order:this.order,stock:this.onlyStock,fav:this.onlyFav,
     body:()=>h`<div class="mkOptions">
        <h3>食材副標</h3><div class="alSort">${Object.entries(this.languages).map(([id,n])=>shelfTab('mkChange:lang:'+id,n,opt.lang===id,opt.lang===id?'check':''))}</div>
        <h3>排序</h3><div class="alSort">${Object.entries(this.orders).map(([id,n])=>shelfTab('mkChange:order:'+id,n,opt.order===id,opt.order===id?'check':''))}</div>
        <h3>顯示範圍</h3><div class="alSort">
          ${shelfTab('mkChange:stock','只看有庫存',opt.stock,'pantryBag')}
          ${shelfTab('mkChange:fav','只看已收藏',opt.fav,'heart')}
        </div>
        <p class="note">副標偏好會保存到下次開啟</p>
      </div>`,
     foot:()=>btn('mkApply','套用','wide','check')
   };Sheet.open(opt)
 },
 render(){
   return h`<div class="marketBook">
   <div class="marketSpread duoEntry">${back('bk:kitchen','小廚房')}<button class="back" data-a="duoOpen">${ic('duo')}並排看</button><button class="back" data-a="go:kitchen:fridge">${ic('pantryBag')}我的冰箱</button></div>
   <div id="marketSeasons">${SeasonGuide.header()}</div>
   <div class="marketSearch">${ic('search')}<input id="ms" type="search" aria-label="搜尋食材" placeholder="名稱、別名或料理" value="${this.q}" data-i="marketSearch" maxlength="100" enterkeyhint="search" autocomplete="off">
   <button data-a="mkClearText" aria-label="清除關鍵字" ${this.q?'':new Raw('hidden')}>${ic('x')}</button>
   ${icoBtn('marketKinds','tune',this.kind?'已篩選 '+this.kind:'細分類篩選',this.kind?'hasFilter':'')}</div>
   <div class="marketRow" id="marketFilter">${this.filters()}</div>
   <div id="marketResult">${this.results()}</div>
   <button class="marketLink" data-a="recipePantry">${ic('book')}其他食譜食材 ${ic('right')}</button>
   </div>`
 },
 filters(){return this.groups.map((n,i)=>h`<button data-a="marketCat:${i}" aria-pressed="${this.cat===n?'true':'false'}">${n==='已收藏'?ic('heart'):''}${n}</button>`)},
 results(){
   const a=this.choices();
   const page=BluuCatalog.slice('produce',a,[this.cat,this.kind,this.q,SeasonGuide.season,SeasonGuide.local,this.order,this.onlyStock,this.onlyFav]);
   const at=this.lang;
   return h`<div class="mkBar"><div class="marketSpread resultLabel">
   <button data-a="mkOptions" aria-haspopup="dialog" aria-label="圖鑑顯示與排序">${ic('list')}<span role="status">${a.length} 種</span> · ${this.languages[at]}${ic('down')}</button>
   <div class="marketToggle">${['立體','實拍'].map((s,i)=>h`<button data-a="marketPhoto:${i}" aria-pressed="${this.real===!!i?'true':'false'}">${ic(i?'photo':'produceCube')}${s}</button>`)}</div></div>
   ${page.pager('top')}</div>
   ${this.kind||this.order!=='match'||this.onlyStock||this.onlyFav?h`<div class="mkActive">
   ${this.kind?h`<button data-a="marketKind:">${this.kind} ${ic('x')}</button>`:''}
   ${this.order!=='match'?h`<button data-a="mkOff:order">${this.orders[this.order]} ${ic('x')}</button>`:''}
   ${this.onlyStock?h`<button data-a="mkOff:stock">有庫存 ${ic('x')}</button>`:''}
   ${this.onlyFav?h`<button data-a="mkOff:fav">已收藏 ${ic('x')}</button>`:''}</div>`:''}
   ${a.length?h`<div class="produceTiles ${this.real?'photos':''}" data-shelf="${page.flip}">${this.tiles(page.list)}</div>${page.pager('bottom')}`:
   h`<div class="harvestEmpty">${greenhouse(Pantry.get('carrot'))}
     <h3>${this.cat==='已收藏'&&!this.q?'收藏第一樣食材':this.cat==='有庫存'&&!this.q?'冰箱裡還沒有這些食材':'沒找到符合的食材'}</h3>
     ${btn('marketClear','看全部食材','s sm')}</div>`}`
 },
 tiles(list){const at=this.lang;return list.map((d,i)=>this.tile(d,i<(innerWidth>=660?12:6),at))},
 tile(d,eager=false,lang=this.lang){
   const own=this.people(d),stock=PantryStock.stock(d);
   return h`<article class="produceTile" style="--produce:${this.tone(d)}">
     <button data-a="foodOpen:${d.id}" aria-label="查看${d.n}"><span class="produceArt">${greenhouse(d,this.real,'',eager)}${stock.length?h`<span>${ic('pantryBag')}${PantryStock.sum(stock)}</span>`:''}</span>
     <b>${d.n}</b><small lang="${lang==='kind'?'zh-Hant':lang}" title="${d[lang]}">${d[lang]}</small>${this.order==='date'&&stock.some(f=>f.exp)?h`<small class="mkExpiry">效期 ${stock.map(f=>f.exp).filter(Boolean).sort()[0]}</small>`:''}${SeasonGuide.note(d)}</button>
     ${this.heart(d,own.fav)}</article>`
 },
 heart(d,on){return h`<button class="foodHeart" aria-label="${on?'取消收藏':'收藏'}${d.n}" aria-pressed="${on?'true':'false'}" data-a="foodFav:${d.id}">${ic('heart')}</button>`},
 repaint(){
   if(!$('#marketResult'))return;
   const bar=$('#marketFilter'),active='marketCat:'+this.groups.indexOf(this.cat);
   if($('[aria-pressed=true]',bar)?.dataset.a!==active){
     BluuCatalog.reveal(BluuCatalog.choose($$('button',bar),active))
   }
   $('#marketResult').innerHTML=val(this.results());
   const clr=$('[data-a=mkClearText]');if(clr)clr.hidden=!this.q;
   const f=$('.marketSearch [data-a=marketKinds]');f.classList.toggle('hasFilter',!!this.kind);
   f.setAttribute('aria-label',this.kind?'已篩選 '+this.kind:'細分類篩選')
 },
 kinds(){
   Sheet.open({title:'依食材分類找',body:()=>h`<div class="kindBox">${chip('marketKind:','所有分類',!this.kind)}${this.groups.filter(cat=>Pantry.rows.some(d=>d.cat===cat)).map(cat=>h`<h3>${cat} <small>${Pantry.rows.filter(d=>d.cat===cat).length} 種</small></h3><div class="chips">${[...new Set(Pantry.rows.filter(d=>d.cat===cat).map(d=>d.kind))].map(k=>chip('marketKind:'+k,k,this.kind===k))}</div>`)}</div>`})
 },
 fromStock(f){
   const d=Pantry.find(f.n);
   if(!d)return '';
   return h`<div class="fromStock">${[f.brand,f.spec,f.weight&&f.u!=='g'?f.weight+' g':''].filter(Boolean).join(' · ')}
    <button data-a="foodOpen:${d.id}:fridge">${ic('book')}查看食材圖鑑 ${ic('right')}</button></div>`
 },
 frame(){
   const B=BluuStudio,o=W.orbit;
   B.floating=this.enlarged;
   if(PrepStudy.active)PrepStudy.frame=null;
   if(this.enlarged){
     W.goal.lock=[0,.72,0];
     const w=$('#stage').clientWidth,h=$('#stage').clientHeight;
     // Keep room for the safe area and the two rows of controls on phones.
     B.fit=Math.max(.924,Math.min(w,h)/Math.max(138,h-(h<=510?94:202))*.84);
   }else{
     const dims=B.bounds(B.current.model).size;
     W.goal.lock=[0,.28+.459*dims[1]/Math.max(...dims),0];
     B.fit=1.104;
     o.p=o.tp=clamp(o.tp,-.54,.984)
   }
   W.snap=1;W.stepCam(.016);this.dirty=true
 },
 mount(){
   const d=this.food,B=BluuStudio,model=Harvest.view(d.id,this.study);
   B.set({model,back:this.tone(d)},{still:true,reduced:Life.reduced(),silent:true});
   B.angle(...this.pose(),true);this.frame()
 },
 enlarge(on){
   if(on===this.enlarged||!Stage.ok||BluuShowcase.live!==this)return;
   if(!on)PrepStudy.clear();
   FoodLens.clear();this.enlarged=on;this.spin=false;
   document.body.classList.toggle('foodFocus',on);
   this.frame();Stage.size();BluuShowcase.overlay();
   $('[data-a="foodFocus"]')?.focus({preventScroll:true})
 },
 rotate(view){
   if(!this.enlarged||!Stage.ok||this.detailPhoto)return;
   if(view!=='spin')FoodLens.finish();
   const preset={front:[0,0],side:[90,0],top:[0,84],bottom:[0,-84]}[view];
   this.setSpin(view==='spin'&&!this.spin);
   if(preset)BluuStudio.angle(preset[0],preset[1]*DEG-BluuStudio.basePose.pitch,Life.reduced());
   this.dirty=true
 },
 setSpin(on){
   this.spin=on;this.lastSpin=performance.now();
   const b=$('[data-a="foodView:spin"]');
   if(b){b.setAttribute('aria-pressed',String(on));b.innerHTML=val(this.spinLabel())}
 },
 spinLabel(){return this.spin?h`${ic('pause')}暫停`:h`${ic('play')}旋轉`},
 click(e){if(PrepStudy.active)return PrepStudy.tap(e);if(this.enlarged)FoodLens.tap(e);else if(!this.detailPhoto)W.orbit.ty+=Math.PI*.42},
 drag(){if(this.spin)this.setSpin(false)},
 painted(){
   if(!this.detailPhoto)this.dirty=false;
   if(PrepStudy.active)PrepStudy.tick();
   if(this.spin){
     const t=performance.now();
     W.orbit.ty+=Math.min(100,t-this.lastSpin)*.00057;
     W.orbit.idle=0;this.lastSpin=t
   }
 },
 idle(){
   if(this.detailPhoto)return true;
   if(this.spin||this.dirty||FoodLens.moving||PrepStudy.moving)return false;
   if(W.snap||BluuStudio.scaleUp<1)return false;
   const o=W.orbit;
   return Math.abs(o.ty-o.y)+Math.abs(o.tp-o.p)+Math.abs(W.zmT-W.zm)<.0006
 },
 leave(){
   PrepStudy.clear();FoodLens.clear();
   this.detailPhoto=false;this.tab=0;this.study=0;this.back='market';
   this.spin=this.enlarged=BluuStudio.floating=false;
   document.body.classList.remove('foodFocus')
 },
 overlay(){
   if(PrepStudy.active)return PrepStudy.html();
   const d=this.food,on=this.detailPhoto||Life.noGL,m=window.BluuCutGuide.table[d.id],full=this.enlarged;
   return h`<div class="marketScene ${on?'isPhoto':''}">
     ${on?h`<img class="realProduce" src="${bluuAsset(Pantry.picture(d.id,true))}" alt="${d.n}實拍">`:''}
     <div class="marketSceneHead">${full?icoBtn('foodFocus','x','結束細看'):icoBtn('marketBack','left','回上一頁')}<div class="marketToggle" role="group" aria-label="食材視角">
     ${!Life.noGL?h`<button data-a="foodPhoto:0" aria-pressed="${!on&&!this.study?'true':'false'}">${ic('produceCube')}3D</button>
     <button data-a="foodCut:1" aria-pressed="${!on&&this.study===1?'true':'false'}">${m.section}</button>
     <button data-a="foodCut:2" aria-pressed="${!on&&this.study===2?'true':'false'}">${m.slice}</button>`:''}
     <button data-a="foodPhoto:1" aria-pressed="${on?'true':'false'}">${ic('photo')}實拍</button>
     </div>${this.heart(d,this.people(d).fav)}</div>
     ${on?h`<div class="marketCredit">${d.photoLabel?h`<b style="display:block">${d.photoLabel}</b>`:''}<a href="${d.credit[3]}" target="_blank" rel="noopener noreferrer">${d.credit[0]}</a> · <a href="${d.credit[2]}" target="_blank" rel="noopener noreferrer">${d.credit[1]}</a></div>`:
      h`<div class="marketSceneFoot">${icoBtn('foodZoom:1.18','minus','縮小')}<button data-a="foodReset">${ic('turntable')}重設視角</button>${icoBtn('foodZoom:0.85','plus','放大')}${icoBtn('foodPrint','camera','儲存食材觀察卡或透明圖','pressShot')}
         ${!full?h`<button class="macroBtn" data-a="foodFocus">${ic('macro')}細看</button>`:''}</div>`}
     ${full&&!on?h`<div class="macroName"><small>ING.${d.no}</small><strong>${d.n}</strong></div>
       <div id="foodLens" class="foodLens ${FoodLens.detail?'enlarging':''}" role="group" aria-label="局部觀察">${FoodLens.html()}</div>
       <div class="viewOptions" role="group" aria-label="觀看角度">
         ${['正面','側面','上方','底部'].map((n,i)=>h`<button data-a="foodView:${['front','side','top','bottom'][i]}">${n}</button>`)}
         <button data-a="foodView:spin" aria-pressed="${String(this.spin)}">${this.spinLabel()}</button>
       </div>`:''}
   </div>`
 },
 detail(){
   const d=this.food,s=PantryStock.stock(d);
   return h`<article class="ingredientProfile">
     <div class="marketSpread"><span class="speciesTag">${d.cat}　/　${d.kind}</span><small class="marketId">ING.${d.no}</small><button class="duoThird" data-a="duoOpen:${d.id}">${ic('duo')}並排看</button></div>
     <h1>${d.n}</h1><p lang="en" class="nameEn">${d.en}</p>
     ${window.BluuCooking?.returnButton()||''}
     <div id="foodStudy" aria-live="polite">${this.observation(d)}</div>
     <div class="marketSpread marketActions">
      <button class="btn s" data-a="buyFood:${d.id}">${ic('pantryBag')}列入採買</button><button class="btn" data-a="foodAcquire:${d.id}">${ic('plus')}登記入庫</button>
     </div>
     ${s.length?h`<button class="stockBanner" data-a="foodTab:4">${ic('check')}庫存　${PantryStock.sum(s)} ${ic('right')}</button>`:''}
     <div class="marketRow informationTabs">${['認識','料理','營養','保存','我的'].map((n,i)=>h`<button data-a="foodTab:${i}" aria-pressed="${this.tab===i?'true':'false'}">${n}</button>`)}</div>
     <div id="foodInfo">${this.section(d)}</div>
   </article>`
 },
 section(d){return h`<div class="infoAnim">${[this.basics,this.pairs,this.nutrients,this.keep,this.personal][this.tab].call(this,d)}</div>`},
 // Distinct handling instructions stay visible, including safety steps.
 facts(text){
   return String(text).split('。').filter(Boolean).map(s=>h`<span class="produceFact">${s}</span>`)
 },
 entries(rows){return h`<dl class="ingredientList">${rows.map(([k,v])=>h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`},
 basics(d){
   return h`<div class="foodNames"><div><small>日本語</small><b lang="ja">${d.ja}</b></div><div><small>한국어</small><b lang="ko">${d.ko}</b></div></div>
   ${!Life.noGL?h`<button class="marketLink foodCardLink" data-a="foodPrint">${ic('fieldCard')}製作食材觀察卡${ic('right')}</button>`:''}
   ${this.entries([['也叫做',d.alias.join('、').length>20?this.traits(d.alias):d.alias.join('、')],['外觀與口感',this.descriptors(d)],['起源',d.origin],['常見產區',d.region],['產季參考',d.season]])}
   <p class="marketNote">品種和氣候影響外觀，圖片供辨識</p>
   <div class="marketSpread">${btn('foodTab:1','風味與料理','s sm','pot')}${btn('foodTab:3','保存與過敏','s sm','info')}</div>`
 },
 links(text){
   return text.split('、').map(n=>{const d=Pantry.find(n);return d?h`<button class="pairFood" data-a="foodOpen:${d.id}">${greenhouse(d)}${d.n}</button>`:h`<span class="pairFood">${n}</span>`})
 },
 homeDish(d){
   const [name,method]=d.dish;
   const steps=method.split(/[，。；]/u).filter(Boolean);
   return h`<section class="hintDish">
     <small>家常做法</small><h3>${name}</h3>
     ${d.dishNote?h`<details class="dishSteps">
       <summary><span>${d.dishNote}</span>
       <strong class="dishOpen">看步驟</strong><strong class="dishClose">收合步驟</strong>${ic('down')}</summary>
       <ol>${steps.map(s=>h`<li>${s}</li>`)}</ol>
     </details>`:h`<p>${method}</p>`}
   </section>`
 },
 pairs(d){
   const recipes=allRecipes().filter(r=>!avoid(r).length&&r.ing?.some(i=>Pantry.find(i.n)?.id===d.id));
   const allergy=DB.pref('allergy',[]);
   const warnings=allergy.filter(x=>d.a.includes(x)||({
     蛋:/雞蛋|蛋[液黃白丁餅花]|全蛋|炒蛋/,奶:/牛奶|乳|奶|優格|起司|乳酪/,大豆:/醬油|豆[腐干皮芽漿包豉]|味噌/,麩質:/麵|吐司|小麥|醬油|餅/,堅果:/堅果|核桃|杏仁/,魚:/魚|高湯/,甲殼類:/蝦|蟹/,軟體貝類:/蛤|貝/
   }[x]||{test:a=>a.includes(x)}).test(d.dish.join('')));
   return h`<button class="benchIngredient" data-a="benchFrom:${d.id}">${ic('pot')}帶${d.n}去自由料理台 ${ic('right')}</button><h3>風味筆記</h3><div class="foodTaste">${d.taste.map((v,j)=>h`<div><b>${'酸甜鹹苦鮮'[j]}</b><span aria-label="${v} 級">${[1,2,3,4].map((n)=>h`<i class="${v>=n?'flavorOn':''}"></i>`)}</span></div>`)}</div>
   <p>${d.aroma}。</p><p class="marketNote">格數代表相對風味，會隨熟度改變</p>
   <div class="marketRow foodMethods">${d.ways.map(w=>h`<span>${w}</span>`)}</div>
   ${this.entries([['搭配食材',this.links(d.partners)],['調味靈感',this.links(d.seasoning)],['替換條件',d.sub]])}
   ${warnings.length?h`<aside class="foodWarning"><b>已隱藏可能含過敏原的做法</b><p>${warnings.join('、')}</p></aside>`:this.homeDish(d)}
   ${recipes.length?h`<h3>食譜裡的${d.n}</h3><div class="grid2">${recipes.slice(0,6).map(recCard)}</div>`:''}
   ${window.BluuCooking?.related(d)||''}
   <p class="marketNote">替換不保證防敏，請核對配料與共用器具</p>`
 },
 specimen(d){
   if(!d.sites)return '';
   const live=Stage.ok&&!Life.noGL&&window.BluuStudySites?.[d.id];
   return h`<section class="sampleSites">
     <h3>不同部位的肌肉</h3>
     <p>同批大頭鰱三處取樣，平均值與標準差</p>
     <table><caption>每 100 克鮮樣・單位為克</caption><thead><tr><th scope="col">取樣處</th><th scope="col">粗蛋白</th><th scope="col">粗脂肪</th></tr></thead><tbody>
     ${d.sites.map(([place,m1,s1,m2,s2],j)=>h`<tr><th scope="row">${live?h`<button data-a="foodSite:${j}" aria-label="在立體模型上看${place}">${ic('macro')}${place}</button>`:place}</th>
       <td>${m1.toFixed(2)} ± ${s1.toFixed(2)}</td><td>${m2.toFixed(2)} ± ${s2.toFixed(2)}</td></tr>`)}
     </tbody></table>${live?h`<p>點名稱看取樣位置</p>`:''}
   </section>`
 },
 nutrients(d){
   const [src,num,sample,form,vals]=d.nutri,[author,link]=Pantry.source(d);
   if(src==='未收錄')return h`<h3>尚無相符的成分樣品</h3>
    <p class="marketNote">魚頭不沿用魚身數值，請核對產品標示</p>
    <aside class="foodSource"><b>資料檢索</b><a target="_blank" rel="noopener noreferrer" href="${link}">${author} ${ic('right')}</a></aside>`;
   const amt=(x,i)=>x==null?h`<span class="absent">未提供</span>`:x==='Tr'?'微量':h`<strong>${x}</strong> ${i<4?'g':i===8?'µg':'mg'}`;
   return h`<h3>${d.unitLabel||'可食部'} · 每 100 公克</h3>
    ${d.sampleInfo?h`<aside class="foodWarning"><p>${this.facts(d.sampleInfo)}</p></aside>`:''}
    <p class="marketNote"><span>${sample}</span>${form?h`<span class="produceFact">${this.description(form)}</span>`:''}</p>
    <div class="nutriPanel">${vals.slice(0,4).map((v,i)=>h`<div><span>${Pantry.names[i]}</span><b>${amt(v,i)}</b></div>`)}</div>
    ${this.specimen(d)}
    <div class="nutriTables">${[[4,9,'維生素'],[9,15,'礦物質']].map(([s,t,label])=>h`<section><h3>${label}</h3>${this.entries(vals.slice(s,t).map((x,i)=>[Pantry.names[s+i],amt(x,i+s)]))}</section>`)}</div>
    <aside class="foodSource"><b>資料來源</b>　<span>${src} · ${num}</span><a target="_blank" rel="noopener noreferrer" href="${link}">${author} ${ic('right')}</a>${src==='TFDA'?'':src==='Foods'?h`<p>表 1，依濕重百分比換算</p><a target="_blank" rel="noopener noreferrer" href="${d.siteSource.license}">© 2023 Peng 等人 · CC BY 4.0</a>`:src==='MEXT'?h`<p>素乾真昆布 · 編號 09017</p>`:h`<p>蛋白質與脂質取自資料庫總量</p>`}<p>數值依樣品、品牌與烹調方式而異</p></aside>`
 },
 keep(d){
   return h`<aside class="foodWarning"><b>過敏與交叉接觸</b><p>${this.facts(d.caution)}</p><p>${this.facts(Pantry.cross)}</p></aside>
     <h3>怎麼保存</h3><p>${d.tip}</p>
     ${this.entries(d.keep.map((v,i)=>[['冷藏','冷凍','常溫','切開或開封'][i],this.facts(v)]))}
     <p class="marketNote">保存請看包裝，登記效期後可提醒</p>
     ${btn('diet','檢查飲食偏好','s sm','tune')}`
 },
 personal(d){
   const mine=this.people(d),stock=PantryStock.stock(d),all=PantryStock.log(d),buy=all.filter(x=>x.k==='買'),use=all.filter(x=>x.k!=='買');
   return h`<div class="marketSpread"><h3>口味與備註</h3>${btn('foodMemo:'+d.id,'編輯','s sm','edit')}</div>
    <p>${mine.pref||'尚未選擇喜好'}</p>${mine.memo?h`<p class="foodMemo">${mine.memo}</p>`:''}
    <div class="marketSpread"><h3>我的庫存 <small>${stock.length} 批</small></h3><button class="back" data-a="go:kitchen:fridge">冰箱 ${ic('right')}</button></div>
    ${stock.length?stock.map(f=>h`<section class="stockLine">
      <button data-a="fitem:${f.id}"><b>${[f.brand,f.spec].filter(Boolean).join(' · ')||f.n}</b>
      <p>${PantryStock.zone(f)}　${nq(f.q,f.u)}${PantryStock.weight(f)}</p>${f.exp?h`<small>效期 ${f.exp} ${expTag(f.exp)}</small>`:''}</button>
      ${btn('foodUse:'+f.id,'用掉','s sm')}
    </section>`):h`<p class="marketNote">沒有庫存。用「登記入庫」加入第一批。</p>`}
    ${[['購買紀錄',buy],['使用與移出',use]].map(([name,list])=>h`<h3>${name} <small>${list.length} 筆</small></h3>
      ${list.length?list.map(f=>h`<div class="stockLine historyItem"><div><small>${f.d}</small>
       <b>${[f.brand,f.spec].filter(Boolean).join(' · ')||f.n}</b>
       <p>${f.k==='丟'?'丟棄':f.k==='用'?'使用':'購入'} ${nq(f.q,f.u)}${PantryStock.weight(f)}</p>
       ${f.note?h`<small>${f.note}</small>`:''}</div><div><b>${PantryStock.price(f)}</b>
       ${f.batch||f.at?icoBtn('foodHistory:'+f.id,'more','管理紀錄'):''}</div></div>`):h`<p class="marketNote">還沒有紀錄。</p>`}`)}
   `
 }
};
PAGES['kitchen-market']=()=>Market.render();
PAGES['kitchen-food']=()=>Market.detail();
BluuShowcase.pages.set('kitchen-food',Market);
ACTS.ingredients=()=>UI.go('kitchen','market');
ACTS.marketSearch=x=>{Market.q=x;Market.repaint()};
ACTS.mkClearText=()=>{const input=$('#ms');if(input){input.value='';ACTS.marketSearch('');input.focus()}};
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.defaultPrevented||e.target?.id!=='ms'||UI.sub!=='market'||Sheet.top())return;
 e.preventDefault();$('#marketResult .produceTile button')?.focus()
});
ACTS.mkOptions=()=>Market.settings();
ACTS.mkChange=(k,v)=>{
 const o=Sheet.top();if(!o?.marketView)return;
 if(k==='lang'&&Object.hasOwn(Market.languages,v)||k==='order'&&Object.hasOwn(Market.orders,v))o[k]=v;
 else if(k==='stock'||k==='fav')o[k]=!o[k];else return;
 Sheet.refresh()
};
ACTS.mkOff=k=>{
 if(k==='order')Market.order='match';
 if(k==='stock')Market.onlyStock=false;
 if(k==='fav')Market.onlyFav=false;
 Market.repaint();$('[data-a=mkOptions]')?.focus({preventScroll:true})
};
ACTS.mkApply=()=>{
 const o=Sheet.top();if(!o?.marketView)return;
 if(o.lang!==Market.lang&&!Health.save('pref','produceCaption',{v:o.lang}))return;
 Market.order=o.order;Market.onlyStock=o.stock;Market.onlyFav=o.fav;
 Sheet.close();Market.repaint();$('[data-a=mkOptions]')?.focus({preventScroll:true})
};
ACTS.marketClear=()=>{Market.order='match';Market.onlyStock=Market.onlyFav=false;Market.q=Market.kind='';Market.cat='全部';$('#ms').value='';SeasonGuide.set(-1);SeasonGuide.refresh('harvestStart')};
ACTS.marketCat=i=>{if(!Market.groups[i])return;Market.cat=Market.groups[i];Market.kind='';Market.repaint();$('[data-a="marketCat:'+i+'"]')?.focus({preventScroll:true})};
ACTS.marketPhoto=i=>{
  if(Market.real===!!+i)return;
  Market.real=!!+i;Market.repaint();
  $('[data-a="marketPhoto:'+i+'"]')?.focus({preventScroll:true})
};
ACTS.marketKinds=()=>Market.kinds();
ACTS.marketKind=k=>{
  Market.kind=k;Market.cat=Pantry.rows.find(d=>d.kind===k)?.cat||'全部';Sheet.close();Market.repaint()
};
ACTS.foodOpen=(id,source)=>{
  const d=Pantry.get(id);if(!d)return;
  if(source==='ct'&&UI.tab==='kitchen'&&UI.sub==='theater')window.BluuCooking?.rememberFrame();
  const mode=source==='book'?'book':source==='fridge'?'fridge':source==='shelf'?'shelf':UI.tab==='kitchen'&&UI.sub==='food'?Market.back:'market';
  UI.go('kitchen','food',id,{top:true});Market.back=mode
};
ACTS.marketBack=()=>{
  if(Market.back==='book'&&window.TableToys?.visit){TableToys.back();return}
  if(Market.back==='compare'&&window.BluuCompare?.last){UI.go('kitchen','compare',BluuCompare.last,{keep:1});return}
  const q=window.BluuCooking?.returnFrame;
  if(q){UI.go('kitchen','theater',q.id,{keep:1});if(!Stage.ok)BluuCooking.returnFrame=null}
  else UI.go('kitchen',Market.back,'',{keep:1});
};
ACTS.foodPhoto=i=>Market.inspect(+i?-1:0);
ACTS.foodCut=i=>Market.inspect(+i);
ACTS.foodTab=i=>{
  Market.tab=Number(i);const c=$('#foodInfo');if(!c)return;
  c.innerHTML=val(Market.section(Market.food));
  $$('.informationTabs button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===Market.tab)))
};
ACTS.foodZoom=v=>{if(Stage.ok)BluuStudio.zoom(W.zmT*Number(v))};
ACTS.foodView=k=>Market.rotate(k);
ACTS.foodFocus=()=>Market.enlarge(!Market.enlarged);
addEventListener('resize',()=>{
 if(Market.enlarged&&BluuShowcase.live===Market&&Stage.ok)Market.frame()
});
addEventListener('keydown',e=>{
 if(!Market.enlarged||e.defaultPrevented||Sheet.st.length||e.altKey||e.ctrlKey||e.metaKey||!Stage.ok)return;
 if(PrepStudy.key(e))return;
 if(e.key==='Escape'){e.preventDefault();Market.enlarge(false);return}
 if(Market.detailPhoto)return;
 const o=W.orbit;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')o.ty+=(e.key==='ArrowLeft'?-1:1)*Math.PI/12;
 else if(e.key==='ArrowDown'||e.key==='ArrowUp')o.tp=clamp(o.tp+(e.key==='ArrowDown'?-1:1)*Math.PI/12,-1.79,1.2);
 else return;
 e.preventDefault();Market.drag();o.idle=0;Market.dirty=true
});
ACTS.foodReset=()=>{if(!Stage.ok)return;FoodLens.finish();Market.drag();Market.dirty=true;BluuStudio.angle(...Market.pose(),Life.reduced());BluuStudio.zoom(1)};
ACTS.foodFav=id=>{
  const d=Pantry.get(id),fav=!Market.people(d).fav;
  if(!BluuCatalog.saveHeart('market','produce',id,{...Market.people(d),fav}))return;
  if(fav&&Market.people(d).fav)window.TableToys?.keep('food',id);
  const b=document.querySelector('[data-a="foodFav:'+id+'"]');
  if(b){b.setAttribute('aria-pressed',String(fav));b.setAttribute('aria-label',(fav?'取消收藏':'收藏')+d.n);if(!Life.reduced())b.animate([{scale:.82},{scale:1.22},{scale:1}],{duration:286})}
  if(Market.cat==='已收藏'||Market.onlyFav){
     const buttons=$$('.produceTile .foodHeart'),index=buttons.indexOf(b);
     Market.repaint();
     if(index>=0){const next=$$('.produceTile .foodHeart');(next[Math.min(next.length-1,index)]||$('[data-a=mkOptions]'))?.focus({preventScroll:true})}
  }
  toast(fav?'已收藏'+d.n:'已取消收藏')
};
ACTS.buyFood=id=>{
 const d=Pantry.get(id);
 if(!DB.all('shop').some(x=>!x.done&&Pantry.find(x.n)?.id===id)){
   if(!addShop({n:d.n,q:1,u:['g','mL'].includes(d.unit)?'份':d.unit}))return;
   toast(d.n+'已列入採買',['看清單',()=>UI.go('kitchen','shop')])
 }else toast('採買清單裡已經有'+d.n,['看清單',()=>UI.go('kitchen','shop')])
};
ACTS.foodMemo=id=>{
 const d=Pantry.get(id),mine=Market.people(d);
 Sheet.open({title:d.n+'的小筆記',body:()=>h`<form id="foodMemo" data-s="storeMemo:${id}">
  <label class="fld"><span>我對這種食材的感覺</span>${PantryStock.select('pref',[['','還不確定'],'很喜歡','喜歡','普通','不太喜歡','先不選'],mine.pref||'')}</label>
  <label class="fld"><span>備註</span><textarea class="in" name="memo" rows="4" maxlength="1600" placeholder="品種、店家或做法">${mine.memo||''}</textarea></label>
 </form>`,foot:()=>btn('sub:foodMemo','儲存筆記')})
};
ACTS.storeMemo=(v,id)=>{
 if(!Pantry.get(id))return;
 if(Health.save('produce',id,{...Market.people(Pantry.get(id)),pref:v.pref,memo:v.memo.trim()})){Sheet.close();toast('筆記已儲存')}
};
const marketMoneyOptions=[['TWD','台幣 NT$'],['CNY','人民幣 CN¥'],['USD','美元 US$'],['JPY','日圓 JP¥']];
const marketMoney=(f={})=>h`<div class="g2">
 <label class="fld"><span>品牌或店家</span><input class="in" name="brand" value="${f.brand||''}" placeholder="選填" maxlength="64"></label>
 <label class="fld"><span>包裝規格</span><input class="in" name="spec" value="${f.spec||''}" placeholder="例如 6 入盒裝" maxlength="72"></label></div>
 <div class="g2"><label class="fld"><span>幣別</span>${PantryStock.select('currency',marketMoneyOptions,f.currency||'TWD')}</label>
 <label class="fld"><span>整批購入金額</span><input class="in" name="price" type="number" inputmode="decimal" min="0" max="999999999" step="0.01" value="${f.price??''}" placeholder="選填"></label></div>
 <p class="marketNote">依原幣記錄，不自動換匯或併入台幣帳本</p>`;
ACTS.foodAcquire=id=>{
 const d=Pantry.get(id),prev=PantryStock.log(d).find(x=>x.k==='買');
 const def=prev?.u||d.unit;
 Sheet.open({title:'登記'+d.n,body:()=>h`<form id="marketIn" data-s="receiveFood:${d.id}">
  <div class="g2">
    <label class="fld"><span>庫存數量</span><input required class="in" type="number" inputmode="decimal" min="0.01" step="0.01" max="9999999" name="q" value="${def==='g'||def==='mL'?'':1}" placeholder="必填"></label>
    <label class="fld"><span>計量單位</span>${PantryStock.select('u',[...new Set([def,'顆','個','根','條','支','片','把','盒','包','瓶','份','g','kg','mL','L'])],def)}</label>
  </div>
  <div class="g2">
   <label class="fld"><span>這批總重（g）</span><input name="weight" type="number" class="in" min="0.01" step="0.01" max="99999999" inputmode="decimal" placeholder="選填"></label>
   <label class="fld"><span>儲存位置</span>${PantryStock.select('z',ZONE.map(x=>[x,x==='乾貨'?'常溫櫃':x]),d.z)}</label>
  </div>
  <div class="g2"><label class="fld"><span>購買日</span><input class="in" type="date" name="buy" required max="${today()}" value="${today()}"></label>
   <label class="fld"><span>標示效期（選填）</span><input class="in" type="date" name="exp"></label>
  </div>
  ${marketMoney({brand:prev?.brand,spec:prev?.spec,currency:prev?.currency})}
  <label class="fld"><span>這一批的備註</span><input name="note" maxlength="280" class="in" placeholder="選填"></label>
 </form>`,foot:()=>btn('sub:marketIn','確認入庫','','check')})
};
const marketMeta=v=>({brand:v.brand.trim(),spec:v.spec.trim(),price:v.price===''?null:+v.price,currency:v.currency});
ACTS.receiveFood=(v,id)=>{
 const d=Pantry.get(id);if(!d||!ZONE.includes(v.z)||!(+v.q>0)||!marketMoneyOptions.some(([k])=>k===v.currency))return;
 if(v.exp&&v.exp<v.buy)return toast('請確認效期和購買日');
 if(v.u==='g'||v.u==='kg'){
   const grams=+(Number(v.q)*(v.u==='g'?1:1000)).toFixed(2);
   if(v.weight&&+v.weight!==grams)return toast('重量和庫存數量不一致，請核對');
   v.weight=grams;
 }
 const meta=marketMeta(v),batch=uid('f'),weight=v.weight?+v.weight:null;
 const f={id:batch,n:d.n,q:+v.q,u:v.u,z:v.z,exp:v.exp,buy:v.buy,note:v.note.trim(),weight,batch,...meta};
 const changes=[['fridge/'+batch,f],foodFlow('買',f.n,f.q,f.u,{...meta,d:v.buy||today(),batch,weight,note:f.note})];
 if(!saveStock(changes,'食材入庫','已新增一批食材'))return;
 Market.tab=4;Sheet.close();UI.render()
};
ACTS.foodUse=id=>{
 const f=DB.get('fridge',id);if(!f)return;
 Sheet.open({title:'用了多少'+f.n+'？',stock:f,body:()=>h`<form id="marketOut" data-s="useFood:${id}">
   <p>${PantryStock.zone(f)}現有 ${nq(f.q,f.u)}${PantryStock.weight(f)}</p>
   <label class="fld"><span>本次使用（${f.u}）</span><input required class="in" type="number" inputmode="decimal" min="0.01" step="0.01" max="${f.q}" value="${f.q}" name="used"></label>
   <label class="fld"><span>用在哪道料理</span><input class="in" maxlength="128" name="note" placeholder="選填"></label>
   <p class="marketNote">只會更新這批庫存和使用紀錄。${f.weight&&f.u!=='g'?'剩餘重量按數量比例估算。':''}</p>
  </form>`,foot:()=>btn('sub:marketOut','確認使用')})
};
ACTS.useFood=(v,id)=>{
 const f=DB.get('fridge',id);
 if(!f||f!==Sheet.top()?.stock)return toast('這批庫存有變動，請重新開啟');
 const n=+v.used;if(!(n>0&&n<=f.q))return toast('請確認使用量');
 const left=+(f.q-n).toFixed(2);
 const changes=[['fridge/'+id,left?{...f,...PantryStock.adjust(f,left)}:null],foodFlow('用',f.n,n,f.u,{note:v.note.trim(),batch:f.batch,weight:PantryStock.adjust(f,n).weight})];
 if(saveStock(changes,'使用食材','已記下使用量')){
   Sheet.close();
   if(!left&&Sheet.top()?.stockView&&Sheet.top().item===id)Sheet.close();
   UI.render()
 }
};
ACTS.foodHistory=id=>{
 const f=DB.get('flow',id);if(!f)return;
 Sheet.open({title:f.n+'・'+f.d,logRow:f,batchRow:f.batch&&DB.get('fridge',f.batch),body:()=>h`<form id="marketHistory" data-s="storeHistory:${id}">
  <p>${f.k==='買'?'購入':f.k==='用'?'使用':'移出'} ${nq(f.q,f.u)}${PantryStock.weight(f)}</p>
  ${f.k==='買'?marketMoney(f):''}
  <label class="fld"><span>紀錄備註</span><input name="note" value="${f.note||''}" maxlength="280" class="in"></label>
  <p class="marketNote">這裡的修改或刪除不會增減冰箱庫存。</p>
 </form>`,foot:()=>h`${btn('removeHistory:'+id,'刪除','s')}${btn('sub:marketHistory','儲存')}`})
};
ACTS.storeHistory=(v,id)=>{
 const f=DB.get('flow',id);if(!f)return;
 const meta=f.k==='買'?marketMeta(v):{};
 const a=f.batch&&DB.get('fridge',f.batch),s=Sheet.top(),patch={...meta,note:v.note.trim()};
 if(s?.logRow!==f||s.batchRow!==a)return toast('庫存已變更，請重新核對');
 const changes=[['flow/'+id,{...f,...patch}]];
 if(f.k==='買'&&a)changes.push(['fridge/'+f.batch,{...a,...patch}]);
 if(saveStock(changes,'修改食材紀錄','紀錄已更新')){Sheet.close();UI.render()}
};
ACTS.removeHistory=id=>ask2('刪除這筆紀錄？','目前的庫存數量會保留。','刪除',()=>{
 const row=DB.get('flow',id);
 if(!row||Sheet.top()?.logRow!==row)return toast('紀錄已變更，請重新核對');
 if(saveStock([['flow/'+id,null]],'刪除食材紀錄','紀錄已刪除')){Sheet.close();UI.render()}
});
