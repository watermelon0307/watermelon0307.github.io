// Fixed destination and expiry. Never navigate to a URL supplied in a query.
import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  reducedMotion: 'reduce',
  serviceWorkers: 'block',
  locale: 'zh-TW',
});
const errors = [];
p.setDefaultTimeout(30000);
p.on('pageerror', (e) => errors.push(e.message));
const mode = 'warmth.intro.social.mode',
  deadline = 'warmth.intro.social.until';
const path = async (k) =>
  p.goto(base + k, { waitUntil: 'domcontentloaded' }).catch((e) => {
    if (!/interrupt|ERR_ABORTED/.test(e.message)) throw e;
  });
try {
  await p.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(base + '/')
      ? r.continue()
      : r.abort(),
  );
  await path('/?social=angel');
  await p.waitForURL((url) => url.pathname === '/intro/', { waitUntil: 'load' });
  const staged = await p.evaluate(
    ([k1, k2]) => [sessionStorage[k1], Number(sessionStorage[k2]) - Date.now()],
    [mode, deadline],
  );
  assert.equal(staged[0], 'angel');
  assert(staged[1] > 1000 && staged[1] <= 900000);
  assert.equal(await p.locator('iframe[src*="Social.html"]').count(), 0);
  await p.addInitScript(() => {
    if (top !== window) return;
    localStorage.setItem(
      'yowen_session',
      JSON.stringify({ id: 'u_angel_local', login: 'tester', nick: '星空' }),
    );
    for (const k of [
      'warmth.intro.v2',
      'warmth.intro.seen',
      'warmth.beta.welcome.v1',
      'warmth.guide.offer.v1',
    ])
      localStorage.setItem(k, '1');
    sessionStorage.setItem('warmth.intro.session', '1');
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {
      get() {
        return {};
      },
      set() {},
    });
  });
  const chat = p.frameLocator('.wos-win.top[data-page="Main"] iframe');
  const social = chat.frameLocator('.wos-nest.on iframe[src*="Social.html"]');
  for (const k of ['/?from=intro', '/?social=angel']) {
    await path(k);
    await social.locator('.st-hero').waitFor();
    assert(!p.url().includes('social='));
    assert(await p.evaluate(([k1, k2]) => !sessionStorage[k1] && !sessionStorage[k2], [mode, deadline]));
    assert.equal(
      await p.locator('.wos-win:is([data-page="Social"],[data-page="Angel"],[data-page="Market"])').count(),
      0,
    );
    await social.getByRole('button', { name: '返回聊天', exact: true }).click();
    await chat.locator('.wos-nest.on').waitFor({ state: 'detached' });
    await chat.getByRole('button', { name: '興趣星球', exact: true }).first().click();
    await social.locator('.st-hero').waitFor();
  }
  console.log('PASS WARMTH sign-in, 15-minute route, direct in-chat entry, safe return to chat and re-entry');
  for (const k of ['chat', 'roles']) {
    await path('/?social=' + k);
    if (k === 'roles') {
      const roles = chat.frameLocator('.wos-nest.on > iframe[src*="Angel.html"]');
      await roles.locator('#annav [data-tab="feed"]').first().waitFor();
      await roles.locator('[data-a="back"]').first().click();
    }
    await chat.locator('[data-pane="wx-inbox"] [data-chat-angel="Angel"]').waitFor();
    await chat.locator('.wos-nest.on').waitFor({ state: 'detached' });
    assert.equal(await p.locator('.wos-win[data-page="Market"]').count(), 0);
    assert(!p.url().includes('social='));
  }
  await path('/?social=friends');
  const friends = p.frameLocator('.wos-win.top[data-page="Social"] iframe');
  await friends.getByText('特別關注', { exact: true }).first().waitFor();
  await friends.getByRole('button', { name: '探索', exact: true }).first().click();
  await friends.getByRole('button', { name: 'ANGEL.NET', exact: true }).first().click();
  await friends.locator('.st-hero').waitFor();
  await friends.getByRole('button', { name: '返回好友', exact: true }).click();
  await friends.getByText('特別關注', { exact: true }).first().waitFor();
  await p.evaluate(
    ([mode, until]) => {
      sessionStorage.setItem(mode, 'angel');
      sessionStorage.setItem(until, String(Date.now() - 100));
    },
    [mode, deadline],
  );
  for (const route of ['/?from=intro', '/?social=angel%2Funrecognized']) {
    await path(route);
    await p
      .locator('iframe[src*="Home.dc.html"],iframe[src*="Home.html"]')
      .first()
      .waitFor({ state: 'attached' });
    assert.equal(await p.locator('iframe[src*="Social.html"]').count(), 0);
    assert(await p.evaluate((k) => !sessionStorage[k], mode));
  }
  console.log('PASS expired mode and non-allowlisted redirect ignored');
  for (const width of [320, 375, 390, 1024]) {
    await p.setViewportSize({ width, height: 844 });
    await path('/os/Angel.html');
    await p.locator('.an-stars-link').waitFor();
    const fits = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      return (
        box('.an-brand b').right <= box('.an-stars-link').left + 1 && box('.an-top').right <= innerWidth + 1
      );
    });
    assert(fits, 'old Angel header overlap at ' + width);
  }
  await p.getByRole('link', { name: '真人星球' }).first().click();
  await p.locator('.st-hero').waitFor();
  assert(p.url().endsWith('Social.html#angel'));
  assert.deepEqual(errors, []);
  console.log(
    'PASS AI community link, compact headers at 320 / 375 / 390 / 1024 and anonymous hub destination',
  );
} finally {
  await browser.close();
}
