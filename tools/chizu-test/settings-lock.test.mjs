// 上鎖：內容看不到、鍵盤繞不過去、重新整理還是鎖著；錯太多次要等；救援碼；圖形；指紋；單獨安裝的小 App；上鎖時的通知。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const lock = (page, kind, code) => page.evaluate(async ([k, c]) => { const m = await import('/chizu/modules/settings/lock.mjs'), rescue = await m.setLock({ kind: k, code: c }); m.lockNow(true); return rescue; }, [kind, code]);
const isLocked = (page) => page.evaluate(() => 'locked' in document.documentElement.dataset), type = async (page, s) => { for (const c of s) await page.keyboard.press(c); };
const seen = (page) => page.evaluate(() => [...document.body.querySelectorAll('*')].filter((e) => !e.closest('.lk') && e.getClientRects().length && getComputedStyle(e).visibility === 'visible').map((e) => e.tagName + '.' + e.className).slice(0, 5));

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today', permissions: ['notifications'] }); await page.waitForSelector('.cz-page', { timeout: 30000 });

  await test('從設定頁設一組：先講清楚、給一次救援碼、存好了才能完成', async () => {
    await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/settings/privacy'))); await page.locator('[data-set=lock] [role=switch]').click(); const box = page.locator('.lk-set'); await box.waitFor(); assert.match(await box.innerText(), /沒有另外加密/);
    await box.locator('input').nth(0).fill('2580'); await box.locator('input').nth(1).fill('2581'); assert.equal(await box.locator('.is-primary').isDisabled(), true); await box.locator('input').nth(1).fill('2580'); await box.locator('.is-primary').click();
    await page.waitForSelector('[data-rescue]'); assert.match(await page.locator('[data-rescue]').textContent(), /^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/); assert.equal(await box.locator('.is-primary').isDisabled(), true); await box.locator('.cz-line').click(); await box.locator('.is-primary').click(); await page.waitForSelector('.lk-set', { state: 'detached' });
    const kept = await page.evaluate(async () => { const { db } = await import('/chizu/core/db.mjs'), k = await db.kvGet('lock'); return JSON.stringify([localStorage.getItem('chizu.lock'), localStorage.getItem('chizu.settings'), Object.keys(k), [...k.pass.hash]]); }); assert.equal(kept.includes('2580'), false);
  });

  await test('鎖著：什麼都看不到，快捷鍵、Tab、貼上都到不了底下；重新整理還是鎖著', async () => {
    assert.ok((await seen(page)).length > 0, '沒鎖的時候本來看得到'); await lock(page, 'pin', '2580'); await page.waitForSelector('.lk-pad'); assert.deepEqual(await seen(page), []);
    for (const k of ['Control+k', 'Control+j', 'Alt+n', 'Alt+u', 'Escape', 'Control+Comma']) await page.keyboard.press(k); await page.waitForTimeout(250); assert.deepEqual(await seen(page), []); assert.equal(await page.evaluate(() => document.querySelectorAll('[role=dialog]:not(.lk)').length), 0);
    for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => !document.activeElement || document.activeElement === document.body || !!document.activeElement.closest('.lk')), true); }
    assert.equal(await page.evaluate(() => { const s = getSelection(); s.selectAllChildren(document.body); return s.toString().includes('今日'); }), false);
    await page.reload(); assert.equal(await isLocked(page), true); await page.waitForSelector('.lk-pad', { timeout: 30000 }); assert.deepEqual(await seen(page), []);
    await type(page, '1111'); await page.waitForSelector('.lk-in p.is-bad'); await page.waitForTimeout(500); await type(page, '2580'); await page.waitForSelector('.lk', { state: 'detached' }); assert.equal(await isLocked(page), false);
    await page.reload(); await page.waitForSelector('.cz-page'); assert.equal(await isLocked(page), false, '五分鐘內重新整理不用再輸入一次');
  });

  await test('錯五次要等，重新整理也不會重算；救援碼打得開，順便把鎖關掉', async () => {
    const rescue = await lock(page, 'pin', '2580'); await page.waitForSelector('.lk-pad'); for (let i = 0; i < 5; i++) { await type(page, '0000'); await page.waitForFunction(() => !document.querySelector('.lk-way.is-shake') && document.querySelectorAll('.lk-marks .is-on').length === 0, null, { timeout: 8000 }); await page.waitForTimeout(80); }
    await page.waitForFunction(() => /錯太多次了/.test(document.querySelector('.lk-in p')?.textContent)); await page.reload(); await page.waitForSelector('.lk-in', { timeout: 200000 }); assert.match(await page.locator('.lk-in p').textContent(), /錯太多次了/); await type(page, '2580'); await page.waitForTimeout(300); assert.equal(await isLocked(page), true);
    await page.evaluate(() => import('/chizu/modules/settings/lock.mjs').then((m) => m.setCfg({ until: 0, fails: 0 }))); await page.locator('.lk-lost').click(); await page.locator('.lk-form input').fill('AAAA-BBBB-CCCC'); await page.locator('.lk-form .is-primary').click(); await page.waitForFunction(() => /不對/.test(document.querySelector('.lk-form')?.innerText));
    await page.locator('.lk-form input').fill(rescue.toLowerCase().replace(/-/g, ' ')); await page.locator('.lk-form .is-primary').click(); await page.waitForSelector('.lk', { state: 'detached' }); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('chizu.lock')).on), false);
  });

  await test('圖形密碼：用手畫、用鍵盤都可以，直直滑過的點也算', async () => {
    const add = await page.evaluate(() => import('/chizu/modules/settings/lock-view.mjs').then((m) => [m.addDot('1', 3), m.addDot('12', 3), m.addDot('1', 9), m.addDot('5', 5), m.addDot('1', 6)])); assert.deepEqual(add, ['123', '123', '159', '5', '16']);
    await lock(page, 'draw', '12369'); await page.waitForSelector('.lk-dots'); const b = await page.locator('.lk-dots').boundingBox(), at = (n) => [b.x + (b.width / 6) * (((n - 1) % 3) * 2 + 1), b.y + (b.height / 6) * (Math.floor((n - 1) / 3) * 2 + 1)];
    const draw = async (list) => { await page.mouse.move(...at(list[0])); await page.mouse.down(); for (const n of list.slice(1)) await page.mouse.move(...at(n), { steps: 6 }); await page.mouse.up(); }; await draw([1, 4, 7, 8]); await page.waitForSelector('.lk-in p.is-bad'); await page.waitForTimeout(600); assert.equal(await isLocked(page), true); await draw([1, 3, 9]); await page.waitForSelector('.lk', { state: 'detached' });
    await lock(page, 'draw', '1478'); await page.waitForSelector('.lk-dots'); await type(page, '1478'); await page.keyboard.press('Enter'); await page.waitForSelector('.lk', { state: 'detached' });
  });

  // 忙的時候這兩件會讓圖形鎖偶爾解不開：鎖的畫面剛出現、按鍵還沒接上就按；畫錯放開後半秒內再畫，新的那一筆被上一筆的「清掉」蓋掉
  await test('圖形密碼：畫面一出現就按也算數；畫錯剛放開就重畫，新的那一筆不會被清掉', async () => {
    const early = await page.evaluate(async () => {
      const m = await import('/chizu/modules/settings/lock.mjs'); await m.setLock({ kind: 'draw', code: '1478' }); const key = (k) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      const first = new Promise((ok) => { const mo = new MutationObserver(() => { if (document.querySelector('.lk-dots')) { mo.disconnect(); key('1'); ok(); } }); mo.observe(document.body, { childList: true, subtree: true }); });   // 九個點一放上畫面的那一刻就按第一下
      m.lockNow(true); await first; await new Promise((ok) => setTimeout(ok, 200)); for (const k of ['4', '7', '8', 'Enter']) key(k); for (let i = 0; i < 150 && m.locked.peek(); i++) await new Promise((ok) => setTimeout(ok, 40)); return m.locked.peek();
    }); assert.equal(early, false, '第一下沒有掉，1478 解得開'); await page.waitForSelector('.lk', { state: 'detached' });
    const again = await page.evaluate(async () => {
      const m = await import('/chizu/modules/settings/lock.mjs'); await m.setLock({ kind: 'draw', code: '12369' }); m.lockNow(true); const rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), until = async (f) => { for (let i = 0; i < 250 && !f(); i++) await rest(20); };
      await until(() => document.querySelector('.lk-dots')); await rest(200); const el = () => document.querySelector('.lk-dots'), at = (n) => { const b = el().getBoundingClientRect(); return { clientX: b.x + (b.width / 6) * (((n - 1) % 3) * 2 + 1), clientY: b.y + (b.height / 6) * (Math.floor((n - 1) / 3) * 2 + 1) }; };
      const ev = (t, n) => el().dispatchEvent(new PointerEvent(t, { ...at(n), pointerId: 1, bubbles: true, cancelable: true })), draw = async (list, gap) => { ev('pointerdown', list[0]); await rest(30); for (const n of list.slice(1)) { ev('pointermove', n); await rest(gap); } ev('pointerup', list.at(-1)); };
      await draw([1, 4], 30); await until(() => document.querySelector('.lk-in p.is-bad')); await draw([1, 3, 9], 320);                // 第二筆畫了六百多毫秒，上一筆放開後半秒的那次清除剛好落在中間
      for (let i = 0; i < 150 && m.locked.peek(); i++) await rest(40); return m.locked.peek();
    }); assert.equal(again, false, '第二筆完整算進去，12369 解得開'); await page.waitForSelector('.lk', { state: 'detached' });
  });

  // 鍵盤打錯按 Enter 後，畫面上那一筆還會留半秒給人看。這半秒裡接著打的是新的一筆：不能接在舊的後面，也不能因為多按一下 Enter 就把同一筆再送一次
  await test('圖形密碼用鍵盤：連按兩下 Enter 只算錯一次；打錯後半秒內重打，算新的一筆', async () => {
    const out = await page.evaluate(async () => {
      const m = await import('/chizu/modules/settings/lock.mjs'); await m.setLock({ kind: 'draw', code: '1478' }); m.lockNow(true); const rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), until = async (f) => { for (let i = 0; i < 250 && !f(); i++) await rest(20); };
      await until(() => document.querySelector('.lk-dots')); await rest(200); const key = (k) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      for (const k of ['1', '2', '5', 'Enter', 'Enter']) key(k); await until(() => document.querySelector('.lk-in p.is-bad')); await rest(900); const fails = m.lockCfg.peek().fails, cleared = document.querySelectorAll('.lk-dots .is-on').length;
      for (const k of ['3', '6', '9', 'Enter']) key(k); await rest(200); const kept = document.querySelectorAll('.lk-dots .is-on').length; for (const k of ['1', '4', '7', '8', 'Enter']) key(k);
      for (let i = 0; i < 150 && m.locked.peek(); i++) await rest(40); return { fails, cleared, kept, locked: m.locked.peek() };
    }); assert.equal(out.fails, 1, '同一筆只送一次'); assert.equal(out.cleared, 0, '半秒後畫面上的點清掉了'); assert.equal(out.kept, 3, '剛送出的那一筆還看得到'); assert.equal(out.locked, false, '接著打的 1478 是新的一筆，解得開'); await page.waitForSelector('.lk', { state: 'detached' });
  });

  await test('雜湊不見了就自己解開，不會把人關在外面；離開太久會自動鎖', async () => {
    await lock(page, 'pin', '2580'); await page.evaluate(() => import('/chizu/core/db.mjs').then((m) => m.db.kvDel('lock'))); await page.reload(); await page.waitForFunction(() => !('locked' in document.documentElement.dataset), null, { timeout: 30000 });
    await page.evaluate(async () => { const m = await import('/chizu/modules/settings/lock.mjs'); await m.setLock({ kind: 'pin', code: '2580' }); m.setCfg({ after: 1 }); }); const app = page.url(), away = async (sec) => { await page.goto(new URL('/chizu/DEV.md', app).href); await page.evaluate((n) => localStorage.setItem('chizu.seen', String(Date.now() - n * 1000)), sec); await page.goto(app); await page.waitForSelector('.sh', { timeout: 30000, state: 'attached' }); };
    await away(40); assert.equal(await isLocked(page), false); await away(61); assert.equal(await isLocked(page), true); await page.waitForSelector('.lk-pad', { timeout: 30000 });
  });

  await test('上鎖時的系統通知不寫出內容；單獨安裝的小 App 一樣鎖、一樣打得開', async () => {
    const shown = await page.evaluate(async () => { const got = []; Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: undefined }); window.Notification = Object.assign(function (t, o) { got.push([t, o?.body || '']); this.close = () => {}; }, { permission: 'granted' }); const m = await import('/chizu/core/notify.mjs'); m.permission.value = 'granted'; await m.show('和醫生約下午三點', { body: '帶健保卡' }).catch(() => {}); return got; });
    assert.equal(JSON.stringify(shown).includes('醫生') || JSON.stringify(shown).includes('健保卡'), false); if (shown.length) assert.equal(shown[0][0], '芝芝提醒你');
    const app = await page.context().newPage(); await app.goto(new URL('/chizu/app/calendar.html', page.url()).href); assert.equal(await isLocked(app), true); await app.waitForSelector('.lk-pad', { timeout: 30000 }); await app.bringToFront(); await type(app, '2580'); await app.waitForSelector('.lk', { state: 'detached' }); await page.waitForFunction(() => !('locked' in document.documentElement.dataset)); await app.close();
  });

  await test('用裝置的指紋臉部打開（虛擬驗證器）', async () => {
    const cdp = await page.context().newCDPSession(page); await cdp.send('WebAuthn.enable'); const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    const local = page.url().replace('127.0.0.1', 'localhost'); await page.goto(local); await page.waitForSelector('.cz-page', { timeout: 30000 });       // 規定要有網域名稱，不能是 IP
    const out = await page.evaluate(async () => { const m = await import('/chizu/modules/settings/lock.mjs'); await m.setLock({ kind: 'pin', code: '2580' }); const can = await m.canBio(); await m.addBio(); m.lockNow(); return { can, has: !!m.lockCfg.peek().bio }; }); assert.deepEqual(out, { can: true, has: true });
    await page.waitForFunction(() => !document.querySelector('.lk') || document.querySelector('.lk [aria-label="用指紋或臉部"]')); if (await page.locator('.lk').count()) await page.locator('.lk [aria-label="用指紋或臉部"]').click().catch(() => {}); await page.waitForSelector('.lk', { state: 'detached' });
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false }); await page.evaluate(() => import('/chizu/modules/settings/lock.mjs').then((m) => m.lockNow())); await page.waitForSelector('.lk-pad'); await page.waitForTimeout(500); assert.equal(await isLocked(page), true); await type(page, '2580'); await page.waitForSelector('.lk', { state: 'detached' });
  });
  assert.deepEqual(page.errors.filter((e) => !/modules\/(?!settings|trash|history)/.test(e) && !/404/.test(e)), []);
});
