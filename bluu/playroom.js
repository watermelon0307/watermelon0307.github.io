'use strict';
// Games use no journal, stock or activity data. Only short, validated boards
// are saved, through the same local preference as other unfinished tasks.
window.BluuToys={types:Object.freeze({pair:'翻翻好朋友',tile:'拼拼小屋',quiz:'食材猜一猜'})};
ACTS.playbox=async mode=>{
 const shelf=window.BluuToys;
 if(!BluuApps.allowed('game'))return toast('玩具箱已隱藏');
 const current=Sheet.top();
 if(current?.toys){
   if(!current.failed)return;
   Sheet.close()
 }
 const visit=UI.visit,kind=Object.hasOwn(shelf.types,mode)?mode:'';
 const o={title:'布嚕玩具箱',toys:true,protected:true,
   body:()=>o.failed?h`<p role="alert">請連線後重試</p>${btn('playbox:'+kind,'重試')}`:
     h`<p role="status">打開玩具箱…</p>`};
 if(shelf.render)return shelf.render(kind);
 Sheet.open(o);
 const valid=()=>Sheet.top()===o&&UI.visit===visit;
 try{
   await BluuPacks.load('playroom');
   if(valid()){
     if(!shelf.render)throw Error('playroom');
     if(!BluuApps.allowed('game'))return Sheet.close();
     shelf.render(kind,o)
   }
 }catch{
   if(valid()){o.failed=true;Sheet.refresh()}
 }
};
/* @toy-drawer */
(()=>{
 const style=/*STYLE*/"";
 if(style){
   const s=document.createElement('style');
   s.textContent=style;
   document.head.append(s)
 }
 const shelf=window.BluuToys,types=shelf.types;
 const art={pair:'dy_twins',tile:'dy_puzzle',quiz:'dy_veg'};
 const hints={pair:'找出一樣的兩張牌',tile:'交換兩片，拼出小屋',quiz:'看圖，選出食材名稱'};
 const faces={bunny:'小兔',cactus:'仙人掌',goldfish:'金魚',toast:'吐司',cake:'蛋糕',free:'小兔杯',
   puppy:'小狗',tabby:'小貓',train:'火車',teatime:'汽水',camera:'相機',satchel:'書包',sneaker:'球鞋',sunhat:'帽子',
   compass:'指南針',box:'收納盒',wing:'飛機',can:'澆水壺'};
 const clues=/*CLUES*/{};
 const clue=d=>clues[d.id]||d.look?.split('、').slice(0,2).join('、')||d.kind;
 const languages={n:'中文',en:'英語',ja:'日語',ko:'韓語'};
 const current=()=>Sheet.top()?.toys?Sheet.top():null;
 const mix=array=>{
   const a=array.slice();
   for(let i=a.length-1;i>0;i--){
     const k=Math.floor(Math.random()*(i+1));
     [a[k],a[i]]=[a[i],a[k]]
   }
   return a
 };
 const sequence=n=>Array.from({length:n},(_,i)=>i);
 const distinct=a=>new Set(a).size===a.length;
 const position=(i,n)=>Number.isInteger(i)&&i>=0&&i<n;
 const dark=()=>document.body.classList.contains('roomDark')||DB.pref('tod','auto')==='night';
 function create(k,size,theme){
   if(k==='pair'){
     const n=[3,6,8].includes(size)?size:6,deck=mix(Object.keys(faces)).slice(0,n);
     return {k,a:mix([...deck,...deck]),matched:[],up:[]}
   }
   if(k==='tile'){
     const count=[4,9,16].includes(size)?size:9;
     const a=mix(sequence(count));
     // Any two positions may trade places. Break accidental matches in
     // one pass, including when a deterministic test RNG is used.
     a.forEach((v,i)=>{
       if(i===v){const j=(i+1)%a.length;[a[j],a[i]]=[a[i],a[j]]}
     });
     return {k,a,night:theme??dark(),number:false,history:[]}
   }
   const all=Pantry.rows.map(r=>r.id),deck=mix(all).slice(0,6);
   const a=deck.map(id=>mix([id,...mix(all.filter(i=>i!==id)).slice(0,3)]));
   return {k,a,deck,lang:Object.hasOwn(languages,size)?size:'n',step:0,show:false}
 }
 function checked(k,s){
   if(!s||!Object.hasOwn(types,k)||!Array.isArray(s.a))return null;
   const a=s.a;
   if(k==='pair'){
     const {matched,up}=s;
     if(![6,12,16].includes(a.length)||!a.every(id=>typeof id==='string'&&Object.hasOwn(faces,id)&&a.filter(j=>id===j).length===2))return null;
     if(!Array.isArray(matched)||matched.length>=a.length/2||!distinct(matched)||!matched.every(id=>a.includes(id)))return null;
     if(!Array.isArray(up)||up.length>2||!up.every(i=>position(i,a.length)&&!matched.includes(a[i]))||!distinct(up.map(i=>a[i])))return null;
     return {k,a:a.slice(),matched:matched.slice(),up:up.slice()}
   }
   if(k==='tile'){
     if(![4,9,16].includes(a.length)||!distinct(a)||!a.every(v=>position(v,a.length))||a.every((v,i)=>v===i))return null;
     const history=Array.isArray(s.history)&&s.history.length<=48&&s.history.every(t=>Array.isArray(t)&&t.length===2&&t.every(i=>position(i,a.length))&&distinct(t))?s.history:[];
     return {k,a:a.slice(),night:s.night===true,number:s.number===true,history:history.slice()}
   }
   if(!Array.isArray(s.deck)||s.deck.length!==6||!distinct(s.deck)||!position(s.step,6)||a.length!==6||!Object.hasOwn(languages,s.lang)||typeof s.lang!=='string')return null;
   if(!a.every((set,i)=>Array.isArray(set)&&set.length===4&&distinct(set)&&set.includes(s.deck[i])&&set.every(id=>Pantry.get(id))))return null;
   if(s.step===5&&s.show===true)return null;
   return {k,a:a.map(row=>row.slice()),deck:s.deck.slice(),step:s.step,show:s.show===true,lang:s.lang}
 }
 const read=k=>BluuResume.enabled()?checked(k,DB.pref('space_cursor',{})?.['toys_'+k]?.board):null;
 const stats=s=>s.k==='pair'?[s.matched.length,s.a.length/2]:s.k==='quiz'?[s.step+Number(s.show),6]:
      [s.a.reduce((n,x,i)=>n+Number(x===i),0),s.a.length];
 const over=s=>{const [n,total]=stats(s);return n===total};
 function remember(o){
   if(!o.persist||!BluuResume.enabled()||!BluuApps.allowed('game'))return;
   const b=o.board,k=b.k,[step,total]=stats(b);
   if(step===total)BluuResume.clear('toys_'+k);
   else BluuResume.save('toys_'+k,{id:k,step,total,board:JSON.parse(JSON.stringify(b))})
 }
 function win(o){
   remember(o);
   if(!over(o.board))return false;
   Snd.play('ok');
   o.selected=-1;
   return true
 }
 const active=k=>{
   const o=current();
   return o&&o.board?.k===k&&BluuApps.allowed('game')?o:null
 };
 const text=(query,value)=>{const el=$('#modal '+query);if(el&&el.textContent!==value)el.textContent=value};
 function library(){
   const on=BluuResume.enabled();
   return h`<section class="pgZone pgLibrary">
     <div class="pgHero"><div><small>BLUU PLAY</small><h3>一起玩吧！</h3><p>${on?'下次可以接著玩':'這次不會儲存進度'}</p></div>${img('dy_playbox')}</div>
     <div class="pgShelf">${Object.entries(types).map(([k,n])=>{
       const b=read(k),step=b&&stats(b);
       return h`<button data-a="pgEnter:${k}" class="pg-${k}">
         <i>${img(art[k])}</i>
         <span><b>${n}</b><small>${hints[k]}</small></span>
         ${b?h`<em>接續 ${step.join('/')}</em>`:''}
         ${ic('right')}
       </button>`
     })}${!Life.noGL?h`<button data-a="pgToss" class="pg-toss">
       <i>${img('dy_toss')}</i>
       <span><b>拋球給布嚕</b><small>在小屋滑動拋球</small></span>
       ${ic('right')}
     </button>`:''}</div>
   </section>`
 }
 function level(s){
   const choices=s.k==='pair'?[[3,'3 對'],[6,'6 對'],[8,'8 對']]:
       s.k==='tile'?[[4,'2 × 2'],[9,'3 × 3'],[16,'4 × 4']]:Object.entries(languages);
   const v=s.k==='pair'?s.a.length/2:s.k==='tile'?s.a.length:s.lang;
   return h`<div class="pgLevels" role="group" aria-label="${s.k==='quiz'?'出題語言':'難度'}">
     ${choices.map(([k,n])=>h`<button type="button" data-a="pgLevel:${k}" aria-pressed="${k===v?'true':'false'}">${n}</button>`)}
   </div>`
 }
 const recap=s=>s.k==='pair'?'全部配對成功！':s.k==='tile'?'小屋拼好囉！':'六種食材都找到了！';
 function board(o){
   const s=o.board,k=s.k,[n,total]=stats(s),end=over(s);
   return h`<section class="pgZone pg-${k}" data-end="${String(end)}">
     <div class="pgTitle">
       <button data-a="pgShelf">${ic('left')}玩具箱</button>
       <div class="pgCount"><strong>${n}</strong><span>/ ${total} ${k==='pair'?'對':k==='tile'?'片':'題'}</span></div>
     </div>
     ${level(s)}
     ${k==='pair'?pairs(s):k==='tile'?tiles(s):quiz(o)}
     <div class="pgWin" role="status">${img('s_love')}<div><b>${recap(s)}</b><button class="btn" data-a="pgNew">再玩一次</button></div></div>
     <div class="pgFoot">${k==='tile'?h`
        <button data-a="pgUndo">${ic('left')}復原</button>
        <button data-a="pgNumber" aria-pressed="${String(s.number)}">編號</button>
        <button data-a="pgPeek" aria-pressed="false">看原圖</button>
        <button data-a="pgTime">${ic(s.night?'sun':'moon')}${s.night?'白天':'夜晚'}</button>`:''}
        ${k==='quiz'?h`
           ${BluuApps.allowed('food')&&s.show?h`<button data-a="pgMore">食材百科${ic('right')}</button>`:''}
           ${s.show&&!end?btn('pgNext','下一題','','right'):!s.show?h`<button data-a="pgClue" aria-pressed="${String(!!o.hint)}">給我提示</button>`:''}`:''}
        <button class="pgRestart" data-a="pgNew">重新開始</button>
     </div>
   </section>`
 }
 function pairs(s){
   const cols=s.a.length===6?3:4;
   return h`<div class="pgGrid pgPairs" style="--cols:${cols};--rows:${s.a.length/cols}" role="group" aria-label="配對卡">
      ${s.a.map((id,i)=>h`<button data-a="pgFlip:${i}" data-q="1" type="button">
         <span class="pgFlap" aria-hidden="true"><i class="pgBack">${ic('paw')}</i><i class="pgFace">${img('dy_'+id)}<b>${faces[id]}</b>${ic('check')}</i></span>
      </button>`)}
   </div><p class="pgHint" aria-live="polite"></p>`
 }
 function tiles(s){
   const n=Math.sqrt(s.a.length);
   return h`<div class="pgMat" data-time="${s.night?'night':'day'}">
     <div class="pgGrid pgTiles" style="--cols:${n}" role="group" aria-label="交換拼圖">
       ${s.a.map((_,i)=>h`<button data-a="pgSwap:${i}" type="button" data-q="1"><b></b></button>`)}
     </div>
     <div class="pgProof" aria-hidden="true"></div>
   </div><p class="pgHint" aria-live="polite"></p>`
 }
 function quiz(o){
   const s=o.board,id=s.deck[s.step],d=Pantry.get(id),l=s.lang,lang=l==='n'?'zh-Hant':l;
   const hint=clue(d);
   return h`<div class="pgRiddle">
     <div class="pgStill">${img('f_'+id,'猜一猜，這是哪一種食材？')}
       <span aria-hidden="true">${String(s.step+1).padStart(2,'0')} / 06</span>
     </div>
     <p class="pgHint" aria-live="polite">${s.show?'答對了！':o.hint?hint:'這是哪一種食材？'}<span class="sr">${d.kind} · ${hint}</span></p>
     <div class="pgAnswers" role="group" aria-label="選擇名稱">
       ${s.a[s.step].map((item,i)=>h`<button data-a="pgAnswer:${i}" lang="${lang}" data-taken="${String(o.tried.includes(i))}" data-answer="${String(s.show&&item===id)}" aria-disabled="${String(s.show||o.tried.includes(i))}">
        ${s.show&&item===id?ic('check'):''}${Pantry.get(item)[l]}
       </button>`)}
     </div>
     ${s.show?h`<div class="pgNames">${Object.keys(languages).map(key=>h`<b lang="${key==='n'?'zh-Hant':key}">${d[key]}</b>`)}</div>`:''}
   </div>`
 }
 function refresh(o,scroll=false){
   if(!o||current()!==o)return;
   if(scroll){o.sc=0;$('#modal .body').scrollTop=0}
   Sheet.refresh()
 }
 function update(o){
   const s=o.board,k=s.k,end=over(s),grid=$('#modal .pgGrid');
   if(!grid)return;
   const [step]=stats(s);
   text('.pgCount strong',String(step));
   $('.pgZone').dataset.end=String(end);
   if(k==='tile'){
     const side=Math.sqrt(s.a.length);
     $('.pgMat').classList.toggle('pgPeek',!!o.proof);
     for(const [i,el] of Object.entries([...grid.children])){
       const id=s.a[i],correct=id===+i;
       el.style.setProperty('--x',String(id%side));el.style.setProperty('--y',String(Math.floor(id/side)));
       el.setAttribute('aria-label','第 '+(+i+1)+' 格 · '+(id+1)+' 號'+(correct?' 已歸位':''));
       el.setAttribute('aria-pressed',String(o.selected===+i));
       el.setAttribute('aria-disabled',String(end||!!o.proof));
       el.firstElementChild.textContent=s.number?String(id+1):'';
       el.dataset.right=String(correct)
     }
     $('[data-a=pgUndo]').disabled=!s.history.length||end;
     $('[data-a=pgPeek]').setAttribute('aria-pressed',String(!!o.proof));
     $('[data-a=pgPeek]').textContent=o.proof?'返回':'看原圖';
     $('[data-a=pgNumber]').setAttribute('aria-pressed',String(s.number));
     text('.pgHint',o.proof?'原圖預覽':o.selected>=0?'再選一片交換':'點兩片交換，也能直接拖曳')
   }else{
     for(let i=0;i<s.a.length;i++){
       const b=grid.children[i],v=s.a[i],found=s.matched.includes(v),show=found||s.up.includes(i);
       b.setAttribute('aria-label','第 '+(i+1)+' 張 · '+(show?faces[v]+(found?' 已配對':''):'未翻開'));
       b.setAttribute('aria-pressed',String(show));
       b.setAttribute('aria-disabled',String(found));
       b.dataset.found=String(found)
     }
     text('.pgHint',s.up.length===2?'不太一樣，再挑一張':s.up.length===1?'找找另一張'+faces[s.a[s.up[0]]]:s.matched.length?'配對成功！':'翻兩張牌試試')
   }
 }
 ACTS.pgFlip=i=>{
   const o=active('pair');i=Number(i);
   if(!o||!position(i,o.board.a.length))return;
   const {a,matched,up}=o.board;
   if(matched.includes(a[i]))return;
   if(up.length===2)up.length=0;
   let found=false;
   if(up[0]===i)up.pop();
   else if(up.length&&a[up[0]]===a[i]){
     matched.push(a[i]);up.length=0;found=true
   }else up.push(i);
   if(!win(o))Snd.play(found?'ok':'pop');
   update(o)
 };
 function swap(o,i,j,undo=false){
   const s=o.board;
   if(over(s)||!position(i,s.a.length)||!position(j,s.a.length)||i===j)return;
   [s.a[i],s.a[j]]=[s.a[j],s.a[i]];
   if(!undo){
     s.history.push([i,j]);
     if(s.history.length>48)s.history.shift()
   }
   o.proof=false;o.selected=-1;
   if(!win(o))Snd.play('pop');
   update(o)
 }
 ACTS.pgSwap=i=>{
   const o=active('tile');i=Number(i);
   if(!o||over(o.board)||o.proof||!position(i,o.board.a.length))return;
   if(o.selected>=0&&o.selected!==i)return swap(o,o.selected,i);
   o.selected=o.selected===i?-1:i;
   Snd.play('tap');update(o)
 };
 ACTS.pgUndo=()=>{
   const o=active('tile');
   if(!o||over(o.board))return;
   const last=o.board.history.pop();
   if(last)swap(o,last[0],last[1],true)
 };
 ACTS.pgNumber=()=>{
   const o=active('tile');if(!o||over(o.board))return;
   o.proof=false;o.board.number=!o.board.number;remember(o);update(o)
 };
 ACTS.pgTime=()=>{
   const o=active('tile');if(!o||over(o.board))return;
   o.board.night=!o.board.night;o.proof=false;
   remember(o);refresh(o)
 };
 ACTS.pgPeek=()=>{
   const o=active('tile');if(!o||over(o.board))return;
   o.proof=!o.proof;o.selected=-1;update(o)
 };
 function bindMoves(o,el){
   const side=+el.style.getPropertyValue('--cols'),children=[...el.children];
   el.onkeydown=ev=>{
     if(ev.altKey||ev.isComposing||ev.ctrlKey||ev.metaKey||ev.shiftKey)return;
     const from=children.indexOf(ev.target);
     const step=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-side,ArrowDown:side})[ev.key];
     if(!step||from<0)return;
     ev.preventDefault();ev.stopPropagation();
     children[(from+step+children.length)%children.length].focus()
   };
   if(o.board.k!=='tile')return;
   let drag,ignore=null;
   // Only capture when the pointer has actually moved. Plain clicks retain
   // native keyboard and activation semantics on both mobile browsers.
   const end=(e,cancel)=>{
     const d=drag;if(!d||d.id!==e.pointerId)return;
     drag=null;
     const b=children[d.at];b.style.removeProperty('transform');b.classList.remove('pgMoving');
     if(d.to!==undefined)children[d.to].classList.remove('pgTarget');
     if(!d.moved||cancel)return;
     ignore=d.id;
     if(active('tile')===o&&!o.proof)swap(o,d.at,at(e),false)
   };
   const at=e=>{
     const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
     if(x<0||y<0||x>=1||y>=1)return -1;
     return Math.floor(y*side)*side+Math.floor(x*side)
   };
   el.onpointerdown=e=>{
     ignore=null;
     if(drag||!e.isPrimary||e.button||o.proof||over(o.board))return;
     const i=children.indexOf(e.target.closest('button'));if(i<0)return;
     drag={id:e.pointerId,at:i,x:e.clientX,y:e.clientY}
   };
   el.onpointermove=e=>{
     const d=drag;if(!d||d.id!==e.pointerId)return;
     const dx=e.clientX-d.x,dy=e.clientY-d.y,b=children[d.at];
     if(!d.moved){
       if(Math.hypot(dx,dy)<7)return;
       d.moved=true;
       try{el.setPointerCapture(e.pointerId)}catch{return end(e,true)}
       b.classList.add('pgMoving')
     }
     e.preventDefault();
     const dest=at(e);
     if(d.to!==undefined&&dest!==d.to){children[d.to].classList.remove('pgTarget');delete d.to}
     if(dest>=0&&dest!==d.at&&dest!==d.to){d.to=dest;children[d.to].classList.add('pgTarget')}
     b.style.transform=`translate(${dx}px,${dy}px)`
   };
   el.onpointerup=e=>end(e,false);
   el.onpointercancel=e=>end(e,true);
   el.onlostpointercapture=e=>{if(e.target===el)end(e,true)};
   el.onpointerleave=e=>{if(drag&&!drag.moved)end(e,true)};
   el.addEventListener('click',e=>{
     if(ignore!==null&&e.detail!==0){ignore=null;e.preventDefault();e.stopImmediatePropagation()}
   },true)
 }
 ACTS.pgAnswer=i=>{
   const o=active('quiz');i=Number(i);
   if(!o||!position(i,4)||o.board.show||o.tried.includes(i))return;
   const s=o.board;
   if(s.a[s.step][i]===s.deck[s.step]){
     s.show=true;
     if(!win(o))Snd.play('ok')
   }else{
     o.tried.push(i);o.hint=true
   }
   refresh(o)
 };
 ACTS.pgClue=()=>{
    const o=active('quiz');if(!o||o.board.show)return;
    o.hint=!o.hint;refresh(o)
 };
 ACTS.pgNext=()=>{
   const o=active('quiz');if(!o||!o.board.show||over(o.board))return;
   o.board.step++;o.tried=[];o.board.show=false;o.hint=false;
   remember(o);refresh(o,true);$('.pgAnswers button')?.focus({preventScroll:true})
 };
 ACTS.pgMore=()=>{
   const o=active('quiz');if(!o?.board.show||!BluuApps.allowed('food'))return;
   UI.go('kitchen','food',o.board.deck[o.board.step])
 };
 function set(o,s){
   o.title=s?types[s.k]:'布嚕玩具箱';
   o.board=s;o.selected=-1;o.proof=o.hint=false;o.tried=[];
   o.persist=BluuResume.enabled()
 }
 function reset(o,size){
   const s=o.board,opts=s.k==='pair'?s.a.length/2:s.k==='tile'?s.a.length:s.lang;
   const go=()=>{
     if(current()!==o)return;
     set(o,create(s.k,size||opts,s.night));
     remember(o);refresh(o,true)
   };
   const moved=s.k==='pair'?s.matched.length||s.up.length:
      s.k==='tile'?s.history.length:s.step||s.show||o.tried.length;
   if(moved&&!over(s))return ask2('重新開始？','將換成新的題目','重新開始',go);
   go()
 }
 ACTS.pgLevel=v=>{
   const o=current(),s=o?.board;if(!s)return;
   if(s.k==='quiz'){
     if(!Object.hasOwn(languages,v)||s.lang===v)return;
     s.lang=v;remember(o);refresh(o);return
   }
   const n=Number(v);
   if(s.k==='pair'&&[3,6,8].includes(n)&&n*2!==s.a.length||
      s.k==='tile'&&[4,9,16].includes(n)&&n!==s.a.length)reset(o,n)
 };
 ACTS.pgNew=()=>{const o=current();if(o?.board)reset(o)};
 ACTS.pgEnter=k=>{
   const o=current();if(!o||!Object.hasOwn(types,k))return;
   set(o,read(k)||create(k));refresh(o,true);
   $('#modal .pgGrid button,#modal .pgAnswers button')?.focus({preventScroll:true})
 };
 ACTS.pgShelf=()=>{
   const o=current(),k=o?.board?.k;if(!k)return;
   set(o,null);refresh(o,true);
   $('#modal [data-a="pgEnter:'+k+'"]')?.focus({preventScroll:true})
 };
 shelf.render=(k,pending=null)=>{
   const o=pending||{toys:true,protected:true};
   set(o,k?read(k)||create(k):null);
   o.body=()=>o.board?board(o):library();
   o.after=()=>{
     // A storage-saving installation may not have the optional icon shelf.
     // A pair remains recognizable even if its file is unavailable.
     for(const image of $$('#modal .pgZone img')){
       const lost=()=>image.parentElement?.classList.add('pgLost');
       image.addEventListener('error',lost,{once:true});
       if(image.complete&&!image.naturalWidth)lost()
     }
     if(!o.board)return;
     const grid=$('#modal .pgGrid');
     if(grid){update(o);bindMoves(o,grid)}
     const photo=$('#modal .pgStill img');
     if(photo){
        const alt=()=>{
          if(!photo.isConnected||current()!==o)return;
          photo.hidden=true;
          const d=Pantry.get(o.board.deck[o.board.step]);
          text('.pgStill span',d.kind);
          if(!o.board.show)text('.pgHint',clue(d))
        };
        photo.onerror=alt;
        if(photo.complete&&!photo.naturalWidth)alt()
     }
   };
   if(pending)refresh(o);else Sheet.open(o)
 }
})();

/* Back and forth on the living-room rug. This is a user-controlled clip,
   distinct from the short f_ball scene that plays when the toy box opens.
   The actor, striped mesh, contact shadows and sound obey the room settings.
   We don't start another animation loop or advance time while the OS is away. */
(()=>{
 const lab=window.BluuToys;
 let live;
 const radius=.155,ground=.175,near=1.54,hand=.948,high=.541;
 const fly=.675,toss=1.505,air=.524,hops=[.272,.134,.063];
 const drop=toss+air,settle=drop+hops.reduce((a,b)=>a+b,0),end=settle+.27;
 const direction=x=>x<-.21?'左邊':x>.21?'右邊':'中間';
 const limit=x=>Math.min(1,Math.max(-1,x));
 const arced=u=>4*u*(1-u);
 function say(s,phase,word){
   if(s.phase===phase&&s.caption.textContent===word)return;
   s.phase=s.host.dataset.phase=phase;
   s.caption.textContent=word;
   const blocked=phase!=='rest';
   for(const b of s.arrows)b.setAttribute('aria-disabled',String(blocked));
   s.pad.setAttribute('aria-disabled',String(blocked))
 }
 // The outside hind paw leads each sidestep. Subtract root motion from
 // both planted feet until their turn to move, then lift and set them down.
 function follow(P,A,d,u){
   const shift=.256*d, hip=smooth(.025,.93,u);
   A.root.x=shift*hip;
   P.px+=.079*d*smooth(.25,1,u);
   P.roll-=3.1*d*hip;
   P.hr-=3.7*d*hip;
   for(const side of [1,-1]){
     const f=side*d>0?smooth(0,.55,u):smooth(.39,1,u);
     const paw=side>0?'hl':'hr';
     P[paw+'_x']+=shift*(f-hip);
     P[paw+'_y']+=.067*Math.abs(d)*arced(f)
   }
 }
 // The two palms meet a sphere on the circle where their expanded
 // contact surfaces intersect. Project the authored arc onto that circle
 // only while grasping. Never snap a travelling ball into a hand.
 function seat(rig,ball){
   const v=rig.tb,p=v.subarray(24,27),q=v.subarray(52,55);
   const delta=V.sub(q,p),span=V.len(delta);
   if(span<.09||span>.53)return;
   const axis=V.mul(delta,1/span);
   // A tilted palm contacts the padded fingertips first. With the ball
   // at rest the round pad sits closer to its centre.
   const pad=(rig.wearingCoat?1.078:1.095)+.045*ball.raised;
   const left=radius+v[27]*pad,right=radius+v[55]*pad;
   const f=(span*span+left*left-right*right)/(2*span);
   const center=V.mad(p,axis,f);
   const offset=V.sub(ball.at,center);
   const up=V.norm(V.mad(offset,axis,-V.dot(offset,axis)));
   const target=V.mad(center,up,Math.sqrt(Math.max(0,left*left-f*f)));
   ball.at=V.lerp(ball.at,target,ball.weight)
 }
 function pose(s,P,_,X){
   const beyond=s.last,dt=Math.min(.05,X.dt);
   s.tempo+=dt;
   if(s.busy&&!s.paused)s.last+=dt*(s.gentle?.81:1);
   const t=s.busy?s.last:0,d=s.busy?s.aim:0;
   if(s.busy&&t>=end){
     s.busy=false;s.last=0;s.spin=s.final%360;
     s.restAt=s.tempo;
     say(s,'rest','再拋一球吧')
   }
   const side=smooth(.034,fly-.036,t)-smooth(toss+.024,drop+.057,t);
   follow(P,X.A,d,side);
   const focus=smooth(.00,.36,t)-smooth(toss+.03,drop+.057,t);
   const held=smooth(fly-.181,fly-.013,t)-smooth(toss+.011,toss+.25,t);
   const dip=smooth(fly-.064,fly+.116,t)-smooth(fly+.115,fly+.38,t);
   const draw=smooth(toss-.397,toss-.126,t)-smooth(toss-.125,toss,t);
   const tilt=smooth(fly+.053,fly+.31,t)-smooth(toss-.301,toss,t);
   const catchX=.335*d;
   const pre=.049*arced(smooth(.022,.339,t));
   P.look=0;
   P.py-=.039*dip+.032*draw+pre;
   P.sq-=.057*dip+.025*draw;
   P.pitch+=1.8*dip;
   P.hp+=3.2+2.1*focus-6.6*tilt+3*draw;
   P.hr+=s.style*10*tilt+5.8*Math.sin(s.tempo*1.82)*(1-focus);
   P.hy+=12*d*arced(side)*(t<fly?1:-1)+11*s.preview;
   P.wag+=9+27*focus;
   P.tu+=11*tilt;
   P.blush+=.44*tilt;
   P.el+=10*draw-5*dip;
   P.er+=8*draw-6*dip;
   F(P,{focus:.38*(focus-tilt),blink:.64*dip,happy:.78*tilt,smile:.32+.57*tilt,
       spark:s.style<0?.55*tilt:0,A:.11*dip+.25*tilt});
   // Keep short sleeves and flared cuffs in front of the torso as the
   // body settles. This avoids pushing the hands apart during recoil.
   const iy=.541-.037*dip-.034*draw+.015*tilt;
   const iz=hand-.019*dip-.026*draw;
   const gap=.316-.149*held;
   for(const k of [-1,1])reach(P,k===1?'fl':'fr',P.px+k*gap,
       iy-.116,iz-.35-.151,.95*focus+.05*held,-32);
   // Piecewise ballistic motion in world space. The return flight
   // dissipates energy with every bounce and finishes still on the rug.
   let x=0,y=ground,z=near,spin=s.spin,squash=0;
   if(s.busy){
     if(t<fly){
       const u=t/fly;
       x=catchX*u;y=lerp(ground,high,u)+s.arc*arced(u);z=lerp(near,hand,u);
       spin-=170*u
     }else if(t<toss){
       x=catchX;y=iy;z=iz;spin-=170+16*dip+23*draw;
       if(beyond<fly){
         say(s,'caught',s.style<0?'接到了！':'抱住小球了');
         X.sfx('pop',1.18);
         if(!s.gentle)X.icon(s.style<0?'spark':'heart',2)
       }
     }else{
       if(beyond<toss){say(s,'back','換你接囉');X.sfx('squish',1.25)}
       const u=clamp((t-toss)/air),u2=clamp((t-toss)/(settle-toss));
       const a=1-(1-u2)**2;
       x=catchX*(1-a);z=lerp(hand,near,a);
       y=lerp(high,ground,u)+.171*arced(u);
       spin=lerp(s.spin-170,s.final,a);
       let impact=drop;
       for(const h of hops){
         if(t>=impact&&beyond<impact&&h>.1)X.sfx('land',1+(1-h)*.32);
         squash=Math.max(squash,.100*h/.272*(1-smooth(.001,.052,Math.abs(t-impact))));
         if(t>=impact&&t<impact+h)y=ground+1.12*h*h*arced((t-impact)/h);
         impact+=h
       }
       y-=squash*radius
     }
   }
   const k=radius/.17;
   const weight=smooth(fly-.13,fly-.034,t)-smooth(toss+.023,toss+.137,t);
   const raised=1-smooth(fly+.02,fly+.135,t)+smooth(toss-.087,toss+.008,t);
   X.prop('ball',{at:[x,y,z],world:true,weight,raised,seat:weight>0?seat:null,r:[spin,24,11+d*side*12],
     s:[k,k,k],squeeze:squash,now:true})
 }


 function cancel(s){
   const g=s.drag;
   s.drag=null;s.preview=0;
   if(g&&s.pad.hasPointerCapture(g.id))s.pad.releasePointerCapture(g.id);
   if(g&&s.phase==='rest')say(s,'rest','滑動拋球，或選方向')
 }
 function fire(s,x,power=.58){
   if(!s?.ready||s.paused||s.busy)return;
   cancel(s);
   s.busy=true;
   s.aim=limit(x);
   s.arc=.222+.156*clamp(power);
   s.last=0;s.style=Math.random()<.5?1:-1;
   s.final=s.spin+60;
   say(s,'fly','拋向'+direction(x));
   if(window.Snd){Snd.unlock();Snd.play('pop',.87)}
   Stage.schedule()
 }
 function pause(s,frozen){
   if(!s.ready||s.paused===frozen)return;
   cancel(s);
   s.paused=frozen;
   s.host.classList.toggle('pgFrozen',s.paused);
   s.controls.hidden=frozen;
   s.toggle.innerHTML=val(ic(frozen?'play':'pause'));
   s.toggle.setAttribute('aria-label',frozen?'繼續接球':'暫停接球');
   s.host.querySelector('.pgRest').hidden=!frozen;
   if(frozen){
     s.toggle.focus({preventScroll:true});
     s.pad.setAttribute('aria-disabled','true')
   }else{
     s.pad.setAttribute('aria-disabled',String(s.busy));
     s.pad.focus({preventScroll:true});Stage.schedule()
   }
 }
 function bind(s){
   const on=(el,name,f,opts={})=>el.addEventListener(name,f,{...opts,signal:s.abort.signal});
   const pad=s.pad;
   function release(e){
     const g=s.drag;
     if(!g||g.id!==e.pointerId)return;
     const dx=e.clientX-g.x,up=g.y-e.clientY;
     if(up<-27||g.cancelled){cancel(s);return}
     const distance=Math.hypot(dx,up);
     const dir=distance<13?limit((e.clientX-g.left)*3/g.width-1.5):limit(dx/g.range);
     const strength=distance<13?.41:distance/Math.max(86,(e.timeStamp-g.t)*.59);
     fire(s,dir,strength)
   }
   on(pad,'pointerdown',e=>{
     if(!e.isPrimary){cancel(s);return}
     if(e.button||s.busy||s.paused||!s.ready)return;
     const rect=pad.getBoundingClientRect();
     s.drag={id:e.pointerId,t:e.timeStamp,x:e.clientX,y:e.clientY,width:rect.width,left:rect.left,range:Math.min(153,rect.width*.245)};
     pad.setPointerCapture(e.pointerId);
     if(window.Snd)Snd.unlock()
   });
   on(pad,'pointermove',e=>{
     const g=s.drag;
     if(!g||e.pointerId!==g.id)return;
     const dx=e.clientX-g.x,dy=e.clientY-g.y;
     if(Math.abs(dx)+Math.abs(dy)<6)return;
     g.cancelled=dy>27;
     s.preview=g.cancelled?0:limit(dx/g.range);
     say(s,'rest',g.cancelled?'放開取消':'拋向'+direction(s.preview));
     Stage.schedule()
   });
   on(pad,'pointerup',release);
   for(const ev of ['pointercancel','lostpointercapture'])on(pad,ev,()=>cancel(s));
   on(pad,'contextmenu',e=>{e.preventDefault();cancel(s)});
   on(pad,'click',e=>{if(e.detail===0)fire(s,0)});
   on(window,'keydown',e=>{
     if(e.isComposing||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||Sheet.top())return;
     if(['Escape','p','P','ArrowUp','ArrowRight','ArrowLeft'].includes(e.key)||
        e.code==='Space'&&!s.host.contains(e.target)){
       e.preventDefault();e.stopImmediatePropagation();
       if(e.repeat)return;
       if(e.key==='Escape')return s.drag?cancel(s):ACTS.pgReturn();
       if(e.key==='p'||e.key==='P'||s.paused&&e.code==='Space')return pause(s,!s.paused);
       fire(s,e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0)
     }
   },{capture:true});
   const away=()=>pause(s,true);
   on(window,'blur',away);
   on(document,'visibilitychange',()=>{if(document.hidden)away()});
   on(window,'bluu:covered',away);
   on(window,'pagehide',away);
   on($('#gl'),'webglcontextlost',()=>stop())
 }
 function stop(){
   const s=live;
   if(!s)return;
   live=null;
   s.abort.abort();s.host.remove();
   document.body.classList.remove('pgInPlay');
   if(s.ready&&Brain.cur?.o?.tag==='toss'){
     const A=W.A;
     Brain.cancelAction();
     A.posture='stand2';
     if(W.props)delete W.props.ball;
     if(W.req)delete W.req.ball;
     W.zmT=1;
     if(s.from&&UI.tab==='house'&&!UI.sub&&Stage.ok){
       Brain.goZone(s.from,{p:5})
     }
     if(Stage.ok)Stage.size();
     Stage.schedule()
   }
 }
 function wake(){
   const s=live;
   if(!s||s.ready||!Stage.ok)return;
   const A=W.A;
   if(!A||UI.tab!=='house'||UI.sub)return stop();
   s.from=W.scene==='park'?'park':W.zone!=='living'&&Object.hasOwn(ZONES,W.zone)?W.zone:null;
   Brain.cancelAction();
   s.gentle=!!(W.lowP||Brain.reduce);
   s.ready=true;
   Brain.mode='x';Brain.place=null;
   if(W.scene==='park'&&window.PARK)PARK.picnic=null;
   W.scene='home';W.zone='living';W.fade=W.fadeT=0;
   W.zm=W.zmT=1;W.snap=1;
   Object.assign(W.orbit,{p:0,y:0,tp:0,ty:0});
   Object.assign(A.root,{x:0,y:0,z:.35,yaw:0});
   Object.assign(A.loco,{on:false,W:0,feet:{},freshGround:true});
   A.rig.resetSprings();
   A.clip=null;A.posture='stand2';A.ft=9;
   POSTURE.stand2(A.last);
   W.shot({lock:[0,.598,.77],w:1.97,h:3.12,pitch:11*DEG});
   W.env=mixEnv({},W.wantEnv(),1);W.skyKey='';
   const loop=function*(){while(live===s)yield};
   Brain.start(7,'拋球給布嚕',loop(),{tag:'toss',force:true});
   A.play({id:'pgBall',dur:1,base:'stand2',loop:1,fn:(P,t,X)=>pose(s,P,t,X)},{fade:.24});
   if(Brain.onZone)Brain.onZone();
   Stage.size();
   say(s,'rest','滑動拋球，或選方向');
   s.toggle.disabled=false;
   if(document.hidden||window.BluuShell?.covered)pause(s,true);
   else s.pad.focus({preventScroll:true});
   Stage.schedule()
 }
 lab.wakeToss=wake;
 lab.tossRest=()=>!!live&&(live.paused||live.gentle&&!live.busy&&!live.drag&&live.tempo-live.restAt>1.6);
 lab.stopToss=stop;
 ACTS.pgToss=()=>{
   if(live||Life.noGL||!BluuApps.allowed('game')||Player.on||Cook.on)return;
   Sheet.closeAll();
   if(UI.tab!=='house'||UI.sub)UI.go('house');
   window.BluuTouch?.clear();
   Life.tray=false;
   document.body.classList.remove('vwZen');
   document.body.classList.add('pgInPlay');
   const host=document.createElement('section');
   host.id='pgToss';host.setAttribute('aria-label','拋球給布嚕');
   host.innerHTML=val(h`
     <button class="pgFloor" aria-label="拋球" aria-disabled="true"></button>
     <div class="pgBar">
       <button data-a="pgReturn" aria-label="結束接球">${ic('left')}玩具箱</button>
       <button data-a="pgPause" aria-label="暫停接球" disabled>${ic('pause')}</button>
     </div>
     <div class="pgPrompt">
       <p role="status">等布嚕一下</p>
       <div>${[-1,0,1].map((d,i)=>h`<button data-a="pgThrow:${d}" aria-disabled="true" data-q="1" aria-label="拋向${direction(d)}">${ic('up')}${['左邊','中間','右邊'][i]}</button>`)}</div>
     </div>
     <button class="pgRest" data-a="pgPlay" hidden>${ic('play')}繼續接球</button>`);
   $('#stage').append(host);
   const s=live={host,pad:$('.pgFloor',host),controls:$('.pgPrompt',host),caption:$('p',host),
     arrows:$$('.pgPrompt button',host),toggle:$('[data-a=pgPause]',host),
     busy:false,ready:false,paused:false,aim:0,preview:0,tempo:0,style:1,spin:0,
     restAt:0,last:0,abort:new AbortController()};
   bind(s);wake();Stage.schedule()
 };
 ACTS.pgThrow=d=>fire(live,+d||0);
 ACTS.pgPause=()=>{if(live)pause(live,!live.paused)};
 ACTS.pgPlay=()=>{if(live)pause(live,false)};
 ACTS.pgReturn=()=>{
   if(!live)return;
   stop();Life.scene();
   $('#sceneUI [data-a="housePanel:1"]')?.focus({preventScroll:true});
   ACTS.playbox()
 }
})();
