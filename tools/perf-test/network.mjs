// PERF_ONLY=network PERF_OUT=report.json node tools/perf-test/perf.mjs
// The model endpoint is a same-origin HTTP server bound only to loopback. No
// account, API key, real model, external request or payment is required.
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';

const echo=process.env.NET_ECHO==='1';
const english=process.env.NET_ENGLISH==='1';
const prefix=english?'Beyond the ':'往山上去時，我看見';
const ending=english?'hill':'山坡上';
const final=english?' was a cloud.':'一片發亮的雲。';
const partial=prefix+ending;
const requestText='連線測試山風';
const baseline=process.env.NET_BASELINE==='1';
const edited=process.env.NET_EDIT==='1';
const expected=edited||echo?partial:partial+final;
const writes=[];
// Pace only the fixture's payload. DevTools remains an independent observer
// of the stream. The browser itself goes offline between the two requests.
const net={latency:280,downloadThroughput:32768,uploadThroughput:16384,scope:'loopback SSE payload'};
async function output(res,chunk,final=false){
  await delay(Math.ceil(1000*Buffer.byteLength(chunk)/net.downloadThroughput));
  if(!res.destroyed)final?res.end(chunk):res.write(chunk);
}
export function route(host) {
  if(window!==top)return;
  const send=window.fetch;
  window.netEvents=[];
  window.netReaders=[];
  for(const type of ['offline','online'])addEventListener(type,()=>netEvents.push(type));
  window.fetch=function(url,options){
    const target=String(url?.url||url);
    if(target.startsWith('https://'+host+'/')&&target.includes('/chat/completions')&&options?.body){
      const b=JSON.parse(options.body);
      if(b.stream && JSON.stringify(b.messages).includes('連線測試山風')){
        const prompt=JSON.stringify(b.messages);
        const stats={bytes:0,ended:false,aborted:false};
        netReaders.push(stats);
        options.signal?.addEventListener('abort',()=>{stats.aborted=true;},{once:true});
        return send.call(this,location.origin+'/test-stream',{
          method:'POST',cache:'no-store',signal:options.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({continuing:prompt.includes('直接從斷掉的地方'),containsTail:prompt.includes('山坡上')||prompt.includes('hill')})
        }).then(response=>{
          const stream=response.body;
          const open=stream.getReader.bind(stream);
          stream.getReader=(...args)=>{
            const reader=open(...args);
            const read=reader.read.bind(reader);
            reader.read=async(...args)=>{
              try{
                const chunk=await read(...args);
                if(chunk.done)stats.ended=true;
                else stats.bytes+=chunk.value.byteLength;
                return chunk;
              }catch(e){stats.failed=e.name;throw e;}
            };
            return reader;
          };
          return response;
        });
      }
    }
    if(target.startsWith('https://'+host+'/'))
      return __auxiliaryModel(target,options?.method||'GET',options?.body||'').then(r=>new Response(r.body,r));
    return send.apply(this,arguments);
  };
}
function packet(text,stop=false){
  const delta=text?{content:text}:{};
  return 'data: '+JSON.stringify({id:'response',model:'test',choices:[{index:0,delta,finish_reason:stop?'stop':null}]})+'\n\n';
}
const resumeParts=[packet(english?' was':'山坡'),packet(english?' a':echo?'上':'上一片發亮的'),
  packet(english?' cloud.':echo?'':'雲。')+packet('',true)+'data: [DONE]\n\n'];
const responseBytes=Buffer.byteLength(resumeParts.join(''));
export function stream(req,res) {
  let body='';
  req.setEncoding('utf8');
  req.on('data',part=>{body+=part;});
  req.on('end',async()=>{
    const request=JSON.parse(body);
    const item={request,res,closed:false};
    writes.push(item);
    res.on('close',()=>{item.closed=true;});
    res.setHeader('Content-Type','text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    // The first stream is deliberately cut mid-body. The resumed stream
    // advertises a known size so the test can verify every received byte.
    if(writes.length===2)res.setHeader('Content-Length',responseBytes);
    await delay(net.latency+Math.ceil(1000*Buffer.byteLength(body)/net.uploadThroughput));
    if(res.destroyed)return;
    res.flushHeaders();
    await output(res,writes.length===1?packet(prefix):resumeParts[0]);
    console.log('HTTP stream',writes.length,request);
  });
}
export async function verifyNetwork({p,mf,c,cid,api,errs}) {
  const out={engine:p.context().browser().version(),baseline,edited,echo,english,net,elapsed:{},errors:errs};
  const base='/api/conversations/'+cid;
  const mode=await api(p,base,{method:'PUT',body:{settings:{mode:'novel'}}});
  assert.equal(mode.status,200);
  const history=async()=> (await api(p,base+'/messages?limit=60')).body;
  const seen=text=>mf.waitForFunction(text=>Array.from(document.querySelectorAll('.cr-their .xs-orig')).some(e=>e.textContent.includes(text)),text,{timeout:20000});
  const idle=()=>mf.waitForFunction(()=>!WOS.instance().__textStreams.size &&
    !WOS.instance().__generating(WOS.instance().state.who),null,{timeout:25000});
  const drafts=mf.locator('#draft');
  await mf.waitForFunction(()=>WOS.instance()?.__xp && WOS.instance()?.__xm && document.querySelector('#draft'));
  const requests=new Map();
  // Use Chromium's monotonic event times. The Node process may receive
  // callbacks late while a different browser test is busy on the same host.
  const elapsed=(r,event)=>Math.round((event.timestamp-r.started)*1000);
  c.on('Network.requestWillBeSent',e=>{
    if(e.request.url.endsWith('/test-stream'))requests.set(e.requestId,{started:e.timestamp,data:[]});
  });
  c.on('Network.responseReceived',e=>{const r=requests.get(e.requestId);if(r)r.headersMs=elapsed(r,e);});
  c.on('Network.dataReceived',e=>{const r=requests.get(e.requestId);if(r && e.dataLength)r.data.push([elapsed(r,e),e.dataLength]);});
  c.on('Network.loadingFailed',e=>{const r=requests.get(e.requestId);if(r)r.failed=e.errorText;});
  c.on('Network.loadingFinished',e=>{const r=requests.get(e.requestId);if(r)r.complete=elapsed(r,e);});
  await c.send('Network.enable');
  try{
    const started=Date.now();
    const sent=await api(p,base+'/messages',{body:{text:requestText,replyAs:'text',operationId:'weak_http_recovery_1'}});
    assert.equal(sent.status,200,sent.status===200?undefined:JSON.stringify(sent.body).slice(0,110));
    await seen(prefix.trimEnd());
    out.elapsed.inputToFirstText=Date.now()-started;
    assert.equal(writes.length,1);
    const server=writes[0];
    const last=Date.now();
    await output(server.res,packet(ending));
    await seen(partial);
    out.elapsed.secondChunkToText=Date.now()-last;
    const cut=Date.now();
    await p.context().setOffline(true);
    await p.waitForFunction(()=>!navigator.onLine);
    out.offlineAtCut=!await p.evaluate(()=>navigator.onLine);
    // Chromium does not always terminate an already-open event stream on a
    // network transition. Also break the socket to force an incomplete body.
    server.res.destroy();
    await idle();
    const arr=await history();
    const text=arr.filter(m=>m.content===partial), card=arr.filter(m=>m.kind==='system' && m.meta?.cut);
    out.elapsed.disconnectToIdle=Date.now()-cut;
    out.offline={messages:text.length,notices:card.length,
      actions:card[0]?.meta.errActs,original:arr.filter(m=>m.content===requestText).length};
    console.log('offline',out.offline);
    assert.equal(text.length,1);
    assert.equal(card.length,1);
    assert.ok(card[0].meta.errActs.includes('continue'));
    assert.equal(out.offline.original,1);
    assert.equal(writes.length,1);
    assert.ok(server.closed);
    await drafts.fill('離線時的輸入');
    await p.evaluate(()=>__yuwenLocal.flush());
    assert.equal(await drafts.inputValue(),'離線時的輸入');
    const restored=Date.now();
    await p.context().setOffline(false);
    await p.waitForFunction(()=>navigator.onLine);
    out.elapsed.reconnect=Date.now()-restored;
    const button=mf.locator('[data-xe="continue"]').last();
    await button.waitFor({state:'visible',timeout:12000});
    const resume=Date.now();
    await button.click();
    for(let i=0;i<160&&writes.length<2;i++)await new Promise(ok=>setTimeout(ok,80));
    assert.equal(writes.length,2);
    const second=writes[1];
    assert.ok(second.request.containsTail && second.request.continuing);
    const retryUrl='/api/turns/'+encodeURIComponent(text[0].turnId)+'/continue';
    const retry={body:{noticeId:card[0].id}};
    if(!baseline){
      const concurrent=await api(p,retryUrl,retry);
      out.concurrent={status:concurrent.status,joined:concurrent.body.joined};
      assert.equal(concurrent.status,200);
      assert.equal(concurrent.body.joined,true);
    }
    // Wait for the first SSE fragment on the client before supplying its
    // suffix. This exercises a partial overlap spanning independent reads.
    await p.waitForFunction(()=>netReaders[1]?.bytes>0,null,{timeout:12000});
    if(edited){
      const source=arr.find(m=>m.content===requestText);
      const change=await api(p,'/api/messages/'+source.id,{method:'PUT',body:{text:requestText+'（已修改）'}});
      assert.equal(change.status,200);
      assert.ok(change.body.branchId);
      out.createdBranch=true;
    }
    await output(second.res,resumeParts[1]);
    await output(second.res,resumeParts[2],true);
    await idle();
    await p.evaluate(()=>__yuwenLocal.flush());
    const after=await history();
    const replies=after.filter(m=>m.kind==='text'&&m.sender!=='user'&&m.turnId===text[0].turnId);
    out.elapsed.requestToResumed=Date.now()-resume;
    out.recovered={bubbles:replies.length,reply:replies.map(m=>m.content).join(''),
      sameId:replies.length===1&&replies[0].id===text[0].id,
      uniqueTurns:new Set(replies.map(m=>m.turnId)).size,
      sameVariant:replies.every(m=>m.variant===text[0].variant),
      userCount:after.filter(m=>m.content===(edited?requestText+'（已修改）':requestText)).length,noticeCount:after.filter(m=>m.meta?.cut).length,
      draftIntact:await drafts.inputValue()==='離線時的輸入',requests:writes.map(x=>x.request),
      networkEvents:await p.evaluate(()=>netEvents)};
    out.requests=[...requests.values()].map(({started,...stats})=>stats);
    out.readers=await p.evaluate(()=>netReaders);
    console.log('recovered',out.recovered,JSON.stringify(out.requests),out.readers);
    assert.equal(out.readers.length,2);
    assert.equal(out.readers[0].ended,false);
    assert.deepEqual(out.readers[1],{bytes:responseBytes,ended:true,aborted:false});
    assert.equal(out.recovered.userCount,1);
    assert.equal(out.recovered.noticeCount,echo?1:0);
    if(echo){
      const replacement=after.find(m=>m.meta?.cut);
      assert.notEqual(replacement.id,card[0].id);
      assert.ok(replacement.meta.errActs.includes('continue'));
      await button.waitFor({state:'visible',timeout:12000});
    }
    assert.ok(out.recovered.sameVariant && out.recovered.draftIntact);
    assert.equal(writes.length,2);
    assert.equal(requests.size,2);
    assert.ok(out.requests[0].failed && out.requests[1].complete);
    out.resumeBytes=out.requests[1].data.reduce((a,t)=>a+t[1],0);
    assert.equal(out.resumeBytes,responseBytes);
    assert.ok(out.requests.every(r=>r.headersMs>=net.latency));
    assert.ok(second.res.writableFinished);
    assert.deepEqual(out.recovered.networkEvents,['offline','online']);
    if(!baseline){
      assert.equal(out.recovered.reply,expected);
      assert.ok(out.recovered.sameId);
      await seen(expected);
      const late=await api(p,retryUrl,retry);
      out.staleStatus=late.status;
      assert.equal(late.status,409);
      assert.equal(writes.length,2);
    }
    // Read an independent SQLite instance from the acknowledged IndexedDB
    // record instead of inspecting the in-memory handle a second time.
    out.durable=await p.evaluate(async ({cid,id,expected})=>{
      const raw=YWVecMemApp.db.raw;
      const ask=req=>new Promise((resolve,reject)=>{
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
      });
      const store=await ask(indexedDB.open('yuwen-html'));
      try{
        const bytes=await ask(store.transaction('files','readonly').objectStore('files').get(raw.key));
        const database=new raw.db.constructor(bytes);
        try{
          const row=database.exec("SELECT content FROM messages WHERE id=? AND conversation_id=? AND deleted_at IS NULL",[id,cid])?.[0];
          return row?.values.length===1 && row.values[0][0]===expected;
        }finally{database.close();}
      }finally{store.close();}
    },{cid,id:text[0].id,expected});
    if(!baseline)assert.equal(out.durable,true);
    assert.equal(errs.length,0);
    return out;
  }finally{
    for(const entry of writes)entry.res.destroy();
    await p.context().setOffline(false);
  }
}
