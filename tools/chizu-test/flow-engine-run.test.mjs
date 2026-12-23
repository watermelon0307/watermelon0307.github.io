// 引擎：流程圖怎麼走、重試、逾時、迴圈、子流程、備援。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

test('流程圖：順序、同時、分支、合併、停用', () => withEngine(async ({ page, errors }) => {
  const r = await page.evaluate(async () => {
    const out = {}, e = (id, value, dependsOn = [], more = {}) => ({ id, type: 't.echo', params: { value, ...more }, dependsOn });
    let x = await run([e('a', 'A'), e('b', '{{a.value}}B', ['a']), e('c', '{{b}}C', ['b'])]); out.line = [x.status, x.nodes.c.output.value, x.ms >= 0, x.endedAt >= x.startedAt];
    x = await run([e('a', 1, [], { ms: 120 }), e('b', 1, [], { ms: 120 }), e('c', 1, [], { ms: 120 }), e('d', 1, [], { ms: 60 })], { limits: { maxParallelNodes: 2 } }); out.peak = T.peak;
    const cond = (v) => ({ conditions: { op: 'and', rules: [{ left: '{{a.value}}', op: 'gt', right: v }] } });
    x = await run([e('a', 5), { id: 'if1', type: 'logic.if', params: cond(3), dependsOn: ['a'] }, e('yes', 'Y', ['if1:true']), e('no', 'N', ['if1:false']), e('after', 'x', ['no']), e('join', 'J', ['yes', 'no']), { id: 'm', type: 'logic.merge', params: { mode: 'all' }, dependsOn: ['yes', 'after'] }]); out.branch = [x.status, stat(x), x.nodes.no.why, x.nodes.after.why];
    x = await run([e('slow', 1, [], { ms: 300 }), e('fast', 2, [], { ms: 5 }), { id: 'any', type: 'logic.merge', params: { mode: 'any' }, dependsOn: ['slow', 'fast'] }, e('end', 1, ['any'])]); out.any = [T.calls.indexOf('end') >= 0, x.nodes.any.ms < 200, x.status];
    x = await run([e('a', 1), { ...e('b', 2, ['a']), off: true }, e('c', 3, ['b'])]); out.off = stat(x);
    x = await run([e('a', 1), { id: 'if1', type: 'logic.if', params: cond(9), dependsOn: ['a'] }, e('x', 1, ['if1:true']), e('y', 1, ['if1:true']), { id: 'm', type: 'logic.merge', params: { mode: 'any' }, dependsOn: ['x', 'y'] }]); out.none = stat(x);
    return out;
  });
  assert.deepEqual(r.line, ['completed', 'ABC', true, true]); assert.equal(r.peak, 2, '同時最多兩步');
  assert.deepEqual(r.branch, ['completed', { a: 'done', if1: 'done', yes: 'done', no: 'skipped', after: 'skipped', join: 'done', m: 'done' }, 'branch', 'upstream']);
  assert.deepEqual(r.any, [true, true, 'completed']); assert.deepEqual(r.off, { a: 'done', b: 'skipped', c: 'done' }); assert.equal(r.none.m, 'skipped', '全部都沒走到才略過'); assert.deepEqual(errors, []);
}));

test('重試、Retry-After、備援、出錯時的四種走法', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, f = (params, onError) => [{ id: 'f', type: 't.fail', params, onError }, { id: 'n', type: 't.echo', params: { value: '{{f.value}}' }, dependsOn: ['f'] }];
    let x = await run(f({ times: 2, status: 503 }, { mode: 'stop', retries: 2, waitSeconds: 0.05 })); out.retry = [x.status, x.nodes.f.tries, T.tries.f];
    x = await run(f({ times: 1, status: 429, retryAfter: 1 }, { mode: 'stop', retries: 2, waitSeconds: 0.01 })); out.after = [x.status, T.times.f.at(-1) - T.times.f.at(-2)];
    x = await run(f({ times: 9, status: 401 }, { mode: 'stop', retries: 3, waitSeconds: 0.01 })); out.auth = [x.status, T.tries.f, x.error.code, x.error.node, x.nodes.n.status];
    x = await run(f({ times: 9, status: 500 }, { mode: 'stop', retries: 9, waitSeconds: 0.01 }), { limits: { maxRetries: 1 } }); out.cap = T.tries.f;
    x = await run(f({ times: 9, status: 500 }, { mode: 'stop', retries: 0, fallback: { type: 't.echo', params: { value: '備援' } } })); out.spare = [x.status, x.nodes.f.output.value, x.nodes.f.spare, x.nodes.n.output.value];
    x = await run(f({ times: 9 }, { mode: 'skip' })); out.skip = [x.status, stat(x)];
    x = await run([{ id: 'f', type: 't.fail', params: { message: '壞掉了' }, onError: { mode: 'branch' } }, { id: 'ok', type: 't.echo', dependsOn: ['f'] }, { id: 'catch', type: 'error.catch', dependsOn: ['f:error'] }]); out.branch = [x.status, stat(x), x.nodes.catch.output.message];
    x = await run([...f({ times: 9 }), { id: 'other', type: 't.echo', params: { ms: 30 } }, { id: 'later', type: 't.echo', dependsOn: ['other'] }], { errorPolicy: 'continue' }); out.go = [x.status, stat(x)];
    x = await run([...f({ times: 9 }), { id: 'other', type: 't.echo', params: { ms: 80 } }, { id: 'later', type: 't.echo', dependsOn: ['other'] }]); out.stop = [x.status, stat(x)];
    return out;
  });
  assert.deepEqual(r.retry, ['completed', 3, 3]); assert.equal(r.after[0], 'completed'); assert.ok(r.after[1] >= 950, `要等對方說的一秒，只等了 ${r.after[1]}`);
  assert.deepEqual(r.auth, ['failed', 1, 'auth', 'f', 'idle'], '帳密錯重試也沒用，只試一次'); assert.equal(r.cap, 2, '整條流程的重試上限優先');
  assert.deepEqual(r.spare, ['completed', '備援', '回聲', '備援']); assert.deepEqual(r.skip, ['partial', { f: 'failed', n: 'done' }]);
  assert.deepEqual(r.branch, ['partial', { f: 'failed', ok: 'skipped', catch: 'done' }, '壞掉了']);
  assert.deepEqual(r.go, ['partial', { f: 'failed', n: 'skipped', other: 'done', later: 'done' }]); assert.deepEqual(r.stop, ['failed', { f: 'failed', n: 'idle', other: 'done', later: 'idle' }], '正在做的做完，後面的不再開始');
}));

test('逾時：單步、整條；結束與取消', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}; let x = await run([{ id: 'a', type: 't.echo', params: { ms: 5000 }, timeoutSeconds: 0.2 }]); out.step = [x.status, x.error.code, x.ms < 1500];
    x = await run([{ id: 'a', type: 't.echo', params: { ms: 5000 } }, { id: 'b', type: 't.echo', dependsOn: ['a'] }], { limits: { timeoutSeconds: 1 } }); out.whole = [x.status, x.error.code, x.error.node, stat(x)];
    x = await run([{ id: 's', type: 'logic.stop', params: { status: 'completed', message: '今天不用做' } }, { id: 'b', type: 't.echo', dependsOn: ['s'] }]); out.stop = [x.status, stat(x), x.log.at(-1).text];
    const h = F.runFlow(flow([{ id: 'a', type: 't.echo', params: { ms: 5000 } }])); await until(() => h.run.peek().nodes.a.status === 'running'); h.cancel(); x = await h.done; out.cancel = [x.status, F.live.peek().get(x.id).peek().status, (await F.getRun(x.id)).status];
    return out;
  });
  assert.deepEqual(r.step, ['failed', 'timeout', true]); assert.deepEqual(r.whole, ['timed_out', 'timeout', 'a', { a: 'failed', b: 'idle' }]);
  assert.deepEqual(r.stop, ['completed', { s: 'done', b: 'idle' }, '今天不用做']); assert.deepEqual(r.cancel, ['cancelled', 'cancelled', 'cancelled']);
}));

test('迴圈：每一筆、同時跑、重複直到、上限、裡面出錯', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, inside = (id, type, params, more = {}) => ({ id, type, params, parent: 'each', ...more });
    let x = await run([{ id: 'list', type: 't.echo', params: { value: ['甲', '乙', '丙'] } }, { id: 'each', type: 'logic.foreach', params: { list: '{{list.value}}' }, dependsOn: ['list'] }, inside('one', 't.echo', { value: '{{index}}{{item}}' }), inside('two', 't.echo', { value: '{{one.value}}！' }, { dependsOn: ['one'] }), { id: 'end', type: 't.echo', params: { value: '{{each.results}}' }, dependsOn: ['each'] }]);
    out.each = [x.status, x.nodes.each.output.count, x.nodes.end.output.value.map((v) => v.value), Object.keys(x.nodes).filter((k) => k.startsWith('each['))];
    x = await run([{ id: 'each', type: 'logic.foreach', params: { list: [1, 2, 3, 4, 5, 6], max: 4, parallel: 3 } }, inside('one', 't.echo', { value: '{{item}}', ms: 60 })]); out.wide = [T.peak, x.nodes.each.output.results.map((v) => v.value)];
    const loop = (max, right) => [{ id: 'each', type: 'logic.loop', params: { max, conditions: { op: 'and', rules: [{ left: '{{one.value}}', op: 'gte', right }] } } }, inside('one', 't.fail', { times: 0 })];
    x = await run(loop(10, 3)); out.loop = [x.nodes.each.output.count, x.nodes.each.output.last.value, x.nodes.each.output.met]; x = await run(loop(4, 99)); out.max = [x.nodes.each.output.count, x.nodes.each.output.met, x.status];
    x = await run([{ id: 'each', type: 'logic.foreach', params: { list: [1, 2, 3] } }, inside('one', 't.fail', { times: 99, message: '第一筆就壞' }), { id: 'end', type: 't.echo', dependsOn: ['each'] }]); out.bad = [x.status, x.error.node, x.nodes.each.status, x.nodes.end.status, x.log.filter((l) => l.level === 'error').length];
    x = await run([{ id: 'each', type: 'logic.foreach', params: { list: [1, 2, 3] } }, inside('one', 't.echo', { value: '{{item}}' }), { id: 'end', type: 't.echo', params: { value: '{{one.value}}' }, dependsOn: ['each'] }]); out.outside = x.error.message;
    x = await run([{ id: 'each', type: 'logic.foreach', params: { list: [[1, 2], [3]] } }, inside('in', 'logic.foreach', { list: '{{item}}' }), { id: 'one', type: 't.echo', parent: 'in', params: { value: '{{item}}x' } }]); out.nest = [x.status, x.nodes['each[0].in[1].one']?.output.value, x.nodes.each.output.results[1].results[0].value];
    return out;
  });
  assert.deepEqual(r.each, ['completed', 3, ['0甲！', '1乙！', '2丙！'], ['each[0].one', 'each[0].two', 'each[1].one', 'each[1].two', 'each[2].one', 'each[2].two']]);
  assert.deepEqual(r.wide, [3, [1, 2, 3, 4]]); assert.deepEqual(r.loop, [3, 3, true]); assert.deepEqual(r.max, [4, false, 'completed'], '做滿就停，繼續往下');
  assert.deepEqual(r.bad, ['failed', 'each[0].one', 'failed', 'idle', 1]); assert.match(r.outside, /迴圈裡面.*each\.results/); assert.deepEqual(r.nest, ['completed', '2x', '3x']);
}));

test('子流程：帶資料、拿結果、繞回自己、太深、跟著停', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, child = save([{ id: 'x', type: 't.echo', params: { value: '收到{{trigger.name}}' } }], { title: '子' }), sub = (flowId, data) => ({ id: 's', type: 'logic.subflow', params: { flowId, data } });
    let x = await run([sub(child, { name: '小安' }), { id: 'b', type: 't.echo', params: { value: '{{s.output.value}}' }, dependsOn: ['s'] }]); const c = (await F.listRuns({ flowId: child }))[0]; out.sub = [x.status, x.nodes.b.output.value, c.source, c.parentRun === x.id];
    const a = save([sub('x')], { title: '甲' }), b = save([sub(a)], { title: '乙' }); store.update(a, { nodes: flow([sub(b)]).nodes }); x = await F.runFlow(a).done; out.cycle = [x.status, x.error.message];
    let last = child; for (let i = 0; i < 6; i++) last = save([sub(last)], { title: '第' + i }); x = await F.runFlow(last).done; out.deep = [x.status, /最多 5 層/.test(x.error.message)];
    const slow = save([{ id: 'x', type: 't.echo', params: { ms: 4000 } }], { title: '慢' }), h = F.runFlow(flow([sub(slow)])); await until(async () => (await F.listRuns({ flowId: slow }))[0]?.nodes.x.status === 'running'); out.waits = h.run.peek().status; h.cancel(); await h.done; out.stopped = (await until(async () => { const y = (await F.listRuns({ flowId: slow }))[0]; return y.endedAt && y; })).status;
    return out;
  });
  assert.deepEqual(r.sub, ['completed', '收到小安', 'subflow', true]); assert.equal(r.cycle[0], 'failed'); assert.match(r.cycle[1], /繞回自己.*「甲」.*「乙」.*「甲」/); assert.deepEqual(r.deep, ['failed', true]);
  assert.equal(r.waits, 'waiting'); assert.equal(r.stopped, 'cancelled');
}));
