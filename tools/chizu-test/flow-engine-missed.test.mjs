// 錯過的與時間的比較：用假的時鐘把時間往後撥，看同一次會不會被當成錯過、補做會不會做兩遍。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

/** 假的時鐘：goTo('2026-12-28T07:00:00+08:00') 直接跳過去；重新整理之後接著同一個時間 */
const fakeClock = () => {
  const Real = Date; let skew = Number(localStorage.getItem('t.skew') || 0);
  window.Date = class Date extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + skew); } static now() { return Real.now() + skew; } };
  window.goTo = (iso) => { skew += Real.parse(iso) - Date.now(); localStorage.setItem('t.skew', skew); };
  window.day = (time, date = '2026-12-28') => window.goTo(`${date}T${time}+08:00`);
};
const helpers = async () => {
  const duty = await import('/chizu/flow/engine/duty.mjs'); window.duty = duty;
  /** 跳到那個時刻，讓值班的看一次時間 */
  window.at = async (time, date) => { day(time, date); await duty.sweep(); await wait(30); await duty.sweep(); };
  window.daily = (more = {}, guard) => save([{ id: 'n', type: 't.note', params: { title: '做了' } }], { trigger: { type: 'repeat', every: 'day', time: '07:00', ...(guard && { guard }) }, granted: ['notes.write', 'notes.read', 'tasks.read'], ...more });
  window.done = async (id) => (await F.listRuns({ flowId: id })).filter((r) => r.endedAt).length;
  window.asking = (id) => [...F.live.peek().values()].map((s) => s.peek()).find((r) => r.flowId === id && r.status === 'approval');
  window.late = () => F.missed.peek().map((m) => [m.flowId, m.count]);
};
const lab = (fn) => withEngine(async (kit) => { await kit.page.evaluate(helpers); await fn({ ...kit, again: async () => { await kit.again(); await kit.page.evaluate(helpers); } }); }, { init: fakeClock });

test('跑過、停在等確認的那一次不算錯過；同意做完也不會再列出來', () => lab(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}; await F.startFlows(); await at('06:55:00'); const id = daily({ executionMode: 'approval' }), auto = daily(); for (const x of [id, auto]) await F.setEnabled(x, true);
    await at('07:00:05'); const run = await until(() => asking(id)); await until(() => done(auto)); await at('07:11:05'); out.asking = late(); await at('09:30:00'); out.later = late();
    await F.approve(run.id, 'n', { ok: true }); await until(() => done(id)); await at('09:45:00'); out.after = [late(), await done(id), await done(auto)]; return out;
  });
  assert.deepEqual(r, { asking: [], later: [], after: [[], 1, 1] });
}));

test('真的錯過的：略過不會自己回來，補做只做一遍（連按兩下、之後再打開都一樣）', () => lab(async ({ page, again }) => {
  const ids = await page.evaluate(async () => { day('20:00:00', '2026-12-27'); await F.startFlows(); const a = daily(), b = daily(), c = daily({ executionMode: 'approval' }); for (const x of [a, b, c]) await F.setEnabled(x, true); await at('20:01:00', '2026-12-27'); await store.flush(); day('09:00:00'); return { a, b, c }; });
  await again(); const r = await page.evaluate(async ({ a, b, c }) => {
    const out = {}; await F.startFlows(); await until(() => F.missed.peek().length === 3); out.list = F.missed.peek().map((m) => [m.count, new Date(m.at).toISOString()]);
    await F.skipMissed([{ flowId: a }]); const list = F.missed.peek().filter((m) => m.flowId !== a), [one, two] = await Promise.all([F.runMissed(list), F.runMissed(list)]); out.press = [one.length, two.length]; await until(() => done(b)); await until(() => asking(c));
    await at('09:00:30'); await at('09:12:00'); out.waiting = late(); await F.approve(asking(c).id, 'n', { ok: true }); await until(() => done(c)); await F.runMissed(list); await at('09:30:00'); await wait(200); out.after = [late(), await done(a), await done(b), await done(c)]; await store.flush(); return out;
  }, ids);
  assert.deepEqual(r.list, Array(3).fill([1, '2026-12-27T23:00:00.000Z'])); assert.deepEqual(r.press, [2, 0], '連按兩下只算一次'); assert.deepEqual(r.waiting, []); assert.deepEqual(r.after, [[], 0, 1, 1]);
  // 看到哪裡的記號退回去（當機、別頁剛接手）也一樣；以前記錯的清單打開時會自己改對
  await page.evaluate(async ({ b }) => { await db.kvSet('flow.clock', '2026-12-28T06:59:00+08:00'); await db.kvSet('flow.late', [{ flowId: b, at: '2026-12-27T23:00:00.000Z', count: 3 }]); for (const f of store.all('flow')) store.update(f.id, { lastRun: null }); await store.flush(); }, ids);
  await again(); assert.deepEqual(await page.evaluate(async () => { await F.startFlows(); await at('09:40:00'); return [late(), await db.kvGet('flow.late')]; }), [[], []]);
}));

test('被安靜時段、每天次數、最短間隔擋掉的不是錯過；安靜時段結束只補一次', () => lab(async ({ page, again }) => {
  const ids = await page.evaluate(async () => {
    settings.set('remind.quiet', { on: true, from: '23:00', to: '07:30' }); settings.set('flow.quiet', { on: true, mode: 'hold' }); await F.startFlows(); await at('06:50:00');
    const hold = daily(), hourly = (guard) => save([{ id: 'n', type: 't.note', params: { title: '做了' } }], { trigger: { type: 'schedule', cron: '0 * * * *', guard }, granted: ['notes.write'] }), day1 = hourly({ perDay: 1 }), gap = hourly({ minGapMinutes: 90 }); for (const x of [hold, day1, gap]) await F.setEnabled(x, true);
    await at('07:00:05'); const out = { held: await done(hold) }; await store.flush(); window.out = out; return { hold, day1, gap, held: out.held };
  });
  // 剛被擋下就關掉，過了十幾分鐘才又打開：看到哪裡要記得住
  await page.evaluate(() => day('07:20:00')); await again(); const r = await page.evaluate(async ({ hold, day1, gap }) => {
    const out = {}; await F.startFlows(); await at('07:20:30'); out.quiet = [late(), await done(hold)]; await at('07:30:20'); await until(() => done(hold)); await at('07:45:00'); out.hold = [late(), await done(hold)];
    await at('08:00:05'); await until(async () => (await done(day1)) === 1 && (await done(gap)) >= 1); await at('09:00:05'); await at('09:20:00'); out.guard = [late(), await done(day1), await done(gap)]; return out;
  }, ids);
  assert.equal(ids.held, 0); assert.deepEqual(r.quiet, [[], 0]); assert.deepEqual(r.hold, [[], 1]); assert.deepEqual(r.guard, [[], 1, 1], '七點那次留到七點半做，八點、九點都在九十分鐘內或已經滿一次');
}));

test('有新檔案：從啟用那一刻算起，每條各記各的；停用期間的不補，勾了才補', () => lab(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { blobs } = await import('/chizu/core/blobs.mjs'), put = (n) => blobs.put(new File([n + Math.random()], n + '.txt', { type: 'text/plain' })), out = {}, of = (more) => save([{ id: 'n', type: 't.note', params: { title: '{{trigger.name}}' } }], { trigger: { type: 'file.added', ...more }, granted: ['notes.write', 'files.read'] });
    const look = async (time, id, n) => { await at(time); if (n) await until(async () => (await done(id)) >= n); await wait(250); }, names = async (id) => (await F.listRuns({ flowId: id })).map((x) => x.trigger.data.name).sort();
    await F.startFlows(); await at('10:00:00'); await put('啟用以前'); await wait(5); const a = of(), b = of({ catchUp: true }); await F.setEnabled(a, true); await F.setEnabled(b, true); await put('馬上放'); await look('10:01:00', b, 1); await look('10:01:40', a, 1); out.first = [await names(a), await names(b)];
    for (const x of [a, b]) await F.setEnabled(x, false); await at('10:05:00'); await put('停用時甲'); await put('停用時乙'); const c = of(); await F.setEnabled(c, true); await put('只有丙在聽'); await look('10:06:00', c, 1); await at('11:00:00'); for (const x of [a, b]) await F.setEnabled(x, true); await put('重新啟用後'); await look('11:01:00', b, 4); await look('11:02:00', a, 2);
    out.again = [await names(a), await names(b), await names(c)]; out.kept = (await db.keys('kv')).filter((k) => String(k).startsWith('flow.files:')).length; return out;
  });
  assert.deepEqual(r.first, [['馬上放.txt'], ['馬上放.txt']], '啟用後馬上放進來的就要算；以前的不算');
  assert.deepEqual(r.again[0], ['重新啟用後.txt', '馬上放.txt'].sort()); assert.deepEqual(r.again[1], ['停用時甲.txt', '停用時乙.txt', '只有丙在聽.txt', '重新啟用後.txt', '馬上放.txt'].sort()); assert.deepEqual(r.again[2], ['只有丙在聽.txt', '重新啟用後.txt'].sort()); assert.equal(r.kept, 3);
}));

test('時間的先後：時差、寫法不同也比得對；流程各用各的時區，下次執行放在一起排得對', () => lab(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const early = '2026-12-24T15:00:00+08:00', lateUTC = '2026-12-24T08:00:00.000Z', out = {}; out.compare = [F.compare(early, lateUTC) < 0, F.compare(lateUTC, early) > 0, F.testRule({ left: '{{a}}', op: 'eq', right: '{{b}}' }, { a: early, b: '2026-12-24T07:00:00.000Z' })];
    const next = (timezone, time) => F.nextRuns({ timezone, trigger: { type: 'repeat', every: 'day', time } }, { from: '2026-12-24T00:00:00+08:00', count: 1 })[0], list = [next('America/New_York', '07:00'), next('Asia/Taipei', '18:00'), next('Asia/Tokyo', '09:00')]; out.next = [...list].sort().map((x) => new Date(x).toISOString().slice(11, 16)); out.tz = list.every((x) => x.endsWith('+08:00')); return out;
  });
  assert.deepEqual(r, { compare: [true, true, true], next: ['00:00', '10:00', '12:00'], tz: true });
}));

test('同一秒做完的兩步，撤銷時從最後一步往回退', () => lab(async ({ page }) => {
  const r = await page.evaluate(async () => { const x = await run([{ id: 'a', type: 't.note', params: { title: '原本' } }, { id: 'b', type: 't.rename', dependsOn: ['a'], params: { noteId: '{{a.noteId}}', title: '改過' } }]), back = await F.rollback(x.id), left = store.all('note').length; return [x.status, back.undone, back.kept, left]; });
  assert.deepEqual(r, ['completed', 2, [], 0]);
}));
