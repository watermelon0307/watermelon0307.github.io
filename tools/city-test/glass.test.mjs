import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GlassDesk} from '../../os/city/glass.mjs';
import {clues,reason,proposal,pixels,doneRows,empty,wallValid,galleryValid} from '../../os/city/glass-grid.mjs';

const train=[14,31,21,31,10];
const view=(first=[-1,-1,-1,-1,-1])=>({room:'room',me:'me',host:true,active:true,created:true,name:'<b>hi</b>',
  day:1,now:'2000-01-01T16:00:00Z',until:'2000-01-02T16:00:00Z',permit:'1'.repeat(64),cursor:'a'.repeat(64),
  revision:2,archive:[],panels:Array.from({length:7},(_,i)=>({clues:clues(train),rows:i===0?first:[-1,-1,-1,-1,-1]}))});
test('public hints resolve all reference tiles, never offer an incomplete row',()=>{
  const grid=clues(train),start=empty();
  const r=reason(grid,start);assert.deepEqual(r.values,pixels(train));assert.deepEqual(start,empty());
  for(let k=0;k<25;k++){
    const step=reason(grid,start).steps[0];
    assert.equal(start[step.at],-1);
    assert.equal(step.v,pixels(train)[step.at]);
    start[step.at]=step.v;
    const rows=proposal(start,view().panels[0].rows);
    assert(rows.every((q,i)=>q===-1||q===train[i]));
  }
  assert.equal(doneRows(proposal(start,[14,-1,-1,-1,-1])),4);
  for(let n=0;n<25;n++){
    const attempt=empty();attempt[n]=1-start[n];
    assert.notEqual(reason(grid,attempt).error,-1);
  }
});
test('server snapshot validation and private info boundaries',()=>{
  const v=view();
  assert(wallValid(v,v.room,v.me));
  const unchanged={...v,same:true,panels:null};
  assert(wallValid(unchanged,v.room,v.me,v));
  for(const bad of [{day:4},{revision:1},{panels:null},{me:'other'},{permit:[]},{active:false},{archive:[{day:1,rows:train}]},
    {cursor:''},{until:undefined},{same:true,permit:'2'.repeat(64)},{panels:[...v.panels.slice(1),{rows:train,clues:[]}]},
    {panels:[...v.panels.slice(1),{rows:[31,31,31,31,31],clues:clues(train)}]}]){
    assert(!wallValid({...v,...bad},v.room,v.me,v));
  }
  assert(galleryValid({day:1,6:train}));
  assert(!galleryValid({day:1,6:train,member:'id'}));
  assert(!galleryValid({day:1,6:[-2,31,21,31,10]}));
  assert(!new GlassDesk(v).render().body.html.includes('<b>hi</b>'));
});
test('another participant can finish an adjacent row without discarding this draft',()=>{
  const g=new GlassDesk(view()),press=op=>g.command('gw-'+op);
  g.command('gw-pick','0');
  for(const i of [5,6,7,8,9,10])g.command('gw-cell',String(i));
  assert(g.dirty());
  press('review');assert.equal(g.mode,'review');
  const proposal=press('commit').submit[2];assert.deepEqual(proposal.rows,[-1,31,-1,-1,-1]);
  assert(g.receive(view([14,-1,-1,-1,-1]),false));assert.equal(g.mode,'edit');
  assert(!press('commit').submit);
  assert.equal(g.values[10],1);
  press('undo');assert.equal(g.values[10],-1);
  assert.deepEqual(g.values.slice(0,5),pixels([14]));
  press('review');assert.deepEqual(press('commit').submit[2],proposal);
  g.receive(view([14,31,-1,-1,-1]),true);
  assert(!g.dirty());
  g.command('gw-cell','5');assert.equal(g.values[5],1);
  g.command('gw-cell','18');press('back');assert.equal(g.mode,'discard');
  press('back');assert.equal(g.mode,'edit');press('back');press('discard');assert.equal(g.mode,'home');
});
