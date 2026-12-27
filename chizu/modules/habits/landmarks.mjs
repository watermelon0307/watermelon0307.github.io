import {flower,plant,tree} from './habitat.mjs';
const cream=0xffeac2,white=0xfffaed,toffee=0xe8a956,wood=0xac6030,red=0xe36043,
      green=0x68aa60,blue=0x579aa5,tile=0x51887b;
const houses={library:blue,cabin:red,studio:0xf19353,cafe:0xbd6765,pethouse:0xe6755e,greenhouse:0x70c3a3,lab:0x8791c3,tent:0xf4a831};

function house(g,k,id){
  const {box,face,shape,gold,paw,shadow,dark}=k;
  const hut=id==='pethouse'||id==='tent',roof=houses[id];
  if(hut)g.scale.multiplyScalar(.702);
  shadow(g,0,.014,0,4.842,3.56,.32);
  box(g,toffee,0,.13,0,2.327,.26,1.757,.1);
  const glass=id==='greenhouse';
  const light=glass?0xbce5c1:cream;
  const edge=glass?tile:white;
  shape(g,light,0,.248,0,[[-.997,0],[-.997,.941],[0,1.631],[.997,.941],[.997,0]],1.393,.064);
  for(const s of [-1,1]){
    if(!hut){
      box(g,edge,s*.669,.821,.747,.481,.617,.151,.071);
      box(g,0x5d807c,s*.669,.831,.827,.378,.477,.054,.024);
      box(g,edge,s*.669,.831,.864,.04,.469,.024);
      box(g,edge,s*.669,.831,.864,.379,.04,.024);
      box(g,wood,s*.669,.503,.898,.613,.078,.189,.037);
      box(g,edge,s*1.058,.815,0,.082,.625,.841,.04);
      box(g,0x7ca697,s*1.1,.818,0,.036,.516,.715,.014);
    }
    const surf=box(g,roof,s*.589,1.604,0,1.524,.251,1.91,.096);
    surf.rotation.z=-s*.61;
    for(let i=0;i<6;i++)box(g,roof,s*.596,1.666,(i-2.5)*.299,1.532,.209,.07,.033).rotation.z=-s*.61;
    box(g,roof,s*.603,1.594,.939,1.529,.253,.181,.071).rotation.z=-s*.61;
  }
  if(!hut&&!glass){
    box(g,roof,-.688,1.772,-.417,.319,.748,.383,.045);
    box(g,cream,-.688,2.146,-.417,.408,.122,.468,.04);
  }
  box(g,wood,0,.659,.754,hut?.835:.518,.892,.145,.069);
  if(hut)box(g,dark,0,.569,.822,.701,.718,.055,.024);
  else face(g,gold,.152,.651,.857,.053,.072);
  box(g,toffee,0,.125,.985,.741,.211,.409,.093);
  face(g,roof,0,1.414,.779,.226,.114);
  if(id==='pethouse')paw(g,gold,0,1.421,.845,.449);
  else if(id==='library'){
    for(const s of [-1,1])box(g,white,s*.068,1.412,.858,.126,.193,.05,.021).rotation.z=s*.169;
  }else face(g,white,0,1.414,.841,.123,.047);
}

function tower(g,k,id){
  const {disk,ball,face,gold,dark,box,ring,shadow}=k;
  const observatory=id==='observatory',mill=id==='windmill';
  const c=observatory?0x646eaa:mill?tile:red;
  shadow(g,0,.013,0,3.748,2.984,.321);
  disk(g,cream,0,.731,0,observatory?.78:.47,1.461,observatory?.83:.648);
  const r=observatory?.797:.502;
  for(let j=0;j<2;j++)ring(g,c,0,j?.355:1.332,0,r+(j&&!observatory?.081:0),.078,true);
  if(observatory){
    ball(g,c,0,1.395,0,.789,.841,.789);
    ring(g,0x8c94d3,0,1.378,0,.738,.086).rotation.y=-.31;
    const tube=disk(g,blue,.077,1.977,.686,.178,1.235);
    tube.rotation.x=.898;
    face(g,0x263452,.079,2.352,1.16,.145,.069).rotation.x=-.667;
    for(const x of [-1,0,1])face(g,dark,x*.485,.83,x?.593:.788,.132,.109);
  }else{
    disk(g,c,0,1.753,0,.085,.701,.674);
    ball(g,gold,0,2.161,0,.118);
    if(mill){
      for(let i=0;i<4;i++){
        const vane=k.group(g,0,1.428,.825);
        vane.rotation.z=i*Math.PI/2+.624;
        box(vane,wood,0,.591,0,.083,1.147,.136,.035);
        box(vane,white,.097,.802,0,.255,.734,.1,.047);
      }
      face(g,gold,0,1.416,.95,.152,.196);
    }else{
      disk(g,red,0,.713,0,.568,.245,.604);
      face(g,blue,0,1.114,.538,.153,.125);
    }
  }
}

function seat(g,k,id){
  const {box,ball,disk,shadow,path,dark,gold}=k;
  shadow(g,0,.011,0,2.936,1.725,.27);
  if(id==='hammock'||id==='swing'||id==='garland'){
    const top=id==='swing'?1.634:1.125;
    for(const x of [-.877,.877])disk(g,wood,x,top/2,0,.064,top,.09);
    if(id==='swing'){
      box(g,wood,0,top,0,1.972,.138,.156,.059);
      for(const x of [-.366,.366])disk(g,toffee,x,.97,0,.025,1.2);
      box(g,red,0,.355,0,.883,.109,.349,.051);
    }else{
      const flag=id==='garland';
      path(g,flag?toffee:blue,flag?.023:.128,[[-.862,1,0],[-.419,flag?.774:.517,0],[0,flag?.714:.426,0],[.419,flag?.774:.517,0],[.862,1,0]]);
      if(flag)for(let i=-2;i<=2;i++)ball(g,[red,blue,cream][(i+2)%3],i*.331,.641+i*i*.04,0,.122,.169,.106);
      else box(g,white,-.446,.678,.017,.295,.129,.378,.06).rotation.z=-.56;
    }
    return;
  }
  const keys=id==='piano',bench=id==='bench',h=bench?.398:.602;
  const c=keys?dark:wood;
  box(g,c,0,h,0,1.491,.155,.685,.075);
  for(const x of [-.553,.553])box(g,c,x,h/2,0,.126,h,.546,.047);
  if(bench||keys){
    box(g,c,0,h+.354,-.29,1.458,.68,.147,.071);
    if(keys){
      for(let i=-5;i<=5;i++){
        box(g,white,i*.121,h+.116,.181,.111,.091,.371);
        if(i%3!==0)box(g,dark,i*.121+.06,h+.197,.058,.05,.104,.194);
      }
      box(g,gold,0,h+.485,-.218,.377,.039,.032);
    }else box(g,toffee,0,h+.377,-.211,1.334,.114,.068,.029);
  }
  if(id==='desk'){
    box(g,cream,.215,h+.101,.01,.569,.064,.504,.032);
    box(g,blue,-.434,h+.203,0,.264,.245,.226,.06);
    disk(g,red,-.457,h+.462,0,.038,.496).rotation.z=.16;
  }
}

function seasonal(g,k,id){
  const {disk,ball,shadow,box,ring,gold,dark}=k;
  shadow(g,0,.019,0,1.564,1.269,.246);
  if(id==='snowman'||id==='rabbitmoon'){
    for(const y of [.361,.923])ball(g,white,0,y,0,y<.4?.411:.328);
    for(const s of [-1,1]){
      if(id==='rabbitmoon')ball(g,white,s*.135,1.345,0,.114,.259,.111);
      else box(g,wood,s*.538,.499,0,.44,.08,.087,.036).rotation.z=s*.467;
      ball(g,dark,s*.117,.982,.298,.046);
    }
    ring(g,red,0,.713,0,.274,.074,true);
    ball(g,0xff7e2d,0,.851,.33,.067,.054,.124);
  }
  if(id==='pumpkin'){
    for(let i=0;i<6;i++)ball(g,0xefa321,Math.sin(i*1.047)*.213,.299,Math.cos(i*1.047)*.213,.223,.311,.24);
    disk(g,green,0,.671,0,.067,.245).rotation.z=-.25;
  }
  if(id==='firework'||id==='campfire'){
    for(let i=0;i<6;i++){
      const a=i*1.047;
      if(id==='campfire')ball(g,wood,Math.sin(a)*.231,.109,Math.cos(a)*.231,.114,.104,.346).rotation.y=a;
      const b=ball(g,i%2?red:gold,Math.sin(a)*.125,.392,Math.cos(a)*.125,.111,.312,.125);
      b.rotation.z=-Math.sin(a)*.214;
    }
  }
}

export function landmark(g,k,data,season){
  const {id}=data;
  const {box,face,ring,ball,disk,gold,dark,shadow}=k;
  if(data.f)g.scale.x*=-1;
  if(Object.hasOwn(houses,id))return house(g,k,id);
  if(['observatory','windmill','lighthouse'].includes(id))return tower(g,k,id);
  if(['tree','blossom','sakura','pine','palm','xmas'].includes(id))return tree(g,k,id,season);
  if(['lamp','lantern'].includes(id)){
    const c=id==='lamp'?tile:red;
    shadow(g,0,.014,0,1.143,1.121);
    disk(g,c,0,.651,0,.056,1.299,.097);
    disk(g,c,0,.131,0,.14,.261,.186);
    ball(g,k.paint(0xffca4a,{emissive:0x9e5127}),0,1.38,0,.23,.3,.23);
    for(const y of [1.144,1.626])disk(g,c,0,y,0,y<1.3?.236:.065,.163,.247);
  }else if(['table','desk','swing','bench','piano','hammock','garland'].includes(id))seat(g,k,id);
  else if(id==='seed')plant(g,k,{...data,kind:data.plant});
  else if(id==='flowers'||id==='sunflower'){
    for(let i=-1;i<=1;i++){
      const h=id==='sunflower'?(i===0?1.128:.683):.399;
      disk(g,green,i*.321,h/2,0,.028,h);
      flower(g,k,i*.321,h,i===0?.15:0,id==='sunflower'?0xffbc0e:[red,white,0xffabca][i+1]);
    }
  }else if(id==='mushroom'||id==='bush'){
    for(let i=-1;i<=1;i++)if(id==='bush')ball(g,i?green:0x87c451,i*.329,.274,-.036*i,.392,i?.343:.506,.457);
    else{
      disk(g,cream,i*.311,.153,.114*i,.091,.246);
      ball(g,i?0xf1835a:red,i*.311,i?.274:.385,.114*i,.231,.207,.217);
      ball(g,cream,i*.311,i?.374:.499,.114*i+.182,.048);
    }
  }else if(id==='pond'||id==='rock'||id==='path'){
    const pool=id==='pond';
    ball(g,pool?0x7bc3cc:0xd4c0a6,0,.011,0,pool?.961:.377,id==='rock'?.289:.04,pool?.674:.28);
    if(pool){
      for(let j=0;j<7;j++)ball(g,0xbeb29b,.899*Math.cos(j*.469),.074,-.599*Math.sin(j*.469),.166,.096,.15);
      disk(g,green,.31,.059,.174,.179,.027);
      flower(g,k,.31,.129,.191,0xffb9d0).scale.setScalar(.551);
    }
  }else if(['fence','wood','bridge','boat'].includes(id)){
    for(let i=-2;i<=2;i++){
      const h=id==='fence'?.64:.153;
      box(g,toffee,i*.257,h/2+.03,0,.248,h,id==='fence'?.143:.765,.065);
    }
    if(id==='fence')box(g,wood,0,.464,.081,1.563,.141,.082,.033);
    if(['boat','bridge'].includes(id))for(const s of [-1,1])box(g,wood,0,.286,s*.36,1.417,.201,.098,.042);
  }else if(id==='sign'||id==='mailbox'||id==='easel'){
    disk(g,wood,0,.416,0,.063,.816);
    if(id==='mailbox'){
      box(g,red,0,.848,0,.664,.52,.585,.168);
      box(g,cream,0,.823,.299,.427,.092,.039,.016);
    }else{
      box(g,id==='sign'?toffee:cream,0,.838,0,.861,id==='sign'?.394:.809,.114,.049);
      if(id==='easel')flower(g,k,.054,.834,.091);
      else for(const y of [.774,.894])box(g,wood,0,y,.06,.547,.031,.026);
    }
  }else if(id==='books'||id==='picnic'){
    if(id==='picnic'){
      box(g,0xf8b1a3,0,.036,0,1.572,.072,1.204,.035);
      for(let i=-2;i<=2;i++)box(g,cream,i*.314,.074,0,.052,.016,1.177);
      ball(g,red,-.442,.173,.232,.112);
      g=k.group(g,.24,.071,-.11);g.scale.setScalar(.655);
    }
    for(let i=0;i<3;i++){
      const b=k.group(g,0,.107+i*.21,0);b.rotation.y=(i-1)*.274;
      box(b,[tile,red,blue][i],0,0,0,.749,.211,.524,.04);
      box(b,cream,0,0,.269,.657,.127,.039,.016);
    }
  }else if(id==='well'){
    disk(g,wood,0,.244,0,.488,.486);
    ring(g,toffee,0,.511,0,.429,.117,true);
    disk(g,blue,0,.499,0,.322,.038);
  }else if(id==='telescope'){
    for(const x of [-1,1])disk(g,wood,x*.153,.34,0,.046,.76).rotation.z=x*.416;
    disk(g,blue,0,.834,0,.16,.912).rotation.z=-1.053;
    face(g,gold,.069,.853,.167,.082,.041);
    ball(g,dark,.39,1.048,0,.161);
  }else seasonal(g,k,id);
}
