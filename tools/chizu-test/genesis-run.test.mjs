// 造物的規格、執行環境、自動測試（不開瀏覽器）
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../../chizu/genesis/index.mjs';
import { Runtime, quietUI } from '../../chizu/genesis/runtime.mjs';
import * as spec from '../../chizu/genesis/spec.mjs';
import { drawn } from '../../chizu/genesis/node.mjs';

after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));                      // 載入資料層之後 Node 不會自己結束
const errors = (l) => l.filter((x) => x.level === 'error').map((x) => x.text), app = () => G.normalizeApp(G.animeApp).spec;
const page = (children, more = {}) => ({ name: '試', pages: [{ id: 'home', title: '首頁', children }], tables: [{ id: 'books', name: '書', fields: [{ id: 'state', name: '狀態', type: 'select', options: ['想看', '看完'] }, { id: 'pages', name: '頁數', type: 'number' }], rows: [{ title: '甲', state: '想看', pages: 100 }, { title: '乙', state: '看完', pages: 200 }] }], ...more });
const start = (json, answers) => { const ui = quietUI(answers), rt = new Runtime({ spec: G.normalizeApp(json).spec, memory: true, ui }); return { rt, ui, ctx: (more) => ({ rt, screen: 'home', params: {}, form: rt.form('t'), ...more }) }; };

test('說明文件裡的完整例子是對的', () => { const md = readFileSync(new URL('../../chizu/genesis/GENESIS.md', import.meta.url), 'utf8'), json = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]).find((x) => x.includes('"pages"')); assert.ok(json); assert.deepEqual(G.validateApp(json), []); });
test('動漫收藏館沒有任何錯誤或提醒，助手與流程也看得懂', async () => { assert.deepEqual(G.validateApp(G.animeApp), []); const flow = await import('../../chizu/flow/index.mjs'); await import('../../chizu/flow/nodes/index.mjs'); const bad = flow.validate(flow.normalize(G.animeApp.automations[0].flow)).filter((x) => x.level === 'error' && !/資料庫/.test(x.text)); assert.deepEqual(bad, []); });
test('每一種元件都有畫面，拖進來的樣子都是合法的規格', () => {
  const all = G.kit(), views = new Set(drawn()); assert.ok(all.length >= 120); assert.deepEqual(all.filter((c) => !views.has(c.type)).map((c) => c.type), []);
  const bad = all.flatMap((c) => { const n = { ...G.makeNode(c.type), id: 'n1' }; if (c.data === 'list') n.data = { table: 'books' }; if (c.data === 'chart') n.data = { table: 'books', group: 'state', calc: 'count' }; for (const p of c.props) if (p.type === 'table' && !n.props?.[p.id]) n.props = { ...n.props, [p.id]: 'books' }; const more = [...new Set([...JSON.stringify({ ...G.defaultsOf(c.type), ...n.props }).matchAll(/item\.(\w+)/g)].map((m) => m[1]))].filter((x) => !['title', 'id'].includes(x)), base = page([n]); base.tables[0].fields = [...base.tables[0].fields, ...more.map((x) => ({ id: x, name: x, type: 'text' }))]; return errors(G.validateApp(base)).map((t) => c.type + '：' + t); }); assert.deepEqual(bad, []);
});
test('寫法不標準的規格會整理成看得懂的', () => {
  const { spec: s } = G.normalizeApp({ title: '清單', screens: [{ name: 'Home', components: [{ type: 'h1', text: '嗨' }, { type: 'vstack', children: [{ type: 'btn', text: '加', onClick: { do: 'toast', text: '好' } }] }] }] });
  assert.equal(s.name, '清單'); const [h, box] = s.pages[0].children; assert.equal(h.type, 'heading'); assert.equal(box.type, 'stack'); assert.equal(box.children[0].on.click[0].do, 'notify'); assert.ok(h.id && box.children[0].id);
});
test('檢查得出不存在的頁、表、欄位、寫錯的算式', () => {
  const l = errors(G.validateApp(page([{ id: 'a', type: 'button', props: { text: '去' }, on: { click: [{ do: 'go', page: 'nowhere' }, { do: 'create', table: 'none', values: {} }, { do: 'update', table: 'books', id: '1', values: { color: 'x' } }] } }, { id: 'b', type: 'text', props: { text: '{{books.count + }}' } }]))); assert.ok(l.length >= 4, l.join('\n')); assert.ok(l.some((t) => t.includes('nowhere')) && l.some((t) => t.includes('none')) && l.some((t) => t.includes('color')));
});
test('步驟：新增、條件、每一筆、抓錯、迴圈有上限', async () => {
  const { rt, ui, ctx } = start(page([], { vars: [{ id: 'n', type: 'number', value: 0 }] }));
  await rt.play([{ do: 'create', table: 'books', values: { title: '丙', state: '想看', pages: 50 }, as: 'made' }, { do: 'each', list: '{{books.rows}}', as: 'b', steps: [{ do: 'if', if: '{{b.state == "想看"}}', then: [{ do: 'add', var: 'n', by: '{{b.pages}}' }] }] }, { do: 'notify', text: '{{made.title}} {{vars.n}}' }], ctx());
  assert.equal(rt.table('books').items.length, 3); assert.equal(rt.vars.get('n'), 150); assert.ok(ui.said.some((s) => JSON.stringify(s).includes('丙 150')));
  await rt.play([{ do: 'try', steps: [{ do: 'fail', message: '壞了' }], catch: [{ do: 'set', var: 'n', value: '{{error.message}}' }] }], ctx()); assert.equal(rt.vars.get('n'), '壞了');
  await rt.play([{ do: 'set', var: 'n', value: 0 }, { do: 'repeat', while: 'true', steps: [{ do: 'add', var: 'n', by: 1 }], max: 30 }], ctx()); assert.equal(Number(rt.vars.get('n')), 30);
});
test('篩選的值是空的就等於全部；計數跟著資料變', () => { const { rt, ctx } = start(page([], { vars: [{ id: 'tab', value: '' }] })), src = rt.table('books'), q = { filter: { state: '{{vars.tab}}' } }, see = () => G.queryRows(src, q, (v) => rt.resolve(v, ctx())).items.map((x) => x.title); assert.deepEqual(see(), ['甲', '乙']); rt.vars.set('tab', '看完'); assert.deepEqual(see(), ['乙']); assert.equal(rt.resolve('{{books.by.state.想看}} / {{books.sum.pages}}', ctx()), '1 / 300'); });
test('刪除會先問；按取消什麼都不做', async () => { const { rt, ctx } = start(page([]), { confirm: false }), id = rt.table('books').items[0].id; await rt.play([{ do: 'delete', table: 'books', id, confirm: '要刪嗎？' }], ctx()); assert.equal(rt.table('books').items.length, 2); });
test('自動測試把範例的每個動作都跑過', async () => { const l = await G.runTests(app()); assert.ok(l.length >= 12); assert.deepEqual(l.filter((t) => !t.ok).map((t) => t.title + t.errors), []); });
test('搬動、複製、刪除節點', () => {
  let s = app(); const first = s.pages[0].children[0].id, last = s.pages[0].children.at(-1).id; s = spec.moveNodes(s, [last], { into: 'home', index: 0 }); assert.equal(s.pages[0].children[0].id, last); assert.equal(s.pages[0].children[1].id, first); s = spec.moveNodes(s, [last], { into: 'home', index: 3 }); assert.equal(s.pages[0].children[2].id, last);
  const r = spec.duplicateNode(s, 'now_row'), copy = spec.findNode(r.spec, r.id); assert.equal(copy.index, spec.findNode(r.spec, 'now_row').index + 1); const ids = []; spec.walkApp(r.spec, (n) => { ids.push(n.id); }); assert.equal(new Set(ids).size, ids.length);
  assert.equal(spec.findNode(spec.moveNodes(s, ['now'], { into: 'now_row', index: 0 }), 'now')?.screen.id, 'watching'); assert.equal(spec.findNode(spec.removeNodes(s, ['now']), 'now_title'), null);
});
test('匯出再匯入是同一個應用，並先說清楚會用到什麼', async () => { const net = page([{ id: 'a', type: 'button', props: { text: '查' }, on: { click: [{ do: 'http', url: 'https://example.com/a', as: 'r' }] } }]), s = G.normalizeApp(net).spec, back = G.importApp(await G.exportApp(s)); assert.deepEqual(back.errors, []); assert.deepEqual(back.spec.pages, s.pages); assert.ok(back.needs.some((n) => n.id === 'net:example.com')); });
