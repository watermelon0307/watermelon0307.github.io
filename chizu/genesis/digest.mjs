// 沒有模型時的整理：從原文挑出標題、重點、待辦和問題。只挑原文裡真的有的句子，不自己編。
import { store } from '../core/store.mjs';
import { kindInfo, canShareWithAI } from '../core/registry.mjs';
import { summarize } from '../text/summary.mjs';
import { extractTasks } from '../text/tasks.mjs';
import { nowISO } from '../core/time.mjs';

const bare = (s) => s.replace(/^[\s#>*・•\-–—]+|^\s*\d+[.、)]\s*|\*\*|[\s*]+$/g, '').trim(), once = (l) => [...new Set(l)];
const cut = (s, n) => ([...s].length > n ? [...s].slice(0, n).join('') + '…' : s);
/** 筆記的全文 → { text, local }。上鎖的、刪掉的不讀；local：使用者設定成不給模型看，只能在這台裝置上整理 */
export function noteText(id) { const o = store.peek(id); if (!o || o.deletedAt) throw new Error('找不到這則筆記，可能被刪掉了。'); if (o.secret || store.veiled(o)) throw new Error('這則筆記上了鎖，不會拿出來整理。'); return { text: String(kindInfo(o.kind).text(o) || o.title || '').trim(), local: !canShareWithAI(o) }; }
/** 一段文字 → { text, title, points, todos, asks }。短的只挑兩三句，不然跟原文一樣長；問句另外放 */
export function digest(input) {
  const text = String(input ?? '').trim(), lines = text.split(/\n+/).map(bare).filter(Boolean), whole = text.match(/[^。！？!?\n]+[。！？!?]?/g)?.map(bare).filter((s) => [...s].length > 3) || [], few = Math.min(5, Math.max(2, Math.ceil(whole.length / 2))), sum = summarize(text, { mode: 'points', max: few + 2 }), told = sum.points.filter((p) => !/[？?]$/.test(p)).slice(0, few);
  return { text, title: cut((lines[0] || '').split(/[。！!？?；;]/)[0].replace(/[，,：:]$/, ''), 24), points: told.length ? told : whole.slice(0, 3), todos: once(extractTasks(text, { now: nowISO() }).map((t) => t.title)).slice(0, 8), asks: once(whole.filter((s) => /[？?]$/.test(s))).slice(0, 6) };
}
