// 節點放進真的引擎裡跑：變數怎麼接、分支、迴圈、出錯的路、撤銷、只看預覽、觸發。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

const engine = async () => {
  const F = await import('/chizu/flow/index.mjs'); window.F = F;
  // nodes：[代號, 型別, 參數, 接在誰後面, 其他]
  window.flowOf = (nodes, more = {}) => { const f = F.normalize(F.blankFlow({ title: '測試', executionMode: 'auto', trigger: { type: 'manual' }, ...more, nodes: nodes.map(([id, type, params = {}, dependsOn = [], extra = {}]) => ({ id, type, name: F.nodeType(type)?.name || type, params, dependsOn: [].concat(dependsOn), ...extra })) })); return { ...f, granted: F.neededPermissions(f) }; };
  window.go = async (f, o = {}) => { const saved = f.id && T.store.peek(f.id) ? f : T.store.create('flow', f), h = F.runFlow(saved.id, o), r = await Promise.race([h.done, T.sleep(20000).then(() => ({ status: '沒有結束', nodes: h.run?.peek?.()?.nodes }))]); return { ...T.plain(r), flowId: saved.id }; };
};
const lab = (fn) => withLab(async (page) => { await page.evaluate(engine); await fn(page); }), brief = (r) => JSON.stringify({ s: r.status, e: r.error, n: Object.fromEntries(Object.entries(r.nodes || {}).map(([k, v]) => [k, [v.status, v.error?.message]])) });

test('讀待辦 → 判斷 → 建立筆記並通知：變數接得起來，沒走到的那條略過', () => lab(async (page) => {
  const r = await page.evaluate(async () => { const { store } = T; store.create('task', { title: '交報告', due: new Date().toLocaleDateString('sv') }); return { run: await go(flowOf([['todo', 'tasks.get_pending', { scope: 'today' }], ['check', 'logic.if', { conditions: { op: 'and', rules: [{ left: '{{todo.count}}', op: 'gt', right: '0' }] } }, 'todo'], ['write', 'note.create', { title: '今天的待辦', content: '{{todo.text}}' }, 'check:true'], ['tell', 'notification.send', { title: '做好了', body: '{{write.title}}：{{todo.count}} 件' }, 'write'], ['rest', 'note.create', { title: '今天沒事' }, 'check:false']])), notes: T.plain(store.all('note')) }; });
  assert.equal(r.run.status, 'completed', brief(r.run)); assert.deepEqual(r.notes.map((n) => n.title), ['今天的待辦']); assert.match(JSON.stringify(r.notes[0]), /交報告/); assert.equal(r.run.nodes.rest.status, 'skipped'); assert.equal(r.notes[0].source, 'flow');
}));

test('迴圈逐筆處理、程式碼、逐筆篩選、設定變數', () => lab(async (page) => {
  const r = await page.evaluate(async () => { const f = flowOf([['data', 'data.set', { vars: { 清單: '甲\n乙\n丙' } }], ['each', 'logic.foreach', { list: '{{data.清單}}', max: 10 }, 'data'], ['one', 'task.create', { title: '處理 {{item}}' }, [], { parent: 'each' }], ['js', 'code.js', { input: { n: '{{each.count}}' }, code: 'return Array.from({ length: input.n }, (_, i) => ({ title: "第" + (i + 1), price: (i + 1) * 10 }))' }, 'each'], ['big', 'data.filter', { list: '{{js.result}}', conditions: { op: 'and', rules: [{ left: '{{item.price}}', op: 'gt', right: '10' }] } }, 'js'], ['save', 'inbox.add', { text: '{{big.count}} 筆：{{big.items}}' }, 'big']]); return { run: await go(f), tasks: T.store.all('task').map((t) => t.title).sort(), box: T.store.all('inbox').map((x) => x.content || x.title) }; });
  assert.equal(r.run.status, 'completed', brief(r.run)); assert.deepEqual(r.tasks, ['處理 丙', '處理 乙', '處理 甲'].sort()); assert.match(r.box.join(), /2 筆：.*第2.*第3/s);
}));

// 樣板裡的 {{item.…}} 要逐筆換，所以欄位標了 raw:true，引擎的 resolveParams 要認得它
test('轉換格式：每一筆各自套用樣板', { todo: '等 flow/expr.mjs 的 resolveParams 認得 raw:true' }, () => lab(async (page) => {
  const r = await page.evaluate(async () => { const f = flowOf([['js', 'code.js', { code: 'return [{ title: "第1", price: 10 }, { title: "第2", price: 20 }]' }], ['shape', 'data.transform', { list: '{{js.result}}', as: 'text', template: '{{item.title}}＝{{item.price * 2}}' }, 'js'], ['save', 'inbox.add', { text: '{{shape.text}}' }, 'shape']]); return { run: await go(f), box: T.store.all('inbox').map((x) => x.content || x.title) }; });
  assert.equal(r.run.status, 'completed', brief(r.run)); assert.match(r.box.join(), /第1＝20\n第2＝40/);
}));

test('某一步失敗走「出錯時」：說得出原因，撤銷這次改過的；你後來改過的不動', () => lab(async (page) => {
  const r = await page.evaluate(async () => { T.net({}); const f = flowOf([['a', 'note.create', { title: '會被撤銷', content: 'x' }], ['web', 'http.request', { url: 'https://closed.example.com/x' }, 'a', { retry: { times: 0 }, onError: { mode: 'branch' } }], ['why', 'error.catch', {}, 'web:error'], ['back', 'error.undo', {}, 'why'], ['log', 'inbox.add', { text: '{{why.node}}：{{why.message}}（還原 {{back.undone}} 個）' }, 'back']], { limits: { maxRetries: 0 } }); return { run: await go(f), notes: T.store.all('note').length, box: T.store.all('inbox').map((x) => x.content || x.title).join() }; });
  assert.match(r.run.status, /completed|partial|recovered/, brief(r.run)); assert.equal(r.notes, 0, brief(r.run)); assert.match(r.box, /連到網址：.*還原 1 個/);
}));

test('只看預覽：會改東西的不動手，照樣走得完', () => lab(async (page) => {
  const r = await page.evaluate(async () => { const f = flowOf([['a', 'note.create', { title: '甲', content: '乙' }], ['m', 'mail.send', { to: 'a@example.com', subject: '主旨', body: '內容' }, 'a'], ['s', 'snapshot.create', {}, 'm'], ['b', 'backup.run', { target: 'device' }, 's']], { executionMode: 'draft' }); return { run: await go(f, { mode: 'draft' }), n: T.store.all('note').length + T.store.all('inbox').length, snaps: (await T.N.listSnapshots()).length }; });
  assert.equal(r.run.status, 'completed', brief(r.run)); assert.equal(r.n, 0); assert.equal(r.snaps, 0); assert.match(JSON.stringify(r.run.nodes.a.output), /會新增一則筆記/);
}));

test('停在這裡、等你確認、子流程、不等子流程', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const child = T.store.create('flow', flowOf([['w', 'data.set', { vars: { 結果: '子流程做好了' } }]], { title: '子流程', enabled: true })), stop = await go(flowOf([['x', 'logic.stop', { status: 'completed', message: '今天不用' }], ['after', 'note.create', { title: '不該出現' }, 'x']])), sub = await go(flowOf([['s', 'logic.subflow', { flowId: child.id, wait: true }], ['n', 'inbox.add', { text: '{{s.status}}' }, 's']])), bg = await go(flowOf([['s', 'logic.subflow', { flowId: child.id, wait: false }]]));
    const f = T.store.create('flow', flowOf([['ask', 'user.approval', { title: '可以嗎', show: '內容', allowEdit: true }], ['yes', 'note.create', { title: '{{ask.value}}' }, 'ask:approved'], ['no', 'note.create', { title: '被拒絕' }, 'ask:rejected']])), h = F.runFlow(f.id); let asked = null; for (let i = 0; i < 100 && !asked; i++) { await T.sleep(50); const n = h.run.peek().nodes?.ask; if (n && /waiting|approval/.test(n.status)) asked = T.plain(n); } F.approve(h.id, 'ask', { ok: true, value: '改過的標題' }); const done = T.plain(await Promise.race([h.done, T.sleep(8000)])); return { stop, sub, bg, asked, done, notes: T.store.all('note').map((n) => n.title), box: T.store.all('inbox').map((x) => x.title || x.content) };
  });
  assert.equal(r.stop.status, 'completed', brief(r.stop)); assert.ok(r.stop.nodes.after?.status !== 'done'); assert.equal(r.sub.status, 'completed', brief(r.sub)); assert.match(r.box.join(), /completed/); assert.equal(r.bg.status, 'completed', brief(r.bg)); assert.ok(r.asked, '有停下來問'); assert.equal(r.done?.status, 'completed', brief(r.done || {})); assert.deepEqual(r.notes, ['改過的標題']);
}));

test('觸發：新增待辦時自動執行；流程自己建立的不會再觸發自己', () => lab(async (page) => {
  const r = await page.evaluate(async () => { const until = async (fn) => { for (let i = 0; i < 160 && !fn(); i++) await T.sleep(50); }, all = () => T.store.all('task').map((t) => t.title).sort(), f = T.store.create('flow', { ...flowOf([['copy', 'task.create', { title: '跟進：{{trigger.task.title}}' }]], { title: '新待辦', trigger: { type: 'task.created' } }) }); await F.startFlows(); await F.setEnabled(f.id, true); await T.sleep(800); T.store.create('task', { title: '交報告' }); await until(() => all().length >= 2); await T.sleep(2000); return { tasks: all(), runs: (await F.listRuns({ flowId: f.id })).length, say: F.describeTrigger({ type: 'repeat', every: 'week', days: [1, 3, 5], time: '07:00' }) }; });
  assert.deepEqual(r.tasks, ['交報告', '跟進：交報告'].sort()); assert.match(r.say, /一.*三.*五.*07:00/);
}));
