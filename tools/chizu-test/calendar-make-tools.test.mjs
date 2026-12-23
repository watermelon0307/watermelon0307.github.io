// 芝芝用的日程工具：十八個名稱都在、沒說清楚就問、撞到不擅自建立、每一步都能復原、重複的要說清楚動哪幾次、沒有模型時聽得懂。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const NAMES = ['create_event', 'create_batch_events', 'get_event', 'update_event', 'delete_event', 'search_events', 'find_free_slots', 'detect_conflicts', 'suggest_schedule', 'reschedule_event', 'set_reminders', 'start_event', 'complete_event', 'cancel_event', 'snooze_event', 'link_event_object', 'sync_calendar', 'undo_event_change'];
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); page.setDefaultTimeout(7000); await page.waitForTimeout(500);
  await page.evaluate(async () => { const [s, t, a, r] = await Promise.all(['core/store', 'core/time', 'core/agenda', 'core/registry'].map((p) => import(`/chizu/${p}.mjs`))); Object.assign(window, { S: s.store, T: t, A: a, R: r }); window.call = async (n, args, answers) => { const asked = []; try { const x = await R.runTool(n, args, { source: 'ai', confirm: async () => true, ...(answers ? { ask: async (q, o) => { asked.push(q); const v = answers.shift(); return typeof v === 'number' ? o[v] : v; } } : null) }); return { ok: true, message: x.message, data: x.data, undoId: x.undoId, asked }; } catch (e) { return { ok: false, message: e.message, asked }; } }; });
  const call = (n, a, answers) => page.evaluate(([x, y, z]) => call(x, y, z), [n, a, answers]), wipe = () => page.evaluate(() => S.tx('清', () => ['event', 'task'].forEach((k) => S.remove(S.all(k).map((o) => o.id))))), count = () => page.evaluate(() => S.all('event').length);

  await test('十八個工具都在：每個都有離線規則，會改資料的都能先預覽', async () => {
    const bad = await page.evaluate((l) => l.map((n) => [n, R.tools.get(n)]).filter(([n, t]) => !t || !t.match || !t.run || (['update', 'delete', 'external'].includes(t.perm) && !t.preview)).map(([n]) => n), NAMES); assert.deepEqual(bad, []);
    const impl = await page.evaluate(async (l) => { const t = await import('/chizu/modules/calendar/tools.mjs'), m = await import('/chizu/modules/calendar/create/match.mjs'), mine = [...R.tools.values()].filter((x) => x.module === 'calendar').map((x) => x.name); return { run: mine.filter((n) => !t.run[n]), match: l.filter((n) => !m.match[n]), preview: mine.filter((n) => R.tools.get(n).preview && !t.preview[n]) }; }, NAMES); assert.deepEqual(impl, { run: [], match: [], preview: [] });
  });
  await test('沒說幾點會問；撞到會問怎麼排；沒有人可以問就不建立，只回建議', async () => {
    await wipe(); const a = await call('create_event', { text: '明天下午讀書' }, [0]); assert.ok(a.ok); assert.match(a.asked[0], /幾點/); assert.equal(await count(), 1);
    const b = await call('create_event', { text: '明天下午讀書' }); assert.equal(b.ok, false); assert.match(b.message, /要幾點/); await wipe(); await call('create_event', { text: '明天下午三點開會一小時' });
    const c = await call('create_event', { text: '明天下午三點半看牙醫' }); assert.equal(c.data.created, false); assert.ok(c.data.suggestions.length > 0); assert.equal(await count(), 1); const d = await call('create_event', { text: '明天下午三點半看牙醫' }, [0]); assert.ok(d.ok); assert.equal(await count(), 2); assert.equal(await page.evaluate(() => A.occurrences(T.addDays(T.today(), 1)).some((x, i, l) => l[i + 1] && l[i + 1].startAt < x.endAt)), false);
  });
  await test('改、換時間、提醒、狀態、延後、刪除都能復原', async () => {
    await wipe(); await call('create_event', { text: '明天下午三點開會一小時' }); const one = () => page.evaluate(() => { const e = S.all('event')[0]; return e && JSON.stringify([e.title, e.startAt, e.location, e.status, e.reminders]); }), first = await one();
    for (const [n, a] of [['update_event', { query: '開會', changes: { title: '週會', location: '三樓' } }], ['reschedule_event', { query: '開會' }], ['set_reminders', { query: '開會', reminders: [{ offsetMinutes: 60 }] }], ['start_event', { query: '開會' }], ['complete_event', { query: '開會' }], ['cancel_event', { query: '開會' }], ['delete_event', { query: '開會' }]]) { const r = await call(n, a); assert.ok(r.ok, `${n}：${r.message}`); assert.notEqual(await one(), first, n); const u = await call('undo_event_change', {}); assert.ok(u.ok, n); assert.equal(await one(), first, n); }
    const z = await call('snooze_event', { query: '開會', minutes: 20 }); assert.match(z.message, /時間沒有改/); assert.equal(await one(), first);
  });
  await test('重複的日程不說清楚動哪幾次就不動；名稱有好幾個時會問', async () => {
    await wipe(); await call('create_event', { text: '每天晚上七點跑步半小時' }); const r = await call('delete_event', { query: '跑步' }); assert.equal(r.ok, false); assert.match(r.message, /哪幾次/); const days = () => page.evaluate(() => A.occurrences(T.today(), T.addDays(T.today(), 3)).map((o) => o.originalDate)), was = await days(), q = await call('delete_event', { query: '跑步' }, [0]); assert.ok(q.ok); assert.equal(await count(), 1);
    const ahead = await page.evaluate((l) => l.filter((d) => d > T.today() || new Date().getHours() < 19), was); assert.deepEqual(await days(), was.filter((d) => d !== ahead[0]), '拿掉的是接下來那一次');
    await call('create_event', { title: '開會', startAt: await page.evaluate(() => T.atISO(T.addDays(T.today(), 4), '09:00')) }); await call('create_event', { title: '開會前準備', startAt: await page.evaluate(() => T.atISO(T.addDays(T.today(), 4), '08:00')) }); assert.ok((await call('get_event', { query: '開會' })).ok); const m = await call('get_event', { query: '會' }); assert.equal(m.ok, false); assert.match(m.message, /有 2 個符合/);
  });
  await test('重複的日程只說名稱時，動的是接下來那一次，不是最遠的那一次', async () => {
    await wipe(); await page.evaluate(() => R.runTool('create_event', { title: '日文會話', startAt: T.atISO(T.addDays(T.today(), -8), '10:00'), endAt: T.atISO(T.addDays(T.today(), -8), '11:00'), recurrence: { freq: 'weekly', interval: 1 } }, { source: 'user', quiet: true }));
    const near = await page.evaluate(async () => { const { match } = await import('/chizu/modules/calendar/create/match.mjs'), { nlContext } = await import('/chizu/ai/rules.mjs'), c = nlContext(), next = T.addDays(T.today(), 6); return { next, last: T.addDays(T.today(), -1), move: match.reschedule_event('把日文會話改到下午五點', c).args, ask: match.get_event('日文會話在哪裡', c).args, done: match.complete_event('日文會話上完了', c).args }; });
    assert.equal(near.move.date, near.next); assert.ok(near.move.startAt.startsWith(near.next)); assert.equal(near.ask.date, near.next); assert.equal(near.done.date, near.last);
    const r = await call('reschedule_event', { query: '日文會話', startAt: `${near.next}T17:00`, scope: 'one' }); assert.ok(r.ok, r.message); assert.ok(await page.evaluate((d) => A.occurrences(d).some((o) => o.event.title === '日文會話' && new Date(o.startAt).getHours() === 17), near.next));
  });
  await test('空檔、撞到、排程、往回排、批量改期', async () => {
    await wipe(); const day = await page.evaluate(() => T.addDays(T.today(), 1)); await call('create_event', { title: '上班', startAt: `${day}T09:00`, endAt: `${day}T18:00` }); const f = await call('find_free_slots', { durationMinutes: 60, from: day, to: day }); assert.ok(f.data.every((s) => s.endAt <= f.data[0].startAt.slice(0, 11) + '09:00:00' + f.data[0].startAt.slice(19) || s.startAt.slice(11, 16) >= '18:00')); assert.ok(f.data.length);
    const c = await call('detect_conflicts', { startAt: `${day}T10:00`, endAt: `${day}T11:00` }); assert.equal(c.data.conflicts[0].title, '上班'); const s = await call('suggest_schedule', { items: [{ title: '企劃書', minutes: 360 }], days: 10 }); assert.equal(s.data.length, 3); assert.equal(await count(), 1);
    const b = await call('plan_backward', { title: '期末報告', deadline: await page.evaluate(() => T.addDays(T.today(), 10)) }); assert.ok(b.ok); assert.ok((await count()) > 3); const before = await page.evaluate(() => S.all('event').map((e) => e.startAt).join()); assert.ok((await call('shift_events', { query: '期末報告', days: 1 })).ok); assert.notEqual(await page.evaluate(() => S.all('event').map((e) => e.startAt).join()), before); await call('undo_event_change', {}); assert.equal(await page.evaluate(() => S.all('event').map((e) => e.startAt).join()), before);
  });
  await test('沒有模型時，這些話會找到對的工具', async () => {
    await wipe(); await call('create_event', { text: '明天下午三點看牙醫' }); await call('create_event', { text: '後天晚上七點日文複習' });
    const got = await page.evaluate(async (list) => { const { match } = await import('/chizu/modules/calendar/create/match.mjs'), out = []; for (const [t] of list) { const hits = []; for (const [n, f] of Object.entries(match)) { const m = await f(t, { now: T.nowISO() }); if (m && m.score >= 0.45) hits.push([n, m.score]); } out.push([t, hits.sort((a, b) => b[1] - a[1])[0]?.[0] || null]); } return out; }, [['每週三安排一小時複習日文，如果有其他行程就幫我找另一個空閒時段，週末不要安排。'], ['把牙醫改到後天下午五點'], ['取消牙醫'], ['刪掉日文複習'], ['日文複習延後一天'], ['這週有什麼行程'], ['明天下午有空嗎'], ['同步我的日曆'], ['牙醫的地點改成仁愛路'], ['牙醫的提醒改成提前一小時'], ['牙醫在哪裡？'], ['今天天氣真好']]);
    assert.deepEqual(got.map((x) => x[1]), ['create_event', 'reschedule_event', 'cancel_event', 'delete_event', 'reschedule_event', 'search_events', 'find_free_slots', 'sync_calendar', 'update_event', 'set_reminders', 'get_event', null]);
    const f = await page.evaluate(async () => { const { readText } = await import('/chizu/modules/calendar/create/draft.mjs'), x = readText('每週三安排一小時複習日文，如果有其他行程就幫我找另一個空閒時段，週末不要安排。').forms[0]; return [x.title, x.conflict, x.length, x.constraints?.avoidWeekdays]; }); assert.deepEqual(f, ['複習日文', 'find_free', 60, [6, 7]]);
  });
  assert.deepEqual(page.errors.filter((e) => !/mascot|404 \(Not Found\)/.test(e)), []);
});
