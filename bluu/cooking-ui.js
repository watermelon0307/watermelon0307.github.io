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
 const open=id=>UI.go('kitchen','theater',pick(id).id,{top:true});
 const love=d=>DB.pref('theaterFav',[]).includes(d.id);
 const mini=(d)=>h`<button class="dishChoice" data-a="ctDish:${d.id}" aria-pressed="${C.active&&d===C.d?'true':'false'}" style="--dish:${B.styles[d.region][1]}">
      <div>${image(d,'')}<i>${d.mix?'自由配':d.id}</i>${love(d)?ic('heart'):''}</div>
      <strong>${d.title}</strong><span>${d.mix?d.items.join('、'):d.i===10?'無酒精高湯':B.pots[d.pan]} · ${fmt(d.sec)}</span>
    </button>`;
 const special=d=>d.i===10?'無酒精高湯版':d.i===1?'無酒精醬汁':d.room;
 const warning='演出僅供欣賞，請另計時並確認熟度';
 // 6 real WebGL chapter stills per film. A 3D client only fetches
 // these if the user opens the chapter picker.
 const frame=(d,j)=>{
    const src='img/feast/stages_'+d.id+'.webp';
    return h`<span class="ctPlate" style="--cx:${-(j%3)*100}%;--cy:${j>=3?-100:0}%"><img alt="" src="${window.BLUU_ASSETS?.[src]||src}" decoding="async" draggable="false"></span>`
 };
 document.addEventListener('error',e=>{
   const f=e.target;
   if(f?.matches?.('.ctPlate img')){
     f.closest('.ctPlate').hidden=true;
     f.closest('.ctPaper')?.classList.add('plain')
   }
 },true);
 const paper={
   spot(d){
     if(this.visit!==UI.visit||this.d!==d){
       this.visit=UI.visit;this.d=d;
       const prev=C.returnFrame;
       this.at=prev?.id===d.id&&prev.paper&&d.shots[prev.index]?prev.index:0;
       this.cover=false
     }
     return d.shots[this.at]
   },
   picture(d){
     const s=this.spot(d);
     return h`<div class="ctNoGL ctPaper ${d.mix||this.cover?'plain':''}">
       <div class="ctStaticDish">${image(d)}</div>
       ${!d.mix?frame(d,s.j):''}
       ${!d.mix?h`<button data-a="ctCover" class="ctCover" aria-pressed="${this.cover}">${ic(this.cover?'book':'pot')}${this.cover?'看圖解':'看成品'}</button>`:''}
       <div class="ctPageArrows">${action('ctLeaf:-1','left','上個階段')}<b>圖解 · ${s.j+1} / 6</b>${action('ctLeaf:1','right','下個階段')}</div>
     </div>`
   },
   turn(index,cover=false){
     if(!Life.noGL||UI.tab!=='kitchen'||UI.sub!=='theater')return;
     const d=pick(UI.arg);
     if(!d.shots[index])return;
     this.spot(d);this.at=index;this.cover=cover;
     const a=document.activeElement,cmd=a?.closest('.ctPaper')&&a.dataset.a;
     this.paint(true);
     if(cmd)$$('.ctPaper [data-a]').find(b=>b.dataset.a===cmd)?.focus({preventScroll:true})
   },
   paint(replace=false){
     const d=pick(UI.arg),s=this.spot(d),shell=$('.ctPaper');
     if(!shell)return;
     if(replace){
       const layer=$('.ctPlate',shell),toggle=$('.ctCover',shell);
       if(layer){
         layer.style.setProperty('--cx',-(s.j%3)*100+'%');
         layer.style.setProperty('--cy',s.j>=3?'-100%':'0%')
       }
       if(toggle){
          pressed(toggle,this.cover);
          toggle.innerHTML=val(this.cover?h`${ic('book')}看圖解`:h`${ic('pot')}看成品`)
       }
       shell.classList.toggle('plain',!!d.mix||!!this.cover||!!layer?.hidden);
       Label($('.ctPageArrows b',shell),'圖解 · '+(s.j+1)+' / 6')
     }
     Label($('#ctStep'),'0'+(s.j+1)+' / 06');
     Label($('#ctTitle'),B.stages[s.j]);
     Label($('#ctShots'),d.cuts+' 鏡 ›');
     Label($('#ctWords'),s.beat.n);
     $('#ctWords')?.setAttribute('aria-live','polite');
     const lines=d.segments[s.j].lines,el=$('#ctLines');
     if(el){
       const focused=document.activeElement?.closest('#ctLines');
       el.hidden=lines.length<2;
       el.innerHTML=el.hidden?'':val(h`${lines.map((l,i)=>h`<button data-a="ctLine:${l.first}" aria-pressed="${s.beat===l}" aria-label="動作 ${i+1} · ${l.n}">${i+1}</button>`)}`);
       if(focused)$('[aria-pressed=true]',el)?.focus({preventScroll:true})
     }
     $$('#ctPanel .ctSteps button').forEach((b,i)=>pressed(b,i===s.j));
     this.heart(d)
   },
   heart(d){
     const b=$p('.ctLike'),on=love(d);
     pressed(b,on);
     b?.setAttribute('aria-label',on?'取消收藏':'收藏這道料理');
     if(b)b.title=b.getAttribute('aria-label')
   }
 };
 const sceneGrid=d=>d.mix?'':h`<div class="ctGrid" aria-label="選擇料理階段">${d.segments.map(s=>h`<button data-a="ctChapter:${s.first}" aria-pressed="${C.active?!C.clean&&C.v.j===s.j:Life.noGL&&paper.spot(d).j===s.j}">${frame(d,s.j)}<b>${s.n}</b></button>`)}</div>`;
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
    }:{id,time:0,paper:true,index:paper.spot(pick(id)).index};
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
    const where=q.paper?B.stages[d.shots[q.index]?.j||0]:q.turntable?'成品展示':q.hands?'一起做':q.clean?'餐後整理':fmt(q.time);
    return h`<button class="ctReturn" data-a="marketBack">${image(d,'')}<span><small>回到料理劇場 · ${where}</small><b>${d.title}${d.i===10?' · 無酒精版':''}</b></span>${ic('right')}</button>`
  },
  promo(){
    const id=B.get(this.selected)?.mix?'003':this.selected||'003';
    return h`<div class="cookDoor"><button class="ctPromo" data-a="ctDish:${id}">
      <div><strong>布嚕料理劇場</strong><span><i>${ic('play')}</i> 20 道中華料理</span></div>
      <div aria-hidden="true">${image(B.get(16),'')}${image(B.get(3),'')}</div>
     </button>${BluuCounter.enter()}</div>`
  },
  recipe(r){const d=B.match(r);return d?paired(d,d.title===r.n?'看布嚕做這道菜':'相關料理演出'):BluuCounter.fromRecipe(r)},
  related(item){
    const l=B.list.filter(d=>d.items.some(n=>Pantry.find(n)===item));
    return l.length?h`<div class="ctRelated"><h3>跟布嚕看料理</h3>${l.slice(0,3).map(d=>paired(d,B.pots[d.pan]+' · '+fmt(d.sec)))}</div>`:''
  },
  label(){return pick(UI.arg).title+(Life.noGL?'的料理圖解':'的料理演出，拖曳轉動鏡頭')},
  onPaper(){paper.paint()},
  overlay(){
    const d=pick(UI.arg);
    return h`<div class="ctOverlay">
      <div class="ctTop"><button data-a="${d.mix?'counterEdit:'+d.id:window.TableToys?.visit?'tableBack':'go:kitchen'}">${ic('left')}${d.mix?'料理台':window.TableToys?.visit?'收藏冊':'小廚房'}</button><b id="ctRoom">${special(d)}</b>${action('ctPhoto','camera','拍照留念')}</div>
      <div class="ctLens">
         ${action('ctLens','eye','選擇視角')}<button data-a="ctLens" id="ctMode">${cameraNames[this.active?this.mode:'film']}</button>
      </div>
      <button class="ctInspect" data-a="ctInspect">${ic('pot')}<span id="ctInspectLabel">看成品</span></button>
      ${action('ctInfo','info','場景互動說明','ctInfo')}
      ${Life.noGL?paper.picture(d):''}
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
        <p class="ctNotice">拖曳旋轉，雙指或滾輪縮放</p>
      </section>
      <section id="ctTogether" aria-label="跟布嚕一起做" hidden></section>
      <div class="ctPhase"><span id="ctStep">01 / 06</span><strong id="ctTitle">${B.stages[0]}</strong>${this.hands?.entry()}<button data-a="ctCue" id="ctShots">${d.cuts} 鏡 ${ic('right')}</button></div>
      <div class="ctSentence"><p id="ctWords">${d.beats[0].n}</p><div id="ctLines" role="group" aria-label="本階段動作" hidden></div></div>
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
       <button data-a="ctClock">${ic('timer')}<span data-ctclock>${clock.summary()}</span></button>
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
    // The next episode and command-panel actions can resume a paused scene
    // without dispatching a click event on the player.
    if(force&&Stage.ok&&!Stage.running)Stage.schedule();
    const hkey=[this.d.id,this.clean,v.shot.index,this.rate,this.playing,this.friend,this.inspecting,this.spin,this.mode,KitchenFoley.muted,Snd.on,this.time===this.d.sec].join('|');
    if(force||hkey!==this.drawn||this.panel!==$('#ctPanel')){
       this.drawn=hkey;this.panel=$('#ctPanel');this.seriesInfo();this.hands?.render();
       if(force&&clock.items.length)clock.tick();
       this.panel.classList.toggle('isDish',!!this.inspecting);
       $('.ctOverlay')?.classList.toggle('isDish',!!this.inspecting);
       Label($('#ctInspectLabel'),this.inspecting?'回到劇場':'看成品');
       pressed($('.ctInspect'),!!this.inspecting);
       const sp=$p('[data-a="ctSpin"]');
       if(sp){
          pressed(sp,!!this.spin);
          sp.innerHTML=val(ic(this.spin?'pause':'play'))+(this.spin?'暫停':'旋轉')
       }
       $('#ctWords')?.removeAttribute('aria-live');
       const lines=$('#ctLines');if(lines)lines.hidden=true;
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
       paper.heart(d);
       pressed($p('[data-a="ctFriend"]'),this.friend);pressed($p('[data-a="ctTidy"]'),this.clean);
       $$('#ctPanel .ctSteps button').forEach((b,i)=>pressed(b,!this.clean&&i===v.j))
    }
    const seek=$('#ctSeek');
    if(!this.clean&&!this.inspecting&&!this.hands?.active){
       const j=v.j,progress=Math.round(1000*clamp((this.time-v.stage.start)/(v.stage.end-v.stage.start),0,1));
       if(force||this.mark!==progress||this.stageNo!==j){
          this.mark=progress;this.stageNo=j;
          $p('.ctSteps [aria-pressed=true]')?.style.setProperty('--played',progress/10+'%')
       }
    }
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
 ACTS.ctLeaf=dir=>{
    if(!Life.noGL)return;
    const d=pick(UI.arg);
    const s=d.segments[(paper.spot(d).j+6+Number(dir))%6];
    if(s)paper.turn(s.first)
 };
 ACTS.ctCover=()=>paper.turn(paper.at,!paper.cover);
 ACTS.ctStep=j=>{
    if(Life.noGL){const s=pick(UI.arg).segments[+j];if(s)paper.turn(s.first);return}
    if(C.active){const s=C.d.segments[+j];if(s)C.go(s.start,C.playing)}};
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
 // Arrow keys and swipes only turn pages on the illustrated storyboard.
 // Never take a gesture away from the 3D camera, slider or an input.
 let swipe=null;
 document.addEventListener('pointerdown',e=>{
    swipe=Life.noGL&&e.isPrimary&&e.button===0&&e.target.closest?.('.ctPaper')&&!e.target.closest('button')?{id:e.pointerId,x:e.clientX,y:e.clientY,v:UI.visit}:null
 },true);
 document.addEventListener('pointercancel',()=>swipe=null,true);
 document.addEventListener('pointerup',e=>{
    const p=swipe;swipe=null;
    if(!p||e.pointerId!==p.id||p.v!==UI.visit||Sheet.st.length)return;
    const dist=e.clientX-p.x;
    if(Math.abs(dist)>Math.max(45,1.65*Math.abs(e.clientY-p.y)))ACTS.ctLeaf(dist<0?1:-1)
 },true);
 document.addEventListener('keydown',e=>{
    if(UI.tab!=='kitchen'||UI.sub!=='theater'||Player.on||Cook.on||Edit.on||Sheet.st.length||C.hands?.active||C.inspecting||C.clean||!C.active&&!Life.noGL)return;
    if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.repeat||e.target.closest?.('input,textarea,select,a,[contenteditable=true]'))return;
    if(e.code==='Space'&&C.active&&!e.target.closest?.('button')){
       e.preventDefault();C.toggle();return
    }
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    const dir=e.key==='ArrowRight'?1:-1;
    e.preventDefault();
    if(e.target.closest?.('.ctSteps')){
      const buttons=$$('#ctPanel .ctSteps button'),next=(buttons.indexOf(e.target.closest('button'))+dir+6)%6;
      ACTS.ctStep(next);buttons[next]?.focus({preventScroll:true})
    }else if(Life.noGL)ACTS.ctLeaf(dir);else ACTS.ctJump(dir)
 });
 ACTS.ctLine=k=>{
    if(Life.noGL&&pick(UI.arg).shots[+k])paper.turn(+k)
 };
 ACTS.ctScrub=t=>{if(C.active)C.go(+t,C.playing,C.clean)};
 ACTS.ctTidy=()=>{if(C.active)C.clean?C.go(C.beforeTidy||0,false):(C.beforeTidy=C.time,C.go(0,true,true))};
 ACTS.ctPhoto=()=>{if(C.active){C.playing=false;C.spin=false;C.display(true);Album.capture()}};
 ACTS.ctFavorite=()=>{
    const d=pick(UI.arg),f=new Set(DB.pref('theaterFav',[]));
    if(f.has(d.id))f.delete(d.id);else f.add(d.id);
    if(!DB.commit([['pref/theaterFav',{id:'theaterFav',v:[...f]}]]))return toast('無法儲存收藏，請再試一次');
    if(!d.mix&&love(d))window.TableToys?.keep('dish',d.id);
    if(Life.noGL)paper.heart(d);else C.display(true);toast(f.has(d.id)?'已收藏這道料理':'已取消收藏')
 };
 ACTS.ctFriend=()=>{C.friend=!C.friend;C.stillCount=0;DB.setPref('theaterFriend',C.friend);C.display(true)};

 const galleryTabs=[['all','全部'],['fave','最愛'],...Object.entries(B.pots).filter(([k])=>B.list.some(d=>d.pan===k))];
 const filtered=key=>key==='fave'?[...B.list.filter(love),...DB.pref('theaterFav',[]).filter(BluuCounter.isKey).map(BluuCounter.resolve).filter(Boolean)]:B.list.filter(d=>key==='all'||d.pan===key);
 const galleryBody=key=>{
   const list=filtered(key);
   return h`<div class="ctFilters">${galleryTabs.map(([v,n])=>h`<button data-a="ctFilter:${v}" aria-pressed="${String(v===key)}">${n}</button>`)}</div>
     ${list.length>1&&C.active?h`<button class="ctRun" data-a="ctRun:${key}">${ic('play')}連播這 ${list.length} 道 <span>共 ${fmt(list.reduce((s,d)=>s+d.sec,0))}</span></button>`:''}
     ${list.length?h`<div class="ctGallery">${list.map(mini)}</div>`:h`<p class="ctNotice">點菜名旁的愛心收藏</p>`}`
 };
 const foodItems=d=>h`<div class="ctIngredients">${d.items.map(n=>{
   const ing=Pantry.find(n);
   if(!ing)return h`<span>${n}</span>`;
   const url=Pantry.picture(ing.id);
   return h`<button data-a="foodOpen:${ing.id}:ct"><img alt="" src="${window.BLUU_ASSETS?.[url]||url}">${n} ${ic('right')}</button>`
 })}</div>`;
 const guide=(d,cue=false)=>d.segments.map(s=>h`<section class="ctCuePart"><h3><span>0${s.j+1}</span>${s.n}</h3>${s.lines.map(l=>{
   const shots=d.shots.filter(x=>x.beat===l);
   return h`<div class="ctBeat"><button data-a="ctGo:${l.first}" aria-pressed="${String(C.active?!C.clean&&C.v.beat===l:Life.noGL&&paper.spot(d).beat===l)}"><small>${fmt(l.start)}</small><b>${l.n}</b>${Stage.ok?ic('play'):''}</button>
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
      <p class="ctNotice">${d.i===10?'保留傳統菜名，劇中只使用無酒精高湯。':''}僅為演出素材，未列完整配方與過敏原${warning}</p>`,
      ()=>h`<div class="ctPair">${btn('ctCue','看分鏡','s','list')}${btn('ctFridge','對照冰箱','','pot')}</div>`)
   },
   showCue(){
     const d=pick(UI.arg);
     show(d.title+' · '+d.cuts+' 鏡',()=>h`<p class="ctNotice">${Stage.ok?'點階段、動作或鏡號跳轉':'點階段或動作查看圖解'}</p>${sceneGrid(d)}${guide(d,true)}`)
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
        const got=fridgeIndex().available.get(ingredientKey(n))||[];
        return h`<div><strong>${n}</strong><span>${got.length?got.map(g=>nq(+g.q,g.u)+' · '+g.z).join('、'):inFridge(n).length?'請核對庫存':'未登記'}</span></div>`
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
 ACTS.ctChapter=k=>ACTS.ctGo(k);
 ACTS.ctGo=k=>{
   if(Life.noGL){
     if(pick(UI.arg).shots[+k]){Sheet.closeAll(true);paper.turn(+k)}
     return
   }
   if(!C.active)return;
   const s=C.d.shots[+k];if(!s)return;
   Sheet.closeAll(true);C.go(s.start,C.playing)
 };
 ACTS.ctCue=()=>C.showCue();
 ACTS.ctDishInfo=()=>C.showDish();
 ACTS.ctFridge=()=>C.showFridge();
 ACTS.ctCamera=k=>{Sheet.close();if(C.inspecting)C.inspect(false);C.camera(k)};
 ACTS.ctLens=()=>show('攝影機視角',()=>h`<div class="ctViews">${Object.entries(cameraNames).map(([k,n],i)=>h`<button data-a="ctCamera:${k}" aria-pressed="${String(C.mode===k)}">${ic(['play','eye','paw','pot','house'][i])}${n}</button>`)}</div>
  <p class="ctNotice">拖曳旋轉，雙指縮放。再選視角回正</p>`);
 ACTS.ctInfo=()=>show('跟布嚕一起做飯',()=>h`
    <p class="ctNotice">廚房視角可點物品，隨時暫停或換鏡</p>
    <div class="ctStock">${[['布嚕','摸摸鼻子、耳朵或臉頰'],['鍋子、烤箱','查看進度及料理'],['冰箱','對照現有食材'],['食譜書','選擇分鏡'],['料理鐘','設定獨立計時器'],['料理','查看食材與器皿'],['餐桌前緣','享用美食'],['水槽','餐後清潔演出']].map(([n,f])=>h`<div><b>${n}</b><span>${f}</span></div>`)}</div>
    ${btn('ctCamera:room','看看整間廚房','','house')}`);
 // One timer list for the recipe, theatre and kitchen. The clock knows
 // nothing about the film playhead, stock, cooking status or food records.
 const legacy='bluu.kitchen.clock.v1',clockKey='bluu.kitchen.timers.v2';
 const timerName=t=>window.BluuSpace?.privateView()?'料理計時':t.n;
 const clock={
   items:Cook.tm,handle:0,volatile:false,
   get end(){return this.next()?.at||0},
   next(){
     let first;
     for(const t of this.items)if(!t.end&&t.at&&(!first||t.at<first.at))first=t;
     return first
   },
   init(){
     let old=0,raw;
     try{raw=localStorage.getItem(clockKey);old=Number(localStorage.getItem(legacy))}catch{}
     this.restore(raw);
     if(!raw&&Number.isSafeInteger(old)&&old>Date.now()){
       this.items.push({id:uid('kt'),n:'料理計時',at:old});
       this.store()
     }
     this.arm()
   },
   restore(raw){
     const now=Date.now(),seen=new Set(),fresh=[];
     let rows;
     try{rows=JSON.parse(raw||'[]')}catch{return}
     if(!Array.isArray(rows))return;
     for(const r of rows){
       if(!r||typeof r.id!=='string'||!/^[a-zA-Z0-9_-]{1,52}$/.test(r.id)||seen.has(r.id))continue;
       if(typeof r.n!=='string'||!Number.isSafeInteger(r.at))continue;
       if(r.at===0&&(!Number.isSafeInteger(r.left)||r.left<1))continue;
       if(r.at!==0&&(r.at<now-86400000||r.at>now+7*86400000))continue;
       seen.add(r.id);
       fresh.push({id:r.id,n:r.n.slice(0,18),at:r.at,left:r.at?0:r.left,end:!!r.at&&r.at<=now})
     }
     this.items.splice(0,this.items.length,...fresh);
     this.volatile=false
   },
   store(){
     try{
       if(this.items.length)localStorage.setItem(clockKey,JSON.stringify(this.items.map(({id,n,at,left})=>({id,n,at,left}))));
       else localStorage.removeItem(clockKey);
       localStorage.removeItem(legacy);this.volatile=false
     }catch{this.volatile=true}
   },
   erase(){
     clearTimeout(this.handle);this.handle=0;this.items.length=0;this.store()
   },
   text(t,now=Date.now()){
     if(t.end)return '時間到';
     const sec=Math.max(0,Math.ceil((t.at?t.at-now:t.left)/1000));
     return sec>=3600?Math.floor(sec/3600)+':'+fmt(sec%3600):fmt(sec)
   },
   summary(){
     const t=this.next();
     const phrase=t?this.text(t):this.items.some(t=>t.end)?'時間到':this.items.length?'已暫停':'計時';
     return phrase
   },
   list(compact=false){
     return h`${this.items.map(t=>h`<div class="kAlarm ${t.end?'done':''}">
       <div><small>${timerName(t)}</small>
          <b class="num" data-kleft="${t.id}" role="timer">${this.text(t)}</b></div>
       ${!t.end?icoBtn('ctHold:'+t.id,t.at?'pause':'play',(t.at?'暫停':'繼續')+timerName(t)):''}
       ${icoBtn(this.items.length===1&&!compact?'ctClockStop':'ctRemove:'+t.id,'x','移除'+timerName(t))}
     </div>`)}`
   },
   strip(){return h`<div id="cookClocks">${this.list(true)}</div>`},
   paint(){
     const modal=$('#kAlarmList'),page=$('#cookClocks');
     if(modal)modal.innerHTML=val(this.list());
     if(page)page.innerHTML=val(this.list(true));
     const badge=$('#kClockHint');
     if(badge)badge.hidden=!this.items.length;
     const note=$('#kClockSave');if(note)note.hidden=!this.volatile;
     this.arm()
   },
   set(seconds,name=''){
     if(!Number.isInteger(seconds)||seconds<1||seconds>43200){toast('計時範圍為 1 秒到 12 小時');return false}
     const n=String(name||'').trim().slice(0,18)||this.label();
     Snd.unlock();
     this.items.push({id:uid('kt'),n,at:Date.now()+seconds*1000});
     this.store();this.paint();Snd.play('tick');
     if(this.volatile)toast('僅在這次開啟有效');
     return true
   },
   label(){
     const step=Cook.on&&Cook.i>=0&&Cook.i<Cook.r.steps.length?'步驟 '+(Cook.i+1):'計時';
     let n=step,seq=1;
     while(this.items.some(t=>t.n===n))n=step+' · '+(++seq);
     return n
   },
   hold(id){
     const t=this.items.find(x=>x.id===id);if(!t||t.end)return;
     const now=Date.now();
     if(t.at&&t.at<=now){this.tick();return}
     if(t.at){t.left=t.at-now;t.at=0}else{t.at=now+t.left;t.left=0}
     this.store();this.paint()
   },
   remove(id){
     const at=this.items.findIndex(t=>t.id===id);if(at<0)return;
     this.items.splice(at,1);
     this.store();this.paint()
   },
   // Draw seconds only where a clock is actually visible. With no visible
   // clock, wake once at the next deadline. A paused/empty list has no job.
   arm(){
     clearTimeout(this.handle);this.handle=0;
     const visible=!document.hidden&&!window.BluuShell?.covered;
     const labels=visible?$$('[data-ctclock]'):[],left=visible?$$('[data-kleft]'):[];
     const showing=left.length||labels.length;
     const now=Date.now();
     let delay=Infinity;
     for(const t of this.items){
       if(t.end||!t.at)continue;
       const gap=t.at-now;
       delay=Math.min(delay,showing&&gap>0?((gap-1)%1000)+1:gap)
     }
     if(labels.length){const value=this.summary();for(const el of labels)Label(el,value)}
     if(left.length){
       const names=new Map(this.items.map(t=>[t.id,this.text(t,now)]));
       for(const el of left)if(names.has(el.dataset.kleft))Label(el,names.get(el.dataset.kleft))
     }
     if(Number.isFinite(delay))this.handle=setTimeout(()=>this.tick(),Math.max(1,delay))
   },
   tick(){
     const now=Date.now(),ended=this.items.filter(t=>!t.end&&t.at&&t.at<=now);
     if(!ended.length){this.arm();return}
     for(const t of ended)t.end=true;
     this.paint();
     if(document.hidden||window.BluuShell?.covered){this.deferred=true;return}
     this.ring(ended)
   },
   ring(ended){
     const n=ended.length===1?timerName(ended[0]):ended.length+' 個計時器';
     Snd.play('ding');
     if(Cook.on&&Cook.vo)Voice.say(n+'時間到，請查看實際狀況');
     toast(n+'時間到',Sheet.top()?.ctTimer?undefined:['查看',()=>this.show()])
   },
   show({minute=5,second=0}={},onStarted){
     this.tick();
     const o={onStarted,title:'料理計時器',ctTimer:true,protected:true,stagePause:true,
       body:()=>h`<div id="kAlarmList">${this.list()}</div>
        <form class="ctTimerForm" data-s="ctClockSet">
          <label class="kClockName">名稱（選填）<input class="in" name="label" placeholder="${this.label()}" maxlength="18" autocomplete="off"></label>
          <div class="kClockPresets">${[1,3,5,10,15,30].map(m=>h`<button type="button" class="chip" data-a="ctPreset:${m}">${m} 分</button>`)}</div>
          <label>分鐘<input name="minute" type="number" min="0" max="720" step="1" value="${minute}" required class="in" inputmode="numeric"></label>
          <label>秒<input name="second" type="number" min="0" max="59" step="1" value="${second}" required class="in" inputmode="numeric"></label>
          <button class="btn" type="submit">${ic('timer')}開始計時</button>
        </form>
        <p class="ctNotice">請保持畫面開啟，避免錯過提醒</p>
        <p class="ctNotice" id="kClockSave" ${this.volatile?'':new Raw('hidden')}>僅在這次開啟有效</p>`,
       after:()=>{
         const f=$('.ctTimerForm');
         f.oninput=e=>{if(e.target.name!=='label')for(const chip of $$('.chip',f))chip.removeAttribute('aria-pressed')};
         this.arm()
       },onClose:()=>queueMicrotask(()=>this.arm())};
     Sheet.open(o)
   }
 };
 C.timer=clock;C.showClock=()=>clock.show();
 ACTS.ctClock=ACTS.ktadd=()=>clock.show();
 ACTS.ctPreset=(n,b)=>{
   const f=b.form;f.elements.minute.value=n;f.elements.second.value=0;
   for(const x of $$('.kClockPresets .chip',f))x.setAttribute('aria-pressed',String(x===b))
 };
 ACTS.ctClockStop=()=>{
   if(clock.items.length!==1||!Sheet.top()?.ctTimer)return;
   clock.remove(clock.items[0].id);Sheet.close();toast('已移除計時')
 };
 ACTS.ctHold=id=>clock.hold(id);
 ACTS.ctRemove=id=>clock.remove(id);
 ACTS.ctClockSet=v=>{
    const m=Number(v.minute),s=Number(v.second);
    if(!Sheet.top()?.ctTimer)return;
    if(!Number.isInteger(m)||m<0||m>720||!Number.isInteger(s)||s<0||s>59)return toast('請核對分與秒');
    if(!clock.set(m*60+s,v.label))return;
    const started=Sheet.top().onStarted;
    Sheet.close();started?.();if(!clock.volatile)toast('已開始計時')
 };
 clock.init();
 window.addEventListener('storage',e=>{
   if(e.key!==clockKey&&e.key!==null)return;
   clock.restore(e.newValue);clock.paint()
 });
 const resume=()=>{
   if(clock.deferred&&!document.hidden&&!window.BluuShell?.covered){
     clock.deferred=false;
     const done=clock.items.filter(t=>t.end);
     if(done.length)clock.ring(done)
   }
   clock.tick()
 };
 document.addEventListener('visibilitychange',resume);
 for(const event of ['bluu:covered','bluu:visible','pageshow'])window.addEventListener(event,resume);
 document.addEventListener('pointerdown',ev=>{if(ev.target.id==='ctSeek'){C.seeking=true;KitchenFoley.reset()}});
 for(const evt of ['pointerup','pointercancel','blur'])window.addEventListener(evt,()=>{if(C.seeking){C.lastClock=null;C.seeking=false}});
})();
