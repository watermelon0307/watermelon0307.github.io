import {cardMeshes,qualities} from './card-solid.mjs';
import {material} from './card-frame.mjs';

const align=n=>(n+3)&-4;
const header=(size,type)=>{
  const array=new Uint8Array(8),v=new DataView(array.buffer);
  v.setUint32(0,size,true);v.setUint32(4,type,true);return array;
};
function bounds(points){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<points.length;i++){
    const k=i%3;
    min[k]=Math.min(min[k],points[i]);max[k]=Math.max(max[k],points[i]);
  }
  return {min,max};
}

// 僅接受畫布重新輸出的可見區域，不寫入帳戶、卡片尾號、照片來源或原始附件。
export function packCard(frontPNG,reversePNG,finish){
  const {metalness,roughness,coat}=qualities[material(finish)];
  const bufferViews=[],accessors=[],payload=[];
  let size=0;
  function put(data,target){
    const n=data.byteLength;
    bufferViews.push({buffer:0,byteOffset:size,byteLength:n,...(target&&{target})});
    payload.push(data);
    if(n%4)payload.push(new Uint8Array(align(n)-n));
    size+=align(n);
    return bufferViews.length-1;
  }
  function attribute(data,type,extent){
    const indices=type==='SCALAR',arity=indices?1:type==='VEC3'?3:2;
    const bufferView=put(data,indices?34963:34962);
    accessors.push({bufferView,componentType:indices?5123:5126,type,count:data.length/arity,...extent});
    return accessors.length-1;
  }
  const primitives=cardMeshes().map((m,i)=>({
    attributes:{
      POSITION:attribute(m.position,'VEC3',bounds(m.position)),
      NORMAL:attribute(m.normal,'VEC3'),
      ...(m.uv&&{TEXCOORD_0:attribute(m.uv,'VEC2')})
    },
    indices:attribute(m.index,'SCALAR'),material:Math.min(2,i)
  }));
  const images=[frontPNG,reversePNG].map(blob=>({bufferView:put(blob),mimeType:'image/png'}));
  const materials=[0,1].map(index=>({
    pbrMetallicRoughness:{baseColorTexture:{index},metallicFactor:metalness,roughnessFactor:roughness},
    ...(coat&&{extensions:{KHR_materials_clearcoat:{clearcoatFactor:coat,clearcoatRoughnessFactor:.2}}})
  }));
  materials.push({pbrMetallicRoughness:{baseColorFactor:[.92,.56,.17,1],metallicFactor:.78,roughnessFactor:.28}});
  const scene={
    asset:{version:'2.0',generator:'CHEESE MONEY'},...(coat&&{extensionsUsed:['KHR_materials_clearcoat']}),
    scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,scale:[.001,.001,.001]}],
    meshes:[{primitives}],buffers:[{byteLength:size}],accessors,bufferViews,
    materials,images,samplers:[{wrapS:33071,wrapT:33071}],textures:[0,1].map(source=>({sampler:0,source}))
  };
  const json=new TextEncoder().encode(JSON.stringify(scene));
  const bytes=align(json.length),file=new Uint8Array(12),v=new DataView(file.buffer);
  v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,28+bytes+size,true);
  return new Blob([file,header(bytes,0x4e4f534a),json,new Uint8Array(bytes-json.byteLength).fill(32),
    header(size,0x004e4942),...payload],{type:'model/gltf-binary'});
}
