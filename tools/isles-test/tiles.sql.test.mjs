import test from 'node:test';
import assert from 'node:assert/strict';
import {tile,lamp,positions,districts,landing} from '../../os/isles/atlas.mjs';
import {island} from './db.mjs';
test('PostgreSQL and both display modes agree for all 3969 coordinates. The walkable region is connected',()=>island(async({query})=>{
  const result=await query(`select x,z,warmth_isles_private.tile(x,z) as tile,
    warmth_isles_private.lamp(x,z) as lamp from generate_series(-31,31) x
      cross join generate_series(-31,31) z`);
  assert.equal(result.length,3969);
  const walk=result.filter(p=>p.tile>=0);
  assert(walk.length>1000);
  for(const p of result){
    assert.equal(tile(p.x,p.z),p.tile,p.x+','+p.z);
    assert.equal(lamp(p.x,p.z),p.lamp,p.x+','+p.z);
  }
  const key=(x,z)=>x+','+z;
  const seen=new Set([key(0,4)]),q=[[0,4]];
  while(q.length){
    const [x,z]=q.shift();
    for(const [u,v] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
      if(tile(u,v)<0||seen.has(key(u,v)))continue;
      q.push([u,v]);
      seen.add(key(u,v));
    }
  }
  assert.equal(walk.length,seen.size);
  for (const {x,z} of positions)assert(!seen.has(key(x,z)));
  for(const i of districts.keys()){
    const p=landing(i);
    assert(seen.has(key(p.x,p.z)));
    assert.equal(lamp(p.x,p.z),i);
  }
  console.log(result.length,walk.length,seen.size);
}));
