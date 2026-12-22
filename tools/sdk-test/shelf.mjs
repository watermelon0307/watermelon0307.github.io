// Loopback only. Run on a disposable Supabase stack with the real Edge handler.
import assert from 'node:assert/strict';
import {openPeer,account} from '../link-test/isolated.mjs';
import {api} from '../link-test/market-review.mjs';
import kit from '../../yw-sdk.js';
import demo from '../../os/developer/example.mjs';
const endpoint=api+'/functions/v1/llm/market/sdk/';
assert(process.env.LOCAL_MARKET_OPERATOR);
const source='<main><h1>風的圖鑑</h1><p>南風沿著山谷出海。</p></main>';
const pkg=kit.normalize({...demo,author:'白樺',name:'風向簿',description:'氣象筆記',html:source,
  sdk:{...demo.sdk,id:'net.example.weather',version:'1.0.0',permissions:['notes.propose']}});
const users=[];
async function open(name,width,peer,offlineShell=false) {
  const u=peer?await peer.signInAgain():await account(name,{allowSecondSession:true});
  const p=await openPeer(u,width,{opaqueFrame:true,offlineShell}),log=[];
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
export {open,checkLayout,edge,endpoint,prepare,publish,approve,withdraw,users,pkg,source};
