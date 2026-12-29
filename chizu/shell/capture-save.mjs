import { store } from '../core/store.mjs';
import { runTool } from '../core/registry.mjs';
import { fillPlan } from '../ai/rules.mjs';
import { me } from '../core/account.mjs';

export async function savePlans(result, picks, omitted, active) {
  const done = new Set(), receipts = [], grouped = new Map();
  for (const [i,p] of result.plans.entries()) {
    const line = p.line ?? 0;
    if (omitted.includes(line)) continue;
    if (!grouped.has(line)) grouped.set(line, []);
    grouped.get(line).push([i, p]);
  }
  let error;
  for (const [line, plans] of grouped) {
    const current = [];
    try {
      for (const [i,p] of plans) {
        if (active.signal.aborted || active.owner !== me.peek().id) throw Error('已停止');
        if (p.tool.module === 'ledger') throw Error('請先核對收支。');
        const args = fillPlan(p, k => picks[i + k.field]);
        current.push(await runTool(p.tool.name, args, { source: 'user', signal: active.signal }));
      }
      receipts.push(...current);
      done.add(line);
    } catch (e) {
      // 一行可能同時包含兩個動作。這一行沒有完成時，撤回本行的前半部，避免重試時重複建立。
      for (const r of current.reverse()) if (r.undoId) store.undoStep(r.undoId);
      error = e;
      break;
    }
  }
  const last = receipts.at(-1), count = receipts.length;
  const message = count > 1 ? `已建立 ${count} 項` : last?.message;
  const undo = count > 1 ? store.joinRecent(message, receipts.map(r => r.undoId)) : last?.undoId;
  const remaining = result.lines?.filter((_, i) => !done.has(i)).join('\n');
  return { error, count, message, undo, remaining, open: last?.open };
}
