// 芝芝放進《餘溫》桌面：真的開餘溫主畫面，點圖示、換頁、一路按返回，最後回到桌面。
// 截圖：SHOT_DIR=… node --test tools/chizu-test/warmth.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { withBrowser } from './browser.mjs';

const SHOTS = process.env.SHOT_DIR; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const quiet = () => {                                                                // 跳過開場、登入與新手提示：和餘溫自己的測試同一組設定
  if (window !== top) return; Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
  if (sessionStorage.getItem('__s')) return;
  Object.assign(localStorage, { 'warmth.intro.v3': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', yw_call_idle: 'off', 'warmth.dream.ui': 'off', 'warmth.ui.tone': 'mist', 'warmth.intro.settings': JSON.stringify({ v: 3, theme: 'gothic' }), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) });
  sessionStorage.setItem('__s', '1'); sessionStorage.setItem('warmth.intro.session', '1');
};
const boot = async (open, size = 'phone', dsf = 1) => { const page = await open({ size, dsf, path: '/index.html?from=intro', init: quiet }); await page.waitForFunction(() => window.WarmthOS?.homeReady && document.querySelector('.wos-win.ready'), null, { timeout: 60000 }); await page.waitForTimeout(700); return page; };
const settled = (page) => page.waitForFunction(() => !document.querySelector('.wos-moving'), null, { timeout: 15000 });
const inner = async (page, wrap, path) => { for (let i = 0; i < 100; i++) { const f = page.frames().find((x) => x.url().includes(path) && x.parentFrame()?.url().includes('/os/' + wrap)); if (f && await f.evaluate(() => 'ready' in document.documentElement.dataset).catch(() => false)) return f; await page.waitForTimeout(150); } throw new Error('芝芝沒有開起來'); };
const hash = (f) => f.evaluate(() => location.hash);
const at = async (f, want) => { for (let i = 0; i < 40; i++) { if (await hash(f) === want) return; await new Promise((r) => setTimeout(r, 75)); } assert.equal(await hash(f), want); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };

test('從餘溫的桌面打開芝芝', { timeout: 170000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await boot(open);
    await t.test('桌面上有芝芝，日曆和健康要在應用市場取得才出現', async () => {
      const home = page.frames().find((f) => f.url().includes('/os/Home.dc.html')), L = await home.evaluate(() => { const { L } = WOS.instance().state; return L.pages.flat().concat(L.dock); });
      assert.equal(L.filter((x) => x === 'chizu').length, 1); assert.ok(!L.includes('chizucal') && !L.includes('chizuhealth'));
      const kept = await home.evaluate(() => { const o = {}; for (const id of ['chizu', 'chizucal', 'chizuhealth']) { const a = WOS.instance().A[id]; o[id] = [a.n, a.href, !!a.img, !!WarmthIcons.APPS[id]?.d]; } return o; });
      assert.deepEqual(kept, { chizu: ['芝芝', 'Chizu.html', true, true], chizucal: ['起司日曆', 'ChizuCalendar.html', true, true], chizuhealth: ['起司健康', 'ChizuHealth.html', true, true] });
    });
    const depth = () => page.evaluate(() => WarmthOS.depth), len = () => page.evaluate(() => history.length);
    let f;
    await t.test('打開後是今日頁，左上角有「回餘溫」，外殼不另外補返回鍵', async () => {
      await page.evaluate(() => WarmthOS.nav('Chizu.html', {})); f = await inner(page, 'Chizu.html', '/chizu/'); await settled(page); await page.waitForTimeout(1200);
      await at(f, '#/today'); assert.equal(await f.getByRole('button', { name: '回餘溫' }).count(), 1);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.wos-win.top .wos-crumb')].filter((x) => !x.hidden).length), 0); assert.equal(await depth(), 1); await shot(page, 'wos-today');
    });
    await t.test('在裡面換頁不會增加外殼的瀏覽紀錄；返回一步一步退', async () => {
      const n = await len();
      await f.evaluate(() => { document.querySelector('a[href="#/apps"]').click(); }); await at(f, '#/apps');
      await f.evaluate(() => { const a = document.createElement('a'); a.href = '#/inbox'; document.body.append(a); a.click(); a.remove(); }); await at(f, '#/inbox');
      await f.evaluate(() => { location.hash = '#/themes'; }); await at(f, '#/themes');               // 有人直接改網址也要記得
      await shot(page, 'wos-themes');
      assert.equal(await page.evaluate(() => WarmthOS.depth), 1);
      await page.evaluate(() => WarmthOS.back()); await at(f, '#/inbox'); await page.evaluate(() => WarmthOS.back()); await at(f, '#/apps');
      assert.ok(await len() - n <= 1, `瀏覽紀錄多了 ${await len() - n} 步`);
    });
    await t.test('開著的小視窗先關掉，再退頁', async () => {
      await f.evaluate(() => import('/chizu/shell/capture.mjs').then((m) => m.openCapture())); await f.locator('.cz-sheet').waitFor(); await page.evaluate(() => WarmthOS.back());
      await f.locator('.cz-sheet').waitFor({ state: 'detached' }); await at(f, '#/apps');
    });
    await t.test('手機的實體返回（瀏覽器上一頁）也一樣', async () => { await page.goBack().catch(() => {}); await at(f, '#/today'); await settled(page); assert.equal(await depth(), 1); });
    await t.test('退到底才回桌面；「回餘溫」不管在哪一頁都直接回桌面', async () => {
      await page.evaluate(() => WarmthOS.back()); await page.waitForFunction(() => !WarmthOS.depth); await settled(page);
      await page.evaluate(() => WarmthOS.nav('Chizu.html', {})); f = await inner(page, 'Chizu.html', '/chizu/'); await settled(page); await page.waitForTimeout(500);
      await f.evaluate(() => { document.querySelector('a[href="#/apps"]').click(); }); await at(f, '#/apps'); await f.evaluate(() => { document.querySelector('a[href="#/today"]').click(); }); await at(f, '#/today');
      await f.getByRole('button', { name: '回餘溫' }).click(); await page.waitForFunction(() => !WarmthOS.depth); await settled(page);
    });
    await t.test('外殼可以指定打開哪一頁；已經開著就只換頁', async () => {
      await page.evaluate(() => WarmthOS.nav('Chizu.html#/inbox', {})); f = await inner(page, 'Chizu.html', '/chizu/'); await at(f, '#/inbox'); await settled(page);
      await page.evaluate(() => WarmthOS.nav('Chizu.html#/themes', {})); await at(f, '#/themes'); await page.evaluate(() => WarmthOS.back()); await at(f, '#/inbox');
      await page.evaluate(() => WarmthOS.home()); await page.waitForFunction(() => !WarmthOS.depth); await settled(page);
    });
    await t.test('起司日曆、起司健康各自是一個視窗，只留自己的畫面', async () => {
      for (const [wrap, path, id, name] of [['ChizuCalendar.html', '/chizu/app/calendar.html', '#/calendar', '起司日曆'], ['ChizuHealth.html', '/chizu/app/health.html', '#/health', '起司健康']]) {
        await page.evaluate((w) => WarmthOS.nav(w, {}), wrap); const g = await inner(page, wrap, path); await settled(page); await page.waitForTimeout(500); await at(g, id);
        assert.equal(await g.evaluate(() => document.querySelector('.sh').classList.contains('is-solo')), true, name); assert.equal(await g.locator('.sh-bar, .sh-nav').count(), 0, name);
        assert.ok((await g.evaluate(() => document.title)).includes(name), name); await shot(page, 'wos-' + id.slice(2)); await page.evaluate(() => WarmthOS.home()); await page.waitForFunction(() => !WarmthOS.depth); await settled(page);
      }
    });
    assert.deepEqual(page.errors.filter((e) => /chizu/i.test(e)), []);
  });
});
