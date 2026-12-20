// Loopback only. Run on a disposable Supabase stack with the real Edge handler.
import assert from 'node:assert/strict';
import {openPeer,running,account,sleep} from '../link-test/isolated.mjs';
import {api,moderate,ops} from '../link-test/market-review.mjs';
import release from '../../yw-release.js';
import kit from '../../yw-sdk.js';
import demo from '../../os/developer/example.mjs';
const endpoint=api+'/functions/v1/llm/market/sdk/';
assert(process.env.LOCAL_MARKET_OPERATOR);
const source='<main><h1>風的圖鑑</h1><p>南風沿著山谷出海。</p></main>';
const pkg=kit.normalize({...demo,author:'白樺',name:'風向簿',description:'氣象筆記',html:source,
  sdk:{...demo.sdk,id:'net.example.weather',version:'1.0.0',permissions:['notes.propose']}});
const users=[];
async function open(name,width) {
  const u=await account(name);
  const p=await openPeer(u,width,{opaqueFrame:true}),log=[];
  p.setDefaultTimeout(13000);
  p.on('response',r=>{
    if(r.url().startsWith(endpoint)&&r.request().method()==='POST')log.push([r.url().slice(endpoint.length),r.status()]);
  });
  await p.evaluate(()=>WarmthOS.nav('Developer.html',{}));
  const frame=p.frameLocator('iframe[src*="Developer.html"]').last();
  const el=q=>frame.locator(q),btn=k=>el('[data-do="'+k+'"]');
  const ready=()=>el('#developer[aria-busy=false]').waitFor();
  const tap=async x=>{await ready();await (typeof x==='string'?btn(x):x).tap();await ready();};
  const main=el('#developer');
  const upload=async obj=>{
    await el('#upload').setInputFiles({name:'weather.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
    await el('#source').waitFor();
  };
  users.push(Object.assign(u,{p,el,btn,tap,ready,log,main,upload}));
  await btn('sample').waitFor();assert.deepEqual(log,[]);
  return u;
}
async function checkLayout(u,selector){
  const [w,h,width]=await u.el(selector).evaluate(e=>[e.clientWidth,e.clientHeight,e.scrollWidth]);
  assert(w>0&&h>0&&w+1>=width,selector+' '+[w,h,width]);
}
async function prepare(u) {
  await u.tap('sdk-submit');
  await u.btn('sdk-send').waitFor();
  await checkLayout(u,'#sheet');
  assert(await u.btn('sdk-send').isDisabled());
  await u.el('[name=rights][value=original]').check();
  assert(await u.btn('sdk-send').isDisabled());
  await u.el('#confirm-release').check();
  assert(await u.btn('sdk-send').isEnabled());
}
async function publish(u,drop) {
  let receipt,body,first;
  const url=endpoint+'submit';
  if(drop){
    async function interrupt(route){
      if(route.request().method()!=='POST')return route.continue();
      first=route.request().postDataJSON();
      const r=await route.fetch({maxRedirects:0});
      receipt=await r.json();
      await route.abort('connectionreset');
    }
    await u.p.route(url,interrupt);
    await u.tap('sdk-send');await u.el('#problem:not([hidden])').waitFor();
    await u.p.unroute(url,interrupt);
    assert.equal(receipt?.duplicate,false,receipt?.code||'First receipt missing');
  }
  const waiting=u.p.waitForResponse(r=>r.url()===url&&r.request().method()==='POST');
  await u.tap('sdk-send');
  const response=await waiting;
  body=response.request().postDataJSON();
  const result=await response.json();
  assert(response.ok(),result.code||'Submission failed');
  if(drop){
    assert.equal(body.operation,first.operation);assert.equal(body.seal.key,first.seal.key);
    assert.deepEqual(result,{...receipt,duplicate:true});
  }
  assert.equal(result.status,'pending');
  await u.el('[data-edition="'+result.id+'"]').waitFor();
  await checkLayout(u,'#content');
  return {id:result.id,body};
}
async function edge(u,op,data,expected) {
  const r=await fetch(endpoint+op,{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+u.session.access_token},
    body:JSON.stringify(data)});
  assert.equal(r.status,expected,op);
  return r.json();
}
async function approve(u){
  assert(await u.btn('approve').isDisabled());
  await u.el('#accept').check();
  await u.tap('approve');
  await u.el('#sheet[open]').waitFor({state:'detached'});
}
async function withdraw(u,id) {
  await u.tap(u.el('[data-edition="'+id+'"] [data-do=sdk-take]'));
  await u.tap('sdk-withdraw');
  await u.el('[data-edition="'+id+'"] [data-do=sdk-take]').waitFor({state:'detached'});
}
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
