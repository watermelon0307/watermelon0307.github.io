// Failure injection for the two clubs' shared v1 save protocol. The browser
// suite in recovery.e2e.mjs exercises these slots with both real rules engines.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const source=readFileSync(new URL('../../os/board-save.js',import.meta.url),'utf8');
const key='warmth.chess.live',stats='warmth.chess.stats';
const game=(id,uci='a2a4')=>({v:1,gameId:id,cfg:{mode:'local'},ucis:[uci],clk:{w:10,b:18}});
const raw=id=>JSON.stringify(game(id));
function fixture(){
  let owner='a',retire;
  const items=new Map(),notices=[];
  const storage={
    getItem:k=>items.get(k)??null,
    setItem:(k,v)=>items.set(k,v),
    removeItem:k=>items.delete(k)
  };
  const window={WOS:{
    draftOwner:()=>owner,isCurrentProfile:()=>true,onOwnerChange:fn=>{retire=fn;}
  }};
  runInNewContext(source,{window,localStorage:storage});
  const slot=window.WarmthBoardSave.open(key,msg=>notices.push(msg));
  return {items,storage,slot,notices,switchUser:()=>{owner='b';retire();}};
}

test('a malformed save and a malformed history remain untouched',()=>{
  const {slot,items}=fixture();
  items.set(key,'{broken');
  items.set(stats,'[]');
  assert.equal(slot.inspect().damaged,true);
  assert.equal(slot.select(false),null);
  slot.history();
  assert.equal(slot.saveHistory({hist:[]}),false);
  assert.equal(items.get(stats),'[]');
  const ticket=slot.begin();
  assert.ok(slot.save(ticket,{...game('b'),ucis:[]}));
  assert.equal(items.get(key),'{broken');
  assert.ok(slot.save(ticket,game('b')));
  assert.equal(items.get(key+'.unreadable'),'{broken');
});

test('decline malformed clocks, opponents, results and review-only saves',()=>{
  const {slot,items}=fixture();
  for(const changes of [
    {v:2},{cfg:{mode:'ai'}},{cfg:{mode:'drill',opp:{name:'教練'}}},{cfg:{mode:'watch'}},
    {cfg:{mode:'local',fromHist:true}},{ucis:[null]},{clk:{w:4,b:-2}},{pending:{result:'?'}}
  ]){
    const text=JSON.stringify({...game('x'),...changes});
    items.set(key,text);
    assert.equal(slot.inspect().damaged,true);
    assert.equal(slot.select(false),null);
    assert.equal(items.get(key),text);
  }
});

test('a failed primary write restores the only previous game',()=>{
  const {slot,storage,items}=fixture();
  items.set(key,raw('a'));
  items.set(key+'.previous',raw('b'));
  const ticket=slot.begin(slot.select(true));
  const write=storage.setItem;
  storage.setItem=(k,v)=>{if(k===key)throw Error('quota');write(k,v);};
  assert.equal(slot.save(ticket,game('b','e2e4')),false);
  assert.equal(items.get(key),raw('a'));
  assert.equal(items.get(key+'.previous'),raw('b'));
  storage.setItem=write;
  assert.ok(slot.save(ticket,game('b','e2e4')));
  assert.equal(items.get(key+'.previous'),raw('a'));
  assert.ok(slot.finish(ticket));
  assert.equal(items.has(key),false);
  assert.equal(items.get(key+'.previous'),raw('a'));
});

test('a newer backup, changed history or changed account blocks the stale writer',()=>{
  const {slot,items,switchUser}=fixture();
  items.set(key,raw('a'));
  items.set(key+'.previous',raw('b'));
  const choice=slot.select(true);
  const ticket=slot.begin(choice);
  items.set(key+'.previous',raw('c'));
  assert.equal(slot.begin(choice),false);
  assert.equal(slot.save(ticket,game('b')),false);
  slot.history();
  items.set(stats,'{"hist":[]}');
  assert.equal(slot.saveHistory({hist:[{}]}),false);
  const current=slot.begin(slot.select(false));
  switchUser();
  assert.equal(slot.finish(current),false);
  assert.equal(slot.save(current,game('a')),false);
  assert.equal(slot.select(false),null);
  assert.equal(items.get(key),raw('a'));
  assert.equal(items.get(key+'.previous'),raw('c'));
});

test('decline a rejected checkpoint and recover the other game',()=>{
  const {slot,items}=fixture();
  items.set(key,'invalid');
  items.set(key+'.checkpoint',raw('x'));
  items.set(key+'.previous',raw('y'));
  const backup=slot.select(true);
  assert.equal(backup.suffix,'.checkpoint');
  slot.reject(backup);
  assert.equal(slot.select(true).data.gameId,'y');
  assert.equal(items.get(key+'.checkpoint'),raw('x'));
});

test('unavailable storage cannot silently adopt a different saved game',()=>{
  const {slot,items,storage,notices}=fixture();
  items.set(key,raw('a'));
  const read=storage.getItem;
  storage.getItem=()=>{throw Error('storage disabled');};
  assert.equal(slot.inspect().unavailable,true);
  const ticket=slot.begin();
  assert.ok(ticket.unavailable&&notices.length);
  storage.getItem=read;
  assert.equal(slot.save(ticket,game('b')),false);
  assert.equal(items.get(key),raw('a'));
});
