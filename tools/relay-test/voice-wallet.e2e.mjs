// Chromium or WebKit -> client fetch wrapper -> loopback llm handler -> isolated SQL.
// The provider boundary only returns deterministic bytes; no external network.
import {strict as assert} from 'node:assert';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {voiceFixture,speechPath} from './voice-fixture.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const {db,handler,uid,state,balance,receipt}=await voiceFixture();
await db.query(`insert into public.warmth_coin_tx(user_id,amount,balance,kind,ref,note)
  select $1,1,4793+n,'grant','test:'||n,'長明細測試' from generate_series(1,207)n`,[uid]);
const observed=[],errors=[],walletLog=[];
const gateway='/functions/v1/llm';
let walletFailure=false,holdWallet,bodyGate,oldEdge=false;
const data=(res,obj,status=200)=>{
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});
  res.end(JSON.stringify(obj));
};
const server=createServer(async (req,res)=>{
  const url=new URL(req.url,'http://localhost'), path=url.pathname;
  try {
    if(path==='/') {
      res.writeHead(200,{'content-type':'text/html'});
      return res.end(`<!DOCTYPE html><meta charset="utf-8"><style>body{margin:0}iframe{border:0;width:100%;height:100vh;display:block}</style>
        <script>
          window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin};
          window.paid=[];window.notices=[];
          window.WarmthOS={rev:2,fetch:(...args)=>window.fetch(...args),toast:m=>notices.push(m)};
          window.login=(user,token)=>localStorage.setItem('yowen_supabase_auth_v1',
            JSON.stringify({access_token:token,user:{id:user}}));
          window.owner=${JSON.stringify(uid)};
          login(owner,'expired');
          window.YowenID={provider:()=>({refresh:async()=>{login(owner,'user-test');return 'user-test';}})};
          window.YWLen={paid:(cost,coins)=>{paid.push([cost,coins]);window.dispatchEvent(new CustomEvent('yw-len-paid'))}};
        </script><script src="/yw-official.js"></script>`);
    }
    if (path.startsWith(gateway)) {
      const sub=path.slice(gateway.length);
      if(sub==='/quota') return data(res,{tier:'lite',limits:{chat:30,ownApi:true},used:{chat:4},items:[]});
      if(oldEdge && sub==='/usage') return data(res,{rcToday:250});
      if(oldEdge && sub==='/wallet') req.url=gateway+'/wallet?limit=40';
      if(sub==='/wallet'){
        walletLog.push(req.method+' '+sub+url.search);
        if(holdWallet) await holdWallet.block;
        if(walletFailure==='invalid') return data(res,{coins:0});
        if(bodyGate){
          const gate=bodyGate;
          res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
          res.write('{"coins":123,');
          gate.started.resolve();
          await gate.done.promise;
          res.end('"tx":[]}');
          return;
        }
        if(walletFailure) return data(res,{error:'unavailable'},503);
      }
      if(sub===speechPath) observed.push({
        auth:req.headers.authorization,receipt:req.headers['x-warmth-voice-id'],key:req.headers['xi-api-key']
      });
      if (!['','/',speechPath,'/wallet','/limits'].includes(sub)) return data(res,{},404);
      const body=[];
      for await (const chunk of req) body.push(chunk);
      const ctrl=new AbortController();
      res.on('close',()=>{ if(!res.writableEnded) ctrl.abort(); });
      const result=await handler(new Request('https://warmth.test'+req.url,{
        method:req.method,headers:req.headers,body:body.length?Buffer.concat(body):undefined,signal:ctrl.signal
      }));
      if (res.destroyed) { await result.body?.cancel();return; }
      res.writeHead(result.status,Object.fromEntries(result.headers));
      if (result.body) for await (const chunk of result.body) res.write(chunk);
      res.end(); return;
    }
    if(path==='/api/providers') return data(res,{providers:[],defaultId:''});
    if(path.startsWith('/api/')) return data(res,{});
    const file=resolve(root,'.'+path);
    if (!file.startsWith(root+sep) || !(path==='/yw-official.js'||path==='/yw-quick.js'||path==='/yw-quick-core.js'||path==='/yw-idn.js'||path.startsWith('/os/'))) return data(res,{},404);
    const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
    let content;
    try {content=await readFile(file);} catch {return data(res,{},404);}
    res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});
    res.end(content);
  } catch(e) {
    if (!res.destroyed && !res.headersSent) errors.push(e.message);
    res.destroy();
  }
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const engine=process.env.CHECK_WEBKIT==='1'?webkit:chromium;
const browser=await engine.launch(engine===webkit?{}:{executablePath:process.env.CHROMIUM_PATH});
try {
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:320,height:700}});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue():route.abort());
  await page.goto(origin);
  await page.evaluate(async path=>{
    const status=await YWOfficial.status(true);
    if(!status.voiceReceipts || !status.voice) throw Error('voice capability');
    window.speak=(headers={})=>fetch('https://api.elevenlabs.io/'+path.slice(4),{
      method:'POST',headers:{'xi-api-key':'warmth-official','content-type':'application/json',accept:'audio/mpeg',...headers},
      body:JSON.stringify({text:'早安'})
    });
    window.onceHeaders=YWOfficial.voiceHeaders('warmth-official');
  },speechPath);
  assert.deepEqual(await page.evaluate(()=>YWOfficial.voiceHeaders('personal')), {});
  assert.deepEqual(await page.evaluate(async()=>{
    const response=await speak(onceHeaders);
    return [response.status,[...new Uint8Array(await response.arrayBuffer())],paid];
  }),[200,[1,2,3,4],[[250,4750]]]);
  assert.equal(observed.length,2);
  assert.ok(observed[0].receipt && observed[0].receipt===observed[1].receipt);
  assert.deepEqual(observed.map(x=>x.key),[undefined,undefined]);
  assert.deepEqual(observed.map(x=>x.auth),['Bearer expired','Bearer user-test']);
  assert.equal(await page.evaluate(async()=> (await speak(onceHeaders)).status),409);
  assert.equal(state.speech,1);
  console.log('✓ 瀏覽器登入換證、重送同一編號，完整讀完才記一筆費用');
  state.mode='open';
  const start=async()=>page.evaluate(async()=>{
    const response=await speak();
    window.voiceReader=response.body.getReader();
    const first=await voiceReader.read();
    return [response.headers.get('x-warmth-voice-id'),[...first.value],paid.length];
  });
  const verifyRefund=async id=>{
    for (let i=0;i<120 && await receipt(id)!=='returned';i++) await wait(25);
    assert.equal(await receipt(id),'returned');
    assert.equal(await balance(),4750);
    assert.equal(await page.evaluate(()=>paid.length),1);
  };
  const [cancelled,part,count]=await start();
  assert.deepEqual([part,count],[[1,2],1]);
  await page.evaluate(()=>voiceReader.cancel());
  await verifyRefund(cancelled);
  const [failed]=await start();
  state.controller.error(Error('interrupted'));
  assert.ok(await page.evaluate(()=>voiceReader.read().then(()=>false,()=>true)));
  await verifyRefund(failed);
  assert.match(await page.evaluate(()=>notices.at(-1)),/中斷/);
  console.log('✓ '+engine.name()+' 收到音訊後取消及連線中斷，結算回復，不寫入本機已付款紀錄');
  const [switched]=await start();
  await page.evaluate(()=>login('different-account','other-token'));
  state.controller.enqueue(new Uint8Array([3]));
  assert.equal(await page.evaluate(()=>voiceReader.read().then(()=>'',e=>e.name)),'AbortError');
  await verifyRefund(switched);
  await page.evaluate(()=>login(owner,'user-test'));
  console.log('✓ 帳號切換中止舊音訊，不把舊明細寫給另一個人');
  await page.evaluate(()=>{
    const f=document.createElement('iframe'); f.src='/os/Store.html#wallet'; document.body.appendChild(f);
  });
  const store=page.frameLocator('iframe');
  await store.locator('#stio .wl-txl').waitFor().catch(async error=>{
    console.error({errors,walletLog,frames:await Promise.all(page.frames().map(f=>f.evaluate(()=>({
      path:location.pathname,hash:location.hash,tab:window.__st?.S?.tab,problem:window.__st?.S?.walletErr,
      content:document.body?.innerText.slice(0,100)
    })).catch(()=>null)))});
    throw error;
  });
  await store.locator('[data-s="txlist"]').first().click();
  const list=store.locator('#sttxl'), voice=store.locator('[data-s="txf"][data-k="voice"]');
  const dialog=await store.getByRole('dialog').elementHandle();
  await list.locator('.st-li.tx').first().waitFor();
  assert.equal(await list.locator('.st-li.tx').count(),200);
  await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
  assert.equal(await reloadVisible(),true);
  async function reloadVisible() {
    return store.locator('[data-s="txretry"]').evaluate(el=>{
      const bounds=el.getBoundingClientRect();
      return bounds.top>0 && bounds.bottom<innerHeight && document.elementFromPoint(
        bounds.left+bounds.width/2,bounds.top+bounds.height/2)===el;
    });
  }
  await voice.click();
  assert.equal(await dialog.evaluate(el=>el.isConnected),true);
  assert.equal(await list.evaluate(el=>el.scrollTop),0);
  await list.getByText(/官方語音/).first().waitFor();
  assert.equal(await list.locator('.st-li.tx').count(),7);
  assert.equal(await list.locator('.st-li.tx .tx').count(),7);
  assert.equal(await list.locator('details').count(),7);
  const row=list.locator('details').first();
  await row.locator('summary').click();
  assert.match(await row.locator('.st-ref').innerText(), /voice:[a-f0-9-]{36}/);
  assert.equal(await row.locator('.st-ref').isVisible(),true);
  await row.locator('summary').press('Enter');
  assert.equal(await row.locator('.st-ref').isVisible(),false);
  // Same scripts and authenticated transport as the real floating balance,
  // in a new page, without the store's own receipt refreshes.
  const badge=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  badge.on('pageerror',e=>errors.push(e.message));
  await badge.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const requested=[];
  badge.on('request',request=>{
    const {pathname,search}=new URL(request.url());
    if(pathname.startsWith(gateway+'/wallet') || pathname.endsWith('/usage'))requested.push(pathname.slice(gateway.length)+search);
  });
  await badge.goto(origin);
  await badge.evaluate(()=>login(owner,'user-test'));
  for (const path of ['/yw-quick-core.js','/yw-quick.js']) await badge.addScriptTag({url:path});
  const compact='/wallet?summary=1';
  const counters=compact+'&today=1';
  const run=patch=>badge.evaluate(async patch=>{
    const h=YWQuickHub, Q=YWQuick;
    Q.setCfg({float:{...Q.cfg().float,...patch}});
    await h.__w.busy;
    return [h.__w.coins,h.__w.today,h.__w.tx];
  },patch);
  assert.deepEqual(await run({on:true,disp:'priv',priv:true}),[null,null,null]);
  assert.deepEqual(await run({disp:'icon',priv:false,low:false,day:false}),[null,null,null]);
  assert.deepEqual(requested,[]);
  assert.deepEqual(await run({disp:'full'}),[4750,null,null]);
  assert.deepEqual(requested.splice(0),[compact]);
  assert.deepEqual(await run({day:true}),[4750,250,null]);
  assert.deepEqual(requested.splice(0),[counters]);
  assert.deepEqual(await badge.evaluate(async()=>{
    const burst=Array.from({length:30},()=>YWQuickHub.__sync(true));
    await Promise.all(burst);
    return [new Set(burst).size,YWQuickHub.__w.today];
  }),[1,250]);
  assert.deepEqual(requested.splice(0),[counters]);
  // On a new sign-in the shortcut schedules a balance refresh. Opening
  // the same view immediately can satisfy it first. Exercise the full
  // delay with the live widget so a late second GET is observable.
  await badge.evaluate(async()=>{
    dispatchEvent(new Event('yw-official-account'));
    await YWQuickHub.__sync(true);
  });
  await badge.waitForTimeout(1000);
  assert.deepEqual(requested.splice(0),[counters],'redundant login refresh');
  // Full and compact views joining in either order should share one
  // statement. The compact subscriber never gets history or payment data.
  for(const direction of [0,1]) {
    const joined=await badge.evaluate(async direction=>{
      const slots=[()=>YWOfficial.wallet(1,{summary:true,today:true}),()=>YWOfficial.wallet(200)];
      const [first,second]=await Promise.all([slots[direction](),slots[1-direction]()]);
      const [a,b]=direction?[second,first]:[first,second];
      return [a.coins,a.rcToday,'tx' in a,'pay' in a,b.tx.length];
    },direction);
    assert.deepEqual(joined,[4750,250,false,false,200]);
    assert.deepEqual(requested.splice(0),['/wallet?limit=200&today=1']);
  }
  // A legacy edge still returns the full statement. Read usage once on
  // those servers, but never forward the statement to the badge.
  oldEdge=true;
  assert.deepEqual(await badge.evaluate(async()=>{
    const w=await YWQuickHub.__sync(true);
    return [w.coins,w.today,w.tx];
  }),[4750,250,null]);
  assert.deepEqual(requested.splice(0),[counters,'/usage']);
  oldEdge=false;
  walletFailure='invalid';
  assert.deepEqual(await badge.evaluate(async()=>{
    const w=await YWQuickHub.__sync(true);
    return [w.coins,!!w.err,w.tx];
  }),[4750,true,null]);
  assert.deepEqual(requested.splice(0),[counters]);
  walletFailure=false;
  // The receipt arrives before the balance body. Neither the badge nor
  // its per-day amount may rewind to that earlier response.
  bodyGate={started:Promise.withResolvers(),done:Promise.withResolvers()};
  const receiving=badge.waitForResponse(r=>r.url().endsWith(counters));
  await badge.evaluate(()=>{window.old=YWQuickHub.__sync(true);});
  await receiving;
  await badge.evaluate(()=>dispatchEvent(new CustomEvent('yw-len-paid',{detail:{coins:4700,rc:50}})));
  bodyGate.done.resolve();bodyGate=null;
  assert.deepEqual(await badge.evaluate(async()=>{
    await window.old;
    return [YWQuickHub.__w.coins,YWQuickHub.__w.tx];
  }),[4700,null]);
  assert.deepEqual(requested.splice(0),[counters]);
  // Changing to another account during a compact request must also
  // discard a partial body. Restore the test identity after the check.
  bodyGate={started:Promise.withResolvers(),done:Promise.withResolvers()};
  const last=badge.waitForResponse(r=>r.url().endsWith(counters));
  await badge.evaluate(()=>{window.old=YWQuickHub.__sync(true);});
  await last;
  await badge.evaluate(()=>{
    login('different-account','other-token');
    dispatchEvent(new Event('yw-official-auth'));
  });
  bodyGate.done.resolve();bodyGate=null;
  assert.deepEqual(await badge.evaluate(async()=>{
    await window.old;
    const {coins,today,tx}=YWQuickHub.__w;
    login(owner,'user-test');
    return [coins,today,tx];
  }),[null,null,null]);
  assert.deepEqual(requested.splice(0),[counters]);
  state.badSummary={balance:{coins:4750,bonus:0,daily:0},rcToday:null};
  await badge.evaluate(()=>YWQuickHub.__sync(true).then(()=>{}));
  assert.equal(await badge.evaluate(()=>YWQuickHub.__w.today),null);
  assert.deepEqual(requested.splice(0),[counters]);
  state.badSummary=null;
  holdWallet=Promise.withResolvers();holdWallet.block=holdWallet.promise;
  const sent=badge.waitForRequest(r=>r.url().endsWith(counters));
  await badge.evaluate(()=>{window.checking=YWQuickHub.__sync(true);});
  await sent;
  await badge.evaluate(()=>YWQuickHub.open('balance'));
  const expanded=badge.waitForRequest(r=>r.url().endsWith('/wallet?limit=40&today=1'));
  assert.equal(requested.length,1);
  await badge.locator('.yq-chip[data-q="t"][data-v="l"]').click();
  await expanded;
  holdWallet.resolve();holdWallet=null;
  assert.deepEqual(await badge.evaluate(async()=>{
    await Promise.all([window.checking,YWQuickHub.__w.busy]);
    const w=YWQuickHub.__w;
    return [w.coins,w.today,w.tx?.length];
  }),[4750,250,40]);
  assert.deepEqual(requested.splice(0),[counters,'/wallet?limit=40&today=1']);
  await badge.close();
  console.log('✓ 只查所需的餘額與今日用量，帳單共用查詢，開啟途中補齊明細');
  const beforeReads=walletLog.length;
  assert.equal(await page.evaluate(async()=>{
    const pending=Array.from({length:20},()=>YWOfficial.wallet(200));
    const w=await Promise.all(pending);
    return new Set(pending).size===1 && w.every(x=>x.coins===4750 && x.tx.length===200);
  }),true);
  assert.deepEqual(walletLog.slice(beforeReads),['GET /wallet?limit=200']);
  const savedCalls=walletLog.length;
  const reload=store.locator('[data-s="txretry"]');
  holdWallet=Promise.withResolvers();holdWallet.block=holdWallet.promise;
  await reload.click();
  await store.locator('#sttxl[aria-busy="true"]').waitFor();
  await store.locator('[data-s="txf"][data-k="refund"]').click();
  holdWallet.resolve();holdWallet=null;
  await store.locator('#sttxl:not([aria-busy])').waitFor();
  assert.equal(await list.locator('.st-li.tx').count(),3);
  assert.deepEqual(walletLog.slice(savedCalls),['GET /wallet?limit=200']);
  walletFailure=true;await reload.click();
  await list.getByRole('alert').waitFor();
  assert.equal(await list.locator('.st-li.tx').count(),3);
  walletFailure='invalid';
  await reload.click();
  await store.locator('#sttxl:not([aria-busy])').waitFor();
  await list.getByRole('alert').waitFor();
  assert.equal(await list.locator('.st-li.tx').count(),3);
  walletFailure=false;
  await reload.click();
  await list.getByRole('alert').waitFor({state:'detached'});
  await voice.click();
  for(const [width,height] of [[320,800],[349,740],[350,740],[390,800],[768,800],[1440,800],[844,390],[667,320]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    const bounds=await list.evaluate(el=>{
      const box=el.closest('.st-sheet');
      const buttons=[...box.querySelectorAll('[data-s="txf"],.st-tx-actions button')].map(b=>b.getBoundingClientRect());
      const area=document.getElementById('stroot').getBoundingClientRect();
      return {overflow:box.scrollWidth-box.clientWidth,targets:buttons.length,
        offset:[document.body.scrollTop,document.body.scrollLeft,scrollX,scrollY,area.left,area.top],
        fits:area.left>=-1 && area.top>=-1 && area.right<=innerWidth+1 && area.bottom<=innerHeight+1,
        minSide:Math.min(...buttons.flatMap(b=>[b.height,b.width])),
        footer:buttons.at(-1).bottom,visible:box.getBoundingClientRect().bottom};
    });
    if(process.env.VOICE_SHOTS) await page.screenshot({path:process.env.VOICE_SHOTS+'-'+width+'.png'});
    assert.ok(bounds.fits && bounds.targets===9 && bounds.overflow<=1 && bounds.minSide>=44 &&
      bounds.footer<=bounds.visible+1,JSON.stringify({width,height,...bounds}));
  }
  await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
  assert.ok(await list.evaluate(el=>el.scrollTop>0 && el.lastElementChild.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1));
  const beforeReceipt=walletLog.length;
  const split=await page.evaluate(async()=>{
    const first=YWOfficial.wallet(40);
    const same=YWOfficial.wallet(1);
    dispatchEvent(new CustomEvent('yw-len-paid',{detail:{coins:4750,rc:0}}));
    const current=YWOfficial.wallet(40);
    const shared=YWOfficial.wallet(1);
    const states=await Promise.all([first,same,current,shared]);
    return [same===first,current!==first,shared===current,states.every(s=>s.coins===4750)];
  });
  assert.deepEqual(split,[true,true,true,true]);
  // The paid event also starts a 200-row statement refresh. This can
  // outlive both 40-row queries. Wait for its actual render, otherwise
  // the following read may correctly join it and never open the gate.
  await store.locator('#sttxl:not([aria-busy]) .st-li.tx').first().waitFor();
  assert.equal(await list.locator('.st-li.tx').count(),7);
  assert.deepEqual(walletLog.slice(beforeReceipt).sort(),['GET /wallet?limit=200','GET /wallet?limit=40'],
    'one statement before and one after the receipt');
  bodyGate={started:Promise.withResolvers(),done:Promise.withResolvers()};
  const late=page.evaluate(()=>YWOfficial.wallet(200).then(()=>'leak',e=>e.message));
  let deadline;
  try {
    await Promise.race([
      bodyGate.started.promise,
      late.then(()=>{ throw Error('Expected a fresh statement request'); }),
      new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('Missing statement response headers')),8000);})
    ]);
  } finally { clearTimeout(deadline); }
  await page.evaluate(()=>login('other-account','other-token'));
  bodyGate.done.resolve();
  assert.match(await late,/帳號已變更/);
  assert.deepEqual(errors,[]);
  console.log('✓ 錢包語音明細、篩選競態、讀取失敗與核對、200 筆及 8 種直橫向尺寸');
} finally {
  bodyGate?.done.resolve();
  holdWallet?.resolve();
  await browser.close(); server.close(); server.closeAllConnections();
  await db.close();
}
