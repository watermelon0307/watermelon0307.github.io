// 受控的瀏覽器網路事件。保留靜態檔案伺服器，才能發現離線時是否仍嘗試載入餘溫程式。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open, url }) => {
  const p = await open({
    size:'small', reduced:true, path:'/chizu/#/agents/connect',
    init:() => Object.defineProperty(navigator, 'onLine', { value:false, configurable:true })
  });
  p.setDefaultTimeout(35000);
  const button = name => p.getByRole('button',{name,exact:true}).first();
  const start = p.getByRole('switch',{ name:'啟動時載入工具',exact:true });
  const state = up => p.evaluate(value => {
    Object.defineProperty(navigator,'onLine',{value,configurable:true});
    dispatchEvent(new Event(value ? 'online' : 'offline'));
  },up);
  const offline = p.locator('.is-connect').getByText(/目前離線/);
  const paths = [], external = [];
  p.on('request', req => {
    const u = new URL(req.url());
    if (/^https?:$/.test(u.protocol) && (u.origin !== url || req.method() !== 'GET')) external.push(req.method());
    if (/\/(?:yowen-auth-config|mcp-vault|mcp)\.js$/.test(u.pathname)) paths.push(u.pathname);
  });
  await offline.waitFor();
  await p.locator('html[data-ready]').waitFor({ state:'attached' });
  assert.equal(await start.getAttribute('aria-checked'),'false');
  await start.click();
  await p.reload({ waitUntil:'domcontentloaded' });
  await offline.waitFor();
  await p.locator('html[data-ready]').waitFor({ state:'attached' });
  assert.equal(await start.getAttribute('aria-checked'),'true');
  assert.deepEqual(paths,[]);
  await button('MCP 市集').click();
  await p.locator('.ag-market-list article').first().waitFor();
  await p.evaluate(() => { location.hash = '#/agents/connect'; });
  await offline.waitFor();
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(paths,[]);
  await state(true);
  await button('新增 MCP 服務').waitFor();
  assert.equal(paths.filter(s=>s.endsWith('/mcp.js')).length,1);
  assert.equal(await start.getAttribute('aria-checked'),'true');
  await state(false);
  await offline.waitFor();
  await start.click();
  assert.equal(await start.getAttribute('aria-checked'),'false');
  await state(true);
  await offline.waitFor({state:'detached'});
  assert.equal(paths.filter(s=>s.endsWith('/mcp.js')).length,1);
  assert.deepEqual(external,[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 離線不抓餘溫程式，工具開關和市集能用，重連只載入一次，未向外部服務送出請求');
});
