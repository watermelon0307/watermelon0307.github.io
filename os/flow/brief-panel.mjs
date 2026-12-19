import { esc, button as btn, option, field } from './ui.mjs'
import { chain, check, compile, newId } from './graph.mjs'
import {
  views,
  ruleTitles,
  readArchives,
  selectedSource,
  archiveFailure,
  renderBrief,
} from './table-brief.mjs'

const action = (key, label, index = '', css = '') =>
  '<button type="button" class="' +
  css +
  '" data-brief="' +
  key +
  '" data-pos="' +
  index +
  '">' +
  esc(label) +
  '</button>'
const menu = (id, title, options) =>
  '<label>' +
  title +
  '<select id="' +
  id +
  '">' +
  Object.entries(options)
    .map(([k, v]) => option(k, v))
    .join('') +
  '</select></label>'

export async function openBrief({ show, api, ensure, create, changeSource, preselect }) {
  show(
    '戰役助理',
    '<section id="brief" data-task-screen>' +
      '<p>只整理你在 WARMTH TABLE 收藏的公開文字。最多四份，每份最多 48 段，依加入順序處理。</p>' +
      '<div id="briefNote" role="alert" hidden></div>' +
      '<fieldset id="briefFields"><div class="briefSearch"><input id="briefQuery" aria-label="搜尋戰役收藏" type="search" maxlength="120" placeholder="搜尋收藏名稱">' +
      action('search', '搜尋') +
      '</div><div id="briefFiles"></div>' +
      '<div id="briefSources"></div><div id="briefOptions" hidden>' +
      '<div class="briefSelect">' +
      menu('briefView', '整理方式', views) +
      menu('briefRules', '附上規則速查', ruleTitles) +
      '</div>' +
      '<p>草稿只記錄檔案版本與段落位置。啟動後會再請你核對文字，核准才寫入本機任務紀錄。</p>' +
      '<div id="briefCheck" role="status"></div><div id="briefPreview"></div>' +
      '<div class="taskBar">' +
      action('preview', '預覽結果') +
      action('save', changeSource ? '套用到本機草稿' : '建立本機草稿', '', 'primary') +
      '</div></div></fieldset></section>',
  )
  const root = document.getElementById('brief'),
    $ = (selector) => root.querySelector(selector)
  let docs = [],
    files = [],
    next,
    cursor = 0,
    q = '',
    busy = false
  const valid = () => {
    check(root.isConnected && root.closest('dialog')?.open, '已關閉')
    ensure()
  }
  const note = (msg) => {
    const box = $('#briefNote')
    box.hidden = !msg
    box.textContent = msg
    if (msg) box.scrollIntoView({ block: 'nearest' })
  }
  const run = async (fn) => {
    if (busy) return
    busy = true
    $('#briefFields').disabled = true
    root.setAttribute('aria-busy', 'true')
    note('')
    try {
      valid()
      await fn()
    } catch (e) {
      if (root.isConnected) note(archiveFailure(e).message)
    } finally {
      busy = false
      root.setAttribute('aria-busy', 'false')
      $('#briefFields').disabled = false
    }
  }
  const config = () => ({
    view: $('#briefView').value,
    rules: $('#briefRules').value,
    sources: docs.map((d) => selectedSource(d, d.chosen)),
  })
  const reset = () => {
    $('#briefCheck').textContent = docs
      .map((d, i) => '收藏 ' + (i + 1) + ' · ' + d.chosen.size + ' 段')
      .join('　')
    $('#briefPreview').replaceChildren()
  }
  function results() {
    $('#briefFiles').innerHTML =
      '<details ' +
      (docs.length ? '' : 'open') +
      '><summary>可選的公開收藏 · 本頁 ' +
      files.length +
      ' 份</summary>' +
      (files
        .map(
          (f, i) =>
            '<div class="taskTitle"><span>' +
            esc(f.title) +
            '</span>' +
            (docs.some((d) => d.id === f.id)
              ? '<strong>已加入</strong>'
              : action('choose', '選取段落', i, 'secondary')) +
            '</div>',
        )
        .join('') ||
        '<p>' +
          (q ? '沒有相符的名稱。' : '在 WARMTH TABLE 打開紀錄點，點「收藏到虛擬檔案」即可選取。') +
          '</p>') +
      '<div class="taskBar">' +
      (cursor ? action('previous', '上一頁') : '') +
      (next != null ? action('next', '下一頁') : '') +
      '</div></details>'
  }
  function paint() {
    results()
    $('#briefSources').innerHTML = docs
      .map((d, i) => {
        const start = d.page * 16
        return (
          '<section class="briefDoc" data-doc="' +
          i +
          '"><div class="taskTitle"><h3>' +
          (i + 1) +
          ' · ' +
          esc(d.title) +
          '</h3>' +
          '<div class="taskBar">' +
          (i ? action('earlier', '往前', i) : '') +
          action('remove', '移除', i, 'danger') +
          '</div></div>' +
          '<div class="taskBar"><small>共 ' +
          d.blocks.length +
          ' 段</small>' +
          action('all', '選取本頁', i) +
          action('none', '清空選取', i) +
          '</div>' +
          d.blocks
            .slice(start, start + 16)
            .map(
              (s, j) =>
                '<label class="briefPart"><input type="checkbox" data-block="' +
                (j + start) +
                '" ' +
                (d.chosen.has(j + start) ? 'checked' : '') +
                '><span>〔' +
                (j + start + 1) +
                '〕 ' +
                esc(s) +
                '</span></label>',
            )
            .join('') +
          '<div class="taskBar">' +
          (start ? action('back', '上 16 段', i) : '') +
          (start + 16 < d.blocks.length ? action('more', '下 16 段', i) : '') +
          '</div></section>'
        )
      })
      .join('')
    $('#briefOptions').hidden = !docs.length
    reset()
  }
  async function find(start) {
    const page = await api(
      'core/table-archives?cursor=' + start + '&q=' + encodeURIComponent(q),
      AbortSignal.timeout(10000),
    )
    valid()
    check(Array.isArray(page?.items), '無法讀取收藏目錄')
    cursor = start
    files = page.items
    next = page.next
    results()
    if (q || start || docs.length) $('#briefFiles details').open = true
  }
  async function inspect(source) {
    check(docs.length < 4, '每次最多整理四份收藏')
    check(source && !docs.some((d) => d.id === source.id), '請重新選取')
    const [doc] = await readArchives([source], api, AbortSignal.timeout(10000))
    valid()
    docs.push({ ...doc, chosen: new Set(), page: 0 })
    paint()
    $('#briefSources').lastElementChild.scrollIntoView({ block: 'start' })
  }
  root.onchange = (e) => {
    const box = e.target
    if (box.matches('[data-block]')) {
      const selected = docs[+box.closest('[data-doc]').dataset.doc].chosen
      if (box.checked && selected.size >= 48) {
        box.checked = false
        return note('每份最多 48 段')
      }
      if (box.checked) selected.add(+box.dataset.block)
      else selected.delete(+box.dataset.block)
    }
    note('')
    reset()
  }
  const search = () => {
    q = $('#briefQuery').value.trim()
    return find(0)
  }
  $('#briefQuery').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      run(search)
    }
  }
  root.onclick = (e) => {
    const b = e.target.closest('[data-brief]')
    if (!b) return
    const action = b.dataset.brief,
      i = +b.dataset.pos
    run(async () => {
      if (action === 'search') return search()
      if (action === 'previous' || action === 'next')
        return find(action === 'previous' ? Math.max(0, cursor - 30) : next)
      if (action === 'choose') return inspect(files[i])
      if (action === 'preview' || action === 'save') {
        check(docs.length && docs.every((d) => d.chosen.size), '請在每份收藏選取至少一段文字')
        const cfg = config(),
          fresh = await readArchives(cfg.sources, api, AbortSignal.timeout(10000))
        valid()
        const result = renderBrief(cfg, fresh)
        if (action === 'preview') {
          $('#briefPreview').innerHTML = '<pre class="briefText">' + esc(result.text) + '</pre>'
          $('#briefPreview').scrollIntoView({ block: 'start' })
          return
        }
        if (changeSource) return changeSource(cfg)
        const graph = chain('戰役助理 · ' + views[cfg.view], ['table', cfg], 'output')
        compile(graph)
        return create(graph)
      }
      const d = docs[i]
      if (!d) return
      if (action === 'earlier' && i > 0) docs.splice(i - 1, 0, docs.splice(i, 1)[0])
      if (action === 'remove') docs.splice(i, 1)
      if (action === 'back' || action === 'more') d.page += action === 'back' ? -1 : 1
      if (action === 'none') d.chosen.clear()
      if (action === 'all') {
        const selection = new Set(d.chosen)
        d.blocks.slice(d.page * 16, d.page * 16 + 16).forEach((_, j) => selection.add(j + d.page * 16))
        check(selection.size <= 48, '每份最多 48 段')
        d.chosen = selection
      }
      paint()
      if (['back', 'more'].includes(action)) $('[data-doc="' + i + '"]').scrollIntoView({ block: 'start' })
    })
  }
  await run(async () => {
    await find(0)
    // A deep link may highlight a row. It never reads content or creates a draft.
    const i = files.findIndex((f) => f.id === preselect)
    if (i >= 0) {
      const row = $('[data-brief=choose][data-pos="' + i + '"]').parentElement
      row.classList.add('highlight')
      row.scrollIntoView({ block: 'nearest' })
    }
  })
}

export function showBriefResult({ show, run, report, ensure, api, closed }) {
  const file = newId('f')
  show(
    '戰役整理結果',
    '<section id="briefOutput" data-task-screen>' +
      '<p>採用 ' +
      report.matched +
      ' 段，略過 ' +
      report.duplicates +
      ' 段重複內容。</p><pre class="briefText">' +
      esc(report.text) +
      '</pre>' +
      field(
        'briefName',
        '另存到虛擬檔案',
        '戰役回顧 ' + new Date().toISOString().slice(0, 10),
        'text',
        'maxlength="100"',
      ) +
      '<p>新增獨立文字副本。啟用雲端備份時，副本會隨存檔備份。保留原本收藏。</p>' +
      '<div class="taskBar">' +
      btn('taskReceipt', '返回任務紀錄', '', '', run.id) +
      '<button type="button" id="saveBrief" class="primary">確認新增檔案</button></div></section>',
  )
  const button = document.getElementById('saveBrief')
  button.onclick = async () => {
    button.disabled = true
    try {
      const title = document.getElementById('briefName').value.trim()
      check(title, '請填寫名稱')
      await ensure()
      check(button.isConnected && button.closest('dialog')?.open, '請重新開啟這份結果')
      await api('core/files', AbortSignal.timeout(10000), {
        op: 'create',
        kind: 'text',
        title,
        text: report.text,
        id: file,
      })
      if (button.isConnected) closed()
    } catch (e) {
      if (button.isConnected) {
        const el = document.getElementById('notice')
        el.textContent = archiveFailure(e).message
        el.hidden = false
        el.scrollIntoView({ block: 'nearest' })
      }
    } finally {
      button.disabled = false
    }
  }
}
