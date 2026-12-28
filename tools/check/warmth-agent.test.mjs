import assert from 'node:assert/strict';
import { test } from 'node:test';
import engine from '../../os/warmth-agent.js';
import { trials, policyValues } from '../../os/agent-settings.mjs';

const { create, config, quiet, plan } = engine;
const next = () => new Promise((resolve) => setImmediate(resolve));
const names = (text) => plan(text).map((x) => x.id);
function fixture() {
  const storage = new Map(),
    calls = [],
    alerts = [],
    events = {},
    timers = new Map();
  let time = new Date(2026, 4, 10, 13, 0).getTime();
  const on = (k, f) => (events[k] = f);
  const w = {
    Date: { now: () => time },
    crypto: globalThis.crypto,
    setTimeout(fn, ms) {
      if (!ms) {
        setImmediate(fn);
        return;
      }
      timers.set(fn, time + ms);
      return fn;
    },
    clearTimeout: (fn) => timers.delete(fn),
    setInterval() {},
    clearInterval() {},
    addEventListener: on,
    localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    navigator: {},
    document: { hidden: false, addEventListener: on },
    YWIdn: { scope: 'first', isCurrent: () => true },
    YWPhoneTools: {
      setting: () => 'ask',
      gate: () => ({ ok: true, status: { via: 'web' } }),
      runConfirmed: async (name) => {
        calls.push(name);
        return { ok: true, data: { level: 13, charging: false }, text: 'battery private' };
      },
      run: async (name, p) => {
        calls.push([name, p]);
        return { ok: true, text: 'done', verified: false };
      },
      stopAll() {
        this.stopped = true;
      },
      resume() {
        this.stopped = false;
      },
    },
    WarmthOS: { toast: (t) => alerts.push(t) },
    fetch: async (path, init) => {
      calls.push(path);
      const payload =
        path === '/api/characters?view=agent'
          ? { paused: false, roles: [{ id: 'a' }] }
          : path === '/api/todos'
            ? { id: 'ok', revision: '1' }
            : { total: 1, due: 1, todos: [{ title: 'private note' }] };
      return { ok: true, json: async () => payload };
    },
  };
  const A = create(w),
    advance = (ms) => {
      time += ms;
      for (const [fn, t] of timers)
        if (time >= t) {
          timers.delete(fn);
          fn();
        }
    };
  const set = (grants, extra = {}) => A.configure('a', { grants, until: 0, ...extra });
  const job = (id) => A.inspect(id, 'a');
  return { A, w, set, job, storage, calls, alerts, advance, events };
}
test('ordered plans, allowlisted apps and excluded requests', () => {
  assert.deepEqual(names('幫我看看手機還有多少電，今天還有哪些事情沒做？'), ['device.battery', 'todo.list']);
  assert.deepEqual(names('查行程、待辦、電量與行程'), ['calendar.query', 'todo.list', 'device.battery']);
  assert.deepEqual(names('打開 QQ 音樂'), ['app.open:qqmusic']);
  assert.deepEqual(names('打開 LINE'), ['app.open:line']);
  assert.deepEqual(names('打開支付寶'), []);
  assert.deepEqual(names('不要查待辦'), []);
  assert.deepEqual(names('新增待辦：驗證碼 123456'), []);
  assert.deepEqual(names('新增待辦：验证码 123456'), []);
  assert.deepEqual(names('新增待辦：００００ ００００ ００００ ００００'), []);
  assert.deepEqual(names('計時 900 分鐘'), []);
  assert.deepEqual(config({ grants: ['todo.list', 'x', 'todo.list'], patrol: ['device.battery'] }).grants, [
    'todo.list',
  ]);
  assert.deepEqual(config({ patrol: ['todo.list'] }).patrol, []);
});
test('off by default, isolated by role and fails closed on identity change', async () => {
  const { A, w, set, calls } = fixture();
  assert.throws(() => A.enqueue('a', '待辦'));
  set(['todo.list'], { chat: true });
  assert.ok(A.accept('a', '請查待辦'));
  assert.equal(A.accept('a', '今天待辦真的好多'), false);
  assert.throws(() => A.enqueue('b', '待辦'));
  assert.equal(
    A.chat('a', '請查待辦', () => false),
    null,
  );
  assert.equal(calls.length, 0);
  w.YWIdn.scope = 'second';
  assert.throws(() => A.snapshot('a'));
  assert.equal(A.accept('a', '請查待辦'), false);
});
test('starter previews exactly match the permitted local queries and the step limit', () => {
  const { A, calls } = fixture();
  assert.deepEqual(
    trials(A, config()).map((item) => item.grants),
    [['calendar.query', 'todo.list'], ['academy.progress'], ['focus.status']],
  );
  for (const mode of ['guide', 'assist', 'task']) assert.deepEqual(trials(A, config({ mode })), []);
  for (const limit of [1, 2, 8]) {
    for (const { grants, query } of trials(A, config({ limit }))) {
      assert.deepEqual(names(query), grants);
      assert(grants.length <= limit && grants.every((id) => !A.writes(id) && !A.tools[id][2]));
    }
  }
  assert.deepEqual(trials({ ...A, plan: () => [{ id: 'todo.create' }] }, config()), []);
  assert.deepEqual(calls, []);
});
test('examples never offer writes and match what the private chat actually accepts', () => {
  const { A, set, calls } = fixture();
  for (const id of Object.keys(A.tools)) {
    set([id], { chat: true });
    const c = A.preferences('a').config,
      query = A.example(c);
    if (A.writes(id)) {
      assert.equal(query, '');
      continue;
    }
    assert(A.accept('a', query), query);
    assert.deepEqual(names(query), [id]);
    const manual = A.example({ ...c, chat: false });
    assert.match(manual, /^\/代理 /);
    assert.deepEqual(names(manual), [id]);
  }
  assert.equal(A.example(config({ mode: 'guide', grants: ['todo.list'] })), '');
  assert.deepEqual(names(A.example(config({ limit: 1, grants: ['calendar.query', 'todo.list'] }))), [
    'calendar.query',
  ]);
  assert.deepEqual(calls, []);
});
test('localized examples resolve to the exact same reads without rewriting custom text', () => {
  const { A, set, w } = fixture();
  w.YWHans = { on: true, conv: (s) => s.replaceAll('幫', '帮').replaceAll('辦', '办') };
  const query = '帮我查今天的行程和待办';
  assert(!A.accept('a', query));
  set(['calendar.query'], { chat: true });
  assert(!A.accept('a', query));
  set(['calendar.query', 'todo.list'], { chat: true });
  assert(A.accept('a', query + '？'));
  assert.deepEqual(A.plan(query), A.plan('幫我查今天的行程和待辦'));
  assert.deepEqual(A.plan('/代理 今天的行程和待办'), A.plan(query));
  assert.deepEqual(A.plan('新增待辦：' + query), [{ id: 'todo.create', title: query }]);
  assert(!A.accept('a', '不要' + query));
  assert(!A.accept('a', query + '，還要代我付款'));
});
test('filtering and regrouping tools preserves order, version and expiry on a no-op save', () => {
  const { A, set, w } = fixture();
  set(['app.open:line', 'todo.list', 'calendar.query'], { until: w.Date.now() + 60000, mode: 'task', chat: true });
  const first = A.preferences('a');
  const data = new FormData();
  for (const [key, value] of Object.entries({
    duration: 'keep',
    mode: 'task',
    limit: '4',
    language: 'ja',
    chat: 'yes',
  }))
    data.set(key, value);
  for (const id of [...first.config.grants].reverse()) data.append('grants', id);
  A.configure('a', policyValues(A, first.config, data), first.version);
  assert.deepEqual(A.preferences('a'), first);
  data.delete('grants');
  data.append('grants', 'todo.create');
  assert.throws(() => policyValues(A, first.config, data), /查詢工具/);
});
test('single-use read authorization, expiry, result minimization and recipe revalidation', async () => {
  const { A, job, advance, storage, set } = fixture();
  assert.throws(() => A.once('a', '播放音樂'));
  const id = A.once('a', '待辦');
  await next();
  assert.match(job(id).steps[0].output, /private note/);
  assert.equal(A.inspect(id, 'b'), null);
  assert.throws(() => A.enqueue('a', '待辦'));
  A.remember('a', id);
  const recipe = A.snapshot('a').recipes[0];
  assert.throws(() => A.repeat('a', recipe.ref));
  assert.ok(!JSON.stringify([...storage]).includes('private'));
  advance(300001);
  assert.equal(job(id).steps[0].output, undefined);
  set(['todo.list']);
  const repeated = A.repeat('a', recipe.ref);
  await next();
  assert.equal(job(repeated).state, '已完成');
  A.stop(true);
  A.resume();
  assert.throws(() => A.repeat('a', recipe.ref));
  assert.equal(job(repeated).steps[0].output, undefined);
});
test('confirmation cannot be reused, paused or cancelled steps do not run', async () => {
  const { A, job, calls, set, storage } = fixture();
  set(['todo.create']);
  assert.throws(() => A.enqueue('a', '新增待辦：private'));
  set(['todo.create'], { mode: 'assist' });
  const id = A.enqueue('a', '新增待辦：private');
  assert.equal(job(id).state, '待確認');
  A.control(id, 'pause');
  A.control(id, 'approve');
  assert.deepEqual(calls, []);
  A.control(id, 'resume');
  A.control(id, 'approve');
  A.control(id, 'approve');
  await next();
  assert.deepEqual(calls, ['/api/todos']);
  assert.equal(job(id).state, '已完成');
  assert.ok(!JSON.stringify([...storage]).includes('private'));
  const b = A.enqueue('a', '新增待辦：private');
  A.control(b, 'cancel');
  A.control(b, 'approve');
  assert.equal(calls.length, 1);
});
test('expiry, emergency stop and late replies cannot advance a chain', async () => {
  for (const action of ['stop', 'expire', 'revoke', 'hidden']) {
    const { A, job, set, w, advance, events } = fixture();
    let release;
    w.fetch = () => new Promise((r) => (release = r));
    set(['todo.list', 'device.battery'], { until: w.Date.now() + 500 });
    const id = A.enqueue('a', '待辦和電量');
    if (action === 'stop') A.stop();
    if (action === 'expire') advance(1000);
    if (action === 'revoke') set([]);
    if (action === 'hidden') {
      w.document.hidden = true;
      events.visibilitychange();
    }
    release({ ok: true, json: async () => ({ todos: [{ title: 'late' }] }) });
    await next();
    assert.equal(job(id).state, '已取消');
    assert.equal(job(id).steps[0].output, undefined);
    assert.equal(job(id).steps[1].output, undefined);
  }
});
test('guide never executes, step limits and app handoff stop subsequent operations', async () => {
  const { A, set, job, calls } = fixture();
  set(['todo.list', 'device.battery'], { mode: 'guide' });
  const id = A.enqueue('a', '待辦和電量');
  assert.equal(job(id).state, '已引導');
  assert.deepEqual(calls, []);
  set(['app.open:line', 'todo.list'], { mode: 'task', limit: 1 });
  assert.throws(() => A.enqueue('a', '開啟 LINE，查待辦'));
  set(['app.open:line', 'todo.list'], { mode: 'task' });
  assert.throws(() => A.enqueue('a', '開啟 QQ'));
  const b = A.enqueue('a', '開啟 LINE，查待辦');
  assert.equal(job(b).state, '待確認');
  A.control(b, 'approve');
  await next();
  assert.equal(job(b).state, '已交接');
  assert.deepEqual(calls, [['app.open', { app: 'line' }]]);
});
test('opt-in checks respect quiet hours, device toggles, duplicates and scope', async () => {
  const { A, set, alerts, calls, w, advance } = fixture();
  assert.ok(quiet('23:59', '22:00', '06:00'));
  assert.ok(quiet('05:59', '22:00', '06:00'));
  assert.ok(!quiet('06:00', '22:00', '06:00'));
  await assert.rejects(A.checkNow('a'), /無法巡檢/);
  assert.equal(calls.length, 0);
  const patrol = ['device.battery'];
  set(patrol, { patrol, from: '12:00', to: '14:00' });
  await A.checkNow('a');
  assert.equal(alerts.length, 0);
  set(patrol, { patrol });
  await A.checkNow('a');
  await A.checkNow('a');
  assert.equal(alerts.length, 1);
  assert.ok(!alerts[0].includes('private'));
  advance(3600001);
  w.YWPhoneTools.setting = () => 'off';
  await A.checkNow('a');
  assert.equal(alerts.length, 1);
  A.alertAction('a', A.snapshot('a').alerts[0].ref, 'off');
  assert.deepEqual(A.snapshot('a').config.patrol, []);
});
test('model selects read-only labels, never receives tool output, and reserves the output cap', async () => {
  const { A, w, set, calls, job, storage } = fixture();
  const local = w.fetch;
  let answer = '["未完成待辦"]';
  const sent = [];
  w.fetch = async (path, init) => {
    if (!path.includes('flow/')) return local(path, init);
    sent.push(JSON.parse(init.body));
    return {
      ok: true,
      json: async () =>
        path.endsWith('quote') ? { target: { binding: 'model-A' } } : { answer, usage: { output: 19 } },
    };
  };
  const run = (kind = 'plan', ok = () => true) => A.generate('a', kind, '需要處理什麼', ok);
  await assert.rejects(run());
  set(['todo.list', 'media.play'], { mode: 'task', budget: 600 });
  assert.equal(await run('plan', () => false), undefined);
  assert.equal(A.snapshot('a').usage.reserved, 0);
  let prompt = 0;
  const result = await run('plan', (data) => {
    if (!prompt++) assert.deepEqual(data.choices, ['未完成待辦']);
    else assert.deepEqual(data.plan, ['未完成待辦']);
    return true;
  });
  await next();
  assert.equal(job(result.id).state, '已完成');
  assert.equal(prompt, 2);
  assert.deepEqual(calls, ['/api/todos/query']);
  assert.equal(sent.at(-1).binding, 'model-A');
  assert.equal(sent.at(-1).maxTokens, 160);
  assert.ok(!JSON.stringify([sent, [...storage]]).includes('private note'));
  for (answer of ['["播放音樂"]', '["電量與充電"]']) await assert.rejects(run(), /有效的授權工具/);
  await assert.rejects(run(), /預算/);
  assert.deepEqual(calls, ['/api/todos/query']);
  assert.equal(A.snapshot('a').usage.reserved, 480);
  assert.equal(A.snapshot('a').usage.reported, 57);
});
test('model stops between quote and generation, and ignores late results after revocation', async () => {
  const { A, set, w } = fixture();
  const allow = () => set(['todo.list'], { budget: 1200 });
  allow();
  let release,
    requests = 0;
  w.fetch = async (path) => {
    if (path.endsWith('quote')) return { ok: true, json: async () => ({ target: { binding: 'q' } }) };
    requests++;
    return new Promise(
      (resolve) => (release = () => resolve({ ok: true, json: async () => ({ answer: 'late' }) })),
    );
  };
  await assert.rejects(
    A.generate('a', 'short', 'test', () => {
      A.stop();
      return true;
    }),
  );
  assert.equal(requests, 0);
  A.resume();
  allow();
  const work = A.generate('a', 'short', 'test', () => true);
  await next();
  assert.equal(requests, 1);
  A.stop(true);
  release();
  await assert.rejects(work);
  assert.equal(A.snapshot('a').usage.reserved, 600);
});
test('a draft ticket is single-use, role-scoped, short-lived and invalidated by stop', () => {
  const { A, advance } = fixture();
  const inputs = [],
    apply = (text) => {
      inputs.push(text);
      return true;
    };
  const ticket = A.stageInput('a', apply);
  assert.equal(A.takeInput('b', ticket), null);
  assert.deepEqual(inputs, []);
  const token = A.stageInput('a', apply),
    insert = A.takeInput('a', token);
  assert.equal(A.takeInput('a', token), null);
  assert.equal(insert('/代理 查電量'), false);
  assert.equal(insert('草稿'), true);
  assert.equal(insert('第二次'), false);
  const later = A.takeInput('a', A.stageInput('a', apply));
  advance(300001);
  assert.equal(later('太晚'), false);
  const stopped = A.takeInput('a', A.stageInput('a', apply));
  A.stop();
  A.resume();
  assert.equal(stopped('已撤銷'), false);
  assert.deepEqual(inputs, ['草稿']);
});
test('parallel read keeps results when one sensor is unsupported and a blocked native step never writes', async () => {
  const { A, w, job, calls, set } = fixture();
  w.YWPhoneTools.gate = () => ({ ok: false, text: 'unsupported' });
  set(['device.battery', 'todo.list', 'media.play'], { mode: 'task' });
  const id = A.enqueue('a', '電量、待辦');
  await next();
  assert.equal(job(id).state, '部分完成');
  assert.match(job(id).steps[1].output, /private note/);
  const ordered = A.enqueue('a', '電量、播放音樂');
  await next();
  assert.equal(job(ordered).state, '失敗');
  A.control(ordered, 'approve');
  assert.deepEqual(calls, ['/api/todos/query']);
});
test('notification privacy silences patrol, including when an event is delivered', async () => {
  const { A, w, alerts, set } = fixture();
  w.YWPreferences = { notifications: () => ({ notify: false }) };
  set(['device.battery'], { patrol: ['device.battery'], push: true });
  await A.checkNow('a');
  assert.equal(alerts.length, 0);
  assert.equal(A.snapshot('a').alerts.length, 0);
});
test('explicit chat commands never fall through to an external model during a stop', () => {
  const { A, set, calls } = fixture();
  set(['todo.list'], { chat: true });
  A.stop();
  assert.equal(A.accept('a', '幫我查待辦'), false);
  assert.equal(A.accept('a', '/代理 查待辦'), true);
  assert.equal(
    A.chat('a', '/代理 查待辦', () => true),
    'settings',
  );
  assert.deepEqual(calls, []);
});
test('pausing a running query discards the late result and honors queue priority on resume', async () => {
  const { A, w, set, job, calls } = fixture();
  set(['todo.list', 'device.battery', 'focus.status']);
  const original = w.fetch;
  let release;
  w.fetch = () =>
    new Promise(
      (resolve) =>
        (release = () =>
          resolve({ ok: true, json: async () => ({ total: 1, due: 0, todos: [{ title: 'stale' }] }) })),
    );
  const first = A.enqueue('a', '待辦');
  const second = A.enqueue('a', '查電量');
  const third = A.enqueue('a', '專注進度');
  A.control(third, 'priority');
  A.control(first, 'pause');
  assert.equal(job(first).state, '已暫停');
  release();
  w.fetch = original;
  await next();
  await next();
  assert.equal(job(third).state, '已完成');
  assert.equal(job(second).state, '排隊中');
  assert.equal(job(first).steps[0].output, undefined);
  await next();
  A.control(first, 'resume');
  for (let i = 0; i < 5; i++) await next();
  assert.equal(job(second).state, '已完成');
  assert.deepEqual(calls, ['device.getBattery', '/api/todos/query']);
  assert.match(job(first).steps[0].output, /private note/);
});
test('calendar plan needs a valid future time, explicit title and a fresh approval', async () => {
  const { A, set, job, calls, advance } = fixture();
  for (const text of [
    '新增行程 2028-02-31 14:00 上課',
    '新增行程 明天 25:09 踢球',
    '提醒我今天10點吃飯',
    '提醒我今天 14:011',
    '新增行程 明天 09:30',
    '新增行程 明天 14:15 付款',
    '今天提醒我查待辦',
  ])
    assert.deepEqual(A.plan(text), [], text);
  assert.deepEqual(A.plan('提醒我明天下午兩點開會'), A.plan('提醒我明天 14:00 開會'));
  assert.deepEqual(A.plan('提醒我明天下午2點半整理作業'), [
    { id: 'calendar.create', date: '2026-05-11', time: '14:30', title: '整理作業' },
  ]);
  assert.deepEqual(A.plan('新增行程：2028-02-29 10:00 期末考'), [
    { id: 'calendar.create', date: '2028-02-29', time: '10:00', title: '期末考' },
  ]);
  const text = '提醒我今天 13:01 查看筆記';
  assert.throws(() => A.once('a', text));
  set(['calendar.create'], { mode: 'assist', chat: true });
  assert.equal(A.accept('a', text), false);
  const id = A.enqueue('a', text);
  assert.equal(job(id).state, '待確認');
  assert.equal(job(id).steps[0].time, '13:01');
  advance(62000);
  A.control(id, 'approve');
  await next();
  assert.equal(job(id).state, '失敗');
  assert.deepEqual(calls, []);
});
test('MCP discovery reads the selected role directory without parameters or external execution', async () => {
  const { A, set, w, job, calls, storage } = fixture();
  const roles = [];
  w.YWMcpAgent = {
    avail: (id) => {
      roles.push(id);
      return [{ t: { name: 'library.lookup', params: { access: 'NEVER_SEND' } }, confirm: true }];
    },
  };
  assert.throws(() => A.enqueue('a', '可用的 MCP 工具'));
  set(['mcp.discover']);
  const ref = A.enqueue('a', '可用的 MCP 工具');
  await next();
  assert.deepEqual(roles, ['a']);
  assert.match(job(ref).steps[0].output, /library.lookup（需確認）/);
  assert.ok(!JSON.stringify(job(ref)).includes('NEVER_SEND'));
  assert.ok(!JSON.stringify([...storage]).includes('library.lookup'));
  assert.deepEqual(calls, []);
});
test('local file import drops caption metadata, preserves time and prevents split Unicode pairs', () => {
  const { documentParts } = engine;
  const vtt =
    'WEBVTT\n\nNOTE unused\n\n00:01.000 --> 00:04.000\n<i>練習</i>\n日文\n\n2\n00:06.500 --> 00:08.500 line:0\n第二句';
  assert.deepEqual(documentParts('talk.vtt', vtt), ['[00:01] 練習 日文\n[00:06] 第二句']);
  assert.deepEqual(documentParts('talk.SRT', '1\r\n01:01:03,405 --> 01:01:06,210\r\n練習'), ['[01:01:03] 練習']);
  const value = 'a'.repeat(3499) + '🌳' + 'b'.repeat(4200);
  const parts = documentParts('notes.md', value);
  assert.equal(parts[1].slice(0, 2), '🌳');
  assert.equal(parts.join(''), value);
  assert.ok(parts.every((s) => s.length <= 3500));
  assert.throws(() => documentParts('sample.exe', '不要執行'));
  assert.throws(() => documentParts('empty.vtt', 'WEBVTT\n\n<bad>'));
  assert.throws(() => documentParts('binary.txt', 'a\0b'));
});
test('simultaneous alerts share one notification and the controls target just one role and event', async () => {
  const { A, set, alerts } = fixture();
  const patrol = ['todo.list', 'device.battery'];
  set(patrol, { patrol });
  await A.checkNow('a');
  await A.checkNow('a');
  const rows = A.snapshot('a').alerts;
  assert.equal(rows.length, 2);
  assert.equal(alerts.length, 1);
  assert.match(alerts[0], /充電器/);
  const ref = rows.find((a) => a.tool === 'todo.list').ref;
  A.alertAction('b', ref, 'off');
  assert.deepEqual(A.snapshot('a').config.patrol, patrol);
  A.alertAction('a', ref, 'off');
  assert.deepEqual(A.snapshot('a').config.patrol, ['device.battery']);
  assert.equal(A.snapshot('a').alerts.filter((a) => a.done).length, 1);
});
test('emergency stop cancels a patrol still fetching its allowed role list', async () => {
  const { A, w, set, alerts } = fixture();
  set(['todo.list'], { patrol: ['todo.list'] });
  let signal;
  w.fetch = (_, opts) => {
    signal = opts.signal;
    return new Promise(() => {});
  };
  const work = A.checkNow('a');
  A.stop();
  assert.ok(signal.aborted);
  await assert.rejects(work, /取消/);
  assert.deepEqual(alerts, []);
});
test('a replacement with the same character ID cannot inherit permissions, results, drafts or receipts', async () => {
  const { A, set, w, job } = fixture();
  let revision = 1,
    available = true;
  w.YWRoleIdentity = {
    get: () => ({ revision }),
    lease: () => {
      const stamp = revision;
      return { current: () => stamp === revision };
    },
    allowsLink: () => available,
    matches: (scope, saved) => scope.revision === saved.roleStamp.revision,
  };
  set(['todo.list', 'todo.create'], { mode: 'task' });
  const first = A.enqueue('a', '待辦');
  await next();
  A.remember('a', first);
  const pending = A.enqueue('a', '新增待辦：這是舊角色的待辦');
  const insert = A.takeInput(
    'a',
    A.stageInput('a', () => true),
  );
  available = false;
  assert.throws(() => A.control(pending, 'approve'));
  assert.equal(job(first), null);
  available = true;
  revision++;
  assert.equal(job(first), null);
  assert.equal(insert('第一位的草稿'), false);
  const snap = A.snapshot('a');
  for (const list of [snap.config.grants, snap.log, snap.recipes, snap.jobs]) assert.deepEqual(list, []);
  assert.throws(() => A.control(pending, 'approve'));
  assert.throws(() => A.enqueue('a', '待辦'));
});

test('chat settings expose preferences only and never overwrite a newer local grant or revocation', () => {
  const { A, set, calls } = fixture();
  const first = A.preferences('a');
  assert.equal(first.version, '');
  assert.deepEqual(Object.keys(first).sort(), ['config', 'paused', 'stopped', 'usage', 'version']);
  assert.deepEqual(calls, []);
  set(['todo.list'], { chat: true });
  const next = A.preferences('a');
  assert.notEqual(next.version, first.version);
  assert.throws(() => A.configure('a', {}, first.version), /重新讀取/);
  assert.deepEqual(A.preferences('a'), next);
  A.configure('a', {}, next.version);
  assert.throws(() => A.configure('a', next.config, next.version), /重新讀取/);
  assert.deepEqual(A.snapshot('a').config.grants, []);
  set(['calendar.query']);
  const saved = A.preferences('a');
  A.stop(true);
  A.resume();
  assert.throws(() => A.configure('a', saved.config, saved.version), /重新讀取/);
  assert.equal(A.snapshot('a').config.until, -1);
  assert.deepEqual(calls, []);
});

test('resaving identical settings keeps the active task, version and original deadline', async () => {
  const { A, w, set, advance, job } = fixture();
  let release;
  w.fetch = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  set(['todo.list'], { until: w.Date.now() + 45000 });
  const saved = A.preferences('a');
  const id = A.enqueue('a', '待辦');
  advance(3000);
  A.configure('a', saved.config, saved.version);
  assert.deepEqual(A.preferences('a'), saved);
  release({ ok: true, json: async () => ({ total: 1, due: 0, todos: [{ title: 'still active' }] }) });
  await next();
  assert.equal(job(id).state, '已完成');
  assert.match(job(id).steps[0].output, /still active/);
  advance(42001);
  assert.equal(job(id).steps[0].output, undefined);
});

test('restored and externally changed grants update open editors when the deadline passes', () => {
  const { w, set, advance, events } = fixture();
  const active = () => w.Date.now() + 90000;
  set(['todo.list'], { until: active() });
  const restored = create(w);
  const updates = [];
  restored.on(() => updates.push(restored.active(restored.preferences('a').config)));
  advance(1001);
  advance(89000);
  assert.deepEqual(updates, [false]);
  set(['calendar.query'], { until: active() });
  events.storage({ key: 'warmth.local.agent.v1.local%3Aguest.role.a' });
  advance(90001);
  assert.deepEqual(updates, [false, true, false]);
});
