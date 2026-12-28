'use strict';
// Reuse BLUU's real bed anchor and skeleton. World geometry is built once on demand.
const NightWorld={
  scenes:{room:'布嚕的房間',...sounds2},current:'room',layers:new Map(),immersive:false,
  active(){return W.nightSession&&W.zone==='bed'&&!!Brain.place&&this.current!=='room'},
  begin(k){
    this.current=this.scenes[k]?k:'room';
    if(!Stage.ok)return;
    W.dreamStage=this;
    W.weather=k==='snow'?'snow':k==='rain'?'rain':'clear';
    if(k==='room')return;
    if(!this.layers.has(k))this.layers.set(k,this.build(k))
  },
  enter(k){
    if(!Object.hasOwn(this.scenes,k))return;
    DB.setPref('world2',k);this.begin(k);
    if(Stage.ok&&k!=='room'&&(!this.active()||!W.A.sleep&&W.A.clip?.id!=='h_meditate'))this.settle();
    Sheet.close();UI.render()
  },
  back(){
    // A quiet transition to the bed skips the walk. Do the same on return,
    // keeping the home mode and the real room, never a floating bed anchor.
    if(W.zone!=='bed'||W.scene!=='home')return;
    const dest=UI.tab==='home'?window.BluuModes?.returnZone()||'living':UI.tab==='ask'?'living':this.previous;
    const zone=Object.hasOwn(ZONES,dest)?dest:'living',a=W.A;
    Brain.place=null;W.zone=zone;W.fade=W.fadeT=0;W.snap=1;
    Object.assign(a.root,{x:ZONES[zone].x,y:0,z:zone==='kitchen'?1.16:.67,yaw:0});
    Object.assign(a.loco,{on:false,W:0,v:0,feet:{},freshGround:true});
    a.clip=null;a.ft=9;a.posture='sit';POSTURE.sit(a.last);a.rig.resetSprings();
    W.shot(window.BluuRooms?.extra(zone)?BluuRooms.shot():SHOT.life);
    W.env=mixEnv({},W.wantEnv(),1);W.skyKey=''
  },
  settle(){
    // A deliberate scene choice uses a short camera cut, bypassing the long
    // walk from another room. Preserve the same bed contact offset as B.f_bed.
    if(!Stage.ok||!W.nightSession)return;
    const f=HOME.furn.bed;
    Brain.start(5,Night.relaxing?'自然呼吸':'晚安布嚕',function*(){
      const a=W.A;
      let done=false;
      const quiet=Brain.reduce||W.lowP;
      W.cut(()=>{
       W.scene='home';W.zone='bed';
       Object.assign(a.root,{x:f.x,y:f.floor,z:f.z+.14,yaw:0});
       Object.assign(a.loco,{on:false,W:0,v:0,feet:{}});a.clip=null;a.ft=9;
       a.posture=Night.relaxing?'sit2':quiet?'curl':'lie';POSTURE[a.posture](a.last);
       a.sleep=quiet&&!Night.relaxing?1:0;
       a.rig.resetSprings();
       Brain.place={x:f.x,z:f.spot[1],yaw:0};
       W.shot({w:2.9,h:2.28,lock:[f.x,Night.relaxing?.98:.78,f.z+.22],pitch:12*DEG});
       W.env=mixEnv({},W.wantEnv(),1);done=true
      });
      while(!done)yield;
      if(Night.relaxing){a.play('h_meditate');while(Night.relaxing)yield;return}
      if(!quiet){yield* a.to('curl',.92);yield* a.run('s_curl');a.sleep=1}
      else while(W.nightSession&&(Brain.reduce||W.lowP))yield;
      let prev='';
      while(W.nightSession){
        const id=pick(['s_breath','s_breath','s_ear','s_paw','s_turn'].filter(q=>q!==prev||q==='s_breath'));
        prev=id;yield* a.to(CLIPS[id].base,.72);a.sleep=1;yield* a.run(id,{fade:.9})
      }
    }(),{force:1})
  },
  draw(list,env){
   const k=this.current,f=HOME.furn.bed,scene=this.layers.get(k);
   if(!scene)return;
   const t=Life.reduced()?0:W.time;
   env.wins=[];env.lamps=[{p:[f.x-1,1.4,f.z+.8],c:[.92,.67,.45],r:2.3},{p:[f.x+1.6,1.8,f.z-.4],c:[.46,.65,.98],r:2.1}];
   env.top=scene.sky;env.mid=scene.mid;env.stars=k==='rain'?0:1;env.cloud=.36;
   for(const el of scene.draw){
     const [x,y,z,r,scale]=el.move?el.move(t):[0,0,0];
     list.push({m:el.mesh,w:M.trs([f.x+x,y,f.z+z],r||Q.id(),scale||1),cast:el.light?0:1,bump:.15})
   }
  },
  build(k){
   const rand=seeded(552),draw=[];
   const layer=(f,move,light=false)=>draw.push({mesh:mk(f),move,light});
   const gold='#ffe4a2',milk='#f8f6ef',blue='#accce7',brass='#d9a773';
   const sky=k==='sea'? [.065,.16,.24]:[.116,.112,.235],mid=k==='sea'?[.17,.39,.52]:[.26,.31,.51];
   const roll=(g,x,y,z,s,c=milk)=>{
    for(const [a,b,r] of [[-.4,-.07,.26],[.30,-.02,.36],[0,.088,.396],[-.22,.05,.32],[.50,-.11,.20]])
      g.ball([x+a*s,y+b*s,z],[r*s,r*s*.8,r*s],c,{seg:14,sheen:1})
   };
   const pine=(g,x,z,s,winter)=>{
     g.cyl([x,.39*s,z],.095*s,.084*s,.93*s,.02,'#755054',{seg:8});
     for(let i=0;i<3;i++){
       const r=(.47-.078*i)*s,y=(.73+i*.33)*s;
       g.cyl([x,y,z],r,.04*s,s*.82,.105*s,winter?'#537588':i%2?'#6eab8d':'#427f79',{seg:12});
       if(winter)g.cyl([x,y+.125*s,z],r*.94,.027*s,s*.65,.092*s,milk,{seg:14})
     }
   };
   const lamp=(g,x,y,z,s)=>{
     g.group([x,y,z],[0,0,0],u=>{
      u.cyl([0,.035,0],.146,.15,.07,.02,brass);
      u.cyl([0,.224,0],.11,.11,.35,.025,'#ffdc97',{emi:.86,seg:14});
      for(const d of [-1,1])u.cyl([d*.124,.218,0],.014,.014,.36,.006,brass,{seg:8});
      u.cyl([0,.438,0],.167,.083,.10,.02,brass);
      u.torus([0,.526,0],.066,.014,brass,{rot:[90,0,0]})
     },s)
   };
   // Soft mattress top exactly at bed.floor, no duplicate cushion beneath the paws.
   layer(g=>{
    const c={rain:'#b1c6e5',train:'#d48275',snow:'#ca8883',cloud:'#dfd7f5',forest:'#93c5ac',sea:'#8fcdda'}[k];
    g.box([0,.064,0],[2.42,.197,1.97],.093,c,{sheen:1});
    g.box([0,.119,0],[2.26,.088,1.83],.04,'#f8e7d8',{sheen:1});
    g.box([0,.131,0],[2.19,.066,1.77],.026,'#ffeedc');
    for(let i=-8;i<=8;i++)g.box([i*.121,.044,.986],[.062,.009,.006],.002,milk,{seg:1});
    for(const s of [-1,1])g.box([s*.82,.266,-.669],[.54,.265,.33],.119,s===1?blue:'#f7dcc7',{rot:[-17,9*s,0],sheen:1});
   });
   // A deep sky of tiny solid stars, placed behind the whole set.
   layer(g=>{
    for(let i=0;i<85;i++){
      const a=(rand()-.5)*3.75,d=5.8+rand()*1.6;
      g.ball([Math.sin(a)*d,.4+3.5*rand(),-Math.cos(a)*d],.009+rand()*.024,i%5?milk:gold,{emi:.87,seg:6})
    }
    if(!['rain','sea'].includes(k))g.ball([1.38,1.62,-4.58],.343,gold,{emi:.86,seg:36})
   },null,true);
   if(['rain','snow','train'].includes(k)){
    const train=k==='train',snow=k==='snow';
    layer(g=>{
      const wood=train?'#915151':snow?'#ba805e':'#7192b0';
      for(let i=0;i<16;i++)
       g.box([0,-.106,3.5-i*.42],[14,.14,.415],.022,i%2?'#bf846a':'#d59a71',{seg:1});
      g.box([0,.23,-1.62],[14,.65,.14],.045,wood);
      g.box([0,.56,-1.54],[14,.11,.28],.03,train?brass:'#edcb9e');
      g.box([0,2.98,-1.6],[14,1,.19],.045,wood);
      for(let i=-2;i<=2;i++){
        const x=i*3.6;
        g.box([x+1.8,1.52,-1.65],[.35,2.24,.18],.077,wood);
        const c=train?'#ffd399':'#efd0a6';
        for(const d of [-1,1]){
         g.box([x+d*1.581,1.52,-1.565],[.1,2.03,.12],.03,c);
         g.box([x,1.508+d*.934,-1.565],[3.22,.081,.129],.026,c)
        }
        if(!train){
          for(const d of [-1,1])g.box([x+d*.647,1.44,-1.607],[.049,1.88,.068],.016,c);
          g.box([x,1.82,-1.607],[3.23,.048,.08],.016,c)
        }
      }
      for(const s of [-1,1]){
       if(train){
        g.box([s*1.48,.425,.03],[.53,.9,2.17],.207,'#544e7b');
        g.box([s*1.48,.833,.03],[.55,.145,2.15],.071,'#8074a4');
        for(let i=0;i<4;i++)g.ball([s*1.47,.91,-.68+i*.36],.041,brass)
       }else {
        for(let i=0;i<6;i++)g.box([s*(1.52+.068*i),1.48,-1.373],[.13,2.38-.04*i,.12],.055,i%2?'#e2a897':'#efbba1',{rot:[0,0,s*2]});
        g.box([s*1.686,1.02,-1.347],[.452,.122,.21],.054,brass)
       }
      }
      lamp(g,-1.22,.625,-1.456,.9);
      if(snow){
       g.box([1.46,.263,.4],[.65,.588,.66],.116,'#a9664e');
       lamp(g,1.41,.56,.32,1.15)
      }else{
       // Ceramic cup with a hot drink on the sill.
       g.cyl([1.21,.735,-1.457],.092,.12,.218,.02,'#f1b099');
       g.cyl([1.21,.842,-1.457],.095,.095,.01,.003,'#ab5942');
       g.torus([1.34,.744,-1.457],.078,.015,'#ffc2a3',{rot:[90,0,0]})
      }
    });
    if(train){
      const city=mk(g=>{
       for(let i=0;i<23;i++){
        const x=i*.47-5.4,h=.4+rand()*1;
        g.box([x,h*.5,-3.7],[.48,h,.55],.03,i%2?'#4c6085':'#6774a0',{seg:1});
        for(let j=0;j<4;j++)for(let l=-1;l<=1;l++)if(rand()<.5)
          g.box([x+.119*l,h-.14-j*.159,-3.419],[.059,.081,.02],.006,gold,{seg:1,emi:.79})
       }
      });
      for(let i=-1;i<=1;i++)draw.push({mesh:city,move:t=>[10.81*i+(t*.39)%10.81,0,0],light:true})
    }else layer(g=>{
      for(let i=0;i<14;i++)pine(g,(i-6.5)*.79,-2.45-rand()*2,.43+rand()*.89,snow);
      if(snow)g.box([0,.16,-3.11],[12,.497,2.12],.22,milk)
    });
    if(!train){
     const weather=mk(g=>{
      for(let i=0;i<94;i++){
       const x=(rand()-.5)*9,y=rand()*3.2,z=-1.7-rand()*.9;
       if(snow)g.ball([x,y,z],.012+.023*rand(),milk,{seg:6,emi:.56});
       else g.cap([x,y,z],[x+.025,y+.123,z],.006,.004,'#b3daff',{seg:5,emi:.45})
      }
     });
     for(let i=0;i<=1;i++)draw.push({mesh:weather,move:t=>[snow?.14*Math.sin(t*.45):0,3.2*i-(t*(snow?.24:2.42))%3.2,0],light:true})
    }
   }
   if(k==='forest'){
    layer(g=>{
     g.box([0,-.35,0],[16,.65,13],.233,'#709785');
     for(let i=0;i<22;i++){
      const x=(i-10)*.65;
      pine(g,x,-1.84-rand()*2.5,1.15+rand()*1.21,false)
     }
     for(let i=0;i<52;i++){
       const x=(rand()-.5)*7,z=(rand()-.62)*5;
       if(Math.abs(x)<1.34&&Math.abs(z)<1.71)continue;
       g.ball([x,.01,z],[.31,.24*rand()+.09,.34],['#69a792','#92b37c','#647e79'][i%3],{seg:10})
     }
     for(const [x,z,s] of [[1.32,.64,1],[-1.43,-.29,1.3],[1.62,.72,.64],[-1.22,-.13,.71],[-1.64,.87,.73]]){
       g.group([x,0,z],[0,0,0],u=>{
        u.cyl([0,.166,0],.117,.092,.344,.046,milk);
        u.ball([0,.331,0],[.241,.161,.234],'#f38c75',{emi:.088});
        for(let i=0;i<6;i++){
          const a=i*TAU/6;
          u.ball([.142*Math.cos(a),.453,.137*Math.sin(a)],[.044,.018,.035],milk,{seg:8})
        }
       },s)
     }
     lamp(g,-1.37,0,.59,1.23);
     g.tube([[-2.12,2.36,-1.4],[-1.25,1.95,-1.4],[0,1.83,-1.4],[1.25,1.95,-1.4],[2.12,2.36,-1.4]],.01,brass);
     for(let i=-6;i<=6;i++)g.ball([i*.322,1.77+.0037*i*i*3,-1.393],[.046,.08,.046],i%2?milk:gold,{emi:1.1,seg:10})
    });
    for(let n=0;n<3;n++)layer(g=>{
     for(let i=0;i<14;i++){
      const x=(rand()-.5)*5,y=rand()*1.96+.12;
      g.ball([x,y,Math.abs(x)>.9?rand()*1.6-.9:-1.29],.018+rand()*.015,'#fff5aa',{emi:1.28,seg:7})
     }
    },t=>[.164*Math.sin(.74*t+n),.14*Math.cos(t*.79+2*n),0],true)
   }
   if(k==='sea'){
    layer(g=>{
     g.box([0,-.587,0],[24,1,26],.44,'#386694');
     for(let i=-8;i<9;i++){
      const z=-3+(i%2);
      g.tube([[i*.37,-.16,z],[i*.37+.09,.168,z],[i*.37-.09,.42,z],[i*.37+.06,.68+rand()*.31,z]],.043,i%3?'#76c4bc':'#779fc4',{sm:3,seg:7})
     }
     for(const s of [-1,1])for(let j=0;j<3;j++){
      const x=s*(1.38+.21*j),z=.31-j*.5;
      g.ball([x,.018,z],[.28,.27,.31],j%2?blue:'#8583ad',{seg:12});
      g.cap([x,.06,z],[x,.73+j*.13,z],.064,.027,'#ef958f');
      for(let m=0;m<3;m++){
       const h=.26+.124*m,d=m%2?1:-1;
       g.tube([[x,h,z],[x+.162*d,h+.094,z],[x+.168*d,h+.241,z]],.035,'#f6aba5',{seg:9,sm:3})
      }
     }
    });
    for(let j=0;j<4;j++)layer(g=>{
      for(let i=0;i<10;i++){
       const s=(rand()-.5)*6.3;
       g.torus([s,rand()*2.63,-1.23-rand()*.47],rand()*.053+.022,.004,'#b6e6fb',{rot:[90,0,0],emi:.42,sr:12,sc:5})
      }
    },t=>[.092*Math.sin(.8*t+j),((t*.176+j*.63)%2.63)-1.34,0],true);
    for(let j=0;j<5;j++)layer(g=>{
     const c=['#f9ba78','#fcd58b','#b499e8','#ff999a','#8cceec'][j];
     g.ball([0,0,0],[.182,.095,.079],c,{emi:.21,seg:12});
     g.ball([.11,.024,.061],.018,'#2d4058',{seg:7});
     for(let s of [-1,1])g.ball([-.195,.035*s,0],[.089,.031,.034],c,{rot:[0,0,-s*35],seg:9});
     g.ball([0,-.028,.076],[.063,.023,.014],milk,{rot:[0,0,18],seg:8})
    },t=>[(t*(.241+.011*j)+j*1.32)%7-3.5,.892+.207*j+.091*Math.sin(t+j),-1.622-j*.246,Q.z(.107*Math.sin(1.42*t+j))])
   }
   if(k==='cloud'){
    layer(g=>{
     g.ball([0,-.293,0],[1.67,.345,1.34],milk);
     for(let i=0;i<17;i++)g.ball([1.344*Math.sin(i*TAU/17),-.14,1.061*Math.cos(i*TAU/17)],[.422,.326,.431],i%3?milk:'#ede9ff',{seg:15});
     for(let i=0;i<18;i++)roll(g,(rand()-.5)*11,-.611+rand()*.582,-1.63-rand()*2.97,1.29+rand(),i%2?'#bfbce5':'#a9badf')
    });
    for(let i=0;i<4;i++)layer(g=>roll(g,0,0,0,.66+.196*i,i%2?'#e7dbff':'#f9edfd'),t=>[(i%2?-1:1)*(1.642+.343*Math.sin(t*.19+i)),.67+.29*i+.146*Math.sin(i+t*.34),-1.16-i*.818]);
    for(let i=-2;i<=2;i++)layer(g=>{
      const y=1.38+.18*(2-Math.abs(i));
      g.tube([[0,5,0],[0,y,0]],.005,'#f5d6a0',{seg:6,sm:1});
      for(let s=0;s<5;s++){
       const a=s*TAU/5;
       g.ball([.064*Math.sin(a),y+.064*Math.cos(a),0],[.055,.091,.052],gold,{emi:.62,rot:[0,0,-s*72],seg:11})
      }
    },t=>[i*.66+.084*Math.cos(t*.63+i),.056*Math.sin(t*.49+i),-1.51])
   }
   return {draw,sky,mid}
  }
};

ACTS.dreamScene=()=>Sheet.open({title:'選擇睡眠場景',body:()=>h`<div class="worldChoices">
 ${Object.entries(NightWorld.scenes).map(([k,n],i)=>h`<button class="worldChoice ${k}" data-a="worldChoice:${k}" aria-pressed="${String(k===NightWorld.current)}">${ic(['home','rain','drop','sun','moon','snow','dusk'][i])}${n}</button>`)}
 </div><p class="note prompt">場景與音景分開選，切換不影響計時</p>`});
ACTS.worldChoice=k=>NightWorld.enter(k);
ACTS.dreamExpand=()=>{
 NightWorld.immersive=!NightWorld.immersive;
 document.body.classList.toggle('nightFull',NightWorld.immersive);
 Life.scene();requestAnimationFrame(Stage.size)
};
addEventListener('keydown',e=>{if(e.key==='Escape'&&NightWorld.immersive&&!Sheet.st.length)ACTS.dreamExpand()});
NightWorld.controls=()=>Life.noGL?'':h`<div class="dreamTools">
 ${btn('dreamScene',NightWorld.scenes[NightWorld.current],'s sm','moon')}
 ${icoBtn('dreamExpand',NightWorld.immersive?'x':'expand',NightWorld.immersive?'收起場景':'展開場景')}
 </div>`;
