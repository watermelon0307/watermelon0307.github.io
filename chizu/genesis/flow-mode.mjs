// 應用自己的流程，打開之後是直接做，還是先問過人。安裝時和編輯器的流程頁看的是同一份。
//   每一步都只是看、算、告訴自己、記進這個應用自己的資料、加待辦和日程 → 直接做
//   會送到外面、花額度、刪東西、改到別的資料，或認不得的步驟 → 先給人看過再動手
// 只認這張表，不看步驟自己說的等級：安裝時步驟的定義不一定載入了，認不得就當作要問。
const CALM = new Set([
  'data.query', 'data.filter', 'data.sort', 'data.dedupe', 'data.merge', 'data.transform', 'data.aggregate', 'data.set', 'calc.formula',
  'calendar.get_events', 'calendar.free_slots', 'tasks.get_pending', 'tasks.done', 'notes.search', 'notes.get', 'habits.today', 'cards.due', 'focus.stats', 'people.birthdays', 'tool.app_query',
  'logic.if', 'logic.switch', 'logic.foreach', 'logic.loop', 'logic.wait', 'logic.merge', 'logic.stop', 'error.catch', 'user.approval', 'user.input',
  'notification.send', 'task.create', 'event.create', 'tool.new_file_folder'
]);
const WHY = [[/^(?:ai\.|image\.describe|audio\.transcribe)/, '會用到 AI 額度'], [/^(?:mail|service|http|rss|weather|mcp)\./, '會連到外面'], [/^record\.save$/, '會改到別的資料庫'], [/^code\./, '會執行自訂程式']];
const calm = (step, mine) => (step.type === 'record.save' ? mine.has(step.params?.collectionId) : CALM.has(step.type));

/** 要先給人看過的那幾步：[{ id, name, why }]。own 是這個應用自己的資料庫編號（規格裡是 table:代號） */
export function stepsToAsk(flow, own = []) {
  const mine = new Set(own), out = [];
  for (const n of flow.nodes || []) { if (n.off) continue; const x = [n, n.onError?.fallback].find((s) => s?.type && !calm(s, mine)); if (x) out.push({ id: n.id, name: n.name || x.name || '這一步', why: WHY.find(([re]) => re.test(x.type))?.[1] || '會動到別的東西' }); }
  return out;
}
/** 裝好時用哪一種。作者寫了要先問、只給草稿、手動的，照他寫的；寫「完全自動」不一定算數，要每一步都夠單純 */
export function modeFor(flow, own, said) { return said && said !== 'auto' ? said : stepsToAsk(flow, own).length ? 'approval' : 'auto'; }
/** 每次都問、其實不用問，而且還沒有人挑過的（以前裝的應用都是這樣） */
export const asksForNothing = (flow, own) => flow.executionMode === 'approval' && !flow.modeSet && !stepsToAsk(flow, own).length;
