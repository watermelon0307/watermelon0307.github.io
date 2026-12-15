// 實際載入官方 API 包裝與商城。測試端點留在隔離的瀏覽器內。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url)), origin = 'https://warmth.test';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  let conversations = 0, legacyLoads=0, missingBridge=false;
  let health = { status: 503, body: { message: 'busy' } }, probes = 0, quotaCalls = 0;
  let providers = [], defaultId = 'user-choice', creates = 0, failCreate = false, confirmDefault = false, listStatus = 200;
  // 測手動切換模型的帳號可自接 API，避免免費帳號的背景強制切換同時操作測試清單。
  let quota = { tier: 'lite', limits: { chat: 27, ownApi: true }, used: { chat: 4 }, items: [] };
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/old-shell') {
      legacyLoads++;
      return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8">
        <script>window.WarmthOS={rev:1,fetch:(url,init)=>fetch(url,init)};</script><iframe src="/os/Store.html"></iframe>`});
    }
    if (missingBridge && url.pathname==='/os/bridge.js') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body:
      `<!doctype html><meta charset="utf-8"><script>window.YOWEN_AUTH_CONFIG = { supabaseUrl: location.origin, supabasePublishableKey: 'test' };
      localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({access_token:'test',user:{id:'a'}}));</script>
      <script src="/yw-official.js"></script><iframe src="/os/Store.html"></iframe>` });
    if (url.pathname === '/functions/v1/llm/v1/chat/completions') {
      conversations++;
      return route.fulfill({ json: { choices: [] } });
    }
    if (url.pathname === '/api/providers') {
      if (route.request().method() === 'GET') return route.fulfill({ status: listStatus, json: { providers, defaultId } });
      const input = route.request().postDataJSON(), id = 'local-official-' + (++creates);
      providers.push({ id, baseUrl: input.baseUrl });
      if (failCreate) return route.fulfill({ status: 500, json: { error: '測試回應中斷' } });
      if (input.makeDefault) defaultId = id;
      return route.fulfill({ json: { id, defaultId, providers } });
    }
    if (url.pathname.endsWith('/default')) {
      if (confirmDefault) defaultId = url.pathname.split('/').at(-2);
      return route.fulfill({ json: { defaultId, providers } });
    }
    if (url.pathname === '/functions/v1/llm') {
      probes++;
      if (health.offline) return route.abort('internetdisconnected');
      return route.fulfill({ status: health.status, json: health.body });
    }
    if (url.pathname === '/functions/v1/llm/quota') { quotaCalls++; return route.fulfill({ json: quota }); }
    if (url.pathname.startsWith('/functions/v1/llm/')) return route.fulfill({ status: 404, json: {} });
    const path = resolve(root, '.' + url.pathname);
    if (!path.startsWith(resolve(root) + sep)) return route.abort();
    const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
    try { return await route.fulfill({ contentType: types[extname(path)] || 'application/octet-stream', body: await readFile(path) }); }
    catch { return route.fulfill({ status: 404, body: '' }); }
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  const store = page.frameLocator('iframe'), panel = store.locator('.st-quota').first();
  await panel.getByText(/HTTP 503/).waitFor();
  assert.match(await panel.innerText(), /基礎聊天剩餘\s+23\s*\/\s*27/);
  assert.ok(quotaCalls > 0);
  console.log('503 時商城顯示服務狀態與已讀取的實際剩餘額度');

  health = { status: 200, body: { ok: true, ready: true, cores: ['basic'] } };
  await panel.getByRole('button', { name: '重新查詢' }).click();
  await page.waitForFunction(() => document.querySelector('iframe').contentWindow.__st.S.st.ready);
  assert.doesNotMatch(await panel.innerText(), /503/);
  const before = probes;
  const results = await page.evaluate(() => Promise.all([YWOfficial.status(true), YWOfficial.status(true), YWOfficial.status()]));
  assert.ok(results.every(result => result.ready));
  assert.equal(probes - before, 1);
  console.log('商城原頁重試可恢復，同時查詢共用一個健康檢查');

  for (const [status, body, problem] of [[403, {}, 'access'], [429, {}, 'rate'], [504, {}, 'timeout'], [404, {}, 'missing'], [200, { error: 'unknown' }, 'invalid']]) {
    health = { status, body };
    const result = await page.evaluate(() => YWOfficial.status(true));
    assert.equal(result.problem, problem);
    assert.equal(result.ready, false);
    assert.equal(result.status, status);
    console.log('健康檢查辨識 ' + status + ' ' + problem);
  }
  health = { offline: true };
  assert.equal((await page.evaluate(() => YWOfficial.status(true))).problem, 'network');
  health = { status: 200, body: { ok: true, ready: false } };
  const unconfigured = await page.evaluate(async () => YWOfficial.statusMessage(await YWOfficial.status()));
  assert.match(unconfigured, /已連線，模型尚未就緒/);
  health = { status: 200, body: { ok: true, ready: true } };
  assert.equal((await page.evaluate(() => YWOfficial.status())).ready, true);
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('斷線、已連線但模型未就緒、恢復就緒三種狀態可在同一頁連續驗證');

  await page.evaluate(() => {
    localStorage.setItem('warmth.official.auto2', 'done');
    window.WarmthOS = { rev: 2, fetch: (url, init) => fetch(url, init) };
  });
  await store.getByRole('tab', { name: '我的' }).click();
  const install = store.getByRole('button', { name: '把「餘溫官方」設成對話模型' });
  const toast = store.locator('#sttoast');
  listStatus = 503;
  await install.click();
  await toast.filter({ hasText: 'HTTP 503' }).waitFor();
  assert.equal(creates, 0);
  console.log('模型清單讀取失敗時商城顯示錯誤，沒有新增模型');

  listStatus = 200; failCreate = true;
  await install.click();
  await toast.filter({ hasText: 'HTTP 500' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('warmth.ai.rev')), null);
  await install.click();
  await toast.filter({ hasText: '尚未確認預設模型已更新' }).waitFor();
  assert.equal(creates, 1);
  assert.equal(defaultId, 'user-choice');
  console.log('新增回應中斷後沿用已建立的模型，未確認切換時保留原預設');

  confirmDefault = true; failCreate = false;
  await install.click();
  await toast.filter({ hasText: '之後就用「餘溫官方」聊天了' }).waitFor();
  assert.equal(defaultId, providers[0].id);
  assert.ok(await page.evaluate(() => localStorage.getItem('warmth.ai.rev')));
  console.log('商城重試並確認切換後才顯示成功');

  providers = []; creates = 0; defaultId = 'user-choice';
  const chosen = await page.evaluate(() => Promise.all([YWOfficial.addProvider(false), YWOfficial.addProvider(true)]));
  assert.equal(creates, 1);
  assert.equal(chosen[0], chosen[1]);
  assert.equal(defaultId, chosen[1]);
  assert.deepEqual(errors, []);
  console.log('同時加入和設為預設只新增一筆模型');

  await page.evaluate(() => {
    window.__YW_STORE_BUILD__ = true;
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function(key) {
      if (key === 'warmth.ai.consent.v1') throw new DOMException('test', 'SecurityError');
      return get.call(this, key);
    };
    Storage.prototype.setItem = function(key, value) {
      if (key === 'warmth.ai.consent.v1') throw new DOMException('test', 'QuotaExceededError');
      return set.call(this, key, value);
    };
    window.restoreStorage = () => { Storage.prototype.getItem = get; Storage.prototype.setItem = set; };
    window.testChat = type => {
      const path = '/functions/v1/llm/v1/chat/completions', url = new URL(path, location.href);
      const init = { method: 'POST', body: JSON.stringify({ messages: [] }) };
      const request = type === 'request' ? fetch(new Request(url, init)) : fetch(type === 'url' ? url : path, init);
      return request.then(response => response.status);
    };
  });
  const consent = page.getByRole('dialog', { name: '官方對話服務資料使用' });
  await page.evaluate(() => { window.chatResult = testChat('request'); });
  await consent.waitFor();
  assert.equal(conversations, 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => chatResult), 403);
  assert.equal(conversations, 0);
  console.log('無法讀取同意紀錄時顯示對話框，取消後測試端點收到零次聊天請求');

  await page.evaluate(() => { window.chatResult = testChat('url'); });
  await consent.getByRole('button', { name: '同意並繼續' }).click();
  assert.equal(await page.evaluate(() => chatResult), 200);
  assert.equal(conversations, 1);
  await page.evaluate(() => { window.chatResult = testChat('relative'); });
  await consent.waitFor();
  assert.equal(conversations, 1);
  await consent.getByRole('button', { name: '不同意' }).click();
  assert.equal(await page.evaluate(() => chatResult), 403);
  console.log('無法保存同意時只送出當次已同意的請求，下次重新詢問');

  await page.evaluate(() => { restoreStorage(); window.chatResult = testChat('request'); });
  await consent.getByRole('button', { name: '同意並繼續' }).click();
  assert.equal(await page.evaluate(() => chatResult), 200);
  assert.equal(await page.evaluate(() => testChat('relative')), 200);
  await page.evaluate(() => { YWOfficial.consent.reset(); window.chatResult = testChat('url'); });
  await consent.waitFor();
  await consent.getByRole('button', { name: '不同意' }).click();
  assert.equal(await page.evaluate(() => chatResult), 403);
  assert.equal(conversations, 3);
  assert.deepEqual(errors, []);
  console.log('可保存時後續請求沿用同意，撤回後再次詢問');
  assert.equal(await page.evaluate(() => YWOfficial.ownApi()), true);
  quota = { tier: 'free', limits: { chat: 12 }, used: { chat: 3 }, items: [] };
  const switched = await page.evaluate(() => {
    localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({ access_token: 'other', user: { id: 'b' } }));
    document.dispatchEvent(new CustomEvent('yowen:authenticated'));
    return [YWOfficial.tierCached(), YWOfficial.ownApi(), YWOfficial.locked()];
  });
  assert.deepEqual(switched, ['', false, true]);
  await panel.getByText(/基礎聊天剩餘\s+9\s*\/\s*12/).waitFor();
  assert.equal(await page.evaluate(() => YWOfficial.tierCached()), 'free');
  assert.deepEqual(errors, []);
  console.log('換帳號後清除前一位會員權限並在原商城顯示新額度');
  const legacy = await context.newPage();
  legacy.on('pageerror',error=>errors.push(error.message));
  await legacy.goto(origin+'/old-shell',{waitUntil:'commit'});
  const old=legacy.frameLocator('iframe');
  await old.locator('#stroot.wos-fit').waitFor();
  assert.equal(legacyLoads,2);
  assert.equal(await legacy.evaluate(()=>sessionStorage.getItem('warmth.shellRev')),'2');
  missingBridge=true;
  await legacy.goto(origin+'/os/Store.html');
  const retry=legacy.getByRole('button',{name:'重新載入錢包'});
  await retry.waitFor();
  assert.equal(await legacy.locator('#stroot').count(),0);
  missingBridge=false;
  await retry.click();
  await legacy.locator('#stroot.wos-fit').waitFor();
  assert.deepEqual(errors,[]);
  console.log('舊外殼只升級一次，橋接檔下載失敗可重新載入，無殘留錢包資料');
} finally {
  await browser.close();
}
