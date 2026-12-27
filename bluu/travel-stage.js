'use strict';
/* The same skinned dog, original SDF face and tailored sleeves as the house.
   Only the little landscape changes. The suitcase can be packed directly. */
const BluuTripStage=window.BluuTripStage=(()=>{
 const B=BluuStudio;
 const themes=[
  ['花見山','trip_letter','#f6a892','#ed85a2','#c5daf5','#d6e8bc','#96c7ae','#6797c4','#a2d4fa','#faf1df',{coat:'hike',hat:'straw',back:'backpack'}],
  ['海風車站','trip_shell','#ec9863','#ffe284','#d3edfa','#b3e5ce','#79beb5','#41aebb','#8cd4fa','#fff2d5',{coat:'sailor',hat:'picnicHat',neck:'bow'}],
  ['楓葉小徑','trip_camera','#da735e','#f3b052','#f4d4bd','#c9d68b','#8eb18a','#8b9ab5','#f6c497','#fff0d3',{coat:'garden',hat:'acornHat',back:'backpack'}],
  ['雪夜列車','trip_atlas','#ffbd72','#ebe4fb','#ddd7ef','#daeaf9','#acc6ed','#7b8abd','#758cc9','#ffdae4',{coat:'snow',hat:'railHat'}]
 ];
 function make(t){
  const [,action,c1,c2,far,field,tree,hill]=themes[t],snow=t===3,sea=t===1;
  const cloud='#fffdf3',cream='#ffefcf',brass='#d79754',ink='#3a5471',red='#e56551',pink='#ffb0ad',navy='#4777a7',gold='#ffc455';
  const pylon=(g,at,scale=1)=>g.group(at,[0,0,0],q=>{
   q.cap([0,0,0],[0,.37,0],.038,.025,'#997363',{seg:9});
   if(snow){
    for(let j=0;j<3;j++){
     q.lathe([0,.07+.13*j,0],[[0,0],[.198-.034*j,.02],[.198-.034*j,.05],[.04,.23],[0,.25]],j===0?'#73a5ac':'#8fbcb6',{seg:14});
     q.lathe([0,.13+.13*j,0],[[0,.01],[.155-.03*j,0],[.146-.03*j,.04],[.02,.203],[0,.211]],cloud,{seg:12})
    }
   }else for(const [x,y,z,r]of [[-.09,.345,0,.134],[.07,.315,0,.156],[0,.468,0,.142],[-.066,.379,.081,.099]]){
    q.ball([x,y,z],[r,r*1.14,r],y>.4?c2:y<.34?c1:t===0?'#fac2c8':c2,{seg:12})
   }
  },scale);
  const base=mk(g=>{
   g.cyl([0,-.248,0],1.69,1.692,.214,.072,'#c39575',{seg:68});
   g.cyl([0,-.111,0],1.694,1.694,.107,.046,'#f6d4a6',{seg:72,sheen:.2});
   g.torus([0,-.124,0],1.681,.018,'#ffe9bc',{sr:64,sc:8});
   g.cyl([0,-.061,0],1.44,1.43,.06,.028,snow?'#d8e9f9':sea?'#ffebc3':'#fff0cb',{seg:66});
   for(let i=0;i<19;i++){
    const a=(i-9)*.117;
    g.group([1.37*Math.sin(a),-.003,1.37*Math.cos(a)],[0,a*180/Math.PI,0],q=>{
      q.box([0,0,0],[.09,.008,.014],.004,i===9?red:'#dbae7c',{seg:1})
    })
   }
   // Post with three cut wooden direction signs.
   g.group([-1.104,.001,.031],[0,15,1.5],q=>{
    q.cyl([0,.003,0],.047,.042,.958,.015,'#bb8754',{seg:14});
    q.ball([0,.98,0],.063,brass,{seg:14});
    for(const [y,x,c,angle]of [[.813,-1,red,3],[.59,1,'#719ece',-2],[.375,-1,'#84bdb3',4]]){
     q.group([0,y,.054],[0,0,angle],o=>{
      o.box([0,0,0],[.508,.169,.057],.027,c);
      o.group([.241*x,0,0],[0,0,45],b=>b.box([0,0,0],[.129,.129,.054],.017,c));
      o.tube([[x*-.111,0,.034],[x*.033,0,.034],[x*.136,0,.034]],.012,cream,{seg:8});
      for(const side of [-1,1])o.cap([x*.093,.049*side,.034],[x*.144,0,.034],.013,.013,cream,{seg:8});
      o.ball([x*-.181,0,.028],.012,'#985f44',{seg:8})
     })
    }
    q.cyl([0,0,0],.12,.09,.15,.025,'#aa855b')
   });
   // Stems and short blossoms at the edge of the little island.
   for(let j=0;j<17;j++){
    const a=(j%2?1:-1)*(.643+(j%9)*.163),x=1.44*Math.sin(a),z=1.45*Math.cos(a);
    g.group([x,0,z],[0,45*j,0],q=>{
     q.cap([-.03,0,0],[-.063,.129,0],.043,.007,snow?'#96c3c3':'#8aba87',{seg:8});
     q.cap([0,.008,.02],[.067,.101,.03],.03,.005,'#aec986',{seg:8});
     if(j%3===0)q.ball([-.035,.127,.024],.063,j%2?c2:cloud,{seg:10})
    },.6+.37*(j%3))
   }
  });
  const caseBody=mk(g=>{
   for(const s of [-1,1]){
    for(const z of [-.102,.103])g.ball([s*.18,.049,z],[.031,.046,.041],ink,{seg:12});
    g.cyl([s*.087,.60,-.112],.015,.016,.399,0,'#c5e1ee',{gloss:.7,seg:12})
   }
   g.box([0,.996,-.112],[.234,.052,.05],.024,ink);
   g.box([0,.394,-.018],[.531,.654,.324],.085,'#ae6239',{sheen:.35});
   g.box([0,.395,-.058],[.556,.68,.278],.083,'#f6aa4f',{sheen:.43});
   g.box([0,.395,.123],[.553,.678,.153],.075,'#ffbf62',{sheen:.36});
   for(const s of [-1,1]){
    g.box([s*.193,.394,.015],[.056,.692,.391],.026,'#bd7747');
    g.box([s*.193,.465,.217],[.068,.073,.024],.012,cream,{gloss:.56});
    g.box([s*.193,.466,.231],[.038,.036,.01],.003,brass);
    for(const y of [.169,.603])g.ball([s*.193,y,.212],.014,'#ffde8c',{seg:9})
   }
   g.box([0,.74,.039],[.21,.048,.073],.017,'#b4764c');
   g.group([-.032,.52,.204],[0,0,-17],q=>{
    q.box([0,0,0],[.186,.155,.018],.021,'#fff9ec');
    q.box([0,0,.011],[.153,.12,.015],.017,navy);
    q.ball([0,-.017,.02],[.032,.024,.01],cream,{seg:12});
    for(let j=0;j<3;j++)q.ball([.033*(j-1),j===1?.023:.013,.02],.0123,cream,{seg:10})
   });
   g.group([.048,.255,.2],[0,0,12],q=>{
    q.ball([0,0,0],[.085,.085,.012],cream,{seg:18});
    q.ball([0,0,.008],[.072,.072,.012],red,{seg:18});
    for(let j=0;j<5;j++)q.group([0,0,.02],[0,0,j*72],u=>u.cap([0,0,0],[0,.049,0],.019,.004,cloud,{seg:7}))
   });
   g.tube([[.108,.74,0],[.163,.79,.132],[.229,.731,.222],[.27,.672,.245]],.008,'#966e4e');
   g.group([.288,.64,.25],[0,20,21],q=>{
    q.box([0,0,0],[.097,.166,.022],.012,'#fdf7ed');
    q.box([0,-.021,.014],[.064,.061,.008],.004,'#90caba');
    q.ball([0,.046,.01],.013,brass,{seg:8})
   })
  });
  const landscape=mk(g=>{
   // Mountains and lake form a turning theatre flat. They follow camera
   // heading, giving the model an unobstructed view from every side.
   const salt=seeded(723+t);
   if(sea){
    g.box([0,-.42,-2.8],[19,.55,9],.19,'#a1dce1');
    for(let j=0;j<48;j++)g.box([salt()*10-5,-.133,-salt()*4],[salt()*.33+.07,.015,.044],.006,'#d4eff0',{seg:1});
    for(const [x,y,w]of [[2.45,.11,1],[-2.32,.072,.85],[-1.34,.17,.45]]){
     g.group([x,y,-3],[0,16*x,0],q=>{
      q.ball([0,0,0],[.39,.14,.138],c1,{seg:15});
      q.cyl([0,0,0],.019,.018,.683,.005,brass);
      for(const s of [-1,1])q.group([.12*s,.365,0],[0,0,20*s],o=>o.ball([0,0,0],[.122,.3,.039],s>0?cream:cloud,{seg:16}))
     },w)
    }
   }else{
    g.box([0,-.58,-3.6],[16,.81,9],.15,field);
    for(let i=0;i<21;i++){
      const x=(i-10)*.44,h=.164+salt()*.29;
      g.ball([x,-.168,-2.109+salt()*.56],[.68,h,.63],i%3?tree:field,{seg:13});
      if(Math.abs(x)>1.28&&i%2)pylon(g,[x,-.026,-1.523+salt()*.38],.951+salt()*.8)
    }
   }
   for(let j=0;j<15;j++)g.ball([1.34*(j-7),-.74,-5.55+salt()*.5],[1.94,1.15+salt()*.96,1.37],j%2?far:hill,{seg:13});
   if(!sea){
    g.group([-2.29,-.31,-4.4],[0,-8,0],q=>{
     q.lathe([0,0,0],[[0,0],[2.5,0],[1.74,.45],[.98,1.21],[.451,1.87],[.377,1.906],[0,1.91]],hill,{seg:25});
     q.lathe([0,0,0],[[0,1.255],[.974,1.255],[.983,1.29],[.484,1.89],[.388,1.95],[0,1.94]],'#fff8ee',{seg:24});
     for(let i=0;i<15;i++)q.group([0,0,0],[0,24*i,0],v=>v.cap([0,1.404,.875],[0,1.212-.138*salt(),1.061],.145,.089,cloud,{seg:10}))
    })
   }
   for(const s of [-1,1]){
    if(sea&&s===-1)continue;
    for(let i=0;i<8;i++)g.group([s*(.826+.412*i),-.16,-1.94-salt()*.562],[0,13-24*salt(),0],q=>{
     const hf=.329+.298*salt(),color=[c1,'#83b1bd',navy,'#c67970'][i%4];
     q.box([0,hf*.5,0],[.366,hf,.41],.025,i%2?cloud:cream,{seg:2});
     q.lathe([0,hf,0],[[0,0],[.333,0],[.331,.046],[.068,.226],[0,.237]],color,{rot:[0,45,0],seg:4});
     for(const d of [-1,1])q.box([d*.084,hf-.104,.214],[.074,.107,.022],.007,snow?gold:'#8eb5cf',{emi:snow?.5:0,seg:1});
    })
   }
   if(t===0)g.group([1.895,.013,-2.101],[0,-13,0],q=>{
    for(let i=0;i<3;i++){
     const y=i*.365,r=.45-i*.062;
     q.box([0,y+.156,0],[r,.324,r],.024,cream);
     for(const s of [-1,0,1])q.box([s*r*.36,y+.189,r*.5],[.038,.241,.034],.004,'#ca765c');
     q.lathe([0,y+.3,0],[[0,0],[r*.99,0],[r*1.02,.035],[r*.66,.132],[r*.29,.237],[0,.237]],i===2?'#d96458':'#dc755f',{seg:4,rot:[0,45,0]});
    }
    q.cyl([0,1.077,0],.041,.006,.524,.006,brass);
    for(let i=0;i<5;i++)q.ball([0,1.334+.043*i,0],[.076-.008*i,.03,.076-.008*i],gold,{seg:10})
   });
   if(sea)g.group([-1.744,-.17,-1.9],[0,0,0],q=>{
     q.ball([0,0,0],[.87,.372,.5],tree,{seg:12});
     q.cyl([0,.05,0],.216,.137,1.18,.025,cream);
     q.cyl([0,.63,0],.207,.179,.218,.011,red);
     q.cyl([0,1.032,0],.177,.177,.227,.009,red);
     q.cyl([0,1.244,0],.202,.202,.052,.013,navy);
     q.cyl([0,1.287,0],.127,.127,.235,.015,gold,{emi:.29});
     q.cyl([0,1.512,0],.186,.022,.117,.01,red)
   })
  });
  const cloudlet=mk(g=>{
   for(const [x,y,s]of [[0,0,.31],[.23,-.115,.189],[-.253,-.125,.18],[-.431,-.17,.115],[.399,-.176,.108]])g.ball([x,y,0],[s,s,s*.6],cloud,{emi:.128,seg:15});
   g.ball([0,-.223,0],[.5,.084,.148],cloud,{emi:.106,seg:15})
  });
  const balloon=mk(g=>{
   for(let j=0;j<10;j++)g.group([0,0,0],[0,36*j,0],q=>{
    q.ball([0,.223,.214],[.137,.345,.177],j%2?cloud:c1,{seg:18})
   });
   g.cyl([0,-.207,0],.103,.27,.218,.03,c1);
   for(const s of [-1,1])g.cap([s*.092,-.334,.02],[s*.129,-.144,.045],.01,.01,brass,{seg:7});
   g.box([0,-.405,0],[.21,.157,.156],.047,brass);
   g.box([0,-.348,0],[.226,.051,.168],.025,gold)
  });
  const trail=mk(g=>{
    for(const s of [-1,1]){
     const x=s*.515,z=s*.071;
     g.ball([x,.0006,z],[.026,.002,.028],snow?'#9fb6d7':sea?'#eab178':'#e9ad87',{seg:9});
     for(let i=-1;i<=1;i++)g.ball([x+i*.023,.0006,z+.038-Math.abs(i)*.007],[.009,.002,.011],snow?'#9fb6d7':sea?'#eab178':'#e9ad87',{seg:7})
    }
  });
  return {base,caseBody,landscape,cloudlet,balloon,trail}
 }
 const R={
   i:0,playing:false,gray:false,cache:new Map(),preset:0,
   label:()=>'布嚕旅行手帳 · 輕點布嚕換動作，拖曳旋轉，雙指縮放',
   overlay(){
    return h`<div class="trSkyTop"><button data-a="trWorld">${ic('sun')}${themes[this.i][0]}${ic('down')}</button>${icoBtn('trCapture','camera','拍旅行明信片')}</div>
    <div class="trSkyBottom">${icoBtn('trActor','paw','換個旅行動作')}${icoBtn('trFront','turntable','回到正面')}${icoBtn('trPause',B.paused?'play':'pause',B.paused?'播放':'暫停')}</div>`
   },
   mount(){
    this.walk=typeof UI!=='undefined'&&UI.sub==='walk';
    this.i=this.stored??0;this.preset=0;this.playing=true;this.run();
    if(typeof document!=='undefined'&&window.BluuShowcase)BluuShowcase.overlay()
   },
   run(){
     if(!this.cache.has(this.i))this.cache.set(this.i,make(this.i));
     this.assets=this.cache.get(this.i);
     const theme=themes[this.i],clip=this.preset?['','trip_camera','trip_letter','trip_atlas','sig_wave','trip_field','trip_shell','trip_autumn'][this.preset]:theme[1];
     const wear={...theme[10]};if(clip==='trip_atlas')delete wear.back;
     B.custom=null;B.rate=1;B.fit=1;B.completed=null;
     this.onTrail=!!this.walk&&this.preset===0;
     B.set(this.onTrail?{name:'自由散步',posture:'stand',wear:{...wear,back:undefined}}:{name:'布嚕去旅行',clip,wear},{reduced:true,silent:false});
     if(this.onTrail){
       const a=W.A,gait=a.gait;this.track=0;
       // Recenter on an endless strip after each world-space foot solve.
       // Shift every planted foot and swing origin by the same distance.
       a.gait=(pose,dt)=>{
         gait.call(a,pose,dt);
         const z=a.root.z;this.track+=z;a.root.z=0;
         for(const q of Object.values(a.loco.feet)){q.z-=z;if(Number.isFinite(q.fz))q.fz-=z}
         if(pose.feet)for(const f of Object.values(pose.feet))f[2]-=z
       };
       Object.assign(a.loco,{on:true,kind:'walk',vT:.41,wT:0,freshGround:true})
     }
     B.reduced=typeof Life==='undefined'?false:Life.reduced();
     B.paused=!!B.reduced;
     B.basePose={w:3.438,h:2.418,pitch:.09,lock:[0,.884,.025]};
     W.shot(B.basePose);W.snap=1;
     B.angle(this.onTrail?38:0,0,true);W.stepCam(.001);B.custom=this;
     this.time=0
   },
   tick(dt){
     B.custom=null;try{B.tick(dt)}finally{B.custom=this}
     if(!B.paused){
      this.time+=dt;
      if(this.walk&&this.preset&&B.finished&&B.clock>B.duration+1.4){this.preset=0;this.run();return}
      if(!this.walk&&!B.reduced&&B.finished&&B.clock>B.duration+3.8){this.preset=(this.preset+1)%8;const {y,p,ty,tp}=W.orbit,zoom=W.zmT;this.run();Object.assign(W.orbit,{y,p,ty,tp});W.zm=W.zmT=zoom}
     }
   },
   draw(L,e){
     const {base,landscape,caseBody,cloudlet,balloon}=this.assets;
     const t=this.i,tm=B.reduced?0:this.time,theta=W.orbit.y,rot=Q.y(theta),T=themes[t],trans=(p,r=0,s=1)=>M.mul(M.trs([0,0,0],rot),M.trs(p,Q.y(r),s));
     const top=hex(T[8]),low=hex(T[9]);
     Object.assign(e,{fog:[...low,.015],winZ:-30,wins:[],lamps:[],orbC:[0,0,0,0],top,mid:V.lerp(top,low,.54),bot:low,focus:[0,.568,0],shR:3.13,aoK:1.53,bloom:.044});
     const put=(m,w,cast=1)=>L.push({m,w,cast,...(this.gray?{tint:[.79,.814,.832,1]}:{})});
     put(landscape,trans([0,0,0]),0);
     put(base,trans([0,0,0]));
     if(this.onTrail){
       for(let j=0;j<6;j++){
        const z=(this.track+.36*j)%2.16-1.08,scale=smooth(.98,.73,Math.abs(z));
        if(scale>.01)put(this.assets.trail,M.trs([0,0,z],Q.y(0),[1,1,scale]),0)
       }
     }
     put(caseBody,trans([1.004,.002,.202],-.337,1.04));
     for(const [x,y,z,s]of [[-1.897,1.61,-1.743,.746],[1.676,2.04,-3.618,.846],[3.228,1.49,-3.274,.52],[-.95,1.78,-5.81,.692],[-3.43,1.774,-2.251,1.07]]){
       put(cloudlet,trans([x+.121*Math.sin(tm*.33+z),y+.038*Math.sin(tm*.45+x),z],0,s),0)
     }
     put(balloon,trans([1.237+.084*Math.cos(tm*.36),1.778+.09*Math.sin(tm*.78),-.638],tm*.32,.561),0)
   },
   click(e){
     const box=$('#gl').getBoundingClientRect(),x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height;
     const r=W.ray(x,y),sph=(ctr,radius)=>{const v=V.sub(Q.rot(Q.y(W.orbit.y),ctr),r.o),d=V.dot(v,r.d);return d>0&&V.dot(v,v)-d*d<radius*radius};
     if(sph([1,.431,.21],.394))return ACTS.trCase();
     if(sph([-1.1,.511,0],.445))return ACTS.trWorld();
     ACTS.trActor()
   },
   leave(){this.playing=false;B.custom=null;B.paused=false;B.completed=null;B.rate=1},
   themes
 };
 return R
})();
if(window.BluuShowcase){
 BluuShowcase.pages.set('travel-',BluuTripStage);
 ACTS.trWorld=()=>Sheet.open({title:'布嚕的旅行佈景',body:()=>h`<div class="trWorlds">${BluuTripStage.themes.map(([n,clip,a,b,c,d,e,f,u,v],i)=>h`<button data-a="trSky:${i}" style="--a:${u};--b:${v};--c:${a}" aria-pressed="${i===BluuTripStage.i}"><i>${ic(['flowers','sun','harvest','snow'][i])}</i>${n}</button>`)}</div>`});
 ACTS.trSky=i=>{const s=BluuTripStage;s.stored=s.i=+i;s.preset=0;Sheet.close();if(Stage.ok)s.run();BluuShowcase.overlay();window.BluuWalk?.change?.()};
 ACTS.trActor=()=>{const s=BluuTripStage;if(!Stage.ok||!s.playing)return toast('需要 WebGL 2 才能播放角色動作');s.preset=(s.preset+1)%8;s.run();BluuStudio.paused=false;BluuShowcase.overlay()};
 ACTS.trPause=()=>{if(!Stage.ok)return toast('布嚕正在準備中');BluuStudio.paused=!BluuStudio.paused;BluuShowcase.overlay()};
 ACTS.trFront=()=>{if(!Stage.ok)return;BluuStudio.angle(0);BluuStudio.zoom(1)}
}
