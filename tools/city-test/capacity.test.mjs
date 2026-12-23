// Admission depends on the reviewed room. Unsolicited state may not
// silently increase the number of members to whom a person is visible.
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {initial} from '../../os/city/engine.mjs';
import {pins,point} from '../../os/city/grid.mjs';
import {cityPlan} from '../../os/city/plan.mjs';
import {Outing} from '../../os/city/outing.mjs';
import {crew,projection} from '../../os/city/relay.mjs';

const stamp=Date.now(),time=ms=>new Date(stamp+ms).toISOString();
const id=uuid(),me=uuid(),room=uuid(),cell=pins[0].at;
const seat={id,generation:1};
const line=(n,at=cell)=>({id:n===0?me:uuid(),name:'同行 '+n,host:n===0,cell:at,face:initial().face});
const list=n=>Array.from({length:n},(_,i)=>line(i));
const world=n=>({id,generation:1,me,now:time(0),lease:time(39990),start:time(-3000),
  until:time(3000000),seq:0,nonce:null,plan:cityPlan,cursor:'e'.repeat(64),players:list(n),done:0});
const view=new Outing({session:()=>({id:me})},()=>true,()=>{});
view.me=me;
const read=(n,patch={})=>view.accept({...world(n),...patch},performance.now());
const bad=fn=>assert.throws(fn,{code:'BAD_VIEW'});
try{
  for(const limit of [undefined,8,16]){
    const n=limit??8;
    view.seat={...seat,capacity:limit};
    view.data=null;
    read(n);
    assert.equal(view.data.capacity,n);
    const saved=view.data;
    bad(()=>read(n+1));
    bad(()=>read(1,{capacity:n===8?16:8}));
    bad(()=>read(1,{capacity:32,same:true}));
    bad(()=>read(2,{players:[line(0),line(0)]}));
    assert.equal(view.data,saved);
    read(1,{same:true});
    assert.equal(view.data.capacity,n);
    assert.equal(view.data.players.length,n);
    assert.equal((crew(view.data,stamp).body.html.match(/data-portrait=/g)||[]).length,n);
  }
  for(const capacity of [0,12,32,'16',null,false]){
    view.seat={...seat,capacity};
    bad(()=>read(1));
  }
  const testRoom={room,host:true,name:'小隊',outing:{id,until:time(30000),generation:1,
    asName:'旅人',inside:false,badge:'0'.repeat(64)}};
  const lobby=async(maxCapacity,capacity)=>{
    const signal={...testRoom,outing:{...testRoom.outing,capacity}};
    view.rpc=async method=>{
      assert.equal(method,'list');
      return {me,now:time(0),plan:cityPlan,rooms:[signal],maxCapacity};
    };
    await view.readRooms();
  };
  await lobby();
  assert.equal(view.maxCapacity,8);
  for(const [max,n] of [[8,16],[undefined,16],[16,17],[32,8],[16,'16'],[null,8],[16,null]]){
    await assert.rejects(lobby(max,n),{code:'BAD_VIEW'});
    assert.equal(view.maxCapacity,8);
  }
  await lobby(16,16);
  assert.equal(view.maxCapacity,16);
  await lobby();
  assert.equal(view.maxCapacity,8);
  console.log('✓ Legacy and large rosters, stale capabilities and unchanged-state acknowledgements');
}finally{clearTimeout(view.expire);}

// Uniformly separate travellers on one platform in both projection
// modes while retaining exact integer server cells for all actions.
for(let n=2;n<=16;n++){
  for(const same of [true,false]){
    const data=world(n);
    if(!same)data.players[0].cell=pins[8].at;
    const source=structuredClone(data);
    const group=projection(data,stamp).coast.peers;
    assert.equal(group.length,n-1);
    const at=point(cell);
    for(const [i,p] of group.entries()){
      assert(Math.hypot(at.x-p.x,at.z-p.z)<=2.04);
      for(const other of group.slice(i+1))assert(Math.hypot(p.x-other.x,p.z-other.z)>.82);
    }
    assert.deepEqual(data,source);
  }
}
console.log('✓ Two through sixteen players, local and remote groups, no movement of server cells');
