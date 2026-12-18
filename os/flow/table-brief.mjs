import { check, validateArchives, safeData } from './graph.mjs'

export const views = { recap: '依序整理', compare: '找出新段落', prepare: '下次開團清單' }
export const ruleTitles = { none: '不附規則', warmth: '餘溫 · 2d6', beacon: '燈塔 · d20' }
const requireFresh = '收藏已改變或移至回收站，請重新挑選'
const encode = new TextEncoder()
async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', encode.encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('')
}
const comparable = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
export function archiveFailure(e) {
  const labels = {
    file_changed: requireFresh,
    missing_file: requireFresh,
    invalid_file: '收藏格式無效，請重新挑選',
    profile_changed: '帳號已切換，請重新開啟',
    unavailable: '虛擬檔案目前無法使用，請在 WARMTH OS 重新開啟',
    name_conflict: '已有同名檔案，請換個名稱。',
    bad_filename: '請填寫有效的檔案名稱',
    out_of_space: '虛擬檔案空間不足，請先整理檔案',
  }
  return Object.hasOwn(labels, e?.message) ? Error(labels[e.message]) : e
}
// Only the archive adapter can supply these rows. It projects a typed,
// immutable copy that has already excluded game secrets, notes and messages.
// A file is never a source of rule outcomes, participant identity or commands.
export async function archiveParts(row) {
  check(
    row &&
      typeof row.title === 'string' &&
      typeof row.body === 'string' &&
      encode.encode(row.body).length <= 131072,
    requireFresh,
  )
  const stamp = await digest([row.id, row.rev, row.title, row.body])
  const blocks = row.body
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
  check(blocks.length > 0 && blocks.length < 65536, '收藏裡沒有可用的段落')
  return { id: row.id, rev: row.rev, title: row.title, stamp, blocks }
}
export function selectedSource(doc, blocks) {
  return { id: doc.id, rev: doc.rev, stamp: doc.stamp, blocks: Array.from(blocks).sort((a, b) => a - b) }
}
export async function readArchives(sources, api, signal) {
  const refs = sources.map(({ id, rev }) => ({ id, rev }))
  let result
  try {
    result = await api('core/table-archives', signal, { sources: refs })
  } catch (e) {
    throw archiveFailure(e)
  }
  check(Array.isArray(result?.items) && result.items.length === sources.length, requireFresh)
  return Promise.all(
    result.items.map(async (row, i) => {
      const pick = sources[i]
      check(row?.id === pick.id && row.rev === pick.rev, requireFresh)
      const doc = await archiveParts(row)
      check(!pick.stamp || pick.stamp === doc.stamp, requireFresh)
      return doc
    }),
  )
}
function rules(kind) {
  if (kind === 'none') return []
  return [
    '',
    '規則速查 · ' + ruleTitles[kind],
    kind === 'warmth'
      ? '2d6 + 屬性　10 以上成功，7–9 有代價。'
      : 'd20 + 2 × 屬性　15 以上成功，9–14 有代價。',
    '其餘未通過。原骰全為最大值必定成功，全為 1 必定未通過。檢定與數值更新由遊戲伺服器執行。',
    '調查、檢定、休息或交棒後換人。每次輪到你可移動一次，直橫合計四格。每幕可休息一次，體力與心志各恢復兩點。',
  ]
}
// Deterministic text selection, no model and no hidden database context.
// The keyword is taken from the user's manual trigger, never from the text.
export function renderBrief(config, docs, keyword = '') {
  validateArchives(config)
  check(typeof keyword === 'string' && keyword.length <= 80, '搜尋關鍵字最多 80 字')
  const { view, sources } = config
  const needle = comparable(keyword)
  const lines = ['WARMTH TABLE · ' + views[view]]
  if (needle) lines.push('篩選「' + keyword.trim() + '」')
  const seen = new Set()
  let matched = 0,
    duplicates = 0
  for (const [i, source] of sources.entries()) {
    const doc = docs[i]
    check(doc && doc.id === source.id && doc.rev === source.rev && doc.stamp === source.stamp, requireFresh)
    const entries = []
    for (const pos of source.blocks) {
      const block = doc.blocks[pos]
      check(typeof block === 'string', requireFresh)
      const key = comparable(block)
      if (!key.includes(needle)) continue
      if (view === 'compare' && seen.has(key)) {
        duplicates++
        continue
      }
      matched++
      seen.add(key)
      entries.push((view === 'prepare' ? '□ ' : '') + '〔' + (pos + 1) + '〕 ' + block)
    }
    lines.push(
      '',
      '── ' + (view === 'compare' ? (i === 0 ? '對照起點' : '新增段落') : '收藏') + ' ' + (i + 1) + ' ──',
      ...(entries.length ? entries : [needle ? '沒有符合的段落。' : '沒有新的段落。']),
    )
  }
  if (view === 'prepare')
    lines.push(
      '',
      '開團前',
      '□ 確認本次想回顧的線索和場景。',
      '□ 與團員確認參加時間及分工。',
      '□ 回到戰役查看最新的回合與角色狀態。',
    )
  if (view === 'compare')
    lines.push('', '依選取順序比對，略過 ' + duplicates + ' 段重複文字。未選取的內容不參與比對。')
  lines.push(...rules(config.rules))
  const text = lines.join('\n')
  check(encode.encode(text).length <= 48 * 1024, '整理結果超過 48 KiB，請減少選取段落')
  return safeData({ kind: 'table.brief', matched, duplicates, text })
}
export async function readBrief(config, keyword, api, signal) {
  validateArchives(config)
  const docs = await readArchives(config.sources, api, signal)
  signal?.throwIfAborted()
  return renderBrief(config, docs, keyword)
}
