// 城市入口與可步行的外地街區。沿用像素市民、日曆、交通卡與世界引擎的結算。
(() => {
  'use strict';
  const N=window.NNC, W=window.NeonWorld, V=window.NEON_VENUES, A=window.NeonAtlasArt;
  const routes=window.NeonJourney.routes, life=N.life;
  const towns=[
    {name:'千花京',en:'HANAKYO',npc:'澪',shop:'花見茶屋',food:'櫻餅',skill:'craft',
      task:'點亮山道的三盞燈籠',verb:'掛上祈願燈',done:'燈火沿著山路亮起，澪把最後一張繪馬送給了你。',
      spots:[['雪峰驛',8,25],['千本鳥居',8,9],['花見坂',28,9,'cedar'],['山頂五重塔',45,9,'pagoda'],['花見茶屋',45,25]]},
    {name:'青森原',en:'GREENFIELD',npc:'禾夏',shop:'牧草小舖',food:'牛奶吐司',skill:'garden',
      task:'到田邊、果園和風車採集花材',verb:'採一枝野花',done:'禾夏替花束繫上靛藍色的緞帶。下次回來，也記得看看田裡。',
      spots:[['原野車站',45,25],['河畔菜田',8,9],['蘋果果園',8,25,'cedar'],['向陽風車',45,9,'mill'],['牧草小舖',24,9]]},
    {name:'月汐群島',en:'MOONTIDE',npc:'小汐',shop:'海風小屋',food:'海鹽冰棒',skill:'photo',
      task:'記錄三處潮間帶的海鳥',verb:'拍攝海鳥',done:'小汐把觀測照片貼在潮汐日誌上，送你一盞貝殼燈。',
      spots:[['渡船碼頭',8,25],['白浪燈塔',45,9,'beacon'],['棲鳥灣',8,9,'cedar'],['落日碼頭',45,25,'wheel'],['海風小屋',33,9]]}
  ];
  const looks=[
    {hair:'#643654',hairFront:'centerPart',hairBack:'bkLob',hairSide:'sdChin',eyeL:'#87537D',top:'shirt',topC:'#FFEEDD',bottom:'aline',bottomC:'#BA3551'},
    {hair:'#9D542F',hairBack:'medium',eyeL:'#648642',top:'tee',topC:'#FFDD8B',bottom:'jeans',bottomC:'#275586',hat:'newsboy',hatC:'#65945D'},
    {hair:'#225088',hairFront:'frOutFlip',hairBack:'flip',hairSide:'flipS',eyeL:'#396D94',top:'shirt',topC:'#B9EEFA',bottom:'cargo',bottomC:'#345794'}
  ];
  const points=towns.map(t=>t.spots.map(([name,x,y,icon])=>({name,x,y,icon})));
  const F=window.NeonFrontier;
  const spots=points.map((row,i)=>row.map(p=>F.globalPoint(p,i)));
  const outdoor=[...spots.flat(),...F.field];
  const region=t=>t.room?t.i:F.zone(t.x,t.y);
  const returnTime=t=>t.origin===-1?30:routes[t.origin??t.i][7]/2;
  function locationOf(t){
    const i=region(t);
    if(i<0)return {name:'風谷原野',en:'WINDVALE',id:'windvale'};
    return {name:t.room?F.inns[i].name:towns[i].name,en:towns[i].en,id:A.regions[i][0]};
  }
  let root,stage,bar,card,art,back,zoom,tx,ty,frame=0,observer,controller,pan,mode,vertical;
  let ocean,lastZoom,water,pinch;
  const touches=new Map();
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  function prefs(){
    const world=life().world;
    if(!world.atlas||typeof world.atlas!=='object')world.atlas={};
    if(!Array.isArray(world.atlas.stars))world.atlas.stars=[];
    return world.atlas;
  }
  const trip=()=>life().world.roam;
  const title=i=>towns[i]?.name || N.districtName(A.regions[i][0]);
  function el(parent,tag,cls,text){
    const item=document.createElement(tag);
    if(cls)item.className='na-'+cls;
    if(text!=null)item.textContent=text;
    parent.append(item);return item;
  }
  function button(parent,text,run,cls='',why=''){
    const b=el(parent,'button',cls,why||text);
    b.type='button';b.disabled=!!why;b.onclick=run;
    return b;
  }
  function hideCard(){
    card.hidden=true;card.classList.remove('planner');card.replaceChildren();root.classList.remove('detail');
  }
  function details(kicker,name){
    card.classList.remove('planner');card.replaceChildren();card.scrollTop=0;card.hidden=false;root.classList.add('detail');
    const top=el(card,'div','head');
    el(top,'span','mono',kicker);button(top,'×',hideCard,'close').setAttribute('aria-label','關閉資訊');
    el(card,'h2','',name);
  }
  function update(){
    const s=W.snap();
    bar.textContent='第 '+s.day+' 天　'+s.hhmm+'　'+s.wxName+'　'+W.nc(s.coin);
  }
  function close(){
    if(!root)return;
    cancelAnimationFrame(frame);
    controller.abort();observer.disconnect();
    root.close();root.remove();
    root=stage=bar=card=art=back=pan=mode=controller=observer=land=markers=mini=miniBase=halt=guide=notice=actor=null;
    active=true;
    destinations=[];friends=[];sprites.clear();touches.clear();path=[];target=null;ocean=lastZoom=pinch=null;
  }
  function mount(type){
    close();mode=type;
    controller=new AbortController();
    root=el(document.getElementById('s-city'),'dialog','root');
    root.dataset.mode=mode;
    const spot=type==='map'?null:locationOf(trip());
    root.setAttribute('aria-label',spot?.name||'新霓世界地圖');
    root.oncancel=e=>{e.preventDefault();escape();};
    root.onkeydown=key;
    ocean=el(root,'canvas','ocean');
    stage=el(root,'div','stage');
    const head=el(root,'div','top');
    const left=el(head,'div','identity');
    el(left,'b','',spot?.name||'新霓世界');
    el(left,'span','mono',spot?.en||'NEON WORLD');
    bar=el(head,'span','stats');
    button(head,mode==='map'?'返回':'返程',mode==='map'?close:ticketHome,'back');
    card=el(root,'section','card');hideCard();
    root.showModal();update();
    observer=new ResizeObserver(layout);observer.observe(stage);
    stage.onpointerdown=down;stage.onpointermove=drag;
    stage.onpointerup=up;stage.onpointercancel=()=>{touches.clear();pinch=pan=null;};
    stage.onwheel=e=>{
      e.preventDefault();
      const bounds=stage.getBoundingClientRect();
      scale(e.deltaY<0?1.15:1/1.15,e.clientX-bounds.left,e.clientY-bounds.top);
    };
    const controls=el(root,'div','controls');
    button(controls,'＋',()=>scale(1.25)).setAttribute('aria-label','放大');
    button(controls,'−',()=>scale(.8)).setAttribute('aria-label','縮小');
    button(controls,'◎',()=>layout()).setAttribute('aria-label','重新置中');
  }
  function escape(){
    if(!card.hidden)hideCard();
    else if(mode==='map')close();
    else ticketHome();
  }
  function place(){
    const w=stage.clientWidth,h=stage.clientHeight;
    function bound(v,s,n,margin){
      return s<n?(n-s)/2:clamp(v,n-s-margin,margin);
    }
    const paper=mode==='town'?land.cv:back;
    tx=Math.round(bound(tx,paper.width*zoom,w,mode==='town'?95:26));
    ty=Math.round(bound(ty,paper.height*zoom,h,mode==='town'?128:50));
    if(mode==='town')dirty=true;
    art.style.transform='translate('+tx+'px,'+ty+'px)';
    if(zoom===lastZoom)return;
    lastZoom=zoom;
    // 原野只重畫視窗內的像素，避免每一幀複製整張世界地圖。
    if(mode==='town'){
      const bw=Math.ceil(w/zoom)+2,bh=Math.ceil(h/zoom)+2;
      if(back.width!==bw)back.width=bw;
      if(back.height!==bh)back.height=bh;
    }
    back.style.width=back.width*zoom+'px';
    back.style.height=back.height*zoom+'px';
    for(const b of art.querySelectorAll('[data-x]')){
      b.style.left=Math.round(+b.dataset.x*zoom)+'px';
      b.style.top=Math.round(+b.dataset.y*zoom)+'px';
    }
  }
  function fit(){
    return mode==='map'?Math.min(stage.clientWidth/back.width,stage.clientHeight/back.height):Math.min(stage.clientWidth/340,stage.clientHeight/248);
  }
  function layout(){
    if(!root)return;
    water ||= A.water();
    ocean.width=Math.ceil(root.clientWidth/1.6);
    ocean.height=Math.ceil(root.clientHeight/1.6);
    const sea=ocean.getContext('2d');
    sea.fillStyle=sea.createPattern(water,'repeat');
    sea.fillRect(0,0,ocean.width,ocean.height);
    lastZoom=null;
    const map=mode==='map';
    if(map&&(!back||vertical!==(stage.clientHeight>stage.clientWidth))){
      vertical=stage.clientHeight>stage.clientWidth;
      buildMap();
    }
    if(!back)return;
    zoom=map?Math.max(.76,fit()):trip().room?
      clamp(Math.min(stage.clientWidth/430,(stage.clientHeight-90)/272),.85,2.6):clamp(fit()*.9,1.28,2.35);
    tx=stage.clientWidth/2-(map?back.width/2:actor.x)*zoom;
    ty=stage.clientHeight*(map ? .5 : .61)-(map?back.height/2:actor.y)*zoom;
    place();
  }
  function scale(f,x=stage.clientWidth/2,y=stage.clientHeight/2){
    const prev=zoom;
    zoom=clamp(zoom*f,mode==='map'?Math.min(.9,fit()):.8,Math.max(3,fit()*2));
    tx=x-(x-tx)*zoom/prev;ty=y-(y-ty)*zoom/prev;place();
  }
  function separation(){
    const [p,q]=touches.values();
    return Math.max(1,Math.hypot(p.x-q.x,p.y-q.y));
  }
  function down(e){
    if(e.button!==0||touches.size>=2)return;
    const b=e.target.closest('button');
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    (b||stage).setPointerCapture(e.pointerId);
    if(touches.size===2){
      if(pan?.b)pan.b.suppress=true;
      if(b)b.suppress=true;
      const [p,q]=touches.values(),bounds=stage.getBoundingClientRect();
      pinch={x:(p.x+q.x)/2-bounds.left,y:(p.y+q.y)/2-bounds.top,d:separation()};
      pan=null;
    }else{
      if(b)b.suppress=false;
      pan={x:e.clientX,y:e.clientY,tx,ty,b};
    }
  }
  function drag(e){
    if(!touches.has(e.pointerId))return;
    if(pinch){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      const d=separation();
      scale(d/pinch.d,pinch.x,pinch.y);pinch.d=d;return;
    }
    if(!pan||!e.isPrimary)return;
    const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
    if(Math.abs(dx)+Math.abs(dy)<7&&!pan.moved)return;
    pan.moved=true;tx=pan.tx+dx;ty=pan.ty+dy;place();
  }
  function up(e){
    if(!touches.delete(e.pointerId))return;
    if(pinch){pinch=null;return;}
    if(!pan||!e.isPrimary)return;
    const p=pan;pan=null;
    if(p.b){p.b.suppress=!!p.moved;return;}
    if(p.moved)return;
    if(!card.hidden)return hideCard();
    if(mode==='town'){
      const bounds=stage.getBoundingClientRect();
      const x=(e.clientX-bounds.left-tx)/zoom,y=(e.clientY-bounds.top-ty)/zoom;
      for(const b of destinations){
        const u=A.mid(b.x)-x,v=A.mid(b.y)-y;
        if(Math.abs(u)<=b.radius&&v>=0&&v<=b.height)return b.run();
      }
      go(Math.floor(x/A.tile),Math.floor(y/A.tile));
    }
  }
  function pin(x,y,name,run,cls){
    const b=button(art,name,e=>{
      if(!b.suppress||e.detail===0)run();
      b.suppress=false;
    },cls);
    Object.assign(b.dataset,{x,y});return b;
  }
  function open(index){
    if(root||N.screen()!=='city'||window.__nncHold||document.body.dataset.travel||V.active())return;
    N.closePhone();NeonUI.closeAll();
    if(trip())return resume();
    mount('map');
    art=el(stage,'div','art');
    const foot=el(root,'div','bottom');
    button(foot,'原野探險',expedition,'nav');
    button(foot,'所有地點',()=>directory());
    button(foot,'收藏',()=>directory(null,true));
    button(foot,'交通',()=>{close();N.phone('map');});
    button(foot,'回家',()=>{close();W.pixel.visit('home');});
    layout();
    if(index==='windvale')expedition();
    else if(Number.isInteger(index)&&towns[index])select(index);
  }
  function buildMap(){
    const {cv,hubs}=A.overview(vertical);
    art.replaceChildren(cv);back=cv;
    const s=W.snap();
    hubs.forEach(([id,x,y],i)=>{
      const b=pin(x,y,title(i),()=>select(i),i<3?'outer':'city');
      b.dataset.region=id;
      if(id===s.dist){b.classList.add('here');el(b,'small','',s.atHome?'住家':'目前');}
      if(i<3&&s.flags['life.trip.'+i])el(b,'small','','✓');
    });
    if(!N.reduced()){
      const lights=el(art,'div','sea');
      for(let i=0;i<26;i++){
        const dot=el(lights,'i');
        dot.dataset.x=i%2?11+i:back.width-5-i;dot.dataset.y=15+i*back.height/27;
        dot.style.animationDelay=-(i%7)*.36+'s';
      }
    }
  }
  function directory(initial,starsOnly=false){
    details('NEON CITY　/　06',starsOnly?'收藏地點':initial!=null?title(initial):'探索世界');
    if(initial>=3){
      const id=A.regions[initial][0];
      button(card,life().loc==='district:'+id?'繼續逛街':'前往街區散步',()=>{
        close();
        W.pixel.visit(id);
      },'primary');
    }
    const input=el(card,'input','search');input.placeholder='搜尋地區、建築、活動';
    input.setAttribute('aria-label','搜尋地點');
    const list=el(card,'div','list');
    function draw(){
      const q=input.value.trim().toLowerCase();
      list.replaceChildren();
      const stars=prefs().stars;
      A.regions.forEach(([id],i)=>{
        if(initial!=null&&initial!==i&&!q)return;
        const district=title(i);
        if(i<3){
          if(!starsOnly&&(district+towns[i].task+towns[i].en).toLowerCase().includes(q))button(list,district+' · '+routes[i][1],()=>select(i),'row');
          return;
        }
        for(const v of V.list(id)){
          const k=id+'/'+v.id,fav=stars.includes(k);
          if(starsOnly&&!fav||!(district+v.n+v.en+v.sub).toLowerCase().includes(q))continue;
          const line=el(list,'div','venue');
          const b=button(line,v.n,()=>{close();W.pixel.visit(k);},'row');
          const [a,z]=v.open||[0,24];
          const local=life().loc==='district:'+id;
          b.disabled=local&&!V.isOpen(v);
          el(b,'small','',district+' · '+(V.isOpen(v)?'營業中':'休息中')+' '+(a===0&&z===24?'全天':a+'–'+z)+' · '+(local?'進入':'導航'));
          const star=button(line,fav?'★':'☆',()=>{
            prefs().stars=fav?stars.filter(t=>t!==k):[...stars,k];N.save();draw();
          },'star');
          star.setAttribute('aria-label',(fav?'取消收藏':'收藏')+v.n);
        }
      });
      if(!list.childElementCount)el(list,'p','',starsOnly?'還沒有符合的收藏。點地點旁的星號加入。':'找不到符合的地點。');
    }
    input.oninput=draw;draw();
  }
  function select(i){
    if(i>2)return directory(i);
    const town=towns[i],r=routes[i],s=W.snap(),cost=r[6]-(s.flags['life.pack']?30:0);
    details('REGION　0'+(i+1)+'　/　'+town.en,town.name);
    el(card,'p','',town.spots.slice(1).map(p=>p[0]).join('　·　'));
    profile(i);
    el(card,'b','',town.npc+'的委託');
    el(card,'p','',town.task+'，回去找'+town.npc+(s.flags['life.trip.'+i]?'增加熟悉度並練習專長。':'領取'+r[4]+'。'));
    if(i===1)el(card,'p','',cropText());
    el(card,'p','',r[1]+'　來回 '+r[7]+' 分鐘 · '+W.nc(cost)+(s.flags['life.pack']?'（已折抵 30）':''));
    el(card,'small','','每日一次出發。三鎮可步行往來，能住旅店，也能當天返程。');
    const blocked=s.flags['life.tour']===s.day?'今天已出遊':s.coin<cost?'餘額不足':s.min+r[7]+25>=1440?'今天來不及往返':'';
    button(card,'買來回票出發',()=>depart(i),'primary',blocked);
  }
  function depart(i){
    const s=W.snap(),r=routes[i];
    if(mode!=='map'||trip()||s.min+r[7]+25>=1440)return;
    const cost=r[6]-(s.flags['life.pack']?30:0);
    const result=W.apply({coin:-cost,min:r[7]/2,flags:{'life.tour':s.day,'life.excursion':i+1}},r[0]+'來回車票','journey');
    if(!result.ok)return select(i);
    newTrip(i,spots[i][0]);
    N.log('搭乘'+r[1]+'抵達'+r[0]);N.saveNow();N.sfx('whoosh');resume();
  }
  function newTrip(origin,p){
    life().world.roam={
      v:2,origin,i:Math.max(0,origin),day:life().day,x:p.x,y:p.y+2,dir:'S',
      mask:0,done:false,quests:{},steps:0,nights:0
    };
  }
  function expedition(){
    const s=W.snap();
    details('ON FOOT　/　WINDVALE','風谷原野');
    el(card,'p','','從南站沿著小徑往北走，到紅屋頂的郵局。原野的橋能通往三座城鎮。');
    el(card,'b','','北 · 千花京　西 · 青森原　東 · 月汐群島');
    el(card,'p','','步行免費，去程與返程各 30 分鐘。原野每走 6 格會經過 2 分鐘。鎮上可以住宿。');
    el(card,'small','','每天可出發一次，與城際旅行共用。途中能在小地圖查看位置。');
    const why=s.flags['life.tour']===s.day?'今天已出遊':s.min+90>=1440?'今天來不及往返':'';
    button(card,'從南站步行出發',()=>{
      if(mode!=='map'||trip())return;
      const res=W.apply({min:30,flags:{'life.tour':life().day,'life.excursion':0}},'沿岸步道','journey');
      if(!res.ok)return expedition();
      newTrip(-1,F.field[5]);
      N.log('步行抵達風谷原野');N.saveNow();resume();
    },'primary',why);
    button(card,'風谷生態圖鑑',fieldGuide,'row');
  }
  function ticketHome(){
    stopWalking();
    const t=trip(),r=routes[t.origin],line=r?r[1]:'沿岸步道';
    details('RETURN　/　'+line,'返回新霓市');
    el(card,'p','','返程後這趟旅程的城鎮委託會結束。作物、居民關係和郵局訂單都會保留。');
    el(card,'p','',returnTime(t)+' 分鐘 · '+(r?'已含在來回票中':'步行免費'));
    button(card,'確認返程',()=>{
      if(trip()!==t)return;
      const res=W.apply({min:returnTime(t)},line+'返程','journey');
      if(!res.ok){el(card,'p','',res.err);return;}
      delete life().world.roam;
      N.log('結束 '+(t.nights+1)+' 天的旅程，回到新霓市');N.saveNow();close();N.refresh();N.sfx('whoosh');
    },'primary');
    button(card,'繼續探索',hideCard,'row');
  }

  // 只保存已抵達的格子。重載時不重扣車票，也不重播未完成的互動。
  const sprites=new Map(), dirs=['E','SE','S','SW','W','NW','N','NE'];
  let actor,path=[],target=null,land,markers,guide,notice,clock,dirty,active=true;
  let destinations=[],friends=[],mini,miniBase,halt;
  const steps=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  function route(free,x,y,u,v,stride=F.width){
    if(!free(u,v))return null;
    const start={x,y},queue=[start],visited=new Set([x+y*stride]);
    // 同樣步數時先直走，避免往西時在平路上繞成鋸齒。
    const order=[0,2,4,6,1,3,5,7];
    for(let j=0;j<queue.length;j++){
      const tile=queue[j];
      if(tile.x===u&&tile.y===v){
        const result=[];
        for(let p=tile;p.prev;p=p.prev)result.push({x:p.x,y:p.y,dir:p.dir});
        return result.reverse();
      }
      for(const d of order){
        const [dx,dy]=steps[d];
        const a=tile.x+dx,b=tile.y+dy,k=a+b*stride;
        if(visited.has(k)||!free(a,b)||!free(tile.x,b)||!free(a,tile.y))continue;
        visited.add(k);queue.push({x:a,y:b,prev:tile,dir:dirs[d]});
      }
    }
    return null;
  }
  function say(text){
    notice.textContent=text;notice.hidden=false;
    notice.until=performance.now()+3000;
  }
  function go(x,y,action=null){
    const t=trip();
    const next=route(land.free,t.x,t.y,x,y);
    if(!next)return say('這裡走不過去，請點草地、橋或路面');
    notice.hidden=true;
    path=next;target=action;dirty=true;
    actor.x=A.mid(t.x);actor.y=A.mid(t.y);
    if(N.reduced())while(path.length)advance();
    if(halt)halt.hidden=!path.length;
    if(!path.length)arrive();
  }
  function advance(){
    const t=trip(),p=path.shift(),prior=region(t),next=t.room?t.i:F.zone(p.x,p.y);
    if(next<0){
      if(t.steps===5){
        if(life().min+2+returnTime(t)>=1440){
          path=[];target=null;say('時間不夠繼續走，請選返程');return;
        }
        N.pass(2);t.steps=0;update();
      }else t.steps++;
    }
    Object.assign(t,p);
    if(next===prior)return;
    if(next>=0&&next!==t.i){
      t.quests[t.i]={mask:t.mask,done:t.done};
      t.i=next;
      t.mask=t.quests[next]?.mask||0;t.done=!!t.quests[next]?.done;
    }
    if(next>=0&&!(t.seen&(1<<next))){
      t.seen|=1<<next;
      if(next!==t.origin){
        N.log('徒步抵達'+towns[next].name);
        NeonJourney.recordTrip(towns[next].name,'沿岸步道');
      }
    }
    updateTown();N.save();
  }
  function stopWalking(){
    path=[];target=null;
    arrive();
  }
  function arrive(){
    if(halt)halt.hidden=true;
    const t=trip();
    actor.x=A.mid(t.x);actor.y=A.mid(t.y);
    path=[];N.save();dirty=true;
    follow();
    const run=target;target=null;run?.();
  }
  function follow(){
    const x=actor.x*zoom+tx,y=actor.y*zoom+ty,w=stage.clientWidth,h=stage.clientHeight;
    tx+=clamp(x,w*.28,w*.72)-x;ty+=clamp(y,h*.36,h*.7)-y;
    place();
  }
  function key(e){
    e.stopPropagation();
    if(mode!=='town'||!card.hidden||e.altKey||e.ctrlKey||e.metaKey)return;
    const k=e.key.toLowerCase(),d={arrowup:6,w:6,arrowleft:4,a:4,arrowdown:2,s:2,arrowright:0,d:0}[k];
    if(d==null)return;
    e.preventDefault();
    if(path.length&&e.repeat)return;
    const t=trip();go(t.x+steps[d][0],t.y+steps[d][1]);
  }
  function resident(i){
    const m=life().min;
    const place=m<720?4:m<1020?1:0;
    const p=spots[i][place];
    return {x:p.x+3,y:p.y+2,place,name:p.name};
  }
  const count=t=>[1,2,4].filter(b=>b&t.mask).length;
  function updateTown(){
    const t=trip(),town=towns[t.i],loc=locationOf(t);
    update();dirty=true;
    root.setAttribute('aria-label',loc.name);
    root.querySelector('.na-identity b').textContent=loc.name;
    root.querySelector('.na-identity span').textContent=loc.en;
    friends.forEach(({button,hit},i)=>{
      const r=resident(i);
      Object.assign(hit,{x:r.x,y:r.y});
      button.dataset.x=A.mid(r.x);button.dataset.y=A.mid(r.y)-70;
    });
    guide.textContent=t.room?'旅宿設施':region(t)<0?'風谷郵局 · '+orderProgress():
      t.done?'委託完成 · 熟悉度 '+life().flags['life.bond.'+t.i]:
      count(t)<3?town.task+'　'+count(t)+'/3':'找'+town.npc+'交付 · '+resident(t.i).name;
    for(const m of markers){
      const mask=m.i===t.i?t.mask:t.quests[m.i]?.mask;
      m.button.classList.toggle('picked',!!(mask&m.bit));
    }
    lastZoom=null;place();
  }
  function lead(p,run){
    hideCard();
    go(p.x,p.y,run);
  }
  function walkTo(j,i=trip().i){
    if(j===5){
      const r=resident(i);
      lead({x:r.x-1,y:r.y},()=>{
        if(resident(i).place!==r.place)return walkTo(j,i);
        interact(j);
      });
    }else lead(spots[i][j],()=>interact(j));
  }
  function guidebook(){
    const t=trip(),town=towns[t.i];
    if(t.room)return roomGuide();
    if(region(t)<0)return trails();
    details('WALK　/　'+town.en,'步行導航');
    el(card,'p','',town.task+'。點地面走動，拖動看遠處，或選擇地點自動尋路。');
    button(card,'前往'+F.inns[t.i].name+' · 住宿',()=>walkInn(t.i),'row');
    points[t.i].forEach((p,j)=>button(card,p.name+(j>0&&j<4?(t.mask&(1<<(j-1))?'　✓':'　◇'):''),()=>walkTo(j),'row'));
    button(card,'找'+town.npc+' · '+resident(t.i).name,()=>walkTo(5),'primary');
    const l=life();
    el(card,'p','', '體力 '+Math.floor(l.st.energy)+'　飽食 '+Math.floor(l.st.hunger)+'　心情 '+Math.floor(l.st.mood));
    if(l.inv['life.berry'])action('吃一顆草莓',{min:5,inv:{'life.berry':-1},food:12,mood:4},'清甜的草莓，來自自己的菜田。');
  }
  function action(label,fx,msg,after){
    const t=trip(),l=life();
    const reason=l.min+(fx.min||0)+returnTime(t)>=1440?'要預留返程時間':l.money+(fx.coin||0)<0?'餘額不足':'';
    const b=button(card,label,()=>{
      if(trip()!==t||b.disabled)return;
      b.disabled=true;
      const res=W.apply(fx,label,'journey');
      if(!res.ok){b.disabled=false;el(card,'p','',res.err);return;}
      after?.();N.log(locationOf(t).name+' · '+label);N.saveNow();
      hideCard();N.sfx('confirm');updateTown();say(msg);
    },'primary',reason);
  }
  function cropText(){
    const day=life().flags['life.berries'];
    return !day?'菜田可以種下草莓苗，隔天回來採收。':day<life().day?'草莓熟了！到河畔菜田收成。':'草莓苗明天就會結果。';
  }
  function profile(i){
    const portrait=N.face(N.residentLook(looks[i]),'smile');
    if(!portrait)return;
    portrait.className='na-portrait';
    portrait.setAttribute('aria-hidden','true');
    card.appendChild(portrait);
  }
  function interact(j){
    const t=trip(),i=t.i,town=towns[i],l=life(),r=routes[i],f=l.flags;
    if(!j)return ticketHome();
    if(j===5){
      const rel='life.bond.'+i,talk='life.chat.'+i;
      details('FRIEND　/　'+resident(i).name,town.npc+'　·　熟悉度 '+(f[rel]||0));
      profile(i);
      const hello=['「夜裡遠遠看見山道的燈，就知道有人回家了。」','「風車一轉，花粉就飄過河了。你有自己的菜田嗎？」','「退潮時記得抬頭，白色的翅膀比浪尖還亮。」'][i];
      el(card,'p','',hello);
      el(card,'small','','上午在'+town.shop+'，午後在'+town.spots[1][0]+'，17 時後回'+town.spots[0][0]+'。');
      deliver(i);
      const known=!!f['life.trip.'+i];
      if(!t.done&&count(t)===3){
        const reward=known?'又一次一起完成了委託。熟悉度 +3':town.done;
        action(known?'完成委託 · 熟悉度 +3':'完成委託 · 領取'+r[4],{
          min:5,flags:{['life.trip.'+i]:l.day,[rel]:(f[rel]||0)+3},
          items:f['life.trip.'+i]?[]:[{id:'life.gift.'+i,n:r[4],cat:'紀念'}],
          mood:12,skill:{[town.skill]:5}
        },reward,()=>{
          t.done=true;
          N.msg(town.npc,reward+'　'+town.name+' · 第 '+l.day+' 天');
        });
      }else el(card,'p','',t.done?'今天辛苦了！下次見。':town.task+'，再回來找我吧。');
      const lesson=['夜燈手作課','晨間園藝課','黃昏攝影課'][i],hours=[[17,23],[6,12],[16,20]][i];
      const [a,z]=hours,lessonKey='life.lesson.'+i;
      el(card,'p','',lesson+'　'+a+':00–'+z+':00 · 需要熟悉度 5');
      if(f[rel]>=5&&f[lessonKey]!==l.day){
        if(l.min>=a*60&&l.min+30<=z*60){
          action('一起上課 · 30 分鐘',{min:30,mood:10,skill:{[town.skill]:8},flags:{[lessonKey]:l.day}},
            ['學會了在燈罩上剪出櫻花。手作 +8','學會了從葉片判斷缺水。園藝 +8','在浪花上捕捉到金色的倒影。攝影 +8'][i]);
        }else el(card,'small','','今天請在課程結束前至少半小時到場。');
      }
      if(f[talk]!==l.day)action('一起散步聊天 · 15 分鐘',{min:15,mood:6,flags:{[talk]:l.day,[rel]:(f[rel]||0)+1}},town.npc+'記得你來過。熟悉度 +1');
      if(l.inv['life.berry']&&f['life.share.'+i]!==l.day)action('分享一顆自種草莓',{min:5,inv:{'life.berry':-1},flags:{['life.share.'+i]:l.day,[rel]:(f[rel]||0)+2}},'「謝謝你！這是今天最甜的一口。」熟悉度 +2');
      return;
    }
    details(town.en+'　/　0'+j,points[i][j].name);
    if(j===4){
      button(card,'進入'+F.inns[i].name,()=>enterRoom(),'row');
      el(card,'p','',town.food+' · 飽食 +24　體力 +6');
      action('買一份現吃 · N¥ 45',{min:10,coin:-45,food:24,en:6},'吃完'+town.food+'，精神好多了。');
      action('在窗邊休息 · 30 分鐘',{min:30,en:10},'看著窗外的行人，體力恢復了。');
      const stop=[720,960,1020,1140].find(m=>m>l.min+30&&m<=l.min+240);
      if(stop)action('看書到 '+N.fmtMin(stop),{min:stop-l.min,skill:{lang:2}},'讀完一章。再看看居民現在在哪裡吧。');
      return;
    }
    const bit=1<<(j-1);
    if(!(t.mask&bit)){
      el(card,'p','',town.task+'　'+count(t)+'/3');
      action(town.verb+' · 5 分鐘',{min:5,skill:{[town.skill]:1}},count(t)===2?'收集完成，去找'+town.npc+'吧。':town.verb+'　'+(count(t)+1)+'/3',()=>{t.mask|=bit;});
    }else el(card,'p','','已完成這一處的委託。');
    if(i===1&&j===1){
      el(card,'p','',cropText());
      if(!f['life.berries'])action('種下草莓苗 · 10 分鐘',{min:10,flags:{'life.berries':l.day},skill:{garden:2}},'已播種並澆水，明天就能採收。');
      else if(f['life.berries']<l.day)action('採收三顆草莓 · 10 分鐘',{min:10,flags:{'life.berries':0},inv:{'life.berry':3},skill:{garden:3}},'背包新增三顆草莓，可以食用或送給居民。');
    }
    button(card,'步行導航',guidebook,'row');
  }
  // 風谷訂單獨立於單次旅程，離開原野也可以隔天再交付。
  const materials=F.field.filter(p=>p.item);
  const product=p=>'trail.'+p.id;
  const order=()=>life().flags['trail.order']-1;
  const quantity=p=>life().inv[product(p)]||0;
  function orderProgress(){
    const i=order();
    if(!towns[i])return life().flags['trail.sent']===life().day?'今日已送達':'可接委託';
    const count=materials.filter(quantity).length;
    return count===3?'送往'+towns[i].name:'採集 '+count+'/3';
  }
  function packing(){
    const l=life();
    el(card,'p','',materials.map(p=>p.item+' ×'+quantity(p)).join('　'));
    if(towns[order()])el(card,'small','','各收集一份，送給'+towns[order()].name+'的'+towns[order()].npc+'。報酬 N¥ 320。');
    el(card,'small','','累計送達 '+(l.flags['trail.total']||0)+' 件　·　旅途中住宿 '+trip().nights+' 晚');
  }
  function trails(){
    details('TRAILS　/　WINDVALE','原野與三鎮');
    el(card,'p','','沿橋步行，原野每走 6 格耗時 2 分鐘。點目的地開始尋路。');
    F.field.forEach((p,j)=>{
      const status=p.item?' · '+(life().flags[product(p)]===life().day?'今天已採集':p.item):j===0?' · '+orderProgress():'';
      button(card,p.name+status,()=>toTrail(j),'row');
    });
    button(card,'風谷生態圖鑑',fieldGuide,'row');
    el(card,'p','','跨鎮步行');
    towns.forEach((town,i)=>{
      const b=button(card,town.name+' · '+F.inns[i].name,()=>walkInn(i),'row');
      el(b,'small','',town.npc+'　·　'+town.task);
    });
    if(towns[order()])button(card,'找'+towns[order()].npc+'送件',()=>walkTo(5,order()),'primary');
    packing();
  }
  function toTrail(j){
    const p=F.field[j];
    lead(p,()=>{
      const l=life();
      if(j===5)return ticketHome();
      details('WINDVALE　/　0'+(j+1),p.name);
      if(j===0){
        if(l.flags['trail.sent']===l.day)el(card,'p','','今天的包裹都已送達，明早會有新訂單。');
        else if(!towns[order()]){
          const i=(l.day-1)%3;
          el(card,'p','',towns[i].npc+'想收到原野的三件紀念品。到水車果林、雲瀑花谷、白沙潮池各採集一次，送到'+towns[i].name+'。');
          action('接下郵局委託',{flags:{'trail.order':i+1}},'已接單，可在「原野」查看採集地點。');
        }
        packing();
      }else if(p.item){
        el(card,'p','',p.item+' · 背包已有 '+quantity(p)+' 份。每天可採集一次。');
        if(l.flags[product(p)]!==l.day){
          action(p.verb+' · 8 分鐘',{min:8,skill:{[p.skill]:2},inv:{[product(p)]:1},flags:{[product(p)]:l.day}},'收進背包 · '+p.item+' +1');
        }else el(card,'small','','今日已採集，明天再來看看。');
        const id=wildlife.index(j,l.min);
        el(card,'p','',wildlife.animals[id].name+'出現在附近。');
        button(card,picture(id)?'查看生態圖鑑':'打開野外相機',()=>camera(j),'row');
      }else{
        el(card,'p','','營地的風鈴響了。沿路往北走是水車果林，往東走是潮池。');
        if(l.min<1020)action('看夕陽到 17:00',{min:1020-l.min,mood:6},'太陽西下，夜行動物出來了。');
        action('在營地野餐 · 20 分鐘',{min:20,en:10,mood:6},'坐在松樹下歇了一會兒。');
        if(quantity(materials[0]))action('烤一顆蘋果',{min:10,food:20,skill:{cook:2},inv:{'trail.apple':-1}},'晚風裡有一點焦糖味。');
      }
      button(card,'查看步道',trails,'row');
    });
  }
  const wildlife=window.NeonWildlife;
  const picture=id=>prefs().wildlife?.[id];
  function fieldGuide(){
    details('WILDLIFE　/　FIELD NOTES','風谷生態圖鑑');
    const total=wildlife.animals.filter((_,i)=>picture(i)).length;
    el(card,'p','',total+' / 6 種　·　每天 06:00 與 17:00 會換一批動物出沒。');
    for(const [id,animal] of wildlife.animals.entries()){
      const j=1+Math.floor(id/2),p=F.field[j],record=picture(id);
      const active=wildlife.index(j,life().min)===id;
      const panel=el(card,'div','specimen');
      el(panel,'b','',animal.name+'　·　'+p.name);
      if(record){
        panel.append(wildlife.photo(id,record));
        el(panel,'small','','第 '+record.day+' 天　'+N.fmtMin(record.min)+'　'+animal.note);
      }else{
        el(panel,'small','',id%2?'傍晚後出沒':'白天出沒');
        if(active&&trip()&&!trip().room)button(panel,'前往'+p.name,()=>toTrail(j),'row');
      }
    }
  }
  function camera(j){
    const p=F.field[j],l=life(),t=trip();
    if(t.x!==p.x||t.y!==p.y||t.room)return;
    const id=wildlife.index(j,l.min),animal=wildlife.animals[id];
    details('IN FOCUS　/　'+p.name,animal.name);
    if(picture(id)){
      el(card,'p','',animal.note);
      button(card,'查看生態圖鑑',fieldGuide,'row');
      return;
    }
    const lens=wildlife.focus(id,l.weather,N.reduced());
    card.appendChild(lens.cv);
    const tip=el(card,'p','','點動物或用方向鍵移動取景框。框變綠時按快門。');
    tip.setAttribute('role','status');
    const resetTip=()=>{tip.textContent='框變綠時按快門，拍下'+animal.name+'。';};
    lens.cv.addEventListener('pointerdown',resetTip);
    lens.cv.addEventListener('keydown',resetTip);
    const shutter=button(card,'按快門 · 5 分鐘',()=>{
      if(trip()!==t||picture(id)||shutter.disabled)return;
      const shot=lens.snap();
      if(!shot){tip.textContent='還沒對焦，試著把動物放到框的正中央。';return;}
      Object.assign(shot,{day:l.day,min:l.min});
      const result=W.apply({min:5,skill:{photo:3}},'拍攝'+animal.name,'journey');
      if(!result.ok){tip.textContent=result.err;return;}
      shutter.disabled=true;
      (prefs().wildlife||={})[id]=shot;
      const album=NeonLib.album;
      const ok=album.add({n:animal.name,where:p.name,tone:id%2?'night':'day'});
      N.log('在'+p.name+'拍下了'+animal.name);N.saveNow();
      N.sfx('confirm');updateTown();
      details('FIELD NOTES　/　'+p.name,animal.name+' · 已收錄');
      const preview=el(card,'div','specimen');
      preview.append(wildlife.photo(id,shot));
      el(card,'p','',animal.note);
      el(card,'small','','攝影 +3　·　'+(ok?'已加入相簿和圖鑑':'已存入圖鑑。'+album.err));
      button(card,'查看生態圖鑑',fieldGuide,'row');
    },'primary',l.min+5+returnTime(t)>=1440?'要預留返程時間':'');
  }
  function deliver(i){
    if(order()!==i)return;
    const l=life(),key='life.bond.'+i;
    el(card,'p','','風谷郵局 · '+orderProgress());
    if(materials.every(quantity)){
      action('交付原野包裹 · N¥ 320',{
        coin:320,min:5,inv:Object.fromEntries(materials.map(p=>[product(p),-1])),
        flags:{'trail.order':0,'trail.sent':l.day,'trail.total':(l.flags['trail.total']||0)+1,[key]:(l.flags[key]||0)+2}
      },'收到報酬 N¥ 320 · 熟悉度 +2',()=>{
        N.msg(towns[i].npc,'包裹收到了，謝謝你一路帶來！最喜歡裡面的'+materials[i].item+'。');
      });
    }else packing();
  }
  function walkInn(i){
    const p=spots[i][4];
    lead(p,()=>enterRoom());
  }
  function rebuild(text){
    N.saveNow();close();resume();say(text);
  }
  function enterRoom(){
    Object.assign(trip(),{x:13,y:13,dir:'N',room:true});
    rebuild('點家具走近使用 · 到門口回街上');
  }
  function leaveRoom(){
    const t=trip(),p=spots[t.i][4];
    Object.assign(t,{x:p.x,y:p.y,dir:'S',room:false});
    rebuild('回到'+towns[t.i].name);
  }
  function roomGuide(){
    details('STAY　/　NEON WORLD',F.inns[trip().i].name);
    F.furnishings.forEach((p,j)=>button(card,p.name,()=>furniture(j),'row'));
  }
  function furniture(j){
    const t=trip(),l=life(),inn=F.inns[t.i],p=F.furnishings[j];
    lead(p,()=>{
      if(j===4)return leaveRoom();
      details('STAY　/　'+inn.name,p.name);
      if(j===0){
        el(card,'p','','住到明早 07:00 · '+W.nc(inn.price)+'。睡醒會恢復體力，時間、作物與居民行程推進一天。');
        el(card,'small','','未完成的城鎮委託會保留。原來的返程票仍然有效。');
        const b=button(card,'確認住宿一晚',()=>{
          if(trip()!==t||b.disabled)return;
          b.disabled=true;
          const res=W.pixel.overnight();
          if(!res.ok){b.disabled=false;el(card,'p','',res.err);return;}
          rebuild('第 '+l.day+' 天 · 早安，早餐已經備好。');
        },'primary',l.money<inn.price?'餘額不足':'');
      }else if(j===1){
        el(card,'p','',towns[t.i].food+'與熱茶 · 飽食 +30');
        if(l.flags['trail.breakfast']===l.day){
          action('享用住宿早餐',{min:15,food:30,mood:6,flags:{'trail.breakfast':0}},'吃完早餐，準備出門。');
        }else action('點餐 · N¥ 50',{min:15,coin:-50,food:30,mood:6},'吃完一份暖呼呼的早餐。');
      }else if(j===2){
        action('洗漱 · 10 分鐘',{min:10,mood:5},'整理完畢，清潔恢復。',()=>{l.st.hygiene=100;});
      }else{
        el(card,'p','',towns[t.i].npc+'的委託　'+count(t)+'/3'+(t.done?' · 已交付':''));
        packing();
        button(card,'風谷生態圖鑑',fieldGuide,'row');
        for(const msg of l.log.slice(-4).reverse())el(card,'small','',msg.t);
        button(card,'儲存目前進度',()=>{if(N.saveNow()){hideCard();say('已儲存旅程');}},'primary');
      }
    });
  }

  const view={w:36,h:60,T:{s:.23,cx:64,cy:128,ox:18,oy:30}};
  function draw(now){
    const t=trip(),l=life(),g=back.getContext('2d');
    const x=Math.round(actor.x),y=Math.round(actor.y);
    const plot=spots[1][1],px=A.mid(plot.x),py=A.mid(plot.y);
    const a0=Math.floor(-tx/zoom),b0=Math.floor(-ty/zoom);
    back.style.transform='translate('+Math.round(tx+a0*zoom)+'px,'+Math.round(ty+b0*zoom)+'px)';
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,back.width,back.height);
    g.translate(-a0,-b0);
    g.imageSmoothingEnabled=false;
    g.drawImage(land.cv,a0,b0,back.width,back.height,a0,b0,back.width,back.height);
    if(!t.room&&l.flags['life.berries']){
      for(let j=0;j<15;j++){
        const a=px-34+(j%5)*16,b=py-61+Math.floor(j/5)*16;
        g.fillStyle='#174945';g.fillRect(a,b,8,6);
        g.fillStyle='#92de55';g.fillRect(a-2,b-3,5,5);g.fillRect(a+5,b-4,5,5);
        if(l.flags['life.berries']<l.day){g.fillStyle='#fe3960';g.fillRect(a+1,b,6,6);g.fillStyle='#fff6b3';g.fillRect(a+2,b+1,2,2);}
      }
    }
    const lanterns=t.i===0?t.mask:t.quests[0]?.mask;
    if(!t.room)for(const [j,p] of spots[0].entries()){
      if(j>0&&j<4&&lanterns&(1<<(j-1))){
        const a=A.mid(p.x)-32,b=A.mid(p.y);
        g.fillStyle='#602e36';g.fillRect(a,b-24,3,24);
        g.fillStyle='#e73f47';g.fillRect(a-5,b-25,13,14);g.fillStyle='#ffe494';g.fillRect(a-2,b-23,6,10);
        const glow=g.createRadialGradient(a,b-18,0,a,b-18,30);
        glow.addColorStop(0,'#ffca41bb');glow.addColorStop(1,'#ffc44100');
        g.fillStyle=glow;g.fillRect(a-30,b-48,60,60);
      }
    }
    for(let k=0;k<path.length;k+=2){
      const p=path[k];
      g.fillStyle='#374060';g.fillRect(A.mid(p.x)-2,A.mid(p.y)-2,5,5);
      g.fillStyle='#fffaae';g.fillRect(A.mid(p.x)-1,A.mid(p.y)-1,3,3);
    }
    function person(a,b,i){
      const local=i!=null;
      if(a<a0-24||a>a0+back.width+24||b<b0||b>b0+back.height+52)return;
      const walking=!local&&path.length>0;
      const dir=walking?path[0].dir:t.dir;
      const f=walking?Math.floor(actor.travel/5)%8:0;
      const standing=local||(!walking&&dir==='S');
      const key=local?'local'+i:standing?'idle':dir+f;
      if(!sprites.has(key)){
        const look=local?N.residentLook(looks[i]):N.look();
        sprites.set(key,N.frame(standing?'idle':'walk',view,f,local?'S':dir,'smile',look)||N.doll(look,view,'smile'));
      }
      g.fillStyle='#192d5c54';g.beginPath();g.ellipse(a,b,10,3,0,0,2*Math.PI);g.fill();
      g.drawImage(sprites.get(key),a-17,b-48,34,49);
    }
    const people=[{x,y}];
    if(!t.room)for(let i=0;i<3;i++){
      const r=resident(i);
      people.push({x:A.mid(r.x),y:A.mid(r.y),i});
    }
    people.sort((a,b)=>a.y-b.y).forEach(p=>person(p.x,p.y,p.i));
    if(!t.room&&(l.min<360||l.min>1050)){
      g.fillStyle=l.min>1140||l.min<360?'#14134480':'#eb623c38';g.fillRect(a0,b0,back.width,back.height);
      for(const p of outdoor){
        const a=A.mid(p.x),b=A.mid(p.y)-36;
        const lit=g.createRadialGradient(a,b,0,a,b,76);
        lit.addColorStop(0,'#ffdd8177');lit.addColorStop(1,'#ffdd8100');
        g.fillStyle=lit;g.fillRect(a-76,b-76,152,152);
      }
    }
    if(!t.room&&l.weather==='fog'){g.fillStyle='#d6e7fa55';g.fillRect(a0,b0,back.width,back.height);}
    if(!t.room&&l.weather==='rain'){
      g.fillStyle='#39598045';g.fillRect(a0,b0,back.width,back.height);
      g.fillStyle='#d4faff8a';
      for(let i=0;i<230;i++)g.fillRect(a0+i*277%back.width,b0+Math.floor((i*173+now*.2)%back.height),1,6);
    }
    if(mini)drawMini(x,y);
    g.fillStyle='#233358';g.fillRect(x-4,y-59,9,5);g.fillRect(x-2,y-54,5,3);
    g.fillStyle='#fff34e';g.fillRect(x-3,y-58,7,3);g.fillRect(x-1,y-55,3,3);
  }
  function animate(now){
    if(mode!=='town')return;
    if(!trip()||N.screen()!=='city')return close();
    frame=requestAnimationFrame(animate);
    if(!active||document.hidden){clock=now;return;}
    if(notice.until<now)notice.hidden=true;
    const dt=Math.min(65,now-clock);
    if(!dirty&&(!path.length||!card.hidden)&&(life().weather!=='rain'||N.reduced()||dt<48))return;
    clock=now;
    if(path.length&&card.hidden){
      const p=path[0],dx=A.mid(p.x)-actor.x,dy=A.mid(p.y)-actor.y,d=Math.hypot(dx,dy);
      const step=Math.min(dt*.23,d);
      actor.travel+=step;
      if(d<=step){
        advance();
        actor.x=A.mid(trip().x);actor.y=A.mid(trip().y);
        if(!path.length)arrive();
      }else{actor.x+=dx*step/d;actor.y+=dy*step/d;}
      follow();
    }
    draw(now);dirty=false;
  }
  function drawMini(x,y){
    const g=mini.getContext('2d'),scale=mini.width/land.cv.width;
    g.drawImage(miniBase,0,0);
    if(path.length){
      g.beginPath();g.moveTo(x*scale,y*scale);
      for(const p of path)g.lineTo(p.x+.5,p.y+.5);
      g.strokeStyle='#43263a';g.lineWidth=3;g.stroke();
      g.strokeStyle='#fff952';g.lineWidth=1.5;g.stroke();
    }
    g.strokeStyle='#ffffffab';g.lineWidth=1;
    g.strokeRect(-tx/zoom*scale,-ty/zoom*scale,stage.clientWidth/zoom*scale,stage.clientHeight/zoom*scale);
    g.fillStyle='#201737';g.fillRect(x*scale-4,y*scale-4,9,9);
    g.fillStyle='#fff351';g.fillRect(x*scale-3,y*scale-3,7,7);
  }
  // 放大原野小地圖，直接取同一張行走網格預覽路線與時間。
  function trailMap(){
    details('FIELD MAP　/　WINDVALE','原野路線');
    card.classList.add('planner');
    const t=trip();
    const stops=F.field.map((p,i)=>({p,name:p.name,walk:()=>toTrail(i)}));
    towns.forEach((town,i)=>stops.push({p:spots[i][4],name:town.name,walk:()=>walkInn(i)}));
    const plot=el(card,'div','plot');
    const cv=el(plot,'canvas');
    cv.width=F.width*4;cv.height=F.height*4;
    const g=cv.getContext('2d');
    const stats=el(card,'div','estimate');
    stats.setAttribute('aria-live','polite');
    const list=el(card,'div','stops');
    const start=button(card,'沿路出發',null,'primary');
    const place=(p)=>[(p.x+.5)*4,(p.y+.5)*4];
    const [x,y]=place(t);
    const base=document.createElement('canvas');
    base.width=cv.width;base.height=cv.height;
    base.getContext('2d').drawImage(land.cv,0,0,cv.width,cv.height);
    stops.forEach((stop,i)=>{
      stop.button=button(list,stop.name,()=>preview(i),'option');
      const [a,b]=place(stop.p);
      const pin=button(plot,'',()=>preview(i),'waypoint');
      pin.setAttribute('aria-label','預覽前往'+stop.name);
      pin.style.left=a/cv.width*100+'%';pin.style.top=b/cv.height*100+'%';
      if(i>=F.field.length)pin.textContent=stop.name;
      stop.pin=pin;
    });
    function preview(index){
      const stop=stops[index];
      for(const other of stops){
        other.button.setAttribute('aria-pressed',other===stop);
        other.pin.setAttribute('aria-pressed',other===stop);
      }
      const q=stop.p,next=route(land.free,t.x,t.y,q.x,q.y);
      g.drawImage(base,0,0);
      if(next){
        g.beginPath();g.moveTo(x,y);
        for(const p of next)g.lineTo(...place(p));
        g.lineWidth=8;g.strokeStyle='#11274c';g.stroke();
        g.lineWidth=4;g.strokeStyle='#ffef67';g.stroke();
      }
      g.fillStyle='#0b0e27';g.fillRect(x-9,y-9,18,18);
      g.fillStyle='#fff445';g.fillRect(x-6,y-6,12,12);
      const minutes=next?Math.floor((t.steps+next.filter(p=>F.zone(p.x,p.y)<0).length)/6)*2:0;
      const late=life().min+minutes+returnTime(t)>=1440;
      const label=index<F.field.length?stop.name:F.inns[index-F.field.length].name;
      stats.textContent=next?label+'　'+next.length+' 格 · '+minutes+' 分鐘':'此路不通';
      start.disabled=!next||late;
      start.textContent=late?'需預留返程時間':'沿路出發';
      start.onclick=stop.walk;
    }
    const missing=materials.findIndex(p=>!quantity(p));
    preview(!towns[order()]?0:missing<0?F.field.length+order():missing+1);
  }
  function minimap(){
    const toggle=button(root,'',trailMap,'minimap');
    toggle.setAttribute('aria-label','原野路線');
    mini=el(toggle,'canvas');mini.width=F.width;mini.height=F.height;
    miniBase=document.createElement('canvas');miniBase.width=mini.width;miniBase.height=mini.height;
    const ctx=miniBase.getContext('2d');
    ctx.drawImage(land.cv,0,0,mini.width,mini.height);
    for(const p of [...F.field,...spots.map(row=>row[4])]){
      ctx.fillStyle='#151930';ctx.fillRect(p.x-2,p.y-2,5,5);
      ctx.fillStyle='#fff';ctx.fillRect(p.x-1,p.y-1,3,3);
    }
  }
  function marker(p,name,run,cls,above=76,radius=33){
    const b=pin(A.mid(p.x),A.mid(p.y)-above,name,run,cls);
    const hit={x:p.x,y:p.y,run,radius,height:above};
    destinations.push(hit);
    return {button:b,hit};
  }
  function mountOutdoor(){
    for(const [i,town] of towns.entries()){
      spots[i].forEach((p,j)=>{
        const m=marker(p,p.name,()=>walkTo(j,i),'spot',76,j===0||j===4?45:29);
        if(j>0&&j<4)markers.push({button:m.button,i,bit:1<<(j-1)});
      });
      friends.push(marker(resident(i),town.npc,()=>walkTo(5,i),'friend',66,16));
    }
    F.field.forEach((p,j)=>marker(p,p.name,()=>toTrail(j),'trail',j===0||j===5?111:87,46));
    minimap();
    halt=button(root,'停止行走',stopWalking,'halt');halt.hidden=true;
  }
  function restore(t){
    if(t.v!==2){
      // 舊版的 x、y 相對於各城鎮。只在第一次載入時補上原點。
      Object.assign(t,F.globalPoint(t,t.i),{v:2,origin:t.i,quests:{},steps:0,nights:0});
    }
    if(!Number.isInteger(t.origin)||t.origin<-1||t.origin>2||
       life().min+returnTime(t)>=1440)return false;
    if(!t.quests||typeof t.quests!=='object')t.quests={};
    if(!Number.isInteger(t.steps)||t.steps<0||t.steps>5)t.steps=0;
    if(!Number.isInteger(t.nights)||t.nights<0)t.nights=0;
    if(!dirs.includes(t.dir))t.dir='S';
    return true;
  }
  function resume(){
    const t=trip();
    if(!t||mode==='town')return;
    const i=t.i;
    if(!Number.isInteger(i)||!towns[i]||t.day!==life().day||
       !Number.isInteger(t.x)||!Number.isInteger(t.y)||!Number.isInteger(t.mask)||t.mask<0||t.mask>7||!restore(t)){
      delete life().world.roam;N.save();return;
    }
    close();
    land=t.room?F.room(i,life().min<360||life().min>1080):F.scenery(points,NEON_STORY.cal(t.day).si);
    if(!land.free(t.x,t.y)){
      const start=region(t)<0?F.field[5]:spots[i][0];
      Object.assign(t,t.room?{x:13,y:13}:{x:start.x,y:start.y+2});
    }
    actor={x:A.mid(t.x),y:A.mid(t.y),travel:0};
    mount('town');
    root.classList.toggle('indoor',!!t.room);
    back=el(stage,'canvas','town');
    art=el(stage,'div','art');markers=[];
    if(t.room)F.furnishings.forEach((p,j)=>marker(p,p.name,()=>furniture(j),'fixture',j===4?8:43,30));
    else mountOutdoor();
    const foot=el(root,'div','bottom');
    guide=button(foot,'',guidebook,'guide');
    if(!t.room)button(foot,'原野',trails,'routes');
    button(foot,t.room?'離開':'導航',t.room?leaveRoom:guidebook,'nav');
    notice=el(root,'div','notice');notice.setAttribute('role','status');
    layout();updateTown();clock=performance.now();draw(clock);
    frame=requestAnimationFrame(animate);
    say(t.room?'點家具走近使用 · 到門口回街上':'點地面走動 · 點小地圖規劃路線');
    document.addEventListener('wos:hidden',()=>{active=false;},{signal:controller.signal});
    document.addEventListener('wos:shown',()=>{active=true;dirty=true;},{signal:controller.signal});
  }
  window.NeonAtlas={open,resume,route,points,towns,locationOf,active:()=>!!root};
})();
