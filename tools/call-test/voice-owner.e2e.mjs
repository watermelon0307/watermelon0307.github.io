// Isolated WebKit device-class branch. No device audio, user media or remote APIs.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {writeFileSync} from 'node:fs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const script=fileURLToPath(new URL('../../yw-voice-out.js',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const host='https://voice.warmth.test';
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if (url.origin!==host) return route.abort();
    if (url.pathname==='/voice.js') return route.fulfill({path:script,contentType:'text/javascript'});
    return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><body>'+
      (url.pathname==='/'?'<script src="/voice.js"></script>':'<main>音訊生命週期</main>')});
  });
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'platform',{get:()=> 'iPhone'});
    window.scans=0;
    const query=Document.prototype.querySelectorAll;
    Document.prototype.querySelectorAll=function(sel){
      if (sel==='iframe') top.scans++;
      return query.call(this,sel);
    };
  });
  await page.goto(host+'/');
  assert.equal(await page.evaluate(()=>YWVoiceOut.ios),true);
  const info=await page.evaluate(async()=>{
    const count=()=>YWVoiceOut.stats().speech.length;
    const add=(doc,id)=>new Promise((resolve,reject)=>{
      const frame=doc.createElement('iframe');
      frame.onload=()=>resolve(frame);
      frame.onerror=reject;
      frame.src='/local/'+id;
      doc.body.append(frame);
    });
    const first=count();
    const parent=await add(document,'parent');
    const child=await add(parent.contentDocument,'child');
    const nestedReady=!!child.contentDocument.__ywVoHook;
    YWVoiceOut.hook(parent.contentWindow);
    const nested=count();
    YWVoiceOut.hook(parent.contentWindow);
    const again=count();
    const w=child.contentWindow;
    w.dispatchEvent(new w.PageTransitionEvent('pagehide',{persisted:true}));
    const suspended=count();
    w.dispatchEvent(new w.PageTransitionEvent('pageshow',{persisted:true}));
    const resumed=count();
    w.dispatchEvent(new w.CustomEvent('wos:discard'));
    const discarded=count();
    parent.remove();
    for (let i=0;i<30;i++) {
      const frame=await add(document,'example'+i);
      YWVoiceOut.hook(frame.contentWindow);
      frame.remove();
    }
    const immediate=count();
    scans=0;
    await new Promise(ok=>setTimeout(ok,2100));
    const result=YWVoiceOut.stats();
    return {first,nestedReady,nested,again,suspended,resumed,discarded,immediate,
      after:count(),idleScans:scans,players:result.live,speaking:result.speaking};
  });
  console.log(JSON.stringify(info));
  if (process.env.VOICE_REPORT) writeFileSync(process.env.VOICE_REPORT,JSON.stringify(info,null,2)+'\n');
  assert.deepEqual(errors,[]);
  if (!process.env.VOICE_BEFORE) {
    assert.deepEqual(info,{first:1,nestedReady:true,nested:3,again:3,suspended:2,resumed:3,
      discarded:2,immediate:1,after:1,idleScans:0,players:0,speaking:0});
    console.log('✓ 移除 30 個未互動的語音頁後只留下外殼，巢狀視窗和快取恢復只掛一次');
  }
} finally { await browser.close(); }
