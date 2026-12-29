import assert from 'node:assert/strict';
import {start} from '../look-test/rig.mjs';

const rig=await start();
try {
  // This fixture sends two greetings. Use the test account's own setting
  // so a banner never covers the title while opening the signature editor.
  await rig.page.evaluate(()=>YWPreferences.save({notify:false}));
  const m=await rig.chatWith(0), [a,b]=rig.ids;
  await m.waitForFunction(()=>window.YWQuickChat && window.YWQL && window.WXM?.kit);
  await m.evaluate(other=>{
    document.querySelector('.xm-banner [data-ban="x"]')?.click();
    YWQuick.setChar(other,{rk:'別人的備註',tags:[['閱讀','#000000']]});
    const write=Storage.prototype.setItem;
    window.block=false;
    Storage.prototype.setItem=function(k,v){
      if (window.block && k===YWQuick.KEYS.chars) throw new DOMException('full','QuotaExceededError');
      return write.call(this,k,v);
    };
  },b.id);
  const toggle=on=>m.evaluate(on=>{window.block=on;},on);
  const get=()=>m.evaluate(()=>localStorage.getItem(YWQuick.KEYS.chars));
  const values=()=>m.evaluate(()=>({chars:YWQuick.chars(),ops:YWQuick.ops().length}));
  const tap=async selector=>m.locator(selector).first().click({timeout:6000});
  async function recover(selector,action,draft){
    const field=m.locator('.yq-s.in '+selector).first();
    const raw=await get(), before=await values();
    await field.fill(draft);
    await toggle(true);
    await tap(action);
    assert.deepEqual(await values(),before);
    assert.equal(await get(),raw);
    assert.equal(await field.isVisible(),true,'lost draft after rejected save');
    assert.equal(await field.inputValue(),draft);
    await toggle(false);
    await tap(action);
    await m.waitForFunction(n=>YWQuick.ops().length===n,before.ops+1);
    assert.deepEqual((await values()).chars[b.id],before.chars[b.id]);
  }
  await tap('.cr-who-s');
  await recover('[data-f="sigt"]','[data-q="sig1"]','沒有送出的簽名');
  await m.locator('.yq-s').waitFor({state:'detached'});
  assert.equal((await values()).chars[a.id].sig.t,'沒有送出的簽名');
  await m.evaluate(()=>YWQuickChat.panel());
  await tap('[data-k="name"]');
  await recover('[data-f="rk"]','[data-q="rk1"]','我的備註');
  assert.equal((await values()).chars[a.id].rk,'我的備註');
  assert.equal((await values()).chars[a.id].sig.t,'沒有送出的簽名');
  console.log('PASS full storage keeps signature and nickname inputs, successful retry, other character untouched');
} finally { await rig.close(); }
