// Earnings pagination and all-or-nothing exports. Only local test receipts.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,base,browser,srv}=await localBrowser();
try {
  const errors=[], downloads=[], requests=[];
  let fail=false,block, release;
  const entries=Array.from({length:563},(_,i)=>({
    id:'00000000-0000-0000-0000-'+String(10000-i).padStart(12,'0'),paid_at:'2026-12-01T16:20:00+08:00',
    title:i===1?'=A1':'作品'+i,sku:'sku'+i,category:'theme',channel:'ios_cn',
    amount_fen:1200,channel_fen:300,channel_bp:2500,platform_fen:90,take_bp:1000,take_by:'tier',
    creator_fen:810,refunded_fen:0,status:'paid',settle_at:'2026-12-08T16:20:00+08:00'
  }));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('download',d=>downloads.push(d));
  await page.addInitScript(()=>{
    localStorage.setItem('warmth.lang','zh-Hant');
    window.actor={id:'author'};
    window.YowenID={session:()=>actor,accessToken:async()=>actor.id};
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin};
  });
  await page.route('**/*', async route=>{
    const request=route.request(),url=new URL(request.url());
    const path=url.pathname;
    if (url.origin!==base) return route.abort();
    if (path.endsWith('/yowen-auth-config.js')) return route.fulfill({contentType:'application/javascript',body:''});
    if (!path.startsWith('/rest/v1/')) return route.continue();
    const respond=(json,status=200)=>route.fulfill({json,status}).catch(()=>{});
    const author=request.headers().authorization?.slice(7);
    if (path.endsWith('/warmth_creator_summary')) return respond({tier:'free',balance:{available_fen:0}});
    if (path.endsWith('/warmth_creator_withdrawals')) return respond([]);
    if (!path.endsWith('/warmth_market_orders')) return respond({},404);
    const n=+url.searchParams.get('limit');
    const key=url.searchParams.get('or')?.match(/id\.lt\.([a-f0-9-]{36})/)?.[1];
    const start=key ? entries.findIndex(row=>row.id===key)+1 : 0;
    requests.push([start,n,author]);
    if (block && n===201) await new Promise(ok=>{release=ok;});
    if (fail && start===200) return respond({message:'network'},503);
    return respond(author==='author'?entries.slice(start,start+n):[]);
  });
  const waitRows=(first,n=40)=>page.waitForFunction(([first,n])=>{
    const rows=document.querySelectorAll('.cm-order');
    return rows.length===n && (!n || rows[0].querySelector('header b').textContent==='作品'+first);
  },[first,n]);
  const click=a=>page.locator('[data-c="'+a+'"]').click();
  await page.goto(base+'/os/Creator.html');
  await waitRows(0);
  assert.equal(requests.length,1);
  await click('next'); await waitRows(40);
  await click('next'); await waitRows(80);
  await click('prev'); await waitRows(40);
  assert.deepEqual(requests.map(x=>x[0]),[0,40,80,40]);
  const [download]=await Promise.all([page.waitForEvent('download'),click('csv')]);
  const csv=(await readFile(await download.path(),'utf8')).trim().split('\r\n');
  assert.equal(csv.length,entries.length+1);
  assert.equal(new Set(csv.slice(1).map(x=>x.split(',')[2])).size,entries.length);
  assert.ok(csv[2].includes("'=A1"));
  assert.ok(csv.at(-1).includes('作品562'));
  assert.deepEqual(requests.slice(-3).map(x=>x[0]),[0,200,400]);
  fail=true;
  await click('csv');
  await page.waitForFunction(()=>document.getElementById('cmtoast').textContent.includes('中斷'));
  assert.equal(downloads.length,1);
  fail=false;block=true;
  await click('csv');
  for (let i=0;i<100 && !release;i++) await page.waitForTimeout(20);
  assert.ok(release);
  await click('csv');
  release(); release=null;
  await page.waitForFunction(()=>document.querySelector('[data-c=csv]').textContent.includes('全部'));
  await click('csv');
  for (let i=0;i<100 && !release;i++) await page.waitForTimeout(20);
  assert.ok(release);
  await page.evaluate(()=>{actor={id:'other'}; document.dispatchEvent(new CustomEvent('yowen:authenticated'));});
  await waitRows(0,0); release();
  await page.waitForSelector('.cm-quiet');
  assert.equal(await page.locator('[data-c=csv]').count(),0);
  assert.equal(downloads.length,1);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({maxRows:40,exported:csv.length-1,downloads:downloads.length,ok:true}));
} finally { await browser.close();srv.close(); }
