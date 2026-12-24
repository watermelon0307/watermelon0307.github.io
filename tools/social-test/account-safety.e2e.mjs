// 帳號安全：看得到哪些裝置登入著、登出一台、登出其他；在畫面上加驗證器、打錯、加第二個、移除，每一步都問伺服器是不是真的變了。
import assert from 'node:assert/strict';
import { open, sleep, done } from './kit.mjs';
import { person, login, link, auth, totp, wrong, sql, until, tidy } from './signin.mjs';

const UA = { phone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36', pad: 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' };
const a = await person('林夏', UA.phone), other = await person('藍瀨', UA.mac), mac = await login(a, UA.mac), win = await login(a, UA.win), pad = await login(a, UA.pad);
await sql("update auth.sessions set created_at = now() - interval '40 days', updated_at = now() - interval '6 days', refreshed_at = (now() - interval '6 days') at time zone 'utc' where user_agent = $1", UA.win);
await open(a); await a.nav('Social.html#safety'); await until(() => a.frame('Social.html'), '好友頁'); const f = a.frame('Social.html'), devs = f.locator('.ac-dev'), sheet = (s, o) => f.locator('.so-sheet:last-of-type ' + s, o), six = (root) => root.locator('.ac-six input');
await until(async () => (await devs.count()) === 4, '四台裝置'); assert.match(await devs.first().textContent(), /iPhone[\s\S]*現在這台/, '這台排最前面'); assert.match(await f.locator('.ac-shelf').textContent(), /Mac[\s\S]*Windows 電腦Chrome\d+ 月 \d+ 日/); assert.ok(!/藍瀨/.test(await f.locator('.so-in').last().textContent())); await tidy(a, 'safety');
const ok = async (s) => (await link(s.access_token, 'hello')).status === 200, dead = async (s) => { const r = await link(s.access_token, 'hello'); return r.status !== 200 && /^LINK_AUTH/.test(r.body.message) && (await auth('token?grant_type=refresh_token', null, { refresh_token: s.refresh_token })).status >= 400; };
assert.ok(await ok(win)); assert.ok(await ok(mac));

// 登出一台：那台馬上不能用、也換不到新的憑證；其他照舊
await devs.filter({ hasText: 'Windows' }).click(); await sheet('.so-btn', { hasText: '登出這台' }).waitFor(); await sleep(350); assert.deepEqual(await a.audit('Social.html'), []); await sheet('.so-btn', { hasText: '登出這台' }).click(); await until(() => dead(win), 'Windows 那台登出了'); await until(async () => (await devs.count()) === 3, '畫面少一台'); assert.ok(await ok(mac)); assert.ok(await ok(pad)); await f.locator('.so-toast', { hasText: '登出了' }).waitFor();
// 登出其他：只剩這台；別人的登入不受影響
await f.locator('.ac-where .so-btn', { hasText: '登出其他 2 台' }).click(); await sheet('.so-btn.bad').click(); await until(async () => await dead(mac) && dead(pad), '其他都登出了'); await f.locator('.ac-where.one', { hasText: '只有這台登入著' }).waitFor(); assert.ok(await ok(a.session)); assert.ok(await ok(other.session)); await tidy(a, 'safety-one'); console.log('✓ 裝置：看得到、登出一台、登出其他，只動得到自己的');

// 開兩步驟驗證：打錯會說、對了就開著；之後只輸入密碼的登入進不了好友系統
await f.locator('.ac-2fa .so-btn', { hasText: '開啟' }).click(); await f.locator('.ac-key code').waitFor(); await tidy(a, 'safety-add'); const secret = (await f.locator('.ac-key code').textContent()).replace(/\s/g, ''), code = six(f.locator('.so-view').last());
await code.fill(wrong(secret)); await until(async () => /不對/.test(await f.locator('.ac-say6').last().textContent()), '打錯了會說'); assert.equal(await code.inputValue(), ''); await code.fill(totp(secret)); await until(async () => await f.locator('.ac-2fa > header > span').textContent() === '開著', '開好了'); await tidy(a, 'safety-on', [[390, 844]]);
const half = await login(a, UA.mac); assert.match((await link(half.access_token, 'contacts')).body.message, /^LINK_MFA/); assert.ok(await ok(other.session), '沒有開的帳號照舊');
const now = async () => JSON.parse(await a.p.evaluate(() => localStorage.getItem('yowen_supabase_auth_v1'))); assert.equal((await link((await now()).access_token, 'contacts')).status, 200, '這台自己不用重新登入');
// 加第二個，再用它把第一個移掉
await f.locator('.ac-2fa .so-btn', { hasText: '再加一個' }).click(); await f.locator('.ac-key code').waitFor(); await sleep(400); const spare = (await f.locator('.ac-key code').textContent()).replace(/\s/g, ''); assert.notEqual(spare, secret); await six(f.locator('.so-view').last()).fill(totp(spare)); await until(async () => (await f.locator('.ac-2fa .so-row').count()) === 2, '兩個驗證器');
await f.locator('.ac-2fa [aria-label^="移除"]').first().click(); await six(f.locator('.so-sheet')).fill(wrong(secret, spare)); await until(async () => /不對/.test(await sheet('.ac-say6').textContent()), '沒有數字移不掉'); await six(f.locator('.so-sheet')).fill(totp(spare)); await until(async () => (await f.locator('.ac-2fa .so-row').count()) === 1, '移掉一個'); assert.match((await link((await login(a, UA.mac)).access_token, 'contacts')).body.message, /^LINK_MFA/, '還有一個就還是要問');
await sleep(400); await f.locator('.ac-2fa [aria-label^="移除"]').first().click(); const last = await until(async () => { const left = await f.locator('.ac-2fa .so-row').count(); return left === 1 && (await f.locator('.so-sheet .ac-six').count()) === 1; }, '最後一個'); assert.ok(last);
await sheet('.so-lead', { hasText: '就關了' }).waitFor(); await six(f.locator('.so-sheet')).fill(totp(spare, 0)); await until(async () => (await f.locator('.ac-2fa .so-btn', { hasText: '開啟' }).count()) === 1, '關掉了', 40000); assert.equal((await link((await login(a, UA.mac)).access_token, 'contacts')).status, 200, '關掉之後，密碼就能進'); console.log('✓ 兩步驟驗證：開啟、打錯、第二個驗證器、移除，伺服器跟著擋或放行');

// 伺服器列不出裝置（登入表讀不到）：說不出有哪幾台，還是能把別台一次登出
const far = await login(a, UA.mac), top = f.locator('.so-view').last(); assert.ok(await ok(far)); await a.ctx.route('**/rpc/warmth_link_sessions', (r) => r.fulfill({ json: { ok: false, sessions: [] } })); await a.nav('Social.html#ai'); await sleep(500); await a.nav('Social.html#safety');
await top.locator('.so-row', { hasText: '登出其他裝置' }).click(); await sheet('.so-btn.bad').click(); await until(() => dead(far), '別台登出了'); assert.ok(await ok(await now())); assert.ok(await ok(other.session)); await a.ctx.unroute('**/rpc/warmth_link_sessions'); console.log('✓ 列不出裝置的時候，一樣登出得了別台');

// 更改密碼：帶到帳號頁的那一步
await top.locator('.so-row', { hasText: '更改密碼' }).click(); await until(() => a.p.frames().find((x) => /Account/.test(x.url())), '帳號頁'); const acc = a.p.frames().filter((x) => /Account/.test(x.url())).at(-1); await acc.waitForSelector('input[type=password]', { state: 'attached', timeout: 15000 });
assert.deepEqual(a.errors, []); await done(); console.log('✓ 更改密碼接到帳號頁');
