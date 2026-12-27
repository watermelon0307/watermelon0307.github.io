// 每個物件只有一個操作目標。轉軸各自留在門、印表機和貓咪的關節。
import {cheeseCat} from '../living/cheese-cat.mjs';
const butter=0xffdb83,cream=0xfff2d4,milk=0xfff9e9,walnut=0x965130,ginger=0xe78a38,
  apricot=0xffae56,peach=0xff8964,teal=0x2e806f,jade=0x75c7b4,mint=0xb0e5ce;
const turn=Math.PI/2;

export function counter(root,k){
  const {group,box,ball,ring,disk,face,shadow,paw,gold,gilt}=k;
  const base=group(root);
  // 夾層底座和拼木地面
  box(base,walnut,0,-.37,0,10.5,.46,6.38,.22);
  box(base,gold,0,-.22,0,10.6,.21,6.48,.1);
  box(base,0xe2a26a,0,-.10,0,10.63,.33,6.51,.16);
  box(base,0xffdfa4,0,.028,0,10.47,.16,6.35,.08);
  for(let i=-3;i<=3;i++)box(base,i%2?0xffd99a:0xffe2ae,0,.103,i*.885,10.31,.046,.868,.02);
  for(let i=-3;i<=3;i++)for(let side of [-1,1])
    box(base,0xeab986,(i%2?.12:1.25)+side*2.46,.126,i*.885,.014,.004,.847);
  // 後方圓拱
  const wall=group(base,0,.12,-2.45);
  box(wall,apricot,0,1.30,0,9.82,2.6,.57,.27);
  box(wall,0xffe2a7,0,1.3,.19,9.66,2.55,.32,.15);
  face(wall,ginger,0,2.26,0,2.77,.45);
  ring(wall,gold,0,2.26,.23,2.64,.119);
  face(wall,butter,0,2.26,.22,2.53,.17);
  ring(wall,cream,0,2.26,.28,2.4,.068);
  face(wall,0xffe7ac,0,2.26,.3,2.31,.12);
  for(let i=-3;i<=3;i++){
    const a=i*.318;
    const p=group(wall,2.11*Math.sin(a),2.26+2.11*Math.cos(a),.365);
    p.rotation.z=-a;
    box(p,ginger,0,0,0,.07,i%2?.16:.25,.045,.02);
  }
  for(const side of [-1,1]){
    const wing=group(wall,side*3.385,0,.04);
    box(wing,0xc77d45,0,2.65,0,2.88,.15,1.13,.072);
    for(let i=-4;i<5;i++)box(wing,apricot,i*.29,1.38,.304,.17,2.22,.1,.05);
  }
  const bush=group(base,3.91,2.86,-2.39);
  disk(bush,cream,0,.32,0,.49,.64,.36);
  ring(bush,gilt,0,.59,0,.474,.06,true);
  disk(bush,walnut,0,.642,0,.43,.04);
  for(let i=0;i<7;i++){
    const a=i*2.4,lean=i===0?.09:.69+i*.065;
    const leaf=group(bush,0,.59,0);leaf.rotation.y=a;leaf.rotation.z=lean;
    ball(leaf,[teal,jade,0x6bb68a][i%3],0,.447,0,.205,.60,.145);
  }
  const books=group(base,-3.48,2.86,-2.33);
  for(let i=0;i<5;i++){
    const h=[1.13,1.36,1.23,.93,1.09][i],b=group(books,(i-2)*.388,0,0);
    box(b,[teal,jade,cream,peach,ginger][i],0,h/2,0,.348,h,.755,.05);
    box(b,gold,0,h-.2,.38,.30,.065,.025,.012);
    box(b,milk,0,h*.45,.38,.14,.21,.025,.012);
  }
  // 櫃台
  const desk=group(root,0,.126,.524,'desk');
  shadow(desk,0,.004,0,6.9,3.5,.42);
  box(desk,walnut,0,.165,0,4.33,.29,1.78,.11);
  box(desk,gold,0,.287,0,4.22,.12,1.68,.058);
  box(desk,0xe4974e,0,.9,0,4.08,1.3,1.51,.22);
  for(let i=-9;i<=9;i++)box(desk,apricot,i*.204,.9,.744,.156,1.21,.136,.067);
  box(desk,walnut,0,1.52,0,4.45,.31,1.94,.15);
  box(desk,gilt,0,1.637,0,4.51,.19,1.96,.09);
  box(desk,cream,0,1.748,0,4.60,.21,2.01,.1);
  face(desk,gold,0,.97,.845,.567,.1);
  face(desk,teal,0,.97,.90,.487,.06);
  ring(desk,gilt,0,.97,.924,.491,.038);
  paw(desk,gilt,0,1,.942,.91);
  // 櫃台兩邊的零錢。
  for(const [x,z,n] of [[-1.72,.15,3],[-1.39,.57,1],[1.54,.40,2],[1.83,-.03,4]]){
    shadow(desk,x,1.859,z,.89,.87);
    for(let i=0;i<n;i++)k.coin(desk,x,1.912+i*.093,z,.79,i===n-1);
  }
}

export const chizu=(root,k)=>cheeseCat(root,k,{desk:true}).pose;

export function strongbox(root,k){
  const {group,box,ring,ball,face,coin,shadow,gold,gilt,paw}=k;
  const safe=group(root,-3.474,.126,-.907,'accounts');
  safe.rotation.y=.173;
  shadow(safe,0,.011,0,4.59,3.74,.55);
  box(safe,teal,0,.31,0,2.76,.612,2.236,.158);
  box(safe,gilt,0,.546,0,2.808,.119,2.25,.056);
  box(safe,jade,0,.626,0,2.84,.145,2.279,.072);
  const vault=group(safe,0,.534,0);
  box(vault,0x459982,0,1.58,0,2.81,2.744,2.207,.278);
  box(vault,mint,0,1.667,.077,2.77,2.626,2.191,.272);
  box(vault,teal,0,1.69,.955,2.519,2.34,.597,.231);
  box(vault,0x194740,0,1.69,1.178,2.292,2.165,.17,.078);
  for(const [x,n] of [[-.59,4],[0,6],[.59,5]])
    for(let i=0;i<n;i++)coin(vault,x,.77+i*.084,1.296,.71,i===n-1);
  box(vault,walnut,0,1.514,1.299,2.196,.079,.39,.034);
  for(let i=0;i<3;i++)box(vault,butter,0,1.717+i*.302,1.347,1.47,.28,.352,.069);
  const hinge=group(vault,-1.127,1.69,1.45);
  const door=group(hinge,1.127);
  box(door,jade,0,0,0,2.27,2.12,.28,.14);
  box(door,mint,0,0,.114,2.13,1.986,.206,.103);
  for(const i of [-1,1])for(const j of [-1,1])face(door,gold,i*.807,j*.78,.217,.066,.056);
  for(const side of [-1,1]){
    k.disk(door,gilt,-1.118,side*.652,0,.105,.47);
    k.disk(door,gold,-1.118,side*.652,0,.118,.073);
  }
  face(door,teal,0,0,.249,.707,.129);
  ring(door,gold,0,0,.324,.631,.078);
  for(let i=0;i<12;i++){
    const p=group(door,0,0,.316);p.rotation.z=i*Math.PI/6;
    box(p,gilt,0,.501,0,.039,.094,.019,.009);
  }
  const dial=group(door,0,0,.416);
  for(let i=0;i<3;i++){
    const spoke=group(dial);spoke.rotation.z=i*Math.PI*2/3;
    box(spoke,gold,0,.28,0,.13,.555,.111,.055);
    ball(spoke,gilt,0,.519,0,.122);
  }
  face(dial,gold,0,0,.066,.291,.21);
  face(dial,cream,0,0,.172,.215,.046);
  paw(dial,ginger,0,.019,.207,.46);
  return t=>{
    dial.rotation.z=-Math.min(1,t*2.8)*1.31;
    hinge.rotation.y=-Math.max(0,t-.34)*1.38;
  };
}

export function purse(root,k){
  const {group,box,face,shadow,paw,gold,gilt}=k;
  const w=group(root,-2.875,.131,2.434,'bank');
  w.scale.set(.915,.78,.90);
  w.rotation.y=.169;
  shadow(w,0,.002,0,4.58,1.83,.55);
  box(w,0x994729,0,.723,-.049,2.721,1.453,.711,.186);
  box(w,ginger,0,.804,-.17,2.715,1.509,.396,.144);
  const cards=[];
  for(let i=0;i<3;i++){
    const card=group(w,0,1.435-i*.182,-.052+i*.121);
    box(card,[teal,gilt,0x87bfce][i],0,0,0,2.279,1.096,.093,.046);
    box(card,gold,-.72,.246,.052,.327,.261,.027,.013);
    for(const j of [-1,1])box(card,gilt,-.72,.246+j*.053,.065,.264,.02,.005);
    box(card,cream,.56,.305,.052,.731,.059,.012);
    cards.push(card);
  }
  box(w,0xcf6227,0,.782,.246,2.786,1.372,.375,.168);
  box(w,0xf5923d,0,.812,.408,2.68,1.241,.18,.09);
  for(let i=-7;i<=7;i++)for(const j of [-1,1])
    box(w,butter,i*.153,.809+j*.517,.498,.084,.022,.012);
  for(let i=-2;i<=2;i++)box(w,butter,-1.23,.808+i*.149,.498,.021,.075,.012);
  box(w,walnut,.929,.8,.464,.97,.66,.264,.116);
  box(w,ginger,.936,.807,.542,.945,.611,.18,.09);
  face(w,gold,.729,.802,.642,.225,.109);
  face(w,gilt,.729,.802,.696,.158,.049);
  paw(w,cream,-.695,.827,.492,.77);
  return t=>{
    cards.forEach((c,i)=>{
      c.position.y=1.435-i*.182+(.318-i*.071)*t;
      c.rotation.z=(1-i)*.098*t;
    });
  };
}

export function jar(root,k){
  const {group,box,ball,ring,disk,lathe,path,shadow,coin,paint,paw,face,gold,gilt}=k;
  const jar=group(root,3.479,.13,-.811,'funds');
  disk(jar,teal,0,.145,0,1.293,.281);
  ring(jar,gilt,0,.2,0,1.245,.083,true);
  disk(jar,jade,0,.32,0,1.286,.11);
  const glassware=group(jar,0,.361,0);
  jar.rotation.y=-.093;
  shadow(jar,0,.004,0,3.73,3.56,.47);
  // 薄玻璃和反光條分層，行動裝置無須為了透明材質再次繪製全景。
  const glass=paint(0x9debd6,{roughness:.15,transparent:true,opacity:.43,depthWrite:false});
  const glassEdge=paint(0xc3f3df,{roughness:.14,transparent:true,opacity:.63,depthWrite:false});
  const high=paint(0xfffdf2,{transparent:true,opacity:.84,depthWrite:false});
  lathe(glassware,glass,0,0,0,[[.03,.059],[.85,.059],[1.10,.096],[1.24,.20],[1.30,.35],[1.31,.63],[1.3,1.675],[1.246,1.98],[1.09,2.17],[.896,2.3],[.841,2.48],[.842,2.75]]);
  ring(glassware,glassEdge,0,.17,0,1.097,.136,true);
  ring(glassware,glassEdge,0,2.561,0,.864,.092,true);
  disk(glassware,mint,0,.141,0,1.079,.109);
  disk(glassware,gold,0,2.347,0,.91,.198);
  ring(glassware,gilt,0,2.417,0,.888,.045,true);
  const lid=group(glassware,0,2.697,0);
  disk(lid,walnut,0,0,0,.956,.165,.882);
  disk(lid,ginger,0,.125,0,1.02,.21,1.02);
  ring(lid,butter,0,.205,0,.975,.056,true);
  disk(lid,butter,0,.239,0,.966,.032);
  box(lid,walnut,0,.256,0,.947,.04,.169,.019);
  box(lid,0x5d321d,0,.272,0,.857,.019,.098);
  path(glassware,high,.053,[[-.911,2.048,.8],[-1.096,1.815,.711],[-1.129,1.516,.698],[-1.132,1.21,.68]]);
  path(glassware,high,.03,[[1.023,.421,.798],[1.115,.562,.711],[1.155,1.112,.663]]);
  ball(glassware,high,-1.148,.975,.64,.067,.116,.05);
  const ribbon=group(glassware,0,2.404,.868);
  for(const s of [-1,1]){
    ball(ribbon,peach,s*.249,0,.118,.288,.20,.116).rotation.z=s*.332;
    box(ribbon,peach,s*.165,-.221,.16,.154,.503,.083,.04).rotation.z=s*.531;
  }
  ball(ribbon,0xff633e,0,0,.201,.151,.151,.132);
  const badge=group(glassware,0,1.50,1.299);
  face(badge,gilt,0,0,0,.531,.053);
  face(badge,milk,0,0,.036,.462,.046);
  paw(badge,ginger,0,.03,.071,.965);
  // 只表達進度，每一層是十分之一，隱藏金額時也會收起堆疊。
  const layers=Array.from({length:10},(_,i)=>{
    const row=group(glassware,0,.283+i*.168,0);
    row.rotation.y=.13*i;
    for(let j=0;j<3;j++){
      const a=j*2*Math.PI/3;
      coin(row,.625*Math.sin(a),0,.625*Math.cos(a),1.34,false);
    }
    return row;
  });
  return (t,progress)=>{
    lid.position.y=2.697+.178*t;lid.rotation.z=-t*.103;
    for(let i=0;i<layers.length;i++)layers[i].visible=i<Math.ceil(progress*10);
  };
}

export function printer(root,k){
  const {group,box,ball,shadow,ring,paw,gilt}=k;
  const p=group(root,2.650,.132,2.145,'review');p.scale.setScalar(.85);
  p.rotation.y=-.213;
  shadow(p,0,.005,0,3.33,2.237,.46);
  box(p,0xbd4f28,0,.305,0,2.242,.573,1.485,.21);
  box(p,peach,0,.634,0,2.31,1.101,1.547,.231);
  box(p,0xffbb91,0,1,0,2.282,.433,1.554,.185);
  box(p,0x843a26,0,1.204,-.116,1.706,.067,.337,.033);
  box(p,0x843a26,-.218,.66,.78,1.278,.132,.035,.017);
  ball(p,gilt,.804,.622,.785,.109,.109,.066);
  ring(p,0xf67242,.806,.624,.785,.127,.036);
  const slip=group(p,0,1.241,-.147);
  slip.rotation.x=-.2;
  box(slip,milk,0,.329,0,1.377,1.4,.056,.022);
  for(let i=-6;i<=6;i++)box(slip,milk,i*.099,.989,0,.089,.13,.032).rotation.z=.549;
  paw(slip,peach,0,.722,.023,.55);
  for(let i=0;i<4;i++){
    const y=.423-.146*i;
    box(slip,walnut,-.277,y,.029,.562,.036,.011);
    box(slip,ginger,.321,y,.029,.413,.036,.011);
  }
  return t=>{slip.position.y=.963+t*.496;};
}

export function journal(root,k){
  const {group,box,ring,shadow,disk,gilt}=k;
  const j=group(root,.001,.134,2.35,'journal');
  j.rotation.y=-.052;
  shadow(j,0,.003,0,3.843,2.143,.44);
  const book=group(j,0,.163,0);
  box(book,teal,0,0,0,2.697,.174,1.659,.082);
  box(book,peach,.978,.03,.62,.22,.031,.835,.015);
  for(const s of [-1,1]){
    const page=group(book,.627*s,.175,0);
    page.rotation.z=-s*.060;
    box(page,butter,0,0,0,1.23,.192,1.493,.063);
    box(page,milk,0,.101,0,1.202,.048,1.476,.024);
    box(page,peach,-.111,.135,-.484,.61,.013,.094);
    for(let i=0;i<4;i++)box(page,jade,0,.129,-.222+i*.205,.82,.016,.035);
  }
  for(let i=-2;i<=2;i++){
    const r=ring(book,gilt,0,.271,.271*i,.13,.034);
    r.scale.y=1.13;
  }
  const pen=group(book,.692,.409,.089);
  pen.rotation.set(turn,0,-.393,'ZXY');
  disk(pen,ginger,0,0,0,.067,1.261);
  disk(pen,peach,0,-.663,0,.069,.122);
  disk(pen,gilt,0,-.556,0,.075,.098);
  disk(pen,cream,0,.738,0,.006,.222,.067);
  disk(pen,walnut,0,.838,0,.005,.044,.021);
  return t=>{book.rotation.x=.106+t*.206;book.position.y=.183+t*.195;};
}
