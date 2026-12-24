// Geometry is shared across the miniature, the traveler, the rail car and
// all visibility windows. One instanced draw per material and silhouette.
const pi=Math.PI;
export function parts(){
  const list=[];
  function place(shape,color,x,y,z,w,h,d,ry=0,rz=0,rx=0,lit=false){
    list.push([shape+(lit?':lit':''),color,x,y,z,w,h,d,ry,rz,rx]);
  }
  return {
    list,
    box:(...a)=>place('box',...a),
    glow:(c,x,y,z,w,h,d,ry=0,rz=0,rx=0)=>place('box',c,x,y,z,w,h,d,ry,rz,rx,true),
    drum:(c,x,y,z,r,h,d=r,lit=false)=>place('drum',c,x,y,z,r,h,d,0,0,0,lit),
    sphere:(c,x,y,z,r,h=r,d=r,lit=false)=>place('sphere',c,x,y,z,r,h,d,0,0,0,lit),
    bud:(c,x,y,z,r,h=r,d=r)=>place('bud',c,x,y,z,r,h,d),
    cap:(c,x,y,z,r,h,d=r,rot=pi/4)=>place('cap',c,x,y,z,r,h,d,rot),
    hoop:(c,x,y,z,r,h=r,rx=0,lit=false)=>place('hoop',c,x,y,z,r,h,Math.min(r,h),0,0,rx,lit),
    cone:(c,x,y,z,r,h,d=r)=>place('cone',c,x,y,z,r,h,d),
    place
  };
}
export function library(T){
  const geometry={
    box:new T.BoxGeometry(1,1,1),
    drum:new T.CylinderGeometry(1,1,1,10,1),
    sphere:new T.SphereGeometry(1,10,8),
    bud:new T.IcosahedronGeometry(1,0),
    cap:new T.ConeGeometry(1,1,4),
    cone:new T.ConeGeometry(1,1,10),
    hoop:new T.TorusGeometry(1,.042,5,22)
  };
  // Reveal the traveler's immediate surroundings when a tall building is
  // between the camera and the sidewalk. No second depth pass or readback.
  const cut={value:new T.Vector3(0,0,-9999)};
  function mask(shader){
    shader.uniforms.walker=cut;
    shader.vertexShader='varying vec3 localView;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nlocalView=mvPosition.xyz;');
    shader.fragmentShader='varying vec3 localView;\nuniform vec3 walker;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n'+
      'vec3 r=localView-walker; float dist=length(r.xy*vec2(1.0,r.y>0.?1.59:1.08));\n'+
      'if(r.z>0.53&&dist<2.3&&dot(r.yz,vec2(-0.659,0.752))>-0.2&&dot(r.yz,vec2(0.752,0.659))>-0.88){float dith=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.06711,0.00584))));\n'+
      'if(dist<1.72+0.58*dith)discard;}');
  }
  const materials={
    base:new T.MeshLambertMaterial({flatShading:true}),
    lit:new T.MeshBasicMaterial(),
    figure:new T.MeshLambertMaterial({flatShading:true,fog:false,emissive:'#211c26'}),
    accent:new T.MeshBasicMaterial({fog:false})
  };
  materials.base.onBeforeCompile=mask;
  materials.lit.onBeforeCompile=mask;
  const transform=new T.Object3D(),paint=new T.Color(),holders=new Set();
  function layer(parent,figure=false){
    const group=new T.Group(),buffers=new Map();
    parent.add(group);
    holders.add(buffers);
    function put(blocks){
      const pieces=new Map();
      for(const block of blocks)for(const row of block){
        if(!pieces.has(row[0]))pieces.set(row[0],[]);
        pieces.get(row[0]).push(row);
      }
      for(const [key,inst] of buffers)if(!pieces.has(key))inst.count=0;
      for(const [key,items] of pieces){
        const [model,lit]=key.split(':');
        let inst=buffers.get(key);
        if(!inst||items.length>inst.instanceMatrix.count){
          if(inst){group.remove(inst);inst.dispose();}
          inst=new T.InstancedMesh(geometry[model],materials[figure?(lit?'accent':'figure'):(lit?'lit':'base')],
            Math.max(8,Math.ceil(items.length*1.24)));
          inst.frustumCulled=false;
          buffers.set(key,inst);group.add(inst);
        }
        inst.count=items.length;
        for(let i=0;i<items.length;i++){
          const [,c,x,y,z,w,h,d,ry,rz,rx]=items[i];
          transform.position.set(x,y,z);transform.scale.set(w,h,d);
          transform.rotation.set(rx,ry,rz,'YXZ');
          transform.updateMatrix();
          inst.setMatrixAt(i,transform.matrix);
          inst.setColorAt(i,paint.set(c));
        }
        inst.instanceColor.needsUpdate=true;
        inst.instanceMatrix.needsUpdate=true;
      }
    }
    // One block per visitor in neutral, local coordinates. Keep put's
    // existing draw batches and map each instance back to its block.
    function turnable(blocks){
      put(blocks);
      const byShape=new Map();
      for(const [key,mesh] of buffers)if(mesh.count){
        byShape.set(key,{mesh,base:mesh.instanceMatrix.array.slice(0,16*mesh.count),
          slots:new Uint16Array(mesh.count),next:0});
      }
      for(let slot=0;slot<blocks.length;slot++)for(const row of blocks[slot]){
        const batch=byShape.get(row[0]);
        batch.slots[batch.next++]=slot;
      }
      const batches=[...byShape.values()];
      return (positions,angle)=>{
        // Apply yaw to the saved pose, never to the last frame. Left
        // multiplying by Y rotation preserves the YXZ limb tilts, scale
        // and height. Only the final column needs world translation.
        const c=Math.cos(angle),s=Math.sin(angle);
        for(let k=0;k<batches.length;k++){
          const {mesh,base,slots}=batches[k],out=mesh.instanceMatrix.array;
          for(let i=0,j=0;i<slots.length;i++,j+=16){
            for(let col=j;col<j+12;col+=4){
              out[col]=base[col]*c+base[col+2]*s;
              out[col+2]=base[col+2]*c-base[col]*s;
            }
            const pos=positions[slots[i]];
            out[j+12]=pos.x+base[j+12]*c+base[j+14]*s;
            out[j+14]=pos.z-base[j+12]*s+base[j+14]*c;
          }
          mesh.instanceMatrix.needsUpdate=true;
        }
      };
    }
    function clear(){
      for(const mesh of buffers.values()){group.remove(mesh);mesh.dispose();}
      buffers.clear();
    }
    return {group,put,turnable,clear};
  }
  function dispose(){
    for(const map of holders)for(const value of map.values())value.dispose();
    for(const item of Object.values(geometry))item.dispose();
    for(const item of Object.values(materials))item.dispose();
    holders.clear();
  }
  return {layer,cut,dispose};
}
