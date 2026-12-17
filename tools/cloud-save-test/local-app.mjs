// Two independent browser profiles use the production app with a fake
// identity and in-memory cloud. Credentials, messages and origins are fixtures.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mockCloud} from './local-cloud.mjs';

export const owner='00000000-0000-4000-8000-000000000123';
const client=await readFile(new URL('../../yw-cloud-save.js',import.meta.url),'utf8');
const app=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
export const button=(p,key)=>p.locator('#ywcl [data-a="'+key+'"]').last();
export const sync=p=>p.evaluate(async()=>{await YWCloud.syncNow();return YWCloud.status().state;});

export async function device({browser,base},errors,server,name,probe=''){
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'zh-TW',viewport:{width:390,height:844}});
  const link={app:true,offline:false};
  await mockCloud(ctx,base,server,link);
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',err=>errors.push(err.message));
  // Activate the unmodified cloud controller only when the local app has
  // finished booting. It never sees a real account, key or remote endpoint.
  // The router shortens index.html to / before the cloud client reloads.
  await page.route(u=>u.origin===base&&u.pathname==='/',r=>r.continue({url:base+'/index.html'}));
  await page.route('**/yw-cloud-save.js*',r=>r.fulfill({contentType:'text/javascript',body:''}));
  if(probe)await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:app+probe}));
  await page.addInitScript(({owner,name})=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{configurable:true,get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.guide.offer.v1','warmth.beta.welcome.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    // Both devices have finished the one-time home widget migration.
    localStorage.setItem('warmth.bottle.home1','1');
    localStorage.setItem('yowen_session',JSON.stringify({id:owner,login:'local',nick:'測試'}));
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:owner},refresh_token:'fixture-only'}));
    localStorage.setItem('warmth.cloud.on',owner);
    localStorage.setItem('warmth.cloud.dev',JSON.stringify({id:'device_'+name,name:'測試裝置 '+name}));
  },{owner,name});
  const attach=async()=>{
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMem?._app() &&
      window.WarmthOS?.homeReady && window.ywMind?.pm,null,{timeout:45000});
    const scope=await page.evaluate(({base,owner})=>{
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{value:{supabaseUrl:base},configurable:true});
      window.YowenID={...window.YowenID,session:null,accessToken:async()=>'.'+btoa(JSON.stringify({sub:owner}))+'.'};
      YWVecMem.setCfg({mode:'local'});
      return {account:YWIdn.account,identity:YWIdn.scope||'origin',current:YWIdn.isCurrent()};
    },{base,owner});
    assert.deepEqual(scope,{account:owner,identity:'origin',current:true});
    await page.addScriptTag({content:client});
    await page.waitForFunction(()=>window.YWCloud);
  };
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await attach();
  return {page,ctx,link,attach};
}

export async function chooseCloud(d){
  const p=d.page;
  await button(p,'use-cloud').click();
  await Promise.all([p.waitForEvent('domcontentloaded'),button(p,'yes').click()]);
  await d.attach();
}
