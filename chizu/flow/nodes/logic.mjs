// 條件與流程：判斷、分路、迴圈、等待、合併、停止、執行別的流程。
// 迴圈（container）裡面的步驟由引擎一輪一輪執行；這裡負責欄位、輸出，和「這次要跑哪幾筆」（loopItems）。
import { store } from '../../core/store.mjs';
import { addMinutes, diffMinutes, fmtDuration } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { testConditions, testRule, describeConditions, OPS } from '../expr.mjs';
import { lastNodes } from '../engine/graph.mjs';
import { describe } from './triggers.mjs';
import { asList, atISO, bullets, clampNum, clip, dayTitle, fail, inputText, nowISO, readWhen, readable, scopeOf, show, toText, upstreamText } from './util.mjs';

// 試跑單一步驟、或只產生草稿時，不用真的等
const isTrial = (ctx) => ctx.mode === 'test' || ctx.mode === 'draft';

// ---------- 分支 ----------
defineNode({
  type: 'logic.if', name: '如果', desc: '條件成立走一邊，不成立走另一邊', icon: 'split', group: 'logic', keywords: '條件 判斷 if else 分支 是否',
  fields: [{ id: 'conditions', label: '條件', type: 'conditions', required: true, default: { op: 'and', rules: [] }, hint: '清單拿來比大小時，比的是有幾筆。' }],
  ports: [{ id: 'true', label: '是' }, { id: 'false', label: '否' }],
  outputs: [{ id: 'result', name: '成不成立', type: 'toggle', sample: true }, { id: 'text', name: '判斷了什麼', type: 'text', sample: '還沒做完的待辦超過 3 個' }],
  summary: (p, { flow } = {}) => (p.conditions?.rules?.length ? clip(describeConditions(p.conditions, flow), 40) : '還沒設定條件'),
  run: async (ctx) => {
    const { conditions } = ctx.params, yes = testConditions(conditions, scopeOf(ctx)), text = describeConditions(conditions, ctx.flow);
    ctx.log?.(`${text}：${yes ? '成立' : '不成立'}`);
    return { $port: yes ? 'true' : 'false', result: yes, text };
  }
});

const opName = (op) => OPS.find((o) => o.id === op)?.name || '等於';
const isUnary = (op) => !!OPS.find((o) => o.id === op)?.unary;
const caseLabel = (c) => c.label || (isUnary(c.op) ? opName(c.op) : `${c.op && c.op !== 'eq' ? opName(c.op) + ' ' : ''}${show(c.value, '還沒填')}`);
const casesOf = (p) => (Array.isArray(p.cases) ? p.cases : []).filter((c) => c && c.id && c.id !== 'else');
defineNode({
  type: 'logic.switch', name: '分成幾路', desc: '看一個值是什麼，走對應的那一條', icon: 'route', group: 'logic', keywords: 'switch 多條件 分支 分類 分流',
  // cases：[{ id 英文代號（也是輸出口）, label, op, value }]，由上往下比，第一個符合的算
  fields: [
    { id: 'value', label: '看哪個值', type: 'text', required: true, vars: true, placeholder: '{{classify.label}}' },
    { id: 'cases', label: '每一路的條件', type: 'cases', required: true, vars: true, default: [{ id: 'case1', label: '', op: 'eq', value: '' }, { id: 'case2', label: '', op: 'eq', value: '' }], hint: '由上往下比，第一個符合的算；都不符合就走「其他」。' }
  ],
  ports: (p) => [...casesOf(p).map((c) => ({ id: c.id, label: clip(caseLabel(c), 12) })), { id: 'else', label: '其他' }],
  outputs: [{ id: 'matched', name: '走了哪一路', type: 'text', sample: '工作' }, { id: 'value', name: '看的值', type: 'text', sample: '工作' }],
  summary: (p) => { const l = casesOf(p); return p.value ? `${show(p.value)}・${l.length} 路加其他` : '還沒選要看哪個值'; },
  run: async (ctx) => {
    const { value } = ctx.params, scope = { ...scopeOf(ctx) };
    // 值已經換好了，用代號帶進去比，內容裡剛好有大括號才不會又被當成變數
    const hit = casesOf(ctx.params).find((c) => testRule({ left: '{{case_left}}', op: c.op || 'eq', right: '{{case_right}}' }, { ...scope, case_left: value, case_right: c.value }));
    const matched = hit ? caseLabel(hit) : '其他'; ctx.log?.(`「${clip(toText(value), 20) || '空的'}」走「${matched}」`);
    return { $port: hit?.id || 'else', matched, value };
  }
});

// ---------- 迴圈 ----------
const MAX_ITEMS = 500;
/** 「每一筆」這次要跑的項目，超過上限的不跑 */
export const loopItems = (p) => asList(p.list).slice(0, clampNum(p.max, 50, 1, MAX_ITEMS));
defineNode({
  type: 'logic.foreach', name: '每一筆都做', desc: '清單裡的每一筆，各跑一次裡面的步驟', icon: 'repeat', group: 'logic', container: true, keywords: 'for each 迴圈 逐筆 清單 重複',
  fields: [
    { id: 'list', label: '哪一份清單', type: 'list', required: true, vars: true, hint: '裡面的步驟用 {{item}} 拿到這一筆，{{index}} 是第幾筆。' },
    { id: 'max', label: '最多幾筆', type: 'number', default: 50, min: 1, max: MAX_ITEMS, hint: '超過的這次不跑，避免一口氣做太多。' },
    { id: 'parallel', label: '同時跑幾筆', type: 'number', default: 1, min: 1, max: 5, advanced: true, hint: '一筆一筆照順序最穩；互相沒有關係時可以同時跑。' }
  ],
  outputs: [{ id: 'results', name: '每一筆的結果', type: 'list', sample: [{ text: '第一筆的結果' }, { text: '第二筆的結果' }] }, { id: 'count', name: '跑了幾筆', type: 'number', sample: 2 }],
  summary: (p) => (p.list ? `${typeof p.list === 'string' ? '前面的清單' : `${asList(p.list).length} 筆`}・最多 ${show(p.max ?? 50)} 筆` : '還沒選清單'),
  // 裡面沒有步驟時，結果就是原本的清單
  run: async ({ params }) => { const results = loopItems(params); return { results, count: results.length }; }
});
defineNode({
  type: 'logic.loop', name: '重複直到', desc: '重複做，直到條件成立或做滿次數', icon: 'refresh-cw', group: 'logic', container: true, keywords: 'loop 迴圈 重複 直到 輪詢 重試',
  fields: [
    { id: 'conditions', label: '什麼時候停', type: 'conditions', default: { op: 'and', rules: [] }, hint: '每做完一輪看一次，成立就停。不設條件就做滿次數。' },
    { id: 'max', label: '最多幾次', type: 'number', default: 5, min: 1, max: 100, required: true, hint: '一定要有上限，做滿就停。' },
    { id: 'waitSeconds', label: '每次隔幾秒', type: 'number', default: 0, min: 0, max: 3600 }
  ],
  outputs: [{ id: 'count', name: '做了幾次', type: 'number', sample: 2 }, { id: 'last', name: '最後一次的結果', type: 'json', sample: { text: '最後一次的結果' } }],
  summary: (p, { flow } = {}) => (p.conditions?.rules?.length ? `直到${clip(describeConditions(p.conditions, flow), 28)}・最多 ${show(p.max ?? 5)} 次` : `做 ${show(p.max ?? 5)} 次`),
  run: async () => ({ count: 0, last: null })
});

// ---------- 等待 ----------
const WAITS = [{ v: 'for', label: '等一段時間' }, { v: 'until', label: '等到某個時間' }, { v: 'event', label: '等某件事發生' }], MONTH = 43200;
async function untilOf(p) {
  if (p.mode === 'until') { const w = await readWhen(p.until, '時間'); if (!w) throw fail('還沒填要等到什麼時候。'); return atISO(w.date, w.time || '00:00'); }
  return addMinutes(nowISO(), clampNum(p.minutes, 10, 0, MONTH));
}
const waitText = (p) => (p.mode === 'until' ? `等到 ${show(p.until, '還沒填時間')}` : p.mode === 'event' ? `等到${p.trigger?.type ? describe(p.trigger) : '某件事發生'}` : `等 ${typeof p.minutes === 'string' && p.minutes.includes('{{') ? '一段時間' : fmtDuration(clampNum(p.minutes, 10, 0, MONTH))}`);
defineNode({
  type: 'logic.wait', name: '等一下', desc: '停一段時間、等到某個時間，或等某件事發生再繼續', icon: 'hourglass', group: 'logic', keywords: 'wait delay 延遲 等待 暫停 稍後',
  fields: [
    { id: 'mode', label: '怎麼等', type: 'select', default: 'for', options: WAITS },
    { id: 'minutes', label: '等多久', type: 'duration', default: 10, min: 0, max: MONTH, required: true, when: (p) => (p.mode || 'for') === 'for' },
    { id: 'until', label: '等到什麼時候', type: 'datetime', required: true, vars: true, when: (p) => p.mode === 'until', hint: '也可以放前面步驟的時間，或寫「明天早上八點」。已經過了就直接往下。' },
    { id: 'trigger', label: '等哪件事', type: 'trigger', required: true, when: (p) => p.mode === 'event' },
    { id: 'maxMinutes', label: '最多等多久', type: 'duration', default: 1440, min: 1, max: MONTH, when: (p) => p.mode === 'event', hint: '時間到了還沒發生，就直接往下，「等到了」會是否。' }
  ],
  outputs: [{ id: 'at', name: '繼續的時間', type: 'datetime', sample: '2026-12-24T07:10:00+08:00' }, { id: 'happened', name: '等到了', type: 'toggle', sample: true }, { id: 'data', name: '發生的事', type: 'json', sample: {} }],
  summary: waitText,
  run: async (ctx) => {
    const p = ctx.params, event = p.mode === 'event'; if (event && !p.trigger?.type) throw fail('還沒選要等哪件事。');
    const until = event ? addMinutes(nowISO(), clampNum(p.maxMinutes, 1440, 1, MONTH)) : await untilOf(p);
    if (isTrial(ctx)) { ctx.log?.(`試跑時不會真的等（正式執行時會${waitText(p)}）`); return { at: nowISO(), happened: true, data: event ? null : {} }; }
    if (Date.parse(until) <= Date.now()) { ctx.log?.('時間已經到了，直接往下'); return { at: nowISO(), happened: true, data: {} }; }
    ctx.log?.(event ? waitText(p) : `等到 ${dayTitle(until.slice(0, 10))} ${until.slice(11, 16)}（${fmtDuration(Math.max(1, diffMinutes(nowISO(), until)))}）`);
    const r = (await ctx.wait(event ? { event: p.trigger, until } : { until })) || {}, late = event && (r.timedOut || r.timeout);
    if (late) ctx.log?.('等到上限還沒發生，直接往下', 'warn');
    return { at: r.at || nowISO(), happened: !late, data: r.data ?? {} };
  }
});

// ---------- 合併、停止、別的流程 ----------
defineNode({
  type: 'logic.merge', name: '合在一起', desc: '等前面幾條路到齊，把結果合成一份', icon: 'merge', group: 'logic', merge: true, keywords: 'merge 合併 匯合 並行 到齊',
  fields: [{ id: 'mode', label: '什麼時候往下', type: 'select', default: 'all', options: [{ v: 'all', label: '每一條都到齊' }, { v: 'any', label: '有一條到了就往下' }], hint: '條件沒走到的那幾條不用等。' }],
  outputs: [{ id: 'items', name: '各條的結果', type: 'list', sample: [{ title: '讀取今日行程', text: '- 10:30 專案週會' }] }, { id: 'text', name: '合起來的文字', type: 'longtext', sample: '【讀取今日行程】\n- 10:30 專案週會' }, { id: 'count', name: '有結果的有幾條', type: 'number', sample: 1 }],
  summary: (p) => (p.mode === 'any' ? '有一條到了就往下' : '每一條都到齊才往下'),
  run: async (ctx) => { const parts = upstreamText(ctx, { rich: true }); return { items: parts.map((p) => ({ title: p.name, text: p.text, from: p.id })), text: inputText(ctx, null, { rich: true }), count: parts.length }; }
});
const ENDS = [{ v: 'completed', label: '算成功' }, { v: 'failed', label: '算失敗' }, { v: 'cancelled', label: '算取消' }];
defineNode({
  type: 'logic.stop', name: '到這裡停', desc: '結束這次執行，後面的都不做了', icon: 'circle-stop', group: 'logic', keywords: 'stop 停止 結束 中止',
  fields: [{ id: 'status', label: '這次算什麼', type: 'select', default: 'completed', options: ENDS }, { id: 'message', label: '留一句說明', type: 'text', vars: true, placeholder: '今天沒有待辦，不用整理' }],
  outputs: [{ id: 'message', name: '說明', type: 'text', sample: '今天沒有待辦，不用整理' }],
  summary: (p) => [ENDS.find((e) => e.v === (p.status || 'completed'))?.label, show(p.message)].filter(Boolean).join('・'),
  // $stop 交給引擎：整條流程到此為止，用這個狀態收尾
  run: async (ctx) => { const status = ENDS.some((e) => e.v === ctx.params.status) ? ctx.params.status : 'completed', message = toText(ctx.params.message).trim(); ctx.log?.(message || '到這裡結束', status === 'failed' ? 'error' : 'info'); return { $stop: status, message }; }
});
/** 一次執行最後交出來的東西：沒有別的步驟接在後面的那幾步 */
export function runResult(run) {
  const flow = run?.flow, ends = flow ? lastNodes(flow, null).filter((n) => run.nodes?.[n.id]?.status === 'done') : [];
  const outs = ends.map((n) => ({ name: n.name, type: n.type, out: run.nodes[n.id].output })), text = outs.map((o) => readable(o.type, o.out)).filter(Boolean).join('\n\n');
  return { output: outs.length === 1 ? outs[0].out ?? null : Object.fromEntries(ends.map((n, i) => [n.id, outs[i].out ?? null])), text };
}
defineNode({
  type: 'logic.subflow', name: '執行另一條流程', desc: '把別的自動化當成一個步驟來用', icon: 'workflow', group: 'logic', keywords: 'subflow 子流程 工作流 呼叫 巢狀',
  fields: [
    { id: 'flowId', label: '哪一條', type: 'flow', required: true },
    { id: 'data', label: '帶過去的資料', type: 'map', vars: true, hint: '那條流程用 {{trigger.名稱}} 拿得到。' },
    { id: 'wait', label: '等它做完', type: 'toggle', default: true, hint: '關掉就只負責開始，不管結果。' }
  ],
  outputs: [{ id: 'output', name: '最後的結果', type: 'json', sample: { text: '整理好了' } }, { id: 'text', name: '結果的文字', type: 'longtext', sample: '整理好了' }, { id: 'status', name: '結果狀態', type: 'text', sample: 'completed' }, { id: 'runId', name: '執行編號', type: 'text', sample: 'run_sample' }],
  perm: 'flow.run', level: 'update', summary: (p) => (p.flowId ? clip(store.peek(p.flowId)?.title || '已刪掉的流程', 20) : '還沒選流程'),
  preview: async (ctx) => { const f = targetFlow(ctx), steps = f.nodes.filter((n) => !n.off); return `會執行「${f.title}」的 ${steps.length} 個步驟：\n${bullets(steps.slice(0, 12).map((n) => n.name))}`; },
  run: async (ctx) => {
    const f = targetFlow(ctx), data = ctx.params.data || {};
    if (ctx.params.wait === false) { const run = await ctx.sub(f.id, data, { wait: false }), now = run?.peek?.() || run; ctx.log?.(`「${f.title}」已經開始，不等它做完`); return { output: null, text: '', status: now?.status || 'running', runId: now?.id || null }; }
    const run = await ctx.sub(f.id, data), done = run?.peek?.() || run;
    if (done?.status && !['completed', 'partial'].includes(done.status)) throw fail(`「${f.title}」沒有做完：${done.error?.message || '中途停下來了'}`, done.error?.code || 'tool');
    return { ...runResult(done), status: done?.status || 'completed', runId: done?.id || null };
  }
});
function targetFlow(ctx) {
  const id = ctx.params.flowId, f = store.peek(typeof id === 'object' && id ? id.id : id); if (!f || f.kind !== 'flow' || f.deletedAt) throw fail(id ? '找不到這條流程，它可能已經刪掉了。' : '還沒選要執行哪一條流程。', 'notfound');
  if (f.id === ctx.flow?.id) throw fail('不能執行自己，這樣會停不下來。要重複做請用「重複直到」。', 'invalid');
  return f;
}
