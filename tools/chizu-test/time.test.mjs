// 時間帳本：一天的空白、日程扣掉已經記的、分割合併、待辦已花時間、報告、時數、匯出。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from './browser.mjs';

test('帳本、分割、合併、報告、時數、匯出', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/DEV.md' });
    const r = await page.evaluate(async () => {
      const [{ store, ready }, L, t, X] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/time/logic.mjs'), import('/chizu/core/time.mjs'), import('/chizu/modules/time/export.mjs')]); await ready;
      const D = t.addDays(t.startOfWeek(t.today()), -6), iso = (h, d = D) => t.atISO(d, h), out = {}, err = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } }, spent = () => store.peek(task.id).spentMinutes || 0;
      const proj = store.create('project', { title: '改版' }), task = store.create('task', { title: '寫腳本', estimate: 60, status: 'todo', projectId: proj.id, category: 'create' });
      store.create('event', { title: '週會', startAt: iso('10:00'), endAt: iso('11:00'), category: 'work' });
      const a = L.addEntry({ startAt: iso('09:00'), endAt: iso('10:20'), taskId: task.id, type: 'track' }), b = L.addEntry({ startAt: iso('13:00'), minutes: 30, title: '回信', category: 'work' }); out.spent = [spent()];
      const day = L.dayLedger(D); out.rows = day.rows.map((x) => `${x.type} ${t.hm(new Date(x.start))} ${x.minutes}`); out.total = day.minutes; out.noEvents = L.dayLedger(D, { events: false }).minutes;
      const half = L.splitEntry(a.id, iso('09:30')); out.split = [store.peek(a.id).minutes, half.minutes, spent()]; L.mergeEntries([a.id, half.id]); out.merge = [store.peek(a.id).minutes, !!store.peek(half.id)?.deletedAt || !store.peek(half.id), spent()];
      L.editEntry(a.id, { endAt: iso('10:00') }); out.spent.push(spent()); L.editEntry(a.id, { taskId: null, title: '寫腳本' }); out.spent.push(spent()); store.undo(); out.spent.push(spent()); L.removeEntries(a.id); out.spent.push(spent()); store.undo(); out.spent.push(spent());
      out.err = [err(() => L.addEntry({ startAt: iso('12:00'), endAt: iso('11:00') })), err(() => L.splitEntry(b.id, iso('15:00'))), err(() => L.mergeEntries([b.id])), err(() => L.setBudget({ what: 'focus', hours: 0 }))];
      for (let i = 0; i < 5; i++) L.addEntry({ type: 'focus', startAt: iso('14:30', t.addDays(D, i)), minutes: 60, title: '畫圖', category: 'create', projectId: proj.id }); const rep = L.report(D, t.addDays(D, 5)); out.rep = { focus: rep.focus, best: rep.best && [rep.best.from, rep.best.to], planned: rep.planned, project: rep.byProject.find((p) => p.name === '改版').minutes, task: rep.byTask.map((x) => [x.title, x.estimate, x.spent]) };
      L.setBudget({ what: 'proj:' + proj.id, hours: 5, per: 'total' }); const g = L.budgets()[0]; out.budget = [g.title, g.used, g.left]; const undo = L.dropBudget(g); out.none = L.budgets().length; undo(); out.backAgain = L.budgets().length;
      const rows = X.csvRows(D, D); out.csv = rows.slice(0, 2); const s = X.sheetOf({ from: D, to: t.addDays(D, 5), projectId: proj.id, round: 30, rate: 600 }); out.sheet = [s.rows.length, s.minutes, s.money]; L.addEntry({ startAt: iso('16:00'), minutes: 10, title: '<b>=1+1' }); const h = X.sheetHTML({ from: D, to: D, title: '工時單' }, X.sheetOf({ from: D, to: D })); out.safe = !h.includes('<b>=1') && h.includes('&lt;b&gt;=1+1'); return out;
    });
    assert.deepEqual(r.rows.filter((x) => !x.startsWith('gap')), ['entry 09:00 80', 'event 10:20 40', 'entry 13:00 30'], '日程只算還沒記的部分'); assert.ok(r.rows.some((x) => x === 'gap 11:00 120')); assert.equal(r.total, 150); assert.equal(r.noEvents, 110);
    assert.deepEqual(r.split, [30, 50, 80]); assert.deepEqual(r.merge, [80, true, 80]); assert.deepEqual(r.spent, [80, 60, 0, 60, 0, 60], '改、換待辦、刪除、復原，待辦的已花時間都要對'); assert.match(r.err[0], /結束的時間/); assert.match(r.err[1], /分割的時間/); assert.match(r.err[2], /兩段/); assert.match(r.err[3], /大於 0/);
    assert.equal(r.rep.focus, 300); assert.deepEqual(r.rep.best, [14, 16]); assert.equal(r.rep.planned, 60); assert.equal(r.rep.project, 360); assert.deepEqual(r.rep.task, [['寫腳本', 60, 60]]); assert.deepEqual(r.budget, ['改版', 360, -60]); assert.deepEqual([r.none, r.backAgain], [0, 1]);
    assert.equal(r.csv[0][0], '日期'); assert.deepEqual(r.csv[1].slice(1, 9), ['09:00', '10:00', 60, 1, '寫腳本', '改版', '寫腳本', '創作']); assert.deepEqual(r.sheet, [6, 360, 3600]); assert.ok(r.safe); assert.deepEqual(page.errors, []);
  });
});

test('畫面：補記、修改、分割、刪除與復原、報告、訂時數、存 Excel；中文句子', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/time' }), list = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('session').map((s) => [s.title, s.minutes]));
    await page.evaluate(async () => { const L = await import('/chizu/modules/time/logic.mjs'), t = await import('/chizu/core/time.mjs'); L.addEntry({ startAt: t.atISO(t.addDays(t.today(), -1), '09:00'), minutes: 40, title: '昨天的事' }); });
    await page.getByLabel('前一天').click(); await page.getByText('昨天的事').first().waitFor(); await page.locator('.tml-row-m', { hasText: '昨天的事' }).click(); await page.locator('.tml-form input').first().fill('一個很長很長的標題，長到一行放不下，看看時間帳本會不會被撐破，還是乖乖地用刪節號收起來'); await page.getByRole('button', { name: '存好' }).click(); await page.waitForTimeout(400); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.locator('.tml-row.is-entry .tml-row-m').first().click(); await page.getByRole('button', { name: '分割、合併、刪除' }).click(); await page.getByText('分割成兩段').click(); await page.getByLabel('輸入時間').fill('09:15'); await page.keyboard.press('Enter'); await page.waitForTimeout(500); assert.deepEqual((await list()).map((x) => x[1]).sort((a, b) => a - b), [15, 25]); assert.equal((await list()).length, 2, '分成兩段');
    await page.locator('.tml-row.is-entry .tml-row-m').first().click(); await page.getByRole('button', { name: '分割、合併、刪除' }).click(); await page.getByRole('menuitem', { name: '刪除' }).or(page.locator('.cz-menu button', { hasText: '刪除' })).first().click(); await page.waitForTimeout(300); assert.equal((await list()).length, 1); await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForTimeout(300); assert.equal((await list()).length, 2);
    await page.getByRole('tab', { name: '報告' }).click(); await page.getByText('花在哪一類').waitFor(); await page.getByLabel('匯出').click(); const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('存成 CSV').click()]), csv = readFileSync(await file.path(), 'utf8'); assert.ok(csv.startsWith('\ufeff日期,開始,結束')); assert.ok(csv.includes('一個很長很長的標題'));
    await page.getByLabel('匯出').click(); await page.locator('.cz-menu button', { hasText: '工時單' }).click(); await page.getByRole('button', { name: '存成 Excel' }).waitFor(); const [x] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '存成 Excel' }).click()]), bytes = readFileSync(await x.path()); assert.equal(bytes.subarray(0, 2).toString(), 'PK'); assert.match(x.suggestedFilename(), /^工時單.*\.xlsx$/); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.getByRole('tab', { name: '時數' }).click(); await page.getByRole('button', { name: '訂一個時數' }).click(); await page.getByRole('button', { name: '存好' }).click(); await page.locator('.tml-bud').first().waitFor();
    const said = await page.evaluate(async () => { const { run, match } = await import('/chizu/modules/time/tools.mjs'), a = match.log_time('剛剛開會花了一個半小時')?.args, b = match.log_time('補記昨天下午兩點到四點寫報告')?.args, c = match.time_report('這個月時間都花在哪裡')?.args, no = match.log_time('明天下午開會一小時'), noon = match.log_time('補記早上十點半到一點整理資料')?.args, done = run.log_time(a); let bad = ''; try { run.log_time({ title: '沒有時間' }); } catch (e) { bad = e.message; } return { a, b, c, no, noon, done: done.message, bad, report: run.time_report({ range: 'week' }).message }; });
    assert.equal(said.a.minutes, 90); assert.match(said.a.title, /開會/); assert.deepEqual([said.b?.start, said.b?.end, said.b?.title], ['14:00', '16:00', '寫報告']); assert.deepEqual([said.noon?.start, said.noon?.end, said.noon?.title], ['10:30', '13:00', '整理資料']); assert.equal(said.c.range, 'month'); assert.equal(said.no, null); assert.match(said.done, /1 個半小時/); assert.match(said.bad, /多久/); assert.match(said.report, /記下/); assert.deepEqual(page.errors, []);
  });
});
