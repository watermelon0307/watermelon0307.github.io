'use strict';
/* A virtual cooking bench. A performance is determined by the selected products
   and technique. No recipe text, prices, health data or stock lots are stored
   in the scene, playlist or shareable route. */
const BluuCounter=window.BluuCounter=(()=>{
 const book=BluuTheaterBook,cache=new Map();
 const cool=id=>Pantry.get(id)?.cat==='水果'||'lettuce arugula tomato bell cucumber onion carrot egg milk cheese bread mint honey sesame lemon'.split(' ').includes(id);
 const methods={
   stew:{n:'燉煮',name:'暖暖湯鍋',en:'Soup pot',time:58,room:'cloud',tool:'spoon',plate:'bowl',color:'#ebac48',icon:'pot',
     heat:'row 食材依序落進湯鍋/stir 木匙繞圈，湯面泛起漣漪|cover 輕輕蓋上鍋蓋/lapse 蒸氣沿著鍋緣升起',serve:'ladle 分次舀入小碗/spin 湯碗轉一圈',end:'smell 閉眼聞聞香氣，再嚐一口'},
   wok:{n:'快炒',name:'彩色小炒',en:'Wok toss',time:48,room:'peach',tool:'shovel',plate:'jade',color:'#d28239',icon:'spark',
     heat:'place 分批把食材放進炒鍋/stirfry 輕輕翻炒/toss 翻起一個小弧線|bubble 小泡泡沿著鍋邊聚集/peek 布嚕踮起腳看一看',serve:'slide 把食材滑進青瓷盤/stack 擺出高低層次',end:'stars 布嚕嚐一口，眼睛亮了起來'},
   steam:{n:'蒸籠',name:'竹籠蒸盤',en:'Bamboo steamer',time:52,room:'pond',tool:'chop',plate:'blue',color:'#be8954',icon:'turntable',
     heat:'row 把小份食材排進蒸籠/steam 蓋上編織竹蓋|puff 開蓋時飄出一朵雲/peek 歪頭看看蒸籠裡的食材',serve:'nest 一份份放到青花瓷盤/spin 轉動盤子欣賞花紋',end:'tilt 布嚕歪頭嚐一口'},
   bake:{n:'烘烤',name:'金黃烤盤',en:'Golden oven tray',time:60,room:'cottage',tool:'mitt',plate:'white',color:'#de8e36',icon:'sun',
     heat:'rack 整齊放上烤盤/mitt 戴好隔熱手套/oven 托盤滑入烤箱|glass 隔著窗子看顏色變化/ring 叮！戴好手套取出烤盤',serve:'fan 擺成扇形/stack 把最後一份放在中央',end:'proud 開心展示，再嚐一口'},
   serve:{n:'拌盤',name:'花園拼盤',en:'Garden platter',time:46,room:'meadow',tool:'spoon',plate:'deep',color:'#f7cb92',icon:'harvest',
     heat:'row 把小份食材放進拌料碗/mix 木匙輕輕拌動|chin 布嚕托著下巴想一想/peek 挑選漂亮的擺盤角度',serve:'fan 食材排成小花瓣/spin 轉動瓷盤，欣賞繽紛的顏色',end:'stars 品嚐小小一口，眼睛亮起來'}
 };
 const names=Object.keys(methods);
 const isKey=k=>typeof k==='string'&&k.startsWith('mix_');
 const encode=(tech,ids)=>['mix',tech,...ids].join('_');
 // These are table-side scenes, not predictions of time, doneness or safety.
 function resolve(key){
   if(!isKey(key)||key.length>80)return null;
   if(cache.has(key))return cache.get(key);
   const [,tech,...ids]=key.split('_');
   const order=names.indexOf(tech);
   if(tech==='serve'&&!ids.every(cool))return null;
   if(order<0||!ids.length||ids.length>3||new Set(ids).size!==ids.length||ids.some(id=>!Pantry.get(id)))return null;
   const m=methods[tech],ingredients=ids.map(Pantry.get);
   const focus=ingredients[0],title=m.name;
   const entry='cap 布嚕整理廚師帽/fridge 把食材從冰箱帶到料理台';
   const cuts=ingredients.map((d,j)=>(j?'cut':'slice')+' '+d.n+'・'+window.BluuCutGuide.table[d.id].slice).join('/');
   const sheet=[entry,cuts,m.heat,m.serve,m.end].join('|');
   const mix={key,ids,method:tech,ordinal:21+order};
   const d=book.compose([title,m.en,m.time,16+ids.length,m.room,tech,m.tool,m.plate,'mix',m.color,
      ingredients.map(d=>d.n).join(' '),ingredients.map(d=>d.n).join('、')+' · '+book.pots[tech],sheet],mix);
   d.icon=focus.id;
   // Allow a long read-only browsing session without growing an unbounded cache.
   if(cache.size>=64)cache.delete(cache.keys().next().value);
   cache.set(key,d);return d
 }
 // A serving of food does not include the cup, spoon, paper or bottle used
 // in the field guide. Keep the same ingredient colours in each transition.
 const sauces={soysauce:'#7c321e',ricevinegar:'#f7dfac',broth:'#ffc267',beanpaste:'#984727',honey:'#ffa921',milk:'#fff7e0',cornstarch:'#fff3df'};
 const bits={sesame:'#ffde8c',salt:'#fff6eb',blackpepper:'#573730',rockcandy:'#ffedbb',sticky:'#fff4d5'};
 const noDish=new Set([...Object.keys(sauces),...Object.keys(bits),'glassnoodles','anise']);
 const C={methods,names,isKey,encode,resolve,noDish,cool};
 // Match by whole names only. These loose kitchen equivalents do not change
 // stock matching, nutrition or allergens. Suggest a scene, never a recipe.
 C.link=r=>{
   const equivalents={'乾海帶芽':'wakame','海帶芽':'wakame','去骨雞腿肉':'thigh','去骨雞腿排':'thigh','熟鮭魚':'salmon','鮭魚片':'salmon','蒜末':'garlic','蔥花':'scallion','紫洋蔥':'onion','白芝麻':'sesame','雞蛋液':'egg','全蛋':'egg','嫩薑':'ginger','老薑':'ginger','小番茄':'tomato','牛番茄':'tomato','鮮香菇':'shiitake','冰鮮牛奶':'milk','全脂牛奶':'milk','檸檬片':'lemon','花椰菜':'cauliflower','綠花椰菜':'broccoli','蝦仁':'prawn','絞肉':'mince','甜椒丁':'bell'};
   const ids=[...new Set((r?.ing||[]).map(x=>Pantry.find(x.n)?.id||equivalents[x.n]).filter(x=>typeof x==='string'&&Pantry.get(x)))];
   if(!ids.length)return '';
   const text=[r.n,...(r.steps||[]).map(x=>x.t)].join('');
   const technique=/水煮|慢燉|濃湯|燉|湯鍋|煲湯|煮滾/.test(text)?'stew':/烤箱|烤盤|烘烤|氣炸/.test(text)?'bake':/蒸籠|蒸熟|蒸鍋|隔水蒸/.test(text)?'steam':/平底鍋|翻炒|炒|煎/.test(text)?'wok':'stew';
   ids.sort((a,b)=>Number(noDish.has(a))-Number(noDish.has(b)));
   const dessert=/杯|點心|甜點|冰淇淋|聖代|拼盤|沙拉|三明治|果昔|冰飲|優格/.test(r.n);
   const selected=ids.slice(0,3);
   const pan=dessert&&selected.every(cool)?'serve':/蛋糕|派$/.test(r.n)?'bake':technique;
   return encode(pan,selected)
 };
 const zero=[0,0,0],{PI,sin,cos,abs,max,min}=Math;
 function serving(g,id){
   const color=sauces[id],crumb=bits[id];
   if(color){
     g.ball([0,.067,0],[.376,.085,.343],color,{seg:20,gloss:.77,sheen:.22});
     for(let i=0;i<7;i++){
       const a=i*2.4,r=.239*sin(i*.39);
       g.ball([r*sin(a),.126,r*cos(a)],[.031,.023,.033],color,{seg:9,gloss:.87})
     }
     return
   }
   if(crumb){
     const candy=id==='rockcandy',rice=id==='sticky',cnt=candy?12:54;
     for(let i=0;i<cnt;i++){
       const f=i/cnt,r=Math.sqrt(f)*.401,a=i*2.39996,p=[r*sin(a),.041+.113*(1-f),r*cos(a)];
       const opts={seg:candy?3:7,rot:[21*sin(i),a*57,8*cos(a)],gloss:.3};
       if(candy)g.box(p,[.167,.159,.178],.026,crumb,opts);
       else g.ball(p,rice?[.069,.041,.099]:[.039,.029,.051],i%6?crumb:id==='blackpepper'?'#272533':'#f0cc94',opts)
     }
     return
   }
   if(id==='glassnoodles'){
     for(let i=0;i<4;i++)CookClay.swirl(g,[.023*sin(i),.016*i,.025*cos(i)],.12-.012*i,3,'#ffefd4',.011,.071);
     return
   }
   if(id==='anise')return CookClay.star(g,zero);
   HarvestCuts.build(g,id,2)
 }
 function builder(d,id){
   const ids=d.mix.ids;
   if(id==='gardenBowl')return g=>{
     g.lathe(zero,[[0,.002],[.205,.002],[.238,.014],[.297,.081],[.339,.168],[.34,.193],[.333,.202],[.315,.197],[.308,.163],[.286,.112],[.248,.064],[.197,.047],[0,.042]],'#fff9e7',{seg:52,gloss:.355});
     g.torus([0,.187,0],.336,.01,'#65baac',{sr:52,sc:7});
     for(let i=0;i<22;i++)g.ball([.312*sin(TAU*i/22),.118,.312*cos(TAU*i/22)],[.015,.019,.015],i%2?'#e4a851':'#80c6b9',{seg:8})
   };
   if(id==='raw')return g=>Harvest.build(g,ids[0]);
   if(id==='hot')return g=>serving(g,ids[0]);
   const [kind,item]=id.split(':');
   if(!ids.includes(item))return null;
   if(kind==='fresh')return g=>Harvest.build(g,item);
   if(kind==='cross')return g=>HarvestCuts.build(g,item,1);
   if(kind==='ready')return g=>HarvestCuts.build(g,item,2);
   if(kind==='piece')return g=>serving(g,item);
   return null
 }
 C.builder=builder;


 // Each item gets its own cut on the time line. Section and prepared views
 // can use different geometry. Only the selected item changes at a cut.
 C.prep=(c,f,offset)=>{
   const {d,dir:b}=c,{ids}=d.mix,{t,p,k,j,a}=b;
   const step=j===1?d.segments[1].lines.indexOf(c.v.beat):-1;
   const count=ids.length;
   for(const [i,id] of ids.entries()){
     const delta=i-(count-1)/2,sign=delta<0?-1:1;
     const next=i===step;
     const section=next&&p>.249&&p<.641,cut=i<step||next&&p>=.641;
     const obj=(cut?'ready:':section?'cross:':'fresh:')+id;
     const atRest=count===1?.403:count===2?.309:.225;
     const start=k==='fridge'?smooth(.068+.114*i,.427+.135*i,p):1;
     const emphasis=next?smooth(0,.229,p)*(1-smooth(.722,.987,p)):0;
     if(start<.001||k==='cap')continue;
     const x=(count===2?.376:.266)*delta-.279*(1-start);
     const y=offset+.004+.178*sin(PI*start)+.065*emphasis;
     const z=.048-.11*(1-start);
     const scale=atRest*(1+.153*emphasis)*(.776+.224*start);
     const turn=i*19-15+sin(t*2+i)*8*emphasis;
     const pos=[x,y,z];
     c.fit(obj,pos,scale,[0,turn+24*(1-start),0],null,start,f);
     if(next&&!c.reduced){
       for(const at of [.249,.641]){
         const phase=clamp((p-at+.092)/.216),op=sin(PI*phase);
         if(op<.005)continue;
         for(let n=0;n<7;n++){
           const ang=2.397*n,r=scale*(.381+.34*phase);
           c.place('star',[x+r*cos(ang),y+scale*(.664+.407*sin(ang))+.068*phase,.154+r*.29*sin(ang)],.099*op,[0,phase*191,sign*n*29],'#ffda70',op,f,false)
         }
       }
     }
   }
   if(k==='cap')c.puff([0,1.758,0],8,1.25,'star',a);
   if(k==='fridge'&&p<.35)c.puff([-.963,.829,-.06],6,.621,'star',a)
 };
 const coat=(d,id,amount)=>{
   if(sauces[id]||bits[id]||d.pan==='serve')return null;
   const warm=d.pan==='bake'||d.pan==='wok',fish=['crab','prawn','carp','scallop','fishhead','salmon'].includes(id);
   const meat=Pantry.get(id).cat==='魚肉水產';
   const color=fish?(id==='prawn'||id==='crab'?'#fd6936':'#ffbd91'):meat?(warm?'#cd7229':'#bd7245'):warm?'#ffb446':'#efbb72';
   return [...hex(color),(meat?.495:warm?.209:.108)*amount]
 };
 C.heatTint=coat;
 // Work in the vessel's local coordinates. A perforated bamboo insert and
 // a baking tray have hard support planes. In soup the food can bob.
 C.support=(c,obj,p,rot,s,up,hop,toss,lid,i)=>{
   const {pan}=c.d,steam=pan==='steam',bake=pan==='bake';
   const floor=steam?.103:bake?.026:pan==='stew'?.132:.09;
   const wave=steam||bake?0:.005*sin(2.49*c.time+i);
   p[1]=floor+wave+up*.281+hop;
   rot[2]=toss*24;
   if(lid>.001){
     const m=c.mesh(obj),rel=m.extent[1]/max(...m.extent);
     const maxSpan=(BluuCookSet.specs[pan].h+.009-floor-wave)/max(.001,rel);
     return lerp(s,min(s,maxSpan),smooth(.235,.79,lid))
   }
   return s
 };
 C.bowl=c=>{
   const {k,j,p,t,a,swirl}=c.dir;
   const pos=[0,BluuCookSet.table+.007,.728],f=c.place('gardenBowl',pos);
   c.target('pan',V.add(pos,[0,.1,0]),[.34,.196,.34]);
   for(let i=0;i<7;i++){
     const ang=TAU*i/6+(k==='mix'?p*TAU:0),r=i===6?0:.181;
     const amount=k==='row'?smooth(i*.093,i*.093+.264,p):1;
     const lift=k==='mix'?.032*a*max(0,cos(ang-swirl))**3:0;
     const y=(i===6?.048:.062)+(1-amount)*.243+lift;
     const id=C.pieces(c.d,i);
     c.fit('piece:'+id,[sin(ang)*r,y,cos(ang)*r],i===6?.184:.158,[0,ang*57,0],null,amount,f)
   }
   if(k==='mix')c.spoon('spoon',[.135*cos(swirl),pos[1]+.174+.019*sin(t*4),.728+.135*sin(swirl)]);
   if(j===3)c.puff([0,.705,.74],6,.72,'star',.42*a)
 };
 C.pieces=(d,i)=>d.mix.ids[i%d.mix.ids.length];
 C.plate=(c,f,shift=1,eaten=0)=>{
   const {d}=c,{ids}=d.mix,base=c.shape.base;
   const soup=d.pan==='stew',wok=d.pan==='wok';
   if(soup||wok)c.place('pool',zero,1,zero,null,1,f);
   // Put one portion nearest the spoon. Only that portion is removed
   // during tasting. The stock ledger never receives a mutation.
   const portions=ids.length===3?6:ids.length===2?6:4;
   const arc=d.pan==='bake',count=arc?portions:portions+1;
   for(let i=0;i<count;i++){
     const id=C.pieces(d,i),centre=!arc&&i===portions;
     const ang=2*PI*i/portions-.604,rad=centre?0:portions===4?.486:.531;
     const size=centre?.494:portions===4?.486:.418;
     const aim=shift===1?1:smooth(.0,.311,shift-i/count*.618);
     const a=aim*(1-(i===0?eaten:0));
     if(a<.004)continue;
     const drop=sin(PI*aim*.857)*.32+.26*(1-aim);
     const x=rad*sin(ang),z=rad*cos(ang);
     const p=[x,base-.028+(1-aim)*drop,z];
     const color=coat(d,id,1),rot=[0,ang*57.3-21*(1-aim),3*(1-aim)];
     c.fit('piece:'+id,p,size*(.765+.235*aim),rot,color,a,f,[1,centre?.916:.72,1]);
     if(soup||wok){
       const m=c.mesh('piece:'+id),h=size*m.extent[1]/max(...m.extent);
       c.place('pearl',V.add(p,[.021,.541*h,0]),[size*.163,.012,size*.132],rot,d.tint,.31*a,f)
     }
   }
   if(arc){
     const id=ids.at(-1),a=smooth(.581,.953,shift);
     if(a>0)c.fit('piece:'+id,[0,base-.028,0],.43,[0,18,0],coat(d,id,1),a,f)
   }
 };
 C.showcase=c=>{
   const f=M.trs([0,.008,0],Q.id(),.803);
   c.place('crock',zero,1,zero,null,1,f);
   C.plate(c,f)
 };
 return C
})();
