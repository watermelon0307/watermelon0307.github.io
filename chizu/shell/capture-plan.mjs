// 快速建立只執行清楚的新增動作。原文按行保留，收支永遠走錢包的核對流程。
import { loadDraft as loadCalendarDraft } from '../modules/calendar/draft-loader.mjs';
import { tools, quicks, quickList, isOn } from '../core/registry.mjs';
import { aiReady } from '../ai/providers.mjs';
import { plan, commandLines, blockedWriting, checkEntry, MAX_LINES } from '../ai/rules.mjs';
import { scheduleLabel, itemText, alreadyDone } from '../ai/writing.mjs';
import { booting } from './state.mjs';
export { previewArgs } from '../ai/rules.mjs';
export { PlanQuestion, questionHint } from './plan-question.mjs';

const ASKS = /[？?]\s*$|^(請|幫我|幫忙|麻煩|可以|能不能|怎麼|如何|為什麼|告訴我|說明|解釋|翻譯|整理|總結|摘要|推薦|建議|陪我)|^寫一(封|篇|段|首|份)/;
const first = t => t.split('\n')[0].trim().slice(0, 80);
const wait = (reason, at = null) => ({ at, plans: [], waiting: true, reason });
const visible = q => q && (!q.module || isOn(q.module));
const confident = p => p.tool.perm === 'create' && p.score >= 0.6;
const belongs = (q, p) => q?.review?.tools.includes(p.tool.name);
const selected = plans => {
  const list = quickList();
  const ids = new Set(plans.map(p => list.find(q => q.tool === p.tool.name)?.id));
  return ids.size === 1 ? [...ids][0] || null : null;
};

async function asOne(q, text, ctx, files) {
  if (!visible(q)) return wait('請先在應用中心開啟這個工具。');
  const tool = tools.get(q.tool);
  if (!tool) return q.run ? { at: q.id, plans: [] } : wait('這個工具尚未就緒。');
  if (q.id === 'task' || q.id === 'event') {
    const { readItemsAs } = await loadCalendarDraft();
    const rows = readItemsAs(q.id, scheduleLabel(text)?.text || itemText(text), ctx);
    return { at: q.id, plans: rows.map(({ args, ask }) => ({ tool, args, ask, text, line: 0 })) };
  }
  const args = await q.args?.(text, { ...ctx, files }) || tool.take?.({ content: text }) || { title: first(text) };
  return { at: q.id, plans: [{ tool, args, text, line: 0 }] };
}

async function review(q, plans, excerpt, date, stated) {
  if (!visible(q) || !q.review) return wait('請先在應用中心開啟起司錢包。');
  const preview = stated ? await q.review.preview?.([], { text: excerpt, date })
    : plans.length && !plans.some(p => p.ask?.length) ? await q.review.preview?.(plans) : null;
  return { at: q.id, plans, review: q.review, preview, excerpt };
}

// 明確指定待辦或日程時逐行轉換。單次只收標題的工具不能悄悄捨棄後面幾行。
async function manual(q, lines, make, ctx) {
  if (q.id !== 'task' && q.id !== 'event') {
    if (make.every(p => p.tool.name === q.tool) && new Set(make.map(p => p.line)).size === lines.length)
      return { at: q.id, lines, plans: make };
    return wait('這個工具一次只能建立一項。請分開輸入或選擇筆記保存全文。', q.id);
  }
  const plans = [];
  for (const [line, text] of lines.entries()) {
    if (text.includes('\n')) return wait('請保留書寫內容，或分開輸入。', q.id);
    if (alreadyDone(text)) continue;
    const matches = make.filter(p => p.line === line);
    if (matches.length && matches.every(p => p.tool.name === q.tool)) plans.push(...matches);
    else {
      const one = await asOne(q, text, ctx, []);
      if (one.waiting) return one;
      plans.push(...one.plans.map(p => ({ ...p, line })));
    }
  }
  if (!plans.length) return wait('這些項目已勾選完成。請取消原文的勾選，再建立待辦或日程。', q.id);
  const rest = lines.filter(alreadyDone);
  return { at: q.id, lines, plans, rest, count: lines.length - rest.length };
}

async function multiple(lines, q, ctx) {
  if (booting.peek()) return wait();
  if (lines.length > MAX_LINES) return wait(`一次可整理 ${MAX_LINES} 行。請分批輸入，或選擇筆記保存全文。`, q?.id);
  const source = lines.join('\n');
  const all = await plan(source, ctx), make = all.filter(confident);
  if (ctx.signal?.aborted) return wait();
  if (q && !q.review) return manual(q, lines, make, ctx);

  // 有退款、轉帳、單獨一行的合計時，通用規則可能只找到普通收支。
  // 復用錢包本身的辨識，核對時帶入原句與合計，不把合計算成一筆新交易。
  const target = q || quicks.get('ledger'), money = new Set(), totals = new Set();
  const entries = await Promise.all(lines.map(line => checkEntry(line)));
  const problem = entries.find(e => e?.reason);
  if (problem) return wait(problem.reason, q?.id);
  for (const p of make) if (belongs(target, p)) money.add(p.line);
  entries.forEach((e, n) => { if (e?.review) money.add(n); });
  if (money.size || q?.review) {
    const [{ standaloneTotal }, { base }] = await Promise.all([
      import('../modules/ledger/entry-total.mjs'), import('../modules/ledger/data.mjs')
    ]);
    const currency = base();
    lines.forEach((line, n) => { if (!alreadyDone(line) && standaloneTotal(itemText(line), currency)) totals.add(n); });
    for (const n of totals) money.add(n);
  }
  const covered = new Set([...money, ...make.map(p => p.line)]);
  const rest = lines.filter((_, i) => !covered.has(i));
  if (money.size) {
    const outside = make.filter(p => !belongs(target, p));
    if (outside.some(p => money.has(p.line) && !totals.has(p.line) && !entries[p.line]?.review))
      return wait('同一行有不同類型的事項，請分行輸入。');
    const excerpt = lines.filter((_, i) => money.has(i)).map(itemText).join('\n');
    const remaining = lines.filter((_, i) => !money.has(i)).join('\n');
    const entry = await checkEntry(excerpt);
    if (entry?.reason) return wait(entry.reason);
    const plans = make.filter(p => belongs(target, p));
    const result = await review(target, entry?.review ? [] : plans, excerpt, ctx.date, entry?.stated);
    const later = outside.filter(p => !money.has(p.line));
    return { ...result, remaining, later, rest, lines, count: money.size };
  }
  if (q?.review) return review(q, [], source, ctx.date);
  if (!make.length) return wait('還沒有辨識到可建立的項目。可在每行加上「待辦」或「日程」，也可以選擇筆記保存全文。');
  return { at: selected(make), plans: make, lines, rest, count: covered.size };
}

export async function read(text, as, { date, files = [], signal } = {}) {
  const ctx = { ...(date && { date }), signal };
  const q = quicks.get(as);
  if (as !== 'auto' && !visible(q)) return wait('請先在應用中心開啟這個工具。', as);
  if (files.length || q?.plain || q && !q.tool)
    return asOne(!files.length || q?.files ? q : quicks.get('inbox'), text, ctx, files);
  const lines = commandLines(text);
  if (!q && lines.length > 1 && booting.peek()) return wait();
  const disabled = !q && blockedWriting(text);
  if (disabled) return wait(disabled === '備忘錄' ? '請從餘溫開啟備忘錄，或選擇筆記保存全文。' : '請先在應用中心開啟' + disabled + '。');
  if (lines.length > 1) return multiple(lines, q, ctx);
  if ((!q || q.id === 'event' || q.id === 'task') && alreadyDone(text))
    return wait('這個項目已勾選完成。請先取消原文的勾選，或選擇筆記保存全文。', q?.id);
  const entry = (!q || q.review) && await checkEntry(text);
  if (entry?.reason) return wait(entry.reason, q?.id);
  if (entry?.review) return review(quicks.get(entry.at), [], text, date, entry.stated);
  const all = await plan(text, ctx), make = all.filter(confident);
  const target = q || quickList().find(x => make.some(p => belongs(x, p)));
  if (target?.review) {
    if (make.some(p => belongs(target, p)) && make.some(p => !belongs(target, p))) return wait('請把收支和其他事項分行輸入。');
    return review(target, make.filter(p => belongs(target, p)), text, date);
  }
  if (q) return make.length && make.every(p => p.tool.name === q.tool) ? { at: q.id, plans: make } : asOne(q, text, ctx, files);
  if (make.length) return { at: selected(make), plans: make };
  if (booting.peek()) return wait();
  return all.some(p => p.score >= 0.7) || !quicks.has('inbox') || ASKS.test(text) && aiReady('chat')
    ? { at: 'ai', plans: [] } : asOne(quicks.get('inbox'), text, ctx, files);
}
