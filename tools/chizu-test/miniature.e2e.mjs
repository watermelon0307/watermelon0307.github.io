import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/habits',reduced:true});
  p.setDefaultTimeout(45000);
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  const wait=()=>p.waitForSelector('.hi-world .hi-mini[data-mode=ready]');
  const canvas=p.locator('.hi-mini canvas');
  await p.waitForSelector('.hi-first');
  assert.equal(await canvas.count(),0);
  const id=await p.evaluate(async()=>{
    const [D,T,{store},{settings}]=await Promise.all(['modules/habits/data','core/time','core/store','core/settings'].map(s=>import('/chizu/'+s+'.mjs')));
    const h=D.createHabit({title:'晨間散步',isle:'dawn',plant:'daisy'});
    store.update(h.id,{logs:Object.fromEntries(Array.from({length:41},(_,i)=>[T.addDays(T.today(),-i),1]))});
    window.isleStore=store;window.isleSettings=settings;
    return h.id;
  });
  await p.waitForSelector('.hi-world');
  await button('立體小島').click();await wait();
  assert.deepEqual(await overflow(p),[]);
  const v=await canvas.boundingBox();
  await button('放大').click();
  await button('向左轉').click();
  await canvas.press('Home');
  await button('拍一張').click();
  await p.waitForFunction(()=>isleStore.all('isleshot').length===1);
  assert.ok(await p.evaluate(async()=>{
    const a=isleStore.all('isleshot')[0];
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const photo=await blobs.blob(a.blob);
    return a.isle==='dawn'&&photo.type==='image/png'&&photo.size>2800;
  }));
  await canvas.scrollIntoViewIfNeeded();
  // 第一盆花在左前方，點擊立體模型須開啟相對應的習慣。
  await canvas.click({position:{x:.281*v.width,y:.531*v.height}});
  await p.waitForURL('**/#/habits/'+id);
  await p.evaluate(()=>{location.hash='#/habits';});
  await wait();
  await p.evaluate(()=>isleSettings.set('isle.at','moon'));
  await p.locator('.hi-isle footer b').getByText('月眠島',{exact:true}).waitFor();
  await wait();
  await canvas.evaluate(c=>c.dispatchEvent(new Event('webglcontextlost')));
  await p.waitForSelector('.hi-isle .hi-sea canvas');
  assert.equal(await canvas.count(),0);
  assert.equal(await p.evaluate(id=>Object.keys(isleStore.peek(id).logs).length,id),41);
  assert.deepEqual(p.errors,[]);
});
