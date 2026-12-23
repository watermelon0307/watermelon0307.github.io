// 會議：在真的瀏覽器裡走一遍。開會、記下、投票、提問、結束、變成待辦、約下次；從日曆帶進來。
// 時限留得長，是因為全機的瀏覽器要排隊；測試本身每條十秒左右
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const bad = (page) => page.errors.filter((e) => !/404|Failed to load|沒有載入/.test(e));
const meet = (page, id) => page.evaluate((x) => import('/chizu/core/store.mjs').then(({ store }) => JSON.parse(JSON.stringify(store.peek(x)))), id), idOf = async (page) => (await page.evaluate(() => location.hash)).split('/')[2].split('?')[0];
const say = async (page, kind, text) => { await page.click(`.mt-cap-k button:has-text("${kind}")`); await page.fill('.mt-cap-in input', text); await page.keyboard.press('Enter'); await page.waitForTimeout(80); };

test('手機：建立 → 開會 → 記下 → 投票 → 提問 → 結束 → 待辦與筆記', { timeout: 180000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/meeting/new' }); await page.waitForSelector('.mt-form');
  await page.fill('[aria-label="名稱"]', '春季活動'); await page.fill('[aria-label="加參加的人"]', '小美、阿哲'); await page.keyboard.press('Enter'); await page.click('.cz-opts >> text=做決定'); await page.click('text=建立'); await page.waitForSelector('.mt-ag');
  const id = await idOf(page); let m = await meet(page, id); assert.equal(m.people.length, 2); assert.equal(m.agenda.length, 4); assert.equal(m.state, 'plan');
  // 日曆上只多一筆，而且就是這場會議的時間
  const ev = await page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('event').map((e) => ({ id: e.id, title: e.title, startAt: e.startAt, people: e.participants?.length })))); assert.deepEqual([ev.length, ev[0].title, ev[0].people, ev[0].id], [1, '春季活動', 2, m.eventKey]);
  await page.fill('[aria-label="加一項議程"]', '合照 3分 @阿哲'); await page.keyboard.press('Enter'); await page.waitForTimeout(80); m = await meet(page, id); assert.deepEqual([m.agenda[4].title, m.agenda[4].minutes, m.agenda[4].who], ['合照', 3, '阿哲']);
  await page.click('text=開始開會'); await page.waitForSelector('.mt-clock'); await page.waitForFunction(() => /4:5\d還剩/.test(document.querySelector('.mt-clock').textContent));
  await say(page, '筆記', '三樓下午有人用'); await say(page, '決定', '辦在四月十二日'); await page.fill('.mt-why-in input', '避開連假'); await page.keyboard.press('Enter'); await say(page, '要做的事', '小美 週五前 訂場地'); await say(page, '要做的事', '我來寫公告');
  await page.click('text=談完了，下一項'); await page.waitForTimeout(80); m = await meet(page, id); assert.equal(m.entries.length, 4); assert.equal(m.entries[1].why, '避開連假'); assert.equal(m.entries[2].who, '小美'); assert.match(m.entries[2].due, /^\d{4}-\d\d-\d\d$/); assert.ok(m.agenda[0].done && m.agenda[0].spent > 900); assert.equal(m.clock.item, m.agenda[1].id);
  // 重新整理：時鐘接著走，不會從頭來
  await page.evaluate(() => import('/chizu/core/store.mjs').then((s) => s.flush())); await page.reload(); await page.waitForSelector('.mt-clock'); assert.equal(await page.textContent('.mt-topic'), '有哪些做法');
  // 投票：看不到票數分布，結束才開票
  await page.click('.mt-work .cz-seg >> text=投票'); await page.click('text=新的投票'); await page.fill('[aria-label="要投什麼"]', '要不要收費'); await page.click('text=開始投票'); await page.waitForSelector('.mt-picks');
  for (const o of ['贊成', '贊成', '反對']) { await page.click(`.mt-picks >> text=${o}`); await page.click('text=投這個'); await page.waitForTimeout(60); assert.ok(!/2 票/.test(await page.textContent('.mt-pass'))); if (o !== '反對') await page.click('text=交給下一位'); }
  await page.click('text=大家都投了，開票'); await page.waitForSelector('.mt-bars'); m = await meet(page, id); assert.equal(m.polls[0].open, false); assert.equal(m.polls[0].votes.length, 3); assert.ok(m.polls[0].votes.every((v) => Object.keys(v).join() === 'o,k'), '票上沒有名字');
  await page.click('.mt-work .cz-seg >> text=提問'); await page.click('text=寫一個問題'); await page.fill('[aria-label="想問什麼"]', '為什麼每次都是我們'); await page.click('text=送出'); await page.click('text=寫完了'); m = await meet(page, id); assert.deepEqual(Object.keys(m.asks[0]).sort(), ['done', 'id', 'text'], '問題上沒有名字也沒有時間'); assert.deepEqual(await overflow(page), []);
  await page.click('.cz-ph-a [aria-label="更多"]'); await page.click('text=結束會議'); await page.click('.cz-ask footer button:has-text("結束")'); await page.waitForSelector('text=整理紀要');
  // 整理：沒有 AI 也能做，而且是先看過才存
  await page.click('text=整理紀要'); await page.waitForSelector('.mt-recap'); assert.match(await page.textContent('.mt-recap'), /沒有接 AI/); m = await meet(page, id); assert.equal(m.minutes, undefined, '還沒按存，會議裡不會有'); await page.fill('[aria-label="重點"]', '四月十二日辦，場地小美訂。'); await page.click('text=存進紀要'); await page.waitForTimeout(150);
  await page.click('text=2 件都加進待辦'); await page.waitForTimeout(150); const tasks = await page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('task').map((t) => ({ title: t.title, status: t.status, who: t.assignee || '', due: !!t.due })))); assert.deepEqual(tasks.sort((a, b) => a.title.localeCompare(b.title)), [{ title: '寫公告', status: 'todo', who: '', due: false }, { title: '訂場地', status: 'waiting', who: '小美', due: true }].sort((a, b) => a.title.localeCompare(b.title)));
  await page.click('text=寄給大家'); await page.waitForSelector('[aria-label="內容"]'); const letter = await page.inputValue('[aria-label="內容"]'); assert.match(letter, /辦在四月十二日\n　原因：避開連假/); assert.match(letter, /小美：訂場地/); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  await page.click('text=放進筆記'); await page.waitForTimeout(400); const n = await page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('note').map((x) => [x.type, x.title, x.info?.people]))); assert.deepEqual(n, [['meeting', '春季活動的紀錄', '小美、阿哲']]);
  assert.deepEqual(bad(page), []);
}));

test('從日曆一按帶進來：不會變兩份，改時間兩邊一起動；固定的會直接約下一次', { timeout: 180000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/meeting' }); await page.waitForSelector('.cz-page h1');
  await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), t = await import('/chizu/core/time.mjs'), d = t.addDays(t.today(), 1); store.create('event', { title: '產品週會', startAt: t.atISO(d, '10:00'), endAt: t.atISO(d, '11:00'), timezone: t.localTz(), category: 'work', location: '二樓', participants: [{ name: '小美', email: 'mei@example.com' }], checklist: [{ id: 'k', title: '帶報表', completed: false }], props: { agenda: '進度 20分\n卡住的地方 15分' }, recurrence: { freq: 'weekly', interval: 1, byWeekday: [t.weekday(d)] }, exceptionDates: [], links: [] }); store.create('event', { title: '小美生日聚會', startAt: t.atISO(d, '18:00'), endAt: t.atISO(d, '20:00'), timezone: t.localTz(), category: 'life', participants: [{ name: '小美' }], links: [] }); });
  await page.waitForSelector('.mt-up'); assert.equal(await page.locator('.mt-up').count(), 1, '聚會不是會議'); await page.click('.mt-up >> text=準備'); await page.waitForSelector('.mt-ag-i'); const id = await idOf(page); let m = await meet(page, id);
  assert.deepEqual([m.title, m.agenda.map((a) => [a.title, a.minutes]), m.prep[0].text, m.people[0].email, m.place], ['產品週會', [['進度', 20], ['卡住的地方', 15]], '帶報表', 'mei@example.com', '二樓']);
  await page.evaluate(() => import('/chizu/core/router.mjs').then((r) => r.go('#/meeting'))); await page.waitForSelector('.mt-ups'); assert.equal(await page.locator('.mt-up').count(), 1); assert.equal(await page.locator('.mt-up.is-cal').count(), 0, '帶進來之後不會再列一次');
  const moved = await page.evaluate(async (x) => { const { store } = await import('/chizu/core/store.mjs'), d = await import('/chizu/modules/meeting/data.mjs'), t = await import('/chizu/core/time.mjs'), day = t.addDays(t.today(), 1); d.setWhen(store.peek(x), d.span(day, '15:00', 30)); const o = d.occOf(store.peek(x)); return [t.timeOf(o.startAt), t.timeOf(o.endAt), store.all('event').length]; }, id); assert.deepEqual(moved.slice(0, 2), ['15:00', '15:30']);
  const next = await page.evaluate(async (x) => { const { store } = await import('/chizu/core/store.mjs'), d = await import('/chizu/modules/meeting/data.mjs'), t = await import('/chizu/core/time.mjs'); d.startMeeting(x); d.endMeeting(x); await (await import('/chizu/core/router.mjs')).go('#/meeting/' + x); return t.addDays(t.today(), 8); }, id); await page.waitForSelector('text=約下一次'); await page.click('text=約下一次'); await page.waitForTimeout(300);
  m = await meet(page, id); const n = await meet(page, m.nextId); assert.equal(n.prevId, id); assert.equal(n.startAt.slice(0, 10), next, '固定的會，下一次就是下星期'); assert.equal(n.agenda[0].title, '上次說好的事'); assert.deepEqual(bad(page), []);
}));

test('工具：開始、加議程、決定、要做的事、紀要', { timeout: 180000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('.cz-page');
  const r = await page.evaluate(async () => {
    const { runTool } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), run = (n, a) => runTool(n, a, { source: 'user' }).catch((e) => ({ error: e.message })), out = [];
    out.push(await run('record_decision', { text: '先試一個月' })); out.push(await run('start_meeting', { title: '讀書會討論', agenda: [{ title: '選書', minutes: 10 }] })); out.push(await run('start_meeting', { title: '另一場' })); out.push(await run('add_agenda', { items: [{ title: '分工', minutes: 5 }] })); out.push(await run('record_decision', { text: '先試一個月', why: '怕太趕' })); out.push(await run('add_action_item', { title: '小美 明天 借場地', task: true })); out.push(await run('meeting_summary', {})); out.push(await run('start_meeting', { title: '下週檢討', date: '2099-02-31' })); out.push(await run('start_meeting', { title: '下週檢討', date: '2099-02-03', start: '14:00', minutes: 30 }));
    const { plan } = await import('/chizu/ai/rules.mjs'), typed = []; for (const t of ['加議程：預算 15分', '決定辦在三樓，因為有投影機', '行動事項：小美 週五前 報價單', '明天三點開會']) typed.push((await plan(t))[0]?.tool.name);
    return { typed, out: out.map((x) => x?.error || x?.result?.message || x?.message), n: store.all('meeting').length, tasks: store.all('task').map((t) => t.title), ev: store.all('event').map((e) => e.title) };
  });
  assert.deepEqual(r.typed.slice(0, 3), ['add_agenda', 'record_decision', 'add_action_item'], '打字說的也會走到會議的工具'); assert.notEqual(r.typed[3], 'start_meeting', '有說時間的是排行程，不是現在就開');
  assert.match(r.out[0], /還沒有會議/); assert.match(r.out[1], /先談「選書」/); assert.match(r.out[2], /正在開/, '有會在開就不再開一場'); assert.match(r.out[3], /1 項/); assert.match(r.out[4], /決定和原因/); assert.match(r.out[5], /小美要借場地（明天前）/); assert.match(r.out[6], /先試一個月/); assert.match(r.out[7], /沒有「2099-02-31」/); assert.match(r.out[8], /排好了/); assert.equal(r.n, 2); assert.deepEqual(r.tasks, ['借場地']); assert.deepEqual(r.ev, ['下週檢討']); assert.deepEqual(bad(page), []);
}));
