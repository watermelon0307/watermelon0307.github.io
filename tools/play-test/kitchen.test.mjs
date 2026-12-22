import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {foods,validKitchen,validKitchenFrame,fits,kitchenView} from '../../os/play/kitchen.mjs';
import {kitchenBoard,tickKitchen} from '../../os/play/kitchen-view.mjs';
import {PlaySession,fault} from '../../os/play/session.mjs';
import {title,name,action,logbook} from '../../os/play/game.mjs';
import {stamp} from '../../os/play/art.mjs';

const pan=()=>({food:0,portions:0,due:0});
const first=()=>({frozen:0,batches:0,pans:[pan(),pan()],
  orders:[[1,3],[1,4],[2,3]].map(want=>({want,sides:[0,0]}))});
const game=()=>({v:1,game:randomUUID(),mode:'kitchen',ms:5000,phase:'active',layout:0,rev:2,turn:0,
  me:1,moves:0,board:first(),log:[],peer:'Belongs only in the lobby'});
const both=(g,f)=>[0,1].map(i=>f(kitchenView({...g,me:i+1},500),i));

test('the projector reads the server recipe, each side is independently playable, frozen seconds stay fixed',()=>{
  const g=game(),b=g.board;
  assert(validKitchen(b,0));assert(validKitchenFrame(g,0,'active'));
  assert.deepEqual(both(g,v=>v.need),[foods,foods]);
  b.pans[1]={food:4,portions:2,due:5800};b.batches=1;
  b.frozen=3456;
  for(const now of [0,3456,9100,9e9]){
    const v=kitchenView(g,now);
    assert.equal(v.pans[1].seconds,3);assert.equal(v.seat,0);
    assert.equal(kitchenView({...g,me:2},now).usable,true);
  }
  b.frozen=0;
  b.orders[1].sides[0]=4;
  assert.equal(kitchenView(g,6500).pans[1].unused,true);
  assert.equal(kitchenView({...g,me:2},6500).usable,false);
  assert.deepEqual(both(g,v=>v.need),[[1,2,3],[1,2,3]]);
  assert.equal(fits(b.orders[1],0,1),false);
  assert.equal(fits(b.orders[1],1,1),true);
  assert.equal(fits(b.orders[1],1,4),false);
  assert(!validKitchenFrame(g,0,'active'));
});

test('data from an incompatible version or a corrupted history cannot be displayed as a completed lunch',()=>{
  const g=game();
  for(const edit of [
    b=>b.orders.pop(),b=>b.orders[2].want[0]=3,b=>b.orders[1].want[0]=5,
    b=>b.orders[1].sides=[4,4],b=>b.orders[0].sides=[2,0],b=>b.pans[1].food=2,
    b=>b.pans[0].portions=-1,b=>b.pans[0].due='900',b=>b.pans.push(pan()),b=>b.frozen=Infinity
  ]){
    const copy=first();edit(copy);assert.equal(validKitchen(copy,0),false);
  }
  assert(!validKitchenFrame(g,0,'won'));assert(!validKitchenFrame(g,0,'paused'));
  const item={...g,at:'2026-12-19T05:55:00Z',op:'accept',who:2};
  assert(validKitchenFrame(item,0,'active'));
  for(const more of [{who:1},{op:'pack'},{moves:4},{at:null},{turn:2},{rev:3}])
    assert(!validKitchenFrame({...item,...more},0,'active'));
});

test('every legal partial lunch leaves each unfilled side a choice, including the six-order menu',()=>{
  const pairs=[[1,2],[3,4],[1,4],[2,3],[1,3],[2,4]];
  for(const want of pairs){
    const [a,b]=want;
    for(const sides of [[0,0],[a,0],[b,0],[0,a],[0,b],[a,b],[b,a]]){
      for(let seat=0;seat<2;seat++){
        const open=foods.filter(f=>fits({want,sides},seat,f));
        assert.deepEqual(open,sides[seat]?[]:want.filter(f=>f!==sides[1-seat]));
      }
    }
  }
});

test('a timer only changes the local controls for a playable dish and cannot re-enable a locked order',()=>{
  const fake=(isButton,enabled)=>({
    dataset:isButton?{packAt:1250,enabled}:{hot:1250},hasAttribute:()=>isButton,textContent:'',disabled:true
  });
  const ready=fake(true,'yes'),disabled=fake(true,'no'),label=fake(false);
  const pane={querySelectorAll:()=>[ready,disabled,label],querySelector:()=>null};
  assert.equal(tickKitchen(pane,730,false),538);
  assert(ready.disabled);assert.equal(label.textContent,'1 s');
  assert.equal(tickKitchen(pane,1250,true),Infinity);assert(ready.disabled);
  assert.equal(tickKitchen(pane,1260,false),Infinity);
  assert(!ready.disabled);assert(disabled.disabled);assert.equal(label.textContent,'可裝盒');
  const g=game();
  const before=structuredClone(g);
  const html=kitchenBoard(g,true,0).html;
  assert.equal((html.match(/data-op="cook"/g)||[]).length,4);
  assert(!html.includes(g.peer));assert.deepEqual(g,before);
  for(const key of ['lunch','pan','egg','pepper','greens','shiitake']){
    assert.equal(stamp(key),stamp(key));
    assert(stamp(key).html.includes('<path'));
  }
});

async function link(t,handler){
  const calls=[];
  const id=randomUUID();
  const s=new PlaySession({
    session:()=>({id}),ready:async()=>({state:'ok',me:{id}}),
    rpc:(k,p)=>{calls.push({k,p});return handler(k,p);},listen:()=>()=>{}
  },()=>true,()=>{});
  t.after(()=>s.close());s.resume();await s.connect();
  return {s,calls};
}
test('legacy filter fallback is read-only and an unavailable kitchen cannot send an invite',async t=>{
  const {s,calls}=await link(t,(k,p)=>{
    if(k==='play_list'){
      if(p.p_filter==='menu:open')throw fault('LINK_PLAY_INPUT');
      return {v:1,games:[]};
    }
    assert.equal(k,'play_peers');
    return {v:1,people:[]};
  });
  await s.open();
  await s.open(null,'won');
  assert.deepEqual(calls.map(c=>c.p.p_filter),['menu:open','open','won']);
  await assert.rejects(s.peers('kitchen'),{code:'KITCHEN_MISSING'});
  assert.throws(()=>s.invite(randomUUID(),'kitchen',1),{code:'KITCHEN_MISSING'});
  assert.equal(calls.length,4);assert(!s.pending);
});
test('no fallback after a network failure and no kitchen projection on malformed data',async t=>{
  const g=game();
  const {s,calls}=await link(t,k=>{
    if(k==='play_list')throw fault('NET');
    if(k==='play_state')return {...g,board:{orders:[]}};
    throw Error(k);
  });
  await assert.rejects(s.open(),{code:'NET'});
  assert.equal(calls.length,1);
  await assert.rejects(s.open(g.game),{code:'NET'});
  assert.equal(s.game,null);
});
test('newer scope, one committed room and no player identifiers or counterpart names in exports',async t=>{
  const g=game();
  const {s,calls}=await link(t,(k,p)=>{
    if(k==='play_list'){
      assert.equal(p.p_filter,'menu:open');
      return {v:1,games:[g],before:null};
    }
    if(k==='play_state')return g;
    throw Error(k);
  });
  await s.open();await s.open(g.game);
  assert.deepEqual(calls.map(c=>c.k),['play_list','play_state']);
  assert.equal(s.game.game,g.game);
  assert.equal(title('kitchen'),'潮汐食堂');
  assert.equal(name('kitchen',1),'港口早市');
  assert.equal(action('kitchen',{op:'pack',slot:2,choice:4}),'#3 · 裝入 香菇');
  const finish={...g,rev:12,moves:10,phase:'won',updated:'2026-12-22T00:55:00Z',board:{...first(),batches:4}};
  const moves=[['accept',2],['cook',1,0,1],['cook',2,1,3],['pack',1,0,1],['pack',2,0,3],['pack',1,1,1],['pack',2,2,3],['cook',1,0,2],['cook',2,1,4],['pack',1,2,2],['pack',2,1,4]];
  const items=moves.map(([op,who,slot,choice],n)=>({op,who,slot,choice,at:finish.updated,rev:n+2}));
  const file=logbook(finish,items);
  assert.match(file.text,/備料鍋數 4/);
  assert.match(file.text,/#2 · 裝入 香菇/);
  for(const key of [g.peer,g.game])assert(!JSON.stringify(file).includes(key));
});
test('every string in the four game views, errors and actions has all five translations',async()=>{
  const source=async f=>readFile(new URL('../../os/play/'+f+'.mjs',import.meta.url),'utf8');
  const rows=(await source('strings')).split('`')[1].trim().split('\n').map(r=>r.split('|'));
  const dictionary=new Set(rows.map(r=>r[0]));
  assert.equal(dictionary.size,rows.length);
  for(const row of rows)assert(row.length===5&&row.every(s=>s.trim()),row[0]);
  for(const file of ['game','app','kitchen','kitchen-view','views']){
    const code=await source(file);
    for(const [,key] of code.matchAll(/'([^'\n]*[\u3400-\u9fff][^'\n]*)'/g)){
      assert(dictionary.has(key),file+' '+key);
    }
  }
});
