// Same model for both light settings. See save_mesh in panels.py.
import * as T from '../../vendor/three/three.min.js';

// Reuse decoded geometry across lighting changes and zooming into a floor.
// Limit the retained arrays to two houses. No textures or DOM nodes are kept.
const meshes=new Map();
const cacheLimit=(navigator.deviceMemory<=4 || navigator.hardwareConcurrency<=4 || navigator.connection?.saveData) ? 4 : 8;
export async function floorData(img,signal){
  const url=img.src.replace(/(-night)?\.webp$/,'.bin');
  const cached=meshes.get(url);
  if(cached){
    meshes.delete(url);
    meshes.set(url,cached);
    return {...cached,img};
  }
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('Missing floor '+url);
  const buffer=await response.arrayBuffer();
  if(signal?.aborted)throw signal.reason || new DOMException('Aborted','AbortError');
  if(buffer.byteLength<14 || buffer.byteLength%6!==2)throw Error('Invalid floor geometry');
  const count=new DataView(buffer).getUint16(0,true);
  if(!count || buffer.byteLength<8+count*6)throw Error('Incomplete floor geometry');
  const xyz=Float32Array.from(new Int16Array(buffer,2,count*3),i=>i/16384);
  const triangles=new Uint16Array(buffer,2+count*6);
  if(triangles.some(index=>index>=count))throw Error('Invalid floor index');
  const uv=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    uv[i*2]=xyz[i*3]+.5;
    uv[i*2+1]=xyz[i*3+1]*img.naturalWidth/img.naturalHeight+.5;
  }
  meshes.set(url,{xyz,uv,triangles});
  if(meshes.size>cacheLimit)meshes.delete(meshes.keys().next().value);
  return {xyz,uv,triangles,img};
}

export function cutaway(data){
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(0,1,1,0,.1,13000);
  camera.position.z=6500;
  const models=data.map(({xyz,uv,triangles,img})=>{
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometry.setIndex(new T.BufferAttribute(triangles,1));
    const map=new T.Texture(img);
    map.colorSpace=T.SRGBColorSpace;
    map.needsUpdate=true;
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map,alphaTest:.08,side:T.DoubleSide}));
    scene.add(mesh);
    return {mesh,img};
  });
  return {
    camera,scene,
    resize(w,h){
      camera.right=w;camera.top=h;camera.updateProjectionMatrix();
      for(const {img,mesh} of models){
        const button=img.closest('.storey');
        const left=img.offsetLeft+(button?.offsetLeft||0),top=img.offsetTop+(button?.offsetTop||0);
        const width=img.offsetWidth,height=img.offsetHeight;
        mesh.scale.set(width,height*img.naturalWidth/img.naturalHeight,width);
        mesh.position.set(left+width/2,h-top-height/2,Number(button?.dataset.floor||0)*1300);
      }
    },
    update(t,travel){
      // The sight line stays fixed. Each dollhouse moves by the same amount.
      for(const {mesh} of models)mesh.rotation.y=.008*Math.sin(t*.7)+travel*.19;
    },
    dispose(){
      for(const {mesh} of models){
        mesh.geometry.dispose();mesh.material.map.dispose();mesh.material.dispose();
      }
    }
  };
}
