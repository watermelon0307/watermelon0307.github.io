// 筆記助手、類型、模板、分享的瀏覽器測試共用：開一頁、放筆記、接一個假的模型（不連外）。
export async function boot(open, size) {
  const page = await open({ size, path: '/chizu/#/settings' }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30000 }); page.setDefaultTimeout(9000);
  await page.evaluate(async () => {
    const [{ store }, D, { go }, { mdToBlocks }, { settings }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/notes/data.mjs'), import('/chizu/core/router.mjs'), import('/chizu/fmt/md.mjs'), import('/chizu/core/settings.mjs')]);
    Object.assign(window, { S: store, D, go, settings }); window.add = (title, md, x = {}) => store.create('note', { type: 'block_document', title, tags: [], folderId: null, ...D.noteFields({ blocks: mdToBlocks(md, { keepTitle: true }).blocks }), ...x }).id;
    window.job = (id, name) => import('/chizu/modules/notes/ai/index.mjs').then((m) => { m.openJob(id, name, null); });
    window.fresh = async (type, title, text = '') => { const { starter } = await import('/chizu/modules/notes/types/index.mjs'); return (await D.createNote({ type, title, ...((await starter(type, { title, text, files: [] })) || {}) })).id; };
  });
  return Object.assign(page, {
    nav: async (h) => { await page.evaluate((x) => go(x), h); await page.waitForTimeout(250); }, add: (...a) => page.evaluate((x) => add(...x), a), fresh: (...a) => page.evaluate((x) => fresh(...x), a), job: (id, name) => page.evaluate(([i, n]) => job(i, n), [id, name]),
    get: (id) => page.evaluate((i) => S.peek(i), id), all: (kind) => page.evaluate((k) => S.all(k), kind), lines: (id) => page.evaluate((i) => (S.peek(i).blocks || []).map((b) => b.content), id),
    until: (fn, arg) => page.waitForFunction(fn, arg, { timeout: 9000 })
  });
}
/** 假的模型：回答由 model.reply 決定，送出去的內容收在 model.seen */
export async function fakeModel(page) {
  const model = { reply: '', seen: [] };
  await page.route('https://mock.test/**', async (r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); model.seen.push(q.postDataJSON());
    const chunk = (d, f) => `data: ${JSON.stringify({ choices: [{ index: 0, delta: d, finish_reason: f || null }] })}\n\n`; return r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: chunk({ content: model.reply }) + chunk({}, 'stop') + 'data: [DONE]\n\n' }).catch(() => {});
  });
  await page.evaluate(async () => { const P = await import('/chizu/ai/providers.mjs'), { secrets } = await import('/chizu/core/secrets.mjs'), { settings } = await import('/chizu/core/settings.mjs'), { store } = await import('/chizu/core/store.mjs'); await secrets.set('假金鑰', 'sk-test-1234567890abcdef', { hosts: ['mock.test'] }); P.saveProvider({ id: 'oa', type: 'openai', name: '假的服務', base: 'https://mock.test/v1', model: 'm1', secret: '假金鑰', tools: true, vision: true }); settings.set('ai.default', 'oa'); store.create('folder', { title: '創作素材' }); window.S = store; window.set = settings; });
  return model;
}
