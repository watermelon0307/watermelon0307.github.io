import test from 'node:test';
import assert from 'node:assert/strict';
import {ChartDraft,editorBody,preview} from '../../os/table/atlas-editor.mjs';
import {routes,distance,neighbors,point,site,near,weight,frozen} from '../../os/table/atlas.mjs';
import {promptFor} from '../../os/table/performer.mjs';

const GM={game:'test',host:true,phase:'active',rev:3,cards:[{seat:1,x:0,y:0,name:'player'}]};
const director=()=>({game:'test',rev:3,scene:'constructor',charts:{},story:{
  truth:'PRIVATE_TRUTH',npcs:[{id:'a',name:'absent'},{id:'b',name:'<i>NPC</i>'},{id:'c',name:'far'}],
  scenes:[{id:'constructor',name:'<b>shore</b>',npcs:['c','b'],gm:'PRIVATE_NOTES',
    spots:[{label:'sign',at:[1000,600]},{label:'cave',text:'PRIVATE_RESULT'}]}]
}});
const draw=()=>{
  const editor=new ChartDraft(director());
  editor.select(0);
  return editor;
};
test('map preview only retains placement labels and shows the actual automatic reveals',()=>{
  const e=draw();
  assert.equal(e.dirty,false);
  assert.equal(e.scene.chart,null);
  assert.deepEqual(e.scene.actors,['<i>NPC</i>','far']);
  assert.doesNotMatch(JSON.stringify(e),/PRIVATE|absent/);
  assert.equal(e.payload(GM),null);
  e.step('mapCover','',GM);
  e.brush='a0';e.paint(0);
  e.brush='a1';e.paint(95);
  e.brush='r';e.paint(1);
  assert.ok(e.dirty);
  assert.equal(e.payload(GM),null);
  assert.equal(e.chart.seen,'0'.repeat(96));
  const v=e.review(GM);
  assert.deepEqual([...v.seen].flatMap((bit,i)=>bit==='1'?[i]:[]),[0,1,12]);
  assert.deepEqual(v.actors.map(a=>a.visible),[true,false]);
  assert.deepEqual(v.spots.map(a=>a.visible),[false,true]);
  e.step('mapReview','',GM);
  const html=editorBody(e,GM).html;
  assert.doesNotMatch(html,/PRIVATE|far|sign|<b>shore|<i>NPC|mapCell/);
  assert.match(html,/&lt;i&gt;NPC/);
  assert.match(html,/cave/);
  assert.equal(e.payload({...GM,host:false}),null);
  assert.equal(e.payload({...GM,game:'other'}),null);
  assert.equal(e.payload({...GM,rev:4}),null);
  assert.equal(e.payload({...GM,phase:'finished'}),null);
  assert.deepEqual(e.payload(GM),{scene:'constructor',confirm:true,tiles:'pr'+'p'.repeat(94),seen:'0'.repeat(96),actors:[0,95],spots:[95,-1]});
  e.update({...director(),rev:4});
  assert.equal(e.pane,'draw');
  assert.equal(e.payload({...GM,rev:4}),null);
  assert.equal(e.chart.tiles[1],'r');
  const charts={constructor:{...e.chart,seen:'1'.repeat(96)}};
  e.update({...director(),rev:5,charts});
  assert.equal(e.conflict,true);
  assert.equal(e.payload({...GM,rev:5}),null);
  assert.doesNotMatch(editorBody(e,GM).html,/mapApply/);
});
test('editor bounds, undo, explicit discard, reset, and no invalid brush placement',()=>{
  const e=draw();
  for(const key of ['','a9','s-1','<','t','NaN','0p']){e.brush=key;e.paint(1);}
  e.brush='r';
  for(const i of [-2,-1,'1',NaN,96])e.paint(i);
  assert.equal(e.dirty,false);
  e.brush='a0';e.paint(3);
  e.brush='a1';e.paint(3);
  assert.ok(e.review(GM).reason);
  e.step('mapRemove','',GM);
  assert.ok(!e.review(GM).reason);
  e.brush='w';e.paint(3);
  assert.ok(e.review(GM).reason);
  e.step('mapReview','',GM);assert.equal(e.pane,'draw');
  e.step('mapUndo','',GM);
  assert.ok(!e.review(GM).reason);
  e.step('mapUndo','',GM);e.step('mapRedo','',GM);
  e.paint(0);assert.ok(e.review(GM).reason);
  assert.equal(e.redo.length,0);
  assert.equal(e.leave(),false);assert.equal(e.pane,'discard');
  e.step('mapCancel','',GM);
  assert.equal(e.pane,'draw');
  for(let i=0;i<96;i++)e.paint(i);
  assert.equal(e.undo.length,60);
  assert.ok(e.review(GM).reason);
  const saved=new ChartDraft({...director(),charts:{constructor:draw().chart}});
  saved.select(0);saved.step('mapReset','',GM);
  assert.deepEqual(saved.payload(GM),{scene:'constructor',confirm:true,reset:true});
});
test('movement costs, no row wraps or diagonal moves and deterministic nearest free entry',()=>{
  assert.deepEqual(neighbors(11),[23,10]);
  assert.deepEqual(neighbors(12),[0,13,24]);
  const [a,b]=[{x:0,y:0,seat:1},{x:1,y:0,seat:2}];
  const party=[b,a],scene=draw().scene;
  const ground='ppbppp'+'p'.repeat(90);
  const g={cards:party,board:{atlas:{tiles:ground}}};
  assert.equal(routes(g,a).get(1),undefined);
  assert.deepEqual(routes(g,a).get(2),{cell:2,path:[12,13,14,2],cost:4});
  g.board.atlas.tiles='ppbpppppppppr'+'p'.repeat(83);
  assert.equal(routes(g,a).get(2),undefined);
  assert.equal(weight('?'),Infinity);
  assert.equal(weight('w'),Infinity);
  assert.equal(weight('x'),Infinity);
  assert.equal(distance(11,12),12);
  assert.equal(point(95),'L8');
  for(let i=0;i<96;i++)assert.equal(site({at:[Math.floor((i%12*1000+500)/12),Math.floor(i/12)*75+37]}),i);
  const chart={...draw().chart,tiles:'xx'+'p'.repeat(94)};
  assert.deepEqual(preview(scene,chart,party,false).pawns.map(p=>p.cell),[12,2]);
  assert.equal(near(g,{at:[60,102]},a),true);
  assert.equal(near(g,{at:[100,102]},a),false);
  assert.equal(near(g,{at:[100,102]}),false);
  assert.equal(near(g,{}),true);
});
test('only current public positions and points in reach are added to a player prompt',()=>{
  const packet={state:{phase:'active',rev:3,turn:1,scene:{name:'shore',npcs:[],
    spots:[{label:'near',at:[56,101]},{label:'distant',at:[760,520]},{label:'global'},
      {used:true,label:'PRIVATE_DONE'}]},clues:[],board:{atlas:{tiles:'p'.repeat(96),actors:[],seen:'PRIVATE_MASK'}}},
    seat:1,perspective:'player',cast:[{...GM.cards[0],ai:true,ownerName:'PRIVATE_OWNER'}],history:[]};
  const {prompt}=promptFor(packet,3,1,'','en');
  assert.doesNotMatch(prompt,/PRIVATE|ppppp/);
  assert.deepEqual(JSON.parse(prompt).positions,[{seat:1,at:'A1'}]);
  assert.deepEqual(JSON.parse(prompt).inReach,[{point:'near',at:'A2'},{point:'global'}]);
  assert.doesNotMatch(frozen({...packet.state,cards:packet.cast}).html,/PRIVATE_MASK|PRIVATE_OWNER/);
});

test('postcard takes public numeric marks only, including for legacy content with unexpected fields',async()=>{
  const {publicMap}=await import('../../os/table/postcard.mjs');
  const tiles='p?'+'b'.repeat(94);
  const value={chapter:4,round:7,board:{atlas:{tiles,actors:[{cell:1},{cell:2}],seen:'private'},marker:{x:0,y:0}},
    scene:{spots:[{label:'private',at:[2,1]},{label:'secret',at:[93,2]}]},cards:[
      {seat:2,name:'private',x:0,y:0},{seat:3,name:'secret',x:1,y:0},{seat:'<b>',x:0,y:0}
    ],charts:'private',truth:'secret',owner:'owner'};
  assert.deepEqual(publicMap(value),{tiles,chapter:'04',round:'07',positions:[[0,2]],marker:0,spots:[0],actors:[2]});
  value.board.atlas.tiles=tiles+'p';
  assert.throws(()=>publicMap(value));
  delete value.board.atlas;
  assert.throws(()=>publicMap(value));
});
