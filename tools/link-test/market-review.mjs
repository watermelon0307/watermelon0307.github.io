// For loopback integration tests only.
import assert from 'node:assert/strict';
const service=process.env.LOCAL_SERVICE, api=process.env.LOCAL_SUPABASE_URL;
assert(service&&/^http:\/\/127\.0\.0\.1:\d+$/.test(api));
export async function ops(method,args) {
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
export async function moderate(p,id,privateLine) {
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
    assert.doesNotMatch(await consoleUI.locator('#mklist').textContent(),privateLine);
    await consoleUI.locator('[data-o=mk-see][data-id="'+id+'"]').click();
    const ack=consoleUI.locator('#mkreview'+id);
    await ack.waitFor();
    assert.match(await consoleUI.locator('#mkc'+id+' pre').textContent(),privateLine);
    await approve.click();
    assert.deepEqual(calls,[]);
    await ack.check();
    await consoleUI.locator('[data-o=mk-st][data-k=reported]').click();
    await ack.waitFor({state:'detached'});
    assert.doesNotMatch(await consoleUI.locator('#mklist').textContent(),privateLine);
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
export {api};
