// 餘溫帳號：登入後的名字、額度與虹幣；官方芝芝 AI 的回覆、扣虹幣、額度用完；登入前寫的東西搬過來。
// 用假的登入資料與攔截的回應，不碰真的服務。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const session = (name = '小起司') => JSON.stringify({ access_token: `${b64({ alg: 'none' })}.${b64({ sub: ID, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`, refresh_token: 'r', user: { id: ID, email: 'someone@example.test', user_metadata: { name } } });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };
const talk = (parts, rc = 30, left = 912) => parts.map((t) => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`).join('') + `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 120, completion_tokens: 40 } })}\n\n: warmth-rc ${rc} ${left}\n\ndata: [DONE]\n\n`;
async function service(page, state) {
  await page.route('**/functions/v1/llm/**', async (r) => {
    const q = r.request(), path = new URL(q.url()).pathname.replace(/^.*\/llm/, ''); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    state.calls.push({ path, auth: q.headers().authorization, body: q.postDataJSON?.() });
    if (path === '/quota') return r.fulfill({ headers: cors, json: { tier: 'plus', name: '微光', limits: { chat: 250, adv: 5 }, used: { chat: 12, adv: 0 } } });
    if (path === '/wallet') return r.fulfill({ headers: cors, json: { coins: state.coins, bonus: 0, tx: [] } });
    if (state.fail) return r.fulfill({ status: state.fail.status, headers: cors, json: { error: { message: state.fail.message, code: state.fail.code } } });
    return r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream', 'x-warmth-coins': String(state.coins), 'x-warmth-rc': '60' }, body: talk(['今天有兩個行程，', '下午四點複習日文。']) });
  });
}

test('餘溫帳號', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/today' }), state = { coins: 942, calls: [] }; await service(page, state); await page.waitForSelector('html[data-ready]');
    const run = (fn, a) => page.evaluate(fn, a), foot = () => page.locator('.sh-me').innerText();

    await t.test('沒登入：照實寫，內容存在這台裝置', async () => { assert.match(await foot(), /尚未登入/); assert.equal(state.calls.length, 0, '沒登入不該連出去'); });
    // 還沒登入時先寫一點東西，附一張圖、留一個版本
    await run(async () => {
      const { store, flush } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { snapshot } = await import('/chizu/core/versions.mjs'), { settings } = await import('/chizu/core/settings.mjs');
      const pic = await blobs.put(new Blob(['圖片內容'], { type: 'image/png' }), { name: '起司.png' }), n = store.create('note', { title: '登入前的筆記', blocks: [{ id: 'b_aaaaaaaa', type: 'image', content: '', indent: 0, blobId: pic }] });
      await snapshot(n.id, '第一版'); store.create('task', { title: '登入前的待辦' }); store.create('task', { title: '範例', sample: true }); settings.set('theme.id', 'matcha'); settings.set('ai.providers', [{ id: 'x', name: '我的金鑰' }]); await flush(); await new Promise((r) => setTimeout(r, 200));
    });
    await page.evaluate((s) => localStorage.setItem('yowen_supabase_auth_v1', s), session()); await page.reload(); await page.waitForSelector('html[data-ready]');

    await t.test('登入後問要不要把登入前寫的搬過來，說好才搬', async () => {
      const box = page.locator('.cz-ask'); await box.waitFor({ timeout: 8000 }); const text = await box.innerText(); assert.match(text, /筆記 1/); assert.match(text, /待辦 1/); assert.match(text, /小起司/);
      assert.equal(await run(() => import('/chizu/core/store.mjs').then((m) => m.store.count('note'))), 0, '還沒說好就不能搬');
      // 先說不要：東西還在，之後從設定裡搬得到；搬完那一行就不見
      await box.getByRole('button', { name: '先不要' }).click(); await box.waitFor({ state: 'detached' }); await run(() => import('/chizu/core/router.mjs').then((m) => m.go('#/settings/account')));
      const line = page.locator('[data-set="before"]'); await line.waitFor(); assert.match(await line.innerText(), /筆記 1.*還沒搬/s); await line.getByRole('button', { name: '搬過來' }).click(); await page.locator('.cz-ask').getByRole('button', { name: '搬過來' }).click(); await page.getByText('搬好了').waitFor(); await line.waitFor({ state: 'detached' });
      const got = await run(async () => { const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { versionsOf } = await import('/chizu/core/versions.mjs'), { settings } = await import('/chizu/core/settings.mjs'), n = store.all('note')[0], b = await blobs.get(n.blocks[0].blobId); return { note: n.title, tasks: store.all('task').map((x) => x.title), pic: b ? await (b.blob || b).text() : null, versions: (await versionsOf(n.id)).length, look: settings.peek('theme.id'), keys: settings.peek('ai.providers') }; });
      assert.deepEqual(got, { note: '登入前的筆記', tasks: ['登入前的待辦'], pic: '圖片內容', versions: 1, look: 'matcha', keys: undefined });
    });
    await t.test('搬過一次就不再問；原來那一份還在', async () => {
      await page.reload(); await page.waitForSelector('html[data-ready]'); await page.waitForTimeout(1800); assert.equal(await page.locator('.cz-ask').count(), 0);
      const other = await run(() => new Promise((ok) => { const rq = window.__ywIdbRaw.open.call(indexedDB, 'chizu' + window.__ywIdbRaw.guest.db); rq.onsuccess = () => { const q = rq.result.transaction('objects').objectStore('objects').count(); q.onsuccess = () => { rq.result.close(); ok(q.result); }; }; })); assert.ok(other >= 3);
    });
    await t.test('名字和虹幣餘額出現在帳號選單', async () => { assert.match(await foot(), /小起司/); await page.locator('.sh-me').click(); await page.locator('.cz-menu').waitFor(); assert.match(await page.locator('.cz-menu').innerText(), /小起司/); await page.locator('.cz-menu').getByText('虹幣 942').waitFor({ timeout: 200000 }); await page.keyboard.press('Escape'); });

    const ask = async (text) => { await run(() => import('/chizu/core/router.mjs').then((m) => m.go('#/chat'))); const box = page.locator('.sh-pane textarea, .sh-pane [contenteditable=true]').last(); await box.waitFor(); await box.click(); await page.keyboard.insertText(text); await page.keyboard.press('Enter'); };
    await t.test('和官方芝芝 AI 說話：看得到回覆，虹幣照最後實際扣的更新，也記進用量', async () => {
      await ask('今天有什麼事？'); await page.getByText('下午四點複習日文').first().waitFor({ timeout: 15000 });
      const c = state.calls.find((x) => /chat\/completions/.test(x.path)); assert.match(c.auth, /^Bearer /); assert.equal(c.body.warmth.p, 'task'); assert.equal(c.body.stream, true); assert.ok(!('temperature' in c.body));
      const r = await run(async () => { const [{ coins }, { usedIn }] = await Promise.all([import('/chizu/core/account.mjs'), import('/chizu/ai/limits.mjs')]); return { left: coins.value, day: usedIn('day') }; }); assert.equal(r.left, 912); assert.ok(r.day.calls >= 1); assert.ok(r.day.coins >= 30 && r.day.coins % 30 === 0, '記的是實際扣的，不是預扣的');
    });
    await t.test('虹幣不夠：說原因，不推銷，寫的東西還在', async () => {
      state.fail = { status: 402, code: 'coins', message: '虹幣不夠：這句要 30 虹幣，你有 5。' }; await ask('再說一次'); await page.waitForTimeout(1500); const text = await page.locator('.sh-pane').first().innerText();
      assert.match(text, /虹幣|額度/); assert.doesNotMatch(text, /立即購買|馬上儲值|去儲值|快來/); assert.match(text, /再說一次/); state.fail = null;
    });
    await t.test('登出：回到尚未登入', async () => { await page.evaluate(() => localStorage.removeItem('yowen_supabase_auth_v1')); await page.reload(); await page.waitForSelector('html[data-ready]'); assert.match(await foot(), /尚未登入/); assert.equal(await run(() => import('/chizu/core/store.mjs').then((m) => m.store.all('note')[0]?.title)), '登入前的筆記'); });
    assert.deepEqual(page.errors.filter((e) => !/402|mock/.test(e)), []);
  });
});
