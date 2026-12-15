import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const scripts = ['vendor/supabase-js.2.119.2.js', 'yowen-supabase.js', 'yowen-id.js'];
  const errors = [];
  let rejectGlobal = false;
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== 'https://warmth.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body:
      '<!doctype html><body><script>window.YOWEN_AUTH_CONFIG = {provider:"supabase",supabaseUrl:location.origin,supabasePublishableKey:"fixture"};window.changes=[];document.addEventListener("yowen:authenticated",e=>changes.push(e.detail.id));document.addEventListener("yowen:logout",()=>changes.push("out"));</script>' +
      scripts.map(name => '<script src="/' + name + '"></script>').join('') });
    const name = url.pathname.slice(1);
    if (scripts.includes(name)) return route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('../../' + name, import.meta.url)) });
    if (name === 'auth/v1/token') {
      const { email } = request.postDataJSON();
      const id = email.split('@')[0];
      return route.fulfill({ json: { user: { id, email }, access_token: 'test-' + id, refresh_token: 'fixture-' + id, expires_in: 3600, token_type: 'bearer' } });
    }
    if (name === 'auth/v1/logout' && rejectGlobal && url.searchParams.get('scope') === 'global') {
      return route.fulfill({ status: 400, json: { message: 'fixture failure' } });
    }
    if (name === 'auth/v1/logout') return route.fulfill({ status: 204 });
    return route.abort();
  });
  const tabs = await Promise.all([context.newPage(), context.newPage()]);
  for (const page of tabs) {
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('https://warmth.test/');
    await page.evaluate(() => YowenID.ready());
  }
  async function verify(id, events) {
    for (const page of tabs) {
      await page.waitForFunction(expected => (YowenID.session().id || null) === expected, id, { timeout: 5000 });
      assert.deepEqual(await page.evaluate(() => changes), events);
      assert.equal(await page.evaluate(() => YowenID.status().expired), false);
    }
  }
  for (const [i, id] of ['first', 'second'].entries()) {
    await tabs[i].evaluate(async id => (await YowenID.provider()).loginPassword({ target: id + '@example.test', password: 'fixture' }), id);
    await verify(id, ['first', 'second'].slice(0, i + 1));
    console.log('雙分頁同步', id);
  }
  await tabs[0].evaluate(() => YowenID.logout());
  await verify(null, ['first', 'second', 'out']);
  await tabs[1].evaluate(async () => (await YowenID.provider()).loginPassword({ target: 'third@example.test', password: 'fixture' }));
  await verify('third', ['first', 'second', 'out', 'third']);
  await tabs[1].evaluate(() => YowenID.logoutAll());
  await verify(null, ['first', 'second', 'out', 'third', 'out']);
  await tabs[1].reload();
  await tabs[1].evaluate(() => YowenID.ready());
  assert.equal(await tabs[1].evaluate(() => YowenID.status().signedIn), false);
  for (const fail of [false, true]) {
    await tabs[0].evaluate(async () => (await YowenID.provider()).loginPassword({ target: 'again@example.test', password: 'fixture' }));
    for (const page of tabs) await page.waitForFunction(() => YowenID.session().id === 'again');
    if (fail) {
      rejectGlobal = true;
      await assert.rejects(tabs[0].evaluate(() => YowenID.logoutAll()), /fixture failure/);
      for (const page of tabs) assert.equal(await page.evaluate(() => YowenID.status().signedIn), true);
    }
    // SDK 結束工作階段，沒有使用者按下登出的意圖。
    await tabs[0].evaluate(async () => (await YowenID.provider()).logout());
    for (const page of tabs) {
      await page.waitForFunction(() => YowenID.status().expired, null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => YowenID.status().signedIn), false);
    }
    console.log(fail ? '全裝置登出失敗後能辨識登入失效' : '快速重新登入後能辨識登入失效');
  }
  assert.deepEqual(errors, []);
  console.log('雙分頁登出並重新載入後仍為登出狀態');
} finally {
  await browser.close();
}
