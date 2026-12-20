// Run only against a disposable local Supabase stack.
import assert from 'node:assert/strict';
import {running,sleep} from '../link-test/isolated.mjs';
import {api,moderate,ops} from '../link-test/market-review.mjs';
import release from '../../yw-release.js';
import {open,checkLayout,edge,endpoint,prepare,publish,approve,withdraw,users,pkg,source} from './shelf.mjs';

try{
  const a=await open('雲杉',390),b=await open('楓葉',390);
  await a.upload(pkg);
  await prepare(a);
  assert.deepEqual(a.log,[['catalog',200]]);
  await a.tap('close');
  assert.equal(a.log.length,1);
  await prepare(a);
  const {id,body}=await publish(a,true);
  assert.deepEqual((await release.verify(body.pkg,body.seal,await release.issuer(a.session.user.id))).pkg,pkg);
  const pin=body.seal.pin;
  assert.equal((await edge(b,'submit',body,400)).code,'MARKET_SEAL');
  assert.equal((await edge(a,'submit',{...body,pkg:{...pkg,html:'<p>changed</p>'}},400)).code,'MARKET_SEAL');
  await edge(b,'fetch',{id,pin},404);
  await b.tap('shelf');await b.el('#find-sdk').waitFor();
  assert.equal(await b.el('[data-edition]').count(),0);
  assert.equal((await ops('get',{p_id:Number(id)})).status,'pending');
  await moderate(a.p,Number(id),/南風沿著山谷出海/);
  await b.el('#find-sdk').fill('風向簿');await b.tap('sdk-search');
  await b.btn('sdk-get').waitFor();
  await b.tap('sdk-get');await checkLayout(b,'#sheet');
  assert.equal(await b.el('#sheet .code').textContent(),source);
  assert.equal(await b.main.evaluate(()=>YWApps.list().length),0);
  await approve(b);
  assert.equal(b.log.filter(([path])=>path==='fetch').length,2);
  await b.btn('access').waitFor();
  assert.equal(await b.btn('open').count(),0);
  await b.tap('access');await approve(b);await b.btn('open').waitFor();
  const installed=await b.main.evaluate(()=>YWApps.list()[0]);
  assert.equal(installed.seal.key,body.seal.key);
  await b.tap('shelf');await b.tap('sdk-flag');
  await b.el('#sdk-reason').selectOption('copyright');await b.tap('sdk-report');
  assert.equal((await ops('list',{p_status:'reported',p_limit:60})).length,1);
  // The publisher installs v1 too so that v2 can be replaced in one
  // profile and withdrawn during review in a different one.
  await a.tap('refresh');
  await a.tap('sdk-get');await approve(a);
  await a.tap('access');await approve(a);await a.btn('open').waitFor();
  const initial=await a.main.evaluate(()=>YWApps.list()[0].id);
  await a.tap('edit');
  await a.el('[name=version]').fill('1.2.0');await prepare(a);
  // Exercise the real author rate window. A new version cannot use the
  // idempotent retry path, and it must stay editable after a refusal.
  const limit=a.p.waitForResponse(r=>r.url()===endpoint+'submit'&&r.request().method()==='POST');
  await a.tap('sdk-send');
  const firstAttempt=await limit;
  const limited=await firstAttempt.json();
  if(firstAttempt.status()===429){
    assert.equal(limited.code,'MARKET_RATE');
    await a.el('#problem:not([hidden])').waitFor();
    console.log('Author upload rate enforced. Checking source locks before the next window.');
  }else assert(firstAttempt.ok()&&limited.status==='pending');
  // A second publisher can own an app with the same display name and id.
  // Even a valid, newer signature must not replace this local installation.
  const other=await release.sign({...pkg,sdk:{...pkg.sdk,version:'2.0.0'}},
    await release.issuer(b.session.user.id),'original',await release.newKey());
  const locks=await b.main.evaluate(async(_,different)=>{
    const m=YWApps.list()[0],args=[different.pkg,different.seal.pin,m.pin,()=>true];
    const result=[];
    for(const seal of [null,different.seal]){
      try{await YWApps.installSDK(...args,seal);result.push('unexpected');}catch(e){result.push(e.message);}
    }
    return result;
  },other);
  assert.deepEqual(locks,['source_conflict','source_conflict']);
  await edge(b,'withdraw',{id,pin,confirm:true},404);
  assert.equal((await ops('get',{p_id:Number(id)})).status,'approved');
  if(firstAttempt.status()===429)await sleep(61000);
  const v2=firstAttempt.ok()?{id:limited.id,body:firstAttempt.request().postDataJSON()}:await publish(a,false);
  assert.equal(v2.body.seal.key,body.seal.key);
  await moderate(a.p,Number(v2.id),/南風沿著山谷出海/);
  await b.tap('refresh');
  const get=u=>u.el('[data-edition="'+v2.id+'"] [data-do=sdk-get]');
  await a.tap('refresh');await a.tap(get(a));await approve(a);
  const updated=await a.main.evaluate(()=>YWApps.list()[0]);
  assert.equal(initial,updated.id);assert.equal(updated.sdk.version,'1.2.0');
  assert.equal(await a.btn('open').count(),0);
  await a.tap('shelf');await a.tap('refresh');
  await b.tap(get(b));await b.el('#accept').check();
  await withdraw(a,v2.id);
  await b.tap('approve');
  await b.el('#problem:not([hidden])').waitFor();
  assert.equal(b.log.at(-1)[1],404);
  assert.equal(await b.main.evaluate(()=>YWApps.list()[0].pin),pin);
  await b.tap('close');
  await b.tap('library');await b.btn('open').waitFor();
  await withdraw(a,id);
  await b.p.route(api+'/**',r=>r.abort('internetdisconnected'));
  await b.tap('open');
  const game=b.p.frameLocator('iframe[src*="MyApp.html"]').last();
  await game.locator('[data-start]').waitFor();
  await b.p.context().setOffline(true);
  await game.locator('[data-start]').tap();
  await game.frameLocator('.running iframe').locator('h1').waitFor();
  assert.deepEqual([a.errors,b.errors],[0,0]);
  console.log('Two accounts, signed submission, replay, operator, consent, report, stale download gate and retained offline app passed.');
} catch(e){
  for(const u of users)console.log('sdk',JSON.stringify(u.log.slice(-12)),u.errors,
    await u.el('#developer').innerText({timeout:900}).then(t=>t.slice(-240)).catch(()=>'closed'));
  throw e;
} finally {await Promise.all(running.map(b=>b.close().catch(()=>{})));}
