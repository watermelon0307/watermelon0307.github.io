// 語音訊息帶的長度、波形、字幕：格式對的留下來，不對的當作沒有；別種附件不能夾帶文字。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270316_warmth_link_extras.sql', async ({ db, person, load }) => {
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await load()
  await load()
  const a = await person('Haru'), b = await person('藍瀨')
  await a.call('request', b.code, '')
  const room = (await b.call('respond', (await b.call('requests')).incoming[0].id, true)).room
  let n = 0
  const data = Buffer.from('sound').toString('base64'), wave = '0a1b2c3d4e5f6g7hzzzz'
  const send = (body, meta) => a.call('send', room, 'asset', body, { name: '語音訊息', mime: 'audio/webm', data, ...meta }, 'v' + ++n)

  const m = await send('  晚點到，你們先吃 ', { secs: 7, wave })
  assert.deepEqual([m.kind, m.body, m.meta.secs, m.meta.wave, m.meta.name], ['asset', '晚點到，你們先吃', 7, wave, '語音訊息'])
  assert.equal(m.meta.data, undefined, '聲音本身不跟著訊息走')
  const seen = (await b.call('messages', room)).messages.find((x) => x.id === m.id)
  assert.deepEqual([seen.body, seen.meta.secs, seen.meta.wave], ['晚點到，你們先吃', 7, wave], '對方看得到字幕和波形')
  const got = await b.call('asset', m.id)
  assert.deepEqual([got.secs, got.wave, Buffer.from(got.data, 'base64').toString()], [7, wave, 'sound'], '轉發的時候長度和波形還在')
  ok('語音：長度、波形、字幕送得到對方那邊')

  const old = await send('', {})
  assert.deepEqual([old.body, old.meta.secs, old.meta.wave], ['', undefined, undefined])
  for (const bad of [{ secs: 0 }, { secs: 1.5 }, { secs: '7' }, { secs: 99999 }, { wave: '<img onerror=x>' }, { wave: 'ab' }, { wave: 'a'.repeat(65) }, { wave: [1, 2] }]) {
    const x = await send('', bad)
    assert.deepEqual([x.meta.secs, x.meta.wave], [undefined, undefined], JSON.stringify(bad))
  }
  assert.equal((await send('字'.repeat(900), { secs: 60 })).body.length, 500)
  ok('舊版沒帶這些照樣能送；格式不對的當作沒有；字幕最多 500 字')

  const pdf = await send('夾帶一段字', { name: '行程表.pdf', mime: 'application/pdf', secs: 7, wave })
  assert.deepEqual([pdf.body, pdf.meta.secs, pdf.meta.wave], ['', undefined, undefined])
  ok('不是聲音的附件不能夾帶文字')

  await a.call('recall', m.id)
  const gone = (await db.query('select body, meta from public.warmth_link_messages where id = $1', [m.id])).rows[0]
  assert.equal(gone.body, '')
  assert.equal(gone.meta.wave, undefined)
  ok('撤回之後字幕和波形一起清掉')
})
