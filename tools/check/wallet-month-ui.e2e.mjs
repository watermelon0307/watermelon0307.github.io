// Exercise the real wallet frame and local database. Only transport
// failures and late responses are injected, never ledger amounts.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    sim.now=new Date(2026,9,17,14).getTime();
    const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    db.tx(()=>{
      const add=(id,at,amount,meta='{}')=>db.run("INSERT INTO pay_tx(id,at,amount,kind,title,cat,src,meta) VALUES(?,?,?,'bill',?,'其他','manual',?)",id,at,amount,'小票 '+id,meta);
      add('sep',new Date(2026,8,30).getTime(),3.5);
      for(let i=0;i<1001;i++)add('r'+i,sim.now,-1);
      add('receipt',sim.now,-123.25,JSON.stringify({img:image}));
    });
    const local=fetch;
    window.journal={requests:[],receipts:[],changes:[],aborts:0,legacy:0};
    window.lose='ledger';
    window.fetch=async function(input,init) {
      const {pathname,searchParams,search}=new URL(input.url||input,location.href);
      if(pathname==='/api/pay/tx'&&(!init?.method||init.method==='GET')) journal.legacy++;
      if (pathname.startsWith('/api/pay/tx/') && init?.method==='PUT') {
        const response=await local.call(this,input,init);
        const body=await response.clone().json();
        journal.changes.push([body.tx.length,body.tx.some(t=>!!t.img)]);
        return response;
      }
      if(!/^\/api\/pay\/(ledger|receipt|stats)$/.test(pathname))return local.call(this,input,init);
      const type=pathname.split('/').pop();
      if(type==='ledger')journal.requests.push(search);
      if(type==='receipt')journal.receipts.push(searchParams.get('id'));
      if(window.lose===type){window.lose='';throw Error('test failure')}
      if(window.hold===type){
        window.hold='';
        init.signal.addEventListener('abort',()=>journal.aborts++,{once:true});
        const response=await local.call(this,input,init);
        await new Promise(done=>window.wakeRead=()=>{window.wakeRead=undefined;done()});
        return response;
      }
      return local.call(this,input,init);
    };
    WarmthOS.nav('Pay.html');
  });
  page.setDefaultTimeout(16000);
  const f=page.frameLocator('.wos-win.top.ready iframe[src*="Pay.html"]').last();
  const act=k=>f.locator('[data-a="'+k+'"]').first();
  const sheet=k=>f.locator('.py-sheet [data-s="'+k+'"]');
  const journal=()=>page.evaluate(()=>window.journal);
  const hold=type=>page.evaluate(v=>window.hold=v,type);
  const release=()=>page.evaluate(()=>window.wakeRead());
  const waiting=()=>page.waitForFunction(()=>typeof window.wakeRead==='function');
  const line=id=>f.locator('.py-tx[data-id="'+id+'"]');
  const money=async()=>{
    assert.match(await f.locator('.py-mon .out b').textContent(),/1,124\.25/);
    assert.match(await f.locator('.py-day').first().textContent(),/1,124\.25/);
    assert.match(await f.locator('.py-count').textContent(),/1002/);
    assert.equal(await f.locator('.py-tx').count(),40);
    assert.equal(await f.locator('html').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
  };
  await act('ledger').click();
  await act('retry-ledger').click();
  await line('receipt').waitFor(); await money();
  assert.match(await line('receipt').textContent(),/附單據/);
  assert.deepEqual((await journal()).receipts,[]);
  console.log('全月合計已顯示');
  await hold('receipt');
  await line('receipt').click();
  await waiting();
  await sheet('x').click();
  await line('r1000').click();
  await f.locator('[data-in=title]').waitFor();
  await release();
  assert.equal(await f.locator('[data-in=title]').inputValue(),'小票 r1000');
  await sheet('ok').click();
  await f.locator('.py-sheet').waitFor({state:'detached'});
  await page.evaluate(()=>window.lose='receipt');
  await line('receipt').click(); await sheet('retry').click();
  await f.locator('.py-img img').waitFor();
  assert.ok(await f.locator('.py-img img').evaluate(e=>e.src.startsWith('data:image/png')));
  await sheet('ok').click();
  await f.locator('.py-sheet').waitFor({state:'detached'});
  assert.deepEqual((await journal()).receipts,['receipt','receipt','receipt']);
  console.log('關閉、切換和重讀單據');
  await hold('ledger');
  await act('older').evaluate(b=>{b.click();b.click()});
  await waiting();
  await release();
  await act('newer').waitFor();
  await line('r961').waitFor(); await money();
  assert.equal((await journal()).requests.filter(s=>s.includes('before=')).length,1);
  await line('r961').click();
  await f.locator('[data-in=title]').fill('改名後的帳');
  await sheet('ok').click();
  await f.locator('.py-tx',{hasText:'改名後的帳'}).waitFor();
  await money();
  await act('newer').click();
  await line('receipt').waitFor();
  await money();
  console.log('往返翻頁與原頁修改完成');
  await hold('ledger');
  await act('older').click();
  await waiting();
  await f.locator('[data-a="mon"][data-v="-1"]').click();
  await line('sep').waitFor();
  await release();
  await f.locator('[data-a=rng][data-v=week]').click();
  await f.locator('[data-a=off]').first().waitFor();
  await f.locator('[data-a=rng][data-v=month]').click();
  await line('sep').waitFor();
  assert.equal(await f.locator('.py-tx').count(),1);
  assert.match(await f.locator('.py-mon .in b').textContent(),/3\.50/);
  const final=await journal();
  assert.deepEqual(final.changes,[[8,false],[8,false],[8,false]]);
  assert.equal(final.aborts,2);
  assert.equal(final.legacy,0);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT title FROM pay_tx WHERE id='r961'").title),'改名後的帳');
  console.log('✓ 月明細、雙向翻頁、單據按需讀取、失敗重試、修改保留原頁與舊月份回應隔離',JSON.stringify(final));
},{width:340,height:760});
