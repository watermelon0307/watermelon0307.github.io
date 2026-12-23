// 設定裡要動手的地方：登入後的帳號與用量、時區與留給自己的時間、通知打開與試一則、排側欄、範例資料與匯出；刪除只刪自己帳號的。
// 帳號用假的登入資料與攔截的回應，不碰真的服務。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const session = JSON.stringify({ access_token: `${b64({ alg: 'none' })}.${b64({ sub: ID, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`, refresh_token: 'r', user: { id: ID, email: 'someone@example.test', user_metadata: { name: '小起司' } } });
// 無頭瀏覽器不會真的跳通知：換成會記下來的假通知，權限由 window.allow 決定
const fake = () => { window.got = []; window.Notification = Object.assign(function (t, o) { window.got.push([t, o?.body]); this.close = () => {}; }, { requestPermission: async () => 'granted' }); Object.defineProperty(window.Notification, 'permission', { get: () => window.allow || 'denied' }); };
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today', init: fake }), state = { down: false }; await page.waitForSelector('.cz-page', { timeout: 30000 });
  await page.route('**/functions/v1/**', async (r) => { const at = new URL(r.request().url()).pathname; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); if (state.down) return r.fulfill({ status: 503, headers: cors, json: { error: { message: '忙' } } }); if (/quota$/.test(at)) return r.fulfill({ headers: cors, json: { tier: 'plus', name: '微光', limits: { chat: 250, adv: 5 }, used: { chat: 12, adv: 1 } } }); if (/wallet$/.test(at)) return r.fulfill({ headers: cors, json: { coins: 1942, bonus: 0, tx: [] } }); return r.fulfill({ headers: cors, json: {} }); });
  const go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => { m.go(x); }), h), get = (k) => page.evaluate((key) => import('/chizu/core/settings.mjs').then((m) => m.settings.peek(key)), k), sheet = () => page.locator('.cz-sheet').last(), text = (s, re) => page.waitForFunction(([q, r]) => new RegExp(r).test(document.querySelector(q)?.innerText || ''), [s, re.source]);

  await test('時區找得到、換得掉；留給自己的時間可以加、改、拿掉，日曆照著用', async () => {
    await go('#/settings/time'); await page.locator('[data-set=tz] button').click(); await sheet().locator('input').fill('東京'); await sheet().locator('.cz-row-main', { hasText: 'Asia/Tokyo' }).click(); await text('[data-set=tz]', /東京/); assert.equal(await get('cal.tz'), 'Asia/Tokyo');
    await page.locator('[data-set=tz] button').click(); await sheet().locator('.cz-row-main', { hasText: '跟著這台裝置' }).click(); await text('[data-set=tz]', /跟著這台裝置/); assert.equal(await get('cal.tz'), undefined);
    await page.locator('.st-grp button', { hasText: '加一段' }).click(); await sheet().locator('input').first().fill('跑步'); for (const d of ['六', '日']) await sheet().locator('.st-days button', { hasText: d }).click(); await sheet().locator('.is-primary').click(); await text('.st-body', /跑步\s*平日/);
    const agenda = () => page.evaluate(() => import('/chizu/core/agenda.mjs').then((m) => m.protects().map((p) => p.label))); assert.deepEqual((await agenda()).at(-1), '跑步'); await page.locator('.st-line', { hasText: '跑步' }).click(); await sheet().locator('button', { hasText: '不再保留' }).click(); await page.waitForFunction(() => !/跑步\s*平日/.test(document.querySelector('.st-body').innerText)); assert.equal((await agenda()).includes('跑步'), false);
  });

  await test('通知：被關掉時說怎麼打開，打開後回來自己會變；試一則真的會跳，關掉系統通知就只在畫面裡', async () => {
    await go('#/settings/remind'); await text('[data-set=allow]', /通知被瀏覽器關掉了[\s\S]*改成允許/); await page.evaluate(() => { window.allow = 'granted'; dispatchEvent(new Event('focus')); }); await text('[data-set=allow]', /通知開著/);
    await page.locator('[data-set=try] button').click(); await page.waitForFunction(() => window.got.length === 1); assert.match(JSON.stringify(await page.evaluate(() => window.got)), /試一則/); await page.waitForSelector('.sh-al'); await page.waitForSelector('.sh-al', { state: 'detached' }); await page.locator('[data-set=system] [role=switch]').click(); await page.locator('[data-set=try] button').click(); await page.waitForTimeout(400); assert.equal(await page.evaluate(() => window.got.length), 1); await page.waitForSelector('.sh-al', { state: 'detached' }); await page.locator('[data-set=system] [role=switch]').click();
    await page.locator('[data-set=quiet] [role=switch]').click(); assert.equal((await get('remind.quiet')).on, false); await page.locator('[data-set=push] [role=switch]').click(); await page.locator('.cz-toast', { hasText: '要先登入餘溫帳號' }).waitFor(); assert.equal(await page.locator('[data-set=push] [role=switch]').getAttribute('aria-checked'), 'false', '沒登入就不能假裝打開了');
  });

  await test('側欄：用鍵盤和滑鼠換順序；底部列點一下換成別的', async () => {
    await go('#/settings/nav'); await page.waitForSelector('.st-it'); const names = () => page.locator('.st-it b').allTextContents(), was = await names(); await page.locator('.st-grip').first().focus(); await page.keyboard.press('ArrowDown'); await page.waitForFunction((n) => document.querySelector('.st-it b').textContent === n, was[1]); assert.deepEqual((await names()).slice(0, 2), [was[1], was[0]]);
    const a = await page.locator('.st-grip').nth(0).boundingBox(), b = await page.locator('.st-grip').nth(3).boundingBox(); await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down(); await page.mouse.move(a.x + 20, a.y + 60, { steps: 5 }); await page.mouse.move(b.x + 20, b.y + 34, { steps: 8 }); await page.mouse.up(); await page.waitForFunction((n) => document.querySelector('.st-it b').textContent !== n, was[1]); assert.ok((await names()).indexOf(was[1]) >= 2);
    await page.waitForTimeout(250);   // 剛拖完的那一下不算點擊，人也沒有這麼快
    await page.locator('.st-bar [data-id]').first().click(); await sheet().locator('input').fill('專案'); await sheet().locator('.cz-row-main').first().click(); await page.waitForFunction(() => /專案/.test(document.querySelector('.st-bar').innerText)); await page.locator('.st-foot button', { hasText: '換回預設' }).click(); await page.waitForFunction((n) => document.querySelector('.st-it b').textContent === n, was[0]);
  });

  await test('範例資料放得進來、清得掉；全部匯出是打得開的壓縮檔，裡面有自己的東西', async () => {
    await go('#/settings/data'); const list = () => page.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.everything().map((o) => `${o.kind}：${o.title}`))), before = await list(); await page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => { store.create('note', { title: '我自己寫的', blocks: [{ id: 'b', type: 'paragraph', content: '只有我有' }] }); })); await page.locator('[data-set=samples] button').click(); await text('[data-set=samples]', /清掉/); assert.ok((await list()).length > 20); await page.locator('[data-set=samples] button').click(); await text('[data-set=samples]', /放進來/); assert.deepEqual((await list()).sort(), [...before, 'note：我自己寫的'].sort());
    await page.locator('[data-set=wipe]').click(); const [file] = await Promise.all([page.waitForEvent('download'), sheet().locator('button', { hasText: '先下載一份帶走' }).click()]); assert.match(file.suggestedFilename(), /芝芝全部資料 \d{4}-\d\d-\d\d\.zip/); const { readFileSync } = await import('node:fs'), { unzip } = await import('../../chizu/fmt/zip.mjs'), out = unzip(new Uint8Array(readFileSync(await file.path()))), all = out instanceof Map ? [...out] : Array.isArray(out) ? out.map((f) => [f.name || f.path, f.data || f.bytes]) : Object.entries(out); assert.ok(all.length > 1); assert.ok(all.some(([, d]) => new TextDecoder().decode(d?.data || d).includes('只有我有'))); await sheet().locator('button', { hasText: '先不要' }).click();
  });

  await test('登入後：看得到名字、虹幣和今天用了多少；服務在忙就照實說，可以再試一次', async () => {
    await page.evaluate((s) => localStorage.setItem('yowen_supabase_auth_v1', s), session); await page.reload(); await page.waitForSelector('.cz-page', { timeout: 30000 }); await sheet().locator('button', { hasText: '先不要' }).click();   // 問要不要把登入前寫的搬過來
    await go('#/settings/account'); await text('[data-set=coins]', /1,942/); await text('[data-set=usage]', /13\s*\/\s*250 次/); await text('[data-set=warmth]', /小起司[\s\S]*微光/);
    state.down = true; await go('#/settings/time'); await go('#/settings/account'); await text('.st-body', /現在讀不到餘溫的資料/); state.down = false; await page.locator('.st-line.is-bad button', { hasText: '再試一次' }).click(); await text('[data-set=coins]', /1,942/);
  });

  await test('刪除全部資料只刪這個帳號的，登出後原本的東西都還在', async () => {
    await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); store.create('note', { title: '會員的筆記' }); await store.flush?.(); localStorage.setItem('chizu-fill-mine', '草稿'); }); await go('#/settings/data'); await page.locator('[data-set=wipe]').click(); await sheet().locator('input').fill('全部刪除'); await Promise.all([page.waitForNavigation(), sheet().locator('button', { hasText: '刪除全部資料' }).click()]); await page.waitForSelector('.sh', { timeout: 30000 });
    assert.deepEqual(await page.evaluate(async () => ({ n: (await import('/chizu/core/store.mjs')).store.all('note').length, draft: localStorage.getItem('chizu-fill-mine') })), { n: 0, draft: null });
    await page.evaluate(() => localStorage.removeItem('yowen_supabase_auth_v1')); await page.reload(); await page.waitForSelector('.cz-page', { timeout: 30000 }); assert.deepEqual(await page.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.all('note').map((o) => o.title))), ['我自己寫的']);
  });
});
