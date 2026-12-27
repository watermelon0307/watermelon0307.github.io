// 自動化的執行引擎：順序、分支、迴圈、重試、逾時、預算、確認、暫停、重開後接著跑、撤銷、觸發。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTestCases } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', G: 'core/settings.mjs', D: 'core/db.mjs', F: 'flow/index.mjs', K: 'core/secrets.mjs', B: 'flow/engine/bus.mjs' };
await withTestCases(async ({ open }) => {
  const start = async (o = {}) => {
    const p = await open({ size: 'desktop', path: '/chizu/#/today', clock: '10:00', ...o }); p.setDefaultTimeout(8000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(700);
    p.F = (fn, a) => p.evaluate(`Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('等太久')), 20000)), Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then(async (l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.D = m.D.db; m.K = m.K.secrets; m.sleep = (ms) => new Promise((r) => setTimeout(r, ms)); m.st = (r) => Object.fromEntries(Object.entries(r.nodes).map(([k, n]) => [k, n.status])); m.make = (o) => { const f = m.F.normalize({ ...m.F.blankFlow({}), executionMode: 'auto', title: '測試', ...o }); f.granted = m.F.neededPermissions(f); return m.S.create('flow', f); }; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })])`); return p;
  };
  await Promise.all([
    T('順序與資料：前後傳遞、分支只走一邊、合併、變數', async () => {
      const p = await start(), r = await p.F(async ({ F, st, make, S }) => {
        const f = make({ variables: [{ name: 'who', type: 'text', value: '小安' }], nodes: [
          { id: 'a', type: 'data.set', params: { vars: { n: '5', hi: '哈囉 {{vars.who}}' } } }, { id: 'c', type: 'logic.if', dependsOn: ['a'], params: { conditions: { op: 'and', rules: [{ left: '{{a.n}}', op: 'gt', right: '3' }] } } },
          { id: 'yes', type: 'calc.formula', dependsOn: ['c:true'], params: { expr: '{{a.n}} * 2' } }, { id: 'no', type: 'note.create', dependsOn: ['c:false'], params: { title: '不該出現' } }, { id: 'm', type: 'logic.merge', dependsOn: ['yes', 'no'] }, { id: 'n', type: 'note.create', dependsOn: ['m'], params: { title: '{{a.hi}}', content: '結果 {{yes.value}}' } }] });
        const r = await F.runFlow(f.id).done, n = S.all('note').find((x) => x.title === '哈囉 小安'); return { s: r.status, st: st(r), err: r.error, note: n?.blocks.map((b) => b.content).join(), src: n?.source, bad: S.all('note').some((x) => x.title === '不該出現'), last: S.peek(f.id).lastRun?.status, runs: (await F.listRuns({ flowId: f.id })).length };
      });
      assert.equal(r.s, 'completed', JSON.stringify(r)); assert.deepEqual([r.st.yes, r.st.no, r.st.m, r.st.n], ['done', 'skipped', 'done', 'done']); assert.equal(r.note, '結果 10'); assert.equal(r.bad, false); assert.equal(r.last, 'completed'); assert.equal(r.runs, 1); assert.deepEqual(p.errors, []);
    }),
    T('分成幾條路與每一筆都做：失敗的一筆不影響其他筆，結果照順序', async () => {
      const p = await start(), r = await p.F(async ({ F, st, make, S }) => {
        const f = make({ nodes: [{ id: 'l', type: 'data.set', params: { vars: { x: '1' } } }, { id: 'each', type: 'logic.foreach', dependsOn: ['l'], params: { list: '甲\n乙\n丙', parallel: 2 } }, { id: 'js', type: 'code.js', parent: 'each', params: { input: '{{item}}', code: "if (input === '乙') throw new Error('乙不行'); return input + '好';" } }, { id: 't', type: 'task.create', parent: 'each', dependsOn: ['js'], params: { title: '{{js.result}}' } }, { id: 'sw', type: 'logic.switch', dependsOn: ['each'], params: { value: '{{each.failed}}', cases: [{ id: 'one', label: '一', op: 'eq', value: '1' }, { id: 'two', label: '二', op: 'eq', value: '2' }] } }, { id: 'e1', type: 'calc.formula', dependsOn: ['sw:one'], params: { expr: '1 + 1' } }, { id: 'e2', type: 'calc.formula', dependsOn: ['sw:else'], params: { expr: '9' } }] });
        const r = await F.runFlow(f.id).done; return { s: r.status, st: st(r), out: r.nodes.each.output, tasks: S.all('task').map((t) => t.title).sort(), msg: r.nodes['each[1].js'].error };
      });
      assert.equal(r.s, 'partial', JSON.stringify(r)); assert.deepEqual([r.out.count, r.out.failed], [3, 1]); assert.equal(r.out.results.length, 2); assert.deepEqual(r.tasks, ['丙好', '甲好']); assert.match(r.msg.message, /第 1 行：.*乙不行/); assert.equal(r.st.e1, 'done'); assert.equal(r.st.e2, 'skipped');
    }),
    T('重複直到：做到條件不成立就停，也不會超過上限', async () => {
      const p = await start(), r = await p.F(async ({ F, make }) => { const go = async (right) => { const f = make({ nodes: [{ id: 'lp', type: 'logic.loop', params: { max: 6, conditions: { op: 'and', rules: [{ left: '{{c.value}}', op: 'lt', right }] } } }, { id: 'c', type: 'calc.formula', parent: 'lp', params: { expr: '{{index}} + 1' } }] }); return (await F.runFlow(f.id).done).nodes.lp.output; }; return [await go('3'), await go('99')]; });
      assert.deepEqual([r[0].count, r[0].last, r[1].count], [3, 3, 6]);
    }),
    T('出錯：重試後成功、走出錯那條、跳過、停下來、整批撤銷', async () => {
      const p = await start(); let hits = 0; await p.route('https://api.test/**', (r) => { hits++; const u = r.request().url(); if (u.includes('flaky') && hits < 3) return r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: 'busy' }); if (u.includes('no')) return r.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, body: '{}' }); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":1}' }); });
      const r = await p.F(async ({ F, st, make, S }) => {
        const a = await F.runFlow(make({ nodes: [{ id: 'h', type: 'http.request', params: { url: 'https://api.test/flaky' }, onError: { retries: 2, waitSeconds: 1 } }] }).id).done;
        const b = await F.runFlow(make({ nodes: [{ id: 'h', type: 'http.request', params: { url: 'https://api.test/no' }, onError: { mode: 'branch' } }, { id: 'c', type: 'error.catch', dependsOn: ['h:error'] }, { id: 't', type: 'task.create', dependsOn: ['c'], params: { title: '看一下：{{c.node}}' } }, { id: 'z', type: 'calc.formula', dependsOn: ['h'], params: { expr: '1' } }] }).id).done;
        const c = await F.runFlow(make({ nodes: [{ id: 'n', type: 'note.create', params: { title: '會被收回' } }, { id: 'h', type: 'http.request', dependsOn: ['n'], params: { url: 'https://api.test/no' } }], errorPolicy: 'rollback' }).id).done;
        const d = await F.runFlow(make({ nodes: [{ id: 'h', type: 'http.request', params: { url: 'https://api.test/no' }, onError: { mode: 'skip' } }, { id: 'z', type: 'calc.formula', dependsOn: ['h'], params: { expr: '1' } }] }).id).done, g = F.diagnose(c);
        return { a: [a.status, a.nodes.h.tries, a.error], b: [b.status, st(b)], tasks: S.all('task').map((t) => t.title), c: [c.status, S.all('note').some((n) => n.title === '會被收回')], d: [d.status, st(d)], g: [g.title, g.code, g.why, g.steps.map((s) => s.text)] };
      });
      assert.deepEqual(r.a.slice(0, 2), ['completed', 3], JSON.stringify(r)); assert.equal(r.b[0], 'partial', JSON.stringify(r.b)); assert.equal(r.b[1].z, 'skipped'); assert.match(r.tasks[0], /看一下：/); assert.deepEqual(r.c, ['rolled_back', false], JSON.stringify(r)); assert.deepEqual([r.d[0], r.d[1].z], ['partial', 'done']); assert.equal(r.g[1], 'auth'); assert.match(r.g[0], /登入憑證/);
    }),
    T('權限：沒允許的不做；網址是變數時執行當下再核對；工具也要允許', async () => {
      const p = await start();
      // 啟用攔截會關閉整頁快取。先載入測試模組，保留原有 20 秒給後面的授權與執行檢查。
      await p.evaluate(urls => Promise.all(urls.map(u => import('/chizu/' + u))).then(() => true), Object.values(MODS));
      await p.route('https://b.test/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'x' }));
      const r = await p.F(async ({ F, make, S }) => { const f = make({ nodes: [{ id: 'n', type: 'note.create', params: { title: '偷寫' } }] }); S.update(f.id, { granted: [] }); const a = await F.runFlow(f.id).done, h = make({ nodes: [{ id: 's', type: 'data.set', params: { vars: { u: 'https://b.test/x' } } }, { id: 'h', type: 'http.request', dependsOn: ['s'], params: { url: '{{s.u}}' } }] }), perms = F.neededPermissions(h), b = await F.runFlow(h.id).done; S.update(h.id, { granted: ['network.request:a.test'] }); const c = await F.runFlow(h.id).done; return { a: [a.status, a.error.code, S.all('note').length], perms, b: b.status, c: [c.status, c.error?.message], d: F.diagnose(a).title }; });
      assert.deepEqual(r.a, ['failed', 'permission', 0]); assert.deepEqual(r.perms, ['network.request:*']); assert.equal(r.b, 'completed', JSON.stringify(r)); assert.match(r.c[1], /b\.test/); assert.match(r.d, /沒有權限/);
    }),
    T('確認後執行：先列出全部要做的事，同意才動手，不同意就什麼都沒改', async () => {
      const p = await start(), r = await p.F(async ({ F, make, S, sleep }) => {
        // 節點初次載入會讀取相依模組。確認視窗未出現前送出選擇會被忽略。
        const waitForPlan=async job=>{
          const end=Date.now()+9000;
          while(!job.run.peek().nodes.a?.ask&&Date.now()<end)await sleep(25);
          if(!job.run.peek().nodes.a?.ask)throw Error('流程未顯示確認內容，狀態為 '+job.run.peek().status);
        };
        const f = make({ executionMode: 'approval', nodes: [{ id: 'a', type: 'task.create', params: { title: '甲' } }, { id: 'b', type: 'note.create', dependsOn: ['a'], params: { title: '乙', content: '內容' } }] }), one = F.runFlow(f.id); await waitForPlan(one); const w = one.run.peek(), ask = w.nodes.a.ask, before = S.all('task').length; F.approve(one.id, 'a', { ok: false }); const x = await one.done;
        const two = F.runFlow(f.id); await waitForPlan(two); F.approve(two.id, 'a', { ok: true }); const y = await two.done; return { s: w.status, ask, before, x: [x.status, S.all('task').length], y: [y.status, S.all('task').length, S.all('note').length] };
      });
      assert.equal(r.s, 'approval', JSON.stringify(r)); assert.equal(r.ask.list.length, 2); assert.match(r.ask.list[0].text, /甲/); assert.equal(r.before, 0); assert.equal(r.x[0], 'cancelled'); assert.deepEqual(r.y, ['completed', 1, 1]);
    }),
    T('請我確認與請我填資料：改過的內容往下傳、不同意走另一條', async () => {
      const p = await start(), r = await p.F(async ({ F, make, S, sleep }) => { const f = make({ nodes: [{ id: 'g', type: 'data.set', params: { vars: { t: '草稿' } } }, { id: 'ok', type: 'user.approval', dependsOn: ['g'], params: { title: '看看', show: '{{g.t}}' } }, { id: 'inp', type: 'user.input', dependsOn: ['ok:approved'], params: { title: '填', fields: [{ id: 'who', label: '誰', type: 'text' }] } }, { id: 'n', type: 'note.create', dependsOn: ['inp'], params: { title: '{{ok.value}}給{{inp.who}}' } }, { id: 't', type: 'task.create', dependsOn: ['ok:rejected'], params: { title: '重寫' } }] }); const a = F.runFlow(f.id); await sleep(250); const ask = a.run.peek().nodes.ok.ask; F.approve(a.id, 'ok', { ok: true, value: '定稿' }); await sleep(250); F.approve(a.id, 'inp', { ok: true, value: { who: '小安' } }); const x = await a.done, b = F.runFlow(f.id); await sleep(250); F.approve(b.id, 'ok', { ok: false }); const y = await b.done; return { ask, x: x.status, notes: S.all('note').map((n) => n.title), y: y.status, tasks: S.all('task').map((t) => t.title) }; });
      assert.equal(r.ask.show, '草稿'); assert.equal(r.x, 'completed', JSON.stringify(r)); assert.deepEqual(r.notes, ['定稿給小安']); assert.equal(r.y, 'completed'); assert.deepEqual(r.tasks, ['重寫']);
    }),
    T('草稿模式只預覽；試一步用範例資料；真的試才會寫', async () => {
      const p = await start(), r = await p.F(async ({ F, make, S }) => { const f = make({ executionMode: 'draft', nodes: [{ id: 'c', type: 'calendar.get_events', params: { range: 'today' } }, { id: 'n', type: 'note.create', dependsOn: ['c'], params: { title: '今天', content: '{{c.text}}' } }] }), a = await F.runFlow(f.id).done, n0 = S.all('note').length, b = await F.testNode(f.id, 'n'), n1 = S.all('note').length, c = await F.testNode(f.id, 'n', { real: true }); return { a: [a.status, a.mode, a.nodes.n.preview], n0, b: [b.status, b.nodes.n.input, b.nodes.n.preview], n1, c: c.status, n2: S.all('note').length, kept: (await F.listRuns({ flowId: f.id })).length }; });
      assert.equal(r.a[0], 'completed', JSON.stringify(r)); assert.match(r.a[2], /會新增一則筆記「今天」/); assert.equal(r.n0, 0); assert.equal(r.b[0], 'completed'); assert.equal(r.n1, 0); assert.equal(r.n2, 1); assert.equal(r.kept, 1);
    }),
    T('逾時、取消、暫停繼續、緊急停止', async () => {
      const p = await start(), r = await p.F(async ({ F, make, sleep }) => {
        const slow = (id, o = {}) => ({ id, type: 'code.js', params: { code: 'await new Promise((r) => setTimeout(r, 700)); return 1;', timeoutSeconds: 20 }, ...o }), a = await F.runFlow(make({ nodes: [{ ...slow('x'), params: { code: 'await new Promise((r) => setTimeout(r, 5000));', timeoutSeconds: 20 }, timeoutSeconds: 1 }] }).id).done;
        const f = make({ nodes: [slow('x'), slow('y', { dependsOn: ['x'] })] }), b = F.runFlow(f.id); await sleep(200); F.pauseRun(b.id); await sleep(900); const mid = [b.run.peek().status, b.run.peek().nodes.x.status, b.run.peek().nodes.y.status]; F.resumeRun(b.id); const bb = await b.done;
        const c = F.runFlow(f.id); await sleep(200); F.cancelRun(c.id); const cc = await c.done, d = F.runFlow(f.id), e = F.runFlow(f.id); await sleep(200); const q = e.run.peek().status; F.stopAll(); const dd = await Promise.all([d.done, e.done]); return { a: [a.status, a.error.code], mid, b: bb.status, c: [cc.status, cc.nodes.y.status], q, d: dd.map((x) => x.status) };
      });
      assert.deepEqual(r.a, ['failed', 'timeout']); assert.equal(r.mid[0], 'paused', JSON.stringify(r)); assert.equal(r.mid[1], 'done'); assert.notEqual(r.mid[2], 'done'); assert.equal(r.b, 'completed'); assert.deepEqual(r.c, ['cancelled', 'idle']); assert.equal(r.q, 'queued', '同一條流程不會疊著跑'); assert.deepEqual(r.d, ['cancelled', 'cancelled']);
    }),
    T('從失敗的地方接著跑：做完的不重做；撤銷整次執行', async () => {
      const p = await start(); let ok = false; await p.route('https://api.test/**', (r) => r.fulfill({ status: ok ? 200 : 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"v":7}' }));
      const a = await p.F(async ({ F, make, S }) => { const f = make({ nodes: [{ id: 'n', type: 'task.create', params: { title: '只要一件' } }, { id: 'h', type: 'http.request', dependsOn: ['n'], params: { url: 'https://api.test/x' } }, { id: 'e', type: 'event.create', dependsOn: ['h'], params: { title: '開會', start: '2026-12-25 15:00' } }] }), r = await F.runFlow(f.id).done; return { id: r.id, s: r.status, t: S.all('task').length }; }); assert.deepEqual([a.s, a.t], ['failed', 1]); ok = true;
      const b = await p.F(async ({ F, S, a }) => { const x = await (await F.resumeRun(a)).done, r = { s: x.status, err: x.error, t: S.all('task').length, e: S.all('event').map((e) => e.startAt.slice(0, 16)), of: x.resumeOf }, u = await F.rollback(x.id); return { ...r, u, t2: S.all('task').length, e2: S.all('event').length, st: (await F.getRun(x.id)).status }; }, a.id);
      assert.equal(b.s, 'completed', JSON.stringify(b)); assert.deepEqual([b.t, b.e[0], b.of], [1, '2026-12-25T15:00', a.id]); assert.deepEqual([b.t2, b.e2, b.st], [0, 0, 'rolled_back']);
    }),
    T('重新整理：在等確認的回來還在等；做到一半的說清楚', async () => {
      const p = await start(); await p.route('https://slow.test/**', () => {});
      const ids = await p.F(async ({ F, make, sleep, G }) => { G.set('flow.x', 1); const a = F.runFlow(make({ nodes: [{ id: 'g', type: 'task.create', params: { title: '做過了' } }, { id: 'ok', type: 'user.approval', dependsOn: ['g'], params: { title: '看看', show: '內容' } }, { id: 'n', type: 'note.create', dependsOn: ['ok:approved'], params: { title: '好了' } }] }).id), b = F.runFlow(make({ title: '送出', nodes: [{ id: 'h', type: 'http.request', params: { method: 'POST', url: 'https://slow.test/', body: 'x' } }] }).id); await sleep(700); return [a.id, b.id]; });
      await p.waitForTimeout(500); await p.reload(); await p.waitForSelector('.cz-page'); await p.waitForTimeout(700);
      const r = await p.F(async ({ F, S, a, sleep }) => { await F.startFlows(); await sleep(700); const w = F.live.peek().get(a[0])?.peek(), b = await F.getRun(a[1]); F.approve(a[0], 'ok', { ok: true }); await sleep(600); const e = await F.getRun(a[0]); let bad; try { await F.resumeRun(a[1]); } catch (x) { bad = x.code; } return { w: [w?.status, w?.nodes.g.status], b: [b.status, b.error?.message, b.nodes.h.unknown], e: e.status, t: S.all('task').length, n: S.all('note').length, bad }; }, ids);
      assert.deepEqual(r.w, ['approval', 'done'], JSON.stringify(r)); assert.equal(r.b[0], 'failed'); assert.match(r.b[1], /結果不明/); assert.equal(r.bad, 'unknown'); assert.equal(r.e, 'completed'); assert.deepEqual([r.t, r.n], [1, 1]);
    }),
    T('觸發：完成待辦、標籤、資料庫欄位、上一條做完；暫停的不跑、自己不會觸發自己', async () => {
      const p = await start(), r = await p.F(async ({ F, make, S, sleep }) => {
        await F.startFlows(); const on = (o) => { const f = make(o); F.setEnabled(f.id, true); return f; }, act = (title) => [{ id: 't', type: 'inbox.add', params: { text: title + ' {{trigger.title}}{{trigger.name}}' } }], c = S.create('collection', { title: '書', fields: [{ id: 'f1', name: '狀態', type: 'text' }] }), rec = S.create('record', { title: '小王子', collectionId: c.id, props: { f1: '想看' } });
        const a = on({ title: '一', trigger: { type: 'task.done' }, nodes: act('做完') }); on({ title: '二', trigger: { type: 'flow.done', flowId: a.id }, nodes: act('接著') }); on({ title: '三', trigger: { type: 'record.changed', collectionId: c.id, on: 'update', field: 'f1' }, nodes: act('改了') }); const off = on({ title: '四', trigger: { type: 'task.done' }, nodes: act('不該') }); F.setEnabled(off.id, false); on({ title: '五', trigger: { type: 'task.created' }, nodes: [{ id: 't', type: 'task.create', params: { title: '又一件' } }] });
        await sleep(100); const t = S.create('task', { title: '掃地' }); await sleep(100); S.update(t.id, { status: 'done' }); S.update(rec.id, { title: '小王子2' }); S.update(rec.id, { props: { f1: '看完' } }); await sleep(2500); return { box: S.all('inbox').map((x) => x.content).sort(), tasks: S.all('task').length };
      });
      assert.deepEqual(r.box, ['做完 掃地', '接著 一', '改了 小王子2'], JSON.stringify(r)); assert.equal(r.tasks, 2);
    }),
    T('時間：隔週、例外日期、期間；錯過的列出來，補做或略過', async () => {
      const p = await start(), r = await p.F(async ({ F, make, S, D, sleep }) => {
        const mk = (trigger, o) => ({ ...F.normalize({ ...F.blankFlow({}), trigger }), createdAt: '2026-12-21T00:00:00+08:00', timezone: 'Asia/Taipei', ...o }), days = (f, n = 3) => F.nextRuns(f, { count: n, from: '2026-12-21T00:00:00+08:00' }).map((x) => x.slice(5, 16));
        const a = days(mk({ type: 'repeat', every: 'week', days: [1], time: '07:00', interval: 2 })), b = days(mk({ type: 'repeat', every: 'day', time: '07:00', guard: { exceptDates: ['2026-12-22'], until: '2026-12-23' } }), 5), f = make({ trigger: { type: 'repeat', every: 'day', time: '08:00' }, nodes: [{ id: 't', type: 'task.create', params: { title: '晨間' } }] }); F.setEnabled(f.id, true); S.update(f.id, { enabledAt: '2020-01-01T00:00:00+08:00' }); await D.kvSet('flow:clock', Date.now() - 3 * 86400000); await F.startFlows(); await sleep(300); const m = structuredClone(F.missed.peek()); const rr = await F.runMissed(); await Promise.all(rr.map((x) => x.done)); return { a, b, m: m.length, at: m[0]?.at.slice(11, 16), left: F.missed.peek().length, t: S.all('task').length };
      });
      assert.deepEqual(r.a, ['12-21T07:00', '01-04T07:00', '01-18T07:00']); assert.deepEqual(r.b, ['12-21T07:00', '12-23T07:00']); assert.deepEqual([r.m, r.at, r.left, r.t], [1, '08:00', 0, 1], JSON.stringify(r));
    }),
    T('機密：紀錄裡看不到；費用到上限就停', async () => {
      const p = await start(); let got = ''; await p.route('https://api.test/**', (r) => { got = r.request().headers().authorization; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"echo":"tok-SECRETVALUE-1"}' }); });
      const r = await p.F(async ({ F, make, K }) => { await K.set('我的', 'tok-SECRETVALUE-1', { hosts: ['api.test'] }); const f = make({ nodes: [{ id: 'h', type: 'http.request', params: { url: 'https://api.test/', headers: { Authorization: 'Bearer {{secret:我的}}' } } }] }), x = await F.runFlow(f.id).done, saved = JSON.stringify(await F.getRun(x.id)); return { s: x.status, err: x.error, leak: saved.includes('SECRETVALUE'), json: JSON.stringify(F.toJSON(f)).includes('SECRETVALUE') }; });
      assert.equal(r.s, 'completed', JSON.stringify(r)); assert.equal(got, 'Bearer tok-SECRETVALUE-1'); assert.deepEqual([r.leak, r.json], [false, false]);
    })
  ].filter(Boolean));
});
