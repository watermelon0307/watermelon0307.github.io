'use strict';
/* The tabletop in the theater is a separate, user-driven playhead. There is
   no clock, inventory, nutrition, diary or other database write in this file. */
const BluuHands=window.BluuHands=(()=>{
 const B=BluuTheaterBook,C=BluuCooking,K=KitchenFoley;
 // Every stroke is drawn and measured in the same local SVG space. They can
 // be traced over several touches. The first/last points may overlap.
 const strokes={
   along:'M47 57 H273',
   back:'M273 57 H47',
   up:'M160 87 V27',
   down:'M160 27 V87',
   scoop:'M44 45 C75 104 189 97 276 25',
   toss:'M46 86 Q125 -28 274 77',
   pour:'M50 29 Q105 18 144 57 T271 82',
   fan:'M48 86 C100 11 220 11 272 86',
   round:'M160 22 C287 22 287 92 160 92 S33 22 160 22',
   turn:'M92 24 C195 9 271 53 212 80 Q162 107 95 76 Q62 59 102 46 T178 52',
   press:'M49 31 L124 84 H196 L271 31',
   wipe:'M45 28 H245 Q289 28 268 54 L62 64 Q34 81 78 87 H267',
   shake:'M36 76 L99 34 L160 79 L221 34 L284 76',
   curl:'M57 33 C82 99 209 106 247 62 Q273 29 222 25 Q162 18 157 52'
 };
 const recipes=new Map();
 function mark(keys,kind,instruction,sound,shape=''){
   for(const k of keys.split(' ')){
     if(recipes.has(k))throw new Error('Duplicate tabletop move '+k);
     recipes.set(k,{kind,instruction,sound,shape})
   }
 }
 const trace=(keys,shape,guide,sound)=>mark(keys,'path',guide,sound,shape);
 const dot=(keys,n,guide,sound)=>mark(keys,'dots',guide,sound,n);
 const hold=(keys,guide,sound)=>mark(keys,'hold',guide,sound);
 // Each motion in the storyboard maps to a physical gesture plus a cue in
 // the existing sound sprite. First ingredient selection is handled below.
 trace('cap','down','往下滑，撫平圍裙','apron');
 trace('fridge','back','往左拉開冰箱門','fridge');
 trace('basket carry tray hug','up','向上托起來','basket');
 trace('walk','shake','跟著腳印走到料理台','steps');
 dot('line spice row rack',3,'依序排一排','tapA');
 dot('chop cut cube carve slice wedge',3,'點三下，幫布嚕分好食材','chopA');
 dot('split fold mitt',2,'左右各點一下','tapC');
 trace('leaf','along','向右鋪開配料','sprinkle');
 trace('score','shake','沿著折線畫出花紋','chopC');
 trace('wrap','press','順著摺痕包起來','paper');
 trace('amber sauce sweet broth redbroth waterfall','pour','沿著曲線倒入醬汁或高湯','pour');
 trace('thick glaze gloss brush','wipe','輕輕來回刷過表面','brush');
 trace('slide jelly','along','往右滑，讓食材滑入','plate');
 trace('stirfry wok','scoop','沿鍋底劃出弧線','fry');
 trace('toss','toss','向上翻出一道弧線','fry');
 trace('curl','curl','沿著彎彎的蝦身滑動','plop');
 trace('mix stir coat','round','跟著木匙畫一圈','stir');
 trace('roll','round','繞一圈，搓成圓球','tapB');
 trace('nest','turn','由外往內盤成小圈','plate');
 trace('noodle','back','往左攤開粉絲','basket');
 trace('cover heavy stew','down','沿著虛線輕輕放下','lid');
 trace('oven','up','往前推入烤盤','latch');
 trace('open puff','up','向上滑，讓蒸氣飄出來','steam');
 trace('ladle','scoop','順著弧線舀起一勺','spoon');
 trace('long fish','up','往上滑，讓魚尾翹起來','tapB');
 trace('wheel spin turn','round','繞一圈，轉動餐盤','plate');
 trace('fan','fan','畫一個扇形','plate');
 trace('wiggle','shake','跟著波浪搖一搖','plop');
 trace('openarms','fan','畫一道弧線，展示大餐','plate');
 dot('garlic sesame pepper rice dust',3,'依序輕點，撒上配料','sprinkle');
 dot('place float mushroom',3,'一份一份放進去','plop');
 dot('shell stack',2,'點兩下，放好位置','plate');
 dot('alternate',4,'交錯擺在盤子上','tapB');
 dot('bubble',3,'輕點三顆泡泡','plop');
 dot('ring',1,'輕點一下，聽聽鈴聲','tapC');
 dot('smell tilt sour stars proud',1,'摸摸爪印，讓布嚕嚐嚐','tapB');
 dot('photo',1,'輕點快門，讓布嚕擺姿勢','camera');
 hold('peek glass chin yawn','按住爪印，陪布嚕等一會兒','apron');
 hold('golden caramel red clear white soft swell lapse','按住爪印，看食材慢慢變化','simmer');
 hold('steam','按住爪印，看蒸氣飄起','steam');
 trace('tidy','wipe','來回擦乾淨工作台','wipe');
 const clamp01=x=>Math.min(1,Math.max(0,x));
 const wholeName=d=>d.i===10?d.title+'（無酒精高湯版）':d.title;
 const indexName=n=>String(n).padStart(2,'0');
 const primary=(d,beat)=>{
   const foods=d.items.map(Pantry.find).filter(Boolean);
   // Prefer the ingredient the character actually carries in this beat.
   return foods.find(f=>beat.n.includes(f.n))||foods[0]
 };
 function describe(d,q,i){
   const fallback=recipes.get(q.motion);
   if(!fallback)throw new Error(d.id+' / '+q.motion);
   const focus=primary(d,q);
   if((i===0&&q.motion!=='cap')||q.motion==='fridge'){
     const others=['broccoli','tomato','milk','lemon','shiitake','carrot','egg','pumpkin','mint','grape','apple'].map(Pantry.get)
       .filter(x=>x&&x!==focus&&!d.items.includes(x.n));
     const off=(d.i+focus.n.length+i)%others.length;
     const options=[others[off],others[(off+3)%others.length]];
     options.splice((d.i+Number(focus.no)+i)%3,0,focus);
     return {kind:'pick',instruction:'找出'+focus.n,sound:q.motion==='fridge'?'fridge':'basket',focus,options}
   }
   let move={...fallback,focus};
   if(q.motion==='steam'&&q.j===2)
     Object.assign(move,{kind:'path',shape:'down',sound:'lid',instruction:'沿著虛線蓋上蒸籠'});
   if(q.motion==='leaf'&&q.j===5)Object.assign(move,{kind:'dots',shape:3,instruction:'輕點三下，撒上蔥花'});
   if(q.motion==='turn')move.instruction='繞一圈，讓布嚕開心轉身';
   if(['broth','redbroth'].includes(q.motion))move.instruction='沿著曲線倒入高湯';
   if(['amber','sauce','sweet','waterfall'].includes(q.motion))move.instruction='沿著曲線淋上醬汁';
   if(q.motion==='mitt')move.sound='apron';
   if(q.motion==='fold')move.sound='paper';
   if(q.motion==='stew')move.sound='plop';
   if(q.motion==='cover')move.instruction='往下滑，蓋好鍋蓋';
   if(q.motion==='stack')move.instruction='點兩下，疊高一點';
   if(q.motion==='shell')move.instruction='左右各點一下，擺好外殼';
   const tray=window.BluuBoard?.find(d,q.motion);
   if(tray?.length>1&&tray.every(t=>!t.cut)){
      move.items=tray.map(t=>Pantry.get(t.id));
      move.kind='dots';move.shape=tray.length;
      move.instruction='照順序把食材放上砧板'
   }else if(tray?.[0]?.cut&&move.kind==='dots'){
      // Give the three visible states a separate reach, even for a split.
      move.shape=3;
      move.instruction='輕點三下，從剖面看到分切'
   }
   return move
 }
 function plan(d){
   const work=d.beats.map((q,i)=>({i,q,...describe(d,q,i)}));
   work.push({i:work.length,q:{motion:'tidy',j:6,start:0,end:9,n:'洗洗餐具，擦乾工作台'},...recipes.get('tidy')});
   return work
 }


 // Continuous variables for wagging, stirring, tossed food and steam must
 // run at the speed of one gesture, not the speed of a compressed movie.
 function clockPlan(d){
   const work=plan(d);
   let t=0;
   for(const a of work){
     a.offset=t;
     a.span=a.kind==='dots'&&a.sound==='chopA'?a.shape*Math.PI/8:
       a.q.motion==='mix'?1/.784:a.q.motion==='stir'?1/.424:
       a.kind==='path'&&['round','turn','wipe','curl'].includes(a.shape)?2:
       a.kind==='dots'?.54*a.shape:a.kind==='hold'?1.65:1.36;
     if(a.q.j===5)a.span=Math.max(a.span,2.17);
     if(a.q.j===6)a.span=3.1;
     t+=a.span
   }
   return work
 }
 const block=()=>document.getElementById('ctTogether');
 const inFlight=()=>C.active&&A.active&&!C.inspecting&&!document.hidden&&!Sheet.st.length;
 function snapshot(){
   return {id:C.d.id,time:C.time,rate:C.rate,mode:C.mode,playing:C.playing,clean:C.clean,beforeTidy:C.beforeTidy,
    series:C.series,manual:C.manual,orbit:{...W.orbit},zm:W.zm,zmT:W.zmT}
 }
 const A={
   plan:clockPlan,strokes,active:false,down:null,previous:null,drawKey:'',lastHit:-Infinity,
   start(){
     if(!C.active||this.active||C.inspecting)return;
     this.previous=snapshot();
     C.series=null;C.playing=false;C.seeking=false;C.rate=1;
     this.active=true;this.completed=new Set();this.work=clockPlan(C.d);
     C.mode='wide';
     this.jump(0);C.camera('wide');this.focus()
   },
   save(){
     if(!this.active)return null;
     return {previous:this.previous,index:this.index,completed:Array.from(this.completed),done:this.done,auto:this.auto,
             cursor:this.cursor,goal:this.goal,settle:this.settle}
   },
   load(q){
     if(!q||q.previous?.id!==C.d.id)return;
     this.clearPointer();this.work=clockPlan(C.d);
     this.active=true;this.previous=q.previous;this.completed=new Set(q.completed);
     this.index=q.index;this.cursor=q.cursor;this.goal=q.goal;this.done=q.done;
     this.auto=q.auto;this.settle=q.settle;this.drawKey='';
     C.playing=false;C.series=null
   },
   clearPointer(){
     const p=this.down;
     this.down=null;
     if(!p)return;
     try{if(p.el.hasPointerCapture(p.id))p.el.releasePointerCapture(p.id)}catch{}
   },
   drop(){
     this.clearPointer();this.active=false;this.previous=null;
     this.work=null;this.completed=null;this.drawKey='';this.board=null;this.points=null;
     this.auto=false;this.done=false;this.settle=0;
     K.reset()
   },
   exit(){
     if(!this.active)return;
     if(C.inspecting)C.inspect(false);
     const q=this.previous;this.drop();
     C.rate=q.rate;C.mode=q.mode;C.beforeTidy=q.beforeTidy;C.series=q.series;C.manual=q.manual;
     Object.assign(W,{orbit:{...q.orbit},zm:q.zm,zmT:q.zmT,snap:1});
     C.go(q.time,q.playing,q.clean);
     const t=document.querySelector('[data-a="ctHands"]');t?.focus({preventScroll:true})
   },
   jump(at,carry=false){
     if(!this.active||C.inspecting||!this.work[at])return;
     this.clearPointer();this.index=at;
     this.cursor=this.goal=0;this.settle=0;this.done=this.auto=false;this.drawKey='';
     C.playing=false;C.clean=this.current.q.j===6;
     C.stillCount=0;C.lastClock=null;
     C.installTime(this.current.q.start,!carry);
     this.render()
   },
   get current(){return this.work?.[this.index]},
   get ready(){return !!this.active&&!this.done&&!this.settle&&this.goal<1},
   get count(){return this.work.length-1},
   poseTime(){
     const q=this.current;
     return q?q.offset+q.span*this.cursor:C.time
   },
   needsFrame(){
     return !!(inFlight()&&!this.done&&(this.down?.hold||this.cursor<this.goal||this.settle))
   },
   tick(dt){
     if(!this.needsFrame())return false;
     const a=this.current,elapsed=Math.min(.112,Math.max(dt,0)),limit=C.reduced?1:elapsed;
     if(this.down?.hold)this.set(this.goal+elapsed);
     if(this.settle){
        this.settle=Math.max(0,this.settle-limit);
        if(this.settle===0)this.next();
        return true
     }
     const speed=this.auto?1:1.55;
     this.cursor=C.reduced?this.goal:Math.min(this.goal,this.cursor+limit*speed/a.span);
     // Keep the last rendered frame inside the current beat until all its
     // input has settled. Switching to the next beat should never skip it.
     const t=a.q.start+(a.q.end-a.q.start)*this.cursor;
     C.installTime(Math.min(t,a.q.end-.0001),false);
     if(this.cursor>=1){
       this.completed.add(this.index);this.clearPointer();
       this.settle=.26;this.repaint()
     }
     return true
   },
   next(){
     const pad=block();
     const focus=pad?.contains(document.activeElement);
     if(this.index>=this.count-1){
       this.done=true;this.settle=0;this.render()
     }else this.jump(this.index+1,true);
     if(focus)this.focus()
   },
   focus(){
      const p=block()?.querySelector('.chPad :is(button:not(:disabled),[tabindex="0"]),.chFinish button');
      p?.focus({preventScroll:true})
   },
   sound(name){
     if(!Snd.on||K.muted||!inFlight()||performance.now()-this.lastHit<112)return;
     Snd.unlock();const c=Snd.c;
     if(!c)return;
     if(!K.buffer){if(!K.failed)K.load();Snd.play('tap');return}
     const [start,dur,peak,gain]=K.table[name]||K.table.tapB;
     const skip=Math.max(0,peak-.075);
     this.lastHit=performance.now();
     K.reset();
     K.render({name,at:0,duration:Math.min(dur-skip,1.16),speed:1,offset:start+skip,gain:gain*.82},0,c.currentTime,1)
   },
   set(p,helper=false){
      if(!this.ready||!inFlight())return;
      const old=this.goal;
      this.goal=Math.max(this.goal,clamp01(p));
      if(this.goal<=old)return;
      const a=this.current;
      this.auto=helper;
      if(a.kind==='dots'||old===0){
         const n=Math.round(old*a.shape)||0;
         const name=a.sound==='chopA'?'chop'+'ABCD'[n%4]:a.sound;
         this.sound(name)
      }
      if(old===0)C.lastClock=null;
      C.stillCount=0;this.repaint()
   },
   pressDot(n){
     if(!this.ready||!inFlight())return;
     const a=this.current;
     if(a.kind!=='dots'||Math.round(this.goal*a.shape)!==n)return;
     this.set((n+1)/a.shape);
     const b=block()?.querySelectorAll('[data-dot]');
     if(b&&b[n]===document.activeElement)b[n+1]?.focus({preventScroll:true})
   },
   ingredient(id){
     if(!this.ready||!inFlight())return;
     const a=this.current;
     if(a.kind!=='pick')return;
     const x=a.options.find(v=>v.id===id);
     if(!x)return;
     const p=block()?.querySelector('.chTip');
     if(id!==a.focus.id){
        if(p)p.textContent='這是'+x.n+'，再找找'+a.focus.n+'。';
        return
     }
     if(p)p.textContent=x.n+'，放到料理台！';
     this.set(1)
   },
   help(){
     if(this.ready&&inFlight())this.set(1,true)
   },

   // Rendering this small panel never replaces a button while its pointer
   // is captured. A resize or a rebind simply computes a new stroke matrix.
   entry(){
     return h`<button type="button" data-a="ctHands" class="chEnter" aria-controls="ctTogether" title="跟布嚕一起做這道料理">${ic('paw')}一起做</button>`
   },
   view(a){
     const caption=a.instruction;
     if(a.kind==='pick')return h`<div class="chPick">${a.options.map(x=>h`<button data-a="ctFind:${x.id}" data-q="1" aria-label="${x.n}" data-food="${x.id}">${greenhouse(x,false,'',true)}<span>${x.n}</span></button>`)}</div>`;
     if(a.kind==='dots'){
        return h`<div class="chDots${a.items?' withItems':''}" data-variety="${a.q.motion}">${Array.from({length:a.shape},(_,i)=>h`<button data-a="ctDot:${i}" data-q="1" data-dot="${i}" aria-label="${a.items?(i+1)+' · '+a.items[i].n:a.shape>1?'第 '+(i+1)+' 個位置':caption}">
         ${a.items?h`<span>${greenhouse(a.items[i],false,'',true)}<b>${i+1}</b></span><em>${a.items[i].n}</em>`:a.shape===1?ic(a.q.motion==='photo'?'camera':a.q.motion==='ring'?'timer':'paw'):h`<span>${i+1}</span>`}${ic('check')}
        </button>`)}</div>`
     }
     if(a.kind==='hold')return h`<button type="button" class="chHold" data-finger="hold" aria-label="${caption}，也可以按 Enter 讓布嚕完成">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="chPie" cx="50" cy="50" r="44" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></svg>${ic('paw')}
      </button>`;
     const guide=strokes[a.shape];
     return h`<button type="button" data-finger="path" class="chStroke" aria-label="${caption}，也可以按 Enter 讓布嚕完成">
        <svg class="chTrace" role="presentation" viewBox="0 0 320 114" fill="none">
          <path d="${guide}" class="chBase"/><path d="${guide}" class="chGuide"/>
          <path d="${guide}" class="chInk" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
          <circle r="6" class="chEnd"/>
          <path d="M-4 -6 L3 0 L-4 6" class="chArrow" />
          <g class="chCursor"><circle r="21"/><g transform="translate(-11,-11) scale(.917)" class="chPalm">${ic('paw')}</g></g>
        </svg>
      </button>`
   },
   summary(){
     const tidy=this.index===this.count;
     const s=new Set(this.completed);s.delete(this.count);
     const v=C.d;
     return h`<div class="chFinish">
       <div class="chPlate"><img draggable="false" alt="" src="${bluuAsset(v.mix?Pantry.picture(v.icon):'img/feast/'+v.id+'.webp')}">${ic('spark')}</div>
       <div><b>${tidy?'工作台乾淨了':'上桌囉！'}</b>
        <p>${wholeName(v)} · 一起做了 ${s.size} / ${this.count} 段</p>
       </div>
       <div class="chFinalActions">
         <button data-a="ctInspect">${ic('eye')}看成品</button>
         <button data-a="ctPhoto">${ic('camera')}拍照</button>
         <button data-a="${tidy?'ctHandStep:0':'ctCleanUp'}">${ic(tidy?'play':'spark')}${tidy?'再玩':'收拾'}</button>
       </div>
     </div>`
   },
   render(){
      const root=block(),main=document.getElementById('ctPanel');
      if(!root||!main)return;
      main.classList.toggle('isTogether',this.active);
      root.hidden=!this.active||C.inspecting;
      if(!this.active){
         if(root.childElementCount)root.replaceChildren();
         this.drawKey='';this.board=null;return
      }
      const a=this.current;
      const key=C.d.id+'/'+this.index+'/'+this.done;
      if(!a||root.hidden||this.board===root&&this.drawKey===key)return;
      this.board=root;this.drawKey=key;
      const j=a.q.j,n=a.i+1,t=a.q.motion==='tidy';
      const phase=this.done?'料理小記':t?'餐後整理':B.stages[j];
      root.innerHTML=val(h`<div class="chTitle">
       <button data-a="ctHandMenu" aria-label="選擇一起做的段落">${ic('list')}${phase} <span>${!t&&!this.done?n+' / '+this.count:''}</span></button>
       <button data-a="ctHandExit">${ic('play')}回到影片</button>
      </div>
      ${this.done?this.summary():h`<div class="chSurface">
        <div class="chWords" aria-live="polite" aria-atomic="true">
          <b>${a.instruction}</b><p class="chTip">${a.q.n}</p>
        </div>
        <div class="chPad" data-kind="${a.kind}">${this.view(a)}</div>
        <div class="chRail" aria-hidden="true"><i></i></div>
       </div>
       <div class="chControls">
         <button data-a="ctHandPrev" aria-label="回上個動作" ${this.index===0?'disabled':''}>${ic('prev')}上一步</button>
         <button data-a="ctHandHelp" data-q="1">${ic('paw')}<span>布嚕幫忙</span></button>
         <button data-a="ctHandRedo">${ic('turntable')}重來</button>
       </div>`}`);
      this.points=null;
      const line=root.querySelector('.chGuide');
      if(line){
        const len=line.getTotalLength();
        this.spacing=len/160;
        const stamp=root.querySelector('.chPalm svg');stamp.setAttribute('width','24');stamp.setAttribute('height','24');
        this.points=Array.from({length:161},(_,i)=>line.getPointAtLength(i*len/160));
        const end=this.points[160];
        root.querySelector('.chEnd').setAttribute('cx',end.x);
        root.querySelector('.chEnd').setAttribute('cy',end.y)
      }
      this.repaint()
   },
   repaint(){
      const el=this.board;
      if(!el||this.done||!this.active)return;
      const a=this.current,p=this.goal;
      const set=(t,prop,v)=>t?.setAttribute(prop,v);
      const progress=el.querySelector('.chRail i');
      if(!progress)return;
      progress.style.transform='scaleX('+p+')';
      el.classList.toggle('isSet',p>=1);
      const b=el.querySelector('[data-a="ctHandHelp"]');
      if(b){b.setAttribute('aria-disabled',String(p>=1));b.querySelector('span').textContent=p<1?'布嚕幫忙':this.auto?'布嚕示範中':'一起完成！'}
      switch(a.kind){
        case 'pick':for(const e of el.querySelectorAll('[data-food]'))
             e.classList.toggle('isRight',p>=1&&e.dataset.food===a.focus.id);
             break;
        case 'dots':for(const e of el.querySelectorAll('[data-dot]')){
             const next=Math.round(a.shape*p),n=+e.dataset.dot;
             e.classList.toggle('isPast',n<next);e.classList.toggle('isCurrent',n===next);
             set(e,'aria-disabled',String(n!==next));e.tabIndex=n===next?0:-1;
           }
           break;
        case 'hold':set(el.querySelector('.chPie'),'stroke-dashoffset',1-p);break;
        case 'path':{
          if(!this.points)return;
          const n=Math.round(160*p),head=this.points[n];
          set(el.querySelector('.chInk'),'stroke-dashoffset',1-p);
          set(el.querySelector('.chCursor'),'transform','translate('+head.x+' '+head.y+')');
          const arrow=el.querySelector('.chArrow');
          const ahead=Math.ceil(32/this.spacing);
          const idx=Math.min(159,n+ahead);
          const x=this.points[idx],y=this.points[idx+1];
          const theta=Math.atan2(y.y-x.y,y.x-x.x)*180/Math.PI;
          const tf='translate('+x.x+' '+x.y+') rotate('+theta+')';
          set(arrow,'transform',tf);set(arrow,'opacity',Math.hypot(x.x-head.x,x.y-head.y)>25?1:0)
        }
      }
   },

   pointer(ev,el){
     if(!this.ready||this.down||!inFlight()||!ev.isPrimary||ev.button!==0)return;
     const p={id:ev.pointerId,el,hold:el.dataset.finger==='hold',x:ev.clientX,y:ev.clientY};
     if(!p.hold){
       const path=el.querySelector('.chGuide');
       const matrix=path?.getScreenCTM();
       if(!matrix||!this.points)return;
       p.inv=matrix.inverse();
       p.radius=Math.min(44,Math.max(27,p.inv.a*29));
       const local=new DOMPoint(p.x,p.y).matrixTransform(p.inv);
       const head=this.points[Math.round(this.goal*160)];
       if(Math.hypot(local.x-head.x,local.y-head.y)>p.radius){
          const label=block().querySelector('.chTip');
          if(label)label.textContent='從藍色爪印開始，跟著箭頭滑動。';
          return
       }
       const label=block().querySelector('.chTip');
       if(label)label.textContent=this.current.q.n
     }
     this.down=p;try{el.setPointerCapture(p.id)}catch{}
     Snd.unlock();C.lastClock=null;C.stillCount=0
   },
   stroke(ev){
     const h=this.down;
     if(!h||h.id!==ev.pointerId||h.hold||!this.ready||!inFlight())return;
     // Subdivide sparse events, e.g. a quick swipe across a phone, and only
     // search near the path head. A tap across a circle cannot finish it.
     const dx=ev.clientX-h.x,dy=ev.clientY-h.y;
     const n=Math.min(70,Math.ceil(Math.hypot(dx,dy)/5));
     let i=Math.round(this.goal*160);
     for(let j=1;j<=n;j++){
        const p=new DOMPoint(h.x+dx*j/n,h.y+dy*j/n).matrixTransform(h.inv);
        let best=i,dist=h.radius;
        // Near the two hairpin bends on the brush stroke, adjacent
        // samples can be on opposite runs of the path. Search forward
        // about a fingertip's width by arc length, never around a loop.
        const reach=Math.max(13,Math.min(64,1.7*h.radius,26*this.spacing));
        const limit=Math.min(i+Math.ceil(reach/this.spacing),160);
        for(let k=i;k<=limit;k++){
           const v=this.points[k],d=Math.hypot(v.x-p.x,v.y-p.y);
           if(d<dist){best=k;dist=d}
        }
        i=best;
     }
     h.x=ev.clientX;h.y=ev.clientY;
     if((160-i)*this.spacing<10)i=160;
     this.set(i/160)
   },
   list(){
     if(!this.active||C.inspecting)return;
     this.clearPointer();
     Sheet.open({title:'跟布嚕一起做',body:()=>h`<div class="chChapters">
       <p>選一段試玩，或在動作中按「布嚕幫忙」。手勢只控制虛擬演出。</p>
       ${[...B.stages,'餐後整理'].map((s,j)=>h`<section>
        <h3>${indexName(j+1)}　${s}</h3>
        ${this.work.filter(a=>a.q.j===j).map(a=>h`<button data-a="ctHandStep:${a.i}" aria-pressed="${a.i===this.index&&!this.done?'true':'false'}">
         ${this.completed.has(a.i)?ic('check'):ic(a.i===this.index?'paw':'right')}<span>${a.q.n}</span>
        </button>`)}
       </section>`)}
     </div>`})
   }
 };
 C.hands=A;
 ACTS.ctHands=()=>A.start();
 ACTS.ctFind=id=>A.ingredient(id);
 ACTS.ctDot=n=>A.pressDot(+n);
 ACTS.ctHandStep=i=>{
   if(!A.active||C.inspecting)return;
   Sheet.closeAll(true);
   if(A.done&&+i===0)A.completed.clear();
   A.jump(+i);A.focus()
 };
 ACTS.ctHandHelp=()=>A.help();
 ACTS.ctHandPrev=()=>A.jump(A.index-1);
 ACTS.ctHandRedo=()=>A.jump(A.index);
 ACTS.ctHandExit=()=>A.exit();
 ACTS.ctHandMenu=()=>A.list();
 ACTS.ctCleanUp=()=>{if(A.active&&!C.inspecting)A.jump(A.count)};
 const target=e=>e.target?.closest?.('#ctTogether [data-finger]');
 document.addEventListener('pointerdown',e=>{
    if(!A.active)return;
    const el=target(e);
    if(el)A.pointer(e,el)
 });
 document.addEventListener('pointermove',e=>{if(A.down)A.stroke(e)});
 function end(e){
    if(!A.down||A.down.id!==e.pointerId)return;
    if(e.type==='pointerup')A.stroke(e);
    A.clearPointer()
 }
 for(const type of ['pointercancel','pointerup','lostpointercapture'])document.addEventListener(type,end,true);
 document.addEventListener('click',e=>{
    // A real pointer is handled above. A click with detail 0 includes native
    // keyboard activation and accessibility switches.
    if(A.active&&e.detail===0&&target(e))A.help()
 });
 function interrupt(){
   if(!A.active)return;
   A.clearPointer();C.lastClock=null;K.reset()
 }
 window.addEventListener('blur',interrupt);
 window.addEventListener('resize',()=>{if(A.down)A.clearPointer()});
 document.addEventListener('visibilitychange',interrupt);
 return A
})();
