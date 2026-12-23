// 外觀測試共用的架子：本機開 App、建兩位角色、各傳幾則訊息、打開聊天室。模型是假的，不連外。
import { localBrowser } from '../check/browser-fixture.mjs';
export const HOST = 'llm.look.invalid';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const LLM = { calls: [], reply: () => '嗯，我在。' };
export async function start({ width = 390, height = 844, seed = {}, chat = true } = {}) {
  const x = await localBrowser({ width, height }), { context, page, base } = x;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await context.route('**/' + HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'look-test', object: 'model' }] }) });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { body = {}; }
    LLM.calls.push(body);
    const text = await LLM.reply(body);
    if (text === null) return route.fulfill({ status: 500, headers: cors, body: '{"error":{"message":"測試用的錯誤"}}' });
    const f = (o) => 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'look-test', choices: [{ index: 0, ...o }] }) + '\n\n';
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', ...cors }, body: f({ delta: { content: text }, finish_reason: null }) + f({ delta: {}, finish_reason: 'stop' }) + 'data: [DONE]\n\n' });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: 'look-test', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 300)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }), ...seed };
  await page.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch { /* 略過 */ } }, ls);
  const boot = async () => { await page.goto(base + '/index.html?from=intro'); await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root')?.children.length, null, { timeout: 90000 }); await sleep(1200); };
  await boot();
  const api = (path, body, method) => page.evaluate(async ([path, body, method]) => { const r = await fetch(path, body || method ? { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch { j = null; } return { status: r.status, body: j }; }, [path, body || null, method || '']);
  const frame = async (name) => { for (let i = 0; i < 150; i++) { const f = page.frames().find((f) => f.url().includes('/os/' + name)); if (f) return f; await sleep(100); } throw new Error('沒有打開 ' + name); };
  const nav = async (name, ms = 1200) => { await page.evaluate((n) => WarmthOS.nav(n, {}), name); const f = await frame(name.split('#')[0].split('?')[0]); if (/\.dc\.html/.test(name)) await f.waitForFunction(() => window.WOS && WOS.instance && !!WOS.instance(), null, { timeout: 30000 }); await sleep(ms); return f; };
  const provider = () => api('/api/providers', { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + HOST + '/v1', apiKey: 'look-dummy', model: 'look-test', makeDefault: true });
  const out = { ...x, errs, api, nav, frame, boot, provider };
  if (chat) {
    await provider();
    out.ids = [];
    for (const [name, opening] of [['小雪', '今天在路上看到一家新開的甜品店，下次可以去看看。'], ['阿樹', '晚上要不要一起去河邊走走？']]) {
      const c = (await api('/api/characters', { name, kind: 'custom', data: { age: '24', persona: '話不多，記得每個人的口味。', opening } })).body; const id = (c.character || c).id;
      out.ids.push({ id, name, key: 'c' + String(id).replace(/[^\w]/g, '').slice(-12) });
    }
    out.main = await nav('Main.dc.html', 2500);
    out.chatWith = async (i) => { const m = out.main = await frame('Main.dc.html'); await m.waitForFunction((k) => { const I = window.WOS && WOS.instance && WOS.instance(), c = I && I.__live && I.__live.convOf && I.__live.convOf[k]; return c && I.__openConv(c.id); }, out.ids[i].key, { timeout: 30000 }); await sleep(900); return m; };
  }
  out.close = async () => { await x.browser.close(); x.srv.close(); };
  return out;
}
