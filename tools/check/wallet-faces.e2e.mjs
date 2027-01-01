// A real local wallet in its OS frame. Hold a response after reading it
// from the current save, to cover rapid tab changes and profile revisions.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  await page.evaluate(()=>{
    const db=YWVecMemApp.db;
    const avatar='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    db.tx(()=>{
      for(let i=0;i<90;i++){
        db.run("INSERT INTO characters(id,name,kind,data,avatar,created_at,updated_at) VALUES(?,?,'custom','{}',?,?,?)",
          'cost'+i,'同學'+i,avatar,10000+i,10000+i);
      }
    });
    const local=window.fetch;
    window.tally={summary:0,full:0,groups:[],aborted:0};
    window.holdFace=true;
    window.fetch=async function(input,init) {
      const {pathname,searchParams}=new URL(input.url||input,location.href);
      const view=searchParams.get('view');
      if(pathname==='/api/pay'){
        if(view==='summary'){
          tally.summary++;
          if(window.loseFirst){window.loseFirst=false;throw Error('test outage')}
        }else tally.full++;
      }
      if(pathname==='/api/characters'&&view==='friend-cards'&&searchParams.has('avatar')){
        tally.groups.push(searchParams.getAll('avatar').length);
        init.signal.addEventListener('abort',()=>tally.aborted++,{once:true});
        const res=await local.call(this,input,init);
        if(window.holdFace){
          window.holdFace=false;
          await new Promise(ok=>window.releaseFace=ok);
        }
        return res;
      }
      return local.call(this,input,init);
    };
    window.loseFirst=true;
    WarmthOS.nav('Pay.html');
  });
  page.setDefaultTimeout(17500);
  const frame=page.frameLocator('.wos-win.top.ready iframe[src*="Pay.html"]').last();
  const stats=()=>page.evaluate(()=>tally);
  console.log('wallet mounted');
  const tab=name=>frame.locator('.py-tabs [data-t="'+name+'"]').click();
  await frame.getByText('重試',{exact:true}).click();
  await frame.locator('.py-acts').waitFor();
  const start=await stats();
  assert.equal(start.full,0);
  assert.equal(start.summary,2);
  assert.deepEqual(start.groups,[]);
  await tab('me');
  await frame.locator('[data-pay-face]').first().waitFor();
  assert.equal(await frame.locator('[data-pay-face]').count(),60);
  await page.waitForFunction(()=>window.releaseFace);
  assert.ok((await stats()).groups[0]<=12);
  await tab('wallet');
  await page.evaluate(()=>releaseFace());
  assert.ok((await stats()).aborted>=1);
  assert.equal(await frame.locator('.py-av img').count(),0);
  // The viewer revision has changed. Never paint a delayed image onto
  // the replacement list. Re-fetch the projected roster just once.
  const before=await stats();
  await page.evaluate(()=>{
    for(let i=0;i<90;i++) YWVecMemApp.bus.publish({type:'refresh',scope:'soul:cost'+i});
  });
  await page.waitForTimeout(700);
  assert.deepEqual(await stats(),before,'A life tick must not reload wallet totals');
  await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET name=? WHERE id=?", '改名了','cost0'));
  await tab('me');
  await frame.getByText('改名了',{exact:true}).first().waitFor();
  await frame.locator('.py-av img').first().waitFor();
  assert.equal((await stats()).summary,before.summary+1);
  console.log('first faces',JSON.stringify(await stats()));
  const lead=await frame.locator('.py-av img').count();
  assert.ok(lead>0 && lead<20);
  await frame.locator('#pyview').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await frame.locator('[data-pay-face="cost59"] img').waitFor();
  await frame.locator('[data-pay-face="cost0"] img').waitFor({state:'detached'});
  const end=await frame.locator('.py-av img').count();
  assert.ok(end>0 && end<20);
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  const parked=page.frameLocator('.wos-win iframe[src*="Pay.html"]').last();
  await parked.locator('html.wos-covered').waitFor({state:'attached'});
  await parked.locator('.py-av img').first().waitFor({state:'detached'});
  const hidden=await stats();
  await page.evaluate(()=>{for(let i=0;i<12;i++)YWVecMemApp.bus.publish({type:'refresh'})});
  await page.waitForTimeout(650);
  assert.deepEqual(await stats(),hidden);
  await page.evaluate(()=>WarmthOS.back());
  await page.waitForFunction(n=>tally.summary>n,hidden.summary);
  await frame.locator('.py-av img').first().waitFor();
  const result=await stats();
  assert.ok(result.groups.every(n=>n>0&&n<=12));
  assert.equal(result.summary,hidden.summary+1);
  assert.equal(result.full,0);
  await page.evaluate(()=>{
    for(let i=0;i<8;i++)YWVecMemApp.bus.publish({type:'refresh',scope:'wallet'});
  });
  await page.waitForFunction(n=>tally.summary>n,result.summary);
  await page.waitForTimeout(540);
  const latest=await stats();
  assert.equal(latest.summary,result.summary+1);
  console.log('wallet faces',JSON.stringify({lead,end,...result,soulRefreshes:0,walletRefreshes:latest.summary-result.summary}));
  console.log('✓ 首頁不讀頭像，可重試。改名後重取，取消舊批次，背景不刷新，回來只讀一次。');
},{width:390,height:844});
