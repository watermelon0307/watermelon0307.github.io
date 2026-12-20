// Isolated PostgreSQL only. Run with tools/quill-test/db.mjs and the production cut-list codec.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {desk,offer,act,state,uuid,lookup,history,list,note,script} from './db.mjs';
import {normalize,create,frame} from '../../os/quill/reel-model.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const migration=sql('20270207_warmth_studio_cut');
const movie={kind:'video',hash:'a'.repeat(64),ticks:25,bytes:400};
const sound={kind:'audio',hash:'b'.repeat(64),ticks:48,bytes:670};
const photo={kind:'photo',hash:'c'.repeat(64),ticks:3000,bytes:830};
const cut=normalize({...create('窗邊的影子'),clips:[frame(null,'只有紙船'),frame(movie,'午後'),frame(sound),frame(photo)],
  music:{media:sound,start:5,offset:0,volume:40}});
const privateData=x=>assert.doesNotMatch(JSON.stringify(x),/窗邊的影子|只有紙船|aaaaa{10}|bbbb{12}|"proposal"|"plan"/);
await desk(async({a,b,a2,b2,c,pg,query})=>{
  await pg.query(sql('20270129_warmth_stage_cues'));
  await pg.query(sql('20270201_warmth_studio_takes'));
  let {id}=await offer(a,b,note());
  const legacy=await state(b,id);
  await pg.query(migration);await pg.query(migration);
  assert.deepEqual(await state(b,id),legacy);
  const count=async()=>Number((await query('select count(*) n from warmth_studio_private.cuts'))[0].n);
  await assert.rejects(a.c.query('select * from warmth_studio_private.cuts'),/permission denied/);
  let tick=1,token=null;
  const read=(z,known=null,n=tick,pid=z.pid)=>z.call('studio_cut_view',id,pid,n,known);
  const command=(z,op,body={},args={})=>z.call('studio_cut',id,args.me??z.pid,args.key??uuid(),args.n??tick,
    op,args.yes??true,Object.hasOwn(args,'tag')?args.tag:token,body);
  const go=async(...args)=>{
    const r=await command(...args);
    privateData(r);assert(!r.duplicate);assert.equal(r.tick,++tick);assert.equal(r.revision,1);
    const view=await read(a);
    assert.notEqual(token,view.token);
    token=view.token;
    return view;
  };
  await assert.rejects(read(b),/ACCESS/);
  await assert.rejects(command(a,'grant'),/ACCESS/);
  await act(b,id,1,'join');tick++;
  assert.equal((await read(a)).token,null);
  await assert.rejects(read(c),/ACCESS/);
  await assert.rejects(command(c,'grant'),/ACCESS/);
  await assert.rejects(read(b,null,tick,a.pid),/ACCESS/);
  await assert.rejects(command(a,'grant',{},{yes:false}),/CONFIRM/);
  await assert.rejects(command(a,'grant',{},{me:b.pid}),/CONFIRM/);
  await assert.rejects(command(a,'grant',{invite:true}),/INPUT/);
  const request=await go(a,'grant');
  assert(request.own&&!request.peer);assert.equal(request.version,0);
  const span=Date.parse(request.until)-Date.parse(request.now);
  assert(span>86000000&&span<=86400000);
  await assert.rejects(command(a,'grant'),/OPTIN/);
  await assert.rejects(command(a,'submit',cut),/OPTIN/);
  const invite=await read(b);
  assert(invite.peer&&!invite.own);
  const room=await go(b,'grant');
  assert.equal(room.until,request.until);assert(room.own&&room.peer);
  const same=await read(b,token);
  assert(same.same);privateData(same);
  await assert.rejects(read(b,null,tick-1),/CHANGED/);
  await assert.rejects(command(b,'submit',cut,{tag:invite.token}),/CHANGED/);
  assert.equal((await state(a,id)).samples.mode,'off');
  console.log('PASS opt-in, private reads, migration twice over an existing manuscript, account and tap confirmation');

  const cases=[
    o=>o.clips=[],o=>o.clips=Array(49).fill(frame(null,'好')),o=>o.format='v1',o=>o.path='demo',
    o=>o.music.src='track',o=>o.music.media=movie,o=>o.music.offset=46,o=>o.music.start=2998,
    o=>o.music.volume=101,o=>delete o.music,o=>delete o.clips[2].fade,o=>delete o.clips[1].media,
    o=>o.clips[0].from=1,o=>o.clips[0].fade=16,o=>o.clips[1].to=26,o=>o.clips[1].volume='30',
    o=>o.clips[1].media.hash='ABC',o=>o.clips[1].media.bytes=67108865,o=>o.clips[1].media.url='file:',
    o=>o.clips[2].media.ticks=49,o=>o.clips[2].to=2,o=>o.clips[3].media.ticks=5,o=>o.clips[3].media.bytes=12582913,
    o=>o.clips[1].from=4.5,o=>o.clips[1].to=null,o=>o.clips[3].volume=5,o=>o.clips[3].to=3000,
    o=>o.canvas='any',o=>o.palette='red',o=>o.clips[0].caption='',o=>o.clips[1].caption='https://example.invalid/',
    o=>o.clips[0].caption='x\n換行',o=>o.clips[3].caption=' data:text/plain',o=>o.title='注意\u2029分隔',
    o=>o.title='有空格\u00a0',o=>o.title='很'.repeat(49),o=>o.title='Aa\u0301',o=>o.title='file:abc',
    o=>o.clips=Array.from('abcd',ch=>frame({...movie,hash:ch.repeat(64),bytes:67108864}))
  ];
  for(const mutate of cases){
    const bad=JSON.parse(JSON.stringify(cut));
    mutate(bad);
    await assert.rejects(command(a,'submit',bad),/LINK_(STUDIO_CUT|FESTIVAL_SCRIPT|SAFETY)/,String(mutate));
  }
  // Invalid input can neither consume the accepted version nor move the review token.
  assert((await read(b,token)).same);
  console.log('PASS',cases.length,'untrusted lists rejected, zero changes');

  const key=uuid(),base={key,n:tick,tag:token};
  const pending=await go(a,'submit',cut,base);
  assert.deepEqual(pending.proposal,cut);assert.equal(pending.mine,true);
  assert.equal((await read(b2)).mine,false);
  assert((await command(a2,'submit',cut,base)).duplicate);
  await assert.rejects(command(a2,'submit',{...cut,title:'晚風'},base),/REQUEST/);
  await assert.rejects(command(a,'approve'),/REVIEW/);
  await assert.rejects(command(a2,'reject'),/REVIEW/);
  await assert.rejects(command(b,'withdraw'),/REVIEW/);
  await assert.rejects(command(b,'submit',cut),/CHANGED/);
  for(const projection of [await state(a,id),await history(b,id),await list(a),await lookup(a2,key)])privateData(projection);
  const draftTag=token;
  await go(a2,'withdraw');
  await go(a,'submit',cut);
  await assert.rejects(command(b,'approve',{},{tag:draftTag}),/CHANGED/);
  const result=await Promise.allSettled([command(b,'approve'),command(b2,'approve')]);
  assert.equal(result.filter(x=>x.status==='fulfilled').length,1);
  assert.match(result.find(x=>x.status==='rejected').reason.message,/CHANGED/);
  tick++;
  const current=await read(b);
  token=current.token;
  assert.equal(current.version,1);assert.deepEqual(current.plan,cut);assert.equal(current.proposal,null);
  await assert.rejects(command(a,'submit',cut),/CHANGED/);
  const v2={...cut,title:'第二天'};
  await go(b,'submit',v2);
  const declined=await go(a,'reject');assert.equal(declined.version,1);assert.deepEqual(declined.plan,cut);
  await go(b,'submit',v2);
  const adopted=await go(a,'approve');assert.equal(adopted.version,2);assert.deepEqual(adopted.plan,v2);
  await pg.query(migration);
  assert.deepEqual((await read(b2)).plan,v2);
  console.log('PASS retry receipts, cross-tab race, stale review, reject, withdraw, two versions and migration reapply');

  const old=token;
  await pg.query("update warmth_studio_private.cuts set until_at=now()-interval '1 second'");
  const expired=await read(b,token);
  assert.equal(expired.token,null);privateData(expired);
  await assert.rejects(command(a,'submit',cut),/CHANGED/);
  await assert.rejects(command(b,'grant'),/CHANGED/);
  token=null;
  await go(b,'grant');await go(a,'grant');
  await assert.rejects(command(a,'submit',cut,{tag:old}),/CHANGED/);
  assert.equal((await read(b)).version,0);
  await go(a,'submit',cut);
  await go(b,'revoke');
  assert.equal(await count(),0);
  const replay=await command(a,'submit',cut,base);
  assert(replay.duplicate);privateData(replay);assert.equal(await count(),0);
  await go(b,'grant');
  // Recipient can explicitly decline before accepting.
  await go(a,'revoke');
  await go(a,'grant');await go(b,'grant');
  const full={...create('回聲'),clips:Array(48).fill(frame({...movie,bytes:67108864},'🍃'.repeat(80)))};
  const largest=await go(b,'submit',full);
  assert.deepEqual(normalize(largest.proposal),full);
  await go(a,'approve');
  await pg.query('update public.warmth_link_friends set messages_on=false where user_id=$1',[a.pid]);
  await assert.rejects(read(b),/ACCESS/);
  await assert.rejects(command(a,'submit',cut),/ACCESS/);
  assert.equal(await count(),0);
  await pg.query('update public.warmth_link_friends set messages_on=true where user_id=$1',[a.pid]);
  assert.equal((await read(b,token)).token,null);token=null;
  await go(b,'grant');await go(a,'grant');await go(b,'submit',cut);
  await act(a,id,tick,'close');
  assert.equal(await count(),0);
  await assert.rejects(read(b),/ACCESS/);
  id=(await offer(a,b,script())).id;await act(b,id,1,'join');tick=2;token=null;
  await go(a,'grant');await go(b,'grant');await go(a,'submit',cut);
  await pg.query('insert into public.warmth_link_blocks (user_id,blocked_id) values($1,$2)',[b.pid,a.pid]);
  await assert.rejects(command(b,'approve'),/ACCESS/);
  await assert.rejects(read(a),/ACCESS/);
  assert.equal(await count(),0);
  console.log('PASS expired and withdrawn grants, no resurrection, 48 scenes, privacy settings, closure and block');
});

await desk(async({a,b,pg,query})=>{
  await pg.query(sql('20270201_warmth_studio_takes'));await pg.query(migration);
  const {id}=await offer(a,b,note());await act(b,id,1,'join');
  const read=async z=>z.call('studio_cut_view',id,z.pid,(await state(z,id)).tick,null);
  const go=async(z,op,body={})=>{
    const view=await read(z);
    return z.call('studio_cut',id,z.pid,uuid(),view.tick,op,true,view.token,body);
  };
  await pg.query("update warmth_studio_private.projects set updated_at=now()-interval '29 days 23 hours' where id=$1",[id]);
  await go(a,'grant');
  const short=await read(a);
  assert(Date.parse(short.until)-Date.parse(short.now)<=3600000);
  await go(b,'grant');await go(a,'submit',cut);
  // A separate sample permission affects the desk tick, never promotes a cut.
  const pending=await read(b);
  await a.call('studio_sample',id,a.pid,uuid(),pending.tick,'grant',true,null,{mode:'audio'},'');
  await assert.rejects(b.call('studio_cut',id,b.pid,uuid(),pending.tick,'approve',true,pending.token,{}),/CHANGED/);
  const fresh=await read(b);
  assert.deepEqual(fresh.proposal,cut);assert.equal(fresh.plan,null);
  await go(b,'approve');
  await go(b,'revoke');assert.equal((await state(a,id)).samples.own,'audio');
  for(let i=0;i<9;i++){
    await go(a,'grant');
    await go(a,'revoke');
  }
  await assert.rejects(go(a,'grant'),/LINK_RATE/);
  await go(b,'grant');
  await pg.query('delete from public.warmth_link_friends where user_id=$1',[a.pid]);
  assert.equal((await query('select * from warmth_studio_private.cuts')).length,0);
  await assert.rejects(read(a),/ACCESS/);
  console.log('PASS unrelated desk update invalidates review, separate permissions, rate limit and unfriend');
});
