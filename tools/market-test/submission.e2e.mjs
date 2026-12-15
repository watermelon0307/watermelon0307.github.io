// Browser-side fault injection using real local market, bridge and draft storage.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,base,browser,srv}=await localBrowser();
try {
  const errors=[], submissions=[], released=[], receipts=new Map();
  let mode='lost', waitForReply, cancelled=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>{if(r.failure()?.errorText.includes('ABORT')) cancelled++;});
  await page.addInitScript(()=>{
    window.actor={id:'author',nick:'夏'};
    localStorage.setItem('yowen_session',JSON.stringify(actor));
    window.YowenID={session:()=>actor,accessToken:async()=>actor?.id};
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin};
  });
  await page.route('**/*', async route=>{
    const request=route.request(), url=new URL(request.url());
    if (url.origin!==base) return route.abort();
    const path=url.pathname;
    if (!path.startsWith('/functions/v1/llm/market/')) return route.continue();
    const respond=(json,status=200)=>route.fulfill({status,json}).catch(()=>{});
    const author=request.headers().authorization?.slice(7);
    if (path.endsWith('/list')) {
      const list=url.searchParams.has('mine') ? released.filter(x=>x.by===author) : [];
      return respond({signedIn:!!author,list});
    }
    if (path.endsWith('/item')) return respond(released.find(x=>x.id===+url.searchParams.get('id')&& x.by===author));
    if (!path.endsWith('/submit')) return respond({error:'Unexpected path'},400);
    const data = request.postDataJSON();
    submissions.push(data);
    if (mode==='rate') return respond({code:'MARKET_RATE',error:'請稍後再試'},429);
    const key=author+'/'+data.operationId, dup=receipts.has(key);
    if (!dup) {
      const item={...data,id:released.length+1, by:author, mine:true, status:'pending',descr:data.desc,created_at:new Date().toISOString()};
      released.push(item); receipts.set(key,item);
    }
    if (mode==='lost') return route.abort('failed');
    if (mode==='hold') await new Promise(ok=>{waitForReply=ok;});
    if (mode==='bad') return respond({});
    return respond({id:receipts.get(key).id,status:'pending',duplicate:dup});
  });
  const by=selector=>page.locator(selector);
  const click=m=>by('[data-m="'+m+'"]:visible').first().click();
  const open=async()=>{await click('upload');await by('#mk-ut').waitFor();};
  const account=async id=>page.evaluate(id=>{
    window.actor={id,nick:id};
    localStorage.setItem('yowen_session',JSON.stringify(actor));
    document.dispatchEvent(new CustomEvent('yowen:authenticated'));
  },id);
  const rights=()=>by('#mk-rights').selectOption('original');
  const until=async fn=>{for(let i=0;i<300;i++){if(fn())return;await page.waitForTimeout(20);} throw Error('Missing server request');};
  await page.goto(base+'/os/Market.html');
  await open();
  await by('#mk-ut').fill('雲上');
  await by('#mk-ud').fill('離線草稿 · 夏');
  await by('#mk-ug').fill('藍色 清晨');
  await click('send');
  assert.equal(submissions.length,0);
  await rights();
  await by('#mk-pvfile').setInputFiles({name:'scenery.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
  await by('.mk-pvimg img').waitFor();
  await click('close');
  await page.reload(); await open();
  assert.equal(await by('#mk-ut').inputValue(),'雲上');
  assert.equal(await by('#mk-rights').inputValue(),'original');
  assert.equal(await by('.mk-pvimg img').count(),1);
  await account('other');
  assert.equal(await by('#mk-ut').count(),0);
  await open();
  assert.notEqual(await by('#mk-ut').inputValue(),'雲上');
  await account('author');
  await open();
  assert.equal(await by('#mk-ud').inputValue(),'離線草稿 · 夏');
  // The server receives the work, but the acknowledgement is lost.
  await by('[data-m=send]').evaluate(btn=>{btn.click();btn.click();});
  await by('[data-m=revise]').waitFor();
  assert.equal(submissions.length,1);
  assert.match(submissions[0].operationId,/^[0-9a-f]{32}$/);
  assert.ok(await by('#mk-ut').isDisabled());
  await page.reload(); await open();
  mode='success';
  await click('send');
  await by('#mk-mine [data-open]').waitFor();
  assert.deepEqual(submissions[1],submissions[0]);
  assert.equal(released.length,1);
  await by('#mk-mine [data-open]').click();
  await by('[data-d=version]').click();
  await by('#mk-uv').fill('1'); await rights(); await click('send');
  assert.equal(submissions.length,2);
  await by('#mk-uv').fill('2');
  mode='hold'; await click('send'); await until(()=>!!waitForReply);
  assert.equal(submissions[2].previousId,1);
  assert.notEqual(submissions[2].operationId,submissions[0].operationId);
  await click('close'); await open(); waitForReply();
  assert.equal(await by('#mk-uv').inputValue(),'2');
  mode='bad';await click('send');
  await page.waitForFunction(()=>document.getElementById('mk-draft-state')?.textContent.includes('未取得完整回應'));
  assert.deepEqual(submissions[3],submissions[2]);
  assert.equal(released.length,2);
  mode='success'; await click('send');
  await page.waitForFunction(()=>document.querySelectorAll('#mk-mine [data-open]').length===2);
  assert.deepEqual(submissions[4],submissions[2]);
  await open();
  await by('#mk-ut').fill('另一份');
  mode='rate'; await rights(); await click('send');
  await page.waitForFunction(()=>!document.getElementById('mk-ut')?.disabled && document.getElementById('mk-draft-state')?.textContent.includes('請稍後'));
  await by('#mk-ut').fill('未送出的草稿');
  await click('close'); await open();
  assert.equal(await by('#mk-ut').inputValue(),'未送出的草稿');
  await click('discard'); await click('discard'); await open();
  assert.notEqual(await by('#mk-ut').inputValue(),'未送出的草稿');
  await by('#mk-ut').fill('空間不足'); await rights();
  await page.evaluate(()=>{const ns=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(this===sessionStorage)throw new DOMException('quota','QuotaExceededError');ns.call(this,k,v)};});
  await click('send');
  assert.equal(submissions.length,6);
  assert.equal(await by('#mk-ut').inputValue(),'空間不足');
  assert.match(await by('#mk-draft-state').textContent(),/無法儲存/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({received:submissions.length,items:released.length,cancelled,ok:true}));
} finally {
  await browser.close();
  srv.close();
}
