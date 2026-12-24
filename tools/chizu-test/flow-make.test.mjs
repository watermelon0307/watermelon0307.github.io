// 自動化的生成與模板：一句話變成流程、不確定的會問、用說的修改、說得出在做什麼；每個模板都排得出來、填好就沒有錯
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
// 句子 → [觸發說明, 步驟種類]
const SAY = {
  '每天早上七點整理今天的行程和待辦，寫成一份簡報': ['每天 07:00', 'calendar.get_events tasks.get_pending ai.generate note.create'],
  '每天早上生成晨間簡報': ['每天 07:00', 'calendar.get_events tasks.get_pending ai.generate note.create'],
  '每天晚上備份所有筆記': ['每天 21:00', 'backup.run'],
  '匯入影片後自動生成逐字稿': ['新增影片時', 'video.process audio.transcribe note.create notification.send'],
  '每週整理專案開發報告': ['每週一 08:00', 'tasks.get_pending focus.stats notes.search ai.generate note.create notification.send'],
  '每天早上七點看天氣，如果會下雨就提醒我帶傘': ['每天 07:00', 'weather.forecast logic.if notification.send'],
  '新增筆記後自動加上標籤': ['新增筆記時', 'ai.extract note.tag'],
  '每天晚上九點如果待辦超過三件就通知我': ['每天 21:00', 'tasks.get_pending logic.if notification.send'],
  '每週日晚上八點整理這週的花費和專注時間，先給我看，確認後寫成筆記': ['每週日 20:00', 'ledger.summary focus.stats ai.generate user.approval note.create'],
  '開會前十分鐘提醒我': ['標題有「會」的日程開始前 10 分鐘', 'notification.send'],
  '會議結束後新增待辦「整理會議記錄」': ['標題有「會」的日程結束時', 'task.create'],
  '收到老師的信就翻譯成中文，放進收件箱': ['收到符合「老師」的新信時', 'ai.translate inbox.add'],
  '上傳圖片後取出主要顏色存成筆記': ['新增圖片時', 'image.process note.create'],
  '每月一號備份全部資料到這台裝置': ['每月 1 日 08:00', 'backup.run'],
  '每小時提醒我喝水': ['每小時整點', 'notification.send'],
  '每天早上7点整理今天的行程和待办，写成一份简报': ['每天 07:00', 'calendar.get_events tasks.get_pending ai.generate note.create'],
  '當我說「開始工作」就留一份還原點': ['說「開始工作」的時候', 'snapshot.create']
};
await withBrowser(async ({ open }) => {
  const start = async () => { const p = await open({ size: 'desktop', path: '/chizu/#/today', clock: '10:00' }); await p.waitForSelector('.cz-page'); await p.waitForTimeout(700); p.F = (fn, a) => p.evaluate(`Promise.all([import('/chizu/flow/index.mjs'), import('/chizu/core/store.mjs')]).then(([F, { store: S }]) => (${fn})({ F, S, a: ${JSON.stringify(a) ?? 'undefined'} }))`); return p; };
  await Promise.all([
    T('一句話變成流程：時間、步驟、簡體字都對', async () => {
      const p = await start(), r = await p.F(async ({ F, a }) => { const out = {}; for (const t of a) { const g = await F.generateFlow(t); out[t] = [F.describeTrigger(g.flow.trigger), F.order(g.flow).map((id) => g.flow.nodes.find((n) => n.id === id).type).join(' '), g.by, g.left.length, g.flow.nodes[0].y !== null]; } return out; }, Object.keys(SAY));
      for (const [t, [when, steps]] of Object.entries(SAY)) { assert.equal(r[t][0], when, t); assert.deepEqual(r[t][1].split(' ').sort(), steps.split(' ').sort(), t); assert.deepEqual(r[t].slice(2), ['rules', 0, true], t); }
    }),
    T('不確定的會問，選了就照選的；沒聽懂的說出來', async () => {
      const p = await start(), r = await p.F(async ({ F }) => { const a = await F.generateFlow('每天整理待辦通知我'), b = await F.generateFlow('每天整理待辦通知我', { answers: { time: '18:00' } }), c = await F.generateFlow('整理待辦寫成筆記'), d = await F.generateFlow('整理待辦寫成筆記', { answers: { start: 'day' } }), e = await F.generateFlow('每天早上八點讀取行程，幫我泡一杯咖啡，通知我'); return { q: a.questions.map((q) => [q.id, q.options.length > 1]), b: F.describeTrigger(b.flow.trigger), c: c.questions[0].id, d: F.describeTrigger(d.flow.trigger), e: [e.left, e.notes, e.flow.nodes.length] }; });
      assert.deepEqual(r.q, [['time', true]]); assert.equal(r.b, '每天 18:00'); assert.equal(r.c, 'start'); assert.equal(r.d, '每天 07:00'); assert.match(r.e[0].join(), /咖啡/); assert.match(r.e[1].join(), /沒有聽懂/); assert.equal(r.e[2], 2);
    }),
    T('用說的修改：改時間、拿掉、加上、先問我；白話說明', async () => {
      const p = await start(), r = await p.F(async ({ F }) => { const { flow } = await F.generateFlow('每天早上七點整理今天的行程和待辦，寫成一份簡報，通知我'), go = async (t) => { const x = await F.editFlow(flow, t); return [F.describeTrigger(x.flow.trigger), x.flow.nodes.map((n) => n.type).join(' '), x.changes.length, x.left, F.validate(x.flow).filter((v) => v.level === 'error').length]; }; return { a: await go('改成晚上八點'), b: await go('改成每週一早上九點'), c: await go('不要通知'), d: await go('最後存成檔案'), e: await go('寫筆記之前先給我看'), f: (await F.editFlow(flow, '改名叫「早安」')).flow.title, say: F.explainFlow(flow) }; });
      assert.equal(r.a[0], '每天 20:00'); assert.equal(r.b[0], '每週一 09:00'); assert.doesNotMatch(r.c[1], /notification/); assert.match(r.d[1], /file\.write/); assert.match(r.e[1], /user\.approval/); assert.equal(r.f, '早安'); for (const k of 'abcde') { assert.ok(r[k][2] > 0, k); assert.deepEqual([r[k][3], r[k][4]], [[], 0], k); } assert.match(r.say, /每天 07:00，先同時讀取行程.*最後/);
    }),
    T('模板：每個都排得出來，填好必填就沒有錯，權限說得出來', async () => {
      const p = await start(), r = await p.F(async ({ F, S }) => { const n = S.create('note', { title: '日誌' }).id, c = S.create('collection', { title: '庫', fields: [] }).id, out = [], ids = new Set(); for (const t of F.TEMPLATES) { const v = {}; for (const x of t.vars) if (x.required && x.default === undefined) v[x.id] = { place: { lat: 25, lng: 121, name: '家' }, connection: 'conn_x', object: n, collection: c, toggle: true }[x.type] ?? (x.id === 'target' ? 'device' : x.id === 'repo' ? 'a/b' : 'https://a.test/x'); const f = t.make(v), bad = F.validate(f).filter((x) => x.level === 'error').map((x) => x.text), perms = F.neededPermissions(f); if (bad.length) out.push(t.id + '：' + bad); if (ids.has(t.id)) out.push('重複 ' + t.id); ids.add(t.id); if (!F.SHELVES.some((s) => s.id === t.group)) out.push(t.id + ' 沒有分類'); if (f.nodes.some((k) => k.x === null)) out.push(t.id + ' 沒有排位置'); if (!perms.length) out.push(t.id + ' 沒有權限'); if (!F.explainFlow(f)) out.push(t.id + ' 沒有說明'); } return { out, n: F.TEMPLATES.length }; });
      assert.deepEqual(r.out, []); assert.ok(r.n >= 36, r.n);
    })
  ].filter(Boolean));
});
