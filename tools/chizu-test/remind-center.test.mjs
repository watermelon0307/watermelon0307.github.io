// 提醒中心：鬧鐘哪天響、提醒怎麼分組、安靜到什麼時候；瀏覽器裡：安靜時只有急的會響、收著的事後一次說、這次不要、延後、鬧鐘真的響起來。
import test from 'node:test';
import assert from 'node:assert/strict';
import { alarmReminders, daysText, groupsOf, nextRing, ringsIn, sayTime, soonText, tillText } from '../../chizu/modules/remind/logic.mjs';
import { spanOf } from '../../chizu/modules/remind/quiet.mjs';
import { icsOf } from '../../chizu/modules/remind/export.mjs';
import { ymd, hm, addDays, weekday } from '../../chizu/core/time.mjs';
import { withBrowser } from './browser.mjs';

const T = new Date(2026, 11, 24, 10, 0), say = (t) => `${ymd(new Date(t))} ${hm(new Date(t))}`, on = (d, h, m = 0) => +new Date(2026, 11, d, h, m);   // 2026-12-24 是週四
test('鬧鐘：重複的照星期幾，只響一次的過了就算關著', () => {
  const work = { id: 'a', time: '06:30', days: [1, 2, 3, 4, 5], on: true }, once = { id: 'b', time: '05:40', days: [], date: '2026-12-27', on: true };
  assert.deepEqual(ringsIn(work, on(24, 10), on(29, 7)).map((r) => r.date), ['2026-12-25', '2026-12-28', '2026-12-29']);
  assert.equal(nextRing(work, +T).date, '2026-12-25'); assert.equal(nextRing(once, +T).date, '2026-12-27'); assert.equal(nextRing(once, on(27, 6)), null); assert.equal(nextRing({ ...work, on: false }, +T), null);
  assert.equal(nextRing(work, +T, (k) => k === 'alarm:a:2026-12-25').date, '2026-12-28', '這次不要：跳到下一次');
  assert.deepEqual([[1, 2, 3, 4, 5], [6, 7], [1, 3, 5], [2], [1, 2, 3, 4, 5, 6, 7], []].map(daysText), ['平日', '週末', '每週一、三、五', '每週二', '每天', '']);
  assert.deepEqual(['06:30', '00:15', '12:05', '15:00', '22:30'].map(sayTime), ['早上 6:30', '凌晨 12:15', '中午 12:05', '下午 3:00', '晚上 10:30']);
  assert.deepEqual([soonText(+T + 35 * 6e4, +T), soonText(+T + 18.4 * 36e5, +T), soonText(+T + 50 * 36e5, +T)], ['35 分鐘後', '18 小時後', '2 天後']);
});
test('給提醒系統的：固定的 key、一定會響；錯過很久的照實說沒有響', () => {
  const now = new Date(), a = { id: 'x', title: '起床', time: hm(now), days: [weekday(ymd(now))], on: true, snooze: 5 }, [r] = alarmReminders([a], { from: +now - 6e4, to: +now }, null);
  assert.deepEqual([r.key, r.urgent, r.channel, r.actions[0].label], [`alarm:x:${ymd(now)}`, true, 'alarm', '5 分鐘後再響']);
  const y = addDays(ymd(now), -1), [old] = alarmReminders([{ id: 'y', time: '07:00', days: [], date: y, on: true }], { from: +now - 3 * 864e5, to: +now }, null); assert.match(old.body, /沒有響/); assert.equal(old.actions, undefined);
  assert.deepEqual(alarmReminders([{ ...a, on: false }], { from: +now - 6e4, to: +now }, null), []);
});
test('分組：今天、明天、這七天；同一場日程和一天好幾次的收成一列', () => {
  const R = (source, title, t, more) => ({ source, title, t, key: source + title + t, ...more }), list = [R('health', '喝口水吧', on(24, 11)), R('calendar', '複習', on(24, 15, 30), { event: 'e1' }), R('calendar', '「複習」開始了嗎？', on(24, 16), { event: 'e1' }), R('health', '喝口水吧', on(24, 13)), R('health', '喝口水吧', on(24, 17)), R('tasks', '交報告', on(25, 9)), R('later', '繳費', on(28, 9), { again: { from: 'ledger' } })], g = groupsOf(list, +T);
  assert.deepEqual(g.map((x) => [x.title, x.rows.map((r) => [r.title, r.rest?.length || 0])]), [['今天', [['喝口水吧', 2], ['複習', 1]]], ['明天', [['交報告', 0]]], ['這七天', [['繳費', 0]]]]);
});
test('安靜到什麼時候', () => {
  const till = (s) => say(spanOf(s, T).until), from = (s) => { const f = spanOf(s, T).from; return f && say(f); };
  assert.equal(till('今天'), '2026-12-25 07:30'); assert.equal(till(''), '2026-12-25 07:30'); assert.equal(till('這兩天'), '2026-12-26 07:30'); assert.equal(till('這三天'), '2026-12-27 07:30'); assert.equal(till('兩小時'), '2026-12-24 12:00'); assert.equal(till('一個半小時'), '2026-12-24 11:30'); assert.equal(till('30 分鐘'), '2026-12-24 10:30');
  assert.equal(till('到下午三點'), '2026-12-24 15:00'); assert.equal(till('到明天中午'), '2026-12-25 12:00'); assert.equal(till('到明天'), '2026-12-25 07:30'); assert.equal(till('到明天都'), '2026-12-26 07:30');
  assert.deepEqual([from('週末'), till('週末')], ['2026-12-26 00:00', '2026-12-28 07:30']); assert.deepEqual([from('明天'), till('明天')], ['2026-12-25 00:00', '2026-12-26 07:30']); assert.equal(till('這週'), '2026-12-28 07:30');
  assert.equal(say(spanOf('', new Date(2026, 11, 24, 2, 0)).until), '2026-12-24 07:30', '半夜說的，是等一下天亮');
  assert.equal(tillText(on(26, 7, 30), +T), '到 12/26 早上 7:30'); assert.equal(tillText(on(25, 7, 30), +T), '到明天早上 7:30'); assert.equal(tillText(on(24, 15), +T), '到下午 3:00');
});
test('存成行事曆檔：重複的每週響、時間到就提醒，關著的不放', () => {
  const { count, text } = icsOf({ alarms: [{ id: 'a', title: '起床', time: '06:30', days: [1, 2, 3, 4, 5], on: true }, { id: 'b', time: '05:00', days: [], date: '2020-01-01', on: true }, { id: 'c', time: '05:00', days: [6], on: false }], reminders: [{ key: 'task:1#start', title: '交報告', t: Date.now() + 36e5 }] });
  assert.equal(count, 2); assert.match(text, /RRULE:FREQ=WEEKLY;[^\r]*BYDAY=MO,TU,WE,TH,FR/); assert.equal(text.match(/BEGIN:VALARM/g).length, 2); assert.match(text, /TRIGGER[^:]*:-?P(?:T0[MS]|0D|T0H)?/); assert.match(text, /SUMMARY:起床/);
});

test('在芝芝裡', { timeout: 170000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/remind' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 }); await page.getByRole('heading', { name: '提醒中心' }).waitFor();
    const now = () => page.evaluate(async () => (await import('/chizu/core/remind.mjs')).alerts.peek().map((a) => [a.title, (a.list || []).map((x) => x.title)]));
    // 放三件剛到時間的：平常的、急的、標成重要的待辦
    await page.evaluate(async () => {
      const [R, { store }, { settings }] = await Promise.all([import('/chizu/core/remind.mjs'), import('/chizu/core/store.mjs'), import('/chizu/core/settings.mjs')]); window.R = R; window.S = store; window.settings_ = settings; settings.set('remind.quiet', { on: false, from: '23:00', to: '07:30' });
      const big = store.create('task', { title: '重要的待辦', priority: 'critical' }), t = () => window.at; window.at = Date.now(); 
      R.addReminders('trial', ({ from, to }) => [{ key: 'p' + t(), at: t(), title: '平常的事' }, { key: 'u' + t(), at: t(), title: '急的事', urgent: true }, { key: 'c' + t(), at: t(), title: '重要的事', open: '#/tasks/' + big.id }, { key: 'later' + t(), at: t() + 36e5, title: '一小時後的事' }].filter((r) => r.at >= from && r.at <= to));
      R.pause(Date.now() + 36e5); await R.checkReminders();
    });
    await t.test('安靜的時候只有急的和標成重要的會響；恢復以後，收著的說一次', async () => {
      await page.waitForFunction(() => window.R.alerts.value.length > 0); assert.deepEqual((await now()).map((x) => x[0]).sort(), ['急的事', '重要的事'].sort());
      await page.evaluate(() => { window.R.alerts.value = []; }); await page.getByText('安靜到').first().waitFor(); await page.getByRole('button', { name: '恢復' }).click(); await page.waitForFunction(() => window.R.alerts.value.some((a) => a.title === '平常的事'));
      assert.equal(await page.evaluate(() => window.settings_.peek('remind.pause')), undefined); await page.getByText('時間到了會提醒你').waitFor();
    });
    await t.test('收著的不只一件、又過了很久：合成一張「安靜的時候有 N 個提醒」', async () => {
      await page.evaluate(async () => { window.R.alerts.value = []; const n = Date.now(); window.at = n - 40 * 6e4; window.R.addReminders('trial2', ({ from, to }) => [1, 2].map((i) => ({ key: 'q' + i + n, at: n - i * 20 * 6e4, title: '積著 ' + i })).filter((r) => r.at >= from && r.at <= to)); window.settings_.set('remind.pause', { from: n - 6e6, until: n - 1000 }); await window.R.checkReminders(); });
      await page.waitForFunction(() => window.R.alerts.value.some((a) => a.list)); const [title, list] = (await now()).find((x) => x[1].length); assert.match(title, /^安靜的時候有 \d 個提醒$/); assert.ok(list.includes('積著 1') && list.includes('積著 2')); assert.equal(await page.evaluate(() => window.settings_.peek('remind.pause')), undefined);
    });
    await t.test('這次不要、延後、復原', async () => {
      const see = () => page.evaluate(async () => (await window.R.coming(2)).filter((r) => r.title === '一小時後的事').map((r) => [r.key.split('~')[0].slice(0, 5), Math.round((r.t - window.at) / 6e4)]));
      await page.evaluate(() => { window.at = Date.now(); window.R.alerts.value = []; }); assert.deepEqual(await see(), [['later', 60]]);
      await page.evaluate(async () => { const r = (await window.R.coming(2)).find((x) => x.title === '一小時後的事'); window.undo_ = window.R.skip(r); }); assert.deepEqual(await see(), []); await page.evaluate(() => window.undo_()); assert.deepEqual(await see(), [['later', 60]]);
      await page.evaluate(async () => { const r = (await window.R.coming(2)).find((x) => x.title === '一小時後的事'); window.undo_ = window.R.laterAt(r, r.t + 30 * 6e4); }); assert.deepEqual(await see(), [['later', 90]], '原本那次不響，改到半小時後'); await page.evaluate(() => window.undo_()); assert.deepEqual(await see(), [['later', 60]]);
    });
    await t.test('畫面：新增、關掉、這次不要', async () => {
      await page.evaluate(async () => { window.at = 0; await window.R.checkReminders(); window.R.alerts.value = []; });       // 前面試的提醒卡會蓋住右邊的按鈕
      await page.getByRole('button', { name: '新增鬧鐘' }).first().click(); await page.getByRole('button', { name: '平日' }).click(); await page.getByPlaceholder(/起床/).fill('趕車'); await page.getByRole('button', { name: '設好鬧鐘' }).click();
      const row = page.locator('.rm-a', { hasText: '趕車' }); await row.waitFor(); assert.match(await row.innerText(), /07:00[\s\S]*趕車[\s\S]*平日・.+後響/);
      await row.getByRole('button', { name: /更多/ }).click(); await page.getByText(/這次不要響/).click(); await page.waitForFunction(() => /這次不響/.test(document.querySelector('.rm-a')?.innerText || ''));
      await row.getByRole('switch').click(); await page.waitForFunction(() => document.querySelector('.rm-a [role=switch]')?.getAttribute('aria-checked') === 'false'); assert.equal(await page.evaluate(() => window.S.all('alarm')[0].on), false);
    });
    await t.test('時間到真的響：佔滿整個畫面、可以等一下再響，安靜的時候也照響', async () => {
      await page.evaluate(async () => { const T = await import('/chizu/core/time.mjs'), n = new Date(); window.R.alerts.value = []; window.R.pause(Date.now() + 36e5); window.S.create('alarm', { title: '測試鬧鐘', time: T.hm(n), days: [], date: T.today(), on: true, sound: 'wood', snooze: 5 }); await window.R.checkReminders(); });
      const ring = page.locator('.rm-ring'); await ring.getByRole('heading', { name: '測試鬧鐘' }).waitFor(); assert.equal(await page.locator('.sh-al').count(), 0, '不要又疊一張提醒卡');
      await ring.getByRole('button', { name: '5 分鐘後再響' }).click(); await ring.waitFor({ state: 'detached' });
      const next = await page.evaluate(async () => (await window.R.coming(1)).filter((r) => r.title === '測試鬧鐘').map((r) => [r.urgent, Math.round((r.t - Date.now()) / 6e4)])); assert.deepEqual(next, [[true, 5]]);
    });
    await t.test('用說的：設鬧鐘、看提醒、暫停', async () => {
      const r = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), run = async (n, a) => (await runTool(n, a, { source: 'user', confirm: () => true })).message; return [await run('set_alarm', { time: '06:30', days: [1, 2, 3, 4, 5], title: '起床' }), await run('list_alarms', {}), await (window.at = Date.now() + 36e5, await run('list_reminders', {})), await run('pause_reminders', { until: '這兩天' }), await run('pause_reminders', { off: true })]; });
      assert.match(r[0], /平日早上 6:30「起床」.+芝芝開著才會響/); assert.match(r[1], /下一個鬧鐘是/); assert.match(r[2], /這七天有 \d+ 個提醒/); assert.match(r[3], /安靜到 \d+\/\d+ 早上/); assert.match(r[4], /提醒恢復了/);
    });
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});
