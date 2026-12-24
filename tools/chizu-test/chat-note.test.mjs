// 對話：整段或選幾則存成筆記；上一句還在等你點頭（或還在回答）的時候說下一句，下一句不會不見。模型是假的伺服器，不連外。
import test from 'node:test'; import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 一段聊過的對話：兩個問題、做過一件事、回答裡有自己的標題
const TALK = [
  { id: 'u1', role: 'user', text: '這週哪裡有空兩小時', at: '2026-12-20T10:00:00+08:00' }, { id: 'a1', role: 'ai', state: 'done', at: '2026-12-20T10:00:05+08:00', parts: [{ t: 'step', id: 's0', name: 'find_free_time', title: '找空檔', perm: 'read', status: 'ok', message: '看了 12 項資料' }, { t: 'text', id: 't1', text: '# 有空的時段\n\n- 週三下午兩點到四點\n- 週五早上' }] },
  { id: 'u2', role: 'user', text: '那就排週三下午和小安討論封面', at: '2026-12-20T10:01:00+08:00' }, { id: 'a2', role: 'ai', state: 'done', at: '2026-12-20T10:01:05+08:00', parts: [{ t: 'step', id: 's1', name: 'create_event', title: '新增日程', perm: 'create', status: 'ok', message: '已排好：和小安討論封面' }, { t: 'text', id: 't2', text: '排好了，要我提醒你帶草稿嗎？' }] },
  { id: 'u3', role: 'user', text: '好', at: '2026-12-20T10:02:00+08:00' }, { id: 'a3', role: 'ai', state: 'done', at: '2026-12-20T10:02:05+08:00', parts: [{ t: 'text', id: 't3', text: '會在前一天晚上提醒你。' }] }
];

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
  await page.evaluate(async () => { const [{ store }, { settings }, C, P, { secrets }, { blocksToMd }, { runTool }, { go }] = await Promise.all(['core/store.mjs', 'core/settings.mjs', 'modules/chat/session.mjs', 'ai/providers.mjs', 'core/secrets.mjs', 'fmt/md.mjs', 'core/registry.mjs', 'core/router.mjs'].map((f) => import('/chizu/' + f))); Object.assign(window, { S: store, settings, C, P, secrets, runTool, go }); window.md = (n) => blocksToMd(n.blocks); window.notes = () => S.all('note').map((n) => ({ id: n.id, title: n.title, md: md(n), from: n.links?.map((l) => l.to) })); window.wipe = () => S.tx('清', () => S.remove(['note', 'task', 'event', 'chat'].flatMap((k) => S.all(k).map((o) => o.id)))); });
  const talk = async () => page.evaluate(async (messages) => { wipe(); const c = S.create('chat', { title: '這週哪裡有空兩小時', persona: 'chizu', messages }); C.openChat(c.id); go('#/chat/' + c.id); return c.id; }, TALK), bar = page.locator('.ch-picks'), saved = async () => { await page.waitForFunction(() => S.all('note').length === 1); return (await page.evaluate(() => notes()))[0]; };

  await test('選幾則存成筆記：一問一答排好，查資料的步驟不留，連得回那段對話；復原就收回去', async () => {
    const chat = await talk(); await page.locator('.ch-a').nth(1).getByRole('button', { name: '更多' }).click(); await page.locator('.cz-menu button', { hasText: '選取' }).first().click(); await bar.getByText('選了 1 則').waitFor(); assert.equal(await page.locator('.ch-in').count(), 0);
    await page.locator('.ch-pick').nth(2).click(); await bar.getByText('選了 2 則').waitFor(); await bar.getByRole('button', { name: '存成筆記' }).click(); const n = await saved();
    assert.equal(n.title, '那就排週三下午和小安討論封面'); assert.doesNotMatch(n.md, /## 那就排週三下午/, '只有一問一答，問題已經是標題'); assert.match(n.md, /- 已排好：和小安討論封面[\s\S]+要我提醒你帶草稿嗎/, '照原本的順序'); assert.doesNotMatch(n.md, /有空的時段/); assert.ok(n.from.includes(chat)); await page.waitForSelector('.ch-in');
    await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForFunction(() => !S.all('note').length);
  });
  await test('全選、按 Esc 離開；整段存成筆記時，回答裡的標題不會跟問題混在一起', async () => {
    await talk(); const more = () => page.locator('.ch-h').getByRole('button', { name: '更多' }).click(); await more(); await page.locator('.cz-menu button', { hasText: '選取訊息' }).click(); await bar.getByRole('button', { name: '全選' }).click(); await bar.getByText('選了 6 則').waitFor(); await page.keyboard.press('Escape'); await bar.waitFor({ state: 'detached' });
    await more(); await page.locator('.cz-menu button', { hasText: '整段存成筆記' }).click(); const n = await saved(); assert.match(n.md, /## 這週哪裡有空兩小時/); assert.match(n.md, /### 有空的時段/); assert.match(n.md, /- 週三下午兩點到四點/); assert.doesNotMatch(n.md, /看了 12 項資料/); assert.match(n.md, /## 好\n/);
  });
  await test('用說的：「把剛剛的聊天整理成筆記」存整段，這句話自己不算；「最近兩則」就只有兩則', async () => {
    await talk(); const ta = page.getByLabel('訊息'), send = async (t) => { await ta.fill(t); await ta.press('Enter'); };
    await send('把剛剛的聊天整理成筆記'); const n = await saved(); assert.match(n.md, /有空的時段/); assert.match(n.md, /前一天晚上提醒你/); assert.doesNotMatch(n.md, /整理成筆記/); await page.getByText('這段對話存成筆記').first().waitFor();
    const two = await page.evaluate(async (messages) => { wipe(); const c = S.create('chat', { title: '聊過的', persona: 'chizu', messages }); C.openChat(c.id); await runTool('chat_to_note', { count: 2 }, { source: 'user' }); return notes()[0].md; }, TALK); assert.doesNotMatch(two, /有空的時段/); assert.match(two, /討論封面/); assert.match(two, /## 好/);
  });
  await test('新的對話還沒說什麼：存的是上一段；一段都沒有就照實說', async () => {
    const r = await page.evaluate(async (messages) => { wipe(); S.create('chat', { title: '上一段聊的', persona: 'chizu', messages }); C.newChat(); const a = await runTool('chat_to_note', {}, { source: 'user' }); wipe(); C.newChat(); const b = await runTool('chat_to_note', {}, { source: 'user' }).then(() => '', (e) => e.message); return { a: a.message, b }; }, TALK); assert.match(r.a, /「上一段聊的」那段對話/); assert.match(r.b, /還沒有對話/);
  });

  // 上一句跳出「要你點頭」的卡，不按、直接在今日輸入下一句
  await test('上一句還在等你點頭，直接說下一句：上一句先放著，下一句照常回答', async () => {
    await page.evaluate(() => { wipe(); C.newChat(); go('#/today'); }); const box = page.getByLabel('告訴芝芝你想記下什麼').first(), say = async (t) => { await box.fill(t); await box.press('Enter'); };
    await say('12月26日上午10點看牙醫'); await page.waitForFunction(() => S.all('event').length === 1); await say('復原剛剛的動作'); await page.locator('.ch-step.is-ask').waitFor(); await say('今天有什麼事');
    await page.locator('.ch-u', { hasText: '今天有什麼事' }).waitFor(); await page.waitForFunction(() => { const m = C.session().messages.peek(), l = m.at(-1); return l.role === 'ai' && l.state === 'done' && m.at(-2).text === '今天有什麼事' && l.parts.length > 0; }); assert.equal(await page.locator('.ch-step.is-ask').count(), 0); assert.equal(await page.evaluate(() => S.all('event').length), 1, '沒有按的那一步不能自己做');
  });

  await test('手機上把等你點頭的面板關掉，再說下一句：下一句看得到，也有回答', async () => {
    const ph = await open({ size: 'phone', path: '/chizu/#/today' }); await ph.waitForSelector('html[data-ready]', { state: 'attached' }); const box = ph.getByLabel('告訴芝芝你想記下什麼').first(), say = async (t) => { await box.fill(t); await box.press('Enter'); }, count = (k) => ph.evaluate(async (x) => (await import('/chizu/core/store.mjs')).store.all(x).length, k);
    await say('12月26日上午10點看牙醫'); await ph.waitForFunction(async () => (await import('/chizu/core/store.mjs')).store.all('event').length === 1); await say('復原剛剛的動作'); await ph.locator('.ch-step.is-ask').waitFor(); await ph.locator('.ch-h').getByRole('button', { name: '關閉' }).click(); await ph.locator('.ch').waitFor({ state: 'detached' });
    await say('今天有什麼事'); await ph.locator('.ch-u', { hasText: '今天有什麼事' }).waitFor(); await ph.waitForFunction(() => { const a = [...document.querySelectorAll('.ch-a')].at(-1); return a?.classList.contains('is-done') && a.previousElementSibling?.textContent.includes('今天有什麼事') && a.textContent.trim().length > 4; }); assert.equal(await count('event'), 1); assert.deepEqual(ph.errors, []); await ph.close();
  });

  const sent = []; let hold = 0;
  await test('接了模型：「整理重點」要自己選才會送；沒選的時候什麼都不送', async () => {
    await page.route('https://mock.test/**', async (r) => { const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); sent.push(q.postDataJSON()); if (hold) await new Promise((ok) => setTimeout(ok, hold)); const chunk = (d, f) => `data: ${JSON.stringify({ choices: [{ index: 0, delta: d, finish_reason: f || null }] })}\n\n`; await r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: chunk({ content: '週三下午和小安討論封面。\n\n# 還沒做的\n\n- 帶草稿' }) + chunk({}, 'stop') + 'data: [DONE]\n\n' }).catch(() => {}); });
    await page.evaluate(async (key) => { await secrets.set('假金鑰', key, { hosts: ['mock.test'] }); P.saveProvider({ id: 'oa', type: 'openai', name: '假的服務', base: 'https://mock.test/v1', model: 'm1', secret: '假金鑰', tools: true, vision: true }); settings.set('ai.default', 'oa'); }, ['test', 'only', 'key'].join('-'));
    await talk(); const pickAll = async (how) => { await page.locator('.ch-h').getByRole('button', { name: '更多' }).click(); await page.locator('.cz-menu button', { hasText: '選取訊息' }).click(); await bar.getByRole('button', { name: '全選' }).click(); await bar.getByRole('button', { name: '存成筆記' }).click(); await page.locator('.cz-menu button', { hasText: how }).click(); };
    await pickAll('照原樣'); await saved(); assert.equal(sent.length, 0); await talk(); await pickAll('整理重點'); const n = await saved(); assert.equal(sent.length, 1); assert.match(JSON.stringify(sent[0]), /討論封面/); assert.match(n.md, /### 還沒做的/); assert.match(n.md, /帶草稿/); assert.doesNotMatch(n.md, /## 這週哪裡有空/);
  });
  await test('芝芝還在回答時說下一句：停下前一句，下一句送得出去', async () => {
    hold = 4000; sent.length = 0; await page.evaluate(() => { wipe(); C.newChat(); go('#/today'); }); const box = page.getByLabel('告訴芝芝你想記下什麼').first(), say = async (t) => { await box.fill(t); await box.press('Enter'); };
    await say('陪我聊聊主角為什麼怕冷'); await page.waitForFunction(() => C.session().busy.peek()); hold = 0; await say('陪我想三個書名'); await page.waitForFunction(() => { const m = C.session().messages.peek(); return m.at(-2)?.text === '陪我想三個書名' && m.at(-1).state === 'done'; }); assert.deepEqual(page.errors.filter((e) => !/ERR_ABORTED|ERR_FAILED/.test(e)), []);
  });
  // 對話面板自己的輸入框以前忙的時候直接不理：按了 Enter 沒反應、沒提示。要和底部那一列一樣
  await test('對話面板的輸入框也一樣：芝芝還在回答時按 Enter，停下前一句，這一句送得出去、輸入框清空', async () => {
    hold = 4000; sent.length = 0; await page.evaluate(() => { wipe(); C.newChat(); go('#/chat'); }); const box = page.getByLabel('訊息').first(); await box.waitFor();
    await box.fill('陪我聊聊主角為什麼怕冷'); await box.press('Enter'); await page.waitForFunction(() => C.session().busy.peek()); hold = 0;
    await box.fill('陪我想三個書名'); await box.press('Enter'); await page.waitForFunction(() => { const m = C.session().messages.peek(); return m.at(-2)?.text === '陪我想三個書名' && m.at(-1).state === 'done'; }, null, { timeout: 10000 });
    assert.equal(await box.inputValue(), '', '送出去了，輸入框不留著那句'); assert.deepEqual(await page.evaluate(() => C.session().messages.peek().filter((m) => m.role === 'user').map((m) => m.text)), ['陪我聊聊主角為什麼怕冷', '陪我想三個書名']);
    assert.deepEqual(page.errors.filter((e) => !/ERR_ABORTED|ERR_FAILED/.test(e)), []);
  });
});
