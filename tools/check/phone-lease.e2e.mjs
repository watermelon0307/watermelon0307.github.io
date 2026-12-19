import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

// The physical clock is used for expiry. Keep simulated and browser wall time
// aligned, without a refresh request between the open memo and its deadline.
const viewport=process.env.PHONE_DESKTOP?{width:1440,height:960}:{width:390,height:844};
await withAngel(async page=>{
  await page.evaluate(()=>{
    const e=YWVecMemApp, db=e.db;
    sim.now=Date.now();e.now=()=>new Date();
    for(const id of ['first','second']){
      angelAdd(id,{privacyLock:{phone:id==='first',diary:false}});
      const {date}=db.get("SELECT date FROM daily WHERE kind='schedule' AND ref=?",id);
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone',?,?)",
        date,id,JSON.stringify({date,src:'ai',memos:[{title:'PRIVATE_'+id,body:'只顯示在這支手機'}],playlist:[],searches:[]}));
    }
    window.visitPhone=id=>{
      sessionStorage.setItem('warmth.taphone.char',id);
      WarmthOS.nav('TaPhone.html?c='+encodeURIComponent(id),{});
    };
    window.borrowFor=ms=>db.setSetting('privacy:first:phone',{askedAt:Date.now(),until:Date.now()+ms});
    window.updateLock=phone=>api('characters/first',{data:{privacyLock:{phone}}},'PUT');
    visitPhone('first');
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.contentDocument?.querySelector('#tpview')));
  const frame=page.frames().find(f=>f.url().includes('/TaPhone.html'));
  assert.ok(frame);
  const click=selector=>frame.locator(selector).first().click({timeout:7000});
  const body=()=>frame.locator('#tproot').textContent();
  const locked=async()=>{
    await frame.waitForSelector('.tp-lock',{timeout:12000});
    assert.doesNotMatch(await body(),/PRIVATE_|只顯示在這支手機/);
    assert.equal(await frame.locator('.tp-appic,[data-a="mutual"],[data-a="revoke"]').count(),0);
  };
  const memo=async id=>{
    await click('.tp-appic[data-id="memo"]');
    await frame.waitForFunction(id=>document.querySelector('.tp-memos')?.innerText.includes('PRIVATE_'+id),id);
    assert.doesNotMatch(await body(),id==='first'?/PRIVATE_second/:/PRIVATE_first/);
  };
  await locked();
  await page.evaluate(()=>{borrowFor(4300);});
  await frame.evaluate(()=>document.dispatchEvent(new Event('wos:uncovered')));
  await memo('first');
  assert.match(await body(),/結束這次查看/);
  await locked();
  await page.evaluate(()=>updateLock(false));
  await memo('first');
  await click('[data-a="revoke"][data-t="phone"]');
  await locked();
  const state=await page.evaluate(async()=>({
    settings:(await api('characters/first')).data.privacyLock,
    ticket:YWVecMemApp.db.getSetting('privacy:first:phone',null)
  }));
  assert.deepEqual(state,{settings:{phone:true,diary:false},ticket:null});
  await page.evaluate(()=>{borrowFor(3600000);});
  await frame.evaluate(()=>document.dispatchEvent(new Event('wos:uncovered')));
  await memo('first');
  // Revoke from a second window while the original document is visible.
  await page.evaluate(()=>api('characters/first/privacy/revoke',{target:'phone'}));
  await locked();
  await page.evaluate(()=>updateLock(false));
  await memo('first');
  await click('[data-a="pick"]');
  await click('[data-a="choose"][data-id="second"]');
  await memo('second');
  await page.evaluate(()=>updateLock(true));
  assert.match(await body(),/PRIVATE_second/);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'u_another'}})));
  await frame.waitForFunction(()=>document.getElementById('tpview')?.innerText.includes('帳號已變更'));
  assert.doesNotMatch(await body(),/PRIVATE_|只顯示在這支手機/);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓',viewport.width,'temporary grant expired on screen, user and external revocations locked immediately, independent selection and owner cleared');
},viewport);
