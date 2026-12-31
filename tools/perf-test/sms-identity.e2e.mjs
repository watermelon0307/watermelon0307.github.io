import assert from 'node:assert/strict';
import {smsFixture} from './sms-fixture.mjs';

await smsFixture(16,async ({page,launch})=>{
  // Two distinct IDs sharing the suffix used by pre-upgrade SMS. None of
  // these characters or conversations come from a signed-in user.
  await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    for(const p of ['aa','bb'])db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom','{}',?,?)",
      p+'012345678901',p==='aa'?'校刊一組':'校刊二組',Date.now(),Date.now());
  });
  const f=await launch('Messages');
  const read=fn=>f.evaluate(fn);
  await read(()=>{
    window.sms=WOS.instance();
    window.byActor=id=>Object.keys(sms.state.data.convs).find(k=>sms.conv(k)?.actor===id);
    window.a='aa012345678901';
    window.b='bb012345678901';
    sms.cfgSet('npc',0);
    sms.addMsg(byActor(a),{from:'them',text:'甲的私訊'});
    sms.addMsg(byActor(b),{from:'them',text:'乙的私訊'});
    sms.open(byActor(a));
    sms.kbPut('甲的草稿',4);
    sms.saveNow();
  });
  assert.deepEqual(await read(()=>[sms.CT[byActor(a)][0],sms.CT[byActor(b)][0],sms.conv(byActor(b)).msgs[0].text]),['校刊一組','校刊二組','乙的私訊']);
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp;
    db.run("UPDATE characters SET kind='npc' WHERE id='aa012345678901'");
    bus.publish({type:'refresh',scope:'characters:aa012345678901'});
  });
  await f.waitForFunction(()=>!byActor(a) && sms.state.view==='list');
  const blocked=await read(()=>{
    sms.saveNow();
    const d=JSON.parse(localStorage.getItem('warmth.msg'));
    return [JSON.stringify(d.convs).includes('甲的'),d.held.filter(c=>c.actor===a).length,
      sms.conv(byActor(b)).msgs[0].text,document.body.innerText.includes('甲的')];
  });
  assert.deepEqual(blocked,[false,1,'乙的私訊',false]);
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp;
    db.run("UPDATE characters SET kind='custom',name='校刊新組' WHERE id='aa012345678901'");
    bus.publish({type:'refresh',scope:'characters'});
  });
  await f.waitForFunction(()=>sms.CT[byActor(a)]?.[0]==='校刊新組');
  assert.deepEqual(await read(()=>[sms.conv(byActor(a)).msgs[0].text,sms.conv(byActor(a)).draft,
    sms.conv(byActor(b)).msgs[0].text,sms.conv(byActor(b)).draft]),['甲的私訊','甲的草稿','乙的私訊','']);
  // Change an actor's slot as well as its display name.
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp;
    db.run("UPDATE characters SET name='沈硯' WHERE id='bb012345678901'");
    bus.publish({type:'refresh',scope:'characters'});
  });
  await f.waitForFunction(()=>byActor(b)==='yan');
  assert.deepEqual(await read(()=>[sms.conv('yan').msgs[0].text,sms.conv(byActor(a)).msgs[0].text]),['乙的私訊','甲的私訊']);
  const due=await read(()=>{
    const m=sms.addMsg('otp',{from:'me',text:'定時本地測試',at:Date.now()+300,st:'sched'});
    window.dispatchEvent(new CustomEvent('wos:cover'));
    return m.id;
  });
  await page.waitForFunction(mid=>{
    const w=document.querySelector('iframe[src*="Messages.dc.html"]')?.contentWindow;
    return w?.sms?.conv('otp')?.msgs.some(m=>m.id===mid && m.st==='delivered');
  },due);
  await read(()=>window.dispatchEvent(new CustomEvent('wos:uncover')));
  await f.waitForFunction(()=>sms.conv('otp').msgs.some(m=>m.auto));
  assert.equal(await read(()=>sms.conv('otp').msgs.filter(m=>m.auto).length),1);
  console.log('PASS legacy suffix collision, private retirement, reappearance, rename, scheduled local receipt while covered');

});
