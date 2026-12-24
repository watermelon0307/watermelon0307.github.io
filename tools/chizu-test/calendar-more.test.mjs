// 日程：暫定不算撞期、路上的時間、可以挪的範圍、提醒卡、回顧、相關筆記、公式、做得完、作品日期、加一組人、提醒設定的說明。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/calendar' }); page.setDefaultTimeout(8000); await page.waitForTimeout(500);
  await page.evaluate(async () => {
    const m = await Promise.all(Object.entries({ S: 'core/store', T: 'core/time', A: 'core/agenda', U: 'core/ui', R: 'core/registry', SET: 'core/settings', O: 'modules/calendar/open', CK: 'modules/calendar/plan/check', RM: 'modules/calendar/extras/remind', CR: 'core/remind', PK: 'modules/calendar/extras/pack' }).map(async ([k, p]) => [k, await import(`/chizu/${p}.mjs`)])); Object.assign(window, Object.fromEntries(m)); window.S = S.store; window.SET = SET.settings; await R.moreReady();
    window.at = (n, t) => T.atISO(T.addDays(T.today(), n), t); window.day = (n) => T.addDays(T.today(), n); window.ev = (title, n, a, b, x = {}) => S.create('event', { title, startAt: at(n, a), endAt: at(n, b), ...x }); window.tool = async (name, args) => { const r = await R.tools.get(name).run(args, {}); return typeof r === 'string' ? { message: r } : r; };
  });
  const wipe = () => page.evaluate(async () => { U.closeAll(); S.tx('清', () => ['event', 'task', 'note', 'project', 'person', 'vidplan', 'flow'].forEach((k) => S.remove(S.all(k).map((o) => o.id)))); CR.alerts.value = []; await new Promise((r) => setTimeout(r, 250)); }), go = async (hash, ms = 500) => { await page.evaluate((h) => { U.closeAll(); location.hash = h; }, hash); await page.waitForTimeout(ms); }, button = (name) => page.getByRole('button', { name }).first();

  await test('暫定的日程：不算撞到、不佔空檔，還是說得出那裡有一件可能的事', async () => {
    await wipe(); const r = await page.evaluate(async () => { ev('也許去看展', 1, '09:00', '20:00', { flexibility: 'tentative' }); const c = CK.clashOf({ startAt: at(1, '10:00'), endAt: at(1, '11:00') }), free = await tool('find_free_slots', { from: day(1), to: day(1), durationMinutes: 60 }), list = await tool('detect_conflicts', { startAt: at(1, '10:00'), endAt: at(1, '11:00') }); ev('真的有約', 1, '10:00', '11:00'); return { hits: c.hits.length, maybe: c.maybe.map((x) => x.title || x.event?.title), free: JSON.stringify(free.data || free.message), list: list.message, real: CK.clashOf({ startAt: at(1, '10:00'), endAt: at(1, '11:00') }).hits.length }; });
    assert.equal(r.hits, 0); assert.deepEqual(r.maybe, ['也許去看展']); assert.match(r.free, /T(?:09|10|11|12|13|14):/, '白天也找得到空檔'); assert.doesNotMatch(r.list, /重疊/); assert.equal(r.real, 1, '真的有約照樣算');
  });

  await test('連著兩件、地點不同：日檢視說來不及，按一下就能往後挪；線上、同地點、沒寫、關掉的都不算', async () => {
    await wipe(); await page.evaluate(() => { SET.set('cal.road', 30); ev('台北開會', 1, '13:00', '14:00', { location: '台北' }); ev('台中看場地', 1, '14:10', '15:00', { location: '台中', travelMinutes: 40 }); }); await go(`#/calendar/${await page.evaluate(() => day(1))}?v=day`);
    const road = page.locator('.cv-road'); await road.waitFor(); assert.match(await road.innerText(), /路上要 40 分.*只有 10 分/); assert.match((await page.evaluate(() => tool('detect_conflicts', { from: day(1), to: day(1) }))).message, /路上|來不及/);
    const c = await page.evaluate(() => CK.clashOf({ startAt: at(1, '15:05'), endAt: at(1, '16:00'), location: '高雄' }).road); assert.ok(c?.need, '新增表單也看得出來');
    await road.click(); await page.getByRole('menuitem', { name: /往後挪到 14:4/ }).click(); await page.waitForFunction(() => S.all('event').find((e) => e.title === '台中看場地').startAt >= at(1, '14:40')); await page.waitForTimeout(300); assert.equal(await road.count(), 0);
    const none = await page.evaluate(async () => { const out = {}, put = (k, a, b, set = 30) => { S.tx('清', () => S.remove(S.all('event').map((e) => e.id))); SET.set('cal.road', set); ev('一', 1, '13:00', '14:00', a); ev('二', 1, '14:10', '15:00', b); out[k] = CK.clashOf({ ...S.all('event').find((e) => e.title === '二') }, { exclude: S.all('event').find((e) => e.title === '二').id + '@' + day(1) }).road ? 1 : 0; }; put('真的不同', { location: '台北' }, { location: '台中' }); put('同一個', { location: '台北' }, { location: '台北' }); put('沒寫', { location: '台北' }, {}); put('線上', { location: '台北' }, { location: '線上' }); put('關掉', { location: '台北' }, { location: '台中' }, 0); SET.set('cal.road', 30); return out; });
    assert.deepEqual(none, { 真的不同: 1, 同一個: 0, 沒寫: 0, 線上: 0, 關掉: 0 });
  });

  await test('可以挪動的範圍：重排時照著走，星期和時段都不會超出', async () => {
    await wipe(); const r = await page.evaluate(async () => { const W = (n) => T.weekday(day(n)), avoid = W(2), e = ev('練琴', 1, '10:00', '11:00', { flexibility: 'flexible', constraints: { notBefore: '14:00', notAfter: '18:00', avoidWeekdays: [avoid] } }); const { moveRange } = await import('/chizu/cal/busy.mjs'), places = CK.placesFor({ ...S.peek(e.id) }, { exclude: `${e.id}@${day(1)}`, limit: 5 }); return { range: moveRange(e.constraints), avoid, places: places.map((p) => [T.weekday(p.startAt.slice(0, 10)), p.startAt.slice(11, 16), p.endAt.slice(11, 16)]) }; });
    assert.ok(r.places.length >= 2, JSON.stringify(r)); for (const [w, a, b] of r.places) { assert.notEqual(w, r.avoid); assert.ok(a >= '14:00' && b <= '18:00', `${a}–${b}`); }
  });

  await test('同一件事同一時間只問一張卡：結束時改問做完了嗎；卡上有準備事項，「更多」裡取消得掉這次', async () => {
    await wipe(); const list = await page.evaluate(async () => { const e = ev('讀書', 0, '15:00', '16:00', { description: '複習文法和整理筆記。之後休息', followUp: { enabled: true, intervalMinutes: 30, maxAttempts: 2 } }); ev('出門', 0, '15:00', '16:00', { checklist: [{ title: '雨傘' }, { title: '水壺', completed: true }], description: '不會出現', reminders: [{ offsetMinutes: 0, channel: 'notification' }] }); return (await RM.eventReminders({ from: +new Date(at(0, '14:50')), to: +new Date(at(0, '17:00')) })).map((x) => ({ at: new Date(x.at).toISOString(), title: x.title, body: x.body, mine: x.event.startsWith(e.id), acts: x.actions.map((a) => a.label) })); });
    const mine = list.filter((x) => x.mine), times = mine.map((x) => x.at); assert.equal(new Set(times).size, times.length, '同一個時間只有一張'); assert.match(mine.at(-1).title, /做完了嗎/); assert.match(mine[0].body, /\n複習文法和整理筆記$/); assert.ok(['已經完成', '取消本次', '開始執行'].every((t) => mine[0].acts.includes(t))); const out = list.find((x) => x.title.includes('出門')); assert.match(out.body, /準備：雨傘/); assert.doesNotMatch(out.body, /水壺|不會出現/);
    await page.evaluate(async () => { U.closeAll(); S.remove(S.all('event').map((e) => e.id)); const now = Date.now(), e = S.create('event', { title: '寫作業', startAt: new Date(now - 30000).toISOString(), endAt: new Date(now + 3600000).toISOString(), reminders: [{ offsetMinutes: 0, channel: 'notification' }], followUp: { enabled: true, intervalMinutes: 30, maxAttempts: 1 } }); const l = await RM.eventReminders({ from: now - 60000, to: now }); CR.alerts.value = l.map((x) => ({ ...x, t: x.at })); window.EV = e.id; });
    const card = page.locator('.sh-al').first(); await card.waitFor(); assert.ok((await card.getByRole('button').count()) <= 5, '一排按鈕不超過四個加上關閉'); await card.getByRole('button', { name: '更多' }).click(); assert.ok(await page.getByRole('menuitem').first().evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 3)); }), '選單在卡的上面，第一項點得到'); await page.getByRole('menuitem', { name: '取消本次' }).click(); await page.waitForFunction(() => S.peek(EV).status === 'cancelled'); await page.evaluate(() => { CR.alerts.value = []; });
  });

  await test('回顧：每一件原本幾點、實際幾點、差多少，加一條平均；沒有分數', async () => {
    await wipe(); await page.evaluate(() => { for (let i = 1; i <= 4; i++) ev('練習 ' + i, -i, '10:00', '11:00', { status: 'done', startedAt: at(-i, '10:40'), doneAt: at(-i, '13:00') }); O.openExtra('review'); }); const box = page.locator('.cm-real'); await box.waitFor(); const sheet = page.locator('.cz-sheet, .cz-dialog').last(); let text = await sheet.innerText();
    if (!/練習 4/.test(text)) { const tab = sheet.getByRole('radio', { name: /30 天|這個月|一個月/ }); if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(300); text = await sheet.innerText(); } } assert.match(text, /10:00/); assert.match(text, /10:40/); assert.match(text, /平均晚 40 分鐘開始，晚 2 小時做完/); assert.doesNotMatch(text, /準時開始|\d+ 分以上|分數/);
  });

  await test('相關筆記：中文沒有空格也找得到，不相干的不推', async () => {
    await wipe(); const r = await page.evaluate(async () => { for (const t of ['日文文法整理', '日文單字本', '日文複習筆記', '微積分第三章', '專案會議紀錄', '晚餐食譜']) S.create('note', { title: t }); const out = {}; for (const n of ['微積分複習', '複習日文', '日文考試', '專案週會', '看牙醫', '複習']) out[n] = (await PK.related(ev(n, 1, '10:00', '11:00'))).map((x) => x.title).sort(); return out; });
    assert.deepEqual(r['微積分複習'], ['微積分第三章']); for (const k of ['複習日文', '日文考試']) assert.deepEqual(r[k], ['日文單字本', '日文文法整理', '日文複習筆記'].sort()); assert.deepEqual(r['專案週會'], ['專案會議紀錄']); assert.deepEqual([r['看牙醫'], r['複習']], [[], []]);
  });

  await test('公式和「哪天做得完」有入口：更多選單、指令、專案頁，芝芝也叫得動；基準改了日程跟著改', async () => {
    await wipe(); const r = await page.evaluate(async () => {
      const p = S.create('project', { title: '畢業製作', due: day(30), status: 'active' }), m = await tool('create_formula_event', { title: '寄給老師', base: '畢業製作', n: -3, unit: 'day' }), e = S.all('event').find((x) => x.title === '寄給老師'), before = e.startAt; S.update(p.id, { due: day(37) }); (await import('/chizu/modules/calendar/extras/formula.mjs')).refreshFormulas(); for (let i = 0; i < 6; i++) S.create('task', { title: '步驟 ' + i, projectId: p.id, status: i < 2 ? 'done' : 'todo', doneAt: i < 2 ? at(-i, '10:00') : null });
      return { id: p.id, m: m.message, before, after: S.peek(e.id).startAt, want: [day(27), day(34)], finish: (await tool('estimate_finish', { project: '畢業製作' })).message, cmds: R.commandList().filter((c) => /^calendar\.(formula|deadline|review)$/.test(c.id)).map((c) => c.title) };
    });
    assert.deepEqual([r.before, r.after], r.want); assert.match(r.finish, /還有 4 件/); assert.equal(r.cmds.length, 3); await go('#/calendar'); await button('更多').click(); const arrange = page.getByRole('menuitem', { name: /安排/ }); if (await arrange.count()) { await arrange.first().click(); await page.waitForTimeout(250); } assert.ok(await page.getByRole('menuitem', { name: /用公式算日期/ }).count()); await page.getByRole('menuitem', { name: /算算哪天做得完/ }).click(); await page.waitForTimeout(400); assert.match(await page.locator('.cz-sheet, .cz-dialog').last().innerText(), /畢業製作/);
    await go('#/projects/' + r.id, 700); await button('更多').click(); await page.getByRole('menuitem', { name: '算算哪天做得完' }).click(); await page.waitForTimeout(400); assert.match(await page.locator('.cz-sheet, .cz-dialog').last().innerText(), /4 件/);
  });

  await test('作品交稿、影片發布日出現在月檢視和清單，可以關掉', async () => {
    await wipe(); await page.evaluate(() => { S.create('project', { title: '貓咪明信片', work: true, due: T.today(), status: 'active' }); S.create('vidplan', { title: '開箱影片', due: T.today(), step: 'cut' }); S.create('project', { title: '一般專案', due: T.today(), status: 'active' }); });
    const body = () => page.locator('.cv, .cz-page').first().innerText(), today = await page.evaluate(() => T.today()); for (const v of ['month', 'week', 'agenda']) { await go(`#/calendar/${today}?v=${v}`, 600); const t = await body(); assert.match(t, /貓咪明信片交稿/, v); assert.match(t, /開箱影片發布/, v); assert.doesNotMatch(t, /一般專案/, v); }
    await page.evaluate(() => SET.set('cal.showWorks', false)); await page.waitForTimeout(300); assert.doesNotMatch(await body(), /交稿|發布/); await page.evaluate(() => SET.set('cal.showWorks', true)); await go(`#/calendar/${today}?v=gantt`, 600); assert.match(await page.locator('.cv, .cz-page').first().innerText(), /影片企劃/);
  });

  await test('完整表單：一次加一整組人、選開始時要跑的自動化，存進日程', async () => {
    await wipe(); await page.evaluate(() => { for (const [n, g] of [['小美', '社團'], ['阿哲', '社團'], ['王老師', '學校']]) S.create('person', { title: n, tags: [g] }); S.create('flow', { title: '整理會議筆記', enabled: true, trigger: { type: 'schedule', cron: '0 5 1 1 *' }, nodes: [], edges: [] }); O.openCreate({ mode: 'full', title: '社團聚餐', date: day(1), start: '18:00', end: '20:00' }); });
    await button(/參加的人/).click(); await button('加一組人').click(); await page.getByRole('menuitem', { name: /社團/ }).click(); await page.waitForTimeout(250); const chips = await page.locator('.cm-people .cz-chip').allInnerTexts(); assert.deepEqual(chips.map((x) => x.trim()).sort(), ['小美', '阿哲'].sort());
    await page.locator('.cm-folds').getByRole('button', { name: /自動化/ }).click(); await button('選一條自動化').click(); await page.getByRole('menuitem', { name: '整理會議筆記' }).click(); await page.waitForTimeout(200); await page.getByRole('button', { name: /^(建立|新增)/ }).last().click(); await page.waitForFunction(() => S.all('event').length === 1);
    const e = await page.evaluate(() => { const e = S.all('event')[0]; return { flows: e.flows.map((x) => [x.when, S.peek(x.id).title]), people: e.participants.map((p) => p.name).sort(), linked: e.participants.every((p) => p.personId) }; }); assert.deepEqual(e.flows, [['start', '整理會議筆記']]); assert.deepEqual(e.people, ['小美', '阿哲'].sort()); assert.ok(e.linked);
  });

  await test('提醒設定照實說手錶、電子郵件、鎖定畫面，附得到的入口', async () => {
    await wipe(); await go('#/settings/remind', 900); await page.locator('[data-set="watch"]').waitFor(); const t = (await page.locator('[data-set="watch"], [data-set="mail"], [data-set="lock"]').allInnerTexts()).join('\n'); for (const w of ['手錶', '電子郵件', '鎖定畫面']) assert.ok(t.includes(w), w); await page.locator('[data-set="watch"]').click(); const out = page.getByRole('dialog', { name: '匯出日程' }); await out.getByText('帶著鬧鐘').waitFor(); assert.equal(await out.getByRole('tab', { name: '我自己用' }).getAttribute('aria-selected'), 'true', '從手錶進來的已經選好給自己用，才會帶鬧鐘'); assert.match(await out.innerText(), /不要傳給別人/); await go('#/settings/remind', 600); await page.locator('[data-set="mail"]').click(); await page.waitForTimeout(900); assert.match(await page.evaluate(() => decodeURIComponent(location.hash)), /flow\/new\?text=每件日程開始前/);
  });
});
