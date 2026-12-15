// Local-only cycle diary storage and backup recovery. All records are synthetic.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,base,browser,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message);});
  await page.addInitScript(()=>{
    if (!localStorage.getItem('warmth.cycle')) localStorage.setItem('warmth.cycle',JSON.stringify({
      v:2,setup:1,periods:[],days:{'2024-02-29':{note:'private-only'}},privacy:{pin:'',widget:'show'},ai:{decided:true,checked:true,mode:'chosen',chars:{}}
    }));
  });
  const by=s=>page.locator(s);
  const button=(a,v)=>by('[data-a="'+a+'"]'+(v?'[data-v="'+v+'"]':'')).first();
  const click=(a,v)=>button(a,v).click();
  const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.cycle')));
  const importFile=(body)=>by('[data-f="importJ"]').setInputFiles({name:'cycle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(body))});
  const readPassword=async value=>{await by('#moon-pass').fill(value);await click('runBackup');};
  await page.goto(base+'/os/Cycle.dc.html');
  await click('tab','log');
  await by('[data-f=note]').fill('local-only-note');
  await by('[data-f=photo]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
  await by('.m-photo img').waitFor();
  await click('logSave');
  const day=await page.evaluate(()=>MoonCore.today());
  assert.equal((await data()).days[day].note,'local-only-note');
  assert.equal((await data()).days[day].img,1);
  assert.ok(!(await page.evaluate(()=>localStorage.getItem('warmth.cycle.share'))).includes('local-only-note'));
  await click('tab','me'); await click('me','privacy');
  await click('localOnly');
  assert.equal(await page.evaluate(()=>MoonCore.localOnly()),true);
  await click('pinTog');
  for(const x of '48764876') await click('pinKey',x);
  assert.ok((await data()).privacy.pin);
  await page.evaluate(()=>document.dispatchEvent(new Event('wos:hidden')));
  assert.equal(await by('#mlock').isVisible(),true);
  assert.ok(!await by('.m-view').textContent());
  assert.equal(await by('#msheet').textContent(),'');
  for(const x of '4876') await click('lockKey',x);
  await click('tab','me'); await click('me','data');
  await click('sealJ');
  const pass='測試用密碼 sunshine 42';
  await by('#moon-pass').fill(pass);
  await by('#moon-again').fill(pass);
  const [download]=await Promise.all([page.waitForEvent('download'),click('runBackup')]);
  const bytes=await readFile(await download.path(),'utf8');
  assert.ok(!bytes.includes('local-only') && !bytes.includes('private-only') && !bytes.includes(pass));
  const envelope=JSON.parse(bytes), before=await data();
  assert.equal(envelope.app,'warmth.cycle.encrypted');
  await importFile(envelope); await readPassword('wrong-password');
  await page.waitForFunction(()=>document.getElementById('moon-progress').textContent.includes('無法解密'));
  assert.deepEqual(await data(),before);
  await readPassword(pass);
  await button('confirmOk').waitFor();
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    window.restore=()=>Storage.prototype.setItem=set;
    Storage.prototype.setItem=function(k,v) { if(k==='warmth.cycle') throw new DOMException('quota','QuotaExceededError'); return set.call(this,k,v); };
  });
  await click('confirmOk');
  assert.deepEqual(await data(),before);
  assert.match(await by('#mtoast').textContent(),/空間/);
  await page.evaluate(()=>window.restore());
  await importFile(envelope);await readPassword(pass);await click('confirmOk');
  const restored=await data();
  assert.equal(restored.privacy.pin,before.privacy.pin);
  assert.equal(restored.days[day].note,'local-only-note');
  assert.deepEqual(restored.ai.chars,{});
  assert.equal(restored.days['2024-02-29'].note,'private-only');
  assert.ok(await page.evaluate(d=>MoonCore.imgGet(d).startsWith('data:image/jpeg'),day));
  await importFile({v:2,periods:[],days:{'2023-02-29':{note:'bad'}}});
  await page.waitForFunction(()=>document.getElementById('mtoast').textContent.includes('無法驗證'));
  assert.deepEqual(await data(),restored);
  await page.evaluate(()=>{
    localStorage.setItem('yowen_session',JSON.stringify({id:'changed-account'}));
    document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'changed-account'}}));
  });
  assert.match(await by('#moon').textContent(),/帳號已切換/);
  assert.equal(await page.evaluate(()=>Object.keys(MoonApp.S.db.days).length),0);
  assert.deepEqual(await data(),restored);
  assert.deepEqual(errors,[]);
  console.log('月汐照片、私密摘要、離頁重新上鎖、加密備份、錯誤密碼、儲存不足、匯入復原通過');
} finally { await browser.close(); srv.close(); }
