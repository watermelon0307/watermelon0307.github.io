// 應用自己的流程（瀏覽器）：打開就真的自己做，不會停下來等確認；現成的幾條說什麼範圍就是什麼範圍
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openMade, until } from './genesis-everyday-boot.mjs';
let made, page, app, go, row, press, works;
/** 最近一次跑完是什麼狀態、說了什麼 */
const lastRun = (name) => until(() => app(async (name) => { const { listRuns } = await import('/chizu/flow/index.mjs'), f = Object.values(store.peek(appId).flows).map((id) => store.peek(id)).find((x) => x.title.includes(name)), r = f && (await listRuns({ flowId: f.id }))[0]; return r && !['running', 'queued', 'waiting'].includes(r.status) ? r.status : null; }, name), 9000);
const turnOn = async (name) => { await row(name).getByRole('switch').click(); await press('允許並啟用'); assert.ok(await until(() => row(name).getByRole('switch').getAttribute('aria-checked').then((v) => v === 'true'))); };
before(async () => { made = await openMade(); ({ page, app, go, row, press, works } = made); await go(`#/genesis/build/${await app(() => appId)}/flow`, '.gb-recipes'); });
after(() => made.close());

test('新增時通知我：打開、允許一次，之後新增就真的通知，不會停下來等確認', async () => {
  await page.locator('.gb-recipes button', { hasText: '時通知我' }).click(); await row('時通知我').waitFor(); assert.match(await row('時通知我').locator('.gb-flow-m').innerText(), /完全自動/); await turnOn('時通知我');
  await works('(s) => { s.create({ title: "葬送的芙莉蓮" }); }'); await page.getByText('新增了「葬送的芙莉蓮」').first().waitFor(); assert.equal(await lastRun('時通知我'), 'completed'); assert.equal(await page.getByText('等你確認').count(), 0);
});
test('每天提醒我看：按「現在跑一次」就看到通知', async () => {
  await page.locator('.gb-recipes button', { hasText: '每天提醒我看' }).click(); await row('每天提醒我看').getByRole('button', { name: /更多/ }).click(); await page.locator('[role=menuitem]', { hasText: '現在跑一次' }).click(); await press('允許並執行'); await page.getByText('目前有 4 筆作品').first().waitFor(); assert.equal(await lastRun('每天提醒我看'), 'completed');
});
test('每週整理成一份：說這一週的，內容就只有這一週的', async () => {
  await works('async (s) => { const { today } = await import("/chizu/core/time.mjs"); s.set(s.items.find((x) => x.title === "葬送的芙莉蓮").id, "finished", today()); }'); await page.locator('.gb-recipes button', { hasText: '每週整理成一份' }).click(); await row('每週整理成一份').getByRole('button', { name: /更多/ }).click(); await page.locator('[role=menuitem]', { hasText: '現在跑一次' }).click(); await press('允許並執行');
  const said = page.locator('.sh-al', { hasText: '在這一週的' }).first(); await said.waitFor(); assert.match(await said.innerText(), /葬送的芙莉蓮/); assert.doesNotMatch(await said.innerText(), /原創動畫 A/, '九天前看完的不算這一週');
});
test('「狀態」變成已看完時，補上看完那天；同名資料夾連到那一筆，改名、刪掉都不動檔案', async () => {
  await page.locator('.gb-recipes button', { hasText: '「狀態」變成某一項時' }).click(); await page.locator('[role=dialog] [role=tab], [role=dialog] [role=radio], [role=dialog] .cz-seg button', { hasText: '補上日期' }).first().click(); await press('加上這條流程'); await row('補上看完那天').waitFor(); await turnOn('補上看完那天');
  await works('(s) => { s.set(s.items.find((x) => x.title.startsWith("星空")).id, "status", "已看完"); }'); assert.ok(await until(() => works('async (s) => s.get(s.items.find((x) => x.title.startsWith("星空")), "finished") === (await import("/chizu/core/time.mjs")).today()'), 9000), '看完那天沒有補上');
  await page.locator('.gb-recipes button', { hasText: '同名資料夾' }).click(); await row('同名資料夾').waitFor(); await turnOn('同名資料夾'); const id = await works('(s) => s.create({ title: "藥師少女" }).id'), folder = () => app((id) => { const f = store.all('filebox').find((x) => x.ownerId === id); return f && { title: f.title, gone: !!f.deletedAt }; }, id);
  assert.deepEqual(await until(folder, 9000), { title: '藥師少女', gone: false }); await works('(s, id) => { s.set(id, s.fields.find((f) => f.main).id, "藥師少女的獨語"); }', id); await works('(s, id) => { s.remove([id]); }', id); await page.waitForTimeout(500); assert.deepEqual(await folder(), { title: '藥師少女', gone: false });
});
test('沒有日期欄的看這一週加進來的；快到期的只提醒幾天內、還沒做完的', async () => {
  const other = await app(async () => {
    const [{ installApp, appTables }, { TEMPLATES }, { today, addDays }] = await Promise.all(['genesis/index', 'modules/genesis/templates/index', 'core/time'].map((m) => import(`/chizu/${m}.mjs`))), mk = (n) => installApp(TEMPLATES.find((x) => x.name === n).make(), { rows: true, by: 'template' }), src = (a) => appTables(a.id).find((t) => !t.kind).source;
    const w = mk('世界設定集'), old = src(w).items[0]; store.update(old.id, { createdAt: addDays(today(), -30) + 'T10:00:00+08:00' }, { undo: false, keepTime: true });
    const b = mk('小隊看板'), s = src(b), due = s.fields.find((f) => f.name === '期限').id, state = s.fields.find((f) => f.name === '進度').id, [x, y, z] = s.items; s.set(x.id, due, addDays(today(), 2)); s.set(x.id, state, '進行中'); s.set(y.id, due, addDays(today(), 9)); s.set(y.id, state, '進行中'); s.set(z.id, due, addDays(today(), 1)); s.set(z.id, state, '完成');
    return { w: w.id, old: old.title, fresh: src(w).items[1].title, b: b.id, soon: x.title, later: y.title, done: z.title };
  }), run = async (name) => { await row(name).getByRole('button', { name: /更多/ }).click(); await page.locator('[role=menuitem]', { hasText: '現在跑一次' }).click(); await press('允許並執行'); };
  await go(`#/genesis/build/${other.w}/flow`, '.gb-recipes'); await page.locator('.gb-recipes button', { hasText: '每週整理成一份' }).click(); await row('每週整理成一份').waitFor(); await run('每週整理成一份'); const week = page.locator('.sh-al', { hasText: '世界設定集這一週' }); await week.waitFor(); const said = await week.innerText(); assert.ok(said.includes(other.fresh), said); assert.ok(!said.includes(other.old), said);
  await go(`#/genesis/build/${other.b}/flow`, '.gb-recipes'); await page.locator('.gb-recipes button', { hasText: '快到時提醒我' }).click(); await press('加上這條流程'); await row('前 3 天提醒我').waitFor(); await run('前 3 天提醒我'); const due = page.locator('.sh-al', { hasText: '在 3 天內的' }); await due.waitFor(); const near = await due.innerText(); assert.ok(near.includes(other.soon), near); assert.ok(!near.includes(other.later) && !near.includes(other.done), near); await go(`#/genesis/build/${await app(() => appId)}/flow`, '.gb-recipes');
});
test('以前裝的：說一聲、按一下改成完全自動；自己挑過的不再提；會用 AI 的換成自動前先講清楚', async () => {
  await app(() => { for (const id of Object.values(store.peek(appId).flows)) store.update(id, { executionMode: 'approval', modeSet: undefined }); }); await page.locator('.gb-flow-ask').getByRole('button', { name: '改成完全自動' }).click(); assert.equal(await until(() => page.locator('.gb-flow-ask').count().then((n) => n === 0)), true); const modes = await app(() => Object.values(store.peek(appId).flows).map((id) => store.peek(id).executionMode)); assert.ok(modes.length >= 5 && modes.every((m) => m === 'auto'), modes.join());
  await row('時通知我').locator('.gb-flow-m').click(); await page.locator('[role^=menuitem]', { hasText: '確認後執行' }).click(); await until(() => row('時通知我').locator('.gb-flow-m').innerText().then((s) => /確認後/.test(s))); assert.equal(await page.locator('.gb-flow-ask').count(), 0);
  await page.locator('.gb-recipes button', { hasText: '自動分類型' }).click(); await row('自動分類型').waitFor(); assert.match(await row('自動分類型').locator('.gb-flow-m').innerText(), /確認後/); await row('自動分類型').locator('.gb-flow-m').click(); await page.locator('[role^=menuitem]', { hasText: '完全自動' }).click(); await page.getByText(/會用到 AI 額度/).waitFor(); await press('取消'); assert.match(await row('自動分類型').locator('.gb-flow-m').innerText(), /確認後/);
});
