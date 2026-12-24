// 一句話生成流程（不用模型的作法）：每一句的觸發、步驟、要問的事都要對，而且做得出來、不會偷偷多做。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../../chizu/flow/nodes/index.mjs');
const { generateFlow, answerFlow } = await import('../../chizu/flow/generate.mjs'), { normalize, validate } = await import('../../chizu/flow/model.mjs');
const CTX = { now: '2026-12-23T10:00:00+08:00', tz: 'Asia/Taipei', place: '台北', flows: [], notes: [], projects: [], collections: [], folders: [], connections: [] };
const make = (text, more = {}) => generateFlow(text, { ai: false, ctx: { ...CTX, ...more.ctx }, answers: more.answers, mode: more.mode });

// 句子 | 什麼時候 | 步驟（? 在分支裡，* 每一筆都做） | 要問的
const TABLE = `
每天早上七點幫我整理今天的行程、天氣和待辦事項。如果有快到期的任務，就放在最上面。 | day 07:00 | calendar.get_events weather.forecast tasks.get_pending ai.generate note.create notification.send
每天早上生成晨間簡報 | day 07:00 | calendar.get_events tasks.get_pending ai.generate note.create notification.send | time
每天晚上備份所有筆記 | day 23:00 | backup.run | time,backup
匯入影片後自動生成逐字稿 | file.added video | video.process audio.transcribe note.create notification.send
每週整理專案開發報告 | week 5 17:00 | tasks.done tasks.get_pending ai.generate note.create notification.send | day
每日晨間簡報 07:00 整理天氣、日程及待辦 | day 07:00 | weather.forecast calendar.get_events tasks.get_pending ai.generate note.create notification.send
每天 23:00 用 WebDAV 增量備份工作區 | day 23:00 | backup.run
新增筆記時，推薦標籤及知識關聯 | note.created | ai.extract notes.similar note.tag note.append
每週日 20:00 生成下週計畫草稿 | week 7 20:00 | calendar.get_events tasks.get_pending ai.generate note.create notification.send
每天 18:00 整理 GitHub 專案更新 | day 18:00 | service.github.list_commits ai.generate note.create notification.send | repo
匯入影片時，生成摘要及時間戳筆記 | file.added video | video.process audio.transcribe ai.summarize data.transform note.create notification.send
每天晚上九點，如果明天會下雨就提醒我帶傘 | day 21:00 | weather.forecast logic.if notification.send?
每天晚上九點如果明天會下雨就提醒我帶傘，不然提醒我帶太陽眼鏡 | day 21:00 | weather.forecast logic.if notification.send? notification.send?
待辦到期前一天提醒我 | task.due 1440 | notification.send
日程標記完成後，建立一則筆記 | event.done | note.create
每當行程完成就記一則筆記 | event.done | note.create
會議完成後提醒我寫紀錄 | event.end 會 | notification.send
會議紀錄完成後寄給老闆 | manual | notes.search mail.send | when,mail
每週五下午五點把這週完成的任務整理成週報寄給主管 | week 5 17:00 | tasks.done ai.generate mail.send | mail
每週五下午五點整理週報，寄到 boss@example.com | week 5 17:00 | tasks.done tasks.get_pending ai.generate mail.send
每天早上八點提醒我喝水 | day 08:00 | notification.send
每個月一號整理上個月的花費，存成筆記 | month 1 21:00 | ledger.summary note.create | time
每天早上八點，待辦超過三個才通知我 | day 08:00 | tasks.get_pending logic.if notification.send?
每天早上八點，沒有行程就不用通知 | day 08:00 | calendar.get_events logic.if notification.send?
收到老師的信時幫我整理成待辦 | mail 老師 | ai.extract task.create notification.send
每 30 分鐘檢查 https://example.com 有沒有正常，連不上就通知我 | cron */30 * * * * | http.request logic.if notification.send?
https://example.com/feed.xml 的 RSS 有新文章時，摘要後通知我 | rss https://example.com/feed.xml | ai.summarize notification.send
當 GitHub 有新的 issue 時分類並建立待辦 | github issues | ai.classify task.create | repo
每次寫完日記，幫我抽出待辦加到待辦清單 | note.created 日記 | ai.extract task.create
有新的圖片時抓出色卡，存成筆記 | file.added image | image.process data.transform note.create
匯入錄音後轉成文字，再翻譯成英文 | file.added audio | audio.transcribe ai.translate note.create notification.send
每天晚上十點把今天的筆記摘要存到「日誌」資料夾 | day 22:00 | notes.search ai.summarize note.create
每天早上七點半，讓芝芝唸今天的行程給我聽 | day 07:30 | calendar.get_events notification.send
每週一早上九點把下週的行程傳到 Discord | week 1 09:00 | calendar.get_events service.discord.send_message
每天晚上睡前提醒我寫日記 | day 22:30 | notification.send | time
新增筆記後，加到「閱讀清單」 | note.created | note.create
每天晚上十一點備份附件到 NAS | day 23:00 | backup.run
每天早上七點整理行程，先給我看過再存成筆記，失敗的話重試三次 | day 07:00 | calendar.get_events ai.generate user.approval note.create?
每週六找出重複的筆記 | week 6 21:00 | notes.search data.dedupe note.create notification.send | time
每週日整理孤立筆記 | week 7 21:00 | notes.search note.create notification.send | time
每天早上九點提醒我哪些訂閱快要續費 | day 09:00 | subs.renewals notification.send
每天早上提醒我今天有哪些生日 | day 07:00 | people.birthdays notification.send | time
每月最後一天整理儲存空間報告 | month -1 21:00 | storage.report note.create notification.send | time
新增讀書筆記時出五題考我 | note.created 讀書 | ai.quiz note.create notification.send
匯入教材後摘要重點並做成知識卡片 | file.added pdf,doc | file.read ai.summarize ai.extract cards.create note.create notification.send
每天下午六點提醒我複習單字 | day 18:00 | notification.send
每週五統計這週專注時間 | week 5 21:00 | focus.stats note.create notification.send | time
每天晚上九點整理明天的行程和待辦 | day 21:00 | calendar.get_events tasks.get_pending ai.generate note.create notification.send
上課結束後整理課堂筆記 | event.end study | notes.search ai.generate note.create notification.send
到公司時提醒我打卡 | location arrive 公司 | notification.send | spot
每天早上七點把天氣和行程寄到 me@example.com | day 07:00 | weather.forecast calendar.get_events mail.send
匯入 PDF 後翻譯成中文存成筆記 | file.added pdf | file.read ai.translate note.create
每週日晚上八點回顧這週寫的筆記，生成知識週報 | week 7 20:00 | notes.search ai.generate note.create notification.send
每小時檢查 https://api.example.com/health，如果不是 200 就通知我 | cron 0 * * * * | http.request logic.if notification.send?
完成任務時，把任務名稱加到「完成清單」筆記 | task.done | note.create
每天早上六點半抓 https://example.com/rss 的文章，挑三篇重點給我 | day 06:30 | rss.read ai.summarize note.create notification.send
會議開始前十分鐘列出準備清單 | event.start 10 會 | ai.generate note.create notification.send
每天晚上十點半存一份快照 | day 22:30 | snapshot.create
每天早上七點整理今日行程、天氣和重要待辦，生成晨間簡報。 | day 07:00 | calendar.get_events weather.forecast tasks.get_pending ai.generate note.create notification.send
每天 23:00 增量備份到 WebDAV | day 23:00 | backup.run
新增筆記時推薦標籤和知識關聯 | note.created | ai.extract notes.similar note.tag note.append
匯入影片時生成摘要及時間戳筆記 | file.added video | video.process audio.transcribe ai.summarize data.transform note.create notification.send
如果明天會下雨，晚上九點提醒我帶傘 | day 21:00 | weather.forecast logic.if notification.send? | repeat
超過三個待辦就通知我 | manual | tasks.get_pending logic.if notification.send? | when
每個平日早上八點半把今天的待辦寄到 me@example.com | week 12345 08:30 | tasks.get_pending mail.send
每週一到週五下午六點統計專注時間，存成筆記 | week 12345 18:00 | focus.stats note.create
每天中午十二點提醒我吃藥，週末不用 | week 12345 12:00 | notification.send
兩小時後提醒我關瓦斯 | once 2026-12-23T12:00 | notification.send
明天下午三點提醒我打電話給媽媽 | once 2026-12-24T15:00 | notification.send
每天早上七點查台中的天氣，如果低於 15 度就提醒我穿外套 | day 07:00 | weather.forecast logic.if notification.send?
匯入影片後加上繁體中文字幕 | file.added video | video.process audio.transcribe code.js ai.generate file.write notification.send
每月 5 號提醒我繳房租 | month 5 21:00 | notification.send | time
幫我寫一首關於貓的詩 | manual | ai.generate note.create notification.send | when
有新文章時摘要給我 | rss | ai.summarize note.create notification.send | url
每天早上八點唸今天的待辦給我聽 | day 08:00 | tasks.get_pending notification.send
新增日記後分析心情並加標籤 | note.created 日記 | ai.extract note.tag
每天晚上十一點把今天新增的筆記做成複習卡片 | day 23:00 | notes.search ai.extract cards.create notification.send
每週日晚上整理這週還沒完成的待辦，移到下週 | week 7 21:00 | tasks.get_pending logic.foreach task.update* notification.send | time
每天晚上十點把今天沒做完的待辦移到明天 | day 22:00 | tasks.get_pending logic.foreach task.update* notification.send
每天早上七點寫一句鼓勵的話通知我 | day 07:00 | ai.generate notification.send
每天早上七點半提醒我今天台東會不會下雨 | day 07:30 | weather.forecast notification.send
三天後提醒我還書 | once 2026-12-26T21:00 | notification.send | time
每週一三五早上六點半提醒我運動 | week 135 06:30 | notification.send
`.trim().split('\n').map((l) => l.split(' | '));

const when = (t) => (t.type === 'repeat' ? [t.every, t.every === 'week' ? t.days.join('') : t.every === 'month' ? t.monthDay : '', t.time] : t.type === 'schedule' ? ['cron', t.cron] : t.type === 'once' ? ['once', t.at.slice(0, 16)]
  : [t.type, t.on, t.place, t.beforeMinutes, (t.types || []).join(','), (t.tags || []).join(','), t.query, t.category, (t.events || []).join(','), t.url]).filter((x) => x !== undefined && x !== null && x !== '').join(' ');
const steps = (f) => f.nodes.map((n) => n.type + (n.dependsOn.some((d) => /:/.test(d)) ? '?' : '') + (n.parent ? '*' : '')).join(' ');
const step = (flow, type) => flow.nodes.find((n) => n.type === type);
const made = new Map(); for (const [text] of TABLE) made.set(text, await make(text));

test(`${TABLE.length} 句話都排得對`, () => {
  assert.ok(TABLE.length >= 60); const wrong = [];
  for (const [text, t, s, ask = ''] of TABLE) { const r = made.get(text), got = [when(r.flow.trigger), steps(r.flow), r.questions.map((q) => q.id).join(',')].join(' | '); if (got !== [t, s, ask].join(' | ')) wrong.push(`${text}\n  要：${[t, s, ask].join(' | ')}\n  得：${got}`); }
  assert.equal(wrong.join('\n'), '');
});
test('每一句都做得出來：只會缺使用者要填的，不會接錯線', () => {
  const bad = []; for (const [text, r] of made) for (const e of validate(normalize(r.flow)).filter((x) => x.level === 'error')) if (!e.field) bad.push(`${text}：${e.text}`); assert.deepEqual(bad, []);
});
test('沒說要寄、要傳，就不會有送到外面的步驟；會送出去或改到資料的先確認', () => {
  for (const [text, { flow }] of made) {
    const out = flow.nodes.filter((n) => /^(mail\.|mcp\.|service\.(?!github\.list))/.test(n.type)); if (out.length) assert.match(text, /寄|傳|發/, text);
    if (out.length || flow.nodes.some((n) => /^(note\.(tag|append)|task\.update)/.test(n.type))) assert.equal(flow.executionMode, 'approval', text);
  }
});
test('「有人寄信給我」是收信，不是要芝芝寄信', async () => {
  for (const t of ['有人寄信給我的時候通知我', '老師寄信給我的時候，幫我整理重點']) { const { flow } = await make(t); assert.equal(flow.trigger.type, 'mail', t); assert.ok(!flow.nodes.some((n) => n.type === 'mail.send'), t); }
});
test('一件事說到逗號為止', async () => { const { flow } = await make('每天晚上十點提醒我吃藥，然後把今天的行程存成筆記'); assert.ok(flow.nodes.some((n) => n.name === '提醒我吃藥') && step(flow, 'note.create')); });
test('最多問兩題，選項裡有一個建議值', () => {
  for (const [text, { questions }] of made) { assert.ok(questions.length <= 2, text); for (const q of questions) { assert.ok(q.text && (q.options.length || q.input), text); if (['time', 'when', 'day', 'before', 'repeat'].includes(q.id)) assert.ok(q.options.some((o) => o.best), `${text}：${q.id} 沒有建議`); } }
});
test('「每天晚上」會問幾點；回答之後照答案排，也聽得懂自己打的時間', async () => {
  const text = '每天晚上備份所有筆記', first = await make(text), q = first.questions.find((x) => x.id === 'time'); assert.ok(q.options.some((o) => o.value === '23:00' && o.best));
  assert.equal((await answerFlow(first, text, { time: '21:00' }, { ctx: CTX })).flow.trigger.time, '21:00'); const own = await answerFlow(first, text, { time: '晚上九點半' }, { ctx: CTX }); assert.equal(own.flow.trigger.time, '21:30'); assert.ok(!own.questions.some((x) => x.id === 'time'));
});
test('快到期的放最上面，寫進整理的說明', async () => {
  const { flow } = made.get('每天早上七點幫我整理今天的行程、天氣和待辦事項。如果有快到期的任務，就放在最上面。'), w = step(flow, 'ai.generate'); assert.match(w.params.prompt, /快到期.*最上面/); for (const id of ['calendar', 'weather', 'tasks']) assert.match(w.params.input, new RegExp(`\\{\\{${id}\\.`));
});
test('句子裡說了地點，就看那裡的天氣', async () => {
  const { flow } = await make('每天早上七點查台中的天氣，如果低於 15 度就提醒我穿外套'); assert.equal(step(flow, 'weather.forecast').params.place, '台中'); assert.match(JSON.stringify(step(flow, 'logic.if').params), /15/);
  assert.equal(step((await make('每天早上七點半提醒我今天台東會不會下雨')).flow, 'weather.forecast').params.place, '台東'); const none = await make('每天早上七點整理天氣和行程', { ctx: { place: '' } }); assert.deepEqual(none.questions.map((q) => q.id), ['place']);
});
test('週末不用：真的不在週末跑，名稱也不會寫進去', async () => { const { flow } = await make('每天中午十二點提醒我吃藥，週末不用'); assert.deepEqual(flow.trigger.days, [1, 2, 3, 4, 5]); assert.equal(flow.title, '提醒我吃藥'); });
test('改期只動說到的那些待辦', async () => {
  const today = (await make('每天晚上十點把今天沒做完的待辦移到明天')).flow, week = (await make('每週日晚上八點把這週還沒完成的待辦移到下週')).flow; assert.equal(step(today, 'tasks.get_pending').params.scope, 'today'); assert.equal(step(week, 'tasks.get_pending').params.scope, 'week'); assert.equal(step(today, 'task.update').params.due, '{{current_date + 1}}');
});
test('沒排進去的部分會說，不會假裝做到了', async () => { const r = await make('新增日記後分析心情並加標籤'); assert.match(r.notes.join(''), /「心情」這部分我沒有排進去/); assert.ok(!(await make('每天早上八點提醒我喝水')).notes.length); });
// 只有通知的流程不會另外多一步「先給你看過」：以前頁面預設確認後執行剛好蓋住，改成看步驟決定之後這句話就等於沒說
test('句子裡說「要先問過我」「等我確認後再做」「先給我看」：只有通知也是確認後執行，算使用者自己說的；說「不用先給我看」就不問', async () => {
  for (const t of ['每天早上八點提醒我喝水，先給我看', '每天晚上九點提醒我明天的行程，要先問過我', '每週五下午五點把這週做完的待辦整理起來通知我，等我確認後再做']) {
    for (const mode of [undefined, 'auto']) { const r = await make(t, { mode }); assert.equal(r.flow.executionMode, 'approval', t); assert.equal(r.modeSaid, true, t); assert.ok(!step(r.flow, 'user.approval'), t); assert.equal(r.suggest, 'approval', `${t}：自己說要先問的，畫面不要再勸他改成完全自動`); }
  }
  // 有通知以外的產出：流程裡多一步「先給你看過」就夠了，整條不必再問一次
  const note = await make('每天早上八點整理行程存成筆記，先給我看'); assert.ok(step(note.flow, 'user.approval')); assert.equal(note.modeSaid, false); assert.equal(note.flow.executionMode, 'auto');
  // 沒說的照舊：看步驟（或頁面選的）
  const plain = await make('每天早上八點提醒我喝水'); assert.equal(plain.modeSaid, false); assert.equal(plain.flow.executionMode, 'auto'); assert.equal((await make('每天早上八點提醒我喝水', { mode: 'draft' })).flow.executionMode, 'draft');
  // 否定的說法是不要問：不會多一步確認，也不會變成確認後執行
  for (const t of ['每天早上八點提醒我喝水，不用先給我看', '每天早上八點整理行程存成筆記，不用先給我看', '每天早上八點整理行程存成筆記，不必先問過我', '每天早上八點提醒我喝水，不用等我確認', '每天早上八點提醒我喝水，不需要經過我同意', '每天早上八點提醒我喝水，別先問我']) {
    const r = await make(t, { mode: 'approval' }); assert.equal(r.flow.executionMode, 'auto', t); assert.equal(r.modeSaid, true, t); assert.ok(!step(r.flow, 'user.approval'), t);
  }
  // 「不用給我看結果」說的是不要通知結果，不是執行方式
  const quiet = await make('每天早上八點整理行程存成筆記，不用給我看結果'); assert.equal(quiet.modeSaid, false); assert.ok(!step(quiet.flow, 'user.approval'));
});
test('看不懂就說看不懂', async () => { for (const t of ['每天晚上', '你好', 'asdf']) assert.equal((await make(t)).known, false, t); await assert.rejects(make('  '), /先寫下/); });
test('指定的執行方式會照做；句子自己有說的以句子為準', async () => {
  assert.equal((await make('每天早上八點提醒我喝水', { mode: 'draft' })).flow.executionMode, 'draft'); assert.equal((await make('每天早上八點整理行程存成筆記，不用問我', { mode: 'approval' })).flow.executionMode, 'auto');
});
test('名稱照內容取', () => {
  const name = (t) => made.get(t).flow.title; assert.equal(name('每天早上七點幫我整理今天的行程、天氣和待辦事項。如果有快到期的任務，就放在最上面。'), '晨間整理'); assert.equal(name('每天晚上備份所有筆記'), '每日筆記備份'); assert.equal(name('匯入影片後自動生成逐字稿'), '影片逐字稿'); assert.equal(name('每週整理專案開發報告'), '每週專案開發報告');
});
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));

test('打簡體、用另一邊的說法也聽得懂，步驟和繁體一樣；自己寫的字照原本的樣子', async () => {
  const shape = ({ flow }) => [flow.trigger.type, flow.trigger.time || '', ...flow.nodes.map((n) => n.type)].join(' ');
  for (const [a, b] of [['匯入影片後自動生成逐字稿，再存成筆記', '导入视频后自动生成逐字稿，再存成笔记'], ['每天下午六點提醒我複習單字', '每天下午六点提醒我复习单词'], ['每週五下午五點整理專案開發報告，然後通知我', '每周五下午五点整理项目开发报告，然后通知我']]) assert.equal(shape(await make(b)), shape(await make(a)), b);
  assert.equal((await make('每天下午六点提醒我复习单词')).flow.title, '提醒我复习单词'); assert.equal((await make('每天下午六點提醒我複習單字')).flow.title, '提醒我複習單字');
});
