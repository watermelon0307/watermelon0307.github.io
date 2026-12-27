'use strict';
/* 布嚕的裁縫室。獨立蒙皮衣片，座標單位和 buildSkin 一致。
   身片以軀幹等值面打版，腋下與袖山有重疊縫份。衣邊回折到內層。
   袖管在頂點著色器貫穿左右前肢的七個動態控制點，保留每個頂點的鬆量。 */
const BluuTailor=window.BluuTailor={
 cache:new Map(),
 // Space along the neckline, evaluated in head-local coordinates. Correct only
 // the garment. No change in skull proportions, paw reach, or the motion take.
 fit(rig,key){
   const room=rig.coatRoom??=new Float32Array(52);
   const [,,loose]=this.cuts[key],hem=this.cuts[key][1];
   room[24]=hem;room[25]=0;room[26]=room[27]=this.cuts[key][0];
   const origin=rig.hc,hs=rig.s[BI.Head],qi=Q.inv(rig.qh);
   const m=rig.mat,o=BI.Chest*12;
   // 兩側口袋各有三個受力點，和袋布使用相同的蒙皮權重。
   // 切換衣服時先清除上一件的狀態，沒有側袋就不用壓縮袖子。
   room.fill(0,28);
   const anchors=this.pocketGuides(key);
   if(anchors)for(let i=0;i<anchors.length;i++){
     const [x,y,z,weights]=anchors[i],j=28+4*i;
     for(const [b,w] of weights){
       if(!w)continue;
       for(let axis=0;axis<3;axis++){
         const n=b*12+axis*4;
         room[j+axis]+=w*(m[n]*x+m[n+1]*y+m[n+2]*z+m[n+3])
       }
     }
     room[j+3]=1
   }
   for(let i=0;i<24;i++){
     const a=i*TAU/24,x=Math.sin(a),z=Math.cos(a);
     const y0=this.hemHeight(hem,z,x*x);
     const top=.791-.063*Math.max(0,z)**3;
     const limit=(top-y0)*.79;
     const f=(y)=>{
       const t=clamp((y-.62)*5,-.945,1.10);
       const face=.22851+t*(-.07046+t*(-.027+t*(.02780-t*.00682)));
       const side=.26520+t*(-.05324+t*(-.00602+t*(.02219-t*.023)));
       const back=.22647+t*(-.05553+t*(-.02106+t*(.02196-t*.00918)));
       const r=lerp(lerp(back,face,.5+.5*z),side,x*x)+loose+.004+.038*(top-y);
       const p=x*r,q=.02+z*r;
       const v=Q.rot(qi,[
         m[o]*p+m[o+1]*y+m[o+2]*q+m[o+3]-origin[0],
         m[o+4]*p+m[o+5]*y+m[o+6]*q+m[o+7]-origin[1],
         m[o+8]*p+m[o+9]*y+m[o+10]*q+m[o+11]-origin[2]
       ]);
       return headSDF(v[0]/hs[0],v[1]/hs[1],v[2]/hs[2])
     };
     const margin=(key==='stars'||key==='snow'||key==='polar'?.029:.023)+.011*(rig.neckEase||0)*smooth(.36,.84,Math.abs(rig.q[BI.Chest][0])*1.2);
     let lo=0,hi=limit;
     if(f(top)>margin)hi=0;
     else if(f(top-hi)>margin)for(let j=0;j<7;j++){
       const mid=(lo+hi)*.5;
       if(f(top-mid)>margin)hi=mid;else lo=mid
     }
     room[i]=hi;
     if(hi>.0001)room[25]=1
   }
   // 保留最大退讓量，再將峰值分散到相鄰裁片，減少後領尖角。
   if(room[25]){
     const a=rig.easeRoom??=new Float32Array(24);
     for(let i=0;i<24;i++)a[i]=room[i];
     for(let i=0;i<24;i++){
       const left=a[(i+23)%24],right=a[(i+1)%24];
       room[i]=Math.max(a[i]-.002,(a[i]*2+left+right)*.25,Math.max(left,right)-.028);
     }
   }
 },
 // 袖長佔前肢的比例、前衣長下緣、放量、下擺展開量、式樣
 cuts:{
  rain:[0.651,.320,.030,.042,'coat'], stars:[0.683,.354,.022,.010,'pajamas'],
  garden:[0.603,.357,.023,.012,'overall'],magic:[0.595,.327,.025,.055,'cape'],
  berry:[0.603,.337,.024,.043,'petal'],chef:[0.619,.340,.023,.027,'apron'],
  sailor:[0.611,.367,.019,.012,'sailor'],hike:[0.595,.352,.024,.012,'jacket'],
  snow:[0.723,.349,.031,.016,'knit'],tea:[0.587,.326,.025,.046,'petal'],
  polar:[0.643,.349,.029,.012,'knit'],holly:[0.611,.339,.028,.032,'coat'],
  rail:[0.619,.367,.023,.015,'uniform'],helper:[0.603,.356,.022,.028,'apron'],
  sport:[0.587,.399,.019,.006,'jersey']
 },
 // 版型、頸口退讓以及袖口避讓使用相同的下襬高度與摺邊厚度。
 hemHeight(hem,cos,side){
   return hem+.056*side+(.525-hem)*Math.max(0,-cos)**7
 },
 foldDepth(style){return (style==='petal'||style==='cape')?.011:.004},
 torso(P){
   const y=P[1],c=smooth(.52,.72,y),p=1-smooth(.38,.56,y),s=Math.max(1-c-p,0);
   const b=.7*smooth(.26,.03,Math.hypot(P[0],y-.52))*smooth(.05,.22,P[2]),r=1-b;
   return [[BI.Belly,b],[BI.Chest,r*c],[BI.Pelvis,r*p],[BI.Spine,r*s]]
 },
 arm(L,P){
   const u=clamp(V.dot(V.sub(P,L.j),L.d)/L.len)*4;
   const i=Math.min(u|0,3),p=u-i,v=lerp(p,p*p*(3-2*p),.5);
   return [[BI[L.n+'.0'+(i+1)],1-v],[BI[i===3?L.paw:L.n+'.0'+(i+2)],v]]
 },
 // Parametric tailored panel. Both axes can be closed, so a rolled seam has no cracks.
 patch(geo,nu,nv,point,paint,bone,opts={}){
   const {loop=true,ring=false,reverse=false,wind=0}=opts;
   const cols=nu+!loop,rows=nv+!ring,idx=(i,j)=>((i+cols)%cols)+cols*((j+rows)%rows);
   const targets=[],p=[],n=[],tri=[],base=geo.count;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const pos=point(i/nu,j/nv);targets.push(pos);p.push(pos[0],pos[1],pos[2])
   }
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const dx=V.sub(targets[idx(loop?i+1:Math.min(i+1,nu),j)],targets[idx(loop?i-1:Math.max(0,i-1),j)]);
    const dy=V.sub(targets[idx(i,ring?j+1:Math.min(j+1,nv))],targets[idx(i,ring?j-1:Math.max(0,j-1))]);
    const N=V.norm(reverse?V.cross(dy,dx):V.cross(dx,dy));
    n.push(...N);
    if(i<nu&&j<nv){
     const a=idx(i,j),b=idx(i+1,j),c=idx(i+1,j+1),d=idx(i,j+1);
     if(reverse)tri.push(a,c,b,a,d,c);else tri.push(a,b,c,a,c,d)
    }
   }
   geo.add({p,n,i:tri},[0,0,0],paint,{bone,sheen:.88,wind});
   if(wind===.6||wind===.7)for(let i=0;i<targets.length;i++)geo.m[(i+base)*4+2]=clamp(targets[i][3]/.070)
 },
 ray(t,y){
   const x=Math.sin(t),z=Math.cos(t),center=.020;
   let low=.048,high=.43;
   for(let j=0;j<14;j++){
     const mid=(low+high)*.5;
     if(torsoSDF(x*mid,y,z*mid+center)<0)low=mid;else high=mid
   }
   return (high+low)*.5
 },
 surface(key){
  const [,hem,loose,flare,style]=this.cuts[key];
  const y0=a=>this.hemHeight(hem,Math.cos(a),Math.sin(a)**2);
  return (a,y,d=0)=>{
    const down=1-smooth(y0(a),Math.max(.524,y0(a)+.080),y),front=Math.max(0,Math.cos(a)),side=Math.sin(a)**2;
    const wave=(.50+.5*Math.cos(12*a))*this.foldDepth(style);
    const extra=loose+down*(flare+wave+.025*side)+.004*front-d*.006;
    const base=this.ray(a,y),r=base+extra+d;
    return [Math.sin(a)*r,y,.020+Math.cos(a)*r]
  };
 },
 sidePocket:{angle:.525,range:.211,dy:.077,height:.071},
 guides:new Map(),
 pocketGuides(key){
   if(!this.guides.has(key)){
     const [,hem,,,style]=this.cuts[key];
     if(!['coat','jacket','pajamas'].includes(style)){this.guides.set(key,null);return null}
     const points=[],pos=this.surface(key),cut=this.sidePocket;
     for(const side of [1,-1])for(const u of [-.94,0,.94]){
       const p=pos(side*(cut.angle+cut.range*u),hem+cut.dy+cut.height*.86,u?.005:.012);
       points.push([...p,this.torso(p)])
     }
     this.guides.set(key,points)
   }
   return this.guides.get(key)
 },
 make(key){
  const [length,hem,loose,flare,style]=this.cuts[key];
  const shell=new Geo(),sleeves=new Geo(),finish=new Geo(),notions=new Geo();
  const is=(...s)=>s.includes(style);
  const y0=a=>this.hemHeight(hem,Math.cos(a),Math.sin(a)**2);
  const neck=a=>.791-.063*Math.max(0,Math.cos(a))**3;
  const pos=this.surface(key);
  const cut=(u,v,d=0)=>{const a=TAU*u;return pos(a,lerp(y0(a),neck(a),v),d)};
  const tie=P=>this.torso(P),trim='#00ff00',fabric='#ff0000',solid='#0000ff';
  const edge=(rise,mid,rad,col)=>{
    this.patch(finish,72,10,(u,v)=>{
     const a=TAU*u,t=TAU*v;
     return pos(a,rise(a)+Math.sin(t)*rad,mid+Math.cos(t)*rad)
    },col,tie,{ring:true})
  };
  this.patch(shell,72,24,(u,v)=>cut(u,v),fabric,tie);
  // 輕薄內襯及折邊，低視角也能看見下襬的厚度。
  this.patch(finish,72,22,(u,v)=>cut(u,v,-.010),solid,tie,{reverse:true});
  for(const bottom of [true,false]){
    this.patch(finish,72,5,(u,v)=>{
      const a=u*TAU,n=bottom?y0(a):neck(a);
      return pos(a,n+(bottom?-1:1)*.005*Math.sin(v*PI),-.005+.005*Math.cos(v*PI))
    },solid,tie,{reverse:bottom})
  }
  edge(a=>y0(a)+.006,-.002,.011,trim);
  edge(a=>neck(a)-.002,.003,is('knit','pajamas')?.022:.014,trim);
  if(is('knit','sailor','uniform','jersey'))edge(a=>y0(a)+.031,.001,.006,trim);
  if(is('knit','jersey')){
   this.patch(finish,72,4,(u,v)=>{const a=u*TAU;return pos(a,neck(a)-.041+v*.039,.008)},trim,tie);
   edge(a=>neck(a)-.045,.004,.012,solid)
  }
  if(is('cape','sailor','coat','uniform','jacket','pajamas','petal')){
    // 摺領前片，兩邊在前胸分開。後片分別為水手領、連帽雨衣的折帽與短披風。
    const point=(s,u,v)=>{
      const a=s*(.047+(PI-.047)*u);
      const lay=is('cape')?.086+.071*u:is('sailor')?.10+.05*u:is('petal')?.054+.024*Math.cos(a*6)**2:is('pajamas')?.066*(1-.70*u):is('coat')?.046+.052*u:.082*(1-.59*u);
      const side=smooth(.53,.94,Math.abs(Math.sin(a)));
      const y=neck(a)-.006-lay*(.62+.38*smooth(0,.115,u))*v*(1-.82*side);
      return pos(a,y,(.013+v*(is('cape','sailor')?.035:.024)+.008*Math.sin(v*PI))*(1-.68*side))
    };
    for(const sd of [1,-1]){
      const shade=is('coat','cape','uniform','jacket')?solid:trim;
      this.patch(finish,42,8,(u,v)=>point(sd,u,v),shade,tie,{loop:false,reverse:sd>0});
      const out=Array.from({length:43},(_,i)=>point(sd,i/42,1));
      finish.tube(out,is('petal')?.009:.0085,is('sailor','pajamas')?solid:trim,{bone:tie,seg:8,sm:1,sheen:1})
    }
  }
  if(is('coat','jacket','uniform','pajamas')){
   // 中心門襟、墊片、圓扣都是有側面的立體零件。
   const y1=hem+.022,y2=.65;
   this.patch(finish,8,20,(u,v)=>pos((u-.5)*.16,lerp(y1,y2,v),.004+.006*Math.sin(u*PI)),solid,tie,{loop:false});
   for(let i=0;i<3;i++){
    const y=lerp(y1+.052,y2-.029,i/2);
    const p=pos(0,y,.015);
    const q=Q.x((.51-y)*3.3);
    finish.ball(p,[.025,.025,.014],trim,{q,bone:tie,sheen:.88,seg:14});
    notions.ball(V.add(p,Q.rot(q,[0,0,.009])),[.014,.014,.009],is('pajamas')?'#efbb72':'#ffce76',{q,bone:tie,gloss:.52,seg:12})
   }
  }
  const pocket=(a0,r,y,w,color)=>{
    const first=finish.count;
    const at=(u,v)=>pos(a0+(u-.5)*2*r,y+w*(v+.18*(1-v)*Math.pow(u*2-1,4)),(is('apron','overall')?.014:.003)+.014*Math.sin(u*PI)*(.26+.74*v));
    this.patch(finish,16,8,at,color,tie,{loop:false});
    finish.tube(Array.from({length:11},(_,i)=>at(i/10,1)),.008,trim,{seg:8,sm:2,bone:tie});
    finish.tube([at(0,1),at(0,.45),at(0,0),at(.2,0),at(.5,0),at(.8,0),at(1,0),at(1,.45),at(1,1)],.0055,color,{seg:7,sm:3,bone:tie});
    (finish.pockets ||= []).push([first,finish.count]);
    // 袖口靠近時允許側袋壓平。滾邊和袋布共用同一組權重，
    // 左右接縫保持固定，中央袋口最軟，壓縮量不超過袋布本身的弧高。
    if(a0)for(let i=first;i<finish.count;i++){
      const x=finish.p[i*3],h=finish.p[i*3+1],z=finish.p[i*3+2]-.020;
      const u=clamp(.5+(Math.atan2(x,z)-a0)/(2*r)),v=clamp((h-y)/w);
      finish.m[4*i+2]=Math.sin(PI*u)*(.26+.74*v);
      finish.m[4*i+3]=.81
    }
  };
  if(this.pocketGuides(key)){
    const k=this.sidePocket;
    for(const sd of [-1,1])pocket(k.angle*sd,k.range,hem+k.dy,k.height,solid)
  }
  if(is('overall','apron')){
    for(const sd of [-1,1])this.patch(finish,6,17,(u,v)=>pos(sd*(.295+.52*v)+(u-.5)*.184,.549+.215*v,.013),trim,tie,{loop:false});
    this.patch(finish,40,15,(u,v)=>pos((u-.5)*lerp(2.03,.92,v),hem+.012+(.624-hem)*v,.010),trim,tie,{loop:false});
    for(const sd of [-1,1])notions.ball(pos(.327*sd,.609,.023),[.021,.021,.018],'#f3ac43',{bone:tie,gloss:.4,seg:12});
    pocket(0,.279,hem+.067,.112,solid)
  }
  if(is('petal','jersey','sailor','cape')){
    const p=pos(0,is('petal')?.56:.575,.029);
    const opts={bone:tie,seg:14,sheen:.75,gloss:.24};
    if(key==='berry'){
      notions.ball(p,[.059,.068,.031],'#f84957',opts);
      for(let i=-1;i<=1;i++)notions.ball(V.add(p,[.036*i,.06,.012]),[.038,.017,.021],'#74b479',{...opts,rot:[0,0,-29*i]});
      for(let i=-1;i<=1;i++)notions.ball(V.add(p,[.026*i,i?.012:-.02,.030]),.007,'#fff2c9',opts)
    }else if(is('sailor','cape')){
      for(let i=0;i<5;i++)notions.ball(V.add(p,[.026*Math.sin(i*TAU/5),.026*Math.cos(i*TAU/5),0]),[.021,.038,.013],'#ffce72',{...opts,rot:[0,0,-72*i]});
      notions.ball(p,.019,'#ffe89d',opts)
    }else{
     for(const sd of [-1,1])notions.ball(V.add(p,[sd*.021,-.002,0]),[.025,.019,.014],'#fff6ea',opts);
     for(let i=-1;i<=1;i++)notions.ball(V.add(p,[.032*i,.041-.009*Math.abs(i),0]),.013,'#fff6ea',opts)
    }
  }
  for(const L of [LIMBS.fl,LIMBS.fr]){
   const ref=V.norm(V.cross(L.d,[0,0,1])),z=V.norm(V.cross(ref,L.d));
   const weights=P=>this.arm(L,P);
   const opts={wind:L.sd===1?.6:.7};
   const end=L.len*length;
   const puff=is('petal','pajamas')?.039:is('knit','coat')?.032:.025;
   // The fourth component stores radial room in metres above the surface.
   const ring=(a,l,rad,gap)=>{
    const dir=V.add(V.mul(ref,Math.sin(a)),V.mul(z,Math.cos(a)));
    return [...V.mad(V.mad(L.j,L.d,l),dir,rad),gap]
   };
   this.patch(sleeves,32,9,(u,v)=>{
    const h=lerp(-PI/2+.002,0,v);
    return ring(u*TAU,-.012+(.094+puff)*Math.sin(h),(.094+puff)*Math.cos(h),puff)
   },solid,weights,opts);
   this.patch(sleeves,32,11,(u,v)=>{
     const d=lerp(puff,.020,v)+.004*Math.sin(v*PI);
     // 末圈伸入滾邊中線。手臂拉長時，袖口才不會和袖管分開。
     return ring(u*TAU,lerp(-.012,end,v),.094+.007*v+d,d)
   },solid,weights,opts);
   // 閉合滾邊。沿同一截面繞一周，內緣仍有 9 mm 的空間，含接縫。
   this.patch(sleeves,36,16,(u,v)=>{
     const h=v*TAU,gap=.020+.011*Math.cos(h);
     return ring(u*TAU,end+.014*Math.sin(h),.101+gap,gap)
   },trim,weights,{...opts,ring:true})
  }
  for(const piece of [shell,finish,notions])for(let i=3;i<piece.m.length;i+=4)if(piece.m[i]!==.81)piece.m[i]=.8;
  return {shell,sleeves,finish,notions}
 },
 // 穿衣時使用別針式蝴蝶結或短領巾。分開打版，領緣和布面共用
 // 胸腔的蒙皮與下巴避讓量，立體結頭不再靠一圈穿過肩膀的硬環固定。
 neckCache:new Map(),
 neckPiece(key,kind){
   const id=key+'/'+kind;
   if(this.neckCache.has(id))return this.neckCache.get(id);
   const g=new Geo(),tie=p=>this.torso(p),opts={bone:tie,sheen:1,seg:16};
   const front=(a,y,d)=>{
     const r=this.ray(a,y)+this.cuts[key][2]+.004+d;
     return [Math.sin(a)*r,y,.020+Math.cos(a)*r]
   };
   if(kind==='bow'){
     const color='#ffc456';
     for(const sd of [1,-1]){
       // 兩片向外展開的立體摺瓣，根部藏在圓形結扣下。
       this.patch(g,28,18,(u,v)=>{
         const a=TAU*u,full=Math.max(.005,round2(v,.09,.25));
         const y=.684+.011*v+(.017+.041*v)*Math.cos(a)*full;
         const d=.049+(.019+.009*v)*Math.sin(a)*full-.009*Math.cos(2*a)*Math.sin(PI*v);
         return front(sd*(.035+.374*v),y,d)
       },color,tie,{reverse:sd<0})
     }
     const at=front(0,.687,.050);
     g.ball(at,[.034,.041,.033],'#f2a448',opts);
     g.ball(V.add(at,[0,.003,.028]),.012,'#fff2ca',opts)
   }else{
     const red='#eb746b',dark='#d95756',trim='#fff0d5';
     // 短領巾從翻領下方向前繞，兩側收進衣領。結尾有雙色織紋和圓邊。
     for(const sd of [-1,1]){
       this.patch(g,24,22,(u,v)=>{
         const a=u*TAU,wide=Math.max(.004,round2(v,.16,.22));
         const k=.62-.603*v;
         const y=.723-.049*v*v+.032*Math.cos(a)*wide;
         const d=lerp(-.02,.039,smooth(0,.52,v))+.024*Math.sin(a)*wide;
         return front(sd*k,y,d)
       },red,tie,{reverse:sd>0});
       const tail=(u,v)=>{
         const a=u*TAU,edge=Math.max(.006,round2(v,.16,.092));
         const y=.677-(sd===1?.19:.157)*v+.004*Math.cos(a)*v;
         const theta=sd*(.054+.139*v+.121*Math.cos(a)*edge);
         return front(theta,y,.051+.011*Math.sin(PI*v)+.014*Math.sin(a)*edge)
       };
       this.patch(g,24,32,tail,p=>p[1]<(sd===1?.532:.565)&&p[1]>(sd===1?.511:.544)?trim:red,tie,{reverse:sd<0})
     }
     const at=front(0,.681,.047);
     g.ball(at,[.056,.044,.032],dark,opts);
     g.ball(V.add(at,[.002,.008,.011]),[.049,.042,.035],red,opts)
   }
   for(let j=3;j<g.m.length;j+=4)g.m[j]=.8;
   const result={neckPiece:kind,m:G.mesh(g),soft:0,order:1.2,bump:.71};
   this.neckCache.set(id,result);
   return result
 },
 build(key){
  if(!Object.hasOwn(this.cuts,key))return null;
  if(!this.cache.has(key)){
    const g=this.make(key);
    const parts=Object.entries(g).filter(([,v])=>v.count>0).map(([name,v])=>({name,m:Object.assign(G.mesh(v),v.pockets?{pockets:v.pockets}:{}),part:name==='notions'?0:3,two:name!=='notions',order:1.1,bump:.77}));
    this.cache.set(key,parts)
  }
  return this.cache.get(key)
 },

 // 抓握時保留布料厚度。將手持物表面細分後快取，除了小爪觸點外，
 // 只沿角色的前方移動道具，避免把袖子或已落地的腳掌反向推開。
 gripSurfaces:new WeakMap(),
 gripPoints(parts){
   if(this.gripSurfaces.has(parts))return this.gripSurfaces.get(parts);
   const cells=new Set(),points=[];
   for(const {m,skin} of parts){
     if(skin)continue;
     const b=new Float32Array(m.buf),step=m.st/4,t=m.ix;
     const at=i=>b.subarray(step*t[i],step*t[i]+3);
     for(let i=0;i<t.length;i+=3){
       const p=at(i),q=at(i+1),r=at(i+2);
       const n=Math.max(1,Math.ceil(Math.max(V.dist(p,q),V.dist(p,r),V.dist(q,r))/.024));
       for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){
          const u=j/n,v=k/n,w=1-u-v;
          const x=p[0]*w+q[0]*u+r[0]*v,y=p[1]*w+q[1]*u+r[1]*v,z=p[2]*w+q[2]*u+r[2]*v;
          const h=Math.round(x*96)*65536+Math.round(y*96)*256+Math.round(z*96);
          if(!cells.has(h)){cells.add(h);points.push(x,y,z)}
       }
     }
   }
   const out=new Float32Array(points);
   this.gripSurfaces.set(parts,out);
   return out
 },
 pawPoint(rig,k){
   const a=rig.tb,o=rig.root,c=Math.cos(o.yaw),s=Math.sin(o.yaw);
   const x=a[k]-o.x,y=a[k+1]-o.y,z=a[k+2]-o.z;
   return [x*c-z*s,y,x*s+z*c]
 },
 catchDisc(matrix,rig,at,q,scale,spin){
   const k=1-smooth(.206,.52,at[0]);
   if(!k)return;
   // 盤面隨兩爪高度和前後差傾斜，接住後飛盤的中心跟著兩爪移動。
   const l=this.pawPoint(rig,24),r=this.pawPoint(rig,52);
   const span=V.norm(V.sub(l,r)),up=V.norm(V.cross([0,0,1],span)),front=V.cross(span,up);
   const center=V.mad(V.mad(V.lerp(l,r,.5),front,.164),up,.060);
   center[2]-=.085;
   const tilt=Q.from([0,1,0],V.norm(V.mad(up,front,.22)));
   matrix.set(M.trs(V.lerp(at,center,k),Q.slerp(q,Q.mul(tilt,Q.y(spin)),k),scale))
 },
 grasp(local,id,rig){
   const parts=PROPS[id];
   if(!parts||!rig.cuffRatio)return;
   const points=this.gripPoints(parts),a=rig.tb,r=rig.root,c=Math.cos(r.yaw),s=Math.sin(r.yaw);
   const rail=[],planes=[];
   const f=rig.cuffRatio*6;
   // 前臂及袖口要完整留在外面，肉墊與柔軟布料容許輕微的接觸。
   for(const o of [0,28]){
     const add=(i,pad)=>{
       const j=Math.min(5,i|0),u=i-j,k=o+4*j;
       const x=lerp(a[k],a[k+4],u)-r.x,z=lerp(a[k+2],a[k+6],u)-r.z;
       const y=lerp(a[k+1],a[k+5],u)-r.y;
       const rad=lerp(a[k+3],a[k+7],u)+pad;
       rail.push([x*c-z*s,y,x*s+z*c,rad*rad,pad>0?o/28:-1])
     };
     for(let i=0;i<f;i++)add(i,.039);
     add(f,.039);
     // 末端受袖口截面約束，不能用一整顆球代替開口。
     const k=f|0,t=f-k,p=i=>this.pawPoint(rig,o+4*i);
     const axis=V.norm(V.lerp(V.sub(p(k+1),p(k-1)),V.sub(p(k+2),p(k)),t));
     const center=V.lerp(p(k),p(k+1),t);
     planes.push([axis[0],axis[1],axis[2],V.dot(center,axis)+.021]);
     const pad=id==='pillow'||id==='towel'?-.019:-.011;
     for(let j=3;j<=6;j++)add(j,pad)
   }
   let dz=0;
   for(let j=0;j<points.length;j+=3){
     const px=points[j],py=points[j+1],pz=points[j+2];
     const x=local[0]*px+local[4]*py+local[8]*pz+local[12];
     const y=local[1]*px+local[5]*py+local[9]*pz+local[13];
     const z=local[2]*px+local[6]*py+local[10]*pz+local[14];
     for(let i=0;i<rail.length;i++){
       const b=rail[i],dx=x-b[0],dy=y-b[1],d=b[3]-dx*dx-dy*dy;
       if(d<-.028)continue;
       // 與圓弧相切的連續延長線，跨越邊緣時不會突然跳動。
       const front=d>.0009?Math.sqrt(d):(d+.0009)/.060;
       let limit=b[2]+front;
       if(b[4]>=0){
         const plane=planes[b[4]];
         if(plane[2]>.025){
           const end=(plane[3]-x*plane[0]-y*plane[1])/plane[2];
           limit=lerp(limit,Math.min(limit,end),smooth(.025,.15,plane[2]))
         }
       }
       dz=Math.max(dz,limit-z)
     }
   }
   local[14]+=dz
 },

 draw(list,alpha){
   if(!W.jacket)return;
   for(const x of this.build(W.jacket.key)||[])list.push({...x,alpha})
 }
};
