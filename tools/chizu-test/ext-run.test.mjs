// 外掛真的裝起來跑：小工具、權限、當掉、停用、更新、移除、還原。在瀏覽器裡用真的沙盒
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
let page, stop, done;
before(async () => { await new Promise((ok, no) => { done = withBrowser(async ({ open }) => { page = await open({ size: 'desktop', path: '/chizu/#/store' }); await page.evaluate(async () => { const at = (p) => import('/chizu/' + p); window.X = { store: (await at('core/store.mjs')).store, settings: (await at('core/settings.mjs')).settings, reg: await at('core/registry.mjs'), ins: await at('ext/installed.mjs'), run: await at('ext/run.mjs'), log: await at('ext/log.mjs'), packs: await at('ext/packs/index.mjs') }; X.wire = await at('ext/wire.mjs'); await X.wire.startExts(); X.from = async (id) => { const l = await X.ins.inspect(await X.packs.packBytes(id)); return X.ins.install(l.pack, { from: { type: 'chizu' } }); }; X.js = (m, code) => `/* chizu ${JSON.stringify({ name: m.id, version: '1.0.0', widgets: [{ id: 'w', name: 'W' }], ...m })} */\n${code}`; X.put = async (m, code) => X.ins.install((await X.ins.inspect(X.js(m, code))).pack); X.wait = async (f, ms = 6000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('等太久：' + f); await new Promise((r) => setTimeout(r, 40)); } }; X.view = async (id, part = 'w', kind = 'widget', props = { size: 'm', cfg: {} }) => { const s = await X.run.runExt(id), out = { trees: [] }; const v = await s.open(kind, part, props, { paint: (t) => out.trees.push(t), error: (e) => { out.error = e; }, cfg: () => {}, update: (p, o) => { out.patch = p; out.text = o?.text; } }); await X.wait(() => out.trees.length || out.error); return { ...out, v, get last() { return JSON.stringify(out.trees.at(-1)); }, get patch() { return out.patch; }, get text() { return out.text; } }; }; }); await new Promise((r) => { stop = r; ok(); }); }).catch(no); }); });
after(async () => { stop?.(); await done; });

test('番茄統計：裝好就出現在小工具裡，數字是真的紀錄加起來的', async () => {
  const r = await page.evaluate(async () => { const at = new Date(); at.setMinutes(at.getMinutes() - 30); for (const minutes of [25, 40]) X.store.create('session', { type: 'focus', startAt: at.toISOString(), minutes }); await X.from('pomodoro-stats'); await X.wait(() => X.reg.widgets.has('x:pomodoro-stats:week')); const w = await X.view('pomodoro-stats', 'week'); return { tree: w.last, perms: X.ins.extOf('pomodoro-stats').grants }; });
  assert.match(r.tree, /65/); assert.equal(r.perms['read:session'], 'on');
});
test('沒寫在說明書的一律不行，寫了也能關掉；都有紀錄', async () => {
  const r = await page.evaluate(async () => {
    const say = async (code, perms = []) => { await X.put({ id: 'nosy', permissions: perms }, `chizu.widget('w', { async start(me) { try { ${code}; me.state.t = '成功'; } catch (e) { me.state.t = e.message; } }, view: (me) => ui.text(me.state.t) })`); return (await X.view('nosy')).last; };
    const out = { list: await say("await chizu.data.list('task')"), health: await say("await chizu.data.list('health')", ['read:task']), net: await say("await chizu.net.text('https://evil.example/x')", ['net:ok.example.com']), tool: await say("await chizu.run('install_extension', {})", ['tool:install_extension']), raw: await say("await fetch('https://evil.example/')"), dom: await say('document.title'), good: await say("await chizu.data.list('task')", ['read:task']) };
    X.ins.setGrant('nosy', 'read:task', 'off'); X.run.closeExt('nosy'); out.off = (await X.view('nosy')).last; out.log = X.log.logOf('nosy').filter((e) => !e.ok).length; return out;
  });
  for (const k of ['list', 'health', 'net', 'tool', 'raw', 'dom', 'off']) assert.doesNotMatch(r[k], /成功/, k); assert.match(r.good, /成功/); assert.ok(r.log >= 4, '被擋下來的都記著');
});
test('當掉、無限迴圈只影響自己；連續三次就先停下來', async () => {
  const r = await page.evaluate(async () => {
    await X.put({ id: 'crash' }, "chizu.widget('w', () => { throw new Error('壞掉了'); })"); const a = await X.view('crash').then((w) => w.error?.message || w.last, (e) => e.message);
    await X.put({ id: 'loop' }, "chizu.widget('w', () => { for (;;) {} })"); const t = Date.now(), b = await X.view('loop').then((w) => w.error?.message || w.last, (e) => e.message), ms = Date.now() - t; const alive = (await X.view('nosy')).last; return { a, b, ms, alive };
  });
  assert.match(r.a, /壞掉了/); assert.ok(r.ms < 15000, `${r.ms}`); assert.ok(r.b, '有說明'); assert.ok(r.alive);
});
test('更新多要權限會列出來；停用、移除、還原、換回上一版', async () => {
  const r = await page.evaluate(async () => {
    const out = {}, v = (n, perms) => X.js({ id: 'grow', version: n, permissions: perms }, `chizu.widget('w', () => ui.text('${n}'))`); await X.ins.install((await X.ins.inspect(v('1.0.0', ['read:task']))).pack); const next = await X.ins.inspect(v('1.1.0', ['read:task', 'delete:task', 'net:a.example.com'])); out.change = next.change; out.added = next.added.map((p) => p.id); await X.ins.install(next.pack);
    out.grants = X.ins.extOf('grow').grants; out.v2 = (await X.view('grow')).last; await X.wait(() => X.reg.widgets.has('x:grow:w')); await X.ins.setOn('grow', false); await X.wait(() => !X.reg.widgets.has('x:grow:w')); out.off = await X.run.runExt('grow').then(() => '', (e) => e.message); await X.ins.setOn('grow', true); await X.ins.goBack('grow'); out.v1 = (await X.view('grow')).last; X.ins.remove('grow'); await X.wait(() => !X.reg.widgets.has('x:grow:w')); out.gone = X.ins.goneExts().map((g) => g.extId); await X.ins.restore('grow'); out.back = X.ins.extOf('grow')?.version; out.old = (await X.ins.inspect(v('0.9.0', []))).change; return out;
  });
  assert.equal(r.change, 'update'); assert.deepEqual(r.added, ['delete:task', 'net:a.example.com']); assert.equal(r.grants['delete:task'], 'ask'); assert.match(r.v2, /1\.1\.0/); assert.match(r.off, /關著/); assert.match(r.v1, /1\.0\.0/); assert.deepEqual(r.gone, ['grow']); assert.equal(r.back, '1.0.0'); assert.equal(r.old, 'older');
});
test('純資料的外掛：主題、技能、模板、帽子、日曆放好也收得回來；改過的那份留下', async () => {
  const r = await page.evaluate(async () => {
    const from = (k, id) => X.store.all(k).filter((o) => o.from === 'ext:' + id), out = {}; for (const id of ['four-seasons', 'study-skills', 'weekend-kit', 'fandom-kit', 'hat-box', 'moon-phase']) await X.from(id); const { HATS } = await import('/chizu/mascot/hats.mjs');
    await X.wait(() => HATS['x-hat-box-rain'] && X.store.all('event').some((e) => e.source === 'ext:moon-phase')); out.made = { themes: X.settings.peek('theme.mine').filter((t) => t.from === 'ext:four-seasons').length, skills: from('skill', 'study-skills').length, flows: from('flowtpl', 'weekend-kit').length, tpl: [...from('template', 'weekend-kit'), ...from('template', 'fandom-kit')].length, moons: X.store.all('event').filter((e) => e.source === 'ext:moon-phase').length, hat: HATS['x-hat-box-rain'].draw().length };
    await new Promise((r) => setTimeout(r, 30)); X.store.update(from('skill', 'study-skills')[0].id, { body: '我改過的' }); for (const id of ['four-seasons', 'study-skills', 'weekend-kit', 'fandom-kit', 'hat-box', 'moon-phase']) X.ins.remove(id); await X.wait(() => !HATS['x-hat-box-rain'] && !(X.settings.peek('theme.mine') || []).length); out.kept = X.store.all('skill').filter((s) => s.body === '我改過的').length; out.left = { skills: from('skill', 'study-skills').length, tpl: X.store.all('template').length, moons: X.store.all('event').filter((e) => e.source === 'ext:moon-phase').length }; return out;
  });
  assert.deepEqual({ themes: r.made.themes, skills: r.made.skills, flows: r.made.flows, tpl: r.made.tpl }, { themes: 4, skills: 4, flows: 1, tpl: 4 }); assert.ok(r.made.moons > 40, `月相 ${r.made.moons} 筆`); assert.ok(r.made.hat > 200); assert.equal(r.kept, 1); assert.deepEqual(r.left, { skills: 0, tpl: 0, moons: 0 });
});
test('每個第一方外掛都跑得起來，畫面不是錯誤', async () => {
  const bad = await page.evaluate(async () => { const { draft } = X.run, out = []; for (const p of X.packs.PACKS) { const { pack } = await X.ins.inspect(await X.packs.packBytes(p.id)), m = pack.manifest; if (!pack.code) continue; const d = draft({ manifest: m, code: pack.code, config: {} }); try { const s = await d.run(); for (const [kind, key] of [['widget', 'widgets'], ['block', 'blocks']]) for (const w of m[key] || []) { const got = await new Promise((ok) => { const t = setTimeout(() => ok({ e: '沒有畫面' }), 8000); s.open(kind, w.id, kind === 'widget' ? { size: 'm', cfg: {} } : { block: structuredClone(w.data || {}), readOnly: false }, { paint: (t2) => { clearTimeout(t); ok({ t: t2 }); }, error: (e) => { clearTimeout(t); ok({ e: e.message }); }, cfg() {}, update() {} }).catch((e) => ok({ e: e.message })); }); if (got.e) out.push(`${p.id}/${w.id}：${got.e}`); } if (m.canvas) for (const c of m.canvas) { const doc = await s.call('canvas', c.id, [{}]); if (!(doc?.nodes?.length > 10)) out.push(p.id + ' 畫布是空的'); } } catch (e) { out.push(`${p.id}：${e.message}`); } finally { d.close(); } } return out; });
  assert.deepEqual(bad, []);
});
test('匯入、匯出、換算、節點算出來是對的', async () => {
  const r = await page.evaluate(async () => {
    const out = {}; for (const id of ['csv-import', 'opml-outline', 'text-tools', 'base-convert', 'moon-phase']) await X.from(id); const call = async (id, k, p, a) => (await X.run.runExt(id)).call(k, p, [a]);
    const c = await call('csv-import', 'importer', 'csv', { name: 'a.csv', text: '\ufeff待辦,截止日,標籤\n"交報告, 第二版",115/12/24,"學校;急"\n買牛奶,2026/1/5,\n,,\n', options: {} }); out.csv = c.items; const o = await call('opml-outline', 'exporter', 'opml', { object: { title: 'A & B', blocks: [{ type: 'heading', level: 1, content: '一' }, { type: 'bullet', content: '甲', indent: 0 }, { type: 'bullet', content: '乙 <x>', indent: 1 }, { type: 'heading', level: 1, content: '二' }] } }); out.opml = o.data; out.back = (await call('opml-outline', 'importer', 'opml', { name: 'x.opml', text: o.data, options: {} })).items[0].markdown;
    out.n = await call('text-tools', 'node', 'count', { text: '今天 hello world 很好\n第二行' }); const b = await X.view('base-convert', 'number', 'block', { block: { value: '255' }, readOnly: false }); out.hex = b.last; await b.v.event('b2', '1010 1010'); await X.wait(() => b.patch); out.bin = b.patch; const m = await call('moon-phase', 'calendar', 'phases', { from: '2026-01-01', to: '2026-01-31' }); out.moon = m.filter((x) => x.title === '滿月').map((x) => x.date); return out;
  });
  assert.deepEqual(r.csv, [{ status: 'todo', title: '交報告, 第二版', due: '2026-12-24', tags: ['學校', '急'] }, { status: 'todo', title: '買牛奶', due: '2026-01-05' }]); assert.match(r.opml, /A &amp; B/); assert.match(r.back, /- 一\n {2}- 甲\n {4}- 乙 <x>\n- 二/); assert.deepEqual(r.n, { words: 9, lines: 2 }); assert.match(r.hex, /FF/); assert.equal(r.bin.value, '170'); assert.deepEqual(r.moon, ['2026-01-03'], '2026 年 1 月的滿月在 3 日（台灣時間）');
});
