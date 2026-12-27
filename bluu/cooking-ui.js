'use strict';
(()=>{
 const B=BluuTheaterBook,C=BluuCooking;
 const pick=id=>B.get(id)||B.get(C.selected)||B.list[0];
 const image=(d,alt=d.title)=>{
    const src=d.mix?Pantry.picture(d.icon):'img/feast/'+d.id+'.webp';
    return h`<img alt="${alt}" src="${window.BLUU_ASSETS?.[src]||src}" draggable="false">`
 };
 const fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
 const cameraNames={film:'分鏡',wide:'全景',chef:'布嚕',table:'近看',room:'廚房'};
 const action=(a,i,n,cls='')=>h`<button type="button" data-a="${a}" title="${n}" aria-label="${n}" class="${cls}">${ic(i)}</button>`;
 const open=id=>UI.go('kitchen','theater',pick(id).id);
 const love=d=>DB.pref('theaterFav',[]).includes(d.id);
 const mini=(d)=>h`<button class="dishChoice" data-a="ctDish:${d.id}" aria-pressed="${C.active&&d===C.d?'true':'false'}" style="--dish:${B.styles[d.region][1]}">
      <div>${image(d,'')}<i>${d.mix?'自由配':d.id}</i>${love(d)?ic('heart'):''}</div>
      <strong>${d.title}</strong><span>${d.mix?d.items.join('、'):d.i===10?'無酒精高湯':B.pots[d.pan]} · ${fmt(d.sec)}</span>
    </button>`;
 const special=d=>d.i===10?'無酒精高湯版':d.i===1?'無酒精醬汁':d.room;
 const warning='演出時間與真實烹調分開，請勿依畫面判斷熟度。';
 const paired=(d,caption='料理劇場')=>h`<button class="dishLink" data-a="ctDish:${d.id}">${image(d,'')}<span><small>${caption}</small><b>${d.title}${d.i===10?' · 無酒精版':''}</b></span>${ic('play')}</button>`;
 const Label=(el,x)=>{if(el&&el.textContent!==String(x))el.textContent=x};
 const pressed=(el,on)=>{if(el&&el.getAttribute('aria-pressed')!==String(on))el.setAttribute('aria-pressed',String(on))};
 const $p=s=>document.querySelector('#ctPanel '+s);
 Object.assign(C,{
  // A playlist is local to this one visit. It snapshots the filtered order,
  // so changing a heart while watching cannot skip a film.
  episode(ids,index,resume=true){
    const d=B.get(ids[index]);
    if(!d||!Stage.ok||!this.active||!ids[index])return;
    const {mode,rate}=this;
    Sheet.closeAll(true);
    UI.go('kitchen','theater',d.id,{hist:1,quiet:1,top:true});
    try{history.replaceState({tab:'kitchen',sub:'theater',arg:d.id},'','#kitchen-theater/'+d.id)}catch{}
    if(this.d!==d||!this.active)return;
    this.series={ids,index};
    this.rate=rate;this.playing=resume;this.lastClock=null;this.camera(mode);
    this.display(true)
  },
  episodeEnded(){
    const run=this.series;
    if(!run||run.index>=run.ids.length-1)return;
    // Run only after the current frame has been drawn. Check the reference
    // again in case the user left, rewound, paused or opened another view.
    queueMicrotask(()=>{
      if(this.active&&this.series===run&&!this.clean&&!this.inspecting&&!this.seeking&&
        !Sheet.st.length&&!document.hidden&&this.time>=this.d.sec)
        this.episode(run.ids,run.index+1)
    })
  },
  seriesInfo(){
    const el=$('#ctSeries'),s=this.series;
    if(!el)return;
    el.hidden=!s;
    if(!s)return;
    const n=s.index+1,done=n===s.ids.length&&!this.clean&&this.time>=this.d.sec;
    Label($('#ctOrdinal'),(done?'已看完':'連播')+' · '+n+' / '+s.ids.length);
    $('#ctSeries [data-a="ctEpisode:-1"]').disabled=n===1;
    $('#ctSeries [data-a="ctEpisode:1"]').disabled=n===s.ids.length
  },
  // A temporary bookmark belongs to this detour, never to a real cooking timer.
  rememberFrame(){
    const id=pick(UI.arg).id;
    this.returnFrame=this.active?{
      id,time:this.time,rate:this.rate,mode:this.mode,clean:this.clean,beforeTidy:this.beforeTidy,series:this.series,
      playing:this.playing||Sheet.st.some(s=>s.ctWasRunning),
      hands:this.hands?.save(),turntable:this.inspecting,spin:this.spin,wasPlaying:this.wasPlaying,
      savedView:this.savedView,manual:this.manual,
      orbit:{...W.orbit},zm:W.zm,zmT:W.zmT
    }:{id,time:0};
  },
  restoreFrame(){
    const q=this.returnFrame;
    this.returnFrame=null;
    if(!q||q.id!==this.d.id||!q.orbit)return;
    this.rate=q.rate;this.clean=q.clean;this.mode=q.mode;this.series=q.series||null;
    this.beforeTidy=q.beforeTidy;this.playing=q.playing;
    this.hands?.load(q.hands);
    this.installTime(q.time,true);
    if(q.turntable){
      this.inspect(true);this.spin=q.spin;
      this.wasPlaying=q.wasPlaying;this.savedView=q.savedView;
    }
    this.manual=q.manual;
    Object.assign(W,{orbit:{...q.orbit},zm:q.zm,zmT:q.zmT,snap:1});
    this.aim();W.stepCam(1/60);this.lastClock=null;this.stillCount=0;
    this.display(true)
  },
  returnButton(){
    const q=this.returnFrame;
    if(!q)return '';
    const d=B.get(q.id);
    const where=q.turntable?'成品展示':q.hands?'一起做':q.clean?'餐後整理':fmt(q.time);
    return h`<button class="ctReturn" data-a="marketBack">${image(d,'')}<span><small>回到料理劇場 · ${where}</small><b>${d.title}${d.i===10?' · 無酒精版':''}</b></span>${ic('right')}</button>`
  },
  promo(){
    const id=B.get(this.selected)?.mix?'003':this.selected||'003';
    return h`<div class="cookDoor"><button class="ctPromo" data-a="ctDish:${id}">
      <div><small>BLUU COOKING THEATER</small><strong>布嚕料理劇場</strong><span><i>${ic('play')}</i> 20 道中華料理</span></div>
      <div aria-hidden="true">${image(B.get(16),'')}${image(B.get(3),'')}</div>
     </button>${BluuCounter.enter()}</div>`
  },
  recipe(r){const d=B.match(r);return d?paired(d,d.title===r.n?'看布嚕做這道菜':'相關料理演出'):BluuCounter.fromRecipe(r)},
  related(item){
    const l=B.list.filter(d=>d.items.some(n=>Pantry.find(n)===item));
    return l.length?h`<div class="ctRelated"><h3>跟布嚕看料理</h3>${l.slice(0,3).map(d=>paired(d,B.pots[d.pan]+' · '+fmt(d.sec)))}</div>`:''
  },
  label(){return pick(UI.arg).title+'的 3D 演出。輕觸布嚕或廚具，滑動可以轉動鏡頭。'},
  overlay(){
    const d=pick(UI.arg);
    return h`<div class="ctOverlay">
      <div class="ctTop"><button data-a="${d.mix?'counterEdit:'+d.id:window.TableToys?.visit?'tableBack':'go:kitchen'}">${ic('left')}${d.mix?'料理台':window.TableToys?.visit?'收藏冊':'小廚房'}</button><b id="ctRoom">${special(d)}</b>${action('ctPhoto','camera','拍照留念')}</div>
      <div class="ctLens">
         ${action('ctLens','eye','選擇視角')}<button data-a="ctLens" id="ctMode">${cameraNames[this.active?this.mode:'film']}</button>
      </div>
      <button class="ctInspect" data-a="ctInspect">${ic('pot')}<span id="ctInspectLabel">看成品</span></button>
      ${action('ctInfo','info','場景互動說明','ctInfo')}
      <div class="ctNoGL">${image(d)}<span>這台裝置無法顯示即時 3D，可查看分鏡和成品。</span></div>
    </div>`
  },
  page(id){
    const d=pick(id);
    return h`<article id="ctPanel" style="--dish:${B.styles[d.region][1]}">
      <div class="ctHeading">
       <div><small>BLUU COOKING THEATER</small>
        <h1>${d.title}</h1>
       </div>
       <div class="ctHeadActions">${action('ctFavorite','heart','收藏這道料理','ctLike')}<button data-a="ctGallery">${ic('layers')}換菜</button></div>
      </div>
      ${d.mix?h`<button class="ctIngredientsLine" data-a="counterEdit:${d.id}">${d.mix.ids.map(x=>greenhouse(Pantry.get(x)))}<span>${d.items.join('、')}</span> ${ic('tune')}</button>`:''}
      <div id="ctSeries" hidden>
        ${action('ctEpisode:-1','prev','上一道')}
        <b id="ctOrdinal" aria-live="polite"></b>
        ${action('ctEpisode:1','next','下一道')}
        <button data-a="ctSingle">取消連播</button>
      </div>
      <section class="ctDishView" aria-label="成品展示">
        <small>${d.mix?'自由料理':('NO.'+d.id)} · ${d.en}</small>
        <p>${d.highlight}</p>
        <div class="ctViews">
         <button data-a="ctSpin" aria-pressed="false">${ic('play')}旋轉</button>
         <button data-a="ctOver">${ic('eye')}俯視</button>
         <button data-a="ctReset">${ic('camera')}回正</button>
        </div>
        <p class="ctNotice">拖曳可環看擺盤，雙指開合或滾輪可查看細節。</p>
      </section>
      <section id="ctTogether" aria-label="跟布嚕一起做" hidden></section>
      <div class="ctPhase"><span id="ctStep">01 / 06</span><strong id="ctTitle">${B.stages[0]}</strong>${this.hands?.entry()}<button data-a="ctCue" id="ctShots">${d.cuts} 鏡 ${ic('right')}</button></div>
      <p id="ctWords">${d.beats[0].n}</p>
      <div class="ctTransport">
       <div class="ctBar"><span id="ctPosition">00:00</span><input aria-label="演出進度" type="range" min="0" step="0.05" max="${d.sec}" value="0" data-i="ctScrub" id="ctSeek"><span id="ctLength">${fmt(d.sec)}</span></div>
       <div class="ctKeys">
        <button data-a="ctRate" aria-label="播放速度" id="ctRate">1×</button>
        ${action('ctJump:-1','prev','上一鏡')}
        ${action('ctPlay','play','播放','ctPlay')}
        ${action('ctJump:1','next','下一鏡')}
        ${action('ctCue','list','查看全部分鏡')}
        <button data-a="ctFoley" data-q="1" class="ctFoley" aria-label="料理音效">${ic('voice')}</button>
       </div>
      </div>
      <div class="ctSteps" aria-label="六個料理階段">${B.stages.map((n,i)=>h`<button data-a="ctStep:${i}" aria-pressed="${i===0?'true':'false'}"><i>0${i+1}</i>${n}</button>`)}</div>
      <div class="ctTools">
       <button data-a="ctDishInfo">${ic('pot')}食材</button>
       <button data-a="ctClock">${ic('timer')}<span data-ctclock>計時</span></button>
       <button data-a="ctFriend">${ic('paw')}芝芝</button>
       <button data-a="ctTidy">${ic('spark')}收拾</button>
      </div>
      <p class="ctSafety">${d.i===10?'傳統菜名，演出全程使用無酒精高湯。':''}${warning}</p>
      <div class="ctNext"><h2>接著看</h2><button data-a="ctGallery">全部 20 道 ${ic('right')}</button></div>
      <div class="ctMore">${[0,1,2].map(i=>mini(B.list[(d.i+i)%B.list.length]))}</div>
    </article>`
  },
  rebind(){this.display(true)},
  display(force=false){
    if(force&&!KitchenFoley.enabled(this))KitchenFoley.reset();
    const d=this.d,v=this.v;
    if(!this.active||!v||!$('#ctPanel'))return;
    const hkey=[this.d.id,this.clean,v.shot.index,this.rate,this.playing,this.friend,this.inspecting,this.spin,this.mode,KitchenFoley.muted,Snd.on,this.time===this.d.sec].join('|');
    if(force||hkey!==this.drawn||this.panel!==$('#ctPanel')){
       this.drawn=hkey;this.panel=$('#ctPanel');this.seriesInfo();this.hands?.render();
       if(force&&clock.end)clock.tick();
       this.panel.classList.toggle('isDish',!!this.inspecting);
       $('.ctOverlay')?.classList.toggle('isDish',!!this.inspecting);
       Label($('#ctInspectLabel'),this.inspecting?'回到劇場':'看成品');
       pressed($('.ctInspect'),!!this.inspecting);
       const sp=$p('[data-a="ctSpin"]');
       if(sp){
          pressed(sp,!!this.spin);
          sp.innerHTML=val(ic(this.spin?'pause':'play'))+(this.spin?'暫停':'旋轉')
       }
       Label($('#ctStep'),this.clean?'＋':('0'+(v.j+1))+' / 06');
       Label($('#ctTitle'),this.clean?'餐後整理':v.stage.n);
       Label($('#ctShots'),this.clean?'回到分鏡 ›':(v.shot.index+1)+' / '+d.cuts+' 鏡 ›');
       const audio=$p('.ctFoley');
       if(audio){
          const enabled=Snd.on&&!KitchenFoley.muted;
          pressed(audio,enabled);
          audio.innerHTML=val(ic(enabled?'voice':'mute'));
          audio.title=!Snd.on?'已關閉全域音效':enabled?'關閉料理音效':'開啟料理音效';
          audio.setAttribute('aria-disabled',String(!Snd.on))
       }
       Label($('#ctRate'),this.rate+'×');Label($('#ctMode'),cameraNames[this.mode]);
       Label($('#ctWords'),this.clean?'洗洗餐具，擦乾工作台。':v.beat.n);
       Label($('#ctLength'),fmt(this.clean?9:d.sec));
       const p=$p('.ctPlay'),done=this.time>=(this.clean?9:d.sec);
       const n=this.playing?'暫停':done?'再看一次':'播放';
       if(p&&(p.title!==n||force)){
          p.title=n;p.setAttribute('aria-label',n);
          p.innerHTML=val(ic(this.playing?'pause':'play'))
       }
       const bar=$('#ctSeek');if(bar)bar.max=this.clean?'9':String(d.sec);
       const loved=love(d);
       pressed($p('.ctLike'),loved);$p('.ctLike')?.setAttribute('aria-label',loved?'取消收藏':'收藏這道料理');
       pressed($p('[data-a="ctFriend"]'),this.friend);pressed($p('[data-a="ctTidy"]'),this.clean);
       $$('#ctPanel .ctSteps button').forEach((b,i)=>pressed(b,!this.clean&&i===v.j))
    }
    const seek=$('#ctSeek');
    if(seek&&!this.seeking&&absDiff(+seek.value,this.time)>.024)seek.value=this.time;
    if(seek)seek.style.setProperty('--done',(100*this.time/+seek.max).toFixed(3)+'%');
    Label($('#ctPosition'),fmt(this.time))
  }
 });
 const absDiff=(a,b)=>Math.abs(a-b);
 BluuShowcase.pages.set('kitchen-theater',C);
 PAGES['kitchen-theater']=id=>C.page(id);
 ACTS.ctDish=open;
 ACTS.ctInspect=()=>C.inspect();
 ACTS.ctViewDish=()=>{Sheet.closeAll(true);if(C.active)C.inspect(true)};
 ACTS.ctSpin=()=>{if(!C.inspecting)return;C.spin=!C.spin;C.lastClock=null;C.display(true)};
 ACTS.ctOver=()=>{if(!C.inspecting)return;W.orbit.tp=.997;W.orbit.idle=0;W.zmT=1;C.stillCount=0};
 ACTS.ctReset=()=>{if(!C.inspecting)return;C.spin=false;C.camera(C.mode)};
 ACTS.ctPlay=()=>C.toggle();
 ACTS.ctStep=j=>{if(C.active){const s=C.d.segments[+j];if(s)C.go(s.start,C.playing)}};
 ACTS.ctJump=n=>{if(C.active){const d=C.d,slot=C.clean?0:C.v.shot.index;
   const x=clamp(slot+Number(n),0,d.shots.length-1);
   C.go(slot===x&&+n>0?d.sec:d.shots[x].start,C.playing)
 }};
 ACTS.ctFoley=()=>{
   if(!Snd.on){toast('全域音效已關閉，可在「我的」設定中開啟。');return}
   KitchenFoley.muted=!KitchenFoley.muted;DB.setPref('kitchenQuiet',KitchenFoley.muted);
   KitchenFoley.sync(C);C.display(true);toast(KitchenFoley.muted?'已關閉料理音效':'已開啟料理音效')
 };
 ACTS.ctRate=()=>{KitchenFoley.reset();const r=[.5,.75,1,1.5,2,4];C.rate=r[(r.indexOf(C.rate)+1)%r.length];C.lastClock=null;C.display(true)};
 ACTS.ctScrub=t=>{if(C.active)C.go(+t,C.playing,C.clean)};
 ACTS.ctTidy=()=>{if(C.active)C.clean?C.go(C.beforeTidy||0,false):(C.beforeTidy=C.time,C.go(0,true,true))};
 ACTS.ctPhoto=()=>{if(C.active){C.playing=false;C.spin=false;C.display(true);Album.capture()}};
 ACTS.ctFavorite=()=>{
    const d=pick(UI.arg),f=new Set(DB.pref('theaterFav',[]));
    if(f.has(d.id))f.delete(d.id);else f.add(d.id);
    DB.setPref('theaterFav',[...f]);
    if(!d.mix&&love(d))window.TableToys?.keep('dish',d.id);
    C.display(true);toast(f.has(d.id)?'已收藏這道料理':'已取消收藏')
 };
 ACTS.ctFriend=()=>{C.friend=!C.friend;C.stillCount=0;DB.setPref('theaterFriend',C.friend);C.display(true)};

 const galleryTabs=[['all','全部'],['fave','最愛'],...Object.entries(B.pots).filter(([k])=>B.list.some(d=>d.pan===k))];
 const filtered=key=>key==='fave'?[...B.list.filter(love),...DB.pref('theaterFav',[]).filter(BluuCounter.isKey).map(BluuCounter.resolve).filter(Boolean)]:B.list.filter(d=>key==='all'||d.pan===key);
 const galleryBody=key=>{
   const list=filtered(key);
   return h`<div class="ctFilters">${galleryTabs.map(([v,n])=>h`<button data-a="ctFilter:${v}" aria-pressed="${String(v===key)}">${n}</button>`)}</div>
     ${list.length>1&&C.active?h`<button class="ctRun" data-a="ctRun:${key}">${ic('play')}連播這 ${list.length} 道 <span>共 ${fmt(list.reduce((s,d)=>s+d.sec,0))}</span></button>`:''}
     ${list.length?h`<div class="ctGallery">${list.map(mini)}</div>`:h`<p class="ctNotice">還沒收藏料理，按菜名旁的愛心就能收在這裡。</p>`}`
 };
 const foodItems=d=>h`<div class="ctIngredients">${d.items.map(n=>{
   const ing=Pantry.find(n);
   if(!ing)return h`<span>${n}</span>`;
   const url=Pantry.picture(ing.id);
   return h`<button data-a="foodOpen:${ing.id}:ct"><img alt="" src="${window.BLUU_ASSETS?.[url]||url}">${n} ${ic('right')}</button>`
 })}</div>`;
 const guide=(d,cue=false)=>d.segments.map(s=>h`<section class="ctCuePart"><h3><span>0${s.j+1}</span>${s.n}</h3>${s.lines.map(l=>{
   const shots=d.shots.filter(x=>x.beat===l);
   return h`<div class="ctBeat"><button data-a="ctGo:${l.first}" aria-pressed="${String(C.active&&!C.clean&&C.v.beat===l)}"><small>${fmt(l.start)}</small><b>${l.n}</b>${Stage.ok?ic('play'):''}</button>
    ${cue&&Stage.ok?h`<div>${shots.map(x=>h`<button data-a="ctGo:${x.index}" aria-label="第 ${x.index+1} 鏡，${fmt(x.start)}" aria-pressed="${String(C.active&&!C.clean&&x.index===C.v.shot.index)}">鏡 ${x.index+1}</button>`)}</div>`:''}</div>`
 })}</section>`);
 function show(title,body,foot,onClose){
   const resume=C.playing&&C.active;
   if(C.active){C.playing=false;C.display(true)}
   Sheet.open({title,body,foot,ctWasRunning:resume,onClose:()=>{
     if(C.active&&resume){C.lastClock=null;C.playing=true;C.display(true)}
     onClose?.()
   }})
 }
 Object.assign(C,{
   showDish(){
     const d=pick(UI.arg);
     show(d.title,()=>h`<div class="ctFoodCard" style="--dish:${B.styles[d.region][1]}">
       ${image(d)}<div><small>${d.mix?'自由料理':('NO.'+d.id)} · ${fmt(d.sec)}</small>
       <h3>${d.en}</h3><b>${d.highlight}</b></div>
      </div>
      ${Stage.ok&&!this.inspecting?btn('ctViewDish','360° 看成品','s','eye'):''}
      <div class="ctDetails"><span>${d.room}</span>${d.equipment.map(n=>h`<span>${n}</span>`)}</div>
      <h3>演出食材</h3>${foodItems(d)}
      <p class="ctNotice">${d.i===10?'保留傳統菜名，劇中只使用無酒精高湯。':''}這是虛擬料理的素材，非完整配方或過敏原清單。${warning}</p>`,
      ()=>h`<div class="ctPair">${btn('ctCue','看分鏡','s','list')}${btn('ctFridge','對照冰箱','','pot')}</div>`)
   },
   showCue(){
     const d=pick(UI.arg);
     show(d.title+' · '+d.cuts+' 鏡',()=>h`<p class="ctNotice">${Stage.ok?'選擇動作或鏡號，直接跳到該段演出。':'這台裝置可瀏覽演出分鏡與菜色。'}</p>${guide(d,true)}`)
   },
   showProgress(id){
     if(!this.active)return;
     const d=C.d,inOven=id==='oven'&&d.pan!=='bake';
     show(inOven?'烤箱料理':d.title+' · 演出進度',()=>inOven?h`<div class="ctGallery">${B.list.filter(x=>x.pan==='bake').map(mini)}</div>`:
       h`<div class="ctCuePart"><h3>${C.v.stage.n} · ${fmt(C.time)} / ${fmt(d.sec)}</h3><p>${C.v.beat.n}</p></div>
       <p class="ctNotice">這段演出還有 ${fmt(Math.ceil(d.sec-C.time))}。${warning}</p>
       <div class="ctPair">${btn('ctCue','檢視分鏡','s','list')}${btn('ctClock','獨立計時器','','timer')}</div>`)
   },
   showFridge(){
     const d=pick(UI.arg);
     show('冰箱裡有什麼',()=>h`<p class="ctNotice">對照「${d.title}」的演出食材。只讀取現有庫存。</p>
      <div class="ctStock">${d.items.map(n=>{
        const got=inFridge(n);
        return h`<div><strong>${n}</strong><span>${got.length?got.map(g=>nq(g.q,g.u)+' · '+g.z).join('、'):'未登記'}</span></div>`
      })}</div>
      ${btn('go:kitchen:fridge','打開我的冰箱','s','right')}`)
   },
   showFriend(){
     show('芝芝的食材籃',()=>h`<p class="ctNotice">芝芝正在幫布嚕整理「${this.d.title}」的食材。</p>${foodItems(this.d)}${btn('go:kitchen:market','翻開食材大全','s','book')}`)
   }
 });
 ACTS.ctRun=key=>{
   const ids=filtered(key).map(d=>d.id);
   if(ids.length>1)C.episode(ids,0)
 };
 ACTS.ctEpisode=k=>{
   const s=C.series;
   if(s)C.episode(s.ids,s.index+Number(k),C.inspecting?C.wasPlaying:C.playing)
 };
 ACTS.ctSingle=()=>{C.series=null;C.display(true)};
 ACTS.ctFilter=k=>{const e=$('#ctBrowse');if(e)e.innerHTML=val(galleryBody(k))};
 ACTS.ctGallery=()=>show('料理選單 · 中華料理',()=>h`<div id="ctBrowse">${galleryBody('all')}</div>`);
 ACTS.ctGo=k=>{
   if(!C.active)return;
   const s=C.d.shots[+k];if(!s)return;
   Sheet.closeAll(true);C.go(s.start,C.playing)
 };
 ACTS.ctCue=()=>C.showCue();
 ACTS.ctDishInfo=()=>C.showDish();
 ACTS.ctFridge=()=>C.showFridge();
 ACTS.ctCamera=k=>{Sheet.close();if(C.inspecting)C.inspect(false);C.camera(k)};
 ACTS.ctLens=()=>show('攝影機視角',()=>h`<div class="ctViews">${Object.entries(cameraNames).map(([k,n],i)=>h`<button data-a="ctCamera:${k}" aria-pressed="${String(C.mode===k)}">${ic(['play','eye','paw','pot','house'][i])}${n}</button>`)}</div>
  <p class="ctNotice">滑動背景可以轉動鏡頭，雙指開合或使用滾輪縮放。再選一次視角就能回正。</p>`);
 ACTS.ctInfo=()=>show('跟布嚕一起做飯',()=>h`
    <p class="ctNotice">開啟廚房視角，就能直接輕觸物品。演出可以隨時暫停和換鏡。</p>
    <div class="ctStock">${[['布嚕','摸摸鼻子、耳朵或臉頰'],['鍋子、烤箱','查看進度及料理'],['冰箱','對照現有食材'],['食譜書','選擇分鏡'],['料理鐘','設定獨立計時器'],['料理','查看食材與器皿'],['餐桌前緣','享用美食'],['水槽','餐後清潔演出']].map(([n,f])=>h`<div><b>${n}</b><span>${f}</span></div>`)}</div>
    ${btn('ctCamera:room','看看整間廚房','','house')}`);
 // A wall-clock timer deliberately has no reference to the film timeline.
 // Persist a deadline, not the remaining ticks. Browser sleep cannot falsely
 // advance a recipe or confirm a meal.
 const clockKey='bluu.kitchen.clock.v1';
 const clock={
   end:0,handle:0,
   init(){
     try{this.end=Math.max(0,Number(localStorage.getItem(clockKey))||0)}catch{}
     if(this.end){if(this.end>Date.now())this.start();else this.reset()}
   },
   reset(){
     this.end=0;clearInterval(this.handle);this.handle=0;
     try{localStorage.removeItem(clockKey)}catch{}
     this.tick()
   },
   set(seconds){
     Snd.unlock();this.end=Date.now()+Math.round(seconds*1000);
     try{localStorage.setItem(clockKey,String(this.end))}catch{}
     this.start()
   },
   start(){clearInterval(this.handle);this.handle=setInterval(()=>this.tick(),350);this.tick()},
   tick(){
     const s=Math.max(0,Math.ceil((this.end-Date.now())/1000));
     if(this.end&&!s){
       this.reset();Snd.play('ding');toast('料理計時結束，請查看實際狀況。');
       if(Sheet.top()?.ctTimer)Sheet.refresh();return
     }
     for(const el of $$('[data-ctclock]'))Label(el,s?fmt(s):'計時');
     Label($('#ctRemaining'),fmt(s))
   },
   show(){
     Sheet.open({title:'料理計時器',ctTimer:true,body:()=>h`
      <p class="ctNotice">這裡使用真實時間，快轉、暫停或切換料理都不會影響計時。請保持頁面開啟，背景或鎖定時可能無法準時提醒。</p>
      ${this.end?h`<div id="ctRemaining" role="timer">${fmt(Math.max(0,Math.ceil((this.end-Date.now())/1000)))}</div>${btn('ctClockStop','取消計時','s','stop')}`:h`
       <form class="ctTimerForm" data-s="ctClockSet">
        <label>分鐘<input name="minute" type="number" min="0" max="720" step="1" value="5" required class="in" inputmode="numeric"></label>
        <label>秒<input name="second" type="number" min="0" max="59" step="1" value="0" required class="in" inputmode="numeric"></label>
        <button class="btn" type="submit">${ic('timer')}開始計時</button>
       </form>`}`})
   }
 };
 C.timer=clock;C.showClock=()=>clock.show();
 ACTS.ctClock=()=>clock.show();
 ACTS.ctClockStop=()=>{clock.reset();Sheet.close();toast('已取消計時')};
 ACTS.ctClockSet=v=>{
    const sec=Number(v.minute)*60+Number(v.second);
    if(!Number.isInteger(sec)||sec<1||sec>43259)return toast('請輸入有效的計時長度');
    clock.set(sec);Sheet.close();toast('已開始計時')
 };
 clock.init();
 document.addEventListener('pointerdown',ev=>{if(ev.target.id==='ctSeek'){C.seeking=true;KitchenFoley.reset()}});
 for(const evt of ['pointerup','pointercancel','blur'])window.addEventListener(evt,()=>{if(C.seeking){C.lastClock=null;C.seeking=false}});
})();
