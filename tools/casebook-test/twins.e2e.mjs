// Three local GoTrue identities. Duplicate display names, group lookalikes
// and a changed alias after review must never write to the wrong room.
import assert from 'node:assert/strict';
import {account,openPeer,running} from '../link-test/isolated.mjs';
try{
  const [a,b,c]=await Promise.all(['沙丘','白鴿','白鴿'].map(account));
  for(const person of [b,c]){
    await a.rpc('request',{p_code:person.me.code});
    const {incoming}=await person.rpc('requests');
    await person.rpc('respond',{p_id:incoming[0].id,p_accept:true});
    await a.rpc('group_create',{p_name:person===b?'海岸１２':'海 岸12',p_ids:[person.me.id]});
  }
  const p=await openPeer(a,390),calls=[];
  p.on('request',r=>{
    const m=r.url().match(/\/rpc\/warmth_link_casebook_(\w+)$/);
    if(m&&r.method()==='POST')calls.push(m[1]);
  });
  await p.evaluate(()=>WarmthOS.nav('Casebook.html',{}));
  const f=p.frameLocator('.wos-win.top.ready[data-page="Casebook"] iframe');
  const choose=f.locator('#sheet button[data-act=choose]'),warning=f.locator('#warning');
  const ready=()=>f.locator('#cases[aria-busy=false]').waitFor({timeout:12300});
  async function tap(action,index=0){
    await ready();await f.locator('[data-act="'+action+'"]').nth(index).tap();await ready();
  }
  await tap('story');await tap('peers');await tap('dismiss');
  assert.deepEqual(calls,[]);
  await tap('story');await tap('peers');await tap('connect');
  assert.equal(await choose.count(),4);
  for(let n=0;n<4;n++){
    await tap('choose',n);
    await warning.waitFor();
    assert.match(await warning.textContent(),/相同名稱|重名|Duplicate/);
    assert.equal(await f.locator('#sheet [data-act=send]').count(),0);
  }
  await tap('dismiss');
  const rename=p_remark=>a.rpc('remark',{p_friend:b.me.id,p_remark});
  await rename('白鴿一號');
  await tap('story');await tap('peers');
  await choose.filter({hasText:'一號'}).tap();
  await f.locator('#sheet [data-act=send]').waitFor();
  await rename('');
  await tap('send');await warning.waitFor();
  assert(!calls.includes('offer'));
  assert.deepEqual((await b.rpc('casebook_list')).items,[]);
  assert.deepEqual((await c.rpc('casebook_list')).items,[]);
  await rename('白鴿二號');
  await tap('peers');await choose.filter({hasText:'二號'}).tap();
  await tap('send');await f.locator('[data-rev="1"]').waitFor();
  assert.equal(calls.filter(k=>k==='offer').length,1);
  assert.equal((await b.rpc('casebook_list')).items.length,1);
  assert.equal((await c.rpc('casebook_list')).items.length,0);
  assert.equal(a.errors,0);
  console.log('Duplicate friends and normalized group names refused, changed alias required a new review. Only the selected user received a card.');
}finally{await Promise.allSettled(running.map(b=>b.close()));}
