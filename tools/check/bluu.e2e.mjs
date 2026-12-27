// Bluu. ↔ 芝芝。兩個合成帳號。只連本機，無授權、網路服務或個人資料。
import assert from 'node:assert/strict';
import { localBrowser } from './browser-fixture.mjs';

const { page, browser, base, srv } = await localBrowser({width:390,height:844}, [], {
  timezoneId:'Asia/Taipei',mobileTouch:true
});
const errors=[];
page.setDefaultTimeout(60000);
page.on('pageerror', e=>errors.push(e.message));
const path='/os/Bluu.html#chizu';
const frame=async (owner,selector)=>{
  const element=await owner.waitForSelector(selector,{state:'attached'});
  return await element.contentFrame();
};
const records=ctx=>ctx.evaluate(async()=>{
  const {db}=await import('../chizu/core/db.mjs');
  return (await db.all('objects')).filter(o=>o.source==='bluu');
});
async function enter(acct) {
  if (acct) {
    await page.goto(base+'/chizu/bluu-share.html');
    await page.evaluate(id=>localStorage.setItem('yowen_session',JSON.stringify({id})),acct);
  }
  await page.goto(base+path,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#bw-app.loaded');
  const b=await frame(page,'#bw-app');
  await b.waitForSelector('.bluuPair');
  assert.equal(await b.evaluate(()=>document.body.scrollWidth<=innerWidth+1),true);
  return b;
}
try {
  // CPU-only CI need not render the pet to verify the actual IDB writes.
  await page.addInitScript(()=>{
    const open=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(k,...args){
      return /webgl/.test(k)?null:open.call(this,k,...args);
    };
  });
  const b=await enter('blueFixture');
  assert.deepEqual(await records(b),[]);
  const tap=key=>b.locator('[data-a="'+key+'"]').last().tap();
  const preview=async key=>{
    if(key){
      await tap('czChoose:'+key);
      await b.locator('.czPicks input[type=checkbox]').first().check();
      await b.locator('#modal footer .btn').last().tap();
    } else await tap('czReceive');
    const f=await frame(b,'#modal iframe');
    await f.waitForFunction(()=>document.querySelector('#list li') || document.getElementById('title')?.textContent==='未完成連動');
    assert.notEqual(await f.locator('#title').textContent(),'未完成連動');
    assert.ok(!(await f.locator('body').innerText()).includes('PRIVATE'));
    return f;
  };
  const confirm=async f=>{
    await f.locator('#yes').tap();
    await b.waitForSelector('.czSuccess');
    await tap('close');
  };
  const close=()=>b.evaluate(()=>Sheet.closeAll(true));
  await b.evaluate(()=>{
    DB.put('shop','si1',{n:'藍莓',q:2,u:'盒',done:0,note:'PRIVATE'});
    DB.put('shop','si2',{n:'洋蔥',q:7,u:'顆',done:1});
    DB.put('plan',today(),{b:'番茄炒蛋',d:'香菇飯糰',n:'PRIVATE'});
    DB.put('ledger','ld1',{d:today(),n:'超市採買',c:'食材',a:385,who:'PRIVATE'});
    DB.put('care','appt',{kind:'visit',d:today(),t:'13:20',tag:'預約',value:'PRIVATE',place:'PRIVATE',note:'PRIVATE'});
    DB.put('care','appt2',{kind:'visit',d:today(),t:'14:20',tag:'預約',status:'已取消',note:'PRIVATE'});
    DB.put('care','fees',{kind:'visit',d:today(),t:'10:50',tag:'費用',value:'PRIVATE',amount:230,cur:'TWD',status:'實付',image:'PRIVATE'});
    DB.saveNow();
    const p=BluuTravel.plan({dest:'東京',start:'2027-04-03',end:'2027-04-08',per:20000,size:2,tags:['美食']});
    p.stops=[BluuTravel.slot(p.start,'09:00','公園',70,'其他',{city:'東京',address:'PRIVATE'}),
      BluuTravel.slot(p.start,'11:00','PRIVATE',30,'其他',{city:'東京',status:'已取消'})];
    p.ledger=[{id:'l1',d:p.start,by:p.members[0].id,n:'電車',raw:290,currency:'JPY',mode:'expense',photo:'PRIVATE'},
      {id:'l2',d:p.start,by:p.members[1].id,n:'PRIVATE',raw:340,currency:'JPY',mode:'expense'}];
    BluuTravel.commit(p);
  });
  assert.deepEqual(await b.evaluate(()=>['shop','menu','visit','fees','ledger','travel','budget'].map(k=>BluuChizu.options(k).length)),[1,2,1,1,1,1,1]);
  const x=await preview('shop');
  await x.locator('#no').tap();
  await b.waitForSelector('.czPicks');
  assert.deepEqual(await records(b),[]);
  await close();
  await confirm(await preview('shop'));
  assert.equal(await (await preview('shop')).locator('#yes').isHidden(),true);
  await close();
  // 確認前若切換隱私設定，舊預覽不能繞過錢包鎖或繼續顯示金額。
  for(const mode of ['veil','pin']){
    const f=await preview('ledger');
    assert.match(await f.locator('#title').innerText(),/起司錢包/);
    await f.evaluate(async mode=>{
      if(mode==='veil') (await import('./core/settings.mjs')).settings.set('ledger.veil',true);
      else {
        const lock=await import('./modules/ledger/lock.mjs');
        await lock.setPin('4073');
        lock.close();
      }
    },mode);
    await f.locator('#yes').tap();
    await f.waitForFunction(()=>document.querySelector('#title')?.textContent==='未完成連動');
    assert.match(await f.locator('#message').innerText(),/起司錢包/);
    assert.equal(await f.locator('#list li').count(),0);
    assert.equal((await records(b)).length,1);
    await f.evaluate(async mode=>{
      if(mode==='veil') (await import('./core/settings.mjs')).settings.set('ledger.veil',undefined);
      else {
        const lock=await import('./modules/ledger/lock.mjs');
        if(await lock.tryPin('4073'))await lock.drop();
      }
    },mode);
    await close();
  }
  for(const k of ['visit','fees','ledger','travel','budget','menu']){
    const f=await preview(k);
    if(k==='travel')assert.match(await f.locator('body').innerText(),/09:00.*Asia\/Tokyo[\s\S]*08:00.*Asia\/Taipei/);
    await confirm(f);
  }
  const all=await records(b);
  assert.equal(all.length,7);
  assert.ok(!JSON.stringify(all).includes('PRIVATE'));
  assert.equal(all.find(o=>o.kind==='event'&&o.title==='個人行程').reminders.length,0);
  assert.equal(Date.parse(all.find(o=>o.title==='公園').startAt),Date.parse('2027-04-03T00:00Z'));
  assert.equal(all.find(o=>o.title==='電車').currency,'JPY');
  await (await preview()).locator('#list button').first().tap();
  await b.locator('#modal footer .btn').last().tap();
  assert.equal(await b.evaluate(()=>DB.get('plan',today()).d),'香菇飯糰');
  await tap('yes2');
  await b.waitForFunction(()=>UI.tab==='kitchen'&&UI.sub==='plan');
  assert.deepEqual(await b.evaluate(()=>[DB.get('plan',today()).d,DB.all('table').length]),['番茄炒蛋',0]);
  const second=await enter('greenFixture');
  assert.deepEqual(await records(second),[]);
  assert.equal(await second.evaluate(()=>BluuChizu.options('shop').length),0);
  const back=await enter('blueFixture');
  assert.equal((await records(back)).length,7);
  await back.locator('[data-a="czOpen:tasks"]').first().tap();
  await page.waitForURL(/\/os\/Chizu\.html/);
  const ch=await frame(page,'#ch-app iframe');
  await ch.waitForSelector('.ts');
  assert.ok(await ch.evaluate(()=>document.body.innerText.includes('採買 藍莓 · 2 盒')));
  assert.deepEqual(errors,[]);
  console.log('✓ Bluu. × 芝芝 7 種匯入、拒絕重複、餐單確認、時區、個人資料及帳號分隔');
} finally { await browser.close(); srv.close(); }
