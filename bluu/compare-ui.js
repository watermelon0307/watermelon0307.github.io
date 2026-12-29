'use strict';
/* Two or three pieces share the existing display. Spin each in its own
   frame. A world orbit would stack one fruit in front of another at 90°.
   Only catalogue IDs travel in the URL. Prices and notes stay local. */
const BluuCompare=window.BluuCompare=(()=>{
 const examples=[
   ['tomato','bell'],['broccoli','cauliflower'],['carrot','daikon'],['cabbage','napa'],
   ['blueberry','strawberry'],['potato','sweetpotato'],['onion','shallot'],['lemon','orange'],
   ['apple','asianpear'],['cheese','milk'],['shiitake','broccoli'],['cucumber','zucchini'],
   ['salmon','carp'],['pumpkin','sweetpotato'],['tendon','brisket'],['scallion','welsh'],
   ['grape','blueberry'],['abalone','scallop'],['spinach','kangkong']
 ];
 const partner=d=>{
   const match=examples.find(a=>a.includes(d.id)&&a.every(Pantry.get));
   const other=test=>Pantry.rows.find(a=>a!==d&&test(a));
   return match?Pantry.get(match.find(id=>id!==d.id)):other(x=>x.kind===d.kind)||other(x=>x.cat===d.cat)||other(x=>x.c===d.c)||other(()=>true)
 };
 function ids(token){
   const a=[...new Set(String(token||'').slice(0,98).split('_').filter(Pantry.get))].slice(0,3);
   if(!a.length)a.push('tomato');
   if(a.length===1)a.push(partner(Pantry.get(a[0])).id);
   return a
 }
 const vis=['整體','構造','備料','實拍'],tabs=['認識','風味','營養','保存','庫存'];
 const tone=(d,i)=>['#e2efdf','#feead5','#e0ecfb'][i];
 const captions=(d,mode)=>mode===1?window.BluuCutGuide.table[d.id].section:mode===2?window.BluuCutGuide.table[d.id].slice:'';
 const model=(id,m)=>{
   const key=Harvest.view(id,m);
   const bounds=BluuStudio.bounds(key);
   const [turn,pitch]=m?HarvestCuts.pose(id,m):Harvest.pose(id);
   // Use the radius of the real vertices (including stems and fruit crowns)
   // rather than the much larger diagonal of the enclosing box.
   if(!bounds.orbitRadius){
     let max2=.0001;
     for(const part of bounds.list){
       const buf=new Float32Array(part.m.buf);
       for(let j=0;j<buf.length;j+=part.m.st/4){
         const a=M.pt(part.w,[buf[j],buf[j+1],buf[j+2]]);
         max2=Math.max(max2,(a[0]-bounds.center[0])**2+(a[1]-bounds.center[1])**2+(a[2]-bounds.center[2])**2)
       }
     }
     bounds.orbitRadius=Math.sqrt(max2)
   }
   return {key,turn:turn*DEG,pitch:clamp(.23+pitch,-1.35,1.35),r:bounds.orbitRadius,
     parts:bounds.list.map(p=>({...p,w:M.mul(M.trs(bounds.center.map(x=>-x),Q.id()),p.w)}))}
 };
 const Board={
   tab:0,mode:0,back:null,focusSlot:0,filter:'',currency:'',last:'',spin:false,
   get keys(){return ids(UI.arg)},
   get data(){return this.keys.map(Pantry.get)},
   get still(){return Life.noGL||this.mode===3},
   label(){return this.data.map(d=>d.n).join('、')+'並排觀察'+(this.still?' · 實拍':' · 拖曳同步旋轉，雙指縮放')},
   mount(){
     this.models=this.keys.map(k=>model(k,this.still?0:this.mode));
     const B=BluuStudio;
     B.set({model:this.models[0].key,back:'#eef4e9'},{still:true,reduced:true,silent:true});
     B.custom=this;B.floating=true;this.active=true;
     this.reset()
   },
   onPaper(){
     // The first GL probe can fail after the text panel was already drawn.
     if($('.duoPanel .duoHint')?.textContent!==this.hint())update()
   },
   rebind(){this.dirty=true},
   leave(){
     this.active=false;this.models=null;this.spin=false;BluuStudio.custom=null;
     BluuStudio.floating=false
   },
   reset(){
     if(!this.active)return;
     BluuStudio.angle(0,0,true);
     this.spin=false;this.dirty=true;
     W.zm=W.zmT=1;W.snap=1;W.stepCam(.016)
   },
   tick(dt){
     W.ddt=0;
     W.zmT=clamp(W.zmT,.84,1.52);
     if(this.spin)W.orbit.ty+=.47*dt;
     W.stepCam(dt)
   },
   idle(){
     if(this.still)return true;
     const o=W.orbit;
     return !this.spin&&!this.dirty&&!W.snap&&Math.abs(o.ty-o.y)+Math.abs(o.tp-o.p)+Math.abs(W.zmT-W.zm)<.00048
   },
   painted(){this.dirty=false},
   drag(){if(this.spin){this.spin=false;this.controls()}this.dirty=true},
   controls(){
     const b=$('[data-a="duoSpin"]');
     if(b){b.innerHTML=val(this.spin?ic('pause'):ic('play'));b.setAttribute('aria-label',this.spin?'暫停旋轉':'同步旋轉');b.setAttribute('aria-pressed',String(this.spin))}
   },
   draw(L,e){
     if(!this.active||this.still)return;
     const n=this.models.length,o=W.orbit,dist=1.13*n/Math.tan(FOV/2),target=[0,0,0];
     // Derive a fixed frame from the live viewport. Magnification scales
     // the mesh only. Its centre stays over its own caption at every angle.
     const el=$('#stage'),w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);
     const visibleW=2*dist/W.view.P[0],visibleH=2*dist/W.view.P[5];
     const span=visibleW/n;
     const room=Math.max(.15,Math.min(span,visibleH*(1-118/h)));
     const size=.399*room/Math.max(.84,W.zm);
     W.eye=W.view.eye=[0,0,dist];W.look=target;W.dist=dist;
     W.view.V=M.look(W.eye,target);
     Object.assign(e,{fog:[1,1,1,0],winZ:-20,wins:[],lamps:[],orbC:[0,0,0,0],
       top:hex('#f6eed9'),mid:hex('#fffdf5'),bot:hex('#d9eddf'),focus:target,shR:n*1.34,aoK:1.62,bloom:.045});
     this.models.forEach(({parts,r,turn,pitch},i)=>{
       const x=span*(i-(n-1)*.5);
       const q=Q.mul(Q.y(-Math.atan2(x,dist)),Q.mul(Q.x(clamp(pitch+o.p,-1.55,1.55)),Q.y(-turn-o.y)));
       const place=M.trs([x,0,0],q,size/r);
       for(const p of parts)L.push({...p,w:M.mul(place,p.w)})
     })
   },
   overlay(){
      const a=this.data,m=this.still?3:this.mode;
      return h`<div class="marketScene duoScene" style="--total:${a.length}">
       <div class="marketSceneHead">${icoBtn('duoBack','left','返回')}
         <div class="marketToggle" role="group" aria-label="並排觀察方式">
         ${vis.map((s,i)=>Life.noGL&&i!==3?'':h`<button data-a="duoLook:${i}" aria-pressed="${String(m===i)}">${s}</button>`)}</div>
         ${this.still?h`<span class="duoGhost"></span>`:icoBtn('duoSpin',this.spin?'pause':'play',this.spin?'暫停旋轉':'同步旋轉')}
       </div>
       <div class="duoSpecimens">
        ${a.map(d=>h`<div>${this.still?greenhouse(d,true):''}
          <span>${d.n}${captions(d,m)?h`<small> · ${captions(d,m)}</small>`:''}</span></div>`)}
       </div>
       ${this.still?h`<button class="duoCredit" data-a="duoPhotoSources">照片與授權 ${ic('right')}</button>`:
         h`<div class="marketSceneFoot">${icoBtn('foodZoom:1.18','minus','縮小')}<button data-a="duoReset">${ic('turntable')}重設視角</button>${icoBtn('foodZoom:0.85','plus','放大')}${icoBtn('foodPrint','camera','儲存食材對照卡','pressShot')}</div>`}
       </div>`
   },

   hint(){return this.still?'實拍用來觀察外觀，品種和切法可能不同。':'拖曳同步旋轉，模型非等比例'},
   panel(){
     const a=this.data,n=a.length,ids=this.keys,method=ids.every(BluuCounter.cool)?'serve':'stew';
     return h`<article class="duoPanel" style="--total:${n}">
       <div class="marketSpread"><div><small class="marketId">BLUU INGREDIENTS</small><h1>食材並排看</h1></div>
        ${n<3?h`<button class="duoThird" data-a="duoPick:2">${ic('plus')}加一樣</button>`:h`<button class="duoThird" data-a="duoRemove">${ic('minus')}減一樣</button>`}</div>
       <div class="duoNames">
        ${a.map((d,i)=>h`<button data-a="duoPick:${i}" style="--tone:${tone(d,i)}" aria-label="更換${d.n}">${greenhouse(d)}<b>${d.n}</b>${ic('tune')}</button>`)}
       </div>
       <p class="marketNote duoHint">${this.hint()}</p>
       <div class="marketRow informationTabs" aria-label="比較項目">${tabs.map((s,i)=>h`<button data-a="duoTab:${i}" aria-pressed="${String(i===this.tab)}">${s}</button>`)}</div>
       <div id="duoDetails">${this.section()}</div>
       <div class="duoGrid duoFoot">${a.map(d=>h`<button class="btn s" data-a="duoMore:${d.id}">${d.n}圖鑑 ${ic('right')}</button>`)}</div>
       ${Life.noGL?'':h`<button class="marketLink foodCardLink" data-a="foodPrint">${ic('fieldCard')}製作食材對照卡 ${ic('right')}</button>`}
       <button class="marketLink duoBench" data-a="counterEdit:${BluuCounter.encode(method,ids)}">${ic('harvest')}帶到自由料理台 ${ic('right')}</button>
     </article>`
   },
   block(label,field){
     return h`<section class="duoBlock"><h3>${label}</h3><div class="duoGrid">${this.data.map((d,i)=>h`<div>${field(d,i)}</div>`)}</div></section>`
   },
   table(label,lines){
     const a=this.data;
     return h`<table class="duoTable"><caption>${label}</caption><thead><tr><th scope="col">項目</th>${a.map((d,i)=>h`<th scope="col" style="--tone:${tone(d,i)}">${d.n}</th>`)}</tr></thead>
      <tbody>${lines.map(([s,content])=>h`<tr><th scope="row">${s}</th>${a.map(d=>h`<td>${content(d)}</td>`)}</tr>`)}</tbody></table>`
   },
   recap(){
     const mode=this.still?3:this.mode;
     const details=mode===1?'hint':mode===2?'cut':'look';
     return h`${this.block(['外觀與口感','構造小筆記','備料小筆記','實拍參考'][mode],d=>mode===3?(d.photoLabel||Market.descriptors(d)):mode?window.BluuCutGuide.table[d.id][details]:Market.descriptors(d))}
        ${this.block('名稱',d=>h`<b lang="en">${d.en}</b><span lang="ja">${d.ja}</span><span lang="ko">${d.ko}</span><small>${d.alias.join('、')}</small>`)}
        ${this.block('食材分類',d=>d.cat+' · '+d.kind)}
        ${this.block('產季',d=>d.season)}
        ${this.block('起源',d=>d.origin)}
        ${this.block('常見產區',d=>d.region)}`
   },
   flavor(){
     const names=['酸','甜','鹹','苦','鮮'];
     return h`${this.table('五味',names.map((s,i)=>[s,d=>h`<span class="duoTaste" aria-label="${d.taste[i]} 級">${[1,2,3,4].map(k=>h`<i class="${k<=d.taste[i]?'on':''}"></i>`)}</span>`]))}
        <p class="marketNote">風味以 0 至 4 格表示，依品種而異</p>
        ${this.block('風味與香氣',d=>d.aroma)}
        ${this.block('常見做法',d=>d.ways.join('、'))}
        ${this.block('搭配食材',d=>d.partners)}
        ${this.block('調味',d=>d.seasoning)}
        ${this.block('替換條件',d=>d.sub)}
        <p class="marketNote">替代品仍需核對個人過敏原與商品標示。</p>`
   },
   nutrition(){
     const lines=Pantry.names.map((label,i)=>[
       h`${label}<small>${i<4?'g':i===8?'µg':'mg'}</small>`,
       d=>{const v=d.nutri[4][i];return v==null?h`<span aria-label="未提供" class="duoNA">—</span>`:v==='Tr'?'微量':h`<strong>${v}</strong>`}
     ]);
     return h`<p class="marketNote">每 100 克可食部，橫線代表缺值</p>
       ${this.data.filter(d=>d.sampleInfo||d.nutri[0]==='未收錄').map(d=>h`<aside class="foodWarning"><b>${d.n}</b>${Market.facts(d.sampleInfo||'缺少相符部位的資料，不以其他部位代算。')}</aside>`)}
       ${this.block('成分樣品',d=>h`<b>${d.unitLabel||d.nutri[2]}</b><span>${Market.description(d.nutri[3])}</span>`)}
       ${this.table('成分',lines.slice(0,4))}
       ${this.table('維生素',lines.slice(4,9))}
       ${this.table('礦物質',lines.slice(9))}
       ${this.block('資料來源',d=>h`<a rel="noopener noreferrer" target="_blank" href="${Pantry.source(d)[1]}">${Pantry.source(d)[0]}<small>${d.nutri[0]} ${d.nutri[1]==='NONE'?'':d.nutri[1]}</small></a>`)}
       <p class="marketNote">樣品與測法不同，請以包裝標示為準</p>`
   },
   storage(){
     return h`${this.block('過敏提醒',d=>h`${d.a.length?h`<b>留意${d.a.join('、')}</b>`:''}${Market.facts(d.caution)}`)}
       <p class="marketNote">${Market.facts(Pantry.cross)}</p>
       ${['冷藏','冷凍','常溫','開封或切開後'].map((s,i)=>this.block(s,d=>Market.facts(d.keep[i])))}
       ${this.block('保存筆記',d=>d.tip)}`
   },
   // Keep the mass on the original purchase event. A partially consumed
   // lot is not the original denominator and must never set the unit price.
   unit(f){
     if(!f||f.price==null||f.price===''||!Number.isFinite(+f.price)||+f.price<0)return null;
     const grams=f.weight>0?Number(f.weight):f.u==='g'?Number(f.q):f.u==='kg'?1000*Number(f.q):0;
     if(!(grams>0)||!Number.isFinite(grams))return null;
     return Number(f.price)*100/grams
   },
   stock(){
     const purchases=this.data.map(d=>PantryStock.log(d).filter(f=>f.k==='買'&&f.price!=null&&f.price!==''&&marketMoneyOptions.some(([k])=>k===f.currency)));
     const funds=marketMoneyOptions.filter(([k])=>purchases.some(batch=>batch.some(f=>f.currency===k)));
     if(!funds.some(([k])=>k===this.currency))this.currency=funds[0]?.[0]||'';
     const last=purchases.map(batch=>batch.find(f=>f.currency===this.currency));
     return h`${this.block('現有庫存',d=>{
        const all=PantryStock.stock(d);
        return h`<b>${all.length?PantryStock.sum(all):'還沒有庫存'}</b>${all.map(f=>h`<small>${PantryStock.zone(f)} ${nq(f.q,f.u)}${f.exp?' · '+f.exp:''}</small>`)}
          <button class="duoAct" data-a="foodAcquire:${d.id}" aria-label="登記${d.n}入庫">入庫</button>`
       })}
       <div class="duoMoney">${funds.map(([k,s])=>h`<button aria-pressed="${String(this.currency===k)}" data-a="duoPay:${k}">${s}</button>`)}</div>
       ${funds.length?h`${this.block('最近一筆有金額的購入 · '+this.currency,(d,i)=>{
         const f=last[i];
         if(!f)return h`<small>此幣別無紀錄</small>`;
         const unit=this.unit(f);
         return h`<b>${PantryStock.price(f)}</b><small>${f.d}</small><span>${[f.brand,f.spec].filter(Boolean).join(' · ')}</span>
          <small>${nq(f.q,f.u)}${PantryStock.weight(f)}</small><span class="duoPrice">${unit==null?'未登記重量':unit>0&&unit<.01?'每 100 g 不足 0.01 '+this.currency:h`${PantryStock.price({...f,price:unit})}<small>每 100 g</small>`}</span>`
       })}<p class="marketNote">依總重與總價換算，幣別分開，容量不換重</p>`:
       h`<p class="marketNote">登記總重與總價，可比較每百克價格</p>`}
       ${this.block('我的喜好',d=>Market.people(d).pref||'還沒填寫')}
       <div class="duoGrid">${this.data.map(d=>h`<button class="duoAct" data-a="buyFood:${d.id}" aria-label="採買${d.n}">列入採買</button>`)}</div>`
   },
   section(){
     return h`<div class="infoAnim">${[this.recap,this.flavor,this.nutrition,this.storage,this.stock][this.tab].call(this)}</div>`
   },
   results(){
     const q=this.filter.trim().toLowerCase().split(/\s+/).map(Pantry.key).filter(Boolean);
     const keys=this.keys,replace=keys[this.focusSlot],d=Pantry.get(replace);
     const order=Market.all.filter(x=>q.every(k=>x.terms.includes(k)||x.no===k||x.id.includes(k)));
     if(!q.length&&d)order.sort((a,b)=>Number(b.kind===d.kind)-Number(a.kind===d.kind));
     return h`<div class="duoPicks">${order.length?order.map(x=>h`<button data-a="duoChoose:${x.id}" ${keys.includes(x.id)?new Raw('disabled'):''}>
         ${greenhouse(x)}<b>${x.n}</b><small>${keys.includes(x.id)?'已選':x.kind}</small></button>`):
       h`<div class="duoNone">找不到這樣食材 ${btn('duoClear','清除搜尋','s sm')}</div>`}</div>`
   },
   pick(i){
     this.focusSlot=i;this.filter='';
     Sheet.open({title:i===-1?'移出哪一樣？':this.data[i]?'更換'+this.data[i].n:'加一樣食材',
      body:()=>i===-1?h`<div class="duoPicks">${this.data.map(d=>h`<button data-a="duoDrop:${d.id}">${greenhouse(d)}<b>${d.n}</b></button>`)}</div>`:
        h`<div class="duoPickSearch marketSearch">${ic('search')}<input id="duoQ" type="search" data-i="duoSearch" autocapitalize="off" autocomplete="off" aria-label="搜尋食材" placeholder="名稱、別名或食材編號" value="${this.filter}"></div>
          <div id="duoResults">${this.results()}</div>`})
   }
 };


 const update=()=>{
   const target=$('#duoDetails');if(!target)return;
   target.innerHTML=val(Board.section());
   $('.duoPanel .duoHint').textContent=Board.hint();
   $$('.duoPanel .informationTabs button').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===Board.tab)))
 };
 function show(a){
   Board.last=a.join('_');
   UI.go('kitchen','compare',Board.last,{top:true})
 }
 PAGES['kitchen-compare']=()=>Board.panel();
 BluuShowcase.pages.set('kitchen-compare',Board);
 ACTS.duoOpen=id=>{
   const from=UI.sub==='food'&&Pantry.get(id);
   if(from&&Market.back==='compare'&&Board.last)return show(ids(Board.last));
   Board.back=from?{id,sub:Market.back,tab:Market.tab,study:Market.detailPhoto?-1:Market.study}:null;
   Board.tab=from&&Market.tab===2?2:0;Board.mode=from&&Market.detailPhoto?3:from?Market.study:0;
   if(Life.noGL)Board.mode=3;
   show(ids(from?id:Board.last))
 };
 ACTS.duoBack=()=>{
   const back=Board.back;
   if(!back){
     if(window.BluuCooking?.returnFrame)return ACTS.marketBack();
     UI.go('kitchen','market','',{keep:1});return
   }
   UI.go('kitchen','food',back.id,{keep:1});Market.back=back.sub;
   ACTS.foodTab(back.tab);
   if(back.study)Market.inspect(back.study)
 };
 ACTS.duoMore=id=>{
   if(!Board.keys.includes(id))return;
   Board.last=Board.keys.join('_');
   UI.go('kitchen','food',id,{top:true});Market.back='compare'
 };
 ACTS.duoLook=i=>{
   i=+i;if(!vis[i]||Life.noGL&&i!==3)return;
   Board.mode=i;
   if(i!==3&&Board.active){
     Board.models=Board.keys.map(k=>model(k,i));Board.reset()
   }else Board.spin=false;
   BluuShowcase.overlay();update();
   $('[data-a="duoLook:'+i+'"]')?.focus({preventScroll:true})
 };
 ACTS.duoSpin=()=>{if(Board.active&&!Board.still){Board.spin=!Board.spin;Board.controls();Board.dirty=true}};
 ACTS.duoReset=()=>{Board.reset();Board.controls()};
 ACTS.duoTab=i=>{if(tabs[+i]){Board.tab=+i;update()}};
 ACTS.duoPay=key=>{Board.currency=key;update()};
 ACTS.duoPick=i=>{if(+i>=0&&+i<=2)Board.pick(+i)};
 ACTS.duoRemove=()=>{if(Board.keys.length>2)Board.pick(-1)};
 ACTS.duoDrop=id=>{
   if(!Board.keys.includes(id)||Board.keys.length<3)return;
   Sheet.close();show(Board.keys.filter(k=>k!==id))
 };
 ACTS.duoSearch=s=>{
   Board.filter=s;
   const res=$('#duoResults');if(!res)return;
   res.innerHTML=val(Board.results());res.closest('.body')?.scrollTo(0,0)
 };
 ACTS.duoClear=()=>{if($('#duoQ'))$('#duoQ').value='';ACTS.duoSearch('')};
 ACTS.duoChoose=id=>{
   const a=Board.keys,i=Board.focusSlot;
   if(i<0||i>2||a.includes(id)||!Pantry.get(id))return;
   a[i]=id;Sheet.close();show(a)
 };
 ACTS.duoPhotoSources=()=>Sheet.open({title:'照片與授權',body:()=>Board.data.map(d=>h`<section class="foodSource"><b>${d.n} · ${d.photoLabel||'實拍'}</b><p>${d.credit[0]}</p>
    <a href="${d.credit[3]}" target="_blank" rel="noopener noreferrer">Wikimedia Commons ${ic('right')}</a>
    <a href="${d.credit[2]}" target="_blank" rel="noopener noreferrer">${d.credit[1]} ${ic('right')}</a></section>`)});
 window.addEventListener('resize',()=>{if(Board.active)Board.dirty=true});
 return Board
})();
