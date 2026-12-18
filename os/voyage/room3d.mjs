/* Only imported on request. A still scene redraws when the camera, window or
 * furniture changes. The grid and this preview share one set of placements. */
import W3D from '../w3d.js';
const T=W3D.T;
const palettes={
  clear:['#b8e3e6','#7ac7d5','#ebf1b4','#f5d390'],
  sunset:['#fac09a','#dc8697','#ffcd76','#ffd6b8'],
  night:['#35496a','#273453','#ffe69c','#94baff'],
  snow:['#e0e5ef','#b1c4d5','#f5fbff','#d6e5ff'],
  rain:['#86a4aa','#5b7c8c','#d7e7ec','#b9cad8']
};
function sky(k){
  if(k!=='auto')return k;
  const hr=new Date().getHours();
  return hr<6||hr>=20?'night':hr>=17?'sunset':'clear';
}
const dark='#593f39',wood='#ae6742',honey='#e9a15f',gold='#e99832',cream='#ffedcb',leaf='#4f9871',red='#c15348',
  teal='#31898e',navy='#284457',moss='#a8bc65',pink='#ed8d80',ivory='#fff3dc';
export function view(slot,doc,lost){
  const stage=W3D.stage(slot,{fov:37,controls:false,autoStart:false,shadows:false,autoMaterials:false,
    resolution:.95,bg:'#bedddf',aa:true,exposure:1.06});
  let group,angle=.49,closed=false,materials=new Map(),shapes;
  function put(p,geo,color,x,y,z,w,h,d,bright=false){
    const id=color+(bright?'L':'M');
    if(!materials.has(id)){
      const type=bright?T.MeshBasicMaterial:T.MeshLambertMaterial;
      materials.set(id,new type({color}));
    }
    const object=new T.Mesh(geo,materials.get(id));
    object.position.set(x,y,z);
    object.scale.set(w,h,d);
    p.add(object);
    return object;
  }
  const block=(p,...args)=>put(p,shapes.box,...args);
  const orb=(p,...args)=>put(p,shapes.ball,...args);
  const round=(p,color,x,y,z,r,h,b=false)=>put(p,shapes.round,color,x,y,z,r,h,r,b);
  const cone=(p,color,x,y,z,r,h)=>put(p,shapes.cone,color,x,y,z,r,h,r);
  function cluster(p,x=0,y=0,z=0){
    const q=new T.Group();
    q.position.set(x,y,z);p.add(q);return q;
  }
  function plant(q,n,big=false){
    round(q,red,0,.22,0,.265,.44);
    round(q,pink,0,.41,0,.304,.11);
    round(q,dark,0,.47,0,.252,.035);
    const top=.66+n*.142;
    round(q,leaf,0,(top+.46)/2,0,.026,top-.46);
    for(let i=0;i<n+2;i++){
      const a=i*2.3;
      const leafGroup=cluster(q,0,.53+i*.112,0);
      leafGroup.rotation.y=a;
      orb(leafGroup,i%2?moss:leaf,.145,.05,0,.22,.061,.112).rotation.z=.38;
    }
    if(n===6||big){
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        orb(q,big?ivory:pink,.14*Math.cos(a),top+.14*Math.sin(a),0,.105,.115,.075);
      }
      orb(q,gold,0,top,.068,.107,.107,.074);
    }else orb(q,moss,0,top,0,.059,.107,.056);
  }
  function companion(q,pet){
    const fox=pet==='fox',fur=fox?'#df7141':'#f4c581';
    orb(q,fur,0,.23,.02,.36,.219,.28);
    orb(q,fur,.13,.46,.05,.259,.234,.205);
    orb(q,ivory,.13,.401,.188,.166,.104,.091);
    for(const i of [-1,1]){
      cone(q,fur,.13+i*.162,.671,.044,.111,fox?.29:.196).rotation.z=-i*.2;
      orb(q,navy,.13+i*.104,.488,.235,.024,.033,.013);
    }
    orb(q,dark,.13,.428,.278,.034,.018,.014);
    orb(q,fur,-.31,.325,.14,.103,.288,.104).rotation.z=.51;
    orb(q,ivory,-.406,.501,.14,.087,.112,.087).rotation.z=.51;
  }
  function furnish(q,k,s){
    const lit=s.lamp;
    if(k==='desk'||k==='stool'||k==='pot'){
      const desk=k==='desk',pot=k==='pot',w=desk?1.85:.76,y=desk?.825:pot?.6:.5;
      for(const x of [-1,1])for(const z of [-1,1])
        block(q,wood,x*w*.385,y/2,.263*z,.077,y,.077);
      if(desk)block(q,honey,0,y,0,w,.13,.83);
      else round(q,pot?wood:teal,0,y,0,.41,.128);
      if(desk){
        block(q,leaf,-.44,y+.12,.04,.513,.1,.396);
        block(q,cream,-.44,y+.13,.047,.49,.057,.404);
      }
      if(desk||pot){
        round(q,ivory,desk?.55:0,y+.171,0,.116,.21);
        round(q,dark,desk?.55:0,y+.281,0,.096,.01);
      }
    }
    if(k==='shelf'){
      block(q,dark,0,.89,-.283,1.83,1.76,.077);
      for(let i=0;i<2;i++)block(q,wood,(i-.5)*1.79,.903,0,.082,1.81,.62);
      for(let j=0;j<4;j++){
        block(q,honey,0,.094+j*.565,0,1.88,.094,.64);
        if(j===3)break;
        for(let i=0;i<9;i++){
          const h=.289+(i*7+j*13)%16/100;
          block(q,[teal,cream,red,moss,navy,pink][(i+j*2)%6],i*.185-.75,.14+j*.565+h/2,.03,.166,h,.414);
        }
      }
    }
    if(k==='mat'){
      block(q,red,0,.024,0,1.9,.045,1.89);
      block(q,cream,0,.05,0,1.68,.018,1.69);
      block(q,teal,0,.064,0,1.54,.021,1.56);
      for(let i=0;i<3;i++)block(q,[cream,red,gold][i],0,.083+i*.009,0,.86-.25*i,.014,.86-.25*i).rotation.y=.785;
    }
    if(k==='lamp'){
      round(q,dark,0,.075,0,.336,.15);round(q,wood,0,.806,0,.04,1.53);
      put(q,shapes.shade,lit?'#ffc16c':cream,0,1.55,0,.414,.49,.414,lit);
    }
    if(k==='basket'){
      round(q,honey,0,.094,0,.48,.188);round(q,red,0,.183,0,.428,.084);
    }
    if(k==='plant'||k==='fiddle')plant(q,k==='plant'?s.water:4,k==='fiddle');
    if(k==='buoy'){
      for(let i=0;i<5;i++)round(q,i%2?red:cream,0,.112+i*.224,0,.328-.021*i,.227);
      round(q,'#ffe8a9',0,1.22,0,.183,.2,lit);cone(q,red,0,1.48,0,.339,.353);
    }
    if(k==='chime'||k==='mobile'){
      for(let i=0;i<2;i++)block(q,dark,(i-.5)*.84,.94,0,.06,1.88,.073);
      block(q,wood,0,1.894,0,.98,.102,.084);
      for(let i=0;i<3;i++){
        const x=(i-1)*.268,h=.426+(i%2)*.24;
        round(q,dark,x,1.84-h/2,0,.017,h);
        if(k==='chime')round(q,gold,x,1.43-h,0,.07,.831);
        else orb(q,[red,gold,red][i],x,1.698-h,0,.133,.22,.134,lit);
      }
    }
    if(k==='gem'){
      round(q,teal,0,.15,0,.41,.3);
      for(let i=0;i<3;i++)put(q,shapes.gem,['#8dd9e0','#8587ed','#ff84b4'][i],(i-1)*.21,.532+i%2*.28,0,.24,.456+i%2*.23,.19);
    }
    if(k==='tower'){
      for(let i=0;i<3;i++){
        const x=(i-1)*.286,y=[.86,1.7,1.26][i];
        block(q,navy,x,y/2,0,.25,y,.324);
        for(let j=.26;j<y;j+=.224)block(q,i===1?gold:teal,x,j,.167,.154,.089,.011,true);
      }
    }
  }
  function build(s){
    if(closed)return;
    if(group)stage.remove(group);
    group=cluster(stage.scene);materials.clear();
    shapes={round:new T.CylinderGeometry(1,1,1,16),cone:new T.ConeGeometry(1,1,12),
      shade:new T.CylinderGeometry(.61,1,1,18),box:new T.BoxGeometry(),ball:new T.IcosahedronGeometry(1,2),
      gem:new T.DodecahedronGeometry(1)};
    const period=sky(s.weather),[bg,skyColor,sun,key]=palettes[period];
    stage.scene.background=new T.Color(bg);
    const dim=period==='night';
    group.add(new T.HemisphereLight(dim?'#94b8eb':'#fff6e9','#b78160',dim?.87:1.93));
    const main=new T.DirectionalLight(key,dim?1.5:2.12);
    main.position.set(3,8,4);group.add(main);
    if(s.lamp){
      const at=s.layout.find(x=>x[0]==='lamp');
      const light=new T.PointLight('#ffcd86',dim?16:6,8,1.5);
      light.position.set(at?at[1]-2.5:0,2.12,at?at[2]-2:0);group.add(light);
    }
    block(group,wood,0,-.242,0,6.26,.42,5.26);
    for(let i=0;i<10;i++)block(group,i%2?'#ce936b':'#e0aa7d',0,-.04,i*.5-2.25,6.09,.084,.492);
    block(group,cream,0,1.695,-2.59,6.24,3.423,.16);
    block(group,teal,-3.081,1.698,-.487,.162,3.4,4.37);
    block(group,wood,-3.081,3.44,-.487,.23,.114,4.42);
    block(group,wood,0,3.44,-2.592,6.26,.114,.23);
    block(group,wood,-3.081,1.682,1.698,.23,3.427,.195);
    for(let i=0;i<3;i++){
      const z=-1.735+i*1.187;
      block(group,dark,-2.975,2.07,z,.103,1.08,.982);
      block(group,[pink,cream,moss][i],-2.91,2.07,z,.036,.928,.821);
      orb(group,ivory,-2.875,2.18,z,.041,.223,.223);
    }
    const win=cluster(group,0,2.07,-2.466);
    block(win,wood,0,0,0,4.08,2.21,.086);
    block(win,skyColor,0,0,.05,3.9,2.016,.064,true);
    orb(win,sun,.978,.36,.105,.34,.34,.04,true);
    for(let i=0;i<7;i++){
      const a=-1.658+i*.545;
      put(win,shapes.cone,i%2?moss:leaf,a,-.628,.174,.39,.73+i%3*.186,.068);
    }
    if(period==='snow'||period==='rain')for(let i=0;i<19;i++){
      block(win,ivory,(i*37)%58/15-1.825,(i*23)%43/24-.867,.236,.032,period==='snow'?.036:.16,.035,true).rotation.z=-.28;
    }
    for(const i of [-1,0,1])block(win,wood,i*1.935,0,.262,.08,2.069,.09);
    block(win,wood,0,-1,.199,4.1,.16,.34);
    block(win,wood,0,0,.294,3.93,.055,.045);
    const spec=window.top.YWVoyage.catalog.furniture;
    const used=new Set();
    for(const [k,x,y,r] of s.layout){
      const w=spec[k][r%2],d=spec[k][1-r%2];
      for(let i=x;i<x+w;i++)for(let j=y;j<y+d;j++)used.add(i+j*6);
      const q=cluster(group,x+w/2-3,0,y+d/2-2.5);
      q.rotation.y=-r*Math.PI/2;
      furnish(q,k,s);
    }
    if(s.pet!=='none'){
      const near=s.layout.find(x=>x[0]==='basket');
      let free=29;
      while(used.has(free)&&free>=0)free--;
      companion(cluster(group,near?near[1]-2.5:free%6-2.5,near?.214:0,near?near[2]-2:Math.floor(free/6)-2),s.pet);
    }
    orbit();
  }
  function orbit(){
    if(closed)return;
    const r=11.9*Math.max(1,1.22/stage.camera.aspect);
    stage.camera.position.set(Math.sin(angle)*r*.864,.91+r*.521,Math.cos(angle)*r*.864);
    stage.camera.lookAt(-.15,1.07,0);
    stage.render();
  }
  function turn(delta){angle=Math.max(-.32,Math.min(1.38,angle+delta));orbit()}
  function close(){
    if(closed)return;
    closed=true;stage.dispose();materials.clear();
  }
  try{
    stage.on('resize',orbit);
    stage.on('lost',lost);
    stage.on('drag',e=>{if(e.phase==='start')e.capture();else if(e.phase==='move')turn(-e.dx*.009)});
    build(doc);
  }catch(e){close();throw e}
  return {turn,build,close};
}
