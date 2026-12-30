// Exercise the public empty-profile lookup API of the real cloud module.
// The private fixture records only method, scope and cancellation. No server
// credentials, saved files, production account or billable operations.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
try {
  page.setDefaultTimeout(18000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.name));
  await page.goto(base+'/offline.html');
  await page.evaluate(()=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin};
    window.__yuwenLocal={ok:true,files(){},flush(){},put(){}};
    window.YWIdn={isCurrent:()=>true,scope:'one',account:'viewer'};
    window.counters={auth:0,aborts:0,calls:[]};
    window.auth=()=>Promise.resolve('local.'+btoa(JSON.stringify({sub:YWIdn.account}))+'.fixture');
    window.YowenID={accessToken:()=>{counters.auth++;return auth();}};
    window.fetch=async (url,options)=>{
      if(!url.endsWith('/rest/v1/rpc/warmth_save_history_list')||options.method!=='POST'){
        counters.calls.push('unexpected');
        throw new Error('Unexpected background request');
      }
      const scope=JSON.parse(options.body).p_scope;
      counters.calls.push(scope);
      await new Promise((resolve,reject)=>{
        options.signal.addEventListener('abort',()=>{
          counters.aborts++;
          reject(new DOMException('Closed','AbortError'));
        },{once:true});
        window.completeHistory=resolve;
      });
      return Response.json([{summary:{chars:0}},{id:scope,summary:{chars:1}}]);
    };
  });
  await page.addScriptTag({url:base+'/yw-cloud-save.js'});
  const stats=()=>page.evaluate(()=>counters);
  await page.evaluate(()=>{
    YowenID.session=()=>({id:YWIdn.account});
    window.pair=Promise.all([YWCloud.goodHistory(),YWCloud.goodHistory()]);
  });
  await page.waitForFunction(()=>!!window.completeHistory);
  assert.deepEqual(await stats(),{auth:1,aborts:0,calls:['one']});
  assert.deepEqual(await page.evaluate(async()=>{
    completeHistory();
    return (await pair).map(h=>h?.id);
  }),['one','one']);
  await page.evaluate(()=>{
    window.older=YWCloud.goodHistory();
  });
  await page.waitForFunction(()=>counters.calls.length===2);
  await page.evaluate(()=>{
    YWIdn.scope='two';
    window.newer=YWCloud.goodHistory();
  });
  await page.waitForFunction(()=>counters.calls.length===3);
  assert.equal(await page.evaluate(()=>older),null);
  assert.equal(await page.evaluate(()=>{completeHistory();return newer.then(h=>h.id);}), 'two');
  assert.deepEqual(await stats(),{auth:3,aborts:1,calls:['one','one','two']});
  await page.evaluate(()=>{ window.pending=YWCloud.goodHistory(); });
  await page.waitForFunction(()=>counters.calls.length===4);
  assert.deepEqual(await page.evaluate(async()=>{
    dispatchEvent(new Event('pagehide'));
    return [await pending,await YWCloud.goodHistory()];
  }),[null,null]);
  await page.evaluate(()=>{
    dispatchEvent(new Event('pageshow'));
    const old=window.auth;
    window.auth=()=>new Promise(ok=>{window.continueToken=()=>{ window.auth=old;ok(old()); };});
    window.late=YWCloud.goodHistory();
  });
  await page.waitForFunction(()=>typeof window.continueToken==='function');
  assert.equal(await page.evaluate(()=>{
    dispatchEvent(new Event('pagehide'));
    dispatchEvent(new Event('pageshow'));
    continueToken();
    return late;
  }),null);
  assert.deepEqual(await stats(),{auth:5,aborts:2,calls:['one','one','two','two']});
  await page.evaluate(()=>{window.last=YWCloud.goodHistory();});
  await page.waitForFunction(()=>counters.calls.length===5);
  assert.equal(await page.evaluate(()=>{completeHistory();return last.then(h=>h.id);}), 'two');
  await page.evaluate(()=>{window.departing=YWCloud.goodHistory();});
  await page.waitForFunction(()=>counters.calls.length===6);
  assert.deepEqual(await page.evaluate(async()=>{
    const navigate=dispatchEvent(new Event('beforeunload',{cancelable:true}));
    return [navigate,await departing,counters.aborts];
  }),[true,null,3]);
  // If navigation is cancelled, a new reader can use the active document.
  await page.evaluate(()=>{window.retry=YWCloud.goodHistory();});
  await page.waitForFunction(()=>counters.calls.length===7);
  assert.equal(await page.evaluate(()=>{completeHistory();return retry.then(h=>h.id);}), 'two');
  assert.deepEqual(errors,[]);
  console.log('PASS history lookup is shared per profile, cancellable and scoped to one visit');
} finally { await browser.close();srv.close(); }
