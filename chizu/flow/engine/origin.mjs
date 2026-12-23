// 這個改動是誰造成的？流程改了筆記，又因為「筆記更新」觸發自己，就會停不下來，所以要能往回追。
// 每次執行都有一條來歷 chain：[最早的流程, …, 自己]。改動記得來歷，來歷裡已經有的流程不會再被它觸發。
import { hear, tell, tabId } from './tabs.mjs';

const KEEP = 20000, marks = new Map(), working = new Map();                          // 物件或改動編號 → { chain, at }
/** 記下這些物件（或改動編號）是這條來歷造成的；別的分頁也要知道 */
export function markOrigin(ids, chain, quiet = false) {
  const list = [].concat(ids).filter(Boolean); if (!list.length || !chain?.length) return;
  for (const id of list) marks.set(id, { chain, at: Date.now() });
  if (marks.size > 2000) for (const [id, m] of marks) if (Date.now() - m.at > KEEP) marks.delete(id);
  if (!quiet) tell('origin', { ids: list, chain });
}
hear('origin', ({ ids, chain }) => markOrigin(ids, chain, true));
const fresh = (id) => { const m = marks.get(id); return m && Date.now() - m.at < KEEP ? m.chain : null; };

/**
 * 正在用工具改資料的步驟（助手、小隊、芝芝的工具）：做完才知道哪些改動是它造成的，
 * 所以做完之前，觸發器先不要判斷這段時間的改動（見 listen.mjs）。回傳結束用的函式。
 */
export function startWork(key, chain) {
  const id = `${tabId}/${key}`; working.set(id, { chain, at: Date.now() }); tell('work', { id, chain });
  return () => { working.delete(id); tell('work', { id }); };
}
hear('work', ({ id, chain }) => { if (chain) working.set(id, { chain, at: Date.now() }); else working.delete(id); });
/** 有沒有步驟還在改資料。別頁如果當掉就不會說它做完了，超過十分鐘不再等 */
export const busyWork = () => [...working.values()].some((w) => Date.now() - w.at < 600000);
/** 一個物件的改動來自哪裡 → chain，使用者自己改的是空的 */
export function originOf(object, event = {}) {
  const ref = object?.flowRef, own = ref?.flow && ref.v === object.version ? fresh(ref.run) || [ref.flow] : null;
  return own || fresh(event.id) || fresh(object?.id) || (event.source === 'flow' ? [...new Set([...working.values()].flatMap((w) => w.chain))] : []);
}
