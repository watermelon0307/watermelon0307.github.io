// 模板：現成的都做得出來、存一個再用（空格、日期、編號、勾選）、更新、檔案進出、用說的。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTestCases, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', R: 'core/registry.mjs', G: 'core/settings.mjs', D: 'modules/templates/data.mjs', K: 'modules/templates/packs.mjs', L: 'ai/rules.mjs' };
await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', seed, hash = '#/today') => {
    const p = await open({ size, path: '/chizu/#/today', clock: '10:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(900);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    p.hash = () => p.evaluate(() => location.hash); p.go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(500); }; if (seed) p.id = await p.S(seed); await p.go(hash); return p;
  };
  const wait = (p, ms = 400) => p.waitForTimeout(ms), btn = (p, name, o = {}) => p.getByRole('button', { name, ...o });
  await Promise.all([
    T('現成的：每一個都做得出來，沒有剩下空格、編號接得上', async () => {
      const p = await start('desktop'), r = await p.S(({ K, D, S }) => K.ready().map((d) => { const t = K.build(d), o = D.use(t, { date: '2026-06-01' }), all = S.everything(), ids = new Set(all.map((x) => x.id)), bad = all.filter((x) => JSON.stringify(x).includes('{{') || (x.projectId && !ids.has(x.projectId)) || (x.folderId && !ids.has(x.folderId)) || (x.links || []).some((l) => !ids.has(l.to))).map((x) => x.title), n = all.length; S.destroy(all.map((x) => x.id)); return [d.title, !!o, n, bad]; })); assert.ok(r.length >= 13); for (const [name, ok, n, bad] of r) { assert.ok(ok && n > 0, name); assert.deepEqual(bad, [], name); } assert.deepEqual(p.errors, []);
    }),
    T('存成模板再用：空格會問、日期往後推、勾選清掉、關係接好；可以復原', async () => {
      const p = await start('desktop', ({ S }) => { const o = S.create('project', { title: '{{活動}}籌備', start: '2026-03-01', due: '2026-03-11', spaceId: null }), a = S.create('task', { title: '訂場地', projectId: o.id, due: '2026-03-05', status: 'done', doneAt: '2026-03-04T10:00:00Z' }); S.create('task', { title: '打電話問{{活動}}', projectId: o.id, parentId: a.id, due: '2026-03-02' }); return o.id; }, '#/projects'); await p.go('#/projects/' + p.id); await p.locator('.cz-page').getByRole('button', { name: /更多/ }).first().click(); await wait(p); await p.getByRole('menuitem', { name: '存成模板' }).click(); await wait(p, 600); const f = p.locator('.cz-form').last(); assert.match(await f.innerText(), /連裡面的 2 樣/); assert.match(await f.innerText(), /用的時候會問：活動/); await p.getByLabel('模板的名字').last().fill('辦活動'); await btn(p, '存起來').click(); await wait(p);
      await p.go('#/templates'); await btn(p, '看模板「辦活動」').first().click(); await wait(p); await p.getByLabel('活動', { exact: true }).last().fill('市集'); await wait(p, 100); assert.equal(await p.getByLabel('名字', { exact: true }).last().inputValue(), '市集籌備'); await btn(p, '用這個模板').click(); await wait(p, 700); const r = await p.S(({ S }) => { const o = S.all('project').find((x) => x.title === '市集籌備'), l = S.all('task').filter((t) => t.projectId === o.id); return { start: o.start, due: o.due, open: l.every((t) => t.status === 'todo' && !t.doneAt), kid: l.find((t) => t.title === '打電話問市集')?.parentId === l.find((t) => t.title === '訂場地')?.id, d: l.find((t) => t.title === '訂場地').due }; }); const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10); assert.deepEqual(r, { start: r.start, due: add(r.start, 10), open: true, kid: true, d: add(r.start, 4) }); assert.match(await p.hash(), /#\/projects\//); await p.S(({ S }) => S.undo()); assert.equal(await p.S(({ S }) => S.all('project').length), 1); assert.deepEqual(p.errors, []);
    }),
    T('筆記：從模板開一篇、改過再更新模板；手機排版；檔案存出去再加進來', async () => {
      const p = await start('phone', ({ S, D }) => { const n = S.create('note', { title: '讀書會 {{日期}}', blocks: [{ id: 'b_1', type: 'checkbox', content: '帶{{東西|書}}', checked: true }] }); return D.saveAs(n, { title: '讀書會' }).id; }, '#/templates'); assert.deepEqual(await overflow(p), []); await btn(p, '看模板「讀書會」').first().click(); await wait(p, 500); assert.deepEqual(await overflow(p), []); await btn(p, '用這個模板').click(); await wait(p, 700); const o = await p.S(({ S, a }) => { const n = S.all('note').find((x) => x.fromTemplate === a); return [n.id, n.title, n.blocks[0].content, n.blocks[0].checked]; }, p.id); assert.match(o[1], /^讀書會 \d+\/\d+$/); assert.deepEqual(o.slice(2), ['帶書', false]);
      assert.equal(await p.S(({ S, D, a }) => { S.update(a[0], { title: '改版' }); D.saveAs(S.peek(a[0]), { title: '讀書會', id: a[1] }); return S.peek(a[1]).items[0].title; }, [o[0], p.id]), '改版'); assert.equal(await p.S(({ S, D }) => { const s = D.packOf(D.mine()), l = D.readPack(s); D.addPack(l); return S.all('template').length; }), 2); assert.equal(await p.S(({ D }) => { try { D.readPack('{"app":"x"}'); } catch (e) { return e.message; } }), '這不是芝芝的模板檔。');
    }),
    T('用說的：套模板、存成模板、看有哪些', async () => {
      const p = await start('desktop', ({ S }) => S.create('note', { title: '晨間日誌' }).id), say = (t) => p.S(async ({ L, a }) => { const r = (await L.plan(a))[0]; return r && [r.tool.name, r.args]; }, t); assert.deepEqual(await say('把晨間日誌存成模板'), ['save_template', { target: p.id }]); assert.deepEqual(await say('用面試準備模板'), ['use_template', { template: 'px_interview' }]); assert.equal((await say('有哪些模板'))[0], 'list_templates'); const r = await p.S(({ R }) => R.runTool('use_template', { template: '面試準備', values: { 公司: '晨光' } }, { source: 'user' })); assert.match(r.message, /個資料夾、3 篇筆記/); assert.ok(await p.S(({ S }) => S.all('folder').some((f) => f.title === '晨光面試')));
    })
  ]);
});
