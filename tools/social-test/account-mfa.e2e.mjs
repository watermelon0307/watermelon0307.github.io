// 兩步驟驗證的登入：開了的帳號用密碼登入之後要輸入 6 位數才進得去；沒有開的帳號完全沒有差別。
//   登入頁（intro）→ 6 位數 → 外殼；打錯；還沒輸入就關掉再開；換一個帳號；那台被別台登出；另一個驗證器也能用；伺服器不收只輸入密碼的登入
import assert from 'node:assert/strict';
import { launch, done, sleep, WEB, API, SHOTS } from './kit.mjs';
import { person, login, link, enrol, totp, wrong } from './signin.mjs';

/** 一台全新的裝置，停在開場的登入頁。calls＝它對登入服務說過的話 */
async function device() {
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'zh-TW', reducedMotion: 'reduce' }), errors = [], calls = [];
  await ctx.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith(API + '/auth/v1/')) calls.push(route.request().method() + ' ' + u.slice(API.length + 9).replace(/factors\/[0-9a-f-]+/, 'factors/…')); return u.startsWith(WEB + '/') || u.startsWith(API + '/') || /^(blob|data):/.test(u) ? route.continue() : route.abort(); });
  await ctx.addInitScript((api) => {
    if (!location.origin.startsWith('http://127.0.0.1:')) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { configurable: true, get() { return { provider: 'supabase', supabaseUrl: api, supabasePublishableKey: 'local-public', friendIceServers: [] }; }, set() {} });
    if (window === window.top && !localStorage.getItem('dev.seeded')) for (const [k, v] of Object.entries({ 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'dev.seeded': '1' })) localStorage.setItem(k, v);
  }, API);
  const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message.slice(0, 200)); });
  await p.goto(WEB + '/intro/index.html?next=/index.html');
  return { p, ctx, errors, calls, stored: () => p.evaluate(() => JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null')) };
}
async function password(d, a) {
  await d.p.waitForFunction(() => document.getElementById('app')?.dataset.state === 'auth', null, { timeout: 25000 });
  await d.p.evaluate(() => document.querySelector('#authMethod [data-am="pass"]').click()); await sleep(500);
  await d.p.fill('#pwEmail', a.cred.email); await d.p.fill('#pwInput', a.cred.password); await d.p.evaluate(() => { document.getElementById('agree').checked = true; });
  await d.p.click('#pwGo');
}
const code = (d) => d.p.locator('[data-yowen-mfa] input');
const inside = (d) => d.p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id, null, { timeout: 60000 });

// 沒有開的帳號：登入只說一句話，畫面上沒有多任何東西
const b = await person('藍瀨'), plain = await device();
await password(plain, b); await inside(plain); await sleep(600);
assert.deepEqual(plain.calls.filter((x) => !/^OPTIONS|^GET user$/.test(x)), ['POST token?grant_type=password'], '沒有開兩步驟驗證的帳號，登入時不該多問登入服務任何事');   // GET user 是外殼本來就會讀的帳號資料
assert.equal(await plain.p.locator('[data-yowen-mfa]').count(), 0); assert.equal((await plain.stored()).user.factors, undefined); assert.deepEqual(plain.errors, []);
await plain.ctx.close(); console.log('✓ 沒有開兩步驟驗證的帳號，登入流程沒有任何差別');

// 開了的帳號：密碼對了也只算一半
const a = await person('林夏'), first = await enrol(a.session.access_token, 'iPhone 密碼');
const half = await login(a);
assert.match((await link(half.access_token, 'hello')).body.message, /^LINK_MFA/); assert.equal((await link(first.session.access_token, 'hello')).status, 200);
const d = await device(); await password(d, a); await code(d).waitFor({ state: 'attached' }); await sleep(400);
await d.p.screenshot({ path: SHOTS + '/signin-code.png' });
assert.equal(await d.p.evaluate(() => document.querySelector('[data-yowen-mfa]').shadowRoot.activeElement?.tagName), 'INPUT', '一開就能直接打');
assert.match((await link((await d.stored()).access_token, 'contacts')).body.message, /^LINK_MFA/);
await d.p.keyboard.type('12a3', { delay: 20 }); assert.equal(await d.p.evaluate(() => [...document.querySelector('[data-yowen-mfa]').shadowRoot.querySelectorAll('.cells i')].map((x) => x.textContent).join('')), '123');
await code(d).fill(''); await code(d).fill(wrong(first.secret));
await d.p.waitForFunction(() => /不對/.test(document.querySelector('[data-yowen-mfa]').shadowRoot.querySelector('.say').textContent)); assert.equal(await code(d).inputValue(), '', '打錯了就清掉，直接再打');
await d.p.screenshot({ path: SHOTS + '/signin-wrong.png' });
await code(d).fill(totp(first.secret)); await inside(d); assert.equal(await d.p.locator('[data-yowen-mfa]').count(), 0);
const claims = async (x) => JSON.parse(Buffer.from((await x.stored()).access_token.split('.')[1], 'base64url')); assert.equal((await claims(d)).aal, 'aal2');
assert.equal((await link((await d.stored()).access_token, 'contacts')).status, 200); assert.deepEqual(d.errors, []);
await d.p.reload(); await inside(d); await sleep(500); assert.equal(await d.p.locator('[data-yowen-mfa]').count(), 0, '輸入過了就不再問');
console.log('✓ 密碼登入後要輸入 6 位數；打錯可以重來；進去之後不再問');

// 還沒輸入就把 App 關掉再開：外殼先問 6 位數，不會直接進去
const e = await device(); await password(e, a); await code(e).waitFor({ state: 'attached' });
await e.p.goto(WEB + '/index.html?from=intro'); await code(e).waitFor({ state: 'attached' }); assert.equal(await e.p.evaluate(() => window.YowenID?.session()?.id || ''), '');
await sleep(1200); await e.p.screenshot({ path: SHOTS + '/signin-shell.png' });
await e.p.keyboard.press('Escape'); assert.equal(await e.p.locator('[data-yowen-mfa]').count(), 1, 'Esc 不能跳過');
await code(e).fill(totp(first.secret)); await inside(e); assert.equal(await e.p.locator('[data-yowen-mfa]').count(), 0); assert.deepEqual(e.errors, []);
console.log('✓ 還沒輸入就關掉，下次打開先問');

// 換一個帳號：這台不留一半的登入，回到登入頁
const f = await device(); await password(f, a); await code(f).waitFor({ state: 'attached' });
await f.p.locator('[data-yowen-mfa] .help').click(); await sleep(200); await f.p.screenshot({ path: SHOTS + '/signin-lost.png' });
await f.p.locator('[data-yowen-mfa] .out').click(); await f.p.waitForFunction(() => !document.querySelector('[data-yowen-mfa]') && !localStorage.getItem('yowen_supabase_auth_v1'));
await f.p.waitForFunction(() => /6 位數/.test(document.getElementById('pwError').textContent));
// 手機不見了：在還登入著的那台加一個新的，新的這台重新登入就能用。舊的這一頁會說登入過期
await password(f, a); await code(f).waitFor({ state: 'attached' });
const second = await enrol((await d.stored()).access_token, 'iPad');
await code(f).fill(totp(second.secret)); await f.p.waitForFunction(() => /過期/.test(document.getElementById('pwError').textContent) && !document.querySelector('[data-yowen-mfa]'));
await password(f, a); await code(f).waitFor({ state: 'attached' }); await code(f).fill(totp(second.secret)); await inside(f); assert.equal((await claims(f)).aal, 'aal2'); assert.deepEqual(f.errors, []);
console.log('✓ 換帳號、手機不見了用新的驗證器');

await done(); console.log('兩步驟驗證的登入測試完成');
