'use strict';
/* Direct previews share the live dog's gesture, sound and expression layers.
   A manual touch takes priority. No health record or reward is generated. */
(()=>{
  const T=BluuTouch,B=BluuStudio,{library:rows,byId}=BluuTakes;
  const here=()=>UI.tab==='house'&&UI.sub==='touch'&&Stage.ok&&BluuShowcase.live===T;
  const scope=['全部','輕點','手勢','連點','最愛'];
  const family=r=>r.n>1?3:r.kind==='tap'?1:2;
  const name=r=>r.name.replace(/^長按頭頂 · /,'');
  const perform=r=>{
    const area=r.region;
    if(r.n>1)return '連點'+area+' '+r.n+' 次';
    return ({
      hold:'長按'+area,strokeX:'在'+area+'左右撫摸',strokeY:'在'+area+'上下撫摸',
      circle:'在'+area+'畫圈',knead:'輕揉'+area,pull:'向外輕拉'+area,tickle:'滑過'+area,
      swipeUp:'從'+area+'向上滑',swipeDown:'從'+area+'向下滑',swipeSide:'從'+area+'往側邊滑'
    })[r.kind]||'輕點'+area
  };
  const storage='touchFavorites';
  const clean=x=>[...new Set((Array.isArray(x)?x:[]).filter(k=>byId.has(k)))];
  const button=(a,icon,title,on)=>h`<button data-a="${a}" aria-label="${title}" title="${title}"
      ${on==null?'':new Raw('aria-pressed="'+(on?'true':'false')+'"')}>${ic(icon)}</button>`;
  const Deck=window.BluuTouchBook={
    at:0,list:[],repeat:false,running:false,timer:0,done:false,q:'',filter:0,fromShelf:false,pending:null,limit:18,
    get current(){return this.list[this.at]||null},
    get favorites(){return clean(DB.pref(storage,[]))},
    backControl(){
      return this.fromShelf?h`<button class="petReturn" aria-label="回動作圖鑑" data-a="returnTouchShelf">${ic('left')}圖鑑</button>`:''
    },
    search(){
      const q=this.q.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean),liked=new Set(this.favorites);
      const hits=rows.filter(r=>{
        if(this.filter===4&&!liked.has(r.id)||this.filter>0&&this.filter<4&&this.filter!==family(r))return false;
        const text=[r.id,'bluu_react_'+r.id,r.part,r.name,r.region,r.kind,perform(r),scope[family(r)],r.n>1?r.n+'次':''].join(' ').toLowerCase();
        return q.every(s=>text.includes(s))
      });
      if(this.filter===4)hits.sort((a,b)=>this.favorites.indexOf(a.id)-this.favorites.indexOf(b.id));
      return hits
    },
    tabs(){
      return h`<div class="reaFilters" role="group" aria-label="反應類型">
        ${scope.map((s,i)=>h`<button data-a="reactionType:${i}" aria-pressed="${String(i===this.filter)}">${s}</button>`)}
      </div>`
    },
    results(){
      const liked=new Set(this.favorites),hits=this.search();
      if(!hits.length)return h`<div class="reaEmpty">${ic('paw')}<strong>${this.filter===4&&!liked.size?'還沒有喜愛的反應':'沒有符合的反應'}</strong>
        <p>${this.filter===4&&!liked.size?'按愛心收藏，再依收藏順序一起播放。':'試試搜尋左爪、耳朵或吐舌。'}</p>
        ${btn('reactionReset','查看全部','s sm')}</div>`;
      return h`<div class="reaHeading">
        <span role="status">${hits.length} 種反應${this.filter===4?' · 依收藏順序':''}</span>
        <button data-a="reactionPlay">${ic(Life.noGL?'eye':'play')}${Life.noGL?'翻閱圖卡':hits.length===1?'播放':'依序播放'}</button>
      </div>
      <div class="reaGrid">
       ${hits.slice(0,this.limit).map((r,i)=>h`<article data-kind="${family(r)}">
          <button class="sampleTake" data-a="reactionOne:${r.id}" aria-label="${Life.noGL?'查看':'播放'}${r.id} ${r.name}，${perform(r)}" title="${perform(r)}">
           <img alt="" src="${bluuAsset('img/toys/react_'+r.id+'.webp')}" loading="${i<9?'eager':'lazy'}" decoding="auto" draggable="false">
           <small>${r.id} · ${r.region}${family(r)===3?' ×'+r.n:''}</small><b>${name(r)}</b>
          </button>
          ${button('reactionLike:'+r.id,'heart',(liked.has(r.id)?'移除最愛':'加入最愛')+' '+name(r),liked.has(r.id))}
       </article>`)}
      </div>
      ${hits.length>this.limit?btn('reactionMore','繼續看 '+Math.min(hits.length-this.limit,18)+' 種','s moreReactions','down'):''}`
    },
    page(){
      return h`<section class="reactionBook">
       <div class="reactionInfo"><span>BLUU TOUCH LAB</span><small>${T.zones.length} 個部位</small></div>
       <label class="reactionFind">${ic('search')}<input type="search" placeholder="搜尋反應、部位或編號" aria-label="搜尋觸摸反應" autocomplete="off" data-i="reactionFind" value="${this.q}"></label>
       <div id="reactionTypes">${this.tabs()}</div>
       <div id="reactionRows">${this.results()}</div></section>`
    },
    open(){
      if(!Stage.ok&&!Life.noGL){toast('正在載入布嚕');return}
      if(Sheet.top()?.touchBook)return;
      if(Sheet.st.length)Sheet.close();
      const pause=here(),was=B.paused;
      if(pause)B.paused=true;
      Sheet.open({title:'觸摸圖鑑',touchBook:1,body:()=>this.page(),
        onClose:()=>{if(pause&&here()){B.paused=was;this.update();T.feedback()}}})
    },
    refresh(tabs,goTop,more){
      const host=$('#reactionRows');
      if(!host)return;
      if(tabs)$('#reactionTypes').innerHTML=val(this.tabs());
      if(!more)this.limit=18;
      host.innerHTML=val(this.results());
      if(goTop){const panel=$('#modal .body');if(panel)panel.scrollTop=0}
    },
    favorite(id){
      if(!byId.has(id))return;
      const a=this.favorites,on=!a.includes(id);
      if(!DB.commit([['pref/'+storage,{id:storage,v:on?[...a,id]:a.filter(k=>k!==id)}]]))return toast('無法儲存收藏，請再試一次');
      const selector='[data-a="reactionLike:'+id+'"]';
      if(this.filter===4&&$('#reactionRows'))this.refresh(false,false,true);
      if($('#modal .petHistory'))Sheet.refresh();
      $$(selector).forEach(x=>{
        const text=(on?'移除最愛':'加入最愛')+' '+name(byId.get(id));
        x.setAttribute('aria-pressed',String(on));x.setAttribute('title',text);x.setAttribute('aria-label',text)
      })
    },
    display(){
      const r=this.current;
      const el=$('#takeBar');if(!el)return;
      const how=$('#petInstruction');
      if(how){
        how.hidden=!r||r.n===1&&r.kind==='tap';
        how.textContent=how.hidden?'':perform(r)
      }
      el.hidden=!r;el.closest('.petPanel')?.classList.toggle('playingTake',!!r);
      if(!r){el.innerHTML='';return}
      const on=this.favorites.includes(r.id),multi=this.list.length>1;
      el.innerHTML=val(h`<button class="takeTitle" data-a="openTouchBook" aria-label="打開觸摸圖鑑">${ic('book')}<span>${r.id}</span>${multi?h`<small>${this.at+1} / ${this.list.length}</small>`:''}</button>
        <div class="takeControls">
         ${button('reactionLike:'+r.id,'heart',(on?'移除最愛':'加入最愛')+' '+name(r),on)}
         ${multi?button('reactionPrev','left','上一個反應'):''}
         ${button('reactionPause',this.done?'swap':B.paused?'play':'pause',this.done?'重新播放':B.paused?'繼續演出':'暫停演出')}
         ${multi?button('reactionNext','right','下一個反應'):''}
         ${button('reactionLoop','takeLoop','循環播放',this.repeat)}
         ${button('reactionExit','x','結束預覽')}
        </div>`);
      this.update()
    },
    update(){
      const bar=$('#takeBar');if(!bar||!this.current||bar.hidden)return;
      const key=this.done?'swap':B.paused?'play':'pause',b=bar.querySelector('[data-a="reactionPause"]');
      if(b&&b.dataset.playState!==key){
        b.dataset.playState=key;
        b.innerHTML=val(ic(key));
        b.title=this.done?'重新播放':B.paused?'繼續演出':'暫停演出';
        b.setAttribute('aria-label',b.title)
      }
      const loop=bar.querySelector('[data-a="reactionLoop"]');
      if(loop)loop.setAttribute('aria-pressed',String(this.repeat))
    },
    pick(hits){
      if(!hits.length)return;
      if(Life.noGL){
        Sheet.close();
        const fromShelf=UI.tab==='collection';
        if(UI.tab!=='house'||UI.sub!=='touch')UI.go('house','touch');
        T.cards.set(hits,0,fromShelf||T.cards.get().fromShelf);return
      }
      if(!Stage.ok)return;
      Sheet.close();
      if(here())this.begin(hits);
      else{
        this.pending=hits;this.fromShelf=UI.tab==='collection';
        UI.go('house','touch');
        if(here()&&this.pending)this.mounted()
      }
    },
    mounted(){
      const next=this.pending;this.pending=null;
      if(next&&here())this.begin(next);
      else if(this.current)this.display()
    },
    begin(hits){
      this.list=hits.slice();this.repeat=false;
      this.play(0)
    },
    play(i){
      if(!here()||!this.list.length)return;
      this.at=(i+this.list.length)%this.list.length;
      const r=this.current;
      this.running=true;this.done=false;this.timer=0;
      B.paused=false;
      if(T.event?.take){
        T.event.held=false;
        // A repeated combo is a new take, not a second tap in a live burst.
        if(T.event.count>1){T.previous=T.event;T.event=null;T.spiral=0}
      }
      const gear=['coat','hat','bag'].includes(r.part);
      if(!gear)this.restoreTrial();
      const wasTrial=T.trial;
      T.choose(r.part,r.variant,r.side,r);
      if(gear&&!wasTrial&&T.trial)this.autoTrial=true;
      this.display();T.feedback();
      if(!$('#takeBar')?.hidden&&$('#page'))$('#page').scrollTop=0
    },
    tick(dt){
      if(!here()){this.detach();return}
      if(B.paused||Sheet.st.length||T.event||Brain.cur?.o?.tag==='pet'||W.A?.trans||document.hidden)return;
      this.timer+=dt;
      if(this.timer<.4)return;
      T.counter(0);
      if(this.at+1<this.list.length||this.repeat)this.play(this.at+1);
      else{this.done=true;this.running=false;this.update()}
    },
    restoreTrial(){
      if(this.autoTrial&&T.trial&&here())T.style(false);
      this.autoTrial=false
    },
    detach(keepWear=false){
      if(!this.current)return;
      if(!keepWear)this.restoreTrial();else this.autoTrial=false;
      this.list=[];this.at=0;this.timer=0;this.running=false;this.done=false;this.repeat=false;
      B.paused=false;this.display()
    },
    left(){this.fromShelf=false;this.pending=null;this.autoTrial=false},
    freeze(){
      if(!this.current)return;
      if(this.done)return this.play(0);
      B.paused=!B.paused;
      if(B.paused){T.flakes.forEach(f=>f.el.remove());T.flakes.length=0}
      this.update();T.feedback()
    }
  };
  // No new bitmap set or hidden renderer. Reuse the exact reaction-book
  // images. Recency is RAM-only, scoped to this visit. Favourites use
  // the existing user preference and remain available in both views.
  const src=r=>bluuAsset('img/toys/react_'+r.id+'.webp');
  const one=(r,liked)=>button('reactionLike:'+r.id,'heart',(liked?'移除最愛':'加入最愛')+' '+name(r),liked);
  const tile=(r,favs)=>h`<article>
     <button class="sampleTake" data-a="reactionOne:${r.id}" title="${perform(r)}" aria-label="${name(r)}，${perform(r)}">
       <img src="${src(r)}" alt="" loading="lazy"><small>${r.id} · ${r.region}</small><b>${name(r)}</b></button>
     ${one(r,favs.includes(r.id))}</article>`;
  const cards=T.cards={
    get(){
       if(this.state?.visit!==UI.visit)this.state={visit:UI.visit,list:rows,at:0,trail:[],fromShelf:false};
       return this.state
    },
    note(r){
       if(!r)return;
       const s=this.get();
       s.trail=[r,...s.trail.filter(x=>x!==r)].slice(0,12);
       const b=$('.petStatus .mark[data-a=petRecent]');
       if(b)b.setAttribute('data-recent','1')
    },
    remember(ev){
       const r=ev.take||(ev.count>1?rows.find(x=>x.n>1&&x.name===ev.name):
          rows.find(x=>x.n===1&&x.part===ev.part&&x.kind===ev.kind&&(x.kind!=='tap'||ev.v===x.variant)));
       this.note(r)
    },
    recent(){
       const a=this.get().trail;
       Sheet.open({title:'最近反應',body:()=>{
          const favs=Deck.favorites;
          return h`<div class="reactionBook petHistory">
             ${a.length?h`<div class="reaHeading"><span>這次互動 · ${a.length}</span>${a.length>1?btn('petReplay',Life.noGL?'一起翻閱':'連續播放','s sm',Life.noGL?'book':'play'):''}</div>
               <div class="reaGrid">${a.map(r=>tile(r,favs))}</div>`:h`<div class="reaEmpty">${ic('paw')}<b>點耳朵或小爪試試</b><p>回到這裡可以再看一次</p></div>`}
             ${head2('我的最愛','petStars','全部 · '+favs.length)}
             ${favs.length?h`<div class="reaGrid">${favs.slice(0,6).map(k=>tile(byId.get(k),favs))}</div>`:h`<p class="note">點愛心，收藏喜歡的反應</p>`}
          </div>`
       },foot:()=>btn('openTouchBook','觸摸圖鑑','s wide','book')})
    },
    set(list,at,fromShelf){
       if(!Life.noGL||!list?.length||UI.tab!=='house'||UI.sub!=='touch')return;
       const s=this.get();
       s.at=(at+list.length)%list.length;s.list=list;
       if(fromShelf!=null)s.fromShelf=fromShelf;
       this.note(list[s.at]);UI.render()
    },
    byPart(id){
       const s=this.get(),current=s.list[s.at];
       const hits=rows.filter(r=>r.part===id);
       this.set(hits,hits.indexOf(current)+1)
    },
    overlay(){
       const s=this.get(),r=s.list[s.at];
       return h`<div class="petTop">
         ${s.fromShelf?h`<button class="petReturn" aria-label="回動作圖鑑" data-a="returnTouchShelf">${ic('left')}圖鑑</button>`:h`<button class="petReturn" aria-label="回到小屋" data-a="go:house">${ic('left')}小屋</button>`}
         <button class="petSig petReactionBook" data-a="openTouchBook">${ic('book')}觸摸圖鑑</button>
         <button class="petCircle" data-a="petRecent" title="最近反應" aria-label="最近反應與收藏">${ic('paw')}</button>
       </div>
       <div class="petPaper">
          <button class="petDrawing" data-a="petTurn" aria-keyshortcuts="ArrowLeft ArrowRight" aria-label="下一張反應圖卡">
            <img src="${src(r)}" alt="${name(r)}" draggable="false" decoding="sync">
          </button>
          <div class="petLeaves">
            ${button('petLeaf:-1','left','上一張反應')}
            <b>圖卡 · ${s.at+1} / ${s.list.length}</b>
            ${button('petLeaf:1','right','下一張反應')}
          </div>
       </div>`
    },
    page(){
       const s=this.get(),r=s.list[s.at],i=T.parts[r.part].i;
       T.part=r.part;T.group=T.groups.findIndex(g=>i>=g[1]&&i<g[2]);
       return h`<section class="petPanel petCardPanel">
         <div class="petStatus"><button data-a="petRecent" class="petCircle mark" aria-label="最近反應與收藏">${ic('paw')}</button>
           <div class="petCaption"><small>${r.region} · NO.${r.id}</small><h1 aria-live="polite">${name(r)}</h1></div>
           ${one(r,Deck.favorites.includes(r.id))}</div>
         <div class="petTabs" role="group" aria-label="身體分區">${T.groups.map(([label],j)=>h`<button data-a="petGroup:${j}" aria-pressed="${T.group===j}">${label}</button>`)}</div>
         <div id="petChips">${T.chips()}</div>
         <div class="petPaperActions">
           ${btn('petRandom','隨機反應','s sm','dice')}${btn('petStars','最愛','s sm','heart')}${btn('openTouchBook','所有圖卡','s sm','book')}
         </div>
         <p class="note">圖像模式 · 點同個部位換一張</p>
       </section>`
    }
  };
  ACTS.petLeaf=delta=>{
     if(!Life.noGL)return;
     const s=cards.get();cards.set(s.list.length>1?s.list:rows,s.list.length>1?s.at+Number(delta):rows.indexOf(s.list[0])+Number(delta))
  };
  ACTS.petTurn=()=>ACTS.petLeaf(1);
  document.addEventListener('keydown',e=>{
     if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||Sheet.top()||!e.target.closest?.('.petPaper'))return;
     if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
     const cmd=e.target.closest('button')?.dataset.a;
     e.preventDefault();ACTS.petLeaf(e.key==='ArrowRight'?1:-1);
     $('.petPaper [data-a="'+cmd+'"]')?.focus({preventScroll:true})
  });
  ACTS.petStars=()=>{Deck.q='';Deck.filter=4;Deck.open()};
  ACTS.petReplay=()=>Deck.pick([...cards.get().trail].reverse());
  IC.takeLoop='<path d="M18 2l3 3-3 3M21 5H7a4 4 0 0 0-4 4v2M6 22l-3-3 3-3M3 19h14a4 4 0 0 0 4-4v-2"/>';
  Object.assign(ACTS,{
    openTouchBook:()=>Deck.open(),
    returnTouchShelf:()=>UI.go('collection','shelf','move',{keep:1}),
    reactionType:j=>{Deck.filter=clamp(+j,0,4);Deck.refresh(true,true)},
    reactionFind:q=>{Deck.q=String(q).trim();Deck.refresh(false,true)},
    reactionReset:()=>{Deck.q='';Deck.filter=0;Sheet.refresh()},
    reactionMore:()=>{Deck.limit+=18;Deck.refresh(false,false,true)},
    reactionOne:k=>{const hit=byId.get(k);if(hit)Deck.pick([hit])},
    reactionLike:k=>Deck.favorite(k),
    reactionPlay:()=>Deck.pick(Deck.search()),
    reactionPause:()=>Deck.freeze(),
    reactionLoop:()=>{Deck.repeat=!Deck.repeat;if(Deck.done&&Deck.repeat)Deck.play(0);else Deck.update()},
    reactionNext:()=>Deck.play(Deck.at+1),
    reactionPrev:()=>Deck.play(Deck.at-1),
    reactionExit:()=>ACTS.petStop()
  })
})();
