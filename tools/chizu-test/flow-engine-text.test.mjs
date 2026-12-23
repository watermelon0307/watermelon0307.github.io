// 算式與變數、條件說成人話、看懂錯誤、版本、統計、紀錄清理與匯出。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

test('變數：取值、管線、型別、找不到時說清楚是哪一個', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(() => {
    const s = { ai: { text: '你好', tags: ['a', 'b'], deep: { n: 3 } }, list: { items: [{ title: '一' }, { title: '二' }], count: 2 }, trigger: {}, item: null, $names: { ai: '寫摘要' }, $main: { ai: 'text' } }, g = (x) => F.resolve(x, s), bad = (x) => { try { return ['沒有錯', g(x)]; } catch (e) { return [e.name || e.constructor.name, e.message, e.ref]; } };
    return { text: g('說：{{ai.text}}！'), main: g('{{ai}}'), keep: g('{{ai.deep.n}}'), arr: g('{{ai.tags}}'), join: g('有 {{ai.tags}}'), at: g('{{list.items[1].title}}'), pipe: g('{{ai.tags | join:"、"}}'), def: g('{{ai.nope | default:"沒有"}}'), nope: bad('{{ai.nope}}'), who: bad('{{typo.text}}'), pipeBad: bad('{{ai.text | explode}}'), proto: bad('{{ai.constructor}}'), say: F.describeConditions({ op: 'and', rules: [{ left: '{{list.count}}', op: 'gt', right: 3 }, { left: '{{ai.text}}', op: 'has', right: '雨' }] }, F.normalize({ nodes: [{ id: 'list', type: 't.echo', name: '剩下的待辦' }, { id: 'ai', type: 't.echo', name: '天氣' }] })), test: [F.testConditions({ op: 'and', rules: [{ left: '{{list.count}}', op: 'gte', right: 2 }, { left: '{{ai.text}}', op: 'has', right: '好' }] }, s), F.testConditions({ op: 'or', rules: [{ left: '{{list.count}}', op: 'gt', right: 2 }, { left: '{{ai.text}}', op: 'empty' }] }, s), F.testConditions({ op: 'and', rules: [] }, s)] };
  });
  assert.equal(r.text, '說：你好！'); assert.equal(r.main, '你好'); assert.equal(r.keep, 3); assert.deepEqual(r.arr, ['a', 'b']); assert.equal(typeof r.join, 'string'); assert.equal(r.at, '二'); assert.equal(r.pipe, 'a、b'); assert.equal(r.def, '沒有');
  assert.match(r.who[1], /typo/); assert.match(r.pipeBad[1], /explode/); assert.ok(!/function/.test(String(r.proto[1])), JSON.stringify(r.proto)); assert.equal(r.say, '「剩下的待辦」的數量超過 3 個，而且「天氣」的文字包含「雨」'); assert.deepEqual(r.test, [true, false, true]);
}));

test('看懂錯誤：每一種都有原因、有能按的下一步；備份 401 的範例', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { defineNode } = await import('/chizu/flow/registry.mjs'); settings.set('connect.list', [{ id: 'conn_dav', name: '我的 NAS', service: 'webdav', config: {} }]); const out = {};
    const fake = async (type, error, more = {}) => { const id = save([{ id: 'x', type, name: '備份到遠端', params: { target: 'conn_dav', ...more } }]); return F.diagnose({ id: 'run_x', flowId: id, name: '備份', status: 'failed', mode: 'live', startedAt: time.nowISO(), log: [], cost: 0, flow: store.peek(id), error: { node: 'x', ...error }, nodes: { x: { status: 'failed', startedAt: time.nowISO(), error } } }); };
    const d = await fake('backup.run', { code: 'auth', status: 401, message: '帳號或密碼不對。' }); out.dav = { title: d.title, why: d.why, steps: d.steps.map((s) => [s.text, s.action?.label, s.action?.open]), can: d.canResume, code: d.code };
    const { KINDS } = await import('/chizu/flow/engine/errors.mjs'); out.all = {}; for (const code of Object.keys(KINDS)) { const v = await fake('t.fail', { code, message: '測試訊息', perms: ['mail.send'], line: 3 }); out.all[code] = [v.title, v.why, v.steps.length, v.steps.every((s) => typeof s.text === 'string' && (!s.action || (s.action.label && (s.action.open || s.action.run)))), v.kind]; }
    let x = await run([{ id: 'c', type: 'code.js', params: { code: 'const a = 1;\nreturn a.b.c;' } }]); out.code = [x.status, x.error.code, F.diagnose(x).why]; x = await run([{ id: 'f', type: 't.fail', params: { message: 'Failed to fetch' } }]); out.net = [x.error.code, F.diagnose(x).kind];
    x = await run([{ id: 'a', type: 't.echo', params: { value: '{{nobody.text}}' } }]); out.expr = [x.error.code, F.diagnose(x).why]; return out;
  });
  assert.match(r.dav.title, /備份到遠端.*沒有成功/); assert.match(r.dav.why, /備份服務拒絕了目前的登入憑證，這次備份還沒有完成/); assert.ok(r.dav.steps.some((s) => /我的 NAS/.test(s[0]) && s[2] === '#/flow/connect/conn_dav')); assert.ok(r.dav.steps.some((s) => /有效期限/.test(s[0]))); assert.ok(r.dav.steps.at(-1)[0].includes('重新開始')); assert.equal(r.dav.can, true);
  for (const [code, v] of Object.entries(r.all)) { assert.ok(v[0] && v[1] && !/undefined|null|\[object/.test(v[0] + v[1]), `${code}：${v[1]}`); assert.ok(v[2] >= 1, `${code} 要有下一步`); assert.equal(v[3], true, code); assert.notEqual(v[4], undefined); }
  assert.deepEqual(r.code.slice(0, 2), ['failed', 'code']); assert.match(r.code[2], /第 2 行/); assert.deepEqual(r.net, ['unreachable', 'network']); assert.equal(r.expr[0], 'expr'); assert.match(r.expr[1], /nobody/);
}));

test('版本：有意義才留、說明自動寫、還原不動到權限與啟用', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, id = save([{ id: 'a', type: 't.echo', name: '讀資料' }], { title: '晨報' }), k1 = await F.saveVersion(id), same = await F.saveVersion(id); out.same = k1 === same; store.update(id, { trigger: { ...store.peek(id).trigger, x: 40, y: 90 } }); out.move = (await F.saveVersion(id)) === k1;
    store.update(id, { nodes: flow([{ id: 'a', type: 't.echo', name: '讀資料', params: { value: 5 } }, { id: 'b', type: 't.note', name: '寫下來', dependsOn: ['a'] }]).nodes, granted: ['notes.write'], enabled: true }); await F.saveVersion(id, '加了寫筆記'); const list = await F.versionsOfFlow(id); out.list = list.map((v) => [v.version, v.note, v.changes.map((c) => c.text)]); out.now = store.peek(id).version;
    await F.restoreFlowVersion(id, k1); const f = store.peek(id); out.back = [f.nodes.length, f.granted, f.enabled, f.title, (await F.versionsOfFlow(id)).length]; out.gone = await F.restoreFlowVersion(id, 99999).catch((e) => e.code);
    await F.startFlows(); store.update(id, { title: '晚報' }); return { ...out, id };
  });
  assert.equal(r.same, true); assert.equal(r.move, true, '只有拖動位置不留版本'); assert.equal(r.list.length, 2); assert.equal(r.list[0][1], '加了寫筆記'); assert.ok(r.list[0][2].some((t) => /新增「寫下來」/.test(t))); assert.notEqual(r.list[0][0], r.list[1][0]); assert.equal(r.now, r.list[0][0]);
  assert.deepEqual(r.back, [1, ['notes.write'], true, '晨報', 3]); assert.equal(r.gone, 'notfound');
}));

test('紀錄：遮掉機密、統計、匯出、超過天數清掉', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, { secrets } = await import('/chizu/core/secrets.mjs'); const id = save([{ id: 'a', type: 't.echo', params: { value: 'Authorization: Bearer sk-abcdefghijklmnopqrstuvwxyz123456' } }, { id: 'n', type: 't.note', params: { title: 'x' }, dependsOn: ['a'] }]); void secrets; const x = await F.runFlow(id).done, raw = JSON.stringify([await F.getRun(x.id), await db.kvGet(`flow.out:${x.id}:a`)]); out.leak = raw.includes('sk-abcdefghijklmnopqrstuvwxyz');
    await F.runFlow(save([{ id: 'f', type: 't.fail' }])).done; const s = await F.runStats({ days: 7 }); out.stats = [s.total, s.ok, s.failed, s.savedMinutes > 0, Object.values(s.byDay)[0].total]; const blob = await F.exportRuns([x.id]), json = JSON.parse(await blob.text()); out.file = [json.runs.length, json.runs[0].id === x.id, JSON.stringify(json).includes('sk-abcdefgh')];
    const old = { ...(await F.getRun(x.id)), id: 'run_old', startedAt: '2025-01-01T00:00:00+08:00' }; await F.saveRun(old); const { cleanRuns } = await import('/chizu/flow/runs.mjs'); out.clean = [await cleanRuns(), await F.getRun('run_old'), !!(await F.getRun(x.id))]; settings.set('flow.keepDays', 0); await F.saveRun(old); out.keep = await cleanRuns(); return out;
  });
  assert.equal(r.leak, false, '金鑰不會存進紀錄'); assert.deepEqual(r.stats, [2, 1, 1, true, 2]); assert.deepEqual(r.file, [1, true, false]); assert.deepEqual(r.clean, [1, null, true]); assert.equal(r.keep, 0);
}));
