// 說一句 → 芝芝選到哪個工具、參數對不對。句子放在 say/*.mjs，一個檔案一張表：
//   export default [['買牛奶', 'create_task'], ['每天早上八點提醒我吃藥', 'create_task', { dueTime: '08:00' }], …]
//   第二格是工具名稱；'use_feature:合併 PDF' 是打開某個功能；'?change' 是沒有工具接、用意判成 change（見 ai/aim.mjs）；null 是沒有工具接。可以給好幾個，用 | 分開
//   第三格（可省略）是參數裡至少要有的東西；值寫成 /…/ 就用規則比
//   第四格（可省略）是一定要回頭問的欄位：'due'，好幾個用 | 分開（缺了就不能做的事，要問而不是猜）
// 直接看結果：node tools/chizu-test/say-kit.mjs '句子' …
import { withBrowser } from './browser.mjs';

export async function hearAll(page, list) {
  return page.evaluate(async (list) => {
    const [{ plan, aim }, { check }] = await Promise.all([import('/chizu/ai/rules.mjs'), import('/chizu/core/schema.mjs')]), out = [];
    for (const s of list) {
      const l = await plan(s), p = l[0]; if (!p) { out.push({ s, tool: null, aim: (await aim(s))?.kind || null, args: {}, bad: [] }); continue; }
      const asked = new Set((p.ask || []).map((q) => String(q.field).split('.')[0])), title = (k) => p.tool.params?.properties?.[k]?.title || k;
      // 等一下會問的欄位現在還沒有是正常的；其他的格式不對，就是真的執行時會跳錯
      const bad = check(p.tool.params, p.args, '', p.tool.rich).errors.filter((e) => ![...asked].some((k) => e === `少了「${title(k)}」`));
      out.push({ s, tool: p.tool.name, args: JSON.parse(JSON.stringify(p.args)), score: p.score, ask: (p.ask || []).map((q) => q.text), asks: [...asked], bad, n: l.length });
    }
    return out;
  }, list);
}
export async function withSay(fn, { samples = true } = {}) {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
    const warned = []; page.on('console', (m) => { if (/規則判斷出錯|問了不存在的欄位/.test(m.text())) warned.push(m.text()); });
    await page.evaluate(async (samples) => { const { moreReady } = await import('/chizu/core/registry.mjs'); await moreReady(); await (await import('/chizu/core/find.mjs')).foldReady?.(); if (samples) { await (await import('/chizu/core/samples.mjs')).addSamples(); await new Promise((r) => setTimeout(r, 400)); } }, samples);
    await fn(page, warned);
  });
}
const fits = (want, got) => (want instanceof RegExp ? want.test(typeof got === 'string' ? got : JSON.stringify(got) ?? '') : want && typeof want === 'object' ? got != null && Object.entries(want).every(([k, v]) => fits(v, got[k])) : want === got);
export function wrong([s, want, args, asks], r) {
  const names = want === null ? [null] : String(want).split('|').map((x) => (x === 'null' ? null : x)), is = (w) => (w === null ? r.tool === null : w[0] === '?' ? r.tool === null && r.aim === w.slice(1) : w.startsWith('use_feature:') ? r.tool === 'use_feature' && r.args.title === w.slice(12) : r.tool === w);
  const got = r.tool ? `${r.tool}${r.args.title && r.tool === 'use_feature' ? ':' + r.args.title : ''}` : r.aim ? '?' + r.aim : 'null';
  if (!names.some(is)) return `「${s}」要 ${names.join(' 或 ')}，選到 ${got} ${JSON.stringify(r.args).slice(0, 160)}`;
  if (r.bad.length) return `「${s}」${r.tool} 的參數不合格式：${r.bad.join('；')} ${JSON.stringify(r.args).slice(0, 200)}`;
  if (args && !fits(args, r.args)) return `「${s}」${r.tool} 的參數不對：${JSON.stringify(r.args).slice(0, 300)}`;
  const unasked = r.tool && asks ? String(asks).split('|').filter((k) => !(r.asks || []).includes(k)) : []; if (unasked.length) return `「${s}」${r.tool} 應該要問 ${unasked.join('、')}，沒有問 ${JSON.stringify(r.args).slice(0, 200)}`;
  return null;
}
if (process.argv[1]?.endsWith('say-kit.mjs')) {
  const list = process.argv.slice(2);
  await withSay(async (page, warned) => { for (const r of await hearAll(page, list)) console.log(`▸ ${r.s}\n    ${r.tool ? `${r.tool} ${r.score} ${JSON.stringify(r.args)}${r.ask.length ? `　要問：${r.ask.join(' ')}` : ''}${r.n > 1 ? `　（共 ${r.n} 件）` : ''}${r.bad.length ? `　✗ ${r.bad.join('；')}` : ''}` : `沒有工具接${r.aim ? `，用意是 ${r.aim}` : ''}`}`); for (const w of warned) console.log('✗', w); });
}
