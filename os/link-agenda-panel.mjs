// Local comparison is deliberately separate from voting. The private
// result never becomes a payload for a group action, a model or analytics.
import { describe, phase } from './link-plans.mjs'

const states = {
  linked: '已經加入個人行事曆，這次不會重複新增。',
  edited: '你改過這筆個人待辦，會保留你編輯的版本。',
  done: '你已完成這筆個人待辦，這次不會再新增。',
}
const problems = {
  calendar_unavailable: '暫時無法讀完整行事曆，請稍後再比對。',
  plan_unavailable: '目前無法連上群組，請稍後重新核對。',
  plan_missing: '揪團已結束、取消或你目前無法查看。',
  profile_changed: '帳號或使用中的身分已改變，請重新開啟。',
  read_only: '這個分頁目前無法寫入，請從可編輯的分頁加入。',
  approval_ended: '兩分鐘的核對時間已過，請重新確認。',
  plan_changed: '投票或待辦已變更，請重新核對。',
  not_confirmed: '還沒敲定時間。',
}
const matches = (a, p) =>
  !!a &&
  !!p &&
  a.id === p.id &&
  a.title === p.title &&
  a.chosen === p.chosen &&
  a.minutes === p.minutes &&
  JSON.stringify(a.starts) === JSON.stringify(p.starts)
const show = (p, i) => describe(p.starts[i], p.minutes)
export function appointmentPanel({
  W,
  room,
  el,
  button,
  acts,
  lead,
  text,
  plan,
  now,
  live,
  draw,
  wake,
  choose,
}) {
  let current = null
  const call = (body, signal) => W.api('/api/link/agenda', { method: 'POST', body, signal })
  function stop() {
    const old = current
    current = null
    if (!old) return
    clearTimeout(old.timer)
    old.controller?.abort()
    if (old.ticket) call({ action: 'drop', ticket: old.ticket }).catch(() => {})
  }
  function back() {
    if (!current) return false
    if (current.action === 'add') return true
    stop()
    draw()
    return true
  }
  function compatible(p) {
    if (current && !matches(current.snapshot, p)) stop()
  }
  function change(value) {
    if (current) clearTimeout(current.timer)
    current = value
    draw()
  }
  async function run(action) {
    if (!live() || !plan()) return
    const p = plan()
    const write = action === 'add'
    const body = write ? { action, ticket: current?.ticket, confirm: true } : { action, room, id: p.id }
    if (write && !body.ticket) return
    if (write) current.ticket = null
    stop()
    const controller = new AbortController()
    const op = { snapshot: p, action, controller }
    change(op)
    function problem(error) {
      if (current !== op || !live()) return
      const reason = error?.message
      const fallback = write
        ? '尚未確認是否儲存。請回到活動，重新核對個人待辦。'
        : '暫時讀不到資料，請回到活動重試。'
      change({ snapshot: p, problem: problems[reason] || fallback })
      wake()
    }
    op.timer = setTimeout(() => {
      controller.abort()
      problem()
    }, 18000)
    try {
      const reply = await call(body, controller.signal)
      if (current !== op || !live()) return
      if (write) {
        if (reply?.saved !== true) throw Error()
        change({ snapshot: p, saved: true })
        return
      }
      if (!matches(reply, plan())) throw Error('plan_changed')
      if (action === 'check') {
        if (
          !Array.isArray(reply.counts) ||
          reply.counts.length !== (p.chosen ? 1 : p.starts.length) ||
          !reply.counts.every((x) => x && [x.overlap, x.day].every((n) => Number.isSafeInteger(n) && n >= 0))
        )
          throw Error()
        change({ snapshot: p, counts: reply.counts })
      } else if (Object.hasOwn(states, reply.state)) {
        change({ snapshot: p, notice: states[reply.state] })
      } else {
        if (!['ready', 'removed'].includes(reply.state) || !reply.ticket) throw Error()
        change({ snapshot: p, ticket: reply.ticket, again: reply.state === 'removed' })
      }
    } catch (e) {
      problem(e)
    }
  }
  function buttons(p) {
    const check = button('calendar', '對照我的行事曆', () => run('check'))
    if (p.chosen)
      return acts(
        check,
        button('add-event', '加入行事曆', () => run('review'), 'wk-btn'),
      )
    return acts(check)
  }
  function view() {
    const { action, snapshot: p, problem, notice, saved, ticket, again, counts } = current
    const fields = [lead(p.title, p.chosen ? '已敲定 · ' + show(p, p.chosen - 1) : '只供自己查看 · 不會投票')]
    const exit = button('back', '回到揪團', back)
    if (action) {
      fields.push(
        el('p.lk-p', { role: 'status', text: action === 'add' ? '正在儲存個人副本⋯' : '正在核對這場揪團⋯' }),
      )
      if (action !== 'add') fields.push(acts(exit))
    } else if (problem) {
      fields.push(el('p.lk-p', { role: 'alert', text: problem }), acts(exit))
    } else if (saved || notice) {
      fields.push(
        el('p.lk-plan-card', { role: 'status', text: notice || '已加入個人待辦和行事曆。' }),
        text('可在「工作空間 → 待辦」編輯或匯出。這份副本和群內活動分開保存，取消活動後仍會保留。'),
        acts(exit),
      )
    } else if (ticket) {
      fields.push(
        text(
          again
            ? '你刪除過上一份個人副本。再次加入會建立一份新的待辦。'
            : '將活動名稱、起訖時間存成一件個人待辦，在餘溫行事曆顯示。',
          'lk-plan-card',
        ),
        text('若已開啟雲端存檔，副本也會備份。角色和行事曆自動訂閱不會收到。未加入裝置日曆。'),
        text('群內取消後，副本仍會保留。這一步不會回覆投票或通知群友。'),
        acts(
          exit,
          button('save-event', again ? '確認重新加入' : '確認加入', () => run('add'), 'wk-btn'),
        ),
      )
    } else if (counts) {
      fields.push(
        text('只比對餘溫的未完成待辦、計畫、提醒、約定及已參加的活動。沒有結束時間的項目按開始時間計算。'),
      )
      const free = []
      counts.forEach(({ overlap, day }, i) => {
        const when = p.chosen ? p.chosen - 1 : i
        if (!overlap && !day) free.push(when + 1)
        fields.push(
          el('div.lk-plan-card', { 'data-conflict': when + 1 }, [
            el('b', { text: show(p, when) }),
            el('span.lk-plan-meta', {
              text:
                (overlap ? overlap + ' 件時間重疊' : '未見時間重疊') +
                (day ? ' · 另有 ' + day + ' 件全天事項' : ''),
            }),
          ]),
        )
      })
      fields.push(text('只看這次比對的結果，不讀取裝置日曆，也不會傳給群友。'))
      if (phase(p, now()) === 'open' && free.length) {
        const fill = button(
          'free',
          '勾選 ' + free.length + ' 個時段',
          () => {
            if (phase(p, now()) !== 'open') {
              stop()
              draw('投票已截止。')
              wake()
              return
            }
            stop()
            choose(free)
          },
          'wk-btn',
        )
        fields.push(
          text('只勾選沒有重疊且沒有全天事項的時段。會取代畫面上的勾選，仍要核對後才會送出。'),
          acts(exit, fill),
        )
      } else fields.push(acts(exit))
      fields.push(button('again', '重新比對', () => run('check'), 'lk-link'))
    }
    return fields
  }
  return {
    stop,
    back,
    buttons,
    compatible,
    view,
    active: () => !!current,
    title: () => (current?.counts || current?.action === 'check' ? '對照我的行事曆' : '個人行事曆'),
  }
}
