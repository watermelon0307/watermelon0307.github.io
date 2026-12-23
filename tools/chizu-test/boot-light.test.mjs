// 開機要輕：第一個畫面用不到的（工具、引擎、編輯器、圖表）不能跟著載入；而且後面才載入的東西，馬上要用也不會說沒有
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs'; import { dirname, join, normalize, relative } from 'node:path';
import { withBrowser } from './browser.mjs';

const root = join(import.meta.dirname, '../../chizu/'), list = /LIST = \[([\s\S]*?)\];/.exec(readFileSync(root + 'modules/index.mjs', 'utf8'))[1].match(/[a-z]+/g);
const FROM = /(?:^|[;\n}])\s*(?:import|export)\s+(?:[^'"();]*?\sfrom\s*)?['"](\.[^'"]+)['"]/g, from = new Map(), queue = ['shell/main.mjs', 'modules/today/view.mjs', ...list.map((id) => `modules/${id}/module.mjs`)]; queue.forEach((f) => from.set(f, null));
while (queue.length) { const f = queue.shift(); if (!existsSync(root + f)) continue; for (const m of readFileSync(root + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(FROM)) { const d = relative(root, normalize(join(dirname(root + f), m[1]))).replaceAll('\\', '/'); if (!from.has(d)) { from.set(d, f); queue.push(d); } } }
const path = (f) => { const p = []; for (let x = f; x; x = from.get(x)) p.push(x); return p.join(' ← '); };

test('第一個畫面之前載入的程式：不含句子引擎、公式、圖表、編輯器、流程模型，總量有上限', () => {
  const heavy = [...from.keys()].filter((f) => /^(nl|charts|editor|calc|graph|genesis\/(?!kinds)|flow\/(?!kinds)|text|fmt\/(?!media)|ai\/(agent|rules|team))\b/.test(f));
  assert.deepEqual(heavy.map(path), [], '這些開機用不到：在 module.mjs 裡把 tools／finders／samples 改成 () => import(…)');
  const kb = Math.round([...from.keys()].reduce((n, f) => n + (existsSync(root + f) ? statSync(root + f).size : 0), 0) / 1024); assert.ok(kb < 1250, `開機要下載 ${kb} KB 的程式`);
});

await withBrowser(async ({ open }) => {
  await test('畫面先出來，工具、搜尋、指令後面才到齊；一開就說話也找得到工具', async () => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' });
    const first = await page.evaluate(async () => { const { plan } = await import('/chizu/ai/rules.mjs'); return (await plan('3 公斤換磅'))[0]?.tool.name; }); assert.equal(first, 'convert_unit');
    await page.waitForSelector('html[data-ready]'); const r = await page.evaluate(async () => { const { tools, finders, commands, toolList } = await import('/chizu/core/registry.mjs'); return { tools: tools.size, list: toolList().length, finders: [...finders.keys()], commands: commands.size, no: ['format_json', 'convert_unit', 'search_notes', 'create_workflow', 'create_dashboard', 'list_agents', 'list_databases', 'set_setting'].filter((n) => !tools.has(n)) }; });
    assert.ok(r.tools > 300, `只有 ${r.tools} 個工具`); assert.deepEqual(r.no, []); for (const id of ['toolbox', 'calc', 'database']) assert.ok(r.finders.some((f) => f.includes(id)), `${id}：${r.finders}`); assert.deepEqual(page.errors, []);
  });
  await test('範例資料放得進去，也拿得掉', async () => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]');
    const r = await page.evaluate(async () => { const { addSamples, removeSamples } = await import('/chizu/core/samples.mjs'), { store } = await import('/chizu/core/store.mjs'); await addSamples(); const of = (k) => store.all(k).length, a = { prompt: of('prompt'), flow: of('flow'), deck: of('deck'), dashboard: of('dashboard'), thing: store.everything().filter((o) => o.sample).length }; await removeSamples(); return { ...a, left: store.everything().filter((o) => o.sample).length }; });
    assert.ok(r.prompt && r.flow && r.deck && r.dashboard, JSON.stringify(r)); assert.ok(r.thing > 60); assert.equal(r.left, 0);
  });
});
