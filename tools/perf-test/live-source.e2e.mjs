// Real local SQLite router and EventSource. No calls to a remote provider.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
    const p=window.feedProbe={opens:0};
    let ctor=window.EventSource;
    Object.defineProperty(window,'EventSource',{configurable:true,get(){return ctor;},set(value){
      ctor=class extends value { constructor(url,...rest){
        super(url,...rest);
        if(url==='/api/events')p.opens++;
      }};
    }});
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.YWVecMemApp?.bus && window.__yuwenLocal?.ok && feedProbe.opens>0);
  await page.evaluate(()=>{
    const p=feedProbe;
    p.turn=()=>new Promise(resolve=>setTimeout(resolve,0));
    p.wait=async condition=>{
      for(let i=0;i<320;i++){
        if(condition())return;
        await p.turn();
      }
      throw Error('missing feed event');
    };
    p.events=[];
    p.off=WarmthOS.subscribe(e=>{if(e.type==='qa-probe')p.events.push(e.order);});
    p.send=order=>YWVecMemApp.bus.publish({type:'qa-probe',order});
  });
  const counts=await page.evaluate(async()=>{
    const p=feedProbe,bus=YWVecMemApp.bus;
    p.send(0);
    await p.wait(()=>p.events.includes(0));
    const opens=p.opens,start=bus.connected;
    let closed=0,late=0,disconnected=0;
    for (let i=0;i<32;i++) {
      const source=new EventSource('/api/events');
      source.addEventListener('ev',()=>late++);
      source.addEventListener('error',()=>disconnected++);
      if(i%2===0)await new Promise(ok=>source.addEventListener('hello',ok,{once:true}));
      source.close();source.close();
      if(source.readyState===2)closed++;
    }
    for(let i=1;i<=256;i++)p.send(i);
    await p.wait(()=>p.events.length>=257);
    await p.turn();
    const after=bus.connected;
    const control=new AbortController();
    const raw=await fetch('/api/events',{signal:control.signal});
    const reader=raw.body.getReader();
    await reader.read();
    control.abort();
    await p.turn();
    const aborted=bus.connected;
    await reader.cancel().catch(()=>{});
    if(p.events.length!==257 || p.events.some((v,i)=>v!==i))throw Error('reordered or duplicate events');
    return {opens,start,extra:after-start,raw:aborted-after,closed,late,disconnected};
  });
  console.log('Application streams and standalone close/abort counts',counts);
  assert.deepEqual([counts.closed,counts.extra,counts.raw,counts.late,counts.disconnected],[32,0,0,0,0]);

  const chunks=await page.evaluate(async()=>{
    const original=window.fetch,p=feedProbe,encoder=new TextEncoder();
    const seen=[],problems=[],states=[],cancelled=[];
    let release;
    try {
      window.fetch=async path=>{
        if(!String(path).startsWith('/test-feed/'))return original(path);
        if(path.endsWith('late'))await new Promise(resolve=>{release=resolve;});
        const block=path.endsWith('batch');
        const stream=new ReadableStream({start(controller){
          const bytes=encoder.encode(block?'event: ev\ndata: first\n\nevent: ev\ndata: second\n\n':
            ':keep-alive\r\nevent: ev\r\ndata: 文字\r\ndata: two\r\n\r\n');
          // Deliberately split a character and each CR/LF pair.
          if(block)controller.enqueue(bytes);
          else for(const b of bytes)controller.enqueue(new Uint8Array([b]));
          if(path.endsWith('eof'))controller.close();
        },cancel(){cancelled.push(path);}});
        return new Response(stream,{status:path.endsWith('http')?503:200,headers:{'Content-Type':'text/event-stream'}});
      };
      for (const test of ['batch','eof','http','late']){
        const src=new EventSource('/test-feed/'+test);
        src.addEventListener('ev',e=>{
          seen.push(e.data);
          if(test==='batch')src.close();
        });
        src.onerror=()=>problems.push(test);
        if(test==='late'){src.close();release();}
        for(let j=0;j<6;j++)await p.turn();
        states.push(src.readyState);
        src.close();
      }
    } finally {window.fetch=original;}
    return {seen,problems,states,cancelled};
  });
  assert.deepEqual(chunks,{seen:['first','文字\ntwo'],problems:['eof','http'],states:[2,2,2,2],
    cancelled:['/test-feed/batch','/test-feed/http','/test-feed/late']});
  console.log('✓ Close during dispatch, split Unicode, CRLF, HTTP, EOF and pre-response cancellation');
  await page.evaluate(()=>feedProbe.off());
  // Direct readers don't use WARMTH OS's shared subscription. A stalled
  // raw response must release its bus listener when this profile retires,
  // including when a client never gets as far as reading the greeting.
  const retired=await page.evaluate(async()=>{
    const p=feedProbe,bus=YWVecMemApp.bus;
    const one=await fetch('/api/events'),two=await fetch('/api/events');
    const reader=one.body.getReader();
    await reader.read();
    const before=bus.connected;
    const pending=reader.read();
    document.dispatchEvent(new Event('yw:owner-leaving'));
    p.send(9000);
    const result=await Promise.race([pending,new Promise(resolve=>setTimeout(()=>resolve({done:false}),3000))]);
    await p.turn();
    const released=before-bus.connected;
    const next=await fetch('/api/events');
    const status=next.status;
    await next.body?.cancel();
    await reader.cancel().catch(()=>{});
    await two.body.cancel().catch(()=>{});
    return {released,ended:result.done,status};
  });
  console.log('Retired local subscriptions',retired);
  assert.ok(retired.released>=2);
  assert.ok(retired.ended);
  assert.equal(retired.status,409);
  assert.deepEqual(errors,[]);
} finally {
  await context.close();
  await browser.close();
  srv.close();
}
