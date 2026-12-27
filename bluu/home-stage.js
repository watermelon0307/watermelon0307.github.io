'use strict';
/* The same little cabinet is reused for home storage, refill stock and
   skincare. The meshes here are derived only from the visible six records. */
const BluuShelf=window.BluuShelf=(()=>{
 const D=BluuGoods;
 const ash='#eed2b2',wood='#c98d66',pale='#f8e5ca',ivory='#fffaf1',blue='#6498c6',frost='#c6e3f5',sea='#8dbccf',mist='#d8efef',mid='#739fbe',ink='#52779a',bronze='#c68b57',gold='#efb95b',lilac='#ede3fe',blush='#ffa3a3',lime='#99c383';
 const glz={gloss:.339,sheen:.373},soft={gloss:.162,sheen:.62},metal={gloss:.55,sheen:.317},Z=[0,0,0];
 const places=Array.from({length:6},(_,i)=>[(i%3-1)*.834,i<3?1.145:.316,.053]);
 function rug(g,u=0){
   const c=[frost,'#b8e1d8','#f8cfde',ash][u];
   g.group([0,-.021,.032],Z,()=>{
      g.cyl([0,-.026,0],1.018,1.018,.047,.019,c,{...soft,seg:58});
      for(const [r,t] of [[.974,.013],[.913,.007]])g.torus([0,.017,0],r,t,ivory,{sc:7,sr:57})
   },[1.704,1,.806])
 }
 function knobs(g,p,r,c=gold){
   g.cyl(p,r*.37,r*.39,r*.755,.002,bronze,{rot:[90,0,0],seg:12});
   g.ball([p[0],p[1],p[2]+r*.821],[r,r,r*.82],c,{...metal,seg:13})
 }
 function memento(g,p,s=1){
   g.group(p,[-7,8,0],()=>{
     g.box([0,.169,0],[.411,.339,.057],.025,wood);
     g.box([0,.17,.026],[.392,.322,.024],.012,ivory);
     g.box([0,.175,.041],[.318,.242,.009],.004,frost);
     g.ball([.072,.23,.048],[.047,.047,.008],gold);
     for(let i=0;i<2;i++)g.ball([i*.124-.069,.104,.047+.003*i],[.088,.048,.012],i?'#a4c8c9':'#78bda6');
     D.paw(g,[-.032,.164,.054],.33,ivory,15);
     g.box([0,.094,-.1],[.23,.224,.028],.013,ash,{rot:[37,0,0]})
   },s)
 }
 function cabinet(g,theme=0){
   const [frame,back,inset,accent,trim]=[
    ['#74a5d1','#a7cbea','#e2f1fe',ink,'#f8dcaf'],['#73b2b1','#abd8d3','#e1f5f0','#45868e','#ffe3b7'],['#d78ca2','#e7bcce','#fff1f6','#ae6a85','#f9d7b4']
   ][theme];
   rug(g,theme);
   for(const s of [-1,1])for(const r of [-1,1])g.group([1.085*s,.002,.228*r],[0,0,6*s],()=>{
     g.cyl(Z,.071,.095,.204,.016,wood);g.cyl([0,.002,0],.073,.083,.057,.009,bronze)
   });
   g.box([0,.219,0],[2.698,.182,.862],.077,frame,soft);
   g.box([0,1.12,-.345],[2.449,1.758,.118],.057,back);
   for(const [x,y] of places){
      g.box([x,y+.355,-.269],[.766,.716,.078],.037,inset,{seg:5});
      D.paw(g,[x,y+.31,-.238],.632,back,-9)
   }
   for(let i=0;i<4;i++){
     const x=(i-1.5)*.834;
     const side=i===0||i===3;
     g.box([x,1.098,0],[side?.125:.076,1.822,.793],side?.053:.037,side?frame:ivory,soft);
     if(side)for(const y of [.413,1.01,1.838])g.ball([x,y,.397],[.021,.021,.014],gold,metal)
   }
   for(const y of [.313,1.144]){
     g.box([0,y-.043,.017],[2.469,.089,.799],.04,ivory);
     g.box([0,y-.048,.413],[2.422,.052,.044],.022,trim)
   }
   for(const s of [-1,1])for(const y of [.514,1.654])g.box([s*1.331,y,.436],[.148,.071,.192],.032,bronze,{rot:[0,s*29,0]});
   g.box([0,1.957,0],[2.716,.182,.897],.072,frame,soft);
   g.box([0,2.021,0],[2.728,.108,.872],.052,pale);
   for(const s of [-1,1]){
      for(let i=0;i<2;i++)g.box([s*(.735+i*.245),1.939,.451],[.178,.021,.018],.009,back);
      g.ball([.241*s,2.152,.344],[.073,.11,.049],accent,{...soft,rot:[0,0,-s*26]})
   }
   g.box([0,2.072,.372],[.503,.354,.195],.094,frame,{seg:6,...soft});
   g.ball([0,2.078,.461],[.214,.138,.031],inset);
   D.paw(g,[0,2.048,.49],.568,accent,-7);
   if(theme===2){
     g.group([-.819,2.073,-.014],Z,()=>D.build(g,'mirror',3),.492);
     g.group([.872,2.075,0],Z,()=>D.build(g,'plant',1),.456)
   }else{
     D.plant(g,[-.843,2.074,-.024],.554,theme===1?gold:blush);
     memento(g,[.831,2.081,.037],1.073)
   }
 }
 function tray(g,mode){
   const c=[ivory,'#ffda8a','#bae0d5','#e2ecf5'][mode];
   g.box([0,.029,0],[.696,.055,.493],.028,c);
   g.box([0,.067,0],[.674,.029,.475],.014,mode===1?'#fff2c8':ivory);
   if(mode===3){
      for(const r of [0,90])g.box([0,.085,.05],[.114,.01,.022],.005,mid,{rot:[0,r,0]})
   }else g.box([0,.041,.246],[.25,.043,.017],.008,mode===1?bronze:mode===2?lime:mid)
 }
 function shelfDoor(g,s,theme=0){
   const c=[frost,'#c9e5da','#f9dbe5'][theme],d=[ink,'#4b8d86','#ba7483'][theme];
   g.box([s*.687,0,0],[1.362,1.65,.083],.039,c,soft);
   g.box([s*.625,0,.038],[1.088,1.474,.045],.022,ivory);
   g.box([s*.625,0,.06],[1.025,1.414,.035],.017,c);
   for(let j=0;j<3;j++)g.box([s*(.283+j*.162),.522,.079],[.088,.032,.012],.006,d);
   D.paw(g,[s*.591,-.358,.082],1.29,ivory,15*s);
   D.flower(g,[s*.821,.222,.092],.835,s===-1?blush:gold,19*s);
   knobs(g,[s*1.253,0,.051],.064);
   for(const y of [-.57,.57])g.cyl([0,y-.061,0],.033,.033,.136,.009,bronze,metal)
 }
 // The room is a spatial index, not a guess at the user's floor plan. Each
 // furniture type has its own silhouette and a matching numbered locator.
 const type=n=>/床頭|邊桌|床邊/.test(n)?'night':/床|睡|臥/.test(n)?'bed':/沙發|座椅/.test(n)?'sofa':/桌|台|檯/.test(n)?'desk':/箱|盒|袋|籃/.test(n)?'box':/書|書架/.test(n)?'book':/冰箱|冷藏|廚房/.test(n)?'ice':/抽|矮|櫃子/.test(n)?'night':'cabinet';
 function fixture(g,t){
   if(t==='box'){g.group([0,.001,0],Z,()=>D.build(g,'carton'),.609);return}
   if(t==='bed'||t==='sofa'){
     const bed=t==='bed';
     g.box([0,.224,-.204],[.68,.43,.097],.048,bed?wood:mid);
     g.box([0,.069,.007],[.67,.135,.489],.039,bed?ash:mid);
     g.box([0,.162,.006],[.651,.118,.475],.058,ivory);
     if(bed){
       g.box([.123,.236,.045],[.416,.11,.437],.054,sea);
       for(const s of [-1,1])g.box([-.201,.255,s*.101],[.166,.093,.188],.045,ivory,{rot:[0,-5*s,6]});
       g.box([.002,.268,.044],[.074,.076,.444],.036,ivory)
     }else for(const s of [-1,1]){
       g.box([s*.288,.225,.044],[.105,.211,.424],.048,mid);
       g.box([s*.134,.299,-.074],[.184,.184,.083],.04,s<0?blush:gold,{rot:[-17,-s*22,-s*9]})
     }
     return
   }
   if(t==='desk'){
     for(const s of [-1,1])g.box([.229*s,.16,.004],[.059,.314,.354],.026,wood);
     g.box([0,.313,.004],[.661,.061,.416],.03,ash);
     g.box([-.087,.365,-.072],[.194,.033,.129],.016,ink);
     g.box([-.087,.465,-.114],[.273,.183,.038],.015,ink,{rot:[-6,0,0]});
     g.box([-.087,.467,-.095],[.234,.139,.012],.006,frost,{rot:[-6,0,0]});
     g.box([-.078,.356,.101],[.219,.023,.102],.01,ivory);
     D.plant(g,[.189,.344,-.065],.246,blush);
     return
   }
   if(t==='book'){
     g.box([0,.31,-.107],[.522,.622,.099],.034,wood);
     for(const x of [-.249,.249])g.box([x,.32,0],[.061,.634,.252],.03,ash);
     for(let i=0;i<3;i++){
       const y=.058+i*.272;
       g.box([0,y,0],[.537,.056,.271],.028,ash);
       if(i===2)break;
       for(let j=0;j<6;j++){
         const hh=.189-j%3*.022;
         g.box([-.176+j*.069,y+.028+hh*.5,.05],[.061,hh,.133],.012,[sea,lime,ivory,blush,blue,gold][(j+i)%6])
       }
     }
     return
   }
   const h=t==='night'?.36:.655;
   const c=t==='ice'?ivory:t==='night'?ash:blue;
   g.box([0,h*.5,0],[.462,h,.347],.042,c,soft);
   for(const s of [-1,1]){
     if(t==='night'||t==='ice'){
       g.box([0,h*(.5+.228*s),.174],[.419,h*.414,.05],.021,t==='ice'?frost:pale);
       knobs(g,[t==='ice'?-.148:0,h*(.5+s*.229),.198],.018)
     }else{
       g.box([.109*s,h*.5,.169],[.206,h-.063,.055],.021,frost);
       knobs(g,[.052*s,.314,.195],.021)
     }
   }
   if(t==='night'){
     g.cyl([0,h,0],.081,.068,.141,.017,blush);g.cyl([0,h+.129,0],.12,.079,.146,.013,ivory)
   }
 }
 const mapPos=Array.from({length:6},(_,i)=>[(i%3-1)*.86,.122,i<3?-.431:.58]);
 function room(g){
   g.box([0,.013,0],[2.909,.198,2.145],.098,wood);
   for(let i=0;i<9;i++)g.box([(i-4)*.318,.091,0],[.317,.061,2.064],.026,i%2?ash:pale);
   g.box([0,.654,-1.017],[2.92,1.426,.151],.072,frost);
   for(const s of [-1,1]){
      g.box([s*1.4,.439,0],[.13,.834,2.176],.063,mist);
      g.box([s*1.4,.846,0],[.14,.092,2.198],.045,ash);
      D.flower(g,[s*1.053,1.146,-.947],.539,ivory,31*s)
   }
   g.box([0,1.361,-1.016],[2.981,.112,.164],.05,ash);
   g.box([0,1.055,-.923],[1.263,.482,.085],.04,ivory);
   g.box([0,1.054,-.881],[1.168,.392,.026],.013,'#9ccbe3');
   g.ball([.31,1.141,-.868],[.068,.068,.022],'#fff3a2');
   for(let j=0;j<3;j++)g.ball([-.378+j*.087,1.075,-.865],[.077,.042+(j%2)*.04,.039],ivory);
   for(let i=-1;i<=1;i++)g.box([i*.297,1.048,-.853],[.031,.408,.047],.015,ivory);
   g.box([0,.838,-.879],[1.392,.075,.192],.033,ash);
   g.box([0,.13,.064],[2.212,.026,.285],.013,sea);
   for(let i=-5;i<=5;i++)g.box([.171*i,.145,.064],[.103,.009,.148],.004,ivory,{rot:[0,27,0]})
 }
 function locator(g,i,focus,empty=false){
   const c=focus?gold:blue;
   g.torus([0,.014,0],.344,.011,c,{sc:7,sr:30});
   g.cyl([-.249,0,-.216],.012,.012,.723,.005,c,{seg:8});
   g.cyl([-.249,.714,-.246],.118,.118,.054,.016,c,{rot:[70,0,0]});
   const segs=['','12','01346','01236','1256','02356','023456'][i+1];
   g.group([-.249,.734,-.19],[-20,0,0],()=>{
      if(empty){
        for(const r of [0,90])g.box(Z,[.112,.019,.012],.006,ivory,{rot:[0,0,r]});
        return
      }
      for(let k=0;k<7;k++)if(segs.includes(k+'')){
        const [x,y]=[[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]][k];
        g.box([x*.033,y*.061,0],x===0?[.074,.018,.008]:[.018,.064,.008],.004,ivory)
      }
   })
 }
 const bake=f=>{const g=new Geo();f(g);return G.mesh(g)};
 const dispose=m=>{
   if(!m)return;
   const i=G.ms.indexOf(m);if(i>=0)G.ms.splice(i,1);
   if(m.vao)gl.deleteVertexArray(m.vao);
   if(m.vb)gl.deleteBuffer(m.vb);
   if(m.ib)gl.deleteBuffer(m.ib)
 };
 // Dimensions are converted once by the form. The outer wire cage is the
 // clear opening and the coloured volume is the item in the chosen rotation.
 function measures(g,spec){
   const {inner,outer,pass}=spec;
   const ratio=1.626/Math.max(...inner,...(outer||[0]));
   const [w,d,h]=inner.map(e=>e*ratio),r=Math.min(.041,w*.069,d*.069,h*.069);
   g.box([0,h*.5,0],[w,h,d],r,outer&&!pass?'#e6a491':blue,soft);
   if(w>.169&&h>.128)D.paw(g,[0,h*.5,d*.5],Math.min(w,h)*.92,ivory,7);
   if(outer){
     const [a,b,c]=outer.map(v=>v*ratio*.5);
     for(const i of [-1,1])for(const j of [-1,1]){
        const m=pass?'#409e8e':'#b46b64';
        g.cap([i*a,0,j*b],[i*a,c*2,j*b],.012,.012,m);
        g.cap([-a,(j+1)*c,i*b],[a,(j+1)*c,i*b],.012,.012,m);
        g.cap([i*a,(j+1)*c,-b],[i*a,(j+1)*c,b],.012,.012,m)
     }
   }
   for(let i=-10;i<=10;i++){
     const len=i%5?.077:.136;
     g.box([i*.109,-.009,1.126+len*.5],[.014,.011,len],.005,i%5?mid:ink);
     g.box([1.126+len*.5,-.009,i*.109],[len,.011,.014],.005,i%5?mid:ink)
   }
   g.box([0,-.072,0],[2.722,.108,2.722],.054,ivory);
   g.box([0,-.149,0],[2.679,.093,2.679],.046,ash)
 }
 function keyset(p){
   return JSON.stringify([p.kind,p.theme,p.spec,p.rows.map(x=>[x.id,x.design,x.color,x.warn,x.select])])
 }
 const angles={case:.107,brush:-.236,pack:-.183,clock:.2,shirt:.139,glasses:-.158,plant:0,camera:.126,watch:.1};
 function pack(x,yaw){return D.place(x,[0,.082,0],yaw,.613,.591,.441)}
 function slots(p){
   return Array.from({length:6},(_,i)=>{
     const x=p.rows[i],v={i,m:[],select:!!x?.select},group=p.kind==='room';
     const mark=group?bake(g=>locator(g,i,v.select,!x)):bake(g=>tray(g,!x?3:v.select?1:x.warn?2:0));
     v.m.push({m:mark,w:M.id()});
     if(!x)return v;
     if(group){
       v.m.push({m:bake(g=>fixture(g,type(x.design))),w:M.id()})
     }else{
       const u=x.design,id=Object.hasOwn(D.labels,u)?u:'case';
       const yaw=angles[id]??(i%2===0?.19:-.204);
       v.m.push(pack(D.object(id,x.color),yaw))
     }
     return v
   })
 }
 function create(opt){
   return {
    opt,active:false,dirty:true,door:1,aim:1,duration:0,slide:1,pulse:1,list:[],
    label(){return opt.name()},
    plan(){return opt.get()},
    rebind(){if(this.active)this.sync()},
    overlay(){
       const p=this.plan(),side=p.kind==='shelf',pages=p.pages||1;
       return h`<div class="hmOverlay">
        <div>${icoBtn(p.home||'go:apps','left',p.back||'所有工具')}
        <button data-a="hmCenter" aria-label="重設視角">${ic('turntable')}</button></div>
        ${side?h`<button class="hmDoor" data-a="hmOpen">${this.aim?'關櫃門':'打開櫃子'}</button>`:''}
        ${pages>1?h`<div class="hmSheet">${icoBtn('hmPage:-1','left','上一組')}<b>${p.page+1} / ${pages}</b>${icoBtn('hmPage:1','right','下一組')}</div>`:''}
        </div>`
    },
    clearMeshes(){
       for(const v of this.list)for(const m of v.m)dispose(m.m);
       this.list=[];this.key=''
    },
    mount(){
       const p=this.plan(),shelf=p.kind==='shelf',t=p.theme||0,B=BluuStudio;
       this.key='';this.active=true;this.kind=p.kind;this.theme=t;
       this.baked=[bake(g=>p.kind==='room'?room(g):p.kind==='size'?measures(g,p.spec):cabinet(g,t))];
       if(shelf)this.baked.push(...[1,-1].map(sign=>bake(g=>shelfDoor(g,sign,t))));
       const k='domestic';
       B.items.set(k,[{m:this.baked[0],w:M.id()}]);
       B.set({model:k,back:'#f7f4ee'},{still:true,reduced:Life.reduced(),silent:true});
       B.custom=this;this.door=Life.reduced()||!shelf?1:0;this.transition=performance.now();
       this.aim=1;this.from=this.door;this.pulse=1;this.started=0;this.page=-1;
       this.sync();this.reset();BluuShowcase.overlay()
    },
    sync(){
       const p=this.plan(),key=keyset(p);
       if(key===this.key)return;
       const prev=this.key;
       this.clearMeshes();
       if(p.kind==='size'){
         if(prev){
            const body=bake(g=>measures(g,p.spec));
            dispose(this.baked[0]);this.baked[0]=body;
            BluuStudio.items.set('domestic',[{m:body,w:M.id()}]);
            BluuStudio.layout.delete('domestic')
         }
       }else this.list=slots(p);
       this.key=key;this.dirty=true;
       this.started=performance.now();this.pulse=Life.reduced()?1:0;
       this.shifted=this.page!==p.page;
       this.page=p.page;
       if(prev&&!this.aim)this.toggle(1);
       BluuShowcase.overlay()
    },
    leave(){
       if(!this.active)return;
       this.active=false;BluuStudio.custom=null;
       BluuStudio.items.delete('domestic');BluuStudio.layout.delete('domestic');
       this.clearMeshes();this.baked.forEach(dispose);this.baked=[];
       this.aim=1;this.door=1
    },
    reset(){
      if(!this.active)return;
      const goal={room:{lock:[0,.617,.025],pitch:.558,h:2.963,w:3.891,yaw:.106},size:{lock:[0,.586,0],pitch:.34,h:3.242,w:4.142,yaw:.591},
         shelf:{lock:[0,1.198,.034],pitch:.137,h:3.116,w:3.746,yaw:.084}}[this.kind];
      W.shot(goal);BluuStudio.fit=1;BluuStudio.angle(0,0,true);W.zm=W.zmT=1;
      W.snap=1;W.stepCam(.016);this.dirty=true
    },
    toggle(aim=1-this.aim){
      if(!this.active||this.kind!=='shelf')return;
      this.aim=aim;this.from=this.door;this.dirty=true;this.transition=performance.now();
      if(Life.reduced())this.door=aim;
      if(!aim)this.reset();BluuShowcase.overlay();Snd.play('door')
    },
    painted(){this.dirty=false},
    idle(){
      const o=W.orbit;return !this.dirty&&!W.snap&&this.door===this.aim&&this.pulse===1&&Math.abs(o.ty-o.y)+Math.abs(o.tp-o.p)+Math.abs(W.zmT-W.zm)<.00055
    },
    tick(dt){
      const now=performance.now(),t=Life.reduced()?1:clamp((now-this.transition)/532,0,1),s=this.kind==='shelf',room=this.kind==='room';
      this.door=t<1?lerp(this.from,this.aim,t*t*(3-2*t)):this.aim;
      this.pulse=Life.reduced()?1:clamp((now-this.started)/420,0,1);
      W.ddt=0;
      if(this.kind!=='size')W.orbit.ty=clamp(W.orbit.ty,s?-.581:-.789,s?.484:.694);
      W.orbit.tp=clamp(W.orbit.tp,room?-.247:s?-.13:-.31,room?.32:s?.311:.482);
      W.zmT=clamp(W.zmT,.562,1.172);W.stepCam(dt)
    },
    draw(L,e){
      const t=this.theme,c=hex(['#deedfc','#dbf2ef','#f7e5ef'][t]);
      Object.assign(e,{fog:[1,1,1,0],winZ:-24,wins:[],lamps:[],orbC:[0,0,0,0],top:c,mid:[1,1,1],bot:c,
        focus:[0,.998,.037],shR:3.143,aoK:1.684,bloom:.029,vig:.119});
      L.push({m:this.baked[0],w:M.id()});
      const shelf=this.kind==='shelf';
      if(shelf){
         // Doors rotate outwards about the two outer edges, then fold
         // flat against the sides, clear of the outer rail.
         for(const s of [1,-1])L.push({m:this.baked[s===1?1:2],w:M.trs([-s*1.384,1.084,.527],Q.y(-s*Math.PI*1.486*this.door))})
      }
      const wave=Math.sin(this.pulse*Math.PI);
      for(const v of this.list){
        const q=(shelf?places:mapPos)[v.i];
        const z=shelf?(v.select?.098:0)+wave*(v.select?.052:0):0;
        const y=v.select?(shelf?.034:.053)*wave:0;
        const world=M.trs([q[0],q[1]+y,q[2]+z],Q.id());
        for(const [j,o] of v.m.entries()){
          const k=j&&this.shifted&&!Life.reduced()?lerp(.904,1,Math.min(1,this.pulse*1.419)):1;
          L.push({m:o.m,w:M.mul(world,k===1?o.w:M.mul(M.trs(Z,Q.id(),k),o.w))})
        }
      }
    },
    click(e){
      if(!this.active||this.kind==='size')return;
      if(this.door<.627||!this.aim){this.toggle(1);return}
      const b=$('#gl').getBoundingClientRect();
      const ray=W.ray((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
      const shelf=this.kind==='shelf',axis=shelf?2:1,tgt=shelf?.146:.283;
      const pt=V.mad(ray.o,ray.d,(tgt-ray.o[axis])/ray.d[axis]);
      if(shelf?(Math.abs(pt[0])>1.281||pt[1]<.239||pt[1]>1.923):(Math.abs(pt[0])>1.324||Math.abs(pt[2])>.984))return;
      const i=clamp(Math.round(pt[0]/(shelf?.834:.86))+1,0,2)+(shelf?pt[1]<1.137:pt[2]>.067)*3;
      opt.click(i,this.plan().rows[i])
    }
   }
 }
 ACTS.hmCenter=()=>BluuShowcase.live?.reset?.();
 ACTS.hmOpen=()=>BluuShowcase.live?.toggle?.();
 ACTS.hmPage=n=>BluuShowcase.page()?.opt?.page?.(+n);
 return{create,dispose,cabinet,room,locator,type,fixture,measures,places,mapPos,tray,pack,slots,shelfDoor}
})();
