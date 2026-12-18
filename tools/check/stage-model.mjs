// A small original articulated robot for local GLB/VRM contract and WebGL
// smoke tests. All geometry, material and rig data are generated in memory.
export function robot({external=false}={}) {
  const u32=n=>{const a=Buffer.alloc(4);a.writeUInt32LE(n);return a;};
  const vertices=new Float32Array([-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1,-1,-1,1,1,-1,1,1,1,1,-1,1,1]);
  const ix=new Uint8Array([0,2,1,0,3,2,1,2,6,6,5,1,0,4,7,0,7,3,3,7,6,3,6,2,4,5,6,4,6,7,0,1,4,1,5,4]);
  const buf=Buffer.concat([Buffer.from(vertices.buffer),Buffer.from(ix)]);
  const humanBones={},nodes=[];
  function limb(name,parent,translation,scale) {
    const node=nodes.length;
    nodes.push({name,translation,children:[node+1]},{name:name+'Panel',mesh:0,scale});
    humanBones[name]={node};
    if(parent)nodes[humanBones[parent].node].children.push(node);
  }
  limb('hips',null,[0,.84,0],[.17,.09,.08]);
  limb('spine','hips',[0,.21,0],[.16,.13,.11]);
  limb('chest','spine',[0,.21,0],[.19,.09,.11]);
  limb('neck','chest',[0,.14,0],[.06,.07,.05]);
  limb('head','neck',[0,.17,0],[.16,.12,.125]);
  for(const [side,k] of [['left',1],['right',-1]]){
    limb(side+'UpperArm','chest',[.22*k,0,0],[.1,.055,.055]);
    limb(side+'LowerArm',side+'UpperArm',[.22*k,0,0],[.11,.048,.05]);
    limb(side+'Hand',side+'LowerArm',[.19*k,0,0],[.06,.055,.06]);
    limb(side+'UpperLeg','hips',[.1*k,-.15,0],[.055,.17,.05]);
    limb(side+'LowerLeg',side+'UpperLeg',[0,-.34,0],[.06,.16,.06]);
    limb(side+'Foot',side+'LowerLeg',[0,-.24,.04],[.08,.055,.1]);
  }
  const doc={asset:{version:'2.0'},extensionsUsed:['VRMC_vrm'],extensions:{VRMC_vrm:{
    specVersion:'1.0',meta:{name:'Vega',version:'1',authors:['WARMTH test'],licenseUrl:'https://vrm.dev/licenses/1.0/'},
    humanoid:{humanBones}
  }},nodes,scene:0,scenes:[{nodes:[0]}],buffers:[{byteLength:buf.length}],
    materials:[{pbrMetallicRoughness:{baseColorFactor:[.43,.84,.73,1],metallicFactor:.25}}],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1,material:0}]}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:vertices.byteLength,target:34962},
      {buffer:0,byteOffset:vertices.byteLength,byteLength:ix.byteLength,target:34963}],
    accessors:[{bufferView:0,componentType:5126,count:8,type:'VEC3',min:[-1,-1,-1],max:[1,1,1]},
      {bufferView:1,componentType:5121,count:ix.length,type:'SCALAR'}]};
  if(external)doc.images=[{uri:'https://example.invalid/image.png'}];
  const text=Buffer.from(JSON.stringify(doc));
  const json=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
  const body=Buffer.concat([u32(json.length),Buffer.from('JSON'),json,u32(buf.length),Buffer.from('BIN\0'),buf]);
  return Buffer.concat([Buffer.from('glTF'),u32(2),u32(body.length+12),body]);
}

export async function portrait(page) {
  const data=await page.evaluate(()=>{
    const c=document.createElement('canvas'); c.width=72;c.height=96;
    const g=c.getContext('2d');
    g.fillStyle='#76a8dd';g.fillRect(4,11,64,52);g.fillRect(20,70,32,26);
    g.fillStyle='#f6ce85';g.fillRect(16,30,12,12);g.fillRect(44,30,12,12);
    return c.toDataURL('image/png').split(',')[1];
  });
  return {name:'pilot.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')};
}
