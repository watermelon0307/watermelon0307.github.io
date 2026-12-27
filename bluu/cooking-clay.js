'use strict';
/* One tabletop unit is a plate radius. The plate, the contents and each
   bite can be placed separately. Each ingredient keeps a modeled cut side. */
const CookClay=(()=>{
 const {pod,skin,ring,path,palette,rad,fade,leaf}=Harvest;
 const {cos,sin,sqrt,min,max,pow,abs,exp}=Math;
 const zero=[0,0,0],gold='#df9944',white='#fff2d7',bone='#ffe1af',fresh='#73b949',green='#358641';
 const sheen={gloss:.52,sheen:.32},wet={gloss:.73,sheen:.22},pottery={gloss:.35,sheen:.41};
 const ball=(g,p,r,c,o={})=>g.ball(p,r,c,{seg:12,...o});
 const squish=(g,p,sz,c,o)=>pod(g,p,sz,c,{seg:20,rows:13,power:.74,...sheen,...o});
 const grain=(g,p,sz,c,rot)=>ball(g,p,sz,c,{rot,seg:7,gloss:.2});
 const stroke=(g,p,r,c,o)=>g.tube(p,r,c,{sm:2,seg:7,...o});
 const band=(g,p,r,w,c,rot=zero,scale=1)=>g.torus(p,r,w,c,{sr:14,sc:5,scale,rot,...sheen});
 const spot=(g,p,r,c,rot=zero)=>g.box(p,[r*1.22,r*.74,r],r*.23,c,{seg:1,...sheen,rot});
 const swirl=(g,center,r,n,col,thick=.015,height=.064)=>{
    stroke(g,path(38,t=>{const a=t*TAU*n,k=r*(1.1-.47*t);return V.add(center,[k*sin(a),height*t+.009*cos(8*a),k*cos(a)])}),thick,col,{...sheen,sm:1})
 };
 // Thin rings of scallion, angled cut chives, and pepper squares.
 function top(g,p,k=1,n=5,mode='green',seed=17){
   const rng=seeded(seed);
   g.group(p,zero,()=>{
     for(let j=0;j<n;j++){
       const a=(j+.36)*2.4+seed,r=.03*sqrt(j+.25),x=sin(a)*r,z=cos(a)*r,b=[x,.009+.008*cos(a),z];
       if(mode==='seed')grain(g,b,[.012,.008,.024],j%4?'#ffe3ad':'#f4d69a',[12,rng()*180,-5]);
       else if(mode==='chili'&&j%6!==4)spot(g,b,.034+rng()*.012,j%5?'#e52c19':'#ff6521',[4,j*53,14*(rng()-.5)]);
       else if(mode==='gold'&&j%8!==4)spot(g,b,.029+rng()*.016,j%4?'#ffcc60':'#ed9534',[4,j*31,17*(rng()-.5)]);
       else if(j%2===0)band(g,b,.029,.009,j%3?fresh:green,[9+j*2,6*j,31*j],[1,.89,1.22]);
       else g.box(b,[.035,.027,.062],.008,j%3?'#35853b':'#94cb51',{seg:1,...sheen,rot:[-13,21*j,26]})
     }
   },k)
 }
 function sprig(g,p,k=1,turn=0){
   g.group(p,[0,turn,0],()=>{
     stroke(g,[[0,0,0],[.056,.048,.05],[.15,.078,.081]],.006,'#52913c');
     for(const [x,y,z,r] of [[.04,.04,.112,-38],[.142,.082,.035,110],[.13,.076,.121,34]]){
       g.group([x,y,z],[-8,r,0],()=>{
         ball(g,zero,[.048,.014,.089],x===.04?'#569737':'#7bbf48',{gloss:.22});
         stroke(g,[[0,.002,-.07],[0,.014,0],[0,.009,.052]],.003,'#c2df72')
       })
     }
   },k)
 }
 function star(g,p,k=1){
   g.group(p,[13,15,-4],()=>{
     ring(8,a=>{
       const b=rad(.057,a,.02);
       ball(g,b,[.026,.019,.064],'#76331a',{rot:[-7,a/DEG,0],seg:8});
       ball(g,rad(.061,a,.035),[.013,.009,.045],'#3e2116',{rot:[-7,a/DEG,0],seg:7})
     })
   },k)
 }
 function dishShape(d){
   const bowl=d.plate==='bowl',deep=d.plate==='deep',long=d.plate==='long',wide=d.plate==='tray';
   return {base:bowl?.307:deep?.203:.071,sx:long?1.28:wide?1.13:1,sz:long?.75:wide?.854:1,rim:bowl?.425:deep?.31:.174}
 }
 function plate(g,d){
   const b=dishShape(d),h=b.rim,y=b.base,bowl=d.plate==='bowl',deep=d.plate==='deep';
   const glaze=({jade:'#cceddf',blue:'#f6fbff',deep:'#fff3dd',bowl:'#fffcf1',tray:'#fff5dd',long:'#fcfffe'})[d.plate]||'#fffaf6';
   const trim=d.plate==='blue'?'#376599':d.plate==='jade'?'#469c89':d.plate==='white'?'#c79245':BluuTheaterBook.styles[d.region][4];
   const floor=bowl?.34:deep?.44:.53;
   g.group(zero,zero,()=>{
     // A porcelain foot, a separate inner wall and a softly rolled rim.
     g.lathe(zero,[[0,.015],[floor-.052,.015],[floor-.05,.007],[floor-.037,0],[floor-.009,0],[floor,.007],
       [floor,.031],[floor+.052,.034],[.684,.045+(bowl?.061:deep?.034:0)],[.791,h*.422],[.898,h*.636],[.968,h*.836],
       [.997,h-.019],[.999,h-.007],[.991,h],[.977,h+.005],[.947,h-.002],[.903,h-.019],
       [.803,Math.max(y-.022,h*.726)],[.68,y-.029],[0,y-.03]],glaze,{seg:68,...pottery});
     g.torus([0,h+.002,0],.97,.008,trim,{sr:72,sc:7,gloss:.4});
     if(bowl||deep){
       g.torus([0,h*.799,0],.964,.009,trim,{sr:68,sc:7});
       ring(34,(a,i)=>ball(g,rad(.91,a,h*.621),[.018,.029,.012],i%2?trim:'#d1b17b',{seg:8,rot:[24,a/DEG,0]}))
     }else{
       g.torus([0,h-.017,0],.906,.004,trim,{sr:72,sc:6});
       if(d.plate==='blue'||d.plate==='long')ring(10,(a,i)=>{
         g.group(rad(.936,a,h-.013),[0,a/DEG,0],()=>{
           for(let s of [-1,1])ball(g,[.029*s,.003,0],[.032,.006,.012],trim,{seg:7,rot:[0,-15*s,0]});
           ball(g,[0,.011,.017],.008,trim,{seg:7})
         })
       })
     }
   },[b.sx,1,b.sz])
 }
 function liquid(g,d,at=zero,r=.77,height=.032){
    const mix=palette(d.i===5?'#673314':'#642412',d.i===19?'#c18a56':d.tint);
    g.cyl([at[0],at[1]-height,at[2]],r*.91,r,height,.014,(p,n,l)=>mix(.86+.092*cos(l[0]*22+6*l[2])+.082*sin(18*l[2])),{seg:56,...wet});
    if([5,7,18].includes(d.i)){
      const rng=seeded(d.i*223);
      ring(26,(a,i)=>ball(g,V.add(at,rad(r*(.53+rng()*.415),a,0)),[.018+.016*rng(),.004,.016+.014*rng()],i%3?'#ef9a3b':'#ffce58',{seg:7,...wet}))
    }
 }
 function bed(g,d){
   const b=dishShape(d),y=b.base,pan=[5,7,18].includes(d.i);
   if([4,11,16].includes(d.i))return;
   g.group([0,y,0],zero,()=>liquid(g,d,zero,pan?.837:[12,13,15].includes(d.i)?.732:.786,pan?.066:.029),[b.sx,1,b.sz])
 }
 function greens(g,p,size=1,t=0){
   g.group(p,[0,t,0],()=>{
    for(let j=0;j<3;j++){
     const a=(j-1)*.65;
     const c=j%2?'#639d40':'#559437';
     g.group([sin(a)*.072,0,cos(a)*.052],[0,a/DEG,0],()=>{
       squish(g,[0,.059,.105],[.102,.035,.143],c,{rot:[-21,0,-6],wobble:.088,ribs:7,ridge:.058,seg:17,rows:9});
       stroke(g,[[0,0,-.088],[0,.036,.002],[0,.095,.188]],t=>.03*(1-.8*t),'#b8d568')
     })
    }
   },size)
 }
 function pork(g,cooked=true){
   // Irregular rings are shared between skin, fat and lean meat.
   const cs=cooked?['#762710','#b84e20','#e59845','#913211','#ecac5f','#c35b24','#a73511']:['#d87268','#eb9085','#ffe8d4','#f79788','#ffe0c4','#df8975','#f3b488'];
   const at=(a,t)=>{
     const s=sin(a),c=cos(a),r=(t<.08?.91+t*1.12:t>.89?1-.065*((t-.89)/.11)**2:1);
     const x=Math.sign(s)*abs(s)**.36*r,z=Math.sign(c)*abs(c)**.34*r;
     return [x*(.295+.006*sin(12*t+a*4)),.43*t+.017*cos(a*2+1.7*t)+.009*sin(5*a+2*t)+.017,z*.273]
   };
   const levels=[0,.21,.27,.56,.68,.817,.92,1];
   for(let j=0;j<7;j++){
     const a=levels[j],b=levels[j+1],mix=palette(cs[j],cs[Math.max(0,j-1)]);
     g.add(skin((u,v)=>at(u*TAU,lerp(a,b,v)),44,4),zero,(p,n,l)=>mix(.19+.16*sin(l[1]*42+18*l[0])),j>3?wet:sheen)
   }
   g.box([0,.037,0],[.542,.065,.496],.032,cs[0],{seg:3,...sheen});
   // A single continuous soft cap with a horizontal tangent at the crown.
   const cap=palette(cooked?'#8a270c':'#f8c88e',cooked?'#dc5812':'#ffc9a2');
   g.add(skin((u,t)=>{
     const a=TAU*u,p=at(a,1),r=cos(t*1.570796327);
     const y=.449+(p[1]-.449)*r*r*r+.091*sin(1.570796327*t)**.58;
     return [p[0]*r,y,p[2]*r]
   },44,17),zero,(p,n,l)=>cap(.53+.24*sin(15*l[2])+l[0]*.58),wet);
   if(cooked)for(const j of [0,1,2]){
     const a=1.62+j*2.14;
     const p=at(a,.98);stroke(g,[p,at(a-.02,.87),at(a,.77-j*.057)],t=>.014-.003*t,'#b54410',wet)
   }
 }
 function joint(g,p,scale=1,rot=zero){
   g.group(p,rot,()=>{
      g.cyl([0,-.124,0],.073,.068,.254,.011,'#efbc83',{seg:16,...sheen});
      for(let s of [-1,1]){
        squish(g,[.039*s,.12,0],[.067,.048,.08],bone,{seg:12,rows:7});
        ball(g,[.039*s,.161,0],[.039,.009,.037],'#bf6634',{seg:9})
      }
   },scale)
 }
 function knuckle(g,ready){
   const color=ready?fade('#602512','#c7481c',0,.63,.097):fade('#d7766c','#f6b7a0',0,.73,.067);
   squish(g,[-.062,.306,0],[.632,.336,.553],color,{taper:-.15,bend:.04,wobble:.049,ribs:6,ridge:.025,seg:42,rows:24,...wet});
   squish(g,[.194,.506,-.04],[.312,.21,.318],color,{rot:[8,14,-37],wobble:.042,...wet});
   joint(g,[.369,.663,-.063],1.13,[-12,0,-42]);
   for(let j=0;j<3;j++){
     const x=.084-j*.151;
     stroke(g,[[x,.647,.073],[x,.572,.312],[x+.005,.396,.545],[x-.045,.268,.57]],t=>.013*sin(t*PI)+.004,ready?'#77210e':'#d47568',{...wet})
   }
 }
 function rib(g,ready=true,seed=3){
   const color=ready?fade('#7d2112','#e25322',-.128,.28,.063):fade('#c77166','#fbad91',-.16,.28,.059);
   g.group([0,.119,0],[-4,0,-4],()=>{
     for(let s of [-1,1]){
       ball(g,[.213*s,.018,-.022],[.055,.063,.056],bone,{seg:10});
       ball(g,[.265*s,.019,-.022],[.006,.038,.035],'#d28755',{seg:10})
     }
     squish(g,zero,[.225,.126,.139],color,{power:.61,ribs:3,ridge:.043,wobble:.052,rows:12,seg:19,...wet});
     const stripe=ready?'#ce561e':'#fff0dc';
     stroke(g,[[-.185,.074,.099],[-.078,.061,.134],[.048,.038,.139],[.186,.068,.109]],.011,stripe,sheen);
     if(ready)top(g,[0,.129,0],.9,6,'seed',seed)
   })
 }
 function lamb(g,ready){
   stroke(g,[[.015,.111,.015],[.026,.13,-.166],[.036,.147,-.391],[.091,.206,-.591]],t=>.041+.017*Math.cos(6.3*t),bone,sheen);
   ball(g,[.091,.209,-.586],[.069,.063,.082],bone);
   squish(g,[.01,.126,0],[.212,.125,.261],ready?'#d47635':'#ffba92',{wobble:.044,ribs:3,ridge:.062});
   squish(g,[0,.154,.015],[.193,.115,.214],ready?'#a54d24':'#d56d54',{wobble:.04});
   if(ready){
     for(let j=-1;j<=1;j++)stroke(g,path(9,t=>{const x=(t-.5)*.242,z=j*.065+x*.44;return [x,.155+.116*sqrt(max(.02,1-(x/.202)**2-(z/.218)**2)),z]}),.009,'#6f3118',{sm:1});
     top(g,[.011,.27,.045],.77,6,'gold')
   }
 }
 function chunk(g,c,sz=[.253,.206,.243],ss=1){
   const a=palette(c,'#ffe0a8');
   const k=(p,n,l)=>a(.054+.09*sin(l[0]*58+17*l[2]+4*l[1]+ss)+.061*cos(33*l[1]));
   squish(g,[0,sz[1]*.48,0],[sz[0]*.52,sz[1]*.53,sz[2]*.54],k,{seg:20,rows:14,ribs:5,ridge:.024,power:.458,taper:.04,wobble:.051,twist:.24,...wet});
   const high=sz[1];
   stroke(g,[[-.33*sz[0],.65*high,.46*sz[2]],[-.21*sz[0],.815*high,.474*sz[2]],[.091*sz[0],.76*high,.50*sz[2]],[.38*sz[0],.54*high,.498*sz[2]]],t=>.0095*sin(PI*t)+.002,a(.32),wet);
   for(let k=-1;k<=1;k++){
     const z=(.08*k+.039)*sz[2];
     stroke(g,[[-.372*sz[0],.936*high,z-.029],[-.049*sz[0],high+.002,z],[.29*sz[0],.951*high,z+.038]],.0047,a(.17),wet)
   }
 }
 function meatball(g,ready){
   const k=ready?'#a9491c':'#dc7d6f';
   const mix=palette(k,ready?'#e68535':'#ffcaac');
   const R=seeded(108);
   squish(g,[0,.281,0],[.32,.294,.32],(p,n,l)=>mix(.36+.2*sin(40*l[0])*sin(28*l[1])+.16*cos(32*l[2])),{wobble:.021,radial:(y,a)=>1+.009*cos(a*13+16*y),power:.955,seg:36,rows:25,...wet});
   for(let j=0;j<67;j++){
     const a=R()*TAU,v=R()*1.3,y=.281+sin(v)*.288,r=.315*cos(v);
     ball(g,rad(r,a,y),[.015,.012,.019],j%4?k:'#cc6d2f',{seg:6,gloss:.42})
   }
   if(ready)top(g,[0,.573,0],1,4)
 }
 function wing(g,ready){
   const k=ready?fade('#a74613','#e78520',-.15,.33,.079):fade('#dd8580','#ffc296',-.16,.34,.04);
   squish(g,[-.084,.116,.028],[.21,.126,.142],k,{rot:[0,-21,13],wobble:.049,ribs:3,ridge:.041,...wet});
   squish(g,[.086,.087,-.04],[.222,.082,.109],k,{rot:[0,26,-12],wobble:.055,taper:-.04,...wet});
   squish(g,[.275,.068,-.006],[.161,.051,.06],ready?'#a9410d':'#f1b29d',{rot:[12,-31,0],wobble:.042,...wet});
   if(ready){
     for(let j=0;j<3;j++){
       const x=-.19+.073*j,y=.242+.01*j-.042*(j===0);
       stroke(g,[[x-.02,y-.027,-.028],[x,y,.026],[x+.021,y-.018,.076]],t=>.006*sin(PI*t)+.004,'#883815')
     }
     top(g,[-.054,.252,.027],.83,6,'seed')
   }
 }
 function cap(g,k=1){
   g.cyl([0,0,0],.058,.065,.085,.009,'#f4d7ab',{seg:13});
   squish(g,[0,.094,0],[.17,.078,.169],fade('#633016','#9e4e1f',-.06,.15,.037),{...sheen,wobble:.024});
   if(k)for(let i=0;i<3;i++){
     const a=PI/3*i;
     stroke(g,path(8,t=>{const d=2*t-1;return [sin(a)*d*.117,.174-.019*d*d,cos(a)*d*.117]}),t=>.0155*sin(t*PI)+.001,'#ffda9d',{sm:1})
   }
 }
 function leg(g,ready){
   // Tapered drumstick, shank and exposed golden joint.
   g.group([0,.132,.006],[94,0,9],()=>{
    stroke(g,[[0,0,-.06],[.026,-.18,-.019],[.05,-.291,.079]],t=>.073-t*.027,ready?'#cb791b':'#db835f',sheen);
    squish(g,[0,.061,0],[.158,.226,.14],ready?fade('#bb5a12','#ffcc51',-.21,.42,.083):'#f3a675',{taper:.31,ribs:4,ridge:.028,tilt:-.032,seg:24,...wet});
    for(let s of [-1,1])squish(g,[.053+.028*s,-.31,.075],[.042,.055,.045],bone,{seg:12,rows:7})
   })
 }
 function chicken(g,ready=true){
    const skin=ready?fade('#c27925','#ffca55',-.24,.5,.043):'#eea883';
    squish(g,[0,.264,0],[.44,.273,.553],skin,{seg:36,rows:22,...sheen});
    for(let s of [-1,1]){
      g.group([.366*s,.075,.182],[0,158+26*s,0],()=>leg(g,ready),1.15);
      squish(g,[.387*s,.277,-.138],[.108,.13,.255],skin,{rot:[-16,18*s,0]})
    }
    if(ready)top(g,[0,.533,0],1.59,12)
 }
 function wedge(g,red=true){
    // Telescope of three arcs leaves both seed faces visible.
    const c=red?'#cf2920':'#82ae43';
    for(const [size,k] of [[1,c],[.933,red?'#ff6e3e':'#eeffbd'],[.798,red?'#ec381a':'#d9f792']]){
     g.group([0,.026,0],zero,()=>{
       const f=(u,t)=>{const a=PI*(u-.5),b=lerp(-.66,.66,t);return [.16*sin(a)*size,.16*cos(b)*cos(a)*size,.16*sin(b)*cos(a)*size]};
       g.add(skin(f,25,7),zero,k,sheen);
       for(let s of [-1,1])g.add(skin((u,t)=>{const p=f(s>0?1-u:u,s>0?1:0);return V.mul(p,t)},25,2),zero,k,sheen)
     },[1,k===c?1:1.02,1])
    }
    for(let s of [-1,1])for(let j=-1;j<=1;j++)grain(g,[.065*j,.088-.012*j*j,s*(.054-.012*j*j)],[.011,.016,.009],'#ffdc86',[0,0,14*j])
 }
 // Shell ridges, claws and fins are real objects, including the underside.
 function crab(g,ready){
   const c=ready?'#ec441e':'#598784',deep=ready?'#b12115':'#415960',light=ready?'#fa8932':'#94bc9b';
   squish(g,[0,.142,-.04],[.363,.142,.283],bone,{wobble:.012});
   for(const s of [-1,1]){
    for(let j=0;j<4;j++){
      const nz=.089-.088*j,step=.28-.149*j,l=.69+.099*sin(j*1.3)-.04*j;
      const path=[[.215*s,.161,nz],[.47*s,.244,nz+.43*step],[l*s,.165,nz+.72*step],[s*(l+.022),.053,nz+step]];
      for(let a=0;a<3;a++){
        stroke(g,[path[a],path[a+1]],t=>(.057-a*.012)*(1.09-(a===2?.96:.24)*t),a===2?deep:c,{seg:9,...sheen});
        ball(g,path[a],.052-a*.009,light,{seg:9})
      }
    }
    stroke(g,[[.197*s,.16,.114],[.419*s,.19,.246],[.557*s,.131,.414]],t=>.083-.011*t,deep,sheen);
    g.group([.364*s,.168,.46],[0,4*s,0],()=>{
     squish(g,[.096*s,.017,.012],[.163,.111,.133],c,{ribs:4,ridge:.05,wobble:.051});
     for(let k of [1,-1])stroke(g,[[.022*s,.025+k*.048,0],[-.094*s,.017+k*.056,.017],[-.189*s,.01+k*.021,.024]],t=>.052*(1-.92*t),k===1?c:deep,sheen);
     for(let k=0;k<5;k++)ball(g,[s*(.194-k*.028),.074+.061*sin(k*.52),.012],.014,light,{seg:7});
    })
   }
   squish(g,[0,.257,-.018],[.463,.175,.331],fade(deep,light,-.08,.25,.026),{seg:48,rows:21,power:.79,wobble:.006,ribs:8,ridge:.016,...wet});
   ring(18,(a,i)=>{
      const x=.442*sin(a),z=-.01+.328*cos(a);
      stroke(g,[[x*.935,.244,z*.935],[x*1.06,.267,z*1.05]],t=>.04*(1-.91*t),c,{seg:7})
   });
   for(let s of [-1,1]){
     ball(g,[s*.113,.278,.293],.045,deep);ball(g,[s*.113,.29,.318],.029,'#4e291e');
     for(let i=0;i<3;i++)ball(g,[s*(.132+.065*i),.429-.011*i-.012*i*i,-.051],.021,light,{seg:8})
   }
   if(ready)top(g,[0,.437,-.032],1.36,12)
 }
 function prawn(g,ready=true,curled=true){
    const color=ready?'#ef4d24':'#839995',light=ready?'#ff9b58':'#a8beb4',accent=ready?'#aa3122':'#526264';
    const curve=curled?2.19:.67;
    const p=t=>[(1-cos(curve*t))*.365/curve,.061+.023*sin(PI*t),-.35*t+.018*t*sin(curve*t)];
    g.group([-.078,.012,.127],[0,-20,0],()=>{
      // Plump abdomens are articulated into six shells.
      for(let j=0;j<6;j++){
        const k=j/6,ctr=p(k),h=.083-.035*k;
        g.group(ctr,[4,-28*sin(k*curve),0],()=>{
          squish(g,zero,[h,h,.073],j%2?color:light,{power:.73,rows:7,seg:12,wobble:0,...wet});
          stroke(g,path(7,t=>[sin((t-.5)*2.87)*h,cos((t-.5)*2.87)*h,.015]),.006,ready?'#ffcd99':'#d8e7cf',{sm:1,seg:6});
          for(let s of [-1,1])if(j<4)stroke(g,[[s*h*.72,-.019,.016],[s*h*1.17,-.038,-.031],[s*h*1.36,-.039,-.045]],.005,accent,{sm:1,seg:5})
        })
      }
      const b=p(1);
      for(let j=-1;j<=1;j++)squish(g,V.add(b,[j*.034,0,-.048]),[.032,.018,.073],j?color:accent,{rot:[-4,-28*j-9,0],rows:6,seg:10});
      squish(g,[0,.073,.1],[.091,.088,.146],color,{power:.94,ribs:5,ridge:.022,rows:10,seg:16,...wet});
      stroke(g,[[0,.109,.161],[0,.137,.269]],t=>.022*(1-.95*t),accent);
      for(let s of [-1,1]){
        ball(g,[.058*s,.119,.185],.019,'#39261c',{seg:8,gloss:.42});
        stroke(g,[[.03*s,.105,.215],[.09*s,.172,.244],[.133*s,.17,.164],[.154*s,.129,.041]],t=>.0055*(1-.75*t),color,{sm:3,seg:5})
      }
    })
 }
 function shell(g,ready=true){
   const rim=ready?'#e49c74':'#927080';
   const fn=(u,t)=>{
      const a=(u-.5)*2.5,b=sin(PI*u*22),r=t*(.272+.047*sin(PI*u)+b*.007);
      return [sin(a)*r,.033+.02*(1-t)+t*t*(.064+.013*b),cos(a)*r-.136]
   };
   g.add(skin((a,t)=>fn(1-a,t),55,12),zero,(p,n,l)=>l[1]>.096?rim:'#fff1d5',pottery);
   g.add(skin((a,t)=>V.sub(fn(a,t),[0,.018,0]),55,12),zero,fade(rim,'#ffcfad',0,.1,.06),pottery);
   for(let j=1;j<22;j+=2)stroke(g,path(8,t=>V.add(fn(j/22,.29+.71*t),[0,.004,0])),.007,'#f5b48c',{sm:1,seg:5});
   stroke(g,path(42,t=>V.sub(fn(t,1),[0,.009,0])),.011,rim,{sm:2,seg:6});
   for(let s of [0,1])stroke(g,[fn(s,0),fn(s,.5),fn(s,1)],.01,rim);
   if(ready){
     for(let j=0;j<3;j++)swirl(g,[0,.074+j*.013,.024],.177-.012*j,2.34,j===1?'#e9b470':'#ffe5b6',.013,.061)
   }
   g.cyl([0,.104,.009],.118,.109,.078,.026,ready?'#ffdc97':'#f5c8a3',{seg:24,gloss:.47});
   squish(g,[0,.172,.011],[.109,.016,.11],'#fff1bb',{seg:14,rows:8});
   if(ready){top(g,[0,.181,0],.946,12,'gold');top(g,[0,.203,.016],.91,8,'chili')}
 }
 function abalone(g,ready=true){
   const blue=ready?'#795333':'#499585';
   squish(g,[0,.057,0],[.192,.061,.253],blue,{wobble:.048,seg:22,rows:9,taper:.104});
   squish(g,[0,.094,0],[.18,.058,.229],ready?'#8e411f':'#cec18a',{wobble:.047,ribs:11,ridge:.028,...wet});
   squish(g,[0,.135,0],[.142,.047,.19],ready?'#cf6f26':'#ffdb95',{power:.6,...wet});
   for(let s of [-1,1])for(let j=-1;j<=1;j++){
     stroke(g,path(9,t=>{
       const w=sqrt(1-j*j*.164)*2*(t-.5)*.889,k=j*.4;
       const x=(k+w)*.707,z=(k-w)*.707*s;
       return [.14*x,.178-.019*(x*x+z*z),.187*z]
     }),.007,ready?'#9b3d0b':'#d1ab66',{sm:1,seg:6})
   }
   for(let j=0;j<5;j++)ball(g,[-.177+.027*abs(j-2),.098,.062*(j-2)],.018,ready?'#dda350':'#b3d6bd',{seg:7})
 }
 function fin(g,p,color,turn=0,size=1){
   g.group(p,[0,turn,0],()=>{
     for(let j=-2;j<=2;j++){
       const a=j*.27;
       squish(g,[.122*cos(a),sin(a)*.131,0],[.143,.042,.027],color,{seg:11,rows:6,rot:[0,0,a/DEG],wobble:.007});
       stroke(g,[[0,0,.019],[.198*cos(a),sin(a)*.207,.018]],t=>.007*(1-.88*t),'#ffa74c',{seg:5})
     }
   },size)
 }
 function fish(g,ready=true,head=false){
   const skinColor=ready?head?'#ab724f':'#dd7927':'#708e91',c=ready?'#a3411e':'#537272',glint=ready?'#f3b345':'#abc7ac';
   if(!head){
     squish(g,[0,.203,-.01],[.692,.198,.224],fade(c,glint,-.14,.372,.114),{power:.88,bend:.031,wobble:.022,seg:40,rows:22,...wet});
     // Sweep the tail and layer scored diamonds over the curved flank.
     for(let j=-2;j<=2;j++){
       const x=j*.19,h=.445-.017*j*j;
       g.group([x,.249-.018*j*j,.018],[0,-12,-5*j],()=>{
         squish(g,zero,[.127,.193,.254],ready?fade('#aa3b11','#fdaa2a',-.134,.301,.041):glint,{power:.63,wobble:.043,rows:14,seg:20});
         stroke(g,[[.013,.09,-.211],[0,.186,-.115],[0,.198,.044],[.016,.167,.182],[.054,.014,.267],[.052,-.065,.247]],t=>.019*(1.12-.32*t),ready?'#a43710':'#e1afa1',wet);
         if(ready){
           for(let i of [-1,0,1])stroke(g,[[.052,.093+i*.053,.197],[-.024,.074+i*.049,.251],[-.082,.051+.045*i,.208]],.008,'#ffd169')
         }
       })
       if(ready)stroke(g,[[x-.082,h-.008,-.058],[x-.017,h+.016,.081],[x+.047,h-.056,.195],[x+.051,h-.212,.278],[x+.078,h-.298,.246]],t=>(.041+.012*cos(8*t))*(1-.62*t),'#da4016',wet)
     }
     g.group([.599,.222,.014],[0,0,21],()=>fin(g,[0,0,0],c,0,1.53));
     g.group([.581,.235,.027],[0,0,22],()=>fin(g,[0,0,0],glint,0,1.25));
     squish(g,[.723,.252,0],[.11,.048,.083],skinColor);
     if(ready){
      stroke(g,[[-.58,.327,.016],[-.437,.387,.018],[-.209,.437,-.046],[0,.457,.032],[.204,.436,-.018],[.439,.389,.04],[.542,.294,.01]],.043,'#d84110',wet);
      top(g,[0,.497,0],1.38,10,'green')
     }
   }
   g.group(head?[-.243,0,.048]:[-.62,0,0],[0,-6,0],()=>{
     squish(g,[-.056,.22,0],[.286,.224,.243],skinColor,{power:.984,taper:-.098,wobble:.014});
     for(let s of [-1,1]){
       const ro=[0,-23*s,0];
       ball(g,[-.178,.273,.208*s],[.067,.063,.029],white,{seg:16,rot:ro});
       ball(g,[-.191,.278,.227*s],[.034,.041,.021],'#312723',{gloss:.62,rot:ro});
       ball(g,[-.202,.298,.242*s],.01,'#fffdf8',{seg:7});
       stroke(g,[[.012,.392,.139*s],[.063,.269,.222*s],[.037,.118,.192*s]],.009,c)
     }
     squish(g,[-.304,.165,0],[.075,.029,.111],ready?'#b63c22':'#aa7160');
     if(head){
        squish(g,[.251,.184,.007],[.382,.175,.276],ready?'#ffdfb7':'#e4a497',{power:.55});
        for(let s of [-1,1])for(let i=0;i<4;i++)squish(g,[.139+.12*i,.179,.165*s],[.126,.152,.155],ready?fade('#b46136','#ffe6b3',-.1,.233):'#f8ac8c',{power:.58,rot:[0,7*i,19],rows:8,seg:10});
        if(ready){
          squish(g,[.26,.338,0],[.365,.039,.287],'#ce3b16',{power:.55,seg:24,rows:8});
          for(let i=0;i<7;i++)for(let k=-4;k<=4;k++){
           const f=.102*i-.024,b=k*.059;
           spot(g,[f,.381-.033*abs(b)*3+.019*sin(2*k+i),b],.064,(i+k)%4?'#df2612':'#ff5b20',[4,13*i*k,10])
          }
          top(g,[.276,.418,.039],1.61,13);for(let j=0;j<3;j++){const x=.125+j*.163;stroke(g,[[x,.372,.25],[x+.036,.264,.318],[x+.056,.108,.295]],.016,'#db3a15',wet)}
        }
     }
   },head?1.188:.872);
   if(!head&&ready)for(let x of [-.34,.28])stroke(g,[[x,.394,.078],[x+.033,.296,.216],[x+.013,.173,.24],[x+.074,.064,.264]],t=>.023*(1-.4*t),'#c63514',wet)
 }
 function rice(g,k=0){
   const R=seeded(91+k);
   chunk(g,'#c77d46',[.346,.196,.264]);
   for(let j=0;j<128;j++){
      const a=R()*TAU,v=R()*2-1,r=sqrt(1-v*v);
      const X=.176*sin(a)*r,Y=.117*v,Z=.147*cos(a)*r;
      const m=.979/max(abs(X)/.176,abs(Y)/.117,abs(Z)/.147);
      grain(g,[X*m,.113+Y*m,Z*m],[.013,.012,.032],j%3?'#ffcc84':'#ffefbd',[R()*140,180*R(),R()*120])
   }
 }
 function tendon(g,ready){
   const p=[[0,.08,.203],[-.019,.115,.046],[.042,.12,-.115],[.025,.081,-.21]];
   stroke(g,p,t=>.085-.015*t+.014*sin(t*8),ready?'#c75e19':'#f2bea2',{...wet,seg:13,sm:4});
   stroke(g,p.map(q=>V.add(q,[.012,.078,0])),t=>.012+.006*sin(4*t),ready?'#f49733':'#ffd8aa',{...wet,seg:6,sm:4})
 }
 function onion(g){
   g.group([0,.055,0],[90,0,-12],()=>{
     g.cyl([0,-.218,0],.058,.063,.42,.014,fade('#88a933','#e8dd98',-.21,.397,.05),{seg:14,gloss:.5});
     band(g,[0,.195,0],.041,.013,'#7a9130');
     ball(g,[0,.202,0],[.03,.007,.03],'#789143')
   })
 }
 function breading(g,ready){
   squish(g,[0,.144,0],[.168,.136,.209],ready?'#ae4c1c':'#eea18a',{ribs:3,ridge:.096,wobble:.097,...wet});
   joint(g,[.002,.208,-.051],.82,[-39,0,-14]);
   for(let s of [-1,1])squish(g,[s*.065,.085,.117],[.088,.088,.114],ready?'#8d3218':'#ee9077',{rot:[-4,12*s,-17]})
 }
 function protein(g,d,cooked=true,seed=1){
   switch(d.i){
    case 1:return pork(g,cooked);
    case 2:return knuckle(g,cooked);
    case 3:return rib(g,cooked,seed);
    case 4:return lamb(g,cooked);
    case 5:return chunk(g,cooked?'#94471e':'#d05e55',[.288,.241,.269],seed);
    case 6:return tendon(g,cooked);
    case 7:return meatball(g,cooked);
    case 8:return wing(g,cooked);
    case 9:case 10:return chunk(g,cooked?d.i===9?'#af5723':'#793319':'#de8271',[.276,.214,.237],seed);
    case 11:return chicken(g,cooked);
    case 12:return crab(g,cooked);
    case 13:case 14:return fish(g,cooked,d.i===13);
    case 15:return prawn(g,cooked,cooked);
    case 16:return shell(g,cooked);
    case 17:return breading(g,cooked);
    case 18:chunk(g,cooked?'#ad6539':'#df8874',[.289,.186,.286]);joint(g,[0,.163,0],1.22,[6,8,22]);return;
    case 19:return cooked?rice(g,seed):rib(g,false,seed);
    case 20:return abalone(g,cooked);
   }
 }
 // Each XYZ placement is measured from the inner dish surface. Consumers can
 // take the pieces one at a time without rebuilding the static mesh.
 function layout(d){
    const q=[],R=seeded(32+d.i);
    const put=(type,x,z,y=0,yaw=0,sz=1,pitch=0,roll=0)=>q.push({type,p:[x,y,z],rot:[pitch,yaw,roll],sz});
    const item=(...v)=>put('main',...v),around=(n,r,fn,off=0)=>{
      ring(n,(a,i)=>fn(r*sin(a),r*cos(a),-a/DEG,i,a),off)
    };
    switch(d.i){
      case 1:
        for(let s of [1,-1])put('greens',.452*s,-.32,.042,154*s,.99);
        item(-.306,-.213,-.01,-11,.98);item(.334,-.176,-.01,9,1);
        item(.025,.315,.012,-19,1.04);break;
      case 2:put('greens',.382,-.422,.008,153,1.15);item(0,0,.002,-10,.98);put('greens',-.48,-.343,.009,-134,1.05);put('greens',.503,.29,0,49,1.06);
        put('spice',-.4,.5,.041,0,.8);put('spice',.508,-.389,.032,11,.7);break;
      case 3:
        around(6,.452,(x,z,a,i)=>item(x,z,0,-a+(i%2?-12:14),.94,9*(i%2),i%3*6-6),.23);
        item(0,0,.021,17,1.05);item(-.167,.149,.21,-41,1.05,-10);item(.189,-.146,.207,33,1.03,14,6);
        item(.05,.018,.361,19,.91,-14,-11);break;
      case 4:
        for(let i=-1.5;i<2;i++){
          const a=i*.43;
          item(.32*i,.117+.063*cos(a),i<0?.008:.018,-a/DEG,1,-4,-8)
        }
        put('herbs',-.65,.249,.005,-26,1.04);
        put('greens',.651,.256,.009,69,.825);break;
      case 5:
        around(10,.565,(x,z,a,i)=>put(i%2===1?'radish':'main',x,z,-.092,i*43,1+R()*.08,9*(i%2),i%3*5-5),.184);
        for(let j=0;j<4;j++)put(j===1?'radish':'main',(j%2-.5)*.333,(j<2?-.16:.16),-.019,14*j,1,j*4-9);
        put('radish',-.024,0,.15,8,.94,4,8);break;
      case 6:
        for(let j=0;j<8;j++){
          const a=(j-.5)*PI/4;
          put(j%2?'main':'leek',.422*sin(a),.422*cos(a),-.006,a/DEG,.98)
        }
        item(-.028,0,.028,9,1.15);item(-.172,-.122,.118,27,1.1,10,5);
        put('leek',.045,.041,.147,112,1.13);item(.17,-.167,.162,73,1.06,6,9);put('pepper',-.3,.217,.133,64,.87);item(.154,.212,.133,-42,.91);break;
      case 7:
        around(8,.539,(x,z,a,j)=>put('greens',x,z,-.045,-a,1.18,0,8),.031);
        item(0,.302,-.148,0,1.10);item(-.348,-.21,-.126,1,1);item(.346,-.207,-.129,4,1.05);break;
      case 8:
        around(4,.405,(x,z,a,i)=>item(x,z,.006,-a+i*7,.92,10,-9),.6);
        item(.026,-.104,.046,44,1.1,-12,4);
        item(.149,.164,.191,-33,1.08,8,9);item(-.043,-.125,.297,17,1.04,-9,-5);
        put('herbs',-.521,-.397,0,-52,.94);break;
      case 9:case 10:
        around(11,.57,(x,z,a,i)=>put(i%4===0&&d.i===9?'cap':'main',x,z,-.055,-a+13*i,1.1,12*R()-4,R()*18-9),.127);
        around(5,.254,(x,z,a,i)=>item(x,z,.047,i*23,1.16,-6+i*4,12-4*i));
        item(0,.017,.192,45,1.08,-6,-7);
        if(d.i===9){
          put('cap',-.11,.123,.257,58,1.12,22,9);put('cap',.38,-.298,.113,-17,1,14,-9);
          around(8,.51,(x,z,a,j)=>put(['pepper','pepperY','pepperG'][j%3],x,z,.152+j%2*.039,a,1.16,10,-14),.39)
        }else{
          put('spice',-.34,.109,.251,0,.981);
          put('spice',.397,-.262,.195,7,.78);
          around(4,.41,(x,z,a,i)=>put('ginger',x,z,.185,i*16-35,1.1,17,6))
        }break;
      case 11:
        for(let s of [-1,1])put('greens',s*.317,-.432,.003,175-31*s,1.37);
        for(let s of [1,-1])put('leg',s*.481,.002,.003,23*s,1.12,6,-9*s);
        for(let j=-2;j<=2;j++)put('carve',.004,.169*j,Math.cos(j*.6)*.075,-7,1.13-.014*abs(j),18,2);
        put('herbs',-.659,-.179,.01,202,1);break;
      case 12:item(0,0,.018,4,.99);put('greens',-.337,-.541,.017,205,1.03);
        for(let j=0;j<3;j++)put('ginger',-.036+.029*j,-.092,.441,43+12*j,.63);
        break;
      case 13:
        put('greens',.658,-.003,.026,75,1.17);item(-.085,.015,.018,-4,1.089);
        for(let j=0;j<2;j++)put('ginger',.22+j*.11,-.404,.012,8+j*17,1.046,9);break;
      case 14:item(.011,.034,.018,-6,1.08);put('greens',.423,-.216,.02,137,1.08);break;
      case 15:
        around(7,.421,(x,z,a,i)=>item(x,z,.007,-a+23,1.02,6,-12),.05);
        item(0,.05,.105,-48,1.119,-11,2);break;
      case 16:
        around(5,.488,(x,z,a)=>item(x,z,.022,-a,1.066,-5,2),-.21);
        put('herbs',-.094,-.055,.033,31,.97);
        break;
      case 17:
        around(6,.45,(x,z,a,i)=>item(x,z,-.071,-a+9,1.12,14,7*i-18),-.12);
        item(.054,.059,.08,72,1.01,-11,7);item(-.106,-.076,.19,-24,.935,14,3);
        put('spice',.28,.37,.253,-8,.93);break;
      case 18:
        around(9,.523,(x,z,a,i)=>put(i%3===2?'main':'tomato',x,z,i%3===2?-.119:-.069,-a,1.23,i%2===1?-1:24,9),.053);
        for(let s of [-1,1])item(.158*s,.116*s,-.031,s*90,1.17,4,s*11);
        put('tomato',.104,-.225,.004,-20,1.29,31);break;
      case 19:
        around(8,.52,(x,z,a,i)=>put(i%3===1?'cap':'main',x,z,-.09,-a+16,1.062,4,7),.052);
        item(.162,.032,.049,45,.967,5);item(-.161,-.124,.083,-27,.976,15,11);
        put('cap',-.058,.207,.125,6,1.05,15,-18);break;
      case 20:
        around(10,.56,(x,z,a,i)=>put(i%2?'main':'chicken',x,z,.006,-a+.27,1,0,4),.214);
        for(let s of [1,-1])put('chicken',.16*s,.005,.038,21*s,1.18,-11,12);
        item(-.006,.064,.233,23,1.24,12,-9);break
    }
    return q
 }
 function piece(g,d,what,seed=4){
   switch(what){
     case 'main':return protein(g,d,true,seed);
     case 'radish':g.box([0,.113,0],[.29,.237,.277],.037,fade('#eecb89','#fff7cf',-.1,.236,.03),wet);return;
     case 'leek':return onion(g);
     case 'chicken':return chunk(g,'#b35819',[.234,.191,.24],seed);
     case 'leg':return leg(g,true);
     case 'carve':
       g.box([0,.088,0],[.528,.183,.181],.056,fade('#efc077','#fff1ce',-.084,.18),pottery);
       squish(g,[0,.155,-.017],[.282,.064,.091],fade('#cd7221','#ffbd41',-.07,.12,.047),{power:.48,...wet});return;
     case 'pepper':case 'pepperY':case 'pepperG':
       squish(g,[0,.041,0],[.102,.05,.065],what==='pepper'?'#eb3122':what==='pepperY'?'#ffc72b':'#5ca535',{power:.39,bend:.047,seg:12,rows:6});return;
     case 'ginger':squish(g,[0,.015,0],[.04,.017,.183],'#f9ca54',{power:.562,seg:12,rows:7,tilt:.024});return;
     case 'greens':return greens(g,zero,1);
     case 'herbs':return sprig(g,zero,1.38);
     case 'spice':return star(g,zero);
     case 'tomato':return wedge(g);
     case 'cap':return cap(g);
   }
 }
 function finish(g,d){
   const y=dishShape(d).base;
   g.group([0,y,0],zero,()=>{
     const pin=(...arg)=>top(g,...arg);
     switch(d.i){
       case 1:pin([0,.56,.347],1.25,12);pin([-.236,.501,-.245],.94,8);pin([.32,.505,-.197],.97,10);break;
       case 2:pin([-.162,.637,.117],1.72,10);break;
       case 3:pin([.094,.604,-.008],1.17,7);sprig(g,[-.194,.487,.083],.743,-65);break;
       case 4:sprig(g,[-.134,.272,.224],1.31,-38);pin([.057,.252,.11],1.14,9,'gold');break;
       case 5:pin([0,.403,0],1.34,8);break;
       case 6:pin([-.087,.292,-.14],1.01,6,'chili');break;
       case 8:pin([0,.539,-.086],1.31,9,'seed');break;
       case 10:pin([0,.406,0],1.12,8);break;
       case 11:sprig(g,[0,.33,-.056],1.53,-55);pin([.059,.323,.028],1.26,11,'gold');break;
       case 14:pin([-.054,.51,.075],1.53,10,'chili');break;
       case 15:pin([.012,.286,.008],1.46,11);break;
       case 16:pin([0,.153,0],1.18,8,'green');break;
       case 17:pin([0,.539,-.103],1.32,8);break;
       case 18:pin([-.169,.294,-.126],1.64,12);break;
       case 19:pin([-.147,.306,-.017],1.19,5);break;
       case 20:pin([-.056,.471,.022],1,3,'chili');break
     }
   })
 }
 function build(g,id){
    const d=typeof id==='object'?id:BluuTheaterBook.get(id);
    plate(g,d);bed(g,d);const b=dishShape(d);
    layout(d).forEach((e,j)=>g.group(V.add(e.p,[0,b.base,0]),e.rot,()=>piece(g,d,e.type,j+22),e.sz));
    finish(g,d);
 }
 const pose=id=>[[-16,.145],[16,.132],[-12,.205],[7,.375],[13,.362],[15,.385],[-9,.333],[-21,.207],[16,.305],[-13,.22],[4,.352],[1,.355],[13,.25],[-5,.157],[-9,.415],[11,.422],[18,.242],[-11,.342],[-3,.275],[12,.372]][BluuTheaterBook.get(id).i-1];
 const activePlates=new Map();
 const view=id=>{
   const key='feast_'+id;
   if(!BluuStudio.items.has(key)){
     const m=mk(g=>build(g,id));
     BluuStudio.items.set(key,[{m,w:M.id()}]);activePlates.set(key,m)
   }
   while(activePlates.size>4){
      const [prev,m]=activePlates.entries().next().value;
      BluuStudio.items.delete(prev);BluuStudio.layout.delete(prev);
      activePlates.delete(prev);Harvest.drop(m)
   }
   return key
 };
 return {build,layout,piece,protein,plate,bed,dishShape,finish,top,swirl,liquid,greens,sprig,star,cap,chunk,joint,squish,spot,wedge,prawn,shell,fish,onion,pose,view}
})();
window.CookClay=CookClay;
