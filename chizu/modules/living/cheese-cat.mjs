// 櫃台與語音對話使用同一隻起司貓，手、耳朵、嘴巴和眼睛可以分開驅動。
const cream=0xfff2d4,milk=0xfff9e9,apricot=0xffae56,teal=0x2e806f;
export function cheeseCat(root,k,{desk=false}={}){
  const eyes=[],ears=[],hands=[];
  const {group,ball,shape,shadow,path,face,ring,paw,dark,snow,gold,gilt}=k;
  const cat=group(root,0,0,-.43,'desk');
  ball(cat,cream,0,1.94,-.12,.99,1.32,.78);
  ball(cat,teal,0,2.28,-.03,.943,.26,.852);
  face(cat,gold,0,2.13,.8,.18,.125);
  paw(cat,gilt,0,2.14,.873,.38);
  const neck=group(cat,0,2.32,0);
  const head=group(neck,0,1.009,0);head.scale.setScalar(1.113);
  k.cheeks(head);
  for(const s of [-1,1]){
    const ear=group(head,s*.938,.747,-.023);
    ear.rotation.z=-s*.425;
    shape(ear,cream,0,0,0,[[-.419,-.14],[.418,-.14],[.039,.55],[-.048,.55]],.36,.182);
    shape(ear,0xffaa87,0,.01,.328,[[-.311,-.102],[.311,-.102],[0,.407]],.065,.067);
    ears.push(ear);
    const eye=group(head,s*.505,-.01,.986);
    eyes.push(eye);eye.rotation.y=s*.332;
    ball(eye,dark,0,0,0,.16,.178,.107);
    ball(eye,snow,-.048,.067,.091,.049);
    ball(eye,0xffc47b,.057,-.066,.082,.021);
    const cheek=ball(head,0xffaf8b,s*.841,-.292,.839,.216,.113,.046);cheek.rotation.y=s*.59;
    const muzzle=ball(head,milk,s*.153,-.295,1.011,.226,.156,.083);muzzle.rotation.y=s*.114;
    path(head,dark,.023,[[0,-.305,1.093],[s*.056,-.376,1.083],[s*.146,-.385,1.073],[s*.191,-.344,1.071]]);
    // 手掌
    const joint=group(cat,s*.635,2.07,.58);
    hands.push(joint);joint.rotation.z=s*.075;
    ball(joint,cream,0,.04,.42,.36,.32,.51);
    ball(joint,milk,0,0,.796,.33,.278,.33);
    for(const j of [-1,0,1])ball(joint,milk,j*.151,-.07,1.003,.127,.165,.129);
    if(desk)shadow(cat,s*.637,1.986,1.37,1.1,1.16,.35);
  }
  const lip=desk?null:ball(head,0x692d28,0,-.396,1.019,.089,.083,.047);
  const tongue=ball(head,0xff8a73,0,-.393,1.044,.087,.109,.04);
  ball(head,0x9c4a37,0,-.27,1.097,.099,.066,.057);
  ball(head,snow,-.023,-.249,1.144,.023);
  for(const s of [-1,0,1]){
    const stripe=ball(head,apricot,s*.267,.761,s===0?.767:.749,.079,s===0?.259:.182,.048);
    stripe.rotation.x=-.755;stripe.rotation.z=s*-.182;
  }
  // 起司帽與奶油色帽沿
  const cap=group(head,.379,1.022,.389);
  cap.rotation.set(-.064,-.235,-.33);
  const outline=[[-.56,-.123],[.61,-.123],[.221,.482],[.122,.472]];
  shape(cap,0xffb924,0,.10,0,outline,.467,.13);
  shape(cap,0xffdb57,0,.124,.352,outline,.032,.056);
  k.box(cap,0xff9817,.024,-.067,.024,1.436,.176,.884,.087);
  k.box(cap,gilt,.024,-.021,.024,1.43,.109,.897,.053);
  const pose=t=>{
    neck.rotation.z=-.075+.159*t;neck.rotation.y=-.028+.127*t;neck.rotation.x=-.13-.14*t;
    cap.rotation.z=-.33-.064*t;
  };
  function mouth(open,width){
    if(!lip)return;
    const amount=Math.min(1,Math.max(0,open));
    const center=-.379-amount*.084;
    lip.position.y=center;lip.scale.set(.086+.062*width,.044+amount*.12,.057);
    tongue.position.y=center-.05-.015*amount;
    tongue.scale.set(.041+.054*width,.028+.046*amount,.036);
    tongue.visible=amount>.18;
  }
  return {cat,head,neck,eyes,ears,hands,cap,pose,mouth};
}
