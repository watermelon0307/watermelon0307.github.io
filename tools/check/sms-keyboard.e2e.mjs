// 短信與朋友圈的內建鍵盤：沒有沈硯這位角色，短信也打得開；注音鍵盤打開時，輸入列在鍵盤上面、按得到「傳送」；最後一個字還沒選就按傳送、按發布，也不會少字。
import assert from 'node:assert/strict';
import { localBrowser } from './browser-fixture.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), { browser, page, base, srv } = await localBrowser(), errors = [];
try {
  page.setDefaultTimeout(+process.env.WAIT || 15000); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && /TypeError|renderVals/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { if (window !== top) return; Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} }); sessionStorage.setItem('warmth.intro.session', '1'); for (const [k, v] of Object.entries({ 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.lang': 'zh-Hant', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) })) localStorage.setItem(k, v); });
  await page.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, { timeout: 90000 });
  assert.equal(await page.evaluate(async () => (await fetch('/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: '林夏', data: { age: 26, occupation: '花店店長', relation: '朋友' } }) })).status), 200);
  let at = 'Messages.dc.html'; const f = () => page.frames().filter((x) => x.url().includes(at)).pop(), go = async (to) => { at = to; await page.evaluate((to) => WarmthOS.nav(to), to); for (let i = 0; i < 200 && !f(); i++) await wait(150); };
  await go(at);
  await f().getByRole('button', { name: /林夏/ }).first().click({ timeout: 60000 }); console.log('✓ 沒有沈硯這位角色，短信照樣打得開');
  const key = (t) => f().locator('#kbroot button.key.k-ch').filter({ has: f().locator('span.kch', { hasText: new RegExp('^' + t + '$') }) }).first(), type = async (s) => { for (const x of s) { await key(x).click(); await wait(40); } };
  // 打「我在」、選好；再打一個「家」，不選
  const half = async () => { await f().locator('#kbroot').waitFor(); await f().waitForFunction(() => WarmthIME._comp.__ime?.ready?.zhuyin, null, { timeout: 60000 }); await type('ㄨㄛˇㄗㄞˋ'); await f().locator('#kbroot button.k-space').first().click(); await wait(200); await type('ㄐㄧㄚ'); await wait(400); assert.equal(await f().evaluate(() => WarmthIME._comp.kbGet().t), '我在', '最後那個字還在鍵盤上'); };
  const whole = (t) => assert.ok(t.startsWith('我在') && [...t].length === 3, '少了最後一個字：' + t);
  await f().evaluate(() => WarmthIME._comp.focusComposer()); await half();
  await f().waitForFunction(() => { const b = document.querySelector('.comp'), k = document.querySelector('#kbroot'); return b && k && b.getBoundingClientRect().bottom <= k.getBoundingClientRect().top + 1; }); await f().locator('button[aria-label="傳送"]').first().click();
  await f().waitForFunction(() => { const c = WarmthIME._comp; return c.conv(c.state.cur).msgs.some((m) => m.from === 'me'); }); const [sent, left] = await f().evaluate(() => { const c = WarmthIME._comp; return [c.conv(c.state.cur).msgs.filter((m) => m.from === 'me').at(-1).text, c.kbGet().t]; });
  whole(sent); assert.equal(left, ''); console.log('✓ 注音鍵盤打開時按得到傳送，還沒選的字一起送出去：' + sent);
  await go('Moments.dc.html'); await f().waitForFunction(() => window.WarmthIME?._comp?.state?.data && window.WarmthIME._comp.state.kbc, null, { timeout: 60000 }); await wait(800); await f().evaluate(() => { const c = WarmthIME._comp; c.openComp({ t: 'text' }); c.kbFocus('comp'); }); await half(); await f().locator('.cph button.pri').click();
  const post = await f().waitForFunction(() => WarmthIME._comp.state.data.posts.find((p) => p.text?.startsWith('我在'))?.text, null).then((h) => h.jsonValue()); whole(post); console.log('✓ 朋友圈按發布，還沒選的字一起發出去：' + post); assert.deepEqual(errors, []);
} finally { await browser.close(); srv.close(); }
