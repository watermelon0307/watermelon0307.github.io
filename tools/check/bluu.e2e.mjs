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
    for(const [id,kind,n,more] of [
      ['dl155cash','wallet','手作材料',{account:'',origin:'',on:'',flow:'支出',category:'日用',book:'PRIVATE',cost:4738,cur:'USD'}],
      ['dl155plus','wallet','PRIVATE',{account:'',origin:'',on:'',flow:'收入',category:'其他',book:'PRIVATE',cost:300,cur:'USD'}],
      ['dl155list','lists','送還書本',{steps:['PRIVATE'],stepIds:['st055a'],who:'PRIVATE',place:'PRIVATE',source:''}],
      ['dl155event','agenda','版畫課',{category:'課表',bring:'PRIVATE',time:'16:30',end:'17:25',place:'PRIVATE'}]
    ])BluuDay.record({id,kind,n,d:today(),time:'11:25',note:'PRIVATE',repeat:'once',until:'',remind:false,created:Date.now(),updated:Date.now(),photo:'',...more},{},{create:true});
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
  assert.deepEqual(await b.evaluate(()=>['shop','menu','visit','fees','ledger','travel','budget','personal','dailyTask','dailyEvent'].map(k=>BluuChizu.options(k).length)),[1,2,1,1,1,1,1,1,1,1]);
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
  for(const k of ['visit','fees','ledger','travel','budget','menu','personal','dailyTask','dailyEvent']){
    const f=await preview(k);
    if(k==='travel')assert.match(await f.locator('body').innerText(),/09:00.*Asia\/Tokyo[\s\S]*08:00.*Asia\/Taipei/);
    await confirm(f);
  }
  const all=await records(b);
  assert.equal(all.length,10);
  assert.equal(all.find(o=>o.title==='手作材料')?.currency,'USD');
  assert.equal(all.find(o=>o.title==='送還書本')?.kind,'task');
  const block=all.find(o=>o.title==='版畫課');
  assert.equal(block?.kind,'event');
  assert.equal(Date.parse(block.endAt)-Date.parse(block.startAt),55*60000);
  assert.equal((await (await preview('personal')).locator('#yes').isHidden()),true);
  await close();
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
  await b.evaluate(async()=>{
    const {db}=await import('../chizu/core/db.mjs');
    const pet={kind:'pet',title:'蜜柑',species:'cat',note:'PRIVATE',photo:'PRIVATE',vet:'PRIVATE',createdAt:new Date().toISOString()};
    await db.write('objects',[{...pet,id:'petOne'},...['archived','private','secret','shared','locked','deletedAt'].map(k=>({...pet,id:'pet'+k,title:'PRIVATE', [k]:true}))]);
    UI.go('days','pets');
  });
  const petChoice=async()=>{
    await tap('czPet');
    const pick=await frame(b,'#modal iframe');
    await pick.waitForSelector('#list button');
    assert.deepEqual(await pick.locator('#list button').allTextContents(),['蜜柑 · 貓']);
    assert.equal((await pick.locator('body').innerText()).includes('PRIVATE'),false);
    return pick;
  };
  const petResults=()=>b.evaluate(()=>BluuDay.all('pets'));
  const refresh=await petChoice();
  await b.evaluate(async()=>{
    const {db}=await import('../chizu/core/db.mjs');
    await db.write('objects',[{...await db.get('objects','petOne'),archived:true}]);
  });
  await refresh.locator('#list button').tap();
  await refresh.waitForFunction(()=>document.querySelector('#title').textContent==='未完成連動');
  await refresh.locator('#no').tap();
  await b.evaluate(async()=>{
    const {db}=await import('../chizu/core/db.mjs');
    await db.write('objects',[{...await db.get('objects','petOne'),archived:false}]);
  });
  await (await petChoice()).locator('#list button').tap();
  assert.equal(await b.locator('#modal input[name="species"]').inputValue(),'貓');
  assert.equal(await b.locator('#modal input[name="n"]').inputValue(),'蜜柑');
  assert.equal(await b.locator('#modal textarea[name="note"]').inputValue(),'');
  assert.deepEqual(await petResults(),[]);
  await close();
  assert.deepEqual(await petResults(),[]);
  await (await petChoice()).locator('#list button').tap();
  await b.locator('#modal input[name="place"]').fill('貓窩');
  await b.locator('#modal footer .btn').last().tap();
  await b.waitForFunction(()=>BluuDay.all('pets').length===1);
  const [pet]=await petResults();
  assert.deepEqual([pet.n,pet.species,pet.place,pet.active,pet.remind],['蜜柑','貓','貓窩',false,false]);
  assert.ok(!/PRIVATE|petOne/.test(JSON.stringify(pet)));
  await close();
  await (await petChoice()).locator('#list button').tap();
  await b.waitForFunction(()=>document.querySelector('#modal')?.innerText.includes('貓窩'));
  assert.equal((await petResults()).length,1);
  await close();
  const second=await enter('greenFixture');
  assert.deepEqual(await second.evaluate(()=>BluuDay.all('pets')),[]);
  assert.deepEqual(await records(second),[]);
  assert.equal(await second.evaluate(()=>BluuChizu.options('shop').length),0);
  const back=await enter('blueFixture');
  assert.equal((await records(back)).length,10);
  await back.locator('[data-a="czOpen:tasks"]').first().tap();
  await page.waitForURL(/\/os\/Chizu\.html/);
  const ch=await frame(page,'#ch-app iframe');
  await ch.waitForSelector('.ts');
  assert.ok(await ch.evaluate(()=>document.body.innerText.includes('採買 藍莓 · 2 盒')));
  assert.deepEqual(errors,[]);
  console.log('✓ Bluu. × 芝芝 10 種匯入、拒絕重複、寵物草稿與撤回、餐單確認、時區、個人資料及帳號分隔');
} finally { await browser.close(); srv.close(); }
