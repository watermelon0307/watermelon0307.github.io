// Local SQLite and the live letter composer. No mail is sent.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

const n=3200;
await withAngel(async page=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(n=>{
    const {db}=YWVecMemApp;
    db.run(`WITH RECURSIVE ids(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM ids WHERE n<?)
      INSERT INTO characters(id,name,kind,data,created_at,updated_at)
      SELECT 'pen_'||n,CASE WHEN n=6 OR n=7 THEN '同名信友' ELSE '郵差'||n END,
             'custom','{}',n,n FROM ids`,n);
  },n);
  const ready=page.waitForEvent('framenavigated',{predicate:f=>f.url().includes('/os/Letters.dc.html')});
  await page.evaluate(()=>WarmthOS.nav('Letters.dc.html',{}));
  const f=await ready;
  await f.waitForFunction(n=>window.WOS?.instance?.()?.WHO&&Object.keys(WOS.instance().WHO).length>=n,n,{timeout:50000});
  const click=name=>f.getByRole('button',{name,exact:true}).first().click({timeout:18000});
  await click('寫一封信');
  await click('用這套寫信');
  const choose=f.locator('[aria-label^="更換收件人"]');
  const search=f.locator('.mail-search'), list=f.locator('.mail-contacts'), buttons=f.locator('.mail-contact');
  const opened=async()=>{await choose.first().click();await search.waitFor({state:'visible'})};
  await opened();
  const initial=await buttons.count();
  const decorated=await f.evaluate(()=>{
    const cards=WOS.instance().WHO;
    return Object.keys(cards).filter(k=>Object.getOwnPropertyDescriptor(cards,k).value?.color).length;
  });
  assert.ok(initial>0&&initial<=32);
  assert.ok(decorated<=32,'do not style all '+decorated+' contacts when opening the picker');
  const settle=()=>f.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  const close=async()=>{
    await search.waitFor({state:'hidden'});
    await f.waitForFunction(()=>!document.querySelector('.mail-contact'));
    assert.equal(await search.inputValue(),'');
  };
  const last=await f.evaluate(()=>Object.keys(WOS.instance().WHO).at(-1));
  await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
  await f.waitForFunction(()=>document.querySelector('.mail-contact[aria-posinset]')?.getAttribute('aria-posinset')>1);
  await settle();
  assert.equal(await buttons.last().getAttribute('aria-posinset'),await buttons.last().getAttribute('aria-setsize'));
  assert.ok(await buttons.count()<=32);
  await buttons.last().click();
  await close();
  assert.equal(await f.evaluate(()=>WOS.instance().state.to),last);
  await opened();
  await search.fill('同名信友');
  await f.waitForFunction(()=>document.querySelectorAll('.mail-contact').length===2);
  await search.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await close();
  assert.equal(await f.evaluate(()=>WOS.instance().state.to),'mail:pen_7');
  await opened();
  await search.fill('找不到的角色');
  await f.getByText('沒有符合的角色',{exact:true}).waitFor();
  await search.fill('郵差３２００');
  await f.waitForFunction(()=>document.querySelector('.mail-contact')?.textContent.includes('郵差3200'));
  await buttons.first().click();
  await close();
  assert.equal(await f.evaluate(()=>WOS.instance().state.to),'mail:pen_3200');
  await opened();
  await page.setViewportSize({width:844,height:390});
  await settle();
  await search.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.press('Home');
  await page.keyboard.press('PageDown');
  const pos=await list.evaluate(el=>document.getElementById(el.getAttribute('aria-activedescendant'))?.getAttribute('aria-posinset'));
  assert.ok(Number(pos)>1);
  await search.focus();
  await search.fill('郵差2');
  await page.keyboard.press('Escape');
  if(await search.isVisible())await page.keyboard.press('Escape');
  await close();
  assert.equal(await f.evaluate(()=>WOS.instance().state.to),'mail:pen_3200');
  await page.setViewportSize({width:390,height:844});
  await opened();
  // Keep the old results inert until composition ends. A partial search
  // and an Enter key from an IME must never select an arbitrary recipient.
  await search.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
    el.value='郵差3';
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
    el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true}));
  });
  await settle();
  assert.ok(await search.isVisible());
  assert.equal(await buttons.first().getAttribute('aria-setsize'),String(n),'no filtering during composition');
  await search.evaluate(el=>{
    el.value='郵差3200';
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
  });
  await f.waitForFunction(()=>document.querySelectorAll('.mail-contact').length===1);
  await f.evaluate(()=>{
    const api=WOS.api;
    window.reads=0;
    WOS.api=(path,opts)=>{
      if(path==='/api/characters?view=contacts')window.reads++;
      return api(path,opts);
    };
  });
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp;
    db.run("UPDATE characters SET name='新的署名' WHERE id='pen_3200'");
    for(let i=0;i<32;i++)bus.publish({type:'refresh',scope:'characters:pen_3200'});
  });
  await f.getByText('沒有符合的角色',{exact:true}).waitFor();
  assert.equal(await f.evaluate(()=>window.reads),1,'coalesce 32 updates');
  await search.fill('新的署名');
  await f.waitForFunction(()=>document.querySelector('.mail-contact')?.textContent.includes('新的署名'));
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp;
    db.run("DELETE FROM characters WHERE id='pen_3200'");
    bus.publish({type:'refresh',scope:'characters:pen_3200'});
  });
  await f.getByText('沒有符合的角色',{exact:true}).waitFor();
  await f.locator('.mail-close').click();
  await close();
  assert.equal(await f.evaluate(()=>WOS.instance().state.to),'mail:pen_3200','never silently retarget a letter');
  assert.equal(await f.evaluate(()=>Object.hasOwn(WOS.instance().WHO,'mail:pen_3200')),false);
  await f.locator('#lbody').fill('勿投錯人');
  await click('折好，封進信封');
  await search.waitFor({state:'visible'});
  assert.equal(await f.evaluate(()=>WOS.instance().state.view),'write');
  assert.equal(await f.locator('#lbody').inputValue(),'勿投錯人');
  // Interrupt an old refresh. A subsequent load must win even if the
  // previous API implementation completes after its signal is aborted.
  await f.evaluate(()=>{
    const api=WOS.api;
    WOS.api=(path,opts)=>{
      if(path!=='/api/characters?view=contacts')return api(path,opts);
      WOS.api=api;
      window.signal=opts.signal;
      return new Promise(done=>window.release=()=>done([{id:'wrong',name:'過期資料'}]));
    };
  });
  const refresh=()=>page.evaluate(()=>YWVecMemApp.bus.publish({type:'refresh',scope:'characters:list'}));
  await refresh();
  await f.waitForFunction(()=>window.release);
  await f.getByText('正在更新收件人…',{exact:true}).waitFor();
  await refresh();
  await buttons.first().waitFor();
  assert.equal(await f.evaluate(()=>window.signal.aborted),true);
  await f.evaluate(()=>window.release());
  await settle();
  assert.equal(await buttons.first().getAttribute('aria-setsize'),String(n-1));
  await f.evaluate(()=>{
    const api=WOS.api;
    WOS.api=async(path,opts)=>{
      if(path!=='/api/characters?view=contacts')return api(path,opts);
      WOS.api=api;
      throw Error('unavailable');
    };
  });
  await refresh();
  await f.getByText('無法更新收件人，請關閉後重試。',{exact:true}).waitFor();
  assert.equal(await buttons.count(),0);
  await f.locator('.mail-close').click();
  await close();
  await opened();
  await buttons.first().waitFor();
  await f.evaluate(()=>{
    document.documentElement.classList.add('wos-covered');
    document.dispatchEvent(new Event('wos:covered'));
  });
  await close();
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log(JSON.stringify({n,initial,decorated,retained:await buttons.count(),keyboard:pos}));
});
