// 沒有接模型時，用說的安排日程：接著上一句改、不要排的日子、幫我排、往回排、整批往後、生日、重複的提醒。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// talk(['一句', '下一句!0'])：在聊天裡一句一句說；驚嘆號後面的數字是下一個問題選第幾個，確認都按好
const KIT = async () => {
  const [{ store }, T, R, { Session }, { settings }] = await Promise.all(['core/store', 'core/time', 'core/registry', 'ai/agent', 'core/settings'].map((p) => import(`/chizu/${p}.mjs`)));
  await R.moreReady(); await (await import('/chizu/core/find.mjs')).foldReady?.();
  const { localDay, localTime } = await import('/chizu/modules/calendar/create/words.mjs');
  const event = (e) => ({ title: e.title, date: localDay(e.startAt), start: localTime(e.startAt), end: localTime(e.endAt), location: e.location || '', reminders: (e.reminders || []).map((r) => r.offsetMinutes), recurrence: e.recurrence, except: e.exceptionDates || [], skipHolidays: !!e.skipHolidays });
  const task = (t) => ({ title: t.title, due: t.due || null, dueTime: t.dueTime || null, repeat: t.repeat?.freq || null, on: t.repeat?.byWeekday || t.repeat?.byMonthDay || null, remind: (t.reminders || []).map((x) => x.offsetMinutes) });
  window.kit = {
    store, T, R, settings, state: () => ({ events: store.all('event').map(event), tasks: store.all('task').map(task) }),
    clear: () => store.tx('清', () => ['event', 'task', 'countdown'].forEach((k) => store.remove(store.all(k).map((o) => o.id)))),
    async talk(lines) {
      kit.clear(); const se = new Session({ save: false }), said = [];
      for (const raw of lines) {
        const [text, ...picks] = raw.split('!'); let done = false; const p = se.send(text).then((m) => { done = true; return m; }), asked = [];
        while (!done) { await new Promise((r) => setTimeout(r, 25)); for (const x of se.messages.peek().at(-1).parts || []) { if (x.t === 'ask' && !x.done && !x.seen) { x.seen = true; asked.push(x.question); const k = picks.shift(); se.reply(x.id, k === undefined ? null : x.options[+k]); } if (x.t === 'step' && x.status === 'ask') se.reply(x.id, true); } }
        const m = await p; said.push({ asked, tools: m.parts.filter((x) => x.t === 'step').map((x) => x.name), text: m.parts.map((x) => x.message || x.text || '').join('\n') });
      }
      return { said, ...kit.state() };
    }
  };
};

test('用說的安排日程', { timeout: 230000 }, (t) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); page.setDefaultTimeout(15000); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 40000 }); await page.evaluate(KIT);
  const talk = (...lines) => page.evaluate((l) => kit.talk(l), lines), run = (fn, arg) => page.evaluate(fn, arg), day = (n) => page.evaluate((k) => kit.T.addDays(kit.T.today(), k), n), it = (name, fn) => t.test(name, fn);

  await it('接著上一句改的是剛剛那一筆，不會多出一筆叫「改成」的', async () => {
    let r = await talk('後天早上九點開會', '改成十點'); assert.deepEqual(r.events.map((e) => [e.title, e.date, e.start]), [['開會', await day(2), '10:00']]);
    r = await talk('後天早上九點開會', '再改回早上九點', '改到大後天', '地點改在圖書館', '提前一小時提醒我'); assert.equal(r.events.length, 1); assert.deepEqual([r.events[0].date, r.events[0].start, r.events[0].location, r.events[0].reminders], [await day(3), '09:00', '圖書館', [60]]);
    r = await talk('後天早上九點開會', '換成晚上八點'); assert.deepEqual(r.events.map((e) => [e.title, e.start]), [['開會', '20:00']]);
    r = await talk('改成十點'); assert.equal(r.events.length, 0, '沒有上一句時不能憑空新增'); assert.equal(r.tasks.length, 0);
    r = await talk('明天前繳電話費', '改到後天'); assert.deepEqual(r.tasks.map((x) => [x.title, x.due]), [['繳電話費', await day(2)]]); assert.equal(r.events.length, 0);
  });

  await it('國定假日不用、哪一天不用：聊天和工具都收得到，開始那天是真的會發生的那天', async () => {
    let r = await talk('每個平日早上七點半跑步，國定假日不用'); assert.equal(r.events.length, 1); assert.equal(r.events[0].skipHolidays, true); assert.ok(r.events[0].except.length > 0);
    r = await run(async () => { kit.clear(); await kit.R.runTool('create_event', { text: '每週一早上八點瑜伽', skipHolidays: true }, { source: 'app' }); return kit.state(); }); assert.equal(r.events[0].skipHolidays, true);
    const first = await run(async () => { const { readText } = await import('/chizu/modules/calendar/create/draft.mjs'), { addDays, today, weekday } = kit.T, next = Array.from({ length: 7 }, (_, i) => addDays(today(), i + 1)).find((d) => weekday(d) === 3), [, m, d] = next.split('-').map(Number); return { next, after: addDays(next, 7), form: readText(`每週三晚上七點讀書會，${m}/${d} 不用`).forms[0] }; });
    assert.equal(first.form.date, first.after, '開始那天剛好不用，要往後找到真的會發生的那天');
  });

  await it('幫我排：讀出每件事和時數，選了排法就真的排進去', async () => {
    let r = await talk('幫我排寫企劃書六小時、整理資料兩小時，三天內!0'); assert.equal(r.said[0].tools.at(-1), 'suggest_schedule'); assert.equal(r.said[0].asked.length, 1);
    const minutes = (l) => l.reduce((n, e) => n + (Number(e.end.slice(0, 2)) * 60 + Number(e.end.slice(3))) - (Number(e.start.slice(0, 2)) * 60 + Number(e.start.slice(3))), 0); assert.equal(minutes(r.events.filter((e) => e.title.startsWith('寫企劃書'))), 360); assert.equal(minutes(r.events.filter((e) => e.title === '整理資料')), 120);
    r = await talk('幫我排讀書三次每次一小時!0'); assert.equal(r.events.filter((e) => e.title.startsWith('讀書')).length, 3);
    const made = await run(async () => { kit.clear(); const to = kit.T.addDays(kit.T.today(), 2), m = await kit.R.runTool('suggest_schedule', { items: [{ title: '寫報告', minutes: 240 }], create: 'spread', to }, { source: 'app' }); return { ids: m.ids.length, to, ...kit.state() }; }); assert.ok(made.ids > 0 && made.events.length === made.ids, 'create 要真的建立'); assert.ok(made.events.every((e) => e.date <= made.to), 'to 是最晚哪天');
    const look = await run(async () => { kit.clear(); const m = await kit.R.runTool('suggest_schedule', { items: [{ title: '寫報告', minutes: 120 }] }, { source: 'app' }); return { message: m.message, n: kit.state().events.length }; }); assert.equal(look.n, 0); assert.match(look.message, /還沒/);
  });

  await it('往回排、整批往後、複製、哪天最忙、旅行模式', async () => {
    const due = await run(() => { const d = kit.T.addDays(kit.T.today(), 12).split('-').map(Number); return `${d[1]}/${d[2]}`; }), back = await talk(`報告 ${due} 要交，幫我往回排`); assert.equal(back.said[0].tools.at(-1), 'plan_backward'); assert.ok(back.events.length > 3 && back.events.every((e) => e.title.startsWith('報告')));
    let r = await talk('明天下午三點專案會議', '明天下午五點讀書', '明天的行程全部延後一小時'); assert.deepEqual(r.events.map((e) => e.start).sort(), ['16:00', '18:00']);
    r = await talk('明天下午三點專案會議', '把明天的行程複製到大後天'); assert.deepEqual(r.events.map((e) => e.date).sort(), [await day(1), await day(3)]);
    r = await talk('明天下午三點專案會議', '接下來三天哪天最忙'); assert.equal(r.said[1].tools.at(-1), 'schedule_capacity');
    r = await talk('旅行模式 東京', '結束旅行模式'); assert.deepEqual(r.said.map((x) => x.tools.at(-1)), ['travel_mode', 'travel_mode']);
    r = await talk('明天下午三點專案會議', '專案會議提前一天和一小時提醒我'); assert.deepEqual(r.events[0].reminders, [1440, 60]); assert.equal(r.tasks.length, 0);
  });

  await it('換算時間和臨時有事，都不會多一筆日程', async () => {
    let r = await talk('把下週三下午三點的會議換算成紐約時間'); assert.equal(r.said[0].tools.at(-1), 'convert_unit'); assert.match(r.said[0].text, /紐約是\s?0[23]:00/); assert.equal(r.events.length, 0);
    r = await talk('明天下午三點專案會議', '突然要開會，幫我重新安排今天!0'); assert.equal(r.said[1].tools.at(-1), 'rearrange_schedule'); assert.equal(r.events.length, 1);
  });

  await it('生日每年都過，只存一份；聯絡人有的記在聯絡人，日曆和倒數都看得到', async () => {
    const r = await run(async () => {
      const { store, T, talk } = kit, out = {}; await talk(['爸爸生日是 9 月 15 日', '9/15 是爸爸生日', '外婆農曆八月初三生日']); const list = store.all('countdown'); out.list = list.map((c) => [c.title, c.mode, c.date.slice(5), c.lunar && [c.lunar.month, c.lunar.day]]); out.events = store.all('event').length;
      const { look } = await import('/chizu/modules/countdown/days.mjs'), dad = list.find((c) => c.title === '爸爸生日'); out.years = [0, 1, 2].map((n) => look(dad, `${+T.today().slice(0, 4) + n}-10-01`)).map((l) => [l.target.slice(5), l.years]);
      const { itemsIn } = await import('/chizu/modules/calendar/layers.mjs'); out.onCalendar = itemsIn(out.next = look(dad, T.today()).target).filter((x) => x.title === '爸爸生日').map((x) => [x.icon, x.note]);
      const p = store.create('person', { title: '測試的小晴' }); await talk(['測試的小晴的生日是 3 月 5 日']); out.person = store.peek(p.id).birthday; out.after = store.all('countdown').filter((c) => /小晴/.test(c.title)).length; return out;
    });
    assert.deepEqual(r.list, [['爸爸生日', 'yearly', '09-15', null], ['外婆生日', 'yearly', r.list[1][2], [8, 3]]]); assert.equal(r.events, 0); assert.deepEqual(r.years.map((x) => x[0]), ['09-15', '09-15', '09-15']); assert.ok(r.years.every((x) => x[1] === null), '不知道哪一年出生就不說幾歲'); assert.deepEqual(r.onCalendar, [['cake', '']], '日曆那一天看得到，圖示是蛋糕'); assert.equal(r.person, '--03-05'); assert.equal(r.after, 0);
    const change = await talk('爸爸生日是 9 月 15 日', '爸爸生日是 9 月 16 日!0'); assert.match(change.said[1].asked[0], /已經記成 9 月 15 日/); assert.deepEqual(await run(() => kit.store.all('countdown').map((c) => c.date.slice(5))), ['09-16']);
  });

  await it('每天、每週、每月提醒我做的事真的存得進去，提醒在說的那個時間', async () => {
    let r = await talk('每天早上八點提醒我吃藥'); assert.deepEqual(r.tasks.map((x) => [x.title, x.repeat, x.dueTime, x.remind]), [['吃藥', 'daily', '08:00', [0]]]);
    const at = await run(async () => { const { checkReminders, upcoming } = await import('/chizu/core/remind.mjs'), { hm } = kit.T; await checkReminders(); return upcoming.value.filter((x) => /吃藥/.test(x.title + (x.body || ''))).map((x) => hm(new Date(x.at))); }); assert.equal(at[0], '08:00', '提醒要在八點');
    r = await talk('每週三晚上七點提醒我倒垃圾'); assert.deepEqual(r.tasks.map((x) => [x.title, x.repeat, x.on, x.dueTime, x.remind]), [['倒垃圾', 'weekly', [3], '19:00', [0]]]);
    r = await talk('每個月 5 號提醒我繳房租'); assert.deepEqual(r.tasks.map((x) => [x.title, x.repeat, x.on, x.due.slice(8), x.remind]), [['繳房租', 'monthly', [5], '05', [0]]]);
  });

  await it('從待辦加進日程帶著清單、備註、優先；貼上公告時標題不算一件事', async () => {
    const f = await run(async () => { const { fromObject } = await import('/chizu/modules/calendar/create/read-file.mjs'), t = kit.store.create('task', { title: '準備面試', priority: 'critical', note: '帶作品集', checklist: [{ id: 'a', title: '印履歷', completed: false }, { id: 'b', title: '燙襯衫', completed: false }] }), r = await fromObject(t); return r.forms[0]; });
    const poster = await run(async () => { const { readText } = await import('/chizu/modules/calendar/create/draft.mjs'), { warnOf } = await import('/chizu/modules/calendar/create/many.mjs'), y = +kit.T.today().slice(0, 4) + 1, wrong = '一二三四五六日'[kit.T.weekday(`${y}-03-10`) % 7]; return readText(`【系辦通知】\n期末專題發表\n3/10（${wrong}）14:00-17:00\n地點：工程館 E203\n\n聖誕晚會\n明天晚上七點 活動中心`).forms.map((x) => [x.title, x.location, warnOf(x)?.text || '']); });
    assert.deepEqual(poster.map((x) => x.slice(0, 2)), [['期末專題發表', '工程館 E203'], ['聖誕晚會', '活動中心']], '公告的標題不是一件事'); assert.match(poster[0][2], /要排哪一天/, '日期和星期對不上時要說');
    assert.equal(f.title, '準備面試'); assert.equal(f.priority, 'critical'); assert.deepEqual(f.checklist.map((c) => c.title), ['印履歷', '燙襯衫']); assert.match(f.description, /帶作品集/);
  });
  await it('貼上、拍到的字只是在說心情和天氣：有「今天」「明天」也不是日程；後面還有事的照樣讀得到', async () => {
    const r = await run(async () => { const { readPassage } = await import('/chizu/modules/calendar/create/read-file.mjs'), out = {}; for (const s of ['今天的心情很好', '今天下雨', '我今天壓力很大', '明天下雨', '明天會下雨', '今天下大雨，心情很差', '明天下雨帶傘', '明天颱風假', '明天下午三點開會']) out[s] = (await readPassage(s)).forms.map((f) => `${f.title}${f.start ? ' ' + f.start : f.allDay ? ' 整天' : ''}`); return out; });
    assert.deepEqual(r, { 今天的心情很好: [], 今天下雨: [], 我今天壓力很大: [], 明天下雨: [], 明天會下雨: [], '今天下大雨，心情很差': [], 明天下雨帶傘: ['下雨帶傘 整天'], 明天颱風假: ['颱風假 整天'], 明天下午三點開會: ['開會 15:00'] });
  });
  await it('貼上「明天有點名」「有點事」讀得到：前面有「有點、很」不等於在說心情', async () => {
    const r = await run(async () => { const { readPassage } = await import('/chizu/modules/calendar/create/read-file.mjs'), out = {}; for (const s of ['明天有點名', '明天有點事', '今天很棒']) out[s] = (await readPassage(s)).forms.map((f) => f.title); return out; });
    assert.deepEqual(r, { 明天有點名: ['有點名'], 明天有點事: ['有點事'], 今天很棒: [] });
  });
  await it('後面接「記得問誰…」「記得跟誰說…」：前面是待辦就多一件待辦；前面是日程就掛在那個日程的小步驟，地點和提醒留在日程上。不會變成找空檔，也不會多一個沒有時間的日程', async () => {
    const steps = () => run(() => kit.store.all('event').map((e) => (e.checklist || []).map((c) => c.title)));
    for (const [text, told] of [['海報這週五以前要送印，記得問阿哲星期六有沒有空', '問阿哲星期六有沒有空'], ['海報這週五以前要送印，記得問阿哲要不要來', '問阿哲要不要來'], ['海報這週五以前要送印，記得跟阿哲說檔案在雲端', '跟阿哲說檔案在雲端'], ['海報這週五以前要送印，別忘了問阿哲星期六有沒有空', '問阿哲星期六有沒有空']]) {
      const r = await talk(text); assert.equal(r.said[0].tools.at(-1), 'create_tasks', text); assert.deepEqual(r.tasks.map((x) => x.title).sort(), ['海報要送印', told].sort(), text); assert.equal(r.events.length, 0, text); assert.ok(r.tasks.every((x) => x.due), `${text}：兩件都跟著週五的期限`);
    }
    let r = await talk('明天下午三點開會，記得跟老闆說會晚到，在三樓會議室'); assert.deepEqual(r.events.map((e) => [e.title, e.date, e.start, e.location]), [['開會', await day(1), '15:00', '三樓會議室']]); assert.deepEqual(await steps(), [['跟老闆說會晚到']]);
    r = await talk('明天下午三點開會，記得跟老闆說我不去了，提前十分鐘提醒我'); assert.deepEqual(r.events.map((e) => [e.title, e.start, e.reminders]), [['開會', '15:00', [10]]]); assert.deepEqual(await steps(), [['跟老闆說我不去了']], '要講的話一個字都不少');
    r = await talk('明天下午三點開會別忘了問小安要不要來'); assert.deepEqual(r.events.map((e) => [e.title, e.start]), [['開會', '15:00']]); assert.deepEqual(await steps(), [['問小安要不要來']]);
    // 單獨一句「問阿哲…」是一件待辦，不是在找自己的空檔
    r = await talk('問阿哲星期六有沒有空'); assert.equal(r.said[0].tools.at(-1), 'create_task'); assert.deepEqual(r.tasks.map((x) => x.title), ['問阿哲星期六有沒有空']); assert.equal(r.events.length, 0);
  });
  assert.deepEqual(page.errors.filter((e) => !/404|兩個模組在用/.test(e)), []);
}));
