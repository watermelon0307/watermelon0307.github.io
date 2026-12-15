// Ad-hoc, read-only federation. Do not create a run, a skill or any persistent
// query/result state. Each source is evaluated under the selected character.
import { check, safeData } from './graph.mjs'
import { esc, option, field, $ } from './ui.mjs'
export async function worldEntries(api, character, query, book, signal) {
  const data = await api('world-studio', signal)
  if (book) data.books = data.books.filter((b) => b.id === book)
  const { evaluate } = await import('../world-engine.js')
  const result = await evaluate(
    data,
    { character, messages: [{ source: '使用者', text: String(query) }] },
    {},
  )
  return result.active
}
function memoryAccess(M, actor) {
  const tool = M.MEM.tools.find((t) => t.name === 'memory.search')
  check(actor && M.chatOn(actor) && !M.stopped(), '請挑選已開啟工具的角色')
  check(
    M.MEM.on() && M.role.gate(actor, M.MEM.id, tool).ok && M.gate('read').ok,
    '請先允許此角色讀取餘溫記憶',
  )
}
export async function lookup(M, { actor, query, from, to, local, chat, world, external }, signal, getWorld) {
  memoryAccess(M, actor)
  const state = M.routingState()
  query = safeData(query.trim())
  check(query && query.length <= 120, '請輸入 1–120 字的查詢')
  check(local || world || external.length, '請先選擇來源')
  check(external.length <= 4, '每次最多 4 個外部來源')
  check(
    (!from || Number.isFinite(from)) && (!to || Number.isFinite(to)) && (!from || !to || from < to),
    '請檢查日期範圍',
  )
  const task = [],
    results = []
  const append = (label, job, convert) => {
    task.push(
      Promise.resolve()
        .then(job)
        .then((value) => convert(value))
        .catch(() => [{ label, error: '無法讀取，請確認來源與權限' }]),
    )
  }
  if (local)
    append(
      '記憶海圖',
      () =>
        M.MEM.run('memory.search', { query, limit: 10 }, actor, {
          localOnly: true,
          includeChats: !!chat,
          from,
          to,
          signal,
        }),
      (value) => {
        check(value.ok, '無法讀取')
        const items = value.structured.items.map((e) => ({ source: e.id, text: e.content, at: e.at }))
        const chats = chat
          ? (value.structured.chats || []).map((e) => ({ source: e.id, text: e.text, at: e.at, chat: true }))
          : []
        return [
          {
            label: value.structured.semantic ? '記憶海圖 · 語義檢索' : '記憶海圖 · 關鍵詞',
            items: [...items, ...chats]
              .filter((i) => (!from || i.at >= from) && (!to || i.at < to))
              .sort((a, b) => Number(b.at) - Number(a.at)),
          },
        ]
      },
    )
  if (world)
    append(
      '世界書',
      () => getWorld(actor, query, signal),
      (active) => [
        {
          label: '世界書 · 當前角色與章節',
          items: active.map((r) => ({ source: r.title, text: r.text })),
        },
      ],
    )
  if (external.length)
    append(
      '外部來源',
      () => M.MEM.searchExt(actor, query, { ids: external, signal }),
      (rows) => {
        const byId = new Map(rows.map((r) => [r.sid, r]))
        return external.map((id) => {
          const row = byId.get(id)
          return {
            label: row?.sname || '外部來源',
            error: row?.err ? '連線或授權失敗' : !row ? '來源已停用' : '',
            items: (row?.hits || []).map((text) => ({ text, source: id })),
          }
        })
      },
    )
  signal.throwIfAborted()
  for (const rows of await Promise.all(task)) results.push(...rows)
  signal.throwIfAborted()
  memoryAccess(M, actor)
  const after = M.routingState()
  check(
    state.every((v, i) => v === after[i]),
    '帳號、來源或授權已變更，結果已捨棄',
  )
  M.log({
    kind: 'call',
    sid: M.MEM.id,
    tool: 'memory.bridge',
    ok: !results.some((r) => r.error),
    note:
      '查詢 ' +
      results.length +
      ' 個來源 · ' +
      results.reduce((n, r) => n + (r.items?.length || 0), 0) +
      ' 筆',
  })
  return results
}
export async function openBridge({ api, show, M, people, modal }) {
  const actors = people.length ? people : await api('characters', AbortSignal.timeout(7000)).catch(() => [])
  if (!Array.isArray(actors) || !actors.length) {
    show(
      '記憶橋接',
      '<p>需要從餘溫主畫面開啟，並至少有一位可讀取記憶的角色。</p><a href="Connect.html#roles">檢查角色權限</a>',
    )
    return
  }
  const external = M.MEM.sources()
  const checkbox = (key, label, checked = false) =>
    '<label class="check"><input type="checkbox" id="' +
    key +
    '" ' +
    (checked ? 'checked' : '') +
    '>' +
    esc(label) +
    '</label>'
  show(
    '記憶橋接',
    '<form id="memorySearch"><label>角色<select id="searchActor">' +
      option('', '選擇角色') +
      actors.map((a) => option(a.id, a.name)).join('') +
      '</select></label>' +
      field('lookup', '搜尋內容', '', 'search', 'maxlength="120" required autocomplete="off"') +
      checkbox('memoryLocal', '搜尋角色記憶', true) +
      checkbox('memoryChat', '包括向量索引中可用的聊天片段') +
      checkbox('memoryWorld', '比對世界書啟用中的條目') +
      '<details><summary>本機記憶的日期範圍</summary><div class="row">' +
      field('memStart', '起日', '', 'date') +
      field('memEnd', '迄日', '', 'date') +
      '</div></details>' +
      (external.length
        ? '<details><summary>授權的外部記憶來源</summary><p>需要明確角色授權及獨立命名空間。只向勾選的來源傳送查詢詞與帳號、角色識別碼。</p>' +
          external.map((s, i) => checkbox('external' + i, s.name)).join('') +
          '</details>'
        : '') +
      '<p class="muted">結果只顯示在這次查詢。關閉視窗即清空，不輸入模型或寫入長期記憶。</p><button class="primary" type="submit">搜尋所選來源</button></form><div id="memoryAnswers" aria-live="polite"></div>',
  )
  const form = $('#memorySearch'),
    out = $('#memoryAnswers'),
    submit = form.querySelector('[type=submit]')
  let current
  const clear = () => {
    current?.abort()
    out.replaceChildren()
    submit.disabled = false
  }
  form.oninput = clear
  const reset = () => {
    clear()
    form.reset()
  }
  window.addEventListener('storage', reset)
  modal.addEventListener(
    'close',
    () => {
      reset()
      window.removeEventListener('storage', reset)
    },
    { once: true },
  )
  form.onsubmit = async (e) => {
    e.preventDefault()
    clear()
    const control = (current = new AbortController())
    const chosen = external.filter((s, i) => $('#external' + i).checked)
    const query = $('#lookup').value
    if (
      chosen.length &&
      !confirm('將「' + query + '」與角色命名空間傳送至 ' + chosen.map((s) => s.name).join('、') + '？')
    )
      return
    submit.disabled = true
    out.textContent = '正在搜尋…'
    const at = (k, end = false) => {
      const text = $(k).value
      if (!text) return
      const date = new Date(text + 'T00:00:00')
      if (end) date.setDate(date.getDate() + 1)
      return date.getTime()
    }
    try {
      const groups = await lookup(
        M,
        {
          actor: $('#searchActor').value,
          query,
          from: at('#memStart'),
          to: at('#memEnd', true),
          local: $('#memoryLocal').checked,
          chat: $('#memoryChat').checked,
          world: $('#memoryWorld').checked,
          external: chosen.map((s) => s.id),
        },
        AbortSignal.any([control.signal, AbortSignal.timeout(14000)]),
        (actor, q, signal) => worldEntries(api, actor, q, '', signal),
      )
      if (!modal.open || control.signal.aborted) return
      out.innerHTML = groups
        .map(
          (g) =>
            '<h3>' +
            esc(g.label) +
            '</h3>' +
            (g.error
              ? '<p class="danger">' + esc(g.error) + '</p>'
              : g.items
                  .map(
                    (i) =>
                      '<article class="record"><small>' +
                      esc(
                        (i.chat ? '對話 · ' : '') +
                          (i.at ? new Date(Number(i.at)).toLocaleDateString('zh-TW') + ' · ' : '') +
                          i.source,
                      ) +
                      '</small><p>' +
                      esc(String(i.text).slice(0, 3000)) +
                      '</p></article>',
                  )
                  .join('') || '<small>沒有相符資料</small>'),
        )
        .join('')
    } catch (err) {
      if (!control.signal.aborted) out.textContent = err.message
    } finally {
      if (control === current) submit.disabled = false
    }
  }
}
