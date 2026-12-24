import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {near,pins,areas} from '../../os/city/grid.mjs';
import {action,activeSign,hasStamp,peer,validMeet,districtCard} from '../../os/city/meet-model.mjs';
import {stationPanel,route,stampFile} from '../../os/city/meet.mjs';

const now=1836000000000,after=n=>new Date(now+n).toISOString();
const turn=randomUUID(),one=randomUUID(),two=randomUUID();
const sign={turn,area:0,until:after(90000)};
const player={name:'木木',cell:pins[0].at,id:one};
const other={id:two,name:'小帆 <b>朋友</b>',cell:player.cell,meet:sign};
const d={me:one,players:[player,other],meet:{version:1,stamps:22},now:after(0),until:after(100000)};
const tweak=(x,y={})=>({...d,players:[player,{...other,...y,meet:{...sign,...x}}]});
assert(validMeet(d));
assert(validMeet(tweak({until:after(0)})));
assert(!action(tweak({until:after(0)}),now,'meet',turn));
const remote=tweak({area:2},{cell:pins[16].at});
assert.equal((stationPanel(remote,now,{action:'stations'}).body.html.match(/data-city="ride"/g)||[]).length,1);
assert.equal(near(other.cell).area,0);
for(const world of [d,tweak({until:after(1)}),{...d,meet:{...d.meet,readyAt:after(4000)}}])
  assert(validMeet(world));
for(const sign of [{turn:'id'},{area:1},{area:'0'},{area:null},{until:after(-1)},
  {until:'later'},{until:after(90009)},{area:-1}])
  assert(!validMeet(tweak(sign)),JSON.stringify(sign));
for(const meet of [null,{version:2,stamps:0},{version:1,stamps:'1'},{version:1,stamps:64},
  {...d.meet,readyAt:after(5000)},{...d.meet,readyAt:after(-1)},{...d.meet,readyAt:0}])
  assert(!validMeet({...d,meet}));
for(const bad of [{...d,players:[{...player,meet:sign},other]},tweak({},{cell:pins[1].at}),tweak({},{relay:{}}),
  {...d,harbor:{inside:true}},{...d,meet:undefined},{...d,until:after(100)}])
  assert(!validMeet(bad));
const old={...d,players:[player],meet:undefined};
assert(validMeet(old));
assert.equal(route(old,now),undefined);
assert.equal(action(old,now,'offer','0'),undefined);
assert.equal(peer(d,now,turn),other);
assert.equal(peer(d,now+90000,turn),undefined);
assert.equal(activeSign(other,now+90000),null);
assert.deepEqual(action(d,now,'meet',turn),{area:0,confirm:true,turn});
assert.deepEqual(action(d,now,'offer','0'),{area:0,confirm:true});
assert.deepEqual(action({...d,me:two},now,'withdraw',turn),{turn});
for(const [op,key] of [['meet',one],['withdraw',turn],['offer','1'],['offer',''],['offer','00']])
  assert.equal(action(d,now,op,key),undefined);
for(const world of [{...d,me:two},{...d,players:[{...player,cell:pins[8].at},other]},
  {...d,players:[{...player,cell:pins[2].at},other]},tweak({turn:randomUUID()})])
  assert.equal(action(world,now,'meet',turn),undefined);
const wait={...d,meet:{...d.meet,readyAt:after(3600)}};
assert(!action(wait,now,'offer','0'));
assert(action(wait,now+3600,'offer','0'));
assert(action(wait,now,'meet',turn));
assert.deepEqual([0,1,2,3,4,5].map(i=>hasStamp(d,i)),[false,true,true,false,true,false]);
const f={action:'check-sign',turn};
const panel=stationPanel(d,now,f);
assert(panel.body.html.includes('data-city="meet"'));
assert(panel.body.html.includes('&lt;b&gt;朋友&lt;/b&gt;'));
assert(!panel.body.html.includes(other.id));
assert(!stationPanel(d,now+90000,f).body.includes('data-city'));
assert(!stationPanel(tweak({turn:randomUUID()}),now,f).body.includes('data-city'));
assert(!route(d,now+90000));
const complete=stationPanel({...d,meet:{...d.meet,stamps:63}},now,{action:'stations'});
assert.match(complete.body.html,/6\/6/);
assert.equal((complete.body.html.match(/已集到/g)||[]).length,6);
assert(!complete.body.html.includes('data-city="ride"'));
assert.doesNotMatch(complete.body.html,/district-preview/);
assert.equal((stationPanel(d,now,{action:'stations'},true).body.html.match(/district-preview/g)||[]).length,3);
const preview={action:'district-preview',area:'2',mask:22};
const display=stationPanel(d,now,preview,true);
assert.match(display.body.html,/學園站/);
assert.match(display.body.html,/學院區/);
assert.doesNotMatch(display.body.html,/小帆|木木|[a-f0-9]{8}-/);
assert(!stationPanel(d,now,preview).actions);
assert(!stationPanel(d,now,{...preview,mask:23},true).actions);
for(const key of [2,null,'-1','22','0','1.0','2 ',['2'],'2\n'])assert.equal(districtCard(d,key,22),undefined);
assert.equal(districtCard(old,'2',22),undefined);
assert.equal(districtCard({...d,harbor:{inside:true}},'2',22),undefined);
for(let mask=0;mask<64;mask++){
  const m={...d,meet:{version:1,stamps:mask}};
  for(let i=0;i<6;i++){
    const key=String(i);
    assert.equal(districtCard(m,key,mask),mask&(1<<i)?areas[i].key:undefined);
    assert.equal(districtCard(m,key,mask^32),undefined);
  }
}
const doc=stampFile(4,one);
assert.equal(doc.kind,'text');
assert.equal(doc.id,one);
assert.match(doc.text,/學園站/);
assert.doesNotMatch(doc.text,/木木|小帆|中央站|[a-f0-9]{8}-/);
console.log('Station validation, old server, expiry, consent bound to one turn, personal stamps and safe rendering');
