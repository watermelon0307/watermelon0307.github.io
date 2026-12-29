// 某個分頁慢或下載失敗時，仍能進入其他設定，不打斷正在編輯的表單。
import assert from 'node:assert/strict';
import { withBrowser, SIZES, overflow } from './browser.mjs';

await withBrowser(async ({ browser, url }) => {
  const size = { ...SIZES.phone };
  if (process.env.CHIZU_BROWSER === 'firefox') delete size.isMobile;
  const ctx = await browser.newContext({ ...size, serviceWorkers:'block', locale:'zh-TW', reducedMotion:'reduce' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  let release;
  const gate = new Promise(done => { release = done; });
  const errors = [], hits = [], external = [];
  const tab = name => p.locator('.ag').getByRole('tab',{name,exact:true});
  const button = name => p.getByRole('button',{name,exact:true}).first();
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', r => {
    if (r.url().startsWith('https://model.example.test/')) external.push(r.url());
    if (r.url().includes('/modules/agents/')) hits.push(new URL(r.url()).pathname.split('/').pop());
  });
  try {
    await p.route('**/modules/agents/helpers.mjs', async r => { await gate; await r.continue(); });
    await p.route('**/modules/agents/skills.mjs', r => r.abort());
    await p.goto(url + '/chizu/#/agents/keys', {waitUntil:'domcontentloaded'});
    await p.locator('.ag.is-models .cz-sec button').first().waitFor();
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    for (const file of ['helpers.mjs','skills.mjs','limits.mjs','connect.mjs']) assert.ok(!hits.includes(file),file);
    const slow = p.waitForRequest('**/modules/agents/helpers.mjs');
    await tab('助手').click();
    await slow;
    await tab('模型').click();
    await button('新增').click();
    await p.getByText('OpenAI 相容服務').click();
    const addr = p.getByLabel('服務網址').last();
    await addr.fill('https://model.example.test/v1');
    const loaded = p.waitForResponse('**/modules/agents/helpers.mjs');
    release();
    await loaded;
    await p.evaluate(() => import('./modules/agents/helpers.mjs'));
    await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await p.locator('.ag.is-models').count(),1);
    assert.equal(await addr.inputValue(),'https://model.example.test/v1');
    assert.equal(await button('讀取清單').isDisabled(),true);
    await p.keyboard.press('Escape');
    await addr.waitFor({state:'detached'});
    if (await p.locator('.ag-pick').count()) await p.keyboard.press('Escape');
    await tab('技能').click();
    await p.locator('.ag [role=alert]').filter({hasText:'暫時無法載入'}).waitFor();
    assert.deepEqual(await overflow(p),[]);
    await button('重試').click();
    await p.locator('.is-skills .ag-workshop').waitFor();
    await tab('助手').click();
    await p.locator('.is-helpers .ag-helpers').waitFor();
    assert.deepEqual(await overflow(p),[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log('✓ 模型設定獨立載入，慢分頁不覆蓋網址，技能下載失敗可重試，切頁不連外');
  } finally { release(); await ctx.close(); }
});
