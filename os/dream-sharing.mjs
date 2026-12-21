// Opened only on request from Dream. No excerpts or transcripts are
// downloaded, put in URLs, or written to browser storage by this sheet.
const root = '/api/dream/sharing'
const status = {
  active: '主線可讀取',
  waiting: '候補中',
  paused: '長期記憶已關閉',
  archived: '封存中',
  expired: '已到期',
  clock: '時間需要核對',
  unmatched: '無法核對原角色或小記',
}
const stamp = (ms) => {
  const d = new Date(ms)
  const pad = (n) => String(n).padStart(2, '0')
  return (
    d.getFullYear() +
    '/' +
    pad(d.getMonth() + 1) +
    '/' +
    pad(d.getDate()) +
    ' ' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}

export function openSharing(ctx) {
  const { owner, alive, request, sheet, close, escape: esc, toast, refresh } = ctx
  let sequence = 0,
    timeout,
    controller,
    writing = false,
    receipt = false
  const closeButton =
    '<button type="button" class="dr-ghost" style="min-height:56px" data-s="x">關閉</button>'
  const row = (action, label, hint = '', type = '') =>
    '<button type="button" class="dr-row ' +
    type +
    '" data-s="' +
    action +
    '"><span><b>' +
    esc(label) +
    '</b>' +
    (hint ? '<small>' + esc(hint) + '</small>' : '') +
    '</span></button>'
  const valid = () => alive() && owner() && !document.hidden
  const screen = (title, body, onclick = () => {}, ttl = 120000) => {
    if (!valid()) return
    sheet(
      '<h2 data-dream-sharing style="overflow-wrap:anywhere" tabindex="-1" id="drSharing">' +
        esc(title) +
        '</h2>' +
        body +
        closeButton,
      onclick,
    )
    const h = document.getElementById('drSharing')
    h.closest('[role=dialog]').setAttribute('aria-labelledby', 'drSharing')
    h.focus({ preventScroll: true })
    clearTimeout(timeout)
    timeout = setTimeout(
      () => {
        if (!alive()) return
        close()
        toast('已收起分享設定。需要時可以再開啟。')
      },
      Math.max(1, Math.min(ttl, 120000)),
    )
  }
  function stop() {
    filter = ''
    page = 0
    ++sequence
    clearTimeout(timeout)
    controller?.abort()
    document.removeEventListener('keydown', onKey)
  }
  function onKey(event) {
    if (event.key === 'Escape' && alive()) {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }
  document.addEventListener('keydown', onKey)
  ctx.dispose = stop
  ctx.changed = () => {
    // A delayed change notification from this very write must not
    // dismiss its receipt or the no-retry recovery screen.
    if (writing || receipt || !alive()) return
    close()
    toast('分享設定有變動，請重新開啟。')
  }
  async function run(path, body, next) {
    if (!valid() || writing) return
    controller?.abort()
    controller = new AbortController()
    const ticket = ++sequence
    const update = path === '/revoke'
    receipt = false
    writing = update
    screen('夢境分享管理', '<p role="status">' + (update ? '正在停止分享…' : '正在核對這份存檔…') + '</p>')
    try {
      const out = await request(root + path, { body, signal: controller.signal })
      if (ticket !== sequence || !valid()) return
      writing = false
      receipt = update
      next(out)
    } catch (error) {
      if (ticket !== sequence || !valid()) return
      writing = false
      receipt = true
      const changed = error?.status === 409
      const title = changed ? '分享設定已變動' : update ? '尚未確認撤回結果' : '暫時讀不到分享設定'
      const note = changed
        ? '請先查看最新資料，再選擇要撤回的紀錄。'
        : update
          ? '這次操作可能已經儲存。請重新讀取清單核對結果，系統不會重複送出。'
          : '請確認目前身分與存檔可以使用，再試一次。'
      screen(title, '<p role="alert">' + note + '</p>' + row('reload', '重新讀取清單'), (act) => {
        if (act === 'reload') {
          refresh()
          list()
        }
      })
    }
  }
  let filter = '',
    page = 0
  function list() {
    run('', undefined, ({ groups, until }) => {
      const names = new Map()
      for (const g of groups) names.set(g.name, (names.get(g.name) || 0) + 1)
      const counts = new Map()
      const labels = groups.map((g) => {
        const n = (counts.get(g.name) || 0) + 1
        counts.set(g.name, n)
        return g.name + (names.get(g.name) > 1 ? '（' + n + '）' : '')
      })
      const groupRow = (i) => {
        const g = groups[i]
        return row(
          'group-' + i,
          labels[i],
          g.count +
            ' 筆紀錄 · ' +
            (g.verified ? '目前可讀取 ' + g.active + ' 筆' : '原文保留，主線無法讀取'),
        )
      }
      const pageSize = 8
      const paged = groups.length > pageSize
      const intro = '<p>主線每次最多讀取兩則已授權的夢境片段。查看清單不會增加提示次數。</p>'
      const search =
        '<input type="search" class="dr-inp" style="min-height:56px" aria-label="搜尋角色名稱" ' +
        'autocomplete="off" spellcheck="false" autocorrect="off" maxlength="90" placeholder="搜尋角色名稱" id="drGrantSearch">' +
        '<p class="dr-sub" tabindex="-1" role="status" id="drGrantCount"></p><div id="drGrantRows"></div>'
      const body = groups.length
        ? intro + (paged ? search : labels.map((_, i) => groupRow(i)).join(''))
        : '<p role="status">目前沒有分享紀錄。醒來時可以在小記中選擇分享，預設關閉。</p>'
      // Draw one page at a time. Keep the search in this sheet only.
      const fold = (s) => s.trim().normalize('NFKC').toLocaleLowerCase()
      const namesForSearch = paged ? labels.map(fold) : []
      const draw = (focus = false) => {
        if (!paged || !valid()) return
        const count = document.getElementById('drGrantCount'),
          rows = document.getElementById('drGrantRows')
        if (!count || !rows) return
        const needle = fold(filter)
        const hit = []
        namesForSearch.forEach((s, i) => {
          if (s.includes(needle)) hit.push(i)
        })
        const pages = Math.max(1, Math.ceil(hit.length / pageSize))
        page = Math.min(Math.max(0, page), pages - 1)
        const start = page * pageSize,
          end = Math.min(start + pageSize, hit.length)
        count.textContent = hit.length
          ? '第 ' + (start + 1) + '–' + end + ' 組，共 ' + hit.length + ' 組'
          : '找不到符合的角色'
        const nav = (key, text) =>
          '<button type="button" style="min-height:56px" class="dr-link" data-s="' +
          key +
          '">' +
          text +
          '</button>'
        rows.innerHTML =
          hit.slice(start, end).map(groupRow).join('') +
          (pages > 1
            ? '<div class="dr-pair">' +
              (page ? nav('prev', '上一頁') : '') +
              (page < pages - 1 ? nav('next', '下一頁') : '') +
              '</div>'
            : '')
        if (focus) {
          count.focus({ preventScroll: true })
          count.scrollIntoView({ block: 'start' })
        }
      }
      screen(
        '夢境分享管理',
        body,
        (act) => {
          if (paged && (act === 'prev' || act === 'next')) {
            page += act === 'next' ? 1 : -1
            draw(true)
            return
          }
          const match = /^group-(\d+)$/.exec(act)
          if (match && groups[+match[1]]) review(groups[+match[1]].group, labels[+match[1]])
        },
        until - Date.now(),
      )
      if (!paged) {
        filter = ''
        page = 0
        return
      }
      const input = document.getElementById('drGrantSearch')
      if (!input) return
      input.value = filter
      input.oninput = () => {
        page = 0
        filter = input.value
        draw()
      }
      draw()
    })
  }
  function review(group, label) {
    run('/review', { group, origin: ctx.origin }, (data) => {
      const { items, revision, here, until } = data
      if (!items?.length) {
        list()
        return
      }
      const remaining = () => until - Date.now()
      const itemName = (x, i) => {
        if (!x.name) return '無法核對的紀錄 ' + (i + 1)
        const same = items.filter((y) => x.name === y.name)
        const n = same.length > 1 ? '（' + (same.indexOf(x) + 1) + '）' : ''
        const mark = x.token === here ? ' · 正在看的夢' : ''
        return '「' + x.name + '」' + n + mark
      }
      const info = (x) =>
        [
          status[x.status],
          x.resumed ? '已回到夢裡' : '',
          x.expiresAt ? stamp(x.expiresAt) + (x.status === 'expired' ? ' 到期，已停止提供' : ' 到期') : '',
        ]
          .filter(Boolean)
          .join(' · ')
      const body =
        '<p>每次分享有效 14 天。選取一筆即可確認撤回，原文與聊天記錄都會保留。</p>' +
        (items.some((x) => x.status === 'waiting')
          ? '<p>前兩筆失效或撤回時，候補片段可能會遞補。</p>'
          : '') +
        (items.some((x) => x.status === 'archived' || x.status === 'paused')
          ? '<p>拿回封存的夢或開啟長期記憶時，未到期的授權可能恢復。</p>'
          : '') +
        items.map((x, i) => row('one-' + i, itemName(x, i), info(x))).join('') +
        (items.length > 1
          ? row('all', '全部停止分享', '只處理上面列出的 ' + items.length + ' 筆紀錄', 'danger')
          : '') +
        row('list', '返回角色清單')
      screen(
        label,
        body,
        (act) => {
          if (act === 'list') return list()
          const match = /^one-(\d+)$/.exec(act)
          if (act !== 'all' && !match) return
          const entry = match && items[+match[1]]
          const target = entry ? entry.token : 'all'
          const title = entry ? '停止分享這一筆？' : '停止這 ' + items.length + ' 筆分享？'
          const summary = entry ? itemName(entry, +match[1]) + ' · ' + info(entry) : '本頁列出的所有紀錄'
          const message =
            '<p class="dr-quote">' +
            esc(label) +
            ' · ' +
            esc(summary) +
            '</p>' +
            '<p>保留原夢、小記和過去的對話。已送到模型的片段無法收回。其他角色不受影響。</p>' +
            (entry && entry.sharedAt ? '<p>分享於 ' + stamp(entry.sharedAt) + '</p>' : '') +
            (entry?.status === 'active' && items.some((x) => x.status === 'waiting')
              ? '<p>撤回這一筆後，候補片段會遞補。</p>'
              : '') +
            row('stop-sharing', '確認停止分享', '', 'danger') +
            row('cancel', '取消')
          screen(
            title,
            message,
            (a) => {
              if (a === 'cancel') return review(group, label)
              if (a !== 'stop-sharing') return
              run('/revoke', { group, revision, target, confirm: true }, (result) => {
                if (!Number.isInteger(result.removed) || result.removed < 1) throw Error('receipt')
                refresh()
                screen(
                  '已停止分享',
                  '<p role="status">已撤回 ' +
                    result.removed +
                    ' 筆。原本的夢境與小記都保留。</p>' +
                    row('list', '查看最新清單'),
                  (action) => {
                    if (action === 'list') list()
                  },
                )
              })
            },
            remaining(),
          )
        },
        remaining(),
      )
    })
  }
  list()
}
