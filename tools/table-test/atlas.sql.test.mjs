import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launch,modules,uuid} from './db.mjs';
import {routes,neighbors,weight} from '../../os/table/atlas.mjs';
import {ChartDraft} from '../../os/table/atlas-editor.mjs';
import {promptFor} from '../../os/table/performer.mjs';
const sql=await readFile(new URL('../../supabase/migrations/20270131_warmth_table_atlas.sql',import.meta.url),'utf8');
const story=modules.clean(modules.LIST[0]).mod;
const [one,two]=story.scenes;
one.spots[0].label='HIDDEN_SIGN';one.spots[0].text='HIDDEN_RESULT';
one.spots[1].label='FUTURE_SIGN';two.name='FUTURE_ROOM';story.truth='VAULT_ONLY';
const cast=story.npcs.filter(x=>one.npcs.includes(x.id));
cast[0].name='FUTURE_ACTOR';cast[1].look='HIDDEN_LOOK';
const replace=(s,i,c)=>s.slice(0,i)+c+s.slice(i+1);
const layer=(room=one)=>({scene:room.id,tiles:'p'.repeat(96),seen:'0'.repeat(96),
  actors:room.npcs.map(()=>-1),spots:room.spots.map(()=>-1),confirm:true});
const pos=({x,y})=>y*12+x;
const move=(cell,seat=1)=>({x:cell%12,y:Math.floor(cell/12),seat});
const clean=x=>assert.doesNotMatch(JSON.stringify(x),/HIDDEN_|VAULT_ONLY|FUTURE_|"seen"|"charts"/);
const card={name:'探路人',title:'記錄員',attrs:{body:1,heart:2,grace:0,wit:0},ai:true};
await launch(async({pg,query,login,friend})=>{
  const gm=await login('gm'),peer=await login('peer'),out=await login('outside'),again=await login('gm');
  await friend(gm,peer);
  const {game}=await gm.rpc('create',uuid(),'渡口探險','warmth',story);
  let rev=1;
  const change=(a,act,body={},at=rev,key=uuid())=>a.rpc('change',game,at,key,act,body);
  const state=(a=gm)=>a.rpc('state',game,null);
  async function step(a,op,data){
    const ack=await change(a,op,data);
    assert.equal(ack.duplicate,false);
    assert.equal(ack.rev,++rev);
    return state();
  }
  await step(gm,'invite',{pid:peer.pid});await step(peer,'join');
  await step(gm,'card',card);
  const snapshot=await state(peer);
  await pg.query(sql);await pg.query(sql);
  assert.deepEqual(await state(peer),{...snapshot,atlasVersion:1});
  assert.deepEqual((await gm.rpc('director',game)).charts,{});
  await assert.rejects(gm.c.query('select * from warmth_table_private.games'),/permission denied/);
  await assert.rejects(gm.c.query('select warmth_table_private.warmth_link_table_change(null,null,null,null,null)'),/permission denied/);
  const secret=layer();secret.spots=[40,95,-1];secret.actors=[95,40];
  secret.tiles=replace(secret.tiles,94,'w');
  await assert.rejects(change(peer,'chart',secret),/LINK_TABLE_HOST/);
  await assert.rejects(change(out,'chart',secret),/LINK_TABLE_ACCESS/);
  await assert.rejects(peer.rpc('director',game),/LINK_TABLE_ACCESS/);
  for(const invalid of [{seen:'0'.repeat(95)},{seen:'x'.repeat(96)},{tiles:'x'.repeat(96)},
    {secret:'gm'},{actors:['44',-1]},{actors:[40,40]},{actors:[96,-1]},{actors:[2,-2]},
    {actors:[94,-1]},{tiles:'0'.repeat(96)},{tiles:null},{spots:[1.5,3,-1]},{spots:[]},
    {spots:[1,2,94]},{scene:'none'},{confirm:false},{confirm:'true'},{reset:true}])
    await assert.rejects(change(gm,'chart',{...secret,...invalid}),/LINK_TABLE_INPUT/);
  const nonce=uuid(),seq=rev;
  const responses=await Promise.all([change(gm,'chart',secret,seq,nonce),change(again,'chart',secret,seq,nonce)]);
  rev++;assert.notEqual(responses[0].duplicate,responses[1].duplicate);
  await assert.rejects(change(gm,'chart',layer(),seq,nonce),/LINK_TABLE_REUSE/);
  await assert.rejects(change(gm,'chart',layer(),seq),/LINK_TABLE_STALE/);
  const vault=await gm.rpc('director',game);
  assert.equal(vault.charts[one.id].seen,secret.seen);
  assert.equal(vault.charts[one.id].tiles,secret.tiles);
  assert.equal(vault.story.truth,'VAULT_ONLY');
  clean(await state(peer));clean(await gm.rpc('history',game,null));
  const first=await step(gm,'start');
  clean(first);clean(await state(peer));
  assert.equal(first.scene.spots.length,1);assert.equal(first.scene.spots[0].i,2);
  assert.deepEqual(first.board.atlas.actors,[]);assert.deepEqual(first.scene.npcs,[]);
  await assert.rejects(change(gm,'npc',{i:0,text:'現在不在場'}),/LINK_TABLE_INPUT/);
  assert.equal(first.board.atlas.tiles.replace(/\?/g,'').length,5);
  assert.equal(first.board.atlas.tiles[94],'?');
  assert.equal(pos(first.cards[0]),38);
  const saved=first.saves[0].rev;
  clean(await peer.rpc('save',game,saved));
  await step(gm,'consent',{on:true});await step(peer,'consent',{on:true});
  const pc=await gm.rpc('context',game,rev,1);
  assert.equal(pc.perspective,'player');clean(pc);
  const ai=JSON.parse(promptFor(pc,rev,1,'','zh-Hant').prompt);
  clean(ai);assert.deepEqual(ai.positions,[{seat:1,at:'C4'}]);
  assert.equal(ai.inReach.length,1);
  assert.equal(ai.inReach[0].point,one.spots[2].label);
  assert.equal((await gm.rpc('context',game,rev,0)).guide.truth,'VAULT_ONLY');
  await assert.rejects(change(gm,'move',move(40)),/LINK_TABLE_MOVE/);
  await assert.rejects(change(gm,'spot',{seat:1,i:0}),/LINK_TABLE_RULE/);
  await assert.rejects(change(gm,'marker',{x:4,y:3}),/LINK_TABLE_RULE/);
  await assert.rejects(change(peer,'move',move(39)),/LINK_TABLE_SEAT/);
  const moved=await step(gm,'move',move(39));
  assert.equal(moved.board.atlas.tiles[40],'p');
  assert.deepEqual(moved.board.atlas.actors,[{i:0,cell:40}]);
  assert.equal(moved.scene.spots[0].label,'HIDDEN_SIGN');
  assert.equal(moved.scene.npcs[0].look,'HIDDEN_LOOK');assert.equal(moved.scene.npcs.length,1);
  await assert.rejects(change(peer,'npc',{i:0,text:'其他人'}),/LINK_TABLE_HOST/);
  const dialogue=await step(gm,'npc',{i:0,text:'請看橋下。'});
  assert.equal(dialogue.history.at(-1).entry.name,cast[1].name);
  assert.doesNotMatch(JSON.stringify(moved),/FUTURE_|HIDDEN_RESULT|VAULT_ONLY/);
  clean(await peer.rpc('save',game,saved));
  await assert.rejects(change(gm,'move',move(40)),/LINK_TABLE_MOVE/);
  await step(gm,'spot',{seat:1,i:0});
  assert.equal((await state(peer)).scene.spots[0].used,true);
  await assert.rejects(change(gm,'chart',{...secret,tiles:replace(secret.tiles,39,'x')}),/LINK_TABLE_RULE/);
  console.log('PASS migration twice, retention, host gate, private layers, snapshots, AI player redaction, exploration');

  const wall={...secret,tiles:replace(secret.tiles,40,'p'),seen:'1'.repeat(96)};
  wall.tiles=replace(wall.tiles,27,'x');
  wall.tiles=replace(wall.tiles,26,'w');
  wall.tiles=replace(wall.tiles,28,'x');
  wall.tiles=replace(wall.tiles,38,'r');
  wall.tiles=replace(wall.tiles,41,'r');
  await step(gm,'chart',wall);
  await assert.rejects(change(gm,'spot',{seat:1,i:1}),/LINK_TABLE_RULE/);
  await assert.rejects(change(gm,'move',move(15)),/LINK_TABLE_MOVE/);
  await assert.rejects(change(gm,'move',move(27)),/LINK_TABLE_MOVE/);
  await assert.rejects(change(gm,'move',move(26)),/LINK_TABLE_MOVE/);
  await assert.rejects(change(gm,'move',move(43)),/LINK_TABLE_MOVE/);
  await assert.rejects(change(gm,'move',move(35)),/LINK_TABLE_MOVE/);
  await assert.rejects(change(gm,'move',{...move(37),cost:1}),/LINK_TABLE_INPUT/);
  const path=await step(gm,'move',move(36));
  assert.equal(pos(path.cards[0]),36);
  await step(gm,'pass',{seat:1});
  await step(gm,'marker',{x:9,y:7});
  const mist=await step(gm,'chart',secret);
  assert.equal(mist.board.marker,undefined);
  assert.equal(mist.board.atlas.tiles[47],'?'); // no wrapping between rows
  assert.equal(mist.board.atlas.tiles[35],'?');
  const next=layer(two);next.tiles=replace(next.tiles,36,'w');
  const future=await step(gm,'chart',next);
  assert.deepEqual(future.board,mist.board);
  assert.doesNotMatch(JSON.stringify(future),/FUTURE_ROOM|FUTURE_SIGN|FUTURE_ACTOR/);
  const arrival=await step(gm,'travel',{i:0});
  assert.equal(arrival.scene.name,'FUTURE_ROOM');
  assert.equal(pos(arrival.cards[0]),24); // A blocked landing uses the nearest free square.
  assert.equal(arrival.board.atlas.tiles[36],'w');
  assert.equal(arrival.board.atlas.tiles[24],'p');
  const before=rev;
  await pg.query(sql);assert.equal((await state()).rev,before);
  assert.equal((await gm.rpc('director',game)).charts[one.id].tiles,secret.tiles);
  const legacy=await step(gm,'chart',{scene:two.id,reset:true,confirm:true});
  assert.equal(legacy.board.atlas,undefined);
  assert.equal(legacy.scene.spots.length,two.spots.length);
  await step(gm,'move',move(27));
  await step(gm,'finish',{text:'平安抵達'});
  await assert.rejects(change(gm,'chart',next),/LINK_TABLE_PHASE/);
  const log=await query("select entry,model_ok from warmth_table_private.ledger where game=$1 and op='chart'",[game]);
  assert(log.length>=5&&log.every(x=>!x.model_ok&&!Object.keys(x.entry).length));
  console.log('PASS route cost, marker, no wrapped rows, scene arrival, reset, replay, finished-game immutability');

  // The second player stands directly on the route. The shortest legal
  // detour takes four points, or five if a slope blocks each approach.
  const other=(await gm.rpc('create',uuid(),'群島繪測','warmth',story)).game;
  let seq2=1;
  const act=(op,data={})=>gm.rpc('change',other,seq2,uuid(),op,data);
  const send=async(op,data={})=>{assert.equal((await act(op,data)).rev,++seq2);};
  await send('card',card);
  await send('card',{...card,name:'同伴',ai:false});
  await send('start');
  const rough={...layer(),seen:'1'.repeat(96)};
  rough.tiles=replace(replace(rough.tiles,27,'r'),51,'r');
  await send('chart',rough);
  await assert.rejects(act('move',move(39)),/LINK_TABLE_MOVE/);
  await assert.rejects(act('move',move(40)),/LINK_TABLE_MOVE/);
  const publish=async chart=>{
    const g=await gm.rpc('state',other,null);
    const draft=new ChartDraft(await gm.rpc('director',other));
    draft.select(0);draft.push(chart);
    const prediction=draft.review(g);
    assert.equal(prediction.reason,'');
    draft.step('mapReview','',g);await send('chart',draft.payload(g));
    const next=await gm.rpc('state',other,null);
    assert.equal(next.board.atlas.tiles,[...chart.tiles].map((k,i)=>prediction.seen[i]==='1'?k:'?').join(''));
    assert.deepEqual(next.scene.spots.map(p=>p.i),prediction.spots.filter(p=>p.visible).map(p=>p.i));
    assert.deepEqual(next.scene.npcs.map(p=>p.name),prediction.actors.filter(p=>p.visible).map(p=>p.name));
    return next;
  };
  // Deterministic mixed boards with rough, impassable, hidden and occupied
  // squares. Compare every destination, including the start and row edges.
  let value=118;
  const nextInt=n=>{value=value*16807%2147483647;return value%n;};
  let legal=0,compared=0;
  for(let i=0;i<20;i++){
    const candidate={...layer(),actors:[7,83],spots:[71,-1,88]};
    const pattern=i%2?'pppprrxbw':'pppppppppbr';
    candidate.tiles=Array.from({length:96},(_,j)=>[7,38,39,71,83,88].includes(j)?'p':pattern[nextInt(pattern.length)]).join('');
    candidate.seen=Array.from({length:96},()=>nextInt(6)>0?'1':'0').join('');
    const g=await publish(candidate),from=pos(g.cards[0]),planned=routes(g,g.cards[0]);
    const costs=await query('select n,warmth_table_private.atlas_cost(g,$2,n) cost from warmth_table_private.games g cross join generate_series(0,95) n where g.id=$1',[other,from]);
    assert.equal(costs.length,96);
    for(const {n,cost} of costs){
      const route=planned.get(n);compared++;
      assert.equal(route?.cost??null,cost,'map '+i+', destination '+n);
      if(!route)continue;
      legal++;
      let last=from,spent=0;
      for(const at of route.path){
        assert(neighbors(last).includes(at));assert(!g.cards.some(p=>pos(p)===at));
        spent+=weight(g.board.atlas.tiles[at]);last=at;
      }
      assert.equal(last,n);assert.equal(cost,spent);assert(spent<=4);
    }
  }
  assert(legal>100);
  rough.tiles=replace(rough.tiles,27,'b');
  await send('chart',rough);
  await send('move',move(40));
  assert.equal(pos((await gm.rpc('state',other,null)).cards[0]),40);
  console.log('PASS editor and server agree for',compared,'targets including',legal,'verified paths, occupied detours and bridges');
});
