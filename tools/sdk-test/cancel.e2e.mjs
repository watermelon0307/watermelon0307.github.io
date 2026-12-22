// Three separate logins to the same disposable author. Stop at a pending
// release. A lost or expired transfer must never publish an application.
import assert from 'node:assert/strict';
import {running} from '../link-test/isolated.mjs';
import {ops} from '../link-test/market-review.mjs';
import {open,checkLayout,prepare,publish,users,pkg} from './shelf.mjs';

const shots=process.env.HANDOFF_SHOTS;
const requests=(u,k)=>u.log.filter(([op])=>op===k).length;
async function station(u){
  await u.tap('shelf');await u.tap('sdk-toggle');await u.tap('sdk-key');
  await u.btn('sdk-key-refresh').waitFor();await checkLayout(u,'#sheet');
}
async function offer(u){
  await u.btn('sdk-key-request').waitFor();
  await u.el('#key-accept').check();
  await u.tap('sdk-key-request');
  await u.el('[data-code]').waitFor();
  return u.el('[data-code]').innerText();
}
async function cancel(u){
  const count=requests(u,'handoff');
  await u.tap('sdk-key-cancel');await u.btn('sdk-key-decline').waitFor();
  assert.equal(requests(u,'handoff'),count);
  await u.tap('sdk-key-decline');await u.el('.exchange').waitFor();
  assert.match(await u.el('.exchange').innerText(),/已取消換機/);
  assert.equal(requests(u,'handoff'),count+1);
}
async function approve(u,code){
  await u.el('#key-code').fill(code);
  await u.el('#key-accept').check();
  await u.tap('sdk-key-approval');
}
try{
  const a=await open('桐雨',390);
  const b=await open('桐雨',768,a);
  const c=await open('桐雨',1280,a);
  await a.upload(pkg);await prepare(a);
  const first=await publish(a);
  await station(b);
  const old=await offer(b);
  if(shots)await b.p.screenshot({path:shots+'/pending-768.png'});
  await a.tap('sdk-key');await a.el('#key-code').waitFor();
  await station(c);
  if(shots)await c.p.screenshot({path:shots+'/another-1280.png'});
  assert.equal(await c.el('[data-code],#key-code,#key-accept').count(),0);
  assert.equal(await c.btn('sdk-key-approval').count(),0);
  assert.equal(await c.btn('sdk-key-activation').count(),0);
  await cancel(c);
  // The original session was reviewing the now-cancelled request.
  await approve(a,old);await a.el('#problem:not([hidden])').waitFor();
  assert.match(await a.el('#problem').innerText(),/重新整理/);
  assert.equal(requests(a,'handoff'),0);
  await b.tap('sdk-key-refresh');
  const next=await offer(b);
  assert.notEqual(next,old);
  await a.tap('sdk-key-refresh');await a.el('#key-code').waitFor();
  await approve(a,old);await a.el('#problem:not([hidden])').waitFor();
  assert.match(await a.el('#problem').innerText(),/十二碼/);
  assert.equal(requests(a,'handoff'),0);
  await approve(a,next);await a.btn('sdk-key-cancel').waitFor();
  assert.equal(requests(a,'handoff'),1);
  await b.tap('sdk-key-refresh');await b.btn('sdk-key-activation').waitFor();
  await cancel(b);
  await b.btn('sdk-key-request').waitFor();
  assert.equal(await b.btn('sdk-key-activation').count(),0);
  assert.equal((await ops('get',{p_id:Number(first.id)})).status,'pending');
  assert.equal(users.reduce((n,u)=>n+requests(u,'submit'),0),1);
  assert.deepEqual(users.map(u=>u.errors),[0,0,0]);
  console.log('Cancellation from another profile, stale approval, replacement offer, old code and cancellation after approval passed.');
}catch(e){
  for(const u of users)console.log('sdk',JSON.stringify(u.log.slice(-12)),u.errors,
    await u.el('#problem').innerText({timeout:600}).catch(()=>'closed'));
  throw e;
}finally{await Promise.all(running.map(b=>b.close().catch(()=>{})));}
