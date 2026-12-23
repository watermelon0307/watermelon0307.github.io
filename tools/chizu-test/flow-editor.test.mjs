// 節點編輯器：畫布上的動作有沒有正確變成流程的修改。
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineNode, nodeType } from '../../chizu/flow/registry.mjs';
import { normalize, connect, layout, boxOf, addNode, setNode } from '../../chizu/flow/model.mjs';
import { docOf, patchesTo, fromPatches, settle, isNeat, moveHome, arranged, portsFor, tailOf, canSwap, swapUp } from '../../chizu/modules/flow/editor/doc.mjs';

const make = (d) => { if (!nodeType(d.type)) defineNode({ group: 'action', icon: 'puzzle', fields: [{ id: 'text', type: 'longtext', label: '內容' }], outputs: [{ id: 'text', name: '文字', type: 'text' }], run: async () => ({}), ...d }); };
make({ type: 'test.step', name: '步驟' });
make({ type: 'logic.if', name: '如果', group: 'logic', ports: [{ id: 'true', label: '成立' }, { id: 'false', label: '不成立' }] });
make({ type: 'logic.foreach', name: '每一筆', group: 'logic', container: true });
const step = (id, more = {}) => ({ id, type: 'test.step', name: id, ...more });
const flowOf = (nodes, more = {}) => layout(normalize({ id: 'flow_1', title: '測試', nodes, ...more }));
const byId = (f, id) => f.nodes.find((n) => n.id === id);
// 假的畫布：只要會記得文件、會套用 patches
function board(doc) {
  const s = { doc: structuredClone(doc), getDoc: () => s.doc, apply(list) {
    for (const p of list) { const k = p.kind + 's'; if (p.op === 'add') s.doc[k].push(structuredClone(p.value)); else if (p.op === 'del') s.doc[k] = s.doc[k].filter((x) => x.id !== p.id); else { const o = s.doc[k].find((x) => x.id === p.id); for (const [key, v] of Object.entries(p.value)) { const [a, b] = key.split('.'); if (b) o[a] = { ...o[a], [b]: v }; else o[key] = v; } } }
  } };
  return s;
}

test('流程變成畫布：每一步一個節點、每條接線一條線，分支有兩個有名字的出口', () => {
  const f = flowOf([step('a'), { id: 'if1', type: 'logic.if', dependsOn: ['a'] }, step('b', { dependsOn: ['if1:true'] }), step('c', { dependsOn: ['if1:false'] })]), d = docOf(f);
  assert.deepEqual(d.nodes.map((n) => n.id).sort(), ['a', 'b', 'c', 'if1', 'trigger']); assert.equal(d.edges.length, 4);
  assert.deepEqual(portsFor(f, byId(f, 'if1')).filter((p) => p.kind === 'out').map((p) => p.label), ['成立', '不成立']);
});
test('畫布追得上流程：套用差異之後就沒有差異了', () => {
  const f = flowOf([step('a'), step('b', { dependsOn: ['a'] })]), s = board(docOf(f)), g = settle(f, addNode(f, 'test.step', { after: 'a' }).flow);
  s.apply(patchesTo(s, docOf(g))); assert.deepEqual(patchesTo(s, docOf(g)), []); assert.equal(s.doc.edges.length, 3);
});
test('搬位置只改位置', () => {
  const f = flowOf([step('a')]), { flow } = fromPatches(f, [{ op: 'set', kind: 'node', id: 'a', value: { x: 400.4, y: 90 } }]);
  assert.deepEqual([byId(flow, 'a').x, byId(flow, 'a').y], [400, 90]); assert.equal(flow.trigger, f.trigger);
});
test('刪掉中間一步，前後會接起來；觸發器刪不掉', () => {
  const f = flowOf([step('a'), step('b', { dependsOn: ['a'] }), step('c', { dependsOn: ['b'] })]), del = (id) => ({ op: 'del', kind: 'node', id, prev: {} });
  const r = fromPatches(f, [del('b'), { op: 'del', kind: 'edge', id: 'a>b', prev: { from: { node: 'a', port: 'out' }, to: { node: 'b' } } }]);
  assert.deepEqual(byId(r.flow, 'c').dependsOn, ['a']); assert.match(fromPatches(f, [del('trigger')]).said[0], /不能刪除/);
});
test('接線、改接、剪線', () => {
  const f = flowOf([step('a'), step('b'), step('c', { dependsOn: ['a'] })]), line = (from, to) => ({ from: { node: from, port: 'out' }, to: { node: to, port: 'in' } });
  const one = fromPatches(f, [{ op: 'add', kind: 'edge', id: 'x', value: line('a', 'b') }]).flow; assert.deepEqual(byId(one, 'b').dependsOn, ['a']);
  const two = fromPatches(one, [{ op: 'set', kind: 'edge', id: 'a>c', value: { from: { node: 'b', port: 'out' } }, prev: { from: { node: 'a', port: 'out' }, to: { node: 'c', port: 'in' } } }]).flow; assert.deepEqual(byId(two, 'c').dependsOn, ['b']);
  const three = fromPatches(two, [{ op: 'del', kind: 'edge', id: 'b>c', prev: line('b', 'c') }]).flow; assert.deepEqual(byId(three, 'c').dependsOn, []);
  const loop = fromPatches(two, [{ op: 'add', kind: 'edge', id: 'y', value: line('c', 'a') }]); assert.equal(loop.flow, two); assert.match(loop.said[0], /一圈/);
});
test('貼上兩步：新的代號、裡面的線與變數一起改，接在選到的後面', () => {
  const f = flowOf([step('step'), step('step2', { dependsOn: ['step'], params: { text: '看 {{step.text}} 和 {{vars.x}}' } })]), g = flowOf([step('last')], { id: 'flow_2' });
  const add = (id, n, x) => ({ op: 'add', kind: 'node', id, value: { id, type: 'step', x, y: 0, w: 224, h: 68, parentId: null, data: { step: byId(f, n), from: 'flow_1' } } });
  const r = fromPatches(g, [add('n1', 'step', 10), add('n2', 'step2', 300), { op: 'add', kind: 'edge', id: 'e', value: { from: { node: 'n1', port: 'out' }, to: { node: 'n2', port: 'in' } } }], { after: 'last' });
  const [a, b] = [r.names.get('n1'), r.names.get('n2')]; assert.deepEqual(byId(r.flow, a).dependsOn, ['last']); assert.deepEqual(byId(r.flow, b).dependsOn, [a]); assert.equal(byId(r.flow, b).params.text, `看 {{${a}.text}} 和 {{vars.x}}`);
});
test('拖進迴圈：外面的前後接起來，在裡面接到最後一步；拖出來接在迴圈後面', () => {
  const f = flowOf([step('a'), step('b', { dependsOn: ['a'] }), { id: 'loop1', type: 'logic.foreach', dependsOn: ['b'] }, step('in1', { parent: 'loop1' })]);
  const g = moveHome(f, ['b'], 'loop1'); assert.deepEqual([byId(g, 'b').parent, byId(g, 'b').dependsOn, byId(g, 'loop1').dependsOn], ['loop1', ['in1'], ['a']]); assert.equal(tailOf(g, 'loop1').id, 'b');
  const h = moveHome(g, ['in1'], null); assert.deepEqual([byId(h, 'in1').parent, byId(h, 'in1').dependsOn, byId(h, 'b').dependsOn], [null, ['loop1'], []]);
  assert.equal(moveHome(f, ['loop1'], 'loop1'), f);
});
test('整齊的流程加一步之後還是整齊；自己排過的只讓出位子', () => {
  const f = flowOf([step('a'), step('b', { dependsOn: ['a'] }), step('c', { dependsOn: ['b'] })]); assert.ok(isNeat(f));
  assert.ok(isNeat(settle(f, addNode(f, 'test.step', { after: 'a' }).flow)));
  const own = setNode(f, 'c', { y: byId(f, 'c').y + 300 }), g = settle(own, addNode(own, 'test.step', { after: 'a', id: 'x' }).flow);
  assert.ok(!isNeat(g)); const at = (id) => boxOf(g, byId(g, id)); assert.ok(at('b').x >= at('x').x + at('x').w + 40); assert.equal(byId(g, 'c').y, byId(own, 'c').y); assert.equal(byId(g, 'a').x, byId(own, 'a').x);
});
test('便條與群組存在流程裡；群組剩一個就解散', () => {
  const f = flowOf([step('a'), step('b')], { notes: [{ id: 'n1', x: 0, y: 0, w: 200, h: 100, text: '嗨' }] });
  const g = fromPatches(f, [{ op: 'add', kind: 'node', id: 'g1', value: { id: 'g1', type: 'group', data: { text: '早上' } } }, ...['a', 'b'].map((id) => ({ op: 'set', kind: 'node', id, value: { groupId: 'g1' } }))]).flow;
  assert.equal(g.groups[0].name, '早上'); assert.equal(docOf(g).nodes.find((n) => n.id === 'a').groupId, 'g1');
  const h = fromPatches(g, [{ op: 'del', kind: 'node', id: 'b', prev: {} }, { op: 'set', kind: 'node', id: 'n1', value: { 'data.text': '改過', w: 260 } }]).flow; assert.equal(h.groups.length, 0); assert.deepEqual([h.notes[0].text, h.notes[0].w], ['改過', 260]);
});
test('自動排列時起點不動', () => { const f = setNode(flowOf([step('a')]), 'trigger', { x: 500, y: 700 }); assert.deepEqual([arranged(f).trigger.x, arranged(f).trigger.y], [500, 700]); });
test('往前移一步：和前一步對調，線和位置跟著換；分岔的地方不給換', () => {
  const f = flowOf([step('a'), step('b', { dependsOn: ['a'] }), step('c', { dependsOn: ['b'] })]);
  assert.equal(canSwap(f, 'c'), 'b'); assert.equal(canSwap(f, 'a'), null);
  const g = swapUp(f, 'c'), dep = (id) => byId(g, id).dependsOn.join(); assert.deepEqual([dep('a'), dep('c'), dep('b')], ['', 'a', 'c']); assert.equal(byId(g, 'c').x, byId(f, 'b').x);
  assert.equal(canSwap(flowOf([...f.nodes, step('d', { dependsOn: ['b'] })]), 'c'), null);
});
