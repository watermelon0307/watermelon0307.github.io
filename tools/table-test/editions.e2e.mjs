// Disposable local Supabase with auth, PostgREST and the real market guards.
// Neither credentials nor moderation materials ever leave the loopback stack.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {openPeer,running,account} from '../link-test/isolated.mjs';
const modules=createRequire(import.meta.url)('../../os/trpg-modules.js');
const service=process.env.LOCAL_SERVICE, api=process.env.LOCAL_SUPABASE_URL;
assert(service&&/^http:\/\/127\.0\.0\.1:\d+$/.test(api));
async function ops(method,args) {
  assert(['get','review','counts','list'].includes(method));
  const res=await fetch(api+'/rest/v1/rpc/warmth_admin_market_'+method,{
    method:'POST',redirect:'error',
    headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+service,'Content-Type':'application/json'},
    body:JSON.stringify(args)
  });
  if(!res.ok)throw Error('local review '+method+' '+res.status);
  return res.json();
}
// Drive the real moderation UI and an isolated Edge instance. The test
// service credential stays in Node. The disposable admin session is new
// for this run, in a separate browser context, restricted to loopback.
async function moderate(p,id) {
  const token=process.env.LOCAL_MARKET_OPERATOR;
  if(!token){
    await ops('review',{p_id:id,p_action:'approve',p_reason:'本機測試完成'});
    return;
  }
  const origin=new URL(p.url()).origin;
  assert.match(origin,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const consoleUI=await p.context().browser().newPage({viewport:{width:1080,height:840},serviceWorkers:'block'});
  consoleUI.setDefaultTimeout(7000);
  const calls=[],errors=[];
  try {
    await consoleUI.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin===origin && u.pathname.startsWith('/ops/'))return r.continue();
      if(u.origin===origin && ['/yowen-auth-config.js','/os/market-settle.js'].includes(u.pathname))return r.continue();
      if(u.origin===api && /^\/functions\/v1\/llm\/admin\/(market(\/[a-z]+)?|ping)$/.test(u.pathname)){
        if(r.request().method()==='POST')calls.push(u.pathname.split('/').at(-1));
        return r.continue();
      }
      return r.abort();
    });
    await consoleUI.addInitScript(({origin,api,token})=>{
      if(location.origin===origin && top===self && location.pathname.startsWith('/ops/')){
        sessionStorage.setItem('warmth.ops.base',api+'/functions/v1/llm');
        sessionStorage.setItem('warmth.ops.token',token);
      }
    },{origin,api,token});
    consoleUI.on('pageerror',err=>errors.push(err.name));
    consoleUI.on('response',r=>{
      if(!r.ok()&&new URL(r.url()).origin===api)console.log('Review response',new URL(r.url()).pathname,r.status());
    });
    await consoleUI.goto(origin+'/ops/index.html#market');
    const approve=consoleUI.locator('[data-o=mk-ok][data-id="'+id+'"]');
    await approve.click();
    assert.deepEqual(calls,[]);
    assert.equal((await ops('get',{p_id:id})).status,'pending');
    assert.doesNotMatch(await consoleUI.locator('#mklist').textContent(),/GM_INBOX_771/);
    await consoleUI.locator('[data-o=mk-see][data-id="'+id+'"]').click();
    const ack=consoleUI.locator('#mkreview'+id);
    await ack.waitFor();
    assert.match(await consoleUI.locator('#mkc'+id+' pre').textContent(),/GM_INBOX_771/);
    await approve.click();
    assert.deepEqual(calls,[]);
    await ack.check();
    await consoleUI.locator('[data-o=mk-st][data-k=reported]').click();
    await ack.waitFor({state:'detached'});
    assert.doesNotMatch(await consoleUI.locator('#mklist').textContent(),/GM_INBOX_771/);
    await consoleUI.locator('[data-o=mk-st][data-k=pending]').click();
    await consoleUI.locator('[data-o=mk-see][data-id="'+id+'"]').click();
    await ack.waitFor();
    assert.equal(await ack.isChecked(),false);
    await ack.check();
    await approve.click();
    await approve.waitFor({state:'detached'});
    assert.deepEqual(calls,['review']);
    assert.equal((await ops('get',{p_id:id})).status,'approved');
    assert.deepEqual(errors,[]);
    console.log('Verified operator UI, full manuscript gate and explicit rights review via local Edge.');
  } finally {await consoleUI.close();}
}
const app=(p,name)=>p.frameLocator('iframe[src*="'+name+'.html"]').last();
const shots=process.env.EDITION_SHOTS;
const all=[];
const draft={...modules.clean(modules.LIST[1],'custom').mod,id:'book-juniper',title:'星燈夜行・來不及寄出的信',
  author:'山島工作室',license:'保留著作權，授權個人使用',truth:'GM_INBOX_771',warn:['雨夜、短暫停電']};
const summary='沿著亮著琥珀燈的車站，找回一封被夜風捲走的信。';
async function open(nick,width,writer){
  const a=await account(nick), p=await openPeer(a,width);
  p.setDefaultTimeout(10500);
  const apiCalls=[];
  p.on('pageerror',e=>console.log('PAGE',e.message.slice(0,110)));
  p.on('request',r=>{const n=new URL(r.url()).pathname.split('/').at(-1);if(n.startsWith('warmth_link_table_'))apiCalls.push(n);});
  const f=app(p,'Modules'), loc=selector=>f.locator(selector);
  async function ready(){
    await loc('#table[aria-busy="false"]').waitFor({state:'attached'});
  }
  async function tap(selector){
    const button=typeof selector==='string'?loc(selector).first():selector;
    await button.tap();
    await ready();
  }
  const act=(name,id)=>tap('[data-act="'+name+'"]'+(id?'[data-id="'+id+'"]':'')+':visible');
  async function shot(key){
    const widths=await loc('#table').evaluate(el=>[el,el.querySelector('#view'),el.querySelector('dialog[open]')].filter(Boolean)
      .map(n=>[n.scrollWidth,n.clientWidth]));
    if(shots)await p.screenshot({path:join(shots,key+'-'+width+'.png')});
    assert(widths.every(([sw,cw])=>sw<=cw+1),'overflow '+key+JSON.stringify(widths));
  }
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.trpg.mods')||'[]'));
  const ctx={a,p,apiCalls,f,loc,act,tap,shot,read};
  all.push(ctx);
  if(writer){
    await p.evaluate(doc=>{localStorage.setItem('warmth.trpg.mods',JSON.stringify([doc]));WarmthOS.nav('Market.html');},draft);
    await app(p,'Market').locator('[data-m=modules]').tap();
  }else{
    await p.evaluate(()=>WarmthOS.nav('Table.html'));
    await app(p,'Table').locator('[data-act=modules]').tap();
  }
  await loc('[data-act=connect]').waitFor();
  assert.deepEqual(apiCalls,[]);
  await shot('intro');
  await act('connect');
  await loc('[data-form=search]').waitFor();
  return ctx;
}
const card='[data-item]';
const inventory='[data-local]';
const hidden=/GM_INBOX_771/;
try {
  const a=await open('松果',390,true);
  const b=await open('海風',360,false);
  await a.act('publish');
  const el=a.loc;
  await el('[name=draft]').selectOption('0');
  await el('[name=summary]').fill(summary);
  await el('[name=rights]').selectOption('original');
  await a.tap('[data-form=pitch] button[type=submit]');
  assert.match(await el('#sheet pre').textContent(),hidden);
  await a.shot('submit-review');
  await a.tap('[data-form=submit] button[type=submit]');
  assert(!a.apiCalls.includes('warmth_link_table_publish'));
  await a.act('edit');
  assert.equal(await el('[name=summary]').inputValue(),summary);
  await a.tap('[data-form=pitch] button[type=submit]');
  await a.p.evaluate(()=>{const k='warmth.trpg.mods',list=JSON.parse(localStorage.getItem(k));list[0].title+='x';localStorage.setItem(k,JSON.stringify(list));});
  await el('input[name=agree]').check();
  await a.tap('[data-form=submit] button[type=submit]');
  assert.match(await el('#sheetMsg').textContent(),/本機內容已改變/);
  assert(!a.apiCalls.includes('warmth_link_table_publish'));
  await a.p.evaluate(doc=>localStorage.setItem('warmth.trpg.mods',JSON.stringify([doc])),draft);
  // Drop only the response, after the actual DB transaction committed.
  const endpoint=api+'/rest/v1/rpc/warmth_link_table_publish';
  let first,nonce;
  const interrupt=async route=>{
    if(route.request().method()!=='POST')return route.continue();
    nonce=route.request().postDataJSON().p_nonce;
    const res=await route.fetch({maxRedirects:0});
    first=await res.json();
    await route.abort('connectionreset');
  };
  await a.p.route(endpoint,interrupt);
  await a.tap('[data-form=submit] button[type=submit]');
  await a.p.unroute(endpoint,interrupt);
  assert.equal(first?.status,'pending');
  assert.equal(first.duplicate,false);
  assert.match(await el('#sheetMsg').textContent(),/未收到完整回覆/);
  const wait=a.p.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST');
  await a.tap('[data-form=submit] button[type=submit]');
  const retry=await wait;
  assert.equal(retry.request().postDataJSON().p_nonce,nonce);
  assert.deepEqual(await retry.json(),{...first,duplicate:true});
  await el(card).first().waitFor();
  assert.equal(await el(card).count(),1);
  console.log('A lost submission response reused one receipt and retained one copy.');
  await a.shot('pending');
  assert.match(await el(card).first().innerText(),/審核中/);
  const id=await el(card).first().getAttribute('data-item');
  await b.act('refresh');
  assert.equal(await b.loc(card).count(),0);
  assert.doesNotMatch(await b.loc('body').innerText(),hidden);
  const ms=await ops('get',{p_id:id});
  assert.equal(ms.content.module.truth,draft.truth);
  assert.equal(ms.rights,'original');
  await moderate(a.p,id);
  console.log('Pending hidden; confirmed submission and operator review use the same item.');
  await b.act('refresh');
  await b.loc(card).waitFor();
  await b.shot('browse');
  await b.loc('input[name=query]').fill('山島');
  await b.tap('[data-form=search] button[type=submit]');
  await b.act('like');
  assert.match(await b.loc(card).innerText(),/收回讚 1/);
  await b.act('read');
  assert.doesNotMatch(await b.loc('body').textContent(),hidden);
  await b.shot('install-review');
  await b.tap('[data-form=install] button[type=submit]');
  assert(!b.apiCalls.includes('warmth_link_table_install'));
  await b.loc('input[name=agree]').check();
  await b.tap('[data-form=install] button[type=submit]');
  await b.loc(inventory).waitFor();
  const [row]=await b.read();
  assert.equal(row.edition.id,id);
  assert.equal(row.truth,draft.truth);
  await b.shot('installed');
  await b.act('origin');
  assert.match(await b.loc('#sheet').innerText(),/SHA-256/);
  await b.act('close');
  await b.act('check');
  assert.match(await b.loc('#sheet').innerText(),/最新版/);
  await b.act('close');
  await b.act('tab','browse');
  await b.act('read');
  await b.act('report');
  await b.loc('select[name=reason]').selectOption('copyright');
  await b.tap('[data-form=report] button[type=submit]');
  assert.equal((await ops('counts',{})).reported,1);
  await a.act('refresh');
  await a.act('read');
  await a.act('withdraw');
  await a.act('confirmWithdraw');
  assert.match(await a.loc(card).innerText(),/已撤回/);
  await b.act('refresh');
  assert.equal(await b.loc(card).count(),0);
  await b.act('tab','local');
  await b.act('check');
  assert.match(await b.loc('#sheet').innerText(),/無法取得/);
  await b.act('close');
  assert.equal((await b.read())[0].truth,draft.truth);
  await b.act('writer');
  const workshop=app(b.p,'Table');
  await workshop.locator('[data-act=write]').waitFor();
  assert.match(await workshop.locator('#view').innerText(),/星燈夜行/);
  await workshop.locator('[data-act=modules]').tap();
  await b.loc('[data-act=tab][data-id=local]').waitFor();
  await b.act('tab','local');
  await b.act('remove');await b.act('close');
  assert.equal((await b.read()).length,1);
  await b.act('remove');await b.act('confirmRemove');
  assert.equal((await b.read()).length,0);
  assert.deepEqual(await a.read(),[draft]);
  await a.act('revise');
  await a.loc('select[name=draft]').waitFor();
  await a.loc('body').evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  await a.loc('main[role=alert]').waitFor();
  assert.equal(await a.loc('dialog').count(),0);
  assert.doesNotMatch(await a.loc('body').textContent(),/GM_INBOX_771|山島工作室|星燈夜行/);
  assert.equal(a.a.errors+b.a.errors,0);
  console.log('Two auth sessions: original credit, likes, consent, install, download receipt, report, withdrawal, offline shelf and removal verified.');
} catch(err){
  for(const a of all){
    console.log('Modules',a.apiCalls.join(',').slice(-250),await a.loc('body').innerText({timeout:800}).then(x=>x.slice(-440)).catch(()=>false));
    await a.shot('error').catch(()=>{});
  }
  throw err;
}finally{await Promise.all(running.map(b=>b.close().catch(()=>{})));}
