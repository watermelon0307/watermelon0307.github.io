// 捷徑挑選格（WARMTH DESK）：主畫面「＋」面板與「我的 → 桌面與捷徑」共用。
// 這裡只負責「想加哪些、想移除哪些」，真正改排版的是用它的那一頁。資料來源只有 os/desk.js。
// Generated from os/i18n.js by tools/check/offline-carry.mjs --write.
const deskTexts = {
  "dialog": ["新增到主畫面","添加到主屏幕","ホーム画面に追加","홈 화면에 추가","Add to home"],
  "title": ["自訂桌面","自定义桌面","ホームをカスタマイズ","홈 화면 꾸미기","Customize home"],
  "tab.sc": ["捷徑","快捷方式","ショートカット","바로가기","Shortcuts"],
  "tab.w": ["小組件","小组件","ウィジェット","위젯","Widgets"],
  "search": ["搜尋功能","搜索功能","機能を検索","기능 검색","Search features"],
  "none": ["找不到這個功能","找不到这个功能","見つかりませんでした","찾을 수 없어요","Nothing found"],
  "n": ["已選擇 {n} 個","已选择 {n} 个","{n} 件を選択","{n}개 선택","{n} selected"],
  "rm": ["移除 {n} 個","移除 {n} 个","{n} 件を外す","{n}개 제거","{n} to remove"],
  "comma": ["，","，","、",", ",", "],
  "apply": ["套用桌面捷徑","应用桌面快捷方式","ホームに適用","홈 화면에 적용","Apply to home"],
  "unsaved": ["這次的排列還沒存好。請騰出裝置空間後重試。","这次的排列还没存好。请腾出设备空间后重试。","変更が未保存です。空き容量を確保してから再試行してください。","아직 저장되지 않았어요. 공간을 확보하고 다시 시도하세요.","Changes aren’t saved. Free some space and try again."],
  "other": ["其他視窗已更新桌面。目前的排列只留在這個視窗。","其他窗口已更新桌面。当前布局只保留在这个窗口。","別の画面で更新されました。今の配置はこの画面にのみ残っています。","다른 창에서 변경됐어요. 현재 배열은 이 창에만 남아 있어요.","Another window changed Home. This layout is only in this window."],
  "preserved": ["讀不到原本的桌面。請檢查瀏覽器儲存權限或更新餘溫後再試。原檔會保留。","无法读取原来的桌面。请检查浏览器存储权限或更新余温后再试。原文件会保留。","元の配置は保持しています。ブラウザの保存設定やアプリの更新を確認してください。","원래 배열은 보관돼요. 브라우저 저장 권한과 앱 업데이트를 확인하세요.","Original layout preserved. Check browser storage permissions or update WARMTH, then try again."],
  "retry": ["重試儲存","重试保存","保存を再試行","저장 재시도","Retry save"],
  "read": ["重新讀取","重新读取","読み直す","다시 불러오기","Reload saved layout"],
  "discard": ["未儲存的桌面修改將會消失。要載入已儲存的版本嗎？","未保存的桌面修改将会消失。要加载已保存的版本吗？","未保存の変更を破棄して保存済みの配置を読み直しますか？","저장되지 않은 변경 사항을 버리고 다시 불러올까요?","Discard unsaved changes and reload the saved layout?"],
  "export": ["下載目前排列","下载当前布局","今の配置をダウンロード","현재 배열 다운로드","Download this layout"],
  "privacy": ["下載檔案可能包含小組件的照片、便條與待辦，請妥善保管。","下载的文件可能包含小组件的照片、便签与待办，请妥善保管。","写真、メモ、タスクを含む場合があります。ファイルは安全に保管してください。","사진과 메모, 할 일이 포함될 수 있어요. 파일을 안전하게 보관하세요.","The file can include widget photos, notes and tasks. Keep it private."],
  "failed": ["未能下載，請檢查瀏覽器設定","未能下载，请检查浏览器设置","ブラウザのダウンロード設定を確認してください","브라우저 다운로드 설정을 확인하세요","Download unavailable. Check your browser settings."],
  "done": ["桌面已更新","桌面已更新","ホームを更新しました","홈 화면을 바꿨어요","Home updated"],
  "gone": ["已移除「{n}」","已移除“{n}”","「{n}」を外しました","{n} 아이콘을 뺐어요","Removed {n}"],
  "changed": ["桌面已變更，保留目前的排列","桌面已变更，保留当前排列","ホームの配置が変わったため、今の配置を保持しました","홈 화면이 바뀌어 현재 배치를 유지했어요","Home changed. Your latest layout was kept."],
  "undo": ["復原","撤销","元に戻す","되돌리기","Undo"],
  "keep": ["移除捷徑不會刪除功能或資料。","移除快捷方式不会删除功能或数据。","外しても機能とデータは残ります。","제거해도 기능과 데이터는 남아요.","Removing a shortcut keeps its data."],
  "reset": ["恢復預設排列","恢复默认排列","配置を初期状態に戻す","기본 배열로 되돌리기","Reset layout"],
  "reset.ask": ["圖示回到預設排列，功能與資料都會保留。","图标回到默认排列，功能与数据都会保留。","アイコンの配置だけを戻します。機能とデータは残ります。","아이콘 배열만 되돌려요. 기능과 데이터는 그대로예요.","Only the icon layout resets. Features and data stay."],
  "reset.go": ["恢復","恢复","戻す","되돌리기","Reset"],
  "reset.done": ["已恢復預設排列","已恢复默认排列","配置を戻しました","기본 배열로 되돌렸어요","Layout reset"],
  "cancel": ["取消","取消","キャンセル","취소","Cancel"],
  "close": ["關閉","关闭","閉じる","닫기","Close"],
  "talkpack": ["聊天組合包","聊天组合包","チャットパック","채팅 팩","Chat pack"],
  "pack.go": ["去解鎖","去解锁","入手する","받으러 가기","Get it"],
  "pack.tip": ["情侶空間、信箱和通信在聊天組合包裡","情侣空间、信箱和通信在聊天组合包里","カップル、手紙、通話はチャットパックにあります","커플, 우편함, 통화는 채팅 팩에 있어요","Couple, Letters and Phone come in the chat pack"],
  "moved": ["信箱、通信收進聊天組合包","信箱、通信收进聊天组合包","手紙と電話はチャットパックへ","우편함·전화는 채팅 팩으로","Mail and Phone: now in Chat pack"],
  "g.pick": ["常加的","常用","よく使う","자주 추가","Popular"],
  "g.social": ["聊天與陪伴","聊天与陪伴","会話","대화","Chat"],
  "g.life": ["生活","生活","暮らし","생활","Life"],
  "g.world": ["探索與遊戲","探索与游戏","探索とゲーム","탐험·게임","Explore & play"],
  "g.create": ["創作與學習","创作与学习","創作と学び","창작·학습","Create & learn"],
  "g.chizu": ["芝芝","芝芝","チーズ","치즈","CHIZU"],
  "g.system": ["系統","系统","システム","시스템","System"],
  "g.mine": ["我的 App","我的 App","自作アプリ","내 앱","My apps"]
}

const D = () => window.WarmthDesk
export const T = (k, vars) => {
  const row = deskTexts[k]
  const s = window.WarmthI18n?.t('desk.' + k) ||
    row?.[D()?.languageIndex?.() || 0] || row?.[0] || k
  return vars ? s.replace(/\{(\w+)\}/g, (_, x) => vars[x]) : s
}
export function el(tag, cls, text) {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text != null) n.textContent = text
  return n
}
const NS = 'http://www.w3.org/2000/svg'
export function svg(d, size = 24, width = 1.6) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path')
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v)
  p.setAttribute('d', d)
  s.append(p)
  return s
}
/** 圖示磚：自己做的 App 用它的圖，其他用線稿 */
export function tile(it, size = 26) {
  const box = el('span', 'dk-ic')
  if (it.img) { const i = new Image(); i.src = it.img; i.alt = ''; i.draggable = false; box.append(i) } else box.append(svg(it.d, size))
  return box
}
let pendingStyles
export function css() {
  const old = document.getElementById('dk-css')
  if (old?.sheet) return Promise.resolve(true)
  if (pendingStyles) return pendingStyles
  const link = old || document.createElement('link')
  pendingStyles = new Promise(resolve => {
    const timer = setTimeout(() => finish(!!link.sheet), 12000)
    function finish(ok) {
      clearTimeout(timer)
      link.onload = link.onerror = null
      if (!ok) link.remove()
      resolve(ok)
    }
    link.onload = () => finish(true)
    link.onerror = () => finish(false)
    if (!old) {
      link.id = 'dk-css'
      link.rel = 'stylesheet'
      link.href = new URL('desk.css', import.meta.url).href
      document.head.append(link)
    }
  }).finally(() => { pendingStyles = null })
  return pendingStyles
}
export const button = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; if (run) b.addEventListener('click', run); return b }
const CHECK = 'M6.5 12.5l3.6 3.6 7.4-8'
const fold = (s) => (window.top.WarmthSearch?.fold || ((x) => x.normalize('NFKC').toLowerCase()))(String(s))

/** host 裡畫出搜尋、分類、圖示格。on＝目前在桌面上的 id；change(add, del) 每次勾選都會呼叫 */
export function picker(host, on, change) {
  css()
  const now = new Set(on), want = new Set(on)
  const visible = new Map()
  let group = 'pick', q = ''
  const bar = el('label', 'dk-q'), input = el('input')
  input.type = 'search'; input.placeholder = T('search'); input.setAttribute('aria-label', T('search')); input.autocomplete = 'off'
  bar.append(svg('M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4', 17, 1.7), input)
  const chips = el('div', 'dk-chips'), grid = el('div', 'dk-grid'), none = el('p', 'dk-none', T('none'))
  chips.setAttribute('role', 'group')
  const groups = D().groups()
  const lookup = D().createLookup?.() || (ids=>ids.map(id=>D().item(id)))
  const diff = () => [[...want].filter((x) => !now.has(x)), [...now].filter((x) => !want.has(x))]
  function draw() {
    const seen = new Set(), key = fold(q.trim())
    for (const c of chips.children) c.setAttribute('aria-pressed', String(!key && c.dataset.g === group))
    chips.hidden = !!key
    const ids = key ? groups.flatMap((g) => g[2]) : (groups.find((g) => g[0] === group) || groups[0])[2]
    const list = lookup(ids.filter((id) => !seen.has(id) && seen.add(id))).filter((it) => it && (!key || fold(it.n + ' ' + it.n0 + ' ' + it.k).includes(key)))
    if (key) {
      // 名稱優先，只有關鍵字符合時，直達功能的捷徑排在整個 App 前面。同級保留原本順序。
      const rank = (it) => {
        const names = [fold(it.n), fold(it.n0)]
        if (names.includes(key)) return 0
        if (names.some(n => n.includes(key))) return 1
        return D().isShortcut(it.id) ? 2 : 3
      }
      list.sort((a, b) => rank(a) - rank(b))
    }
    // Move matching buttons in place. A query that narrows the results
    // should not restart PNG decoding or replace focused controls.
    const keep = new Set(list.map(it => it.id))
    for (const [id, old] of visible) if (!keep.has(id)) {
      old.node.remove()
      visible.delete(id)
    }
    let cursor = grid.firstChild
    for (const it of list) {
      const old = visible.get(it.id)
      let b = old?.node
      if (!b || old.img !== it.img || old.d !== it.d) {
        const mark = el('i', 'dk-ck')
        b = button('dk-app')
        b.dataset.id = it.id
        mark.append(svg(CHECK, 14, 2.6))
        const box = tile(it); box.append(mark)
        b.append(box, el('b', '', it.n))
        if (old) {
          if (cursor === old.node) cursor = cursor.nextSibling
          old.node.remove()
        }
        visible.set(it.id, {node:b,img:it.img,d:it.d})
      } else if (b.lastChild.textContent !== it.n) b.lastChild.textContent = it.n
      const pressed = String(want.has(it.id))
      if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed)
      if (cursor !== b) grid.insertBefore(b, cursor)
      else cursor = cursor.nextSibling
    }
    none.hidden = list.length > 0
  }
  for (const [g, zh] of groups) {
    const c = button('dk-chip', T('g.' + g) || zh, () => { group = g; draw(); grid.parentElement.scrollTop = 0; c.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) })
    c.dataset.g = g
    chips.append(c)
  }
  input.addEventListener('input', e => {
    if (e.isComposing) return
    q = input.value
    draw()
  })
  // Some keyboards omit the last non-composing input event.
  input.addEventListener('compositionend', () => {
    queueMicrotask(() => {
      if (input.isConnected && q !== input.value) { q = input.value; draw() }
    })
  })
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.dk-app')
    if (!b) return
    const id = b.dataset.id
    want.has(id) ? want.delete(id) : want.add(id)
    b.setAttribute('aria-pressed', String(want.has(id)))
    change(...diff())
  })
  const box = el('div', 'dk-scroll')
  box.append(grid, none)
  host.append(bar, chips, box)
  draw()
  return { diff, box, sync(ids) { now.clear(); want.clear(); for (const x of ids) { now.add(x); want.add(x) } draw(); change([], []) } }
}
/** 「已選擇 2 個，移除 1 個」 */
export const count = (add, del) => T('n', { n: add.length }) + (del.length ? T('comma') + T('rm', { n: del.length }) : '')

/** 組合包還沒取得：說一聲在哪裡拿（裡面的 App 這時候挑不到）。before＝離開前要先做的事 */
export function packTip(box, before) {
  const D = window.WarmthDesk, got = D.got()
  for (const k of Object.keys(D.PACKS)) {
    if (D.PACKS[k].every((id) => got.includes(id))) continue
    const row = el('div', 'dk-tip dk-pack')
    row.append(el('span', '', T('pack.tip')), button('dk-link', T('pack.go'), () => { before?.(); window.WOS.go('Market.html#' + k) }))
    box.append(row)
  }
}

/** 下方的一行提示，可以帶一顆按鈕（復原） */
export function snack(text, label, run, ms) {
  const styles = css()
  document.querySelector('.dk-snack')?.remove()
  document.dispatchEvent(new Event('wos:library'))   // 收起前一則提示和「聊天在這裡」
  const s = el('div', 'dk-snack')
  const W = window.WOS, owner = W?.draftOwner?.()
  const current = () => W?.isCurrentProfile?.() !== false && owner === W?.draftOwner?.()
  let action, frame, timer, offVisible, offOwner
  let done = false, visible = true, ready = false, hover = false, held = null
  let remaining = ms || (label ? 6500 : 2600)
  const stop = () => {
    clearTimeout(timer)
    if (frame != null) cancelAnimationFrame(frame)
    frame = timer = null
  }
  function dismiss() { finish(true) }
  function finish(now) {
    if (done) return
    done = true
    stop()
    document.removeEventListener('wos:library', dismiss)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('pagehide', dismiss)
    window.removeEventListener('blur', release)
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', release, true)
    offVisible?.()
    offOwner?.()
    if (action) action.disabled = true
    if (now) { s.remove(); return }
    s.classList.add('out')
    setTimeout(() => s.remove(), 200)
  }

  // Give the user the full interval after the first visible paint. Do
  // not count a long main-thread stall as time available for Undo.
  function check() {
    if (done) return
    stop()
    if (!s.isConnected || !current()) return dismiss()
    if (!visible || document.hidden) {
      // A finger can be lifted outside a parked frame.
      held = null
      hover = false
      return
    }
    if (!ready || hover || held !== null || (action && document.activeElement === action)) return
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(tick)
    })
  }
  function tick() {
    const step = Math.min(1000, remaining)
    timer = setTimeout(() => {
      if (!s.isConnected || !current()) return dismiss()
      if (document.hidden || !visible) return check()
      remaining -= step
      if (remaining > 0) tick()
      else finish(false)
    }, step)
  }
  function release(e) {
    if (e.type === 'blur') hover = false
    else if (held !== e.pointerId) return
    held = null
    check()
  }
  s.setAttribute('role', 'status')
  s.append(el('span', '', text))
  if (label) {
    action = button('', label, () => {
      if (done || action.disabled || !visible || document.hidden || !s.isConnected) return
      if (!current()) return dismiss()
      finish(false)
      run()
    })
    action.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = true; stop() } })
    action.addEventListener('pointerleave', () => { hover = false; check() })
    action.addEventListener('pointerdown', e => { if (e.isPrimary) { held = e.pointerId; stop() } })
    action.addEventListener('focus', stop)
    action.addEventListener('blur', check)
    action.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); dismiss() }
    })
    window.addEventListener('blur', release)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    s.append(action)
  }
  if (!current()) return dismiss()
  document.body.append(s)
  document.addEventListener('wos:library', dismiss)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('pagehide', dismiss)
  offVisible = W?.onVisibility?.(show => { visible = show; check() })
  offOwner = W?.onOwnerChange?.(dismiss)
  styles.then(ok => {
    if (done) return
    if (!ok) {
      // A first visit while offline may not have the optional stylesheet.
      s.style.cssText = 'position:fixed;inset:auto 12px calc(12px + env(safe-area-inset-bottom)) 12px;z-index:2147482001;padding:8px;background:Canvas;color:CanvasText'
      if (action) action.style.minHeight = '44px'
    }
    ready = true
    check()
  })
}
