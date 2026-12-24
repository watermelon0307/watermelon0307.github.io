// 生成的流程和模板真的放進引擎跑一次：每一步都做得完，結果也對。天氣和文章用假的回應，不連網。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

const prepare = async () => {
  const F = await import('/chizu/flow/index.mjs'), { generateFlow } = await import('/chizu/flow/generate.mjs'), { store } = T, day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv'), at = (n, h) => new Date(`${day(n)}T${String(h).padStart(2, '0')}:00:00`).toISOString();
  const add = (kind, o) => store.create(kind, o); add('task', { title: '交報告', due: day(0) }); add('task', { title: '買牛奶', due: day(-1) }); add('task', { title: '下個月的事', due: day(25) }); const task = add('task', { title: '整理桌面', status: 'done', doneAt: new Date().toISOString() });
  const event = (add('event', { title: '開會', startAt: at(0, 14), endAt: at(0, 15) }), add('event', { title: '期末考', startAt: at(1, 9), endAt: at(1, 11) })), note = add('note', { title: '讀書筆記：光合作用', text: '光合作用是植物用光能把二氧化碳和水變成葡萄糖。葉綠體是進行光合作用的地方。明天要交作業。', tags: ['讀書'] });
  const days = [0, 1, 2, 3, 4, 5, 6], daily = { time: days.map(day), weather_code: [61, 61, 0, 0, 1, 2, 3], temperature_2m_max: days.map(() => 22), temperature_2m_min: days.map(() => 15), precipitation_probability_max: [80, 90, 10, 0, 0, 0, 0] };
  const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>站</title><item><title>第一篇</title><link>https://example.com/1</link><description>內容一</description><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
  T.net({ 'geocoding-api': JSON.stringify({ results: [{ name: '台北', latitude: 25, longitude: 121.5, country: '台灣', timezone: 'Asia/Taipei' }] }), 'api.open-meteo': JSON.stringify({ latitude: 25, longitude: 121.5, timezone: 'Asia/Taipei', current: { temperature_2m: 20, weather_code: 3 }, daily, hourly: { time: [], temperature_2m: [], precipitation_probability: [], weather_code: [] } }), 'example.com': feed });
  const real = (d) => ({ ...d, ...(d.note && { noteId: note.id, title: note.title, text: note.text, note: { ...d.note, id: note.id, title: note.title, text: note.text } }), ...(d.task && { taskId: task.id, task: { ...d.task, id: task.id, title: task.title } }), ...(d.event && { eventId: event.id, event: { ...d.event, id: event.id, title: event.title } }) });
  // 跑完一條流程；要你確認的一律同意。回傳狀態和出錯的步驟
  window.go = async (flow) => {
    const saved = store.create('flow', { ...F.normalize(flow), executionMode: 'auto', granted: F.neededPermissions(F.normalize(flow)) }), h = F.runFlow(saved.id, { data: real(F.sampleData(flow.trigger)) });
    const poke = setInterval(() => { const run = h.run?.peek?.(); for (const [k, n] of Object.entries(run?.nodes || {})) if (n.status === 'approval') F.approve(run.id, k, { ok: true, value: n.ask?.value }); }, 50), r = await Promise.race([h.done, T.sleep(8000).then(() => ({ status: '沒有結束', nodes: {} }))]); clearInterval(poke);
    const bad = Object.entries(r.nodes || {}).filter(([, n]) => n.error).map(([k, n]) => `${k}：${n.error.message}`); return { status: r.status, bad, done: Object.entries(r.nodes || {}).filter(([, n]) => n.status === 'done').map(([k]) => k), text: `${r.status}${bad.length ? ' ' + bad.join('；') : ''}` };
  };
  window.say = async (text) => (await generateFlow(text, { ai: false, ctx: { now: new Date().toISOString(), tz: 'Asia/Taipei', place: '台北', flows: [], notes: [], projects: [], collections: [], folders: [], connections: [] } })).flow; window.day = day;
};
// 實驗室的頁面只載了節點，沒有載模組。「購物整理」用的是廚房的工具（tool.shopping_list、tool.merge_shopping），所以把廚房也載進來，等工具到齊
const kitchen = async () => { await import('/chizu/modules/kitchen/module.mjs'); await (await import('/chizu/core/registry.mjs')).moreReady(); };
const lab = (fn) => withLab(async (page) => { await page.evaluate(kitchen); await page.evaluate(prepare); await fn(page); });

test('不用連線、不用檔案的模板，填好就能從頭跑到尾', () => lab(async (page) => {
  const rows = await page.evaluate(async () => {
    const { TEMPLATES } = await import('/chizu/flow/templates/index.mjs'), out = [], VALUE = { text: '範例', place: '台北', date: day(5), toggle: true, multi: ['a'] };
    for (const t of TEMPLATES) {
      const hard = t.needs.some((n) => n.kind === 'conn' || (n.kind === 'ai' && n.id !== 'text')) || t.vars.some((v) => v.required && ['file', 'connection'].includes(v.type) && v.default === undefined), vars = Object.fromEntries(t.vars.map((v) => [v.id, v.default !== undefined && v.type !== 'toggle' ? v.default : v.id === 'url' ? 'https://example.com/feed' : VALUE[v.type]]).filter(([, v]) => v !== undefined)), flow = t.make(vars);
      if (hard || ['file.added', 'location'].includes(flow.trigger.type) || flow.nodes.some((n) => n.type === 'logic.wait' || n.type === 'backup.run')) continue; const r = await go(flow); out.push([t.title, r.text]);
    }
    return out;
  });
  assert.ok(rows.length > 30, `只跑了 ${rows.length} 個`); assert.deepEqual(rows.filter(([, s]) => s !== 'completed'), []);
}));
test('生成的流程做的事就是句子說的', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const { store } = T, due = () => Object.fromEntries(store.all('task').map((t) => [t.title, t.due])), out = {};
    const rain = await say('每天晚上九點如果明天會下雨就提醒我帶傘，不然提醒我帶太陽眼鏡'), ran = await go(rain); out.rain = [ran.status, rain.nodes.filter((n) => n.type === 'notification.send' && ran.done.includes(n.id)).map((n) => n.name)];
    const count = store.all('note').length, brief = await go(await say('每天早上七點整理今天的行程、天氣和待辦')); out.brief = [brief.status, store.all('note').length - count]; const text = JSON.stringify(store.all('note').find((n) => n.title.startsWith('晨間整理'))?.blocks || ''); out.missing = ['交報告', '開會', '帶傘'].filter((w) => !text.includes(w));
    out.moved = [(await go(await say('每天晚上十點把今天沒做完的待辦移到明天'))).status, due()]; out.days = [day(1), day(25)];
    out.quiet = (await go(await say('每天早上八點，待辦超過九個才通知我'))).done; return out;
  });
  assert.deepEqual(r.rain, ['completed', ['提醒我帶傘']]); assert.deepEqual(r.brief, ['completed', 1]); assert.deepEqual(r.missing, [], '沒有模型時，簡報也要有待辦、行程和天氣');
  assert.equal(r.moved[0], 'completed'); const [tomorrow, later] = r.days; assert.equal(r.moved[1].交報告, tomorrow); assert.equal(r.moved[1].下個月的事, later, '下個月的不能被移動'); assert.ok(!r.quiet.some((id) => /notice|notify|tell/.test(id)), '沒超過九個就不該通知');
}));
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
