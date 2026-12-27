// 書房只用本機幾何。桌面高度與手掌共用基準，避免物件飄在桌上。
const slate=0x467573,wood=0xbc6b36,toffee=0xe79958,butter=0xffe1a7,ivory=0xfff5d7;
export const table=1.64;
function plant(root,k,x,y,z,s){
  const {group,disk,ball,ring,shadow}=k,base=group(root,x,y,z);
  base.scale.setScalar(s);shadow(base,0,.011,0,1.4,1.38);
  disk(base,ivory,0,.292,0,.414,.565,.332);
  ring(base,ivory,0,.571,0,.4,.057,true);
  disk(base,0x633120,0,.565,0,.386,.036);
  for(let i=0;i<10;i++){
    const j=group(base);j.rotation.y=i*2.4;
    const leaf=ball(j,[0x60934e,0x58986d,0x8fb954,0x4f935d][i%4],.33-i*.034,.77+i*.041,0,.153,.43,.177);
    leaf.rotation.z=-1.13+i*.104;
  }
}
function windowSeat(root,k){
  const {group,box,ball,face,shadow}=k;
  const wall=group(root,-2.57,3.67,-2.98);
  box(wall,butter,0,0,0,4.72,4.64,.24,.1);
  box(wall,k.paint(0x97d7e6,{emissive:0x173546}),0,0,.17,4.36,4.23,.168,.076);
  face(wall,0xffe57d,-1.37,1.35,.294,.43,.027);
  for(const [x,y,w] of [[-.53,.87,.67],[1.34,1.39,.58],[-1.47,.45,.43]]){
    for(const a of [-1,0,1])ball(wall,ivory,x+w*a*.53,y+(a===0?.1:0),.3,.44*w,(a===0?.39:.223)*w,.045);
  }
  for(const [x,y,c] of [[-.47,-1.45,0x74b8b0],[.98,-1.52,0x96c482],[-1.37,-1.72,0x92cf93]]){
    ball(wall,c,x,y,.41+(1.45+y)*-.34,1.04,.94,.077);
  }
  for(const x of [-2.16,0,2.16])box(wall,ivory,x,0,.562,.116,4.31,.17,.037);
  for(const y of [-2.079,.22,2.079])box(wall,ivory,0,y,.572,4.45,.116,.176,.038);
  box(wall,toffee,0,-2.203,.39,4.86,.198,.866,.079);
  plant(wall,k,-1.68,-2.09,.697,.734);
  // 低飽和綠色布簾
  for(const side of [-1,1]){
    const cloth=group(wall,side*2.17,.08,.783);
    for(let i=0;i<4;i++){
      const shade=[0x86bbae,0xb9dcca,0x8cbfae,0xb9dcca][i];
      box(cloth,shade,side*(i*.163-.224),0,0,.229,4.472,.242,.111).rotation.z=-side*.037;
    }
    box(cloth,0x67a298,0,-.8,.136,.768,.236,.246,.089);
  }
  shadow(root,-2.2,.018,-1.22,5,3,.23);
}

function shelf(root,k){
  const {group,box,face,dark}=k,rack=group(root,3.83,3.19,-2.616);
  box(rack,wood,0,-.104,-.266,3.74,5.97,.327,.132);
  for(const x of [-1.79,1.79])box(rack,toffee,x,-.1,0,.221,6.18,.981,.076);
  for(const y of [-2.72,-1.21,.129,1.637,2.885])box(rack,toffee,0,y,.017,3.78,.178,1.154,.049);
  const colours=[slate,0xffb54c,0xf9764d,0xd0a8c1,0x89b396,ivory];
  for(const [n,y] of [-1.12,.22,1.726].entries()){
    const last=n===1?5:n===2?8:10;
    for(let i=0;i<last;i++){
      const h=.827+.372*Math.abs(Math.sin(i*21.79+n*6.7));
      const book=group(rack,(n===1?.088:-1.412)+i*.29+(i===last-1?.167:0),y,.227);
      if(i===last-1)book.rotation.z=.224;
      box(book,colours[(i+2*n)%6],0,h/2,0,.286,h,.564,.043);
      for(const v of [.13,.232,h-.156])box(book,i%6===4?slate:butter,0,v,.273,.244,.027,.039);
    }
  }
  const clock=group(rack,-.879,.839,.194);
  face(clock,0x58ae9e,0,0,0,.616,.572);
  face(clock,ivory,0,0,.3,.495,.035);
  for(let i=0;i<12;i++){
    const tick=group(clock);tick.rotation.z=i*.524;
    box(tick,wood,0,.387,.331,.021,i%3===0?.099:.051,.021);
  }
  const a=group(clock),b=group(clock);
  box(a,dark,0,.155,.361,.038,.346,.052,.016);
  box(b,dark,0,.117,.361,.045,.256,.052,.019);
  face(clock,toffee,0,0,.397,.071,.084);
  plant(rack,k,1.171,1.743,.158,.555);
  return date=>{
    a.rotation.z=-date.getMinutes()*Math.PI/30;
    b.rotation.z=-(date.getHours()+date.getMinutes()/60)*Math.PI/6;
  };
}

export function room(root,k){
  const {box,group,shadow,ring,ball,disk,face,path,gold,gilt}=k;
  box(root,k.paint(0xffe7c3,{emissive:0x401f0c}),0,8,-3.35,46,24,.428);
  // 直向螢幕的窗框上方有一串布旗，寬螢幕則只看得到書桌與窗口。
  const line=x=>6.801+.019*x*x;
  path(root,wood,.019,Array.from({length:17},(_,i)=>[i-8,line(i-8),-3.044]));
  for(let i=-7;i<=7;i++){
    const x=i*.966,g=group(root,x,line(x),-3.001);
    g.rotation.z=.038*x;
    k.shape(g,[0x68b39e,0xf29e62,0xf3b037,ivory][(7+i)%4],0,0,0,[[0,-.548],[.298,0],[-.298,0]],.044,.033);
    ball(g,gilt,0,.004,.056,.047);
  }
  box(root,0xd39155,0,.807,-2.904,35,2.2,.45);
  box(root,0xc27c43,0,1.944,-2.841,35,.183,.674,.077);
  box(root,toffee,0,-.08,1,40,.16,32);
  for(const x of [-6.6,-5,-3.4,-1.8,-.2,1.4,3,4.6,6.2]){
    box(root,wood,x,0,6,.032,.013,17);
  }
  windowSeat(root,k);
  const time=shelf(root,k);
  // 椅背、桌邊的圓角與兩條腿
  box(root,slate,.08,1.817,-1.278,3.212,2.412,.424,.208);
  box(root,0x71ada0,.08,1.742,-1.054,2.973,2.261,.282,.138);
  for(const x of [-3.18,3.18]){
    disk(root,wood,x,.701,2.41,.16,1.48,.133);
    shadow(root,x,.023,2.41,1.66,1.55);
  }
  box(root,wood,0,table-.266,1.75,7.57,.344,2.76,.155);
  box(root,0xf4b471,0,table-.106,1.75,7.78,.212,2.986,.104);
  box(root,0x5ba493,.09,table+.021,1.681,3.95,.041,2.39,.019);
  box(root,0x8cccc0,.09,table+.042,1.686,3.83,.021,2.266,.01);
  shadow(root,.01,.022,1.012,14,9,.35);
  // 黃銅檯燈
  const lamp=group(root,-2.818,table,.98);
  disk(lamp,slate,0,.061,0,.512,.121);
  disk(lamp,gilt,0,.127,0,.415,.036);
  shadow(lamp,0,.018,0,2.54,1.94);
  path(lamp,gold,.063,[[0,.115,0],[0,.468,0],[-.367,1.303,0],[.368,1.848,0],[.683,1.656,0]]);
  for(const [x,y] of [[0,.468],[-.367,1.303]])face(lamp,slate,x,y,0,.139,.183);
  const shade=group(lamp,.724,1.507,0);shade.rotation.z=.345;
  disk(shade,slate,0,0,0,.234,.498,.542);
  ring(shade,gilt,0,-.244,0,.529,.049,true);
  ball(shade,k.paint(0xfff7b4,{emissive:0xc07827}),0,-.21,0,.3);
  plant(root,k,2.868,table,.936,.822);
  // 桌邊的馬克杯
  const cup=group(root,2.315,table,2.176);
  shadow(cup,0,.013,0,2.066,1.636);
  disk(cup,ivory,0,.383,0,.438,.756,.365);
  ring(cup,ivory,0,.761,0,.405,.055,true);
  disk(cup,0xa15c31,0,.76,0,.366,.052);
  ring(cup,ivory,.44,.44,0,.212,.071);
  k.paw(cup,0xdc8426,0,.4,.421,.663);
  return time;
}
