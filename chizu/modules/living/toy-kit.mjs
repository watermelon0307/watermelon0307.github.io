// 小金庫裡的積木共用幾何和材質。都由本機產生，不將照片、卡號或帳目送進貼圖。
import * as T from '../../../vendor/three/three.min.js';

const clamp=(n,max)=>Math.min(max,Math.max(-max,n));
function softBox(x,y,z,r){
  if(!r)return new T.BoxGeometry(x,y,z);
  r=Math.min(r,x/2,y/2,z/2);
  const h=[x/2,y/2,z/2],g=new T.BoxGeometry(x,y,z,7,7,7);
  const {position:p,normal:n}=g.attributes;
  // 每條邊最外側三格落在圓角上，正面保留整片平面。
  const v=new T.Vector3(),core=new T.Vector3();
  for(let k=0;k<p.count;k++){
    v.fromBufferAttribute(p,k);
    for(let a=0;a<3;a++){
      const q=v.getComponent(a)/h[a],t=Math.max(0,(Math.abs(q)*7-1)/6);
      v.setComponent(a,Math.sign(q)*(h[a]-r+r*t));
      core.setComponent(a,clamp(v.getComponent(a),h[a]-r));
    }
    v.sub(core).normalize();
    n.setXYZ(k,v.x,v.y,v.z);
    v.multiplyScalar(r).add(core);
    p.setXYZ(k,v.x,v.y,v.z);
  }
  return g;
}
function glow(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [p,a] of [[0,1],[.38,.8],[.7,.3],[1,0]])g.addColorStop(p,`rgba(255,255,255,${a})`);
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(canvas);
}

export function kit(){
  const forms=new Map(),paints=new Map(),maps=[];
  const use=(key,make)=>{
    if(!forms.has(key))forms.set(key,make());
    return forms.get(key);
  };
  const tex=glow();maps.push(tex);
  const paint=(color,options={})=>{
    if(color.isMaterial)return color;
    const k=color+JSON.stringify(options);
    if(!paints.has(k))paints.set(k,new T.MeshStandardMaterial({color,roughness:.52,...options}));
    return paints.get(k);
  };
  const gold=paint(0xffb32e,{metalness:.36,roughness:.27});
  const gilt=paint(0xffdc7a,{metalness:.22,roughness:.29});
  const dark=paint(0x431d12,{roughness:.25});
  const snow=paint(0xfffdf0,{roughness:.32});
  const group=(base,x=0,y=0,z=0,tab)=>{
    const g=new T.Group();
    g.position.set(x,y,z);
    if(tab)g.userData.tab=tab;
    base.add(g);
    return g;
  };
  const mesh=(g,geo,c,x,y,z)=>{
    const obj=new T.Mesh(geo,paint(c));
    obj.position.set(x,y,z);
    obj.castShadow=obj.receiveShadow=!obj.material.transparent;
    g.add(obj);return obj;
  };
  const box=(g,c,x,y,z,w,h,d,r=0)=>mesh(g,use(`b${w},${h},${d},${r}`,()=>softBox(w,h,d,r)),c,x,y,z);
  const ball=(g,c,x,y,z,w,h=w,d=w)=>{
    const b=mesh(g,use('ball',()=>new T.SphereGeometry(1,28,18)),c,x,y,z);
    b.scale.set(w,h,d);return b;
  };

  function cheeks(parent){
    const shell=use('chizu',()=>{
      // 頭頂和臉頰使用同一個連續曲面。口鼻兩側略微鼓起，額頭帶一點蜂蜜色。
      const geo=new T.SphereGeometry(1,56,40);
      const p=geo.attributes.position,tone=[];
      for(let i=0;i<p.count;i++){
        const y=p.getY(i),round=Math.exp(-Math.pow((y+.383)/.36,2));
        p.setXYZ(i,p.getX(i)*(1.356+.086*round),y*1.12,p.getZ(i)*(1.045+.036*round));
        const c=new T.Color(0xfff6e5).lerp(new T.Color(0xffc471),Math.pow(Math.max(0,y+.027),1.45)*.7);
        tone.push(c.r,c.g,c.b);
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(tone,3));
      geo.computeVertexNormals();return geo;
    });
    return mesh(parent,shell,paint(0xffffff,{vertexColors:true,roughness:.78}),0,0,0);
  }
  const disk=(g,c,x,y,z,r,h,b=r)=>mesh(g,use(`c${r},${h},${b}`,()=>new T.CylinderGeometry(r,b,h,40)),c,x,y,z);
  const face=(...args)=>{
    const b=disk(...args);b.rotation.x=Math.PI/2;return b;
  };
  const ring=(g,c,x,y,z,r,t,flat=false)=>{
    const b=mesh(g,use(`r${r},${t}`,()=>new T.TorusGeometry(r,t,10,48)),c,x,y,z);
    if(flat)b.rotation.x=Math.PI/2;
    return b;
  };
  const lathe=(g,c,x,y,z,path)=>mesh(g,use('l'+path,()=>new T.LatheGeometry(path.map(([a,b])=>new T.Vector2(a,b)),48)),c,x,y,z);
  const path=(g,c,r,points)=>{
    const geo=use('p'+r+points,()=>new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),18,r,8,false));
    return mesh(g,geo,c,0,0,0);
  };
  const shape=(g,c,x,y,z,points,d,r)=>{
    const geo=use('s'+points+d+','+r,()=>{
      const outline=new T.Shape(points.map(p=>new T.Vector2(...p)));
      const s=new T.ExtrudeGeometry(outline,{depth:d,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:5});
      return s.translate(0,0,-d/2);
    });
    return mesh(g,geo,c,x,y,z);
  };
  const lightShade=new Map();
  function shadow(g,x,y,z,w,d,opacity=.32){
    if(!lightShade.has(opacity)){
      const m=new T.MeshBasicMaterial({map:tex,color:0x6d340f,transparent:true,opacity,depthWrite:false});
      lightShade.set(opacity,m);
    }
    const b=mesh(g,use('plane',()=>new T.PlaneGeometry(1,1)),lightShade.get(opacity),x,y,z);
    b.rotation.x=-Math.PI/2;b.scale.set(w,d,1);b.userData.shadow=true;
    b.raycast=()=>{};
    return b;
  }
  // 腳印用實際浮雕，斜看時仍然有厚度。
  function paw(g,c,x,y,z,s){
    const p=group(g,x,y,z);
    ball(p,c,0,-.12,0,.27,.2,.075);
    for(const i of [-1,1]){
      ball(p,c,i*.108,.16,0,.088,.115,.06).rotation.z=i*-.13;
      ball(p,c,i*.298,.064,0,.074,.1,.055).rotation.z=i*-.45;
    }
    p.scale.setScalar(s);return p;
  }
  function coin(g,x,y,z,s=1,emboss=true){
    const c=group(g,x,y,z);
    disk(c,gold,0,0,0,.38,.116);
    ring(c,gilt,0,.044,0,.35,.027,true);
    if(emboss)paw(c,gilt,0,.062,0,.69).rotation.x=-Math.PI/2;
    c.scale.setScalar(s);return c;
  }
  return {group,mesh,box,ball,cheeks,disk,face,ring,path,shape,lathe,shadow,paint,paw,coin,dark,gold,gilt,snow,
    dispose(){
      for(const m of [...forms.values(),...paints.values(),...maps,...lightShade.values()])m.dispose();
    }
  };
}

export function batches(root){
  const instances=[];
  // 同一關節上的木格與車縫線可以一次送進顯示卡。
  const merge=g=>{
    const buckets=new Map();
    for(const m of g.children){
      if(m.isGroup){merge(m);continue;}
      if(!m.isMesh||m.material.transparent)continue;
      const key=m.geometry.id+':'+m.material.id;
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push(m);
    }
    for(const list of buckets.values()){
      if(list.length<3)continue;
      const sample=list[0],batch=new T.InstancedMesh(sample.geometry,sample.material,list.length);
      batch.castShadow=sample.castShadow;batch.receiveShadow=sample.receiveShadow;
      list.forEach((m,i)=>{m.updateMatrix();batch.setMatrixAt(i,m.matrix);g.remove(m);});
      g.add(batch);instances.push(batch);
    }
  };
  merge(root);
  return ()=>instances.forEach(m=>m.dispose());
}
