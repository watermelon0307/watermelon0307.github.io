import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pins,lots} from '../../os/city/grid.mjs';
import {blockParts} from '../../os/city/districts.mjs';
import {validGarden,validPlants,bed,preparePlant,planters} from '../../os/city/garden-model.mjs';
import {gardenPanel,myPlants,stationBed} from '../../os/city/garden.mjs';
import {projection,crew} from '../../os/city/relay.mjs';
import {initial} from '../../os/city/engine.mjs';

const id=randomUUID(),mark=randomUUID(),now=Date.now();
const d={me:id,players:[{id,name:'小野',face:initial().face,cell:pins[0].at}],done:0,
  start:new Date(now-1800).toISOString(),until:new Date(now+90000).toISOString()};
const world=(...beds)=>({...d,garden:{version:1,beds}});
assert(validGarden(d));
assert(validPlants(undefined));
assert(!crew(d,now).body.html.includes('data-city="garden"'));
assert.equal(stationBed(d,0),'');
assert(!preparePlant(d,0,0));
assert.equal(projection(d,now).coast.planters,undefined);
const fresh=world();
assert(validGarden(fresh));
assert(crew(fresh,now).body.html.includes('data-city="garden"'));
assert.equal(stationBed(fresh,1),'');
assert(stationBed(fresh,0).html.includes('data-city="garden"'));
for(const seed of [0,1,2]){
  assert.deepEqual(preparePlant(fresh,0,seed),{area:0,species:seed,confirm:true});
  assert.equal(preparePlant(fresh,1,seed),undefined);
  assert.equal(preparePlant({...fresh,me:randomUUID()},0,seed),undefined);
  assert.equal(preparePlant({...fresh,harbor:{inside:true}},0,seed),undefined);
}
for(const seed of [-1,3,'0',null,1.2])assert.equal(preparePlant(fresh,0,seed),undefined);
const mixed=world([0,5,2,1,1],[3,0,0,1,-1],[5,50,0,0,-1]);
assert(validGarden(mixed));
assert.equal(preparePlant(mixed,0,0),undefined);
assert.deepEqual(bed(mixed,1),[1,0,0,0,-1]);
assert.deepEqual(planters(mixed),[[3,2,1],null,null,[0,0,1],null,[3,0,0]]);
const a=projection(mixed,now).coast,b=projection(fresh,now,a).coast;
assert.notEqual(a.windowKey,b.windowKey);
assert.deepEqual(b.planters,Array(6).fill(null));
assert.equal(a.windowKey,projection(world([0,40,2,1,-1],[3,0,0,1,2],[5,6,0,0,0]),now).coast.windowKey);
// A fully populated room still draws at most nine blooms per station.
// At all six stations the planter stands on the ground clear of the door.
const stations=lots.filter(b=>b.pin?.kind===0);
assert.equal(stations.length,6);
const dense=projection(world(...stations.map(s=>[s.area,17,17,16,-1]).sort((a,b)=>a[0]-b[0])),now).coast;
for(const block of stations)for(const dark of [false,true])for(const detail of [false,true]){
  const empty=blockParts(block,b,dark,detail);
  const full=blockParts(block,dense,dark,detail);
  assert.equal(full.length-empty.length,40);
  const [foot]=full.filter(p=>p[1]==='#784e4a');
  const [rim]=full.filter(p=>p[1]==='#e6a47d');
  assert.equal(foot[3]-foot[6]/2,0);
  const house=block.buildings[0];
  assert(rim[2]-rim[5]/2>house.x-house.w*.19+.375);
  assert(rim[4]-rim[7]/2>house.z+house.d/2);
  assert(rim[4]+rim[7]/2<block.pin.z-1.2);
}
assert(validPlants([[0,2,mark],[2,1,randomUUID()]]));
for(const invalid of [null,[],{},[[0,2]],[[0,2,'a']],[[0,1,mark],[1,0,mark]],[[6,1,mark]],[[0,3,mark]],
  [[1,2,mark],[0,2,randomUUID()]],[[0,1,mark,'x']]])assert(!validPlants(invalid));
for(const invalid of [null,{},[],{version:1,beds:{},users:[id]},{version:2,beds:[]},
  {version:1,beds:[],owners:[]},{version:1,beds:Array(7).fill([0,1,0,0,0])}])
  assert(!validGarden({...d,garden:invalid}));
for(const row of [null,[],[0,0,0,0,-1],[0,1,0,0,2],[0,1,0,0,-2],[0,1,0,0,null],[0,1,0,0,0,id],
  [1,1,0.2,0,0],[6,1,0,0,0],[0,50,1,0,0],[1,-1,2,0,1],[0,1,0,0,'1']])assert(!validGarden(world(row)));
assert(!validGarden(world([1,0,1,0,1],[1,1,0,1,0])));
assert(!validGarden({...fresh,harbor:{inside:true}}));
const room='<img src=invalid>',form={action:'check-plant',seed:2,id:0};
const review=gardenPanel(fresh,form,room);
assert(review.actions.html.includes('data-city="plant"'));
assert(!review.body.html.includes('<img'));
assert.equal(gardenPanel(mixed,form,room).actions,undefined);
const listing=myPlants({mode:'my-plants',r:{name:room,myPlants:[[0,2,mark]]}});
for(const value of [mark,id,room])assert(!listing.body.html.includes(value));
assert(listing.body.html.includes('data-city="check-remove"'));
console.log('✓ Limited rendering, old-server compatibility, reviews, invalid snapshots and private withdrawal receipts');
