// 六區共用一張步行地圖。存下已抵達的格子，鏡頭和未走完的路線留在畫面中。
(() => {
  'use strict';
  const B=NeonBlocks,{T,W,H}=B;
  const mid=i=>i*T+T/2;
  const clamp=(n,min,max)=>Math.min(Math.max(n,min),max);
  const labels=['綠帶','中心','學院','舊巷','海堤','星港'];
  const arrows={arrowright:[1,0],arrowleft:[-1,0],arrowup:[0,-1],arrowdown:[0,1],w:[0,-1],a:[-1,0],s:[0,1],d:[1,0]};
  const view={w:48,h:82,T:{s:.31,cx:64,cy:128,ox:24,oy:41}};
  function el(parent,tag,cls,text){
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text)e.textContent=text;
    if(parent)parent.append(e);
    return e;
  }
  function button(parent,cls,name,run){
    const b=el(parent,'button',cls,name);
    b.type='button';b.onclick=run;return b;
  }
  function mount(did,change){
    const N=window.NNC,V=window.NEON_VENUES,l=N.life(),model=B.city(V.all());
    const world=l.world,old=world.street,initial=model.centres[did];
    const valid=old&&Number.isInteger(old.x)&&Number.isInteger(old.y)&&B.free(old.x,old.y)&&B.zone(old.x,old.y)===did;
    const pos=world.street=valid?old:{x:initial.x,y:initial.y+3,dir:'S',steps:0};
    if(!Number.isInteger(pos.steps)||pos.steps<0||pos.steps>=6)pos.steps=0;
    const root=el(null,'div','nv-street');
    const cv=el(root,'canvas','nb-street'),g=cv.getContext('2d');
    const hot=el(root,'div','nv-st-hot');
    const controls=el(root,'div','nb-controls');
    const index=button(controls,'nb-index','地點',()=>showPanel(!panelOpen));
    const district=button(controls,'nb-map','六區步行',()=>showMap(board.hidden));
    const board=el(root,'div','nb-board');
    board.hidden=true;
    const tools=el(root,'div','nb-tools');
    const halt=button(root,'nb-halt','停止行走',stop);
    halt.hidden=true;
    const st=root._st={cam:0,cy:0,area:did,actor:{x:mid(pos.x),y:mid(pos.y)},zoom:1};
    const hero=st.actor,cache=new Map(),actors=new Map(),tags=new Map(),people=[];
    let panelOpen=false,drag=null,path=[],then=null,centering=false,walked=0,last=0,raf=0,dirty=true,stamp='',tint='';
    let dayPhase,season,night,now=0,held='',suppress=false,still=N.reduced();
    const abort=new AbortController();
    const addresses=id=>model.addresses.get(st.area+'/'+id);
    const panel=()=>root.parentNode?.querySelector('.dv-panel');
    const stopKeys=()=>{held='';};
    function showPanel(open){
      panelOpen=open;
      const div=panel();
      if(div)div.hidden=!open;
      if(open){showMap(false);stopKeys();}
      index.setAttribute('aria-expanded',String(open));index.textContent=open?'收起地點':'地點清單';
    }
    function showMap(open){
      board.hidden=!open;
      if(open){showPanel(false);stopKeys();}
      district.setAttribute('aria-expanded',String(open));
    }
    for(const [i,d] of B.districts.entries()){
      const b=button(board,'nb-zone',labels[i],()=>{
        const goal=model.centres[d];
        showMap(false);go(goal.x,goal.y+3);
      });
      b.dataset.did=d;b.title=N.districtName(d);
    }
    const compass=el(board,'small','','點選街區，沿路步行前往');
    for(const [caption,title,f] of [['＋','放大',1.2],['−','縮小',1/1.2],['◎','回到人物',0]]){
      const b=button(tools,'',caption,()=>{
        st.zoom=f?clamp(st.zoom*f,.62,1.8):1;
        layout();
      });
      b.setAttribute('aria-label',title);
    }
    function mark(){
      const {x,y}=pos;
      for(const b of board.querySelectorAll('button'))b.setAttribute('aria-current',String(b.dataset.did===st.area));
      compass.textContent=N.districtName(st.area)+'　·　'+x+', '+y+'　·　點選街區步行前往';
    }
    function changeArea(next){
      st.area=next;
      l.loc='district:'+next;
      N.log('步行抵達'+N.districtName(next));
      N.save();N.hud();showPanel(false);change(next);
      makeTags();mark();
    }
    function makeTags(){
      tags.clear();hot.replaceChildren();
      for(const v of V.list(st.area)){
        const lot=addresses(v.id);
        if(!lot)continue;
        const b=button(hot,'nv-st-b','',e=>{
          if(suppress&&e.detail)return;
          enter(v);
        });
        b.dataset.vid=v.id;b.tabIndex=-1;b.setAttribute('aria-hidden','true');
        el(b,'i','nv-st-tag',v.n);tags.set(lot,b);
      }
      refreshTags();positionTags();
    }
    function refreshTags(){
      for(const [lot,b] of tags){
        b.classList.toggle('shut',!V.isOpen(lot.v));
        b.classList.toggle('has-story',!!window.NEON_STORY?.venueMark?.(lot.did,lot.id));
      }
    }
    function positionTags(){
      for(const [lot,b] of tags){
        const k=st.k;
        Object.assign(b.style,{left:(lot.left+25)*k+'px',top:(lot.top+25)*k+'px',width:158*k+'px',height:130*k+'px'});
      }
    }
    function enter(v){
      if(!V.isOpen(v)){V.open(v.did,v.id);return;}
      const p=model.addresses.get(v.did+'/'+v.id);
      if(!p)return;
      const restoreList=panelOpen;
      showPanel(false);showMap(false);
      go(p.x,p.y,()=>{
        V.open(v.did,v.id);
        if(restoreList)showPanel(true);
      });
    }
    function layout(){
      const w=root.clientWidth,h=root.clientHeight;
      if(!w||!h)return;
      // 橫放的手機先扣掉狀態列和底部快捷鍵，讓鏡頭容得下完整招牌。
      const hud=document.getElementById('hud').getBoundingClientRect();
      const dock=document.getElementById('dock').getBoundingClientRect();
      const floor=dock.top>hud.bottom?dock.top:h-68;
      const room=h<=500?(floor-hud.bottom-38)/191:h/354;
      const k=st.k=clamp(Math.min(w/313,room),.84,2.78)*st.zoom;
      st.base=h<=500?clamp((floor-10)/h,.68,.8):.73;
      st.vw=cv.width=Math.ceil(w/k);st.vh=cv.height=Math.ceil(h/k);
      cv.style.width=cv.width*k+'px';cv.style.height=cv.height*k+'px';
      g.imageSmoothingEnabled=false;
      root.parentNode.style.setProperty('--nb-top',Math.max(52,hud.bottom+7)+'px');
      positionTags();follow(true);
    }
    function pan(x,y){
      st.cam=clamp(x,-32,B.width*T-st.vw+32);
      st.cy=clamp(y,-72,B.height*T-st.vh+94);dirty=true;
    }
    function follow(reset=false){
      const {cam,cy,vw,vh}=st;
      if(reset||centering){
        const x=hero.x-vw*.5,y=hero.y-vh*(pos.y%15>=12?st.base:.64);
        const snap=reset||still||Math.abs(x-cam)+Math.abs(y-cy)<1;
        pan(snap?x:cam+.22*(x-cam),snap?y:cy+.22*(y-cy));
        if(snap||cam===st.cam&&cy===st.cy)centering=false;
      }else pan(hero.x-clamp(hero.x-cam,vw*.34,vw*.66),
        hero.y-clamp(hero.y-cy,vh*.43,vh*st.base));
    }
    function stop(){
      path=[];then=null;centering=false;halt.hidden=true;
      hero.x=mid(pos.x);hero.y=mid(pos.y);stopKeys();dirty=true;
      mark();N.save();
    }
    function advance(){
      const p=path.shift();
      hero.x=mid(p.x);hero.y=mid(p.y);
      Object.assign(pos,p);
      if(++pos.steps===6){
        pos.steps=0;N.pass(2);N.hud();N.save();
      }
      const next=B.zone(p.x,p.y);
      if(next!==st.area)changeArea(next);
    }
    function arrive(){
      const run=then;then=null;halt.hidden=true;
      centering=pos.y%15===13&&!held&&!run;
      follow();mark();N.save();dirty=true;
      if(run)run();
    }
    function go(x,y,run=null){
      if(V.active()||window.__nncHold||N.screen()!=='city')return;
      const route=NeonAtlas.route(B.free,pos.x,pos.y,x,y,B.width);
      if(!route){N.toast('請點人行道、街口或店門');return;}
      centering=false;path=route;then=run;dirty=true;
      if(still)while(path.length)advance();
      halt.hidden=path.length<4;
      if(!path.length)arrive();
    }
    function drive(dt){
      if(!path.length&&held){
        const [dx,dy]=arrows[held];
        if(B.free(pos.x+dx,pos.y+dy))go(pos.x+dx,pos.y+dy);
      }
      if(!path.length){if(centering)follow();return;}
      const p=path[0],dx=mid(p.x)-hero.x,dy=mid(p.y)-hero.y,d=Math.hypot(dx,dy);
      const distance=Math.min(d,dt*(path.length>18?.33:.205));
      walked+=distance;
      if(d<=distance){
        advance();
        if(!path.length)arrive();
      }else{hero.x+=dx*distance/d;hero.y+=dy*distance/d;}
      follow();
    }
    function pick(e){
      const r=cv.getBoundingClientRect();
      const x=Math.floor(((e.clientX-r.left)/st.k+st.cam)/T),y=Math.floor(((e.clientY-r.top)/st.k+st.cy)/T);
      if(x<0||x>=B.width||y<0||y>=B.height)return;
      const lot=model.lots[Math.floor(y*T/H)*15+Math.floor(x*T/W)];
      if(lot?.v&&!B.free(x,y))enter(lot.v);
      else go(x,y);
    }
    root.onpointerdown=e=>{
      if(e.button!==0||(!e.target.closest('.nv-st-b')&&e.target!==cv&&e.target!==root))return;
      const node=e.target.closest('.nv-st-b')||cv;
      if(node.hasPointerCapture&&e.isTrusted)node.setPointerCapture(e.pointerId);
      suppress=false;drag={x:e.clientX,y:e.clientY,cam:st.cam,cy:st.cy,id:e.pointerId,button:node!==cv};
    };
    root.onpointermove=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!suppress&&Math.abs(dx)+Math.abs(dy)<6)return;
      suppress=true;centering=false;root.classList.add('dragging');
      pan(drag.cam-dx/st.k,drag.cy-dy/st.k);
    };
    root.onpointerup=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      if(!suppress&&!drag.button){
        if(!board.hidden||panelOpen){showMap(false);showPanel(false);}
        else pick(e);
      }
      drag=null;root.classList.remove('dragging');
    };
    root.onpointercancel=()=>{drag=null;suppress=true;root.classList.remove('dragging');};
    function paused(){
      return document.hidden||N.life()!==l||N.busy()||V.active()||window.NeonUI?.isOpen()||root.parentNode?.hidden;
    }
    function key(e){
      if(!root.isConnected||paused()||e.ctrlKey||e.altKey||e.metaKey||e.target.matches?.('input,select,textarea'))return;
      if(e.key==='Escape'){
        if(panelOpen||!board.hidden){showMap(false);showPanel(false);}
        else stop();
        return;
      }
      const k=e.key.toLowerCase();
      if(!Object.hasOwn(arrows,k))return;
      e.preventDefault();
      if(e.repeat&&!still)return;
      stop();showMap(false);showPanel(false);
      if(!still)held=k;
      const [dx,dy]=arrows[k];
      if(B.free(pos.x+dx,pos.y+dy))go(pos.x+dx,pos.y+dy);
    }
    document.addEventListener('keydown',key,{signal:abort.signal});
    document.addEventListener('keyup',e=>{if(held===e.key.toLowerCase())stopKeys();},{signal:abort.signal});
    window.addEventListener('blur',stopKeys,{signal:abort.signal});
    function redrawTime(){
      const weather=l.weather,h=l.min/60;
      night=h>=18.5||h<6;
      season=NEON_STORY.cal(l.day).si;
      dayPhase=night?'#19173d8f':h<7||h>=17?'#fe76462e':'';
      const next=[season,night,l.min,weather,l.day].join('.');
      if(stamp===next)return;
      stamp=next;refreshTags();dirty=true;
      tint=weather==='rain'?'#26376144':weather==='fog'?'#e0f4fa5c':'';
    }
    function tile(lot){
      const open=!lot.v||V.isOpen(lot.v);
      const key=[lot.seed,season,night,open].join('.');
      if(!cache.has(key)){
        if(cache.size>=45)cache.delete(cache.keys().next().value);
        cache.set(key,B.paint(lot,season,night,open));
      }
      return cache.get(key);
    }
    function glow(x,y,r,color){
      const grad=g.createRadialGradient(x,y,1,x,y,r);
      grad.addColorStop(0,color);grad.addColorStop(1,'transparent');
      g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);
    }
    function light(lot){
      const {left:x,top:y,v,kind}=lot;
      if(lot.clock){
        const c=lot.clock;
        for(const [period,len] of [[720,.47],[60,.78]]){
          const angle=l.min*2*Math.PI/period;
          g.fillStyle='#282747';
          for(let i=0;i<c.r*len;i++)g.fillRect(x+c.x+Math.round(i*Math.sin(angle)),y+c.y-Math.round(i*Math.cos(angle)),2,2);
        }
      }
      if(night){
        g.globalCompositeOperation='lighter';
        glow(x+185,y+129,39,'#ffb04bcd');
        glow(x+184,y+165,31,'#ffb75b57');
        if(v&&V.isOpen(v)){
          // 夜色疊好後再補回燈箱與發光招牌的像素，留住字形、明暗和底色。
          const art=tile(lot);
          const illuminate=(u,b,w,h,strength)=>{
            g.globalAlpha=strength;
            g.drawImage(art,u,b,w,h,x+u,y+b,w,h);
          };
          if(lot.did==='harbor')illuminate(25,25,158,51,.47);
          if(kind==='holo')illuminate(77,30,54,50,.37);
          if(kind==='market')illuminate(18,19,172,125,.25);
          else if(!['light','wheel','clock','boat','pier','dog','shore','hoop','holo','fountain'].includes(kind)){
            illuminate(33,78,142,18,.44);
            illuminate(37,110,134,36,.16);
          }
          g.globalAlpha=1;
          glow(x+104,y+124,62,'#ffba553d');
          glow(x+104,y+86,58,B.themes[lot.did][7]+'42');
          for(const a of [x+53,x+146])glow(a,y+121,25,'#ffa75065');
        }
        if(kind==='market')for(let i=0;i<8;i++)glow(x+26+i*22,y+29+Math.round(12*Math.sin(i*.45)),22,'#ff672dad');
        if(kind==='holo')glow(x+104,y+57,65,'#4aeaffe0');
        if(kind==='clock' || kind==='terminal')glow(x+104,y+52,42,'#ffc05899');
        if(lot.did==='harbor'&&v)glow(x+104,y+52,76,'#fc57b237');
        if(kind==='light')glow(x+104,y+34,64,'#ffce7aee');
        g.globalCompositeOperation='source-over';
      }
      if(l.weather==='rain'){
        g.save();
        const planks=lot.did==='seawall',art=tile(lot);
        // 木板縫隙留下細碎高光，柏油路的反射隨雨滴擾動。
        g.globalAlpha=planks?.16:night?.34:.17;
        for(let i=0;i<(planks?8:14);i++){
          const dx=Math.floor(4*Math.sin(now/270+i*8));
          const u=31+Math.floor(12*Math.sin(i*14+lot.seed));
          const w=137-((lot.seed+i*7)%28);
          g.drawImage(art,u,143-i*(planks?12:8),w,2,x+u+dx,y+195+(planks?6:3)*i,w,planks?1:2);
        }
        g.restore();
      }
      if(still)return;
      if(lot.did==='seawall'&&(!v||['shore','light','boat','wheel','pier'].includes(kind))){
        g.fillStyle='#c2ffffae';
        for(let i=0;i<10;i++){
          const u=24+(lot.seed+i*47)%154;
          const w=Math.round(4+4*Math.sin(i*14+now/420));
          g.fillRect(x+u,y+53+(i*11)%38,w,1);
        }
      }
      if(kind==='stage'&&V.isOpen(v)){
        for(let i=0;i<5;i++){
          const h=Math.round(3+8*(1+Math.sin(i*2+now/240)));
          g.fillStyle=i%2?'#6cf4f7':'#e5abff';
          g.fillRect(x+54+i*22,y+67-h,2,h);
        }
      }
      if(kind==='light'&&night){
        g.fillStyle='#fff0af36';
        g.beginPath();g.moveTo(x+104,y+34);g.lineTo(x+235,y+48+20*Math.sin(now/1300));g.lineTo(x+235,y+68+20*Math.sin(now/1300));g.fill();
      }
      if(kind==='holo'||kind==='fountain'||kind==='wheel'){
        g.fillStyle=kind==='wheel'?'#fff384':'#bdffff';
        for(let i=0;i<14;i++){
          const a=now/1400+i*.45;
          const dx=kind==='wheel'?52*Math.cos(a):39*Math.sin(a*3.4);
          const dy=kind==='wheel'?52*Math.sin(a)+74:115-((now*.024+i*23)%69);
          g.fillRect(x+104+Math.round(dx),y+Math.round(dy),2,3);
        }
      }
    }
    function passerby(){
      // 行人使用獨立外觀，不複製在店內值班的角色。
      const outfits=[
        ['#65465a','airyClassic','medium','#ffd365'],['#4d4a75','centerPart','short','#77ccc9'],
        ['#b75563','frMintBoy','bkLob','#f491ac'],['#706542','frPrinceCenter','short','#b0afff']
      ];
      for(const [i,[hair,hairFront,hairBack,topC]] of outfits.entries()){
        const look=N.residentLook({hair,hairFront,hairBack,topC,top:'tee',bottom:'jeans',bottomC:'#465578'});
        people.push({look,i});
      }
    }
    function person(x,y,dir,f,who=null){
      const key=(who?who.i:'player')+dir+f;
      if(!actors.has(key)){
        const look=who?who.look:N.look();
        const sp=N.frame(dir==='idle'?'idle':'walk',view,f,dir==='idle'?'S':dir,'smile',look)||N.doll(look,view,'smile');
        actors.set(key,sp);
      }
      const sp=actors.get(key),size=who?48:59,w=who?29:36;
      g.fillStyle='#211e414d';g.fillRect(x-10,y-2,21,4);g.fillRect(x-7,y-3,15,6);
      g.drawImage(sp,x-(w>>1),y-size,w,size+1);
      if(!who){
        const top=y-size-8;
        g.fillStyle='#212247';g.fillRect(x-5,top-1,11,5);g.fillRect(x-2,top+4,5,3);
        g.fillStyle='#fff53f';g.fillRect(x-4,top,9,3);g.fillRect(x-1,top+3,3,3);
      }
    }
    function draw(){
      const left=Math.round(st.cam),top=Math.round(st.cy),{vw,vh}=st;
      const visible=[];
      g.setTransform(1,0,0,1,-left,-top);
      g.fillStyle='#295a82';g.fillRect(left,top,vw,vh);
      for(let i=0;i<vh;i+=6){
        g.fillStyle='#a1f3ff38';
        for(let j=i%57;j<vw;j+=51)g.fillRect(left+j,top+i,11,1);
      }
      for(const lot of model.lots){
        if(lot.left+W<left||lot.left>left+vw||lot.top+H<top||lot.top>top+vh)continue;
        visible.push(lot);g.drawImage(tile(lot),lot.left,lot.top);
      }
      if(dayPhase){g.fillStyle=dayPhase;g.fillRect(left,top,vw,vh);}
      if(tint){g.fillStyle=tint;g.fillRect(left,top,vw,vh);}
      for(const lot of visible)light(lot);
      for(let j=0;j<path.length;j+=2){
        const x=mid(path[j].x),y=mid(path[j].y);
        g.fillStyle='#3d3052';g.fillRect(x-2,y-2,5,5);g.fillStyle='#fff473';g.fillRect(x-1,y-1,3,3);
      }
      const figures=[];
      for(let row=Math.floor(top/H);row<=Math.floor((top+vh+44)/H);row++){
        if(row<0||row>=6)continue;
        for(let n=0;n<6;n++){
          const sign=(row+n)%2?1:-1;
          const x=Math.floor((n*520+row*354+5200+sign*walkedTime*(.016+n%3*.005))%(15*W));
          if(x<left-28||x>left+vw+28)continue;
          figures.push({x,y:row*H+(sign===1?185:226),dir:sign===1?'E':'W',f:still?0:Math.floor(walkedTime/165+n)%8,who:people[(row+n)%4]});
        }
      }
      figures.push({x:Math.round(hero.x),y:Math.round(hero.y),dir:path[0]?.dir||'idle',f:path.length?Math.floor(walked/5)%8:0});
      figures.sort((a,b)=>a.y-b.y);
      for(const p of figures)person(p.x,p.y,p.dir,p.f,p.who);
      if(!still){
        window.NEON_STORY?.fx?.(g,left,vw,top,vh,now);
        if(l.weather==='rain'){
          g.fillStyle='#e0f5ff92';
          for(let j=0;j<vw/3;j++)g.fillRect(left+(j*277)%vw,top+Math.floor((j*127+now*.3)%vh),1,6);
        }
      }
      hot.style.transform='translate3d('+(-left*st.k)+'px,'+(-top*st.k)+'px,0)';
      dirty=false;
    }
    let walkedTime=0;
    function frame(time){
      if(!root.isConnected){destroy();return;}
      raf=requestAnimationFrame(frame);
      if(paused()){last=time;stopKeys();return;}
      const dt=Math.min(70,time-last);
      if(!dirty&&dt<(path.length||held?15:47))return;
      last=time;still=N.reduced();now=still?0:time;
      redrawTime();
      if(!drag&&!panelOpen&&board.hidden)drive(dt);
      if(!still)walkedTime+=dt;
      if(dirty||!still)draw();
    }
    const obs=new ResizeObserver(layout);
    function destroy(){
      cancelAnimationFrame(raf);abort.abort();obs.disconnect();cache.clear();actors.clear();
    }
    function resume(){
      stop();follow(true);showPanel(false);showMap(false);
    }
    function atDoor(v){
      if(v.did!==st.area)return;
      const lot=addresses(v.id);
      if(!lot||pos.x===lot.x&&pos.y===lot.y)return;
      Object.assign(pos,{x:lot.x,y:lot.y,dir:'S'});
      stop();follow(true);
    }
    function locate(id){
      const lot=addresses(id);
      if(!lot)return;
      Object.assign(pos,{x:lot.x,y:lot.y+1,dir:'S'});
      stop();follow(true);showPanel(true);
    }
    function start(open=false){
      change(did);layout();makeTags();mark();passerby();showPanel(open);
      obs.observe(root);obs.observe(document.getElementById('hud'));
      redrawTime();draw();raf=requestAnimationFrame(frame);
    }
    root.city={start,enter,locate,destroy,resume,atDoor,isOpen:()=>panelOpen};
    return root;
  }
  window.NeonStreets={mount};
})();
