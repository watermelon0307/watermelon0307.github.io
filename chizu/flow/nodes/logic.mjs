// 條件、迴圈、等待、請你確認、錯誤處理、自訂程式。怎麼排隊與走哪一條由 runner 決定，這裡只說「這一步要做什麼」。
import { store } from '../../core/store.mjs';
import { titleOf, kindInfo, defineKind } from '../../core/registry.mjs';
import { toISO, fmtDuration } from '../../core/time.mjs';
import { effect } from '../../core/lib.mjs';
import { runSandboxed } from '../../core/sandbox.mjs';
import { defineNode, dropNode, triggerList } from '../registry.mjs';
import { testConditions, testRule, describeConditions } from '../expr.mjs';
import { asList, clampNum, clip, show, fail, toText, readWhen, atISO, inputText } from './util.mjs';

const said = (c, flow) => { const n = c?.rules?.length || 0; if (!n) return '還沒設定條件'; try { return clip(describeConditions(c, flow), 26); } catch { return `${n} 個條件`; } };

// ---------- 分支 ----------
defineNode({
  type: 'logic.if', name: '如果', desc: '條件成立走一邊，不成立走另一邊', icon: 'split', group: 'logic', keywords: '條件 判斷 分支 如果 否則 if',
  fields: [{ id: 'conditions', label: '條件', type: 'conditions', required: true }], ports: [{ id: 'true', label: '成立' }, { id: 'false', label: '不成立' }],
  outputs: [{ id: 'result', name: '成不成立', type: 'text', sample: 'true' }], summary: (p, flow) => said(p.conditions, flow),
  run: async ({ params: p, scope, log, flow }) => { const ok = testConditions(p.conditions, scope); log(`${said(p.conditions, flow)}：${ok ? '成立' : '不成立'}`); return { result: ok, $port: String(ok) }; }
});
defineNode({
  type: 'logic.switch', name: '分成幾條路', desc: '看一個值是什麼，走對應的那一條', icon: 'waypoints', group: 'logic', keywords: '分流 多條 選擇 switch 分類',
  fields: [{ id: 'value', label: '看哪個值', type: 'text', vars: true, required: true }, { id: 'cases', label: '各條路', type: 'cases', required: true, default: [{ id: 'a', label: '第一條', op: 'eq', value: '' }], hint: '由上往下比，符合第一條就走，都不符合走「其他」。' }],
  ports: (p) => [...(p.cases || []).map((c) => ({ id: c.id, label: c.label || String(c.value ?? '') || '沒有名稱' })), { id: 'else', label: '其他' }],
  outputs: [{ id: 'match', name: '走了哪一條', type: 'text', sample: '第一條' }], summary: (p) => (p.value ? `${show(p.value)}・${(p.cases || []).length + 1} 條` : '還沒選要看哪個值'),
  run: async ({ node, scope, log }) => { const p = node.params, hit = (p.cases || []).find((c) => testRule({ left: p.value, op: c.op || 'eq', right: c.value }, scope)), name = hit ? hit.label || toText(hit.value) : '其他'; log(`走「${name}」這一條`); return { match: name, $port: hit?.id || 'else' }; }
});
defineNode({
  type: 'logic.merge', name: '合併', desc: '把前面幾條路接回同一條', icon: 'git-merge', group: 'logic', keywords: '合併 會合 等待 匯集', merge: true,
  fields: [{ id: 'mode', label: '什麼時候繼續', type: 'select', default: 'all', options: [{ v: 'all', label: '全部都有結果' }, { v: 'any', label: '有一條到就繼續' }] }],
  outputs: [{ id: 'items', name: '各條路的結果', type: 'list', sample: [] }], summary: (p) => (p.mode === 'any' ? '有一條到就繼續' : '全部都有結果'),
  run: async (ctx) => ({ items: ctx.before().map((b) => b.value).filter((v) => v !== null && v !== undefined) })
});

// ---------- 迴圈 ----------
defineNode({
  type: 'logic.foreach', name: '每一筆都做', desc: '清單裡的每一筆，都跑一次裡面的步驟', icon: 'repeat', group: 'logic', container: true, keywords: '迴圈 重複 每一個 批次 foreach',
  fields: [{ id: 'list', label: '清單', type: 'list', required: true, vars: true }, { id: 'max', label: '最多做幾筆', type: 'number', default: 50, min: 1, max: 500, hint: '超過的這次先不做，會寫在紀錄裡。' }, { id: 'parallel', label: '同時做幾筆', type: 'number', default: 1, min: 1, max: 5, advanced: true }],
  outputs: [{ id: 'results', name: '每一筆的結果', type: 'list', sample: ['第一筆的結果'] }, { id: 'count', name: '做了幾筆', type: 'number', sample: 3 }, { id: 'failed', name: '失敗幾筆', type: 'number', sample: 0 }], summary: (p) => (p.list && String(p.list).length ? `最多 ${p.max || 50} 筆` : '還沒選清單'),
  run: async (ctx) => {
    const all = asList(ctx.params.list), max = clampNum(ctx.params.max, 50, 1, 500), list = all.slice(0, max), wide = clampNum(ctx.params.parallel, 1, 1, 5), results = new Array(list.length); let at = 0, failed = 0, done = 0;
    if (all.length > max) ctx.log(`有 ${all.length} 筆，這次先做前 ${max} 筆。`, 'warn');
    const worker = async () => { while (at < list.length && !ctx.signal.aborted) { const i = at++, r = await ctx.body({ item: list[i], index: i }); results[i] = r.ok ? r.value : null; if (!r.ok) failed++; ctx.progress(++done / list.length); } };
    await Promise.all(Array.from({ length: Math.min(wide, list.length) }, worker)); return { results: results.filter((v) => v !== null && v !== undefined), count: done, failed };
  }
});
defineNode({
  type: 'logic.loop', name: '重複直到', desc: '條件成立就再做一次，不成立就往下走', icon: 'refresh-cw', group: 'logic', container: true, keywords: '迴圈 重試 直到 while 輪詢',
  fields: [{ id: 'conditions', label: '什麼時候再做一次', type: 'conditions', required: true, hint: '每做完一次就看一次。可以用裡面步驟的結果。' }, { id: 'max', label: '最多做幾次', type: 'number', default: 10, min: 1, max: 100 }, { id: 'waitSeconds', label: '每次隔幾秒', type: 'number', default: 0, min: 0, max: 3600, advanced: true }],
  outputs: [{ id: 'count', name: '做了幾次', type: 'number', sample: 3 }, { id: 'last', name: '最後一次的結果', type: 'json', sample: null }], summary: (p, flow) => `${said(p.conditions, flow)}・最多 ${p.max || 10} 次`,
  run: async (ctx) => { const max = clampNum(ctx.params.max, 10, 1, 100), gap = clampNum(ctx.params.waitSeconds, 0, 0, 3600); let count = 0, last = null; for (;;) { const r = await ctx.body({ item: last, index: count }); count++; if (r.ok) last = r.value; ctx.progress(count / max); if (ctx.signal.aborted || !testConditions(ctx.params.conditions, { ...r.scope, item: last, index: count })) break; if (count >= max) { ctx.log(`做了 ${max} 次還沒達到條件，先往下走。`, 'warn'); break; } if (gap) await ctx.wait({ until: toISO(new Date(Date.now() + gap * 1000)) }); } return { count, last }; }
});

// ---------- 等待、停止、另一條流程 ----------
const WAITS = [{ v: 'for', label: '等一段時間' }, { v: 'until', label: '等到某個時間' }, { v: 'event', label: '等某件事發生' }], EVENTS = ['note.created', 'note.updated', 'task.created', 'task.done', 'file.added', 'record.changed', 'flow.done'];
defineNode({
  type: 'logic.wait', name: '等待', desc: '等一段時間、等到幾點，或等某件事發生', icon: 'hourglass', group: 'logic', keywords: '等待 延遲 暫停 之後 直到',
  fields: [{ id: 'mode', label: '怎麼等', type: 'select', default: 'for', options: WAITS }, { id: 'minutes', label: '多久', type: 'duration', default: 10, required: true, when: (p) => (p.mode || 'for') === 'for' }, { id: 'until', label: '等到', type: 'text', vars: true, required: true, placeholder: '明天早上八點、18:00', when: (p) => p.mode === 'until' }, { id: 'event', label: '等什麼事', type: 'select', default: 'task.done', options: () => EVENTS.map((v) => ({ v, label: triggerList().find((t) => t.type === v)?.name || v })), when: (p) => p.mode === 'event' }, { id: 'maxMinutes', label: '最多等多久', type: 'duration', default: 1440, when: (p) => p.mode === 'event', hint: '時間到了還沒發生，就照樣往下走。' }],
  outputs: [{ id: 'at', name: '繼續的時間', type: 'datetime', sample: '2026-12-24T07:10:00+08:00' }, { id: 'data', name: '發生的事', type: 'json', sample: null }, { id: 'timeout', name: '是不是等到時間到', type: 'text', sample: 'false' }], summary: (p) => ((p.mode || 'for') === 'for' ? fmtDuration(Number(p.minutes) || 0) : p.mode === 'until' ? `到 ${show(p.until, '？')}` : triggerList().find((t) => t.type === p.event)?.name || '等某件事'),
  run: async (ctx) => { const p = ctx.params, mode = p.mode || 'for'; if (mode === 'event') { const r = await ctx.wait({ event: { type: p.event }, until: toISO(new Date(Date.now() + clampNum(p.maxMinutes, 1440, 1, 43200) * 60000)) }); return { at: r.at, data: r.data ?? null, timeout: !!r.timeout }; } let until; if (mode === 'until') { const w = await readWhen(p.until, '時間'); until = atISO(w.date, w.time || '00:00'); if (/^\s*\d{1,2}:\d{2}\s*$/.test(String(p.until)) && Date.parse(until) < Date.now()) until = toISO(new Date(Date.parse(until) + 86400000)); } else until = toISO(new Date(Date.now() + Math.max(0, Number(p.minutes) || 0) * 60000)); const r = await ctx.wait({ until }); return { at: r.at, data: null, timeout: false }; }
});
defineNode({
  type: 'logic.stop', name: '停在這裡', desc: '到這裡就結束，後面都不做', icon: 'octagon-x', group: 'logic', keywords: '停止 結束 中斷 提早', ports: [{ id: 'out', label: '' }],
  fields: [{ id: 'status', label: '當成', type: 'select', default: 'completed', options: [{ v: 'completed', label: '成功' }, { v: 'failed', label: '失敗' }, { v: 'cancelled', label: '取消' }] }, { id: 'message', label: '原因', type: 'text', vars: true, placeholder: '今天沒有要做的事' }],
  outputs: [], summary: (p) => show(p.message, '結束這次執行'), run: async (ctx) => { ctx.stop(ctx.params.status || 'completed', toText(ctx.params.message)); return {}; }
});
defineNode({
  type: 'logic.subflow', name: '執行另一條流程', desc: '把資料交給另一條自動化，等它做完', icon: 'workflow', group: 'logic', level: 'update', keywords: '子流程 呼叫 重複使用 串接',
  fields: [{ id: 'flowId', label: '哪一條', type: 'flow', required: true }, { id: 'data', label: '交給它的資料', type: 'map', vars: true, hint: '那條流程用 {{trigger.名稱}} 拿得到。' }, { id: 'wait', label: '等它做完', type: 'toggle', default: true }],
  outputs: [{ id: 'output', name: '它的結果', type: 'json', sample: null }, { id: 'status', name: '狀態', type: 'text', sample: 'completed' }, { id: 'runId', name: '執行編號', type: 'text', sample: 'run_sample' }],
  perm: 'flow.run', summary: (p) => (p.flowId ? clip(titleOf(store.peek(p.flowId)) || '已刪掉的流程', 18) : '還沒選流程'), preview: async ({ params: p }) => `會執行「${titleOf(store.peek(p.flowId)) || '另一條流程'}」。`,
  run: async (ctx) => { const r = await ctx.sub(ctx.params.flowId, ctx.params.data || {}, { wait: ctx.params.wait !== false }); if (r.failed) throw fail(`「${titleOf(store.peek(ctx.params.flowId))}」沒有成功：${r.error || '看它的執行紀錄'}`, 'subflow'); return { output: r.output, status: r.status, runId: r.id }; }
});

// ---------- 請你確認 ----------
defineNode({
  type: 'user.approval', name: '請我確認', desc: '停下來給你看，按了才繼續', icon: 'shield-check', group: 'approval', keywords: '確認 審核 同意 簽核 人工', pause: true,
  fields: [{ id: 'title', label: '問什麼', type: 'text', vars: true, required: true, default: '這樣可以嗎？' }, { id: 'show', label: '給你看的內容', type: 'longtext', vars: true, hint: '不填就顯示前一步的結果。' }, { id: 'allowEdit', label: '可以當場修改', type: 'toggle', default: true }, { id: 'timeoutMinutes', label: '多久沒回就算了', type: 'duration', default: 1440, advanced: true }, { id: 'onTimeout', label: '沒回的時候', type: 'select', default: 'stop', options: [{ v: 'stop', label: '停下來' }, { v: 'skip', label: '當成不同意' }], advanced: true }],
  ports: [{ id: 'approved', label: '同意' }, { id: 'rejected', label: '不同意' }], outputs: [{ id: 'value', name: '確認後的內容', type: 'longtext', sample: '看過、改好的內容' }, { id: 'note', name: '你寫的話', type: 'text', sample: '' }], summary: (p) => show(p.title, '這樣可以嗎？'),
  run: async (ctx) => { const p = ctx.params, value = inputText(ctx, p.show), r = await ctx.approve({ kind: 'approval', title: toText(p.title) || '這樣可以嗎？', show: value, edit: p.allowEdit !== false, minutes: clampNum(p.timeoutMinutes, 1440, 1, 43200) }); if (r.timeout && p.onTimeout !== 'skip') throw fail('等太久沒有回覆，先停在這裡。', 'approval_timeout'); return { value: r.value ?? value, note: r.note || '', $port: r.ok ? 'approved' : 'rejected' }; }
});
defineNode({
  type: 'user.input', name: '請我填資料', desc: '停下來讓你填幾個欄位', icon: 'text-cursor-input', group: 'approval', keywords: '輸入 表單 填寫 詢問', pause: true,
  fields: [{ id: 'title', label: '問什麼', type: 'text', vars: true, required: true, default: '幫我填一下' }, { id: 'fields', label: '要填哪些', type: 'formfields', required: true, default: [{ id: 'answer', label: '內容', type: 'text' }] }],
  outputs: (p) => [{ id: 'values', name: '填好的資料', type: 'json', sample: {} }, ...(p.fields || []).map((f) => ({ id: f.id, name: f.label || f.id, type: f.type === 'number' ? 'number' : 'text', sample: '' }))], summary: (p) => `${(p.fields || []).length} 個欄位`,
  run: async (ctx) => { const p = ctx.params, r = await ctx.approve({ kind: 'input', title: toText(p.title) || '幫我填一下', fields: p.fields || [], minutes: 1440 }); if (!r.ok) throw fail(r.timeout ? '等太久沒有回覆，先停在這裡。' : '你選擇不填，先停在這裡。', 'approval_timeout'); return { ...r.value, values: r.value || {} }; }
});

// ---------- 出錯的時候 ----------
defineNode({
  type: 'error.catch', name: '出錯時', desc: '接在某一步的「出錯」口，拿到錯在哪裡', icon: 'triangle-alert', group: 'error', keywords: '錯誤 失敗 例外 補救',
  outputs: [{ id: 'message', name: '發生什麼', type: 'text', sample: '對方太久沒有回應' }, { id: 'node', name: '哪一步', type: 'text', sample: '備份' }, { id: 'code', name: '代號', type: 'text', sample: 'timeout' }], summary: () => '拿到錯在哪裡',
  run: async (ctx) => { const e = ctx.failure(); return { message: e?.message || '', node: e?.name || '', code: e?.code || '' }; }
});
defineNode({
  type: 'error.undo', name: '撤銷這次改過的', desc: '把這次執行已經改的東西改回去', icon: 'undo-2', group: 'error', level: 'update', keywords: '撤銷 復原 補償 回滾',
  outputs: [{ id: 'undone', name: '改回幾處', type: 'number', sample: 2 }], perm: 'flow.undo', summary: () => '可以撤銷的都改回去', preview: async () => '會把這次執行已經改的東西改回去。',
  run: async (ctx) => { const r = await ctx.rollback(); if (r.kept.length) ctx.log(`有 ${r.kept.length} 步收不回來：${r.kept.join('、')}`, 'warn'); return { undone: r.undone }; }
});

// ---------- 自訂程式 ----------
const CODE = '// input 是上面填的內容，回傳的東西就是這一步的結果\nreturn input;';
async function runCode(ctx, code, input, seconds, api) { const r = await runSandboxed(code, { input, timeout: clampNum(seconds, 5, 1, 60) * 1000, api, signal: ctx.signal }); for (const l of (r.logs || []).slice(0, 50)) ctx.log(typeof l === 'string' ? l : l.text || (l.args || []).map(toText).join(' '), l.level === 'error' ? 'error' : l.level === 'warn' ? 'warn' : 'info'); if (!r.ok) throw fail(`${r.error?.line ? `第 ${r.error.line} 行：` : ''}${r.error?.message || '程式沒有跑完'}`, r.error?.kind === 'timeout' ? 'timeout' : 'code'); return r.value; }
defineNode({
  type: 'code.js', name: '執行程式', desc: '用 JavaScript 自己處理資料，在隔離的環境裡跑', icon: 'code-xml', group: 'code', keywords: 'javascript 程式 腳本 自訂 函式',
  fields: [{ id: 'input', label: '交給程式的資料', type: 'json', vars: true, hint: '程式裡用 input 拿到。不填就是前一步的結果。' }, { id: 'code', label: '程式', type: 'code', required: true, default: CODE }, { id: 'timeoutSeconds', label: '最多跑幾秒', type: 'number', default: 5, min: 1, max: 60, advanced: true }],
  outputs: [{ id: 'result', name: '回傳的結果', type: 'json', sample: null }, { id: 'text', name: '結果文字', type: 'longtext', sample: '' }], perm: 'code.run', summary: (p) => { const n = String(p.code || '').split('\n').filter((l) => l.trim() && !/^\s*\/\//.test(l)).length; return n ? `${n} 行` : '還沒寫程式'; },
  run: async (ctx) => { const p = ctx.params, b = ctx.before(), input = p.input === undefined || p.input === null || p.input === '' ? (b.length > 1 ? Object.fromEntries(b.map((x) => [x.id, x.output])) : b[0]?.value ?? null) : p.input, v = await runCode(ctx, p.code, input, p.timeoutSeconds); return { result: v ?? null, text: v === undefined || v === null ? '' : toText(v) }; }
});

// 自訂節點工坊做的：存成 kind 'flownode'，改了就重新登錄。程式同樣在隔離環境裡，碰不到資料
defineKind({ kind: 'flownode', name: '自訂步驟', icon: 'blocks', color: 'gray', linkable: false, shared: true, route: (o) => '#/flow/nodes/' + o.id, sub: (o) => o.desc || '', text: (o) => [o.title, o.desc].filter(Boolean).join('\n'), defaults: { desc: '', fields: [], outputs: [{ id: 'result', name: '結果', type: 'json' }], code: CODE, timeoutSeconds: 10, on: true } });
const own = new Set();
effect(() => {
  const list = store.all('flownode').filter((o) => o.on !== false), now = new Set(list.map((o) => 'custom.' + o.id)); for (const t of own) if (!now.has(t)) { dropNode(t); own.delete(t); }
  for (const o of list) { own.add('custom.' + o.id); defineNode({
    type: 'custom.' + o.id, name: titleOf(o), desc: o.desc || '自己做的步驟', icon: o.icon || kindInfo('flownode').icon, group: 'code', keywords: '自訂 ' + (o.keywords || ''), custom: o.id, fields: (o.fields || []).map((f) => ({ vars: true, ...f })), outputs: o.outputs?.length ? o.outputs : [{ id: 'result', name: '結果', type: 'json' }], perm: 'code.run', summary: (p) => { const f = (o.fields || [])[0]; return f ? show(p[f.id], f.label) : '自訂步驟'; },
    run: async (ctx) => { const v = await runCode(ctx, o.code, ctx.params, o.timeoutSeconds), outs = o.outputs?.length ? o.outputs : [{ id: 'result' }]; return v && typeof v === 'object' && !Array.isArray(v) && outs.some((x) => x.id in v) ? v : { [outs[0].id]: v ?? null }; }
  }); }
});
