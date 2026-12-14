// One-point perspective set construction. Distances are metres down the
// optical axis. x and y are sight lines, in percent of the reference frame.
import * as T from '../../vendor/three/three.min.js';
import {caustics,underLight} from './atmosphere.js';

const H=1.3,W=H*941/1672,pi=Math.PI;
const vec=(x,y,z)=>new T.Vector3(x,y,z);
export const sight=(x,y,d)=>vec((x*.01-.5)*W*d,(.5-y*.01)*H*d,-d);
export const fov=2*Math.atan(H/2)*180/pi;

// Project the high-resolution painted finish onto the architectural meshes
// from the design camera, independent of the moving viewer and scene lights.
function finish(map,water,time){
  const material=new T.MeshPhongMaterial({map,specular:0x121221,shininess:23});
  if(water)underLight(material,water,time);
  const base=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer);
    shader.vertexShader='varying vec3 bake;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n bake=vec3(position.x/'+W+',position.y/'+H+',-position.z);');
    shader.fragmentShader='varying vec3 bake;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor*=texture2D(map,vec2(.5)+bake.xy/bake.z);');
  };
  material.customProgramCacheKey=()=>water?'reeflight':'roomlight';
  return material;
}

export function buildSet(id,image,night){
  const scene=new T.Scene(),time={value:0},updates=[],parts=new Map(),targets=[];
  const map=new T.Texture(image);
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  let seed=95;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const ocean=id==='ocean',winter=id==='christmas',vapor=id==='vapor',rose=id==='gothic';
  const water=ocean?caustics(rand):null;
  const surface=finish(map,water,time);
  const metal=new T.MeshPhongMaterial({color:ocean||winter?0xb8cde5:0xe4b36b,shininess:63,specular:0xfff3cf});
  const crystal=new T.MeshPhongMaterial({color:ocean?0x7eceff:0xfafaff,transparent:true,opacity:.57,shininess:42,specular:0xffffff});
  const lit=new T.MeshBasicMaterial({color:ocean?0xd1ffff:0xffe7b8});
  const dark=new T.MeshPhongMaterial({color:0x372239,shininess:46});
  const red=new T.MeshPhongMaterial({color:0xa90b32,specular:0x992222});
  // Batch static pieces by material and by the application the object opens.
  function add(geometry,point,app='',mat=surface,ax=0,ay=0,az=0){
    geometry.rotateX(ax).rotateY(ay).rotateZ(az).translate(point.x,point.y,point.z);
    const key=app+'/'+mat.id;
    if(!parts.has(key))parts.set(key,{app,mat,shapes:[]});
    parts.get(key).shapes.push(geometry.index?geometry.toNonIndexed():geometry);
  }
  function block(x,y,d,w,h,depth,app='',angle=0,mat=surface){
    add(new T.BoxGeometry(W*w*d/100,H*h*d/100,depth),sight(x,y,d),app,mat,0,angle);
  }
  function cushion(x,y,d,w,h,depth,app='',angle=0,mat=surface){
    const sphere=new T.SphereGeometry(1,24,14).scale(W*w*d/200,H*h*d/200,depth/2);
    add(sphere,sight(x,y,d),app,mat,0,0,angle);
  }
  function drum(x,y,d,w,h,depth,app='',taper=1,mat=surface){
    const g=new T.CylinderGeometry(taper,1,1,40).scale(W*w*d/200,H*h*d/100,depth/2);
    add(g,sight(x,y,d),app,mat);
  }
  function rod(a,b,r,mat=metal,app=''){
    const direction=b.clone().sub(a);
    const geo=new T.CylinderGeometry(r,r,direction.length(),8);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),direction.normalize()));
    add(geo,a.clone().lerp(b,.5),app,mat);
  }
  function bead(p,r,mat=lit,app=''){
    add(new T.SphereGeometry(r,8,6),p,app,mat);
  }
  function ring(p,r,thickness,mat,app='',pitch=0){
    add(new T.TorusGeometry(r,thickness,7,56),p,app,mat,pitch);
  }
  function spring(points,r,app,mat=surface){
    const path=new T.CatmullRomCurve3(points.map(a=>sight(...a)));
    add(new T.TubeGeometry(path,32,r,8,false),vec(0,0,0),app,mat);
  }
  function bulb(p,color,power,radius){
    const l=new T.PointLight(color,power,radius,1.65);
    l.position.copy(p);scene.add(l);return l;
  }
  function lightRing(x,y,d,r,count,app){
    const p=sight(x,y,d);
    ring(p,r,.012,metal,app,pi/2);
    for(let j=0;j<count;j++){
      const a=j*2*pi/count,q=p.clone().add(vec(r*Math.sin(a),0,r*Math.cos(a)));
      const tip=q.clone().add(vec(0,-(.05+.09*(j%2)),0));
      rod(q,tip,.003,metal,app);bead(q,.016,lit,app);
      add(new T.OctahedronGeometry(.035).scale(.72,1.8,.72),tip,app,crystal);
    }
  }
  function tea(x,y,d,app){
    drum(x,y+.72,d,7,.45,.16,app,1.17);
    drum(x,y,d,4.6,1.36,.12,app,1.2);
    ring(sight(x,y-.7,d),.018*d,.003,metal,app,pi/2);
    ring(sight(x+2.5,y-.08,d),.008*d,.004,metal,app);
  }
  function stack(x,y,d,app){
    for(let i=0;i<3;i++)block(x,y-i*1.34,d,13,1.24,.22,app,Math.sin(i*4)*.15);
  }
  function camera(x,y,d){
    block(x,y,d,8.5,2.9,.072,'Album',-.08);
    block(x-1.4,y-1.5,d,3.9,.5,.06,'Album');
    const p=sight(x,y,d-.043);
    ring(p,.04,.007,metal,'Album');
    add(new T.CylinderGeometry(.036,.036,.036,24),p,'Album',surface,pi/2);
  }
  // The room shell, ground, recessed windows and the view beyond the glass.
  // A camera at eye height (1.5 m) can translate independently of this shell.
  const back=ocean?10:winter?11.5:9;
  add(new T.BoxGeometry(18,.13,13,16,1,18),vec(0,-1.565,-7.5));
  add(new T.BoxGeometry(18,.18,13,16,1,18),vec(0,5.44,-7.5));
  block(50,44,21,130,153,.1);
  for(const side of [-1,1]){
    const edge=side*back*W*(winter?.414:.328);
    add(new T.BoxGeometry(.34,8,back-1,1,8,10),vec(edge+side*.45,2,-back/2-.5));
    block(50+side*44,36,back,22,91,.48);
    drum(50+side*33,33,back-.65,5,62,.33);
    for(const height of [12,13,51,52])drum(50+side*33,height,back-.65,6.8,.7,.46);
    if(winter){
      for(let i=0;i<7;i++)drum(50+side*(35+i*2),34,back-1-i*.1,3,67,.23,'',.72);
    }else{
      for(let i=0;i<6;i++)block(50+side*45,32+i*4,back-.72,16,.45,.46);
    }
  }
  spring([[17,52,back],[17,25,back],[27,11,back],[50,6,back],[73,11,back],[83,25,back],[83,52,back]],.11,'Dream');
  if(ocean){
    // Elliptical fluted tea counter, stool, radio, cake stand and chandelier.
    drum(50,66,5.2,73,14.5,1.35,'Main.dc',1.05);
    drum(50,57.6,5.2,83,1.45,1.56,'Main.dc');
    for(let j=-22;j<=22;j++){
      const a=j*pi/47,x=1.39*Math.sin(a),z=-5.2+.68*Math.cos(a);
      rod(vec(x,-1.49,z),vec(x*1.03,-.57,z),.016,surface,'Main.dc');
    }
    cushion(21,66,3.82,20,4,.56,'Main.dc');
    cushion(15,63.7,4,8,9,.19,'Main.dc',.62);
    for(const k of [-1,1])for(const s of [-1,1])rod(sight(21+k*8,78,3.83+s*.2),sight(21+k*6,66.5,3.83+s*.2),.019,surface,'Main.dc');
    block(22,55.2,4.94,12,4.5,.19,'Music.dc',-.15);
    for(const x of [20,25])bead(sight(x,56.4,4.83),.022,metal,'Music.dc');
    for(const y of [52.8,55.7])drum(71,y,5,12,.5,.3,'Read');
    rod(sight(71,51,5),sight(71,57,5),.008,metal,'Read');
    for(let j=0;j<6;j++)cushion(67+j%3*4,52+Math.floor(j/3)*2.7,4.98,3,1.4,.09,'Read');
    cushion(52,55.5,4.98,10,4.3,.32,'Main.dc');
    tea(43,56.6,4.87,'Main.dc');tea(61,56.6,4.87,'Main.dc');
    lightRing(50,29,6.4,1.33,32,'Studio.dc');
    for(const x of [27,39,60,73])rod(sight(x,0,6.55),sight(x,27,6.55),.005,metal,'Studio.dc');
    const jelly=new T.Group();
    const bell=new T.Mesh(new T.SphereGeometry(.155,24,12,0,pi*2,0,pi*.51),crystal);
    jelly.add(bell);
    for(let i=0;i<7;i++){
      const pts=Array.from({length:9},(_,k)=>vec(.027*(i-3)+.013*Math.sin(i+k),-k*.046,.034*Math.cos(k+i)));
      jelly.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),24,.004,5),crystal));
    }
    jelly.position.copy(sight(34,41,8));scene.add(jelly);
    updates.push(t=>{jelly.position.y=.92+.16*Math.sin(t*.67);jelly.rotation.z=Math.sin(t*.6)*.21;});
  }else if(winter){
    // Glazed bay and balusters, deep upholstered rocker with bent runners.
    block(50,35,back,.75,75,.14,'Dream');
    block(50,53,13.4,94,1.1,.28);
    for(let i=-12;i<=12;i++)drum(50+i*4,56,13.4,1.7,6,.2);
    cushion(73,57.2,5.62,31,15,.46,'Main.dc',-.42);
    cushion(66,62,5.04,32,7.4,.94,'Main.dc');
    cushion(72,56.8,5.28,16,8.6,.34,'Main.dc',-.1);
    for(const k of [-1,1]){
      cushion(66+k*13,60,4.88,7.2,7,.92,'Main.dc',.21);
      spring([[51+k*4,67,4.82],[59+k*5,70.3,4.49],[70+k*6,71.9,4.62],[82+k*6,67.8,4.81]],.045,'Main.dc');
    }
    drum(33,58.5,5.1,26,.92,.91,'Read');
    drum(33,64.4,5.1,3,11.4,.17,'Read',1.32);
    drum(33,69.5,5.1,9,1,.37,'Read');
    cushion(35,55.4,5.12,7,4.7,.24,'Read');tea(42,56.8,5,'Read');
    stack(39,74.1,4.34,'Read');camera(52,74,4.29);
    lightRing(50,16,6.66,.62,20,'Clock.dc');
    // A faceted snowflake suspended in front of the glazed bay.
    const star=new T.Group();
    star.position.copy(sight(71,31,7.7));
    for(let i=0;i<6;i++){
      const arm=new T.Mesh(new T.OctahedronGeometry(.035),crystal);
      const a=i*pi/3;
      arm.scale.set(.72,3.5,.66);arm.rotation.z=-a;
      arm.position.set(.098*Math.sin(a),.098*Math.cos(a),0);star.add(arm);
    }
    const core=new T.Mesh(new T.IcosahedronGeometry(.04),lit);
    star.add(core);scene.add(star);
    rod(sight(71,0,7.7),star.position,.0028,metal);
    updates.push(t=>{star.rotation.y=Math.sin(t*.8)*1.12;star.rotation.z=Math.sin(t*.56)*.27;});
    for(let i=0;i<5;i++)drum(6,62-i*4.6,5.45,24-i*3,8.3,.72-i*.11,'',.22);
    for(let j=0;j<36;j++){
      const a=j*.66,r=.44-j*.009;
      bead(sight(6,63-j*.56,5.45).add(vec(r*Math.sin(a),0,r*Math.cos(a))),.019);
    }
    for(const x of [8,14])block(x,68,4.81,9,4,.31);
  }else if(vapor){
    // A ribbed shell sofa, glass oval table and record player.
    for(let i=-5;i<=5;i++)cushion(50+i*4.9,57+i*i*.117,6.69-Math.abs(i)*.12,7.7,12,.38,'Main.dc',-i*.1);
    cushion(50,61,6.05,61,6,.94,'Main.dc');
    for(const k of [-1,1]){
      cushion(50+k*27,60,5.77,9,9,.87,'Main.dc',-.37*k);
      drum(50+k*39,60,6.7,18,11,.75,k<0?'Diary.dc':'Music.dc');
      drum(50+k*39,56,6.7,19,.5,.81,k<0?'Diary.dc':'Music.dc');
      drum(50+k*21,71,4.48,5,10,.15);
    }
    drum(50,65.4,4.58,70,.74,.97,'Main.dc');
    block(10,51,6.5,12,6,.49,'Diary.dc',.2);
    block(11,55.1,6.15,15,1,.24,'Diary.dc');
    block(90,55.7,6.54,15,1.7,.52,'Music.dc',-.11);
    drum(90,54.7,6.51,10,.42,.49,'Music.dc');
    stack(34,66,4.48,'Read');camera(68,63.4,4.45);
    cushion(47.7,59.3,4.35,6.5,4.8,.24,'Main.dc',.67);
    cushion(52.3,59.3,4.35,6.5,4.8,.24,'Main.dc',-.67);
    block(50,64.2,4.35,10,2,.28,'Main.dc');
    const centre=sight(66,27,11);
    add(new T.SphereGeometry(.31,32,16),centre,'Dream');
    const orbit=new T.Mesh(new T.TorusGeometry(.54,.008,8,88),metal);
    orbit.position.copy(centre);scene.add(orbit);
    updates.push(t=>{orbit.rotation.set(1.18+.13*Math.sin(t*.61),-.2,.46+t*.17,'ZXY');});
  }else if(rose){
    // Grand piano rim, individually struck keys, lid, music rack, and bench.
    block(40,57.5,5.83,49,5,.98,'Music.dc');
    block(36,49,6.69,32,1,.87,'Music.dc',-.21);
    spring([[15,55,6.5],[27,46,6.5],[44,39,6.5]],.071,'Music.dc');
    block(43,51.1,5.92,12,4.8,.08,'Read');
    for(const x of [21,60])drum(x,64.4,5.77,2.4,11,.17,'Music.dc',1.69);
    for(let j=0;j<37;j++){
      block(30+j*.79,58.7,5.26,.71,.69,.13,'Music.dc');
      if(![2,6].includes(j%7))block(30.4+j*.79,58.32,5.3,.32,.43,.085,'Music.dc',0,dark);
    }
    cushion(54,65,4.85,26,3.66,.54,'Music.dc');
    for(const x of [43,64])drum(x,68,4.75,1.7,5,.09,'Music.dc');
    drum(80,58.9,5.45,22,1,.77,'Letters.dc');
    drum(80,64,5.45,3,10,.13,'Letters.dc');
    drum(80,53.1,5.41,7,5.6,.3,'Main.dc');
    cushion(80,50.2,5.39,7,4.3,.27,'Main.dc');
    block(86,57.65,5,6,1.32,.055,'Letters.dc',.2);
    lightRing(50,11,7.18,1.1,26,'Dream');
    for(const k of [-1,1])for(let i=0;i<3;i++){
      const x=50+k*(34+i*3),y=44-i%2*3;
      const p=sight(x,y,6.6);
      const foot=sight(50+k*36,50,6.6);
      rod(foot,p,.008,metal);
      bead(p,.039,metal);
      rod(p,sight(x,y-2,6.6),.017,lit);
      const flame=new T.Mesh(new T.OctahedronGeometry(.026),lit);
      flame.position.copy(sight(x,y-2.44,6.6));scene.add(flame);
      updates.push(t=>{flame.scale.y=1.25+.5*Math.sin(t*4.6+x);flame.rotation.z=.23*Math.cos(t*3.7+x);});
    }
  }else{
    // Writing bureau with carved feet, typewriter, mail slots and wax seals.
    block(49,59.9,5.57,74,2,1.13,'Diary.dc');
    block(49,63,5.38,66,5,.48,'Diary.dc');
    for(const x of [17,79]){
      drum(x,69.2,5.13,3.9,11.5,.18,'',1.18);
      for(const y of [66,71,74])drum(x,y,5.13,5,.9,.22);
    }
    block(50,54.4,5.42,18,5,.45,'Diary.dc');
    block(50,50.2,5.49,15,4.3,.025,'Diary.dc');
    for(let i=0;i<3;i++)for(let j=0;j<10;j++)drum(42.6+1.59*j+i*.2,54.1+i*.75,5.16,1.02,.37,.045,'Diary.dc');
    for(let i=0;i<4;i++)block(76,56+i*.64,5.25,11,.8,.12,'Letters.dc',-.19+i*.11);
    bead(sight(76,56.6,5.13),.033,red,'Letters.dc');
    for(let i=0;i<3;i++)drum(25,57.4-i*3.2,5.17,15-i*2.5,.7,.45-i*.063,'Main.dc');
    for(let j=0;j<13;j++)cushion(20+j%5*2.45,56-Math.floor(j/5)*3,5.17,2.6,1.9,.12,'Main.dc');
    for(let i=0;i<3;i++)block(89,72-i*5,4.31+i*.11,18-i*3,5,.48,'Favorites',-.25+i*.23);
    cushion(17,67,4.53,20,5,.59);
    for(const x of [10,17,24])drum(x,72,4.4,1.4,8,.06);
    const p=sight(50,21,8.85);
    add(new T.CylinderGeometry(.48,.48,.11,48),p,'Clock.dc',surface,pi/2);
    ring(p,.493,.012,metal,'Clock.dc');
    // A working pendulum under the mantel clock.
    const pendulum=new T.Group();
    pendulum.position.copy(sight(50,25.3,8.68));
    const shaft=new T.Mesh(new T.CylinderGeometry(.006,.006,.39,8),metal);
    shaft.position.y=-.194;
    const bob=new T.Mesh(new T.SphereGeometry(.077,16,10),metal);
    bob.position.y=-.39;bob.scale.z=.35;
    pendulum.add(shaft,bob);scene.add(pendulum);
    updates.push(t=>{pendulum.rotation.z=.24*Math.sin(2*pi*t/1.8);});
    for(const k of [-1,1])for(let i=0;i<7;i++)for(let j=0;j<3;j++)block(50+k*(37+j*5),38+i*2.8,7.6,4.8,2.6,.23);
  }
  for(const {app,mat,shapes} of parts.values()){
    const mesh=new T.Mesh(T.mergeGeometries(shapes),mat);
    mesh.userData.app=app;
    scene.add(mesh);
    if(app)targets.push(mesh);
  }
  const blue=ocean||winter;
  const sun=new T.DirectionalLight(blue?0xe0faff:0xffeed5);
  sun.position.set(-4,7,2);scene.add(sun);
  const ambient=new T.AmbientLight();
  scene.add(ambient);
  function setNight(dark){
    ambient.color.setHex(dark?(blue?0x94b3ff:0xdec0f5):0xffffff);
    ambient.intensity=dark?2.15:2.88;
    sun.intensity=dark?.3:.52;
  }
  setNight(night);
  const lamp=bulb(sight(50,ocean?32:25,6),blue?0xd6faff:0xffd49f,5,5.5);
  bulb(sight(rose?78:26,49,4.13),ocean?0x9adaff:vapor?0xfface2:0xffba76,1.25,2.5);
  return {scene,targets,setNight,
    update(t){
      time.value=t;
      lamp.intensity=5+.48*Math.sin(t*1.49)+.24*Math.sin(t*4.1);
      for(const animate of updates)animate(t);
    },
    dispose(){
      map.dispose();water?.dispose();
      scene.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
      for(const m of [surface,metal,crystal,lit,red,dark])m.dispose();
    }
  };
}
