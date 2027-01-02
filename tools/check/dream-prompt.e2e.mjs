// The real chat pipeline with an in-browser, recording model. The local
// browser fixture blocks remote traffic. No real accounts or API calls.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { withAngel } from './angel-fixture.mjs'
const source = await readFile(new URL('../../index.app.js', import.meta.url), 'utf8')
const mode = process.env.DREAM_GRANTS || 'db'
await withAngel(
  async (p) => {
    const results = await p.evaluate(async (mode) => {
      const D = YWDream,
        app = YWVecMemApp,
        { db } = app,
        f = dreamTurn,
        id = 'island',
        other = 'island_2',
        born = Date.now() - 30 * 864e5
      db.setSetting('yw:initMode', 'none')
      YWVecMem.setCfg({ mode: 'local' })
      app.data.tuning.chat.voiceMessageChance = 0
      sim.now = born
      for (const key of [id, other]) angelAdd(key, { proactiveOff: true })
      db.run('UPDATE characters SET name=? WHERE id IN (?,?)', '同行', id, other)
      sim.now = Date.now()
      D.load()
      if (mode === 'legacy' && !D.rollback().ok) throw Error('legacy')
      const checks = {}
      const readers = () => f.pending(app)
      const fragment = '灰藍山嶺的第四座紙橋'
      const day = 864e5
      const at = Date.now() - day * 15
      const d = {
        id: 'test_grant',
        cid: id,
        cname: '同行',
        at,
        upd: at,
        world: { name: '石橋', tpl: 'custom', me: '遠行者', ta: '引路人' },
        msgs: [{ id: 'test_line', r: 'a', t: 'PRIVATE_ORIGINAL', at }],
        woke: { title: 'PRIVATE_TITLE', text: 'PRIVATE_BODY', ta: fragment, at, keep: false },
      }
      const data = D.load()
      data.dreams.push(d)
      if (!D.attach(d, f.zA(db, id)) || !D.save(data).ok) throw Error('seed')
      const raw = () => D.load().dreams.find((x) => x.id === d.id)
      const allow = () => {
        if (!D.setKeep(raw(), true).ok) throw Error('allow')
      }
      const mentions = () => D.load().mem[id]?.[0]?.turns
      const withdraw = async () => {
        const { groups } = await api('dream/sharing')
        const view = await api('dream/sharing/review', { group: groups[0].group })
        const r = await api('dream/sharing/revoke', {
          group: view.group,
          revision: view.revision,
          target: 'all',
          confirm: true,
        })
        if (r.removed !== 1) throw Error('withdraw')
      }
      const prefs = (value) => f.sc(app, id, { data: { memoryPrefs: { longTerm: value } } })
      let seq = 0
      const talk = async ({
        member = id,
        actor = id,
        type = 'direct',
        hook = () => {},
        options = {},
        change,
        settings = {},
      } = {}) => {
        const room = 'room_' + ++seq
        const t = app.now().getTime() - 500
        db.run(
          "INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at,settings) VALUES(?,?,'',?,?,?,?,?)",
          room,
          type,
          JSON.stringify(Array.isArray(member) ? member : [member]),
          t,
          t,
          t - 1,
          JSON.stringify(settings),
        )
        db.run(
          "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text',?,?,?)",
          'line_' + seq,
          room,
          'user',
          '晚安，今天散步了嗎？',
          '{}',
          t,
        )
        const conv = f.Xn(db, room)
        if (change) change(room)
        const calls = [],
          settled = []
        let returned = false
        app.llm.get = () => ({
          name: 'offline',
          model: 'local',
          stream: async (input, write, hooks) => {
            if (input.purpose !== 'chat') return ''
            const text = JSON.stringify([input.system, input.context, input.messages])
            let finish
            settled.push(
              new Promise((ok) => {
                finish = ok
              }),
            )
            const hit = {
              recalled: text.includes(fragment),
              raw: text.includes('PRIVATE_'),
              signal: !!input.signal,
            }
            try {
              calls.push(hit)
              const result = await hook({ input, write, hooks, room, hit, count: calls.length })
              const reply = result || '去公園走了一圈。'
              write?.(reply)
              return reply
            } finally {
              hit.aborted = input.signal?.aborted === true
              hit.returned = returned
              finish()
            }
          },
        })
        await f.Ul(app, { live: true, conv, character: f.zA(db, actor), allowActions: true, ...options })
        returned = true
        await Promise.all(settled)
        const rows = db.all(
          'SELECT sender,kind,content,meta FROM messages WHERE conversation_id=? AND sender<>?',
          room,
          'user',
        )
        return { calls, rows, room, text: JSON.stringify(rows) }
      }
      const none = (r) => r.calls.length === 1 && !r.calls[0].recalled
      const deny = (r) => r.calls.every((c) => !c.recalled)
      const clear = (r) =>
        !r.text.includes('LATE') && !r.text.includes('HELD') && !r.rows.some((m) => m.kind === 'system')
      checks.before = none(await talk())
      allow()
      const seen = await talk()
      checks.allowed =
        seen.calls.length === 1 &&
        seen.calls[0].recalled &&
        !seen.calls[0].raw &&
        seen.rows.some((x) => x.sender === id)
      checks.mentions = mentions() === 1
      checks.namesake = none(await talk({ member: other, actor: other }))
      checks.disabled = none(await talk({ options: { allowActions: false } }))
      checks.background = none(await talk({ options: { live: false, directorNote: '自然地打個招呼。' } }))
      checks.noBackgroundRead = mentions() === 1
      checks.group = none(await talk({ member: [id, other], type: 'group' }))
      // An empty visit tag must fail before generation. A real pair can speak
      // without access to a dream granted only to a direct chat with the user.
      try {
        await talk({ options: { ywVisit: {} } })
        checks.invalidPair = false
      } catch (error) {
        checks.invalidPair = /串門對象已變更/.test(error.message)
      }
      const visit = { id: 'dream-visit', host: id, guest: other, hn: '甲', gn: '乙' }
      checks.visit = none(await talk({ options: { ywVisit: visit, visitCurrent: () => true } }))
      checks.mismatch = deny(await talk({ member: other }))
      checks.tworoles = deny(await talk({ member: [id, other] }))
      const replace = (room) =>
        db.run('UPDATE conversations SET members=? WHERE id=?', JSON.stringify([other]), room)
      checks.stale = deny(await talk({ change: replace }))
      checks.unconsumed = mentions() === 1
      prefs(false)
      checks.pause = none(await talk())
      prefs(true)
      await withdraw()
      checks.removed = none(await talk()) && !D.remembered(id, d.id) && !raw().woke.keep
      checks.retained =
        !!db.get('SELECT id FROM messages WHERE conversation_id=? AND sender=?', seen.room, id) &&
        raw().msgs[0].t === 'PRIVATE_ORIGINAL'
      const ongoing = await (async () => {
        allow()
        return talk({
          hook: ({ count, hooks }) => {
            if (count === 1) hooks?.onFinish?.({ truncated: true, reason: 'length' })
            return count === 1 ? '今天經過' : '石橋。'
          },
        })
      })()
      checks.continued =
        ongoing.calls.length === 2 && ongoing.calls.every((c) => c.recalled && c.signal && !c.aborted)
      checks.countOnce = mentions() === 1
      for (const kind of [
        'withdraw',
        'pause',
        'switch',
        'prose',
        'lost',
        'queue',
        'slow',
        'renew',
        'expiry',
        'profile',
      ]) {
        allow()
        const clock = Date.now
        const oldUser = localStorage.getItem('yowen_session')
        try {
          const r = await talk({
            settings: kind === 'prose' ? { mode: 'novel' } : {},
            hook: async ({ room, write, hooks, count }) => {
              if (count > 1) return 'LATE_EXTRA'
              if (kind !== 'prose') write(kind === 'queue' ? 'HELD\n' : 'HELD')
              if (kind === 'queue') {
                hooks?.onThinking?.('HELD_THOUGHT', 50)
                hooks?.onTool?.('local_test', {}, { chip: 'HELD_CHIP', isError: false })
              }
              if (kind === 'pause') prefs(false)
              else if (kind === 'switch') replace(room)
              else if (kind === 'expiry') Date.now = () => clock() + 15 * day
              else if (kind === 'profile')
                localStorage.setItem('yowen_session', JSON.stringify({ id: 'different-user' }))
              else {
                await withdraw()
                if (kind === 'renew') allow()
                if (kind === 'slow') await new Promise((resolve) => setTimeout(resolve, 100))
              }
              hooks?.onThinking?.('LATE_THINK', 100)
              hooks?.onFinish?.({ truncated: true, reason: 'length' })
              if (kind === 'lost') throw Error('provider failed after withdrawal')
              return 'LATE_REPLY'
            },
          })
          checks[kind + 'Started'] = r.calls[0]?.recalled === true
          checks[kind + 'Stopped'] = r.calls.length === 1 && clear(r)
          if (!['switch', 'expiry', 'profile'].includes(kind))
            checks[kind + 'Aborted'] = r.calls[0]?.aborted === true
          if (kind === 'slow') checks.fastReturn = r.calls[0]?.returned === true
          checks[kind + 'Clean'] = readers() === 0
        } finally {
          Date.now = clock
          localStorage.setItem('yowen_session', oldUser)
          prefs(true)
        }
      }
      allow()
      const staged = f.ywDreamTurn(app, { id: seen.room }, f.zA(db, id))
      if (!staged) throw Error('no staged dream')
      let sent = 0
      try {
        staged.start()
        checks.notConsumed = mentions() === 0
        await withdraw()
        allow()
        await staged.stream(
          {
            stream: () => {
              sent++
            },
          },
          { context: staged.text },
        )
      } catch (e) {
        checks.stoppedBeforeSend = e.name === 'AbortError' && !sent && mentions() === 0
      } finally {
        staged.close()
      }
      checks.left = readers() === 0
      return checks
    }, mode)
    const bad = Object.entries(results)
      .filter(([, v]) => v !== true)
      .map(([k]) => k)
    console.log('dream prompt', mode, Object.keys(results).length, JSON.stringify(bad))
    assert.deepEqual(bad, [])
  },
  { width: 390, height: 844 },
  (p) =>
    p.route('**/index.app.js*', (r) =>
      r.fulfill({
        contentType: 'text/javascript',
        body:
          source +
          '\nwindow.dreamTurn={Ul,Xn,zA,sc,ywDreamTurn,pending:app=>(ywMemoryReaders.get(app.db)?.size||0)+ywReaderStops.size};',
      }),
    ),
)
