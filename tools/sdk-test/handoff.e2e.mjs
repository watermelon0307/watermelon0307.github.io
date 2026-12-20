// Two independent logins and a reader. Only run with a disposable local
// Supabase stack, the real Edge handler and the operator console.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {running,sleep} from '../link-test/isolated.mjs';
import {moderate} from '../link-test/market-review.mjs';
import S from '../../yw-release.js';
import {open,checkLayout,edge,endpoint,prepare,publish,approve,users,pkg} from './shelf.mjs';
const shots=process.env.HANDOFF_SHOTS;
const v2={...pkg,sdk:{...pkg.sdk,version:'1.1.0'}};
const current=u=>u.main.evaluate(()=>YWApps.list()[0]);
const key=k=>'sdk-key-'+k;
const one=(u,id)=>u.el('[data-edition="'+id+'"] [data-do=sdk-get]');
const consent=async(u,k)=>{
  const button=u.btn(key(k));
  await button.waitFor();
  assert(await button.isDisabled());
  await u.el('#key-accept').check();
  assert(await button.isEnabled());
};
const problem=async(u,re)=>{
  const alert=u.el('#problem:not([hidden])');
  await alert.waitFor();
  assert.match(await alert.innerText(),re);
};
async function layout(u,name){
  await checkLayout(u,'#sheet');
  if(shots){
    await u.el('#sheet').evaluate(e=>{e.scrollTop=e.scrollHeight;});
    await u.p.screenshot({path:shots+'/'+name+'.png'});
  }
}
async function interrupt(u,action){
  // Drop the actual HTTP response only after the service acknowledges the write.
  const url=endpoint+'handoff';
  let calls=0;
  async function cut(route){
    if(route.request().method()!=='POST')return route.continue();
    const r=await route.fetch({maxRedirects:0});
    const body=await r.json();
    assert.equal(r.status(),200,body?.code);
    assert.equal(body.state,action);
    assert.equal(body.duplicate,false);
    calls++;
    return route.abort('connectionreset');
  }
  await u.p.route(url,cut);
  try{
    await u.tap(key(action));
    await problem(u,/重新整理/);
    assert.equal(calls,1);
  }finally{await u.p.unroute(url,cut);}
  await u.tap(key('refresh'));
}
try{
  const a=await open('雲杉',432);
  const b=await open('雲杉',390,a);
  const c=await open('澄澈',320,null,true);
  await a.upload(pkg);await prepare(a);
  const first=await publish(a);
  const started=Date.now();
  const v1=first.body.seal;
  await moderate(a.p,Number(first.id),/南風沿著山谷出海/);
  await c.tap('shelf');
  assert.equal(await c.btn('sdk-key').count(),0);
  await c.tap('sdk-get');await approve(c);
  await c.tap('access');await approve(c);await c.btn('open').waitFor();
  const original=await current(c);
  assert.equal(original.seal.key,v1.key);
  await b.tap('shelf');await b.tap('sdk-toggle');await b.tap('sdk-key');
  await layout(b,'request');await consent(b,'request');
  await b.tap(key('request'));await b.el('[data-code]').waitFor();
  await layout(b,'pair');
  const code=await b.el('[data-code]').innerText();
  assert.match(code,/^[A-F0-9]{4} [A-F0-9]{4} [A-F0-9]{4}$/);
  const pending=await edge(c,'station',{app:pkg.sdk.id},200);
  assert.equal(pending.pending,null);assert.equal(pending.key,null);
  assert.deepEqual(pending.history,[]);
  await a.tap('sdk-key');await a.el('#key-code').waitFor();
  assert.deepEqual(await a.el('.key-print code').allTextContents(),await b.el('.key-print code').allTextContents());
  await layout(a,'approve');await consent(a,'approval');
  const before=a.log.length;
  await a.el('#key-code').fill((code[0]==='0'?'1':'0')+code.slice(1));
  await a.tap(key('approval'));await problem(a,/十二碼/);
  assert.equal(a.log.length,before);
  await a.el('#key-code').fill(code.toLowerCase().replaceAll(' ','-'));
  await a.tap(key('approval'));await a.btn(key('cancel')).waitFor();
  assert.equal(await a.el('#key-code').count(),0);
  assert.equal(await a.btn(key('activation')).count(),0);
  await b.tap(key('refresh'));
  await layout(b,'activate');await consent(b,'activation');
  await interrupt(b,'activation');
  const notice=await b.el('#sheet .exchange').innerText();
  assert.match(notice,/這台裝置可發行/);assert.match(notice,/已啟用的移交/);
  await layout(b,'approved');
  await a.tap(key('refresh'));
  await a.btn(key('request')).waitFor();
  await a.tap('close');await a.upload(v2);await prepare(a);
  const old=a.log.filter(([cmd])=>cmd==='submit').length;
  await a.tap('sdk-send');await problem(a,/移交發行權/);
  assert.equal(a.log.filter(([cmd])=>cmd==='submit').length,old);
  await a.tap('close');
  await b.tap('close');await b.upload(v2);await prepare(b);
  assert.equal((await current(c)).pin,original.pin);
  console.log('Two sessions, code check, lost activation receipt, old signer refused. Observing the author upload window.');
  const gap=started+61500-Date.now();
  if(gap>0)await sleep(gap);
  const second=await publish(b);
  const v=second.body.seal;
  assert.notEqual(v.key,v1.key);
  assert.equal(v.issuer,v1.issuer);
  await moderate(a.p,Number(second.id),/南風沿著山谷出海/);
  const published=await edge(c,'fetch',{id:second.id,pin:v.pin},200);
  assert.equal(published.history.length,1);
  assert.equal(published.history[0].replacement,v.key);
  assert.equal(published.history[0].previous,v1.key);
  assert.doesNotMatch(JSON.stringify(published),/access_token|privateKey|@example\.com/);
  const locked=await c.main.evaluate(async(_,doc)=>{
    const m=YWApps.list()[0],out=[];
    for(const [history,approveTransfer] of [[[],true],[doc.history,false]]){
      try{
        await YWApps.installSDK(doc.pkg,doc.seal.pin,m.pin,()=>true,doc.seal,history,approveTransfer);
        out.push('unexpected');
      }catch(e){out.push(e.message);}
    }
    return out;
  },published);
  assert.deepEqual(locked,['source_conflict','source_conflict']);
  assert.equal((await current(c)).pin,original.pin);
  await c.tap('shelf');
  await c.tap(one(c,second.id));await c.el('#key-update').waitFor();
  await layout(c,'upgrade');
  assert(await c.btn('approve').isDisabled());
  await c.el('#accept').check();assert(await c.btn('approve').isDisabled());
  await c.el('#key-update').check();assert(await c.btn('approve').isEnabled());
  await c.el('#accept').uncheck();assert(await c.btn('approve').isDisabled());
  await c.tap('close');
  assert.equal((await current(c)).pin,original.pin);
  await c.tap(one(c,second.id));
  await c.el('#key-update').check();await approve(c);
  const updated=await current(c);
  assert.equal(updated.id,original.id);assert.equal(updated.sdk.version,'1.1.0');
  assert.deepEqual(updated.handoffs,published.history);
  assert.equal(updated.seal.key,v.key);
  assert.equal(await c.btn('open').count(),0);
  const waiter=c.p.waitForEvent('download');await c.tap('export');
  const file=await waiter;
  assert.match(file.suggestedFilename(),/1\.1\.0\.warmth-release\.json$/);
  const saved=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.deepEqual(saved.history,published.history);
  await S.handoff.authorize(saved.pkg,saved.seal,saved.history,{pkg,seal:v1});
  await c.tap('access');await approve(c);await c.btn('open').waitFor();
  await c.el('#runtime-state').filter({hasText:/已備妥離線/}).waitFor({timeout:26500});
  assert(await c.p.evaluate(async()=>{
    if(!navigator.serviceWorker.controller)return false;
    const files=['/os/MyApp.html','/os/developer/player.mjs','/os/developer/handoff.mjs','/yw-release.js'];
    return (await Promise.all(files.map(p=>caches.match(p)))).every(r=>r?.ok);
  }));
  console.log('Runtime manifest present before the first navigation to the player.');
  await c.p.context().setOffline(true);
  await c.tap('open');
  const game=c.p.frameLocator('iframe[src*="MyApp.html"]').last();
  await game.locator('[data-start]').tap();
  await game.frameLocator('.running iframe').locator('h1').waitFor();
  assert.equal(await c.p.evaluate(()=>navigator.onLine),false);
  assert.deepEqual(users.map(u=>u.errors),[0,0,0]);
  console.log('Verified publisher history, reader approval, export and offline restart on a third device.');
}catch(e){
  for(const u of users)console.log('cached',await u.p.evaluate(async()=>[!!navigator.serviceWorker.controller,
    await caches.keys(),...await Promise.all(['/os/MyApp.html','/os/developer/handoff.mjs'].map(async k=>!!await caches.match(k)))])
    .catch(()=>[]));
  for(const u of users)console.log('sdk',JSON.stringify(u.log.slice(-12)),u.errors,
    await u.el('#developer').innerText({timeout:900}).then(t=>t.slice(-240)).catch(()=>'closed'));
  throw e;
}finally{await Promise.all(running.map(b=>b.close().catch(()=>{})));}
