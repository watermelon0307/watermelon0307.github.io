import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {tools} from '../../chizu/modules/ledger/tool-list.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/toolbox',size:'small'});
  p.setDefaultTimeout(35000);
  const root=p.locator('.le-toolbox');
  const tab=name=>root.getByRole('tab',{name,exact:true}).click();
  const btn=name=>root.getByRole('button',{name,exact:true}).first();
  const saved=()=>p.evaluate(async()=> (await import('/chizu/core/settings.mjs')).settings.get('ledger.toolkit'));
  await root.waitFor();
  assert.equal(await root.locator('.le-tool-group button').count(),tools.length);
  assert.deepEqual(await overflow(p),[]);
  for(const id of ['calculator','exchange','unit','work','discount']){
    await btn(tools.find(t=>t.id===id).name).click();
    const layer=p.locator('.le-utility');await layer.waitFor();
    assert.deepEqual(await overflow(p),[]);
    await layer.getByText('完成',{exact:true}).click();await layer.waitFor({state:'detached'});
  }
  await tab('整理');
  await btn('取消釘選轉帳').click();
  await btn('釘選訂單管理').click();
  assert.ok((await saved()).pins.includes('orders'));
  await btn('整理訂單管理').click();
  await p.getByText('移到資料夾',{exact:true}).last().click();
  const f=p.getByRole('textbox',{name:'資料夾名稱'});
  await f.fill('我的收納');await f.press('Enter');await f.waitFor({state:'detached'});
  assert.equal((await saved()).folders.orders,'我的收納');
  await btn('整理單價比較').click();
  await p.getByText('隱藏工具',{exact:true}).last().click();
  await tab('全部工具');
  await root.getByText(/我的收納/).first().waitFor();
  assert.equal(await btn('單價比較').count(),0);
  await tab('首頁捷徑');
  await btn('整理訂單管理').click();
  await p.getByText('往上移',{exact:true}).last().click();
  assert.equal((await saved()).pins.at(-2),'orders');
  await p.reload();
  await root.waitFor();
  assert.equal(await btn('單價比較').count(),0);
  await p.evaluate(()=>location.hash='#/ledger');
  await p.locator('.le-favourites').getByText('訂單管理',{exact:true}).click();
  await p.waitForURL(/ledger\/orders/);
  await p.waitForSelector('.le-orders');
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});
