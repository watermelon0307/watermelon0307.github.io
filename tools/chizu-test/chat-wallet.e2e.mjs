// 只選取一則對話，核對前不記帳。退款不能自動變成待辦，停用的錢包不顯示記帳操作。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/chat',size:'phone',reduced:true});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await p.locator('.ch-in').first().waitFor();
  const send=text=>p.evaluate(async t=>{
    const {session}=await import('/chizu/modules/chat/session.mjs');
    const s=session(), timer=setTimeout(()=>s.stop(),7000);
    try {
      await s.send(t);
      return s.messages.peek().at(-1).parts.map(k=>[k.t,k.text||k.name]);
    } finally { clearTimeout(timer); }
  },text);
  const counts=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return ['expense','task','event','inbox','sub'].map(k=>store.count(k));
  });
  const zero=[0,0,0,0,0];
  const setOn=on=>p.evaluate(async v=>(await import('/chizu/core/registry.mjs')).setOn('ledger',v),on);
  const veil=on=>p.evaluate(async v=>(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',v),on);
  const extract=text=>p.locator('.ch-u').filter({hasText:text}).getByRole('button',{name:'從這則訊息記帳',exact:true});
  const previous='今天午餐 120 元',refund='收到退款 110 元';
  await setOn(false);
  assert.deepEqual(await send(previous),[['text','請先在應用中心開啟起司錢包。']]);
  assert.equal(await extract(previous).count(),0);
  assert.deepEqual(await counts(),zero);
  await setOn(true);
  const parts=await send(refund);
  assert.deepEqual(parts.map(([t])=>t),['text']);
  assert.match(parts[0][1],/從這則訊息記帳/);
  assert.deepEqual(await counts(),zero);

  const dialog=p.locator('.le-incoming'),batch=p.locator('.le-bat');
  await veil(true);
  await extract(refund).click();
  await p.getByText('金額已隱藏，請先在錢包顯示金額。',{exact:true}).first().waitFor();
  assert.equal(await dialog.count(),0);
  await veil(false);
  await extract(refund).click();
  await dialog.waitFor();
  assert.equal(await dialog.locator('textarea').inputValue(),refund);
  await dialog.getByRole('button',{name:'預覽帳單'}).click();
  await batch.waitFor();
  assert.equal(await batch.locator('li').count(),1);
  assert.match(await batch.innerText(),/退款/);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(await counts(),zero);
  await p.keyboard.press('Escape');
  await batch.waitFor({state:'detached'});
  await p.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.deepEqual(await counts(),zero);
  await extract(previous).click();
  await dialog.waitFor();
  assert.equal(await dialog.locator('textarea').inputValue(),previous);
  await dialog.getByRole('button',{name:'預覽帳單'}).click();
  await batch.waitFor();
  assert.deepEqual(await counts(),zero);
  await batch.locator('button[type=submit]').click();
  await dialog.waitFor({state:'detached'});
  assert.deepEqual(await counts(),[1,0,0,0,0]);
  const [value]=await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('expense').map(e=>e.amount));
  assert.equal(value,120);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 聊天只擷取指定訊息，停用及遮蔽有效，退款取消後只登記確認的午餐');
});
