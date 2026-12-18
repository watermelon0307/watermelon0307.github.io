// Original low-poly models, grouped by shape and finish for instanced drawing.
// A shared geometry is retained for the life of a view. No downloaded assets.
import {districts,positions,coats,hasLight} from './atlas.mjs';
import {skies,seasons} from './palette.mjs';
const pi=Math.PI,half=pi/2;
const cream='#fff5de',paper='#fffcee',ink='#393856',wood='#b67751',dark='#754756',gold='#ffb331',lit='#ffeb8a',red='#e26650';

export function studio(T,scene,layout){
  const {sky,style}=layout;
  const [ocean,fog,sun,shade,floor,ray]=skies[sky],night=sky===2;
  const [grass,path,leaf,tip,roof,flag]=seasons[style];
  const day=new T.HemisphereLight(night?'#b6cbff':'#fff8f4',floor,night?1.6:1.97);
  const key=new T.DirectionalLight(sun,night?1.78:2.13);
  key.position.set(-9,13,7);
  scene.background=new T.Color(fog);
  scene.fog=new T.Fog(fog,80,145);
  scene.add(day,key);
  const oct=new T.Shape();
  const points=[[-4.5,-8.5],[4.5,-8.5],[8.5,-4.5],[8.5,4.5],[4.5,8.5],[-4.5,8.5],[-8.5,4.5],[-8.5,-4.5]];
  points.forEach(([x,y],i)=>i?oct.lineTo(x,y):oct.moveTo(x,y));
  oct.closePath();
  const geometry={
    box:new T.BoxGeometry(1,1,1),
    pillar:new T.CylinderGeometry(1,1,1,12),
    bell:new T.CylinderGeometry(.65,1,1,10),
    cone:new T.ConeGeometry(1,1,8),
    roof:new T.ConeGeometry(1,1,4).rotateY(pi/4),
    ball:new T.DodecahedronGeometry(1),
    bud:new T.IcosahedronGeometry(1,0),
    pebble:new T.SphereGeometry(1,12,8),
    ring:new T.TorusGeometry(1,.055,5,24),
    gem:new T.OctahedronGeometry(1,0),
    base:new T.ExtrudeGeometry(oct,{depth:1,bevelEnabled:false}).rotateX(-half)
  };
  const surfaces={
    matte:new T.MeshLambertMaterial({flatShading:true}),
    bright:new T.MeshBasicMaterial(),
    shadow:new T.MeshBasicMaterial({transparent:true,opacity:.17,depthWrite:false}),
    water:new T.MeshBasicMaterial({transparent:true,opacity:.26,depthWrite:false})
  };
  const batches=new Set();
  function disposeBatch(group){
    if(!group||!batches.delete(group))return;
    group.removeFromParent();
    group.children.forEach(mesh=>mesh.dispose());
    group.clear();
  }
  function batch(x,z,draw,parent=scene){
    const group=new T.Group(),chunks=new Map();
    const place=(shape,c,u,y,v,sx,sy,sz,rx=0,ry=0,rz=0,m='matte')=>{
      const name=shape+':'+m;
      if(!chunks.has(name))chunks.set(name,{shape,m,jobs:[]});
      chunks.get(name).jobs.push({c,u,y,v,sx,sy,sz,rx,ry,rz});
    };
    const box=(...a)=>place('box',...a);
    const round=(c,u,y,v,r,h,s=r,m)=>place('pillar',c,u,y,v,r,h,s,0,0,0,m);
    const orb=(c,u,y,v,r,h=r,s=r,m)=>place('pebble',c,u,y,v,r,h,s,0,0,0,m);
    const disk=(u,v,r,s=r)=>round(shade,u,.024,v,r,.007,s,'shadow');
    const hoop=(c,u,y,v,r,a=half,m='bright')=>place('ring',c,u,y,v,r,r,r,a,0,0,m);
    const gem=(c,u,y,v,r,h=r,m='bright')=>place('gem',c,u,y,v,r,h,r,0,0,0,m);
    const pane=(c,u,y,v,sx,sy,sz,rx=0,ry=0,rz=0)=>place('box',c,u,y,v,sx,sy,sz,rx,ry,rz,'bright');
    draw({place,box,round,orb,disk,hoop,gem,pane});
    const inst=new T.Object3D(),paint=new T.Color();
    for(const {shape,m,jobs} of chunks.values()){
      const mesh=new T.InstancedMesh(geometry[shape],surfaces[m],jobs.length);
      jobs.forEach(({c,u,y,v,sx,sy,sz,rx,ry,rz},i)=>{
        inst.position.set(u,y,v);
        inst.scale.set(sx,sy,sz);
        inst.rotation.set(rx,ry,rz);
        inst.updateMatrix();
        mesh.setMatrixAt(i,inst.matrix);
        mesh.setColorAt(i,paint.set(c));
      });
      group.add(mesh);
    }
    group.position.set(x,0,z);parent.add(group);batches.add(group);
    return group;
  }

  function building(i,x,z,{place,box,round,orb,hoop,pane,gem}){
    const window=night?lit:'#ffcb80';
    const roofTop=(y,r,h,c=roof)=>place('roof',c,x,y,z,r,h,r);
    if(i===0){
      // The festival pavilion carries a giant red lantern and a star ring.
      round(dark,x,.15,z,1.46,.3);
      round(path,x,.32,z,1.33,.12);
      for(const dir of [-1,1]){
        for(const v of [-.75,.75]){
          round(red,x+.8*dir,1.42,z+v,.095,2.15);
          round(gold,x+.8*dir,.53,z+v,.135,.22);
        }
        box(wood,x+.8*dir,.86,z,.12,.12,1.56);
        round(gold,x+dir*1.13,2.13,z+.87,.19,.38);
        round(red,x+dir*1.13,1.82,z+.87,.036,.25);
      }
      round(gold,x,1.14,z,.4,.12);
      round(red,x,1.64,z,.52,.87);
      round(gold,x,2.08,z,.38,.11);
      for(let k=0;k<5;k++)round('#f88953',x,1.28+k*.16,z,.54,.042);
      gem(lit,x,1.65,z+.52,.12,.22);
      box(wood,x,2.54,z,2.6,.22,2.6);
      roofTop(2.92,2.34,.63);
      roofTop(3.34,1.64,1.04,flag);
      roofTop(3.84,.67,.47);
      round(gold,x,4.07,z,.09,.4);
      hoop(gold,x,4.48,z,.48,0);
      return;
    }
    if(i===1){
      // Reading room with a pitched roof, chimney and outdoor book cart.
      box(cream,x,1.12,z,2.42,2.1,1.95);
      box(wood,x,2.02,z,2.58,.17,2.15);
      for(const side of [-1,1]){
        box(roof,x+side*.72,2.64,z,1.88,.2,2.65,0,0,-side*.59);
        box(wood,x+side*1.17,1.13,z+.96,.12,2.17,.2);
        box(dark,x+side*.76,1.22,z+1,.56,.83,.12);
        pane(window,x+side*.76,1.22,z+1.07,.44,.7,.035);
        box(wood,x+side*.76,1.24,z+1.1,.04,.73,.045);
        for(let n=0;n<3;n++)box([red,roof,gold][n],x+1.22*side,.8+n*.17,z-.21, .22,.14,1.14);
      }
      box(roof,x, .74,z+1,.64,1.42,.19);
      orb(gold,x+.18,.78,z+1.12,.065);
      box(red,x+.71,2.92,z-.67,.35,1,.37);
      box(wood,x+.71,3.4,z-.67,.43,.14,.45);
      box(wood,x,2.46,z,.9,.81,2.13);
      orb(window,x,2.52,z+1.09,.23,.23,.07,'bright');
      round(wood,x,3.43,z,.11,.33);
      return;
    }
    if(i===2){
      // A bronze bell on an open cloud terrace.
      for(let n=0;n<3;n++)round([roof,cream,path][n],x,.09+n*.18,z,1.49-n*.14,.18);
      for(const sign of [-1,1]){
        box(red,x+sign*.98,1.83,z,.2,2.76,.23);
        round(gold,x+sign*.98,.67,z,.22,.35);
        orb(cream,x+sign*1.06,.55,z-1,.57,.41,.53);
        orb(paper,x+sign*.64,.57,z-1,.38);
        pane(gold,x+sign*1.21,2.26,z,.06,1.2,.06);
        orb(red,x+sign*1.21,1.79,z,.105);
      }
      box(roof,x,3.19,z,3.13,.25,.46);
      box(wood,x,2.79,z,2.8,.17,.26);
      place('bell',gold,x,2.07,z,.58,1.24,.58);
      round('#c27536',x,1.48,z,.67,.15);
      orb(red,x,1.33,z,.19);
      round(gold,x,1.05,z,.04,.4);
      orb(gold,x,3.43,z,.15);
      return;
    }
    if(i===3){
      // Tapered lighthouse and four-sided gallery.
      for(let n=0;n<4;n++){
        const r=1.12-.095*n;
        round(n%2?red:cream,x,.459+n*.91,z,r,.92);
        if(n)box(roof,x,.45+n*.91,z+r,.22,.42,.09);
      }
      box(wood,x,.42,z+1.1,.53,.83,.11);
      round(roof,x,3.7,z,1.09,.22);
      round(window,x,4.19,z,.61,.81,.61,'bright');
      for(let a=0;a<8;a++)round(dark,x+.69*Math.cos(a*pi/4),4.16,z+.69*Math.sin(a*pi/4),.045,.88);
      place('cone',roof,x,4.96,z,1.03,.84,1.03);
      round(gold,x,5.41,z,.07,.41);
      return;
    }
    // Twin railway clock towers and a station canopy.
    for(const side of [-1,1]){
      box(ink,x+side*1.09,1.29,z,.61,2.55,1.91);
      for(let y=0;y<5;y++)for(const edge of [-1,1])
        pane(y%2?'#ffa378':'#8df6de',x+side*1.09, .5+y*.41,z+edge*.967,.37,.18,.04);
      box(roof,x+side*1.09,2.6,z,.79,.23,2.03);
      box(red,x+side*.62,.5,z-.66,.38,.87,.82);
      pane(flag,x+side*.62,.96,z-.66,.39,.1,.83);
    }
    box(ink,x,2.35,z,2.24,.21,2.04);
    pane('#f997a2',x,2.37,z+1.05,2.22,.1,.07);
    orb(dark,x,2.95,z,.67,.67,.27);
    orb(cream,x,2.95,z+.18,.53,.53,.17);
    box(ink,x,3.09,z+.35,.055,.37,.05);
    box(ink,x+.12,2.91,z+.35,.31,.055,.05,0,0,-.34);
    round(gold,x,3.59,z,.07,.31);
  }

  function decorate(k,x,z,{place,round,box,orb,pane,gem,disk}){
    if(!k){
      round(path,x,.09,z,.47,.18);
      round(grass,x,.19,z,.35,.07);
      return;
    }
    disk(x+.21,z-.12,.84,.56);
    if(k===1){
      round(wood,x,.62,z,.13,1.25);
      place('ball',leaf,x,1.64,z,.79,.85,.76);
      place('ball',tip,x-.42,1.86,z+.13,.59,.67,.54);
      for(let a=0;a<8;a++)orb(gold,x+.73*Math.cos(a*pi/4),1.48+a%3*.18,z+.73*Math.sin(a*pi/4),.143);
    }else if(k===2){
      round(wood,x,1.19,z,.085,2.4);
      box(dark,x+.04,1.13,z+.27,.29,.09,.69);
      round(flag,x,1.73,z+.35,.33,.67);
      round(gold,x,2.1,z+.35,.23,.1);
      round(lit,x,1.69,z+.35,.34,.23,.34,'bright');
      gem(lit,x,2.46,z,.105,.18);
    }else if(k===3){
      box(wood,x,.24,z,1.09,.42,.88);
      box(gold,x,.41,z,1.16,.1,.95);
      for(let a=0;a<5;a++){
        const u=x-.42+a*.21,v=z+Math.sin(a*2)*.3;
        round(leaf,u,.58,v,.044,.48);
        orb([red,paper,flag][a%3],u,.78+a%2*.14,v,.146);
        orb(gold,u,.86+a%2*.14,v+.1,.073);
      }
    }else if(k===4){
      box(cream,x,.63,z,1.22,1.21,1.22);
      place('roof',flag,x,1.41,z,1.23,.63,1.23);
      for(const a of [-1,1]){
        place('cone',red,x+.47*a,1.71,z,.23,.55,.21);
        orb(ink,x+.24*a,.91,z+.64,.055);
      }
      box(roof,x,.34,z+.62,.55,.6,.08);
      box(roof,x,.78,z+ .62,.13,.09,.08);
    }else if(k===5){
      place('bell',cream,x,.98,z,.49,1.96,.49);
      place('cone',roof,x,2.12,z,.61,.62,.61);
      for(const a of [-1,1]){
        box(wood,x,1.77,z+.53,.085,1.83,.06,0,0,a*.73);
        for(const b of [-1,1])
          box(flag,x-a*b*.42,1.77+b*.43,z+.5,.22,.71,.08,0,0,a*.73);
      }
      orb(gold,x,1.77,z+.58,.147);
      box(dark,x,.37,z+.46,.33,.73,.07);
    }else if(k===6){
      round(dark,x,.57,z,.1,1.14);
      box(red,x,1.24,z,.83,.64,.71);
      box(roof,x,1.59,z,.97,.12,.86);
      box(ink,x,1.34,z+.36,.56,.085,.08);
      box(gold,x,1.12,z+.36,.27,.14,.04);
    }else if(k===7){
      round(wood,x,.58,z,.17,1.14);
      for(let a=0;a<3;a++)place('cone',[leaf,tip,night?cream:tip][a],x,1.21+.58*a,z,.87-.15*a,1.32,.87-.15*a);
    }else{
      round(roof,x,.31,z,.47,.61);
      place('gem','#89dcdf',x,1.17,z,.42,.75,.42);
      gem(paper,x-.28,1.49,z+.24,.073,.21);
      pane(lit,x+.18,1.72,z+.22,.11,.065,.1);
    }
  }
  const terrain=batch(0,0,b=>{
    const {place,round,box,orb,disk}=b;
    place('box',ocean,0,-1.43,0,270,.1,270,0,0,0,'bright');
    let seed=1258;
    const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for(let j=0;j<710;j++){
      const u=rnd()*108-54,v=rnd()*108-54;
      place('box',ray,u,-1.33,v,.31+rnd()*2.1,.033,.12,0,.19,0,'water');
      if(j<84)place('box',ray,u,-1.315,v,.13,.038,.54,0,.19,0,'bright');
    }
    // A stepped shore traces the same clipped corners as atlas.region.
    districts.forEach(({x,z},i)=>{
      place('base',ray,x,-1.35,z,1.113,.03,1.113,0,0,0,'water');
      place('base',path,x,-1.41,z,1.05,.52,1.05);
      place('base',wood,x,-1.07,z,1.016,.79,1.016);
      place('base',grass,x,-.34,z,1,.34,1);
      for(let n=0;n<35;n++){
        const u=x+(rnd()-.5)*13,v=z+(rnd()-.5)*13,w=rnd()*.32+.17;
        if(Math.abs(u-x)>1.35&&Math.abs(v-z)>1.35){
          round(tip,u,.01,v,w,.012,w*.66,'water');
          if(n%3===0){
            orb(n%2?paper:gold,u,.074,v,.067);
            orb(cream,u+.12,.071,v-.17,.051);
          }
        }
      }
      // Route the sandy paths towards the inner bridge.
      for(let j=-8;j<=8;j++){
        if(Math.abs(j)<2)continue;
        if(i===0||i===2&&j<0||i===4&&j>0)box(path,x+j,.002,z,.93,.021,2.1);
        if(i===0||i===1&&j>0||i===3&&j<0)box(path,x,.002,z+j,2.1,.021,.93);
      }
      round(path,x,.007,z,2.67,.021);
      disk(x+.39,z-.44,2,1.67);
      building(i,x,z,b);
      for(let d=0;d<8;d++){
        const [u,v]=points[d];
        const a=x+u*1.03,c=z+v*1.03;
        place('ball',dark,a,-.96,c,.48+rnd()*.36,.55,.61);
        place('ball',path,a+.3,-.86,c+.1,.42,.54,.43);
        if(d%2)place('ball',tip,x+u*.88,.22,z+v*.89,.61,.43,.44);
      }
    });
    for(const a of [-1,1]){
      for(let n=9;n<=14;n++){
        const c=n%2?'#d89a69':'#ebb882';
        box(c,a*n,-.102,0,.96,.22,3.13);
        box(c,0,-.102,a*n,3.13,.22,.96);
        for(const s of [-1,1]){
          if(n%2||n===14){
            round(dark,a*n,-.44,s*1.59,.105,2.19);
            round(dark,s*1.59,-.44,a*n,.105,2.19);
            round(cream,a*n,.64,s*1.59,.12,.12);
            round(cream,s*1.59,.64,a*n,.12,.12);
          }
          box(wood,a*n,.48,s*1.59,1,.082,.084);
          box(wood,s*1.59,.48,a*n,.084,.082,1);
        }
      }
    }
    for(const p of positions)decorate(layout.props[p.slot],p.x,p.z,b);
    for(let j=0;j<13;j++){
      const a=j*pi/6.5,r=44+rnd()*8;
      const x=r*Math.cos(a),z=r*Math.sin(a),y=5+rnd()*6;
      for(let k=-1;k<2;k++)orb(cream,x+1.76*k,y-(k?1:0),z,2+k*.26,1.44,1.56);
    }
  });
  const tops=[4.48,3.87,3.96,5.94,4.09];
  let last=-1,lenses;
  function lamps(mask){
    if(last===mask)return;
    last=mask;
    disposeBatch(lenses);
    lenses=batch(0,0,({hoop,gem,round})=>{
      districts.forEach(({x,z},i)=>{
        const on=hasLight(mask,i),hi=tops[i];
        const color=on?lit:'#dbe7ea';
        gem(color,x,hi,z,.235,.39,on?'bright':'matte');
        hoop(color,x,.052,z,2.27);
        if(!on)return;
        hoop(paper,x,hi,z,.56,pi*.39);
        round(lit,x,hi+1.8,z,.039,3.39,.039,'bright');
        for(let j=0;j<9;j++){
          const a=j*pi*2/9;
          gem(j%2?lit:cream,x+1.88*Math.cos(a),1.2+(j%4)*.5,z+1.88*Math.sin(a),.067,.17);
        }
        if(mask===31)hoop(lit,x,hi+1.24,z,1.39,.5);
      });
    });
  }

  function traveler(n,mine){
    const coat=coats[n%6],cap=Math.floor(n/6);
    return batch(0,0,({box,round,orb,gem,hoop,place})=>{
      // Tiny cloth traveller, scarf, satchel and stitched face.
      for(const side of [-1,1]){
        orb(dark,.151*side,.124,.055,.125,.12,.149);
        orb(coat,.278*side,.47,0,.115,.176,.115);
        orb(cream,.32*side,.356,.047,.091);
      }
      box(wood,0,.53,-.216,.42,.48,.2);
      place('bell',coat,0,.433,0,.315,.566,.285);
      round(gold,0,.666,0,.291,.104,.276);
      orb(coat,0,.975,0,.392,.39,.364);
      orb(cream,0,.947,.142,.355,.307,.295);
      for(const side of [-1,1]){
        orb(ink,.119*side,.986,.418,.031,.053,.029);
        orb('#f89687',.187*side,.909,.388,.047,.027,.034);
      }
      orb(dark,0,.9,.436,.038,.022,.016);
      if(cap===0){
        round(path,0,1.208,0,.471,.07);
        round(gold,0,1.294,0,.316,.164);
        round(flag,0,1.263,0,.327,.056);
      }else if(cap===1){
        for(const side of [-1,1]){
          orb(coat,.21*side,1.423,0,.115,.339,.112);
          orb(cream,.21*side,1.454,.056,.075,.222,.082);
        }
      }else if(cap===2){
        round(leaf,0,1.462,0,.023,.28);
        for(const i of [-1,1])place('ball',i<0?leaf:tip,.119*i,1.574,0,.172,.086,.095,0,0,i*.41);
      }else{
        round(gold,0,1.312,0,.29,.096);
        for(let i=0;i<5;i++)gem(lit,.213*Math.cos(i*pi*.4),1.435,.213*Math.sin(i*pi*.4),.099,.131);
      }
      if(mine)hoop('#fff3ab',0,.064,0,.57);
    });
  }
  const cursor=batch(0,0,({hoop})=>{
    hoop(paper,0,.073,0,.41);
    hoop(lit,0,.08,0,.51);
  });
  cursor.visible=false;
  function destroy(){
    for(const group of [...batches])disposeBatch(group);
    for(const item of Object.values(geometry))item.dispose();
    for(const item of Object.values(surfaces))item.dispose();
    scene.remove(day,key);
  }
  return {terrain,lamps,traveler,cursor,destroy,release:disposeBatch};
}
