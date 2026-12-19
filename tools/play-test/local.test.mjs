import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {PlaySession,takeLink,fault} from '../../os/play/session.mjs';
import {station,needed,logbook,action} from '../../os/play/game.mjs';
import {WakeQueue} from '../../os/shared/live.mjs';
const user=randomUUID(),id=randomUUID(),peer=randomUUID(),room=randomUUID();
const t0='2026-12-18T15:32:00.000Z';
const game={v:1,ms:500,game:room,me:1,peer:'hidden',mode:'farm',layout:0,rev:2,turn:1,moves:0,
  phase:'active',board:{cells:[1,0,5,0,3,0],basket:[0,0,0],goal:[2,2,2]},log:[],updated:t0};
const defer=()=>{let done;const wait=new Promise(resolve=>{done=resolve;});return {done,wait};};
const memory=()=>{
  const data=new Map();
  return {data,getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
};
async function setup(test,handler,cache=memory()){
  const events=[],calls=[],state={user};
  const s=new PlaySession({
    session:()=>({id:state.user}),ready:async()=>({state:'ok',me:{id,nickname:'fox'}}),
    rpc:async(k,p)=>{calls.push({k,p});return handler(k,p);},
    listen:fn=>{state.pulse=fn;return ()=>state.pulse=null;}
  },()=>true,tag=>events.push(tag),cache);
  test.after(()=>s.close());
  s.resume();await s.connect();
  return {s,cache,events,calls,state};
}
test('one-shot routes are fresh, destination only and owner bound',()=>{
  const cache=memory(),go=obj=>{
    cache.setItem('warmth.play.open',JSON.stringify({user,at:Date.now(),friend:peer,...obj}));
    return takeLink(user,cache);
  };
  assert.deepEqual(go({}),{friend:peer});
  assert(!takeLink(user,cache));
  assert.deepEqual(go({game:room,op:'accept'}),{game:room});
  for(const row of [{at:0},{at:Date.now()+8e4},{user:id},{friend:'javascript:x'},{friend:'............'}])assert(!go(row));
  assert(!takeLink(user));
});
test('hidden page has no wakeup; resume and owner change retire older reads',async t=>{
  const req=defer();
  const {s,state,events}=await setup(t,()=>req.wait);
  assert(!state.pulse);
  const reading=s.open(room);
  state.pulse('play');assert(s.queue.handle);
  s.pause();
  assert(!state.pulse&&!s.queue.handle&&!s.queue.due);
  req.done(game);
  await assert.rejects(reading,{code:'RETIRED'});
  s.resume();await s.refresh();assert.equal(s.game.rev,2);
  state.user=randomUUID();await assert.rejects(s.refresh(),{code:'AUTH'});
  assert.equal(s.game,null);assert(!s.queue.handle&&!state.pulse&&!s.me);assert.equal(events.at(-1),'closed');
});
test('when recalled, discard all projections, pending retries and dialogs',async t=>{
  let allow=true;
  const {s,events}=await setup(t,()=>{if(allow)return game;throw fault('LINK_PLAY_ACCESS');});
  await s.open(room);allow=false;
  await assert.rejects(s.refresh(),{code:'LINK_PLAY_ACCESS'});
  assert(!s.target&&!s.game&&!s.pending);assert(events.includes('revoked'));
});
test('lost acknowledgement is queried, never replayed on reload',async t=>{
  const a=await setup(t,k=>{
    if(k==='play_state')return game;
    throw fault('NET');
  });
  await a.s.open(room);
  await assert.rejects(a.s.act('pick',2),{code:'NET'});
  assert.throws(()=>a.s.act('pick',2),{code:'PENDING'});
  const nonce=a.s.pending.nonce;
  assert.deepEqual([...a.cache.data.values()],[nonce]);
  a.s.pause(); // A page reload suspends the old view, signing out clears the nonce.
  const b=await setup(t,(k,p)=>{
    if(k==='play_list')return {v:1,games:[game],before:null};
    assert.equal(k,'play_lookup');assert.equal(p.p_nonce,nonce);
    return {received:true,game:room,rev:3};
  },a.cache);
  await b.s.open();
  assert(!b.cache.data.size&&!b.s.pending&&b.events.includes('confirmed'));
  assert.equal(b.calls.filter(c=>c.k==='play_act').length,0);
});
test('uncertain invitations require explicit retry and preserve all command fields',async t=>{
  let n=0;
  const {s,calls}=await setup(t,k=>{
    if(k==='play_state')return {...game,phase:'offer',rev:1};
    if(k==='play_offer'&&n++)return {game:room,rev:1,duplicate:true};
    throw fault('NET');
  });
  await assert.rejects(s.invite(peer,'farm',1),{code:'NET'});
  await s.retry();
  assert.equal(s.target,room);assert(!s.pending);
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(calls[0].p.p_confirm,true);assert.equal(calls[0].p.p_friend,peer);
});
test('expiry can change without a new revision, and an unchanged projection retains its board',async t=>{
  let n=0;
  const {board,log,...head}=game;
  const {s}=await setup(t,()=>[game,{...head,same:true,peer:'new'},{...head,phase:'expired'}][n++]);
  await s.open(room);await s.refresh();
  assert.deepEqual(s.game.board,game.board);assert.equal(s.game.peer,'new');
  await s.refresh();assert(!s.game.board&&!s.game.log);
});
test('lost read and incomplete receipts disable optimistic moves until refreshed',async t=>{
  let online=true;
  const {s}=await setup(t,()=>{if(online)return game;throw fault('NET');});
  await s.open(room);online=false;await assert.rejects(s.refresh(),{code:'NET'});
  assert(s.stale);assert.throws(()=>s.act('pick',2),{code:'NET'});
  online=true;await s.refresh();assert(!s.stale);
});
test('resolving a receipt and a forced refresh cannot race each other',async t=>{
  const save=memory(),step=defer(),ready=defer();
  save.setItem('warmth.play.receipt',randomUUID());
  const {s}=await setup(t,k=>{
    if(k==='play_lookup'){ready.done();return step.wait;}
    return game;
  },save);
  const a=s.open(room);await ready.wait;const b=s.refresh(true);
  step.done({received:true,game:room,rev:2});await Promise.all([a,b]);
  assert(!s.pending&&!s.reading);
});
test('complete, ordered and private replay across multiple pages; corrupted pages rejected',async t=>{
  const win={...game,phase:'won',rev:70,moves:68};
  const h=Array.from({length:69},(_,i)=>({rev:i+2,at:t0,op:i?'water':'accept',slot:i%6,who:1+i%2,board:game.board}));
  let broken=false;
  const {s}=await setup(t,(k,p)=>{
    if(k==='play_state')return win;
    const items=h.filter(x=>!p.p_before||x.rev<p.p_before).reverse().slice(0,32);
    return {items:broken?items.slice(1):items,before:items.at(-1).rev===2?null:items.at(-1).rev};
  });
  await s.open(room);
  assert.deepEqual(await s.history(),h);
  const doc=logbook(win,h);assert.equal(doc.kind,'text');
  for(const secret of [room,peer,id,user,game.peer])assert(!doc.text.includes(secret));
  assert.throws(()=>logbook(win,h.slice(1)));
  broken=true;await assert.rejects(s.history(),{code:'NET'});
});
test('station and crop hints agree with the starting orders',()=>{
  assert.deepEqual(needed(game.board),[1,1,1]);
  for(const prep of [1,2])assert.deepEqual([0,1,2,3,4].map(stage=>station({stage,prep})),[prep,prep,3-prep,3-prep,0]);
  assert.match(action('canal',{op:'turn',choice:-1,slot:15}),/D4/);
});
test('cancelled wakeups do not reserve an earlier deadline',t=>{
  const pending=new WakeQueue(()=>assert.fail());t.after(()=>pending.clear());
  pending.plan(15);const due=pending.due;
  pending.plan(180);assert.equal(pending.due,due);
  pending.clear();pending.plan(180);assert(pending.due>due);
});

test('returning to the picker stops passive reads and can still start a new invitation after resume',async t=>{
  const {s,state,calls}=await setup(t,k=>{
    if(k==='play_offer')return {game:room,rev:1};
    if(k==='play_state')return {...game,rev:1,phase:'offer'};
    throw fault('MISSING');
  });
  await s.open(room);assert(state.pulse);
  s.park();assert(!state.pulse&&!s.game&&!s.queue.handle);
  s.pause();s.resume();assert(!s.stale&&!s.queue.handle);
  await s.refresh();assert.equal(calls.length,1);
  await s.invite(peer,'bake',0);
  assert(s.game&&state.pulse&&s.queue.handle);
});
test('the browser never accepts a command from storage; signing out drops its own pending nonce',async t=>{
  const data=memory();
  data.setItem('warmth.play.receipt',JSON.stringify({nonce:randomUUID(),name:'offer',p_friend:peer}));
  const {s,calls}=await setup(t,k=>{
    if(k==='play_list')return {v:1,games:[]};
    throw fault('NET');
  },data);
  await s.open();assert(!s.pending);
  assert.deepEqual(calls.map(c=>c.k),['play_list']);
  await assert.rejects(s.invite(peer,'farm',0),{code:'NET'});
  assert(s.pending&&data.data.size===1);s.close();
  assert.equal(data.data.size,0);
});
test('turning off invites between viewing a win and saving it fails the second authorization check',async t=>{
  let permit=true;
  const {s}=await setup(t,k=>{
    if(!permit)throw fault('LINK_PLAY_ACCESS');
    assert.equal(k,'play_state');
    return {...game,phase:'won',rev:9};
  });
  await s.open(room);
  permit=false;
  await assert.rejects(s.verify(s.game),{code:'LINK_PLAY_ACCESS'});
});
test('stored receipts without an accessible match cannot create an invitation on their own',async t=>{
  const cache=memory();cache.setItem('warmth.play.receipt',randomUUID());
  const {s,calls,events}=await setup(t,k=>k==='play_lookup'?{received:false}:{v:1,games:[]},cache);
  await s.open();
  assert(!s.pending&&!cache.data.size);assert(events.includes('unknown'));
  assert.deepEqual(calls.map(r=>r.k),['play_list','play_lookup']);
});
test('rapid pushes trigger one refresh and a second read checks the final revision',async t=>{
  const first=defer(),sent=defer();
  let n=0;
  const {s,calls,state}=await setup(t,()=>{if(!n++){sent.done();return first.wait;}return {...game,rev:4};});
  const a=s.open(room);await sent.wait;
  for(let i=0;i<100;i++)state.pulse('play');
  const b=s.refresh(true);assert.equal(calls.length,1);
  first.done(game);await Promise.all([a,b]);
  assert.equal(s.game.rev,4);assert.equal(calls.length,2);
});
