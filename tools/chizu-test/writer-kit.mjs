// 寫作室與程式碼筆記的測試共用：放範例、換頁、讀寫資料。
export const boot = async (page) => { await page.waitForSelector('html[data-ready]'); };
/** 在頁面裡跑一段，拿得到 store */
export const inPage = (page, fn, arg) => page.evaluate(`(async (arg) => { const { store } = await import('/chizu/core/store.mjs'); return (${fn})({ store, arg, load: (p) => import(p) }); })(${JSON.stringify(arg ?? null)})`);
export const go = async (page, hash, sel) => { await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash); if (sel) await page.waitForSelector(sel); };
export const samples = (page, id = 'writer') => page.evaluate(async (id) => {
  const [{ modules }, { store }, { today, addDays }] = await Promise.all([import('/chizu/core/registry.mjs'), import('/chizu/core/store.mjs'), import('/chizu/core/time.mjs')]), m = modules.get(id).samples, f = typeof m === 'function' ? m : await m.load();
  await f({ create: (k, d) => store.create(k, { ...d, sample: true }), day: (n) => addDays(today(), n), at: (n, t) => `${addDays(today(), n)}T${t}:00`, ids: {} });
  return Object.fromEntries(store.all('manuscript').map((b) => [b.title, b.id]));
}, id);
/** 假模型：不會真的連出去，回什麼由 reply(提示, 整個請求) 決定 */
export async function fakeModel(page, reply) {
  await page.route('https://mock.test/**', async (r) => { const q = r.request().postDataJSON() || {}, text = await reply((q.messages || []).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n'), q); await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: text } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }) }); });
}
