// Keep this boundary small. Never copy the TRPG party, timeline, original
// module, hidden clues or conversations into a workflow or a tool context.
import { check } from './graph.mjs'
export function trpgSaves(storage = localStorage) {
  const raw = storage.getItem('warmth.trpg.saves')
  if (!raw) return []
  let rows
  try {
    rows = JSON.parse(raw)
  } catch {
    throw Error('跑團存檔格式異常')
  }
  check(Array.isArray(rows), '無法讀取跑團存檔')
  return rows
    .filter((s) => typeof s?.id === 'string' && s.id && s.id.length <= 128 && typeof s.title === 'string')
    .map((s) => ({
      id: s.id,
      title: s.title.slice(0, 160),
      visited: Array.isArray(s.visited) ? s.visited.length : 0,
      clues: Array.isArray(s.clues) ? s.clues.length : 0,
      finished: !!s.ended,
      updated: Number.isSafeInteger(s.updated) ? s.updated : null,
    }))
}
export function gameSelection(graph, save, storage = localStorage) {
  check(
    !graph.character &&
      graph.nodes.every(
        (n) =>
          ![
            'memory',
            'remember',
            'world',
            'calendar',
            'academy',
            'plans',
            'theme',
            'vocabulary',
            'agendaFile',
            'character',
            'draft',
            'sendDevice',
            'mcp',
            'resource',
            'prompt',
            'model',
            'planner',
          ].includes(n.type),
      ),
    '跑團進度限獨立的本機流程使用',
  )
  check(save && graph.nodes.every((n) => n.type !== 'game' || n.config.save === save), '請指定單一跑團存檔')
  const found = trpgSaves(storage).filter((s) => s.id === save)
  check(found.length === 1, '找不到唯一的跑團存檔，請重新選擇')
  const { id, ...summary } = found[0]
  return summary
}
// A graph cannot save or publish a post. Only the local results panel may
// explicitly hand a previewed, non-empty draft to the normal composer.
export async function saveAngelDraft(output, host, ask, isCurrent) {
  check(output?.kind === 'angel.draft' && typeof output.text === 'string', '無效的貼文草稿')
  const text = output.text.trim()
  check(text.length && text.length <= 500, '草稿長度需為 1–500 字元')
  check(host?.draftStore && host?.draftOwner && isCurrent(), '請在原本的餘溫帳號開啟')
  const user = host.draftOwner()
  const store = host.draftStore('angel', 500)
  await store.ready
  const available = () => {
    check(isCurrent() && host.draftOwner() === user, '帳號已切換')
    check(!store.get('compose'), 'ANGEL.NET 已有草稿，請先處理後再試')
  }
  available()
  if (!ask('將下列內容存到本機 ANGEL.NET 草稿？不會自動發布。\n\n' + text)) return false
  available()
  check(store.saveNow('compose', text) && store.get('compose') === text, '無法確認草稿儲存，請查看 ANGEL.NET')
  return true
}
