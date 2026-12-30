// The inbox can fill a phone or leave side margins when a window is widened.
// Observe the real computed-color read on a local copy of the bridge.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withAngel } from './angel-fixture.mjs';

const needle = 'bg = getComputedStyle(root).backgroundColor';
const source = readFileSync(new URL('../../os/bridge.js', import.meta.url), 'utf8');
assert.equal(source.split(needle).length, 2);
const inspected = source.replace(
  needle,
  'bg = (++window.__sideReads, getComputedStyle(root).backgroundColor)',
);
const phone = { width: 390, height: 844 };
// Pin the policy so GPU detection cannot choose which branch gets exercised.
for (const preload of [true, false]) await withAngel(
  async (page) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const db = YWVecMemApp.db;
      angelAdd('wind');
      db.run(
        "INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES('row','direct','',?,'{}',?)",
        JSON.stringify(['wind']),
        Date.now(),
      );
      WarmthOS.show('Main');
    });
    const chat = await (
      await page.waitForSelector('.wos-win.top.ready[data-page="Main"] iframe')
    ).contentFrame();
    const search = chat.locator('#wx-q');
    await search.waitFor();
    await search.fill('wind');
    // Enhancements can be discovered early, without competing at the same
    // priority as the renderer. Each hint is created only once.
    const hints = await chat.evaluate(() =>
      Array.from(document.querySelectorAll('link[rel="preload"]'))
        .filter((link) => /^(?:wx[.-]|link-api\.js$|friends\.js$)/.test(link.getAttribute('href')))
        .map((link) => ({ path: link.getAttribute('href'), priority: link.fetchPriority })),
    );
    if (!preload) {
      assert.deepEqual(hints, [], 'Disabling preloading must also silence the late adapter');
      assert.equal(await search.inputValue(), 'wind');
      assert.equal(await page.evaluate(() => sim.calls), 0);
      console.log('PASS inbox usable without speculative hints');
      return;
    }
    assert.equal(hints.length, 8);
    assert.ok(hints.some((link) => link.path === 'wx.js'));
    assert.equal(new Set(hints.map((link) => link.path)).size, hints.length);
    for (const hint of hints) assert.equal(hint.priority, 'low', hint.path);
    const inspect = async (viewport, wide) => {
      await page.setViewportSize(viewport);
      await chat.waitForFunction(
        (size) => innerWidth === size.width && innerHeight === size.height,
        viewport,
      );
      // Run the normal appearance update once the new media queries have taken effect.
      const state = await chat.evaluate(async () => {
        const el = document.documentElement,
          root = document.querySelector('[data-wos-root="Main"].wos-fit');
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const reads = window.__sideReads;
        document.dispatchEvent(new CustomEvent('wos:night'));
        const b = root.getBoundingClientRect();
        return {
          reads,
          afterTone: window.__sideReads,
          left: b.left,
          right: innerWidth - b.right,
          bottom: innerHeight - b.bottom,
          side: el.style.getPropertyValue('--wos-bg'),
          view: innerWidth + 'x' + innerHeight,
        };
      });
      assert.ok(Math.abs(state.left - state.right) < 1 && Math.abs(state.bottom) < 1, JSON.stringify(state));
      assert.equal(state.left > 1, wide, state.view);
      if (wide) {
        assert.notEqual(state.side, '', state.view);
        assert.ok(state.afterTone > state.reads, state.view);
      } else {
        assert.equal(state.afterTone, state.reads, state.view);
      }
      assert.equal(await search.inputValue(), 'wind');
      return state;
    };
    const initial = await inspect(phone, false);
    assert.equal(initial.reads, 0);
    const desktop = await inspect({ width: 1320, height: 844 }, true);
    assert.ok(desktop.reads > initial.afterTone);
    const split = await inspect({ width: 375, height: 760 }, false);
    const landscape = await inspect({ width: 1024, height: 740 }, true);
    assert.ok(landscape.reads > split.afterTone);
    await inspect(phone, false);
    // A theme may own the background. Opening up the margins must preserve it.
    await chat.evaluate(() => document.documentElement.style.setProperty('--wos-bg', 'rgb(30, 40, 90)'));
    const custom = await inspect({ width: 1320, height: 844 }, true);
    assert.equal(custom.side, 'rgb(30, 40, 90)');
    assert.equal(await page.evaluate(() => sim.calls), 0);
    console.log(
      'PASS',
      hints.length,
      'inbox hints, no side reads on full-width phones, colors and search retained through five resizes',
    );
  },
  phone,
  async (page) =>
    page.addInitScript((enabled) => {
      window.__sideReads = 0;
      if (window === top) {
        localStorage.setItem('warmth.ui.tone', 'mist');
        localStorage.setItem('warmth.fluid.v1', JSON.stringify({ mode: 'fast', preload: enabled }));
      }
    }, preload),
  {
    mobileTouch: true,
    async serve(req, res, file, type) {
      if (file !== 'os/bridge.js') return false;
      res.writeHead(200, { 'content-type': type }).end(inspected);
      return true;
    },
  },
);
