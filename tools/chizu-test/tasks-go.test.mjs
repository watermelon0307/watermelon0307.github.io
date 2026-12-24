// 行動模式：挑一件、拆小步、只看下一步、卡住了怎麼幫、離開再回來、五分鐘、做完、今天少做一點。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/tasks/go' }); await page.waitForSelector('.tk-go', { timeout: 30000 }); page.setDefaultTimeout(6000);
  await page.evaluate(async () => { const [{ store }, T, { settings }, { go }, St] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/time.mjs'), import('/chizu/core/settings.mjs'), import('/chizu/core/router.mjs'), import('/chizu/modules/tasks/state.mjs')]); Object.assign(window, { S: store, T, settings, go, St }); });
  const nav = (h) => page.evaluate((x) => go(x), h), reset = async (list = []) => { const ids = await page.evaluate(async (l) => { const { closeAll } = await import('/chizu/core/ui.mjs'); closeAll?.(); go('#/today'); await new Promise((ok) => setTimeout(ok, 150)); settings.set('tasks.go', undefined); S.tx('清', () => { for (const k of ['task', 'inbox', 'session']) S.remove(S.all(k).map((o) => o.id)); }); return l.map((d) => S.create('task', { ...d, in: undefined, ...(d.in != null && { due: T.addDays(T.today(), d.in) }) }).id); }, list); return ids; };
  const btn = (t) => page.locator('.tk-go button', { hasText: t }), head = () => page.locator('.tk-go h1').innerText(), step = (id) => page.evaluate((i) => (S.peek(i).steps || []).map((s) => s.state), id), is = (t) => page.waitForFunction((x) => document.querySelector('.tk-go h1')?.textContent.includes(x), t);

  await test('寫一件事 → 拆成小步驟 → 做完一步換下一步 → 跳過 → 做完整件，按「其實還沒做完」會回來', async () => {
    await reset(); await nav('#/tasks/go'); await is('今天想完成什麼'); await btn('幫我開始第一步').click(); await page.waitForSelector('.tk-err');
    await page.locator('.tk-go input').first().fill('完成一份遊戲策劃案'); await btn('幫我開始第一步').click(); await page.waitForSelector('.tk-now'); const id = await page.evaluate(() => S.all('task')[0].id), n = (await step(id)).length; assert.ok(n >= 3); assert.equal((await page.evaluate((i) => S.peek(i).title, id)), '完成一份遊戲策劃案');
    assert.ok(await page.evaluate((i) => S.peek(i).steps.every((s) => s.minutes >= 1 && s.minutes <= 5), id)); const first = await head(); await btn('做完了，下一步').click(); await page.waitForFunction((x) => document.querySelector('.tk-go h1').textContent !== x, first); assert.equal((await step(id))[0], 'done'); assert.equal(await page.evaluate((i) => S.peek(i).status, id), 'doing');
    await btn('先跳過').click(); assert.equal((await step(id))[1], 'skip'); for (let i = 2; i < n; i++) { await btn('做完了，下一步').click(); await page.waitForTimeout(60); } await is('這幾步都做完了'); await btn('做跳過的').click(); await page.waitForSelector('.tk-now'); await btn('做完了，下一步').click(); await is('這幾步都做完了');
    await btn('這件事完成了').click(); await is('完成了'); assert.equal(await page.evaluate((i) => S.peek(i).status, id), 'done'); await btn('其實還沒做完').click(); await is('這幾步都做完了'); assert.notEqual(await page.evaluate((i) => S.peek(i).status, id), 'done');
  });

  await test('卡住了：太大就拆小、不知道怎麼開始先做小動作、缺東西加一步、分心先記到收件箱', async () => {
    const [id] = await reset([{ title: '寫週報', in: 0 }]); await nav('#/tasks/go/' + id); await page.waitForSelector('.tk-now'); const n = (await step(id)).length;
    const stuck = async (k) => { await btn('卡住了').click(); await is('是哪一種卡住'); await btn(k).click(); };
    await stuck('這一步太大了'); await is('換成這幾小步'); await btn('就這樣').click(); await page.waitForSelector('.tk-now'); assert.equal((await step(id)).length, n + 2);
    await stuck('不知道怎麼開始'); const x = await head(); await btn('換一個').click(); await page.waitForFunction((v) => document.querySelector('.tk-go h1').textContent !== v, x); const y = await head(); await btn('好，先做這個').click(); await page.waitForSelector('.tk-now'); assert.equal(await head(), y);
    await stuck('缺東西'); await page.locator('.tk-go input').first().fill('上週的數字'); await btn('我自己去準備').click(); await page.waitForSelector('.tk-now'); assert.match(await head(), /上週的數字/);
    await stuck('一直分心'); await page.locator('.tk-go input').first().fill('要回小安訊息'); await btn('放好了').click(); await page.waitForSelector('.tk-timer'); assert.equal(await page.evaluate(() => S.all('inbox').length), 1); assert.equal(await page.evaluate((i) => S.peek(i).stuckLog.length, id), 4);
  });

  await test('缺東西在等別人：放到「等別人」，換一件做', async () => {
    const [id] = await reset([{ title: '排美術時程', in: 0 }, { title: '別的事', in: 0 }]); await nav('#/tasks/go/' + id); await page.waitForSelector('.tk-now'); await btn('卡住了').click(); await btn('缺東西').click(); await page.locator('.tk-go input').nth(0).fill('場景清單'); await page.locator('.tk-go input').nth(1).fill('小安'); await btn('在等別人給').click(); await is('今天想完成什麼');
    assert.deepEqual(await page.evaluate((i) => { const t = S.peek(i); return [t.status, t.assignee, /場景清單/.test(t.note), !!t.waitingSince]; }, id), ['waiting', '小安', true, true]);
  });

  await test('離開很久再回來：看到「你上次做到這裡」，人不在的時間不算進花的時間', async () => {
    const [id] = await reset([{ title: '複習日文', in: 0 }]); await nav('#/tasks/go/' + id); await page.waitForSelector('.tk-now'); const first = await head(); await btn('做完了，下一步').click(); await page.waitForTimeout(80); await nav('#/tasks'); await page.waitForSelector('.tk-goline.is-lit'); assert.match(await page.locator('.tk-goline').innerText(), /你上次做到/);
    await page.evaluate(() => { const g = settings.peek('tasks.go'), ago = (m) => new Date(Date.now() - m * 60000).toISOString(); settings.set('tasks.go', { ...g, since: ago(185), at: ago(180), started: ago(185) }); }); await nav('#/tasks/go/' + id); await page.waitForSelector('.tk-was'); assert.match(await page.locator('.tk-was').innerText(), new RegExp(first.slice(0, 6))); await btn('接著做').click(); await page.waitForSelector('.tk-now');
    // 按「接著做」畫面先換，前一段的時間是下一格（useEffect）才結算、另起一段的。等新的一段開始了再讀，不然有一半的機會讀到還沒結算的 0
    await page.waitForFunction(() => Date.now() - Date.parse(settings.peek('tasks.go')?.since || 0) < 60000);
    const spent = await page.evaluate((i) => S.peek(i).spentMinutes || 0, id); assert.ok(spent >= 5 && spent <= 16, String(spent));
  });

  await test('離開後從首頁回來，「接著做」按一次就到，不會再問一次；從「我卡住了」進來直接問是哪一種', async () => {
    const [id] = await reset([{ title: '寫讀書心得', in: 0 }]); await nav('#/tasks/go/' + id); await page.waitForSelector('.tk-now'); await btn('做完了，下一步').click(); await nav('#/tasks'); await page.evaluate(() => { const g = settings.peek('tasks.go'), ago = (m) => new Date(Date.now() - m * 60000).toISOString(); settings.set('tasks.go', { ...g, since: ago(185), at: ago(180), started: ago(185) }); });
    await nav('#/tasks/go'); await page.waitForSelector('.tk-was'); await btn('接著做').click(); await page.waitForSelector('.tk-now'); assert.equal(await page.locator('.tk-was').count(), 0);
    await nav('#/tasks'); await nav(`#/tasks/go/${id}?stuck=1`); await is('是哪一種卡住'); await btn('現在不想做').click(); await is('不想做的時候');
  });

  await test('五分鐘：倒數可以暫停，時間到會問要不要繼續', async () => {
    const [id] = await reset([{ title: '整理桌面', in: 0 }]); await nav('#/tasks/go'); await page.waitForSelector('.tk-cand'); await page.locator('.tk-go .cz-opts button', { hasText: '先做五分鐘' }).click(); await btn('幫我開始第一步').click(); await page.waitForSelector('.tk-timer b'); assert.match(await page.locator('.tk-timer b').innerText(), /^0?[45]:\d\d$/);
    assert.equal(await page.evaluate(async () => { const R = await import('/chizu/core/remind.mjs'); await R.checkReminders(); await new Promise((ok) => setTimeout(ok, 200)); return R.upcoming.value.filter((x) => String(x.key).startsWith('tasks:five')).length; }), 1);   // 切到別的 App 也叫得到
    await page.locator('.tk-timer').click(); const a = await page.locator('.tk-timer b').innerText(); await page.waitForTimeout(1300); assert.equal(await page.locator('.tk-timer b').innerText(), a); await page.locator('.tk-timer').click();
    await page.evaluate(() => { const g = settings.peek('tasks.go'); settings.set('tasks.go', { ...g, five: { ...g.five, left: null, endAt: new Date(Date.now() - 500).toISOString() } }); }); await page.waitForSelector('.tk-over'); assert.match(await page.locator('.tk-over').innerText(), /要繼續嗎/); await btn('再五分鐘').click(); await page.waitForSelector('.tk-timer'); assert.equal(id.length > 3, true);
  });

  await test('今天很累：先看過再決定，只留必要的，按復原全部回來', async () => {
    const ids = await reset([{ title: '交報告', in: 0, priority: 'high' }, { title: '整理相簿', in: 0 }, { title: '買收納盒', in: 0 }, { title: '看文章', in: 0 }]); await page.evaluate(() => import('/chizu/modules/tasks/light.mjs').then((m) => m.openLight())); await page.waitForSelector('.tk-lt'); assert.equal(await page.locator('.tk-lt').count(), 4); assert.equal(await page.locator('.tk-lt.is-keep').count(), 1);
    await page.locator('.tk-lt', { hasText: '看文章' }).locator('[role=switch], button').first().click(); assert.equal(await page.locator('.tk-lt.is-keep').count(), 2); const day = () => page.evaluate((l) => l.map((i) => T.diffDays(T.today(), S.peek(i).due)), ids); assert.deepEqual(await day(), [0, 0, 0, 0]);
    await page.locator('.tk-ltw .is-primary').click(); const d = await day(); assert.deepEqual([d[0], d[3]], [0, 0]); assert.ok(d[1] > 0 && d[2] > 0); await page.locator('.cz-toast button', { hasText: '復原' }).last().click(); assert.deepEqual(await day(), [0, 0, 0, 0]);
  });

  await test('有接模型就請模型拆，步驟太長的時間會縮到五分鐘內；連不上時改用一般的做法，不會卡住', async () => {
    let status = 200; const seen = []; await page.route('https://mock.test/**', async (r) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); seen.push(JSON.stringify(q.postDataJSON()));
      const chunk = (d, f) => `data: ${JSON.stringify({ choices: [{ index: 0, delta: d, finish_reason: f || null }] })}\n\n`, reply = JSON.stringify({ steps: [{ title: '打開去年的企劃', minutes: 2 }, { title: '抄下三個標題', minutes: 40 }, { title: '寫第一段', minutes: 5 }] }); await r.fulfill({ status, headers: { ...cors, 'content-type': 'text/event-stream' }, body: status === 200 ? chunk({ content: reply }) + chunk({}, 'stop') + 'data: [DONE]\n\n' : '{"error":{"message":"壞了"}}' }).catch(() => {});
    });
    await page.evaluate(async () => { const P = await import('/chizu/ai/providers.mjs'), { secrets } = await import('/chizu/core/secrets.mjs'); await secrets.set('假金鑰', 'sk-test-1234567890abcdef', { hosts: ['mock.test'] }); P.saveProvider({ id: 'oa', type: 'openai', name: '假的服務', base: 'https://mock.test/v1', model: 'm1', secret: '假金鑰', tools: true }); settings.set('ai.default', 'oa'); });
    const [a, b] = await reset([{ title: '寫明年企劃', in: 0, note: '要給主管看' }, { title: '寫週報', in: 0 }]); await nav('#/tasks/go/' + a); await is('打開去年的企劃'); assert.deepEqual(await page.evaluate((i) => { const t = S.peek(i); return [t.stepsBy, t.steps.map((s) => s.minutes)]; }, a), ['model', [2, 5, 5]]); assert.match(seen[0], /要給主管看/);
    status = 500; await nav('#/tasks/go/' + b); await page.waitForFunction((i) => S.peek(i).steps?.length > 2, b, { timeout: 20000 }); assert.equal(await page.evaluate((i) => S.peek(i).stepsBy, b), 'rules'); await page.evaluate(() => { settings.set('ai.default', undefined); settings.set('ai.providers', undefined); }); page.errors.length = 0;
  });

  await test('沒開關心提醒就不會有；開了只在停下來時問一次', async () => {
    const [id] = await reset([{ title: '畫封面', in: 0 }]); await nav('#/tasks/go/' + id); await page.waitForSelector('.tk-now'); const ask = () => page.evaluate(async () => { const R = await import('/chizu/core/remind.mjs'); await R.checkReminders(); await new Promise((ok) => setTimeout(ok, 200)); return R.upcoming.value.filter((x) => String(x.key).startsWith('tasks:care')).length; });
    await page.evaluate(() => settings.set('tasks.care', undefined)); assert.equal(await ask(), 0); await page.evaluate(() => settings.set('tasks.care', { on: true, minutes: 30 })); assert.equal(await ask(), 1); await page.evaluate(() => settings.set('tasks.care', undefined)); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
  });
});
