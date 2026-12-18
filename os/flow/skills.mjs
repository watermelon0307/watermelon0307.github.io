import { safeData, check, compile, copy, validId, external, size } from './graph.mjs'
const kind = 'warmth.skill.v1'
const MAX = 1048576
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

export function requested(graph) {
  return [
    ...new Set(
      graph.nodes.filter((n) => external.has(n.type)).map((n) => (n.type === 'mcp' ? n.config.tool : n.type)),
    ),
  ].sort()
}

// A package can describe requirements. It cannot assign the recipient's
// identities, share between roles, create schedules or approve any action.
export function portable(graph) {
  const g = copy(graph)
  g.character = ''
  g.budget = 0
  check(Array.isArray(g.nodes), '節點格式錯誤')
  for (const n of g.nodes) {
    check(n.type !== 'table', '戰役助理綁定這台裝置的私人收藏，無法匯入或匯出技能')
    if (n.type === 'character') {
      n.config.actor = ''
      n.config.share = false
    }
    if (['character', 'model', 'planner'].includes(n.type)) {
      delete n.config.destination
      if (n.config.wallet) {
        delete n.config.wallet
        n.config.cost = Math.max(100, n.config.cost)
      }
    }
  }
  compile(g)
  return g
}
export function skillVersion(id, pack, old, base) {
  check(
    validId(id) &&
      pack?.kind === kind &&
      typeof pack.instructions === 'string' &&
      pack.instructions.length <= 32000,
    '技能包格式無效',
  )
  check(!old || old.versions.length === base, '技能已更新，請重新開啟編輯器')
  check((old?.versions.length || 0) < 50, '技能版本已達上限')
  check(size(safeData(pack)) <= MAX, '技能包不得超過 1 MB')
  // Validate even offline. Publishing/executing the resulting draft always
  // checks the current workspace policy, tool schema and role again.
  compile(pack.graph)
  check(!pack.graph.nodes.some((n) => n.type === 'table'), '請在這台裝置建立戰役助理，無法打包私人收藏')
  const graph = copy(pack.graph),
    created = Date.now()
  const data = { kind, instructions: pack.instructions, graph, created, permissions: requested(graph) }
  return { id, name: graph.name, versions: [...(old?.versions || []), data] }
}

const files = [
  'manifest.json',
  'SKILL.md',
  'instructions.md',
  'permissions.json',
  'workflows/main.json',
  'schemas/variables.json',
  'tests/validate.json',
  'README.md',
]
const sha = async (bytes) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
export async function exportSkill(pack, version, ff = globalThis.fflate) {
  check(ff && pack.kind === kind && Number.isSafeInteger(version) && version >= 1, '無法封裝技能')
  const graph = portable(pack.graph)
  const content = {
    'SKILL.md': pack.instructions,
    'instructions.md':
      '請先檢閱 workflows/main.json 與 permissions.json，在 Flow Studio 建立副本、設定角色、工具與預算，再發布執行。',
    'permissions.json': JSON.stringify({ requested: requested(graph) }),
    'workflows/main.json': JSON.stringify(graph),
    'schemas/variables.json': JSON.stringify({
      type: 'object',
      properties: Object.fromEntries(
        Object.entries(graph.variables).map(([k, v]) => [
          k,
          { type: Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v },
        ]),
      ),
    }),
    'tests/validate.json': JSON.stringify({
      operation: 'validate',
      nodeCount: graph.nodes.length,
      edgeCount: graph.edges.length,
    }),
    'README.md':
      '# ' + graph.name + '\n\n餘溫 Flow Studio 技能包 v' + version + '。匯入時不會自動授權、排程或執行。',
  }
  const manifest = { kind, version, name: graph.name, entry: 'workflows/main.json', checksums: {} }
  const entries = {}
  for (const [path, text] of Object.entries(content)) {
    entries[path] = encoder.encode(text)
    manifest.checksums[path] = await sha(entries[path])
  }
  entries['manifest.json'] = encoder.encode(JSON.stringify(manifest, null, 2))
  check(Object.values(entries).reduce((n, a) => n + a.length, 0) <= MAX, '完整技能包過大，請移除大型內容')
  return ff.zipSync(entries, { level: 5 })
}

// Only the fixed data-only format is accepted. The archive is never extracted
// onto disk and no script in it is executed. Digest checks detect corruption,
// not authorship. Imported content always remains untrusted.
export async function importSkill(bytes, ff = globalThis.fflate) {
  check(ff && bytes instanceof Uint8Array && bytes.length <= MAX + 8192, '請選擇 1 MB 以內的技能包')
  const seen = new Set()
  let total = 0
  const data = ff.unzipSync(bytes, {
    filter(entry) {
      const { name, size, originalSize, compression } = entry
      check(
        files.includes(name) && !seen.has(name) && [0, 8].includes(compression),
        '檔案路徑、格式或名稱不符合技能包規格',
      )
      check(
        size <= MAX &&
          Number.isSafeInteger(originalSize) &&
          originalSize >= 0 &&
          (total += originalSize) <= MAX,
        '解壓縮後的技能包過大',
      )
      seen.add(name)
      return true
    },
  })
  check(
    seen.size === files.length && files.every((k) => data[k] && data[k].length <= MAX),
    '技能包內容不完整',
  )
  const parse = (k) => safeData(JSON.parse(decoder.decode(data[k])))
  const m = parse('manifest.json')
  check(
    m.kind === kind && Number.isInteger(m.version) && m.version > 0 && m.entry === 'workflows/main.json',
    '技能版本無效',
  )
  for (const path of files.slice(1))
    check(m.checksums?.[path] === (await sha(data[path])), '技能包完整性檢查未通過')
  const graph = portable(parse(m.entry)),
    permissions = parse('permissions.json'),
    test = parse('tests/validate.json')
  check(
    m.name === graph.name && JSON.stringify(permissions.requested) === JSON.stringify(requested(graph)),
    '權限需求與工作流不一致',
  )
  check(
    test.operation === 'validate' &&
      test.nodeCount === graph.nodes.length &&
      test.edgeCount === graph.edges.length,
    '工作流結構不符',
  )
  const pack = { kind, instructions: decoder.decode(data['SKILL.md']), graph }
  return skillVersion('check', pack).versions[0]
}
