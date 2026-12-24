// Local comparison is deliberately separate from voting. The private
// result never becomes a payload for a group action, a model or analytics.
import { describe, phase, localMinute, minute, proposedTimes, optionsFor } from './link-plans.mjs'

const states = {
  linked: '已經加入個人行事曆，這次不會重複新增。',
  edited: '你改過這筆個人待辦，會保留你編輯的版本。',
  done: '你已完成這筆個人待辦，這次不會再新增。',
}
const problems = {
  guest_unavailable: '暫時無法比對角色。請確認全員同意使用 AI，角色生活已開啟，也能查看角色的手機與行程。仍可只比對自己的行程。',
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
  guest = () => null,
  latest,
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
  function revoke(note = '角色或分享權限有變動，請重新比對。') {
    if (!current?.guest) return
    stop()
    draw(note + ' 沒有改動勾選或送票。')
  }
  const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
  const elapsed = op => Math.max(performance.now() - op.time, Date.now() - op.started)
  function compatible(p) {
    const op = current
    if (op?.guest) {
      if (!matches(op.snapshot, p) || p.vote !== op.snapshot.vote ||
          phase(p, now()) !== 'open' || latest()?.audienceVersion !== op.version ||
          JSON.stringify(guest()) !== JSON.stringify(op.guest) || zone() !== op.zone) {
        stop()
        return false
      }
    } else if (op && !matches(op.snapshot, p)) stop()
    return true
  }
  function validGuest(op) {
    if (current !== op || !live()) return false
    if (performance.now() < op.time || Date.now() < op.started || elapsed(op) >= 120000) {
      revoke('比對已過期，請重新比對。')
      return false
    }
    if (compatible(plan())) return true
    draw('揪團、時區或角色權限有變動，請重新比對。尚未送票。')
    wake()
    return false
  }
  function freeSlots(counts) {
    // Estimated availability is useful to see, but does not preselect
    // anything. A member may always pick those times by hand.
    return counts.flatMap(({ overlap, day, guest }, i) =>
      !overlap && !day && guest === 'saved' ? [i + 1] : [])
  }
  async function compare(invited, prior = null) {
    if (!live() || !plan() || !invited || (prior && !validGuest(prior))) return
    const p = plan()
    if (phase(p, now()) !== 'open' || JSON.stringify(guest()) !== JSON.stringify(invited))
      return draw('時段或角色有變動，請回到揪團重試。')
    stop()
    const op = {
      // A refresh can replace or edit the existing ballot. Retain only
      // the fields needed for comparison, independent of the live row.
      action: 'checkGuest', controller: new AbortController(),
      snapshot: { id: p.id, title: p.title, vote: p.vote, starts: p.starts.slice(),
        minutes: p.minutes, chosen: p.chosen },
      time: prior?.time ?? performance.now(), started: prior?.started ?? Date.now(),
      version: latest().audienceVersion, zone: zone(), guest: { ...invited }, applying: !!prior,
    }
    current = op
    draw()
    op.timer = setTimeout(() => {
      if (validGuest(op)) revoke('目前無法核對這場揪團，請稍後重試。')
    }, Math.max(0, Math.min(18000, 120000 - elapsed(op))))
    try {
      const result = await call({
        action: op.action, room, id: p.id, guest: invited,
        audienceVersion: op.version, vote: p.vote,
      }, op.controller.signal)
      if (!validGuest(op)) return
      clearTimeout(op.timer)
      if (!matches(result, op.snapshot) || result.zone !== op.zone ||
          typeof result.revision !== 'string' || !/^[a-f0-9]{64}$/.test(result.revision) ||
          !Array.isArray(result.counts) || result.counts.length !== p.starts.length ||
          !result.counts.every(x => x && ['saved', 'busy', 'routine'].includes(x.guest) &&
            [x.overlap, x.day].every(n => Number.isSafeInteger(n) && n >= 0)))
        throw Error('plan_changed')
      if (prior) {
        if (prior.revision !== result.revision || result.counts.some(({overlap, day, guest}, i) => {
          const old = prior.counts[i]
          return old.overlap !== overlap || old.day !== day || old.guest !== guest
        }))
          return revoke('角色、行程或作息已變更，請重新比對。')
        const slots = freeSlots(result.counts)
        stop()
        if (slots.length) choose(slots)
        else draw('沒有可直接勾選的時段。')
        return
      }
      op.action = null
      op.counts = result.counts.map(({overlap, day, guest}) => ({ overlap, day, guest }))
      op.revision = result.revision
      op.timer = setTimeout(() => {
        if (current === op && live()) revoke('兩分鐘已過，請重新比對。')
      }, Math.max(0, 120000 - elapsed(op)))
      draw()
    } catch (error) {
      if (!validGuest(op)) return
      const reason = error?.message
      revoke(Object.hasOwn(problems, reason) ? problems[reason] : '目前無法比對，請稍後重試。')
      wake()
    }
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
    const invited = phase(p, now()) === 'open' && guest()
    return invited ? acts(check, button('calendar-guest', '也對照角色作息', () => compare(invited))) : acts(check)
  }
  function view() {
    const op = current
    const { action, snapshot: p, problem, notice, saved, ticket, again, counts } = op
    const fields = [lead(p.title, p.chosen ? '已敲定 · ' + show(p, p.chosen - 1) : '只供自己查看 · 不會投票')]
    const exit = button('back', '回到揪團', back)
    if (action) {
      fields.push(
        el('p.lk-p', { role: 'status', text: action === 'add' ? '正在儲存個人副本⋯' : op.applying ? '正在重新核對作息和投票⋯' : '正在核對這場揪團⋯' }),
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
        text(op.guest ? '只對照餘溫行程和角色當地作息。結果留在本機，不會替角色答應出席。'
          : '只比對餘溫的未完成待辦、計畫、提醒、約定及已參加的活動。沒有結束時間的項目按開始時間計算。'),
      )
      if (op.guest) fields.push(
        text('「' + op.guest.name + '」沒有當日日程時，按平日作息推估。'),
      )
      const free = op.guest ? freeSlots(counts) : []
      counts.forEach(({ overlap, day, guest: role }, i) => {
        const when = p.chosen ? p.chosen - 1 : i
        if (!op.guest && !overlap && !day) free.push(when + 1)
        fields.push(
          el('div.lk-plan-card', { 'data-conflict': when + 1 }, [
            el('b', { text: show(p, when) }),
            el('span.lk-plan-meta', {
              text:
                (op.guest ? '我的行程' + (overlap ? '有 ' : '') : '') +
                (overlap ? overlap + ' 件時間重疊' : '未見時間重疊') +
                (day ? ' · 另有 ' + day + ' 件全天事項' : ''),
            }),
            ...(op.guest ? [el('span.lk-plan-meta', {
              text: role === 'busy' ? '角色作息有衝突' : role === 'saved' ? '角色日程有空' : '角色可能有空 · 按作息推估',
            })] : []),
          ]),
        )
      })
      if (op.guest) {
        fields.push(text('只勾選你沒有重疊或全天事項，且角色已存日程有空的時段。推估時段可回去手動選。'))
        if (free.length && phase(p, now()) === 'open') {
          fields.push(text('會取代目前的勾選。回到揪團核對後才能送票。'),
            acts(exit, button('free-guest', '核對並勾選 ' + free.length + ' 個時段', () => compare(op.guest, op), 'wk-btn')))
        } else fields.push(text('沒有可直接勾選的時段。'), acts(exit))
        fields.push(button('again', '重新比對', () => compare(op.guest), 'lk-link'))
        return fields
      }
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
    revoke,
    busy: () => !!current?.action,
    view,
    active: () => !!current,
    title: () => current?.guest ? '對照我和角色的行程' : (current?.counts || current?.action === 'check' ? '對照我的行事曆' : '個人行事曆'),
  }
}

// Read-only before a poll exists. An alternative changes only the local
// form. A subsequent create uses the normal review and audience checks.
export function proposalPanel({ W, room, el, button, acts, lead, text, guest = () => null, form, latest, now, live, draw, warn, wake }) {
  let current
  const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
  function stop() {
    const old = current
    current = null
    if (!old) return
    clearTimeout(old.timer)
    old.controller.abort()
  }
  function back(message = '') {
    if (!current) return false
    stop()
    draw(message)
    return true
  }
  function compatible() {
    const op = current
    if (!op) return true
    if (op.guest && JSON.stringify(guest()) !== JSON.stringify(op.guest)) {
      back('帶來的角色或分享權限有變動，請重新比對。')
      return false
    }
    if (latest()?.audienceVersion !== op.version || !form() || op.zone !== zone()) {
      back('成員或時區有變動，請重新比對。')
      return false
    }
    return true
  }
  function valid(op) {
    return current === op && live() && compatible()
  }
  function failed(op, e) {
    if (!valid(op)) return
    const reason = e?.message
    const message = reason === 'time_changed' ? '時段已經太近或超出範圍，請調整時間。'
      : reason === 'plan_changed' ? '群組成員或時區已變更，請稍後重新比對。'
      : Object.hasOwn(problems, reason) ? problems[reason] : '目前無法比對，請稍後再試。'
    back(message + ' 未送出投票。')
    wake()
  }
  const request = (op) => W.api('/api/link/agenda', {
    method: 'POST',
    body: { action: op.guest ? 'suggestGuest' : 'suggest', room, audienceVersion: op.version,
      starts: op.starts, minutes: op.minutes, ...(op.guest ? { guest: op.guest } : {}) },
    signal: op.controller.signal,
  })
  async function start(invited = null) {
    if (!live() || !form() || current) return
    if (invited && JSON.stringify(guest()) !== JSON.stringify(invited))
      return draw('帶來的角色或分享權限有變動，請重新比對。')
    if (latest().audience < 2) return warn('需要另一位可接收邀請的真人群友才能發起。')
    let input
    try {
      input = proposedTimes(form(), now())
    } catch (error) {
      return warn(error.code === 'PLAN_FORMAT' ? error.message : '請檢查時段。')
    }
    const op = {
      controller: new AbortController(), version: latest().audienceVersion,
      zone: zone(), time: performance.now(), guest: invited, ...input,
    }
    current = op
    op.timer = setTimeout(() => failed(op), 18000)
    draw()
    try {
      const reply = await request(op)
      if (!valid(op)) return
      clearTimeout(op.timer)
      const starts = op.starts
      const options = optionsFor(starts, op.minutes, reply?.now)
      if (
        !Number.isSafeInteger(reply?.now) || !options ||
        reply.minutes !== op.minutes || reply.zone !== op.zone ||
        (op.guest && (typeof reply.revision !== 'string' || !/^[0-9a-f]{64}$/.test(reply.revision))) ||
        !Array.isArray(reply.rows) || reply.rows.length !== starts.length ||
        !reply.rows.every((row, i) =>
          row?.at === starts[i] && typeof row.day === 'boolean' && typeof row.overlap === 'boolean' &&
          (!op.guest || (typeof row.mine === 'boolean' &&
            ['busy', 'routine', 'saved'].includes(row.guest) && row.overlap === (row.mine || row.guest === 'busy'))) &&
          Array.isArray(row.alternatives) && row.alternatives.length <= (row.overlap ? 2 : 0) &&
          (!op.guest || row.alternatives.every(item => ['saved', 'routine'].includes(item?.guest))) &&
          row.alternatives.every(item => options[i].includes(item?.start) && typeof item.day === 'boolean')
        )
      ) throw Error('calendar_unavailable')
      op.revision = reply.revision
      op.rows = reply.rows
      op.selected = starts.slice()
      op.timer = setTimeout(() => {
        if (valid(op)) back('兩分鐘已過，請重新比對。原本填的時段已保留。')
      }, Math.max(0, 120000 - (performance.now() - op.time)))
      draw()
    } catch (e) {
      failed(op, e)
    }
  }
  async function apply(op) {
    if (!valid(op) || op.applying) return
    if (performance.now() - op.time >= 120000) return back('結果已過期，請重新比對。')
    if (new Set(op.selected).size !== op.selected.length) return warn('有兩個時段改到了同一時間，請另選一個。')
    if (op.guest) {
      // A changed schedule, grant, seat or roster must not silently make
      // an old alternative appear current. Nothing here creates a poll.
      op.applying = true
      clearTimeout(op.timer)
      op.timer = setTimeout(() => failed(op), Math.min(18000, Math.max(0, 120000 - (performance.now() - op.time))))
      draw()
      try {
        const fresh = await request(op)
        if (!valid(op)) return
        if (performance.now() - op.time >= 120000 || fresh?.minutes !== op.minutes ||
          fresh.zone !== op.zone || fresh.revision !== op.revision || JSON.stringify(fresh.rows) !== JSON.stringify(op.rows))
          return back('比對結果有變動，請重新比對。原本填的時段已保留。')
      } catch (e) {
        return failed(op, e)
      }
    }
    // Map by the original timestamp. The user's fields can be out of
    // chronological order, whereas comparisons are always sorted.
    const original = form().starts
    const choices = new Map(op.starts.map((at, i) => [at, op.selected[i]]))
    const starts = original.map(s => localMinute(choices.get(minute(s))))
    try {
      proposedTimes({ starts, minutes: form().minutes }, now())
    } catch {
      return back('時段有變動，請檢查草稿再比對。')
    }
    form().starts = starts
    back('已更新草稿，還沒發起投票。')
  }
  function view() {
    const op = current
    if (!op.rows || op.applying) return [
      text(op.applying ? '正在重新核對角色和時段⋯' : '正在確認群組並比對這部裝置的餘溫行程⋯'),
      acts(button('back', '取消比對', () => back())),
    ]
    const count = op.rows.filter(row => row.overlap).length
    const fields = [
      lead(count ? count + ' 個時段有衝突' : '目前沒有撞期', op.zone + ' · 每次 ' + op.minutes + ' 分鐘'),
      text('結果只有你看得到。全天事項只作提醒。行程可能改變，這裡不會預約時間。'),
      ...(op.guest ? [text('同時比對「' + op.guest.name + '」的當地作息。沒有存下日程的那天會依平日安排推估。這裡不查社團報名，也不替角色答應出席。')] : []),
    ]
    const use = button('use-times', '套用到草稿', () => apply(op), 'wk-btn', true)
    const day = flag => flag ? ' · 有全天事項' : ''
    const source = g => !op.guest ? '' : g === 'routine' ? ' · 作息推估' :
      g === 'saved' ? ' · 已存日程' : ''
    let editable = false
    op.rows.forEach(({ at, day: allDay, overlap, alternatives, guest: state, mine }, i) => {
      const why = !op.guest ? '有衝突' : state !== 'busy' ? '我的行程有衝突' :
        mine ? '我和角色都有衝突' : '角色作息有衝突'
      const when = describe(at, op.minutes)
      if (!alternatives.length) {
        fields.push(el('div.lk-plan-card', null, [
          el('b', {text:when}),
          el('span.lk-plan-meta', {text:(overlap ? why + '，附近找不到替代時段' : '沒有撞期') + day(allDay) + source(state)}),
        ]))
        return
      }
      editable = true
      const label = '時段 ' + (form().starts.findIndex(s => minute(s) === at) + 1) + ' ' + why
      const group = el('div', { role: 'radiogroup', 'aria-label': label }, [el('h3', {text:label})])
      const choices = [{ start: at, day: allDay, guest: state }, ...alternatives]
      choices.forEach(({ start, day: all }, j) => {
        const input = el('input', { type:'radio', name:'proposed-' + i, 'data-option':i + '-' + j })
        input.checked = start === op.selected[i]
        input.onchange = () => {
          if (!input.isConnected || !input.checked || !valid(op)) return
          op.selected[i] = start
          use.disabled = op.selected.every((time, index) => time === op.starts[index])
        }
        const delta = (start - at) / 60000
        const offset = !j ? '保留原時段' : delta > 90 ? '隔天同一時間' :
          (delta > 0 ? '晚 ' : '早 ') + Math.abs(delta) + ' 分鐘'
        group.append(el('label.lk-plan-choice', null, [
          input, el('span', null, [
            el('b', { text: describe(start, op.minutes) }),
            el('small', { text: offset + day(all) + source(choices[j].guest) }),
          ]),
        ]))
      })
      fields.push(group)
    })
    const exit = button('back', '返回草稿', () => back())
    fields.push(editable ? acts(exit, use) : acts(exit))
    return fields
  }
  function revoke() {
    if (current?.guest) back('分享權限有變動，請重新比對。原本填的時段已保留。')
  }
  return { start, back, stop, compatible, revoke, view, together:()=>!!current?.guest, active:()=>!!current, busy:()=>!!current && (!current.rows || !!current.applying) }
}
