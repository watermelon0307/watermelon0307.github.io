// Measure real composited surfaces. The frosted inbox isn't a flat CSS color.
// Only the local, disposable account in angel-fixture is used here.
import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';

async function checkText(page, scope, tone, selectors) {
  const samples = [];
  for (const selector of selectors) {
    const item = scope.locator(selector).first();
    await item.waitFor();
    const { x, y, width, height } = await item.boundingBox();
    const text = await item.evaluate((el) => {
      const hint = el.matches('input');
      const style = getComputedStyle(el, hint ? '::placeholder' : null);
      let alpha = hint ? Number(style.opacity) : 1;
      for (let parent = el; parent; parent = parent.parentElement)
        alpha *= Number(getComputedStyle(parent).opacity);
      return { tone: document.documentElement.dataset.wosTone, color: style.color, alpha };
    });
    assert.equal(text.tone, tone);
    samples.push({ ...text, selector, x: Math.floor(x + width / 2), y: Math.floor(y + height / 2) });
  }
  // Hide the glyphs, keeping all backgrounds, opacity, spacing and shadows.
  const frame = await page.screenshot({
    scale: 'css',
    animations: 'disabled',
    style:
      'body *, input::placeholder { -webkit-text-fill-color:transparent!important; text-shadow:none!important }',
  });
  const ratios = await page.evaluate(
    async ({ png, samples }) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + png;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      function luminance(x, y) {
        const [r, g, b] = Array.from(ctx.getImageData(x, y, 1, 1).data, (v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      return samples.map(({ x, y, color, alpha }) => {
        if (x < 0 || y < 0 || x >= image.width || y >= image.height) throw Error('Sample outside viewport');
        const bg = luminance(x, y);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
        const fg = luminance(x, y);
        return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
      });
    },
    { png: frame.toString('base64'), samples },
  );
  for (const [i, ratio] of ratios.entries())
    assert.ok(ratio >= 4.5, tone + ' ' + samples[i].selector + ' ' + ratio.toFixed(3));
  return Math.min(...ratios);
}

for (const tone of ['mist', 'night', 'deep', 'graphite', 'sakura', 'mint']) {
  await withAngel(
    async (page) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(async () => {
        const db = YWVecMemApp.db;
        for (let i = 0; i < 5; i++) {
          const id = 'role' + i,
            at = Date.now() - 60000 * (i + 1);
          angelAdd(id);
          db.run(
            "INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES(?,'direct','',?,'{}',?)",
            id,
            JSON.stringify([id]),
            at,
          );
          db.run(
            "INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
            'post' + i,
            id,
            id,
            '天空和月亮',
            at,
          );
        }
        await api('an/tick', { sync: true, syncOnly: true });
        db.run(
          "INSERT INTO an_posts(id,author,kind,text,gen,basis,vis,created_at) VALUES('p','role0','post','一起看星星','ai','{}','public',?)",
          sim.now,
        );
        WarmthOS.show('Main');
      });
      const chat = page.frameLocator('.wos-win.top.ready[data-page=Main] iframe');
      const inbox = chat.locator('[data-pane=wx-inbox].on');
      await inbox.locator('.cs-row').nth(4).waitFor();
      const field = await checkText(page, inbox, tone, ['#wx-q', '.cs-title small']);
      const row = await checkText(page, inbox.locator('.cs-row').nth(4), tone, ['.cs-time', '.cs-prev']);
      const list = Math.min(field, row);
      await inbox.locator('[data-chat-angel=Angel]').click();
      const feed = chat.frameLocator('.wos-nest.on.ready iframe[src*="Angel.html"]');
      await feed.locator('.an-timeline-post .an-gen').first().waitFor();
      const posts = await checkText(page, feed, tone, ['#anstat', '.an-timeline-post .an-gen', '.an-ai']);
      await page.setViewportSize({ width: 1280, height: 844 });
      const desktop = await checkText(page, feed, tone, ['.an-recent-copy small']);
      assert.equal(await page.evaluate(() => sim.calls), 0);
      console.log(
        'PASS',
        tone,
        'inbox',
        list.toFixed(2),
        'feed',
        posts.toFixed(2),
        'desktop',
        desktop.toFixed(2),
      );
    },
    { width: 390, height: 844 },
    (page) =>
      page.addInitScript((value) => {
        if (window === top) localStorage.setItem('warmth.ui.tone', value);
      }, tone),
    { mobileTouch: true },
  );
}
