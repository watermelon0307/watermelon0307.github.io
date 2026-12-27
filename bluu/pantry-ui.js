'use strict';
/* A view of actual stock. The shelf never adds, subtracts, or cooks food.
   Stock operations and their undo entries go through the existing pantry. */
const BluuPantryRoom=window.BluuPantryRoom=(()=>{
 const {sin,cos,PI,max,min,abs}=Math;
 const cream='#fff9e7',ice='#e9f5fc',snow='#f8ffff',lagoon='#a7d1e4',blue='#75abc9',steel='#5d90b0',biscuit='#d7a269',butter='#ffd873',wood='#ebbf87',ink='#364e70';
 const satin={gloss:.22,sheen:.57},gloss={gloss:.45,sheen:.31},matte={gloss:.094,sheen:.61};
 const Z=[0,0,0];
 // All models rest in front of the back wall. The hinge pivots at the
 // casing, leaving room for the seal and for the storage bins behind it.
 const pots=(g,x,y,z,k)=>{
   g.group([x,y,z],[0,12,0],()=>{
     g.cyl(Z,.154,.21,.29,.042,'#ecc1ac',satin);
     g.torus([0,.265,0],.186,.024,cream);
     g.cyl([0,.254,0],.162,.172,.042,.013,'#917255',matte);
     for(let i=0;i<9;i++){
       const a=2.4*i,h=.351+.152*cos(6*i),p=[.182*sin(a),.295+h,.168*cos(a)];
       g.cap([0,.257,0],p,.011,.008,'#538949');
       Harvest.leaf(g,[p[0]*.44,.27+h*.53,p[2]*.44],[47,a/DEG,8],.249,.086,i%2?'#81bc58':'#65994e',{vein:.63,curl:.024,wave:.012});
       if(i%3)continue;
       for(let j=0;j<5;j++){
         const u=2*PI*j/5;
         g.ball(V.add(p,[.055*sin(u),.055*cos(u),.014]),[.045,.049,.028],cream,{seg:11,rot:[0,0,-u/DEG]})
       }
       g.ball(V.add(p,[0,0,.036]),.036,butter,gloss)
     }
   },k)
 };
 function paw(g,p,k,color){
   g.group(p,[0,0,-9],()=>{
     g.ball([0,-.025,0],[.067,.05,.017],color,gloss);
     for(const x of [-1,0,1])g.ball([x*.062,.057-.022*abs(x),0],[.024,.034,.017],color,{...gloss,rot:[0,0,-24*x]})
   },k)
 }
 function bakery(g){
   // Glazed wall tiles, a wood worktop and the kitchen window.
   g.box([0,1.8,-1.39],[16,13,.17],.047,'#e0e4df',matte);
   for(let j=0;j<8;j++)for(let i=-8;i<=8;i++)g.box([(i+j%2*.5)*.62,j*.364-.008,-1.282],[.607,.349,.094],.026,
     ['#ffefce','#fff4d9','#fff0cf','#fef5e0'][(i+14+j*5)%4],{...satin,seg:1});
   g.box([0,-.102,0],[18,.204,6],.072,biscuit,matte);
   for(let i=-3;i<6;i++)g.box([0,.026,i*.532],[18,.054,.529],.017,i%2?'#eec08a':'#f1c997',satin);
   g.box([2.382,2.206,-1.162],[1.969,2.939,.137],.071,'#b6e4fa',satin);
   for(let i of [0,1,2])g.box([1.391+.947*i,2.206,-1.04],[.091,2.956,.14],.023,cream,satin);
   g.box([2.38,2.115,-1.044],[2,.087,.142],.021,cream,satin);
   g.box([2.382,.782,-1.097],[2.24,.126,.492],.047,wood,satin);
   pots(g,1.87,.842,-.921,1.453);
   pots(g,1.686,.053,.011,.987);
   g.box([-2.021,1.682,-1.028],[1.298,.132,.59],.06,wood,satin);
   for(let j=0;j<3;j++){
     const x=-1.65-.412*j;
     g.cyl([x,1.741,-.995],.157,.171,.324+.083*cos(4*j),.048,[snow,'#f1ae78','#a7c8bc'][j],satin);
     g.cyl([x,2.041+.083*cos(4*j),-.995],.171,.164,.076,.027,'#b7784e');
   }
   for(let j=0;j<5;j++){
     g.ball([-2.213+j*.154,2.789+.14*cos(j),-1.013],[.131,.17,.131],'#97ba6b',{rot:[0,0,9*j],seg:11})
   }
   // Cooling chest. The six cells are physically separated by the shelf.
   for(const x of [-.87,.87])for(const z of [-.337,.319])g.cyl([x,.052,z],.114,.09,.119,.029,steel);
   g.box([0,1.155,-.452],[2.294,2.082,.164],.08,lagoon,satin);
   g.box([0,1.213,-.338],[2.127,1.689,.089],.031,ice,satin);
   for(const x of [-1.088,1.088]){
     g.box([x,1.216,-.014],[.131,1.895,.947],.061,lagoon,gloss);
     g.box([x*.943,1.239,.062],[.026,1.616,.748],.012,snow,satin);
     g.box([x*.994,1.216,.459],[.081,1.724,.017],.008,ice,satin)
   }
   g.box([0,2.076,0],[2.322,.231,1.004],.113,lagoon,gloss);
   g.box([0,1.955,.078],[2.059,.073,.737],.035,ice,satin);
   g.box([0,1.921,.197],[.883,.037,.199],.017,'#fffbe3',{emi:.39});
   for(let j=-4;j<=4;j++)g.box([j*.09,1.822,-.28],[.055,.069,.02],.009,'#bddcec');
   for(let j=0;j<2;j++){
     const y=.453+j*.748;
     g.box([0,y,.051],[2.109,.076,.807],.035,'#c0dce9',gloss);
     g.box([0,y+.012,.428],[2.135,.059,.079],.028,snow,gloss);
     for(const x of [-.328,.328])g.box([x,y+.062,.084],[.023,.059,.682],.011,'#e9f4f9',satin)
   }
   // Lower drawer and a paw-shaped handle plate.
   g.box([0,.258,-.011],[2.31,.34,1.041],.111,blue,gloss);
   g.box([0,.264,.474],[2.164,.256,.112],.055,'#98c8e2',gloss);
   g.box([0,.268,.527],[.716,.174,.063],.031,cream,satin);
   paw(g,[0,.257,.558],.765,steel);
   for(const x of [-.912,.912])g.ball([x,.274,.531],.031,snow,satin)
 }
 const hinge=[-1.111,1.267,.52];
 function door(g){
   g.box([1.111,0,0],[2.269,1.707,.157],.078,'#8cbfdf',gloss);
   g.box([1.111,.018,.047],[2.187,1.617,.124],.06,lagoon,gloss);
   g.box([1.111,0,-.068],[2.129,1.572,.071],.034,cream,satin);
   g.box([1.111,.009,-.104],[1.872,1.344,.034],.016,ice,satin);
   for(const y of [-.541,.071]){
     g.box([1.111,y,-.13],[1.83,.139,.061],.029,snow,gloss)
   }
   for(let yy of [-.234,.254])g.ball([2.061,yy,.147],[.069,.076,.088],steel,gloss);
   g.box([2.06,.018,.195],[.131,.669,.124],.057,cream,gloss);
   g.group([1.292,.245,.124],[0,0,-6],()=>{
      g.box(Z,[.662,.588,.024],.011,'#fffae8');
      g.ball([0,.269,.029],.064,'#fa876e',gloss);
      for(let i=0;i<3;i++){
        g.box([.042,.091-i*.129,.018],[.27+.023*i,.028,.011],.005,i===1?'#fab279':'#96bed2');
        g.ball([-.201,.091-i*.129,.021],[.035,.036,.009],['#8ec893','#ffb875','#ee988f'][i])
      }
   });
   // A little BLUU fridge magnet.
   g.group([.469,.307,.137],[0,0,11],()=>{
     g.ball(Z,[.222,.195,.08],'#a1dcf2');
     for(const s of [-1,1]){
       g.ball([.211*s,.022,.047],[.067,.156,.038],'#4082bc',{rot:[0,0,24*s]});
       if(s<0)g.ball([-.097,-.019,.068],[.087,.093,.026],'#559ed7');
       g.ball([s*.082,-.032,.088],[.027,.036,.018],ink);
       g.ball([s*.082-.008,-.02,.101],.009,cream)
     }
     g.ball([0,-.071,.097],[.051,.032,.028],ink)
   });
   paw(g,[.713,-.249,.111],1.464,cream);
   paw(g,[.355,-.431,.11],1.096,butter)
 }
 function box(g){
   g.box([0,.196,0],[.75,.391,.574],.089,'#b8d5cd',satin);
   g.box([0,.407,0],[.783,.114,.614],.052,'#609f9a',gloss);
   g.box([0,.207,.282],[.448,.197,.031],.015,cream);
   paw(g,[0,.194,.308],.815,'#65a29b')
 }
 function plate(g,selected){
   const c=selected?'#f6c557':'#d3e8ef';
   g.cyl([0,0,0],.268,.287,.029,.011,c,{seg:35,...gloss});
   g.torus([0,.034,0],.267,.016,selected?'#ffe28d':snow,satin)
 }


 const groups=['全部',...ZONE];
 const Shelf={
   zone:0,offset:0,seed:'',study:0,active:false,drawList:[],frame:0,aim:1,door:1,dirty:true,
   label(){return '立體冰箱，點選架上的食材查看庫存，可拖曳視角和雙指縮放'},
   all(){
     return DB.all('fridge').filter(f=>+f.q>0&&(!this.zone||f.z===groups[this.zone]))
       .sort((a,b)=>(a.exp||'9999').localeCompare(b.exp||'9999')||a.n.localeCompare(b.n,'zh-TW')||String(a.id).localeCompare(String(b.id)))
   },
   sync(){
     const a=this.all();
     this.pages=max(1,Math.ceil(a.length/6));
     this.offset=clamp(this.offset,0,this.pages-1);
     this.rows=a.slice(this.offset*6,this.offset*6+6);
     const next=this.rows.find(f=>f.id===this.seed)||this.rows[0];
     if(!next||this.seed!==next.id||Pantry.find(next.n)?.id!==this.focused){
       this.seed=next?.id||'';this.study=0
     }
     this.current=next;
     this.focused=next&&Pantry.find(next.n)?.id;
     const signature=JSON.stringify([this.zone,this.offset,this.study,this.seed,this.rows.map(f=>[f.n,f.id])]);
     if(this.active&&this.signature!==signature){
       this.signature=signature;this.populate()
     }
   },
   populate(){
     this.drawList=[];
     for(const [i,f] of this.rows.entries()){
       const x=(i%3-1)*.653,y=i<3?1.244:.496;
       const active=f.id===this.seed,d=Pantry.find(f.n);
       const p=[x,y+.033,.119];
       let entries;
       if(!d)entries=[{m:this.mesh.box,w:M.trs(p,Q.y(-.1),.612)}];
       else{
         const id=Harvest.view(d.id,active?this.study:0),size=BluuStudio.bounds(id).size;
         const s=min(.577/size[0],.522/size[1],.559/size[2]);
         entries=BluuStudio.placed(id,p,s,(1-i%3)*.089)
       }
       this.drawList.push({i,p,entries,active})
     }
     this.started=performance.now();this.pulse=Life.reduced()?1:0;this.dirty=true
   },
   mount(){
     const B=BluuStudio;
     this.mesh={
       body:mk(bakery),lid:mk(door),box:mk(box),stand:mk(g=>plate(g,false)),highlight:mk(g=>plate(g,true))
     };
     const key='pantryChest';
     B.items.set(key,[{m:this.mesh.body,w:M.id()}]);
     B.set({model:key,back:ice},{still:true,reduced:Life.reduced(),silent:true});
     B.custom=this;this.active=true;
     this.aim=1;this.door=Life.reduced()?1:0;
     this.transition=performance.now();this.from=this.door;
     this.signature=null;
     this.sync();
     this.reset();
     BluuShowcase.overlay()
   },
   leave(){
     this.active=false;this.signature=null;this.drawList=[];
     BluuStudio.custom=null;
     BluuStudio.items.delete('pantryChest');BluuStudio.layout.delete('pantryChest');
     for(const m of Object.values(this.mesh||{}))Harvest.drop(m);
     this.mesh=null;this.aim=1;this.door=1
   },
   reset(){
     if(!this.active)return;
     W.shot({lock:[-.038,1.116,.093],pitch:.078,h:2.679,w:2.973,yaw:.023});
     BluuStudio.fit=1;BluuStudio.angle(0,0,true);W.zmT=W.zm=1;
     W.snap=1;W.stepCam(.016);this.dirty=true
   },
   painted(){this.dirty=false},
   idle(){
     const o=W.orbit;
     return !this.dirty&&!W.snap&&this.door===this.aim&&this.pulse===1&&abs(o.ty-o.y)+abs(o.tp-o.p)+abs(W.zmT-W.zm)<.0006
   },
   toggle(state=1-this.aim){
     if(!this.active)return;
     this.from=this.door;this.aim=state;this.transition=performance.now();this.dirty=true;
     if(!this.aim)this.reset();
     if(Life.reduced())this.door=state;
     BluuShowcase.overlay();
     Snd.play('door')
   },
   tick(dt){
     const now=performance.now(),t=Life.reduced()?1:clamp((now-this.transition)/500,0,1);
     this.door=t>=1?this.aim:lerp(this.from,this.aim,t*t*(3-2*t));
     this.pulse=Life.reduced()?1:clamp((now-this.started)/367,0,1);
     W.ddt=0;
     W.orbit.ty=clamp(W.orbit.ty,-.394,.427);W.orbit.tp=clamp(W.orbit.tp,-.152,.264);
     W.zmT=clamp(W.zmT,.62,1.083);
     W.stepCam(dt)
   },
   draw(L,e){
     const tone=hex('#f7edd6');
     Object.assign(e,{fog:[1,1,1,0],winZ:-20,wins:[],lamps:[],orbC:[0,0,0,0],top:tone,mid:[1,1,1],bot:tone,
       focus:[0,1.091,.027],shR:2.68,aoK:1.71,bloom:.033});
     const v=this.mesh;
     L.push({m:v.body,w:M.id()},{m:v.lid,w:M.trs(hinge,Q.y(-1.972*this.door),1)});
     if(this.door<.005)return;
     for(let j=0;j<6;j++){
       const d=this.drawList[j];
       const q=[(j%3-1)*.653,j<3?1.244:.496,.119];
       L.push({m:d?.active?v.highlight:v.stand,w:M.trs(q,Q.id())});
       if(!d)continue;
       const lift=d.active?.039*sin(PI*this.pulse):0;
       for(const o of d.entries)L.push(lift?{...o,w:M.mul(M.trs([0,lift,0],Q.id()),o.w)}:o)
     }
   },
   click(e){
     if(!this.active)return;
     if(!this.aim||this.door<.35){this.toggle(1);return}
     const b=$('#gl').getBoundingClientRect();
     const ray=W.ray((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
     const p=V.mad(ray.o,ray.d,(.15-ray.o[2])/ray.d[2]);
     if(p[0]<-1.039){this.toggle(0);return}
     if(abs(p[0])>1||p[1]<.432||p[1]>1.949)return;
     const i=clamp(Math.round(p[0]/.653)+1,0,2)+(p[1]<1.232?3:0);
     const item=this.rows[i];
     if(!item){ACTS.fnew();return}
     if(this.seed===item.id)ACTS.fitem(item.id);else this.select(i)
   },
   reveal(){
     const box=$('#stage');
     if(this.active&&box.getBoundingClientRect().top<-21)box.scrollIntoView({block:'start',behavior:Life.reduced()?'instant':'smooth'})
   },
   select(i){
     const selected=this.rows[i];if(!selected)return;
     this.study=0;this.seed=selected.id;
     if(!this.aim)this.toggle(1);
     UI.render();this.reveal()
   },
   overlay(){
      const m=this.focused&&HarvestCuts.table[this.focused];
      return h`<div class="iceOverlay">
        ${icoBtn('go:kitchen:fridge','left','回冰箱清單')}
        <div>${icoBtn('shelfCenter','turntable','重設視角')}<button data-a="shelfLid">${this.aim?'關門':'開門'}</button></div>
        ${m&&!Life.noGL&&this.aim?h`<div class="marketToggle" role="group" aria-label="備料預覽">${['原樣',m.section,m.slice].map((name,i)=>h`<button data-a="shelfView:${i}" aria-pressed="${String(i===this.study)}">${name}</button>`)}</div>`:''}
      </div>`
   },
   panel(){
     this.sync();
     const active=DB.all('fridge').filter(f=>+f.q>0);
     const f=this.current,d=f&&Pantry.find(f.n);
     return h`<article class="icePanel">
       <div class="marketSpread">
         <div><small>BLUU PANTRY</small><h1>立體冰箱</h1></div><button class="btn s sm" data-a="fnew">${ic('plus')}新增</button>
       </div>
       <div class="marketRow freezerTabs" aria-label="儲存位置">${groups.map((z,i)=>h`<button data-a="shelfZone:${i}" aria-pressed="${String(i===this.zone)}">${z} <i>${active.filter(f=>!i||f.z===z).length}</i></button>`)}</div>
       ${this.rows.length?h`<div class="iceBatches" aria-label="依標示效期排序">
        ${this.rows.map((v,i)=>h`<button data-a="shelfSelect:${i}" aria-pressed="${String(v.id===this.seed)}">
         <i>${i+1}</i><span><b>${v.n}</b><small>${nq(v.q,v.u)}</small></span>${v.exp&&lefts(v.exp)<=DB.pref('warn',3)?h`<em aria-label="留意效期"></em>`:''}</button>`)}
       </div>${this.pages>1?h`<div class="icePager">${icoBtn('shelfPage:-1','left','前一頁')} ${this.offset+1} / ${this.pages} ${icoBtn('shelfPage:1','right','下一頁')}</div>`:''}`:''}
       ${f?h`<section class="icePick">
         <div class="marketSpread"><h2>${f.n}</h2>${expTag(f.exp)}</div>
         <p>${[PantryStock.zone(f),nq(f.q,f.u),f.u!=='g'&&f.weight>0?f.weight+' g':'',f.brand,f.spec,f.exp?'標示效期 '+f.exp:''].filter(Boolean).join(' · ')}</p>
         <div class="iceActions">${d?btn('foodOpen:'+d.id+':shelf','看圖鑑','s sm','book'):''}${btn('fitem:'+f.id,'這批詳情','s sm')}${btn('foodUse:'+f.id,'登記用量','sm')}</div>
         <p class="marketNote">${d?(this.study?'預覽切法不會改動數量或保存狀態。':'輕點架上食材可以選取，再點一次查看詳情。'):'尚無對應模型，架上以保鮮盒代表這一批。'}${this.rows.length>1?'每份模型代表一批，橘點代表留意標示效期。':''}</p>
       </section>`:h`<div class="iceEmpty"><h2>${active.length?'這一區還是空的':'第一樣食材，想放什麼？'}</h2>
       <p>到食材大全選一樣，按「登記入庫」就能在架上看到它。</p>${btn('ingredients','挑選食材','s','harvest')}</div>`}
       <button class="back" data-a="go:kitchen:fridge">${ic('left')}回冰箱清單</button>
     </article>`
   }
 };
 ACTS.shelfOpen=()=>{Shelf.zone=max(0,groups.indexOf(Fz.z));Shelf.offset=0;Shelf.seed='';Shelf.study=0;UI.go('kitchen','shelf')};
 ACTS.shelfLid=()=>Shelf.toggle();
 ACTS.shelfCenter=()=>Shelf.reset();
 ACTS.shelfSelect=i=>Shelf.select(+i);
 ACTS.shelfPage=i=>{
   Shelf.offset=(Shelf.offset+Shelf.pages+Number(i))%Shelf.pages;Shelf.seed='';
   if(!Shelf.aim)Shelf.toggle(1);
   UI.render();Shelf.reveal()
 };
 ACTS.shelfZone=i=>{
   if(!groups[+i])return;
   Shelf.zone=+i;Shelf.offset=0;Shelf.seed='';
   if(!Shelf.aim)Shelf.toggle(1);
   UI.render();Shelf.reveal()
 };
 ACTS.shelfView=i=>{
   if(!Shelf.active||![0,1,2].includes(+i))return;
   Shelf.study=+i;
   if(!Shelf.aim)Shelf.toggle(1);
   UI.render();Shelf.reveal()
 };
 BluuShowcase.pages.set('kitchen-shelf',Shelf);
 PAGES['kitchen-shelf']=()=>Shelf.panel();
 return Shelf
})();
