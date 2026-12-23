// 一次執行「現在怎麼樣」的說法。執行面板、浮窗、快捷面板共用：同一件事在哪裡看都是同一句話、同一個表情。
import { ended } from './live.mjs';
import { doingNow } from './timeline.mjs';

export const MOOD = { completed: 'happy', partial: 'happy', failed: 'sad', timed_out: 'sad', approval: 'wait', paused: 'sleep', cancelled: 'idle', rolled_back: 'idle' };
export const nodeAt = (run, key) => run.flow.nodes.find((n) => n.id === key.slice(key.lastIndexOf('.') + 1));
/** 最外層做好了幾步、總共幾步 → [做好, 全部] */
export function doneCount(run) { const top = (run.flow?.nodes || []).filter((n) => !n.parent && !n.off); return [top.filter((n) => ['done', 'skipped', 'failed'].includes(run.nodes[n.id]?.status)).length, top.length]; }
export function headline(run) {
  if (run.status === 'completed') return run.mode === 'draft' ? '預覽好了，沒有動到任何資料' : '都做好了';
  if (run.status === 'partial') return '大部分做好了，有幾步沒有成功';
  if (run.status === 'failed') return '沒有做完';
  if (run.status === 'timed_out') return '超過時間上限，停下來了';
  if (run.status === 'cancelled') return '你停止了這次執行';
  if (run.status === 'rolled_back') return '這次的變更已經撤銷';
  return ended(run) ? '' : doingNow(run);
}
