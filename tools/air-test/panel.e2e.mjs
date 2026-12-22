// Only the local text desk. Real Auth, RPC, Realtime and independent sessions.
import {running,account} from '../link-test/isolated.mjs';
import {peers,open,friend,inspect,note} from './desk-web.mjs';
import assert from 'node:assert/strict';

async function run(){
  const host=await account('松露'),a=await account('遠方'),b=await account('溪谷'),
    c=await account('遠方'),listener=await account('榕樹');
  const writers=[a,b,c],guests=[...writers,listener];
  for(const u of guests)await friend(host,u);
  const {room}=await host.rpc('group_create',{p_name:'城市採集隊',p_ids:guests.map(u=>u.me.id)});
  const title='清晨的車站';
  const {id}=await host.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const read=u=>u.rpc('air_state',{p_show:id});
  await open(host,390);await open(a,320);await open(b,920);await open(c,412);
  for(const u of peers)await u.q('.slot').filter({hasText:title}).tap();
  await host.tap('open');await host.tap('yes');
  for(const u of peers)await u.q('#comment').waitFor();
  for(const [i,u] of writers.entries()){
    await host.tap('panel');
    assert.equal(await host.q('[data-act=desk-offer]').count(),guests.length-i);
    if(!i)await inspect(host,'panel-choose');
    await host.tap('desk-offer',u.me.id);
    const confirmation=await host.q('#body').textContent();
    assert(confirmation.includes(u.me.id.slice(-6)));
    assert(confirmation.includes('三位搭檔'));
    await host.tap('yes');
    await u.b('desk-accept',u.me.id).waitFor();
    assert.equal(await u.q('.duet').count(),1);
    assert.equal(await u.b('cast').count(),0);
    assert.equal(await u.b('panel').count(),0);
    assert.deepEqual((await read(listener)).duet,{v:1});
    if(!i)await inspect(u,'panel-consent');
  }
  assert.equal(await host.b('panel').count(),0);
  assert.equal(await host.b('desk').count(),0);
  assert.equal(await host.q('.duet').count(),3);
  await inspect(host,'panel-pending');
  for(const u of writers){
    await u.tap('desk-accept',u.me.id);
    assert((await u.q('#body').textContent()).includes('三位搭檔'));
  }
  await Promise.all(writers.map(u=>u.tap('yes')));
  for(const u of writers){
    await u.b('cast').waitFor();
    await u.q('.duet').nth(2).waitFor();
    assert.equal(await u.q('[data-act=desk-close]').count(),1);
    assert.equal(await u.b('roster').count(),0);
    assert.equal(await u.b('end').count(),0);
    assert.equal((await read(u)).duet.seats.filter(d=>d.ticket).length,1);
  }
  assert((await read(listener)).duet.seats.every(d=>!d.ticket&&d.active));
  await inspect(a,'panel-accepted');await inspect(host,'panel-three');
  const lines=['第一站，榕樹下。','第二站，圖書館。','第三站，老街。'];
  const privateText='尚未發出的文字';
  await host.q('#comment textarea').fill(privateText);
  await Promise.all(writers.map((u,i)=>note(u,lines[i])));
  for(const line of lines)await host.q('#feed').getByText(line,{exact:true}).waitFor();
  assert.equal(await host.q('#comment textarea').inputValue(),privateText);
  const history=await read(listener);
  assert(!JSON.stringify(history).includes(privateText));
  assert.equal(history.feed[0].kind,'open');
  assert.equal(history.feed.length,4);
  assert.equal(history.feed.filter(p=>p.cohost).length,3);
  for(const [i,u] of writers.entries()){
    const line=history.feed.find(p=>p.text===lines[i]);
    assert(line.cohost&&line.author===u.me.id);
    await inspect(u,'panel-posted-'+i);
  }
  console.log('Three simultaneous accepted text submissions and one unsent private input. Two writers have the same name.');
  await host.tap('desk-close',c.me.id);
  const confirm=await host.q('#body').textContent();
  assert(confirm.includes(c.me.id.slice(-6))&&!confirm.includes(a.me.id.slice(-6)));
  await host.tap('yes');
  await c.b('cast').waitFor({state:'hidden'});
  await c.q('#comment select [value=note]').waitFor({state:'detached'});
  await host.b('panel').waitFor();
  assert.equal(await a.b('cast').count(),1);
  await host.tap('panel');
  assert.equal(await host.q('[data-act=desk-offer]').count(),1);
  assert.equal(await host.b('desk-offer',listener.me.id).count(),1);
  await host.tap('close');
  await b.tap('desk-close',b.me.id);await b.tap('yes');
  await b.b('cast').waitFor({state:'hidden'});
  await note(a,'榕樹下再見。');
  await c.q('#feed').getByText('榕樹下再見。').waitFor();
  assert.deepEqual((await read(listener)).duet.seats.map(row=>row.id),[a.me.id]);
  await host.tap('end');await host.tap('yes');
  for(const u of writers)await u.b('replay').waitFor();
  assert.equal((await read(listener)).feed.filter(e=>e.cohost).length,4);
  assert(peers.every(u=>!u.errors));
  console.log('Host selected the intended namesake. Independent withdrawal and replay passed.');
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-330)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
