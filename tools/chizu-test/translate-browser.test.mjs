// 翻譯：沒有辦法翻就老實說；內建翻譯、模型、文件停了再接、選字取代先看差異
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const go = (page, h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);
// 在頁面裡等到條件成立（條件要 await 的時候，waitForFunction 會太早放行）
const until = (page, fn, arg) => page.evaluate(async ([src, a]) => { const f = eval(src); for (let i = 0; i < 300; i++) { if (await f(a)) return true; await new Promise((r) => setTimeout(r, 40)); } throw new Error('等不到：' + src.slice(0, 160)); }, [`(${fn})`, arg]);
const noDevice = () => { delete globalThis.Translator; Object.defineProperty(globalThis, 'Translator', { value: undefined, configurable: true, writable: true }); };
// 假的內建翻譯：把字倒過來包一層，看得出真的經過它
const device = () => { Object.defineProperty(globalThis, 'Translator', { configurable: true, writable: true, value: { availability: async () => 'available', create: async ({ targetLanguage }) => ({ translate: async (t) => `〔${targetLanguage}〕${t}`, destroy() {} }) } }); };
/** 假的模型：翻一批就回一批；慢一點，才測得到按停 */
async function model(page, wait = 0) {
  const asked = []; await page.route('https://ai.example.test/**', async (route) => {
    const body = route.request().postDataJSON() || {}, last = body.messages.at(-1).content, prompt = typeof last === 'string' ? last : JSON.stringify(last), list = /\[\{[\s\S]*\}\]/.exec(prompt); asked.push(prompt); let text; if (list) text = JSON.stringify(JSON.parse(list[0]).map((x) => ({ i: x.i, t: '譯：' + x.t }))); else text = '譯：' + (/>\n([\s\S]*?)\n<\/資料>/.exec(prompt)?.[1] || ''); await new Promise((r) => setTimeout(r, wait));
    return route.fulfill({ status: 200, headers: { 'content-type': body.stream ? 'text/event-stream' : 'application/json', 'access-control-allow-origin': '*' }, body: body.stream ? `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n` : JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }) }).catch(() => {});
  });
  await page.evaluate(async () => { (await import('/chizu/core/settings.mjs')).settings.set('ai.providers', [{ id: 'fake', type: 'openai', name: '我的模型', base: 'https://ai.example.test/v1', model: 'm1' }]); }); return asked;
}
test('翻譯', { timeout: 200000 }, (t) => withBrowser(async ({ open }) => {
  const [page, two] = await Promise.all([open({ size: 'desktop', path: '/chizu/#/translate', init: noDevice }), open({ size: 'phone', path: '/chizu/#/translate', init: device })]);
  await t.test('沒有翻譯方法：說怎麼打開，不假裝翻好；繁轉簡照樣能用', async () => {
    await page.waitForSelector('.tr-book textarea'); await page.fill('.tr-book textarea', 'Where is the station?'); await page.waitForSelector('.tr-closed'); assert.equal(await page.locator('.tr-said:not(.is-empty)').count(), 0); await page.evaluate(async () => (await import('/chizu/modules/translate/state.mjs')).put({ to: 'zh-Hans' })); await page.fill('.tr-book textarea', '憂鬱的臺灣烏龜'); await page.waitForFunction(() => document.querySelector('.tr-said')?.textContent.includes('忧郁的台湾乌龟'));
  });
  await t.test('內建翻譯：邊打邊翻、記進最近、固定譯名換得到', async () => {
    await two.waitForSelector('.tr-book textarea'); await two.evaluate(async () => (await import('/chizu/core/settings.mjs')).settings.set('translate.terms', [{ id: 'a', from: 'cheese', to: '起司', lang: '' }])); await two.fill('.tr-book textarea', 'I love this cheese.'); await two.waitForFunction(() => /〔zh/.test(document.querySelector('.tr-said')?.textContent || '')); const said = await two.locator('.tr-said').textContent(); assert.match(said, /起司/); await until(two, async () => (await import('/chizu/core/settings.mjs')).settings.peek('translate.past', []).length > 0);
  });
  await t.test('文件：停下來、自己改一段、接著翻，改過的不會被蓋掉', async () => {
    const asked = await model(page, 350), id = await page.evaluate(async () => { const { createDoc } = await import('/chizu/modules/translate/doc.mjs'), { runDoc } = await import('/chizu/modules/translate/doc-run.mjs'), src = '# Guide\n\n' + Array.from({ length: 100 }, (_, i) => `Cheese number ${i} is good for you.`).join('\n\n') + '\n', d = await createDoc({ title: '長文件', format: 'md', source: src, from: 'en', to: 'zh-Hant' }); runDoc(d.id); return d.id; });
    await until(page, async (x) => (await import('/chizu/modules/translate/doc-run.mjs')).jobs.peek()[x]?.done > 0, id); const part = await page.evaluate(async (x) => { const { stopDoc, jobs } = await import('/chizu/modules/translate/doc-run.mjs'), { store } = await import('/chizu/core/store.mjs'); stopDoc(x); while (jobs.peek()[x]) await new Promise((r) => setTimeout(r, 30)); const n = store.peek(x).out.filter(Boolean).length; store.update(x, (o) => { const out = [...o.out]; out[1] = '我自己寫的'; return { out, mine: { 1: true } }; }); return n; }, id); assert.ok(part > 0 && part < 101, '停在一半：' + part);
    const before = asked.length; await go(page, '#/translate/doc/' + id); await page.click('text=繼續翻'); await until(page, async (x) => (await import('/chizu/core/store.mjs')).store.peek(x).out.filter(Boolean).length === 101, id); assert.ok(asked.length > before); assert.ok(!asked.slice(before).some((p) => p.includes('Cheese number 0 ')), '翻好的不會再送一次');
    const out = await page.evaluate(async (x) => { const { partsOf } = await import('/chizu/modules/translate/doc-run.mjs'), { store } = await import('/chizu/core/store.mjs'), d = store.peek(x), p = await partsOf(d); return p.build(d.out, {}); }, id); assert.match(out, /^# 譯：Guide/); assert.match(out, /我自己寫的/); assert.match(out, /譯：Cheese number 99 is good/);
  });
  await t.test('選字翻譯：輸入框裡選起來按快捷鍵，看過差異才取代', async () => {
    await go(page, '#/toolbox/text'); await page.waitForSelector('.tb textarea'); const box = page.locator('.tb textarea').first(); await box.fill('Good morning'); await box.press('Control+a'); await page.keyboard.press('Alt+y'); await page.waitForSelector('.tr-quick .is-primary', { timeout: 8000 }); assert.equal(await box.inputValue(), 'Good morning'); await page.click('.tr-quick .is-primary'); await page.waitForSelector('.eb-rv'); assert.equal(await box.inputValue(), 'Good morning'); await page.click('.eb-rv .is-primary'); await page.waitForFunction(() => document.querySelector('.tb textarea').value.startsWith('譯：'));
  });
  await t.test('工具：翻文字、翻文件、不認得的語言會說', async () => {
    const r = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), go = (n, a) => runTool(n, a, { source: 'user' }).catch((e) => ({ ok: false, message: e.message })); return [await go('translate_text', { text: 'Hello there', to: 'ja' }), await go('translate_file', { text: '# Hi\n\nHello', title: '小檔', to: 'ja' }), await go('translate_text', { text: 'Hello', to: '火星文' })].map((x) => [x.ok, x.message, x.open]); }); assert.equal(r[0][1], '譯：Hello there'); assert.equal(r[1][0], true); assert.match(r[1][2], /#\/translate\/doc\//); assert.equal(r[2][0], false); assert.match(r[2][1], /不認得/);
  });
  assert.deepEqual([...page.errors, ...two.errors], []);
}));
