import { candidateTools, buildAgent } from './agent.mjs'
import { esc, field, $, glyph } from './ui.mjs'

export function openAgent({ catalog, local, show, create, failure }) {
  const entries = candidateTools(catalog, local)
  const picked = new Map()
  show(
    'AI 選用資料來源',
    '<form id="agentForm"><p class="muted">先選出可以使用的資料。執行時，模型依任務挑選必要來源，經你確認後才會讀取。第二次模型呼叫負責整理和覆核。</p>' +
      field('agentName', '工作流名稱', '我的研究助手', 'text', 'maxlength="80" required') +
      '<h3>可選來源 · <span id="pickedCount">0</span> / 6</h3>' +
      '<input type="search" aria-label="搜尋唯讀來源" placeholder="搜尋唯讀來源" id="agentQuery"><div id="agentOptions"></div>' +
      '<small id="agentHint"></small><div id="agentSelected"></div>' +
      '<div class="agent-grid">' +
      field('agentMaximum', '每次最多使用', '1', 'number', 'min="1" max="6" required') +
      field('agentSeconds', '時限（秒）', '900', 'number', 'min="60" max="3600" required') +
      field('agentCost', '每次模型預估虹幣', '100', 'number', 'min="100" max="10000000" required') +
      '</div><p class="muted" id="agentEstimate" role="status"></p>' +
      '<p>模型只會收到你寫的來源用途。MCP 參數、模型與預算請在畫布設定，執行前仍會顯示資料和目的地。</p>' +
      '<button type="submit" class="primary">建立可編輯草稿</button></form>',
  )
  const list = $('#agentOptions'),
    selected = $('#agentSelected'),
    query = $('#agentQuery'),
    submit = $('#agentForm button[type="submit"]')
  const estimate = () => {
    const cost = Number($('#agentCost').value)
    $('#agentEstimate').textContent =
      '兩次模型呼叫 · 最多預留 1,152 個輸出 Token · 估算 ' +
      (Number.isSafeInteger(cost) && cost >= 100 ? (cost * 2).toLocaleString() : '—') +
      ' 虹幣。外部服務另計。'
  }
  const render = () => {
    const text = query.value.trim().toLowerCase()
    const filtered = entries
      .map((t, i) => ({ t, i }))
      .filter(({ t, i }) => !picked.has(i) && t.label.toLowerCase().includes(text))
    list.innerHTML = filtered
      .slice(0, 32)
      .map(
        ({ t, i }) =>
          '<button type="button" data-candidate="' +
          i +
          '" ' +
          (picked.size >= 6 ? 'disabled' : '') +
          '>' +
          glyph(t.type) +
          '<span>' +
          esc(t.label) +
          '</span>＋</button>',
      )
      .join('')
    $('#agentHint').textContent = !filtered.length
      ? '沒有其他符合的來源。'
      : filtered.length > 32
        ? '顯示前 32 項，請搜尋以縮小範圍。'
        : '只列出內建資料與可用的低風險唯讀工具。'
    $('#pickedCount').textContent = String(picked.size)
    submit.disabled = !picked.size
  }
  function update() {
    selected.innerHTML = [...picked.entries()]
      .map(
        ([i, purpose], k) =>
          '<div class="agent-picked"><div class="heading"><b>T' +
          (k + 1) +
          ' · ' +
          esc(entries[i].label) +
          '</b><button type="button" data-unselect="' +
          i +
          '">移除</button></div>' +
          '<label>給模型的用途說明<input maxlength="60" data-purpose="' +
          i +
          '" required value="' +
          esc(purpose) +
          '" placeholder="例如，讀取本週課程筆記"></label></div>',
      )
      .join('')
    const maximum = $('#agentMaximum')
    maximum.max = String(picked.size || 1)
    if (+maximum.value > +maximum.max) maximum.value = maximum.max
    render()
  }
  list.onclick = (e) => {
    const btn = e.target.closest('[data-candidate]')
    if (!btn || picked.size >= 6) return
    const i = Number(btn.dataset.candidate)
    picked.set(i, entries[i].type === 'mcp' ? '' : entries[i].label)
    update()
    if (!picked.get(i)) selected.querySelector('[data-purpose="' + i + '"]').focus()
  }
  selected.oninput = (e) => {
    if (e.target.dataset.purpose != null) picked.set(Number(e.target.dataset.purpose), e.target.value)
  }
  selected.onclick = (e) => {
    const btn = e.target.closest('[data-unselect]')
    if (btn) {
      picked.delete(Number(btn.dataset.unselect))
      update()
    }
  }
  query.oninput = render
  query.onkeydown = (e) => {
    if (e.key === 'Enter') e.preventDefault()
  }
  $('#agentCost').oninput = estimate
  $('#agentForm').onsubmit = async (e) => {
    e.preventDefault()
    if (submit.disabled) return
    submit.disabled = true
    try {
      const graph = buildAgent(
        {
          name: $('#agentName').value,
          selected: [...picked.entries()].map(([i, purpose]) => ({ id: entries[i].id, purpose })),
          maximum: +$('#agentMaximum').value,
          seconds: +$('#agentSeconds').value,
          cost: +$('#agentCost').value,
        },
        catalog,
        local,
      )
      await create(graph)
    } catch (error) {
      failure(error)
    } finally {
      submit.disabled = false
    }
  }
  estimate()
  update()
}
