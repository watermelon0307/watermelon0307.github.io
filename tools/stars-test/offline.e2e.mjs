// Local PWA install. Go offline before reopening the app. The seven public
// dictionaries stay optional. No API requests, credentials or profile caches.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const url = origin + '/os/Social.html#angel';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW' });
  const page = await ctx.newPage(),
    errors = [];
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('websocket', () => errors.push('unexpected websocket'));
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
  const pick = async () => {
    await page.locator('.st-hero').waitFor();
    await click('你的興趣');
    await page.getByPlaceholder('搜尋作品、遊戲與興趣').fill('Kenshi Yonezu');
    await page.getByRole('button', { name: '米津玄師', exact: true }).waitFor();
  };
  await page.goto(url);
  await pick();
  // Wait for activation and actual writes. A Promise object alone is truthy.
  const ready = await page.evaluate(async () => {
    for (let n = 0; n < 180; n++) {
      const key = (await caches.keys()).find((k) => k === 'angel-public-cc0-20261230');
      if (
        navigator.serviceWorker.controller &&
        key &&
        (await (await caches.open(key)).keys()).length === 7 &&
        (await caches.match('/os/Social.html')) &&
        (await caches.match('/os/social/stars/topics.mjs')) &&
        (await caches.match('/os/social/stars/duet.mjs')) &&
        (await caches.match('/os/social/stars/reconcile.mjs')) &&
        (await caches.match('/os/social/stars/outfit.mjs')) &&
        (await caches.match('/os/social/stars/portrait.mjs')) &&
        (await caches.match('/os/social/stars/cottage.mjs')) &&
        (await caches.match('/os/social/stars/workshop.mjs')) &&
        (await caches.match('/os/social/stars/picker.mjs')) &&
        (await caches.match('/os/social/stars/tag-words.mjs')) &&
        (await caches.match('/os/social/stars/library.mjs')) &&
        (await caches.match('/os/social/stars/art/moments.svg')) &&
        (await caches.match('/os/social/stars/art/extra.webp')) &&
        (await caches.match('/os/social/stars/art/voyage.webp')) &&
        (await caches.match('/os/social/stars/universe.css'))
      )
        return true;
      await new Promise((done) => setTimeout(done, 100));
    }
    return false;
  });
  assert(ready, 'offline UI or dictionaries incomplete');
  const storage = await page.evaluate(async () => {
    const all = [];
    for (const key of await caches.keys()) {
      for (const r of await (await caches.open(key)).keys()) all.push(r.url);
    }
    return {
      sensitive: all.some((url) => /\/rpc\/|\/rest\/|access_token|[?]social|Kenshi/i.test(url)),
      count: all.filter((url) => url.includes('/os/social/stars/')).length,
    };
  });
  assert.equal(storage.sensitive, false);
  assert.ok(storage.count >= 26);
  console.log(
    'PASS ' +
      storage.count +
      ' cached ANGEL.NET files including all seven public dictionaries, no private API or search keys',
  );
  await ctx.setOffline(true);
  const response = await page.reload({ waitUntil: 'domcontentloaded' });
  assert.ok(response.fromServiceWorker() && response.status() === 200);
  await pick();
  await click('米津玄師');
  await click('完成');
  await click('興趣話題');
  await click('米津玄師');
  await click('同好動態');
  await page.getByText('這裡還沒有動態', { exact: true }).waitFor();
  await click('首頁');
  await click('語音房間');
  assert.equal(await page.getByRole('button', { name: '開房', exact: true }).count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS real offline reload, on-device alternate name search, personal interest edit, topic feed and closed voice gate',
  );
} finally {
  await browser.close();
}
