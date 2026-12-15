// 真實 Beta、Feedback、身分隔離及跨分頁事件，所有網路限於本地測試檔。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const read = p => readFile(new URL('../..' + p, import.meta.url), 'utf8');
const original = JSON.parse(await read('/os/experiment-policy.json'));
let policy = structuredClone(original), fail = false, skipScript = false;
const key = 'warmth.local.experiments.v1.test';
const errors = [];
const url = host => 'https://' + host + '/os/Beta.html?environment=development#finder';
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  context.setDefaultTimeout(5000);
  context.on('page', page => page.on('pageerror', err => errors.push(err.message)));
  await context.route('**/*', async route => {
    const p = new URL(route.request().url()).pathname;
    if (p === '/os/experiment-policy.json') return fail ? route.fulfill({status:503,body:'offline'}) : route.fulfill({json:policy});
    if (skipScript && p === '/os/experiments.js') return route.abort();
    if (!/^\/(yw-idn\.js|os\/((Beta|Feedback)\.html|(bridge|beta|feedback|experiments)\.(js|css)|skin\/(kit|Beta|Feedback)\.css))$/.test(p)) return route.abort();
    return route.fulfill({body:await read(p), contentType:p.endsWith('.css') ? 'text/css' : p.endsWith('.html') ? 'text/html' : 'text/javascript'});
  });
  const page = await context.newPage();
  const open = async (p, host = 'warmth.test') => {
    if (p.url() === url(host)) await p.reload(); else await p.goto(url(host));
    await p.waitForFunction(() => window.WarmthExperiments && window.WarmthExperiments.snapshot().message !== '正在確認測試資格…');
  };
  const state = () => page.evaluate(() => WarmthExperiments.snapshot());
  const refresh = () => page.evaluate(() => WarmthExperiments.refresh());
  const count = (sel = '.bt-try li:visible') => page.locator(sel).count();
  const flag = id => page.locator('[data-b=flag][data-k=' + id + ']');
  const search = page.locator('#btfind');
  for (const [host, env, versions] of [
    ['localhost','開發',[1,2]], ['beta.warmth.test','Beta',[1,1]],
    ['watermelon0307.github.io','正式',[1,0]], ['unlisted.test','',[0,0]], ['warmth.test','測試',[1,2]]
  ]) {
    await open(page,host);
    const s = await state();
    assert.equal(s.environment,env);
    assert.deepEqual(s.items.map(x => x.version),versions);
    assert.ok(s.items.every(x => !x.on));
    assert.equal(await flag('finder').isDisabled(),!versions[1]);
    if (!versions[1]) assert.equal(await page.evaluate(() => WarmthExperiments.set('finder',true)),false);
  }
  assert.equal(await page.evaluate(() => WarmthExperiments.set('constructor',true)),false);
  assert.equal(await count(),7);
  assert.equal(await search.isVisible(),false);
  await page.locator('[data-b=tick][data-k=create]').click();
  const tried = await page.evaluate(() => localStorage.getItem('warmth.beta.tried'));
  await flag('remaining').focus();
  await page.keyboard.press('Space');
  assert.equal(await count(),6);
  await flag('finder').click();
  await search.fill('ZIP');
  assert.equal(await count(),0);
  await flag('remaining').click();
  assert.equal(await count(),1);
  assert.equal(await count('.bt-known li:visible'),0);
  await search.fill('TestFlight');
  assert.equal(await count('.bt-known li:visible'),1);
  await search.fill('ZIP');
  policy.releases.test.finder = 1;
  await refresh();
  assert.equal(await count(),0);
  assert.equal(await search.inputValue(),'ZIP');
  assert.equal(await flag('finder').getAttribute('aria-checked'),'true');
  policy.enabled = false;
  await refresh();
  assert.equal(await count(),7);
  assert.equal(await search.isVisible(),false);
  assert.equal(await search.inputValue(),'');
  assert.equal(await flag('finder').isDisabled(),true);
  assert.equal(await page.evaluate(() => localStorage.getItem('warmth.beta.tried')),tried);
  console.log('✓ 四種環境、未知來源、預設關閉、鍵盤操作、組合篩選、版本回滾與緊急停用');
  policy = structuredClone(original);
  await refresh();
  assert.equal(await search.isVisible(),true);
  for (const bad of [3,'2',true,null]) {
    policy.releases.test.finder = bad;
    await refresh();
    assert.equal(await flag('finder').isDisabled(),true);
  }
  policy.schema = 2;
  await refresh();
  assert.equal(await flag('remaining').isDisabled(),true);
  fail = true;
  await refresh();
  assert.equal(await count(),7);
  assert.equal(await flag('finder').isDisabled(),true);
  assert.equal(await page.locator('[data-b=reset]').isEnabled(),true);
  fail = false;
  policy = structuredClone(original);
  await open(page);
  assert.equal(await search.isVisible(),true);
  policy.enabled = false;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(() => WarmthExperiments.snapshot().message.includes('已暫停'));
  policy.enabled = true;
  await refresh();
  assert.equal(await search.isVisible(),true);
  const other = await context.newPage();
  await open(other);
  await page.locator('[data-b=reset]').click();
  await other.locator('#btfind').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(k => localStorage.getItem(k),key),null);
  assert.equal(await page.evaluate(() => localStorage.getItem('warmth.beta.tried')),tried);
  await flag('remaining').click();
  await other.waitForFunction(() => WarmthExperiments.snapshot().items[0].on);
  await other.evaluate(() => {
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({ user:{id:'fixture'} }));
    localStorage.setItem('yw.idn',JSON.stringify({acct:'fixture',active:'other',origin:'main',list:[{identity_id:'other',status:'active'}]}));
  });
  await open(other);
  assert.equal(await other.evaluate(() => YWIdn.scope),'other');
  assert.equal(await other.evaluate(() => WarmthExperiments.snapshot().items[0].on),false);
  await other.locator('[data-b=flag][data-k=finder]').click();
  assert.equal(await search.isVisible(),false);
  await other.close();
  await page.evaluate(() => { localStorage.removeItem('yw.idn'); localStorage.removeItem('yowen_supabase_auth_v1'); });
  console.log('✓ 違規版本與斷線回原版、重開、跨頁同步、獨立身分、還原後保留勾選');
  await page.evaluate(k => localStorage.setItem(k,'{broken'),key);
  await open(page);
  assert.equal(await flag('remaining').isDisabled(),true);
  assert.equal(await page.evaluate(k => localStorage.getItem(k),key),'{broken');
  await page.locator('[data-b=reset]').click();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; });
  await flag('finder').click();
  assert.equal(await search.isVisible(),false);
  assert.equal(await count(),7);
  await open(page);
  await flag('remaining').click();
  for (let i = 0; i < 6; i++) await page.locator('.bt-try li:visible .bt-chk').first().click();
  assert.equal(await count(),0);
  assert.equal(await page.evaluate(() => document.activeElement.id),'bt-empty');
  await page.locator('[data-b=reset]').click();
  assert.equal(await count(),7);
  assert.equal(await count('.bt-try li.on'),7);
  await page.locator('#btview').evaluate(e => { e.scrollTop = 0; });
  for (const w of [320,390,768]) {
    await page.setViewportSize({width:w,height:844});
    assert.ok(await page.locator('#btview').evaluate(e => e.scrollWidth <= e.clientWidth+1));
    if (process.env.BETA_SHOTS) await page.locator('#btroot').screenshot({path:process.env.BETA_SHOTS + '/beta-' + w + '.png'});
  }
  await page.evaluate(() => { window.WOS.go = target => { window.nextPage = target; }; });
  await page.locator('[data-b=labIdea]').click();
  const nextPage = await page.evaluate(() => window.nextPage);
  assert.equal(nextPage,'Feedback.html#idea&from=Beta&experiment');
  await page.goto(new URL(nextPage,page.url()).href);
  assert.equal(await page.locator('#fbtitle').inputValue(),'實驗功能回饋');
  assert.equal(await page.locator('[data-f=diag]').getAttribute('aria-checked'),'false');
  skipScript = true;
  await page.goto(url('warmth.test'));
  assert.equal(await count(),7);
  assert.equal(await count('.bt-try li.on'),7);
  assert.deepEqual(errors,[]);
  console.log('✓ 損毀資料保留、寫入失敗、全數試完、三種寬度、實驗回饋不預選診斷、模組缺失保留原版');
} finally { await browser.close(); }
