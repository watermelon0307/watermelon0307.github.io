'use strict';
/* Twelve elective BLUU LIFE rooms. Local units match the original home.
   Batch static surfaces into one mesh and give each prop one transform
   shared by its visual, pick box and the actor's approach point. */
const BluuInteriors=window.BluuInteriors=(()=>{
 const linen='#fff5e4',milk='#fffaf1',oak='#d79b68',beech='#f0c48e',brass='#eeb65b',rose='#f58586',berry='#bc616c',
       butter='#ffdd85',sea='#68b0c8',blue='#6597c6',light='#bce1f3',violet='#b49cd7',iris='#8c78a9',
       ink='#435878',mint='#99d6b1',teal='#529f95',leaf='#74b572',peach='#ffbb91',paper='#fff6d6';
 // wall, rail, carpet, binding, accent, natural light
 const palettes={
   dining:['#fff1d0','#f5c489','#e9a572',linen,'#f38668',mint],
   bath:['#e2f5fa','#92cfd6','#87c5d2',linen,'#689bca',butter],
   beauty:['#ffe2e7','#f9c0c4','#dd9eac',linen,'#e091a2',violet],
   closets:['#fff0e3','#d7cee9','#b6a8d3',linen,'#ac96c1',peach],
   atelier:['#e2f0e6','#91c4ae','#8bc1b8',linen,teal,butter],
   clinic:['#f3faf4','#b2dcd6','#78bec0',linen,'#55ada3',blue],
   stores:['#faecce','#e4b78e','#d6a477',paper,blue,mint],
   mail:['#fff0dc','#acd2da','#76abc0',linen,'#df625c',blue],
   trip:['#deeffc','#8dbdd7','#72b5ca',linen,blue,butter],
   memo:['#fff0e6','#ffc8ad','#e5a994',linen,rose,violet],
   gallery:['#eee5fb','#b9aedc','#988dc9',paper,iris,butter],
   boutique:['#fde9e2','#f9c1b6','#eea19c',paper,rose,sea]
 };
 const id=[0,0,0],front=[90,0,0],cache=new Map(),ringOpt={sr:24,sc:7},glaze={gloss:.48};
 // Geometry kit. All parts are scoped to a single Geo during construction.
 function sculpt(build){
   const g=new Geo();
   function box(x,y,z,w,h,d,c,r=.04,rot=id,m={}){
     g.box([x,y,z],[w,h,d],Math.min(r,.49*w,.49*h,.49*d),c,{seg:r>.065?2:1,rot,...m})
   }
   const ball=(x,y,z,r,c,rot=id,m={})=>g.ball([x,y,z],r,c,{seg:14,rot,...m});
   const pipe=(a,b,r,c,s=r)=>g.cap(a,b,r,s,c,{seg:9});
   const round=(x,y,z,r,h,c,r2=r,rot=id,m={})=>g.cyl([x,y,z],r,r2,h,Math.min(r*.21,h*.24,r2*.3),c,{seg:22,rot,...m});
   const disc=(x,y,z,r,h,c,m)=>round(x,y,z,r,h,c,r,front,m);
   const hoop=(x,y,z,r,t,c,rot=front,options)=>g.torus([x,y,z],r,t,c,{rot,...ringOpt,...options});
   const bez=(pts,r,c)=>g.tube(pts,r,c,{seg:7,sm:4});
   const at=(x,y,z,s,fn,rot=id)=>g.group([x,y,z],rot,fn,s);
   function paw(x,y,z,s,c){
     at(x,y,z,s,()=>{
       ball(0,-.02,0,[.125,.096,.048],c);
       for(const i of [-1,1]){
         ball(.135*i,.061,0,[.04,.057,.033],c,[0,0,i*-35]);
         ball(.051*i,.118,0,[.043,.061,.042],c,[0,0,i*-12])
       }
     })
   }
   function bloom(x,y,z,r,c){
     for(let i=0;i<5;i++){
       const t=i*TAU/5;
       ball(x+Math.cos(t)*r*.7,y+Math.sin(t)*r*.7,z,[r*.54,r*.54,r*.37],c)
     }
     ball(x,y,z+r*.23,r*.46,butter)
   }
   function pot(x,y,z,s,c=milk,flowers=false){
     at(x,y,z,s,()=>{
       round(0,.127,0,.12,.25,c,.16);
       round(0,.246,0,.17,.055,c);
       round(0,.271,0,.138,.011,'#9d7454');
       for(const i of [-1,0,1]){
         const y=.61-i*i*.12;
         pipe([0,.27,0],[.155*i,y,0],.013,leaf);
         ball(i*.14,y-.052,.005,[.061,.156,.035],i?leaf:mint,[0,0,-i*44]);
         if(flowers)bloom(.15*i,y+.041,.037,.076,i?milk:rose)
       }
     })
   }
   function bottle(x,y,z,s,c,top=milk,pump=false){
     at(x,y,z,s,()=>{
       round(0,.172,0,.125,.344,c,.119,id,glaze);
       ball(0,.319,0,[.119,.058,.119],c);
       round(0,.39,0,.062,.093,top);
       if(pump)box(.049,.461,0,.208,.059,.082,top);
       box(0,.18,.119,.152,.127,.026,paper);
       box(0,.181,.134,.086,.022,.008,c)
     })
   }
   function parcel(x,y,z,s,c=beech){
     at(x,y,z,s,()=>{
       box(0,.21,0,.59,.42,.48,c);
       box(0,.216,0,.118,.422,.492,'#ffe4b5',.019);
       box(.145,.176,.243,.212,.126,.022,milk);
       for(let j=0;j<6;j++)box(.084+.022*j,.176,.255,.009,.07,.005,j===2?ink:iris)
     })
   }
   function chest(c=milk,h=.92,w=1.21,d=.79){
     for(const x of [-.36,.36])for(const z of [-.34,.34])round(x*w,.127,z*d,.064,.254,oak,.085);
     box(0,h*.5+.073,0,w,h-.15,d,c,.075);
     box(0,h-.056,0,w+.074,.112,d+.063,beech,.054);
     box(0,h*.51+.024,d/2,w-.144,h-.359,.074,linen);
     for(const i of [-1,1])ball(i*w*.234,h*.51+.024,d/2+.06,.048,brass)
   }
   function stand(c=linen){
     round(0,.064,0,.45,.128,c);
     round(0,.383,0,.209,.67,c,.136);
     round(0,.745,0,.44,.139,c,.573);
     round(0,.844,0,.618,.109,beech)
   }
   function book(x,y,z,c,height=.47,w=.116){
     box(x,y+height/2,z,w,height,.342,c,.022);
     for(const f of [.23,.82])box(x,y+height*f,z+.17,w,.024,.014,paper)
   }
   function pic(x,y,z,w,h,c,rot=id){
     at(x,y,z,1,()=>{
       box(0,0,0,w,h,.055,milk,.026);
       box(0,.025,.031,w*.82,h*.72,.028,c);
       disc(w*.19,h*.16,.05,w*.084,.022,butter);
       ball(-w*.084,-.11*h,.047,[w*.3,h*.147,.026],mint,[0,0,9]);
       ball(w*.108,-.137*h,.057,[w*.265,h*.134,.027],teal,[0,0,-11])
     },rot)
   }
   function camera(x,y,z,s,c){
     at(x,y,z,s,()=>{
       box(0,.286,0,.86,.572,.319,c,.101);
       box(0,.55,-.034,.366,.159,.252,c,.06);
       box(-.285,.579,0,.132,.061,.163,rose);
       box(.272,.42,.166,.133,.09,.039,paper);
       disc(-.043,.268,.202,.212,.153,milk);
       disc(-.043,.268,.297,.173,.076,ink,glaze);
       disc(-.043,.27,.337,.105,.018,sea);
       ball(-.09,.317,.352,.032,milk)
     })
   }
   function makeupMirror(y,s,c){
     at(0,y,-.169,s,()=>{
       round(0,.074,0,.294,.131,c);
       round(0,.235,0,.055,.34,brass);
       disc(0,.658,0,.419,.118,c);
       disc(0,.658,.055,.369,.031,light,glaze);
       hoop(0,.658,.087,.367,.026,brass);
       for(const i of [-1,1])box(-.091+.112*i,.704,.084,.046,.327,.015,milk,.007,[0,0,-33])
     })
   }
   function hanger(y,s,c){
     at(0,y,0,s,()=>{
       hoop(0,-.064,0,.075,.015,brass,front,{a1:PI*1.65});
       for(const i of [-1,1]){
         pipe([0,-.126,0],[i*.316,-.302,0],.028,oak);
         box(i*.263,-.347,0,.186,.267,.216,c,.066,[0,0,34*i]);
         box(i*.329,-.437,0,.176,.058,.215,linen,.019,[0,0,34*i])
       }
       box(0,-.492,0,.489,.577,.241,c,.08);
       ball(0,-.217,.019,[.119,.068,.119],linen);
       paw(.014,-.501,.128,.71,linen)
     })
   }
   function arrows(y,c,side){
     box(0,y,0,.82,.228,.193,c);
     box(.382*side,y,0,.207,.207,.189,c,.034,[0,0,45]);
     for(let i=-1;i<=1;i++)box(i*.169,y,.099,.096,.044,.016,milk)
   }
   function bear(x,y,z,s,c=beech){
     at(x,y,z,s,()=>{
       ball(0,.188,0,[.168,.18,.15],c);
       for(const i of [-1,1]){
         ball(i*.142,.514,0,.074,c);ball(i*.14,.101,.09,.084,c)
       }
       ball(0,.387,0,[.208,.178,.175],c);
       ball(0,.34,.151,[.097,.068,.054],linen);
       for(const i of [-1,1])ball(i*.078,.401,.158,.021,ink);
       ball(0,.354,.207,[.032,.024,.018],ink)
     })
   }
   build({g,box,ball,pipe,round,disc,hoop,bez,at,paw,bloom,pot,bottle,parcel,chest,stand,book,pic,camera,makeupMirror,hanger,arrows,bear});
   return G.mesh(g)
 }
 function sides(zone){
    return sculpt(({box})=>{
      const [wall,rail,,trim,,accent]=palettes[zone];
      // Rear and side walls complete the room when the camera orbits.
      for(const [x,z,r]of [[-5.12,1.69,90],[5.12,1.69,-90],[0,5.504,180]]){
        const w=x?7.75:10.298;
        box(x,3.383,z,w,6.832,.171,wall,.04,[0,r,0]);
        const dx=Math.sin(r*DEG)*.09,dz=Math.cos(r*DEG)*.09;
        box(x+dx,.56,z+dz,w,1.117,.142,rail,.04,[0,r,0]);
        box(x+dx*1.74,1.115,z+dz*1.74,w,.131,.14,trim,.04,[0,r,0]);
        for(let i=-1;i<=1;i++){
           const sx=Math.cos(r*DEG)*i*1.25,sz=-Math.sin(r*DEG)*i*1.25;
           box(x+dx+sx,2.251,z+dz+sz,.956,1.119,.116,linen,.04,[0,r,0]);
           box(x+dx*1.8+sx,2.251,z+dz*1.8+sz,.79,.946,.087,i===0?accent:rail,.04,[0,r,0]);
        }
      }
    })
 }
 function surround(zone){
    return sculpt(({box,round,disc,hoop,ball,pot,pic,paw,pipe})=>{
      const [wall,rail,rug,trim,c,accent]=palettes[zone],tile=zone==='bath'||zone==='clinic';
      box(0,-.136,4,16,.216,16.6,tile?light:oak);
      if(tile){
        for(let z=0;z<14;z++)for(let x=-7;x<=7;x++)box(x*.854,-.041,-1.78+z*.854,.85,.082,.85,(x+z)&1?milk:'#e2ede7',.009)
      }else for(let i=0;i<34;i++)box(0,-.036,-1.965+i*.425,13.9,.072,.425,['#f7d7ac','#f2cca3','#f9d6aa'][i%3],.006);
      // Tall rear wall so portrait cameras can pull back without seeing the void.
      box(0,3.38,-2.32,14,6.8,.26,wall);
      box(0,.666,-2.186,14,1.33,.089,rail);
      for(let i=-13;i<=13;i++)box(i*.466,.654,-2.14,.451,1.26,.048,wall,.023);
      for(const y of [.098,1.294])box(0,y,-2.092,14,.129,.143,rail);
      // A woven oval rug with a running stitch border.
      for(const [scale,off,t]of [[1,0,rug],[.952,.002,trim],[.927,.004,rug]]){
        round(0,.004+off,.897,1,.012,t,1,id,{scale:[2.062*scale,1,1.382*scale],seg:44,sheen:.92})
      }
      for(let i=0;i<28;i++){
        const a=i*TAU/28;
        box(1.785*Math.sin(a),.017,.897+1.183*Math.cos(a),.124,.007,.023,trim,.003,[0,Math.atan2(1.183*Math.sin(a),1.785*Math.cos(a))/DEG,0])
      }
      // Glazed, double framed bay window, drapes, hanging light and framed prints.
      box(0,2.287,-2.112,2.528,1.68,.176,rail,.081);
      box(0,2.287,-2.024,2.359,1.549,.098,linen);
      box(0,2.287,-1.976,2.183,1.411,.041,light,.013,id,{emi:.183});
      disc(.649,2.674,-1.929,.161,.041,butter,{emi:.234});
      for(let i=-1;i<=1;i++){
         ball(i*.646,1.695,-1.931,[.465,.29+i*.031,.032],i?mint:leaf);
         ball(-.51+i*.165,2.538,-1.928,[.183,.14-.05*i*i,.033],milk)
      }
      box(0,2.287,-1.887,.06,1.472,.076,milk);
      box(0,2.354,-1.888,2.234,.059,.076,milk);
      box(0,1.527,-1.937,2.593,.121,.369,beech);
      for(const i of [-1,1]){
        for(let k=0;k<3;k++)ball(i*(1.01+.134*k),2.822,-1.917,[.154,.459-.051*k,.111],k===1?rail:trim,[0,0,-i*17]);
        pot(2.847*i,0,-1.44,1.604,rail,true);
        pic(i*2.142,2.267,-2.114,.707,.863,i>0?accent:light,[0,0,i*4]);
        pipe([i*2.65,5.82,-1.283],[i*2.65,2.584,-1.283],.019,oak);
        round(i*2.65,2.518,-1.283,.337,.303,c,.131);
        ball(i*2.65,2.382,-1.283,.119,milk,id,{emi:.63})
      }
      if(['mail','boutique','dining'].includes(zone)){
         for(let j=-5;j<=5;j++){
            box(j*.284,3.239,-1.834,.299,.177,.773,j%2?linen:c,.055,[19,0,0]);
            ball(j*.284,3.051,-1.486,[.147,.149,.104],j%2?milk:c)
         }
      }else if(['atelier','memo','stores','beauty'].includes(zone)){
        box(0,3.161,-1.918,2.907,.112,.498,beech);
        pot(.957,3.212,-1.859,.812,c,true);
        pic(-.887,3.497,-1.997,.492,.544,accent,[0,0,-8])
      }else{
        box(0,3.237,-1.973,2.895,.187,.184,oak,.077)
      }
      const badge=['mail','boutique','dining'].includes(zone)?-1.385:['atelier','memo','stores','beauty'].includes(zone)?-1.631:-1.874;
      disc(0,3.191,badge,.216,.097,c);
      paw(0,3.17,badge+.079,.819,milk)
    })
 }

 // Three different models per destination, ordered as in BluuRooms.tools.
 const models={
   dining:[
     ({round,box,ball,bottle,hoop,pipe})=>{
       for(const i of [-1,1])for(const j of [-1,1])pipe([i*.47,0,j*.297],[i*.383,.839,j*.236],.049,oak,.073);
       box(0,.866,0,1.334,.128,.862,beech);
       box(.182,.933,0,.439,.011,.855,milk);
       round(.158,.966,.084,.238,.07,milk,.294);
       for(const i of [0,1,2])round(.163+i*.009,1.037+i*.063,.084,.205,.074,i===1?beech:'#e39c51');
       box(.174,1.212,.084,.119,.055,.086,butter);
       bottle(-.368,.926,-.111,1.053,light,blue);
       round(.432,1.062,-.181,.101,.255,rose,.127);
       hoop(.548,1.071,-.174,.069,.023,rose);
       for(const i of [0,1,2])ball(.075+.072*i,1.205,.226,.046,i===1?rose:blue)
     },
     ({chest,camera,pic})=>{
       chest(milk,.849);camera(-.006,.856,.039,1.164,peach);
       pic(.308,1.775,-.161,.403,.452,sea,[0,0,-12]);pic(-.225,1.821,-.164,.413,.482,light,[0,0,8])
     },
     ({chest,round,disc,ball,bez,box,pot})=>{
       chest(rose,.788);round(0,.976,.047,.287,.385,sea,.227);
       disc(0,.969,.291,.074,.096,milk);
       round(0,1.477,.046,.194,.636,'#bee7ed',.302);
       round(0,1.414,.082,.182,.456,butter,.246);
       for(const i of [-1,1]){
          ball(i*.086,1.508-.054*i,.259,.072,peach);
          box(i*.144,1.281,.262,.052,.026,.026,linen)
       }
       round(0,1.804,.046,.317,.094,sea);
       ball(0,1.882,.044,[.085,.062,.085],milk);
       bez([[.26,1.691,.049],[.413,1.69,.05],[.444,1.452,.05],[.224,1.293,.049]],.041,teal);
       pot(-.388,.788,.114,.64,milk)
     }
   ],
   bath:[
     ({box,disc,hoop,ball,bottle})=>{
       box(0,.682,0,1.123,1.332,.825,milk,.124);
       box(0,1.124,.408,.996,.202,.066,sea);
       disc(-.316,1.124,.453,.073,.036,linen);
       box(.241,1.124,.454,.314,.081,.041,ink);
       hoop(0,.606,.439,.365,.069,'#aedbe7');
       disc(0,.606,.428,.325,.043,blue,glaze);
       for(let i=-1;i<=1;i++)ball(.156*i,.548+.085*i,.47,[.112,.174,.038],i===1?peach:milk,[0,0,-42]);
       bottle(-.243,1.347,-.046,1.105,mint,milk,true);
       for(let i=0;i<2;i++)box(.188,1.422+.132*i,.026,.421,.149,.421,i?light:rose,.069)
     },
     ({stand,round,hoop,at,box,bottle,paw})=>{
       stand(blue);
       round(0,1.138,.074,.178,.47,butter,.216);
       hoop(0,1.375,.074,.199,.023,linen,id);
       paw(0,1.122,.277,.776,linen);
       for(const i of [-1,1])at(0,1.202,.074,1,()=>{
          box(0,.271,0,.064,.761,.079,i===1?sea:rose,.03);
          box(0,.644,0,.085,.221,.092,i===1?blue:berry);
          box(0,.656,.063,.084,.164,.076,milk)
       },[0,0,-i*21]);
       bottle(.353,.896,-.086,.941,peach,milk,true)
     },
     ({box,disc,bottle,pipe})=>{
       for(const i of [-1,1])for(const j of [-1,1]){
         pipe([i*.504,.119,j*.275],[i*.504,1.611,j*.275],.038,brass);
         disc(i*.504,.097,j*.275,.096,.089,ink)
       }
       for(let i=0;i<3;i++){
         const y=.254+i*.534;
         box(0,y,0,1.138,.14,.683,sea,.062);
         if(!i){for(let j=0;j<3;j++)box(0,y+.096+j*.118,0,.915,.118,.544,[milk,light,linen][j],.057);continue}
         for(let j=-1;j<=1;j++)bottle(j*.309,y+.063,.063,.849+.288*((i+j+1)%2),[rose,violet,mint][(i+j+1)%3],milk,i===2)
       }
     }
   ],
   beauty:[
     ({chest,bottle,makeupMirror,bloom})=>{
       chest(rose);makeupMirror(.921,1.066,linen);bottle(-.371,.924,.149,.86,mint,brass);
       bottle(.377,.924,.174,.706,violet);bloom(.302,1.937,-.079,.093,rose)
     },
     ({stand,round,box,ball,bloom,hoop})=>{
       stand(milk);
       box(0,1.205,.061,.711,.617,.419,'#ffa9be',.145,id,glaze);
       round(0,1.532,.059,.142,.124,brass);
       ball(0,1.71,.059,[.192,.156,.167],violet,id,glaze);
       box(0,1.21,.27,.433,.295,.044,milk);
       bloom(0,1.21,.304,.097,rose);hoop(0,1.709,.083,.187,.019,brass)
     },
     ({chest,round,box,bottle,ball,pipe})=>{
       chest(violet);round(0,.986,.046,.478,.14,brass,.53,id,{scale:[1,1,.675]});
       for(const i of [-1,1]){
         round(i*.177,1.168,.108,.161,.253,i===1?light:linen);
         round(i*.177,1.303,.108,.164,.079,i===1?violet:rose);
         pipe([-.291,1.222,-.14],[-.329+i*.156,1.727,-.144],.03,oak);
         ball(-.33+i*.156,1.733,-.144,[.07,.139,.056],peach,[0,0,-i*20])
       }
       bottle(.205,1.045,-.097,1.291,butter,linen,true)
     }
   ],
   closets:[
     ({box,round,hanger,pipe,at})=>{
       for(const i of [-1,1]){
          box(i*.559,.096,0,.123,.19,.604,oak);
          round(i*.559,1.039,0,.048,1.926,brass)
       }
       pipe([-.638,1.95,0],[.638,1.95,0],.048,oak);
       for(const i of [-1,1])at(i*.247,0,i*.142,1,()=>hanger(1.957,1.127,i===1?rose:sea),[0,23,0]);
       box(0,.379,0,1.064,.299,.473,linen);
       box(0,.516,0,1.119,.102,.527,mint);box(0,.383,.244,.196,.063,.052,brass)
     },
     ({box,disc,ball,paw})=>{
       box(0,.104,0,.943,.192,.702,violet,.087);
       box(0,1.072,0,.913,1.872,.217,beech,.094,[-6,0,0]);
       box(0,1.084,.102,.78,1.723,.082,light,.037,[-6,0,0],glaze);
       for(const i of [-1,1])box(.124*i,1.392,.13,.043,.692,.021,milk,.01,[-6,0,-29]);
       disc(0,1.988,-.016,.136,.139,violet);paw(0,1.999,.059,.54,milk);
       for(const i of [-1,1])ball(.273*i,.23,.164,[.135,.071,.219],rose)
     },
     ({round,hoop,box,ball,pot})=>{
       round(0,.49,0,.401,.953,beech,.576);
       for(let j=0;j<6;j++)hoop(0,.081+.164*j,0,.413+.03*j,.033,j%2?oak:beech,id);
       for(const i of [-1,1]){
         hoop(i*.457,.958,0,.145,.025,oak,[0,90,0]);
         ball(.206*i,.936,-.057,[.294,.146,.348],i===1?violet:light)
       }
       box(.096,.869,.471,.474,.471,.151,rose,.074,[14,0,0]);
       box(.096,.715,.585,.46,.044,.023,linen,.012,[14,0,0]);
       box(.051,1.117,0,.654,.144,.478,milk,.065,[0,0,-9])
     }
   ],
   atelier:[
     ({pipe,pic,box,round,ball})=>{
       for(const i of [-1,1])pipe([i*.489,.028,.218],[i*.116,1.809,-.036],.049,oak);
       pipe([0,.021,-.309],[0,2.022,0],.044,beech);
       box(0,1.284,0,1.069,1.094,.104,oak);pic(0,1.284,.078,.986,1.011,light);
       box(0,.76,.137,1.257,.092,.314,beech);
       for(let i=-1;i<=1;i++)round(i*.251,.889,.178,.075,.134,[rose,butter,teal][i+1])
     },
     ({box,chest,disc,ball,paw})=>{
       chest(teal,.819,1.317);
       box(0,.877,-.071,.504,.087,.335,iris);
       box(0,1.047,-.084,.146,.404,.152,milk);
       box(0,1.45,-.087,1.221,.882,.217,milk,.088);
       box(0,1.492,.027,1.116,.673,.047,blue);
       paw(0,1.503,.063,1.37,linen);
       box(0,.853,.213,.701,.068,.221,light);
       for(let i=-2;i<=2;i++)box(i*.119,.883,.217,.099,.042,.142,linen);
       ball(.471,.899,.223,[.069,.061,.106],peach)
     },
     ({chest,box,ball,pot,book})=>{
       chest(milk,.764);
       box(0,1.392,-.175,1.116,1.276,.162,beech,.07);
       box(0,1.39,-.092,1.033,1.181,.064,'#bd8258');
       for(const [x,y,c,r]of [[-.231,1.666,light,11],[.201,1.643,paper,-8],[.024,1.221,rose,-15]]){
          box(x,y,-.029,.355,.371,.032,c,.009,[0,0,r]);
          ball(x,y+.135,0,.04,brass)
       }
       pot(.341,.764,.109,.827,teal,true);
       book(-.402,.762,.164,peach,.444);book(-.266,.762,.164,light,.408)
     }
   ],

   clinic:[
     ({box,chest,bottle})=>{
       chest(teal,.764);
       box(0,1.355,-.035,1.157,1.212,.628,linen,.082);
       for(const i of [-1,1]){
          box(i*.258,1.366,.281,.495,1.116,.072,light);
          box(i*.081,1.354,.336,.078,.26,.067,milk)
       }
       box(0,1.693,.345,.421,.161,.052,teal);
       box(0,1.693,.349,.147,.412,.049,teal)
     },
     ({chest,box,book,disc,paw})=>{
       chest(milk,.942);
       for(let i=-1;i<=1;i++){
          const h=.78+.119*(i+1);
          box(i*.324,.94+h/2,0,.297,h,.543,[blue,mint,teal][i+1]);
          box(i*.324,1.292,.274,.207,.33,.037,milk);
          disc(i*.324,1.069,.297,.056,.043,ink);
          box(i*.324,1.37,.298,.144,.037,.018,brass)
       }
     },
     ({stand,box,disc,hoop,bez,ball})=>{
       stand(mint);box(0,1.178,0,.813,.541,.607,rose,.113);
       disc(0,1.18,.299,.23,.064,linen);
       for(let i=0;i<8;i++){
          const a=i*TAU/8;
          disc(.163*Math.sin(a),1.18+.163*Math.cos(a),.34,.033,.021,berry)
       }
       bez([[-.449,1.481,0],[-.329,1.659,0],[0,1.708,0],[.329,1.659,0],[.449,1.481,0]],.099,berry);
       for(const i of [-1,1])ball(i*.414,1.505,0,[.151,.13,.162],berry);
       bez([[.427,1.496,0],[.546,1.326,0],[.497,1.062,0],[.364,1.008,0]],.024,ink)
     }
   ],
   stores:[
     ({box,parcel,bottle,book})=>{
       for(const i of [-1,1])box(i*.598,.976,0,.092,1.94,.672,oak);
       for(const y of [.126,.721,1.32,1.92])box(0,y,0,1.23,.077,.649,beech);
       for(const j of [-1,1])parcel(.274*j,1.354,.038,.863,j<0?light:beech);
       for(let i=0;i<5;i++)book(-.391+i*.18,.754,.082,[teal,light,butter,rose,blue][i],.422+.054*(i%2),.16);
       parcel(0,.164,.047,1.18)
     },
     ({box,paw,round,bottle})=>{
       for(let i=0;i<3;i++){
          const y=.31+.528*i;
          box(0,y,0,1.193,.546,.777,[sea,light,teal][i],.079);
          box(0,y,.388,1.06,.448,.103,linen,.048);
          box(0,y+.108,.452,.31,.082,.08,beech);
          paw(0,y-.063,.449,.54,[sea,teal,teal][i])
       }
       for(let i=-1;i<=1;i++)round(.281*i,1.8,.03,.132,.341,milk)
     },
     ({chest,box,disc,hoop,ball,paw})=>{
       chest(beech,1.081);
       box(0,1.449,0,.999,.758,.66,light,.12);
       box(0,1.45,.328,.673,.502,.061,ink);
       box(0,1.47,.349,.501,.371,.042,blue);
       box(0,1.7,.386,.589,.061,.059,milk);
       for(const i of [-1,1])disc(.411,1.42+.133*i,.348,.064,.047,milk);
       paw(0,.565,.446,1.02,blue)
     }
   ],
   mail:[
     ({parcel,box,pipe})=>{
       for(const i of [-1,1])pipe([i*.599,.025,0],[i*.599,1.772,0],.052,teal);
       for(const y of [.221,.805,1.391]){
         box(0,y,0,1.338,.079,.667,beech);
         for(const i of [-1,1])parcel(i*.276,y+.038,.038,.852,i===1&&y<1?milk:beech)
       }
       box(.23,1.842,.026,.311,.096,.277,peach)
     },
     ({box,round,pipe,disc,paw})=>{
       round(0,.094,0,.412,.177,berry,.336);
       round(0,.491,0,.191,.79,rose);
       box(0,1.246,0,.961,1.15,.737,'#e75a56',.154);
       box(0,1.787,0,1.036,.221,.78,'#f96e61',.109);
       box(0,1.533,.374,.608,.089,.039,ink);
       box(0,1.587,.39,.706,.071,.119,berry);
       box(0,1.189,.373,.531,.291,.026,linen);
       for(const i of [-1,1])pipe([i*.243,1.32,.394],[0,1.145,.394],.016,rose);
       disc(0,1.177,.403,.065,.026,rose);paw(0,.861,.388,.618,linen)
     },
     ({chest,round,ball,box})=>{
       chest(blue,1.105);
       round(0,1.192,.07,.383,.154,ink);
       ball(0,1.253,.07,[.343,.301,.343],brass,id,glaze);
       round(0,1.571,.071,.039,.169,oak);
       round(0,1.679,.071,.114,.084,brass)
     }
   ],
   trip:[
     ({disc,box,pipe,paw,ball})=>{
       for(const i of [-1,1]){
          disc(.351*i,.121,0,.116,.152,ink);
          pipe([.215*i,1.35,0],[.215*i,1.939,0],.042,beech)
       }
       box(0,1.927,0,.547,.109,.099,oak);
       box(0,.849,0,1.05,1.304,.673,butter,.151);
       for(const i of [-1,1])box(i*.331,.852,0,.091,1.313,.684,oak);
       box(0,.967,.343,.448,.391,.061,milk,.026,[0,0,-16]);
       paw(0,.961,.381,.926,sea);disc(-.195,.519,.347,.1,.033,rose)
     },
     ({chest,round,hoop,pipe})=>{
       chest(blue,.742);
       round(0,.789,0,.306,.124,brass);
       pipe([0,.813,0],[0,1.047,0],.046,brass);
       pipe([-.201,.932,0],[.201,2.038,0],.03,brass);
       hoop(0,1.484,0,.528,.032,brass)
     },
     ({round,arrows,pot})=>{
       round(0,.107,0,.419,.196,sea,.293);
       round(0,1.008,0,.062,1.92,beech);
       arrows(1.8,rose,1);arrows(1.496,blue,-1);arrows(1.197,teal,1);
       pot(-.314,0,.218,.993,linen)
     }
   ],

   memo:[
     ({chest,round,at,pipe,ball,box,bloom})=>{
       chest(rose,.989);
       round(-.126,1.227,0,.19,.493,butter,.211);
       bloom(-.131,1.225,.206,.101,rose);
       for(let i=-1;i<=1;i++)at(-.127,1.265,0,1,()=>{
         pipe([0,0,0],[0,.609,0],.037,[rose,sea,teal][i+1]);
         ball(0,.632,0,[.066,.137,.067],[violet,mint,peach][i+1]);
         round(0,.547,0,.052,.102,brass)
       },[0,0,-i*23]);
       for(let i=0;i<3;i++)box(.303,1.049+.111*i,.105,.401,.133,.371,[sea,milk,peach][i])
     },
     ({stand,camera,pic})=>{
        stand();camera(0,.897,.065,1.056,rose);
        pic(.235,1.768,-.216,.39,.481,light,[0,0,-12])
     },
     ({chest,box,pic,bloom,hoop})=>{
       chest(peach,.791);box(0,1.334,0,.923,1.116,.268,blue,.078);
       pic(.052,1.4,.146,.684,.667,light,[0,0,6]);bloom(.321,1.126,.229,.108,rose);
       for(let i=-1;i<=1;i++)hoop(-.436,1.338+.286*i,0,.159,.024,brass,id)
     }
   ],
   gallery:[
     ({box,round,bear,bloom})=>{
       box(0,.212,0,1.183,.411,.855,violet,.109);
       box(0,1.08,-.303,1.112,1.539,.119,light);
       for(let j=0;j<2;j++){
         const y=.419+j*.673;
         box(0,y,0,1.14,.091,.804,linen);
         for(const i of [-1,1])bear(i*.245,y+.049,.06,.953,[beech,mint,rose,peach][j*2+(i+1)/2])
       }
       for(const j of [-1,1])for(const i of [-1,1])round(i*.531,1.086,.313*j,.038,1.46,brass);
       box(0,1.85,0,1.225,.174,.893,violet,.081);bloom(0,1.879,.445,.122,linen)
     },
     ({stand,box,paw,ball})=>{
       stand(violet);
       box(0,1.416,0,.874,1.066,.224,blue,.07);
       box(-.293,1.421,0,.074,1.064,.242,light);
       box(.079,1.445,.113,.489,.518,.037,linen);
       paw(.079,1.417,.153,1.22,blue);ball(.362,.994,.078,[.032,.111,.024],rose)
     },
     ({chest,round,hoop,ball,disc,box})=>{
       chest(iris,.881);round(0,1.306,0,.349,.813,light,.376,id,glaze);
       for(let i=0;i<9;i++){
          const t=i*.637-2.574;
          ball(.251*Math.sin(t),1.113+.118*(i%4),.286,[.111,.133,.094],[rose,mint,butter][i%3])
       }
       round(0,1.74,0,.396,.139,brass);
       box(.261,1.441,.299,.052,.258,.035,milk,.017,[0,0,-16])
     }
   ],
   boutique:[
     ({hanger,round,box,paw})=>{
       round(0,.158,0,.538,.316,rose,.527);round(0,.959,0,.048,1.657,brass);
       hanger(1.919,1.311,blue);
       round(0,1.851,0,.373,.079,beech);
       round(0,1.95,0,.257,.195,butter,.219);
       round(0,1.905,0,.261,.073,rose)
     },
     ({stand,box,hoop,ball})=>{
       stand(milk);
       box(0,1.227,0,.834,.69,.738,peach,.085);
       box(0,1.512,0,.882,.181,.794,butter);
       box(0,1.242,0,.15,.732,.802,rose);
       for(const i of [-1,1])hoop(.175*i,1.756,0,.152,.044,rose,[0,0,i*31],{scale:[1,.693,1]});
       ball(0,1.664,0,.114,berry)
     },
     ({chest,box,paw,hoop,at})=>{
       chest(rose,.861);
       for(const i of [-1,1])at(i*.231,.856,i*.128,i>0?.773:1,()=>{
         box(0,.371,0,.606,.747,.336,i>0?blue:teal);
         hoop(0,.714,0,.16,.027,brass);paw(0,.38,.178,.998,linen)
       },[0,-17*i,0])
     }
   ]
 };
 const globe=({ball,hoop})=>{
   ball(0,0,0,.448,blue,id,{seg:26});
   for(const [x,y,w,h,r,c]of [[0,14,.21,.122,28,mint],[30,-14,.12,.21,-36,mint],[-91,22,.22,.16,21,leaf],[-77,-18,.115,.245,-6,leaf],[131,28,.237,.18,40,mint],[159,-31,.151,.12,-21,butter]]){
     const a=x*DEG,b=y*DEG;
     ball(.429*Math.sin(a)*Math.cos(b),.429*Math.sin(b),.429*Math.cos(a)*Math.cos(b),[w,h,.054],c,[-y,x,r])
   }
   hoop(0,0,0,.45,.006,light,id)
 };
 function free(part){
   const i=G.ms.indexOf(part);if(i>=0)G.ms.splice(i,1);
   if(gl?.isContextLost()!==false)return;
   gl.deleteVertexArray(part.vao);gl.deleteBuffer(part.ib);gl.deleteBuffer(part.vb)
 }
 function trim(n=0){
   while(cache.size>n){
     const key=cache.keys().next().value;
     const parts=cache.get(key);
     cache.delete(key);
     for(const part of parts)free(part)
   }
 }
 function build(zone){
   const max=W.lowP?1:3;
   if(cache.has(zone)){
     const v=cache.get(zone);
     cache.delete(zone);cache.set(zone,v);trim(max);
     return v
   }
   trim(max-1);
   const v=[];
   try{
     v.push(surround(zone));
     v.push(sides(zone));
     for(const fn of models[zone])v.push(sculpt(fn));
     if(zone==='trip')v.push(sculpt(globe));
     cache.set(zone,v);
     return v
   }catch(err){v.forEach(free);throw err}
 }
 function draw(zone,L,e){
   BluuRooms.position(zone);
   if(!e.slice)e.slice=[0,1,3.9,1];
   const parts=build(zone),x=ZONES[zone].x;
   const add=(m,w,tint)=>L.push({m,w,tint,bump:.63,stagePiece:1});
   const w0=M.trs([x,0,0],Q.id());
   add(parts[0],w0);
   if(e.slice[1]<.999||G.w/G.h>1.23||Math.abs(W.look[0]-x)>1.48||W.zm>1.25)
      L.push({m:parts[1],w:w0,stagePiece:1,cast:0,bump:.48});
   for(let j=0;j<3;j++){
     const k='lf_'+zone+'_'+j,f=HOME.furn[k];
     const w=M.trs([f.x,0,f.z],Q.y(f.yaw||0));
     add(parts[j+2],w,f.tint);
     if(j===1&&parts[5])add(parts[5],M.mul(w,M.trs([0,1.484,0],Q.ypr(Brain.reduce?0:W.time*.394,0,-.35))))
   }
   if(W.party<=.02)e.lamps=[-1,1].map(i=>({p:[x+2.62*i,2.217,-1.036],r:4.7,c:[2.1,1.43,.893].map(v=>v*e.lampK)}))
 }
 return {draw,trim,cache}
})();
