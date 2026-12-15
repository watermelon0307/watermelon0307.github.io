// Real course assets. Set ACADEMY_BASELINE=1 to measure the original view.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,base,browser,srv}=await localBrowser();
try {
  const baseline=!!process.env.ACADEMY_BASELINE, errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  let downloads=0;
  page.on('request',r=>{if(r.url().includes('academy/ja.json'))downloads++;});
  const by=s=>page.locator(s);
  const btn=(a,v)=>by('[data-a="'+a+'"]'+(v?'[data-v="'+v+'"]':'')).first();
  const click=(a,v)=>btn(a,v).click();
  await page.goto(base+'/os/Academy.html#ja');
  await click('book');
  await by('#acq').waitFor();
  const read=await page.evaluate(()=>{
    const field=document.getElementById('acq'), start=performance.now();
    const count=document.querySelectorAll('.ac-words button').length;
    let same=0;
    for(let i=0;i<60;++i) {
      const el=document.getElementById('acq');
      el.value=['あ','a','い','','の',''][i%6];
      el.dispatchEvent(new Event('input',{bubbles:true}));
      if(document.getElementById('acq')===field)same++;
    }
    return {count,same,ms:+(performance.now()-start).toFixed(2)};
  });
  const visible=await page.evaluate(async()=>{
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve)), samples=[], sync=[];
    await next();
    for (let i=0;i<30;++i) {
      const el=document.getElementById('acq');
      el.value=['あ','a','い','','の',''][i%6];
      const start=performance.now();
      el.dispatchEvent(new Event('input',{bubbles:true}));
      sync.push(performance.now()-start);
      await next(); await next();
      samples.push(performance.now()-start);
    }
    const p=(a,n)=>+a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*n)-1].toFixed(2);
    return {n:samples.length,p50:p(samples,.5),p95:p(samples,.95),max:p(samples,1),syncP95:p(sync,.95)};
  });
  console.log(JSON.stringify({baseline,downloads,...read,twoFramesMs:visible}));
  if (!baseline) {
    assert.equal(downloads,1);
    assert.equal(read.same,60);
    assert.ok(read.count<=48);
    const firstWord=await by('.ac-words button').first().textContent();
    await click('wordpage','1');
    assert.notEqual(await by('.ac-words button').first().textContent(),firstWord);
    await by('#acq').fill('NO_SUCH_WORD');
    await by('#acresults .ac-words:empty').waitFor({state:'attached'});
    await by('#acq').fill('わたし');
    await by('.ac-words button').first().waitFor();
    await click('back');
    const progress=async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.academy.v1')||'{}').L?.ja||{});
    await click('ch','N5');await click('cards','new');
    await by('#acrate [data-a=flip]').click();await click('rate','2');
    const nextWord=await by('.ac-stage .fr .w').textContent();
    await page.reload();await click('resume');
    assert.equal(await by('.ac-stage .fr .w').textContent(),nextWord);
    assert.equal(Object.keys((await progress()).v).length,1);
    assert.ok(Object.values((await progress()).v)[0].due>Date.now());
    await click('back');await click('ch','N5');await click('quiz');
    const q=await by('.ac-qq').first().textContent();
    await click('pick','0');await btn('next').waitFor();
    await page.reload(); await click('resume');
    assert.equal(await by('.ac-qq').first().textContent(),q);
    assert.equal(await btn('next').count(),1);
    assert.equal(Object.values((await progress()).q).reduce((s,q)=>s+q.n,0),1);
    await click('next'); await click('back');await click('games');
    await click('game','match');
    const left=by('[data-a="g-ml"]');
    const first=await left.first().getAttribute('data-v');
    await click('g-ml',first); await click('g-mr',first);
    await click('g-pause'); await page.reload();
    await click('games');await click('continueGame');
    assert.ok(await btn('g-ml',first).isDisabled());
    for(let i=1;i<5;++i) {
      const id=await left.nth(i).getAttribute('data-v');
      await click('g-ml',id);await click('g-mr',id);
    }
    await by('.ac-done').waitFor();
    assert.equal((await progress()).gm.match,50);
    assert.equal((await progress()).gameSave,undefined);
    await click('back');await click('game','flip');
    await click('g-flip','0');await click('g-flip','1');
    await page.evaluate(()=>document.dispatchEvent(new Event('wos:hidden')));
    await page.evaluate(()=>document.dispatchEvent(new Event('wos:shown')));
    await btn('g-continue').waitFor();
    await click('g-continue');
    await page.waitForFunction(()=>document.querySelectorAll('.ac-flip .on').length===0);
    await click('back');
    assert.equal((await progress()).gameSave.moves,1);
    await click('dropGame');await click('dropGame');
    await click('back');await click('back');
    let release;
    await page.route('**/academy/ko.json',async route=>{await new Promise(ok=>release=ok);await route.fulfill({status:503,body:''}).catch(()=>{});});
    await click('lang','ko'); await btn('back').waitFor(); await click('back');
    for(let i=0;i<50&&!release;i++) await page.waitForTimeout(10);
    release?.();
    await btn('lang','ja').waitFor();
    assert.equal(await by('[data-a=retry]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('單字分頁、複習排程、作答後恢復、配對結算、翻牌暫停、過期教材隔離通過');
  }
} finally { await browser.close();srv.close(); }
