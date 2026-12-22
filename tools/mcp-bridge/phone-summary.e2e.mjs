// In-memory MCP response fixture. No phone, account, or external service.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const trace=[],errors=[],key='fixture-token-only-030000000001', endpoint='https://mine.example:8443/readonly/mcp';
const auth='Bearer '+key, button=page.locator('#cn-phone [type=submit]'), field=page.locator('#cn-phone [name=key]');
const open=()=>page.locator('.cn-readers [data-id=phone]').tap();
const output=page.locator('#cn-phone output'), url=page.locator('#cn-phone [name=url]');
const status=page.locator('#cn-phone [role=status]');
const close=()=>page.locator('#cnsheet .cn-shx').tap();
const submit=()=>button.tap();
const event=async()=>{await field.fill(key);await submit()};
const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png',scale:'css'})};
let extra=false, protectedEndpoint=false;
try{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    localStorage.setItem('yowen_session',JSON.stringify({id:'guest-local'}));
    window.YOWEN_AUTH_CONFIG={};
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://mine.example:8443/**',async route=>{
    const req=route.request();
    const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':'accept,content-type,authorization,mcp-protocol-version'};
    if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
    assert.equal(req.url(),endpoint);
    const rpc=req.method()==='POST' ? req.postDataJSON() : {};
    trace.push([rpc.method||'GET',req.headers().authorization||'']);
    if(!rpc.method)return route.fulfill({status:protectedEndpoint?401:200,headers,json:{}});
    assert.equal(req.headers().authorization,auth);
    let result={};
    if(rpc.method==='initialize')result={protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'Warmth Phone Summary',version:'1'}};
    else if(rpc.method==='notifications/initialized')return route.fulfill({status:202,headers,body:''});
    else if(rpc.method==='tools/list'){
      const tools=[{name:'get_phone_summary',annotations:{readOnlyHint:true,destructiveHint:false},inputSchema:{type:'object'}}];
      if(extra)tools.push({name:'unexpected'});
      result={tools};
    }else if(rpc.method==='tools/call'){
      assert.deepEqual(rpc.params,{name:'get_phone_summary',arguments:{}});
      result={content:[{type:'text',text:JSON.stringify({minutes:75,activity_at:'2026-12-16T14:03:00+08:00',
        report_at:'2026-12-16T14:30:00+08:00',other:'not-for-display'})}]};
    }else throw Error('unexpected request');
    return route.fulfill({json:{jsonrpc:'2.0',id:rpc.id,result},headers});
  });
  await page.goto(base+'/os/Connect.html#mobile');
  await page.locator('.cn-p-mobile').waitFor();
  await shot('phone-mobile');
  await open();
  await url.fill('https://mine.example:8443/?token=no');
  await submit();
  await status.filter({hasText:'HTTPS'}).waitFor();
  assert.equal(trace.length,0);
  await url.fill('https://mine.example:8443/mcp');
  await submit();
  await status.filter({hasText:'唯讀服務'}).waitFor();
  assert.equal(await field.isVisible(),false);
  protectedEndpoint=true;extra=true;
  await submit();
  await field.waitFor();
  assert.ok(trace.every(x=>x[0]==='GET'&&!x[1]));
  await event();
  await status.filter({hasText:'工具清單'}).waitFor();
  assert.equal(trace.some(t=>t[0]==='tools/call'),false);
  extra=false;
  await submit(); await field.waitFor();
  await event(); await output.waitFor();
  assert.match(await output.textContent(),/1 小時 15 分/);
  assert.doesNotMatch(await output.textContent(),/not-for-display/);
  await shot('phone-live');
  for (const [width,height] of [[320,568],[667,340],[768,1024],[1200,840]]) {
    await page.setViewportSize({width,height});
    await page.locator('.cn-sheet').evaluate(el=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    assert.ok(await page.locator('.cn-sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await page.setViewportSize({width:390,height:844});
  await submit();
  await page.locator('#cn-phone [type=submit]:enabled').waitFor();
  assert.equal(trace.filter(t=>t[0]==='tools/call').length,2);
  await page.evaluate(()=>WMCP.setPerm('read',false));
  await output.waitFor({state:'hidden'});
  assert.equal(await output.textContent(),'');
  const was=trace.length;
  await submit();
  await status.filter({hasText:'權限'}).waitFor();
  assert.equal(trace.length,was);
  await page.evaluate(()=>WMCP.setPerm('read',true));
  await submit(); await event(); await output.waitFor();
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));});
  await output.waitFor({state:'hidden'});
  assert.equal(await output.textContent(),'');
  assert.equal(await field.inputValue(),'');
  await page.evaluate(()=>{delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));});
  await close();
  await open();
  assert.equal(await url.inputValue(),'');
  assert.ok(await page.evaluate(secret=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage),document.body.innerText]
    .some(x=>x.includes(secret)||x.includes('not-for-display')) && !WMCP.servers().length,key));
  assert.deepEqual(errors,[]);
  console.log('✓ Phone summary checks service, requires read permission, filters fields and clears on leave, 5 sizes');
} catch(e){
  console.log('Page errors',errors,trace.map(x=>x[0]),await status.allTextContents());
  await shot('phone-error');throw e;
}finally{await browser.close();srv.close();}
