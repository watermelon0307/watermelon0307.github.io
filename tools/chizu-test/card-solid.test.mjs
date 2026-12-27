import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cardMeshes,width,height,thickness,bevel} from '../../chizu/modules/ledger/card-solid.mjs';
import {packCard} from '../../chizu/modules/ledger/card-glb.mjs';
import {readMesh} from '../../chizu/editor/mesh.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' ≠ '+b);
const vec=(m,i)=>Array.from(m.slice(3*i,3*i+3));
const sub=(a,b)=>a.map((v,k)=>v-b[k]);

test('立體卡面和浮雕的法線、厚度、曲面與三角形繞序',()=>{
  const meshes=cardMeshes();
  for(const [i,m] of meshes.entries()){
    const n=m.position.length;
    assert.equal(n,m.normal.length);
    assert.equal(m.index.length%3,0);
    assert.ok(m.position.every(Number.isFinite));
    for(let j=0;j<n/3;j++){
      const [x,y,z]=vec(m.position,j);
      assert.ok(Math.abs(x)<=width/2+1e-5&&Math.abs(y)<=height/2+1e-5);
      if(i===3)assert.ok(z<=-thickness/2+1e-5);
      else assert.ok(Math.abs(z)<=thickness/2+1e-5);
      close(Math.hypot(...vec(m.normal,j)),1);
    }
    for(let j=0;j<m.index.length;j+=3){
      const [a,b,c]=m.index.slice(j,j+3);
      const p=vec(m.position,a);
      const [x,y,z]=sub(vec(m.position,b),p),[u,v,w]=sub(vec(m.position,c),p);
      const cross=[y*w-z*v,z*u-x*w,x*v-y*u];
      for(const k of [a,b,c]){
        const dot=vec(m.normal,k).reduce((s,v,i)=>s+v*cross[i],0);
        assert.ok(dot>0,'面 '+i+'，三角形 '+j/3+' 頂點 '+k+'：'+dot);
      }
    }
  }
});

test('雙面印刷方向正確，裝飾以外的每個邊都有兩面相接',()=>{
  const shell=cardMeshes().slice(0,3),edges=new Map();
  for(const [i,m] of shell.entries()){
    const key=k=>vec(m.position,k).map(x=>Math.round(1e5*x)).join(',');
    for(let j=0;j<m.index.length;j++){
      const a=key(m.index[j]),b=key(m.index[j%3===2?j-2:j+1]);
      const edge=[a,b].sort().join('|');
      const count=edges.get(edge)||[];
      edges.set(edge,[...count,a<b?1:-1]);
    }
    if(i===2)continue;
    const side=i===0?1:-1;
    for(let j=0;j<m.uv.length/2;j++){
      const [x,y,z]=vec(m.position,j);
      close(z,side*thickness/2);
      close(m.uv[j*2],.5+side*x/(width-2*bevel));
      close(m.uv[j*2+1],.5-y/(height-2*bevel));
    }
  }
  for(const count of edges.values())assert.deepEqual(count.sort(),[-1,1]);
});

test('GLB 內嵌兩張印刷面、金屬邊與塗層。無外部來源，可直接讀回模型',async()=>{
  const front=new Uint8Array([1,2,3]),back=new Uint8Array([4,5,6,7,8,9]);
  for(const finish of ['matte','gloss','foil']){
    const glb=packCard(front,back,finish);
    assert.equal(glb.type,'model/gltf-binary');
    const bytes=await glb.arrayBuffer(),view=new DataView(bytes),u=n=>view.getUint32(n,true);
    assert.equal(u(0),0x46546c67);assert.equal(u(4),2);assert.equal(u(8),bytes.byteLength);
    assert.equal(u(16),0x4e4f534a);
    const json=new TextDecoder().decode(new Uint8Array(bytes,20,u(12))),s=JSON.parse(json);
    assert.doesNotMatch(json,/"(uri|extras)"\s*:/);
    const offset=28+u(12);
    assert.equal(u(offset-4),0x004e4942);assert.equal(u(offset-8),s.buffers[0].byteLength);
    assert.equal(offset+s.buffers[0].byteLength,bytes.byteLength);
    for(const item of s.bufferViews)assert.equal(item.byteOffset%4,0);
    assert.equal(s.images.length,2);
    for(const [i,image] of s.images.entries()){
      const item=s.bufferViews[image.bufferView];
      assert.deepEqual(new Uint8Array(bytes,offset+item.byteOffset,item.byteLength),i===0?front:back);
    }
    assert.equal(!!s.materials[0].extensions?.KHR_materials_clearcoat,finish!=='matte');
    const model=readMesh(bytes,'卡片.glb');
    assert.equal(model.count,cardMeshes().reduce((sum,m)=>sum+m.index.length,0));
    close(model.max[0]-model.min[0],width*.001);
  }
});
