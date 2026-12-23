// 專注：重新整理、鎖屏、好幾個視窗，時間都要對，而且只記一筆。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 把「開始的時刻」往前挪，等於過了一段時間；不用真的等
const LIB = async () => { const [E, S, L, set] = await Promise.all([import('/chizu/modules/focus/engine.mjs'), import('/chizu/core/store.mjs'), import('/chizu/modules/time/logic.mjs'), import('/chizu/core/settings.mjs')]); await S.ready; globalThis.T = { E, store: S.store, L, settings: set.settings, ago: (min, more = {}) => { const v = JSON.parse(localStorage.getItem('chizu.focus')); localStorage.setItem('chizu.focus', JSON.stringify({ ...v, startAt: v.startAt - min * 60000, ...more })); dispatchEvent(new Event('storage')); }, list: () => S.store.all('session').filter((s) => !s.deletedAt) }; };

test('計時、暫停、收尾、重新整理、多視窗', async () => {
  await withBrowser(async ({ open, url }) => {
    const page = await open({ size: 'desktop', path: '/chizu/DEV.md' }), load = async (p = page) => { await page.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.flush())); await p.goto(url + '/chizu/DEV.md'); await p.evaluate(LIB); }, run = (fn, arg) => page.evaluate(fn, arg); await page.evaluate(LIB);

    // 重新整理之後照開始的時刻算；暫停的時間不算進去；待辦的「已花時間」跟著加
    const id = await run(() => { const { E, store, ago } = T, t = store.create('task', { title: '寫週報', status: 'todo', estimate: 60 }); E.start({ mode: 'pomo', minutes: 25, taskId: t.id }); ago(10); return t.id; }); await load();
    assert.ok(Math.abs(await run(() => T.E.leftOf()) - 900) < 4, '重新整理後應該還剩 15 分鐘');
    const a = await run((tid) => { const { E, store, ago, list } = T; ago(5, { paused: 180000 }); const f = E.finish(), phase = E.run.value.phase; E.complete({ note: '寫完第一段', done: true }); const s = list()[0]; return { m: f.minutes, phase, n: list().length, note: s.note, name: T.L.labelOf(s), spent: store.get(tid).spentMinutes, done: store.get(tid).status, over: E.run.value }; }, id);
    assert.deepEqual(a, { m: 12, phase: 'ask', n: 1, note: '寫完第一段', name: '寫週報', spent: 12, done: 'done', over: null });

    // 不到一分鐘不記；先做五分鐘到了繼續做，還是同一筆
    const b = await run(async () => { const { E, ago, list } = T, before = list().length; E.start({ mode: 'up', title: '試試' }); const none = E.finish().minutes, same = list().length - before; E.start({ mode: 'five', title: '整理書桌' }); ago(5.01); await E.check(); const asked = E.run.value.phase, n1 = list().length; E.goOn(); ago(7); E.finish(); E.complete(); const s = list().find((x) => x.title === '整理書桌'); return { none, same, asked, n1: n1 - before, n2: list().length - before, minutes: s.minutes }; });
    assert.deepEqual(b, { none: 0, same: 0, asked: 'ask', n1: 1, n2: 1, minutes: 12 });

    // 做完四輪是長休息；休息不會變成工時；隔很久才回來，照本來該結束的時刻記
    const c = await run(async () => { const { E, ago, list } = T, before = list().length; E.start({ mode: 'pomo', minutes: 20, rounds: 2, title: '讀書' }); ago(180); await E.check(); const s = list().find((x) => x.title === '讀書'), m = s.minutes, end = new Date(s.endAt) - new Date(s.startAt); E.takeBreak(); const p1 = E.run.value.phase; ago(6); await E.check(); const p2 = E.run.value.phase; E.nextRound(); ago(20.1); await E.check(); E.takeBreak(); const p3 = E.run.value.phase, len = E.run.value.minutes; E.complete(); return { m, end, p1, p2, p3, len, n: list().length - before }; });
    assert.deepEqual(c, { m: 20, end: 1200000, p1: 'break', p2: 'ready', p3: 'long', len: 15, n: 2 });

    // 忘了停：補說幾點停的。問一聲只有自己打開才會問，最多三次
    const d = await run(async () => { const { E, ago, settings, list } = T, R = await import('/chizu/core/remind.mjs'); E.start({ mode: 'track', title: '改稿' }); ago(600); const at = E.run.value.startAt + 95 * 60000, quiet = settings.get('focus.ask', 0), m = E.finish({ at }).minutes; return { quiet, m, over: E.run.value, end: +new Date(list().find((s) => s.title === '改稿').endAt) - at, has: typeof R.addReminders }; });
    assert.equal(d.quiet, 0); assert.equal(d.m, 95); assert.equal(d.over, null); assert.ok(Math.abs(d.end) < 1000);

    // 兩個視窗同時到時間：只記一筆，兩邊看到同一個狀態
    const two = await page.context().newPage(); await load(two); const before = await run(() => T.list().length); await run(() => { T.E.start({ mode: 'pomo', minutes: 25, title: '兩個視窗' }); T.ago(25, { startAt: Date.now() - 25 * 60000 + 900 }); }); await two.waitForFunction(() => T.E.run.value?.title === '兩個視窗');
    await Promise.all([page, two].map((p) => p.waitForFunction(() => T.E.run.value?.phase === 'ask', null, { timeout: 9000 }))); await page.waitForTimeout(500); assert.equal(await run(() => T.list().length) - before, 1); assert.equal(await two.evaluate(() => { T.E.complete({ note: '在這邊收' }); return T.E.run.value; }), null); await page.waitForFunction(() => T.E.run.value === null); assert.deepEqual(page.errors, []);
  });
});

test('畫面：開始、空白鍵暫停、離開頁面看得到、回來收尾；中文句子叫得動', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/focus' }); await page.getByLabel('在做什麼').first().waitFor(); await page.getByPlaceholder(/寫一句/).fill('把很長很長的標題也放進來看看會不會把畫面撐破這樣才知道有沒有處理好'); await page.getByRole('button', { name: '開始', exact: true }).click();
    await page.getByRole('button', { name: '暫停' }).waitFor(); await page.keyboard.press('Space'); await page.getByRole('button', { name: '繼續', exact: true }).waitFor(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await page.keyboard.press('Space');
    await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/today'))); await page.locator('.sh-slot-status button, .sh-slot-status a').first().waitFor(); await page.locator('.sh-slot-status button, .sh-slot-status a').first().click(); await page.getByRole('button', { name: '暫停' }).waitFor();
    const said = await page.evaluate(async () => { const { run: toolRun } = await import('/chizu/modules/focus/tools.mjs'), m = (await import('/chizu/modules/focus/tools.mjs')).match, v = JSON.parse(localStorage.getItem('chizu.focus')); localStorage.setItem('chizu.focus', JSON.stringify({ ...v, startAt: v.startAt - 600000 })); dispatchEvent(new Event('storage')); const stop = await toolRun.stop_focus({ note: '收工' }); return { stop: stop.message, a: m.start_focus('專注 25 分鐘寫報告')?.args, b: m.start_focus('幫我開始番茄鐘')?.args, c: m.start_focus('明天要專心準備考試') }; });
    assert.match(said.stop, /10 分/); assert.equal(said.a.minutes, 25); assert.ok(said.b); assert.equal(said.c, null); assert.deepEqual(page.errors, []);
  });
});
