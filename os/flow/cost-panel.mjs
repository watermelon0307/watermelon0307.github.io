import { forecast, modelReport } from './costs.mjs'
import { esc, field, $, option } from './ui.mjs'
const number = (x) => x.toLocaleString('zh-TW')
const channel = { warmth: '餘溫官方', external: '自備或第三方', other: '未分類' }

export function costPanel(graph, budget, show) {
  show(
    '模型用量與預算試算',
    '<h3>草稿試算 · ' +
      esc(graph.name) +
      '</h3>' +
      field('costFrequency', '每日預計執行次數', 1, 'number', 'min="1" max="10000"') +
      '<div id="costPreview" role="status"></div><p class="muted">按每個模型節點都執行一次估算。條件分支、會員額度與第三方服務會影響實際費用，未在此扣款。</p>' +
      '<div class="heading"><h3>工作區模型用量</h3><select id="costDays" aria-label="統計期間">' +
      option('1', '今天') +
      option('7', '近 7 日') +
      option('30', '近 30 日', '30') +
      '</select></div>' +
      '<div id="costReport"></div><small>統計以 UTC 預留日為準，最多保留 30 日。舊版本未分項的預留不列入統計。Token 僅統計供應商實際回報部分，未結案的預留需核對提供者紀錄。第三方帳單請至服務商查詢。</small>',
  )
  const preview = () => {
    const el = $('#costPreview')
    try {
      const info = forecast(graph, Number($('#costFrequency').value))
      el.innerHTML =
        '<div class="cost-tiles">' +
        [
          ['單次', info.amount],
          ['每天', info.daily],
          ['30 日', info.monthly],
        ]
          .map(([k, v]) => '<div><small>' + k + ' · 虹幣</small><strong>' + number(v) + '</strong></div>')
          .join('') +
        '</div><p>每天最多 ' +
        number(info.calls) +
        ' 次模型呼叫</p>' +
        (info.amount > graph.budget ? '<p class="danger">單次預算不足，部分模型節點可能暫停。</p>' : '') +
        (info.daily > (budget.limit || 0) ? '<p class="danger">每日估算超過目前工作區上限。</p>' : '')
    } catch (e) {
      el.textContent = e.message
    }
  }
  const report = () => {
    const { rows, total } = modelReport(budget, Number($('#costDays').value))
    $('#costReport').innerHTML = !rows.length
      ? '<p>這段期間沒有模型預留紀錄。</p>'
      : '<p>預留 ' +
        number(total.reserved) +
        ' 虹幣 · ' +
        number(total.attempts) +
        ' 筆 · ' +
        number(total.metered) +
        ' 筆回報 Token</p>' +
        (total.receipts
          ? '<p>官方錢包已確認實收 ' +
            number(total.charged) +
            ' 虹幣 · ' +
            number(total.receipts) +
            ' 筆。狀態不明的交易請核對錢包明細。</p>'
          : '') +
        rows
          .map(
            (r) =>
              '<article class="card"><div class="heading"><b>' +
              esc(r.model) +
              '</b><small>' +
              channel[r.source] +
              '</small></div>' +
              '<strong>' +
              number(r.reserved) +
              ' 虹幣預留</strong>' +
              (r.receipts ? ' · 實收 ' + number(r.charged) + ' 虹幣' : '') +
              ' · 完成 ' +
              number(r.completed) +
              ' · 失敗 ' +
              number(r.failed) +
              ' · 未結案 ' +
              number(r.attempts - r.completed - r.failed) +
              '<p class="muted">' +
              (r.metered
                ? 'Token · 輸入 ' + number(r.input) + ' / 輸出 ' + number(r.output)
                : '供應商未回報 Token') +
              ' · 未回報 ' +
              number(r.attempts - r.metered) +
              ' 筆</p></article>',
          )
          .join('')
  }
  $('#costFrequency').oninput = preview
  $('#costDays').onchange = report
  preview()
  report()
}
