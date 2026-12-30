// Uses the same WOS colour preferences as the rest of the guest UI.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const shots = process.env.STAR_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [],
  styles = new Set();
try {
  for (const tone of ['mist', 'sakura', 'mint', 'night', 'deep', 'graphite']) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      locale: 'zh-TW',
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(7000);
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript((t) => localStorage.setItem('warmth.ui.tone', t), tone);
    await p.goto(base + '/os/Social.html#angel');
    await p.locator('.st-hero').waitFor();
    await p.evaluate(() => document.fonts.ready);
    const data = await p.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      const wrap = document.querySelector('#workspace');
      const hero = document.querySelector('.st-hero'),
        button = document.querySelector('.st-cta');
      return {
        color: document.documentElement.dataset.wosTone || 'mist',
        night: document.documentElement.classList.contains('wk-night'),
        hero: getComputedStyle(hero).backgroundImage,
        cta: [getComputedStyle(button).backgroundColor, getComputedStyle(button).color],
        overflow: wrap.scrollWidth - wrap.clientWidth,
        drawable: rect('.st-callout p').right < rect('.st-hero').left + rect('.st-hero').width * 0.59,
        covers: Array.from(
          document.querySelectorAll('.st-world .st-scene'),
          (cover) => getComputedStyle(cover, '::before').backgroundPosition,
        ),
        lastCard: Array.from(document.querySelectorAll('.st-world')).at(-1).getBoundingClientRect().bottom,
        nav: rect('#sidebar').top,
        title: document.title,
      };
    });
    assert.equal(data.color, tone);
    assert.equal(data.night, ['night', 'deep', 'graphite'].includes(tone));
    assert.match(data.title, /ANGEL\.NET/);
    assert(data.overflow <= 2);
    assert(data.drawable);
    assert.match(data.hero, data.night ? /nocturne\.webp/ : /voyage\.webp/);
    assert.equal(new Set(data.covers).size, 4);
    assert(data.lastCard < data.nav);
    await p.evaluate(async () => {
      const urls = ['.st-hero', '.st-world .st-scene', '.st-moment'].map(
        (q) =>
          getComputedStyle(
            document.querySelector(q),
            q.includes('scene') ? '::before' : null,
          ).backgroundImage.match(/url\("([^"]+)"\)/)[1],
      );
      await Promise.all(
        urls.map((src) => {
          const img = new Image();
          img.src = src;
          return img.decode();
        }),
      );
    });
    assert.notEqual(...data.cta);
    styles.add(data.hero);
    if (shots) await p.screenshot({ path: shots + '/' + tone + '.png' });
    await p.getByRole('button', { name: '返回好友', exact: true }).click();
    assert(!/ANGEL\.NET/.test(await p.title()));
    await p.close();
  }
  assert.equal(styles.size, 6);
  assert.deepEqual(errors, []);
  console.log(
    'PASS six native themes, illustration loading, safe title area and four unobscured scenes, reduced motion, correct page title and return',
  );
} finally {
  await browser.close();
}
