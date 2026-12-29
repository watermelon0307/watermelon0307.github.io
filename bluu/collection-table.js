'use strict';
/* Kitchen collectibles share the exact geometry and texture credits of the
   field guide and theater. Collecting an exhibit never creates a food log. */
const TableToys=window.TableToys=(()=>{
 const legacy={egg:'egg',tomato:'tomato',carrot:'carrot',broccoli:'broccoli',lettuce:'leaf',salt:'salt',milk:'milk'};
 const ink={水果:'berry',蔬菜:'forest',藻類:'rain',魚肉水產:'rain',香草:'forest',堅果種子:'winter'};
 const byFood=new Map(),byDish=new Map(),keys=new Map();
 function register(add,index){
   byFood.clear();byDish.clear();keys.clear();
   // Keep the original keys, codes, awards and favourites for the first
   // seven shelf toys. Their new models have a separate lazy asset key.
   for(const [id,old] of Object.entries(legacy)){
      const e=index.get(old);
      if(e)addPlant(Pantry.get(id),e)
   }
   for(const d of Pantry.rows){
     if(byFood.has(d.id))continue;
     const id='produce_'+d.id;
     add('ingredient',id,d.n,ink[d.cat]||'cheese');
     addPlant(d,index.get(id))
   }
   for(const d of BluuTheaterBook.list){
     const id='feast_'+d.id,n=d.i===10?'啤酒鴨（無酒精高湯版）':d.title,cat='中華料理';
     add('food',id,n,'cheese',{
       model:id,art:id,theater:d.id,label:cat,section:cat,rank:'SR',
       hint:'在料理劇場輕點愛心',
       keywords:[d.code,d.en,d.room,d.equipment,...d.items].join(' '),
       desc:d.highlight+'。'+d.room+' · '+BluuTheaterBook.pots[d.pan]+'。'
     });
     byDish.set(d.id,id);keys.set(id,{dish:d.id})
   }
 }
 function addPlant(d,e){
   const model='harvest_'+d.id;
   Object.assign(e,{name:d.n,model,art:model,ingredient:d.id,section:d.cat,
     label:d.kind,desc:d.kind+' · '+d.aroma+'。',hint:'在食材大全輕點愛心',
     keywords:[d.cat,d.en,d.ja,d.ko,d.kind,...d.alias,...d.ways].join(' ')});
   byFood.set(d.id,e.id);
   for(const study of [0,1,2])keys.set(model+(study?'_'+study:''),{ingredient:d.id,study})
 }
 // Only these two namespaces are registered here. Ordinary toy thumbnails
 // (for example the nurse in Health) must not build the collection index.
 function tableAsset(id){
   if(typeof id!=='string'||!(id.startsWith('harvest_')||id.startsWith('feast_')))return;
   BluuBook.init();
   return keys.get(id)
 }
 function art(id){
   const x=tableAsset(id);
   return x?.dish?'img/feast/'+x.dish+'.webp':x?.ingredient?Pantry.picture(x.ingredient):'img/toys/'+id+'.webp'
 }
 function placedKey(slot){
   const row=tableAsset(slot);
   return row?.ingredient?byFood.get(row.ingredient):slot
 }
 function placedLabel(slot){
   BluuBook.init();
   const r=keys.get(slot),n=BluuBook.byId.get(placedKey(slot))?.name;
   return !n?'空位':r?.study?n+' · '+window.BluuCutGuide.table[r.ingredient][r.study===1?'section':'slice']:n
 }
 function model(e,study=0){
   return e.ingredient?'harvest_'+e.ingredient+(study?'_'+study:''):e.model
 }
 // A capped mesh cache means a model placed on a shelf can be evicted
 // during browsing. Reacquire it on demand, including after offline reload.
 let pendingPlate=false,retryAfter=0;
 function ensure(slot){
   if(!slot||BluuStudio.items.has(slot))return;
   const spec=tableAsset(slot);
   // A saved prop can be in the room before the first visit to the gallery.
   // Don't delay BLUU, interrupt the scene or retry on every animation frame.
   if(spec&&window.BluuPacks&&!BluuPacks.ready('platter')){
     if(!pendingPlate&&performance.now()>=retryAfter){
       pendingPlate=true;
       BluuPacks.load('platter').then(()=>Stage.schedule(),()=>{
         retryAfter=performance.now()+60000;
         addEventListener('online',()=>{retryAfter=0;Stage.schedule()},{once:true})
       }).finally(()=>{pendingPlate=false})
     }
     return
   }
   if(spec?.ingredient)Harvest.view(spec.ingredient,spec.study);
   else if(spec?.dish)CookClay.view(spec.dish)
 }
 function angle(e,study=0){
   if(e.theater)return CookClay.pose(e.theater);
   if(e.ingredient)return study?HarvestCuts.pose(e.ingredient,study):Harvest.pose(e.ingredient)
 }
 function detail(e){
   if(!e.ingredient&&!e.theater)return '';
   const m=e.ingredient&&window.BluuCutGuide.table[e.ingredient];
   return h`<section class="tableItem">
     ${m&&!Life.noGL?h`<div class="shelfRail" role="group" aria-label="食材展示方式">${['原樣',m.section,m.slice].map((label,i)=>shelfTab('bookStudy:'+i,label,i===Album.study))}</div>
       <p class="bookDesc" id="bookCutNote">${note(e)}</p>`:''}
     ${e.theater?h`<div class="tableContents">${BluuTheaterBook.get(e.theater).items.map(n=>{
       const item=Pantry.find(n),key=item&&byFood.get(item.id);
       return key?h`<button data-a="bookIngredient:${key}">${toyImg('harvest_'+item.id)}${item.n}</button>`:n
     })}</div>`:''}
   </section>`
 }
 function note(e){
   const m=window.BluuCutGuide.table[e.ingredient];
   return Album.study===2?m.cut:Album.study===1?m.hint:Pantry.get(e.ingredient).look+'。'
 }
 // Preserve the exact item, cut and previous album filter when taking a
 // short detour into the guide or a film. Do not hijack other entry points.
 let visit=null,parent=null;
 function route(tab,sub,arg){
   if(parent){
      const related=tab==='collection'&&sub==='view'&&arg===parent.child;
      const detour=tab==='kitchen'&&['food','compare','theater'].includes(sub);
      if(!related&&!detour)parent=null
   }
   if(!visit)return;
   if(tab==='kitchen'&&['food','theater','compare'].includes(sub))return;
   visit=null
 }
 function open(){
   const e=Album.view;
   if(!e.ingredient&&!e.theater)return;
   visit={id:e.id,study:Album.study};
   if(e.ingredient){
     ACTS.foodOpen(e.ingredient,'book');
     if(visit&&visit.study&&Stage.ok)Market.inspect(visit.study)
   }else UI.go('kitchen','theater',e.theater,{top:true})
 }
 function back(){
    const v=visit;
    if(!v)return;
    UI.go('collection','view',v.id,{top:true});
    if(v.study&&Stage.ok)ACTS.bookStudy(v.study)
 }
 function keep(type,key){
   BluuBook.init();
   const id=(type==='dish'?byDish:byFood).get(key);
   if(id&&BluuBook.byId.has(id))Album.earn(id,type==='dish'?'料理劇場':'食材大全')
 }
 function returnToDish(){
   if(!parent||UI.arg!==parent.child)return false;
   const target=parent.id,top=parent.top;
   parent=null;
   UI.go('collection','view',target,{top:true});scrollTo(0,top);return true
 }
 ACTS.bookIngredient=key=>{
   const dish=Album.view;
   if(!dish.theater||!BluuBook.byId.get(key)?.ingredient)return;
   parent={id:dish.id,child:key,top:scrollY};
   ACTS.bookView(key)
 };
 ACTS.bookStudy=i=>{
   const e=Album.displayItem;
   if(!e?.ingredient||!Stage.ok||!['0','1','2'].includes(String(i)))return;
   Album.study=+i;
   if(Album.currentClip){Album.currentClip='';Album.playlist=[];Album.stopAudio();UI.render()}
   Album.exhibit(true);
   for(const b of $$('[data-a^="bookStudy:"]'))b.setAttribute('aria-pressed',String(b.dataset.a==='bookStudy:'+i));
   const p=$('#bookCutNote');if(p)p.textContent=note(e)
 };
 ACTS.bookKitchen=open;ACTS.tableBack=back;
 return {register,returnToDish,placedKey,placedLabel,
    get keys(){BluuBook.init();return keys},get byFood(){BluuBook.init();return byFood},get byDish(){BluuBook.init();return byDish},art,model,ensure,angle,detail,keep,route,back,
    get visit(){return visit&&BluuBook.byId.get(visit.id)}}
})();
