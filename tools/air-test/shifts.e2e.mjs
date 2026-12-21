// Three real accounts on an isolated loopback Link instance. No device
// permissions. Establish two opt-ins before booking a separate programme.
import assert from 'node:assert/strict';
import {running,account} from '../link-test/isolated.mjs';
import {peers,open,friend,inspect,note} from './desk-web.mjs';

async function run(){
  const width=Number(process.env.AIR_WIDTH||390);
  const h=await account('梨樹'),a=await account('遠山'),b=await account('遠山');
  for(const u of [b,a])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'採聲社',p_ids:[b.me.id,a.me.id]});
  const create=(name,time=null)=>h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:name,p_mode:'radio',p_due:time});
  const state=(u,show)=>u.rpc('air_state',{p_show:show.id});
  const first=await create('海邊採集');
  const control=async op=>h.rpc('air_action',{p_show:first.id,p_act:op,p_nonce:crypto.randomUUID(),
    p_edition:(await state(h,first)).edition,p_body:{}});
  await control('open');
  for(const p of [b,a]){
    const request=(u,op)=>({p_show:first.id,p_nonce:crypto.randomUUID(),p_me:u.me.id,p_peer:p.me.id,p_op:op});
    const desk=async(u,op,ticket=null)=>u.rpc('air_duet',{...request(u,op),p_body:{},p_ticket:ticket,
      p_edition:(await state(u,first)).edition});
    await desk(h,'panel');
    const ticket=(await state(p,first)).duet.seats.find(v=>v.id===p.me.id).ticket;
    await desk(p,'accept',ticket);
    await p.rpc('air_crew',{...request(p,'ask'),p_key:ticket});
    const invitation=(await state(h,first)).crew.pairs.find(v=>v.id===p.me.id);
    await h.rpc('air_crew',{...request(h,'keep'),p_key:invitation.key});
  }
  await control('end');
  const title='雨聲旅行',due=new Date(Date.now()+3600000).toISOString();
  const show=await create(title,due);
  const read=u=>state(u,show);
  const slot=u=>u.q('.slot').filter({hasText:title});
  await open(h,width);await open(a,width===390?320:390);await open(b,780);
  await slot(h).tap();
  await h.tap('shifts');
  const other=await read(b);
  assert.equal(await a.q('.shiftHint').count(),0);
  const request=async p=>{
    const key=(await read(h)).shifts.pairs.find(v=>v.id===p.me.id).key;
    await h.tap('shift-ask',key);
    const prompt=await h.q('#body').innerText();
    assert(prompt.includes(p.me.id.slice(-6))&&prompt.includes(title));
    await h.tap('yes');
  };
  await inspect(h,'shifts-crew-'+width);
  await request(a);
  await slot(a).locator('.shiftHint').filter({hasText:'排班待回覆'}).waitFor({timeout:24500});
  await inspect(a,'shifts-list-'+width);
  assert.equal((await read(b)).cursor,other.cursor);
  assert.equal(await slot(b).locator('.shiftHint').count(),0);
  await slot(a).tap();
  await a.tap('shifts');
  await inspect(a,'shifts-answer-'+width);
  await a.tap('shift-yes');
  const summary=await a.q('#body').innerText();
  assert(summary.includes(h.me.id.slice(-6))&&!summary.includes(b.me.id.slice(-6)));
  const receipts=[];
  await a.ctx.route('**/rpc/warmth_link_air_shift',async route=>{
    receipts.push(route.request().postDataJSON());
    if(receipts.length===1){
      const response=await route.fetch();assert(response.ok());await route.abort();
    }else await route.continue();
  });
  await a.tap('yes');
  await a.b('retry').waitFor();await a.tap('retry');
  assert.equal(receipts.length,2);assert.deepEqual(receipts[0],receipts[1]);
  assert.equal(receipts[0].p_op,'yes');
  await a.tap('shifts');await a.b('shift-withdraw').waitFor();
  await a.tap('shift-withdraw');await a.tap('close');
  assert.equal((await read(a)).shifts.pairs[0].stage,'ready');
  assert.equal((await read(b)).cursor,other.cursor);
  await h.tap('shifts');
  await h.q('.crewBadge').filter({hasText:'已答應排班'}).waitFor({timeout:24500});
  await inspect(h,'shifts-ready-'+width);
  await request(b);
  await slot(b).locator('.shiftHint').waitFor({timeout:24500});
  await slot(b).tap();await b.tap('shifts');await b.tap('shift-yes');
  await b.b('yes').waitFor();
  await h.tap('shifts');
  const key=(await read(h)).shifts.pairs.find(v=>v.id===b.me.id).key;
  await h.tap('shift-cancel',key);await h.tap('yes');
  await b.b('yes').waitFor({state:'detached',timeout:24500});
  assert.equal(await b.b('shifts').count(),0);
  await h.tap('shifts');
  await h.q('.crewBadge').filter({hasText:'排班已結束'}).waitFor();
  assert.equal(await h.b('shift-ask').count(),0);
  await h.tap('close');await h.tap('open');await h.tap('yes');
  for(const p of peers)await p.q('#comment').waitFor({timeout:24500});
  assert.equal(await a.q('#comment option[value=note]').count(),0);
  assert.equal(await a.b('desk-accept').count(),0);
  assert.equal(await b.b('shifts').count(),0);
  await h.tap('panel');
  const top=h.q('#body .member').first();
  assert.equal(await top.locator('button').getAttribute('data-id'),a.me.id);
  assert.match(await top.innerText(),/已答應排班/);
  await inspect(h,'shifts-air-'+width);
  await h.tap('desk-offer',a.me.id);await h.tap('yes');
  await a.tap('desk-accept');await a.tap('yes');
  await a.b('crewDrop').waitFor();
  await note(a,'雨滴落在葉尖，聽得見嗎？');
  await b.q('#feed').filter({hasText:'雨滴落在葉尖'}).waitFor();
  await h.tap('end');await h.tap('yes');
  assert(!(await read(h)).shifts);
  assert(peers.every(u=>!u.errors));
  console.log('Private availability, same names, lost confirmation and cancellation, stale sheet disappears, fresh seats',width);
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-400)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
