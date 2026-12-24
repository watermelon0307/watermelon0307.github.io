// 說一句 → 芝芝選到哪個工具、參數對不對。句子放在 say/*.mjs，一個檔案一張表：
//   export default [['買牛奶', 'create_task'], ['每天早上八點提醒我吃藥', 'create_task', { dueTime: '08:00' }], …]
//   第二格是工具名稱；'use_feature:合併 PDF' 是打開某個功能；'?change' 是沒有工具接、用意判成 change（見 ai/aim.mjs）；null 是沒有工具接。可以給好幾個，用 | 分開
//   第三格（可省略）是參數裡至少要有的東西；值寫成 /…/ 就用規則比
//   第四格（可省略）是一定要回頭問的欄位：'due'，好幾個用 | 分開（缺了就不能做的事，要問而不是猜）
// 直接看結果：node tools/chizu-test/say-kit.mjs '句子' …　（會開瀏覽器，要排隊等位子）
// 不開瀏覽器：node tools/chizu-test/say-kit.mjs --node '句子' …　（純 Node，幾秒就有，不佔瀏覽器的位子；加 --empty 不放範例資料）
//   Node 這邊沒有畫面，資料放在記憶體：選到哪個工具、參數、分數照同一套規則算，拿來邊改邊試。
//   會去看畫面的規則（現在開著哪一頁、選了什麼）在 Node 等於「什麼都沒開」；少數工具的規則要瀏覽器才跑得了（專注計時、試算表排序…），
//   問完會列出是哪幾個，那些句子在 Node 的答案不準；外殼自己登記的指令（分割畫面、開新分頁、搜尋列）Node 也沒有。
//   2026-12-24 拿 say/ 全部 1351 句比過：Node 和表上不一樣的有 24 句，都是上面這兩種。say.test.mjs 還是在瀏覽器裡跑，以它為準。
import { withBrowser, shiftClock, hourIn } from './browser.mjs';

// 一句一句問。在瀏覽器裡和 Node 裡跑的是同一段：load('ai/rules.mjs') 兩邊各自知道去哪裡載。
// 這個函式會整段送進頁面，所以不能用到外面的任何東西
const listen = async (list, load) => {
  const [{ plan, aim }, { check }] = await Promise.all([load('ai/rules.mjs'), load('core/schema.mjs')]), out = [];
  for (const s of list) {
    const l = await plan(s), p = l[0]; if (!p) { out.push({ s, tool: null, aim: (await aim(s))?.kind || null, args: {}, bad: [] }); continue; }
    const asked = new Set((p.ask || []).map((q) => String(q.field).split('.')[0])), title = (k) => p.tool.params?.properties?.[k]?.title || k;
    // 等一下會問的欄位現在還沒有是正常的；其他的格式不對，就是真的執行時會跳錯
    const bad = check(p.tool.params, p.args, '', p.tool.rich).errors.filter((e) => ![...asked].some((k) => e === `少了「${title(k)}」`));
    out.push({ s, tool: p.tool.name, args: JSON.parse(JSON.stringify(p.args)), score: p.score, ask: (p.ask || []).map((q) => q.text), asks: [...asked], bad, n: l.length });
  }
  return out;
};

export async function hearAll(page, list) {
  return page.evaluate(`(${listen})(${JSON.stringify(list)}, (p) => import('/chizu/' + p))`);
}
export async function withSay(fn, { samples = true } = {}) {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
    const warned = []; page.on('console', (m) => { if (/規則判斷出錯|問了不存在的欄位/.test(m.text())) warned.push(m.text()); });
    await page.evaluate(async (samples) => { const { moreReady } = await import('/chizu/core/registry.mjs'); await moreReady(); await (await import('/chizu/core/find.mjs')).foldReady?.(); if (samples) { await (await import('/chizu/core/samples.mjs')).addSamples(); await new Promise((r) => setTimeout(r, 400)); } }, samples);
    await fn(page, warned);
  });
}
// 不開瀏覽器的那一條路：fn(hear, warned, skipped)，hear(句子們) 回的東西和 hearAll 一樣；skipped 是規則在 Node 跑不了的工具（Set，問過句子之後才有內容）。
// 同一個程序只能用一次：模組、資料都載進這個程序了，沒有「重新整理」
export async function withSayNode(fn, { samples = true } = {}) {
  process.env.TZ ||= 'Asia/Taipei';                                                 // 瀏覽器那邊固定用台灣時間；「明天」「今晚」才會是同一天
  if (hourIn(new Date(), 'Asia/Taipei') < 8) shiftClock(-36e6);                     // 半夜跑的時候跟瀏覽器那邊一樣往回撥（見 browser.mjs）
  const mem = new Map(); globalThis.localStorage ??= { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); }, clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
  // Node 沒有 IndexedDB、沒有畫面，載入時會有一串「改用暫存」之類的話：只留和句子規則有關的，其他不印（要看全部就設 CHIZU_SAY_LOG=1）
  // 有的規則要先載入只有瀏覽器跑得了的程式（一載入就聽畫面事件、碰 document），在 Node 會丟「… is not defined」：那不是規則寫錯，另外記在 skipped（工具名稱），
  // 等於這個工具在 Node 這邊不出場。真的寫錯的（其他的錯）照樣放進 warned
  const warned = [], skipped = new Set(), other = [], was = { warn: console.warn, error: console.error }, text = (a) => a.map((x) => x?.stack || x?.message || String(x)).join(' ');
  const note = (...a) => { const t = text(a), m = /規則判斷出錯 (\S+) ReferenceError: (?:window|document|addEventListener|removeEventListener|history|location|navigator|innerWidth|innerHeight|matchMedia|requestAnimationFrame|HTMLElement|Image|Audio|indexedDB|caches|screen|getComputedStyle|visualViewport|speechSynthesis|customElements|DOMParser|ResizeObserver|MutationObserver|IntersectionObserver) is not defined/.exec(t); if (m) skipped.add(m[1]); else if (/規則判斷出錯|問了不存在的欄位/.test(t)) warned.push(t.slice(0, 400)); else other.push(t.slice(0, 400)); if (process.env.CHIZU_SAY_LOG) was.warn(...a); };
  console.warn = note; console.error = note;
  try {
    const load = (p) => import(new URL('../../chizu/' + p, import.meta.url).href);
    await (await load('core/store.mjs')).ready; const bad = await (await load('modules/index.mjs')).loadModules();
    // 載不進來的模組，工具就不出場：答案會悄悄不一樣，所以一定要講（say-node.test.mjs 也看著這件事）
    if (bad.length) was.warn(`✗ 這些模組在 Node 載不進來，它們的工具這裡不會出場：${bad.join('、')}\n${other.filter((t) => /沒有載入/.test(t)).slice(0, 4).join('\n')}`);
    await (await load('core/registry.mjs')).moreReady(); await (await load('core/find.mjs')).foldReady?.();
    if (samples) { await (await load('core/samples.mjs')).addSamples(); await new Promise((r) => setTimeout(r, 400)); }
    return await fn((list) => listen(list, load), warned, skipped);
  } finally { console.warn = was.warn; console.error = was.error; }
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
  const flags = process.argv.slice(2).filter((a) => /^--[a-z]/.test(a)), list = process.argv.slice(2).filter((a) => !/^--[a-z]/.test(a)), samples = !flags.includes('--empty');
  const show = (got, warned) => { for (const r of got) console.log(`▸ ${r.s}\n    ${r.tool ? `${r.tool} ${r.score} ${JSON.stringify(r.args)}${r.ask.length ? `　要問：${r.ask.join(' ')}` : ''}${r.n > 1 ? `　（共 ${r.n} 件）` : ''}${r.bad.length ? `　✗ ${r.bad.join('；')}` : ''}` : `沒有工具接${r.aim ? `，用意是 ${r.aim}` : ''}`}`); for (const w of [...new Set(warned)]) console.log('✗', w); };
  if (!list.length) { console.log("用法：node tools/chizu-test/say-kit.mjs [--node] [--empty] '句子' …\n  --node 不開瀏覽器（快，不用排隊）；--empty 不放範例資料"); process.exit(1); }
  // Node 這條路載了全部的模組，有的會留著計時器：印完就結束，不等它們
  if (flags.includes('--node')) { await withSayNode(async (hear, warned, skipped) => { show(await hear(list), warned); if (skipped.size) console.log(`（這 ${skipped.size} 個工具的規則要瀏覽器才跑得了，Node 這邊等於沒有它們：${[...skipped].join('、')}。句子和它們有關的話，拿掉 --node 再問一次）`); }, { samples }); process.exit(0); }
  else await withSay(async (page, warned) => show(await hearAll(page, list), warned), { samples });
}
