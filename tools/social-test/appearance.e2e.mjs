// The real WARMTH OS shell, local session fixture only. No external services.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const errors = [];
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    locale: 'zh-TW',
    serviceWorkers: 'block',
  });
  p.setDefaultTimeout(16000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(base + '/')
      ? r.continue()
      : r.abort(),
  );
  await p.addInitScript(() => {
    if (top !== window) return;
    localStorage.setItem(
      'yowen_session',
      JSON.stringify({ id: 'u_social_local', login: 'tester', nick: '小夏' }),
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
  const colors = new Set();
  for (const tone of ['mist', 'night', 'sakura', 'mint']) {
    await p.goto(base + '/os/Social.html');
    await p.evaluate((t) => localStorage.setItem('warmth.ui.tone', t), tone);
    await p.reload();
    await p.locator('.favorite').first().waitFor();
    // The material arrives after kit.css. Sample the color at rest.
    await p.locator('header .primary').evaluate(async (b) => {
      await document.fonts.ready;
      await Promise.allSettled(b.getAnimations().map((a) => a.finished));
    });
    const values = await p.evaluate(() => {
      const root = document.documentElement,
        css = getComputedStyle(root);
      const swatch = document.createElement('i');
      swatch.style.color = 'var(--wk-btn)';
      document.body.append(swatch);
      const button = getComputedStyle(document.querySelector('header .primary'));
      return [
        root.dataset.wosTone,
        root.classList.contains('wk-night'),
        button.backgroundColor,
        getComputedStyle(swatch).color,
        css.getPropertyValue('--w-mist').includes('data:image'),
        getComputedStyle(document.querySelector('h1')).fontFamily,
        css.getPropertyValue('--wk-serif').trim(),
      ];
    });
    assert.equal(values[0], tone);
    assert.equal(values[1], tone === 'night');
    assert.equal(values[2], values[3]);
    colors.add(values[2]);
    assert.ok(values[4]);
    const font = (v) => v.replaceAll(/['"\s]/g, '');
    assert.equal(font(values[5]), font(values[6]));
    await p.getByRole('button', { name: 'Mio', exact: true }).first().click();
    await p.getByRole('dialog').getByText('好友名片', { exact: true }).waitFor();
    assert.equal(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
    await p.keyboard.press('Escape');
  }
  assert.equal(colors.size, 4);
  await p.evaluate(() => localStorage.setItem('warmth.ui.tone', 'mist'));
  const launch = async (path) => {
    await p.goto(base + path, { waitUntil: 'domcontentloaded' });
    const center = p.frameLocator('iframe[src*="Social.html"]');
    await center.getByText('特別關注', { exact: true }).first().waitFor({ timeout: 50000 });
    assert(!p.url().includes('social='));
    assert(!(await p.evaluate(() => sessionStorage.getItem('warmth.launch.social.until'))));
    assert.ok(
      await center
        .locator('#sidebar')
        .evaluate(
          (el) =>
            el.getBoundingClientRect().top >=
            document.querySelector('.category:last-child').getBoundingClientRect().bottom,
        ),
    );
    await center.getByRole('button', { name: '返回餘溫' }).first().click();
  };
  await launch('/?social=friends');
  // The intro page accepts no destination parameters other than fixed shortcuts.
  await p.evaluate(() => sessionStorage.setItem('warmth.launch.social.until', String(Date.now() + 300000)));
  await launch('/?from=intro');
  await p.goto(base + '/?social=friends%2Felsewhere', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(
    () => window.__yuwenLocal && window.WarmthOS && document.querySelector('#root')?.children.length,
    null,
    { timeout: 50000 },
  );
  await p.waitForFunction(
    () => document.querySelector('iframe[src*="Home.dc.html"],iframe[src*="Home.html"]'),
    null,
    { timeout: 50000 },
  );
  assert.equal(await p.locator('iframe[src*="Social.html"]').count(), 0);
  await p.evaluate(() => window.WarmthOS.nav('Main.dc.html'));
  const chat = p.frameLocator('iframe[src*="Main.dc.html"]');
  await chat.getByText('通訊錄', { exact: true }).filter({ visible: true }).first().click();
  await chat.locator('[data-p="Social.html"]:visible').first().click();
  await p.frameLocator('iframe[src*="Social.html"]').getByText('特別關注', { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'PASS four native color themes, typography, profile sheet, login return, allowlisted shortcut and OS contacts',
  );
} finally {
  await browser.close();
}
