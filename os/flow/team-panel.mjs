import { buildTeam } from './team.mjs'
import { esc, field, $, option } from './ui.mjs'

const roles = [
  ['規劃', '根據原始需求提出可行的順序，指出依賴條件。'],
  ['查核', '指出可能遺漏的資訊、風險和需要驗證的假設。'],
  ['使用體驗', '從初次使用者的角度列出容易卡住的步驟與改善方式。'],
  ['評估', '提出可以實際驗證成效的方法及驗收條件。'],
  ['彙整', '對照原始需求，保留各方分歧，不推斷未知事實。'],
]
export function openTeam({ providers, local, show, create, ensure, failure }) {
  const modelMenu =
    option('', local ? '沿用餘溫設定' : '沿用主機預設') +
    providers
      .map((p) => option(p.id, p.name + ' · ' + p.model + (p.minimumCost ? ' · 最低 ' + p.minimumCost : '')))
      .join('')
  const card = (i, lead) => {
    const [name, mission] = roles[i]
    const id = 'team' + i
    return (
      '<fieldset id="' +
      id +
      '" class="teamRole" ' +
      (!lead && i > 1 ? 'hidden disabled' : '') +
      '>' +
      '<legend>' +
      (lead ? '彙整代理' : '獨立分工 ' + (i + 1)) +
      '</legend>' +
      '<div class="briefSelect">' +
      field(id + 'Label', '分工名稱', name, 'text', 'maxlength="24" required') +
      '<label>模型<select id="' +
      id +
      'Model">' +
      modelMenu +
      '</select></label></div>' +
      '<label>工作要求<textarea id="' +
      id +
      'Mission" rows="2" maxlength="200" required>' +
      esc(mission) +
      '</textarea></label></fieldset>'
    )
  }
  show(
    '多代理協作',
    '<form id="team" data-task-screen autocomplete="off">' +
      '<p>每個分工只收到本次需求。彙整代理另收到各分工通過格式檢查的建議、依據與未知事項。模型逐次確認，最後由你核對文字報告。</p>' +
      field('teamName', '工作流名稱', '分工與覆核', 'text', 'maxlength="80" required') +
      '<label>獨立分工<select id="teamSize">' +
      [2, 3, 4].map((n) => option(n, n + ' 位', 2)).join('') +
      '</select></label>' +
      roles.map((_, i) => card(i, i === 4)).join('') +
      '<div class="briefSelect">' +
      field('teamTokens', '每次輸出上限', '768', 'number', 'min="256" max="2048" required') +
      field('teamCost', '每次預留額（虹幣）', '100', 'number', 'min="100" max="10000000" required') +
      field('teamTime', '時間上限（秒）', '1800', 'number', 'min="60" max="7200" required') +
      '</div>' +
      '<p class="taskNone" role="status" id="teamEstimate"></p>' +
      '<label class="teamPermit"><input type="checkbox" id="teamReserve">將估算總額設為這份草稿的單次預算上限</label>' +
      '<p>未勾選時預算為零。發布及執行另需設定每日上限。此範本不使用錢包或外部工具，自備模型可能由供應商計費。</p>' +
      '<button class="primary" type="submit">建立協作草稿</button></form>',
  )
  const form = $('#team')
  function refresh() {
    const count = +$('#teamSize').value
    for (let i = 2; i < 4; i++) {
      const box = $('#team' + i)
      box.hidden = box.disabled = i >= count
    }
    const cost = +$('#teamCost').value,
      tokens = +$('#teamTokens').value
    const total = (count + 1) * cost
    $('#teamEstimate').textContent =
      cost < 100 || tokens < 256 || tokens > 2048 || !Number.isSafeInteger(total) || cost > 10000000
        ? '請檢查輸出上限與預留額。'
        : count +
          1 +
          ' 次模型呼叫 · 最多 ' +
          ((count + 1) * tokens).toLocaleString('en') +
          ' 輸出 Token · 估算 ' +
          total +
          ' 虹幣 · 單次預算 ' +
          ($('#teamReserve').checked ? total : '0')
  }
  form.oninput = refresh
  refresh()
  const read = (i) => {
    const id = '#team' + i
    return { label: $(id + 'Label').value, mission: $(id + 'Mission').value, provider: $(id + 'Model').value }
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    const submit = form.querySelector('[type=submit]')
    if (submit.disabled) return
    submit.disabled = true
    try {
      ensure()
      const graph = buildTeam(
        {
          members: Array.from({ length: +$('#teamSize').value }, (_, i) => read(i)),
          synthesis: read(4),
          name: $('#teamName').value,
          cost: +$('#teamCost').value,
          seconds: +$('#teamTime').value,
          maxTokens: +$('#teamTokens').value,
          reserve: $('#teamReserve').checked,
        },
        providers,
        local,
      )
      await create(graph)
    } catch (e) {
      if (form.isConnected) {
        failure(e)
        $('#notice')?.scrollIntoView({ block: 'nearest' })
      }
    } finally {
      submit.disabled = false
    }
  }
}
