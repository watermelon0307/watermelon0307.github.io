'use strict';
/* Pantry ingredients for the twenty cooking performances. The three forms
   have distinct geometry. Raw and cooked forms illustrate visual differences
   only. A scene or an animation never changes physical supplies or clocks. */
const HarvestKitchen=window.HarvestKitchen=(()=>{
 const {pod,ring,rad,path,skin,leaf,gloss,satin,matte,fade,palette}=Harvest;
 const {sin,cos,PI,sqrt,pow,abs,min,max,hypot}=Math,T=PI*2,Z=[0,0,0];
 const hints={
   porkbelly:['切面','切塊','外皮、乳白的脂肪和粉紅瘦肉一層層相間。','分成近似大小的方塊，轉到側面看每塊的皮層。'],
   ginger:['剖面','切絲','根莖的突起是芽點。切開可見淡黃內芯和細纖維。','切片後再順著纖維切絲，老薑的纖維比嫩薑明顯。'],
   soysauce:['色澤','調醬','倒進白瓷碟後，薄薄的邊緣呈現紅棕色。','示範用乾淨小匙另取醬油，避免碰過生食的器具回沾瓶口。'],
   rockcandy:['晶體','碎粒','透明晶面與乳白糖芯的反光不同，大小並不完全一致。','換成小顆粒會更快溶解，這些顆粒也可以在糖水裡化開。'],
   knuckle:['剖面','拆肉','帶皮厚肉包住一段關節骨，切面有環狀皮脂。','這裡展示熟透、去骨後的肉片，分食時留意骨屑。'],
   beanpaste:['豆粒','拌開','醬裡可見壓扁的豆粒，顆粒粗細會隨製法改變。','少量水能幫助稠醬拌開。舀出的部分單獨調味。'],
   anise:['果莢','分瓣','木質果莢像星星，裂口裡有一粒油亮的棕色種子。','拆開可看清果瓣包裹種子的位置。使用食品級八角，勿自行採集。'],
   ribs:['剖面','切段','淡色的骨頭穿過粉紅的肋肉，肉層和筋膜厚薄不一。','示意由肉攤分切的小段，備料前要檢查骨屑。'],
   ricevinegar:['色澤','調醋','米醋薄薄一層時接近透明，這組為淺色米醋。','舀取少量另放小匙，調味醋與純米醋的配方不同。'],
   sesame:['特寫','磨碎','芝麻略扁，單粒有一端比較尖。','熟芝麻磨碎後油脂滲出，細屑和完整籽粒混在一起。'],
   lamb:['肉眼','分切','切面中央的瘦肉外側有一圈脂肪，長骨末端顏色較淡。','一支一支分切的帶骨羊排，厚度會影響實際加熱時間。'],
   rosemary:['葉片','摘葉','葉片狹長，深綠正面和銀灰背面有明顯色差。','柔嫩的葉子可切細，堅硬的枝梗要另行取出。'],
   blackpepper:['剖面','粗磨','皺縮的深褐外皮包著淡色圓芯。','粗磨後混有細小黑殼及淺褐碎粒，方便看清兩層顏色。'],
   brisket:['剖面','切塊','肉纖維間有細小脂紋，肉塊外側還有白色脂肪層。','燉牛腩的厚塊保留部分筋膜，適合與根菜搭配。'],
   broth:['湯面','分裝','淺金湯面有一圈圈浮油，顏色會隨湯底改變。','用淺盒小份分裝，熟湯儘快冷藏並記下日期。'],
   tendon:['切面','切段','生筋乳白緊實，纖維沿著長邊排列。','這裡以熟牛筋作例子，軟化後有些透亮，切成短段方便燴煮。'],
   welsh:['剖面','切圈','粗白的葉鞘一層層包在一起，綠色蔥葉中空。','橫切後可以看到不同直徑的蔥圈。蔥白、蔥綠適合分開擺放。'],
   mince:['肉絲','搓丸','放大後能看見擠出的長條與白色脂肪小點。','肉餡整成圓形供烹調，肉丸中心須徹底加熱。'],
   wings:['關節','分節','一隻三節翅由翅根、翅中和翅尖相連。','這是三個部位分開的樣子。生雞不沖洗，處理後清潔器具。'],
   honey:['蜜滴','淋蜜','透明蜜滴向下拉長，厚的地方顏色更深。','蜂蜜順著取蜜棒繞成細長的琥珀色線條。未滿一歲不可食用。'],
   thigh:['切面','切塊','去骨腿肉有深淺交錯的肌束，帶皮與去皮規格不同。','切成小塊後仍要把中心煮熟。勿用接觸過生肉的盤子裝熟菜。'],
   duckmeat:['切面','切片','鴨胸的深紅瘦肉和淡色皮脂對比明顯。','示意保留薄層皮脂的鴨肉切片。需徹底加熱。'],
   chicken:['分件','裝盤','拆成胸肉、翅膀及腿部示意，厚薄差異會影響受熱。','這裡是烤雞的造型。真實料理用食品溫度計確認熟度。'],
   salt:['晶體','細粒','食鹽的單晶接近立方體，邊角會因加工而有變化。','細鹽顆粒較小，體積相同的粗鹽和細鹽重量未必一樣。'],
   crab:['背殼','取肉','背甲邊緣有突起，殼表面有對稱的花紋和凹凸。','取下的熟蟹肉可見白色肉絲與橘紅邊緣，留意薄殼碎片。'],
   fishhead:['鰓蓋','鋪料','這是大頭鰱的造型。側面可看見鰓蓋和銀灰色鱗片，轉到後方可以看到切面。','大盤裡鋪上薑絲和剁椒。實際料理請先由店家處理，仔細挑刺。'],
   carp:['鱗片','切段','扇形鱗片一列列重疊，背面較深，腹部較亮。','橫切魚段保留銀灰魚皮和中央骨節，食用前需要仔細去刺。'],
   cornstarch:['特寫','調漿','乾粉鬆細，湯匙邊緣聚著小團粉末。','冷水拌開時呈乳白色，靜置會沉澱，使用前要再攪勻。'],
   prawn:['剝殼','開背','灰青色薄殼下是淺色蝦肉，尾扇可依料理需要保留。','開背去腸泥的蝦身。蝦肉要徹底煮熟，顏色只能輔助辨認。'],
   scallop:['開殼','取柱','放射狀的貝殼裡，乳白色圓柱就是常吃的閉殼肌。','取出的貝柱帶細緻直紋，和曬乾的干貝口感不同。'],
   glassnoodles:['特寫','泡發','乾粉絲非常纖細，細看能發現每根彎曲的方向不同。','泡軟後長條交纏、略透亮。泡發和烹煮時間依包裝說明。'],
   trotter:['切面','分塊','可以看見厚皮、筋膜和淺色的骨節。','以帶皮熟豬腳分切造型示範，吃之前留意骨片。'],
   soupbone:['骨髓','分段','骨頭的截面像一圈米白硬環，內側是淡黃色骨髓。','請店家協助處理，熬成湯後濾掉碎骨，骨頭本身不入口。'],
   sticky:['米粒','蒸熟','生米粒偏乳白不透明，圓糯米較短，長糯米細長。','蒸過後米粒飽滿、相互黏合。香菇與蔥花是裝飾示意。'],
   abalone:['翻面','切片','鮑魚是單殼貝類。殼面排列一列小孔，內側有珍珠色光澤。','去殼、清理後的足部可切片料理。請熟食並確認來源。']
 };
 for(const [id,[section,slice,hint,cut]] of Object.entries(hints))HarvestCuts.table[id]={id,type:'pantry',section,slice,hint,cut};
 const has=id=>Object.hasOwn(hints,id);
 // Only the free pieces of a preparation use the measured seats. A
 // mixed dish and the liquid in its vessel keep their own local frame.
 function loose(g,id,i,at,turn,draw,scale=1){
   if(!id)return g.group(at,turn,draw,scale);
   return HarvestCuts.setCut(g,id,i,at[0],at[2],turn,draw,scale)
 }
 const pose=(id,m)=>{
   if(m===2&&['brisket','porkbelly','ribs','thigh','anise','duckmeat','knuckle','tendon','abalone','lamb','scallop','welsh','rosemary'].includes(id))return [id==='ribs'?-12:17,id==='lamb'?.842:.639];
   if(m===1&&['soupbone','trotter','carp','knuckle','lamb','ribs','porkbelly','blackpepper'].includes(id))return [-13,.168];
   if(id==='fishhead')return m===2?[15,.44]:m===1?[42,.142]:[10,.085];
   if(id==='carp'&&!m)return [10,.061];
   if(id==='carp'&&m===2)return [-15,.717];
   if(id==='rosemary'||id==='welsh')return [-16,m===2?.368:.149];
   if(id==='chicken')return [-34,.477];
   if(id==='wings')return m===1?[-14,.46]:[-9,.79];
   if(id==='tendon')return [-19,m===1?.48:.53];
   if(id==='ginger')return [19,m===1?.06:.305];
   if(id==='scallop'&&m===1)return [13,.339];
   if(id==='ricevinegar'||id==='soysauce'||id==='honey'||id==='beanpaste')return [15,m===0?.125:.346];
   if(['sesame','sticky','anise','salt','cornstarch','broth','rockcandy','crab','abalone','blackpepper','glassnoodles','prawn'].includes(id))return [17,.475];
   return [18,m===2?.414:.259]
 };
 const bone='#fff1cf',boneEdge='#efbe91',fat='#ffe3c7',raw='#ee887c',blood='#bb4247',blush='#ffb29d',brown='#9d4938',caramel='#cc6332',wheat='#ffeab0',gold='#fdc25f',herb='#61a944';
 const celadon='#a2cfcb',china='#fff9df',lacquer='#486b92';
 const mix=(a,b,k)=>palette(a,b)(k);
 const rnd=i=>{let r=sin((i+.242)*114.53)*3819.37;return r-Math.floor(r)};
 const silk={gloss:.34,sheen:.49};
 function stroke(g,fn,r,c,seg=7,n=11,opts={}){
   g.tube(path(n,fn),r,c,{seg,sm:1,...satin,...opts})
 }
 function circle(g,r,h,w,c,x=0,z=0,k=1){
   g.tube(path(46,t=>[x+r*sin(t*T),h,z+k*r*cos(t*T)]),w,c,{seg:7,sm:1,...satin})
 }
 function dish(g,r=.52,level=-.08,tint=celadon){
   const prof=[[0,-.069],[.48,-.069],[.57,-.066],[.59,-.052],[.81,-.044],[.93,-.02],[.993,.056],[1,.084],[.986,.104],[.936,.094],[.782,.042],[.64,.017],[.4,.008],[0,.008]];
   g.lathe([0,level,0],prof.map(([a,y])=>[a*r,y*r]),(P,N,L)=>L[1]>.061*r?tint:china,{seg:58,...satin});
   circle(g,.855*r,level+r*.065,.007,lace(tint));
 }
 // The shallow dishes and the deep mixing bowls have different inner
 // profiles. A saucer allows only a few millimetres under a pool of sauce.
 function saucerPool(g,tint,r,dishRadius,level,top=0){
   const h=level+.006*dishRadius;
   const point=(d,y)=>[r*d,y];
   const seq=[[0,h],point(.48,h),point(.749,h+.006),point(.896,h+.012),
     point(.972,h+.016),point(.996,top-.005),point(1,top+.001),point(.99,top+.004),
     point(.933,top+.002),point(.722,top),point(.43,top-.0005),[0,top]];
   g.lathe(Z,seq,tint,{seg:top?72:80,gloss:.581,sheen:.36})
 }
 function lace(tint){return tint===celadon?'#68a097':'#808fb8'}
 function cup(g,r=.46,tint=celadon){
   const pr=[[0,-.279],[.46,-.279],[.53,-.272],[.558,-.166],[.701,-.09],[.81,.012],[.927,.204],[.995,.46],[1,.529],[.978,.561],[.939,.56],[.905,.539],[.876,.374],[.81,.191],[.61,-.027],[.5,-.091],[0,-.102]];
   g.lathe(Z,pr.map(([a,h])=>[a*r,(h-.47)*r]),(P,N,L)=>L[1]>-.006?tint:L[1]>-.107*r||L[1]<-.642*r?china:tint,{seg:56,...satin});
   circle(g,.994*r,.012,.009,china);
   // The stripe is inlaid in the flared rim. The lower decorations
   // follow its conical profile rather than hovering beyond the bowl.
   circle(g,.967*r,-.115*r,.009,lace(tint));
   ring(16,a=>{g.ball(rad(.829*r,a,-.423*r),[.013,.031,.010],china,{seg:10,rot:[26,a*180/PI,0]})})
 }
 // Give the pile a skirt that rests inside the cup. Its upper surface
 // is also the support function used by the loose grains, at every angle.
 function heaped(g,r,h,c){
   const rim=r*.896;
   const height=d=>.013+h*max(0,1-(d/rim)**2);
   const shape=[[0,-.574*r],[.494*r,-.564*r],[.612*r,-.488*r],[.804*r,-.277*r],[.87*r,-.096*r]];
   for(let j=16;j>=0;j--){
     const d=rim*j/16;
     shape.push([d,height(d)])
   }
   g.lathe(Z,shape,c,{seg:54,...matte});
   return ([x,_,z],bias=0)=>[x,height(hypot(x,z))+bias,z]
 }
 function basin(g,c='#efb46a',r=.42){
   g.lathe(Z,[[0,-.082],[.81*r,-.072],[.973*r,-.028],[r,-.006],[r,.009],[.975*r,.008],[.93*r,.002],[.54*r,0],[0,-.001]],c,{seg:53,gloss:.47});
 }
 function spoon(g,inside=false,rise=0){
   const timber=fade('#b6703d','#eaba7b',-.055,.11,.067);
   g.group(Z,[0,0,0],()=>{
     g.lathe(Z,[[0,-.086],[.142,-.06],[.193,-.028],[.214,.014],[.216,.033],[.204,.038],[.183,.032],[.159,.008],[.109,-.027],[0,-.036]],timber,{seg:42,...satin,scale:[1,1,.82]});
     stroke(g,t=>[-.136-.61*t,(.065+rise)*t+(rise?.012:.018),.018*sin(t*PI)],t=>.035+.016*t+.011*cos(T*t),timber,11,13)
   });
   if(inside)g.ball([.003,.008,0],[.188,.023,.151],inside,{seg:32,...gloss})
 }
 // Layered cuts are continuous across the front, sides and rear face.
 function block(g,w,h,l,colors,skew=.06,roundness=.29){
   // Superellipse measured in true XZ angles. The face, veins, small
   // striations and cap of skin all use the same surface evaluator.
   const q=2/roundness,f=(s,c)=>1/pow(abs(s)**q+abs(c)**q,1/q);
   const rect=(a,y)=>{
     y=max(-1,min(1,y));
     const s=sin(a),c=cos(a),r=f(s,c)*pow(max(0,1-abs(y)**q),1/q);
     const x=r*s,z=r*c,rise=.048*sin(x*4+z*.83)+.026*sin(x*9-2*z);
     return [(x*(1+.03*z+.026*sin(2*y+x))+skew*y*.4)*w,(y+rise+.023*cos(z*5-x))*h,(z*(1+skew*x+.026*y)+.03*sin(x*2.3+y*.59))*l]
   };
   let roof;
   // Sample the triangulated layer, including the irregularities in the
   // rind. The last few rings span most of the flat upper face.
   const cap=(u,v)=>{
     const {p,i}=roof;
     for(let j=0;j<i.length;j+=3){
       const a=i[j]*3,b=i[j+1]*3,c=i[j+2]*3;
       const x=p[a],z=p[a+2],dx=p[b]-x,dz=p[b+2]-z,ex=p[c]-x,ez=p[c+2]-z;
       const det=dx*ez-dz*ex;
       if(abs(det)<1e-13)continue;
       const tx=u*w-x,tz=v*l-z;
       const k=(tx*ez-tz*ex)/det,m=(tz*dx-tx*dz)/det;
       if(k>=0&&m>=0&&k+m<=1)return [u*w,p[a+1]*(1-k-m)+p[b+1]*k+p[c+1]*m,v*l]
     }
     return null
   };
   const side=(x,y)=>rect(Math.asin(max(-1,min(1,x)))+x*.023,y);
   const density=colors.map(x=>x[0]).reduce((a,b)=>a+b,0);
   let y=-1;
   for(const [n,col]of colors){
     const low=y,high=y+2*n/density,edge=low===-1||high>=.9999;
     const cols=w>.25?104:58,rows=max(edge?(w>.25?22:11):6,Math.ceil((w>.25?51:27)*n/density));
     const part=skin((a,t)=>{
       // Use the reciprocal superellipse exponent at each pole. A sparse
       // uniform cap would form a visible star at the centre of the meat.
       const u=low===-1?t:1-t;
       const k0=u**q*(1+.61*(1-u));
       const e=t<=0?0:t>=1?1:low===-1?k0:high>=.9999?1-k0:t;
       const angle=a*T,mid=low+(high-low)*e;
       const wave=.056*(1-mid*mid)*sin(angle*4+.78*mid);
       const k=mid+wave;
       return rect(angle,k)
     },cols,rows);
     if(edge){
       // At a collapsed ring the tangents can both round to zero. Use the
       // true limiting plane computed from the two opposite diameters.
       const row=low===-1?1:rows-1,offset=low===-1?0:rows*(cols+1);
       const at=j=>{const i=(row*(cols+1)+Math.floor(j*cols/4))*3;return part.p.slice(i,i+3)};
       const up=V.norm(V.cross(V.sub(at(0),at(2)),V.sub(at(1),at(3))));
       for(let i=0;i<=cols;i++)for(let k=0;k<3;k++)part.n[3*(offset+i)+k]=up[k]*(low===-1?-1:1)
     }
     roof=part;
     const shade=palette(col,mix(col,'#fff6bf',.166));
     const scored=col==='#e0a16b',ridged=col==='#ed8d74',marble=col==='#c54342'||col==='#df6660'||col==='#f08877'||col==='#f69882';
     const veined=palette(col,'#ffdfc1');
     g.add(part,Z,(P,N,L)=>{
       const x=L[0]/w,z=L[2]/l,y=L[1]/h;
       if(scored&&(abs(sin((x+z*.53)*10.2))<.235||abs(sin((x-z*.53)*10.2))<.229))return '#c17d54';
       if(ridged){
         const fiber=abs(cos((x+.037*sin(z*4))*2*PI));
         return veined(.16+.52*fiber**9+.073*cos(13*x+24*z))
       }
       if(marble){
         const fiber=abs(cos((x+.34*y+.043*sin(10*y+2*z)+.013*sin(x*6+11*y+z))*16.6));
         return veined(.057+.48*fiber**20+.045*sin(38*x+24*z+17*y))
       }
       return shade(.47+.228*sin(L[0]*41+L[1]*17+L[2]*9)+.12*cos(31*z+11*x))
     },{...satin});
     y=high
   }
   return {side,cap}
 }
 // Bone shaft and cross section can be viewed from either end.
 function crossBone(g,r=.201,h=.382,mixColor=boneEdge){
   const deformed=(a,t)=>{
      const m=T*t,x=t===1||t===.5?0:sin(m),y=-cos(m),e=1+.056*cos(a*3)+.02*sin(a*5);
      const width=r*(.758+.242*Math.sign(x)*abs(x)**.284)*e;
      return [sin(a)*width,h*Math.sign(y)*abs(y)**.227,cos(a)*width*.91];
   };
   g.add(skin((u,t)=>deformed(T*u,t),42,28),Z,fade('#eed3af','#fff4dc',-h,h*2),satin);
   g.cyl([0,-h*.979,0],.59*r,.57*r,1.965*h,r*.076,mixColor,{seg:24,...silk});
   for(const side of [-1,1]){
     ring(10,(a,i)=>{
       const p=rad((i%2?.367:.199)*r,a,side*h*.985);
       g.ball(p,[r*.12,r*.039,r*.088],i%3?'#ffc07c':'#ffdda4',{seg:9,rot:[0,22*i,0]})
     });
     for(let i=0;i<58;i++){
       const a=T*rnd(i+3),k=(rnd(i)-.5)*1.7;
       // The rim folds back on itself at the top and bottom of the shaft.
       // Interpolate the same two profile rings as the polygonal bone.
       const t0=side===1?.5:0,t1=t0+(k>0?1:-1)/28;
       const p=V.lerp(deformed(a,t0),deformed(a,t1),abs(k));
       g.ball(p,r*(.013+.01*rnd(i)),i%4?'#ebbe99':'#fffcd8',{seg:6})
     }
   }
 }
 const meats='porkbelly brisket ribs thigh duckmeat'.split(' ');
 function meat(g,id,m){
   const belly=id==='porkbelly',brisk=id==='brisket',ribs=id==='ribs',duck=id==='duckmeat',thigh=id==='thigh';
   const c=belly?[[.204,'#dc6c67'],[.174,'#fff0d7'],[.291,'#f08877'],[.097,'#ffe0bc'],[.076,'#ffb9a1'],[.098,'#fff0d7'],[.077,'#db8d5f']]:
     duck?[[.704,'#be4e48'],[.114,'#e77869'],[.105,'#ffedce'],[.077,'#e0a16b']]:
     thigh?[[.31,'#eb8873'],[.089,'#ffd1ab'],[.44,'#f69882'],[.077,'#fdbba2']]:
     ribs?[[.21,'#eb8e82'],[.55,'#d65754'],[.154,'#ffd7a7'],[.086,'#ed8d74']]:
     [[.156,'#e5746e'],[.058,'#f4ba9e'],[.393,'#c54342'],[.17,'#df6660'],[.077,'#ca4e50'],[.146,'#ffdeac']];
   const part=(w,h,l,k=0)=>{
     if(thigh&&!m){
       g.group(Z,[6,-8,0],()=>{
         const f=pod(g,[.018,-.017,.016],[.432,.157,.336],fade('#d46e64','#ffa784',-.155,.307,.068),{power:.628,ribs:4,ridge:.079,taper:.156,gloss:.251,tilt:-.048});
         for(let i=0;i<4;i++){
           g.group([-.246+i*.135,.078,.025*sin(i*2)],[0,i*5-12,0],()=>{
             const a=pod(g,Z,[.129,.104,.298-i*.018],fade('#e67860','#ffb39b',-.063,.13,.104),{taper:-.055,power:.75,gloss:.21,arc:.042,ribs:2,ridge:.041,seg:28,rows:18});
             for(let j=0;j<6;j++)stroke(g,t=>a((.056+.403*t)*T,.705+.029*j+.015*sin(5*t)),t=>.002+.004*sin(t*PI),j===0?'#ffe5ae':'#ffd1ab',4,18)
           })
         }
         for(let j=0;j<7;j++)stroke(g,t=>f(-.97+j*.254+.09*sin(t*5+j),.16+.386*t),t=>.002+.004*sin(t*PI),j%3?'#f89778':'#ffd2b9',4,19)
       });
       return
     }
     const {side,cap}=block(g,w,h,l,c,thigh?.153:duck?.213:brisk?.11:.045,thigh||duck?.696:brisk?.428:.277);
     if(ribs){
       const n=m?1:4;
       for(let j=0;j<n;j++){
         const p=w*((2*j+1)/n-1),r=h*.456;
         g.group([p,-.026,0],[90,0,0],()=>crossBone(g,r,l*1.057,'#fea884'));
         if(n>1)g.ball([p,-.026,l*1.054],[r*.392,r*.361,r*.036],'#ffc499',{seg:16})
       }
     }
     if(brisk){
       const n=brisk?8:thigh?14:12;
       for(let j=0;j<n;j++){
         const x=(j/(n-1)-.5)*1.44;
         const a=(t,k=0)=>side(x+.138*(t-.5)+.031*sin(t*5+j)+.012*sin(14*t+j)+k*.088*t,
           (belly?.033:-.301)+.423*t+.042*sin(j*5+t*7)+.015*sin(t*5-j*2));
         stroke(g,t=>a(t),t=>h*(.003+(brisk?.023:.012)*sin(t*PI)),brisk?'#ffc7a3':thigh?'#ffc3a7':'#ffae95',5,21)
         if(brisk&&j%3)stroke(g,t=>a(.42+t*.39,1),t=>.004*(1.1-t),'#ffe2ba',4,12)
       }
     }
     if(belly){
       for(let j=0;j<(m===2?16:114);j++){
         const x=1.52*rnd(j*3)-.76,z=rnd(j*9.6)*1.3-.65;
         const p=cap(x,z);
         if(p)g.ball(p,h*(.009+rnd(j)*.012),'#f9b77d',{seg:6})
       }
     }
   };
   if(m===0)return part(.512,belly?.267:ribs?.158:.218,.322);
   if(m===1)return g.group(Z,[4,-13,0],()=>part(.448,ribs?.236:.318,.218));
   if(!duck){
      for(let j=0;j<5;j++){
       const p=[[-.205,0,.219],[.184,0,.207],[.203,0,-.216],[-.174,0,-.229],[-.012,0,.004]][j];
       const ang=ribs?[-19,10,-12,8,-5]:[23,-9,42,-42,28];
       const seed=brisk?.91:thigh?.63:belly?.22:.104,sz=1+.063*cos(14.43*j+seed*4);
       loose(g,id,j,p,[j===4?-6:1,ang[j],j===4?4:0],()=>part(.137,.126,.125,j),sz)
      }
   }else for(let i=0;i<5;i++){
     loose(g,id,i,[(i-2)*.228,0,.025*(i-2)],[1,3*i-4,i===0?-89:-126],()=>part(.061,.144,.249+.012*sin(i*3.77),i))
   }
 }
 function boneCuts(g,id,m){
   const isBone=id==='soupbone',pork=id==='trotter';
   const segment=(done,k)=>{
     if(isBone){
       if(k===1)return g.group(Z,[65,0,0],()=>crossBone(g,.345,.224));
       crossBone(g,.166,k===0?.419:.201);
       if(k===0)for(let j of [-1,1]){
         g.ball([j*.094,-.408,.009],[.148,.122,.172],bone,satin);
         pod(g,[j*.099,.369,0],[.15,.12,.141],j<0?'#ffeac8':'#f6d6b3',{tilt:j*.043,seg:21,rows:11,gloss:.16})
       }
     }else{
       const r=pork?.243:.349,h=pork?.279:.381;
       const outer=done?fade('#853318','#dc7d38',-h,h*2):fade('#d88466','#ffc09b',-h,h*2);
       if(k===1){
         g.group(Z,[59,-5,0],()=>{
           g.cyl([0,-.182,0],.327,.406,.36,.056,outer,{seg:48,...satin});
           g.cyl([0,.156,0],.364,.346,.028,.007,'#ffe1bf',{seg:42});
           if(pork){
             for(let i of [-1,1])g.group([i*.157,0,0],[0,0,i*30],()=>crossBone(g,.138,.214,'#f0bb8d'));
             for(let i of [-1,1])pod(g,[0,.183,i*.228],[.139,.023,.091],'#f3ad7c',{seg:22,rows:11,taper:.294})
           }else{
             pod(g,[.021,.172,0],[.313,.039,.313],fade('#df665c','#ee9988',-.04,.08),{ridge:.049,ribs:5,seg:43,rows:16,taper:-.211});
             ring(6,a=>stroke(g,t=>rad(.109+t*.203,a+.147*sin(t*5),.203-.017*t*t),t=>.009*(1-t)+.001,'#ffe4be',6,13));
             g.group([-.013,0,.048],Z,()=>crossBone(g,.119,.217,'#ffba8c'))
           }
         });return
       }
       pod(g,Z,[r,h,r*.93],outer,{ribs:pork?3:4,ridge:.053,power:.62,gloss:done?.45:.24,taper:pork?.03:-.281});
       if(!pork){
         g.group([.006,.191,0],[8,14,11],()=>crossBone(g,.106,.282));
         for(let j of [-1,1])pod(g,[j*.178,-.053,.146],[.127,.221,.117],outer,{power:.81,rot:[0,0,j*12],seg:25,rows:15})
       }else{
         for(let j of [-1,1])pod(g,[j*.113,-.243,.067],[.126,.17,.143],outer,{taper:.182,rot:[-18,0,3*j],seg:31,rows:16})
       }
     }
   };
   if(m!==2)return g.group(Z,[m?0:10,0,m?0:-27],()=>segment(false,m));
   if(!isBone&&!pork){
      for(let j=0;j<5;j++){
        loose(g,id,j,[(j-2)*.243,0,.036*(j-2)],[0,-9,j===0?-90:-124],()=>{
          block(g,.064,.183,.259,[[.8,'#e4a377'],[.088,'#fff0cd'],[.12,'#b2592b']],.108,.63)
        })
      }
   }else{
     ring(3,(a,i)=>loose(g,id,i,rad(.247,a,0),[i?31:24,60*i,8*i-8],()=>segment(true,2),isBone?.858:.615))
   }
 }
 function lamb(g,m){
   const chop=()=>{
     const tissue=fade('#ffe4c2','#fff4da',-.15,.48,.034);
     g.group([.063,.065,.011],[0,0,-16],()=>{
       stroke(g,t=>[.187*t-.067*sin(t*3),t*.557,.008*sin(5*t)],t=>.058-.023*t+.02*t**9,tissue,14,15);
       g.ball([.198,.551,0],[.073,.05,.063],bone,{seg:19})
     });
     const edge=(a,t)=>1+.036*sin(5*t+3*a)+.015*cos(8*a);
     pod(g,[0,-.1,0],[.326,.274,.146],tissue,{power:.7,tilt:.055,radial:edge,rot:[0,0,12]});
     pod(g,[.016,-.112,.007],[.283,.22,.165],fade('#b72c35','#ed7761',-.19,.41,.17),{power:.71,radial:edge,tilt:.051,gloss:.23});
     for(let i=-1;i<=1;i+=2){
       g.group([-.058,-.116,.135*i],[0,0,18],()=>{
       const center=pod(g,Z,[.163,.115,.044],'#c64242',{seg:33,rows:19,gloss:.223});
       for(let j=0;j<11;j++){
          const x=(j-5)*.177;
          const a=t=>x+.29*(t-.5)+.067*sin(t*9+j);
          stroke(g,t=>center(i>0?a(t):PI-a(t),.244+.496*t+.012*cos(j*7)),t=>.0024*sin(PI*t)+.0006,j%2?'#ef8776':'#fbae95',5,16)
       }
       });
     }
   };
   if(m===1)return g.group(Z,[11,0,-19],chop);
   if(!m){
      for(let i=-1;i<=1;i++)g.group([-.153*i,0,.167*i],[0,6*i,-6*i],chop,.778)
   }else for(let j=0;j<3;j++)loose(g,'lamb',j,[(j-1)*.391,0,.109*cos(j*3)],[-79,27-15*j,5-j*6],chop,.603)
 }
 function tendon(g,m){
   for(let i=0;i<(m===1?1:m===2?7:3);i++){
     const done=m===2,half=m===1,scale=half?1.35:done?.77:1;
     const place=half?Z:done?[(i%3-1)*.245,i===6?.176:0,(i<3?1:-1)*.143]:[(i-1)*.207,i*.022,0];
     loose(g,done&&'tendon',i,place,[half?-5:done?82:62,i===6?55:done?-18*i:5*i,half?33:done?0:16],()=>{
       const L=half?.337:done?.147:.437,r=half?.163:.102;
       const tendonSide=pod(g,Z,[r,L,r*.905],fade(done?'#d78345':'#d9a57f',done?'#ffd892':'#fff0dd',-L,L*2,.113),{seg:26,rows:24,power:.459,ridge:.03,ribs:6,arc:.064,bend:.016,gloss:.47});
       for(let j=0;j<6;j++){
         const a=j*T/6;
         stroke(g,t=>tendonSide(a+.074*sin(t*8+j),.127+.768*t),t=>.0037*sin(t*PI)+.001,done?'#ffe1a0':'#fff6db',5,18);
       }
     },scale)
   }
 }
 function mince(g,m){
   const cols=['#f69d85','#e97373','#ec846e','#ffbd99','#ef938a'];
   if(m===2){
     ring(3,(a,i)=>{
       loose(g,'mince',i,rad(.235,a,0),[11*i,29*i,0],()=>{
         // The fat and lean flecks use the deformed surface of each ball,
         // so that a change in wobble cannot turn a fleck into a loose speck.
         const shape=pod(g,Z,[.185,.166,.175],fade('#ce6762',cols[i],-.142,.239,.122),
           {ribs:9,ridge:.033,wobble:.031,seg:54,rows:36,gloss:.254});
         for(let j=0;j<124;j++){
           const b=j*2.39996,t=Math.acos(1-(j+.5)*2/124)/PI;
           const pts=shape(b,t),r=.005+.0079*rnd(j+33*i);
           g.ball(pts,[r*.73,r,r*1.148],j%7?cols[(j+i)%5]:'#ffdfa8',{rot:[49*j,29*j,11*j],seg:8,gloss:.221})
         }
         for(let j=0;j<28;j++){
           const b=j*2.4,t=.16+.68*rnd(j+i);
           stroke(g,q=>shape(b+.387*(q-.5),t+.033*sin(4*q+j)),q=>.0012+.0038*sin(q*PI),
             j%3?'#d86c64':'#fcb398',5,9,{gloss:.22})
         }
       })
     });return
   }
   if(m){
     for(let i=0;i<7;i++)g.group([.082*(i-3),0,0],[0,i%2?4:-5,0],()=>{
       const len=.34+.064*rnd(i);
       stroke(g,t=>[.021*sin(t*17+i)+.016*sin(26*t),.031*cos(t*14+i*2.2)+.009*cos(t*9),len*(2*t-1)+.0065*cos(t*29+i)],t=>.044*(.968+.057*cos(t*31+i)),cols[(i*7)%4],8,25)
     });
     return
   }
   // Like soft strands leaving the same nozzle plate, neighbouring
   // strands share their broad curves but have a little individual curl.
   for(let i=0;i<26;i++){
     const row=i<9?0:i<17?1:2,x=row===0?i-4:row===1?i-12.5:i-21;
     const k=.339+.043*rnd(i);
     g.group([x*.107,.081*row,.014*sin(i*3.91)],[0,(row-1)*1.1,0],()=>{
       const strand=t=>{
         const z=k*(2*t-1),c=row*.685;
         return [.015*sin(19*z+c)+.011*sin(33*z)+.005*sin(i*14+t*11),.026*cos(19*z+.627*c)+.0065*cos(25*z+i*3),z+.003*cos(i+t*27)]
       };
       const muscle=palette(i%4?'#cf4d4d':'#d96957','#ffd5ad');
       const lean=(P,N,[x,y,z])=>{
         const mottled=cos(171*z+4.1*i+sin(106*y))*sin(92*x+13*y-66*z)+.56*cos(274*y-17*i+sin(166*z));
         const streak=sin(35*z-68*y+4*i)+.33*sin(82*z+103*x);
         return muscle(.277+.091*cos(11*i)+.163*mottled+.099*streak+.39*max(0,mottled-.695))
       };
       const width=t=>.04*(.979+.081*cos(t*31+i)+.057*sin(64*t+2.97*i)+.034*cos(t*82+i));
       stroke(g,strand,width,lean,14,69,{gloss:.249,sheen:.415})
     })
   }
 }
 function poultry(g,id,m){
   const bird=id==='chicken',roast=bird&&m===2;
   const tone=roast?fade('#994321','#ed922d',-.29,.543,.086):fade('#e69268','#ffdaa2',-.177,.331,.075);
   const joint=(j=0)=>{
     const r=[.139,.104,.054][j],l=[.231,.217,.179][j];
     const surface=pod(g,Z,[r,l,r*.91],tone,{taper:j===2?.41:-.317,power:.758,arc:j===2?.064:.024,seg:30,rows:19,gloss:.32});
     if(j<2){
       g.ball([0,l*.865,0],[r*.68,.05,r*.649],roast?'#eb9041':'#ffce9f',{seg:16})
     }
     for(let n=0;n<14;n++){
       const a=T*rnd(n),t=.244+rnd(n+5)*.512;
       g.ball(surface(a,t),.0054,roast?'#ffc469':'#fff2bd',{seg:6})
     }
   };
   // The three pieces follow the folded path of a wing. The paired
   // ridges on the middle section and every pore use the same surface.
   const piece=(j,a,b,cut=false)=>{
     const len=hypot(b[0]-a[0],b[2]-a[2]);
     const dx=(b[0]-a[0])/len,dz=(b[2]-a[2])/len;
     const rad=[.138,.121,.085][j],thick=[.932,.744,.618][j];
     const bow=[-.041,.026,-.045][j],crest=[.022,.018,.028][j];
     const surface=(angle,t)=>{
       const u=(1-cos(PI*t))*.5,side=sin(angle),top=cos(angle);
       const l=sin(PI*u);
       const r=rad*pow(max(0,sin(PI*t)),j===2?.561:.637);
       const width=j===0?1.08-.53*u+.264*cos(T*(u-.08)):
                    j===1?.884+.172*cos(T*(u-.035)):1.089-.849*u;
       const v=r*width*(1+.016*sin(3*angle+u*9)+.012*cos(5*angle-u*3));
       const x=v*side+bow*l,y=v*top*thick*(1-(j===1?.363:.086)*l**2*cos(angle*4));
       return [a[0]+dx*len*u-dz*x,a[1]+(b[1]-a[1])*u+y+crest*l,a[2]+dz*len*u+dx*x]
     };
     const tint=palette('#e29979','#ffdfa0');
     g.add(skin((u,t)=>surface(u*T,t),38,31),Z,(P,N,L)=>{
       const u=((L[0]-a[0])*dx+(L[2]-a[2])*dz)/len;
       const k=.581+.29*sin(PI*u)+.108*N[1]-.087*abs(sin(L[0]*72+L[2]*54));
       return tint(k)
     },{gloss:.265,sheen:.48});
     for(let n=0;n<[46,47,23][j];n++){
       const k=n+j*57,t=.173+.651*rnd(k+5),u=T*rnd(k*3+1);
       const radius=(.0029+.0023*rnd(k))*[1,1,.646][j];
       g.ball(surface(u,t),radius,n%3?'#fde2ae':'#e79968',{seg:6,gloss:.174})
     }
     for(const v of [-1,1]){
       const rows=j===1?2:1;
       for(let k=0;k<rows;k++)stroke(g,t=>surface((k?PI:0)+v*(.872+.113*sin(6*t+j)),.2+t*.578),t=>.001+.0032*sin(PI*t),'#ffdcaa',5,16)
     }
     if(j===0||cut&&j===1)for(const s of [-1,1]){
       const p=surface(s*1.44,.082);
       g.ball(p,[.028,.021,.024],s>0?'#f3b07e':'#f6c698',{seg:14,...satin})
     }
   };
   function wing(){
     piece(0,[-.397,.016,-.164],[.035,.017,.208]);
     piece(1,[-.076,.020,.213],[.277,.003,-.171]);
     piece(2,[.177,.013,-.111],[.471,-.036,.157])
   }
   if(!bird&&m===2){
     const sections=[[[-.328,0,-.273],[-.264,.021,.258]],[[.016,0,.239],[.041,0,-.222]],[[.296,.025,-.173],[.352,-.021,.161]]];
     sections.forEach(([a,b],k)=>{
       const c=V.lerp(a,b,.5);c[1]=0;
       loose(g,id,k,c,Z,()=>piece(k,V.sub(a,c),V.sub(b,c),true))
     })
   }else if(!bird){
     if(m===1)return g.group(Z,[13,8,-4],wing);
     g.group([0,.044,-.192],[5,-3,0],wing,.879);
     g.group([.036,-.028,.21],[-7,-5,-8],wing,.919)
   }else if(m===1){
      for(let s of [-1,1]){
        pod(g,[s*.124,.08,-.195],[.13,.258,.124],blush,{rot:[71,16*s,0],taper:-.208});
        g.group([s*.343,0,.063],[57,21*s,-14*s],()=>joint(0),.93)
      }
      g.group([0,0,.225],Z,()=>wing(),.613)
   }else{
     const body=()=>{
     const back=pod(g,[0,-.002,-.082],[.3,.249,.422],tone,{power:.811,taper:-.093,gloss:.328,ribs:2,ridge:.026});
     for(let s of [-1,1]){
       // Connected drumstick, narrowing shank and the two small knuckles.
       g.group([s*.235,-.03,.158],[0,-s*23,-12*s],()=>{
         stroke(g,t=>[s*.052*sin(PI*t),-.015+.137*t,.012+.284*t],t=>.12-.079*t,roast?'#bf6019':'#ffb987',14,17);
         pod(g,[0,.002,-.034],[.138,.138,.223],tone,{tilt:s*.014,taper:-.195,rot:[78,0,0],ribs:3,ridge:.033,seg:29,rows:16,gloss:.342});
         for(let j of [-1,1])g.ball([.018*j,.131,.301],[.031,.031,.039],bone,{seg:14})
       });
       g.group([s*.227,-.074,-.234],[57,0,-39*s],()=>joint(1),.931);
       const wing=pod(g,[s*.282,-.069,-.225],[.085,.077,.181],tone,{rot:[-15,s*13,0],power:.71,seg:28,rows:14});
     }
     for(let i=0;i<165;i++){
       const a=2.3999*i,t=.441+.472*rnd(i);
       g.ball(back(a,t),.0034+rnd(i*3)*.0037,roast?(i%2?'#804121':'#ffd677'):'#e0a06d',{seg:6})
     }
     if(roast){
       for(let i=0;i<5;i++){
         const p=back(.19+i*.61,.884);
         g.ball(p,[.014,.0045,.034],i%2?'#588643':'#a6bb3e',{seg:9,rot:[0,i*53,0]})
       }
     }
     };
     if(!roast)return body();
     loose(g,id,0,Z,Z,()=>dish(g,.681,0,celadon));
     loose(g,id,1,Z,Z,body);
     for(let s of [-1,1])for(let j=0;j<3;j++){
       loose(g,id,(s<0?2:5)+j,[s*(.508-.017*j),0,-.112+j*.17],Z,()=>{
         g.ball(Z,[.069,.067,.07],j===1?'#d64027':'#ffc044',{seg:18,...silk});
         leaf(g,[0,.051,0],[-113,0,-45*s],.089,.042,herb,{paired:true,vein:0,thickness:.006,n:12,m:12})
       })
     }
   }
 }

 // Fresh aromatics. Every vein and peel lies on a shared surface.
 function ginger(g,m){
   if(m){
     const stick=(at,k,l,t,turn)=>loose(g,m===2&&'ginger',t,at,turn,()=>{
       if(k==='round'){
         pod(g,Z,[.337,l,.252],'#bc7940',{power:.244,ridge:.04,ribs:6,tilt:.012});
         for(const sign of [-1,1]){
           const side=y=>sign*(l+y);
           pod(g,[0,side(.001),0],[.319,.012,.235],'#ffdf75',{power:.59,ridge:.042,ribs:6,gloss:.23,seg:41,rows:10});
           ring(45,(a,j)=>{
             let r=.15+.062*rnd(j);
             let x=r*sin(a)*1.21,z=r*cos(a)*.98;
             g.ball([x,side(.012),z],[.0043,.002,.012],j%2?'#ecb94b':'#fff6a8',{rot:[0,a*180/PI,0],seg:6})
           });
           for(let i=-4;i<=4;i++){
             const s=.17*sqrt(1-i*i/25);
             stroke(g,t=>[.057*i+.007*sin(5*t+i),side(.012),s*(2*t-1)],t=>.001+.0017*sin(t*PI),'#f3c855',4,8)
           }
         }
       }else{
         const at=t=>[(t-.5)*l,.01*sin(PI*t),.011*sin(PI*t*2)];
         stroke(g,at,t=>.022+.004*cos(7*t),t%4?'#f6c251':'#ffe182',7,13)
       }
     });
     if(m===1){
       stick([.163,0,-.07],'round',.133,0,[52,-3,24]);
       stick([-.222,-.149,.113],'round',.046,0,[38,18,22])
     }else for(let i=0;i<19;i++)stick([.058*cos(i),0,.064*(i%9-4)],'strand',.738+.092*sin(77*i),i,[0,(rnd(i)-.5)*14,2*sin(29*i)]);
     return
   }
   const part=(p,rot,h,r,sprout=false)=>g.group(p,rot,()=>{
     const col=palette('#ae612f',sprout?'#fdb18c':'#f8ca73');
     const fn=pod(g,Z,[r,h,r*.908],(P,N,L)=>col(.58+.26*cos(2.6*PI*L[1]/h+.3*sin(8*L[0]))+.115*L[0]/r),{taper:.073,tilt:.014,power:.737,ribs:5,ridge:.057,gloss:.189,seg:28,rows:21});
     for(let j=1;j<4;j++){
       const s=j*.213+.102;stroke(g,t=>fn(T*t,s+.015*sin(t*4*PI+.43)),r*.033,'#bd8049',5,28)
     }
     if(sprout)pod(g,[.009,h*.879,0],[r*.612,h*.278,r*.62],fade('#e59754','#ffdfa5',-.051,.111),{tilt:.018,taper:-.307,seg:18,rows:10})
   });
   part(Z,[0,-9,-79],.374,.169);
   part([-.238,.097,-.026],[8,0,25],.22,.123);
   part([-.392,.112,-.026],[9,0,62],.127,.071,true);
   part([.109,.15,-.043],[-10,17,-14],.202,.13,true);
   part([.327,.062,.049],[11,37,-69],.197,.122);
   part([.05,-.08,.169],[94,0,31],.158,.115,true);
 }
 function rosemary(g,m){
   const needle=(at,rot,r,i)=>{
     const dark=i%4?'#41834c':'#64984a',light=i%2?'#b4cf91':'#89bd80';
     loose(g,m===2&&'rosemary',i,at,rot,()=>{
       const tip=pod(g,[0,r*.495,0],[.122*r,.535*r,.058*r],(P,N,L)=>N[2]<-.135?light:dark,{power:.79,taper:-.263,arc:.052*r,bend:.042*r,gloss:.16,seg:12,rows:9});
       stroke(g,t=>tip(0,.166+.738*t),t=>.013*r*(1.4-t),'#c3dc90',4,8)
     })
   };
   const stem=(off,q,len)=>{
     g.group(off,q,()=>{
       const mid=t=>[.046*sin(4*t),len*(t-.45),-.033*sin(5*t)];
       stroke(g,mid,t=>.018-.011*t,fade('#8a623a','#729a48'),9,18)
       for(let i=0;i<15;i++){
         const a=i*1.614;
         for(let j=0;j<2;j++)needle(mid(.239+.05*i),[37+8*cos(a),a*180/PI+j*180,9*sin(a)],(.239+.04*cos(5*a))*(1-i*.023),i+j)
       }
     })
   };
   if(m===0){
     stem([.06,.016,0],[14,0,-35],.936);
     stem([-.131,.032,.046],[30,-16,7],.68)
   }else if(m===1){
     for(let i=0;i<3;i++)needle([.042*i-.023,-.324,0],[22,i*22,-35+i*36],.752,i)
   }else for(let i=0;i<10;i++)needle([i%2?.013:-.387,0,(Math.floor(i/2)-2)*.103+.047*cos(i*2)],[87,83+20*cos(i*8),7*sin(i)],.311+.062*rnd(i),i)
 }
 function leek(g,m){
   function cylinder(g,rad,h,outer,inner,thick,flip=false){
     const u=rad-thick;
     const shape=[[u,0],[rad*.954,0],[rad,.009],[rad,h-.009],[rad*.965,h],[u,h],[u-.002,h*.971],[u-.002,.018],[u,0]];
     g.lathe(Z,shape,(P,N,L)=>abs(N[1])>.6||hypot(L[0],L[2])<=u+.001?inner:typeof outer==='function'?outer(P,N,L):outer,{seg:35,...satin})
   }
   function shaft(){
     g.cyl(Z,.088,.084,.747,.009,fade('#e6cda0','#9cd163',.174,.59),satin);
     for(let j=0;j<12;j++){
       const a=j*T/12;
       stroke(g,t=>rad(.087-.006*t,a+.044*sin(5*t+j),.015+t*.654),.0024,'#f7f6cd',4,10)
     }
     for(let j=0;j<14;j++){
       const a=j*T/14;
       stroke(g,t=>rad(.024+.061*t,a+.257*sin(t*T+j),.004-(.086+.031*rnd(j))*t),t=>.0042-.0031*t,'#dbb972',4,9)
     }
     for(let j=0;j<3;j++){
       const s=j-1;
       g.group([s*.037,.674,.033*cos(4*j)],[13*cos(j*4),0,s*14],()=>cylinder(g,.052,.432+s*.064,fade('#9ccf58','#278050',0,.33,.05),'#d0e687',.009))
     }
   }
   if(m===0){
     for(let i=0;i<2;i++)g.group([-.337-.053*i,-.392+.201*i,-.035*i],[4+i*9,13,-56+i*11],shaft)
   }else if(m===1){
     g.group([.02,-.13,-.191],[50,0,0],()=>{
       g.cyl(Z,.338,.329,.041,.006,'#e7f18d',satin);
       for(let i=0;i<8;i++)cylinder(g,.342-i*.042,.487-.015*cos(i),i===0?'#74aa56':i%2?'#eaf284':'#f1fabc',i%2?'#e3f0a3':'#fffbd1',.038);
     })
   }else{
     for(let i=0;i<14;i++){
       const x=i<4?i-1.5:i<7?i-5:i<11?i-8.5:i-12;
       const z=i<4?-1:i<7?0:i<11?1:cos(i*2)*.39;
       const p=[x*.251+.013*cos(5*i),0,z*.238+.011*sin(11*i)];
       loose(g,'welsh',i,p,[i%2?-4:5,i*37,i%4*5],()=>{
         const green=i%3;
         cylinder(g,.112,.074,green?'#7fbe4b':'#daf096',green?'#b4e66c':'#fffac4',.023);
         if(i%2)cylinder(g,.083,.066,'#accc5b','#f5f9a7',.027)
       })
     }
   }
 }
 function star(g,m){
   const petal=(at,rot,seed,j)=>loose(g,m===2&&'anise',j,at,rot,()=>{
     const sides=(P,N,L)=>abs(N[0])<.44?'#a9582b':'#b96433';
     for(const side of [-1,1]){
       const arc=t=>[side*(.008+.077*pow(max(0,sin(PI*t)),.835)),.015*t+.015*cos(t*T),.374*t];
       stroke(g,arc,t=>.008+.041*sin(PI*t),sides,11,18);
       stroke(g,t=>V.add(arc(t),[0,.024*sin(PI*t),.003]),t=>.003+.012*sin(PI*t),'#e28d49',6,16)
     }
     pod(g,[0,-.024,.183],[.079,.033,.173],'#863417',{rot:[0,0,0],seg:25,rows:12,taper:-.13});
     if(seed)pod(g,[0,.017,.184],[.047,.042,.091],fade('#42190e','#803411',-.021,.082),{seg:24,rows:12,rot:[-16,0,j],gloss:.551})
   });
   if(m===0){
     ring(8,(a,i)=>petal(rad(.029,a,0),[6*cos(i),i*45,sin(i)*7],i!==3,i));
     g.ball(Z,[.068,.059,.059],'#b46939',satin);
     stroke(g,t=>[.217*t,.098*t+.03*sin(t*PI),-.09*t],t=>.023-.011*t,'#995332',7,14)
   }else if(m===1){
     g.group([-.036,-.091,.178],[14,34,0],()=>petal(Z,[1,168,19],true,0),2);
     g.ball([.156,-.08,.212],[.087,.058,.133],fade('#633218','#a86e36',-.08,.137),{rot:[.2,-22,0],...gloss});
   }else ring(4,(a,i)=>petal(rad(.242,a,0),[0,i*90+75,i*7],i%2===1,i))
 }

 // Each seed has a separate solid model and a deterministic position.
 function grainSpiral(count,r,h,fn){
   for(let i=0;i<count;i++){
     const a=2.39996323*i+.115*rnd(i),s=sqrt((i+.25)/count);
     fn(rad(s*r,a,h*max(0,(1-s*s))+.014*rnd(4*i)),i,a)
   }
 }
 function grains(g,id,m){
   const pepper=id==='blackpepper',rice=id==='sticky',ses=id==='sesame';
   const shade=pepper?['#4b2f28','#2b2525','#674738','#44302d']:rice?['#fff4da','#fffbe1','#f7e7c6','#fff7e7']:['#ffd576','#efb964','#ffd986','#ffe5a2'];
   const bowl=m===0||rice&&m===2;
   if(bowl){
     cup(g,.452,pepper?'#84aacc':rice?celadon:'#f8ad6a');
     const bed=heaped(g,.452,pepper?.121:.136,shade[0]);
     grainSpiral(pepper?119:rice?230:298,pepper?.366:rice?.374:.376,0,(xy,i,a)=>{
       const p=bed(xy,pepper?.008:.003+.003*rnd(i+43)),k=.89+.29*rnd(i);
       if(pepper){
         pod(g,p,[.046*k,.042*k,.045*k],shade[i%4],{ribs:8,ridge:.076,wobble:.058,twist:.35,seg:18,rows:9,gloss:.127})
       }else{
         const w=rice?.022:.02,h=rice?.046:.034;
         if(rice)g.ball(p,[k*w,w*.84,h*k],shade[i%4],{seg:9,sheen:.36,rot:[13*sin(a),i*123,12*cos(i)],gloss:m===2?.425:.148});
         else pod(g,p,[k*w,h*k,w*.526],shade[i%4],{seg:9,rows:6,taper:-.35,sheen:.63,rot:[79+10*sin(a),i*123,9*cos(i)],gloss:.16})
       }
     });
     if(rice&&m===2){
       for(let i=0;i<3;i++){
         const a=i*T/3;
         g.group(bed(rad(.239,a,0),.021),[21,a*180/PI,-12],()=>{
           pod(g,Z,[.108,.049,.091],fade('#72341b','#b2642a',-.066,.081),{power:.741,gloss:.39,seg:20,rows:12});
           for(let i=0;i<2;i++)stroke(g,t=>[(t-.5)*.138,.05-.017*cos(t*T),.025*(2*i-1)],.008,'#ffc06d',5,11)
         })
       }
       grainSpiral(11,.125,.028,(p,i)=>{
         g.group(bed(p,.012),[31*i,7,0],()=>circle(g,.028,0,.008,i%2?'#59ab44':'#96d25d'))
       })
     }
   }else if(m===1){
     if(pepper){
       g.group([.169,.036,-.118],[-33,0,29],()=>{
         const shell=pod(g,Z,[.264,.253,.27],fade('#211d1b','#5c3d2c',-.21,.477,.098),{ribs:11,ridge:.051,twist:.21,seg:49,rows:24,gloss:.123});
         ring(10,(a,i)=>stroke(g,t=>shell(a+.088*sin(15*t),.08+.854*t),t=>.008*sin(t*PI)+.001,shade[i%4],6,17))
       });
       g.group([-.18,.003,.094],[25,0,-17],()=>{
         g.cyl([0,-.111,0],.179,.253,.21,.035,shade[0],satin);
         g.cyl([0,.096,0],.219,.213,.017,.006,'#c08f63',matte);
         g.cyl([0,.107,0],.191,.183,.009,.004,'#e4bd8a',matte);
         grainSpiral(43,.159,.011,(p,i)=>g.ball([p[0],.116+p[1]*.051,p[2]],.012*max(.27,rnd(i)),i%2?'#ae7650':'#efd5a0',{seg:7}))
       })
     }else for(let i=0;i<3;i++)g.group([.248*(i-1),.052*(i===1),.062*sin(i*3.2)],[69,8+i*17,17*(i-1)],()=>{
       const at=pod(g,Z,[rice?.104:.133,.241,rice?.091:.068],fade(shade[1],shade[3],-.123,.34,.166),{power:rice?.748:.986,taper:rice?.052:-.263,arc:.009,gloss:.17,seg:28,rows:18});
       for(let j=-1;j<=1;j++)stroke(g,t=>at(.182*j,t*.72+.129),t=>.003*sin(t*PI)+.001,rice?'#edd3a4':'#d5a257',4,20);
       if(!rice)g.ball([0,.212,.006],[.032,.029,.026],'#cea056',{seg:10})
     });
   }else{
     dish(g,.482,-.08,'#94bec7');
     // Coarse fragments, whole kernels and pale fractured centres sit
     // on one shallow mound. The sides taper into the plate.
     const radius=.384,base=-.072;
     const height=s=>base+.157*max(0,1-s*s)**1.21+.009*(1-s)+.022*s**6;
     const curve=[[0,-.078],[.192,-.078],[.28,-.073],[.339,-.065]];
     for(let j=23;j>=0;j--){const t=j/23;curve.push([radius*t,height(t)])}
     g.lathe(Z,curve,fade(pepper?'#60402f':'#e5b36a',pepper?'#332330':'#edc892',-.06,.147,.119),{seg:61,...matte});
     grainSpiral(362,.359,0,(p,i,a)=>{
       const k=.68+rnd(i*13)*.603,r=(pepper?.018:.016)*k;
       const x=p[0],z=p[2],s=hypot(x,z)/radius;
       const at=[x,height(s)+r*(i%7?.144:.39),z];
       const col=i%5?shade[(i+2)%4]:pepper?'#cc935b':'#ffefb6';
       const angle=[17*i,a/DEG,i*49];
       if(pepper){
         if(i%9===0){
           const shell=pod(g,at,[r*1.26,r*1.151,r*1.174],col,
              {ribs:8,ridge:.144,wobble:.049,seg:16,rows:9,gloss:.143});
           g.ball(shell(.3,.861),[r*.46,r*.36,r*.45],i%2?'#422b18':'#b97f51',{seg:7,...matte})
         }else{
           g.box(at,[r*1.941,r*1.317,r*1.543],r*.289,col,{seg:1,rot:angle,...matte});
           if(i%4===3)g.ball([x,at[1]+r*.64,z],[r*.651,r*.424,r*.392],'#dcb579',{seg:8,rot:angle})
         }
       }else{
         pod(g,at,[r,r*1.53,r*.527],col,{rot:[69+i%43,a/DEG,9*i],taper:-.193,seg:10,rows:7,gloss:.276})
       }
     })
   }
 }
 function crystal(g,id,m){
   const sugar=id==='rockcandy';
   const vs=sugar?['#ffe5a2','#fff1c2','#ffd098','#ffeace','#fff7e2']:['#f0faff','#fafbff','#dbeaff','#e3f3ff'];
   function stone(r,i){
     const c=vs[i%vs.length];
     if(!sugar)return g.box(Z,[r*2,r*1.887,r*2],r*.126,c,{seg:2,...satin});
     const a=[1.1,.972,.876,1.04,1.126,.96];
     // Two offset polygonal rings make bevelled, asymmetric sugar facets.
     const pt=(i,y,s)=>rad(r*a[i%6]*s,i*PI/3+.091*y,y*r);
     const bases=[[-1,.401],[-.692,.865],[-.244,1],[.614,.994],[.926,.706],[1,.324]];
     const p=[],n=[],ix=[];
     const tri=(A,B,C)=>{
       const norm=V.norm(V.cross(V.sub(B,A),V.sub(C,A))),b=p.length/3;
       p.push(...A,...B,...C);n.push(...norm,...norm,...norm);ix.push(b,b+1,b+2)
     };
     for(let k=0;k<6;k++){
       for(let j=0;j<5;j++){
         const A=pt(k,...bases[j]),B=pt(k+1,...bases[j]),C=pt(k+1,...bases[j+1]),D=pt(k,...bases[j+1]);
         tri(A,B,C);tri(A,C,D)
       }
       tri([0,r,0],pt(k,...bases[5]),pt(k+1,...bases[5]));
       tri([0,-r,0],pt(k+1,...bases[0]),pt(k,...bases[0]))
     }
     g.add({p,n,i:ix},Z,c,{gloss:.522,sheen:.42})
   }
   if(m===1){
     g.group([.069,.084,-.047],[16,40,14],()=>stone(.279,0));
     g.group([-.217,-.02,.207],[21,10,-2],()=>stone(.138,2))
   }else if(m===2){
     loose(g,id,0,Z,Z,()=>{
     spoon(g);
     g.ball([.003,.041,0],[.169,.042,.131],vs[0],matte);
     grainSpiral(124,.147,0,(p,i)=>{
       const x=.003+p[0],z=p[2]*.83;
       const y=.042+.042*sqrt(max(0,1-(p[0]/.169)**2-(z/.131)**2));
       g.group([x,y,z],[23*i,33*i,i],()=>stone((sugar?.014:.009)*(.617+.736*rnd(i)),i))
     });
     });
     grainSpiral(sugar?9:28,.097,0,(p,i)=>loose(g,id,i+1,[.312+p[0],0,p[2]+.117],[23*i,i*17,0],()=>stone(sugar?.021:.011,i)))
   }else{
     cup(g,.45,sugar?'#faa05f':'#74a6cd');
     const bed=heaped(g,.45,sugar?.103:.148,vs[0]);
     grainSpiral(sugar?22:235,sugar?.309:.365,0,(p,i)=>g.group(bed(p,sugar?.044:.005),[i*57,i*17,i*23],()=>stone((sugar?.082:.021)*(.777+.48*rnd(i)),i)))
   }
 }
 function noodles(g,m){
   const dyes=['#fff8dc','#ffefd2','#fffdf2','#f7e2bc','#ffecca'];
   const k=m===0?29:m===1?13:34;
   const r=m===0?.014:m===1?.024:.015;
   if(m===2){
     cup(g,.451,'#9eaee2');
     heaped(g,.451,.023,fade('#d0b688','#fceadb',-.059,.122,.063))
   }
   for(let i=0;i<k;i++){
     const a=T*i/k;
     stroke(g,t=>{
       const b=T*t;
       if(!m){
         const width=.174+.031*sin(a*7)+.014*sin(a*7+b*3),x=.379*sin(b);
         // The ribbon is an ellipse in the YZ plane, with inner radii
         // 0.216 and 0.313. Leave room for the strand radius and
         // interpolate the compression on the free side of each edge.
         const y=.149*sin(a)+.051*cos(b+a),z=width*cos(b)+.079*cos(a)+.011*sin(4*b+a);
         const radial=hypot(y/.69,z);
         const d=Math.min(1,Math.max(0,(abs(x)-.101)/.169));
         const scale=1-(1-d*d*(3-2*d))*Math.max(0,1-.283/Math.max(radial,.0001));
         return [x,y*scale,z*scale]
       }
       if(m===1)return [(t-.5)*.808,.059*sin(t*6+a)+.028*i,.296*cos(t*4+.46*a)+.068*cos(8*t+a)];
       return rad(.21+.126*cos(a*3+b)+.032*sin(3*b),a+b,.069+.069*cos(a*4+b*2)+.018*sin(b*7))
     },r,dyes[i%5],7,m===1?24:46,{gloss:m===2?.45:.23});
   }
   if(!m)g.group(Z,[0,0,-90],()=>{
     g.lathe(Z,[[.313,-.074],[.345,-.067],[.35,.073],[.322,.081],[.321,.079],[.313,-.074]],'#78adad',{scale:[.69,1,1],seg:40});
     for(const s of [-1,1])g.lathe(Z,[[.342,s*.05-.006],[.35,s*.05-.006],[.35,s*.05+.006],[.342,s*.05+.006]],china,{scale:[.69,1,1],seg:41})
   })
 }

 // Liquids are separate turned profiles, with a meniscus at the rim.
 function bottle(g,soy){
   const color=soy?fade('#381b1b','#80392a',-.21,.62,.063):fade('#e5a943','#ffeaa5',-.38,.74,.036);
   const lid=soy?'#b82820':'#5eaaa1';
   const glaze=soy?'#ff7835':'#86cfc3';
   const r=soy?.256:.231;
   g.lathe(Z,[[0,-.47],[r*.76,-.47],[r*.91,-.464],[r,-.435],[r,-.32],[r*.978,-.23],[r,.113],[r*.971,.16],[r*.91,.181],[r*.58,.233],[r*.477,.269],[r*.445,.301],[r*.445,.418],[0,.418]],color,{seg:52,gloss:.523,sheen:.406});
   g.lathe(Z,[[r*.978,-.306],[r*1.003,-.304],[r*1.011,-.281],[r*1.011,.071],[r*1.001,.089],[r*.978,.089]],china,{seg:50,...matte});
   for(const y of [-.286,.071]){
     circle(g,r*1.009,y,.007,lid);
     circle(g,r*1.011,y+(y>0?-.019:.022),.0039,glaze)
   }
   g.cyl([0,.343,0],.124,.122,.042,.014,glaze,satin);
   g.cyl([0,.383,0],.129,.127,.121,.012,lid,silk);
   ring(26,a=>g.cyl(rad(.128,a,.394),.007,.006,.083,.003,lid,{seg:6}));
   g.cyl([0,.492,0],.129,.119,.021,.008,glaze,silk);
   g.group([0,-.101,r*1.011],Z,()=>{
     g.ball(Z,[.124,.122,.018],lid,{seg:24});
     if(soy){
       stroke(g,t=>[-.069+.133*t,.028+.021*sin(PI*t),.013],t=>.016+.022*sin(PI*t),glaze,7,14);
       for(let i=-1;i<=1;i++)g.ball([.05*i,.038-.021*i*i,.025],[.024,.026,.012],wheat,{seg:10});
       g.ball([-.021,-.051,.017],[.022,.028,.012],china,{seg:14,rot:[0,0,-38]});
       g.ball([.034,-.034,.018],[.02,.027,.012],gold,{seg:14,rot:[0,0,21]})
     }else{
       stroke(g,t=>[.089*t-.041,-.081+.154*t,.02],.005,wheat,6,11);
       for(let i=0;i<3;i++)for(let s of [-1,1])g.ball([s*.019+i*.024-.029,-.034+i*.043-s*.015,.023],[.011,.029,.009],s===1?gold:china,{seg:12,rot:[0,0,s*-56-27]})
     }
   })
 }
 function dipper(g,sticky){
   const col=fade('#9c4f1c','#eeb265',-.113,.19,.063);
   g.cyl([0,-.091,0],.029,.021,.689,.016,'#bd7335',{seg:17,...silk});
   for(let i=-2;i<=2;i++){
     const r=.108-.008*i*i;
     g.cyl([0,i*.047-.026,0],r,r,.034,.016,col,{seg:31,...satin});
     if(sticky&&i<0)circle(g,r-.009,i*.047-.019,.013,'#ed8f13')
   }
   g.ball([0,.598,0],[.038,.055,.038],gold,{seg:19})
 }
 function sauceDots(g,id,r=.369,level=0){
   const paste=id==='beanpaste',broth=id==='broth';
   if(paste){
     const bed=(t)=>level+.011+.117*max(0,1-t*t)**.714;
     const radius=a=>r*(1+.077*sin(4*a)+.043*cos(7*a));
     const mound=(u,t)=>{
       const a=T*u,d=Math.max(0,sin(t*PI)),f=radius(a);
       const h=t<.5?level-.031+.04*d**3:bed(d);
       return [f*d*sin(a),h,f*d*cos(a)*.93]
     };
     g.add(skin(mound,48,36),Z,fade('#7b351f','#bb5a22',level-.009,.136,.19),{gloss:.444});
     grainSpiral(73,.906,0,(p,i,a)=>{
       const f=radius(a),d=hypot(p[0],p[2]);
       g.ball([p[0]*f,bed(d),p[2]*f*.93],[.025,.016,.033],i%3===0?'#83401c':i%3===1?'#d68132':'#b75720',{seg:11,rot:[5,i*51,12],...gloss})
     });return
   }
   for(let i=0;i<(broth?18:5);i++){
     const a=i*2.4,at=rad(r*(.19+.67*rnd(i)),a,level+.001);
     const radius=(broth?.006:.01)+rnd(83*i)*(broth?.044:.012);
     g.ball(at,[radius,broth?.004:.007,radius],broth?'#ffd776':id==='honey'?'#ffcf51':id==='soysauce'?'#b86739':'#fff6b8',{seg:14,...gloss})
   }
   if(broth)for(let i=0;i<4;i++){
     const at=rad(.097,i*2.4,level-.001);
     g.group(at,[-7,18,0],()=>circle(g,.026,.004,.007,i%2?'#739d32':'#b5c737'));
   }
 }
 function sauces(g,id,m){
   const honey=id==='honey',p=id==='beanpaste',corn=id==='cornstarch',soy=id==='soysauce';
   const col=({soysauce:'#54231b',ricevinegar:'#fedf88',broth:'#ebb348',beanpaste:'#913d20',honey:'#ee8f11',cornstarch:'#fffdf2'})[id];
   if(id==='broth'){
     if(m===2){
       for(let i of [-1,1]){
         loose(g,'broth',(i+1)/2,[.25*i,0,.088*i],Z,()=>{
           g.box(Z,[.47,.26,.681],.079,'#accfde',{seg:6});
           g.box([0,.055,0],[.487,.176,.691],.069,'#dff2ee',{seg:6});
           g.box([0,.12,0],[.437,.08,.638],.039,col,{seg:5,...gloss});
           for(let j=0;j<8;j++)g.ball([.149*cos(4.33*j),.161,.249*sin(83*j)],[.022,.004,.021],'#ffda7d',{seg:13})
         })
       }
       return
     }
     if(!m){
       g.lathe(Z,[[0,-.274],[.233,-.274],[.325,-.241],[.373,-.178],[.398,-.094],[.407,.083],[.389,.105],[.37,.107],[.369,.014],[0,-.166]],celadon,{seg:62,...silk});
       // Two open handles meet the outer wall. A complete torus would
       // leave two unwanted blue arcs showing through the stock.
       for(const s of [-1,1])stroke(g,t=>[s*(.395+.128*sin(PI*t)),.026+.018*sin(t*PI),.091*cos(t*PI)],t=>.025+.006*cos(t*PI)**6,'#74a5ab',13,23);
       circle(g,.403,.091,.013,china);

     }else cup(g,.415,'#f59965');
     g.group([0,m?.018:.044,0],Z,()=>{
       basin(g,col,m?.374:.372);
       sauceDots(g,id);
       if(!m)g.group([.136,.028,-.119],[1,-94,-4],()=>spoon(g,col,.264),.607)
     });return
   }
   if(corn){
     if(!m||m===2){
       cup(g,.455,'#77b0d0');
       if(!m){
         const bed=heaped(g,.455,.202,fade('#fce8c6','#fffefb',-.224,.447,.037));
         grainSpiral(103,.379,0,(p,i)=>g.ball(bed(p),.003+.014*rnd(i)**3,'#fff7dd',{seg:7}))
       }else{
         basin(g,col,.411);
         for(let r of [.228,.318,.382])circle(g,r,.001,.0048,'#eee4d0');
         stroke(g,t=>[.09+.318*t,-.064+.409*t,-.114-.111*t],.028,'#c88037',10,14)
       }
     }else{
       spoon(g);
       g.ball([.006,.051,0],[.173,.092,.141],col,{seg:32});
       grainSpiral(111,.148,0,(p,i)=>{
         const y=.051+.092*sqrt(max(0,1-(p[0]/.173)**2-(p[2]*.81/.141)**2));
         g.ball([p[0]+.006,y,p[2]*.81],.005+.011*rnd(i),i%2?'#ffefcc':col,{seg:7})
       })
     }
     return
   }
   if(!m&&(soy||id==='ricevinegar'))return bottle(g,soy);
   if(!m){
     const wall=honey?fade('#b95b05','#ffbb17',-.258,.532,.035):fade('#5c251c','#b0602e',-.31,.592,.083);
     const c=honey?'#f0952c':'#ad4731';
     g.lathe(Z,[[0,-.342],[.27,-.342],[.331,-.328],[.361,-.28],[.38,-.06],[.361,.132],[.33,.193],[.282,.247],[.281,.3],[.305,.316],[.276,.321],[.251,.32],[.25,.245],[0,.206]],wall,{seg:56,gloss:.418,sheen:.41});
     circle(g,.294,.301,.031,honey?'#ffda85':'#7a3828');
     circle(g,.326,-.318,.014,honey?'#ffbe4c':'#864728');
     g.cyl([0,.279,0],.269,.268,.017,.003,col,gloss);
     if(p)sauceDots(g,id,.222,.27);
     g.ball([0,-.052,.366],[.154,.139,.016],china,{seg:33});
     if(honey){

       for(let i=0;i<6;i++)g.cyl([sin(i*T/6)*.062,-.052+cos(i*T/6)*.062,.376],.034,.034,.013,.002,i%2?'#ffd54e':'#f5b020',{rot:[90,0,0],seg:6});
       g.group([.083,.31,.069],[25,0,-41],()=>dipper(g,true),.728);
       const line=t=>[.132+.05*sin(PI*t),.303-.328*t,.235+.12*sin(t*1.84)];
       stroke(g,line,t=>.03-.015*t+.012*sin(8*t),'#efa811',11,20,{gloss:.477});
       g.ball(line(1),[.037,.057,.029],'#e49c09',gloss)
     }else{
       g.ball([-.052,-.059,.385],[.045,.071,.019],c,{seg:17,rot:[0,0,28]});
       g.ball([.052,-.043,.385],[.039,.051,.019],gold,{seg:17,rot:[0,0,-35]});
       for(let i=0;i<2;i++)circle(g,.291,.208+i*.024,.016,'#e5bd79')
     }
     return
   }
   if(honey){
     if(m===1){
       g.group([-.043,.163,0],[0,13,57],()=>dipper(g,true),.862);
       stroke(g,t=>[-.005+.117*(1-t)**4,.122-.376*t,.016],t=>.019+.052*(1-t)**8+.022*t**7,col,11,19,{gloss:.527});
       pod(g,[-.004,-.282,.016],[.073,.105,.073],fade('#bc6412','#ffbf22',-.077,.168),{taper:-.281,gloss:.517});
     }else{
       dish(g,.489,-.021);
       saucerPool(g,'#ffc731',.242,.489,-.021,.005);
       stroke(g,t=>rad(.219*(1-.731*t),16*PI*t,.029+.126*t),.027,col,8,139,{gloss:.528});
       stroke(g,t=>[.057*cos(PI*t),.163+.314*t,.006],t=>.024-.01*sin(t*PI),col,9,17);
       g.group([-.031,.49,.025],[0,-5,-67],()=>dipper(g,true),.672)
     }
     return
   }
   if(p&&m===1){
     dish(g,.441,-.036,celadon);
     sauceDots(g,id,.327,-.004)
   }else if(m===1||p){
     dish(g,.513,-.036,soy?'#708cb7':p?'#98af67':'#79c6d2');
     saucerPool(g,p?'#c57231':col,.419,.513,-.036);
     sauceDots(g,p?'beanpaste':id,p?.251:.375,0);
     if(p)g.group([.126,.061,.038],[-6,124,-24],()=>spoon(g,'#8a441c',.06),.519)
   }else{
     loose(g,id,0,[.038,0,0],[-4,-14,0],()=>{
       spoon(g,col);sauceDots(g,id,.131,.024)
     });
     for(let j=0;j<3;j++){
       const r=[.057,.022,.014][j];
       loose(g,id,j+1,[[.312,0,.061],[.264,0,.144],[.342,0,-.026]][j],Z,()=>{
         pod(g,Z,[r,.56*r,.91*r],col,{taper:-.184,power:.787,seg:21,rows:14,gloss:.593})
       })
     }
   }
 }

 // Shellfish. Joint axes follow the tangent of the tail so that the
 // overlapping shell bands stay perpendicular to the curved body.
 function shrimp(g,m){
   const raw=m===0;
   const center=t=>rad(.303,(-.51+.766*t)*PI,.03*sin(t*PI));
   const yaw=t=>(-.51+.766*t)*180+90;
   const tail=()=>{
     const rings=raw?6:8;
     for(let j=0;j<rings;j++){
       const t=(j+.5)/rings,r=.114-.073*t*t;
       const at=center(t);
       g.group(at,[0,yaw(t),0],()=>{
         const fn=pod(g,Z,[r,.858*r,raw?.098:.085],raw?fade('#c3ddc5','#6c968f',-.09,.158,.091):fade('#e8b6a0','#fff1de',-.087,.152,.032),{power:.692,taper:-.12,ribs:3,ridge:.021,gloss:.408,seg:26,rows:14});
         if(raw){
           stroke(g,t=>fn(1.18+.28*sin(PI*t),.11+t*.785),.0051,'#628680',6,14);
           stroke(g,t=>fn(5.06-.28*sin(PI*t),.11+t*.785),.0051,'#577c73',6,14);
           for(let s of [-1,1]){
             stroke(g,t=>[s*r*(.48+.494*t),-r*(.486+.778*t),.09*t],x=>.009-.006*x,'#f59f69',6,7);
             for(let k=0;k<6;k++)g.ball(fn(s*(.756+k*.291),.53+.239*cos(j*12+k*21)),.0048,'#496964',{seg:6})
           }
         }else{
           for(let s of [-1,1])stroke(g,t=>fn(s*1.4,.27+.536*t),.005,s>0?'#ffbe99':'#fff9e4',5,9)
         }
       })
     }
     if(m!==2)g.group(center(1),[0,yaw(1),0],()=>{
       for(let j=-1;j<=1;j++){
         g.group([j*.045,.001,.068],[79,27*j,0],()=>{
           const tail=pod(g,Z,[.037,.116,.019],fade('#719f9a','#f19265',-.069,.12),{power:.746,taper:.386,seg:21,rows:12,gloss:.33});
           for(const a of [0,-.58,.58,PI])stroke(g,t=>tail(a,.135+t*.756),t=>.0019+.0008*sin(PI*t),'#f9c697',5,15)
         })
       }
     });
     if(m===2){
       stroke(g,t=>center(t).map((p,i)=>i===1?p+.084-.054*t*t:p),t=>.009*(1.23-.53*t),'#d4917c',7,36);
       for(let s of [-1,1])stroke(g,t=>V.add(center(t),rad(.01*s,(-.51+.766*t)*PI,.089-.054*t*t)),.007,'#fff6da',6,32)
     }
   };
   g.group(Z,[14,-36,0],()=>{
     tail();
     if(!raw)return;
     g.group(center(0),[0,yaw(0),0],()=>{
       // The carapace grows along the first abdominal segment's tangent.
       // The paired eye stalks, rostrum and walking legs all start inside
       // that shell. A lateral angle used to reveal a gap behind the eyes.
       const shell=palette('#f2c598','#609990');
       g.group([0,.004,-.132],[90,0,0],()=>{
         const head=pod(g,Z,[.116,.205,.107],(p,n,l)=>{
           const back=.5-l[2]*4.59;
           return shell(.366+.53*back+.067*cos(22*l[1]-33*l[0]))
         },{seg:44,rows:27,taper:.158,power:.8,bend:-.007,gloss:.46,sheen:.34});
         for(const s of [-1,1]){
           // Fine grooves and mottling are sampled from the outer surface,
           // including the changes of taper at the front of the head.
           stroke(g,t=>head(PI+s*(.078+1.93*t),.59+.107*t+.035*sin(5.2*t)),
             t=>.002+.0019*sin(PI*t),'#65918a',6,22);
           stroke(g,t=>head(PI+s*(.088+1.91*t),.606+.109*t+.035*sin(5.2*t)),
             t=>.002+.002*sin(PI*t),'#aed2b8',6,22);
           stroke(g,t=>head(PI+s*(.976+.373*sin(2.96*t)),.172+.39*t),
             t=>.002+.0018*sin(PI*t),'#95bc9e',6,16);
           for(let j=0;j<38;j++){
             const l=.236+.389*rnd(47*j+3),a=PI+s*(.341+1.578*rnd(j*59+7));
             g.ball(head(a,l),.00195+.00235*rnd(j+3),j%3?'#4e807b':'#edd38a',{seg:6})
           }
         }
       });
       const spine=t=>[0,.067+.033*t-.016*sin(PI*t),-.205-.265*t];
       stroke(g,spine,t=>.026-.024*t,'#699389',9,19);
       for(let i=0;i<5;i++){
         const t=.173+i*.131,root=spine(t);
         g.cap(root,V.add(root,[0,.044-.0043*i,-.032]),.011-.001*i,.0016,'#84aa97',{seg:7})
       }
       for(const side of [-1,1]){
         const eye=[side*.077,.045,-.305];
         g.cap([side*.041,.012,-.249],eye,.026,.014,'#85aba3',{seg:12});
         g.ball(eye,.025,coal,{seg:21,gloss:.77});
         g.ball(V.add(eye,[side*.007,.018,-.013]),.0062,china,{seg:9});
         const origin=[side*.043,-.014,-.273];
         g.cap(origin,[side*.061,-.013,-.341],.021,.009,'#c4b78b',{seg:10});
         stroke(g,t=>[side*(.059+.147*sin(2.72*t)),-.013+.064*sin(3.5*t)+.041*t,-.323-.305*t-.023*sin(PI*t)],
           t=>.0074-.0063*t,'#df8756',7,34);
         stroke(g,t=>[side*(.043+.063*t),-.018-.034*sin(3.3*t),-.261-.218*t],
           t=>.0069-.0058*t,'#f9b574',7,22);
         for(let i=0;i<5;i++){
           const d=(i-2)*.019,z=-.015-.046*i;
           const joint=[side*(.118+.003*i),-.079,z-d];
           const knee=[side*(.133+.003*i),-.127-.006*i,z-.043-d];
           g.tube([[side*.037,-.032,z],joint,knee,[side*.105,-.161-.002*i,z-.075-1.39*d]],
             t=>.011-.0092*t,'#f1af6b',{sm:3,seg:7,...satin});
           g.ball(joint,.0106,'#e19556',{seg:7})
         }
       }
     })
   })
 }
 const coal='#263238';
 function scallopShell(g,up=false){
   // Rounded ribs radiate from a narrow hinge, with a lighter inner lip.
   g.group(Z,up?[-116,0,0]:Z,()=>{
     function point(a,t){
       const v=-cos(t*PI),w=sin(t*PI),r=.983+.044*cos(17*a),rr=pow(w,.95)*r;
       return [.387*rr*sin(a)*(1+.163*cos(a)),.124*v+.022*rr*cos(17*a)+.018*rr*cos(a),.355*rr*cos(a)+.333]
     }
     const c=palette('#bf523a','#ffa460');
     g.add(skin((a,t)=>point(T*a,t),136,21),Z,(p,n,l)=>up||n[1]<-.089?mixPearl(.48+.446*sin(16*l[0]+14*l[2])):c(.47+1.5*l[1]+.191*cos(17*Math.atan2(l[0],l[2]-.333))),silk);
     ring(17,(a,i)=>{
       if(!up)stroke(g,t=>point(a,.508+.476*t),t=>.0088*(1.05-.75*t),i%2?'#ffd89c':'#ffe4b9',6,16);
       else stroke(g,t=>point(a,.43-.328*t),.0048,'#ecc698',6,16)
     });
     g.box([0,-.01,.014],[.31,.097,.124],.036,'#f1965e',satin)
   })
 }
 const mixPearl=palette('#b3cccc','#ffe7c8');
 function shell(g,id,m){
   const pearl=id==='scallop';
   const mollusk=()=>{
     if(pearl){
       g.cyl(Z,.153,.141,.174,.044,fade('#edb884','#fff5cf',0,.183),{seg:41,...silk});
       for(let i=0;i<21;i++){
         const a=i*T/21;
         stroke(g,t=>rad(.145-.007*t+.004*sin(PI*t),a,.026+.121*t),.0026,i%4?'#ffebcd':'#e4b18a',5,8)
       }
       g.ball([0,.17,0],[.109,.009,.1],'#ffe6b6',{seg:29,...silk});return
     }
     const meat=pod(g,[0,.04,0],[.32,.141,.207],fade('#b96528','#ecba63',-.101,.191,.08),{ribs:4,ridge:.086,power:.664,tilt:.036,seg:42,rows:20,gloss:.476});
     stroke(g,t=>meat(T*t,.376),.028,'#705039',7,45);
     for(let i=0;i<39;i++){
       const a=T*i/39;
       g.ball(meat(a,.356),[.028,.021,.017],'#956040',{rot:[0,360*i/39,0],seg:9})
     }
   };
   if(m===2){
     if(pearl)ring(4,(a,i)=>loose(g,id,i,rad(.241,a,0),[i,33*i,0],mollusk));
     else for(let j=0;j<5;j++)loose(g,id,j,[(j-2)*.231,0,.023*j],[0,3*j-6,-17],()=>{
       pod(g,Z,[.079,.11,.236],fade('#b77744','#ffce78',-.12,.182),{power:.678,ribs:4,ridge:.057});
       g.ball([0,.071,0],[.056,.034,.208],'#ffe6a7',{seg:18})
     });
     return
   }
   if(pearl){
     if(m===0){
       g.group([0,0,-.334],[-22,0,0],()=>scallopShell(g));
     }else{
       g.group([0,-.112,-.19],[-4,0,0],()=>{
         g.group(Z,[0,0,180],()=>scallopShell(g));
         scallopShell(g,true)
       });
       g.group([.025,.039,.171],Z,mollusk,1.12);
       stroke(g,t=>rad(.219,-1.75+.92*PI*t,.074,.1).map((x,i)=>i===2?x+.174:x),t=>.058*(1.06-.67*t),'#f68545',10,27)
     }
   }else{
     const conch=()=>{
       const colors=palette('#2b7567','#c69f60');
       const f=pod(g,Z,[.437,.206,.321],(p,n,l)=>n[1]<-.48?mixPearl(.512+.329*sin(l[0]*33-16*l[2])):colors(.49+.235*sin(l[0]*68+3*cos(25*l[2]))+.274*sin(51*l[2]+.814*cos(21*l[0]))),{power:.712,ribs:9,ridge:.046,tilt:-.096,gloss:.298,seg:89,rows:37});
       for(let j=0;j<7;j++){
         const a=.312+.325*j;
         const b=f(a,.682+.028*sin(a*2));
         g.ball(b,.032,'#f2d17d',{seg:12});
         g.ball(V.add(b,[.004,.012,.009]),.026,coal,{seg:10});
       }
       for(let j=0;j<6;j++)stroke(g,t=>f(T*t,.42+.046*j+.014*sin(9*T*t)),.0051,j%2?'#cdc476':'#89aa74',5,69);
     };
     if(!m)conch();
     else{
       g.group(Z,[0,0,180],conch);
       g.group([.044,.158,0],Z,mollusk)
     }
   }
 }
 function crab(g,m){
   const accent='#f3904b',red='#d84c26';
   if(m===2){
     // Flakes are individual, curved pieces with long parallel fibres.
     // Their contact heights are solved on the finished porcelain surface.
     loose(g,'crab',0,Z,Z,()=>dish(g,.48,0,'#74bdd2'));
     grainSpiral(42,.327,0,(p,i,a)=>{
       const angle=a/DEG+49*cos(72*i),k=rnd(39+i),l=.067+.063*k;
       const tone=palette('#eea882','#fff7dc');
       loose(g,'crab',i+1,p,[4.321*sin(i),angle,8.52*cos(i)],()=>{
         const f=(u,t)=>{
           const a=T*u,b=sin(t*PI),h=Math.max(0,b)**.539;
           const r=(.031+.008*k)*h*(.67+.531*t+.075*sin(5*a+t*3)+.023*cos(t*27));
           return [r*sin(a)+b*.027*cos(i),.012*b-r*cos(a)*.72,l*(t*2-1)]
         };
         g.add(skin(f,22,14),Z,(P,N,L)=>tone(.749+.214*cos(227*L[0]+1.5*sin(15*L[2]))-.619*L[2]),{gloss:.269,sheen:.397});
         const n=2+i%4;
         for(let j=0;j<n;j++){
           const stripe=j===0&&i%3===1,c=stripe?red:j%2?'#fff8df':'#f3c8a3';
           stroke(g,t=>f(.389+.262*j/n+.018*sin(t*4.149+i),.077+t*.864),
             t=>.00065+(stripe?.006:.0019)*sin(PI*t),c,6,13,{gloss:.38})
         }
       })
     });return
   }
   const outer=m===1?'#a3572f':red;
   const f=pod(g,Z,[.371,.15,.267],fade('#a63722',m===1?'#d58a42':'#fd6930',-.121,.271,.075),{power:.739,ribs:8,ridge:.044,gloss:.427,seg:51,rows:29});
   for(let j=0;j<14;j++){
     const a=T*j/14;
     pod(g,f(a,.487),[.039,.029,.053],outer,{taper:-.011,power:.839,seg:14,rows:8,rot:[0,a*180/PI,0],gloss:.239});
   }
   for(let side of [-1,1]){
     for(let i=0;i<3;i++){
       stroke(g,t=>f(side*(.51+.48*i+.31*sin(t*PI)),.617+.242*t),t=>.004+.007*sin(t*PI),i%2?'#c23f24':'#f79945',6,12);
       for(let j=0;j<5;j++)g.ball(f(side*(.32+.48*i+.13*sin(j)),.565+j*.053),.012,accent,{seg:9})
     }
     if(m===1)continue;
     for(let i=0;i<4;i++){
       const v=i-1.5,elbow=[side*(.487+.025*cos(i)),-.018,v*.139];
       const c0=[side*(.163-.012*i),-.034,.088*v];
       stroke(g,t=>V.lerp(c0,elbow,t),t=>.031+.016*sin(PI*t),red,9,9);
       g.ball(elbow,.039,accent,{seg:13});
       stroke(g,t=>V.lerp(elbow,[side*(.651-.067*abs(v)),-.148,.278*v],t).map((x,i)=>i===1?x+.085*sin(PI*t):x),t=>.041-.036*t+.014*sin(PI*t),red,9,14)
     }
     const claw=[.414*side,.031,.334];
     stroke(g,t=>V.lerp([.171*side,-.03,.086],claw,t),.064,accent,9,14);
     pod(g,claw,[.134,.084,.113],red,{gloss:.371,seg:21,rows:12,ribs:3,ridge:.077});
     for(let j of [-1,1]){
       stroke(g,t=>[side*(.413-.145*t+.013*sin(PI*t)),.042+.023*t,.355+j*(.046+.022*sin(PI*t))+.134*t],t=>.057-.052*t,fade('#bf351c','#ea702d',0,.19,.165),11,18)
     }
     g.ball([.127*side,.057,.236],[.031,.031,.026],coal,{seg:14,...gloss});
     g.ball([.123*side,.078,.251],.009,china,{seg:8})
   }
 }

 // Fish scales are baked onto the actual curved flank. Their parameters
 // are shared with the cheek, operculum and fin attachment curves.
 function fish(g,id,m){
   const head=id==='fishhead';
   const eye=(p,s,r)=>{
     g.group(p,Z,()=>{
       for(const [d,w,c]of [[0,1,'#5b5644'],[.014,.871,'#e4ba64'],[.024,.718,'#233541']]){
         g.ball([0,0,s*d],[w*r,w*r,.262*r],c,{seg:21,...gloss})
       }
       g.ball([-.257*r,.241*r,s*(.024+r*.214)],r*.194,china,{seg:10})
     })
   };
   // A longitudinal skin avoids stretching a sphere into a blunt head.
   // Keep markings, mouth corners, eyes and fins on its changing profile.
   function silverHead(){
     const shade=palette(m===2?'#fff3ce':'#fff0cc',m===2?'#899791':'#375767');
     const point=(a,t)=>{
       const u=Math.min(1,t/.87),h=-sin(a),z=cos(a);
       const flare=pow(sin(u*1.891),.581),r=flare*(1-.019*cos(a*3))*(t>.87?sqrt(max(0,1-((t-.87)/.13)**2)):1);
       const maxDepth=.053+.171*pow(u,.439);
       const x=-.389+.625*u+.026*h*r+.021*sin(u*3.6)*h*h*r+(t>.87?.041*sin((t-.87)*12.08):0);
       return [x,-.017-.022*sin(PI*u)+.286*h*r,maxDepth*z*r]
     };
     const surface=(s,a,t)=>point(s>0?a:-PI-a,t);
     g.add(skin((u,t)=>point(T*u,t),68,70),Z,(p,n,l)=>{
       if(l[0]>.187&&n[0]>.859)return '#f3d4ac';
       const v=l[1]*2.09+.59+.043*cos(l[0]*49+7*l[2])+.037*sin(41*l[2]-15*l[1]);
       return shade(v)
     },{gloss:.43,sheen:.38});
     for(const s of [-1,1]){
       const f=(a,t)=>surface(s,a,t);
       for(let j=-3;j<=3;j++)for(let i=0;i<4;i++){
         const k=.659+.061*i+(j%2?.027:0);
         if(k>.857)continue;
         stroke(g,u=>f((j+u-.5)*.213,k+.032*sin(PI*u)),.0029,j<0?'#859d98':'#e7d7af',6,9)
       }
       // Layers of the operculum and the light edge below each gill.
       for(let i=0;i<3;i++)stroke(g,t=>f(-.775+1.78*t,.473+.139*sin(t*PI)-.036*i-.069*t*t),t=>(i===0?.012:.006)*(.2+.8*sin(PI*t)),['#385262','#ffdf95','#859888'][i],8,26);
       const normal=(a,t)=>{
         const u=V.sub(f(a+.001,t),f(a-.001,t)),v=V.sub(f(a,t+.001),f(a,t-.001));
         return V.mul(V.norm(V.cross(u,v)),s)
       };
       // Pigment spots are flush with the curved cheek. A slightly raised
       // lens is inset into the gold rim of the iris.
       for(let j=0;j<31;j++){
         const a=.224*cos(j*2.371)-.414,t=.406+.129*sin(j*4.69);
         const q=Q.from([0,0,1],normal(a,t));
         const r=j%3?.0047:.0084;
         g.ball(f(a,t),[r*.89,r,.00156],j%4?'#658486':'#82947e',{seg:12,q,gloss:.27})
       }
       {
         const p=f(.134,.319),n=normal(.134,.319),q=Q.from([0,0,1],n);
         const add=(a,sz,c,o)=>g.ball(V.add(p,Q.rot(q,a)),sz,c,{q,...o});
         add([0,0,-.002],[.056,.055,.017],'#64726a',{seg:42,gloss:.422});
         add([0,0,.006],[.05,.05,.017],fade('#d9a152','#ffe297',-.047,.086,.065),{seg:46,gloss:.413});
         add([-.003*s,0,.015],[.036,.036,.018],fade('#4c6166','#203141',-.036,.063),{seg:44,gloss:.576});
         add([-.016*s,.012,.0304],[.007,.007,.0024],china,{seg:23,gloss:.472});
         add([.011*s,-.009,.0308],[.003,.003,.0016],china,{seg:16})
       }
       const na=normal(-.354,.113);
       g.ball(f(-.354,.113),[.013,.007,.002],'#536065',{seg:20,q:Q.from([0,0,1],na)});
       stroke(g,t=>f(.20+.161*t,.006+.176*t),t=>.011-.007*t,'#665742',11,22);
       stroke(g,t=>f(.331+.163*t,.008+.164*t),t=>.015-.014*t,'#e5ba8a',15,21);
       // The translucent-looking pectoral fin is one two-sided, fluted
       // membrane. Eight raised fin rays follow it from base to outer lip.
       const membrane=(v,t)=>{
         const u=.5-.5*s*sin(T*v),j=u*2-1;
         const p=f(.421-.087*j,.536+.008*j);
         const edge=.235-.046*j*j-.014*j+.006*cos(23*u);
         const tip=[edge,-.117+.051*j+.009*cos(j*1.6),s*(.216+.008*cos(j*3))];
         const q=V.lerp(p,tip,t);
         q[1]-=.014*sin(PI*t)+.009*t*t;
         const surface=.0126*cos(v*T)*max(0,sin(PI*t))**.58;
         q[2]+=s*(.027*sin(PI*t)+surface+.0024*sin(8*T*u)*t);
         return q
       };
       g.add(skin(membrane,76,25),Z,fade('#bc8c52','#ffe7a1',-.189,.143,.208),silk);
       for(let i=0;i<8;i++){
         const u=(i+.67)/8.27,v=Math.asin((1-2*u)*s)/T;
         stroke(g,t=>membrane(v,.014+t*.944),t=>.0021+.0013*sin(PI*t),i%3?'#d99a56':'#bd884e',6,17)
       }
     }
     g.ball([-.381,-.031,0],[.021,.018,.048],'#e2ba89',{seg:16});
     if(m===2){
       // Project every aromatic onto the upper surface of the head.
       const bed=(u,v)=>point(-1.57+v*1.07,.535+.298*u);
       grainSpiral(64,1,.027,(p,i)=>{
         const pos=bed(p[0],p[2]);pos[1]+=.008+p[1];
         g.box(pos,[.052,.033,.047],.012,i%4?'#d5361c':'#ff7323',{seg:2,rot:[i*7,i*29,4],...gloss})
       });
       for(let i=0;i<8;i++){
          stroke(g,t=>{
            const q=bed(-.674+t*1.342,(i-3.5)*.133+.092*sin(i+4*t));
            q[1]+=.058+.014*sin(PI*t);
            return q
          },.008,i%3?'#ffe288':'#56a24b',7,14)
       }
     }
     if(m===1){
       // Expose the pale rim and concentric flesh bands in the study view.
       const rim=(a,r)=>{
         const p=point(a,.87+.13*sqrt(1-r*r));
         return [p[0]+.0005,p[1],p[2]]
       };
       for(let i=0;i<4;i++)stroke(g,t=>rim(T*t,.895-.214*i),.0055,i%2?'#fbe5bc':'#d59872',6,45);
       g.ball([.28,-.017,0],[.016,.038,.04],bone,{seg:16})
     }
   }
   function side(){
     if(head)return silverHead();
     const ramp=palette('#f6e9b9','#adad68'),dark=palette('#adad68','#3b5f58');
     const ease=(u,a,b)=>{const v=min(1,max(0,(u-a)/(b-a)));return v*v*(3-2*v)};
     // One continuous body loft from the lips to the caudal peduncle.
     // Rings narrow before the fork. The scales and fins share this basis.
     const profile=(a,u)=>{
       const t=min(1,max(0,u)),c=-sin(a),w=cos(a);
       const r=pow(max(0,sin(PI*t)),.574)*(1+.171*(.4-t))*(1-.5*ease(t,.596,.95))+
         .252*ease(t,.746,.954);
       const mask=t>.958?sqrt(max(0,1-((t-.958)/.042)**2)):1;
       const y=-.027+.029*sin(t*PI)+.019*t;
       return [-.486+.893*t,y+.193*c*r*mask*(1+.032*c),.131*w*r*mask*(1+.093*cos(2*a))];
     };
     const f=(s,a,t)=>profile(s>0?a:PI-a,t);
     g.add(skin((u,t)=>profile(T*u,t),72,110),Z,(P,N,L)=>{
       const k=L[1]*3.15+.035*sin(17*L[0]+11*L[2])+.034*cos(L[1]*83+21*L[0]);
       return k<0?ramp(1+k*1.46):dark(k*1.48)
     },{gloss:.384,sheen:.54});
     // Model both sides of each fin. Thin raised rays follow the membrane
     // so that rays stay attached near the curved ends and along the fork.
     const fan=(at,direction,depth,count,colors,shade,sides=[1,-1])=>{
       const sample=(s,t)=>{
         const u=.5+.5*sin(T*s),p=at(u,t);
         p[2]+=direction*depth*cos(T*s)*max(0,sin(PI*t))**.49;
         return p
       };
       g.add(skin(sample,72,16),Z,colors,{gloss:.279,sheen:.31});
       for(const sign of sides)for(let j=0;j<count;j++){
         const u=(j+.633)/(count+.32),a=Math.asin(2*u-1);
         const s=(sign===direction?a:PI-a)/T;
         stroke(g,t=>sample(s,.069+t*.87),t=>.0011+.00158*sin(PI*t),shade,5,12)
       }
     };
     const finCol=fade('#b56133','#efa53f',-.06,.19,.134);
     fan((u,t)=>{
       const y=u*2-1,w=.065+.139*t;
       const x=.288+.209*t+t*(.121*abs(y)**1.35-.058*abs(y)**8);
       return [x,(w-.011*t*cos(u*PI*16))*y-.008,.017*sin(PI*t)]
     },-1,.026,16,fade('#c15a2c','#eea442',-.174,.357,.234),'#975127');
     fan((u,t)=>{
       const x=-.149+.401*u+t*(.059+.024*cos(u*PI*2));
       const y=.113-.064*u+.008*cos(PI*u)+t*(.115-.028*u+.088*(1-u)**9+.021*sin(u*PI));
       return [x,y,.011*sin(u*PI)*t]
     },1,.022,13,fade('#e29933','#74442e',.172,.133,.097),'#c68e53');
     fan((u,t)=>[.079+.131*u+(.116+.029*sin(u*PI))*t,-.087+.033*u-t*(.116-.038*u+.014*sin(PI*u)),0],-1,.016,6,finCol,'#9c552f');
     for(const s of [-1,1]){
       // Set short, overlapping gold crescents along the flanks. Each row
       // is offset a half-scale from the next and narrows with the tail.
       for(let j=-5;j<=5;j++){
         const count=13-Math.floor(abs(j)*1.09),q=.205*j;
         for(let i=0;i<count;i++){
           const u=.302+i*.048+(j%2?.023:0);
           const col=j>1?'#fff3c6':j<-1?'#a4b590':'#dfd49b';
           stroke(g,b=>f(s,q+.213*(b-.5),u+.025*sin(PI*b)),
             b=>.001+.0012*sin(PI*b),col,5,9)
         }
       }
       for(let i=0;i<12;i++)g.ball(f(s,.104,.288+i*.05),.0033,'#637762',{seg:7});
       for(let i=0;i<2;i++)stroke(g,t=>f(s,-.854+1.847*t,.226+.055*sin(t*PI)-.028*t*t-i*.017),t=>.002+.005*sin(t*PI),i?'#fce0a2':'#86774a',7,21);
       eye(f(s,-.306,.134),s,.034);
       g.ball(f(s,-.474,.058),[.009,.006,.007],'#73523f',{seg:11});
       const start=f(s,.236,.03);
       stroke(g,u=>V.add(start,[.047*u*u-.029*sin(PI*u),-.032*sin(2*u),s*(.076*u+.014*sin(u*PI))]),u=>.008-.006*u,'#c18a40',7,11);
       fan((u,t)=>{
         const p=f(s,.244+.421*u,.273);
         return [p[0]-.013+t*(.166-.053*u+.061*sin(PI*u)),p[1]-.046*t-.028*t*u-.026*t*sin(PI*u),p[2]+s*(-.014+.057*t+.012*sin(PI*t))]
       },1,.013,8,finCol,'#a96534',[s]);
       fan((u,t)=>{
         const p=f(s,1.031+.37*u,.524-.074*u);
         return [p[0]+t*(.091+.012*sin(PI*u)),p[1]+.023-t*(.059+.041*u+.009*sin(PI*u)),s*(abs(p[2])+.066*t)]
       },1,.012,5,finCol,'#b86b3d',[s])
     }
     for(const lower of [0,1]){
       stroke(g,t=>[-.491+.032*(t*2-1)**2,-.025-lower*.018-.007*sin(t*PI),.046*(2*t-1)],t=>.006+.006*sin(PI*t),lower?'#c78750':'#e6af74',11,17)
     }
   }
   if(m!==2)return g.group(Z,head?[0,m===1?-7:1,m===1?5:3]:[-3,m===1?31:4,m===1?-24:9],side);
   if(head){
      loose(g,id,0,Z,Z,()=>dish(g,.551,0,'#87aaca'));
      loose(g,id,1,[0,0,-.023],[-14,-5,-2],side,1.034);
      return
   }
   // Low, stable arrangement of carp steaks. The underside and upper face
   // share a profile with the scaled skin; turning it over exposes the bone.
   const silver=palette('#d3c79c','#3e5862'),muscle=palette('#e99078','#ffe2c7');
   const cuts=[[-.282,-.172,16,1.04],[.244,-.167,-17,1.0],[.044,.303,56,.899]];
   for(const [j,[x,z,yaw,size]]of cuts.entries())g.group([x,.00832*size,z],[0,yaw,0],()=>{
     const high=.179-.008*j,W=.189,D=.261;
     function skinPoint(a,t){
       const k=1-.033*(1-cos(T*t))-.048*t;
       const v=cos(a),u=sin(a);
       return [W*u*k*(1-.134*v-.013*cos(6*a)),high*t,D*v*(1-.01*j)*k]
     }
     function fleshPoint(a,r,top){
       const p=skinPoint(a,top);
       const h=top?high:0;
       return [r*p[0],h,r*p[2]-(1-r)*.041]
     }
     g.add(skin((u,t)=>skinPoint(u*T,t),84,18),Z,(P,N,L)=>silver(.485-.504*L[2]/D+.053*cos(L[1]*143+19*L[2])),{gloss:.524,sheen:.407});
     for(let m=0;m<4;m++)for(let k=0;k<26;k++){
       const a=(k+.5*(m%2))*T/26,t=(m+.37)/4;
       const col=silver(.544-.363*cos(a)+.147*sin(k*7+19*m));
       const f=(u,v)=>skinPoint(a+.108*(u*2-1),t+.113*sin(u*PI)*v);
       const ridge=(u,v)=>{
         const p=f(u,v),r=.037*sin(PI*u)*sin(PI*pow(max(v,0),1.63))-.0054;
         return [p[0]*(1+r),p[1],p[2]*(1+r)]
       };
       g.add(skin(ridge,7,4),Z,col,{gloss:.586,sheen:.34})
     }
     for(const top of [0,1]){
       const dir=top?1:-1,level=top?high:0;
       g.add(skin((u,t)=>fleshPoint(T*u,top?1-t:t,top),84,19),Z,(P,N,[a,b,c])=>{
         const u=hypot(a/W,(c+.041)/D);
         if(u>1.072||abs(c)>.226)return silver(.242-.37*c/D);
         return muscle(.408+.142*sin(26*u+.79*sin(a*24))+(.261+.126*cos(a*18))*cos(c*16+7*a))
       },{gloss:.45,sheen:.322});
       const at=(a,r,b=0)=>V.add(fleshPoint(a,r,top),[0,dir*b,0]);
       stroke(g,t=>at(T*t,.959),.0054,fat,6,76);
       for(const side of [1,-1]){
         for(let k=0;k<4;k++){
           const r=.308+.181*k;
           stroke(g,t=>{
             const a=.163+2.858*t,u=r-.117*sin(PI*t)+.042*cos(T*t+1);
             return at(a*side,u,.0007)
           },t=>.0024+.0026*sin(PI*t),k===3?'#f5c0a3':fat,5,18,silk)
         }
         // Axial fan and the narrow strip of darker muscle at the skin.
         stroke(g,t=>at(side*(1.397+.062*sin(8*t)),.093+.848*t),t=>.0028+.0058*t,'#c86362',6,18);
         for(let k=0;k<4;k++){
           stroke(g,t=>at(side*(.472+k*.46+.251*sin(PI*t)),.116+.295*t),t=>.0041-.0028*t,bone,5,11)
         }
       }
       const center=[0,level,-.041];
       g.ball(center,[.032,.006,.035],bone,{seg:22});
       g.ball([0,level+dir*.005,-.041],[.018,.003,.016],'#d29274',{seg:16});
       circle(g,.021,level+dir*.005,.0034,boneEdge,0,-.041,1.042)
     }
   },size)
 }

 function build(g,id,m=0){
   if(!has(id)||![0,1,2].includes(m))throw Error('Unknown kitchen study '+id);
   if(meats.includes(id))return meat(g,id,m);
   switch(id){
     case 'knuckle':case 'trotter':case 'soupbone':return boneCuts(g,id,m);
     case 'lamb':return lamb(g,m);
     case 'mince':return mince(g,m);
     case 'tendon':return tendon(g,m);
     case 'wings':case 'chicken':return poultry(g,id,m);
     case 'ginger':return ginger(g,m);
     case 'rosemary':return rosemary(g,m);
     case 'welsh':return leek(g,m);
     case 'anise':return star(g,m);
     case 'glassnoodles':return noodles(g,m);
     case 'blackpepper':case 'sesame':case 'sticky':return grains(g,id,m);
     case 'rockcandy':case 'salt':return crystal(g,id,m);
     case 'cornstarch':case 'beanpaste':case 'soysauce':case 'ricevinegar':case 'broth':case 'honey':return sauces(g,id,m);
     case 'prawn':return shrimp(g,m);
     case 'scallop':case 'abalone':return shell(g,id,m);
     case 'crab':return crab(g,m);
     case 'carp':case 'fishhead':return fish(g,id,m)
   }
 }
 return {build,pose,has}
})();
