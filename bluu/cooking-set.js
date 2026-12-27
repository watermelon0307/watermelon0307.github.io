'use strict';
/* Small studio set, in the same world coordinates as the character.
   Builds only the props and edible pieces needed in the current film. */
const BluuCookSet=(()=>{
 const {PI,sin,cos,max,min,pow,abs,sqrt}=Math;
 const zero=[0,0,0],cream='#fff5da',white='#fffdf6',clay='#df9d58',oak='#cd8c4f',choco='#8f5b3c',iron='#445269',rim='#e4ebef',sky='#8bbcd8',butter='#ffcc61',mint='#72b99c',dark='#39485b';
 const wood={seg:2,gloss:.12},ceramic={seg:18,gloss:.43},edge={seg:12,gloss:.33};
 const bead=(g,p,r,c,o)=>g.ball(p,[r,r,r],c,{seg:8,...o});
 const box=(g,p,s,c,r=.02,o)=>g.box(p,s,r,c,{seg:2,...o});
 const hoop=(g,p,r,w,c,o)=>g.torus(p,r,w,c,{sr:22,sc:6,gloss:.28,...o});
 const cord=(g,a,r,c,o)=>g.tube(a,r,c,{sm:2,seg:7,...o});
 const cup=(g,p,h,r,c,inside,mocha)=>{
   g.group(p,zero,()=>{
     g.lathe(zero,[[0,.003],[r*.63,.003],[r*.78,.01],[r*.88,h*.21],[r,h-.01],[r,h-.002],[r-.004,h],[r-.011,h],[r-.015,h-.003],[r*.66,.02],[0,.02]],c,ceramic);
     if(inside)g.cyl([0,h-.034,0],r*.78,r*.80,.014,.003,inside,ceramic);
     if(mocha){
       hoop(g,[r*.93,h*.59,0],h*.293,.012,c,{rot:[90,0,0]});
       hoop(g,[0,h*.44,0],r*.921,.005,white);
       g.ball([0,h*.44,r*.95],[.021,.022,.005],butter,{seg:8})
     }
   })
 };
 const plant=(g,p,k,c,offset=0)=>{
   g.group(p,[0,offset,0],()=>{
     cup(g,zero,.169,.114,c,'#905d3c');
     for(let j=0;j<9;j++){
       const a=j*2.41,b=.16+.22*sin(j*2+1)**2;
       g.group([0,.137,0],[0,a*57.3,0],()=>{
         const pos=[0,b+.07,.052+.08*j/9];
         cord(g,[zero,[0,b*.7+.11,.045],pos],.006,'#658c4d');
         g.ball(pos,[.042,.101,.021],['#68b167','#9bc85c','#4b996f'][j%3],{rot:[23+4*j,4,0],seg:8})
       })
     }
   },k)
 };
 function paw(g,p,k=1,c=white,angle=0){
   g.group(p,[0,0,angle],()=>{
     g.ball(zero,[.048,.035,.009],c,edge);
     for(const i of [-1,0,1])g.ball([i*.043,.053-.013*i*i,0],[.016,.022,.008],c,{rot:[0,0,-i*24],seg:9})
   },k)
 }
 const press=(g,p,s,c,knob=butter)=>{
   box(g,p,s,c,.03);
   const [x,y,z]=p;
   bead(g,[x,y,z+s[2]*.5+.006],.029,knob,{gloss:.37})
 };
 const tile=(g,x,y,z,c,wall)=>{
   box(g,[x,y,z],[.267,.176,.024],c,.01,{seg:1});
   if(wall)box(g,[x,y,z+.013],[.054,.054,.004],wall,.002,{seg:1,rot:[0,0,45]})
 };
 function wall(g,d){
   const [name,c,c2,ivory,ink]=BluuTheaterBook.styles[d.region];
   const darken=d.region==='dusk',pink=d.region==='peach',coast=d.region==='coast',asian=['jiangnan','pond','dusk'].includes(d.region);
   // Birch panelling, tiled splashback and hand painted window.
   box(g,[0,1.53,-1.628],[8,3.9,.145],ivory);
   box(g,[0,-.072,.8],[14,.144,8],'#efd3aa');
   for(let j=0;j<20;j++)box(g,[(j-9.5)*.408,-.021,.8],[.404,.043,5.6],j%3!==1?'#ebc298':'#eec99f',.005,{seg:1});
   box(g,[0,.888,-1.527],[7,.64,.046],'#f0d8b7');
   for(let j=0;j<3;j++)for(let i=-10;i<=10;i++)tile(g,i*.271,.687+j*.181,-1.498,(i+j)%4?white:ivory,j===1&&!(i%2)?c:null);
   box(g,[0,1.156,-1.477],[7,.056,.081],clay);
   box(g,[0,.334,-1.235],[5.7,.629,.608],c2,.044);
   box(g,[0,.65,-1.23],[5.82,.104,.78],'#f1c18b',.035);
   for(let j=-4;j<=4;j++)press(g,[.581*j,.333,-.914],[.568,.552,.065],c);
   for(let s of [-1,1]){
     box(g,[s*2.346,1.914,-1.32],[1.68,1.06,.451],c2,.048);
     for(let j=0;j<3;j++){
       const x=s*(1.793+.552*j);
       box(g,[x,1.934,-1.09],[.536,1.026,.057],c,.028);
       box(g,[x,1.942,-1.061],[.444,.92,.021],ivory);
       bead(g,[x-s*.136,1.561,-1.029],.035,butter)
     }
     box(g,[s*2.346,1.372,-1.293],[1.728,.066,.544],oak)
   }
   const sunset=darken?'#ffdd9c':white;
   box(g,[0,1.715,-1.486],[2.894,1.72,.122],c2,.148);
   box(g,[0,1.735,-1.423],[2.776,1.616,.032],darken?'#939adb':'#bde8fa',.015,{gloss:.01});
   g.ball([-.503,2.056,-1.382],[.135,.135,.033],butter,{seg:18});
   for(const [x,y] of [[.36,2.18],[-.901,1.88],[.943,1.983],[-.37,1.956]]){
     for(let j=-1;j<=1;j++)g.ball([x+.087*j,y-.031*abs(j),-1.371],[.106,.083-.028*abs(j),.021],sunset,{seg:10})
   }
   if(coast){
     for(let j=0;j<3;j++)box(g,[0,1.071+j*.138,-1.348-j*.011],[2.71,.226,.023],['#53a2c7','#63c5d8','#93dce3'][j],.01);
     for(let i=-3;i<=3;i++)g.ball([i*.319,1.18+.075*(i%3),-1.314],[.084,.01,.011],white,{seg:8})
   }else{
     for(let s of [-1,1]){
       for(let j=0;j<3;j++){
         const a=.34+.12*j;
         g.ball([s*(j*.381+.245),1.117,-1.363+j*.018],[a*.732,a,.025],(pink?['#f4ccb9','#ecb6a5','#edbdab']:['#acd8a6','#78c1ab','#85c673'])[j],{seg:14})
       }
     }
   }
   for(let s of [-1,1]){
     box(g,[s*.562,1.74,-1.307],[.054,1.53,.058],ivory,.012);
     box(g,[s*1.378,1.723,-1.324],[.091,1.668,.096],oak);
     if(asian){
       for(let j=0;j<3;j++)box(g,[s*(1.004+.121*j),1.818,-1.247],[.029,1.284,.035],clay,.012);
       box(g,[s*1.159,2.108,-1.239],[.413,.031,.038],oak)
     }else{
       for(let j=0;j<4;j++){
         cord(g,[[s*(.871+j*.166),2.51,-1.278],[s*(1.217+j*.044),1.63,-1.231],[s*(1.086+.091*j),1.19,-1.16]],t=>.067+.035*cos(t*6.28),j%2?c:'#fff3df')
       }
       box(g,[s*1.283,1.63,-1.21],[.386,.088,.233],butter,.034)
     }
   }
   box(g,[0,1.843,-1.307],[2.678,.048,.051],ivory,.015);
   box(g,[0,1.017,-1.227],[3.032,.095,.417],clay,.035);
   // Hanging lamp, herb pots and crockery.
   for(const s of [-1,1]){
     const x=s*1.432,ly=asian?.042:0;
     cord(g,[[x,3.2,-.494],[x,2.163,-.494]],.014,choco);
     if(asian){
       g.ball([x,2.042,-.494],[.158,.213,.158],pink?'#f48d75':'#f7b265',ceramic);
       for(let i=-3;i<=3;i++)hoop(g,[x,2.042+i*.047,-.494],.158*sqrt(1-(i*.217)**2),.005,'#fff1b2',{sr:14});
       for(let i of [-1,1])g.cyl([x,2.035+i*.207,-.494],.068,.068,.026,.01,choco,edge);
       cord(g,[[x,1.863,-.494],[x,1.698,-.494]],.012,oak)
     }else{
       g.lathe([x,1.906,-.494],[[0,0],[.184,0],[.189,.013],[.136,.123],[.075,.167],[.05,.22],[0,.228]],c,ceramic);
       bead(g,[x,1.921,-.494],.072,'#fff2a6')
     }
   }
   plant(g,[.881,1.061,-1.104],.892,c2,13);
   plant(g,[1.168,1.061,-1.144],.623,white,-36);
   plant(g,[-.996,1.061,-1.112],.897,ivory);
   for(let j=0;j<3;j++)cup(g,[-.618+.182*j,1.061,-1.123],.14,.073,[butter,ivory,c][j],null,true);
   for(let j=0;j<5;j++){
     const x=1.112-j*.138,h=.142+.026*sin(3.1*j);
     box(g,[x,.702+h*.5,-1.158],[.124,h,.133],['#e58174',white,ivory,'#a3c3b9',butter][j],.028);
     box(g,[x,.706+h,-1.158],[.113,.033,.112],oak,.016);
     g.ball([x,.701+h*.53,-1.091],[.035,.041,.004],white,edge)
   }
 }

 // Worktop leaves the shoulders and tail clear. The back edge can be
 // approached with the paws, but is beyond the torso's maximum projection.
 const table=.353;
 function station(g,d){
   const [name,c,c2,ivory,ink]=BluuTheaterBook.styles[d.region];
   box(g,[0,-.009,.863],[3.03,.578,.923],c,.068);
   for(let i=-2;i<=2;i++)press(g,[i*.561,.136,1.334],[.537,.268,.048],ivory,c2);
   box(g,[0,table-.057,.867],[3.18,.114,1.013],'#e1a567',.051);
   for(let i=-2;i<=2;i++){
     const z=.866+i*.193;
     box(g,[0,table-.014,z],[3.109,.037,.192],i%2?'#f5c895':'#f6cc9c',.012);
   }
   // Gingham cloth, terry stripes, round kitchen timer and book.
   box(g,[-.924,table+.008,.88],[.641,.016,.83],ivory,.007);
   for(let i=-4;i<=4;i++){
     box(g,[-.924+i*.071,table+.016,.88],[.028,.002,.83],c,.001,{seg:1});
     box(g,[-.924,table+.017,.88+i*.086],[.64,.002,.028],c,.001,{seg:1})
   }
   g.group([-.851,table+.023,1.008],[-6,17,0],()=>{
     for(let s of [-1,1]){
       g.group(zero,[0,0,6*s],()=>{
         const x=s*.114;
         box(g,[x,.003,0],[.23,.02,.317],ink,.009);
         box(g,[x,.031,0],[.222,.043,.296],white,.01);
         if(s>0){
           for(let i=0;i<5;i++)box(g,[x,.054,-.102+.043*i],[i%2?.127:.153,.003,.012],i===0?c2:'#dcb893',.001,{seg:1})
         }else{
           g.cyl([x,.054,-.028],.077,.073,.009,.004,c,edge);
           bead(g,[x-.006,.065,-.039],.039,'#f67654',{scale:[1.22,.43,1]});
           box(g,[x,.055,.075],[.13,.004,.019],c2,.002);
         }
       })
     }
     box(g,[.017,.04,.123],[.037,.02,.161],'#ee8162',.007)
   });
   g.group([.837,table+.018,1.035],[0,-24,0],()=>{
     g.lathe(zero,[[0,0],[.106,0],[.13,.022],[.147,.089],[.14,.158],[.092,.208],[0,.214]],'#ed7960',ceramic);
     g.cyl([0,.195,0],.046,.037,.05,.012,mint,edge);
     g.group([0,.112,.129],[80,0,0],()=>{
       g.cyl(zero,.104,.101,.039,.016,cream,ceramic);
       for(let j=0;j<12;j++){
         const a=PI*j/6;
         box(g,[.081*sin(a),.04,.081*cos(a)],[.007,.006,j%3?.013:.021],choco,.002,{seg:1,rot:[0,30*j,0]})
       }
       cord(g,[zero.map((_,j)=>j===1?.047:0),[.033,.048,-.049]],.007,'#ea6951');
       cord(g,[[0,.049,0],[-.027,.049,-.024]],.007,choco);
       bead(g,[0,.054,0],.008,choco)
     })
   });
   // Move utensils onto the windowsill in oven scenes to clear the door arc.
   g.group(d.pan==='bake'?[.359,.344,-1.551]:zero,zero,()=>{
   cup(g,[1.227,table+.006,.644],.301,.127,ivory);
   for(let j=-1;j<=1;j++){
     const x=1.219+.121*j,y=table+.473-.067*abs(j),z=.628+j*.047;
     cord(g,[[1.201,table+.05,.641],[x,y,z]],.019,j===0?c2:clay);
     if(j===1)box(g,[x,y,z],[.112,.133,.029],c,.013,{rot:[-2,3,-16]});
     else g.ball([x,y,z],[.048,.091,.024],j===0?c2:clay,{rot:[-8,8,-j*11],seg:10})
   }
   });
   for(let i=0;i<3;i++){
     const x=-.663-i*.212,y=table+.019,z=.585,h=.173+(i===1?.065:0),tone=['#f7b05b',cream,'#9cca96'][i];
     g.cyl([x,y,z],.081,.081,h,.015,tone,ceramic);
     g.cyl([x,y+h,z],.081,.075,.03,.011,oak,edge);
     bead(g,[x,y+h+.029,z],.021,clay);
     paw(g,[x,y+.071,z+.081],.694,i===1?ink:white)
   }
   // Curved tap to left and glass fronted countertop oven to right.
   const x=-1.383;
   box(g,[x,.262,-.075],[.646,.555,.584],c,.035);
   box(g,[x,.563,-.092],[.71,.082,.601],ivory,.03);
   box(g,[x,.598,-.022],[.604,.036,.421],rim,.017);
   box(g,[x,.621,-.022],[.543,.012,.358],'#9fcbd6',.006);
   cord(g,[[x,.594,-.318],[x,.821,-.303],[x,.873,-.181],[x,.801,-.113]],.026,'#b6c7ce',{gloss:.53,seg:10});
   bead(g,[x+.13,.628,-.292],.039,c2);
   box(g,[1.361,.299,-.167],[.934,.597,.745],c2,.056);
   box(g,[1.361,.591,-.14],[1.01,.065,.782],'#f1c18b',.032);
   // Hollow oven. The pan fits between the rails at full insertion.
   box(g,[1.359,.668,-.14],[.875,.093,.684],ivory,.043);
   box(g,[1.359,1.177,-.14],[.875,.17,.684],ivory,.057);
   box(g,[1.359,.907,-.44],[.819,.462,.086],'#703f31',.029);
   for(const s of [-1,1]){
     box(g,[1.359+.398*s,.913,-.141],[.079,.471,.679],ivory,.038);
     box(g,[1.359+.351*s,.903,-.125],[.015,.377,.66],iron,.007);
     box(g,[1.359+.309*s,.77,-.069],[.072,.022,.522],rim,.009);
   }
   for(let i=-4;i<=4;i++)box(g,[1.359,.771,-.101+.066*i],[.662,.015,.014],iron,.006);
   for(let i=-2;i<=2;i++)box(g,[1.359,.744,-.105+.107*i],[.671,.014,.018],'#ff9859',.006,{emi:.4});
   box(g,[1.359,.719,-.082],[.712,.03,.61],'#8c4e42',.013);
   box(g,[1.359,1.087,-.096],[.711,.018,.61],'#8c4e42',.009);
   for(let j=-1;j<2;j++){
     g.cyl([1.36+.189*j,1.174,.209],.048,.05,.05,.012,c2,{rot:[90,0,0],seg:14});
     box(g,[1.36+.189*j,1.197,.26],[.012,.031,.008],white,.004)
   }
   plant(g,[1.572,1.26,-.18],.68,c2);
   cup(g,[1.15,1.26,-.07],.137,.091,c,null,true);
   // Fridge with open shelves and a separate hinge at its left front edge.
   box(g,[-1.264,.912,-.751],[.875,1.806,.66],c,.114);
   box(g,[-1.264,.965,-.416],[.779,1.531,.049],ivory,.022);
   for(let i=0;i<4;i++){
     const y=.307+i*.332;
     box(g,[-1.264,y,-.334],[.724,.043,.197],white,.019);
     for(let j=-1;j<=1;j++){
       const x=-1.262+.219*j;
       if(i===2)g.ball([x,y+.097,-.304],[.089,.086,.068],['#88bd65','#f9b65b','#ec6947'][j+1],edge);
       else{
         g.cyl([x,y+.022,-.314],.066,.06,.144,.018,[white,'#e9b665',mint][(i+j+1)%3],edge);
         g.cyl([x,y+.16,-.314],.05,.056,.034,.01,sky,edge)
       }
     }
   }
 }
 const hinge=[-1.689,.89,-.187],bake=[1.359,.712,.259],rack=[1.359,.781,-.078];
 function door(g,d){
   const [n,c,c2,ivory]=BluuTheaterBook.styles[d.region];
   box(g,[.427,.226,0],[.864,1.324,.152],c,.074);
   box(g,[.427,-.652,0],[.865,.414,.152],c,.071);
   box(g,[.427,-.441,-.008],[.759,.033,.123],c2,.013);
   box(g,[.741,.081,.099],[.053,.394,.066],ivory,.024);
   box(g,[.742,-.628,.097],[.053,.21,.064],ivory,.023);
   box(g,[.344,.318,.085],[.314,.33,.016],white,.007,{rot:[0,0,-9]});
   paw(g,[.349,.283,.098],1.71,butter,-7);
   bead(g,[.32,.458,.102],.034,'#e87358');
   for(let j=-1;j<=1;j++)bead(g,[.542+.092*j,.663+.039*j,.081],.033,[white,butter,c2][j+1])
 }
 function oven(g,d){
   const c=BluuTheaterBook.styles[d.region][1];
   for(const s of [-1,1]){
     box(g,[s*.352,.177,0],[.077,.383,.061],c,.026);
     box(g,[s*.313,.167,.033],[.041,.266,.017],'#493e49',.008);
   }
   box(g,[0,.006,0],[.779,.076,.061],c,.028);
   box(g,[0,.335,0],[.779,.107,.061],c,.026);
   box(g,[0,.048,.033],[.669,.023,.021],'#493e49',.01);
   box(g,[0,.277,.033],[.669,.023,.021],'#493e49',.01);
   box(g,[0,.049,.044],[.54,.009,.005],butter,.002);
   for(const s of [-1,1])box(g,[s*.236,.335,.074],[.033,.037,.131],cream,.016);
   box(g,[0,.335,.142],[.567,.036,.04],cream,.018)
 }

 const specs={
    clay:{r:.338,h:.214,y:.155,skin:'#bd7145',inner:'#874631',lip:'#8c4632'},
    stew:{r:.34,h:.237,y:.18,skin:'#92b9c5',inner:'#fff2d8',lip:'#396c82'},
    wok:{r:.384,h:.154,y:.115,skin:'#445266',inner:'#59616a',lip:'#b9bbc4'},
    steam:{r:.357,h:.189,y:.108,skin:'#d69650',inner:'#edbd73',lip:'#f9cb84'},
    bake:{r:.355,h:.043,y:.031,skin:'#777e8d',inner:'#f9e6c7',lip:'#595c73'}
 };
 function cooktop(g){
   box(g,zero,[.819,.077,.715],ivoryWhite,.038);
   g.cyl([0,.031,0],.32,.314,.033,.012,iron,{seg:36});
   for(let k of [-1,1]){
      box(g,[k*.319,0,.356],[.081,.025,.019],k>0?'#ed825f':mint,.009);
      g.cyl([k*.212,.003,.354],.03,.028,.02,.007,clay,{rot:[90,0,0],seg:11})
   }
   for(let j=0;j<3;j++)hoop(g,[0,.064,0],.208+j*.042,.006,j%2?'#f4c456':'#f78a53')
 }
 const ivoryWhite='#fff6e8';
 function pan(g,d){
   const p=d.pan,{r,h,skin,inner,lip}=specs[p];
   if(p==='bake'){
     box(g,[0,.011,0],[.811,.022,.579],skin,.01);
     box(g,[0,.021,0],[.743,.009,.533],inner,.004);
     for(let s of [-1,1]){
       box(g,[s*.382,.027,0],[.059,.055,.582],lip,.023);
       box(g,[0,.027,s*.272],[.74,.055,.039],skin,.018)
     }
     return
   }
   if(p==='steam'){
     g.lathe(zero,[[0,0],[r-.03,0],[r,.017],[r,h-.013],[r-.003,h],[r-.021,h],[r-.022,.085],[0,.085]],skin,{seg:38});
     for(let j=0;j<4;j++)hoop(g,[0,.034+j*.043,0],r,.009,j%2?lip:inner,{sr:38});
     for(let i=-5;i<=5;i++){
        const z=i*.058,l=2*sqrt((r-.021)**2-z*z);
        box(g,[0,.091,z],[l,.023,.047],inner,.009)
     }
     for(let j=0;j<16;j++)g.group(zero,[0,j*22.5,0],()=>box(g,[0,.117,r],[.015,.04,.011],choco,.005));
     return
   }
   if(p==='wok'){
     g.lathe(zero,[[0,0],[r*.36,0],[r*.59,.019],[r*.78,.061],[r*.98,h-.018],[r,h],[r-.022,h],[r*.79,.088],[r*.69,.073],[r*.52,.042],[r*.39,.033],[0,.032]],skin,{seg:40,gloss:.4});
     g.cyl([r*.88,.118,0],.034,.031,.211,.008,rim,{rot:[0,0,-74],seg:10});
     g.cyl([r*1.152,.149,0],.044,.039,.257,.018,oak,{rot:[0,0,-74],seg:12});
     cord(g,[[-r+.042,h-.036,-.083],[-r-.074,h+.027,-.079],[-r-.074,h+.027,.079],[-r+.042,h-.036,.083]],.021,iron)
   }else{
     const a=p==='clay';
     g.lathe(zero,[[0,0],[r*.68,0],[r*.829,.012],[r*.95,.043],[r,.099],[r,h*.82],[r-(a?.028:0),h-.029],[r,h-.014],[r,h],[r-.034,h],[r-.044,h*.711],[0,.082]],skin,{seg:36,gloss:.34});
     g.lathe(zero,[[r-.024,h],[r-.03,h+.003],[r-.042,h-.006],[r-.046,.104],[r*.737,.063],[0,.054]],inner,{seg:36});
     for(let s of [-1,1])cord(g,[[s*(r-.03),h-.054,-.065],[s*(r+.094),h-.039,-.065],[s*(r+.094),h-.039,.065],[s*(r-.03),h-.054,.065]],.029,lip);
     hoop(g,[0,.061,0],r-.008,.007,inner,{sr:35});
     paw(g,[0,h*.595,r],.937,inner)
   }
   hoop(g,[0,h,0],r-.007,.012,lip,{sr:37})
 }
 function lid(g,d){
   const {r,h,skin,inner,lip}=specs[d.pan];
   if(d.pan==='steam'){
     g.cyl(zero,r+.016,r+.017,.055,.012,skin,{seg:36});
     for(let j=-6;j<=6;j++){
       const z=.05*j;
       box(g,[0,.054,z],[2*sqrt((r-.018)**2-z*z),.02,.043],j%2?inner:lip,.009)
     }
     hoop(g,[0,.056,0],r,.014,lip)
   }else{
     g.lathe(zero,[[0,0],[r,0],[r,.018],[r-.021,.029],[r*.694,.052],[r*.49,.071],[0,.081]],skin,{seg:40,gloss:.32});
     hoop(g,[0,.014,0],r-.006,.009,lip);
     hoop(g,[0,.039,0],r*.832,.005,inner)
   }
   cord(g,[[-.07,.061,0],[-.061,.123,0],[.061,.123,0],[.07,.061,0]],.021,d.pan==='steam'?oak:lip)
 }
 function tray(g,basket){
   if(!basket){
     box(g,[0,.019,0],[.899,.038,.529],'#d29453',.019);
     box(g,[0,.04,0],[.844,.013,.49],'#f5c583',.006);
     for(let j=-2;j<=2;j++)box(g,[0,.046,.096*j],[.815,.002,.002],clay,.001,{seg:1});
     return
   }
   g.lathe(zero,[[0,0],[.202,0],[.239,.026],[.327,.139],[.312,.149],[.221,.037],[0,.031]],'#cc8a42',{seg:32,scale:[1,.91,.762]});
   for(let j=0;j<5;j++)hoop(g,[0,.019+j*.028,0],.229+j*.023,.013,j%2?clay:'#f6c776',{scale:[1,1,.76]});
   for(let i=0;i<17;i++){
     const a=i*PI*2/17;
     cord(g,[[.221*sin(a),.014,.161*cos(a)],[.33*sin(a),.14,.25*cos(a)]],.009,'#fed593')
   }
   cord(g,[[-.313,.121,0],[-.251,.286,-.094],[0,.312,-.131],[.256,.286,-.094],[.313,.121,0]],.022,clay)
 }
 function tool(g,n){
   // Local +Y runs from the working end to the rounded grip. The coloured
   // terminal is fitted to the moving paw after IK, even on a fast turn.
   const c=n==='brush'||n==='small'?butter:n==='shovel'?iron:oak,r=n==='small'?.013:.019;
   if(n==='mitt'||n==='mittR'){
     g.ball(zero,[.102,.123,.119],'#f2ae57',{seg:16});
     g.ball([n==='mitt'?-.07:.07,.02,.033],[.056,.066,.057],'#e79446',{seg:12});
     paw(g,[0,0,.115],.72,white);
     return
   }
   if(n==='chop'){
     for(let s of [-1,1]){
       g.cap([s*.009,0,0],[s*.031,1.074,0],.007,.013,oak,edge);
       g.cyl([s*.028,.925,0],.013,.013,.122,.004,'#ce594c',edge)
     }
     return
   }
   g.cyl([0,.058,0],r,r,1.117,.009,c,edge);
   g.cyl([0,.785,0],r*1.49,r*1.478,.395,.011,n==='shovel'?choco:'#e7b469',edge);
   g.cyl([0,1.109,0],r*1.532,r*1.532,.029,.009,cream,edge);
   if(n==='shovel'||n==='brush'){
     box(g,[0,.115,0],[.134,.229,.032],n==='brush'?'#e49233':iron,.016,{gloss:.28});
     for(let j=-2;j<=2;j++)box(g,[j*.022,.076,.017],[.008,.125,.008],n==='brush'?butter:'#808c9a',.004)
   }else{
     const ladle=n==='ladle',k=n==='small'?.77:1;
     g.ball([0,.098,0],[.068*k,ladle?.133:.153,ladle?.053:.029],ladle?rim:clay,edge);
     g.ball([0,.101,.012],[.056*k,.126,ladle?.05:.023],ladle?'#a1b5c4':'#bf773d',edge)
   }
 }

 // Geometry for each clip is cached on demand. Only the currently playing
 // dish owns GPU memory. The cooking atlas never opens 20 WebGL contexts.
 const props={
   wall,station,fridge:door,oven,pan,lid,cooktop,
   hero:(g,d)=>CookClay.build(g,d),
   glass:g=>{
     box(g,[0,.164,.019],[.645,.243,.012],'#9b6464',.006,{gloss:.63});
     for(let i=0;i<2;i++)box(g,[.145+.069*i,.159,.029],[.046-i*.018,.178,.005],white,.002,{rot:[0,0,-28],gloss:.64})
   },
   palBody:g=>BluuStudio.chizhi(g,'body'),
   palHead:g=>BluuStudio.chizhi(g,'head'),
   palEye:g=>BluuStudio.chizhi(g,'eye'),
   palPaw:g=>BluuStudio.chizhi(g,'paw'),
   palBook:g=>{
      for(const s of [-1,1])g.group(zero,[0,-s*18,0],()=>{
        box(g,[.096*s,0,0],[.191,.202,.022],mint,.011);
        box(g,[.096*s,.001,-.016],[.178,.188,.024],cream,.009);
        for(let j=0;j<4;j++)box(g,[.089*s,.061-.039*j,-.029],[.128-j*.01,.012,.003],oak,.001);
      });
      paw(g,[.094,-.02,.042],.776,white);
      box(g,[-.042,-.069,-.006],[.038,.126,.013],'#eb7878',.004);
   },
   palCup:g=>cup(g,zero,.131,.131,'#ffc451','#ecb266'),
   palPlatter:g=>g.lathe(zero,[[0,0],[.15,0],[.204,.029],[.22,.06],[.211,.069],[.162,.035],[0,.022]],white,ceramic),
   board:g=>tray(g,false),basket:g=>tray(g,true),
   ferrule:g=>g.ball(zero,[1,1,1],butter,{seg:20,gloss:.24}),
   raw:(g,d)=>CookClay.protein(g,d,false,9),hot:(g,d)=>CookClay.protein(g,d,true,9),
   crock:(g,d)=>CookClay.plate(g,d),pool:(g,d)=>CookClay.bed(g,d),sprinkle:(g,d)=>CookClay.finish(g,d),
   star:g=>CookClay.star(g,zero),wedge:g=>CookClay.wedge(g),leek:g=>CookClay.onion(g),
   pearl:g=>bead(g,zero,1,white,{gloss:.38,seg:9}),gum:g=>box(g,zero,[1,1,1],white,.175),
   strip:g=>g.cyl(zero,1,1,1,.025,white,{seg:8,gloss:.59}),
   curl:g=>CookClay.prawn(g,false,true),greens:g=>CookClay.greens(g,zero),cap:g=>CookClay.cap(g),
   broth:g=>g.cyl(zero,1,1,1,.024,white,{gloss:.68,seg:33}),
   steam:g=>g.ball(zero,[1,1,1],white,{seg:8,gloss:.09,emi:.075}),
   glaze:g=>CookClay.swirl(g,zero,.095,3,white,.008,.063),
   noodle:g=>CookClay.swirl(g,zero,.116,6,'#fff9df',.012,.068),
   fire:g=>hoop(g,zero,1,.034,'#ffc468',{emi:.6,gloss:.45}),
   bowl:g=>cup(g,zero,.099,.134,white,'#b96028'),
   wash:g=>box(g,zero,[.26,.041,.213],sky,.018),
   fold:g=>box(g,[.166,0,0],[.332,.009,.382],'#ffe6c0',.004),
   shot:g=>{
     box(g,zero,[.233,.139,.093],sky,.031);
     g.cyl([0,.001,0],.061,.062,.087,.009,cream,{...ceramic,rot:[90,0,0]});
     g.cyl([0,.001,.083],.041,.039,.021,.005,dark,{...ceramic,rot:[90,0,0]});
     box(g,[-.067,.071,0],[.054,.026,.044],butter,.011)
   },
   pitcher:g=>{
     g.lathe(zero,[[0,.003],[.078,.003],[.112,.034],[.118,.082],[.108,.168],[.074,.2],[.071,.241],[.09,.253],[.08,.262],[.063,.262],[.058,.234],[.058,.194],[.086,.144],[.09,.049],[0,.044]],cream,ceramic);
     hoop(g,[.109,.142,0],.062,.015,sky,{rot:[90,0,0]});
     hoop(g,[0,.21,0],.072,.008,sky);
     g.cyl([0,.222,0],.056,.062,.007,.003,'#d7913c',ceramic);
     paw(g,[0,.076,.117],.768,'#7bb5d2')
   },
   sugar:g=>{
     box(g,zero,[.104,.089,.106],'#ffeecc',.018,ceramic);
     box(g,[.018,.042,.01],[.048,.008,.061],white,.004,ceramic)
   },
   onionRing:g=>{
     for(let j=0;j<5;j++){
       const r=.163-j*.031;
       hoop(g,[0,.019,0],r,.017,j%2?'#f5edef':'#ffe5dc',{sr:26,sc:8});
       hoop(g,[0,.023,0],r+.013,.005,j?'#f6d7bc':'#ddaf86',{sr:26,sc:6})
     }
   },
   riceKernel:g=>g.ball(zero,[.011,.011,.021],'#ffeed0',{seg:8,gloss:.45}),
   shroomCut:g=>{
      CookClay.cap(g);
      for(let s of [-1,1])box(g,[0,.098,0],[.143,.018,.014],ivoryWhite,.006,{rot:[-2,44*s,0]})
   },
   clock:g=>{
     hoop(g,zero,.113,.009,white,{rot:[90,0,0]});
     cord(g,[[0,0,0],[0,.081,0]],.009,white);cord(g,[zero,[.051,.01,0]],.009,white);
     bead(g,zero,.016,butter)
   }
 };
 function get(assets,d,id){
   const pre=assets.get(id);if(pre)return pre;
   const portion=id.startsWith('ready:'),study=portion||id.startsWith('cross:');
   const foodKey=study?id.slice(id.indexOf(':')+1):null;
   let parts=null;
   const f=(study && (g=>{if(portion)parts=HarvestCuts.portions(g,foodKey);else HarvestCuts.build(g,foodKey,1)}))||
    (d.mix&&BluuCounter.builder(d,id))||props[id]||(id.startsWith('tool:')?g=>tool(g,id.slice(5)):id.startsWith('veg:')?g=>Harvest.build(g,id.slice(4),'stage'):id.startsWith('meal:')?g=>CookClay.piece(g,d,id.split(':')[1],+id.split(':')[2]):null);
   if(!f)throw Error('Missing stage prop '+id);
   const geo=new Geo();f(geo,d);
   if(!geo.count)return null;
   const m=G.mesh(geo);
   // The grip solver queries the actual convex support of these surfaces.
   // Do not retain an extra CPU copy of the full studio or the food atlas.
   if(['board','bowl','basket','crock','pitcher','shot','tool:mitt','tool:mittR'].includes(id))
     m.gripPoints=new Float32Array(geo.p);
   if(parts){m.portions=parts;m.order=HarvestCuts.sequence(foodKey,parts.length)}
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<geo.p.length;i+=3)for(let j=0;j<3;j++){const z=geo.p[i+j];lo[j]=min(lo[j],z);hi[j]=max(hi[j],z)}
   Object.assign(m,{studioId:id,boxMin:lo,boxMax:hi,extent:V.sub(hi,lo),origin:V.lerp(lo,hi,.5)});
   assets.set(id,m);return m
 }
 return {table,hinge,bake,rack,get,specs}
})();
