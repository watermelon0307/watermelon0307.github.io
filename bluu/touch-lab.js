'use strict';
/* Each pointer lives on a bone, not a screen rectangle. The motion is an
   additive layer so the current job, report, timer or voice keeps running. */
const BluuTouch=window.BluuTouch=(()=>{
 const zones=[
   ['head','頭頂','閉眼蹭蹭/舒服瞇眼/抬頭搖尾/輕輕縮頭'],
   ['earL','左耳','左耳彈起/左耳抖動/耳尖捲捲/左側歪頭'],
   ['earR','右耳','右耳外翻/右耳抖動/右耳彈起/回頭看右耳'],
   ['forehead','額頭','疑惑挑眉/眨眨眼/慢慢抬頭'],
   ['eye','眼周','快速眨眼/悄悄轉開視線/瞇眼微笑'],
   ['nose','鼻子','嗅嗅空氣/鼻尖抖抖/小小噴嚏/看著鼻尖'],
   ['mouth','嘴巴','吐小舌頭/舔舔嘴角/嘟嘟嘴/驚喜張嘴'],
   ['cheekL','左臉頰','左臉麻糬/害羞眨左眼/左臉鼓鼓'],
   ['cheekR','右臉頰','蹭蹭右臉/右臉麻糬/害羞眨右眼'],
   ['chin','下巴','下巴抬高/舒舒服服/拉長脖子'],
   ['neck','脖子','縮縮脖子/癢癢笑/兩耳晃晃'],
   ['chest','胸口','挺挺胸/暖呼呼抱抱/深呼吸'],
   ['belly','肚皮','肚皮翻翻/咯咯笑/小爪晃動'],
   ['back','背部','伸個懶腰/趴下歇會兒/背部舒展'],
   ['pawL','左爪','左爪握手/左爪擊掌/左爪揮揮/左爪抬起'],
   ['pawR','右爪','右爪握手/右爪揮揮/右爪擊掌/小小敬禮'],
   ['foot','後腳','輕輕縮腳/踢踢腳/調整坐姿'],
   ['tail','尾巴','尾尖彈彈/搖尾巴/找找小尾巴/尾巴畫圈'],
   ['rump','屁股','回頭看看/扭扭身體/向前挪挪'],
   ['coat','衣服','整理衣襬/看看新衣服/穿搭展示'],
   ['hat','帽子','扶一扶帽子/抬頭展示/點頭調整'],
   ['bag','背包','看看背包/整理背帶/探險準備']
 ].map(([id,name,n],i)=>({id,name,i,replies:n.split('/')}));
 const parts=Object.fromEntries(zones.map(x=>[x.id,x]));
 const groups=[['頭部',0,10],['身體',10,14],['手腳',14,17],['尾巴',17,19],['穿搭',19,22]];
 const combo=['','自然反應','驚喜彈跳','困惑歪頭','鼓鼓臉','鼓鼓臉','果凍晃動','果凍晃動','果凍晃動','蚊香眼','蚊香眼','糰子趴下'];
 const gestures={tap:'輕點',hold:'長按',circle:'畫圈',strokeX:'左右撫摸',strokeY:'上下撫摸',pull:'輕拉耳朵',knead:'捏捏臉頰',tickle:'滑過肚皮',swipeUp:'向上滑',swipeDown:'向下滑',swipeSide:'左右滑'};
 const gesturesReply={hold:'慢慢放鬆',circle:'轉圈蹭蹭',strokeX:'跟著手指',strokeY:'軟綿綿伸縮',pull:'耳尖回彈',knead:'麻糬臉頰',tickle:'肚皮好癢',swipeUp:'抬頭站高高',swipeDown:'懶懶趴下',swipeSide:'好奇轉頭'};
 const get=part=>parts[part]||parts.head;
 const onStage=()=>!!Stage.ok&&!!W.view&&!Edit.on;
 const lab=()=>UI.tab==='house'&&UI.sub==='touch';
 const theater=()=>!!window.BluuCooking?.active;
 const normal=()=>!Player.on&&!Cook.on&&!BluuStudio.active&&['home','house','ask','sleep'].includes(UI.tab);
 const T={zones,parts,groups,inLab:lab,last:{},points:new Map(),history:[],flakes:[],count:0,mt:-1e4,ms:-1e4,
   part:'head',reply:'摸摸布嚕',kind:'tap',group:0,haptics:false,
   enabled(){return onStage()&&(lab()||theater()||normal()||Player.on||Cook.on)},
   // Never replace a live tool, exercise, cooking or voice track.
   context(){
    const a=W.A,i=a.clip?.id||'',task=Brain.cur?.o?.tag||'';
    if(UI.tab==='sleep'||a.sleep>.48||W.nightSession||/^s_(?:breath|twitch|dream|curl)/.test(i))return 'sleep';
    if(theater())return 'chef';
    if(Player.on||task==='coach')return 'coach';
    if(Cook.on||task==='cook')return 'chef';
    if(a.talk)return 'talk';
    if(UI.tab==='ask')return 'think';
    if(lab()||task==='pet')return 'free';
    if(/wake/.test(i))return 'wake';
    if(/eat|taste|chew/.test(i))return 'eat';
    if(/drink|water/.test(i))return 'drink';
    if(/learn|read|write/.test(i))return 'read';
    if(/bath|splash|wash/.test(i))return 'bath';
    if(/wear|style|dress/.test(i))return 'dress';
    if(/photo|camera/.test(i))return 'photo';
    if(/tune|music|dance/.test(i)||W.playing)return 'music';
    if(/think/.test(i))return 'think';
    if(/tool|h_|ai_/.test(i)||task&&task!=='pet')return 'tool';
    if(/zen|meditat/.test(i))return 'zen';
    if(/toy/.test(i))return 'toy';
    if(a.loco?.on||a.hopping)return a.loco.kind==='run'?'run':'walk';
    if(W.scene==='park'||/^trip/.test(i))return 'trip';
    if(Brain.place)return 'rest';
    if(Brain.cur?.p>=3)return 'tool';
    return 'free'
   },
   stride(actor){
     const e=this.event;
     if(e?.actor!==actor||actor.hopping||Brain.cur?.p>2||!['walk','run'].includes(e.ctx))return 1;
     return 1-env(e.t,0,.095,.759,1.067)*(e.ctx==='run'?.835:1)
   },
   chefFree(){
     const b=window.BluuCooking?.dir;
     return theater()&&!!b&&b.wait&&!b.open&&!b.tool&&!b.bakePan&&!b.cut&&!b.grasp
   },
   hit(u,v){
     const ray=W.ray(u,v),direct=this.raycast(ray);
     if(lab())return direct||{type:'none'};
     if(theater())return BluuCooking.hit(u,v,ray,direct);
     if(Player.on||Cook.on)return direct||{type:'none'};
     const old=W.pick(u,v);
     if(direct&&old.type!=='furn')return direct;
     if(old.type==='bluu'&&!direct)return {type:'none'};
     return old
   },
   clear(){
    window.BluuTouchBook?.detach();
    clearTimeout(this.delay);clearTimeout(this.reset);this.counter(0);
    this.points.clear();this.drag=null;this.event=null;this.previous=null;this.multi=false;
    if(this.flakes.length)for(const f of this.flakes)f.el.remove();
    this.flakes.length=0;this.spiral=0;this.mt=-1e4;this.history.length=0
   },
   counter(n){this.count=n;const el=$('#petCount');if(el){el.hidden=n<2;el.textContent=n>1?'× '+n:''}},
   react(hit,kind='tap',o={}){
     if(!Stage.ok||!W.A||!hit)return;
     if(!o.take&&lab())window.BluuTouchBook?.detach(true);
     const now=o.time??performance.now(),part=hit.part||'head',piece=get(part),ctx=this.context();
     const seconds=o.seconds||1.76;
     const touch=kind==='tap'&&!o.preview;
     // Keep a burst on the first region even if the moving ear leaves the ray.
     if(!touch||now-this.mt>620){this.counter(0);this.mt=-1e4}
     clearTimeout(this.reset);
     const count=touch?this.count+1:(o.take?.n||1);
     if(o.take)this.counter(count);
     if(touch){this.mt=now;this.counter(count);this.reset=setTimeout(()=>{this.counter(0);this.mt=-1e4},680)}
     const combos=count>1&&ctx!=='sleep'&&ctx!=='coach';
     const variant=Number.isInteger(o.variant)?o.variant:piece.replies.length>1&&this.last[part]!==undefined?
       (this.last[part]+1+(Math.random()*(piece.replies.length-1)|0))%piece.replies.length:Math.random()*piece.replies.length|0;
     const v=variant%piece.replies.length;
     if(!combos&&kind==='tap')this.last[part]=v;
     const state={sleep:'睡夢中抖抖耳朵',wake:'伸個懶腰',read:'從書後探頭',walk:'停步回頭',run:'慢下來看看',dress:'調整領口',photo:'看鏡頭',bath:'甩甩泡泡',eat:'抬頭聞香',drink:'捧杯眨眨眼',music:'跟著拍子搖頭',think:'側頭想一想',tool:'抬頭回應',talk:'一邊說話一邊看你',coach:'眨眼打招呼',trip:'旅行小招手',zen:'輕輕點頭',toy:'抱緊玩具看看',rest:'伸個懶腰'}[ctx];
     let name=combos?combo[Math.min(count,11)]:gesturesReply[kind]||piece.replies[v];
     if(state&&(!combos||ctx==='coach'))name=state;
     if(ctx==='chef'&&!combos)name=({hat:'晃晃廚師帽',coat:'展示小圍裙',pawL:this.chefFree()?'左爪打招呼':'點頭招呼',pawR:this.chefFree()?'右爪打招呼':'點頭招呼',mouth:'聞聞香味'})[part]||name;
     if(kind==='hold'&&['head','forehead'].includes(part)&&ctx==='free')name='瞇眼慢慢趴下';
     if(o.take&&ctx==='free')name=o.take.name.replace(/^長按頭頂 · /,'');
     this.part=part;this.reply=name;this.kind=kind;
     const act={actor:W.A,take:o.take,part,kind,v,ctx,name,count:combos?count:1,sd:hit.side||(/R$/.test(part)?-1:1),
       held:!!o.held,t:0,life:combos&&count>8?2.26:seconds,
       dx:o.x||0,dy:o.y||0,weight:o.intensity??.75,w:0,fade:0};
     if(this.event&&this.event.actor===W.A&&name===this.event.name&&combos&&count!==11){
       this.event.life=Math.max(this.event.life,this.event.t+1.18);this.event.count=count;
       this.display();return this.event
     }
     this.previous=this.event;
     if(this.previous){this.previous.held=false;this.previous.fade=this.previous.w}
     this.event=act;
     if(lab()){this.detailSide=act.sd;this.cards?.remember(act)}
     this.history.push({part,kind,name,ctx,count,variant:v});
     if(this.history.length>16)this.history.shift();
     if(lab())this.group=groups.findIndex(g=>piece.i>=g[1]&&piece.i<g[2]);
     this.display();
     if(normal()||lab())Brain.attn=7;
     if(lab()&&/^paw|foot|ear/.test(part)){W.gazeT=0;W.A.look=null}
     const quiet=ctx==='sleep'||ctx==='coach'||ctx==='zen'||ctx==='talk';
     if(!quiet&&now-this.ms>=(count>1?440:340)&&!o.silent){
       this.ms=now;
       const snd=combos?(count>5?'boing':'hm'):(/^ear/.test(part)?'pop':/^paw/.test(part)?'tap':part==='nose'?'hm':part==='tail'?'boing':part==='belly'?'giggle':part==='mouth'?'hello':kind==='hold'?'sigh':'pop');
       Snd.play(snd,1+v*.089);
       if(this.haptics&&navigator.vibrate&&document.visibilityState==='visible')navigator.vibrate(kind==='hold'?18:9)
     }
     if(!this.quietMotion()&&(count<4||[4,6,9,11].includes(count)))this.particles(act);
     if(!this.quietMotion()&&ctx==='free'&&!o.noPose)this.poseChange(act);
     return act
   },
   quietMotion(){return Life.reduced()||document.hidden},
   bind(){
     const canvas=$('#gl'),pts=this.points,uv=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
     const span=()=>{const [p,q]=pts.values();return [Math.max(4,Math.hypot(p.x-q.x,p.y-q.y)),Math.atan2(q.y-p.y,q.x-p.x)]};
     const gaze=e=>{
       const [x,y]=uv(e);
       if((normal()||lab())&&this.context()!=='sleep'&&W.view){W.gazeAt(x,y);W.gazeT=1.7}
     };
     const event=(type,fn)=>canvas.addEventListener(type,e=>{
       if(!this.enabled()&&!pts.has(e.pointerId))return;
       if((type==='pointerup'||type==='pointercancel'||type==='lostpointercapture')&&!pts.has(e.pointerId))return;
       // Other players keep their own wheel and camera controls.
       if((Player.on||Cook.on)&&!pts.has(e.pointerId)&&type!=='pointerdown')return;
       if((Player.on||Cook.on)&&type==='pointerdown'){
         const [x,y]=uv(e);if(this.hit(x,y).type!=='bluu')return
       }
       e.stopImmediatePropagation();
       if(e.cancelable&&!(UI.tab==='home'&&e.pointerType==='touch'))e.preventDefault();
       fn(e)
     },{capture:true,passive:false});
     const stop=()=>{
       clearTimeout(this.delay);
       if(this.drag?.active){const a=this.drag.active;a.held=false;a.life=a.t+.42}
       this.drag=null
     };
     event('pointerdown',e=>{
       if(e.button!==0)return;
       Snd.unlock();if(!this.enabled())return;
       const now=performance.now();
       pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
       try{canvas.setPointerCapture(e.pointerId)}catch{}
       stop();
       if(pts.size>1||this.multi){this.multi=true;this.counter(0);return}
       let [x,y]=uv(e),hit=lab()&&this.closeUp&&BluuStudio.paused?{type:'none'}:this.hit(x,y);
       if(this.count&&now-this.mt<620&&this.lastTap&&Math.hypot(this.lastTap.x-e.clientX,this.lastTap.y-e.clientY)<30&&hit.type!=='cooking')hit=this.lastTap.hit;
       else if(hit.part!==this.lastTap?.hit?.part){this.mt=-1e4;this.counter(0)}
       this.drag={id:e.pointerId,hit,x:e.clientX,y:e.clientY,begin:now,updated:now,distance:0,bearing:null,turn:0,speed:0,path:[],active:null};
       const g=this.drag;
       if(hit.type==='bluu'){
         gaze(e);
         this.delay=setTimeout(()=>{
           if(this.drag===g&&g.distance<11&&this.enabled())g.active=this.react(hit,'hold',{held:true})
         },515)
       }
     });
     const zoom=k=>{
       if(lab())BluuStudio.zoom(k);
       else if(theater())BluuCooking.zoom(k);
       else{W.zmT=clamp(k,.55,1.55);Player.reframe()}
     };
     const orbit=(dx,dy)=>{
       const o=W.orbit;o.idle=0;
       if(theater()){BluuCooking.orbit(dx,dy);return}
       o.ty=lab()?o.ty-dx*.012:clamp(o.ty-dx*.0064,-1.25,1.25);
       o.tp=clamp(o.tp+dy*(lab()?.007:.004),-.21,lab()?.68:.55)
     };
     event('pointermove',e=>{
       const prev=pts.get(e.pointerId);
       if(!prev){if(e.pointerType==='mouse'&&!pts.size)gaze(e);return}
       const last=pts.size===2?span():null,dx=e.clientX-prev.x,dy=e.clientY-prev.y;
       prev.x=e.clientX;prev.y=e.clientY;
       if(last){
         const cur=span();zoom((W.zmT||1)*last[0]/cur[0]);
         const a=wrapAng(cur[1]-last[1]);
         if(theater())BluuCooking.orbit(a/.011,0);
         else W.orbit.ty=(lab()?W.orbit.ty-a:clamp(W.orbit.ty-a,-1.25,1.25));
         W.orbit.idle=0;return
       }
       const g=this.drag;
       if(this.multi||!g||e.pointerId!==g.id)return;
       const dist=Math.hypot(dx,dy),now=performance.now();
       g.speed=lerp(g.speed,dist/Math.max(6,now-g.updated),.53);
       g.distance+=dist;g.updated=now;
       if(g.distance<9)return;
       clearTimeout(this.delay);
       if(g.hit.type!=='bluu'){orbit(dx,dy);return}
       if(Player.on||Cook.on){if(Player.on&&dx){Brain.view=Player.view='manual';Brain.manualYaw=wrapAng((Brain.manualYaw??W.A.root.yaw)+dx*.009);Player.reframe()}return}
       gaze(e);
       const part=g.hit.part,x=prev.x-g.x,y=prev.y-g.y,absX=Math.abs(x),absY=Math.abs(y),len=Math.hypot(x,y);
       if(dist>1){
         const r=Math.atan2(dy,dx);
         if(g.bearing!==null)g.turn+=wrapAng(r-g.bearing);
         g.bearing=r;
         g.path.push([x,y]);if(g.path.length>96)g.path.shift()
       }
       const circle=g.distance>80&&Math.abs(g.turn)>4.48&&len<g.distance*.39;
       const kind=circle||g.kind==='circle'?'circle':part.startsWith('ear')?'pull':part.startsWith('cheek')?'knead':part==='belly'?'tickle':g.distance<38||!g.kind?absX>absY?'strokeX':'strokeY':g.kind;
       const soft=clamp(canvas.clientWidth*.13,42,96);
       const fx=clamp(x/soft,-1,1),fy=clamp(y/soft,-1,1);
       if(!g.active||g.kind!==kind){
         if(g.active)g.active.held=false;
         g.active=this.react(g.hit,kind,{x:fx,y:fy,held:true,silent:!!g.active,noPose:kind!=='tickle'});
         g.kind=kind
       }
       if(g.active){
         g.active.dx=fx;g.active.dy=fy;g.active.weight=clamp(g.speed*.78+.3);
         if(kind==='circle'&&g.path.length>5){
           const values=j=>g.path.map(q=>q[j]),mid=j=>(Math.max(...values(j))+Math.min(...values(j)))*.5;
           g.active.dx=clamp((x-mid(0))/35,-1,1);g.active.dy=clamp((y-mid(1))/35,-1,1)
         }
       }
     });
     // WebKit and Chromium may aim a synthetic click at the veil or a button
     // that was just created by pointerup. Consume only the touchend that
     // opened such a sheet. All other native clicks and scrolling stay intact.
     let consumedTap=null;
     canvas.addEventListener('touchend',e=>{
       const tap=consumedTap;consumedTap=null;
       if(!tap||!e.cancelable||Math.abs(e.timeStamp-tap.t)>100)return;
       if(Array.from(e.changedTouches).some(p=>Math.hypot(p.clientX-tap.x,p.clientY-tap.y)<16))e.preventDefault()
     },{passive:false,capture:true});
     const release=e=>{
       const g=this.drag;
       pts.delete(e.pointerId);
       if(this.multi){if(!pts.size)this.multi=false;return}
       if(!g||e.pointerId!==g.id)return;
       stop();if(e.type!=='pointerup'||!this.enabled())return;
       const x=e.clientX-g.x,y=e.clientY-g.y,len=Math.hypot(x,y),age=performance.now()-g.begin;
       if(g.hit.type==='bluu'&&len>55&&age<650&&len>g.distance*.76&&!['knead','pull','tickle','circle'].includes(g.kind)){
         const k=Math.abs(x)>Math.abs(y)?'swipeSide':y<0?'swipeUp':'swipeDown';
         this.react(g.hit,k,{x:Math.sign(x),y:Math.sign(y),silent:!!g.active});
         return
       }
       if(g.active||age>=610||g.distance>10||len>=11)return;
       if(g.hit.type==='bluu'){
         this.lastTap={x:e.clientX,y:e.clientY,hit:g.hit};
         this.react(g.hit);
         if(UI.tab==='sleep'&&this.count===1)Night.touch()
       }else{
         if(e.pointerType==='touch')consumedTap={x:e.clientX,y:e.clientY,t:e.timeStamp};
         if(theater())BluuCooking.clickHit(g.hit);
         else if(normal())Stage.tap(g.hit)
       }
     };
     for(const type of ['pointerup','pointercancel','lostpointercapture'])event(type,release);
     canvas.addEventListener('wheel',e=>{
       if(!this.enabled()||!(lab()||theater()))return;
       e.stopImmediatePropagation();e.preventDefault();
       zoom(W.zmT*Math.exp(clamp(e.deltaY,-150,150)*.00188))
     },{capture:true,passive:false});
     addEventListener('blur',()=>{stop();this.multi=false;pts.clear()});
     document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();pts.clear();this.multi=false}})
   },
   // Use one actor and one live WebGL stage for all tabs in the lab.
   customGesture:true,
   label(){return Life.noGL?'布嚕動作圖卡':'點部位互動，拖曳背景旋轉'},
   mount(){
     this.clear();this.group=0;this.part='head';this.kind='tap';this.reply='摸摸布嚕';
     this.original={...DB.pref('wear',{})};this.localWear=null;this.trial=false;
     this.haptics=DB.pref('petBuzz',false);
     BluuStudio.rate=1;
     BluuStudio.set({name:'摸摸布嚕',posture:'sit2',wear:this.original},{back:'#d8ebff',reduced:Life.reduced()});
     W.A.lookK=.35;W.A.soft=DB.pref('soft',1);
     W.orbit.ty=W.orbit.y=-.075;
     this.display();window.BluuTouchBook?.mounted()
   },
   rebind(){this.display();window.BluuTouchBook?.display()},
   leave(){this.clear();window.BluuTouchBook?.left();this.closeUp=false;BluuStudio.rate=1;document.body.classList.remove('petCloseUp');this.trial=false;this.reply='摸摸布嚕';this.part='head';this.group=0},
   overlay(){if(Life.noGL)return this.cards.overlay();return h`<div class="petTop">
      ${window.BluuTouchBook?.backControl()||h`<button class="petReturn" data-a="go:house" aria-label="回到小屋">${ic('left')}小屋</button>`}
      ${this.closeUp?h`<div class="petSig" id="petZoomLabel"><span>${get(this.part).name}特寫</span><button class="petSwap" hidden data-a="petSwapSide" aria-label="切換左右">${ic('swap')}</button></div>`:h`<button class="petSig petReactionBook" data-a="openTouchBook">${ic('book')}觸摸圖鑑</button>`}
      <div class="petTools"><button class="petCircle" data-a="petCloset" aria-label="試衣間">${ic('shirt')}</button>
      <button class="petCircle" data-a="petHelp" aria-label="手勢說明">${ic('info')}</button></div>
    </div><div class="petCamera">
      <button class="petCircle" data-a="petAngle:-90" aria-label="往左轉">${ic('left')}</button>
      <button data-a="petAngle:home" aria-label="回到正面視角">${ic('eye')}正面</button>
      <button class="petCircle" data-a="petAngle:90" aria-label="往右轉">${ic('right')}</button>
      ${this.focusControls()}
    </div>${this.closeUp?this.detailBar():''}<span class="petGuide">輕觸布嚕 · 滑動空白處轉向</span>`},
   chips(){
     const [,start,end]=groups[this.group];
     return h`<div class="petPills" data-parts="${end-start}" role="group" aria-label="選擇部位">${zones.slice(start,end).map(p=>h`<button data-a="petPiece:${p.id}" aria-pressed="${String(p.id===this.part)}">${p.name}</button>`)}</div>`
   },
   page(){
     if(Life.noGL)return this.cards.page();
     return h`<section class="petPanel">
      <div class="petStatus">
       <button class="petCircle mark" data-a="petRecent" aria-label="最近反應與收藏" title="最近反應與收藏">${ic('paw')}</button>
       <div class="petCaption"><small>目前互動 <b id="petPart">${get(this.part).name}</b><i id="petOperation"></i></small>
        <h1 aria-live="polite" id="petReply">${this.reply}</h1></div>
       <div><i id="petCount" hidden></i><button class="petAgain" data-a="petRepeat">${ic('swap')}再摸一次</button></div>
      </div>
      <div class="takeBar" id="takeBar" hidden></div>
      <p id="petInstruction" hidden></p>
      <div id="petVariants" ${this.closeUp?'':new Raw('hidden')}>${this.closeUp?this.detailList():''}</div>
      <div class="petTabs" aria-label="身體分區">${groups.map(([n],j)=>h`<button data-a="petGroup:${j}" aria-pressed="${String(j===this.group)}">${n}</button>`)}</div>
      <div id="petChips">${this.chips()}</div>
      <div class="petPoseOptions" aria-label="預覽姿勢">
       ${[['sit2','坐好'],['stand2','站好'],['sit','蹲坐'],['lie','趴下']].map(([id,n])=>h`<button data-a="petPosture:${id}" aria-pressed="${String((W.A?.posture||'sit2')===id)}">${n}</button>`)}
      </div>
      <div class="petExtras">
       <button data-a="petRandom">${ic('dice')}隨機反應</button>
       <button id="petStyle" data-a="petStyle">${ic('shirt')}${this.trial?'還原穿搭':'試穿探險裝'}</button>
       <button class="petStop" data-a="petStop">${ic('stop')}停止</button>
      </div>
      <button class="petTips" data-a="petRecent">${ic('heart')}<span>查看最近反應與最愛</span>${ic('right')}</button>
     </section>`
   },
   display(){
     if(!lab()||!$('#petChips'))return;
     if(Life.noGL){UI.render();return}
     this.feedback();
     $('#petReply').textContent=this.reply;
     $('#petPart').textContent=get(this.part).name;
     $('#petOperation').textContent=this.event?' · '+(this.count>1?'連點':gestures[this.kind]):'';
     const buttons=$$('.petTabs button');
     buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(this.group===i)));
     const first=zones[groups[this.group][1]].id;
     if($('#petChips button')?.dataset.a!=='petPiece:'+first)$('#petChips').innerHTML=val(this.chips());
     $$('#petChips button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.a==='petPiece:'+this.part)));
     $('#petStyle').innerHTML=val(h`${ic('shirt')}${this.trial?'還原穿搭':'試穿探險裝'}`)
   },
   style(mode){
     if(!Stage.ok||!lab())return;
     this.trial=mode;
     const outfit=mode?{coat:'hike',back:'backpack',hat:'straw'}:{...(this.localWear||this.original)};
     this.redress(outfit)
   },
   redress(outfit){
     W.outfit=outfit;BluuStudio.current.wear=outfit;
     const hasHat=!!outfit.hat;
     const actor=W.A,stand=actor.posture==='stand2',low=actor.posture==='lie';
     Object.assign(BluuStudio.basePose,{h:(stand?2.36:2.05)+(hasHat?.31:0),lock:[0,(stand?.855:low?.57:.718)+(hasHat?.095:0),.014]});
     // The changed cuff width must reach the IK solve before the first redraw.
     // Keep both the gesture clock and the simulation time fixed while fitting.
     W.props={}; W.req={};
     W.stepProps(0);
     const dt=actor.dt;
     actor.dt=0;
     actor.update(0);
     W.stepProps(0);
     for(const current of Object.values(W.props)){current.k=1;current.v=0}
     actor.dt=dt;
     if(this.closeUp){this.frameDetail(.1)}
     else W.shot(BluuStudio.basePose);
     if(!BluuStudio.paused)W.zmT=1;
     this.display()
   },
   choose(id,variant,preferred,take){
     if(!lab()||!parts[id])return;
     if(Life.noGL)return this.cards.byPart(id);
     if(!Stage.ok)return;
     if(get(id).i>=19&&!(id==='coat'?W.outfit.coat:id==='hat'?W.outfit.hat:W.outfit.back==='backpack'))this.style(true);
     if(this.closeUp)BluuStudio.paused=false;
     const shared=id==='foot'||id==='eye';
     const side=shared?(preferred||(this.part===id?this.detailSide:1)||1):/R$/.test(id)?-1:1;
     const angle=({bag:166,tail:139,back:150,rump:175,chin:0,earL:28,earR:-28,cheekL:18,cheekR:-18,foot:side*31,eye:side*7,hat:-11})[id]??0;
     BluuStudio.angle(angle,id==='chin'?-.12:id==='tail'?.11:0,Life.reduced());
     W.zmT=1;
     Snd.unlock();
     return this.react({part:id,side},take?.kind||'tap',{preview:true,variant,take,held:!!take&&take.kind!=='tap',x:take ? .01 : 0,y:take ? .01 : 0})
   }
 };
 Object.assign(ACTS,{
   petGroup:id=>{
     if(Life.noGL)return T.cards.byPart(zones[groups[+id][1]].id);
     T.group=clamp(+id,0,groups.length-1);
     T.display()
   },
   petPosture:p=>{
     if(!Stage.ok||!lab()||!['sit2','sit','stand2','lie'].includes(p))return;
     T.clear();if(T.closeUp){BluuStudio.paused=false;T.feedback()}
     const a=W.A;
     BluuStudio.basePose.h=(p==='stand2'?2.36:2.05)+(W.outfit.hat?.24:0);
     BluuStudio.basePose.lock=[0,(p==='stand2'?.855:p==='lie'?.57:.718)+(W.outfit.hat?.09:0),.02];
     W.shot(BluuStudio.basePose);W.zmT=1;
     Brain.start(3,'換個姿勢',a.to(p,1.38),{tag:'pet',target:p,restore:p,force:1});
     a.lookK=.35;
     $$('.petPoseOptions button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.a==='petPosture:'+p)))
   },
   petStyle:()=>{
     if(window.BluuTouchBook)BluuTouchBook.autoTrial=false;
     T.style(!T.trial)
   },
   petPiece:id=>T.choose(id),
   petRecent:()=>T.cards.recent(),
   petRepeat:()=>window.BluuTouchBook?.current?BluuTouchBook.play(BluuTouchBook.at):T.choose(T.part),
   petRandom:()=>T.choose(pick(zones.filter(p=>p.id!==T.part)).id),
   petStop:()=>{
     if(Life.noGL)return;
     if(T.closeUp)T.track(false);
     T.clear(); BluuStudio.rate=1;
     if(Brain.cur?.o.tag==='pet')Brain.cancelAction();
     if(lab()&&Stage.ok){W.A.look=null;ACTS.petPosture('sit2')}
     T.reply='休息一下';T.display()
   },
   petAngle:(v)=>{
     if(!lab()||!Stage.ok)return;
     if(v==='home'){W.zmT=1;BluuStudio.angle(0,0,Life.reduced())}
     else BluuStudio.angle(W.orbit.ty/DEG+Number(v),0,Life.reduced())
   },
   petHelp:()=>Sheet.open({title:'摸摸布嚕',body:()=>h`<div class="petManual">
    ${btn('openTouchBook','打開觸摸圖鑑','s sm','book')}
    <h3>和布嚕玩一會兒</h3><p>點耳朵、鼻子或小爪試試</p>
    <h3>手指怎麼動？</h3><p>長按摸頭、畫圈或上下滑動</p>
    <h3>看近一點</h3><p>特寫可選倍速，暫停後能旋轉拍照</p>
    <h3>換個角度</h3><p>拖曳旋轉，雙指縮放。離開後還原穿搭</p>
    ${typeof navigator.vibrate==='function'?sw('petBuzz',T.haptics,'觸覺回饋','裝置支援時提供短暫震動'):''}
   </div>`}),
   petBuzz:()=>{T.haptics=!T.haptics;DB.setPref('petBuzz',T.haptics);Sheet.refresh()}
 });
 PAGES['house-touch']=()=>T.page();
 BluuShowcase.pages.set('house-touch',T);
 T.bind();
 return T
})();
IC.petHand='<path d="M7 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-12.3 4.6L3.3 14a1.7 1.7 0 0 1 2.3-2.4L7 13Z"/><path d="M2 5h2m-1-1v2m16-4v2m-1-1h2"/>';

/* @actor-touch */
// Bind pose layers and ray tests alongside the actor in the installed app.
// The card reader, gesture handlers and their state stay in the shell.
(()=>{
 const T=window.BluuTouch;
 const fx={heart:'♡',spark:'✦',bubble:'○',note:'♫',query:'?',shock:'!',z:'Zz',flower:'✿',drop:'﹆',cloud:'☁',paw:'🐾'};
 const projected=p=>{
   const v=W.view,c=M.pt(v.V,p),d=-c[2];
   return d<.01?null:[.5+(c[0]*v.P[0]/d-v.P[8])*.5,.5-(c[1]*v.P[5]/d-v.P[9])*.5,d]
 };
 // Approximate the surface by oriented ellipsoids. Small positive priorities
 // only break ties in overlapping arcs. No back-of-head nose hits at 180°.
 function volumes(r=W.A.rig){
   const list=[],at=n=>r.p[BI[n]],p=(n,d)=>V.add(at(n),Q.rot(r.q[BI[n]],d)),l=(k,x,rad,priority=0,q=r.qh,sd=0)=>list.push({k,x,rad:Array.isArray(rad)?rad:[rad,rad,rad],priority,q,sd});
   if(!r.hc)return list;
   const h=x=>r.hl(x);
   l('head',h([0,-.01,0]),[.471,.452,.434]);
   l('head',h([0,.287,.221]),[.241,.134,.111]);
   l('forehead',h([0,.082,.389]),[.296,.135,.07],.014);
   l('nose',at('Nose'),[.078,.059,.06],.046);
   l('mouth',h([0,-.313,.413]),[.132,.062,.072],.046);
   l('chin',h([0,-.387,.236]),[.166,.082,.127],.018);
   for(const [s,d] of [['L',1],['R',-1]]){
     l('cheek'+s,h([.254*d,-.243,.312]),[.129,.094,.08],.013,r.qh,d);
     l('eye',h([.205*d,-.118,.383]),[.123,.095,.052],.018,r.qh,d);
     const locks=window.BluuFleece?.anchors(r,d);
     if(locks)for(const [c,rad] of locks)l('ear'+s,c,rad,.012,r.qh,d);
     else{
       for(let j=2;j<=5;j++)l('ear'+s,at('Ear.'+s+'.0'+j),j<4?.112:.143,.012,r.qh,d);
       l('ear'+s,s==='L'?r.earTip0:r.earTip1,.104,.002,r.qh,d)
     }
     l('paw'+s,at('Paw.Front.'+s),.127,.018,r.qh,d);
     l('foot',at('Paw.Hind.'+s),.131,.008,r.qh,d)
   }
   const trunk=(k,n,d,rad,b=0)=>l(k,p(n,d),rad,b,r.q[BI[n]]);
   trunk('neck','Neck',[0,-.022,.086],[.182,.092,.158]);
   trunk('chest','Chest',[0,.017,.135],[.18,.111,.094],.006);
   trunk('belly','Spine',[0,-.048,.155],[.224,.165,.144],.008);
   trunk('back','Spine',[0,.042,-.112],[.273,.236,.137]);
   trunk('rump','Pelvis',[0,-.104,-.063],[.242,.132,.167]);
   trunk('back','Spine',[0,0,0],[.283,.229,.213]);
   for(let j=2;j<=4;j++)l('tail',at('Tail.0'+j),.106,.025);
   if(r.tailTip)l('tail',r.tailTip,.099,.014);
   if(W.jacket||W.outfit.coat||W.chef){
     trunk('coat','Spine',[0,.017,0],[.327,.226,.27],.024);
     trunk('coat','Chest',[0,.02,.189],[.214,.125,.102],.016)
   }
   if(W.outfit.hat||W.chef||W.props.sleepcap||W.props.chefhat){
     const tall=W.chef||['chefhat','santa','sleepcap','moonHat'].includes(W.outfit.hat);
     l('hat',h([0,tall?.492:.427,-.032]),[.317,tall?.206:.12,.305],.008)
   }
   if(W.outfit.back==='backpack'||W.props.backpack)trunk('bag','Spine',[0,-.037,-.293],[.203,.181,.122],.044);
   return list
 }
 function raycast(ray,objects=volumes()){
   let best=Infinity,out=null;
   for(const {k,x,rad,priority,q,sd} of objects){
     if(!x)continue;
     const inv=Q.inv(q),o=Q.rot(inv,V.sub(ray.o,x)),d=Q.rot(inv,ray.d);
     let a=0,b=0,c=-1;
     for(let i=0;i<3;i++){const u=d[i]/rad[i],v=o[i]/rad[i];a+=u*u;b+=v*u;c+=v*v}
     const disc=b*b-a*c;if(disc<0)continue;
     const z=(-b-Math.sqrt(disc))/a;
     if(z<.01||z-priority>=best)continue;
     best=z-priority;out={part:k,type:'bluu',side:sd,t:z,point:V.mad(ray.o,ray.d,z)}
   }
   return out
 }
 function kindsWork(k){return !['free','chef','coach','sleep'].includes(k)}
 Object.assign(T,{volumes,raycast,projected,
   poseChange(a){
     const b=W.A,pose=b.posture,from=Brain.cur,already=from?.o.tag==='pet';
     if(Brain.place||b.sleep>.1||b.talk||(!already&&from?.p>=3))return;
     let target='';
     if(a.count===11)target='flop';
     else if(a.count>1)return;
     else if(a.kind==='swipeUp')target='stand2';
     else if(a.kind==='swipeDown'||a.kind==='hold'&&['head','forehead'].includes(a.part))target='lie';
     else if(a.kind==='tickle'||a.part==='belly'&&a.v===0&&a.kind==='tap')target='back';
     else if(a.part==='back'&&a.kind==='tap')target=a.v===1?'lie':'stand';
     if(!target)return;
     const restore=already?from.o.restore:pose;
     if(already&&from.o.target===target)return;
     Brain.start(2,a.name,function*(){
       yield* b.to(target,1.38);
       if(target==='back')yield* b.run('mini_roll',{dur:1.5});
       else if(a.part==='back'&&target==='stand')yield* b.run('stretch',{dur:2.1});
       else{yield* b.wait(1.04);while(a.held&&a===T.event)yield}
       if(target!==restore)yield* b.to(restore,1.15)
     }(),{tag:'pet',restore,target})
   },
   // Expressions, ears and soft tissue can play on top of procedural IK. No
   // timer or database changes are made in this callback.
   pose(actor,p,dt){
     if(this!==window.BluuTouch||!this.event||this.event.actor!==actor)return;
     if(T.inLab())actor.lookK=.35;
     const quiet=this.quietMotion();
     const e=this.event;
     this.spiral=0;
     if(this.previous&&this.previous.actor===actor){
       this.previous.t+=dt;this.previous.fade=Math.max(0,this.previous.fade-dt*5.5);
       if(this.previous.fade>0)this.layer(this.previous,p,this.previous.fade,quiet);else this.previous=null
     }
     e.t+=dt;
     if(e.take&&e.kind!=='tap')BluuTakes.finger(e,e.t*60);
     if(e.held)e.life=Math.max(e.life,e.t+.46);
     const w=e.w=env(e.t,0,.155,Math.max(.16,e.life-.41),e.life);
     if(w>0)this.layer(e,p,w,quiet);
     if(e.t>=e.life&&!e.held){this.event=null;this.spiral=0}
   },
   layer(e,p,w,quiet){
     const {ctx,actor,part,kind,v,sd:s,t,count:n}=e,dress=actor.rig.wearingCoat;
     const iso=ctx==='free',cooking=ctx==='chef',speech=!!actor.talk||ctx==='talk';
     const idle=iso&&!actor.loco.on&&!actor.hopping&&!actor.trans;
     const canPaw=idle&&['sit2','stand2','sit','stand'].includes(actor.posture);
     const scale=quiet?.22:1,amp=scale*w*(iso?1:cooking?.57:.41);
     const sway=f=>Math.sin(t*TAU*f),yelp=sway(4.7)*Math.exp(-t*1.8),party=sway(2.3);
     const C=s<0?'ckr':'ckl',E=s<0?'er':'el',X=s<0?'erf':'elf',H=s<0?'fr':'fl';
     const A=(key,k)=>p[key]+=amp*k;
     const face=(f,k=1)=>{
       if(!speech&&!['eat','drink'].includes(ctx))F(p,f,k*w);
       else{const eyes={};for(const i in f)if(FACE2[i.replace(/[LR]$/,'')])eyes[i]=f[i];F(p,eyes,k*w)}
     };
     if(ctx==='sleep'||actor.sleep>.5){
       p[E]+=w*(3.2+9*yelp)*scale;p.ts+=s*w*5*party*scale;
       p.breath+=.025*w;p.hr+=s*1.85*w*scale;
       if(!quiet&&t<.98)p.dreamPeek=.46*env(t,0,.3,.51,.92);
       return
     }
     if(ctx==='coach'){
       // One small greeting at a natural phase boundary. Limbs stay on the lesson.
       const phase=actor.ct||0,k=.5+.5*Math.cos(phase*TAU);
       face({blink:env(t,.1,.19,.26,.45),smile:.6},k);A(E,6*k);return
     }
     if(kindsWork(ctx)&&n===1){
       if(ctx==='music'){A('hr',sway(1.8)*15);A('hp',party*6);A('wag',16);face({happy:.56,smile:.76})}
       if(ctx==='bath'){A('hy',yelp*22);A('el',yelp*27);A('er',-yelp*27);face({tight:.75,smile:.7})}
       if(ctx==='zen'){A('hp',-8*sway(.6));face({half:.45,smile:.55})}
       if(ctx==='read'||ctx==='eat'||ctx==='drink'||ctx==='rest'){A('hh',.035);A('hp',-11);A('hr',8*s);face({blink:env(t,.02,.16,.22,.40),browRound:.5,smile:.4})}
       if(ctx==='wake'){A('hp',-9);A('hh',.038);face({yawn:.74,drowsy:.85})}
       if(['think','walk','run','photo','toy','trip','tool','talk','dress'].includes(ctx)){
         A('hy',13*s);A('hr',s*11);A(E,16);A('hp',-9);A('wag',14);
         face({browRound:.63,blink:env(t,.04,.13,.19,.36),smile:.6})
       }
       if(ctx!=='talk'&&ctx!=='dress')return
     }
     if(n>=2){
       if(n===2){
         const jump=env(t,.13,.33,.42,.65);
         A('el',26);A('er',32);A('hr',s*8);A('wag',22);
         face({wide:.96,browRound:.75,O:.85});
         if(idle&&!dress){A('sq',-.088*env(t,0,.09,.12,.22)+jump*.04);A('lift',.136*jump)}
       }else if(n===3){A('hr',s*(15+4*party));A(E,26);A('hy',-s*8);face({browUpL:.94,browSadR:.44,O:.54,half:.38})}
       else if(n<6){A('ckl',.9);A('ckr',.9);A('hr',s*5);A('blush',.8);face({pout:1,focus:.58})}
       else if(n<9){A('hr',9*sway(3.2));A('hsq',.035*sway(3.8));A('er',23*sway(3.1));A('el',-26*sway(3.1));if(idle)A('sq',(dress?.021:.063)*sway(3.8));face({happy:.93,laugh:.87})}
       else if(n<=10){A('hy',6*sway(1.6));A('hr',9*Math.cos(t*10));A('el',15);A('er',17);face({wavy:.86,wide:.96,browUp:.8});if(!quiet&&w>.18)this.spiral=w}
       else{A('el',-4);A('er',-4);A('wag',12);face({drowsy:.84,smile:.56})}
       return
     }
     if(kind!=='tap'){
       const y=clamp(e.dy,-1,1),x=clamp(e.dx,-1,1),f=1+e.weight*.37;
       A('wag',16*f);A('cku',.63);A('blush',.47);
       face({smile:.83,happy:.75});
       if(kind==='hold'){A('hp',3);A('hr',s*(4+sway(.53)*5));A('el',3+party);A('er',4-party);A('hsq',-.025)}
       if(kind==='circle'){A('hr',12*x+2*party);A('hy',11*x+5*sway(.65));A('hp',6*y);A('earL'===part?'el':'er',10)}
       if(kind==='strokeX'||kind==='swipeSide'){A('hy',17*x);A('hr',-7*x);A('gx',5*x);A('el',7*x);A('er',-7*x)}
       if(kind==='strokeY'||kind==='swipeUp'||kind==='swipeDown'){A('hp',13*y);A('hsq',-.045*y);if(idle)A('sq',(dress?-.016:-.035)*y)}
       if(kind==='knead'){A(C,clamp(.54+x*s*.75,-.33,1.18));A('cku',-.86*y);A('blush',.4);A('hr',3*x);A('hy',x*8)}
       if(kind==='pull'){A(E,clamp(-20*y+19*x*s+10,-7,35));A(X,13*x*s+5*party);A('hr',s*6*y);p[s<0?'earPullR':'earPullL']=amp*clamp(Math.hypot(x,y))*.095}
       if(kind==='tickle'){A('hr',sway(2)*8);A('el',12*yelp);A('er',-12*yelp);face({laugh:1})}
       return
     }
     const beat=env(t,.03,.28,.96,1.38);
     switch(part){
       case 'head':
         A('wag',18+v*3);A('hr',v===0?11*sway(.75):s*3);A('hh',v===3?-.015:.009);A('hp',v===2?-13:v===3?8:-4);
         A('cku',.75);A('blush',.39);A('el',5+party*4);A('er',6-party*3);
         face({happy:v===2?.32:.86,smile:.94,blink:v===0?.87:0});break;
       case 'earL':case 'earR':
         A(E,[26+8*yelp,14+24*yelp,14+6*party,7][v]);A(X,[3,9*yelp,26*beat,-6][v]);
         A('hr',s*(v===3?16:5));A('hy',v===3?s*16:s*3);A('wag',13);
         face({[s<0?'blinkR':'blinkL']:v===1?.68:0,browRound:v===0?.71:.28,smile:.74});break;
       case 'forehead':
         A('hr',v===0?10*s:3);A('hp',v===2?-10*beat:2);A('el',8);
         face({browUpL:v===0?.94:0,browRoundR:v===0?.57:0,blink:v===1?env(t,.07,.13,.19,.29)+env(t,.41,.46,.52,.62):0,O:v===0?.48:0,smile:.47});break;
       case 'eye':
         A('hy',v===1?-s*18:0);A('gx',v===1?-5*s:0);A('hp',3);
         face({blink:v===0?env(t,.02,.09,.13,.23)+env(t,.27,.33,.46,.54):0,happy:v===2?1:.45,smile:.75});break;
       case 'nose':{
         const sneeze=env(t,.46,.55,.61,.86);
         A('nx',sway(6)*.68);A('ny',v===1?sway(4):v===0?.68:.5);
         A('hp',v===2?-11*beat+23*sneeze:v===0?-7*beat:3);A('el',v===2?24*sneeze:5);
         A('er',v===2?22*sneeze:4);if(v===3&&!speech)p.crossEye=.8*amp;
         face({focus:v===3?.83:.6,tight:v===2?sneeze:0,O:v===2?.6:.3,smile:v===2?0:.56});break
       }
       case 'mouth':
         A('hr',s*(v===0?7:3));A('wag',12);A('cku',.43);
         face([{smile:.8,blep:.9,happy:.44},{lick:beat,smile:.5,blink:.41},{pout:.83,half:.42,browRound:.4},{O:.94,wide:.76,browUp:.83}][v]);break;
       case 'cheekL':case 'cheekR':{
         const wink=part==='cheekL'?v===1:v===2;
         A(C,wink?.55:1.08);A('cku',.3+party*.19);A('blush',wink?.98:.7);A('hr',s*(wink?9:5));A('hy',s*(v===0?7*party:5));
         face({[s<0?'blinkR':'blinkL']:wink?1:.47,[v===2&&!wink?'pout':'smile']:.82});break
       }
       case 'chin':A('hp',-11-v*2);A('hh',v===2?.024:.008);A('wag',24);face({happy:v===1?.96:.56,smile:.89});break;
       case 'neck':A('hh',v===0?-.012:.013);A('hp',v===0?5:-4);A('er',14+16*yelp);A('el',12-14*yelp);face({happy:.86,laugh:v===1?.9:.49});break;
       case 'chest':A('breath',v===2?.07*beat:.026);A('hh',.016);A('hp',-7);A('cku',.68);if(v===1&&canPaw&&actor.posture.endsWith('2'))arms(p,62,18,1.12,amp);face({smile:.89,happy:.74});break;
       case 'belly':
         A('belly',dress?.009:.03);A('wag',24);A('hr',sway(2)*6);A('cku',.7);
         if(canPaw&&v===2&&actor.posture.endsWith('2')){arm(p,'fl',52+12*party,30,1.13,amp);arm(p,'fr',52-12*party,30,1.13,amp)}
         face({laugh:.88,happy:.96});break;
       case 'back':A('hp',v===1?5:-6);A('er',4+party*4);A('el',4+party*5);A('wag',14);face({half:.63,smile:.76});break;
       case 'pawL':case 'pawR':{
         const high=part==='pawL'?v===1:v===2,wave=part==='pawL'?v===2:v===1;
         if(cooking&&this.chefFree()){
           const dir=BluuCooking.dir;
           reach(p,H,s*(.429+.047*sway(1.9)),.726+.054*party,.164,w*scale*dir.a,12,s*19*sway(1.9))
         }else if(cooking){A('hp',7*beat);A(E,11)}
         if(canPaw){
           // Past 90° the old shoulder abduction pulled the wrist back
           // towards the chin. Reach in root space so a high-five opens
           // outwards, while a handshake holds lower with a soft elbow.
           const sit=actor.posture==='sit2',upright=sit||actor.posture==='stand2',low=actor.posture==='sit';
           const lift=high?1:wave?.72:v===3?.88:.25;
           const rise=smooth(.05,.39,t),easeIn=amp*(.66+.34*rise);
           const wiggle=wave?.068*sway(1.86):v===0?.014*sway(1.52):0;
           const dx=high?.38:wave?.455+wiggle:v===3?.431:.312;
           if(upright){
             const y=sit?.431:.671,z=sit?-.074:.054;
             const yUp=high?.222:wave?.178+.031*party:v===3?(s>0?.125:.258):.014+.038*sway(1.53);
             const zUp=high?.328:wave?.263:v===3?.234:.372;
             reach(p,H,s*dx,y+yUp,z+zUp,easeIn,high?-9:-4);
             A('px',-.012*s*lift);A('hr',-s*8*lift)
           }else{
             const dy=high?.49:wave?.423+.034*party:v===3?.394:.298;
             reach(p,H,s*(dx+(low?.041:.076)),dy-(low?0:.045),low?.33:.392,easeIn,high?-8:0);
             A('px',-.026*s);A('hr',-s*7*lift)
           }
         }
         A('hr',s*6);A('wag',25);A('hp',-3);face({happy:high?.85:.42,smile:.82});break
       }
       case 'foot':{
         // Transfer weight before the lift. Keep the planted foot in its
         // original spot, bend the raised ankle and let the toes lead back.
         const frontSeat=actor.posture==='sit2',seat=actor.posture==='sit',up=actor.posture==='stand2';
         const rest=actor.posture==='lie'||actor.posture==='rest';
         const active=canPaw||idle&&rest;
         const c=s>0?'hl':'hr', tilt=env(t,.014,.24,1.16,1.54);
         const lift=env(t,.125,.385,1.034,1.425);
         const swing=env(t,.23,.437,.506,.735)+env(t,.698,.897,.982,1.20);
         const ease=env(t,.122,.352,.62,1.12);
         const tap=v===1?swing:v===0?ease:lift;
         if(active){
           const kick=v===1,settle=v===2,retract=v===0;
           const angle=frontSeat?
             (kick?13*lift-23*swing:retract?19*ease:-7*lift):
             (kick?-9*lift-14*swing:retract?10*ease:-5*lift);
           const h=frontSeat?.061:seat?.046:rest?.022:up?.085:.073;
           const upStep=kick?.65*lift+.48*swing:retract?ease:lift*.49;
           const extension=kick?(.088*swing-.012*lift):retract?-.049*ease:.016*lift;
           const sideStep=settle?.056*lift:seat?.018*lift:.009*lift;
           A(c+'_p',angle);
           A(c+'_t',s*(settle?12*lift:kick?6*lift-8*swing:8*ease));
           A(c+'_x',s*sideStep*(rest?.54:1));
           A(c+'_y',h*upStep);
           A(c+'_z',extension*(frontSeat||up?1:rest?.29:.53));
           A('px',-s*tilt*(up?.102:rest?.009:seat?.015:.027));
           if(frontSeat||up){
             A('side',s*tilt*(up?8:3));A('wag',12*tap);
             if(frontSeat){
               // Hold the near forepaw clear of the moving knee.
               reach(p,H,s*.427,.417,.112,amp*tilt,-3)
             }
           }
         }
         A('hp',9*tilt);A('hy',s*11*tilt);A('hr',s*(v===2?5:-4)*tilt);
         A(s>0?'el':'er',7*tap);face({wide:v===0?.73:.39,O:v===0?.49:0,happy:v===1?.58:0,smile:v===2?.81:.53});break
       }

       case 'tail':A('ts',v===3?20*party:15*yelp);A('tu',v===3?15*Math.cos(14*t):17);A('wag',v===1?33:16);A('hy',v===2?28*s:-8*s);A('hr',s*7);face({wide:.55,smile:.87});break;
       case 'rump':A('hy',s*18);A('hr',-s*5);A('wag',29);if(idle){A('px',.017*party);A('pz',.016*beat)}face({wide:.64,O:.43});break;
       case 'coat':A('hp',v===2?-5:9);A('twist',idle||cooking&&this.chefFree()?sway(.71)*8:0);A('er',7);A('el',7);face({spark:.77,smile:.69});break;
       case 'hat':A('hp',v===1?-11:6*party);A('el',7);A('er',8);A('hr',-s*5);face({browRound:.6,smile:.91});break;
       case 'bag':A('hy',s*(18+4*v));A('twist',idle?6*s:0);A('wag',18);A('hr',6*s);face({spark:.83,smile:.85});break
     }
   },
   particles(a){
     if(!this.layerEl?.isConnected){
       this.layerEl=document.createElement('div');this.layerEl.className='touchFx';this.layerEl.setAttribute('aria-hidden','true');$('#stage').append(this.layerEl)
     }
     const {part,ctx,count,kind,sd}=a;
     const types=ctx==='sleep'?['z']:ctx==='music'?['note']:ctx==='bath'?['bubble']:count>1?[count===3?'query':count<5?'shock':'spark','bubble']:kind==='hold'?['heart','cloud']:
       /^paw|foot/.test(part)?['paw','spark']:part==='nose'?['bubble','query']:part==='mouth'?['spark','note']:part==='belly'?['heart','flower']:/^ear/.test(part)?['spark','note']:part==='forehead'?['query','bubble']:part==='cheekL'||part==='cheekR'?['flower','heart']:part==='coat'||part==='hat'||part==='bag'?['spark','spark']:['heart','spark','heart'];
     for(let i=0;i<(W.lowP?1:types.length);i++){
       const type=types[i],el=document.createElement('span');
       el.className='pt-'+type;el.textContent=fx[type];this.layerEl.append(el);
       this.flakes.push({el,actor:a.actor,part,sd,i,t:-.11*i,duration:ctx==='sleep'?2:1.35,angle:(Math.random()-.5)*.38})
     }
     while(this.flakes.length>10)this.flakes.shift().el.remove()
   },
   draw(L,dt){
     if(this.spiral>.13&&this.event?.actor===W.A&&!this.quietMotion()){
       if(!this.loops||this.gl!==gl){
         this.gl=gl;this.loops=mk(g=>{
           for(const s of [-1,1]){
             const pts=[];for(let i=0;i<74;i++){
               const k=i/73,phi=k*TAU*2.26,r=.005+.056*k;
               const p=faceSurf(s*(.205+r*Math.sin(phi)),-.134+r*Math.cos(phi));
               pts.push(V.mad(p.p,p.n,.027))
             }
             g.tube(pts,.0067,'#fff7de',{seg:7})
           }
         })
       }
       const r=W.A.rig,scale=[0,1,2].map(i=>V.dist(r.hc,r.hl([+(i===0),+(i===1),+(i===2)])));
       L.push({m:this.loops,w:M.trs(r.hc,r.qh,scale),cast:0,alpha:this.spiral})
     }
     if(!this.flakes.length||!W.view)return;
     const r=W.A.rig,c=G.w/G.h,hh=projected(r.hc);
     if(!hh)return;
     const hhRad=clamp(W.view.P[5]/hh[2]*.26,.045,.43);
     const anchor=(part,s)=>{
       if(part==='earL'||part==='earR')return window.BluuFleece?.anchors(r,s)?.[0][0]||r['earTip'+(s>0?0:1)];
       if(part==='pawL'||part==='pawR'||part==='foot')return r.p[BI['Paw.'+(part==='foot'?'Hind.':'Front.')+(s>0?'L':'R')]];
       if(part==='tail')return r.tailTip;
       if(part==='belly'||part==='coat')return r.p[BI.Belly];
       return r.hc
     };
     this.flakes=this.flakes.filter(f=>{
       const k=(f.t+=dt)/f.duration;
       if(k<0)return true;
       if(k>=1||f.actor!==W.A){f.el.remove();return false}
       const p=projected(anchor(f.part,f.sd)||r.hc)||hh;
       const dir=(f.i===1&&f.part==='head'?-1:1)*(Math.abs(p[0]-hh[0])>.016?Math.sign(p[0]-hh[0]):f.sd);
       const wide=Math.max(.1,Math.abs(p[0]-hh[0])*c/hhRad);
       let x=hh[0]+dir*(Math.max(1.04,wide+.28)+.24*f.i+.18*Math.sin(k*3.6))*hhRad/c;
       let y=p[1]-(.26+k*.84+f.i*.18)*hhRad;
       if((x<.056||x>.944)&&y>hh[1]-hhRad)y=hh[1]-hhRad*(1.04+k*.24);
       x=clamp(x,.055,.945);y=clamp(y,.056,.932);
       if(W.lowP&&k<.1)f.el.style.opacity='.7';
       f.el.style.cssText=`left:${x*100}%;top:${y*100}%;opacity:${env(k,0,.12,.54,1)};transform:translate(-50%,-50%) rotate(${f.angle+dir*.12*k}rad) scale(${(.65+.46*ease.back(clamp(k/.29)))*(1-.41*k)})`;
       return true
     })
   },
 });
})();
