import { stage,orbit } from '../living/orbit.mjs';
// 依盆栽類型產生葉片、花朵及陶盆。相同幾何合併繪製，只有旋轉、縮放、換頁時重畫。
import * as T from '../../../vendor/three/three.min.js';
import { seed,colors,greens } from './art.mjs';

const tau=Math.PI*2,vec=(...v)=>new T.Vector3(...v);
function leafMesh(){
  const coords=[],indices=[];
  for(let i=0;i<=9;i++){
    const y=i/9, w=.31*Math.sin(Math.PI*y)**.68;
    for(let j=-1;j<=1;j++)coords.push(j*w,y,.38*Math.sin(Math.PI*y)-.16*y+Math.abs(j)*w*.36);
    if(i<9)for(let k=0;k<2;k++){
      const at=i*3+k;indices.push(at,at+1,at+3,at+1,at+4,at+3);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
export function buildGarden(canvas,plants,open){
  const app=stage(canvas),{world,scene}=app;
  const shapes={ball:new T.SphereGeometry(1,16,12),rod:new T.CylinderGeometry(1,1,1,16),
    plate:new T.CylinderGeometry(1,1,1,48),pot:new T.CylinderGeometry(1,.76,1,40),
    block:new T.BoxGeometry(),leaf:leafMesh()};
  const mat=new T.MeshStandardMaterial({roughness:.84,metalness:0,side:T.DoubleSide});
  const batches=new Map(),turn=new T.Object3D(),up=vec(0,1,0);
  let id=null,offset=vec(0,0,0);
  function put(shape,shade,x,y,z,w,h,d,rotation=null){
    turn.position.set(x,y,z).add(offset);turn.scale.set(w,h,d);
    if(rotation?.isQuaternion)turn.quaternion.copy(rotation);
    else turn.rotation.set(...(rotation||[0,0,0]),'YXZ');
    turn.updateMatrix();
    if(!batches.has(shape))batches.set(shape,[]);
    batches.get(shape).push({shade,id,m:turn.matrix.clone()});
  }
  function stem(start,end,tint='#527443',radius=.022){
    const delta=end.clone().sub(start),len=delta.length(),c=start.clone().lerp(end,.5);
    put('rod',tint,c.x,c.y,c.z,radius,len,radius,new T.Quaternion().setFromUnitVectors(up,delta.normalize()));
  }
  function flower(c,n) {
    for(let j=0;j<6;j++){
      const a=tau*j/6;
      put('ball',n%2?'#f0a183':'#fff3c0',c.x+.115*Math.cos(a),c.y+.07*Math.sin(a),c.z+.06*Math.sin(a),.12,.075,.055,[.55,0,a]);
    }
    put('ball','#efaa41',c.x,c.y+.024,c.z+.07,.078,.066,.068);
  }
  function plant(p){
    const s=seed(p),[tone,shadow]=colors[s%colors.length];
    put('plate','#b89167',0,.012,.02,.52,.02,.52);
    put('plate',shadow,0,.05,0,.45,.07,.45);
    put('pot',tone,0,.37,0,.465,.61,.465);
    put('plate',shadow,0,.616,0,.468,.05,.468);
    put('plate',tone,0,.716,0,.5,.155,.5);
    put('plate','#543f31',0,.793,0,.43,.012,.43);
    // 貝殼與小石塊的排列由植物編號決定，同一個檔案每次打開都一樣。
    for(let k=0;k<7;k++){
      const a=k*2.399+s;
      put('ball',k%2?'#c6ae88':'#957750',.32*Math.cos(a),.81,.32*Math.sin(a),.048,.023,.035);
    }
    if(p.type==='cactus'){
      put('ball','#54804d',0,1.2,0,.22,.64,.22);
      for(const side of [-1,1]){
        const y=1.21+side*.12;
        put('ball','#62954d',side*.21,y,0,.27,.113,.13);
        put('ball','#62954d',side*.373,y+.158,0,.125,.245,.125);
      }
      for(let i=0;i<8;i++)for(let j=1;j<5;j++){
        const a=i*tau/8,y=.945+.173*j,R=.226*Math.sqrt(1-((y-1.2)/.64)**2);
        put('ball','#d5e5a7',R*Math.cos(a),y,R*Math.sin(a),.014,.022,.014);
      }
      flower(vec(.012,1.83,.02),1);return;
    }
    const compact=p.type==='succulent',bloom=['flower','orchid'].includes(p.type),vine=p.type==='vine',fern=p.type==='fern';
    if(p.type==='tree'){
      stem(vec(0,.8,0),vec(.06,1.8,0),'#806348',.07);
      for(let j=0;j<8;j++){
        const a=j*2.4,c=vec(Math.sin(a)*.38,1.42+j*.085,Math.cos(a)*.39);
        stem(vec(.04,1.12+j*.06,0),c,'#806348',.036);
        put('ball',greens[(s+j)%6],c.x,c.y,c.z,.34,.29,.34);
      }
      return;
    }
    const count=compact?20:fern?14:11;
    for(let j=0;j<count;j++){
      const a=s+j*2.4,t=j/count,out=(1-t)*.35;
      const c=vec(out*Math.sin(a),.8+(compact?t*.23:(bloom?.13:.23)+t*.56),out*Math.cos(a));
      const pitch=compact?1.45-t*1.08:1.31-t*1.28;
      if(!compact)stem(vec(0,.8,0),c);
      const len=(compact?.44:fern?.71:.57)*(.82+((j+s)%5)/13);
      put('leaf',greens[(s+j)%6],c.x,c.y,c.z,len*(fern?.38:1),len,len,[pitch,a,0]);
    }
    if(vine)for(let k=0;k<3;k++){
      let last=vec(0,.85,0);
      const a=k*2.4;
      for(let j=0;j<5;j++){
        const c=vec(.54*Math.sin(a+.05*j),.92-j*.15,.54*Math.cos(a+.05*j));
        stem(last,c);
        put('leaf',greens[(s+j)%6],c.x,c.y,c.z,.25,.28,.22,[2.1,a+(j%2?.85:-.9),0]);last=c;
      }
    }
    if(bloom)for(let j=0;j<4;j++){
      const a=(s%8)+j*1.75,c=vec(.31*Math.sin(a),1.7+j*.14,.31*Math.cos(a));
      stem(vec(0,.8,0),c);flower(c,j);
    }
  }
  const cols=Math.min(3,plants.length),rows=Math.ceil(plants.length/cols),w=cols*1.81;
  for(let row=0;row<rows;row++){
    const z=((rows-1)/2-row)*1.68, h=.32+row*.76;
    id=null;offset=vec(0,0,z);
    for(let k=-1;k<=1;k++)put('block',k===0?'#d8b58b':'#e3c09a',0,h-.09,k*.51,w,.18,.492);
    put('block','#b88e66',0,h-.238,0,w-.48,.14,.32);
    for(const x of [-1,1])for(const s of [-1,1])put('block','#c59369',x*(w/2-.21),(h-.18)/2,s*.52,.14,h-.18,.14);
    const inRow=plants.slice(row*cols,(row+1)*cols);
    inRow.forEach((p,i)=>{
      id=p.id;offset=vec((i-(inRow.length-1)/2)*1.81,h,z);plant(p);
    });
  }
  const ids=new Map();
  for(const [kind,parts] of batches){
    const mesh=new T.InstancedMesh(shapes[kind],mat,parts.length);
    parts.forEach(({m,shade},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(shade));});
    ids.set(mesh,parts.map(x=>x.id));world.add(mesh);
  }
  scene.add(new T.HemisphereLight(0xfffff5,0xe7d7be,1.74));
  const sun=new T.DirectionalLight(0xfff5e2,2.22);sun.position.set(-5,7,4);scene.add(sun);
  const rim=new T.DirectionalLight(0xffffff,1.36);rim.position.set(3,2,-4);scene.add(rim);
  const target=vec(0,1.15+rows*.25,0);
  const R=Math.hypot(w*.5,rows*.85);
  return orbit(canvas,app,{target,vertical:2.65+rows*.35+R*1.06,horizontal:2.15*R,open,
    lookup:hit=>ids.get(hit.object)?.[hit.instanceId],
    release(){
      world.children.forEach(m=>m.dispose?.());
      Object.values(shapes).forEach(g=>g.dispose());mat.dispose();
    }
  });
}
