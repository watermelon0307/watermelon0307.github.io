/* 立體食材工作桌。封面、360° 圖鑑、冰箱及料理鏡頭共用相同的曲面與色稿。
   旋轉面沿緯線由下往上取樣，葉片、花萼、種子和果肉都具有厚度。 */
const Harvest = (()=>{
 const {sin,cos,pow,sqrt,abs,max,min,exp,hypot}=Math, tau=2*Math.PI,pi=Math.PI;
 const rad=(r,a,y)=>[sin(a)*r,y,cos(a)*r],bias=(a,p)=>Math.sign(a)*abs(a)**p;
 const palette=(a,b)=>{
   const x=parseInt(a.substring(1),16),y=parseInt(b.substring(1),16);
   const L=Array.from({length:101},(_,i)=>{
     const c=s=>Math.round(((x>>s)&255)*(1-i*.01)+((y>>s)&255)*(i*.01));
     return '#'+((1<<24)+(c(16)<<16)+(c(8)<<8)+c(0)).toString(16).slice(1)
   });
   return t=>L[max(0,min(100,Math.round(t*100)))];
 };
 const green=['#83bc4f','#41a658','#58ad4d','#97c750','#317c41','#5d9b3d'];
 const gloss={gloss:.44,sheen:.36},satin={gloss:.22,sheen:.46},matte={gloss:.085,sheen:.57};
 const ring=(n,fn,off=0)=>{for(let i=0;i<n;i++)fn(tau*i/n+off,i)};
 const path=(n,f)=>Array.from({length:n},(_,i)=>f(i/(n-1),i));
 const zero=[0,0,0];
 // Analytic profile, finite-difference normals and a shared seam.
 function skin(f,n=48,m=28,paired=false){
   const p=[],norm=[],ix=[],h=.00015;
   for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
     const u=i/n,t=j/m,v=clamp(t,.0005,.9995),a=f(u,t),
       du=V.sub(f(u+h,v),f(u-h,v)),dv=V.sub(f(u,v+h),f(u,v-h)),
       b=V.norm(V.cross(du,dv));
     p.push(...a);norm.push(...b);
     if(i<n&&j<m){
       const k=j*(n+1)+i;
       // Mirrored leaf halves share their diagonal to keep thin shells
       // from crossing when a cell is bent in two directions.
       if(paired&&i>=n/4&&i<3*n/4)ix.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);
       else ix.push(k,k+1,k+n+2,k,k+n+2,k+n+1);
     }
   }
   return {p,n:norm,i:ix};
 }
 // A bent ribbon has a concave cross section, so a triangle fan would
 // cut across folds. Match opposite samples on the two faces instead.
 function closedStrip(g,f,n,m,body,face,opt=satin,paired=false){
   n=4*Math.ceil(n/4);
   g.add(skin(f,n,m,paired),zero,body,opt);
   for(const t of [0,1]){
     g.add(skin((u,v)=>{
       const a=(u-.5)*(t?.5:-.5);
       return V.lerp(f((a+1)%1,t),f(.5-a,t),v)
     },n/2,2),zero,face,opt)
   }
 }
 // Custom turned vegetables. x/z radii, ribs, taper, dimple at the stalk and swept axis.
 const pod=(g,at,sz,col,opt={})=>{
   const {tilt=0,power=.91,ribs=0,ridge=0,taper=0,dent=0,base=0,arc=0,bend=0,wobble=.008,twist=0,radial,rot,seg=56,rows=32}=opt;
   const [x,h,z]=sz;
   const point=(a,t)=>{
     const y=-cos(pi*t),u=sin(pi*t),l=a+twist*y;
     const f=pow(max(0,u),power)*(1+taper*y)*(1+ridge*cos(l*ribs)+wobble*(sin(3*l+y*4)+.5*cos(5*l-y*3)))*(radial?radial(y,l):1);
     const Y=bias(y,power)+base*exp(-20*(1+y))-dent*exp(-16*(1-y))+(opt.profileY?opt.profileY(y):0);
     return [x*sin(a)*f+arc*(1-y*y)+tilt*y,h*Y+ridge*.048*cos(l*ribs)*u,z*cos(a)*f+bend*(1-y*y)]
   };
   g.add(skin((a,t)=>point(a*tau,t),seg,rows),at,col,{...gloss,...opt,rot});
   const sample=(a,t)=>V.add(point(a,t),at);
   if(opt.peel){
     // Match the exact diagonal in skin(). The surface of a ribbed fruit
     // can sit several millimetres inside the analytic profile.
     sample.onSkin=(a,t)=>{
       const u=a/tau*seg,v=t*rows,i=Math.floor(u),j=Math.floor(v);
       const x=u-i,y=v-j;
       const p=sample(i*tau/seg,j/rows),r=sample((i+1)*tau/seg,(j+1)/rows);
       const q=x>y?sample((i+1)*tau/seg,j/rows):sample(i*tau/seg,(j+1)/rows);
       return p.map((c,k)=>c*(1-max(x,y))+q[k]*abs(x-y)+r[k]*min(x,y))
     }
   }
   return sample
 };
 function fade(a,b,low=-.42,h=.84,stripe=0){
   const mix=palette(a,b);
   return (P,N,L)=>mix((L[1]-low)/h+stripe*sin(17*L[0]+2.1*L[1]+6*L[2]));
 }
 // A closed leaf with a central rib, secondary veins, waved margin and curled tip.
 function leaf(g,at,rot,len,width,c,opt={}){
   const {curl=.04,vein=1,wave=.03,wrinkle=0,slant=0,round=.74,broad=0,thickness=.022,n=14,m=18,gl=.2,rib='#d2e99b',shade='#285e3b',twist=0}=opt;
   const vert=(t,x,z,top=0)=>{
     const s=max(0,sin(t*pi)),k=pow(s,round);
     const r=width*k*(1+broad*(2*t-1))*(1+wrinkle*cos(t*pi*10));
     const edge=wave*x*x*k*sin(t*17+2*x);
     return [r*x+slant*t*t,len*t+edge*(opt.paired?.005:.44),curl*t*t+edge+width*k*(.235*x*x+.14*abs(x)+twist*t*x)+(thickness*z+top)*k]
   };
   const mix=palette(shade,c);
   g.group(at,rot,()=>{
     g.add(skin((a,t)=>vert(t,sin(a*tau),cos(a*tau)),opt.paired?4*Math.ceil(n/4):n,m,opt.paired),zero,(P,N,L)=>mix(.49+.56*L[1]/len+.07*sin(34*L[0])),{gloss:gl,sheen:.35});
     if(vein){
       g.tube(path(10,t=>vert(t*.92,0,1,.001)),t=>width*(.053-.042*t)*vein,rib,{seg:7,sm:1});
       if(vein>.59)for(let i=0;i<4;i++)for(let s of [-1,1]){
         g.tube(path(6,(t)=>{const x=t*.84;return vert(.135+i*.15+t*.207,s*x,sqrt(1-x*x),.001)}),t=>width*(.015-.012*t)*vein,rib,{seg:5,sm:1})
       }
     }
   })
 }
 function crown(g,y,r,count=6,c='#4e9c39',angle=76,rise=.15){
   ring(count,(a,i)=>leaf(g,rad(.012,a,y),[angle+(i%3-1)*9,a/DEG,0],r*(1+.12*cos(i*2)),r*.235,c,
     {vein:.48,round:1.06,broad:-.56,curl:.028,wave:.016,thickness:.015,n:10,m:13,rib:'#8bc451'}));
   if(rise>0)g.tube([[0,y-.018,0],[.02,y+.075,-.016],[.077,y+rise,-.053]],t=>r*(.112-.05*t),fade('#477421','#7cac3e',y,rise),satin)
 }
 function twig(g,x,y,z,left=true,c='#775034'){
   const s=left?1:-1;
   g.tube([[x,y-.015,z],[x+.018*s,y+.112,z-.015],[x+.071*s,y+.224,z-.011]],t=>.026+.008*abs(t-.65),c);
   leaf(g,[x+s*.021,y+.133,z-.02],[-8,0,s*56],.342,.106,'#72b244',{curl:-.023,vein:.83,thickness:.014,wave:.018})
 }
 function spots(g,point,n,size,c,ys=.2,span=.58){
   for(let i=0;i<n;i++){
     let a=2.399963*i,t=ys+(i+.5)*span/n;
     let p=point(a,t),m=point(a+.001,t),r=point(a,t+.001),normal=V.norm(V.cross(V.sub(m,p),V.sub(r,p)));
     const q=Q.from([0,0,1],normal);
     if(point.onSkin){
       const d=size*(.75+.26*cos(i*21)+.095*sin(i*7.53));
       const root=point.onSkin(a,t);
       g.ball(root,[d*.88,d,d*.235],typeof c==='function'?c(i,t):c,{q,seg:7,gloss:.315})
     }else g.ball(p,[size*.76,size*(.79+.26*sin(i*21)),size*.27],c,{q,seg:6,gloss:.23})
   }
 }
 // Close-up fruit surfaces. Calyx folds grow out of the central dimple.
 // A sepal has an upper surface, a lower surface and a connected rib.
 function sepalRose(g,berry){
   const base=berry?.362:.339,shoot=berry?.465:.434;
   const count=berry?9:6;
   ring(count,(a,i)=>{
     const wave=sin(7*i+2),bend=.039*sin(3.1*i+.5);
     const length=(berry?.355:.416)*(1+.137*wave);
     const hue=palette(i%3?'#27713f':'#44822d',i%2?'#8fc641':'#9ccb48');
     const rise=.018+.066*(.5+.5*sin(1.8*i+1));
     const at=(u,t,k=0)=>{
       const v=u*tau,b=pow(max(0,sin(pi*t)),.88);
       const w=-sin(v),width=length*(berry?.313:.193)*b*(1.36-.86*t);
       const r=.012+t*length;
       const x=w*width+bend*t*t;
       const z=base+(shoot-base)*smooth(.002,.585,t)+.031*sin(pi*t)+rise*t*t+.009*sin(10*t+i)*b
               +.041*b*w*w+b*(.011*cos(v)+.008*cos(10*w+3*t)+k);
       return [r*sin(a)+x*cos(a),z,r*cos(a)-x*sin(a)]
     };
     g.add(skin(at,18,21),zero,(p,n,l)=>hue(.182+1.56*hypot(l[0],l[2])+n[1]*.169+.04*sin(54*l[0])),{gloss:.235,sheen:.64});
     g.tube(path(14,t=>at(0,t*.945,.002)),t=>.002+.005*(1-t),'#94bc47',{seg:6,sm:1});
     if(berry)for(let j=0;j<3;j++)for(let d of [-1,1]){
       g.tube(path(6,t=>at(d*.137*t,.17+.168*j+.184*t,.002)),t=>.00275*(1-.766*t),'#77aa35',{seg:4,sm:1})
     }
   },berry?.408:.61);
   const axis=t=>[.028*sin(pi*t*.698)+.056*t*t,base-.016+(berry?.225:.275)*t,-.015*t-.023*t*t];
   const r=t=>(berry?.022:.034)+.04*exp(-15*t)+.003*t;
   g.tube(path(16,axis),r,fade('#235930','#80a535',base,.263),{seg:18,gloss:.179,sm:1});
   if(!berry)ring(7,(a,i)=>g.tube(path(13,t=>V.add(axis(t*.982),rad(.948*r(t*.982),a,0))),.0038,i%2?'#507c30':'#8aae49',{seg:5,sm:1}));
   const tip=axis(1);
   g.ball(tip,[r(1)*1.014,.011,r(1)*1.012],'#b2bc63',{rot:[-20,0,-22],seg:14,gloss:.12})
 }
 function strawberry(g){
   // Build a field of individual depressions rather than floating seeds.
   // Measure distance along the circumference so the cavities at the tip
   // stay comparable in size to those at the shoulders.
   const form=(a,t)=>{
     const v=sin(pi*t),y=-cos(pi*t);
     const r=.481*pow(max(0,v),.903)*(1+.431*y-.083*y*y)
       *(1+.016*cos(5*a+.25*y)+.017*cos(3*a-.61*y)-.047*exp(-9*(1+cos(2*a)))*max(0,y));
     return [r*sin(a)+.026*(1-y*y),-.057+.563*(y-.254*exp(-14*(1-y))+.021*cos(a*4)*v*v),.907*r*cos(a)]
   };
   const beds=[],counts=[4,6,9,12,14,17,18,17,16,13],dt=.077;
   counts.forEach((count,j)=>{
     const seeds=[];
     ring(count,(a,i)=>{
       const phase=i*1.94+j*3.81;
       const s={a:a+.028*sin(phase*5),t:.116+j*dt+.005*cos(phase),b:.88+.113*cos(phase*3)};
       seeds.push(s)
     },j*.813);
     beds.push(seeds)
   });
   const shaped=(u,t)=>{
     const a=u*tau,p=form(a,t);
     let dp=0;
     const cell=Math.round((t-.116)/dt);
     for(let i=max(0,cell-1);i<=min(beds.length-1,cell+1);i++){
       const row=beds[i],index=Math.round((a-row[0].a)*row.length/tau);
       const bin=row[(index%row.length+row.length)%row.length];
       const delta=(t-bin.t)/(bin.b*.0253),x=2*sin((a-bin.a)*.5)*(.457*sin(pi*bin.t)*(1-.38*cos(pi*bin.t)))/(.03*bin.b);
       const w=x*x+delta*delta;
       if(w<8.2)dp+=.016*exp(-w*1.72)-.0038*exp(-.995*(w-1.49)**2)
     }
     const slope=clamp((t-.64)*3.97,-.63,.93),ny=sin(slope*1.22),nr=sqrt(1-ny*ny);
     return [p[0]-dp*nr*sin(a),p[1]-dp*ny,p[2]-dp*nr*cos(a)]
   };
   const skinTone=palette('#c61632','#ff5042'),tips=palette('#ff5641','#ffca73');
   const mesh=skin(shaped,205,124);
   g.add(mesh,zero,(p,n,l)=>{
     const k=l[1],v=.62+.13*sin(11*l[0]+7*l[2])+.05*cos(44*l[1]-12*l[2])+.026*cos(383*k)+.17*cos(Math.atan2(l[0],l[2])*11);
     return k<-.49?tips((-k-.49)*2.49):skinTone(v-.2*k)
   },{gloss:.468,sheen:.453});
   for(const [j,row]of beds.entries())for(const [i,s] of row.entries()){
     const a=s.a,t=s.t,p=shaped(a/tau,t);
     const lateral=V.norm(V.sub(form(a+.001,t),form(a-.001,t)));
     const normal=V.norm(V.cross(lateral,V.sub(form(a,t+.001),form(a,t-.001))));
     const q=Q.basis(lateral,V.norm(V.cross(normal,lateral)),normal);
     const tone=i%5===2?'#f4ab47':'#ffda78';
     g.ball(V.mad(p,normal,.0078),[.0126*s.b,.0237*s.b,.0108],tone,{q,seg:12,gloss:.466,sheen:.28});
     if((i+j)%3===0){
       const fiber=V.mad(V.add(p,Q.rot(q,[0,.014,0])),normal,.009);
       g.cap(fiber,V.add(fiber,Q.rot(q,[.0009,.014,.006])),.0024,.0003,'#ffdc86',{seg:4})
     }
   }
   sepalRose(g,true);
 }

 function broccoli(g,white){
   const mix=white?palette('#ccb873','#fff4ca'):palette('#126148','#72bf43'),stem=white?'#cfdf8e':'#83c356';
   g.tube([[0,-.58,0],[.01,-.33,0],[-.018,-.08,0],[0,.12,.01]],t=>.135+.05*t+.022*cos(t*pi*2),fade('#d0e883',stem,-.47,.374),{seg:26});
   // A freshly cut pith, a green cortical ring and shallow vertical veins.
   g.cyl([0,-.598,0],.134,.146,.037,.012,white?'#c1cf79':'#7ab347',{seg:28,gloss:.11});
   g.ball([0,-.596,0],[.122,.012,.115],white?'#e6e7ab':'#e2ec9d',{seg:22,gloss:.08});
   ring(13,(a,i)=>{
      const end=rad(.129,a,-.227+.05*sin(i*2));
      const line=t=>{const r=.147-.017*sin(pi*t)+.013*t;return V.add(rad(r,a+.096*t,-.583+t*(end[1]+.583)),[.011*t,0,.005*sin(pi*t)])};
      g.tube(path(12,line),t=>(i%3?.005:.009)*(.81+.36*sin(pi*t)),i%3===0?'#b0da68':white?'#bacc78':'#90c451',{seg:6,sm:1});
      g.ball(rad(.092,a,-.604),[.007,.003,.009],white?'#cdd795':'#c4d782',{seg:6})
   });
   const count=white?12:9;
   for(let j=0;j<count+5;j++){
     const a=j*2.39996+.54,outer=j>=5,r=outer?.398+.04*sin(j*7):j===0?0:.21;
     const mid=rad(r,a,outer?.102+.049*sin(9*j):j===0?.357:.28+.027*sin(19*j)),sz=outer?.218+.041*sin(j*11):.207;
     g.tube([[0,-.31,0],rad(.64*r,a,-.119),mid],t=>.086+.028*sin(t*pi),stem,{seg:10,sm:3});
     const up=V.norm([mid[0]*1.77,1,mid[2]*1.77]);
     const q=Q.from([0,1,0],up);
     g.ball(mid,[sz*.976,sz*.87,sz*.976],mix(.29+.068*cos(j)),{seg:16,gloss:.09});
     const N=white?46:83;
     for(let k=0;k<N;k++){
       const v=k/N*1.52,angle=k*2.39996+j;
       const rel=rad(sqrt(2*v-v*v),angle,1-v);
       const t=V.add(mid,Q.rot(q,V.mul(rel,sz*(.946+.064*sin(27.51*k)))));
       const br=sz*(white?.311:.26)*(.87+.157*sin(k*4+j));
       const light=clamp((white?.67:.41)+.284*rel[1]+.178*sin(k*2+j*37)+.12*sin(j));
       g.add(tiny,t,mix(light),{scale:[br,br*1.09,br],gloss:.131,sheen:.32});
       if(!white&&k%3===0&&v<1.18){
          const normal=Q.rot(q,rel);
          for(let b=0;b<3;b++){
            const r=br*(.227+.093*cos(b+k)),p=V.add(t,Q.rot(Q.from([0,1,0],normal),rad(br*.383,b*2.094+k,.846*br)));
            g.add(tiny,p,mix(min(.99,light+.094+.107*sin(k+b))),{scale:[r,r*1.087,r],gloss:.114,sheen:.36})
          }
       }
     }
   }
   ring(white?7:3,(a,i)=>leaf(g,rad(.10,a,-.399),[38+i%2*12,a/DEG,0],white?.77:.519,white?.17:.117,white?'#8bc349':'#71b84b',{curl:white?-.12:-.05,broad:.33,vein:.94,wave:.027}))
 }
 const tiny=(()=>{
   const mesh={p:[],n:[],i:[]};
   for(let j=0;j<=4;j++)for(let i=0;i<=7;i++){
     const v=rad(sin(pi*j/4),tau*i/7,-cos(pi*j/4));
     mesh.p.push(...v);mesh.n.push(...v);
     const a=j*8+i;if(j<4&&i<7)mesh.i.push(a,a+1,a+9,a,a+9,a+8)
   }return mesh
 })();
 function tomato(g){
   const point=pod(g,[0,0,0],[.612,.497,.569],fade('#ed4221','#ff5937',-.52,.94,.13),
     {ribs:6,ridge:.035,dent:.287,base:.146,power:.816,gloss:.54,seg:78});
   crown(g,.419,.423,6,'#5a9a2c',70,.206);
   g.ball(point(0,0),[.042,.019,.04],'#ff8851',satin)
 }
 // The theater uses the original low-cost fruit in distant baskets.
 // In hand, six broad lobes fold into the stem socket and blossom scar.
 function tomatoStudy(g){
   const color=palette('#d32819','#ff7540');
   const point=(a,t)=>{
     const v=sin(pi*t),z=-cos(pi*t),f=cos(6*a+.453*z+.33*sin(2*a));
     const channel=exp(-4.216*(1+f));
     const segment=.016+.061*z*z;
     const radius=pow(max(0,v),.833)*(1+segment*(f-channel)+.017*sin(a*3+.151*z)+.067*z);
     const y=.481*(bias(z,.795)+.18*exp(-18*(1+z))-.293*exp(-13*(1-z)))+.021*v*f;
     return [.59*radius*sin(a)+.019*v,y,.547*radius*cos(a)]
   };
   g.add(skin((u,t)=>point(u*tau,t),102,67),zero,(p,n,l)=>{
     const a=Math.atan2(l[0]-.012,l[2]),y=l[1];
     const r=sqrt(l[0]**2+l[2]**2);
     const stripe=cos(6*a+.42*y);
     return color(.518+.147*stripe+.061*sin(3*a+13*y)+.038*cos(32*a)*y+.027*sin(139*l[0]-15*l[2])-.107*y+.24*exp(-28*(r-.182)**2))
   },{gloss:.508,sheen:.417});
   sepalRose(g,false);
   const scar=point(0,0);
   g.ball(scar,[.041,.012,.036],'#ef8240',{seg:20});
   ring(6,a=>g.tube(path(9,t=>point(a+.12*t,.006+.047*t)),t=>.007-.005*t,'#f89c54',{sm:1,seg:6}))
 }
 function pumpkin(g){
   const mix=palette('#d85209','#ffaf20');
   const v=pod(g,zero,[.629,.488,.61],(p,n,l)=>{
     const a=Math.atan2(l[0],l[2]);
     const bright=.081*cos(38*a+sin(l[1]*17+cos(a*2)))+.044*cos(90*a+sin(l[1]*7));
     return mix(.614+.247*cos(a*10)+.137*l[1]+bright);
   },{ribs:10,ridge:.064,power:.78,dent:.39,base:.23,seg:168,rows:52,gloss:.36,
      radial:(y,a)=>1-.04*Math.exp(-9*(1+cos(10*a)))});
   ring(10,a=>g.tube(path(22,t=>v(a+.314,.086+.79*t)),t=>.006*sin(pi*t)+.003,'#dd7320',{seg:6,sm:1}));
   ring(10,(a,i)=>{
     for(const d of [-1,1]){
       const start=.143+.029*sin(i*3+d);
       g.tube(path(32,t=>v(a+d*(.197+.009*cos(18*t+i)),start+.622*t)),t=>.001+.003*sin(pi*t),i%3?'#ffba57':'#f89b37',{seg:5,sm:1});
     }
     for(let j=0;j<7;j++){
       const p=v(a+.165*cos(19*j+2*i),.151+.676*((i*31+j*37)%79)/80);
       g.ball(p,[.006,.012+.008*cos(i*j),.006],j%3?'#ffbf5f':'#e87f24',{seg:6})
     }
   });
   const stalk=pod(g,[.017,.465,0],[.097,.18,.105],fade('#567735','#a79445',-.19,.32),{ribs:7,ridge:.127,taper:-.31,power:.21,tilt:.041,seg:35,rows:18,gloss:.17});
   ring(7,(a,i)=>g.tube(path(17,t=>stalk(a+.02*sin(t*pi*4),.136+.711*t)),t=>.0035+.003*sin(pi*t),i%2?'#7f8a44':'#bcc069',{seg:5,sm:1}));
   g.ball([.058,.642,.001],[.058,.006,.067],'#d9bc75',{seg:23});
   ring(9,a=>g.ball(V.add([.058,.647,0],rad(.037,a,0)),[.005,.003,.006],'#ac8945',{seg:6}));
   leaf(g,[.011,.535,.011],[16,0,66],.31,.124,'#769935',{wave:.022,wrinkle:.13,vein:.9});
   g.tube(path(29,t=>[.063+.31*t,.493+.051*sin(t*pi*3),.049+.061*cos(t*pi*3)]),t=>.018-.012*t,'#80a246',{sm:1})
 }
 function carrot(g,white=false){
   g.group(zero,[6,0,-30],()=>{
     const f=pod(g,[0,-.133,0],[.198,.59,.189],white?fade('#fff7d8','#b9de7d',.31,.32):fade('#ff7322','#ff9c28',-.55,1.14,.053),{power:.606,taper:white?.24:.526,arc:.021,tilt:.031,dent:.045,seg:76,rows:64,ribs:5,ridge:.012,gloss:.286,radial:(y,a)=>1+.011*sin(39*y+2*cos(a))+.006*sin(87*y+a)});
     for(let i=0;i<39;i++){
       const a=i*2.388-.7,t=.126+.017*i,arc=.448+.186*sin(37*i);
       const line=(x,lift)=>f(a+(x-.5)*arc,t+.002*cos(x*5)+x*.004+lift);
       g.tube(path(9,x=>line(x,0)),v=>.001+(.004+.0025*(i%3))*sin(pi*v),
          white?'#c9b888':i%3?'#da6226':'#f98a35',{sm:1,seg:6});
       g.tube(path(8,x=>line(.097+.8*x,.0054)),v=>.001+.004*sin(pi*v),white?'#fffee5':'#ffd27a',{sm:1,seg:6});
       if(i%6===2&&t<.584){
          const p=line(.81,.003);
          g.tube(path(9,x=>V.add(p,rad(.024*sin(pi*x*.68),a+.436*x,-.061*x))),x=>.0038-.0032*x,white?'#ebdec2':'#ffaf48',{seg:5,sm:1})
       }
     }
     g.cap([-.017,-.677,0],[-.05,-.792,.026],.027,.003,white?'#f8edc0':'#ff8c28');
     for(let i=0;i<6;i++){
       const a=i*2.405;
       const v=rad(.112,a,.58);
       g.cap([.023,.36,0],v,.027,.019,'#72ac33',satin);
       if(!white){
          const peak=t=>rad(.111+.131*t+.035*t*t,a,.531+(.252+.067*cos(i*2.1))*t);
          g.tube(path(10,peak),t=>.018-.014*t,green[i],{seg:7,sm:1});
          for(let n=0;n<4;n++)for(let s of [-1,1]){
             const k=.12+.182*n;
             leaf(g,peak(k),[39,a/DEG+s*58,0],.149+.033*cos(n*3+i),.049-.0051*n,green[(i+n)%6],{paired:true,curl:.035,wrinkle:.27,vein:.34,wave:.017,broad:.215,rib:'#add767',shade:'#307939',thickness:.01,n:9,m:15});
          }
          leaf(g,peak(.808),[26,a/DEG,0],.158,.039,'#79ba39',{paired:true,curl:.016,wrinkle:.283,vein:.52,wave:.011,thickness:.011});
          continue
       }
       leaf(g,V.mad(v,rad(.01,a,-.018),1),[22+7*sin(i),a/DEG,0],.26+.10*cos(i*3.35),.078,green[i],{paired:true,curl:.064,wrinkle:.27,vein:.73,wave:.023,broad:.31,rib:'#abd767'})
     }
   })
 }
 function egg(g){
   const tone=palette('#cf8053','#ffe7bc');
   const f=pod(g,zero,[.417,.554,.416],(p,n,l)=>tone(.53+.44*l[1]+.027*sin(143*l[0]+8*l[2])),{taper:-.14,power:1,wobble:.001,gloss:.17,seg:86,rows:64});
   const rng=seeded(19305);
   for(let i=0;i<248;i++){
     const a=tau*rng(),t=.043+.911*rng(),s=(.0029+.0068*rng()**2)*(.967-.26*t);
     const c=f(a,t);
     const q=Q.from([0,0,1],V.norm(V.cross(V.sub(f(a+.002,t),c),V.sub(f(a,t+.002),c))));
     g.add(tiny,c,i%5?'#dc9b67':'#bc784d',{q,scale:[s,s*(.63+.57*rng()),.0028],gloss:.131});
     if(!(i%8))g.add(tiny,f(a+.043,t+.006), '#c98b58',{q,scale:[s*.55,s*.41,.0028]})
   }
 }
 function milk(g){
   const blue='#679fdd',white='#fffcee';
   g.lathe(zero,[[0,-.62],[.257,-.62],[.308,-.606],[.329,-.554],[.329,.078],[.323,.146],[.308,.187],[.28,.22],[.225,.269],[.202,.316],[.20,.448],[.216,.489],[.21,.515],[0,.525]],white,{seg:54,gloss:.5});
   g.cyl([0,-.413,0],.333,.333,.427,.004,blue,{seg:54,gloss:.24});
   // Cream wave and a narrow raised pinstripe around the bottle.
   const wave=a=>-.368+.014*sin(7*a)+.008*sin(4*a);
   g.add(skin((u,v)=>rad(.3295+.0051*sin(pi*v)**.38,u*tau,-.405+v*(wave(u*tau)+.405)),91,12),zero,'#b8e5ff',satin);
   for(const [y,r,c] of [[-.438,.331,'#a3d7ff'],[.022,.326,'#fff8df'],[.051,.326,'#fff8df']])g.torus([0,y,0],r,.009,c,{sr:56,sc:7,gloss:.336});
   g.tube(path(100,t=>rad(.3332,tau*t,wave(tau*t)+.012)),.003,'#f5f3ea',{seg:5,sm:1});
   g.torus([0,-.568,0],.323,.011,'#f9e5c4',{sr:44,sc:9,gloss:.34});
   g.torus([0,.395,0],.205,.012,'#e2eaf1');
   g.cyl([0,.452,0],.238,.236,.141,.031,blue,{seg:52,gloss:.32});
   ring(42,a=>g.cap(rad(.235,a,.483),rad(.235,a,.551),.006,.006,'#94ccf9',{seg:5}));
   g.cyl([0,.587,0],.193,.193,.016,.008,'#a3d2f7',{gloss:.3});
   // The same floppy ears, eye patch and muzzle as the little companion.
   const stamp=(a,y,x,h,r,c,spin=0)=>{
     g.group(rad(.332,a,y),[0,a/DEG,0],()=>g.ball([0,0,r],[x,h,.008],c,{seg:17,rot:[0,0,spin],gloss:.25}))
   };
   g.add(skin((u,v)=>rad(.335+.006*cos(tau*u)*sin(v*pi),.406*sin(tau*u)*sin(pi*v),-.182-.139*cos(pi*v)),48,33),zero,white,{gloss:.25});
   stamp(0,-.177,.086,.075,.014,'#8ed4f9');
   for(const d of [-1,1]){
     stamp(d*.22,-.173,.031,.06,.015,'#4074ab',d*19);
     if(d===-1)stamp(d*.1,-.178,.031,.032,.022,'#559bcf',-20);
     stamp(d*.1,-.187,.0096,.012,.029,'#2d4154');
     stamp(d*.128,-.207,.012,.006,.026,'#f9b3a0')
   }
   stamp(0,-.206,.012,.009,.026,'#253e56');
   for(const a of [1.73,3.14,-1.73]){
     g.group(rad(.326,a,-.196),[0,a/DEG,0],()=>{
       pod(g,zero,[.08,.101,.018],white,{taper:-.453,seg:21,rows:18,wobble:0});
       g.ball([.032,-.034,.016],[.011,.014,.006],'#cde7f9',{seg:11})
     })
   }
   for(let s of [-1,1]){
     g.ball([s*.173,-.311,.285],[.009,.026,.008],white);
     g.ball([s*.172,-.311,.285],[.027,.008,.009],white);
     g.ball([s*.177,-.111,.285],[.012,.012,.011],white)
   }
   g.ball([0,.604,-.033],[.069,.013,.043],white);
   for(let i=-1;i<=1;i++)g.ball([i*.06,.604,.054-.016*i*i],[.024,.01,.029],white)
 }
 // Rounded ends for the cheese and loaf. All transitions share the edge
 // of the same closed mesh, including the cut face and its cavities.
 function roundEnd(t,h,bevel){
   if(t>.5){
      const [s,y]=roundEnd(1-t,h,bevel);
      return [s,-y]
   }
   if(t<.273)return [.948*t/.273,-h];
   if(t<.334){
     const a=(t-.273)*pi/(2*.061);
     return [.948+.052*sin(a),-h+bevel*(1-cos(a))]
   }
   return [1,(t-.5)*(h-bevel)/.166]
 }
 function imprint(x,y,pores){
   let height=0;
   for(const [u,v,w,h,k] of pores){
      if(abs(x-u)>w||abs(y-v)>h)continue;
      const d=(x-u)**2/(w*w)+(y-v)**2/(h*h);
      if(d<1)height+=k*(1-d)**1.583;
   }
   return height
 }
 function cheese(g){
   const honey=palette('#d97815','#ffdd67');
   const top=[[.127,.113,.145,.129,.107],[-.083,-.271,.087,.089,.069],[-.308,.226,.078,.084,.063],[.324,.312,.079,.069,.056],[-.214,.022,.053,.047,.037],[.046,.328,.051,.066,.045],[.216,-.03,.046,.051,.039],[-.171,.375,.035,.029,.026],[.149,-.221,.043,.041,.023]];
   const bottom=[[.056,-.118,.096,.106,.072],[.321,.311,.117,.094,.08],[-.313,.186,.108,.093,.078],[-.113,.295,.086,.059,.044]];
   const pores=[[.111,-.037,.028,.092,.087],[.184,.091,.022,.056,.051],[.26,-.058,.038,.113,.103],[.053,.11,.021,.056,.054],[.173,-.12,.014,.039,.032],[.364,.078,.015,.05,.034],[.443,-.017,.031,.109,.079],[.523,.056,.024,.066,.06],[.58,-.063,.021,.067,.053],[.753,.055,.018,.053,.042],[.833,-.049,.026,.109,.089],[.918,.095,.022,.084,.069]];
   const edges=[0,.323,.359,.611,.645,.688,.72,.964,1];
   const points=[[-.523,.422],[.523,.422],[.548,.343],[.093,-.507],[.051,-.546],[-.051,-.546],[-.093,-.507],[-.548,.343]];
   const bends=[[0,.638],[.602,.409],null,[.070,-.545],null,[-.07,-.545],null,[-.602,.409]];
   const rim=u=>{
     if(u<0)u+=1;if(u>=1)u-=1;
     let i=0;while(edges[i+1]<u)i++;
     const a=points[i],b=points[(i+1)%8],m=bends[i],s=(u-edges[i])/(edges[i+1]-edges[i]);
     return a.map((v,k)=>m?(1-s)**2*v+2*s*(1-s)*m[k]+s*s*b[k]:v+s*(b[k]-v))
   };
   const height=.246;
   const surface=(u,t)=>{
      const [r,y]=roundEnd(t,height,.023);
      let [x,z]=rim(u);
      x*=r;z*=r;
      const depth=imprint(u,y,pores),m=imprint(x,z,y>0?top:bottom);
      if(depth){
         const [a,b]=rim(u-.001),[c,d]=rim(u+.001);
         const n=hypot(c-a,d-b);
         x+=depth*(d-b)/n;z-=depth*(c-a)/n
      }
      return [x,y-Math.sign(y)*m*smooth(.21,.242,abs(y)),z]
   };
   const mesh=skin(surface,192,137);
   g.add(mesh,zero,(p,n,l)=>{
      const [x,y,z]=l;
      const h=imprint(x,z,y>0?top:bottom)*smooth(.089,.131,abs(y));
      const d=.43+.112*sin(19*x+7*z)+.13*cos(9*y-2*x);
      const grain=.027*sin(162*x+278*y-98*z)+.028*cos(71*(y+z)+37*x);
      const rim=z>.397?-.079:0;
      return honey(.92-h*4.95-.07*d+.149*y+.045*n[1]+grain+rim)
   },{gloss:.281,sheen:.546})
 }
 function bread(g){
   const crust=palette('#8d3818','#ffcb77'),crumb=palette('#b96b2b','#ffecb4'),rng=seeded(864);
   const pores=[];
   for(let i=0;i<68;i++){
     const x=rng()*.691-.345,y=rng()*.603-.292;
     if(y>.219&&abs(x)>.256)continue;
     const w=.012+.022*rng()**2;
     if(pores.some(([a,b,r])=>hypot(x-a,y-b)<(r+w)*1.14))continue;
     pores.push([x,y,w,w*(.762+.611*rng()),.0014+w*.252])
   }
   // Three proofed domes taper into a soft rectangular loaf.
   const point=(u,t)=>{
      const [r,z]=roundEnd(t,.493,.043),a=tau*u;
      const Y=bias(cos(a),.626),X=-bias(sin(a),.526);
      const roll=.5+.5*cos(z*19.47+.08*sin(3*a));
      const seam=smooth(-.11,.236,z)**4;
      const x=.462*X*r*(.988+.028*Y+.012*sin(6*z)+.022*roll*smooth(-.084,.504,Y));
      let y=.398*Y*r+.021*sin(pi*z)*r*r;
      y+=r*smooth(.137,.933,Y)*(.087+.051*roll-.042*X*X);
      const k=t>.726?imprint(x,y,pores):0;
      return [x,y,z-k+.00045*seam*sin(67*x+52*y)]
   };
   const mesh=skin(point,147,184);
   g.group(zero,[0,-7,0],()=>{
     g.add(mesh,zero,(p,n,l)=>{
       const [x,y,z]=l,u=x/.456,v=y/(y>0?.456:.408);
       const face=(abs(u)**(y>0?2.79:4.31)+abs(v)**(y>0?2.79:4.31))**.327;
       const dust=.024*sin(58*x+42*y+53*z)+.026*cos(227*x-42*z+95*y);
       if(z>.442&&face<.874)
          return crumb(.977-17.3*max(0,.493-z)+dust-.142*face**6+.023*sin(24*x+23*y));
       const c=.773-.186*abs(x)-.487*smooth(.11,.538,y)-.207*smooth(.115,.451,-y)-.056*cos(19.47*z+.1)+.059*cos(19*x-11*z);
       return crust(c+dust)
     },{gloss:.187,sheen:.63});
     for(let j=-1;j<=1;j++)for(let i=0;i<14;i++){
       const v=j*.318+(rng()-.5)*.194,t=.5+v*.166/.45,u=.064*(rng()*2-1),p=point(u,t);
       const right=V.norm(V.sub(point(u+.001,t),point(u-.001,t))),normal=V.norm(V.cross(right,V.sub(point(u,t+.001),point(u,t-.001))));
       const q=Q.mul(Q.basis(right,V.cross(normal,right),normal),Q.z(rng()*pi));
       g.ball(V.mad(p,normal,.0032),[.021,.0091,.0065],i%3?'#ffe6a3':'#f6c379',{seg:11,q,gloss:.308})
     }
   })
 }

 // Salmon loin. Slightly tapered sections with a continuous skin and a
 // change in the grain at the lateral line. Fat ribbons grow out of the flesh.
 function salmon(g){
   const meat=palette('#dc4b25','#ffa15f'),silver=palette('#364761','#b0bec7');
   g.group(zero,[0,17,-1],()=>{
     const loin=(u,v,push=0)=>{
       const l=u*2-1,r=pow(max(0,sin(pi*u)),.293),a=tau*v,h=sin(a),d=cos(a);
       const thickness=(.997-.174*l+.048*sin(4*l))*(1-.162*d*d);
       const x=.664*l+.046*d*r+.052*r*r*d*d;
       const y=.181*r*bias(h,.493)*thickness+.019*d*r+.016*l*l+.012*sin(3*l+.5)-.025;
       const z=.357*(1-.149*l)*r*bias(d,.487)+.059*sin(2.61*l);
       return [x,y+h*push,z+d*push]
     };
     const fat=(u,V,j)=>{
       const a=V*tau,c=cos(a);
       return u+.086*sqrt(.012+c*c)+.014*sin(a*3+j*.93)+.006*cos(7*a+2*j)+.011*c;
     };
     const cuts=[.043,.148,.256,.36,.47,.589,.708,.792,.882];
     const along=t=>t*t*t*(10+t*(-15+t*6));
     g.add(skin((a,t)=>loin(along(t),-a),86,156),zero,(p,n,l)=>{
       const a=l[0]*8.88+abs(l[2])*.564;
       const tint=.606+.169*cos(a*4.13)+.071*sin(l[2]*73+l[0]*19)+.087*sin(l[0]*99-abs(l[2])*21);
       return meat(tint)
     },{gloss:.444,sheen:.29});
     // Thin silver belly and individually placed, overlapping scale marks.
     const underside=(v,t)=>{
       const margin=smooth(0,.014,v)*smooth(1,.984,v)*smooth(0,.018,t)*smooth(1,.982,t);
       const edge=.0038*pow(max(0,sin(pi*t)),.297);
       return loin(t,.516+.447*v,margin*(edge+.003)-edge)
     };
     g.add(skin((a,t)=>underside(1-a,along(t)),42,98),zero,(p,n,l)=>{
       const a=l[0]*67+l[2]*38;
       return silver(.439+.251*sin(a)*cos(57*l[2]-29*l[0])+.069*sin(a*.513)-.434*l[2])
     },{gloss:.606,sheen:.742});
     for(const v of [.516,.963])g.tube(path(49,t=>loin(t,v,.004)),t=>.004+.01*sin(pi*t),'#ffdfbd',{sm:1,seg:8,gloss:.317});
     for(let i=0;i<19;i++)for(let k=0;k<8;k++){
       g.tube(path(8,t=>underside(.053+.115*(k+t),.033+.05*i+.026*(k%2)+.016*sin(pi*t))),t=>.0016+.0017*sin(pi*t),k%3?'#bbcad4':'#81929c',{seg:4,sm:1})
     }
     for(const [j,u]of cuts.entries()){
       const arc=(t,delta=0)=>{const v=-.035+.552*t;return loin(min(.994,fat(u,v,j)+delta),v,.0003)};
       const w=.0081+.0047*cos(2*j);
       g.tube(path(41,t=>arc(t)),t=>w*(.745+.46*sin(t*pi))+.002*sin(11*t+j),'#ffe3b8',{seg:8,gloss:.479,sm:1});
       if(j===cuts.length-1)continue;
       for(let k=0;k<3;k++){
          const s=.076+.298*k+.108*sin(k*2+j);
          g.tube(path(14,t=>arc(.113+.853*(.724*s+.224*t),(.002+.054*t)*(.69+.251*sin(3*j)))),t=>.0046*(1-.914*t),'#ffd9ab',{seg:5,sm:1,gloss:.423})
       }
     }
     g.tube(path(48,t=>loin(.065+.882*t,.247+.016*sin(8*t),.001)),t=>.007*sin(pi*t),'#ffd6a1',{seg:6,sm:1})
   })
 }
 function mushroomStudy(g){
   g.group(zero,[14,0,-13],()=>{
     const stem=pod(g,[0,-.184,0],[.14,.332,.125],fade('#ba8c5a','#ffefbe',-.334,.513,.061),{power:.382,tilt:-.063,taper:.214,ribs:13,ridge:.043,arc:-.043,wobble:.016,rows:32,seg:62,gloss:.164});
     ring(24,(a,i)=>g.tube(path(12,t=>stem(a+.033*sin(t*6+i),.116+.614*t)),t=>.0036*sin(pi*t),i%3?'#efd3a7':'#c4905f',{seg:5,sm:1}));
     const tone=palette('#602e23','#c37645'),cream=palette('#b98651','#ffebba');
     const hood=(a,v)=>{
       const t=pi*v,u=sin(t),y=-cos(t);
       const rag=.014*cos(12*a)+.007*cos(37*a)+.024*cos(4*a-.594);
       const l=.53*u*(1+rag)+.007*sin(a)*u;
       const crease=abs(sin(3*a+.16))*l/3;
       const cut=y>0?max(0,1-crease/.036)*max(0,1-(l/.371)**3):0;
       const h=.042+(y>0?.364:.085)*bias(abs(y),1.139)-.016*y*y-.062*cut+.036*rag*u+.008*u*sin(a*5+.35*u);
       return [l*sin(a),h,l*.942*cos(a)]
     };
     // Align rows with the six incisions, giving the cream rim clean edges.
     const shell=skin((u,t)=>hood(u*tau-.16/3-.0189*sin(u*tau*6),t),192,61);
     g.add(shell,zero,(p,n,l)=>{
       const x=l[0],z=l[2]/.942,r=hypot(x,z),a=Math.atan2(x,z);
       if(n[1]<-.05&&l[1]<.137)return cream(.44+.199*sin(57*a)+.39*r);
       if(l[1]>.147&&r<.394){
          const groove=abs(sin(3*a+.16))*r/3;
          const threshold=.035*max(0,1-(r/.393)**3);
          if(groove<threshold)return cream(.63+.234*min(1,groove/.02));
          if(groove<threshold+.003)return '#df9f69'
       }
       const grain=.043*sin(293*x-7*z)*cos(122*z)+.063*cos(81*r+sin(21*a))+.097*sin(24*a+r*9.8);
       return tone(.261+1.25*r*r+grain+.193*cos(a*6)*r)
     },{gloss:.209,sheen:.616});
     ring(72,(a,i)=>{
       const side=i%3===1?.185:.066;
       g.tube(path(19,t=>hood(a+.011*sin(t*5+i),side+(.457-side)*t)),t=>.003+.0095*sin(pi*t)**.6,i%3?'#f3d7a8':'#fff2c9',{seg:6,sm:1,gloss:.113})
     });
     const rng=seeded(136);
     for(let j=0;j<112;j++){
        const a=tau*rng(),v=.548+.199*rng(),h=hood(a,v);
        g.add(tiny,h,j%3?'#d98149':'#82411f',{scale:[.0045+rng()*.006,.005,.006],gloss:.196});
     }
   })
 }

 function shiitake(g){
   g.group(zero,[14,0,-15],()=>{
     pod(g,[0,-.176,0],[.144,.357,.138],fade('#dbc196','#fff4d0',-.33,.57,.05),{power:.32,taper:.19,tilt:-.044,gloss:.08});
     g.lathe(zero,[[0,.132],[.176,.104],[.475,.035],[.504,.041],[.505,.088],[0,.202]],'#ffedc1',matte);
     ring(53,a=>g.cap(rad(.129,a,.114),rad(.462,a,.028),.006,.014,'#f1d6a5',{seg:6}));
     g.lathe(zero,[[0,.086],[.45,.045],[.514,.021],[.536,.058],[.532,.114],[.471,.235],[.369,.316],[.235,.366],[.11,.387],[0,.39]],fade('#a4532b','#77391f',.017,.369,.085),{seg:56,sheen:.55,gloss:.2});
     ring(6,a=>{g.tube(path(9,t=>rad(.334*t,a,.39-.068*t*t)),t=>.034*(1-.92*t*t),'#ffe7b1',{seg:11,sm:2})},.18)
   })
 }
 // Spearmint has paired serrated blades and raised veins on both sides.
 function mint(g){
   const stem=t=>[.027*sin(t*6.74),-.616+1.003*t,-.052*sin(3.22*t)];
   g.tube(path(22,stem),t=>.023-.011*t,fade('#6fa43c','#377348',-.55,.936),{seg:11,sm:1,gloss:.15});
   for(let j=0;j<4;j++)for(let d of [-1,1]){
     const a=.285+j*.143+.128*d*(j%2?1:-1);
     const root=stem([.225,.517,.78,.946][j]);
     const front=(j%2?.198:-.185)*d;
     const dir=V.norm([cos(a)*d,sin(a),front]),right=[sin(a),-d*cos(a),0],up=V.norm(V.cross(right,dir));
     const len=.584-.107*j+(d>0?.02:0),width=.193-.035*j;
     const axis=t=>V.mad(root,dir,.043+len*t);
     const shade=palette(['#145233','#145b39','#257044','#328037'][j],['#6fbf45','#86c149','#98ce4f','#b3da63'][j]);
     const sideTone=['#7bc557','#9ad864','#a6dc67','#cce783'][j];
     const surface=(t,x,z,h=0)=>{
       const f=pow(max(0,sin(pi*t)),.78)*(1.319-.713*t);
       // Cusps on the margin and shallow bulges between adjacent veins.
       const phase=8.24*t+.11*x,scallop=cos(tau*phase);
       const l=(.953-.06*scallop-.025*sin(tau*phase*2))*width*f;
       const u=x*l+.017*sin(1.47*pi*t)*f*(j%2?.73:1);
       const crease=.019*sin(6.13*t+j)+.07*t*t-.033*t;
       const cells=.0135*(1-cos(tau*(5.55*t-.85*abs(x))))*max(0,sin(pi*abs(x)))**.55;
       const zk=crease+f*(z*(.014+cells)+.037*x*x+.022*abs(x)+x*d*.047*sin(.91+j*.86)+h);
       return V.mad(V.mad(axis(t),right,u),up,zk)
     };
     const face=(u,t)=>surface(t,sin(tau*u),cos(tau*u));
     g.tube([root,surface(0,0,0),surface(.113,0,0)],t=>.014-.007*t,'#6cab3e',{seg:8,sm:2});
     const blade=skin(face,24,74);
     g.add(blade,zero,(p,n,l)=>{
        const t=V.dot(V.sub(l,axis(0)),dir)/len;
        const v=V.dot(V.sub(l,axis(0)),right)/width;
        return shade(.213+.497*t+.236*abs(v)+.042*sin(91*l[0]+271*l[1])+.117*V.dot(n,up));
     },{gloss:.211,sheen:.447});
     for(const side of [-1,1]){
       const rib=(t,x)=>surface(t,x,side*sqrt(max(0,1-x*x)),side*.0008);
       g.tube(path(26,t=>rib(t*.972,0)),t=>.002+.006*(1-t),sideTone,{seg:6,sm:1,gloss:.17});
       for(let k=0;k<4;k++)for(let s of [-1,1]){
          g.tube(path(13,t=>rib((.82+k+.844*t)/5.55,s*.875*t)),t=>.001+.0031*(1-t),sideTone,{seg:5,sm:1,gloss:.135})
       }
     }
   }
   g.ball(stem(.966),[.041,.061,.031],'#70ad4b',{rot:[-3,11,14],seg:14})
 }
 // Leafy heads are nested, folded blades. A blade is described by
 // longitude, elevation and thickness. The midrib spreads at its foot,
 // and each pair of lateral veins follows the undulating blade itself.
 function headed(g,id){
   const napa=id==='napa',lettuce=id==='lettuce';
   const h=napa?.645:lettuce?.392:.422,r=napa?.328:lettuce?.424:.487;
   const cutoff=napa?.148:lettuce?.098:.122;
   const husk=palette('#c9cf78','#fff9da'),cut=palette('#a5b953','#fcf5a9');
   g.lathe(zero,[[0,-h-.058],[cutoff*.72,-h-.059],[cutoff*.97,-h-.057],[cutoff,-h-.051],[cutoff+.016,-h+.015],[cutoff+.029,-h+.147],[0,-h+.148]],
      (p,n,l)=>{
        const a=Math.atan2(l[2],l[0]),d=hypot(l[0],l[2])/cutoff;
        if(n[1]<-.9)return husk(.653+.17*cos(27*d+.491*sin(6*a)*d));
        return cut(.64+.131*sin(a*11)+.092*sin(a*18-.039))
      },{seg:56,...matte});
   pod(g,[0,-.037,0],[r*.712,h*.779,r*.732],fade('#dfed94',napa?'#faf4b9':'#b9d762'),{power:napa?.837:.925,ribs:8,ridge:.015,gloss:.116});
   // The tightly rolled heart peeks out through the innermost blades.
   const heart=t=>{
     const a=tau*t[0],v=t[1],e=-cos(pi*v);
     const w=pow(max(0,sin(pi*v)),.749);
     const b=a-1.69*v;
     const l=pow(max(0,.5+.5*cos(7*b)),1.881);
     const radius=(lettuce?.356:.462)*r*w*(1+.048*l+.061*cos(3*b+2*v));
     return rad(radius,a,h*(lettuce?.392:.679)+h*(lettuce?.276:.281)*e+.015*l*w)
   };
   const cream=palette(napa?'#bed36e':'#83b644',napa?'#ffffcd':'#e8f7a7');
   painted(g,(u,t)=>heart([u,t]),84,35,(u,t)=>cream(.415+.236*t+.24*cos(7*(tau*u-1.69*t))),satin);
   const tint=palette(...(napa?['#fffbe1','#518421']:lettuce?['#ebed8f','#158132']:['#e6efb5','#3b863f']));

   const k=napa?13:lettuce?16:12;
   // Tender, shorter leaf tips emerge in a loose spiral, with the
   // broad curled edge leaning back into the surrounding whorl.
   for(let j=0;j<9;j++){
     const angle=j*2.4,rf=j/8;
     const at=rad(r*(.028+.189*rf),angle,(lettuce?.44:.685)*h);
     const len=h*(lettuce?.324:.303)*(1+.081*sin(27*j));
     const color=palette(napa?'#fcf4a4':'#cce76b',lettuce?'#5aa72f':'#8ac153');
     leaf(g,at,[21*rf,angle/DEG,-16+24*sin(j*47)],len,r*(.102+.124*rf),color(.1+rf*.634),
       {curl:.019+.034*rf,round:.462,n:24,m:21,wave:.013,slant:-.025,vein:0,broad:.337,shade:'#8cb947',thickness:.015})
   }
   for(let j=0;j<k;j++){
     const a=j*2.39996+.63,o=j/(k-1),inner=1-o;
     // A tall, ribbed crown for napa, loose frilled butter lettuce,
     // and much wider leaves tucked across the centre of a cabbage.
     const arc=napa?.856:lettuce?.942:1.326;
     const tall=napa?.992:lettuce?.819:1;
     const maxTh=napa?lerp(2.813,2.086,o):lettuce?lerp(2.662,1.982,o):lerp(2.934,2.13,o);
     const len=maxTh+.086*sin(7.31*j);
     const curl=napa?.015:lettuce?.046:.018;
     const wiggle=lettuce?.024:napa?.017:.008;
     const vwidth=lettuce?.043:napa?.153:.052;
     const form=(u,v)=>{
       const raw=sin(tau*u),sx=raw*(.677+.323*raw*raw),z=cos(tau*u);
       const {t,mark}=sample(sx,v);
       const s=t<=0||t>=1?0:sin(t*pi);
       const l=pow(s,napa?.351:lettuce?.405:.427);
       const x=sx*l;
       const edge=(.39+.61*sx*sx)*l;
       const vein=exp(-.5*(sx/(vwidth*(1.609-.838*t)))**2);
       const ripple=.591*sin(16*x+2*a+6*t)+.281*sin(28*x-4*t+a)+.128*sin(43*x+a);
       const theta=.073+t*len+curl*ripple*edge*t*t;
       const turn=a+x*arc*(.665+.523*t)+(.327+.187*sin(17*j))*t;
       const st=max(.001,sin(theta)),ct=cos(theta);
       const wrap=napa?.534:lettuce?.839:.893;
       const thickness=(lettuce?.009:napa?.009:.007)*l*z;
       const crinkle=wiggle*(.27+t)*(ripple*edge+.27*sin(11*sx+27*t)*l);
       const veinHt=(napa?.021:lettuce?.013:.015)*vein*l*(1-.826*t**1.884);
       const rise=lettuce?.25*o*t*t:napa?.021*t*t:.022*t*t*o;
       const radius=r*(lettuce?.383+.832*o:.722+.289*o+.106*o**3)+rise;
       // Do not let the tip turn past the pole. The inner whorl covers
       // the opening from below and is capped with tender leaf tips.
       const R=(radius*(1+.027*sin(4*turn-2*t)))*pow(st,wrap);
       const Y=-h*ct*(.926+o*.105)-.011*o;
       const venules=mark;
       const slope=crinkle+veinHt+thickness+.0072*venules*l;
       const p=rad(R+slope*st,turn,(Y-slope*ct)*(1-t+t*tall)+.046*inner*t*t);
       return {p,vein,ripple,sx,x,theta,venules,t}
     };
     const veins=napa?6:lettuce?4:5;
     // One meshed row sits exactly along each branching nerve. The rows
     // on either side tighten toward it, making a fine vein in close-up.
     const ribStart=(i,x)=>{
       if(i<=0)return 0;
       if(i>veins)return 1;
       const loc=i/(veins+1);
       const v=abs(x);
       const spread=loc*(1-loc);
       const delta=spread*(v*(.29+.162*sin(a+i*3.106))+.429*v*v+.085*x+.05*sin(11*x+a));
       return loc+delta+.014*sin(13*i+a)
     };
     const sample=(x,t)=>{
       const cells=veins+1,f=t*cells,i=min(Math.floor(f),cells-1),gap=f-i;
       const low=ribStart(i,x),high=ribStart(i+1,x);
       const b=gap-.678*sin(tau*gap)/tau;
       const where=low+(high-low)*b;
       const nerve=Math.round(f);
       const strength=nerve&&nerve<=veins?(1-abs(f-nerve)*8):0;
       const fade=smooth(.954,.567+.181*cos(a+nerve),abs(x))*smooth(.009,.143,abs(x));
       return {t:where,mark:max(0,strength)*fade}
     };
     const baseTone=(napa?.23:lettuce?.29:.336)*o+.075*sin(j*11.8);
     const n=lettuce?52:napa?68:64,rows=(veins+1)*8;
     const dyed=(u,v0)=>{
        const {vein,sx,x,ripple,venules,t}=form(u,v0);
        const blade=smooth(.073,.803,t);
        const s=abs(sx);
        const mid=exp(-.5*(sx/((napa?.261:.091)*(1.572-t)))**2);
        const fine=.041*sin(36*sx+42*t)*cos(43*x-13*t)+.124*ripple*s;
        let v=.049+baseTone+.479*blade+fine+.087*cos(8*x+5*t);
        if(napa)v*=.519+.519*smooth(.19,.716,t);
        v+=.042*smooth(.814,.993,s);
        v-=mid*(napa?.595:.14)*(1-.814*t**2)+vein*(.126+.223*(1-t));
        v-=(napa?.226:lettuce?.361:.372)*venules;
        return tint(v)
     };
     painted(g,(u,t)=>form(u,t).p,n,rows,dyed,{gloss:.163,sheen:.624},true);
   }
 }
 // Both varieties of pak choi grow spoon-like petioles. Their leaf
 // margins, angle and stem proportions are intentionally different.
 function spoonLeaf(g,id){
   const white=id==='bokchoy',count=white?10:9;
   const base=white?-.696:-.561;
   const celery=palette(white?'#c1c989':'#77b947',white?'#fff9e2':'#deef98');
   const jade=palette(white?'#164e31':'#15412e',white?'#83c750':'#75c74a');
   g.lathe(zero,[[0,base-.028],[.102,base-.03],[.149,base-.028],[.168,base-.009],[.179,base+.053],[.13,base+.131],[0,base+.174]],
     (p,n,l)=>celery(.721+.099*cos(17*Math.atan2(l[0],l[2]))+.079*sin(113*hypot(l[0],l[2]))),{seg:56,...satin});
   for(let j=0;j<count;j++){
     const a=j*2.39996+.13,o=j/(count-1);
     const total=(white?1.423:1.118)*(.995-.218*o+.057*cos(16*j));
     const join=(white?.478:.418)+.033*cos(j*8.1);
     const angle0=(white?.423:.544)*o;
     const outline=(u,t)=>{
       const l=t===0||t===1?0:sin(pi*t),s=sin(tau*u),x=s*(.652+.348*s*s),z=cos(tau*u);
       const v=clamp((t-join+.041)/(1.041-join)),blade=smooth(0,.191,v);
       const q=pow(max(0,sin(pi*v)),white?.687:.527);
       const b=sin(pi*clamp(t/(join+.077)));
       const flare=sin(3.84*t+.482*o);
       const end=smooth(.309,1,t);
       const radius=(white?.132:.184)*(1-.327*t);
       const half=radius*pow(max(0,b),.53)+.036*pow(l,.54)+(white?.193:.239)*q*(.783+.331*v);
       const fat=(white?.047:.05)*pow(max(0,b),.708)+.014*pow(l,.515);
       const roll=pow(l,.545)*(.032+.029*o)*x*x;
       const fold=pow(l,.59)*(.054*exp(-.5*(x/(.212-.149*v))**2))*(1-.749*v);
       const arch=.028*sin(7*t+2*j)*l*o+angle0*end+.019*o+(white?.127:.178)*o*flare;
       const fan=.028*sin(12*x+a+4*t)+.011*sin(24*x-7*t+a);
       const edge=blade*pow(l,.51)*(.413+.587*x*x)*fan;
       return [half*x+.043*t*t*sin(j*43),base+total*t+edge*.199*smooth(.936,.755,t), .044+.041*o+arch+fat*z+fold-roll+edge]
     };
     const tone=(u,t)=>{
       const s=sin(tau*u),x=abs(s*(.652+.348*s*s)),v=clamp((t-join+.041)/(1.041-join));
       const rib=.637*(1-smooth(-.11,.458,v))+.027;
       const shade=.512+.034*cos(24*x)*sin(pi*t)+.058*cos(10*x+31*t)+.087*cos(j*8+.362)-.205*o;
       if((v<.108&&x<.67+(.108-v)*4.4)||x<rib*(1-.861*v))return celery(.813-.295*x+.054*cos(28*x)+.093*sin(53*t)+.119*sin(v*4));
       const pos=4.83*v-(1.06*x+.561*x*x+.157*s*sin(7*j));
       const q=exp(-.5*((pos-Math.round(pos))/.187)**2)*smooth(.973,.41,x);
       return jade(shade+.136*sin(7*x+4*t)+.219*smooth(.117,.004,x)+.492*q+.147*smooth(.927,1,x))
     };
     g.group(zero,[0,a/DEG,0],()=>{
       painted(g,outline,44,62,tone,{gloss:.187,sheen:.59},true)
     })
   }
 }
 // Species-specific leaf outlines. Heights along a blade remain ordered,
 // even where the pair of basal lobes dips under a heart-shaped leaf.
 function saladBlade(g,id,seed,len,width,scale=1){
   const rocket=id==='arugula',crown=id==='crown',celery=id==='celery',stem=id==='celtuce';
   const lobed=rocket||crown||celery;
   const spinach=id==='spinach',sweet=id==='spleaf',water=id==='kangkong';
   const deep=id==='gailan',rape=id==='choysum';
   const jade=palette(...(deep?['#194736','#87b993']:sweet?['#164f25','#8aba4d']:spinach?['#104e33','#71b94d']:
       rape?['#1c612e','#95c947']:stem?['#317827','#b1d644']:crown?['#24602d','#9ac940']:['#2d6730','#a8d252']));
   const counts=crown?6.26:celery?3.64:4.36;
   const yaw=.84*cos(seed*3.3);
   const p=(u,v)=>{
     const t=v;
     const z=cos(u*tau),k=sin(tau*u),s=k*(.488+.512*k*k);
     const l=t<=0||t>=1?0:sin(pi*t);
     const span=2*t-1;
     const turn=t*2.4+seed*5.347;
     const pulse=cos(tau*(counts*t+.035*yaw+.018*sin(17*t)));
     let w=1;
     if(lobed){
        const end=smooth(.772,.928,t);
        const lobe=pow(.5+.5*pulse,crown?.816:.736);
        const deep=crown?.705:rocket?.661:.319;
        w=.981-deep*(1-end)*(1-lobe)+.013*sin(turn*19);
        if(crown||celery)w*=.915+.153*cos(14.07*tau*t+.427*yaw);
     }else if(rape||deep)w+=.046*sin(36*t+seed*9)+.026*cos(52*t+2*seed);
     else w+=.037*sin(18*t+.4*yaw);
     const broad=sweet?-.654:water?-.664:spinach?-.274:deep?.232:stem?-.051:rocket?.289:.021;
     const round=sweet?.562:water?.682:spinach?.759:deep?.493:rape?.536:.673;
     const W=width*pow(l,round)*(1+span*broad)*w;
     const x=s*W;
     const root=sweet?.904:water?.619:spinach?.207:.0;
     const y=t*len-root*abs(x)*(.896+.104*abs(s));
     const ripple=.532*sin(4.8*s+17*t+.489*seed)+.299*sin(7.4*s-29*t+seed*5)+.169*sin(13.6*s+32*t+seed*7);
     const wave=(.027+.01*yaw)*s*s*ripple;
     const fold=width*(s*s*.186+.109*t*s*yaw+.08*exp(-42*s*s));
     const bump=pow(l,.568)*(wave+fold+(lobed?.013:.016)*z);
     const bow=(sweet?-.063:stem?.092:deep?.018:.046)*t*t*(.594+.406*yaw);
     return [x+t*t*width*.177*yaw,y,bow+bump]
   };
   const tone=(u,t)=>{
     const a=sin(tau*u),x=a*(.488+.512*a*a),s=abs(x);
     const vein=exp(-.5*(s/(.058-.027*t))**2);
     const mix=deep?.293:spinach?.257:crown?.467:.353;
     const leaf=mix+.116*cos(7*seed)+.086*sin(8*x+4*t+seed)+.059*sin(33*x-8*t+seed)+.036*cos(14*x+36*t)+.094*t;
     const c=(lobed?counts:5.41)*(t-.006*sin(15*x+seed));
     const pitch=c-s*(sweet?1.92:lobed?.652:1.241)-.184*s*s-.17*x*sin(seed);
     const branch=exp(-.5*((pitch-Math.round(pitch))/.118)**2)*smooth(.937,.331,s);
     return jade(leaf+.586*vein+.346*branch+.072*s**5)
   };
   painted(g,p,scale===1?32:24,lobed?56:42,tone,{gloss:spinach?.272:.192,sheen:.548},true)
 }
 function mustardFlowers(g,id,stalk){
   const yellow=id==='choysum';
   // This flowering raceme forks from the front stalk below the leaf.
   const stem=t=>V.add([.022*sin(5*t),-.355+1.021*t,.028*t*t],rad(.115*smooth(.304,.004,t),.183,0));
   g.tube(path(17,stem),t=>.035-.019*t,stalk,{seg:12,sm:1});
   ring(15,(a,i)=>{
     const phase=(i+.4)/15,theta=i*2.4;
     const b=stem(.756+.233*phase);
     const e=V.add(b,rad(.119-.096*phase,theta,.083+.036*sin(53*i)));
     g.tube([b,V.lerp(b,e,.628),e],t=>.011-.0054*t,stalk,{seg:8,sm:1});
     const open=i%3!==2&&i<9;
     const petal=yellow?'#ffdb28':'#fffbd6';
     g.group(e,[open?38+21*sin(43*i):23,theta/DEG,0],()=>{
       g.ball(zero,[.018,.022,.018],yellow?'#99b026':'#70a138',{seg:9});
       if(!open){
         pod(g,[0,.023,0],[.018,.034,.018],fade('#88a832',petal,-.027,.065),{ribs:4,ridge:.094,power:.794,seg:16,rows:9});
         return
       }
       ring(4,(a,k)=>{
          g.group([0,.013,0],[0,a/DEG,0],()=>{
             pod(g,[0,.009,.031],[.022,.0076,.031],fade(yellow?'#ff9c14':'#ffe6ac',petal,-.007,.014),
               {taper:.11,tilt:.002,seg:14,rows:9,rot:[-22,0,0],gloss:.136});
             const e=[.004,.037+.004*cos(k*21),.011];
             g.cap([0,.002,0],e,.002,.0012,'#f5cf44',{seg:5});
             g.ball(e,[.0036,.0044,.0052],'#fb9913',{seg:6})
          })
       })
     })
   })
 }
 function bunch(g,id){
   if(id==='bokchoy'||id==='qingjiang')return spoonLeaf(g,id);
   const [stalk,n,L,R,angle,lower]={
     spinach:['#81af46',10,.637,.177,32,.026],
     kangkong:['#96c54d',8,.739,.103,33,.036],
     crown:['#a6cb52',10,.521,.144,28,.024],
     gailan:['#87bd53',7,.628,.223,36,.043],
     choysum:['#acd860',7,.566,.175,32,.044],
     spleaf:['#93be58',9,.571,.219,33,.031],
     arugula:['#94c152',8,.762,.116,26,.0256],
     celery:['#bfdd72',8,.253,.096,23,.056],
     celtuce:['#abcc63',7,.432,.087,37,.025]
   }[id];
   const long=id==='celery',stem=id==='celtuce',hollow=id==='kangkong',sweet=id==='spleaf',pink=id==='spinach';
   const foot=long?.161:id==='arugula'?.084:.115;
   if(stem){
     g.group([0,-.134,0],[0,0,-8],()=>{
       const p=pod(g,zero,[.169,.611,.17],fade('#e3ebaa','#83b749',-.51,1),{power:.26,taper:-.16,ribs:6,ridge:.032});
       for(let j=0;j<19;j++){
         const a=j*2.399,t=.39+j*.024;
         g.tube(path(9,s=>p(a+s,t+.02*(2*s-1)**2)),s=>.003+sin(s*pi)*.008,'#e0e9a2',{sm:1,seg:6})
       }
     })
   }
   for(let j=0;j<n;j++){
     const a=j*tau/n+.183,h=(1+sin(j*2.4))*.5,f=h**.65;
     const bottom=-.682+.056*sin(27*j);
     const top=(long?.389:stem?.368:sweet?.129:.039)+.108*cos(j*3.91)-.09*f;
     const reach=(stem?.082:.093+.142*f);
     const mid=rad(reach,a,top);
     if(stem){
       mid[0]+=.053;
       g.tube([[.051,mid[1]-.139,0],V.add(mid,rad(-.057,a,-.057)),mid],
         t=>.022-.008*t,stalk,{sm:4,seg:8})
     }
     const stalkAt=t=>{
       const y=bottom+t*(top-bottom);
       const r=foot+smooth(-.391,top,y)*(reach-foot);
       return rad(r+max(0,-y-.478)**2*.392,a+.097*smooth(-.332,top,y)*sin(t*pi),y)
     };
     if(!stem){
       const shade=palette(pink?'#e48777':stalk,long?'#86be58':hollow?'#347436':'#6cac31');
       const map=(u,t,v=1)=>{
         const b=tau*u,thick=lower*(.955+.066*sin(t*pi)-.289*smooth(.355,1,t));
         const z=long?(1+.069*cos(9*b)):1;
         return V.add(stalkAt(t),rad(thick*z*v,b+a,0))
       };
       painted(g,(u,t)=>map(u,t),long?36:16,23,(u,t)=>{
         const phase=smooth(pink?.09:0,pink?.437:1,t);
         const stripe=long?.134*cos(u*tau*9):.056*cos(u*tau*5);
         return shade(.092+phase*.707+stripe+.096*sin(j*31))
       },{gloss:.171,sheen:.528});
       g.add(skin((u,t)=>map(u,1,1-t),long?36:16,2),zero,stalk,matte);
       g.ball(mid,lower*.713,shade(.765),{seg:10,...satin});
       if(hollow){
         g.add(skin((u,t)=>map(u,0,.593+.407*t),16,2),zero,'#d0e784',satin);
         g.add(skin((u,t)=>map(u,(1-t)*.133,.593),16,3),zero,'#427631',matte);
         g.add(skin((u,t)=>map(u,.133,t*.593),16,2),zero,'#3b6126',matte);
       }else g.add(skin((u,t)=>map(u,0,t),long?36:16,2),zero,pink?'#ffe6bc':'#edef98',matte)
     }
     g.group(mid,[angle*(.33+f),a/DEG,19*sin(57*j)],()=>{
       const len=L*(1.119-.18*f),w=R*(1+.121*cos(82*j));
       saladBlade(g,id,j,len,w);
       const stalkTone=palette(stalk,id==='gailan'?'#44794b':'#74a23f');
       // The rounded neck of the petiole continues inside the midrib.
       g.tube(path(13,t=>[w*.013*cos(j*3.3)*t*t,t*len*.248,.013*sin(1.457*t)]),
         t=>.0044+(lower*.678-.0044)*(1-t)**1.923,(p,n,l)=>stalkTone(.61+l[1]*4),{sm:1,seg:9,gloss:.151});
     });
     if(long||id==='crown'||hollow){
       for(let s of [-1,1]){
         const joint=stalkAt(.839+.048*s);
         g.group(joint,[long?46:43,(a+s*1.191)/DEG,s*18],()=>{
           g.cap([0,0,0],[0,.053,0],.012,.008,stalk,{seg:7});
           g.group([0,.043,0],zero,()=>saladBlade(g,id,37+j+s,L*(long?.873:.666),R*.742,.75))
         })
       }
     }
   }
   if(id==='choysum'||id==='gailan')mustardFlowers(g,id,stalk);
   if(!stem)bundleTie(g,-.467,foot+lower*.94+.007)
 }
 function roots(g,id){
   if(id==='lotus'){
     // Rounded stem, a central vent and eight elliptical channels cut into
     // the flesh. The second, sliced disk is open all the way through.
     const section=(y,thick)=>{
       const spokes=Array.from({length:8},(_,i)=>[sin(i*pi/4),cos(i*pi/4)]);
       const sdf=(x,v,z)=>{
         const r=hypot(x,z);
         const dr=r-.332+.018,dh=abs(v)-thick+.018;
         let d=max(min(max(dr,dh),0)+hypot(max(dr,0),max(dh,0))-.018,.046-r);
         for(const [a,b] of spokes)d=max(d,.047-hypot((a*x+b*z-.184)*.536,b*x-a*z));
         return d
       };
       g.add(sdfMesh(sdf,[-.39,-thick-.05,-.39],[.39,thick+.05,.39],.012,1),[0,y,0],(P,N,L)=>
           abs(L[1])>thick-.014?'#ffe5b1':hypot(L[0],L[2])<.312?'#a26941':'#dfa871',satin)
     };
     g.group([.157,.015,-.117],[38,0,-48],()=>{
       pod(g,[0,-.131,0],[.332,.385,.323],fade('#bc834a','#e5b57e'),{power:.66,taper:.016,gloss:.174});
       g.cyl([0,-.086,0],.331,.333,.246,.012,'#dfaa75');
       section(.224,.103);
       g.cap([0,-.462,0],[.023,-.585,.012],.119,.074,'#ab7446')
     });
     g.group([-.198,-.114,.171],[52,0,17],()=>section(0,.063),.965);
     return
   }
   if(id==='beet'){
     const point=pod(g,[0,-.144,0],[.39,.386,.394],fade('#8c1934','#cf4664'),{taper:.165,dent:.18,gloss:.28});
     g.tube([[0,-.448,0],[.028,-.581,0],[-.06,-.719,0]],t=>.117*(1-t)+.008,'#90204a');
     for(let j=0;j<4;j++){
       const a=2.39*j,p=rad(.16,a,.436+.03*sin(j));
       g.cap([0,.111,0],p,.035,.018,'#a6274e');
       leaf(g,p,[42,a/DEG,0],.43,.14,green[j+1],{wrinkle:.123,rib:'#c2525a',vein:1.18});
       g.tube(path(12,t=>point(a+1.47*t,.27+j*.113)),.006,'#c24a55',{sm:1,seg:5})
     }
     return
   }
   if(id==='burdock'||id==='yam'){
     const yam=id==='yam';
     for(let j=0;j<(yam?1:3);j++){
       g.group([(j-1)*(yam?0:.174),0,.026*cos(8*j)],[-4*j,7,-37+j*7],()=>{
         const p=pod(g,zero,yam?[.189,.61,.161]:[.076,.72,.064],fade(yam?'#b37d48':'#734426',yam?'#e4ba75':'#ba8050',-.51,1,.17),{power:.206,taper:yam?.043:.182,ribs:3,ridge:.049,arc:.032+.016*sin(j),gloss:.12});
         for(let i=0;i<52;i++){
           const a=i*2.39,t=.11+i*.015;
           const v=p(a,t);
           g.tube(path(5,x=>p(a+.54*x,t+x*.004)),.0049,yam?'#a47143':'#704221',{seg:5,sm:1});
           if(i%4===1)g.cap(v,V.add(v,rad(.054,a,-.085)),.004,.0016,'#98643f',{seg:5})
         }
         g.cyl([0,yam?.582:.689,0],yam?.174:.074,yam?.154:.066,.047,.011,'#fff1ce')
       })
     }return
   }
   const taro=id==='taro',sweet=id==='sweetpotato';
   g.group(zero,[9,10,sweet?-47:taro?-25:-65],()=>{
     const shade=sweet?['#9a3554','#df725e']:taro?['#6d4730','#c69774']:['#c18a46','#f5ca84'];
     const point=pod(g,zero,sweet?[.257,.636,.268]:taro?[.416,.535,.396]:[.41,.528,.375],fade(...shade,-.48,.97,.122),{ribs:4,ridge:.023,taper:.094,dent:.036,power:sweet?1.168:.794,arc:sweet?.092:.043,wobble:.024,gloss:.135});
     if(taro){
       for(let j=0;j<23;j++){
         g.tube(path(40,t=>point(tau*t,.129+j*.033+.008*sin(4*tau*t+j))),t=>.006+.003*cos(t*32+j),j%4?'#845138':'#c4946d',{seg:5,sm:1})
       }
       g.cyl([0,.452,0],.21,.19,.095,.011,'#fff0d8');
       for(let j=1;j<=19;j++)g.ball(rad(.164*sqrt(j/19),2.39*j,.547),[.013,.004,.018],'#b8899b',{seg:7})
     }else{
       spots(g,point,sweet?84:115,.012,sweet?'#7c3040':'#b67d43',.114,.743);
       if(!sweet)for(let j=0;j<13;j++){
         const a=j*2.4, t=.16+j*.06,p=point(a,t),q=Q.y(a);
         g.ball(p,[.025,.018,.012],'#99622b',{q,seg:9})
       }
     }
   })
 }
 function more(g,id){
   const d=Pantry.get(id);if(!d)throw Error('Unknown ingredient '+id);
   if(['cabbage','napa','lettuce'].includes(id))return headed(g,id);
   if(d.kind==='葉菜類'||['celery','celtuce'].includes(id))return bunch(g,id);
   if(d.kind==='根莖類')return roots(g,id);
   if(d.cat==='水果')return fruit(g,id,d.kind);
   if(d.kind==='海藻類')return seaweed(g,id);
   if(d.kind==='果菜類'||d.kind==='瓜類')return gourd(g,id);
   return shoots(g,id)
 }
 // Fruit brushwork follows the same (azimuth, latitude) samples as the
 // surface. Seam points receive the same tint even on a curved stalk.
 function painted(g,f,n,m,tone,opt=matte,paired=false){
   const shell=skin(f,n,m,paired);
   let i=0;
   g.add(shell,zero,(p,normal,l)=>{
     const j=i++;
     return tone((j%(n+1))/n,Math.floor(j/(n+1))/m,l,normal)
   },opt)
 }
 function surfaceDir(sample,a,t){
   const du=V.sub(sample(a+.001,t),sample(a-.001,t)),dv=V.sub(sample(a,t+.00047),sample(a,t-.00047));
   return V.norm(V.cross(du,dv))
 }
 // A pedicel is swept around its own curved axis. The cut tip has a
 // rounded shoulder, fibrous green ring and recessed, pale central pith.
 function pedicel(g,at,opt={}){
   const {r=.04,len=.182,lean=.057,leanZ=-.018,root=2,ribs=6,ridge=.074,
      base='#35572a',top='#9db756',heart='#e7d994',twist=.24,curve=.017,foot=null}=opt;
   const mix=palette(base,top),pith=palette(top,heart);
   const axis=t=>V.add(at,[t*t*lean+curve*sin(t*pi),len*(1.3*t-.3*t*t)-.03,t*t*leanZ]);
   const circle=(u,t,k=1,depth=0)=>{
     const a=tau*u+twist*t;
     const up=V.norm(V.sub(axis(t+.001),axis(t-.001)));
     const right=V.norm(V.cross(up,[0,0,1])),front=V.cross(right,up);
     const taper=1+(root-1)*exp(-t*6.32)-.091*sin(t*pi)+.054*t*t;
     const width=k*r*taper*(1+ridge*cos(u*tau*ribs)+.021*sin(4*a-5*t));
     const p=V.mad(axis(t),up,depth*r);
     const rim=V.mad(V.mad(p,right,width*sin(a)),front,width*cos(a));
     if(foot&&t<.326)return V.lerp(foot(a,t,k),rim,smooth(0,.326,t));
     return rim
   };
   const seg=ribs*8;
   painted(g,(u,t)=>circle(u,t),seg,25,(u,t)=>mix(.127+t*.499+.161*(1-cos(tau*ribs*u))+.09*sin(12*t+3*cos(tau*u))),satin);
   painted(g,(u,t)=>circle(u,1,max(0,1-t**1.64),.155*sin(pi*t*.792)),seg,10,
       (u,t)=>pith(smooth(.299,.51,t)*(.82+.123*cos(u*tau*ribs)*sin(pi*t))),matte);
   // Seal the buried base too. A few shapes have a sharply dimpled top.
   g.add(skin((u,t)=>circle(u,0,t),seg,2),zero,base,matte);
   return axis
 }
 function fruitCalyx(g,point,options){
   const {n=6,reach=.143,turn=.118,rise=.007,thick=.01,
        low='#305f25',high='#95bf47',tip='#7caa36',base=.994,fold=.006}=options;
   const color=palette(low,high);
   ring(n,(a,i)=>{
     const dir=a+turn+.021*sin(12*i),span=reach*(1+.139*cos(i*4.86)),skew=.19*sin(5*i+.46);
     const patch=(u,t,h=0)=>{
       const b=pow(max(0,sin(pi*t)),.684);
       const side=sin(u*tau),up=cos(u*tau);
       const w=(pi/n)*(1.24-.63*t)*(1-.36*t*t)*b;
       const theta=dir+skew*t*t-side*w;
       const v=base-span*t;
       const p=point(theta,v),normal=surfaceDir(point,theta,v);
       const lift=(rise*t**3+.002)*b+fold*side*side*b;
       return V.mad(p,normal,lift+b*(thick*up+h+.002*cos(9*side+t*3)))
     };
     painted(g,(u,t)=>patch(u,t),20,26,(u,t)=>color(.18+.507*t+.158*cos(tau*u)+.061*sin(4*t+tau*u*3+2*i)),{gloss:.139,sheen:.575});
     g.tube(path(20,t=>patch(0,.052+.854*t,.00046)),t=>thick*(.335-.223*t),tip,{seg:6,sm:1});
   })
 }
 function pepper(g,id){
   const red=id==='bell',lobes=red?4:3;
   const pigment=palette(red?'#bf1718':'#096337',red?'#ff7240':'#9bc83d');
   // Each shoulder ends in a rounded mound. Recessed seams, petal-like
   // lower lobes and a broad dimple change silhouette from every view.
   const point=(a,t)=>{
     const y=-cos(pi*t),s=max(0,sin(pi*t)),b=a+.144*y+.048*sin(y*3+a);
     const wave=cos(lobes*b);
     const seam=pow((1-wave)*.5,3.23);
     const lobed=1+.059*wave-(.064+.102*y*y)*seam+.024*sin(a*2+y*4);
     const r=(red?.454:.435)*pow(s,.584)*lobed*(1+.071*y+.025*sin(5*y));
     const end=red?.478:.5;
     const top=.128*exp(-14.5*(1-y)),bottom=.119*exp(-12*(1+y));
     const Y=end*bias(y,.61)+bottom-top+y*pow(s,.57)*(.066*wave+.022*sin(2*a+.52)+.009*sin(5*a));
     return [sin(a)*r+.018*y,Y,cos(a)*r]
   };
   painted(g,(u,t)=>point(u*tau,t),96,52,(u,t,l)=>{
     const a=tau*u+.144*(-cos(pi*t)),seam=pow(.5-.5*cos(lobes*a),4);
     return pigment(.38+.414*sin(t*pi*.72)-.267*seam+.061*cos(6*a+2*t)+.024*cos(13*a-14*t)-.279*smooth(.848,1,t))
   },{gloss:.624,sheen:.224});
   fruitCalyx(g,point,{reach:.113,thick:.014,low:'#326423',high:red?'#669936':'#95bd4a',tip:'#82a843',n:red?6:5,fold:.008});
   pedicel(g,point(0,1),{r:red?.058:.054,len:red?.282:.264,lean:red?.124:-.119,curve:red?-.026:.026,leanZ:-.028,ribs:7,root:1.86,ridge:.092});
 }
 function longFruit(g,id){
   const hot=id==='chili',ok=id==='okra';
   const hue=palette(...(ok?['#528627','#a8cd45']:hot?['#b21217','#ff5224']:['#271639','#88388d']));
   const lobes=ok?5:hot?3:6;
   const point=(a,t)=>{
     const y=-cos(pi*t),s=max(0,sin(pi*t));
     const wave=cos(lobes*(a+.091*y));
     const bulge=ok?.106:hot?.036:.016;
     const core=ok?.109:hot?.104:.242;
     const r=core*pow(s,ok?.448:hot?.753:.796)*(1+(ok?.485:hot?.481:-.296)*y)*(1+bulge*wave+.013*sin(5*a+11*t));
     const x=ok?.026:hot?.159:-.079;
     const curve=x*(1-y*y)+(hot?.029*sin(6.25*t)*s:0);
     const Y=(ok?.574:hot?.605:.566)*bias(y,ok?.54:hot?.787:.831)+.008*wave*s;
     return [r*sin(a)+curve+(hot?-.017:ok?0:.064)*y,Y,r*cos(a)*(ok?1.:hot?1.046:.953)+.013*sin(t*pi)*sin(t*7)]
   };
   g.group(zero,[7,0,ok?-23:hot?-35:-28],()=>{
     painted(g,(u,t)=>point(u*tau,t),ok?55:72,50,(u,t)=>{
       const a=tau*u,b=.5+.5*cos(lobes*(a-.091*cos(pi*t)));
       if(ok)return hue(.66-.31*t+.332*b**3+.059*sin(14*a));
       if(hot)return hue(.52+.2*cos(t*2.28)+.065*cos(5*a+3*t)-.28*smooth(.786,.97,t));
       const streak=.071*cos(17*a+.34*sin(2*pi*t))+.033*cos(26*a+6*t);
       return hue(.209+.466*t+.073*b+streak+.188*smooth(.69,.97,t))
     },{gloss:ok?.111:hot?.585:.574,sheen:ok?.64:.265});
     if(ok){
       ring(5,a=>g.tube(path(36,t=>point(a+.091*cos(pi*(.066+.801*t)),.066+.801*t)),t=>.002+.005*sin(pi*t),'#bad85c',{seg:6,sm:1}));
       fruitCalyx(g,point,{n:5,reach:.22,thick:.009,turn:-.09,low:'#578627',high:'#aac848',tip:'#c0d957',fold:.006});
       pedicel(g,point(0,1),{r:.071,len:.114,lean:.013,root:1.84,ribs:5,base:'#50772b',top:'#9ebc4b',curve:.003});
     }else if(hot){
       fruitCalyx(g,point,{n:6,reach:.185,thick:.009,rise:.001,low:'#1d5728',high:'#85a833',tip:'#87af3f',fold:.002});
       pedicel(g,point(0,1),{r:.028,len:.194,lean:.108,curve:-.01,root:2.2,ribs:5,base:'#2e651b',top:'#96b83a'});
     }else{
       fruitCalyx(g,point,{n:6,reach:.283,thick:.012,rise:.016,low:'#301a42',high:'#95659b',tip:'#7c528a',fold:.013});
       pedicel(g,point(0,1),{r:.046,len:.197,lean:.064,root:2.44,ribs:6,base:'#2b1838',top:'#906e98',heart:'#c7c27d'});
     }
   })
 }
 function gourd(g,id){
   if(id==='greenpepper'||id==='bell')return pepper(g,id);
   if(id==='eggplant'||id==='okra'||id==='chili')return longFruit(g,id);
   const shape={
     cucumber:['#0c572d','#aabc54',.146,.658,.517,.042,.027,.068,10],
     luffa:['#367333','#c9dd5b',.206,.622,.548,-.108,.127,.042,10],
     zucchini:['#10482c','#90b747',.191,.57,.473,-.155,.032,.034,8],
     wintermelon:['#2e7946','#bbd199',.377,.564,.634,-.073,.018,.013,11],
     bitter:['#458521','#cce450',.212,.589,.834,.022,.124,.015,9],
     chayote:['#47812c','#c9df64',.399,.531,.805,-.333,.111,.027,5]
   }[id];
   if(!shape)throw Error('Missing gourd '+id);
   const [a,b,r,h,q,k,ridge,arc,ribs]=shape;
   const vert=id==='chayote',luffa=id==='luffa',bitter=id==='bitter',winter=id==='wintermelon',zuc=id==='zucchini',cuke=id==='cucumber';
   const hue=palette(a,b);
   // Base deformations continue across the bright seam of the cuticle.
   // Use squared chord distance so that the furrow crosses azimuth zero.
   function geometry(a,t){
     const y=-cos(pi*t),s=max(0,sin(pi*t)),theta=a+.115*y+.033*sin(7*t);
     let width=r*pow(s,q)*(1+k*y),v=cos(theta*ribs);
     let w=v*(vert?.81:.787);
     let height=h*bias(y,q);
     if(vert){
       const mid=.031*sin(8.4*t)+.073*y,edge=smooth(.77,.291,t);
       const x=2*(1-cos(a-mid)),slit=exp(-61*x);
       w=-v*.64-.186*cos(3*a-.36);
       width*=1-.47*edge*slit+.056*edge*exp(-12*x);
       height+=.121*exp(-20*(1+y))+.076*edge*slit*s;
     }else if(luffa)w=1.68*pow((1+v)*.5,4.1)-.55;
     else if(bitter){
       const n=1.32*pow(.5+.5*v,2.8)-.237;
       w=n*(.86+.181*cos(82*t+.82*sin(3*a)));
     }else if(cuke)w*=.69+.26*sin(8*t-3*a);
     width*=1+ridge*w+.015*sin(3*a+4*t)+.008*cos(6*a+9*t);
     if(winter)height-=.027*exp(-25*(1-y));
     return [width*sin(a)+arc*s*s,height,(vert?.832:1)*width*cos(a)+.018*s*sin(t*6.28)]
   }
   const side=vert?130:luffa?130:bitter?117:96;
   g.group(zero,[3,vert?-8:0,vert?16:-41],()=>{
     painted(g,(u,t)=>geometry(u*tau,t),side,bitter?92:68,(u,t,l)=>{
       const y=-cos(t*pi),a=u*tau,theta=a+.115*y+.033*sin(7*t),d=cos(theta*ribs);
       const color=.62*sin(6*a+8*t)+.23*sin(17*a-19*t)+.15*cos(23*a+24*t);
       const fleck=sin(38*a+74*t)*sin(26*a-121*t);
       if(cuke){
         const stripe=pow(.5+.5*d,5.42);
         const tail=smooth(.64+.162*cos(7*a),.071,t);
         return hue(.084+.178*t+.065*color+.122*d+stripe*(.45*tail+.084)+.074*fleck);
       }
       if(winter){
         const cloud=.18*cos(4*a-12*t)+.136*sin(7*a+17*t)+.082*cos(14*a-34*t);
         return hue(.317+.331*sin(pi*t)+.089*d+cloud+.067*fleck+.116*smooth(.2,.88,fleck));
       }
       if(zuc)return hue(.262+.168*cos(8*a+.133*y)+.068*sin(17*a+3*t)+.042*color+.139*fleck+.314*smooth(.743,.949,t));
       if(bitter)return hue(.42+.131*d+.12*color+.038*fleck);
       if(luffa)return hue(.298+.591*pow(.5+.5*d,3.2)+.119*color+.052*fleck+.088*t);
       const groove=exp(-74*2*(1-cos(a-.031*sin(8.4*t)-.073*y)));
       return hue(.666+.056*color-.103*d-.467*groove*smooth(.77,.291,t)+.021*fleck)
     },{gloss:winter?.136:zuc?.501:bitter?.179:.341,sheen:winter?.78:.447});
     if(bitter){
       // Curved, uneven, knobbled ridges and smaller offset nodules.
       for(let j=0;j<18;j++){
         const n=j%2?19:14;
         for(let i=0;i<n;i++){
           const t=.073+(.839/n)*(i+.52+.18*sin(i*17+j*3));
           const a=(j+.121*sin(i+j*9))*tau/18+.115*cos(pi*t)-.033*sin(7*t);
           const from=geometry(a,t),along=V.norm(V.sub(geometry(a,t+.001),from));
           const side=V.norm(V.sub(geometry(a+.001,t),from));
           const normal=V.norm(V.cross(side,along));
           const s=(j%2?.0236:.0347)*pow(sin(t*pi),.471)*(1+.224*cos(i*4+24*j));
           const size=V.len(V.sub(geometry(a,min(.97,t+.412/n)),from));
           const unit=Q.mul(Q.from([0,0,1],normal),Q.z(.175*sin(i+j)));
           g.add(Part.ball(s,min(.068,max(s,size)),s*.749,9),V.mad(from,normal,-s*.166),
             hue(.531+.067*(i%3)+.09*cos(8*i+j)+.069*sin(j)),{q:unit,gloss:.184,sheen:.64});
         }
       }
     }
     if(cuke||zuc||winter){
       const count=cuke?142:zuc?298:223,dot=Part.ball(1,1,1,6);
       for(let i=0;i<count;i++){
         const t=.109+(zuc?.692:.801)*((i+.5)/count+.0044*sin(23*i)),a=i*2.399963+.146*cos(17*i);
         const place=geometry(a,t),normal=surfaceDir(geometry,a,t);
         const sz=(zuc?.0059:cuke?.0082:.0078)*(1+.304*sin(4*i)-.193*cos(7*i));
         const q=Q.from([0,0,1],normal);
         const s=[sz,sz*(winter?1.27:zuc?1.96:1.04),sz*(cuke?.716:.256)];
         if(cuke){
           g.add(dot,V.mad(place,normal,-.245*sz),hue(.379+.14*sin(i)),{scale:[1.74*sz,1.71*sz,sz],q,gloss:.21});
           g.add(dot,V.mad(place,normal,.48*sz),i%4?'#bace78':'#d7dc8c',{scale:[.456*sz,.54*sz,.737*sz],q,gloss:.24})
         }else g.add(dot,place,zuc?(i%5?'#a9c053':'#decd6e'):'#d1dba8',{scale:s,q,gloss:.093})
       }
     }
     if(!vert){
       const stem=geometry(0,1);
       if(zuc){
         // The fluted stalk spreads down onto the shoulder as one skirt,
         // with the entire scalloped foot embedded under the rind.
         const foot=(a,t,k)=>{
           const v=.832-.033*cos(6*a)-.014*sin(3*a)+.25*t;
           const inset=V.mad(geometry(a,v),surfaceDir(geometry,a,v),.011*smooth(0,.092,t)-.006);
           return V.lerp([0,stem[1]-.086,0],inset,k)
         };
         pedicel(g,stem,{r:.068,len:.182,root:1.53,lean:.045,ridge:.136,base:'#435720',top:'#a9a746',heart:'#e3d291',curve:.006,foot});
       }else if(cuke||luffa){
         pedicel(g,stem,{r:luffa?.029:.023,len:luffa?.122:.137,root:2.07,lean:.066,ribs:luffa?10:5,curve:-.014,
            base:luffa?'#498535':'#285e26',top:luffa?'#9ab744':'#8db143',heart:'#ced487'});
       }else pedicel(g,stem,{r:winter?.041:.024,len:winter?.162:.134,root:1.94,lean:.083,ribs:7,curve:-.016,base:'#486321',top:'#909f31'});
     }
     // Low stem scars nest against the skin rather than hovering near a pole.
     const end=geometry(0,vert?1:0),cap=vert?.023:winter?.043:luffa?.029:.017;
     pod(g,end,[cap,cap*.316,cap],vert?'#81a838':winter?'#8d9356':'#887539',{power:.79,ribs:7,ridge:.148,seg:28,rows:10,gloss:.074})
   })
 }
 // Thin tunics follow the outside of each scale. A common basal plate
 // anchors the trimmed rootlets; the stalk grows out of the bulb profile.
 function dryRoots(g,r,y,depth,n,seed=0){
   const sand=palette('#88512a','#eec482');
   const p=(u,t)=>{
     const a=tau*u,s=sin(t*pi);
     return rad(r*pow(max(0,s),.535)*(1+.045*cos(15*a)+.021*sin(8*a)),a,y-depth*bias(cos(t*pi),.693))
   };
   painted(g,p,60,14,(u,t)=>sand(.59+.268*cos(15*tau*u)+.064*cos(6*tau*u+14*t)+.14*sin(t*11)),matte);
   const fibre=palette('#905c2d','#f8d391');
   ring(n,(a,i)=>{
     const base=.267+.553*((i*2.39996+.325)%1);
     const len=.87+.353*cos(i*83+seed)+.147*sin(i*33);
     const twist=.627*sin(24*i+4*seed)+.16;
     const root=t=>V.add(rad(r*(base+.357*t+.081*t*sin(i+9*t)),a+twist*t*t,
       y-depth*.495-r*(.557*len*t+.044*sin(7*t+1.4*i)*t)),[t*.019*sin(8*t+i*5),0,t*.015*sin(6.1*t+.6*i)]);
     const col=fibre(.279+.533*(.5+.5*cos(54*i+seed)));
     g.tube(path(11,root),t=>r*(.064-.042*t)*(1+.184*cos(6*i)),col,{seg:6,sm:1,gloss:.108});
     if(i%4===3)g.tube(path(6,t=>V.add(root(.493+.367*t),rad(t*r*.166,a+3,t*r*.042))),t=>r*(.022-.011*t),col,{seg:5,sm:1})
   },.03*seed);
 }
 // Catmull-Rom profile with repeated ends for closed fruit and husks.
 function bulbProfile(points,t){
   const n=points.length-1,s=clamp(t)*n,i=min(n-1,Math.floor(s)),a=s-i;
   const p=points[max(0,i-1)],q=points[i],r=points[i+1],u=points[min(n,i+2)];
   return q.map((v,k)=>v+.5*a*(r[k]-p[k]+a*(2*p[k]-5*v+4*r[k]-u[k]+a*(3*(v-r[k])+u[k]-p[k]))))
 }
 function onionBulb(g,small,j){
   const p=small?[[0,-.397],[.107,-.393],[.207,-.328],[.274,-.182],[.276,-.042],[.251,.107],[.187,.263],[.112,.377],[.058,.442],[.039,.517],[.034,.564],[.02,.572],[0,.56]]:
     [[0,-.376],[.144,-.364],[.325,-.327],[.457,-.204],[.494,-.024],[.447,.162],[.322,.289],[.171,.372],[.085,.419],[.065,.474],[.051,.544],[.035,.55],[0,.542]];
   const n=small?9:14;
   const amber=palette(...(small?['#6a1838','#f48388']:['#853b1d','#f8c66a']));
   const flax=palette(...(small?['#853552','#e2a070']:['#9a4c20','#ffd58a']));
   const phase=(a,t)=>a+.109*sin(5*t+.241*j)+.036*cos(4*a-3*t)+j;
   const lap=(a,t)=>{
     // Fold the papery margin directly into the skin, so the two cannot
     // swap order during a close-up or expose an underside.
     const q=(small?3:4)*(a-.109*sin(t*7+j)-.289*t-1.24*j-.168);
     const v=sin(q),base=pow(.5+.5*cos(q),31);
     return base*(.306+.994*smooth(.371,.839,t))*(.51+.411*Math.tanh(v*19))
   };
   const body=(a,t)=>{
     const [s,y]=bulbProfile(p,t),b=phase(a,t);
     const h=smooth(.512,.795,t),k=sin(t*pi)*smooth(.804,.623,t);
     const width=s*(1+(.013+.039*h)*sin(n*b)+.006*cos(3*n*b)
        +.027*sin(3*b+.797*j)+.022*sin(2*b+6*t)+.016*h*sin(12*b+34*t)+.044*lap(a,t));
     const top=(.007*sin(5*a)+.006*cos(9*a)+.011*cos(2*a))*smooth(.62,.856,t)*smooth(1,.924,t);
     const lean=small?.078:.067;
     return [sin(a)*width+lean*h+.013*k*sin(5*t+j),y+top+.006*cos(n*b)*k,
       cos(a)*width*.972-.025*h+.024*k*cos(7*t+j)]
   };
   const dye=(a,t,v=0)=>{
     const b=phase(a,t),q=n*b;
     const grain=.079*sin(2*q+6*t)+.056*sin(3*q+4*t)+.044*cos(5*q+7*t);
     const pigment=.112*sin(q)+.124*cos(4*b-2*t+.632*j)+.041*sin(7*b+12*t)+grain
         +.279*lap(a,t)-.21*lap(a+.047,t);
     if(t>.832)return flax(.452+pigment+v+.224*cos(12*b)+.124*cos(32*t));
     return amber(v+(small?.276:.302)+.452*sin(t*pi*1.167)+pigment-.103*smooth(.47,.71,t)+.104*smooth(.167,0,t))
   };
   painted(g,(u,t)=>body(u*tau,t),small?144:224,60,(u,t)=>dye(u*tau,t),{gloss:.277,sheen:.52});
   dryRoots(g,small?.093:.141,small?-.393:-.369,small?.021:.03,small?19:30,j)
 }
 function garlicBulb(g){
   const milk=palette('#d7b28d','#fffbed'),husk=palette('#aa755c','#ffedc9');
   const p=[[0,-.317],[.194,-.291],[.267,-.164],[.221,-.007],[.173,.186],[.071,.367],[.058,.504],[.044,.541],[.018,.514],[0,.509]];
   const stem=(a,t)=>{
     const [r,y]=bulbProfile(p,t),k=sin(pi*t);
     return V.add(rad(r*(1+.059*sin(13*a+2*t)+.021*cos(6*a+4*t)),a,y+.032*k*smooth(.6,.887,t)*sin(7*a)),
       [.035*t*t,0,.025*t*k])
   };
   painted(g,(u,t)=>stem(tau*u,t),72,50,(u,t)=>husk(.69+.221*cos(u*13*tau+2*t)+.073*sin(u*19*tau)-.417*smooth(.829,.96,t)),matte);
   // The inner face meets the stalk. Each wedge narrows to an individual
   // petal tip; a paper-thin pale line grows along its outside.
   ring(9,(a,i)=>{
     const len=.343+.035*cos(17*i);
     const depth=.211+.022*sin(4*i);
     const clove=(u,t)=>{
       const angle=u*tau,b=-cos(t*pi),s=max(0,sin(t*pi));
       const k=pow(s,.814)*(1-.31*b);
       const x=(.158+.008*sin(19*i))*bias(sin(angle),.847)*k;
       const mix=.22-.115*b+.043*s-.038*b*b;
       const y=len*b+.034*cos(angle)*s+.021+.021*cos(7*i)*s;
       const z=depth*cos(angle)*k*(1+.014*cos(angle*12+4*t))+.021*abs(x);
       return V.add(rad(mix+z,a,y),[cos(a)*x+.025*s*s,0,-sin(a)*x+.041*t*t])
     };
     painted(g,clove,44,38,(u,t,l)=>{
       const a=u*tau,b=cos(a);
       const line=.019*sin(18*a+t*6)+.027*cos(11*a-4*t)+.073*sin(29*t+i)*smooth(.71,.981,t);
       return milk(.512+.338*b+line-.22*smooth(.25,.038,t)-.27*smooth(.575,.96,t)+.051*sin(18*i))
     },{gloss:.104,sheen:.68});
     // Two subtle longitudinal creases in the husk.
     for(let sign of [-1,1])g.tube(path(22,t=>clove(sign*(.051+.029*sin(6*t+i*17)),.207+.696*t)),
        t=>.00072+.00197*sin(pi*t),sign<0?'#f6e4c9':'#f1ddc0',{sm:1,seg:5})
   },.135);
   dryRoots(g,.206,-.301,.043,42,7)
 }
 function allium(g,id){
   if(id==='garlic')return garlicBulb(g);
   if(id==='onion')return onionBulb(g,false,0);
   for(let j=0;j<3;j++){
     const at=[[.093,0,-.278],[-.221,-.008,.083],[.212,.086,.256]][j];
     g.group(at,[j*9-10,12*j,24-j*27],()=>onionBulb(g,true,j),.944);
   }
 }
 // Sheaths follow the same tapered surface as the shoot. Each brown
 // bract wraps the circumference, with a free rim and a leaf at its tip.
 function bambooShoot(g){
   const axis=t=>[.105*t*t-.03*t,-.57+1.159*t,.049*t*t];
   const R=t=>(.355+.145*sin(pi*t*1.21))*pow(max(0,1-t),.819);
   const shell=(a,t,dr=0)=>{
     const r=R(t)*(1+.014*sin(3*a+t)+.009*cos(7*a-2*t));
     return V.add(axis(t),[(r+dr)*sin(a),0,(r+dr)*cos(a)*.965])
   };
   const sheath=palette('#784126','#c18443'),rim=palette('#844720','#cb8b43');
   const stem=palette('#a56632','#94a840');
   g.group(zero,[1,0,-5],()=>{
     // A rounded cut surface with concentric inner layers and root scars.
     const s=palette('#fff0b9','#e8c384');
     g.lathe(zero,[[0,-.664],[.18,-.664],[.307,-.662],[.337,-.654],[.35,-.63],[.361,-.584],[.36,-.548],[0,-.548]],
       (p,n,l)=>s(.64-1.64*(l[1]+.627)+.234*cos(49*hypot(l[0],l[2]))),{seg:72,...satin});
     ring(19,(a,i)=>g.ball(rad(.355-.001*cos(a*3),a,-.601+.012*sin(7*a)),
        [.013+.002*cos(4*a),.009,.013],i%3?'#cc9454':'#b37334',{seg:8,rot:[0,a/DEG,0]}));
     g.add(skin((u,t)=>shell(tau*u,t),72,28),zero,(p,n,l)=>stem((l[1]-.193)*3.35),matte);
     const heights=[.077,.214,.349,.489,.625,.74,.833,.917];
     for(let j=0;j<heights.length;j++){
       const a0=.28+2.58*j;
       const at=(a,t)=>{
         const wave=cos(a-a0),rise=.036*wave+.012*sin(a+a0)+(.105-.008*j)*exp(-4.2*(1-wave));
         const bottom=j?max(.001,heights[j-1]-.068+.016*cos(a-a0)):0;
         const top=heights[j]+rise;
         const h=lerp(bottom,top,t);
         const ridge=.0022*sin(46*a+.8*j+1.07*t)+.00155*cos(23*a-2.81*t);
         return shell(a,h,.009*(1-j/10)+(.009+.006*wave)*t*t+ridge+.022*exp(-12*(1-wave))*t**5)
       };
       g.add(skin((u,t)=>at(u*tau,t),112,13),zero,(p,n,l)=>{
         const a=Math.atan2(l[0]-.034,l[2]);
         return sheath(.7-.057*j+.107*sin(31*a+6*l[1]+2*j)+.057*cos(9*a+4*j)+.07*sin(3*a)+.098*sin(1.95*j))
       },{gloss:.184,sheen:.411});
       // Turn the lower edge back into the shoot too. The first two
       // bracts otherwise reveal a narrow slit above the cut base.
       g.add(skin((u,t)=>{
         const a=u*tau,p=at(a,0),h=(p[1]+.57)/1.159;
         return V.add(V.lerp(shell(a,h,-.009),p,t),[0,-.003*sin(pi*t),0])
       },112,4),zero,sheath(.46),satin);
       // Roll the small lip back into the core, so there is real thickness
       // when the shoot is inspected from above.
       g.add(skin((u,t)=>{
         const a=u*tau,p=at(a,1),h=(p[1]+.57)/1.159;
         return V.add(V.lerp(p,shell(a,h,-.005),t),[0,.0068*sin(pi*t),0])
       },112,5),zero,rim(.768-.064*j),satin);
       g.tube(path(97,t=>at(t*tau,1)),.0027,rim(.83-.055*j),{seg:6,sm:1});
       const a=at(a0,.86);
       leaf(g,a,[38-3.9*j,a0/DEG,6*cos(j)],.109+.013*j,.026+.004*cos(j),
         j<4?'#82913d':'#a1bd52',{rib:'#c9bc67',shade:'#715426',thickness:.008,vein:.47,curl:-.007,wave:.003,round:.97,broad:-.44,n:12,m:12})
     }
     for(let j=0;j<4;j++){
       const a=j*2.4;
       leaf(g,shell(a,.87,-.022),[18,a/DEG,-8],.157+.06*j,.038,'#b4ca64',
         {rib:'#dce284',shade:'#7b7131',thickness:.009,vein:.56,curl:-.029,wave:.002,broad:-.41,round:.81})
     }
   })
 }
 // A small wrap, open at both ends. The band sits against several stems.
 function bundleTie(g,y,r){
   const band=[[r-.008,-.031],[r-.002,-.031],[r,-.028],[r,.027],[r-.003,.031],[r-.01,.031],[r-.012,.027],[r-.012,-.028],[r-.008,-.031]];
   g.lathe([0,y,0],band,'#e9ac57',{seg:58,...matte});
   for(const d of [-1,1]){
     const pts=path(61,t=>rad(r,t*tau,y+d*.023));
     g.tube(pts,.0035,'#ffe6a1',{sm:1,seg:6});
   }
   g.group([0,y,r-.005],[0,-4,0],()=>{
     g.box([0,0,0],[.047,.056,.017],.007,'#db964b');
     g.ball([0,0,.011],[.012,.012,.004],'#ffe4aa',{seg:8})
   })
 }
 function greenAllium(g,chive){
   const jade=palette('#14633c','#87c454'),core=palette('#fff4d3','#97c85e');
   g.group(zero,[8,0,chive?-24:-29],()=>{
     if(chive){
       for(let i=0;i<27;i++){
         const a=i*2.4,r=.135*sqrt(i/27),len=1.121+.138*sin(i*31.15);
         const bend=.122+.065*sin(8*i),tilt=.159*sin(i*11.89);
         const p=(u,t)=>{
            const b=tau*u+tilt*t,w=.039*(1-.568*t**8+.113*cos(i*4));
            const x=sin(b),z=cos(b),extend=t*t*(.52+t*.48);
            return [w*x+tilt*extend,-.624+t*len+.021*t*x*sin(i*34)+.017*cos(79*i),
                .0136*z+.0054*x*x+.0072*exp(-25*x*x)*z+bend*extend]
         };
         const leaf=palette(i%3?'#11723c':'#105a37',i%3?'#8abb50':'#79ba58');
         g.group(rad(r,a,0),[0,a/DEG,0],()=>{
           closedStrip(g,p,18,21,(pos,n,l)=>{
             const t=clamp((l[1]+.624)/len);
             const x=(l[0]-tilt*t*t*(.52+t*.48))/.039;
             return t<.105?core(.664+.31*t/.105):leaf(.813-.61*smooth(.114,.492,t)+.139*smooth(.648,1,t)+.22*x*x+.143*exp(-19*x*x)+.089*sin(i*12))
           },'#cae07b',satin)
         })
       }
       bundleTie(g,-.265,.174);
       return
     }
     // Hollow scapes: outer wall, slanted broken rim, darker inner wall.
     const tube=(pathAt,radius,hollow,color,lean)=>{
       const p=(u,t,v=1)=>{
         const a=u*tau,k=radius(t)*(1+.018*cos(a*9)+.023*sin(a*4+5*t))*v;
         return V.add(pathAt(t),rad(k,a,lean*k*sin(a+.492)*t**6))
       };
       const seg=24;
       painted(g,(u,t)=>p(u,t),seg,34,color,{gloss:.203,sheen:.475});
       g.add(skin((u,t)=>p(u,0,t),seg,2),zero,color(0,0),matte);
       if(hollow){
         const pulp=palette('#bddb77','#f4e884');
         painted(g,(u,t)=>p(u,1,1-.262*t),seg,2,(u,t)=>pulp(.27+.144*sin(tau*u*6)),satin);
         painted(g,(u,t)=>p(u,1-t*.165,.738),seg,9,(u,t)=>jade(.39-.631*t+.057*sin(u*tau*6)),matte);
         g.add(skin((u,t)=>p(u,.835,.738*(1-t)),seg,2),zero,'#0c462a',matte)
       }
     };
     for(let i=0;i<7;i++){
       const a=i*2.39996,turn=i?i*tau/6:0;
       g.group(rad(i?.102:0,turn,.038*cos(5.06*i)),[0,turn/DEG,0],()=>{
         const len=1.121+.161*cos(7.34*i);
         const stalk=t=>[.038*t*t*sin(12*i+t*3),-.604+t*len,.136*t**3-.012*sin(3.6*t)];
         const r=t=>.052-.029*(1-(1-t)**4)+.009*t+.003*cos(t*6+a);
         tube(stalk,r,true,(u,t)=>{
           const stripe=.079*cos(8*tau*u+3*t)+.043*sin(3*tau*u-2*t);
           return t<.387?core(.129+.851*smooth(.124,.407,t)+stripe):jade(.968-.704*smooth(.361,.68,t)+stripe+.098*cos(48*i))
         },.552*sin(a+.613));
         // A second leaf starts inside the sheath; some ends are intact.
         const place=stalk(.464),open=i%3===1;
         const off=t=>V.add(place,[.037*t*t*cos(9*i),(.5+.093*sin(9*i))*t,.149*t+.052*t*t]);
         tube(off,t=>(.019+.012*sin(3*t))*(open?1:1-t**6),open,
           (u,t)=>jade(.632-.352*t+.093*sin(6*u*tau+2*t)+.132*sin(i*8)),.532);
         ring(8,(b,k)=>{
           const l=.094+.034*cos(i*5+k*8);
           g.tube(path(9,t=>V.add(rad(.025+.013*t,b+.265*t,-.596-l*t),[.012*sin(5*t+a+b)*t,0,.021*sin(4*t-3*b)*t])),
             t=>.0061-.0043*t,k%3?'#e7be72':'#bd8443',{seg:5,sm:1})
         });
         g.ball([0,-.601,0],[.049,.009,.049],'#f4d296',{seg:12});
       })
     }
     bundleTie(g,-.239,.133)
   })
 }
 function shoots(g,id){
   if(['onion','garlic','shallot'].includes(id))return allium(g,id);
   if(id==='mungsprout'||id==='soysprout'){
     const soy=id==='soysprout',rng=seeded(29);
     for(let j=0;j<14;j++){
       const a=2.4*j,pt=rad((soy?.337:.274)*sqrt(j/14),a,0);
       g.group(pt,[8+14*rng(),a/DEG,11*rng()-5],()=>{
         const len=.942+rng()*.207,curve=rng();
         const stem=t=>[.107*(1-t)**5+.028*sin(t*7+curve)+.052*t**8,
            -.567+t*len-.085*t**10,.021*sin(11*t+j)*(.866+.134*cos(t*6))];
         const r=t=>.003+.035*sqrt(max(0,sin(t*2.79)))*(1-.64*(1-t)**7);
         g.tube(path(24,stem),r,fade('#cf9c54','#fff6cb',-.567,.328),{seg:11,sm:1,gloss:.251});
         for(let i=0;i<2;i++){
           const s=i===0?1:-1;
           g.tube(path(8,t=>V.mad(stem(.145+.027*i),[s*(.036+.014*curve)*t,-.085*t+.018*t*t,.016*sin(3*t+j)-.016*sin(j)],1)),
             t=>.0034-.0026*t,'#dba854',{seg:5,sm:1})
         }
         const top=stem(1);
         g.group(top,[9,-26+61*curve,-24],()=>{
           for(let s of [-1,1]){
             const tint=soy?['#eca331','#ffea82']:['#8cbd47','#f1f4a0'];
             const podHalf=pod(g,[s*.039,.019,0],[.039,.065,.075],fade(...tint,-.047,.103),
              {power:.876,taper:.211,tilt:s*(.013+.006*curve),bend:.011,seg:23,rows:16,gloss:.332});
             const stain=t=>podHalf(s*(1.278+.15*sin(pi*t)),.237+t*.573);
             g.tube(path(8,stain),t=>.0011+.0024*sin(pi*t),soy?'#f5bc45':'#a5c853',{seg:5,sm:1})
           }
           if(j%3===1){
             leaf(g,[0,.003,.009],[17,42,-8],.125,.018,soy?'#e3c845':'#8fbb37',
               {paired:true,vein:0,wave:0,thickness:.004,curl:.018,n:8,m:12})
           }
         },soy?1:.773)
       })
     }return
   }
   if(id==='asparagus'){
     g.group(zero,[6,0,-24],()=>{
       for(let i=0;i<7;i++){
         const base=i?rad(.165,i*pi/3,.033*sin(i*12)):zero;
         g.group(base,[0,0,0],()=>{
           g.cyl([0,-.646,0],.078,.061,1.044,.009,fade('#d7e697','#66a039',0,.99),{seg:16});
           g.cyl([0,-.654,0],.062,.063,.018,.004,'#e2ebac',{seg:14});
           pod(g,[0,.496,0],[.073,.181,.071],fade('#759f36','#7a7936'),{taper:-.272,seg:14,rows:14});
           for(let j=0;j<12;j++){
             const a=j*2.398;
             const v=rad(j>9?.037:.058,a,.342+.025*j);
             g.ball(v,[.035,.074,.021],j%3?'#648d36':'#8b9141',{rot:[-8,a/DEG,9],seg:9})
           }
           for(let j=0;j<4;j++){
             const a=j*2.374+i;
             g.ball(rad(.062,a,-.441+.201*j),[.018,.046,.013],'#7f9f4b',{rot:[0,a/DEG,-14],seg:9})
           }
         })
       }
       g.cyl([0,-.288,0],.253,.25,.116,.014,'#edb664')
     });return
   }
   if(id==='bamboo')return bambooShoot(g);
   if(id==='artichoke'||id==='waterbamboo'){
     const thistle=id==='artichoke',pale=id==='waterbamboo';
     if(thistle)g.cap([0,-.28,0],[-.082,-.681,0],.132,.102,'#76a144');
     pod(g,[0,thistle?.141:-.065,0],thistle?[.35,.39,.33]:pale?[.178,.573,.179]:[.414,.54,.406],fade('#fff2cc',thistle?'#6da33f':pale?'#dbecb1':'#db912e'),{taper:thistle?.077:pale?-.239:-.483,power:thistle?.9:.62});
     const n=thistle?26:pale?6:14;
     for(let j=0;j<n;j++){
       const a=j*2.399,v=j/n;
       const y=thistle?-.28+.546*v:-.49+.815*v;
       const r=thistle?.206+.119*sin(v*3.298):pale?.166-.091*v:.433-.331*v;
       const c=thistle?palette('#619436','#a9c141')(v):pale?palette('#cde68f','#64a043')(v):palette('#c77725','#684231')(v);
       leaf(g,rad(r,a,y),[thistle?24-v*32:pale?8+v*8:4-23*v,a/DEG,0],thistle?.593-.264*v:pale?.774-.174*v:.683-.294*v,thistle?.165:pale?.146:.374,c,
        {broad:-.38,curl:thistle?-.078:pale?-.057:-.091,round:.66,vein:.34,thickness:thistle?.045:.036,wave:.015,shade:pale?'#ddeda2':thistle?'#3e612c':'#a86222',rib:c})
     }
     if(!thistle)g.cyl([0,-.633,0],pale?.131:.322,pale?.158:.353,.119,.023,'#f4dfa2');
     return
   }
   if(id==='daylily'){
     for(let i=0;i<14;i++){
       const a=i*2.4,p=rad(.254*sqrt(i/14),a,-.426);
       g.group(p,[13+8*cos(i),a/DEG,-8],()=>{
         g.cap(zero,[.023,.297,0],.021,.033,'#92662f');
         pod(g,[0,.546+.082*sin(i*3),0],[.075,.334,.068],fade('#d79b23','#ff7b1f',-.286,.562),{ribs:6,ridge:.175,arc:.046,taper:-.237,twist:.24,seg:23,rows:20});
       })
     }return
   }
   if(id==='scallion'||id==='chive')return greenAllium(g,id==='chive');
   throw Error('Missing shoot '+id)
 }
 function seaweed(g,id){
   if(id==='seagrape'){
     for(let j=0;j<7;j++){
       const a=2.398*j;
       g.group([0,-.47,0],[18+13*sin(9*j),a/DEG,-9],()=>{
         const f=t=>[.038*sin(t*7+j),(.812+j*.024)*t,.112*t*t];
         g.tube(path(10,f),.017,'#63a73f');
         for(let i=0;i<52;i++){
           const t=.115+i*.017,angle=i*2.4;
           const r=V.add(f(t),rad(.077+.022*sin(29*i),angle,.034));
           g.cap(f(t),r,.005,.006,'#78b138',{seg:5});
           g.add(tiny,r,i%4?'#80b92f':'#427e23',{scale:.043+.011*sin(i*3+j),gloss:.77})
         }
       })
     }return
   }
   if(id==='nori'){
     for(let j=0;j<5;j++)g.group([.024*j,0,.034*j],[0,0,j*6-14],()=>{
       // One wrinkled sheet with sealed edges. Its front and back share
       // the same height field so the paper-thin faces never cross.
       const c=palette('#193432',j%2?'#3f6039':'#355140');
       const point=(x,v,side)=>{
         const u=x-.5,y=v-.5;
         return [u*.866+.003*cos(21*v+j),.984*y+.0018*sin(47*u),.0059*sin(38*x+4*v+j)+.0041*cos(52*v+14*x)+side*.005]
       };
       for(let s of [-1,1]){
         g.add(skin((u,v)=>point(s>0?u:1-u,v,s),42,50),zero,(p,n,[x,y,z])=>c(.41+.083*cos(84*x+113*y)+.12*sin(164*y-19*x)+.102*cos(19*y+x*21)+.19*n[2]),matte);
         g.add(skin((u,v)=>point(s>0?1:0,u,s*(2*v-1)),50,2),zero,c(.934),matte);
         g.add(skin((u,v)=>point(u,s>0?1:0,s*(1-2*v)),42,2),zero,c(.845),matte)
       }
     });return
   }
   if(id==='kelp'){
     g.group(zero,[15,-9,31],()=>{
       const c=palette('#19422a','#7f9339');
       // Two rounded folds and their ends, enclosed by the central band.
       for(let s of [-1,1]){
         const fold=(u,v)=>{
           const a=(v-.5)*4.72;
           const w=bias(sin(tau*u),.471)*.139,z=-bias(cos(tau*u),.484)*.018;
           return [s*(.305+(.268+z)*cos(a)),s*(.154+z)*sin(a)+.018*sin(w*20),w+.047*cos(2*a)+.066*s]
         };
         closedStrip(g,fold,32,58,(p,n,[x,y,z])=>c(.558+.195*cos(z*33)+.092*sin(x*21-14*y)),c(.71),gloss);
         const end=(u,v)=>{
           const a=u*tau,y=.076*sin(v*8)+.15*v;
           return [s*(.078+.473*v),s*(y+.021*bias(cos(a),.476)),.152*bias(sin(a),.701)+.068*s]
         };
         closedStrip(g,end,24,29,(P,N,L)=>c(.396+.176*cos(33*L[2])),c(.744),gloss)
       }
       const knot=(u,v)=>{
         const a=v*tau,h=.207+.024*bias(cos(u*tau),.42);
         return [-.124*bias(sin(u*tau),.436)+.031*sin(a),h*cos(a),1.31*h*sin(a)]
       };
       g.add(skin(knot,36,64),zero,(p,n,[x,y,z])=>c(.292+.096*sin(x*78)+.195*cos(44*x+9*y)+.166*cos(y*6)),gloss);
       for(let k=0;k<3;k++){
         g.tube(path(54,t=>knot(.053*(k-1),t)),.0031,c(.487+.129*k),{seg:6,sm:1})
       }
     });return
   }
   if(id==='kombu'||id==='wakame'){
     const dry=id==='kombu';
     for(let j=0;j<(dry?4:9);j++){
       const a=j*2.399;
       g.group(dry?[.122*j-.23,.054*cos(71*j),.085*j]:rad(.142,a,-.531),[13,dry?j*6:a/DEG,dry?21-j*6:17],()=>{
         if(dry){
           const colour=palette('#152d2b','#586434');
           const point=(u,t)=>{
             const a=u*tau,x=sin(a),z=cos(a);
             const width=.176*(1+.043*cos(t*36+.363*j)-.109*cos(t*tau));
             return [width*bias(x,.84),-.609+t*1.212,.016*z+.039*sin(9*t+.331*j)+.0125*cos(x*13)*sin(t*12)]
           };
           closedStrip(g,point,44,42,(p,n,[x,y,z])=>colour(.459+.125*cos(135*x+4*y)+.106*cos(73*x-5*y)+.078*sin(427*x+181*y)),colour(.734),satin);
           // A small cluster of pale speckles, flattened against the blade.
           for(let k=0;k<51;k++){
             const s=.182*cos(26*k+2*j),t=.028+.934*((k*.61803+j*.221)%1);
             // Locate the triangle rather than the analytic surface between
             // samples, particularly near the curled edge of a strip.
             const i=Math.floor(s*44),row=Math.floor(t*42),a=s*44-i,b=t*42-row;
             const v=point(i/44,row/42);
             const d=V.sub(point((i+1)/44,(row+1)/42),v);
             const e=V.sub(point((i+(a>b?1:0))/44,(row+(a>b?0:1))/42),v);
             const p=V.add(V.mad(v,d,min(a,b)),V.mul(e,abs(a-b)));
             const n=V.norm(a>b?V.cross(e,d):V.cross(d,e));
             g.ball(p,[.0034,.0066,.00185],k%5===1?'#abaa83':'#707651',{q:Q.from([0,0,1],n),seg:7,...matte})
           }
         }else leaf(g,zero,[11,0,0],1+.253*cos(j*9),.17,'#598539',{paired:true,wave:.047,wrinkle:.51,curl:.164,vein:.92,rib:'#a2b952',gl:.53,n:32,m:45});
       })
     }return
   }
   throw Error('Missing algae '+id)
 }
 function raspberry(g){
   // The drupelets follow the lips of a hollow cup. The rim stays open
   // for the overhead study and the bottom curves into a closed point.
   g.group(zero,[29,14,-12],()=>{
     const stack=[
       [-.437,.087,4,.093],[-.336,.203,8,.102],[-.21,.291,12,.108],
       [-.067,.349,14,.112],[.089,.381,15,.115],[.238,.376,15,.111],[.38,.338,14,.108]
     ];
     g.lathe(zero,[[0,-.471],[.102,-.419],[.205,-.31],[.306,-.157],[.35,.097],[.342,.238],
       [.318,.385],[.274,.409],[.239,.355],[.215,.161],[.163,-.054],[.104,-.184],[0,-.211]],
       fade('#8f162f','#cf2945',-.322,.63),{seg:45,gloss:.246});
     const shade=palette('#b5123d','#ff545c');
     stack.forEach(([y,r,n,R],j)=>ring(n,(a,i)=>{
       const k=i*31+j*19;
       const mid=rad(r+.004*cos(k),a,y+.011*sin(k*1.31));
       const roll=(j-3)*16.4,tilt=roll*DEG;
       const tangent=rad(1,a+pi/2,0),w=rad(cos(tilt),a,sin(tilt));
       const p=V.mad(mid,w,R*.88);
       const col=shade(.265+.051*j+.115*cos(k*4.11)+.098*cos(a-.33));
       g.ball(mid,[R*1.03,R*(.97+.045*cos(k)),R],col,
         {rot:[-roll,a/DEG,12*cos(k)],seg:18,gloss:.489,sheen:.44});
       if(k%5!==0){
         const end=V.mad(V.mad(p,w,.034),tangent,.013*cos(k));
         g.tube([p,V.mad(p,w,.021),end],f=>.0028-.0023*f,k%2?'#ffc483':'#ed9662',{seg:5,sm:2})
       }
     },j*.289))
   })
 }
 function berry(g,id){
   if(id==='raspberry')return raspberry(g);
   const b=id==='blackberry',m=id==='mulberry',blue=id==='blueberry';
   if(b||m){
     const c=b?['#2b1736','#563962']:['#341630','#923354'];
     const mix=palette(...c);
     g.group(zero,[9,14,m?-26:-12],()=>{
       const N=m?10:6,sz=m?.315:.368;
       pod(g,zero,[sz,m?.545:.45,sz],c[0],{power:.648});
       for(let j=0;j<N;j++){
         const y=j/(N-1),wide=(m?.87:.75)+(.23+.14*y)*sin(pi*y)+.144*y;
         const radius=sz*wide*max(.081,1-.748*(2*y-1)**4)+y*.008;
         const k=max(4,Math.round(radius*tau/(m?.131:.203)));
         ring(k,(a,i)=>{
           const t=rad(radius,a,(y-.5)*(m?.998:.793)+.016*sin(i*4.139));
           g.ball(t,m?[.094,.088,.093]:[.143,.146,.144],mix(.43+.15*sin(71*i+j*2)+.325*y),{seg:14,gloss:.55});
           if(!b)g.cap(V.add(t,rad(.066,a,0)),V.add(t,rad(.104,a,.044)),.004,.002,'#f6c284',{seg:5})
         },j*.322)
       }
       crown(g,m?.51:.398,.222,5,'#689d38',81,.154)
     });return
   }
   // The little blue calyx folds into a dimple. Its rim is a continuous
   // fluted ring, with a turned bottom lip and five raised tips.
   const count=blue?4:5;
   for(let j=0;j<count;j++){
     const cap=j===count-1,axis=j*tau/(count-1)+(blue?.016:-.31);
     const p=cap?[0,.27,0]:rad(blue?.347:.437,axis,-.108);
     const tilt=cap?[57,74,19]:[32+j*6,blue?[0,108,-81][j]:[0,44,157,-89][j],10*cos(j*36)];
     g.group(p,zero,()=>{
       g.group(zero,tilt,()=>{
         const height=blue?.257:.308;
         const mix=palette(...(blue?['#242055','#8aabd9']:['#941733','#ff6854']));
         const patch=palette(blue?'#201d43':'#731e38',blue?'#6982ab':'#d6695a');
         const shade=(P,N,L)=>{
           const [x,y,z]=L;
           const frost=sin(33*x+5*sin(12*z)-7*y)*sin(37*y+10*z)+.47*cos(46*z+56*x-7*j);
           const bloom=.37+.95*y+.072*cos(17*x-11*z+j)+.036*sin(19*z+7*j);
           return mix(bloom+.052*frost+(blue?.062:.022)+.078*cos(1.31*j))
         };
         const top=pod(g,zero,[.286,height,.286],shade,{dent:blue?.247:.202,wobble:.006,gloss:blue?.145:.526,
              sheen:blue?.57:.35,seg:66,rows:44,peel:true,power:.968,base:.074,ribs:blue?5:4,ridge:.009});
         const mark=top(0,1);
         g.ball(mark,[.038,.009,.038],patch(.158),{seg:16,gloss:.117});
         const rim=(u,t)=>{
            const a=u*tau,k=cos((blue?5:4)*a+j*.8);
            const pointy=max(0,k)**1.73,h=.5-.5*cos(t*tau);
            const r=blue?.059+.033*pointy:.037+.023*pointy;
            const at=top(a,1-(.016+(r-.016)*h));
            at[1]+=.00193+.013*pointy*h*h-.0079*sin(t*tau);
            return at
         };
         g.add(skin(rim,84,24),zero,(P,N,L)=>patch(.197+7.16*(L[1]-mark[1])+.046*sin(111*L[0]+31*L[2])),{gloss:.184,sheen:.538});
         ring(blue?5:4,(a,i)=>{
            const k=top(a,.963);
            g.tube([mark,[k[0]*.54,mark[1]+.0057,k[2]*.54],k],t=>.0034-.0018*t,patch(.45),{seg:5,sm:1})
         },-j*.8/(blue?5:4));
         const light=palette(blue?'#44567c':'#c64447',blue?'#a4bde2':'#ffcc8d');
         spots(g,top,blue?55:76,blue?.0023:.0029,(i,t)=>light(.18+.285*t+.188*sin(j+i*3)),.152,.72)
       });
       if(cap){
         const stem=[-.116,.141,-.206];
         g.tube([[-.066,.092,-.126],stem,[-.196,.213,-.261]],t=>.011-.005*t,'#62863a',{seg:8});
         leaf(g,stem,[8,-6,61],.471,.129,'#77b44b',{vein:.941,rib:'#bbd983',slant:.029,curl:-.042,paired:true,n:22,m:27})
       }
     })
   }

 }
 function citrus(g,id){
   const ob=id==='lemon',pom=id==='pomelo',mand=id==='mandarin',km=id==='kumquat';
   const c={orange:['#f27a16','#ffa223'],mandarin:['#da580b','#ff9624'],lemon:['#f6ba12','#ffeb42'],grapefruit:['#ff993e','#ffce66'],pomelo:['#91b734','#eadb49'],kumquat:['#e8760e','#ffb12d']}[id];
   const whole=()=>{
     const p=pod(g,zero,[.491,ob?.617:pom?.596:mand?.379:km?.574:.486,.482],fade(...c,-.417,.876,.096),{peel:true,seg:mand?86:68,rows:43,ribs:mand?10:7,ridge:mand?.018:.008,dent:mand?.098:.019,base:mand?.031:.007,taper:pom?-.302:ob?.071:0,power:mand?.82:1,gloss:.35,
       profileY:ob?y=>-.128*exp(-72*(1+y))+.061*exp(-59*(1-y)):null,
       radial:ob?y=>1-.092*exp(-27*(1-abs(y))):null});
     const t=p(0,1);
     const speck=palette(c[0],pom?'#fff990':ob?'#fffb9b':'#ffda62');
     spots(g,p,km?146:342,km?.0096:.0076,(i,v)=>speck(.32+.423*v+.166*sin(i*43.61)),.07,.872);
     if(ob){
       g.ball(V.add(t,[0,-.009,0]),[.033,.023,.033],'#7c872f',{seg:17});
       g.cap(V.add(t,[.002,-.014,0]),V.add(t,[.024,.04,.007]),.013,.007,'#779032');
       crown(g,t[1]-.014,.074,5,'#728335',102,.054);
     }else crown(g,t[1],.096,5,'#5b9231',88,.067);
     leaf(g,V.add(t,[.021,.029,.007]),[4,0,67],.344,.119,'#6ea23e',{vein:.89,curl:-.031,slant:.021})
   };
   if(km){
     // Three whole fruit rest separately, with the smaller end up.
     const oblong=[[-.327,.016,-.179],[.306,.015522,-.162],[-.014,.014792,.373]];
     for(let j=0;j<3;j++)g.group(oblong[j],[4+j*3,20+j*113,9+j],whole,.621)
   }else if(id==='grapefruit'||id==='orange'){
     g.group([-.224,.025,-.112],[0,0,16],whole,.954);
     if(window.HarvestCuts)g.group([.315,-.031271,.31756],[-22,27,24],()=>HarvestCuts.citrusWheel(g,id),.862)
   }else g.group(zero,[0,0,ob?-35:0],whole)
 }
 function split(g,id){
   const avocado=id==='avocado',papaya=id==='papaya',water=id==='watermelon',dragon=id==='pitaya';
   const guava=id==='guava',melon=id==='melon',fig=id==='fig',kiwi=id==='kiwi',coconut=id==='coconut',passion=id==='passion';
   // Semi-axes, change in width, peel, flesh near the skin and centre.
   const [r,h,biasX,peel,flesh,core]={
     kiwi:[.467,.53,.02,'#875b2c','#a7cb4a','#eaec83'],avocado:[.434,.619,-.274,'#235936','#79bb37','#fff29a'],
     papaya:[.36,.704,-.164,'#ffb641','#ffb34f','#e74f23'],passion:[.47,.508,.008,'#6c2940','#ffca31','#d97310'],
     coconut:[.508,.53,.011,'#693621','#fff9de','#e2c995'],watermelon:[.551,.528,0,'#82bf48','#ff6259','#e72834'],
     guava:[.526,.569,-.122,'#73af39','#f3ffc4','#ffefb4'],fig:[.424,.604,-.33,'#673456','#ffd9a4','#de2941'],
     pitaya:[.474,.579,-.008,'#e72b67','#ffe7da','#fffdf0'],melon:[.564,.502,-.032,'#95bf49','#dff4bc','#fffbdd']
   }[id];
   const f=(a,t,z=0)=>{
     const l=1+(guava?.017*cos(5*a+.3):melon?.009*cos(8*a):0)*t*t;
     return [r*sin(a)*t*l*(1+cos(a)*t*biasX),h*cos(a)*t*l,z]
   };
   const skinMix=palette(peel,water?'#1b6337':avocado?'#6f9536':coconut?'#bd7f4f':passion?'#ac5555':'#ffec9f');
   const c=(p,n,l)=>{
     const [x,y,z]=l,u=x/r,v=y/h,angle=Math.atan2(u,-z/r);
     if(water){
       const w=sin(angle*11+.72*sin(14*v+.41)+.39*sin(42*v+angle*18)+.11*sin(65*v+angle*21));
       return skinMix(.095+.796*smooth(-.22,.63,w)+.093*cos(59*y+41*x))
     }
     if(melon)return skinMix(.235+.41*pow(.5+.5*cos(angle*11),5)+.03*sin(57*u)*cos(24*v));
     if(coconut)return skinMix(.41+.148*cos(47*angle+v)+.18*sin(78*angle+3*v)+.1*sin(97*u+42*v));
     if(avocado||guava)return skinMix(.278+.244*cos(77*u+45*v+cos(32*v))*sin(69*v-15*u)+.064*sin(v*4+u*2));
     if(passion)return skinMix(.187+.236*sin(23*v+17*u)*sin(8*u-2*v)+.063*sin(47*y));
     return skinMix(.137+.098*cos(53*y-4*z)*sin(47*x+6*y))
   };
   const rings=water?183:avocado||guava||coconut?124:96;
   const R=water?.878:dragon?.887:passion?.753:coconut?.901:avocado?.914:melon?.93:.952;
   const shell=(u,t)=>{
     const a=u*tau,e=sin(t*pi/2),q=f(a,e,-r*cos(t*pi/2));
     const k=guava||avocado?.0042:passion?.0037:coconut?.0032:0;
     const wobble=1+k*sin(57*a+1.16*sin(t*71))*cos(91*t+sin(33*a))*sin(t*pi);
     return V.mul(q,wobble)
   };
   g.group(zero,[-29,-32,water?34:kiwi?21:10],()=>{
     g.add(skin((a,t)=>shell(a,1-t),rings,water||avocado||guava?61:43),zero,c,{gloss:kiwi||coconut?.113:.261});
     // All three surfaces share both perimeter circles, down to the
     // sample positions. There is no layered card floating over the peel.
     const ringColour=palette(water?'#fff8d0':passion?'#fff2c5':dragon?'#ff807d':coconut?'#8c5029':melon?'#c3e68a':guava?'#d2ed83':peel,peel);
     const ringPoint=(a,t)=>f(a*tau,R+(1-R)*t,.009*(1-t)+.003*sin(pi*t));
     g.add(skin(ringPoint,rings,9),zero,(p,n,l)=>ringColour(.041+.953*smooth(.00045,.0047,.0041-l[2])),satin);
     const mix=palette(core,flesh);
     const tint=palette('#fcf7d7',flesh);
     const well=papaya||melon||passion;
     const q=papaya?[.136,.411]:passion?[.328,.369]:[.187,.295];
     const offset=papaya?-.038:melon?-.008:-.006;
     const distance=p=>hypot(p[0]/q[0],(p[1]-offset)/q[1]);
     const depth=p=>well?(passion?.049:papaya?.071:.043)*(1-smooth(.21,1.041,distance(p))):0;
     const height=k=>.009+.023*(1-(k/R)**2);
     const section=(a,t)=>{
       const v=t*R,p=f(a*tau,v,height(v));
       p[2]-=depth(p);
       if(fig)p[2]+=.016*(1-t*t)*(.72+.28*cos(2*a*tau));
       if(water)p[2]+=.0019*t*(1-t)*sin(a*tau*33);
       return p
     };
     if(!coconut)g.add(skin(section,rings,well?52:39),zero,(p,n,l)=>{
       const x=l[0]/r,y=l[1]/h,k=hypot(x,y);
       const a=Math.atan2(x,y),fleck=sin(x*67+29*y)*sin(83*y-38*x);
       if(kiwi)return mix(.468+.52*k+.117*sin(56*a+.58*sin(45*k))+.044*fleck);
       if(avocado)return mix(smooth(.29,.967,k+y*.169)*.932+.013*fleck);
       if(water)return k>.816?tint(.715+.281*cos(9*a)):
          mix(.386+.401*k+.088*fleck+.083*sin(16*k)*cos(a*7+7*k));
       if(fig)return tint(.332+sin(10*a)*.076+.29*k);
       if(well){
         const u=distance(l);
         return mix(.009+.822*smooth(.679,1.9,u)+.087*sin(33*a)*cos(17*k)+.044*fleck)
       }
       return mix(.236+smooth(.37,1,k)*.713+.034*fleck)
     },{gloss:dragon?.227:water?.394:.319,sheen:.4});
     if(avocado){
       // Small, uneven cells in the leathery skin.
       for(let i=0;i<284;i++){
         const a=i*2.399964,t=Math.acos(1-(i+.5)/284)*2/pi;
         const p=shell(a/tau,t);
         const w=.0041+.0037*(.5+.5*cos(i*31));
         g.ball(p,[w,.9*w,w],i%4?'#427130':'#638a34',{seg:5,gloss:.22})
       }
       const stone=pod(g,[0,-.158,.043],[.217,.223,.168],fade('#744320','#c77a3f',-.205,.402,.161),
         {seg:57,rows:31,gloss:.397,taper:-.076,wobble:.009});
       for(let i=0;i<7;i++){
         const a=i*1.58;
         g.tube(path(11,t=>stone(a+.02*sin(t*5+i),.272+.321*t+i*.016)),.00136,'#aa6336',{seg:5,sm:1})
       }
       g.ball(stone(.24,.835),[.019,.013,.016],'#dfae69',{seg:11,gloss:.22});
     }else if(kiwi){
       ring(41,(a,j)=>{
         const k=.364+.071*sin(j*38.659),p=f(a,k,height(k)+.0027);
         const ray=t=>{const u=.173+.68*t;return f(a,u,height(u))};
         g.tube(path(11,ray),t=>.0096*(1-.861*t),'#d1e573',{seg:6,sm:1});
         g.ball(p,[.012,.035+.003*sin(j),.011],'#332925',{seg:10,rot:[0,0,-a/DEG],gloss:.445});
       });
       g.ball([0,0,.021],[.114,.158,.024],core,{seg:31,gloss:.32});
       for(let i=0;i<302;i++){
         const a=i*2.399964,t=.05+.918*sqrt(i/302);
         const p=shell(a/tau,t);
         g.cap(p,V.mad(p,V.norm(p),.008+.004*cos(i*2)),.0025,.0006,i%3?'#bc9551':'#d7ad6d',{seg:4})
       }
     }else if(water){
       ring(13,(a,i)=>{
         const l=.611+.062*sin(i*2),z=height(l);
         g.ball(f(a,l,z),[.029,.054,.008],'#ff8c73',{seg:11,rot:[0,0,-a/DEG]});
         g.ball(f(a,l,z+.004),[.02,.039,.012],'#442821',{seg:13,rot:[0,0,-a/DEG],gloss:.44});
         if(i%2){
           const k=.343+.08*sin(i*1.81);
           g.ball(f(a+.084,k,height(k)),[.009,.023,.009],'#ffe1b4',{seg:9,rot:[0,0,-a/DEG]})
         }
       });
     }else if(coconut){
       // The white layer continues round the corner into the inner bowl.
       const cup=(a,t)=>f(a*tau,t*.631,.026-.357*(1-t*t)**.963);
       g.add(skin(cup,rings,32),zero,fade('#edd3ac','#fff9e5',-.361,.284),satin);
       g.add(skin((a,t)=>f(a*tau,.631+(R-.631)*t,.026-.017*t+.009*sin(t*pi)),rings,12),zero,'#fff8dc',satin);
       ring(119,(a,i)=>{
         const start=.056+.441*(1+cos(17*i)),length=(.976-start)*(.773+.176*cos(i*4.47));
         g.tube(path(11,t=>shell((a+.067*sin(start+3*t+.24*i))/tau,start+t*length)),
           t=>.001+.00161*sin(pi*t),i%2?'#a76938':'#6a351e',{seg:5,sm:1})
       });
     }else if(guava){
       // Four irregular seed chambers set guava apart from the smooth,
       // elongated cavity of a melon.
       const ivory=palette('#ecd08a','#fff1bb');
       ring(4,(a,j)=>{
         const near=f(a,.234,.03);
         const p=[near[0],near[1]-.015,.031];
         g.ball(p,[.104,.081,.009],'#f7dfa0',{rot:[0,0,-a/DEG],seg:20,...satin});
         for(let i=0;i<19;i++){
           const b=i*2.39996,w=.893*sqrt((i+.5)/19),x=sin(b)*.099*w,y=cos(b)*.075*w;
           const v=V.add(p,[x*cos(a)+y*sin(a),-x*sin(a)+y*cos(a),.007-.003*w]);
           g.ball(v,[.0129,.0177,.0116],ivory(.148+.722*abs(cos(i*7.23+j))),
             {rot:[0,0,i*37+j*16],seg:10,...satin});
         }
       },.143);
       // Low relief dots follow the grained green skin.
       for(let i=0;i<172;i++){
         const a=i*2.399964,t=Math.acos(1-(i+.5)/172)*2/pi;
         g.ball(shell(a/tau,t),.0045+.0011*cos(i),i%3?'#a3c74e':'#88b253',{seg:5,gloss:.21})
       }
     }else if(well){
       const N=papaya?63:passion?86:58;
       const centre=(x,y)=>{
         const p=[x,y,0],k=hypot(x/(r*(1+y/h*biasX)),y/h);
         p[2]=height(k)-depth(p);
         return p
       };
       if(melon){
         for(let j=0;j<8;j++){
           const a=pi*2*j/8;
           g.tube(path(21,t=>centre(.052*cos(a+t*6.21)*sin(t*pi),offset+.273*(2*t-1))),
             t=>.007+.008*sin(t*pi),'#edd088',{sm:1,seg:7});
         }
       }
       for(let j=0;j<N;j++){
         const a=j*2.399965,t=.941*sqrt((j+.5)/N);
         const p=centre(q[0]*sin(a)*t,q[1]*cos(a)*t+offset);
         if(passion){
           p[2]+=.014;
           g.ball(p,[.046,.052,.03],j%3?'#ffac15':'#ffd63b',{seg:11,gloss:.65});
           p[2]+=.022;
           g.ball(p,[.014,.023,.014],'#4a2919',{seg:9,rot:[0,0,j*138],gloss:.51})
         }else if(papaya){
           p[2]+=.012;
           g.ball(p,.03+.005*cos(9*j),j%3?'#271c18':'#3a221a',{seg:13,gloss:.534,sheen:.43})
         }else{
           p[2]+=.0049;
           g.ball(p,[.013,.033,.013],j%4?'#edd089':'#e1b35d',
             {seg:11,rot:[0,0,23*sin(4.18*j)+(p[0]>.0?26:-26)],gloss:.33})
         }
       }
     }else if(dragon){
       // Each scale is one curved leaf, attached at the actual surface
       // point. The colour changes continuously from pink to green.
       const pink=palette('#d5195d','#ff5482'),green=palette('#ebbf41','#7eba31');
       for(let i=0;i<19;i++){
         const a=i*2.39996,t=.173+.662*sqrt(i/19);
         const p=shell(a/tau,t),N=V.norm(V.cross(
           V.sub(shell(a/tau,t+.001),p),V.sub(shell((a+.001)/tau,t),p)));
         const h=[.11*sin(i*14),1,-.033],up=V.norm(V.mad(h,N,-V.dot(h,N)));
         const side=V.norm(V.cross(up,N));
         const length=.219+.067*sin(i*3.86);
         const at=(u,v)=>{
           const s=sin(pi*v),f=V.mad(p,N,-.044+.083*v+.047*s-.006*v*v);
           const w=.092*(1.14-.86*v)*s**.755;
           const x=sin(u*tau);
           return V.mad(V.mad(V.mad(f,up,length*(v-.075)),side,x*w),N,
             (.015*cos(u*tau)+.019*x*x)*s)
         };
         g.add(skin(at,19,18),zero,(p1,n,l)=>{
           const k=V.dot(V.sub(l,p),up)/length;
           return k>.59?green((k-.59)*4.19):pink(.452+.774*k)
         },{gloss:.359})
       }
       for(let i=0;i<205;i++){
         const v=sqrt((i+.5)/205)*.838+.016*sin(i*27),a=i*2.399+.042*sin(i*37.51);
         g.ball(f(a,v,height(v)+.002),[.0087,.014,.007],'#332632',{seg:8,rot:[0,0,i*149]})
       }
     }else if(fig){
       const inside=.793;
       const plane=(a,t)=>{
         const p=section(a,t*inside/R);
         p[2]+=.011*sin(pi*t);
         return p
       };
       const jam=palette('#ac1834','#f65a55');
       g.add(skin(plane,rings,31),zero,(p,n,l)=>jam(.43+.29*cos(47*l[0]+42*l[1])),gloss);
       ring(55,(a,i)=>g.tube(path(15,t=>plane((a+.083*sin(3*t+i))/tau,.114+.867*t)),t=>.003+.004*t,'#fe9163',{seg:5,sm:1}));
       for(let i=0;i<138;i++){
         const v=sqrt((i+.5)/138)*.938,a=i*2.399+.032*sin(i*37.51),p=plane(a/tau,v);
         p[2]+=.002;
         g.ball(p,[.0079,.013,.0085],i%2?'#ffd87e':'#ffb045',{seg:8,rot:[0,0,i*149]})
       }
     }
   })
 }

 // Orchard fruit. Map pigments, the longitudinal furrow and the stalk
 // cavity directly onto a shared surface. Lenticels are fixed to the
 // triangulated skin, including the recessed shoulder of an apple.
 function speckle(g,f,n,m,count,r,low,high){
    const pigment=palette(low,high),dot=Part.ball(1,1,1,6);
    for(let j=0;j<count;j++){
      const angle=(j*.6180339887498949+.0145*cos(46*j)+.023*sin(11.4*j))%1;
      const v=.072+.842*(j+.5+.584*sin(24*j))/count;
      const i=Math.floor(n*angle),k=Math.floor(v*m);
      const x=n*angle-i,y=v*m-k;
      const A=f(i*tau/n,k/m),D=f((i+1)*tau/n,(k+1)/m);
      const B=f((i+(x>y?1:0))*tau/n,(k+(x>y?0:1))/m);
      const u=V.sub(B,A),z=V.sub(D,A);
      const p=V.mad(V.mad(A,z,min(x,y)),u,abs(x-y));
      const normal=V.norm(x>y?V.cross(u,z):V.cross(z,u));
      const s=r*(.853+.325*sin(28.21*j)-.218*cos(13*j));
      g.add(dot,p,pigment(.57+.383*cos(9*j)+.048*sin(j)),{q:Q.from([0,0,1],normal),gloss:.181,
        scale:[.782*s,s*(1.03+.181*sin(4.5*j)),s*.28]})
    }
 }
 function leafyFruitCrown(g,id,point,stem,foot){
   const berry=id==='mangosteen';
   const color=palette(berry?'#486b23':'#28532a',berry?'#a6cf45':'#a8bc44');
   ring(4,(a,i)=>{
     const extent=berry?.185:.243;
     const az=a+(berry?.079:.34);
     const f=(u,t)=>{
       const s=t===0||t===1?0:sin(pi*t),b=sin(tau*u),z=cos(tau*u);
       const l=pow(s,berry?.526:.712);
       const theta=az-.828*b*pow(max(0,s),.545)*(1.167-.574*t)+.096*sin(3*t+.87*i);
       const height=.99-(extent+.019*sin(i*8))*t;
       const lift=berry?.029:.017;
       const ridge=exp(-28*b*b)*.007;
       const h=l*(lift*(.927+z)+.019*b*b+ridge+.006*cos(9*t+6*b));
       return V.mad(point(theta,height),surfaceDir(point,theta,height),h)
     };
     painted(g,f,32,32,(u,t)=>{
       const b=sin(tau*u);
       return color(.246+.394*t+.086*cos(tau*u)+.143*b*b+.087*cos(24*t+11*b)+.161*exp(-31*b*b))
     },{gloss:.197,sheen:.582},true)
   });
   pedicel(g,stem,{r:berry?.053:.043,len:berry?.178:.155,root:2.14,lean:berry?.028:.045,ridge:.052,
     curve:.004,base:'#385320',top:berry?'#adbe52':'#7e9836',heart:berry?'#d7cc86':'#daaa57'});
   if(berry){
     const caramel=palette('#844e29','#e8b478');
     g.ball(foot,[.07,.025,.071],'#80412f',{seg:18});
     ring(6,(a,i)=>{
       const start=V.add(foot,rad(.056,a,-.019));
       g.group(start,[0,a/DEG,0],()=>{
         pod(g,zero,[.033,.019,.061],(p,n,l)=>caramel(.479+.409*cos(l[0]*128)+.109*sin(54*l[2]+i)),
            {power:.898,seg:22,rows:19,taper:.016,bend:.007,rot:[8,0,0],gloss:.141});
       })
     });
     g.ball(V.add(foot,[0,-.033,0]),[.031,.012,.03],'#b16a34',{seg:14})
   }else g.ball(foot,[.018,.009,.019],'#bc4d17',{seg:9})
 }
 // Pomegranate: an open, irregular, six-pointed cup around the dry stamens.
 function scarletCrown(g,point,stem,foot){
   const warm=palette('#761e1b','#ec7041'),husk=palette('#71310e','#f39a47');
   const cup=(u,t)=>{
     const a=u*tau,b=cos(6*a+.161),tip=pow(.5+.5*b,2.172);
     const [r,h]=bulbProfile([[0,-.074],[.112,-.069],[.126,-.015],[.112,.036],[.099,.081],
       [.132,.109],[.117,.113],[.088,.083],[.085,.043],[.03,.021],[0,.024]],t);
     const grow=smooth(.318,.524,t)*smooth(.842,.646,t);
     const width=r*(1+.067*b+.028*sin(2*a))+.026*tip*grow;
     return V.add(stem,rad(width,a,h+grow*(.079*tip+.012*cos(a*3.0))))
   };
   painted(g,cup,96,40,(u,t)=>{
      const a=u*tau,n=.153*sin(6*a+.161)+.069*cos(37*a+3*t);
      return t<.587?warm(.562+n-.08*sin(12*t)):husk(.481+.621*n-.212*t)
   },satin);
   for(let i=0;i<24;i++){
      const radius=.018+.041*sqrt(i/24),a=i*2.39996;
      const c=V.add(stem,rad(radius,a,.018)),to=V.add(stem,rad(radius*1.18,a,.081+.023*sin(i*17)));
      g.cap(c,to,.0037,.0029,'#925320',{seg:5});
      g.ball(to,[.005,.008,.005],i%2?'#dc9d43':'#cb7936',{seg:6})
   }
   g.ball(foot,[.031,.013,.03],'#994534',{seg:15});
   speckle(g,point,128,65,207,.0042,'#ac3135','#fd9564')
 }
 function orchardFruit(g,id){
   const [R,H,taper,power,dent,recess,low,high]={
     apple:[.49,.46,.098,.809,.167,.108,'#a0132d','#ff9d49'],
     asianpear:[.496,.433,.022,.832,.134,.056,'#965327','#ffe088'],
     pear:[.406,.566,-.413,.939,.034,.039,'#69912a','#f0dd63'],
     peach:[.506,.479,.069,.886,.155,.033,'#e64d5b','#fff0a9'],
     apricot:[.471,.505,-.021,.904,.099,.033,'#d34716','#ffe05c'],
     plum:[.47,.502,.032,.879,.092,.019,'#4c1d55','#da5a81'],
     mango:[.408,.564,-.016,.907,.039,.007,'#bd1923','#ffd433'],
     persimmon:[.526,.391,.068,.823,.081,.015,'#b72f12','#ffbb29'],
     mangosteen:[.488,.458,.003,.921,.048,.052,'#361733','#97476c'],
     pomegranate:[.493,.507,.038,.85,.028,.061,'#8f0e26','#ff8750']
   }[id];
   const apple=id==='apple',apricot=id==='apricot',pear=id==='pear',sand=id==='asianpear';
   const peach=id==='peach',plum=id==='plum',stone=peach||apricot||plum,mango=id==='mango';
   const kaki=id==='persimmon',purple=id==='mangosteen',ruby=id==='pomegranate';
   const ribs=kaki?4:ruby?6:5;
   const pigment=palette(low,high);
   const groove=(a,y)=>2*(1-cos(a-.104+.141*y+.019*sin(5*y)));
   const point=(a,t)=>{
     const s=t<=0||t>=1?0:sin(pi*t),y=-cos(pi*t);
     const b=a+.117*y+.034*sin(6*t),end=y**4;
     const line=cos(ribs*b);
     const rib=(apple?.012+.052*end:kaki?.031:ruby?.034:pear?.021:.009);
     let u=pow(s,power)*(1+taper*y);
     let Y=H*(bias(y,power)+.39*end*s*line*Math.sign(y)*rib);
     u*=1+rib*line+.013*cos(3*a-4*t)+.007*sin(2*a+5*t);
     if(stone){
       const chord=groove(a,y);
       u*=1-.044*exp(-12*chord)-.061*exp(-136*chord)+.023*exp(-3.8*chord);
       u*=1+.018*cos(2*a-1.46+.43*y);
       Y+=.087*y*cos(2*a-2.93)*s*end+.009*sin(2*a+.59)*s;
     }
     if(pear){
        u*=1-.157*exp(-16*(y-.542)**2)+.046*exp(-12*(y+.161)**2)
     }
     if(mango){
        u*=1-.181*exp(-8*(1+y))+.059*cos(2*b+.27);
        Y+=(.06*sin(b-.06)*s*end+.044*sin(b)*s)*smooth(-.989,-.411,y);
     }
     if(ruby)u*=1+.039*end;
     Y-=dent*exp(-(stone?11:16)*(1-y));
     Y+=recess*exp(-18*(1+y));
     const arc=(mango?.153:pear?.063:.02)*(1-y*y);
     const beak=mango?-.141*exp(-6.8*(1+y)):0;
     return [R*sin(a)*u+arc+beak+(mango?.103:pear?.063:.015)*y,Y,(mango?.883:.989)*R*cos(a)*u+.015*s*sin(6*t)]
   };
   const stain=(u,t)=>{
     const a=u*tau,y=-cos(pi*t);
     const texture=.036*cos(13*a+17*t)*sin(23*a-11*t)+.017*cos(37*a-61*t)+.024*sin(32*a+71*t);
     const cloud=.112*sin(3*a-4*t)+.083*cos(4*a+2*t)+.077*sin(9*a+4*t);
     const streak=.077*sin(27*a+sin(6*t))+.032*cos(49*a+5*t);
     if(stone){
       const grooveShadow=.14*exp(-95*groove(a,y));
       const cheek=.167*sin(a+.313)+.224*cos(2*a+1.05-3*t)+.137*y;
       const shade=peach?.671+cheek+cloud:apricot?.637+.851*cheek+.64*cloud:.408+.143*cos(a-5*t)+.115*t+cloud*.83;
       return pigment(shade-grooveShadow+texture-.121*smooth(.827,1,t))
     }
     if(apple){
       const streaks=streak+.105*cos(16*a+1.73*sin(8*t))+.079*sin(8*a+5*t);
       return pigment(.304+.136*y+texture+.667*cloud+.127*cos(a+1)+streaks*(.758+.112*cos(17*t))+.296*smooth(.722,.91,t)-.325*smooth(.889,1,t))
     }
     if(pear||sand)return pigment(.643+(sand?.31:.554)*cloud+texture+streak*.343-.312*smooth(.78,.946,t)-.247*smooth(.212,.064,t)+.077*cos(a-2.4))
     if(mango){
       const flush=.743-y*.526+.19*cos(a+2*t)+.052*cos(3*a+6*t)+.443*cloud+texture;
       return pigment(flush)
     }
     if(kaki)return pigment(.343+.399*t+.061*cos(4*a)+.42*cloud+texture*.739-.153*smooth(.826,.999,t))
     if(purple)return pigment(.299+.254*t+.663*cloud+texture+.04*cos(7*a+3*t))
     return pigment(.386+.147*t+.018*cos(11*a-12*t)+.054*cos(6*a)+cloud+texture)
   };
   const n=stone?168:128,m=65;
   painted(g,(u,t)=>point(tau*u,t),n,m,stain,{gloss:peach?.148:apricot?.221:plum?.361:apple?.516:purple?.23:.343,
       sheen:peach?.744:stone?.516:apple?.253:.441});
   if(sand||pear||apple||mango){
     const tones=sand?['#875129','#d48c48']:pear?['#8c7621','#bf861d']:apple?['#f3693e','#ffda9c']:['#ba6023','#ffde82'];
     speckle(g,point,n,m,sand?741:mango?402:pear?427:347,sand?.0065:.0049,...tones)
   }
   const stem=point(0,1);
   const foot=point(0,0);
   if(kaki||purple)return leafyFruitCrown(g,id,point,stem,foot);
   if(ruby)return scarletCrown(g,point,stem,foot);
   const stemHeight=mango?.112:apple?.287:pear?.223:sand?.247:apricot?.161:plum?.187:.236;
   const stalk=pedicel(g,stem,{len:stemHeight,r:pear?.023:apple?.026:mango?.034:.021,ribs:5,
      lean:pear?-.093:plum?-.044:mango?.023:.066,leanZ:-.024,curve:pear?-.01:apple?-.027:0,
      root:1.814,ridge:.044,top:'#a07b44',base:'#442618',heart:'#f2c378'});
   if(apple||plum||peach||pear){
      const base=stalk(apple?.849:peach?.872:.782),dir=apple?-1:pear?1:plum?1:-1;
      const root=V.add(base,[dir*.06,.032,.018]);
      g.cap(base,root,.011,.007,'#73953c',{seg:8});
      leaf(g,root,[apple?-31:peach?-16:9,pear?-21:17,-dir*(apple?65:plum?43:68)],apple?.382:pear?.272:peach?.436:.247,
        peach?.071:plum?.081:.117,apple?'#80b438':pear?'#6b922a':peach?'#7daf32':'#5d942d',
        {paired:true,curl:apple?.033:peach?-.017:-.069,n:28,m:26,round:peach?.793:.822,broad:pear?.133:-.247,
           wave:.01,wrinkle:.029,twist:apple?.247:.411,thickness:.009,vein:.812,shade:'#244d27',rib:'#b8cc57'})
   }
   if(apple||pear||sand){
     g.ball(foot,[.049,.018,.048],'#69441f',{seg:16});
     ring(5,(a,j)=>{
       const at=V.add(foot,rad(.03,a,-.011));
       leaf(g,at,[123+6*cos(j*15),a/DEG,-8],.059,.019,'#875327',{paired:true,n:12,m:12,vein:0,
          twist:.21,shade:'#5d2e14',thickness:.007,wave:.002,curl:.029})
     })
   }else if(!mango)g.ball(foot,[.014,.009,.013],peach?'#c87545':apricot?'#b15713':'#612348',{seg:9})
 }
 // Continuous peels on a sphere. Every triangular panel shares its
 // vertices with the next, including the two poles and the longitude seam.
 // Using the actual sculpted normals keeps the creases visible when lit
 // from the side, even at the size of an inventory icon.
 function stippledPeel(g,n,m,vertex,finish){
   const p=[],dye=[],ix=[],N=[];
   const P=(i,j)=>j===0?0:j===m?(m-1)*n+1:1+n*(j-1)+(i%n);
   for(let j=0;j<=m;j++){
     const pole=j===0||j===m;
     const h=-cos(pi*j/m),w=pole?0:sin(pi*j/m);
     for(let i=0;i<(pole?1:n);i++){
       const a=tau*i/n,x=sin(a)*w,z=cos(a)*w;
       const [v,c]=vertex(x,h,z,a,j/m);
       p.push(...v);dye.push(c);
       if(j>0&&j<m){
         ix.push(P(i,j),P(i+1,j),P(i+1,j+1));
         ix.push(P(i+1,j),P(i,j),P(i,j-1))
       }
     }
   }
   const normals=new Float32Array(p.length);
   for(let i=0;i<ix.length;i+=3){
     const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
     const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
     const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
     const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
     for(let j=i;j<i+3;j++){
       const h=ix[j]*3;
       normals[h]+=nx;normals[h+1]+=ny;normals[h+2]+=nz
     }
   }
   for(let j=0;j<p.length;j+=3){
     const k=1/(hypot(normals[j],normals[j+1],normals[j+2])||1);
     N.push(normals[j]*k,normals[j+1]*k,normals[j+2]*k)
   }
   let next=0;
   g.add({p,n:N,i:ix},zero,()=>dye[next++],finish)
 }
 // A nearest-cell field defines the raised polygonal bumps. Adjacent
 // bumps meet at a dark groove, rather than separate beads above the skin.
 function clusteredFruit(g,id){
   const ly=id==='lychee',hair=id==='rambutan',total=hair?2:3;
   const cells=[];
   if(ly)for(let i=0;i<321;i++){
     const h=1-(i+.5)*2/321,a=i*2.399963+.024*sin(64*i);
     cells.push(...rad(sqrt(max(0,1-h*h)),a,h))
   }
   const fork=[.019,.66,-.093],wood='#93643c';
   for(let j=0;j<total;j++){
     const a=j*tau/total-(hair?1.131:.767),size=[1.027,.981,.962][j];
     const p=rad(hair?.487:ly?.389:.365,a,j===1?.052:.117);
     const top=V.add(p,[0,(hair?.337:ly?.309:.301)*size,0]);
     g.group(p,[0,63*j-12,0],()=>{
       const blush=palette('#922134','#ff9a6f'),husk=palette('#946133','#f7c987'),scar=palette('#d6b778','#93a543');
       if(ly){
         stippledPeel(g,171,101,(x,y,z,a,t)=>{
            let near=-10,next=-10,pick=0;
            for(let i=0;i<cells.length;i+=3){
               const c=x*cells[i]+y*cells[i+1]+z*cells[i+2];
               if(c>near){next=near;near=c;pick=i}
               else if(c>next)next=c
            }
            const ridge=smooth(.00021,.0082,near-next);
            const peak=exp(-889*(1-near)),corn=cos(pick*13.52+j);
            const d=(.0097*ridge+.0106*peak)*(.94+.23*corn);
            const u=(.289+d)*(1+.092*y+.016*cos(3*a+y)*sin(pi*t));
            const hue=.116+.306*ridge+.463*peak+.087*corn+.108*y+.059*sin(8*x+6*y+2*j)+.048*cos(21*a)*sin(pi*t);
            return [[x*u,y*(.307+d),z*u*.99],blush(hue)]
         },{gloss:.197,sheen:.318})
       }else if(hair){
         const f=pod(g,zero,[.314,.357,.306],fade('#af1830','#ff7650',-.286,.629,.14),
            {seg:68,rows:43,peel:true,wobble:.017,ridge:.014,ribs:10,gloss:.24});
         const tip=palette('#b60c37','#fe7b29'),young=palette('#f89434','#96a826');
         for(let k=0;k<183;k++){
           const a=k*2.399963,t=Math.acos(1-2*(k+.5)/183)/pi;
           const root=f.onSkin(a,t);
           const axis=V.norm([root[0],root[1]*.83,root[2]]);
           const side=V.norm(V.cross(axis,[0,1,0])),rise=V.cross(side,axis);
           const l=.112+.017*sin(77*k+j);
           const curve=t=>V.mad(V.mad(V.mad(root,axis,l*(t-.14*t*t)),side,t*t*(.038+.025*sin(k))),rise,
              .033*t*t*cos(29*k+j)+.012*sin(3*t));
           const tone=(P,N,L)=>{
             const t=V.dist(L,root)/l;
             return t<.64?tip(.108+.99*t):young(.03+2.53*(t-.64))
           };
           g.tube(path(7,curve),t=>.003+.0125*(1-t)**1.23,tone,{seg:7,sm:1,gloss:.238})
         }
       }else{
         const f=pod(g,zero,[.297,.312,.296],(P,N,[x,y,z])=>husk(.54+.72*y+.082*sin(34*x+sin(38*y)*2)+.061*sin(98*y+82*z)),
           {peel:true,seg:67,rows:46,wobble:.008,base:.029,dent:.036,ribs:5,ridge:.006,gloss:.196});
         spots(g,f,276,.0058,(i,t)=>husk(.31+.257*cos(i*1.3)+.288*t),.088,.843);
         g.ball(f(0,0),[.014,.0038,.015],'#ad7440',{seg:12})
       }
       const h=hair?.337:ly?.309:.301;
       g.ball([0,h,0],[.046,.027,.045],scar(.134),{seg:16});
       ring(4,(a,i)=>g.ball(rad(.026,a,h+.008),[.02,.011,.033],scar(.1+.097*cos(j*14+i)),{seg:10,rot:[17,a/DEG,0]}));
     },size);
     const bend=V.add(top,rad(.012,a,.065));
     g.tube([top,bend,V.add(V.lerp(fork,bend,.48),[.017,.023,-.014]),fork],
       t=>.0095+.0056*(1-t)**2+.003*t**5,wood,{seg:9,sm:4})
   }
   g.cap(fork,[.066,.71,-.101],.024,.017,'#8a5b32');
   leaf(g,fork,[21,0,105],.471,.103,'#4a8e3b',{vein:.86,paired:true,rib:'#9ac34c',curl:.079,slant:-.025,wave:.013,n:20,m:31})
 }
 function vine(g){
   const list=[];
   // Start with offset tiers and relax centre distances in normalised
   // ellipsoid space. A slight separation leaves room for the bloom.
   for(let j=0;j<5;j++){
     const n=[1,3,5,6,7][j];
     ring(n,(a,i)=>{
       const r=.151+.0135*cos(9*i+2*j)+.005*sin(3*i+j);
       const p=rad([0,.186,.267,.328,.379][j]+.018*sin(j*11+i),a,-.543+j*.246+.015*sin(13*i-j));
       list.push({p,r,i,j,a})
     },[0,.164,.638,.076,.483][j])
   }
   ring(3,(a,i)=>list.push({p:rad(.179,a,.505),r:.143+.006*sin(i*17),i,j:5,a}),.257);
   for(let k=0;k<32;k++)for(let i=1;i<list.length;i++)for(let j=0;j<i;j++){
     const a=list[i],b=list[j],v=V.sub(a.p,b.p);
     v[1]/=1.061;
     const d=V.len(v),space=a.r+b.r+.0031;
     if(d<space){
       v[1]*=1.061;
       const q=(space-d)*.55/d;
       a.p=V.mad(a.p,v,q);b.p=V.mad(b.p,v,-q)
     }
   }
   const trunk=y=>[.022*sin(5*y),y,-.022*cos(8*y)];
   const under=list[0],tipBase=V.add(under.p,[0,under.r*.86,0]);
   const handle=[tipBase,...path(17,t=>trunk(lerp(tipBase[1]+.04,.688,t)))];
   handle.push([.033,.742,-.022],[.143,.798,-.04],[.293,.791,-.036]);
   const wood=palette('#557632','#ab8d43');
   g.tube(handle,t=>.016+.012*t,fade('#6d832e','#9b7736',-.533,1.3,.079),{seg:11,sm:2});
   for(const {p,r,i,j,a}of list){
      const mat=palette(j%2?'#341940':'#362047',(i+2*j)%3?'#9d6ba3':'#8467ac');
      const hue=(P,N,[x,y,z])=>mat(.339+.493*y/r+.131*sin(i*21+j)+.061*sin(37*z+4*y+sin(61*x))+.059*cos(81*z-57*x+3*j));
      g.group(p,zero,()=>{
        g.ball(zero,[r,r*1.061,r],hue,{seg:29,gloss:.349,sheen:.54});
        if(j){
          const d=V.norm([p[0],-.101,p[2]]);
          g.ball(V.mul(d,r*.994),[.009,.009,.004],mat(.17),{seg:7,q:Q.from([0,0,1],d)})
        }
      });
      if(!j)continue;
      const q=trunk(p[1]+.127),v=V.sub(q,p),tip=V.mad(p,V.norm(v),r*.956);
      g.tube([tip,V.mad(V.lerp(tip,q,.58),[0,1,0],.009),q],
        t=>.009+.006*(1-t)**6,wood(i*.13+.11),{seg:7,sm:3})
   }
   leaf(g,[.027,.732,-.015],[27,0,82],.536,.225,'#579039',
      {paired:true,vein:1.08,rib:'#b4cf75',wrinkle:.131,broad:.083,wave:.028,curl:.03,n:30,m:44});
   const tip=t=>[.135+.064*t+.052*sin(t*9.8),.738+.052*cos(t*9.8),-.042-.17*t];
   g.tube(path(32,tip),t=>.0065-.003*t,'#819637',{sm:1,seg:8})
 }

 function bananaBunch(g){
   const rotate=[0,16,52];
   for(let j=0;j<3;j++)g.group(zero,rotate,()=>{
     const s=j-1,height=1.102-.04*s,bend=.418+.022*s;
     const pt=t=>[.252-bend*sin(pi*t),height*(t-.5)+.053*s,.271*s+.041*sin(5*t)-.038*s*t**7];
     const axis=t=>V.norm([-pi*bend*cos(pi*t),height,0]);
     const surf=(u,t)=>{
       const a=u*tau+.127*sin(t*pi*1.1+j),d=axis(t);
       const z=max(0,sin(pi*t)),r=(.121-.008*s)*z**.244;
       const wide=r*(1+.045*cos(5*a)+.012*cos(10*a)+.015*sin(22*t+j));
       return V.add(pt(t),[d[1]*wide*sin(a),-d[0]*wide*sin(a),wide*cos(a)])
     };
     const peel=palette('#ed921a',j===1?'#ffea6b':'#ffdf48'),end=palette('#ffd944','#9fa938');
     let k=0;
     g.add(skin(surf,55,54),zero,(P,N,L)=>{
       const u=k%56/55,t=Math.floor(k++/56)/54;
       const a=u*tau+.127*sin(t*pi*1.1+j);
       if(t>.878)return end(smooth(.878,1,t)*.91);
       return peel(.66+.179*cos(5*a)+.067*cos(10*a)+.038*cos(53*t+j*2)+.10*sin(pi*t)+.078*cos(54*L[0]+8*L[2]))
     },{gloss:.197,sheen:.54});
     for(let i=0;i<38;i++){
       const t=.094+.811*(((j+i)*.6180339+.12)%1);
       const u=((.247+i*.41421+j*.085)%1),h=.0034+.0021*cos(i*41.6);
       g.ball(surf(u,t),[h,h*1.4,h],i%3?'#bc7937':'#93602c',{seg:6,gloss:.21})
     }
     const green=palette('#9eab39','#d8cc45');
     const foot=V.mad(pt(0),axis(0),-.008);
     g.cap(pt(.018),foot,.052,.021,'#855025',{seg:13});
     ring(5,(a,i)=>{
       const p=V.add(foot,rad(.014,a,0));
       g.cap(p,V.mad(p,axis(0),-.015-.006*cos(i*17)),.009,.005,'#663d28',{seg:6})
     });
     // Each ripened finger has its own short neck and meets the common
     // crown. Colliding the yellow flesh is never needed to join the hand.
     const p=pt(.947);
     g.tube([p,pt(1),[.317,.616+s*.043,.181*s-.032],[.374,.68+.023*s,.096*s-.036]],
       t=>.063-.018*t,(P,N,L)=>green(.462+.22*sin(107*L[2])),{seg:16,sm:4})
   });
   g.group(zero,rotate,()=>{
     pod(g,[.374,.681,-.035],[.061,.063,.151],fade('#738533','#abaf39',-.059,.11),{power:.63,tilt:.026,gloss:.144});
     g.ball([.406,.724,-.035],[.048,.019,.132],'#8e663e',{seg:20,rot:[0,0,-31]})
   })
 }
 function pineapple(g){
   // Fibonacci spirals give the diagonal rows of fruitlets. A depressed
   // eye and raised golden bract are modelled inside each polygonal patch.
   const eyes=[];
   for(let j=0;j<128;j++){
     const y=1-(j+.5)/64,a=j*2.399963;
     eyes.push(...rad(sqrt(1-y*y),a,y))
   }
   const golden=palette('#974e1b','#ffd25a'),field=palette('#666425','#e6ac32');
   g.group([0,-.143,0],zero,()=>{
     stippledPeel(g,226,136,(x,y,z,a,t)=>{
       let top=-10,alt=-10,ptr=0;
       for(let k=0;k<eyes.length;k+=3){
         const u=x*eyes[k]+y*eyes[k+1]+z*eyes[k+2];
         if(u>top){alt=top;top=u;ptr=k}
         else if(u>alt)alt=u
       }
       const inside=smooth(.001,.014,top-alt),key=1-top;
       const scar=exp(-1611*key),ridge=exp(-394*key);
       const dy=y-eyes[ptr+1],q=cos(15*ptr+.32);
       const bract=exp(-127*(key+.00216))*smooth(.01,.086,-dy);
       const disp=.029*inside+.012*ridge-.018*scar+.013*bract+.0025*q;
       const r=.379*max(0,1-y*y)**.352*(1-.076*y);
       const base=rad(r,a,.497*y);
       const pos=V.mad(base,[x,y,z],disp);
       const val=.31+.464*inside+.226*ridge-.867*scar-.286*bract+.067*q+.054*sin(27*x+18*z)+.034*sin(148*y+86*x);
       const green=y>.664||y<-.881||inside<.273;
       return [pos,green?field(val):golden(val)]
     },{gloss:.238,sheen:.43})
   });
   g.ball([0,.329,0],[.162,.077,.154],'#82943c',{seg:27});
   for(let j=0;j<25;j++){
     const a=2.4*j,t=(j+.5)/25;
     const c=['#487445','#5e984a','#7da64e','#508345','#63904b'][j%5];
     const stem=rad(.041+.067*t,a,.317-.037*t);
     leaf(g,stem,[t*72-4,a/DEG,5*sin(5*j)],.462-.23*t+.058*sin(7.1*j),.061+.029*t,c,
       {round:.782,broad:-.71,slant:.033*cos(j*6.71),curl:.063+.032*sin(j*13),wave:.012,
        vein:.62,rib:'#92b65b',thickness:.019,n:18,m:23,paired:true})
   }
 }

 function fruit(g,id,kind){
   if(kind==='莓果類')return berry(g,id);
   if(kind==='柑橘類')return citrus(g,id);
   if(['kiwi','avocado','watermelon','passion','papaya','pitaya','guava','melon','coconut','fig'].includes(id))return split(g,id);
   if(id==='banana')return bananaBunch(g);
   if(id==='pineapple')return pineapple(g);
   if(['longan','lychee','rambutan'].includes(id))return clusteredFruit(g,id);
   if(id==='grape')return vine(g);
   if(id==='cherry'){
       for(let j of [-1,1]){
         const p=[j*.292,j*.066-.224,j*.143];
         g.group(p,[0,7*j,0],()=>{
           const c=palette(j>0?'#881129':'#91102a',j>0?'#f13f3e':'#ff574b');
           const pigment=(p,n,[x,y,z])=>c(.526+1.38*y+.079*cos(x*35+6*z)+.04*sin(47*z+3*x)+.032*sin(73*x+21*y));
           const skin=pod(g,zero,[.309,.307,.303],pigment,{seg:77,rows:56,peel:true,taper:.086,
              dent:.262,base:.105,ridge:.033,ribs:2,gloss:.661,
              radial:(y,a)=>1-.046*Math.exp(-69*(1-cos(a-.119*y)))});
           spots(g,skin,83,.0033,(i,t)=>c(.43+.36*t+.126*sin(73*i)),.121,.718);
           g.ball([0,-.274,0],[.023,.006,.017],'#872333',{seg:11})
         });
         const stem=V.add(p,[0,.213,0]);
         g.tube([stem,V.add(stem,[.011*j,.111,-.014*j]),[.273*j,.315,.104*j],[.06,.682,0]],
           t=>.011+.006*(1-t)**5+.003*t**4,fade('#9b6930','#81a137',0,.592),{seg:10,sm:8})
       }
       g.cap([.06,.682,0],[.071,.707,-.004],.02,.016,'#74502a');
       leaf(g,[.058,.671,0],[24,0,-117],.438,.122,'#518c24',
        {vein:.96,paired:true,wrinkle:.038,curl:.027,slant:.016,rib:'#9dbe70',n:19,m:27})
       return
   }
   if(id==='cantaloupe'){
     const f=pod(g,zero,[.463,.57,.466],fade('#8e9c45','#bdb269',-.545,1.08,.043),{power:.873,ribs:10,ridge:.015,tilt:.017,gloss:.148});
     for(let j=0;j<29;j++)for(let s of [1,-1])g.tube(path(44,t=>f(j*tau/29+s*(t*3+.071*sin(j*37+24*t)),.029+.94*t)),.006,'#fbe4a9',{seg:5,sm:1});
     g.cap([0,.535,0],[0,.69,0],.037,.028,'#85a348');
     g.tube([[-.181,.71,0],[0,.69,0],[.177,.721,0]],.029,'#657933');return
   }
   return orchardFruit(g,id);
 }
 // Loose fruit and stems are laid out on the same ground plane. The
 // authoring solver tests triangles offline. Runtime work is just a table
 // lookup for each first-level group, even inside another scene transform.
 const arrangements={
   blueberry:[[0.005552,-0.112996,0.346956],[0.297696,-0.110599,-0.178286],[-0.303248,-0.108,-0.16867],[-0.015099,0.326198,-0.001659]],
   burdock:[[-0.265295,-0.083663,0.039922],[0.000155,-0.033892,-0.011904],[0.26514,0.0,-0.0307]],
   cranberry:[[-0.133311,-0.108,0.41617],[0.41617,-0.109216,0.133311],[0.133311,-0.112215,-0.41617],[-0.41617,-0.113035,-0.133311],[0.007112,0.276614,-0.000685]],
   daylily:[[-0.033038,-0.426002,-0.006533],[0.079559,-0.426026,-0.012005],[-0.084234,-0.426134,-0.028212],[0.100291,-0.426276,0.058501],[-0.023668,-0.426196,-0.13369],[-0.077996,-0.426077,0.120928],[0.160572,-0.426001,-0.043203],[-0.159412,-0.426004,-0.08274],[0.08972,-0.426091,0.200014],[0.043937,-0.426277,-0.226324],[-0.214067,-0.42626,0.124948],[0.217119,-0.42608,0.067179],[-0.118,-0.426001,-0.20341],[-0.047627,-0.426,0.248963]],
   grapefruit:[[-0.224,0.025,-0.112],[0.315,-0.031271,0.31756]],
   kombu:[[-0.23,-0.048831,0.0],[-0.108,-0.042718,0.085],[0.014,-0.043687,0.17],[0.136,-0.051258,0.255]],
   kumquat:[[-0.327,0.016,-0.179],[0.306,0.015522,-0.162],[-0.014,0.014791,0.373]],
   lamb:[[0.197079,0.0,-0.257162],[0.001788,-0.011393,-0.003658],[-0.198867,-0.02319,0.26082]],
   lotus:[[0.209063,0.015,-0.161076],[-0.250063,-0.149302,0.215076]],
   mince:[[-0.428,-0.008687,0.0],[-0.321,-0.009798,-0.00973],[-0.214,-0.002542,0.013992],[-0.107,-0.010517,-0.010391],[0.0,-0.002257,0.000951],[0.107,-0.007996,0.009024],[0.214,-0.007558,-0.013927],[0.321,0.006009,0.011004],[0.428,0.0,-0.001897],[-0.3745,0.092004,-0.008276],[-0.2675,0.081841,0.013798],[-0.1605,0.121554,-0.011567],[-0.0535,0.083897,0.002835],[0.0535,0.087385,0.00749],[0.1605,0.100888,-0.013606],[0.2675,0.093595,0.012076],[0.3745,0.116132,-0.003759],[-0.428,0.173939,-0.00667],[-0.321,0.185062,0.01335],[-0.214,0.223523,-0.012529],[-0.107,0.220261,0.004666],[0.0,0.181042,0.005818],[0.107,0.194868,-0.013033],[0.214,0.185211,0.012924],[0.321,0.209925,-0.005552],[0.428,0.216504,-0.00494]],
   mungsprout:[[-0.03828,-0.020718,0.059369],[0.106879,-0.015827,-0.154502],[-0.138126,0.0,0.000231],[0.175552,-0.03445,0.120214],[-0.003951,-0.015544,-0.087908],[-0.092633,-0.034249,0.146062],[0.204771,-0.006824,-0.078881],[-0.273216,-0.022371,-0.04742],[0.067433,-0.018876,0.197997],[0.076704,-0.003432,-0.252882],[-0.226809,-0.029784,0.09739],[0.266417,-0.018782,0.057071],[-0.153133,-0.046003,-0.233253],[-0.043716,-0.00273,0.267579]],
   nori:[[0.0,0.0,0.0],[0.024,-0.035128,0.034],[0.048,-0.076043,0.068],[0.072,-0.065074,0.102],[0.096,-0.02632,0.136]],
   orange:[[-0.224,0.025,-0.112],[0.315,-0.031271,0.31756]],
   rosemary:[[0.06279,0.016,-0.001276],[-0.13379,-0.055856,0.047276]],
   shallot:[[0.101585,-0.027104,-0.28673],[-0.28191,-0.008,0.069898],[0.264325,-0.029908,0.277833]],
   soysprout:[[-0.05646,-0.020718,0.043015],[0.06849,-0.015827,-0.115688],[-0.155682,0.0,-0.000804],[0.219071,-0.03445,0.149045],[-0.038762,-0.015544,-0.17266],[-0.108064,-0.034249,0.169949],[0.207274,-0.006824,-0.08879],[-0.211503,-0.022371,-0.109777],[0.087459,-0.018876,0.239265],[0.103014,-0.003432,-0.249793],[-0.26873,-0.029784,0.134859],[0.299139,-0.018782,0.069432],[-0.164357,-0.046003,-0.27325],[-0.069577,-0.00273,0.3172]],
   tendon:[[-0.216996,0.0,-5e-06],[0.001998,0.0,1e-05],[0.214998,0.0,-5e-06]],
   wakame:[[-0.116253,-0.531,0.29985],[0.144683,-0.531096,-0.140335],[-0.179306,-0.531013,0.042352],[0.135726,-0.531066,0.162338],[-0.031659,-0.531055,-0.208237],[-0.115486,-0.531019,0.12242],[0.216763,-0.531096,0.021188],[-0.163017,-0.531,-0.128518],[0.133995,-0.531097,-0.023898]],
   welsh:[[-0.337,-0.392,0.141805],[-0.39,-0.386693,-0.176805]],
   wings:[[0.0,-0.044258,-0.192],[0.036,-0.028,0.21]],
 };
 function build(g,id,renderMode=0){
   const anchors=arrangements[id];
   if(!anchors)return sculpt(g,id,renderMode);
   let n=0;
   const group=g.group,own=Object.hasOwn(g,'group');
   function place(at,rot,fn,s){
     g.group=group;
     try{return group.call(g,anchors[n++]||at,rot,fn,s)}
     finally{g.group=place}
   }
   g.group=place;
   try{return sculpt(g,id,renderMode)}
   finally{if(own)g.group=group;else delete g.group}
 }
 function sculpt(g,id,renderMode=0){
   if(window.HarvestKitchen?.has(id))return HarvestKitchen.build(g,id,0);
   switch(id){
     case 'tomato':return renderMode==='stage'?tomato(g):tomatoStudy(g);
     case 'strawberry':return strawberry(g);
     case 'pumpkin':return pumpkin(g);
     case 'broccoli':case 'cauliflower':return broccoli(g,id==='cauliflower');
     case 'carrot':case 'daikon':return carrot(g,id==='daikon');
     case 'egg':return egg(g);
     case 'milk':return milk(g);
     case 'cheese':return cheese(g);
     case 'bread':return bread(g);
     case 'salmon':return salmon(g);
     case 'shiitake':return renderMode==='stage'?shiitake(g):mushroomStudy(g);
     case 'mint':return mint(g);
     default:return more(g,id);
   }
 }
 const loaded=new Map();
 function drop(mesh){
   if(!mesh)return;
   const i=G.ms.indexOf(mesh);if(i>=0)G.ms.splice(i,1);
   if(mesh.vao)gl.deleteVertexArray(mesh.vao);
   if(mesh.vb)gl.deleteBuffer(mesh.vb);
   if(mesh.ib)gl.deleteBuffer(mesh.ib);
 }
 function view(id,study=0){
   const key='harvest_'+id+(study?'_'+study:'');
   const b=BluuStudio;
   if(!b.items.has(key)){
     let portions=null;
     const m=mk(g=>{if(study===2)portions=HarvestCuts.portions(g,id);
       else if(study)HarvestCuts.build(g,id,study);else build(g,id)});
     if(portions)m.portions=portions;
     b.items.set(key,[{m,w:M.id()}]);
     loaded.set(key,m);
   }
   const m=loaded.get(key);
   loaded.delete(key);loaded.set(key,m);
   while(loaded.size>6){
     const [old,mesh]=loaded.entries().next().value;
     b.items.delete(old);b.layout.delete(old);loaded.delete(old);drop(mesh)
   }
   return key
 }
 const pose=id=>window.HarvestKitchen?.has(id)?HarvestKitchen.pose(id,0):({
   milk:[10,-.033],strawberry:[19,.076],salmon:[-11,.406],pumpkin:[-14,.074],mint:[-12,.137],bread:[17,.063],cheese:[-23,.23],egg:[12,.12],carrot:[18,.1],shiitake:[-3,.02]
 })[id]||[15,.041];
 return {view,build,pose,drop,arrangements,pod,skin,closedStrip,leaf,ring,path,rad,palette,fade,gloss,satin,matte,tiny,crown};
})();
window.Harvest=Harvest;
