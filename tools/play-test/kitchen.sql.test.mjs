// Real Link identities and transactions on a disposable, private PostgreSQL.
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {PlaySession} from '../../os/play/session.mjs';
import {routes} from './recipes.mjs';
import {stack,uuid,offer,move,read,list,history} from './db.mjs';

const book=(user,scope='open')=>list(user,'menu:'+scope);
const open=(a,b,layout,nonce=uuid())=>offer(a,b,'kitchen',layout,nonce);
const pair=(left,right)=>Promise.all([left,right]);
async function untilReady(a,game){
  const {board,ms}=await read(a,game);
  await wait(Math.max(0,...board.pans.map(p=>p.due-ms))+12);
}

await stack(async({a,b,c,other,upgrade,query,connect,pg})=>{
  // Start with a genuine pre-upgrade room containing a move.
  const legacy=(await offer(a,b,'farm',0)).game;
  await move(b,legacy,1,'accept');
  await move(a,legacy,2,'pick',2);
  const before=await read(a,legacy);
  await assert.rejects(open(a,b,0),/LINK_PLAY_INPUT/);
  await assert.rejects(book(a),/LINK_PLAY_INPUT/);
  await upgrade();
  assert.deepEqual((await read(b,legacy)).board,before.board);
  assert.equal((await a.call('play_peers')).kitchen,true);
  await move(b,legacy,3,'sow',3,3);
  await assert.rejects(move(a,legacy,4,'cook',0,2),/LINK_PLAY_INPUT/);
  await assert.rejects(open(a,c,0),/LINK_PLAY_ACCESS/);
  await assert.rejects(offer(a,b,'kitchen',0,uuid(),false),/LINK_PLAY_CONFIRM/);
  await assert.rejects(open(a,b,3),/LINK_PLAY_INPUT/);
  await assert.rejects(list(b,'menu:menu:won'),/LINK_PLAY_INPUT/);
  const receipt=uuid();
  const invites=await pair(open(a,b,0,receipt),open(other,b,0,receipt));
  const game=invites[0].game;
  assert.equal(game,invites[1].game);
  assert.deepEqual(invites.map(i=>i.duplicate).sort(),[false,true]);
  await assert.rejects(open(b,a,2),/LINK_PLAY_OPEN/);
  await upgrade();
  assert.deepEqual((await list(b)).games.map(g=>g.game),[legacy]);
  assert.deepEqual((await book(a)).games.map(g=>g.game),[game,legacy]);
  assert.equal((await book(c)).games.length,0);
  assert.equal((await query("select id from public.warmth_link_messages where kind='activity'")).length,2);
  assert.deepEqual((await query("select body,meta from public.warmth_link_messages where meta->>'mode'='kitchen'")),
    [{body:'WARMTH PLAY · 潮汐食堂',meta:{type:'play',mode:'kitchen',layout:0,activity:game}}]);
  for(const role of ['anon','authenticated','service_role']){
    const raw=await connect();
    await raw.query('set role '+role);
    await assert.rejects(raw.query('select warmth_play_private.kitchen_start(1)'),/permission denied/);
    const rows=await query("select has_function_privilege($1,p.oid,'execute') can from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='warmth_play_private' and p.proname like 'kitchen_%'",[role]);
    assert.equal(rows.length,4);assert(rows.every(r=>!r.can));
  }
  await assert.rejects(move(c,game,1,'accept'),/LINK_PLAY_ACCESS/);
  await assert.rejects(move(a,game,1,'accept'),/LINK_PLAY_TURN/);
  await move(b,game,1,'accept');
  const start=await read(b,game);
  assert.equal(start.turn,0);
  assert.deepEqual(start.board.orders.map(o=>o.want),[[1,3],[1,4],[2,3]]);
  await assert.rejects(move(a,game,2,'cook',1,1),/LINK_PLAY_TURN/);
  for(const [op,slot,choice] of [['cook',null,1],['cook',0,null],['cook',0,0],['cook',0,5],
    ['pack',null,1],['turn',0,1],['add',0,2],['sow',2,1],['serve',0,null]]){
    await assert.rejects(move(a,game,2,op,slot,choice),/LINK_PLAY_INPUT/);
  }
  await assert.rejects(move(a,game,2,'pack',0,1),/LINK_PLAY_DISH/);
  const key=uuid();
  const started=await pair(move(a,game,2,'cook',0,1,key),move(b,game,2,'cook',1,1));
  assert.deepEqual(started.map(r=>r.rev).sort(),[3,4]);
  await assert.rejects(move(a,game,4,'pack',0,1),/LINK_PLAY_HEAT/);
  await assert.rejects(move(a,game,4,'cook',0,4),/LINK_PLAY_USE/);
  await assert.rejects(move(other,game,2,'cook',0,1),/LINK_PLAY_STALE/);
  await assert.rejects(move(a,game,4,'pack',0,1,key),/LINK_PLAY_REUSE/);
  assert.equal((await move(a,game,2,'cook',0,1,key)).duplicate,true);
  await move(b,game,4,'pause');
  const frozen=await read(b,game);
  assert(frozen.board.frozen>0);
  const left=frozen.board.pans[0].due-frozen.board.frozen;
  assert(left>0&&left<=6000);
  await assert.rejects(move(b,game,5,'pack',0,1),/LINK_PLAY_TURN/);
  await wait(120);
  await move(a,game,5,'resume');
  const live=await read(b,game);
  assert.equal(live.board.frozen,0);
  assert(live.board.pans[0].due>=frozen.board.pans[0].due+100);
  await assert.rejects(move(b,game,4,'pack',0,1),/LINK_PLAY_STALE/);
  await untilReady(b,game);
  const collision=await Promise.allSettled([move(a,game,6,'pack',0,1),move(b,game,6,'pack',0,1)]);
  assert.equal(collision.filter(r=>r.status==='fulfilled').length,1);
  assert.match(collision.find(r=>r.status==='rejected').reason.message,/LINK_PLAY_DISH/);
  const same=await read(b,game);
  assert.equal(same.rev,7);
  assert.equal(same.board.pans.reduce((n,p)=>n+p.portions,0),3);
  const win=same.board.orders[0].sides[0]===1?a:b,second=win===a?b:a;
  await assert.rejects(move(win,game,7,'pack',0,1),/LINK_PLAY_DISH/);
  await assert.rejects(move(second,game,7,'pack',2,1),/LINK_PLAY_DISH/);
  await assert.rejects(move(second,game,7,'pack',15,1),/LINK_PLAY_DISH/);
  await move(win,game,7,'pack',1,1);
  // No legal slot for the other player's unused food. Switching is necessary.
  await assert.rejects(move(second,game,8,'cook',second===b?1:0,1),/LINK_PLAY_DISH/);
  await move(second,game,8,'cook',second===b?1:0,3);
  await upgrade();
  assert.equal((await read(a,game)).rev,9);
  await pg.query('update public.warmth_link_friends set invites_on=false where user_id=$1',[b.pid]);
  await assert.rejects(read(a,game),/LINK_PLAY_ACCESS/);
  await assert.rejects(move(a,game,9,'close'),/LINK_PLAY_ACCESS/);
  await assert.rejects(move(other,game,2,'cook',0,1,key),/LINK_PLAY_ACCESS/);
  assert.deepEqual(await a.call('play_lookup',key),{received:false});
  assert.equal((await book(a)).games.length,0);
  assert.equal((await query('select count(*)::int n from warmth_play_private.actions where game=$1',[game]))[0].n,9);
  console.log('✓ earlier room, two migrations, legacy filters, private functions, pan rules, collision, resume, revocation');
},{legacy:true});

// Run the actual replay reader against consecutive history RPC pages. Alter
// one returned snapshot in memory only, after the database has authorized it.
async function replay(a,end){
  const cursors=[];
  let change;
  const session=new PlaySession({
    session:()=>({id:a.pid}),
    rpc:async(method,{p_game,p_before})=>{
      assert.equal(method,'play_history');
      cursors.push(p_before);
      const page=await history(a,p_game,p_before);
      if(change)change(page,p_before);
      return page;
    }
  },()=>true,()=>{});
  session.resume();
  session.game=end;
  try{
    const items=await session.history();
    assert.deepEqual(cursors,end.rev>33?[null,end.rev-31]:[null]);
    change=({items},before)=>{
      if(before===null)items[0].board.orders[0].want.reverse();
    };
    await assert.rejects(session.history(),{code:'NET'});
    change=({items},before)=>{
      if((end.rev>33)===(before!==null))items[1].board.orders[1].want.reverse();
    };
    await assert.rejects(session.history(),{code:'NET'});
    return items.reverse();
  }finally{session.close();}
}

await stack(async({login,friend,query,c})=>{
  await Promise.all(routes.map(async(route,layout)=>{
    const a=await login('first'+layout),b=await login('next'+layout);
    await friend(a,b);
    const game=(await open(a,b,layout)).game;
    await move(b,game,1,'accept');
    let rev=2,interruptions=0;
    for(const [i,pair] of route.entries()){
      const batch=typeof pair[0]==='number';
      if(!batch)await untilReady(a,game);
      const step=(seat,nonce)=>{
        const p=pair[seat];
        return move(seat?b:a,game,rev,batch?'cook':'pack',batch?seat:p[0],batch?p:p[1],nonce);
      };
      const key=uuid();
      const both=await Promise.all([step(0,key),step(1,uuid())]);
      assert.deepEqual(both.map(r=>r.rev).sort((x,y)=>x-y),[rev+1,rev+2]);
      assert.equal((await step(0,key)).duplicate,true);
      rev+=2;
      const state=await read(a,game);
      assert.equal(state.rev,rev);
      assert.equal(state.moves,rev-2-interruptions);
      assert.equal(state.phase,i===route.length-1?'won':'active');
      assert.deepEqual(state.board,(await read(b,game)).board);
      assert.equal(state.board.pans.every(p=>p.portions>=0&&p.portions<=2),true);
      // Produce a real second history page and cross it in the countdown.
      if(i===0&&layout===1){
        for(let j=0;j<11;j++){
          await move(b,game,rev++,'pause');
          await move(a,game,rev++,'resume');
          interruptions+=2;
        }
      }
    }
    const end=await read(b,game);
    assert.equal(end.board.orders.length,[3,4,6][layout]);
    assert.equal(end.board.batches,[4,4,8][layout]);
    for(const dish of end.board.orders)assert.deepEqual(dish.sides.slice().sort(),dish.want.slice().sort());
    assert.equal((await list(a,'won')).games.length,0);
    assert.equal((await book(a,'won')).games[0].game,game);
    assert.equal((await book(a)).games.length,0);
    await assert.rejects(move(a,game,rev,'pause'),/LINK_PLAY_DONE/);
    await assert.rejects(history(c,game),/LINK_PLAY_ACCESS/);
    const entries=await replay(a,end);
    assert.equal(entries.length,rev-1);
    assert.equal(entries.at(-1).op,'accept');
    assert.deepEqual(entries[0].board,end.board);
    assert(!JSON.stringify(entries).includes(a.pid));
    assert(!JSON.stringify(entries).includes(game));
    assert.equal((await query('select max(octet_length(board::text)) size from warmth_play_private.actions where game=$1',[game]))[0].size<1024,true);
    console.log('✓ menu',layout,'packed together, retry-safe, replayable, receipts',entries.length,'batches',end.board.batches);
  }));
});
