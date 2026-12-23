// 自訂程式：在隔離的環境裡跑一段 JavaScript，沒有網路，碰不到芝芝的資料。
import { defineNode } from '../registry.mjs';
import { parseDep } from '../model.mjs';
import { clampNum, clip, fail, stopped, toText } from './util.mjs';

const START = `// input 裡是前面每一步的結果，用步驟代號拿，例如 input.today.events
// 最後 return 的東西會交給後面的步驟

return input;
`;
// 沒有另外指定時，把前面每一步的輸出、觸發資料、迴圈裡的這一筆一起帶進去
export function upstreamInput(ctx) {
  const s = ctx.scope || {}, ids = (ctx.node?.dependsOn || []).map((d) => parseDep(d).id), out = { trigger: s.trigger ?? {}, vars: s.vars ?? {} };
  for (const n of ctx.flow?.nodes || []) if (n.id !== ctx.node?.id && s[n.id] !== undefined && s[n.id] !== null && (ids.includes(n.id) || !n.parent)) out[n.id] = s[n.id];
  if (ctx.item !== undefined && ctx.item !== null) Object.assign(out, { item: ctx.item, index: ctx.index }); return out;
}
/** 沙盒的錯誤換成看得懂的話，帶上第幾行 */
export function codeError(e = {}, logs = []) {
  const where = e.line ? `第 ${e.line} 行` : '', m = String(e.message || '沒有說明').replace(/^(?:Uncaught )?(?:\w*Error: )/, '');
  // 沙盒給的 text 已經是白話、也帶了第幾行；只有連網路這一種，這裡才知道該改用哪個步驟
  const why = /fetch|XMLHttpRequest|connect-src/i.test(m) ? '這裡面不能連網路，請改用「呼叫網址」。' : e.text ? String(e.text).replace(/。$/, '') : e.kind === 'timeout' ? m : /is not defined/.test(m) ? `${where}用到了不存在的名稱：${m.replace(/ is not defined.*/, '')}` : /Cannot read propert/.test(m) ? `${where}要讀的東西是空的（${m}）。可以用 ?. 或先檢查有沒有資料。` : `${where ? where + '：' : ''}${m}`;
  return fail(`程式沒有跑完：${why}`, 'code', { line: e.line || null, column: e.column || null, kind: e.kind || '', logs });
}
/** 在沙盒裡跑一段程式，把 console 的內容寫進執行紀錄。回傳 { value, logs } */
export async function runCode(ctx, code, { input, seconds = 10, api = {} }) {
  if (!String(code || '').trim()) throw fail('還沒有寫程式。'); const { runSandboxed } = await import('../../core/sandbox.mjs');
  const r = await runSandboxed(code, { input, timeout: clampNum(seconds, 10, 1, 120) * 1000, api, signal: ctx.signal }); stopped(ctx.signal); for (const l of r.logs || []) ctx.log?.(clip(l.text, 2000), l.level === 'error' ? 'error' : l.level === 'warn' ? 'warn' : 'info');
  if (!r.ok) throw codeError(r.error, r.logs); return { value: r.value === undefined ? null : r.value, logs: (r.logs || []).map((l) => l.text) };
}
defineNode({
  type: 'code.js', name: '自訂程式', desc: '寫一小段 JavaScript，自己決定怎麼處理', icon: 'code-xml', group: 'code', keywords: 'javascript js 程式 函式 function script 腳本',
  fields: [
    { id: 'input', label: '帶進去的資料', type: 'map', vars: true, hint: '不填就是前面每一步的結果，用 input.步驟代號 拿。' },
    { id: 'code', label: '程式', type: 'code', required: true, default: START },
    { id: 'timeoutSeconds', label: '最久跑幾秒', type: 'number', default: 10, min: 1, max: 60, advanced: true }
  ],
  outputs: [{ id: 'result', name: '結果', type: 'json', sample: { total: 3 } }, { id: 'text', name: '結果的文字', type: 'longtext', sample: '3' }, { id: 'logs', name: 'console 的內容', type: 'list', sample: [] }],
  perm: 'code.run', level: 'read', summary: (p) => { const l = String(p.code || '').split('\n').map((x) => x.trim()).filter(Boolean), note = l.find((x) => x.startsWith('//') && !START.includes(x)); return note ? clip(note.replace(/^\/+\s*/, ''), 30) : l.length ? `${l.filter((x) => !x.startsWith('//')).length} 行 JavaScript` : '還沒有寫程式'; },
  run: async (ctx) => { const p = ctx.params, own = p.input, empty = own === undefined || own === null || own === '' || (typeof own === 'object' && !Array.isArray(own) && !Object.keys(own).length), r = await runCode(ctx, p.code, { input: empty ? upstreamInput(ctx) : own, seconds: p.timeoutSeconds }); return { result: r.value, text: toText(r.value), logs: r.logs }; }
});
