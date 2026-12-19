// Property checks against the actual database rules. Only public RPCs
// mutate a game. A separate graph traversal cross-checks every water tile.
import assert from 'node:assert/strict';
import {stack,offer,move,read,list,history} from './db.mjs';
const graph=[
  [[0,1,2,3,7,6,5,4,8,9,10,11,15],[8,12,13,14]],
  [[0,4,8,12,13,9,5,1,2,6,10,14,15],[2,3,7,11]],
  [[0,1,5,4,8,12,13,9,10,6,2,3,7,11,15],[10,14]]
];
function answer(layout){
  const tiles=Array(16).fill(0);
  tiles[0]=8;tiles[15]=2;
  for(const path of graph[layout]){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],d=[-4,1,4,-1].indexOf(b-a);
      tiles[a]|=1<<d;
      tiles[b]|=1<<((d+2)%4);
    }
  }
  return tiles;
}
function wet(t){
  const visited=new Set(),todo=t[0]&8?[0]:[];
  while(todo.length){
    const j=todo.pop();
    if(visited.has(j))continue;
    visited.add(j);
    for(let d=0;d<4;d++){
      const x=j%4+[0,1,0,-1][d],y=(j>>2)+[-1,0,1,0][d];
      const next=x+y*4;
      if(x<0||y<0||x>3||y>3||!(t[j]&(1<<d))||!(t[next]&(1<<((d+2)%4))))continue;
      todo.push(next);
    }
  }
  return [...visited].sort((a,b)=>a-b);
}
const spin=(m,n=1)=>n===1?((m<<1)|(m>>3))&15:((m>>1)|(m<<3))&15;
const delay=ms=>new Promise(ok=>setTimeout(ok,ms));
await stack(async({a,b,pg,query,other,migrate,login,friend})=>{
  const server=async q=>(await query(q))[0].value;
  const pause=async()=>{
    // Only age rate counters in this isolated database. The game clock is real.
    await pg.query("update public.warmth_link_rate set at=now()-interval '70 seconds' where what in ('play_move','invite')");
  };
  const start=async(mode,l)=>{
    const {game}=await offer(a,b,mode,l);
    await move(b,game,1,'accept');
    const s=await read(a,game);
    assert.equal(s.mode,mode);assert.equal(s.layout,l);assert.equal(s.rev,2);
    return s;
  };
  const finish=async (s,host=a,peer=b)=>{
    assert.equal(s.phase,'won');
    const snap=await read(peer,s.game);
    assert.deepEqual(snap.board,s.board);
    assert.equal(snap.moves,s.moves);
    await assert.rejects(move(host,s.game,s.rev,'close'),/LINK_PLAY_DONE/);
    let before=null,all=[];
    do{
      const page=await history(peer,s.game,before);
      all=all.concat(page.items);
      before=page.before;
    }while(before);
    assert.equal(all.length,s.rev-1);
    assert.deepEqual(all.map(r=>r.rev),Array.from({length:all.length},(_,i)=>s.rev-i));
    assert.equal(all.at(-1).op,'accept');assert.deepEqual(all[0].board,s.board);
  };

  for(let layout=0;layout<3;layout++){
    let s=await start('farm',layout);
    while(s.phase==='active'&&s.moves<26){
      const {cells,goal,basket}=s.board;
      const order=goal.map((n,i)=>n-basket[i]-cells.filter(v=>v===i+1||v===i+4).length);
      const seed=order.findIndex(n=>n>0)+1;
      const turn=s.turn===1?a:b;
      if(seed&&cells.includes(0))await move(turn,s.game,s.rev,'sow',cells.indexOf(0),seed);
      else if(cells.some(v=>v>=4))await move(turn,s.game,s.rev,'pick',cells.findIndex(v=>v>=4));
      else await move(turn,s.game,s.rev,'water',cells.findIndex(v=>v>=1));
      const next=await read(turn,s.game);
      assert.equal(next.rev,s.rev+1);assert.equal(next.moves,s.moves+1);
      s=next;
    }
    await finish(s);
    assert.deepEqual(s.board.goal,s.board.basket);
    assert(!s.board.cells.some(Boolean));
  }
  console.log('Three crop orders completed with alternating seats, no excess harvest, browsable snapshots.');

  for(let layout=0;layout<3;layout++){
    const solution=answer(layout);
    assert.deepEqual(wet(solution),Array.from({length:16},(_,i)=>i));
    const generated=await query("select x,x->'pipes' p,warmth_play_private.wet(x->'pipes') w from (select warmth_play_private.opening('canal',$1,gen_random_uuid()) x from generate_series(1,120) offset 0)t",[layout]);
    for(const {x,p,w} of generated){
      assert.deepEqual(w,wet(p));assert.deepEqual(w,x.wet);
      for(let i=0;i<p.length;i++)assert.ok([p[i],spin(p[i]),spin(spin(p[i])),spin(p[i],-1)].includes(solution[i]));
      assert.equal(p[0]&8,0);
    }
    await pause();
    let s=await start('canal',layout);
    await assert.rejects(move(a,s.game,s.rev,'turn',16,1),/LINK_PLAY_INPUT/);
    await assert.rejects(move(a,s.game,s.rev,'turn',5,null),/LINK_PLAY_INPUT/);
    await assert.rejects(move(a,s.game,s.rev,'turn',5,0),/LINK_PLAY_INPUT/);
    // Start away from the source, with one complete page of undo-free play.
    for(let i=0;i<36;i++){
      await move(s.turn===1?a:b,s.game,s.rev,'turn',7,1);
      s=await read(b,s.game);
    }
    for(let pos=15;pos>=0;pos--){
      let turns=0;
      while(s.board.pipes[pos]!==solution[pos]&&s.phase!=='won'){
        assert.ok(++turns<=2);
        const before=s.board.pipes[pos],dir=spin(before,-1)===solution[pos]?-1:1;
        await move(s.turn===1?a:b,s.game,s.rev,'turn',pos,dir);
        s=await read(a,s.game);
        assert.equal(s.board.pipes[pos],spin(before,dir));
        assert.deepEqual(s.board.wet,wet(s.board.pipes));
      }
    }
    await finish(s);
    assert(s.board.flowers.every(f=>s.board.wet.includes(f)));assert(s.board.wet.includes(15));
    assert.ok(s.board.pipes[15]&2);
  }
  // An open east port on the right edge must never wrap into the next row.
  const impossible=await server("select warmth_play_private.wet('[10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10]'::jsonb) value");
  assert.deepEqual(impossible,[0,1,2,3]);
  console.log('Three irrigation networks solved through public RPCs, 360 generated boards solvable, full history across cursors.');

  const pending=[];
  await pause();
  for(let layout=0;layout<3;layout++){
    // Separate friend pairs run in parallel to exercise independent timeouts.
    const x=layout?await login('chef'+layout):a,y=layout?await login('guest'+layout):b;
    if(layout)await friend(x,y);
    const {game}=await offer(x,y,'bake',layout);
    await move(y,game,1,'accept');
    const t=(await read(x,game)).board.tickets;
    const add=(p,v,n,i)=>move(p,game,v,'add',n,t[n].recipe[i]);
    await assert.rejects(add(y,2,0,0),/LINK_PLAY_TURN/);
    await assert.rejects(move(x,game,2,'add',0,0),/LINK_PLAY_RECIPE/);
    await assert.rejects(move(x,game,2,'add',0),/LINK_PLAY_RECIPE/);
    await Promise.all([add(x,2,0,0),add(y,2,1,0)]);
    await assert.rejects(add(x,2,0,1),/LINK_PLAY_STALE/);
    const two=await read(y,game);
    assert.equal(two.rev,4);
    assert.deepEqual(two.board.tickets.map(z=>z.stage),[1,1,0]);
    await Promise.all([add(y,4,1,1),add(x,4,0,1)]);
    await move(x,game,6,'pause');
    await move(y,game,7,'resume');
    await assert.rejects(add(x,6,2,0),/LINK_PLAY_STALE/);
    await Promise.all([move(y,game,8,'bake',0),move(x,game,8,'bake',1)]);
    await add(x,10,2,0);await add(x,11,2,1);
    await move(y,game,12,'bake',2);
    await assert.rejects(move(y,game,13,'serve',2),/LINK_PLAY_WAIT/);
    const current=await read(y,game);
    assert(current.board.tickets[2].due>current.ms);
    pending.push({x,y,current});
  }
  await migrate();
  const latest=pending.at(-1).current;
  const now=await read(pending.at(-1).y,latest.game);
  await delay(Math.max(0,latest.board.tickets[2].due-now.ms+75));
  for(const {x,y,current:s} of pending){
    const serve=(actor,i)=>move(actor,s.game,13,'serve',i);
    await Promise.all([serve(y,0),serve(x,1),serve(y,2)]);
    const end=await read(x,s.game);
    assert.equal(end.rev,16);assert.equal(end.moves,12);assert.equal(end.turn,0);
    assert(end.board.tickets.every(row=>row.stage===4));
    await finish(end,x,y);
  }
  console.log('All three menus, independent station merges, wrong ingredients, pause conflict and real baking time verified.');
  assert.equal((await list(a,'won')).games.length,7);
  assert.equal((await list(other,'open')).games.length,0);
});
