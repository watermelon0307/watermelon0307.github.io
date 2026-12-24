// 芝芝知道使用者正在看什麼：文字可以是「要用到才組」的函式；裡面有不能給 AI 看的東西，整段都不給
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('正在看的內容', { timeout: 200000 }, async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/habits' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const r = await page.evaluate(async () => {
      const [{ store }, C, { settings }, { personaRaw }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/ai/context.mjs'), import('/chizu/core/settings.mjs'), import('/chizu/ai/personas.mjs')]), me = personaRaw('chizu'), out = {};
      const has = (w) => C.systemPrompt(me).includes(w), wait = () => new Promise((ok) => setTimeout(ok, 60)), put = (p) => { C.place.value = p; };
      store.create('habit', { title: '每天散步' }); await wait(); out.page = has('每天散步');                                    // 習慣島自己報的
      settings.set('ai.kinds', { habit: false }); await wait(); out.off = has('每天散步'); settings.set('ai.kinds', {});
      const a = store.create('note', { title: '公開的' }), b = store.create('note', { title: '日記', secret: true });
      put({ title: '頁', ids: [a.id], text: () => '函式組出來的字' }); out.fn = has('函式組出來的字');
      put({ title: '頁', ids: [a.id, b.id], text: () => '日記裡寫的事' }); out.secret = has('日記裡寫的事');
      put({ title: '頁', ids: [a.id], text: () => { throw new Error('壞掉'); } }); out.broken = has('公開的');
      put({ title: '頁', ids: [], text: '直接給的字' }); out.plain = has('直接給的字'); out.words = C.placeText(); return out;
    });
    assert.deepEqual(r, { page: true, off: false, fn: true, secret: false, broken: true, plain: true, words: '直接給的字' });
    assert.deepEqual(page.errors, []);
  });
});
