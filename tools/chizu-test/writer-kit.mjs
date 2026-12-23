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
/** 假模型：不會真的連出去，回什麼由 reply(整段提示) 決定 */
export async function fakeModel(page, reply) {
  await page.route('https://mock.test/**', async (r) => {
    const q = r.request(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H }); const say = await reply(JSON.stringify(q.postDataJSON()?.messages || ''));
    return r.fulfill({ status: 200, headers: { ...H, 'content-type': 'text/event-stream' }, body: [{ choices: [{ index: 0, delta: { content: say }, finish_reason: null }] }, { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }].map((x) => `data: ${JSON.stringify(x)}\n\n`).join('') + 'data: [DONE]\n\n' });
  });
  await page.evaluate(async () => { const P = await import('/chizu/ai/providers.mjs'), { secrets } = await import('/chizu/core/secrets.mjs'), { settings } = await import('/chizu/core/settings.mjs'); await secrets.set('假金鑰', 'sk-test-1234567890abcdef', { hosts: ['mock.test'] }); P.saveProvider({ id: 'oa', type: 'openai', name: '假的服務', base: 'https://mock.test/v1', model: 'm1', secret: '假金鑰' }); settings.set('ai.default', 'oa'); });
}
export const menuItem = async (page, text) => { await page.click(`.cz-menu [role^=menuitem]:has-text("${text}")`); };
export const tool = (page, name, args) => inPage(page, 'async ({ load, arg }) => { const { runTool } = await load("/chizu/core/registry.mjs"); try { const r = await runTool(arg.name, arg.args); return JSON.parse(JSON.stringify({ message: r.message, data: r.data, ids: r.ids, open: r.open })); } catch (e) { return { error: e.message }; } }', { name, args });
