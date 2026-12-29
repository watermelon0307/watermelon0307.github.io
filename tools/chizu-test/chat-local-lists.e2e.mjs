import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 設定本機假模型，連續問答並查看實際請求，避免本機操作在下一輪被當成聊天前文。
await withBrowser(async ({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/chat',reduced:true});
  const requests=[];
  p.setDefaultTimeout(35000);
  await p.route('**/list-fixture/chat/completions',async r=>{
    requests.push(r.request().postDataJSON());
    await r.fulfill({json:{choices:[{message:{role:'assistant',content:'測試模型的回答'},finish_reason:'stop'}]}});
  });
  const ready=async()=>{
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.locator('.ch-in textarea').waitFor();
  };
  await ready();
  const ref=await p.evaluate(async()=>{
    const {settings}=await import('./core/settings.mjs');
    settings.set('ai.providers',[{id:'qa',name:'測試連線',base:location.origin+'/list-fixture',type:'openai',model:'fixture',tools:false}]);
    settings.set('ai.default','qa');
    const {store}=await import('./core/store.mjs');
    return store.create('note',{title:'只在這裡的標題',secret:true}).id;
  });
  const send=(text,refs=[])=>p.evaluate(async({text,refs})=>{
    const {session}=await import('./modules/chat/session.mjs');
    const s=session(), timer=setTimeout(()=>s.stop(),10000);
    try {
      await s.send(text,{refs});
      const m=s.messages.peek().at(-1);
      return m.parts.map(p=>p.text||p.message).join(' ')||m.error?.message;
    } finally {clearTimeout(timer);}
  },{text,refs});
  const first='為什麼海水看起來是藍色的？';
  assert.match(await send(first,[ref]),/測試模型的回答/);
  assert.equal(requests.length,1);
  const list='Task: 整理我的內部清單\nLunch 1738 TWD\nNote: 暫存的想法\n'+ '保留原文'.repeat(22);
  assert.match(await send(list),/分行整理/);
  assert.match(await send('退款 3280 元'),/從這則訊息記帳/);
  assert.match(await send('Lunch 410 TWD'),/幣別/);
  assert.match(await send('午餐 932 元'),/幣別/);
  await p.locator('.ch-user-tools').last().getByText('從這則訊息記帳',{exact:true}).waitFor();
  assert.equal(requests.length,1);
  await p.locator('.ch-user-tools').last().getByRole('button',{name:'從這則訊息記帳'}).waitFor();
  await p.reload();
  await ready();
  await p.getByText('退款 3280 元',{exact:true}).first().waitFor();
  assert.match(await send('那天空的顏色呢？'),/測試模型的回答/);
  assert.equal(requests.length,2);
  const history=JSON.stringify(requests[1].messages);
  assert.ok(history.includes(first));
  assert.ok(history.includes('測試模型的回答'));
  for(const text of ['只在這裡的標題','內部清單','1738','暫存的想法','3280','Lunch 410','午餐 932','從這則訊息記帳'])
    assert.equal(history.includes(text),false,'不傳本機內容 '+text);
  assert.deepEqual(await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    return ['task','expense','note','chat'].map(k=>store.count(k));
  }),[0,0,1,1]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 連接模型後仍在本機核對清單，重新載入後只延續一般聊天，舊指令及私密標題不會外送');
});
