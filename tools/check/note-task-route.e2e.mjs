import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'

await withAngel(
  async (page) => {
    const call = (body) => page.evaluate((b) => api('core/note-tasks', b), body)
    const id = 'pencil'
    const setup = await page.evaluate(async (id) => {
      angelAdd('author', { privacyLock: { phone: false } })
      const due = sim.now + 3600000
      const raw = JSON.stringify({
        v: 2,
        notes: [
          {
            id,
            arch: false,
            lock: false,
            del: 0,
            title: 'PRIVATE_MEMO_TITLE',
            blocks: [
              { id: 't1', t: 'todo', v: '選取短句', due },
              { id: 't2', t: 'todo', v: '第二件' },
              { id: 't3', t: 'todo', v: '不選取', due },
              { id: 'p1', t: 'p', v: '單行文字' },
              { id: 'photo', t: 'img', v: 'PRIVATE_PHOTO' },
            ],
          },
        ],
      })
      localStorage.setItem('warmth.notes', raw)
      await api('life/share', { todos: true }, 'PUT')
      await api('todos', { title: '一般待辦', due })
      const e = YWVecMemApp,
        events = []
      e.bus.subscribe((m) => {
        if (m.type === 'refresh' && m.scope === 'todos') events.push(m)
      })
      window.taskChanges = events
      const at = new Date(due)
      return { raw, due, month: at.getFullYear() + '-' + ('0' + (at.getMonth() + 1)).slice(-2) }
    }, id)
    const read = () => call({ op: 'read', id })
    const snapshot = await read()
    const spec = (chosen) => ({ op: 'review', id, version: snapshot.version, chosen })
    assert.equal(snapshot.items.length, 4)
    assert.doesNotMatch(JSON.stringify(snapshot), /PRIVATE_/)
    await assert.rejects(call({ ...spec([1]), title: 'forged' }), /bad_input/)
    const a = await call(spec([0, 1, 3])),
      b = await call(spec([2, 0]))
    const approve = ({ ticket, proof }) => call({ op: 'add', ticket, proof, confirm: true })
    await assert.rejects(call({ op: 'add', ticket: a.ticket, proof: a.proof }), /approval_required/)
    assert.deepEqual(await approve(a), { created: 3, scheduled: 1 })
    await assert.rejects(approve(a), /approval_ended/)
    await assert.rejects(approve(b), /tasks_changed/)
    const again = await read()
    assert.deepEqual(
      again.items.map((x) => x.state),
      ['linked', 'linked', 'ready', 'linked'],
    )
    const proof = await page.evaluate(async ({ month }) => {
      const list = await api('todos'),
        calendar = await api('life/calendar?src=todo')
      const phone = await api('characters/author/phone/calendar?month=' + month)
      const stream = await fetch(list.calendarUrl)
      const ics = await stream.text()
      const task = list.todos.find((t) => t.title === '選取短句')
      const input = { task: task.id, revision: task.revision }
      const { items } = await api('life/calendar/export', { ...input, action: 'preview' })
      const out = await api('life/calendar/export', { ...input, action: 'file', keys: [items[0].key] })
      return {
        tasks: list.todos.length,
        calendar: calendar.items,
        phone,
        task,
        status: stream.status,
        ics,
        text: out.text,
        events: window.taskChanges,
        calls: sim.calls,
        raw: localStorage.getItem('warmth.notes'),
      }
    }, setup)
    assert.equal(proof.tasks, 4)
    assert.equal(proof.calendar.length, 2)
    assert.equal(proof.task.dueAt, setup.due)
    assert.equal(proof.task.note, '')
    assert.equal(proof.task.createdBy, 'user')
    assert.match(proof.task.id, /^td_note_/)
    assert.equal(proof.raw, setup.raw)
    assert.equal(proof.status, 200)
    for (const shared of [JSON.stringify(proof.phone), proof.ics]) {
      assert.match(shared, /一般待辦/)
      assert.doesNotMatch(shared, /td_note_|選取短句|第二件|不選取|單行文字|PRIVATE_MEMO_TITLE|PRIVATE_PHOTO/)
    }
    assert.ok(proof.calendar.some((it) => it.ref.todo === proof.task.id && it.title === proof.task.title))
    assert.match(proof.text, /SUMMARY:選取短句/)
    assert.doesNotMatch(proof.text, /PRIVATE_|td_note_|一般待辦/)
    assert.equal(proof.calls, 0)
    assert.equal(proof.events.length, 1)
    assert.doesNotMatch(JSON.stringify(proof.events), /選取短句|PRIVATE_/)
    const { items } = await read()
    const old = await call(spec([2]))
    await page.evaluate(({ raw }) => {
      const book = JSON.parse(raw)
      book.notes[0].smart = 'diary'
      localStorage.setItem('warmth.notes', JSON.stringify(book))
    }, setup)
    await assert.rejects(approve(old), /source_changed/)
    await assert.rejects(read(), /source_changed/)
    const after = await page.evaluate(
      async ({ task }) => {
        const copy = await api('todos', {
          title: '複本',
          operationId: 'b'.repeat(32),
          noteCopy: true,
          due: task.dueAt,
        })
        const ics = await (await fetch((await api('todos')).calendarUrl)).text()
        await api('todos/' + task.id, { done: true, revision: task.revision }, 'PUT')
        return { copy, ics, n: (await api('todos')).todos.length, calls: sim.calls }
      },
      { task: proof.task },
    )
    assert.match(after.copy.id, /^td_note_copy_/)
    assert.doesNotMatch(after.ics, /複本|選取短句/)
    assert.equal(after.n, 5)
    assert.equal(after.calls, 0)
    console.log(
      '✓',
      items.length,
      'choices, atomic batch, one refresh, role phone, subscription, explicit file, late diary change and protected copy',
    )
  },
  { width: 390, height: 844 },
  undefined,
  { timezoneId: 'Asia/Taipei' },
)
