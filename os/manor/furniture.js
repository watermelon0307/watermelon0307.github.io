import * as T from '../../vendor/three/three.min.js';
import {landscape, floorMap, rugMap, halo, texture} from './surfaces.js';

const pi=Math.PI, gold=0xe5a948, brass=0xac662d, ivory=0xffebc7, ink=0x211a30;
export function buildRoom(id) {
  const scene=new T.Scene(), anchors=[], obstacles=[];
  const garden=id==='garden', hall=id==='hall';
  const timber=garden?0xffe9bc:hall?0x332044:0x53271e;
  const fabric=garden?0x47a599:hall?0x653181:0x9c2638;
  let seed=399;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const sky=landscape(id,rand);
  scene.background=new T.Color(garden?0xbbe6ff:0x19122d);
  const sun=new T.DirectionalLight(garden?0xfff3d4:0xffda9f, garden?1.42:1.65);
  sun.position.set(4,7,3);
  scene.add(sun,new T.HemisphereLight(garden?0xfffafa:0xeedfff,garden?0xd2bca7:0xa17287,garden?1.55:1.05));
  function light(color,x,y,z,power,range) {
    const l=new T.PointLight(color,power,range,1.6);
    l.position.set(x,y,z);scene.add(l);
  }
  light(garden?0xffede4:0x82baff,0,3,-3.6,garden?7:16,8);
  light(hall?0xff96cf:0xffc06b,3,1.8,-1.7,garden?5:12,6);
  light(0xffc578,-2.8,2,1.4,garden?4:9,6);

  // Build in local coordinates, then batch static meshes by material and destination.
  const materials=new Map(), batches=new Map();
  const surface=map=>new T.MeshBasicMaterial({map});
  const glass=surface(sky), horizon=surface(landscape(id,rand,true)), shine=new T.MeshBasicMaterial({color:0xffefab});
  const shadow=new T.MeshBasicMaterial({map:halo(true),transparent:true,depthWrite:false});
  const glow=new T.SpriteMaterial({map:halo(false),transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  let frame=new T.Matrix4(), target=-1;
  function at(x,y,z,yaw,fn) {
    const parent=frame;
    frame=frame.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
    fn();frame=parent;
  }
  function item(index,x,z,yaw,width,depth,h,fn) {
    anchors[index]=new T.Vector3(x,h,z);
    obstacles.push([x,z,width/2+.2,depth/2+.2]);
    target=index;
    shade(x,z,width*1.75,depth*1.91);
    at(x,0,z,yaw,fn);
    target=-1;
  }
  function part(geo,color,x,y,z,rx=0,ry=0,rz=0) {
    let mat=color;
    if(typeof color==='number') {
      if(!materials.has(color)) materials.set(color,new T.MeshPhongMaterial({
        color, shininess:color===gold?32:9,specular:color===gold?0xffc580:0x17131b
      }));
      mat=materials.get(color);
    }
    geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.translate(x,y,z);geo.applyMatrix4(frame);
    const key=target+':'+mat.id+':'+!!geo.index;
    if(!batches.has(key))batches.set(key,{mat,target,parts:[]});
    batches.get(key).parts.push(geo);
  }
  const box=(c,x,y,z,w,h,d,rz=0,rx=0)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,rx,0,rz);
  const ball=(c,x,y,z,w,h=w,d=w)=>part(new T.SphereGeometry(1,14,10).scale(w,h,d),c,x,y,z);
  const tube=(c,x,y,z,top,bottom,h,rz=0,rx=0)=>part(new T.CylinderGeometry(top,bottom,h,24),c,x,y,z,rx,0,rz);
  const ring=(c,x,y,z,r,w,rx=0)=>part(new T.TorusGeometry(r,w,7,48),c,x,y,z,rx);
  const plane=(mat,x,y,z,w,h,rx=0)=>part(new T.PlaneGeometry(w,h),mat,x,y,z,rx);
  function shade(x,z,w,d,y=.018){plane(shadow,x,y,z,w,d,-pi/2);}
  function lamp(x,y,z,size){
    const s=new T.Sprite(glow);s.scale.setScalar(size);s.position.set(x,y,z).applyMatrix4(frame);scene.add(s);
  }
  function candle(x,y,z){
    tube(brass,x,y+.025,z,.095,.11,.05);
    tube(ivory,x,y+.16,z,.05,.052,.27);
    ball(shine,x,y+.37,z,.032,.082,.032);lamp(x,y+.37,z,.82);
  }
  function table(w,h,d){
    shade(0,0,w*1.6,d*2);
    for(const k of [-1,1])for(const j of [-1,1]){
      const x=k*(w/2-.13),z=j*(d/2-.13);
      tube(timber,x,h/2,z,.085,.055,h);
      for(const y of [.1,h-.2])ball(gold,x,y,z,.092,.05,.092);
    }
    box(timber,0,h-.09,0,w,.17,d);box(gold,0,h-.07,0,w+.02,.03,d+.02);
  }
  function flowers(x,y,z,s){
    ball(0x72b2b6,x,y+.21*s,z,.22*s,.28*s,.22*s);
    tube(gold,x,y+.42*s,z,.15*s,.13*s,.04*s);
    for(let i=0;i<12;i++){
      const a=i*2.4,r=.34*rand()*s, dx=Math.sin(a)*r,dz=Math.cos(a)*r;
      ball(0x42764b,x+dx,y+.53*s,z+dz,.12*s,.19*s,.11*s);
      ball([0xff9198,0xffce94,ivory,0xe55585][i%4],x+dx,y+s*(.86-r*.45),z+dz,.124*s);
    }
  }
  function book(x,y,z,open=false) {
    box(0x772837,x,y+.055,z,.49,.11,.39);
    box(ivory,x,y+.061,z+.01,.47,.075,.39);
    if(open) for(const sign of [-1,1]){
      box(0xfff7db,x+sign*.22,y+.158,z,.45,.05,.52,sign*.09);
      for(let j=0;j<6;j++) box(0x876044,x+sign*.22,y+.187,z-.14+j*.056,.31,.005,.012,sign*.09);
    }
  }
  function shelves(w,h){
    box(timber,0,h/2,-.21,w,h,.1);
    for(const k of [-1,1]){
      box(timber,k*w/2,h/2,0,.12,h,.58);
      box(gold,k*w/2,h/2,.3,.043,h,.025);
    }
    const covers=[0x924136,0xbd7a33,0x2e797c,0x243955,0x6c3250,0x5c7031,0xc5a271];
    for(let y=.21;y<h-.43;y+=.53){
      box(timber,0,y,0,w,.07,.59);
      box(gold,0,y,.30,w,.018,.015);
      for(let x=-w/2+.14;x<w/2-.09;x+=.147){
        const height=.29+rand()*.2;
        box(covers[Math.floor(rand()*7)],x,y+.035+height/2,.048,.134,height,.37);
        box(gold,x,y+.13,.24,.113,.022,.02);
      }
    }
    box(timber,0,h,0,w+.18,.19,.7);
    box(gold,0,h+.1,0,w+.2,.04,.73);
  }

  // Building shell. The entrance wall is only visible from inside.
  const floor=new T.Mesh(new T.PlaneGeometry(10,11),new T.MeshPhongMaterial({map:floorMap(id,rand)}));
  floor.rotation.x=-pi/2;floor.position.z=.5;scene.add(floor);
  part(new T.CircleGeometry(2.65,96),new T.MeshPhongMaterial({map:rugMap(id)}),0,.012,-.47,-pi/2);
  const wall=garden?0xcee6d6:hall?0x272247:0x173441;
  const entry=new T.Mesh(new T.PlaneGeometry(10,7),new T.MeshLambertMaterial({color:wall}));
  entry.position.set(0,3.5,6);entry.rotation.y=pi;scene.add(entry);
  box(timber,0,7.1,.5,10,.2,11);
  // The door and rear trim cut away for the outside overview.
  const rearMaterial=new T.MeshPhongMaterial({color:timber});
  const rearTrim=new T.MeshPhongMaterial({color:gold});
  for(const k of [-1,1]){
    box(rearMaterial,k*.83,2,5.91,1.65,4,.13);
    box(rearTrim,k*.84,4.03,5.8,1.77,.12,.18);
    for(const x of [.08,1.61])box(rearTrim,k*x,2,5.8,.07,4,.14);
    for(const y of [.26,1.47,3.8])box(rearTrim,k*.84,y,5.8,1.46,.052,.15);
    ball(rearTrim,k*.24,1.8,5.7,.09);
    ring(rearTrim,k*.84,2.72,5.83,.49,.044);
    for(const x of [2,2.6,3.2,3.8,4.4])box(rearMaterial,k*x,3.5,5.9,.082,7,.12);
    box(rearTrim,k*3.34,1.49,5.8,3.3,.075,.17);
  }
  const cutaway=[entry];
  function arch(width,height){
    const r=width/2, y=height-r;
    plane(width>3.8?glass:horizon,0,height/2,0,width,height);
    for(const k of [-1,1]){
      box(gold,k*r,y/2,.05,.1,y,.15);
      box(timber,k*r*.53,height/2,.04,.052,height,.09);
      box(gold,k*r*.53,y,.1,r*.93,.065,.08);
    }
    for(const radius of [r,r-.14])part(new T.TorusGeometry(radius,.05,8,44,pi),gold,0,y,.06);
    box(gold,0,height/2,.04,.057,height,.08);
    box(timber,0,.01,0,width+.26,.16,.46);
    ring(gold,0,y,.13,r*.55,.042);
    for(let i=0;i<8;i++){
      const a=i*pi/4;
      ring(gold,Math.sin(a)*r*.31,y+Math.cos(a)*r*.31,.14,r*.236,.024);
    }
    ball(shine,0,y,.16,.085);lamp(0,y,.19,.63);
  }
  at(0,0,-5,0,()=>{
    box(wall,0,3.5,-.12,10,7,.22);
    if(!hall)target=0;
    at(0,.55,.06,0,()=>arch(3.85,5.55));
    target=-1;
    for(const k of [-1,1]){
      at(3.42*k,.88,.035,0,()=>arch(2.36,4.85));
      for(let i=0;i<6;i++) {
        const x=k*(2.04+i*.116);
        tube(fabric,x,3.2,.32,.14,.065,5.8);
        tube(gold,x,2.1,.32,.12,.12,.09);
      }
    }
  });
  if(!hall)anchors[0]=new T.Vector3(0,3.93,-4.5);
  for(const k of [-1,1]){
    at(5*k,0,.5,-k*pi/2,()=>{
      box(wall,0,3.5,-.11,11,7,.2);
      for(const x of [-3.63,0,3.63]) {
        if(garden||hall) at(x,.85,.02,0,()=>arch(3.12,4.95));
        else { target=1;at(x,0,.25,0,()=>shelves(3.26,4.48));target=-1; }
      }
      for(const x of [-5.22,-1.78,1.78,5.22]){
        tube(timber,x,3.35,.48,.17,.24,6.7);
        for(const y of [.18,.4,4.9,5.15,6.42])tube(gold,x,y,.48,.29,.29,.09);
      }
      for(const h of [.15,5.95,6.32])box(gold,0,h,.11,11,.1,.23);
    });
    for(const z of [-3.6,.5,3.9]){
      const x=3.3*k;
      tube(gold,x,5.78,z,.016,.016,2.5);
      part(new T.OctahedronGeometry(.32).scale(1,1.6,1),shine,x,4.47,z);
      ring(gold,x,4.47,z,.33,.038,-pi/2);lamp(x,4.47,z,1.8);
    }
    at(3.65*k,0,4.45,pi,()=>{table(1.33,.84,.81);flowers(0,.84,0,1.22);candle(.47,.84,0);});
    obstacles.push([3.65*k,4.45,.87,.63]);
  }
  // Ribbed ceiling, filigree lighting and inlaid perimeter.
  for(const z of [-4.8,-1,2.75,5.54]){
    box(timber,0,6.43,z,10,.24,.35);
    box(gold,0,6.29,z,10,.045,.36);
    for(const k of [-1,1])box(timber,4.21*k,5.83,z,.21,2.02,.28,-k*.81);
  }
  for(const k of [-1,1]){
    box(gold,k*4.1,.012,.47,.044,.015,10.78);
    box(gold,k*4.21,.012,.47,.018,.015,10.78);
    box(gold,0,.012,.45+k*4.83,8.23,.015,.044);
    for(const z of [-4.35,5.24])ring(gold,k*3.79,.024,z,.34,.024,-pi/2);
  }
  for(const r of [.63,.94])ring(gold,0,5.17,-.45,r,.04,-pi/2);
  tube(gold,0,5.98,-.45,.026,.026,1.68);
  for(let i=0;i<12;i++){
    const a=i*pi/6,x=.9*Math.cos(a),z=.9*Math.sin(a)-.45;
    tube(gold,x,5.19,z,.038,.045,.4);
    part(new T.OctahedronGeometry(.09).scale(1,2.2,1),shine,x,4.9,z);
    if(i%2===0){
      ball(shine,x,5.46,z,.06,.157,.06);lamp(x,5.46,z,.93);
      tube(gold,x*.5,5.65,(z-.45)*.5,.017,.017,1.34,Math.cos(a)*.78,-Math.sin(a)*.78);
    }
  }
  part(new T.OctahedronGeometry(.24).scale(1,1.7,1),shine,0,5,-.45);
  lamp(0,5,-.45,1.8);
  function seat(color){
    shade(0,0,2.7,2.35);
    for(const x of [-.65,.65])for(const z of [-.43,.43])tube(gold,x,.19,z,.1,.06,.38);
    box(color,0,.49,0,1.62,.38,1.13);
    ball(color,0,1,-.46,.88,.83,.22);
    for(const x of [-.78,.78]){
      box(color,x,.74,0,.25,.46,1.16);
      tube(color,x,.97,0,.16,.16,1.31,0,pi/2);
      ball(gold,x,.97,.65,.095,.095,.04);
    }
    for(const y of [1.14,1.41])for(const x of [-.35,0,.35])ball(gold,x,y,-.263,.035);
  }

  if(id==='study'){
    item(1,-3,-3,.43,2.53,1.02,2.13,()=>{
      shelves(2.55,3.89);
      for(const x of [-.5,.09])box(brass,x,1.47,.68,.074,3.12,.078,0,-.25);
      for(let i=0;i<8;i++)box(gold,-.2,.26+.36*i,1-.091*i,.6,.053,.06);
    });
    item(2,3,-3,-.43,2.56,1.35,1.26,()=>{
      box(timber,0,1.2,0,2.5,2.4,.9);
      box(ink,0,.99,.47,1.85,1.76,.1);
      for(const x of [-1.08,1.08]){
        tube(brass,x,1,.58,.136,.21,2.18);
        candle(x,2.39,.38);candle(x*.72,2.39,.31);
      }
      for(const y of [.12,2.21])box(timber,0,y,.22,2.82,.24,1.2);
      box(gold,0,2.31,.25,2.86,.06,1.22);flowers(0,2.36,.23,.86);
      for(let i=-4;i<=4;i++){
        const h=.45+rand()*.74;
        tube(i%2?shine:0xff651b,i*.16,.19+h/2,.65,.01,.17,h,rand()*.44-.22);
        lamp(i*.16,.6,.76,1.36);
        tube(ink,i*.192,.39,.89,.025,.025,.62);
      }
      box(ink,0,.64,.89,1.7,.045,.04);
    });
    item(3,-2.02,1.76,.29,2.37,1.33,1.17,()=>{
      table(2.45,1.06,1.39);
      box(0x1d5d54,0,1.068,0,1.82,.02,1.11);book(.09,1.07,.14,true);
      for(let i=0;i<3;i++) book(-.82,1.08+i*.11,.28);
      tube(gold,-.76,1.44,-.34,.034,.034,.74);
      tube(brass,-.76,1.11,-.34,.13,.18,.08);
      ball(0x249551,-.76,1.83,-.34,.36,.19,.19);
      lamp(-.76,1.71,-.29,1.07);
      tube(ink,.73,1.19,0,.082,.137,.23);
      box(ivory,.82,1.54,0,.07,.62,.02,-.4);
    });
    item(4,2.12,1.73,-.44,1.95,1.42,1.15,()=>{
      seat(fabric);
      ball(ivory,.13,.92,.15,.46,.27,.33);
      ball(ivory,-.25,1.07,.36,.27,.24,.2);
      for(const sign of [-1,1]){
        tube(ivory,-.25+sign*.16,1.27,.34,.005,.103,.21,-sign*.2);
        box(ink,-.25+sign*.11,1.07,.55,.069,.017,.02,sign*.13);
      }
      ball(0xe78e94,-.25,1.023,.569,.033,.019,.015);
      ball(ivory,.26,.82,.406,.36,.1,.096);
    });
  } else if(garden){
    item(1,-2.98,-2.47,.44,1.81,1.25,1.79,()=>{
      shade(0,0,2,2);
      for(const k of [-1,1])box(brass,k*.48,1.42,0,.095,2.98,.1,k*.17);
      box(brass,0,1.02,0,1.91,.12,.42);
      box(gold,0,1.84,.15,1.71,1.49,.11);
      plane(glass,0,1.84,.215,1.58,1.35);flowers(-.86,0,.32,1.2);
    });
    item(2,3,-2.72,-.37,2.48,1.21,1.96,()=>{
      box(timber,0,1.7,-.38,2.36,3.4,.16);
      box(0x7f5143,0,1.8,-.29,2.03,2.76,.02);
      for(const y of [.2,3.32]){
        box(timber,0,y,0,2.51,.29,1.03);
        box(gold,0,y+.1,0,2.54,.05,1.055);
      }
      for(const k of [-1,1]){
        box(timber,1.1*k,1.7,0,.15,3.15,.94);
        box(gold,1.1*k,1.7,.48,.041,3.15,.024);
        ball(0xffc4b8,.32*k,2.51,.04,.16,.17,.2);
      }
      tube(gold,0,2.75,0,.1,.08,.41);
      tube(0xf18e85,0,2.31,0,.34,.18,.59);
      for(let i=0;i<4;i++){
        tube(i%2?0xffc3aa:0xff9681,0,1.76-i*.36,.21+i*.126,.42+i*.126,.53);
        tube(ivory,0,1.5-i*.36,.42+i*.126,.45+i*.126,.055);
      }
      ring(gold,0,2,.02,.236,.05,-pi/2);
    });
    item(3,-2,1.7,.23,2,2,1.4,()=>{
      shade(0,0,3.4,3.4);
      tube(gold,0,.54,0,.12,.24,1.08);
      tube(ivory,0,1,0,1.04,1.08,.23);
      tube(gold,0,.92,0,1.076,1.08,.05);
      tube(brass,0,1.58,0,.022,.022,1.02);
      for(let i=0;i<3;i++){
        const y=1.19+i*.31,r=.47-i*.092;
        tube(gold,0,y,0,r,r,.043);
        for(let j=0;j<6;j++){
          const a=j*pi/3,x=r*.68*Math.sin(a),z=r*.68*Math.cos(a);
          tube([0xffb6a8,ivory,0xaad98d][j%3],x,y+.08,z,.083,.084,.11);
          ball(0xcd3d4e,x,y+.16,z,.043);
        }
      }
      flowers(-.64,1.12,-.25,.76);
      for(const x of [-.48,.48]){
        tube(ivory,x,1.22,.53,.13,.092,.19);
        tube(0x995b2a,x,1.32,.53,.11,.11,.01);
        ring(gold,x+.13,1.23,.53,.067,.014);
      }
    });
    item(4,2,1.85,-.45,1.48,1.48,1.55,()=>{
      shade(0,0,2.52,2);
      for(let i=0;i<3;i++)at(0,0,0,i*2*pi/3,()=>box(brass,0,.68,.36,.092,1.58,.092,0,-.48));
      box(0x924735,0,1.73,0,1.08,.8,.7);
      for(const y of [1.37,2.09])box(gold,0,y,0,1.12,.08,.73);
      tube(ink,0,1.72,.5,.31,.26,.47,0,pi/2);
      ring(gold,0,1.72,.74,.277,.044);
      ball(0x335978,0,1.72,.74,.205,.205,.052);
      ball(shine,-.066,1.8,.782,.029);
    });
    for(const side of [-1,1]){
      for(let j=0;j<7;j++)flowers(4.16*side,0,j*1.12-3.5,1.31+rand()*.75);
      for(let j=0;j<36;j++){
        const x=(1.05+rand()*3.67)*side,y=5+rand()*1.46;
        ball(0x558754,x,y,-4.24,.42,.39,.42);
        for(let i=0;i<4;i++)ball(i%2?0xd991cd:0xe8b9fb,x,y-i*.205,-4.01,.19-i*.025,.22,.18);
      }
    }
  } else {
    item(0,0,-4.15,0,1.12,.75,3.02,()=>{
      box(timber,0,1.85,0,.96,3.7,.6);
      for(const y of [.19,2.39,3.66])box(gold,0,y,0,1.19,.12,.76);
      box(ink,0,1.34,.31,.71,1.93,.04);
      tube(gold,0,1.59,.38,.022,.022,1.67);
      ball(gold,0,.88,.4,.24,.24,.069);
      ring(gold,0,3.02,.35,.49,.058);
      tube(ivory,0,3.02,.35,.45,.45,.064,0,pi/2);
      for(let i=0;i<12;i++)ball(brass,.39*Math.sin(i*pi/6),3.02+.39*Math.cos(i*pi/6),.397,.025);
      box(ink,.11,3.12,.4,.03,.317,.03,-.84);
      box(ink,-.08,3.09,.4,.035,.25,.03,.82);
    });
    item(1,-2.65,-2.26,.45,2.92,2.02,1.27,()=>{
      table(2.8,1.14,1.67);
      box(ink,0,1.2,0,2.86,.41,1.51);
      box(ink,0,1.74,-.18,2.88,.096,1.68,0,-.51);
      tube(gold,1.17,1.78,.32,.024,.024,.67);
      box(brass,0,1.1,.94,2.81,.1,.49);
      for(let i=0;i<26;i++){
        box(ivory,-1.25+i*.1,1.19,.93,.095,.06,.44);
        if(![2,6].includes(i%7)) box(ink,-1.2+i*.1,1.235,.87,.046,.062,.24);
      }
      at(0,1.43,.51,0,()=>book(0,0,0,true));
      for(const x of [-1.2,1.2])candle(x,1.43,.59);
    });
    item(2,2.73,-2.52,-.37,1.94,1.5,2.05,()=>{
      shade(0,0,2.65,2.7);
      for(let i=0;i<3;i++)at(0,0,0,i*2*pi/3,()=>box(gold,0,.88,.42,.072,2,.075,0,-.42));
      ball(brass,0,1.78,0,.23);
      tube(0x252045,0,2,0,.27,.11,2.28,-1.13);
      for(const x of [-.93,-.29,.51,.98])tube(gold,x,2+x*.47,0,.24+x*.078,.24+x*.078,.12,-1.13);
    });
    item(3,-2.09,1.73,.45,1.95,1.62,.93,()=>{
      seat(fabric);box(ivory,0,.74,.24,.75,.053,.43);
      for(const k of [-1,1])box(brass,.17*k,.775,.235,.012,.009,.43,0,0);
      tube(0xb02140,0,.794,.24,.09,.09,.05);
    });
    item(4,2,1.75,-.3,1.65,1.43,1.67,()=>{
      table(1.64,.92,1.26);box(brass,0,1.08,0,1.38,.26,1);
      tube(ink,-.06,1.24,.04,.44,.44,.07);tube(gold,-.06,1.29,.04,.12,.12,.02);
      tube(gold,.5,1.54,-.37,.088,.09,.8);
      tube(brass,.2,2.01,-.21,.16,.09,.79,1.12);
      const profile=[[.075,0],[.09,.19],[.13,.35],[.22,.54],[.39,.68],[.548,.75],[.553,.78],[.503,.78],[.36,.71],[.185,.56],[.092,.36],[.054,.19],[.04,0]];
      part(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),40),gold,-.08,2,-.21,1.03,0,.38);

    });
  }
  for(const {mat,target,parts} of batches.values()){
    const geo=T.mergeGeometries(parts);
    const mesh=new T.Mesh(geo,mat);
    mesh.userData.target=target;
    if(mat===rearMaterial||mat===rearTrim)cutaway.push(mesh);
    scene.add(mesh);
    for(const part of parts)part.dispose();
  }
  return {scene,anchors,obstacles,cutaway,floor};
}
