// 每株植物保留像素島的種類、成長階段、花色與位置。打過卡的會有金邊。
import {FOLK} from '../../pixel/folk.mjs';
const green=0x58a965,mint=0x88c55c,soil=0x895125,wood=0xb96e36,white=0xfff6de;
const tau=Math.PI*2;
export function flower(parent,k,x,y,z,color=0xff9cb3,dots=5){
  const {ball,group}=k,petals=group(parent,x,y,z);
  petals.rotation.x=-.52;
  for(let i=0;i<dots;i++){
    const a=tau*i/dots,p=ball(petals,color,.124*Math.sin(a),.124*Math.cos(a),0,.097,.143,.075);
    p.rotation.z=-a;
  }
  ball(petals,0xffac1b,0,0,.081,.108);
  return petals;
}

export function plant(base,k,{stage=0,color,kind,done}){
  const {ball,disk,ring,gold,group,shadow}=k;
  const fill=/^#[0-9a-f]{6}$/i.test(color)?color:0xfe8b73;
  const cactus=kind==='cactus',tree=kind==='mini',herb=kind==='herb'||kind==='clover';
  const h=[.138,.289,.406,.53,.79,.986][stage]||.138;
  shadow(base,0,.012,0,1.37,1.333,.244);
  disk(base,0xc68047,0,.07,0,.35,.126,.275);
  ring(base,done?gold:0xe2ac74,0,.152,0,.321,done?.05:.032,true);
  disk(base,soil,0,.14,0,.31,.045);
  if(stage<1){ball(base,fill,0,.194,0,.139,.123,.122);return;}
  if(cactus){
    ball(base,0x529976,0,h/2+.112,0,.19,h/2+.08,.19);
    for(let i=1;i<=Math.min(2,stage-1);i++){
      const s=i===1?-1:1;
      ball(base,green,s*.192,h*.51+.12,0,.126,.077,.11);
      ball(base,green,s*.267,h*.51+.186,0,.084,.155,.088);
    }
  }else{
    disk(base,tree?wood:green,0,.113+h/2,0,tree?.054:.033,h,tree?.092:.046);
    for(let i=0;i<Math.min(6,stage+1);i++){
      const joint=group(base,0,.156+h*(.295+i*.115),0);
      joint.rotation.y=i*2.731;
      const leaf=ball(joint,i%2?green:mint,.143,.06,0,.189,.074,.091);
      leaf.rotation.z=.478;
    }
  }
  const y=h+.172;
  if(tree&&stage>2){
    ball(base,green,0,y-.087,0,.384,.433,.363);
    ball(base,0x95c95c,-.064,y+.147,.023,.285,.253,.278);
    if(stage>=4)for(let i=0;i<stage-2;i++)ball(base,fill,Math.cos(i*2.44)*.269,y+(i%2?-.13:.093),.253,.105);
  }else if(stage===4||kind==='tulip'&&stage>=4){
    for(let i=0;i<3;i++)ball(base,fill,(i-1)*.071,y,.034*i,.107,.164,.103).rotation.z=(1-i)*.385;
  }else if(stage===5){
    if(kind==='berry'){
      for(let i=0;i<5;i++)ball(base,fill,.113*Math.cos(i*2.37),y-i*.044,.131+.07*Math.sin(i*2.37),.109);
    }else flower(base,k,0,y,0,fill,kind==='lily'?6:herb?4:5);
  }
}

export function tree(base,k,id,season){
  const {ball,disk,ring,group,shadow}=k;
  const cherry=['sakura','blossom'].includes(id),pine=['pine','xmas'].includes(id);
  const shade=cherry?0xf5a4a2:season==='autumn'?0xe89246:pine?0x478267:0x5fa96b;
  const top=season==='winter'?0xfffbf2:cherry?0xffc0c8:season==='autumn'?0xffbf4c:pine?0x72ae68:0x97c85b;
  disk(base,soil,0,.585,0,.117,1.187,.19);
  shadow(base,0,.013,0,2.783,2.285,.33);
  if(pine){
    for(let i=0;i<3;i++){
      const r=.73-i*.127;
      disk(base,i===2?top:shade,0,.762+i*.51,0,.094,.9,r);
      ring(base,i===2?top:shade,0,.333+i*.51,0,r-.037,.055,true);
      if(id==='xmas')for(let n=0;n<7;n++){
        const a=n*tau/7;
        ball(base,n%2?0xffac23:0xe6574f,r*.92*Math.sin(a),.362+i*.51,r*.92*Math.cos(a),.098);
      }
    }
    if(id==='xmas')ball(base,0xffcb33,0,2.259,0,.182);
  }else if(id==='palm'){
    for(let i=0;i<7;i++){
      const leaf=group(base,0,1.327,0);leaf.rotation.y=tau*i/7;
      ball(leaf,i%2?shade:top,.458,.012,0,.589,.146,.18).rotation.z=-(i%2?.224:-.432);
    }
    ball(base,wood,.158,1.138,.217,.145);
  }else{
    for(let i=0;i<5;i++){
      const a=tau*i/5;
      ball(base,shade,Math.sin(a)*.376,1.21,Math.cos(a)*.346,.447,.475,.452);
    }
    ball(base,top,0,1.607,0,.662,.597,.681);
    if(cherry)for(let i=0;i<8;i++){
      const a=i*tau/8;
      ball(base,i%2?white:0xe47d87,.685*Math.cos(a),1.44+(i%2?-.195:.271),.65*Math.sin(a),.114);
    }
  }
}

export function friend(base,k,{who,hat}){
  const {group,ball,disk,dark,box,shadow,face,ring,gold}=k;
  const info=Object.hasOwn(FOLK,who)?FOLK[who]:FOLK.sprout;
  const tint=info.color,body=group(base);
  shadow(base,0,.013,0,1.861,1.326,.294);
  ball(body,tint,0,.34,0,.337,.351,.289);
  ball(body,white,0,.328,.169,.222,.256,.149);
  const head=group(body,0,.809,0);
  head.rotation.x=-.264;
  ball(head,tint,0,0,0,.494,.415,.415);
  for(const s of [-1,1]){
    ball(body,tint,s*.301,.37,.103,.109,.166,.135).rotation.z=s*.64;
    ball(body,tint,s*.147,.082,.173,.156,.115,.181);
    if(who==='bunny'){
      ball(head,tint,s*.19,.444,0,.114,.392,.114).rotation.z=-s*.118;
      ball(head,0xffb3b7,s*.202,.481,.042,.079,.259,.073).rotation.z=-s*.118;
    }else if(who==='fox'||who==='cat'||who==='bat'){
      const ear=group(head,s*.293,.281,0);
      ear.rotation.z=-s*.351;
      k.shape(ear,tint,0,0,0,[[-.149,-.062],[0,.236],[.154,-.062]],.126,.059);
    }else if(!['sprout','duck','hedgehog'].includes(who)){
      ball(head,tint,s*.298,.265,0,.178,.18,.144);
    }
    if(who==='owl')ball(head,white,s*.174,.026,.305,.196,.211,.121);
    ball(head,dark,s*.172,.043,who==='owl'?.422:.381,.049,.067,.042);
    ball(head,info.cheek||0xffaca2,s*.298,-.067,.315,.082,.048,.036);
    if(['glasses','phones'].includes(hat)){
      if(hat==='glasses')ring(head,dark,s*.172,.036,.431,.128,.017);
      else ball(head,0x338575,s*.464,0,0,.078,.192,.174);
    }
  }
  if(who==='sheep')for(let i=0;i<8;i++)ball(head,white,.394*Math.sin(i*.9),.349*Math.cos(i*.9),.075,.142);
  if(who==='hedgehog')for(let i=0;i<10;i++)ball(head,soil,.417*Math.sin(i*.641),.36*Math.cos(i*.641),-.1,.159);
  const bird=who==='duck'||who==='owl';
  ball(head,bird?0xffa224:dark,0,-.064,.409,bird?.129:.047,bird?.076:.031,bird?.116:.028);
  if(who==='sprout'&&!hat){
    disk(head,green,0,.507,0,.028,.239);
    for(const s of [-1,1])ball(head,s===1?green:mint,s*.131,.607,0,.179,.075,.083).rotation.z=s*.423;
  }else if(hat==='flower')flower(head,k,-.262,.316,.193,0xff6d75);
  else if(hat==='scarf')ring(body,0xfe6d45,0,.489,0,.271,.082,true);
  else if(hat==='crown'||hat==='star'){
    disk(head,gold,0,.419,0,.203,.18,.166);
    face(head,0xe85b37,0,.433,.21,.061,.045);
    for(const x of [-.148,0,.148])ball(head,gold,x,.546,0,.065);
  }else if(hat&&!['phones','glasses'].includes(hat)){
    const c=hat==='night'?0x4d65aa:hat==='chef'?white:hat==='straw'?0xffc86a:0xdd555d;
    ball(head,c,0,.363,0,.32,.151,.274);
    box(head,c,0,.31,.117,.688,.048,.578,.021);
    ball(head,c,0,.552,0,.073);
  }
}
