// 提示詞庫：空格、匯入的各種格式、版本與差異、從芝芝輸入框叫出來
import test from 'node:test'; import assert from 'node:assert/strict'; import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/prompts' }); await page.waitForSelector('.pp-start'); const L = (f, a) => page.evaluate(`(async (a) => { const L = await import('/chizu/modules/prompts/logic.mjs'); return (${f})(L, a); })(${JSON.stringify(a ?? null)})`);
  await test('空格：同名只問一次、可以選的、有預設的、自動換好的不問', async () => {
    const r = await L((X) => X.holes('{{主題}} 用 {{語氣|輕鬆、正式}} 寫 {{字數|300}} 字，{{主題}}，今天是 {{今天}}').map((h) => [h.name, h.options.length, h.value])); assert.deepEqual(r, [['主題', 0, ''], ['語氣', 2, '輕鬆'], ['字數', 0, '300']]);
    const t = await L((X) => X.fill('{{主題}}／{{字數|300}}／{{今天}}', { 主題: '黑洞' })); assert.match(t, /^黑洞／300／\d+月/); assert.equal(await L((X) => X.fill('寫{{主題}}')), '寫{{主題}}', '複製時沒填的要原樣留著');
  });
  await test('匯入：JSON、有逗號與換行的 CSV、一個標題一份的 Markdown、帶設定的檔案、一般文字', async () => {
    const r = await L((X) => ({ json: X.parsePrompts('{"prompts":[{"name":"A","content":"寫 a"},{"title":"B","prompt":"寫 b","category":"學習"}]}').map((p) => [p.title, p.body, p.cat]), csv: X.parsePrompts('act,prompt\n老師,"你是老師，\n要有耐心"\n廚師,"說 ""好吃"""', 'x.csv').map((p) => [p.title, p.body]), md: X.parsePrompts('# 一\n寫一\n\n## 二\n寫二').map((p) => p.title), front: X.parsePrompts('---\ntitle: 信\ntags: [工作, 客氣]\n---\n寫信給 {{誰}}')[0], text: X.parsePrompts('幫我把這段改短')[0].title, none: X.parsePrompts('  ').length }));
    assert.deepEqual(r.json, [['A', '寫 a', 'other'], ['B', '寫 b', 'learn']]); assert.deepEqual(r.csv, [['老師', '你是老師，\n要有耐心'], ['廚師', '說 "好吃"']]); assert.deepEqual(r.md, ['一', '二']); assert.equal(r.front.title, '信'); assert.deepEqual(r.front.tags, ['工作', '客氣']); assert.equal(r.text, '幫我把這段改短'); assert.equal(r.none, 0);
  });
  await test('別人留的空格換成可以填的，連結和 HTML 標籤不動', async () => assert.equal(await L((X) => X.tighten('寫 [主題] 給 {讀者}，用 <tone>。看 [說明](https://a.b) <br> {{已經是}}')), '寫 {{主題}} 給 {{讀者}}，用 {{tone}}。看 [說明](https://a.b) <br> {{已經是}}'));
  await test('匯出再匯入，內容一樣', async () => { const r = await L((X) => { const p = { title: '圖', desc: '說明', body: '畫 {{主角}}\n\n第二行', cat: 'image', tags: ['a'], neg: '文字', params: '1:1' }; const pick = ({ title, desc, body, cat, tags, neg, params }) => ({ title, desc, body, cat, tags, neg, params }); return [p, pick(X.parsePrompts(X.toMarkdown(p))[0]), pick(X.parsePrompts(X.toJSON([p]))[0])]; }); assert.deepEqual(r[1], r[0]); assert.deepEqual(r[2], r[0]); });
  await test('改內容會多一版，只改說明不會；放回舊的之後兩版都還在', async () => {
    const r = await L(async (X) => { const V = await import('/chizu/core/versions.mjs'), { store } = await import('/chizu/core/store.mjs'), o = X.createPrompt({ title: '版本', body: '一' }); await X.savePrompt(o.id, { desc: '只改說明' }); const a = (await V.versionsOf(o.id)).length; await X.savePrompt(o.id, { body: '二' }, '改短'); const l = await V.versionsOf(o.id); await X.savePrompt(o.id, { body: l.at(-1).data.body }, '放回'); return { a, b: l.length, note: l[0].label, first: l.at(-1).data.body, now: store.peek(o.id).body, all: (await V.versionsOf(o.id)).length }; });
    assert.deepEqual(r, { a: 0, b: 2, note: '改短', first: '一', now: '一', all: 3 });
  });
  await test('芝芝的工具：聽得懂幾種說法，填好空格、說出還缺什麼', async () => {
    const r = await page.evaluate(async () => { const { tools, runTool } = await import('/chizu/core/registry.mjs'), m = (n, t) => tools.get(n).match(t)?.args ?? null, ctx = { source: 'ai', who: '芝芝', confirm: async () => true }; const made = await runTool('save_prompt', { title: '寫詩', body: '寫一首{{主題}}的詩，{{行數|四}}行', category: '寫作' }, ctx), use = await runTool('use_prompt', { prompt: '寫詩', values: {} }, ctx), full = await runTool('use_prompt', { prompt: made.ids[0], values: { 主題: '雨' } }, ctx); return { a: m('search_prompts', '找寫信的提示詞'), b: m('search_prompts', '明天要找牙醫'), c: m('save_prompt', '存成提示詞：把文字變短'), d: m('use_prompt', '用提示詞「寫詩」'), need: use.data.還沒填, text: full.data.文字 }; });
    assert.deepEqual(r, { a: { query: '寫信' }, b: null, c: { body: '把文字變短' }, d: { prompt: '寫詩' }, need: ['主題'], text: '寫一首雨的詩，四行' });
  });
  await test('在芝芝的輸入框打 / 叫出來，填好放進去，不會自己送出', async () => {
    await page.evaluate(async () => { const { settings } = await import('/chizu/core/settings.mjs'); settings.set('ai.draft', undefined); (await import('/chizu/shell/ai.mjs')).toggleAI(true); }); const box = page.locator('.ch-in textarea'); await box.waitFor(); await box.press('/'); const d = page.getByRole('dialog'); await d.getByText('寫詩').click(); await d.getByRole('group', { name: '主題', exact: true }).locator('input, textarea').first().fill('貓'); await d.getByRole('button', { name: '放進輸入框' }).click(); await page.waitForTimeout(200); assert.equal(await box.inputValue(), '寫一首貓的詩，四行'); assert.equal(await page.locator('.ch-b .ch-m').count(), 0);
  });
});
