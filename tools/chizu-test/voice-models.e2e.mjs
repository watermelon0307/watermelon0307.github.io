import {withBrowser} from './browser.mjs';
import assert from 'node:assert/strict';

// 真實模型中心表單，不讀取清單、不連線、不收音。只設定語音服務不會變更聊天的預設連線。
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/agents/models',size:'small',reduced:true});
  p.setDefaultTimeout(30000);
  await p.locator('.ag.is-models .cz-sec button').first().waitFor();
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const external=[];
  p.on('request',r=>{if(/^http:\/\/localhost:801[89]\//.test(r.url()))external.push(r.url());});
  const selected=()=>p.evaluate(async()=>{
    const {transcriber}=await import('/chizu/ai/audio.mjs');
    return transcriber()?.name||null;
  });
  async function add(name,port){
    await p.locator('.ag').getByRole('button',{name:'新增',exact:true}).first().click();
    await p.locator('.ag-pick').getByText('OpenAI 相容服務').click();
    const form=p.locator('.ag-form');
    const button=name=>form.getByRole('button',{name,exact:true});
    await form.locator('input[aria-label="名稱"]').fill(name);
    const base=form.locator('input[aria-label="服務網址"]');
    await base.fill('http://localhost:'+port+'/v1?debug=1');
    const speech=form.locator('input[aria-label="語音模型"]');
    await speech.fill(' example-transcribe ');
    assert(await button('儲存').isDisabled());
    await base.fill('http://localhost:'+port+'/v1');
    assert(await button('測試').isDisabled());
    assert(await button('儲存').isEnabled());
    if(port===8019){
      await form.locator('summary').click();
      await form.locator('.cz-sel[aria-label="轉文字格式"]').click();
      await p.getByRole('menuitemradio',{name:/文字 · JSON/}).click();
      await form.locator('.cz-sel[aria-label="轉文字格式"]').filter({hasText:'JSON'}).waitFor();
    }
    await button('儲存').click();
    await form.waitFor({state:'detached'});
  }
  const pick=p.locator('.cz-sel[aria-label="語音服務"]');
  async function choose(name){
    await pick.click();
    await p.getByRole('menuitemradio',{name:new RegExp('^'+name)}).click();
    await p.locator('.cz-menu').waitFor({state:'detached'});
    await pick.filter({hasText:name}).waitFor();
  }
  await add('筆電語音',8018);
  await p.locator('.ag-audio').filter({hasText:'筆電語音'}).waitFor();
  assert.equal(await selected(),'筆電語音');
  await add('桌機語音',8019);
  await choose('桌機語音');
  assert.equal(await selected(),'桌機語音');
  assert.deepEqual(await p.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    const {providers,usable}=await import('/chizu/ai/providers.mjs');
    const list=providers().filter(p=>p.audioModel);
    return [settings.peek('ai.default','warmth'),list.map(x=>[x.audioModel,usable(x),x.audioFormat||'verbose_json'])];
  }),['warmth',[['example-transcribe',false,'verbose_json'],['example-transcribe',false,'json']]]);
  await choose('停用');
  assert.equal(await selected(),null);
  await p.reload();
  await pick.waitFor();
  assert.equal(await selected(),null);
  await choose('自動選擇');
  assert.equal(await selected(),'筆電語音');
  await choose('桌機語音');
  // 指定服務不再可用時，不能悄悄換到另一家。
  await p.evaluate(async()=>{
    const {providers,dropProvider}=await import('/chizu/ai/providers.mjs');
    dropProvider(providers().find(p=>p.name==='桌機語音').id);
  });
  assert.equal(await selected(),null);
  await p.getByText('原本的語音服務已移除，請重新選擇。',{exact:true}).waitFor();
  await choose('筆電語音');
  assert.equal(await selected(),'筆電語音');
  assert.deepEqual(external,[]);
  assert.deepEqual(p.errors,[]);
  console.log('語音服務通過單獨設定、切換、停用、重新載入和移除測試。');
});
