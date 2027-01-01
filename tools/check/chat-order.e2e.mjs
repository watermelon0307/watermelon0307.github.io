// The inbox template can be parsed before React extensions finish, but
// must remain inert. A late optional feature cannot block normal typing.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
import {makeRooms} from './vn-fixture.mjs';

function pause(){
  let proceed;
  const ready=new Promise(r=>{proceed=r;});
  return {ready,release:proceed};
}
const gate=pause(),more=pause(),voice=pause();
const cached=process.env.CHAT_CACHED_MISS==='1', repairs=[];
const failures=new Set(['os/chat-live.js','os/chat-live.css','os/chat-voice.js','os/chat-scroll.js','os/chat-reveal.js']);
let voicePending=false;
let docs=false,arrived=false;
async function serve(req,res,path){
  if(path==='os/adapt/chat.js')await gate.ready;
  if(path==='os/voice-stream.js'){
    voicePending=true;
    await voice.ready;
    voicePending=false;
  }
  if(/^os\/chat-(live|voice|docs|scroll|reveal)\.(js|css)$/.test(path) && req.url.includes('?')){
    repairs.push({path,query:new URL(req.url,'http://localhost').search,ref:req.headers.referer});
    if(cached && path==='os/chat-docs.js'){
      res.writeHead(200,{'content-type':'text/javascript'}).end('window.unverifiedTool=true');
      return true;
    }
  }
  if(failures.delete(path)){
    // A stale negative HTTP cache entry can survive a real 404.
    if(cached){
      res.writeHead(404,{'cache-control':'public, max-age=120'}).end();
      return true;
    }
    res.writeHead(503,{'cache-control':'no-store'}).end();
    return true;
  }
  if(path==='os/chat-more.js'){arrived=true;await more.ready;}
  if(path==='os/chat-docs.js'){
    docs=true;
    res.writeHead(503).end();
    return true;
  }
}

await withAngel(async page=>{
  page.setDefaultTimeout(30000);
  const {open,move}=await makeRooms(page);
  const requested=[];
  page.on('request',r=>requested.push(new URL(r.url()).pathname.split('/').pop()));
  const opening=open(false);
  opening.catch(()=>{});
  try {
    const win=page.locator('.wos-win[data-page="Main"] iframe');
    const f=await (await win.elementHandle()).contentFrame();
    await f.waitForFunction(()=>document.querySelector('x-dc')&&document.querySelector('script[data-dc-script]'));
    assert.deepEqual(await f.evaluate(()=>{
      const template=document.querySelector('x-dc');
      return [getComputedStyle(template).display,template.getClientRects().length,
        template.querySelectorAll('input,button,a,img').length,
        template.querySelector(':scope > script[type="text/x-dc-template"]')?.textContent.includes('data-wos-root="Main"'),
        !!window.WOS,!!document.getElementById('dc-root')];
    }),['none',0,0,true,true,false]);
    console.log('✓ Main parsed behind the held chat adapter with no preview or interactive content');
    gate.release();
    const inbox=await opening;
    assert.equal(requested.includes('vn-entry.js'),false);
    assert.equal(requested.includes('chat-tidy.js'),false);
    assert.equal(requested.includes('chat-live.js'),false);
    await move(inbox,false,1,false);
    await f.locator('#draft').fill('較慢的語音不該阻擋輸入');
    await f.waitForFunction(()=>WOS.instance()?.__xl && !!document.querySelector('link[href^="chat-live.css"]')?.sheet);
    await f.waitForFunction(()=>!!WOS.chatScroll?.readyFor && !!window.YWReveal);
    for(const name of ['chat-scroll.js','chat-reveal.js']){
      assert.equal(requested.filter(n=>n===name).length,2,name);
      assert.equal(await f.locator('script[data-wos-src="'+name+'"]').count(),1);
    }
    assert.equal(voicePending,true);
    assert.deepEqual(await f.evaluate(()=>[
      document.querySelectorAll('link[href^="chat-live.css"]').length,
      document.querySelectorAll('script[data-wos-src="chat-live.js"]').length
    ]),[1,1]);
    for(const name of ['chat-live.js','chat-live.css'])assert.equal(requested.filter(n=>n===name).length,2,name);
    assert.equal(await f.locator('#draft').inputValue(),'較慢的語音不該阻擋輸入');
    console.log('✓ Chat recovers both static files once with the voice extension still pending');
    voice.release();
    // A sequential loader would still be waiting for chat-more.js here.
    const end=Date.now()+12000;
    while((!arrived||!docs||!requested.includes('vn-entry.js')||!requested.includes('state-engine.js'))&&Date.now()<end)
      await new Promise(r=>setTimeout(r,40));
    assert.ok(arrived&&docs&&requested.includes('vn-entry.js')&&requested.includes('state-engine.js'));
    await f.waitForFunction(()=>!!WOS.instance()?.__live?.keyOfConv?.direct1);
    await f.locator('#draft').fill('還在載入工具的時候寫的');
    assert.equal(await f.evaluate(()=>!!window.WarmthVN),false);
    console.log('✓ Later extensions download while an earlier one is pending. Chat is usable.');
  } finally {
    gate.release();
    voice.release();
    more.release();
  }
  const chat=await opening;
  await chat.locator('.vn-chipbtn').waitFor({state:'visible'});
  assert.equal(await chat.locator('#draft').inputValue(),'還在載入工具的時候寫的');
  assert.equal(await chat.evaluate(()=>!!window.WarmthState),true);
  await chat.waitForFunction(()=>!!WOS.instance()?.__ywcv);
  assert.equal(await chat.evaluate(()=>!!WOS.instance()?.__xdoc),false);
  assert.equal(requested.filter(path=>path==='chat-voice.js').length,2);
  // A permanently missing optional tool has a bounded retry budget.
  const until=Date.now()+6000;
  while(requested.filter(path=>path==='chat-docs.js').length<2 && Date.now()<until)
    await new Promise(done=>setTimeout(done,25));
  assert.equal(requested.filter(path=>path==='chat-docs.js').length,2);
  for(const name of ['chat-more.js','chat-files.js','vn-entry.js','state-engine.js']){
    assert.equal(requested.filter(path=>path===name).length,1,name);
  }
  const pins=await chat.evaluate(()=>JSON.parse(document.querySelector('script[data-chat-repair]').textContent));
  assert.deepEqual(repairs.map(r=>r.path).sort(),['os/chat-docs.js','os/chat-live.css','os/chat-live.js','os/chat-reveal.js','os/chat-scroll.js','os/chat-voice.js']);
  for(const {path,query,ref} of repairs){
    assert.equal(query,'?v='+pins[path.slice(3)].slice(0,20));
    assert.equal(ref,undefined);
  }
  if(cached){
    await chat.waitForFunction(()=>document.querySelector('script[data-wos-src="chat-docs.js"]')?.__p?.then(ok=>!ok));
    assert.equal(await chat.evaluate(()=>!!window.unverifiedTool),false);
    console.log('✓ Cached misses bypassed once, mismatched repair rejected');
  }
  assert.equal(requested.includes('vn.js'),false);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Late controls and one unavailable optional script preserve the original draft');
},{width:390,height:844},page=>page.setDefaultTimeout(30000),{mobileTouch:true,serve});
