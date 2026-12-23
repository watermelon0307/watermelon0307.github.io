import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import '../../yw-widgets.js';
import {boardDirectory,compareBoards,propose} from '../../yw-cloud-boards.mjs';
const core=globalThis.YWDeskWidgets;
const setting='core.widgets.v1';
const owner='home';
const card=(kind,size='m')=>({kind,size});
const board=(id,items,revision=1)=>({id,revision,items});
const doc=(...boards)=>({version:1,boards});
const here=board('d1',[card('clock'),card('month'),card('stage')]);
const cloud=board('d1',[card('month'),card('clock','l'),card('files'),card('agenda')]);
const second=board('d2',[card('tasks')],12);
const expected=board('d1',[card('month'),card('clock','l'),card('files'),card('stage')],2);
const choices={clock:'saved',files:'saved',agenda:'draft',order:'saved'};
const selection={desk:'d1',choices};
const codes=code=>e=>e.code===code;
function rig(t){
  const remote=new DatabaseSync(':memory:');
  t.after(()=>remote.close());
  remote.exec('CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
  const put=x=>remote.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(setting,typeof x==='string'?x:JSON.stringify(x));
  const source={all:q=>remote.prepare(q).all()};
  put(doc(cloud,second));
  const state={data:structuredClone(doc(here,second)),writes:0,alerts:0,logged:true,
    ctx:{owner,active:'d1',desks:[{id:'d1',name:'讀書'},{id:'d2',name:'靈感'}]}};
  const host={core,owner,
    db:{
      getSetting(k){assert.equal(k,setting);return structuredClone(state.data);},
      setSetting(k,data){assert.equal(k,setting);state.writes++;state.data=data;},
      all(){throw Error('no other documents');}
    },desks:()=>structuredClone(state.ctx),current:()=>state.logged,changed:()=>state.alerts++};
  const plan=(ids=['d1','d2'])=>compareBoards(host,source,ids);
  return {state,plan,put,remote};
}
test('scope uses only this profile’s desk IDs, never deleted or unrelated layouts',t=>{
  const conf=desks=>JSON.stringify({v:1,active:'d1',desks:desks.map(id=>({id,name:'remote name'}))});
  const k='warmth.vdesk.v1.'+owner;
  assert.deepEqual(boardDirectory({[k+'-other']:conf(['d1','d3'])},owner),['d1','d2']);
  assert.deepEqual(boardDirectory({[k]:conf(['d1','d4'])},owner),['d1','d4']);
  for(const bad of ['?',null,'[]','{}',conf(['d1']),conf(['d1','d1']),conf(['d2','d4']),conf(['d1','../d3'])]){
    assert.throws(()=>boardDirectory({[k]:bad},owner));
  }
  const {state,plan,put}=rig(t);
  assert.deepEqual(plan(['d1','d4']).entries.map(e=>e.name),['讀書']);
  put(doc(board('old',[])));
  assert.equal(plan().entries.length,0);
  put(doc());
  assert.equal(plan().entries.length,0);
  state.ctx.owner='other';
  assert.throws(()=>plan(),codes('SAVE_STALE'));
  assert.equal(state.writes,0);
});
test('an explicit combination uses the original snapshots, preserving local-only cards, permissions and other desks',t=>{
  const {state,plan}=rig(t);
  const p=plan();
  assert(p.current());
  assert.deepEqual(p.entries[0],{id:'d1',name:'讀書',active:true,here,cloud});
  p.entries[0].cloud.items[0].size='s';
  p.entries[0].here.items.length=0;
  assert.deepEqual(p.apply(selection),{name:'讀書',items:expected.items,revision:2});
  assert.deepEqual(state.data,doc(second,expected));
  assert.equal(state.writes,1);assert.equal(state.alerts,1);
  assert(!p.current());
  assert.throws(()=>p.apply(selection),codes('SAVE_STALE'));
  assert.equal(state.writes,1);
});
test('all changes are opt-in, unchanged, unknown, partial or arbitrary choices never write',t=>{
  const {state,plan}=rig(t);
  const p=plan();
  for(const invalid of [null,{}, {desk:'d4',choices},{desk:'d2',choices:{}},{...selection,grant:true},
    ...[{},null,[],{...choices,files:''},{...choices,keyboard:'saved'},{...choices,order:'keep'},
      {clock:'saved',agenda:'draft',files:'saved'},{order:'saved'},Object.create(choices),
      {clock:'draft',files:'draft',agenda:'draft',order:'draft'}].map(c=>({desk:'d1',choices:c}))]){
    assert.throws(()=>p.apply(invalid),codes('SAVE_STALE'));
  }
  assert(p.current());assert.equal(state.writes,0);
  p.release();
  assert(!p.current());assert.throws(()=>p.apply(selection),codes('SAVE_STALE'));
});
test('account, desk, label, revision and layout are pinned through apply even after a same-number restore',t=>{
  for(const change of [
    s=>s.logged=false,s=>s.ctx.owner='other',s=>s.ctx.active='d2',s=>s.ctx.desks.reverse(),
    s=>s.ctx.desks.pop(),s=>s.ctx.desks[0].name='new',s=>s.data.boards[0].revision++,
    s=>s.data.boards[0].items.reverse(),s=>s.data.boards[0].items[0].size='l',s=>s.data.boards[1].items=[]
  ]){
    const {state,plan}=rig(t);
    const p=plan();change(state);
    assert(!p.current());assert.throws(()=>p.apply(selection),codes('SAVE_STALE'));
    assert.equal(state.writes,0);
  }
});
test('invalid and newer board metadata is not treated as an empty layout',t=>{
  const {plan,state,put,remote}=rig(t);
  for(const bad of ['','{',null,doc(cloud,cloud),doc({...cloud,revision:0}),doc({...cloud,grants:{files:true}}),
    doc(board('d1',[card('clock'),card('clock')])),doc(board('d2',[card('other')])),
    doc(board('d1',[{...card('month'),text:'no'}])),JSON.stringify(doc())+' '.repeat(66000)]){
    put(bad??'null');assert.throws(()=>plan());
  }
  put({version:2,boards:[]});assert.throws(()=>plan(),codes('SAVE_OLD'));
  remote.exec('DELETE FROM settings');
  assert.deepEqual(plan().entries,[]);
  assert.equal(state.writes,0);
});
test('all pairs of short layouts always preserve every local-only card, use selected sizes and never duplicate',()=>{
  function lists(input){
    return [[],...input.flatMap(k=>lists(input.filter(x=>x!==k)).map(xs=>[k,...xs]))];
  }
  const rows=lists(['clock','tasks','agenda','files']);
  assert.equal(rows.length,65);
  for(const left of rows)for(const right of rows){
    const entry={here:board('d1',left.map(x=>card(x))),cloud:board('d1',right.map(x=>card(x,'l')))};
    for(const side of ['draft','saved']){
      const picks=Object.fromEntries(right.map(k=>[k,side]));
      const first=propose(core,entry,picks);
      if(first.order)picks.order=side;
      const p=propose(core,entry,picks);
      assert(p.items);
      if(side==='draft')assert.deepEqual(p.items,entry.here.items);
      assert.equal(p.ready,JSON.stringify(p.items)!==JSON.stringify(entry.here.items));
      assert.equal(p.items.length,new Set(side==='draft'?left:[...left,...right]).size);
      for(const k of left)assert(p.items.some(x=>x.kind===k));
      if(side==='saved')assert.deepEqual(p.items.filter(x=>right.includes(x.kind)),entry.cloud.items);
    }
  }
});
