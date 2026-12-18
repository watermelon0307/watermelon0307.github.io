import { esc, button as btn, option, glyph } from './ui.mjs'
import { kinds, external } from './graph.mjs'

// One source of truth for both the category selector and the compact default list.
const categories = {
  trigger: ['觸發器', 'trigger'],
  model: ['AI 模型', 'model', 'planner'],
  character: ['角色', 'character'],
  mcp: ['MCP 工具'],
  logic: ['邏輯', 'condition', 'switch'],
  loop: ['迴圈', 'loop'],
  parallel: ['並行', 'merge'],
  data: [
    '資料',
    'data',
    'parse',
    'csv',
    'filter',
    'sort',
    'unique',
    'aggregate',
    'study',
    'academy',
    'vocabulary',
  ],
  memory: ['記憶', 'memory', 'remember', 'world'],
  file: ['文件', 'file', 'calendar', 'agendaFile'],
  network: ['網路與裝置', 'network', 'device', 'theme'],
  time: ['時間', 'time', 'formatTime', 'delay', 'plans'],
  media: ['多媒體', 'media'],
  game: ['遊戲', 'game', 'table', 'dice'],
  output: ['輸出', 'output', 'draft'],
  approval: ['審批', 'approval'],
  error: ['異常', 'fail'],
  extension: ['擴展'],
}
const sections = [
  ['開始與輸出', 'trigger', 'output', 'approval', 'time'],
  ['智能與角色', 'model', 'character', 'memory'],
  ['流程控制', 'logic', 'parallel', 'loop', 'error'],
  ['資料與文件', 'data', 'file'],
  ['餘溫應用', 'network', 'media', 'game'],
  ['擴展', 'extension'],
]
export const selector = () =>
  option('', '全部分類') +
  option('starred', '★ 我的收藏') +
  Object.entries(categories)
    .map(([id, [name]]) => option(id, name))
    .join('')
function stars(scope) {
  try {
    const saved = JSON.parse(localStorage.getItem('warmth.flow.stars.' + scope) || '[]')
    if (Array.isArray(saved)) return new Set(saved.filter((id) => typeof id === 'string').slice(0, 160))
  } catch {}
  return new Set()
}
export const isFavorite = (scope, id) => stars(scope).has(id)
export function toggleFavorite(scope, key) {
  const current = stars(scope)
  if (current.has(key)) current.delete(key)
  else if (current.size < 160) current.add(key)
  else throw Error('最多收藏 160 個項目')
  localStorage.setItem('warmth.flow.stars.' + scope, JSON.stringify([...current]))
}
export function star(scope, id, label) {
  return starButton(stars(scope).has(id), id, label)
}
function starButton(on, id, label) {
  const text = esc((on ? '取消收藏' : '收藏') + '「' + label + '」')
  return (
    '<button class="favorite" type="button" aria-label="' +
    text +
    '" aria-pressed="' +
    on +
    '" title="' +
    text +
    '" data-action="favorite" data-id="' +
    esc(id) +
    '">' +
    (on ? '★' : '☆') +
    '</button>'
  )
}
export function catalogHtml({ scope, query, category, catalog, local, models, limit }) {
  const starred = stars(scope),
    q = query.trim().toLowerCase()
  const visible = category === 'starred' ? '' : category
  const matches = (id, text) => (category !== 'starred' || starred.has(id)) && text.toLowerCase().includes(q)
  const item = (type, label, id) =>
    '<div class="library-item"><button draggable="true" data-action="add" data-id="' +
    esc(id) +
    '" title="' +
    esc(label) +
    '">' +
    glyph(type) +
    '<span>' +
    esc(label) +
    '</span></button>' +
    starButton(starred.has(id), id, label) +
    '</div>'
  const tools = catalog.filter((t) =>
    matches('tool:' + t.id, t.source + ' ' + t.name + ' ' + t.description + ' MCP 工具'),
  )
  const mcp =
    (!visible || visible === 'mcp') && (tools.length || (!q && category !== 'starred'))
      ? '<h3>MCP 工具 · ' +
        tools.length +
        '</h3>' +
        tools
          .slice(0, limit)
          .map((t) => item('mcp', t.source + ' / ' + t.name, 'tool:' + t.id))
          .join('') +
        (!tools.length
          ? local
            ? '<a href="Connect.html#mcp">管理 MCP 服務 ↗</a>'
            : btn('serviceList', '管理背景服務', 'mcp')
          : '') +
        (tools.length > limit
          ? btn('moreTools', '再顯示 ' + Math.min(60, tools.length - limit) + ' 個工具', 'plus')
          : '') +
        (visible === 'mcp'
          ? local
            ? btn('resources', '資源與提示詞', 'file')
            : btn('serviceList', '主機資源與提示詞', 'file')
          : '')
      : ''
  const builtins = sections
    .map(([title, ...keys]) => {
      const content = keys
        .filter((key) => !visible || visible === key)
        .map((key) => {
          const [name, ...types] = categories[key]
          if (key === 'extension' && category !== 'starred')
            return (
              (matches('subflow', 'subflow 子工作流') ? btn('subflow', '展開子工作流', 'group') : '') +
              (matches('skill', 'skills 技能包') ? btn('openSkills', '技能包', 'layout') : '')
            )
          return types
            .filter(
              (type) =>
                matches(type, [name, key, type, kinds[type]].join(' ')) &&
                (local || !external.has(type) || (models && ['model', 'planner'].includes(type))),
            )
            .map((t) => item(t, kinds[t], t))
            .join('')
        })
        .join('')
      return content ? '<h3>' + esc(visible ? categories[visible][0] : title) + '</h3>' + content : ''
    })
    .join('')
  const fallback =
    category === 'starred'
      ? '點擊節點旁的星號加入收藏。'
      : !local && visible
        ? '此分類需要裝置模式或額外的服務授權。'
        : '沒有相符的節點。'
  return mcp + builtins || '<p class="muted">' + fallback + '</p>'
}
