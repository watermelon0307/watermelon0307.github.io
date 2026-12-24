// 塞爆與拖垮：手上只有一個普通登入帳號，能不能把資料庫塞滿（免費方案 500 MB，滿了整個變唯讀）、讓每分鐘或每天的排程整批失敗、讓列表慢到打不開。
// 每一段都是曾經真的做得到的事。只用本機臨時 PostgreSQL。ONLY=坑單 只跑名字裡有這幾個字的；MEASURE=1 印出每一種寫入實際占多少。
import { strict as assert } from 'node:assert'
import { randomBytes, randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'
import { response, sandbox } from './guest-fixture.mjs'

const broken = [], ONLY = process.env.ONLY, MEASURE = process.env.MEASURE, MB = 1048576
const junk = (n) => randomBytes(Math.ceil(n / 2)).toString('hex').slice(0, n)                                   // 壓不掉的字
const han = (n) => { const b = randomBytes(n * 2); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(0x4e00 + b.readUInt16LE(i * 2) % 20000); return s }
const pic = (bytes, type = 'image/png') => `data:${type};base64,` + randomBytes(Math.floor(bytes / 4) * 3).toString('base64')
await withRoomDatabase(null, async ({ db, connect, session }) => {
  await db.query("set statement_timeout = '30s'")
  const run = async (sql, ...v) => (await db.query(sql, v)).rows, one = async (sql, ...v) => Object.values((await run(sql, ...v))[0])[0]
  const raw = new Set(['p_ids', 'p_rooms', 'p_photos', 'p_media', 'p_members'])   // 這幾個參數是陣列，其他物件都轉成 JSON
  let used = []
  const join = async (name) => {
    const uid = id(); await run('insert into auth.users(id, email) values ($1, $2)', uid, uid + '@test.invalid')
    const s = await session({ uid }), p = { ...(await s.call('hello', name)), call: s.call, c: s.c, uid }; used.push(s.c)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !raw.has(x) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = async (room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.many = (room, app, ops) => p.rpc('mini_many', { p_room: room, p_app: app, p_ops: ops })
    p.say = (room, text) => p.rpc('send', { p_room: room, p_kind: 'text', p_body: text })
    return p
  }
  const refused = async (p, code, why = '') => { try { await p } catch (e) { assert.ok(e.message.startsWith(code), `${why}：${e.message}`); return e.message } assert.fail((why || code) + '：沒有被擋下來') }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const gate = async (name, fn) => {
    if (ONLY && !ONLY.split(',').some((x) => name.includes(x))) return
    const from = performance.now()
    try { await fn(); console.log('✓ ' + name + (MEASURE ? `　${((performance.now() - from) / 1000).toFixed(1)} 秒` : '')) } catch (e) { broken.push(name); console.log('✗ ' + name + '\n    ' + String(e.message).split('\n').slice(0, 3).join(' ') + (e.actual ? '　實際：' + String(e.actual).slice(0, 900) : '') + (e.where ? '\n    ' + e.where.split('\n').filter((x) => !x.startsWith('SQL')).slice(0, 4).join(' ← ') : '')) }
    await Promise.all(used.map((c) => c.end())); used = []
  }
  const limit = (name, mb) => run("insert into public.warmth_link_limits(name, mb, about) values ($1, $2, '') on conflict (name) do update set mb = excluded.mb", name, mb)
  const size = async () => Number(await one('select pg_database_size(current_database())'))
  // 時間過了一陣子：這段時間裡的次數限制都過了，但是還在同一天
  const rest = async () => { await run("delete from public.warmth_link_rate where what <> 'bytes'"); await run("update public.warmth_link_messages set created_at = created_at - interval '2 minutes' where created_at > now() - interval '1 minute'") }

  const bulk = async (sql, ...v) => { await run('set session_replication_role = replica'); try { return await run(sql, ...v) } finally { await run('reset session_replication_role') } }   // 一次造幾千幾萬筆，不跑觸發器

  /* ---------- 一個帳號一天最多放多少 ---------- */
  // 一直塞到被擋下來為止，擋下來之後再硬塞 20 次。cap＝這一天的上限（MB）。改舊的東西，舊的那一份整理過才能再用，所以寫進磁碟的最多到兩倍（twice）。
  // bad＝每一次都故意失敗（最後一筆不合格）：什麼都沒有留下，但是失敗之前寫的已經占了磁碟。pre＝這一小時已經寫了上限的幾成（一次只寫一點點的，不用從頭塞幾千次）
  const flood = async (p, step, { cap = 1, most = 1500, twice = false, bad = false, pre = 0 } = {}) => {
    const next = 3600 - Date.now() / 1000 % 3600; if (next < 20) await new Promise((r) => setTimeout(r, next * 1000 + 500))   // 每小時重新算一次：不要剛好跨過整點
    await limit('day', cap); await limit('database', 100000); await run("select setval('public.warmth_link_meter_' || i, greatest(1, case when $1::integer > 0 then ((extract(epoch from clock_timestamp())::bigint / 3600) << 24) + $1::integer end)) from generate_series(0, 127) i", Math.round(pre * cap * 128))
    const from = await size(), max = (cap * (1.15 - pre) * (twice ? 2 : 1) + 1.6) * MB; let n = 0, ms = 0, stop = '', more = 0, grew = 0
    for (; n < most && more < 20; n++) {
      if (n % 10 === 0 || stop) { await rest(); grew = await size() - from; if (grew > max * 1.4) break }
      const t = performance.now()
      try { await step(n); if (stop) more++ } catch (e) { if (/^LINK_LIMIT: 今天放的東西太多了/.test(e.message)) { stop ||= e.message; more++ } else if (!bad) throw e }
      ms += performance.now() - t
    }
    grew = await size() - from
    if (MEASURE) console.log(`    ${n} 次，每次 ${(ms / Math.max(1, n)).toFixed(1)} ms、${(grew / 1024 / Math.max(1, n)).toFixed(1)} KB；${stop || '沒有人擋'}`)
    assert.ok(stop, `塞了 ${(grew / MB).toFixed(1)} MB 都沒有人擋（上限設 ${cap} MB）`)
    assert.ok(grew < max, `占了 ${(grew / MB).toFixed(1)} MB（上限 ${cap} MB）`)
  }
  const already = (p, what, n) => run('insert into public.warmth_link_rate(user_id, what, n) values ($1, $2, $3)', p.id, what, n)   // 這段時間裡已經做過幾次（不用真的做一千遍）
  const pair = async () => { const a = await join('塞塞'), b = await join('朋友'); return { a, b, room: await friend(a, b) } }

  await gate('一天塞不滿：表格一次四百列', async () => {
    const { a, room } = await pair()
    await flood(a, async () => { const ops = Array.from({ length: 400 }, () => ({ id: id(), kind: 'row', item: { title: 'x', data: { a: junk(2800) } } })); await a.many(room, 'table', ops); await a.many(room, 'table', ops.map((o) => ({ id: o.id, drop: true }))) })
  })
  await gate('一天塞不滿：放了就刪、刪了再放（最近刪除也算）', async () => {
    const { a, room } = await pair()
    await flood(a, async () => { const x = id(); await a.put(room, 'yearbook', 'book', { title: '年刊', data: { a: junk(190000) } }, { id: x }); await a.rpc('mini_drop', { p_id: x }) })
  })
  await gate('一天塞不滿：同一頁一直改（舊的也占空間）', async () => {
    const { a, room } = await pair(); let page = await a.put(room, 'notes', 'page', { title: '筆記', body: junk(60000) })
    await flood(a, async () => { page = await a.put(room, 'notes', 'page', { body: junk(60000) }, { id: page.id, ver: page.ver }) }, { twice: true })
  })
  await gate('一天塞不滿：坑單', async () => {
    const { a } = await pair(), list = id(), t = Date.now()
    await a.rpc('den_push', { p_lists: [{ id: list, kind: 'anime', v: { title: '坑單' }, t: { title: t } }] })
    const f = ['x.a', 'x.b', 'x.c']
    await flood(a, () => a.rpc('den_push', { p_items: Array.from({ length: 40 }, () => ({ id: id(), list, v: { title: 'x', ...Object.fromEntries(f.map((k) => [k, junk(7900)])) }, t: { title: t, list: t, ...Object.fromEntries(f.map((k) => [k, t])) } })) }))
  })
  await gate('一天塞不滿：坑單只改一個字，每筆都重寫一次', async () => {
    const { a } = await pair(), list = id(), t = Date.now(), ids = Array.from({ length: 20 }, () => id()), f = ['x.a', 'x.b', 'x.c']
    await a.rpc('den_push', { p_lists: [{ id: list, kind: 'anime', v: { title: '坑單' }, t: { title: t } }], p_items: ids.map((x) => ({ id: x, list, v: { title: 'x', ...Object.fromEntries(f.map((k) => [k, junk(7900)])) }, t: { title: t, list: t, ...Object.fromEntries(f.map((k) => [k, t])) } })) })
    await flood(a, (n) => a.rpc('den_push', { p_items: ids.map((x) => ({ id: x, list, v: { times: n }, t: { times: t + n + 1 } })) }), { twice: true })
  })
  // 一筆內容提到幾十張圖，每一張都要另外登記一列「還在用」：登記的比內容本身大好幾倍
  const thumbs = async (p, n) => { const ids = Array.from({ length: n }, () => id()); for (const x of ids) await run("insert into public.warmth_link_media(id, owner, mime, size, parts, have) values ($1, $2, 'image/png', 70, 1, 1)", x, p.id); return ids }
  await gate('一天塞不滿：坑單每一筆都提到六十張圖', async () => {
    const { a } = await pair(), list = id(), t = Date.now(), pics = await thumbs(a, 60)
    await a.rpc('den_push', { p_lists: [{ id: list, kind: 'anime', v: { title: '坑單' }, t: { title: t } }] })
    await flood(a, () => a.rpc('den_push', { p_items: Array.from({ length: 50 }, () => ({ id: id(), list, v: { title: 'x', 'x.a': pics }, t: { title: t, list: t, 'x.a': t } })) }))
  })
  await gate('一天塞不滿：討論區每一則回覆都放六張圖', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room, fo = (await a.rpc('chan_save', { p_room: g, p_id: null, p_patch: { chan: 'forum', name: '討論區' } })).id, t = id(), pics = await thumbs(a, 6)
    await a.rpc('forum_save', { p_room: fo, p_id: t, p_item: { title: '主題', body: '內文' } })
    await flood(a, () => a.rpc('forum_say', { p_topic: t, p_id: id(), p_body: '圖', p_photos: pics }), { most: 4500 })
  })
  // 一起玩（20270117）：一個人就開得了房間，其他座位請角色坐滿，角色的那一份也是他交。五個房間、一個房間幾百 MB，不到一小時就塞得滿
  const party = async (a, mode, ai, start = true) => {
    const r = (await a.rpc('party_create', { p_mode: mode })).room; for (let i = 1; i <= ai; i++) await a.rpc('party_ai_add', { p_room: r, p_ai: { id: 'x' + i, name: '角色' + i, persona: '' } })
    if (start) await a.rpc('party_start', { p_room: r }); return r
  }
  const art = (bytes) => ({ v: 1, ops: [{ t: 's', pts: junk(bytes) }] })
  for (const [what, opt, make] of [
    ['每一頁都交最大張的圖', {}, async (a) => { let r = await party(a, 'comic', 11), seat = 0, step = 0; return async () => {
      if (step > 10) { r = await party(a, 'comic', 11); step = 0 }
      const x = await a.rpc('party_submit', { p_room: r, p_step: step, p_seat: seat || null, p_draw: art(400000) }); assert.ok(x.ok, JSON.stringify(x)); if (++seat === 12) { seat = 0; step++ } } }],
    ['草稿一直存（蓋掉重寫）', { twice: true }, async (a) => { const r = await party(a, 'comic', 1); return async () => { await bulk("update public.warmth_link_party_drafts set at = at - interval '2 seconds' where room = $1", r); assert.ok((await a.rpc('party_draft', { p_room: r, p_step: 0, p_draw: art(300000) })).ok) } }],
    ['你畫我猜一直畫', { most: 38 }, async (a) => { const r = await party(a, 'guess', 1); await a.rpc('party_choices', { p_room: r, p_n: 0, p_choices: [{ w: '貓' }, { w: '狗' }, { w: '魚' }] }); await a.rpc('party_choose', { p_room: r, p_n: 0, p_i: 0 })
      return async () => assert.ok((await a.rpc('party_ink', { p_room: r, p_n: 0, p_body: [{ k: 'add', op: { t: 's', pts: junk(64000) } }] })).ok) }],
    ['一直說話', { pre: 0.7 }, async (a) => { const r = await party(a, 'comic', 0, false); return () => a.rpc('party_say', { p_room: r, p_text: han(60) }) }],
    ['一直換角色的頭像（蓋掉重寫）', { twice: true }, async (a) => { const r = await party(a, 'comic', 1, false); return () => a.rpc('party_ai_add', { p_room: r, p_seat: 1, p_ai: { id: 'x1', name: '角色', persona: '', avatar: pic(28000) } }) }],
    ['一直改房間設定（蓋掉重寫）', { twice: true, pre: 0.7 }, async (a) => { const r = await party(a, 'guess', 1, false); return () => a.rpc('party_set', { p_room: r, p_cfg: { words: Array.from({ length: 200 }, () => han(8)) } }) }],
  ]) await gate('一天塞不滿：一起玩，' + what, async () => { const a = await join('房主'); await flood(a, await make(a), opt) })
  await gate('一起玩：有人今天放滿了，別人照樣玩；時間到自動補交、換下一頁，由他的畫面問到也不會卡住', async () => {
    const { a, b } = await pair(), r = await party(a, 'comic', 0, false); await b.rpc('party_join', { p_code: (await a.rpc('party_state', { p_room: r })).room.code }); await b.rpc('party_ready', { p_room: r }); await a.rpc('party_start', { p_room: r })
    assert.ok((await a.rpc('party_draft', { p_room: r, p_step: 0, p_draw: art(30000) })).ok); await already(a, 'bytes', 81 * MB); await limit('day', 80)
    await refused(a.rpc('party_submit', { p_room: r, p_step: 0, p_draw: art(30000) }), 'LINK_LIMIT'); assert.ok((await b.rpc('party_submit', { p_room: r, p_step: 0, p_draw: art(30000) })).ok)
    await run("update public.warmth_link_party_rooms set deadline = now() - interval '5 seconds' where id = $1", r); const s = await a.rpc('party_state', { p_room: r })
    assert.deepEqual([s.room.phase, s.room.step], ['play', 1], '補交之後換下一頁'); assert.ok(Number(await one('select octet_length(draw::text) from public.warmth_link_party_pages where room = $1 and auto', r)) > 20000, '補交的是他畫到一半的那張')
    await a.rpc('party_say', { p_room: r, p_text: '我這邊滿了' }).catch(() => {}); assert.equal((await b.rpc('party_say', { p_room: r, p_text: '沒關係' })).kind, 'chat')
  })
  await gate('一天塞不滿：聊天的文字', async () => { const { a, room } = await pair(); await flood(a, () => a.say(room, han(2000))) })
  await gate('一天塞不滿：聊天的表情圖', async () => { const { a, room } = await pair(); await flood(a, () => a.rpc('send', { p_room: room, p_kind: 'sticker', p_meta: { name: 'x', img: pic(100000) } })) })
  await gate('一天塞不滿：聊天的圖片', async () => { const { a, room } = await pair(); await flood(a, () => a.rpc('send', { p_room: room, p_kind: 'image', p_meta: { img: pic(400000), w: 9, h: 9 } })) })
  await gate('一天塞不滿：檔案轉成聊天記錄，再把原本的撤回', async () => {
    const { a, room } = await pair()
    await flood(a, async () => {
      const m = await a.rpc('send', { p_room: room, p_kind: 'asset', p_meta: { data: pic(800000, 'application/zip').replace(/^.*,/, ''), name: 'a.zip', mime: 'application/zip' } })
      await a.rpc('forward', { p_ids: [m.id], p_rooms: [room], p_merge: true, p_client: id() }); await a.rpc('recall', { p_id: m.id })
    })
  })
  await gate('一天塞不滿：討論區的回覆與改字', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room, fo = (await a.rpc('chan_save', { p_room: g, p_id: null, p_patch: { chan: 'forum', name: '討論區' } })).id, t = id()
    await a.rpc('forum_save', { p_room: fo, p_id: t, p_item: { title: '主題', body: '內文' } })
    const y = id(); await a.rpc('forum_say', { p_topic: t, p_id: y, p_body: '一' })
    await flood(a, () => a.rpc('forum_say', { p_topic: t, p_id: id(), p_body: han(4000) }))
    const { a: x, b: w } = await pair(), g2 = (await x.call('group_create', '同好會', [w.id])).room, f2 = (await x.rpc('chan_save', { p_room: g2, p_id: null, p_patch: { chan: 'forum', name: '討論區' } })).id, t2 = id()
    await flood(x, () => x.rpc('forum_save', { p_room: f2, p_id: t2, p_item: { title: '主題', body: han(8000) } }), { twice: true })
  })
  await gate('一天塞不滿：公告一直改', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room, n = id()
    await flood(a, () => a.rpc('notice_save', { p_room: g, p_id: n, p_item: { title: '公告', body: han(4000) } }), { twice: true })
  })
  await gate('一天塞不滿：考卷的作答紀錄', async () => {
    const { a, room } = await pair(), t = { id: 'q1', t: 'fill', q: '題', a: ['答'] }
    const many = Array.from({ length: 60 }, (_, i) => ({ ...t, id: 'q' + i })), quiz = Array.from({ length: 40 }, () => id())
    await a.many(room, 'study', quiz.map((x) => ({ id: x, kind: 'quiz', item: { title: '卷', data: { q: many } } })))
    let i = 0; await flood(a, () => a.rpc('study_hand', { p_room: room, p_answers: { [quiz[i++ % 40]]: Object.fromEntries(many.map((q) => [q.id, junk(380)])) } }))
  })
  await gate('一天塞不滿：畫板', async () => {
    const { a, room } = await pair(), c = await a.put(room, 'draw', 'canvas', { title: '畫', data: { w: 1000, h: 1000 } })
    await flood(a, () => a.rpc('draw', { p_canvas: c.id, p_since: 1e9, p_batch: id(), p_ops: [{ k: 's', i: junk(12), l: 0, b: 'ink', c: '#27313d', w: 6, p: randomBytes(16500).toString('base64') }] }))
  })
  await gate('一天塞不滿：把片單分享出來又收回去', async () => {
    const { a, room } = await pair(); let n = 0
    await flood(a, async () => {
      const put = Array.from({ length: 200 }, () => ({ k: `w:${n++}@anime`, t: '作品' + junk(60), c: 'anime', s: 'doing', n: 1, of: 12 }))
      const r = await a.rpc('club_share', { p_room: room, p_put: put, p_off: [] }); assert.equal(r.skip, 0)
      await a.rpc('club_share', { p_room: room, p_put: [], p_off: JSON.stringify('all') })
    })
  })
  await gate('一天塞不滿：語音的連線信號', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room, vo = (await a.rpc('chan_save', { p_room: g, p_id: null, p_patch: { chan: 'voice', name: '語音' } })).id, s = id(), t = id()
    const enter = async () => { await a.rpc('room_voice', { p_room: vo, p_action: 'enter', p_session: s }); await b.rpc('room_voice', { p_room: vo, p_action: 'enter', p_session: t }) }
    await enter(); await flood(a, () => a.rpc('room_voice', { p_room: vo, p_action: 'signal', p_session: s, p_to: t, p_body: { type: 'offer', sdp: 'v=0' + junk(32000) } }))
  })
  await gate('一天塞不滿：直播的連線信號', async () => {
    const { a, b, room } = await pair(), live = await a.put(room, 'live', 'live', { title: '直播', data: { src: 'camera' } }), s = id(), t = id()
    await a.rpc('live', { p_item: live.id, p_action: 'enter', p_session: s }); await b.rpc('live', { p_item: live.id, p_action: 'enter', p_session: t })
    await flood(a, () => a.rpc('live', { p_item: live.id, p_action: 'signal', p_session: s, p_to: t, p_body: { type: 'offer', sdp: 'v=0' + junk(32000) } }))
  })
  await gate('一天塞不滿：設定一直存', async () => { const { a } = await pair(); await flood(a, (n) => a.rpc('pref_set', { p_key: 'draft:' + (n % 5), p_value: { a: junk(32000) } }), { twice: true }) })
  await gate('一天塞不滿：頭像與群頭像一直換', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room
    await flood(a, () => a.rpc('profile_set', { p_avatar: pic(200000) }), { twice: true })
    const { a: x, b: y } = await pair(), g2 = (await x.call('group_create', '同好會', [y.id])).room; await flood(x, () => x.rpc('room_update', { p_room: g2, p_patch: { avatar: pic(200000) } }), { twice: true }); assert.ok(g)
  })
  await gate('一天塞不滿：名片與每一版', async () => {
    const { a } = await pair(), c = id()
    await flood(a, async () => { await a.rpc('card_save', { p_id: c, p_card: { purpose: 'daily', title: '名片', data: Array.from({ length: 20 }, (_, i) => ({ k: 'c' + i, l: '欄位', v: junk(1190) })) } }); await run("update public.warmth_link_card_versions set at = at - interval '1 hour' where card = $1", c) })
  })
  await gate('一天塞不滿：年度回顧', async () => { const { a } = await pair(); await flood(a, (n) => a.rpc('yearbook_save', { p_year: 2000 + n % 100, p_data: { a: junk(110000) } })) })
  await gate('一天塞不滿：動態與改動態', async () => {
    const { a } = await pair(); await flood(a, () => a.rpc('moment_post', { p: { type: 'article', data: { title: '長文' }, text: han(20000), see: 'friends', key: id() } }))
    const { a: x } = await pair(), m = await x.rpc('moment_post', { p: { type: 'article', data: { title: '長文' }, text: han(100), see: 'friends', key: id() } }), mid = m.id ?? m.moment?.id
    await flood(x, () => x.rpc('moment_edit', { p_id: mid, p: { data: { title: '長文' }, text: han(20000) } }), { twice: true })
  })
  await gate('一天塞不滿：照片放了又刪', async () => { const { a } = await pair(); await flood(a, async () => { const x = id(); await a.rpc('media_put', { p_id: x, p_data: pic(700000) }); await a.rpc('media_drop', { p_ids: [x] }) }) })
  await gate('一天塞不滿：檔案庫放了又刪', async () => {
    const { a, room } = await pair(); await flood(a, async () => { const x = id(); await a.rpc('mini_file_put', { p_room: room, p_id: x, p_part: 0, p_data: randomBytes(500000).toString('base64'), p_info: { name: 'a.zip', size: 500000, of: 1 } }); await a.rpc('mini_file_drop', { p_ids: [x] }) })
  })
  await gate('一天塞不滿：相冊', async () => { const { a, room } = await pair(); await flood(a, () => a.rpc('album_put', { p_room: room, p_id: id(), p_data: pic(600000, 'image/jpeg'), p_thumb: pic(40000, 'image/jpeg'), p_item: { data: { w: 9, h: 9 } } })) })
  await gate('一天塞不滿：小程式的標記', async () => {
    const { a, room } = await pair(), ids = Array.from({ length: 30 }, () => id())
    await a.many(room, 'board', ids.map((x) => ({ id: x, kind: 'board', item: { title: '看板' } })))
    await flood(a, (n) => a.rpc('mini_here', { p_item: ids[n % 30], p_value: { x: junk(1900) } }), { most: 4000 })
  })

  // 沒有放新的東西，但是一個請求就重寫好幾千列：舊的那幾千列在整理之前都占著磁碟
  const kids = (room, by, app, kind, parent, n) => run(`insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, slot, title, body, data, rev)
    select gen_random_uuid(), $1, $2, $3, $4, $5, 's' || g, '列' || g, '內容', jsonb_build_object('at', g), 1 from generate_series(1, $6::integer) g`, room, app, kind, by, parent, n)
  await gate('一次重寫幾千列：整張表格刪掉又復原', async () => {
    const { a, room } = await pair(), t = await a.put(room, 'table', 'sheet', { title: '表格' }); await kids(room, a.id, 'table', 'row', t.id, 2000)
    await flood(a, (n) => a.rpc('mini_drop', { p_id: t.id, p_back: !!(n % 2) }), { cap: 2 })
  })
  await gate('一次重寫幾千列：讀到哪裡一直前後跳', async () => {
    const { a, room } = await pair(), t = await a.put(room, 'talk', 'topic', { title: '主題', data: { key: 'x:1' } }); await kids(room, a.id, 'talk', 'post', t.id, 2000)
    await flood(a, (n) => a.rpc('mini_mark', { p_id: t.id, p_kind: 'pass', p_value: { n: n % 2 ? 0 : 5000 } }), { cap: 2 })
  })
  await gate('一次重寫幾百列：標籤換一批人、好友設定，都有次數上限（一次搬 500 位好友還是可以）', async () => {
    const { a, b } = await pair(), tag = (await a.rpc('tag_save', { p_name: '標籤' })).id; let n = 0, why = ''
    for (; n < 400 && !why; n++) await a.rpc('tag_save', { p_id: tag, p_members: n % 2 ? [] : [b.id] }).catch((e) => { why = e.message }); assert.match(why, /^LINK_RATE: /, `換了 ${n} 次都沒有人擋`)
    await already(a, 'friend_set', 1100); why = ''; for (n = 0; n < 300 && !why; n++) await a.rpc('friend_set', { p_friend: b.id, p_patch: { tags: n % 2 ? [] : [tag] } }).catch((e) => { why = e.message }); assert.match(why, /^LINK_RATE: /, `換了 ${n} 次都沒有人擋`); assert.equal(n, 101)
  })
  await gate('一次重寫幾百列：作品牆兩百件一直換順序，有次數上限；順序沒變就不寫', async () => {
    const { a } = await pair(), ids = Array.from({ length: 200 }, id), body = junk(1500), sort = () => a.rpc('work_sort', { p_ids: ids }), place = () => run('select string_agg(id::text || xmin, \',\' order by pos) v from public.warmth_link_works where owner = $1', a.id).then((r) => r[0].v)
    await bulk("insert into public.warmth_link_works(id, owner, title, body, prog, pos) select x, $1, '作品' || n, $3, '{}', n from unnest($2::uuid[]) with ordinality u(x, n)", a.id, ids, body)
    ids.push(ids.shift()); await sort(); const was = await place(); await sort(); assert.equal(await place(), was); assert.equal((await a.rpc('works', {})).l[0].id, ids[0])
    const some = ids.slice(10, 50).reverse(); await a.rpc('work_sort', { p_ids: some }); assert.deepEqual((await run('select id from public.warmth_link_works where owner = $1 order by pos', a.id)).map((x) => x.id), [...some, ...ids.slice(0, 10), ...ids.slice(50)], '畫面只送來一頁，其他的接在後面')
    await already(a, 'work_sort', 90); let n = 0, why = ''; for (; n < 100 && !why; n++) { ids.push(ids.shift()); await sort().catch((e) => { why = e.message }) } assert.match(why, /^LINK_RATE: /, `排了 ${n} 次都沒有人擋，每次重寫 400 KB`)
  })

  /* ---------- 每一次都失敗的請求 ---------- */
  // 失敗的會整個退回，限次也跟著退回；寫到一半的卻已經占了磁碟。以前相冊這一條一分鐘塞得了 2 GB
  await gate('失敗的也算：照片放好了，相冊那一列不合格', async () => {
    const { a, room } = await pair(); await flood(a, () => a.rpc('album_put', { p_room: room, p_id: id(), p_data: pic(600000, 'image/jpeg'), p_item: { due: '不是日期' } }), { bad: true })
  })
  await gate('失敗的也算：一次四百列，最後一列不合格', async () => {
    const { a, room } = await pair()
    await flood(a, () => a.many(room, 'table', [...Array.from({ length: 399 }, () => ({ id: id(), kind: 'row', item: { title: 'x', data: { a: junk(2800) } } })), { id: id(), kind: 'row', item: { title: 'x', due: '不是日期' } }]), { bad: true })
  })
  await gate('失敗的也算：坑單放滿之後，每次送一大批小的', async () => {
    const { a } = await pair(), list = id(), t = Date.now(), v = (n) => Array.from({ length: n }, () => ({ id: id(), list, v: { title: junk(500) }, t: { title: t, list: t } }))
    await a.rpc('den_push', { p_lists: [{ id: list, kind: 'anime', v: { title: '坑單' }, t: { title: t } }] })
    await run(`insert into public.warmth_link_den_items(id, list, owner, key, v, t, rev, born) select gen_random_uuid(), $1, $2, 'k' || g, '{}', '{}', 1, now() from generate_series(1, 19100) g`, list, a.id)
    await flood(a, () => a.rpc('den_push', { p_items: v(1000) }), { bad: true })
  })
  await gate('合併轉發：太大的先看得出來，不會抄到一半才退回', async () => {
    const { a, room } = await pair(), ids = []
    await limit('day', 1000); await limit('database', 100000); await limit('chat', 1000)
    for (let i = 0; i < 6; i++) ids.push((await a.rpc('send', { p_room: room, p_kind: 'asset', p_meta: { data: randomBytes(5200000).toString('base64'), name: 'a.zip', mime: 'application/zip' } })).id)
    const from = await size()
    for (let i = 0; i < 3; i++) { const r = await a.rpc('forward', { p_ids: ids, p_rooms: [room], p_merge: true, p_client: id() }); assert.equal(r.rooms[0].code, 'LINK_TOO_BIG', JSON.stringify(r)) }
    assert.ok(await size() - from < MB, `退回來的也占了 ${((await size() - from) / MB).toFixed(1)} MB`)
    const r = await a.rpc('forward', { p_ids: ids.slice(0, 2), p_rooms: [room], p_merge: true, p_client: id() }); assert.equal(r.n, 1, JSON.stringify(r))
    assert.equal(Number(await one('select count(*) from public.warmth_link_copies where src = any($1)', ids)), 2)
  })

  /* ---------- 放滿了的時候 ---------- */
  await gate('放滿了：照片停了還能說話；都停了也還能收回、刪除、改設定、退出、封鎖，隔天恢復', async () => {
    const { a, b, room } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room, list = id(), item = id(), t = Date.now()
    await limit('database', 100000); await limit('day', 80); await run("select setval('public.warmth_link_meter_' || i, 1) from generate_series(0, 127) i")
    const page = await a.put(room, 'notes', 'page', { title: '筆記', body: junk(3000) })
    await a.rpc('den_push', { p_lists: [{ id: list, kind: 'anime', v: { title: '坑單' }, t: { title: t } }], p_items: [{ id: item, list, v: { title: '作品', note: han(300) }, t: { title: t, list: t, note: t } }] })
    await a.rpc('pref_set', { p_key: 'a.b', p_value: { on: true, x: junk(60) } })
    const used = (mb) => run("insert into public.warmth_link_rate(user_id, what, n) values ($1, 'bytes', $2)", a.id, Math.round(mb * MB))
    await used(79.99); await refused(a.rpc('send', { p_room: room, p_kind: 'image', p_meta: { img: pic(200000), w: 9, h: 9 } }), 'LINK_LIMIT', '照片'); await a.say(room, '照片滿了')
    for (let i = 0; i < 20; i++) await a.say(room, '還能說話' + i)
    await rest(); const said = await a.say(room, '早安'); await used(12.02); for (let i = 0; i < 25; i++) await refused(a.say(room, '嗨'), 'LINK_LIMIT: 今天放的東西太多了（一天最多 80 MB）', '短短一句也一樣')
    await run("select setval('public.warmth_link_meter_' || i, ((floor(extract(epoch from now()) / 3600)::bigint) << 24) + $1::bigint) from generate_series(0, 127) i", Math.ceil(93 * 128))   // 這個小時寫進磁碟的也滿了
    await refused(a.say(room, '嗨'), 'LINK_LIMIT'); await a.rpc('recall', { p_id: said.id }); await a.rpc('mini_drop', { p_id: page.id })
    await a.rpc('pref_set', { p_key: 'a.b', p_value: { on: false } }); await a.rpc('pref_set', { p_key: 'a.b', p_value: null })
    const r = await a.rpc('den_push', { p_items: [{ id: item, list, v: { gone: true }, t: { gone: t + 5 } }] }); assert.deepEqual(r.no, []); assert.ok(await one('select gone from public.warmth_link_den_items where id = $1', item))
    await a.call('leave', g); await a.rpc('report_send', { p_user: b.id, p_kind: 'account', p_reason: '騷擾', p_note: '廣告' }); await a.call('block', b.id)
    await run("update public.warmth_link_rate set at = at - interval '1 day' where user_id = $1 and what = 'bytes'", a.id); await run("select setval('public.warmth_link_meter_' || i, 1) from generate_series(0, 127) i"); const c = await join('新朋友'); await a.say(await friend(a, c), '隔天')
  })
  await gate('放滿了：別人不會被連累（每個人記在兩格，跟塞滿的人撞到一格沒關係）', async () => {
    const { a, b, room } = await pair(); await limit('day', 1); await limit('database', 100000)
    const fill = (from, to) => run("select setval('public.warmth_link_meter_' || i, ((floor(extract(epoch from now()) / 3600)::bigint) << 24) + 9999999) from generate_series($1::integer, $2::integer) i", from, to)
    await run("select setval('public.warmth_link_meter_' || i, 1) from generate_series(0, 127) i")
    await fill(0, 63); await a.say(room, '我還好'); await run("select setval('public.warmth_link_meter_' || i, 1) from generate_series(0, 63) i"); await fill(64, 127); await b.say(room, '我也還好')
    await fill(0, 63); await refused(a.say(room, '兩格都滿'), 'LINK_LIMIT'); await run("select setval('public.warmth_link_meter_' || i, 1) from generate_series(0, 127) i"); await a.say(room, '下一個小時')
  })
  await gate('整個資料庫快滿了：先停照片和檔案，再停文字，不會走到唯讀；刪東西照常', async () => {
    const { a, room } = await pair(); await limit('database', 100000); await limit('day', 1000)
    const now = Math.floor(await size() / MB), page = () => a.put(room, 'notes', 'page', { title: '筆記', body: junk(60000) }), full = async (mb) => { await limit('database', mb); await run("select setval('public.warmth_link_meter_ok', 1)") }
    await full(now + 20); await page(); await full(now - 1)   // 剛好過了照片的線
    await refused(page(), 'LINK_FULL: 伺服器的空間快滿了', '大的先停'); await refused(a.rpc('send', { p_room: room, p_kind: 'image', p_meta: { img: pic(200000), w: 9, h: 9 } }), 'LINK_FULL', '照片')
    let said; for (let i = 0; i < 20; i++) said = await a.say(room, '文字照常' + i)
    await full(Math.floor(now / 1.16))
    for (let i = 0; i < 40; i++) await refused(a.say(room, '嗨'), 'LINK_FULL', '快到底了，文字也停')
    await a.rpc('recall', { p_id: said.id }); await limit('database', 100000); await a.say(room, '恢復了')
  })
  await gate('每一張放得下大段內容的表都有秤重', async () => {
    // 加了新的表就會在這裡停下來：放得下大段文字、圖片、檔案的，加進 20270505 的清單；真的很小、或不是使用者寫的，加進下面並說明為什麼
    const small = {
      '每人或每兩人一列、每列不到幾百字': 'friend_cards friend_marks group_over link_blocks link_boxes link_friends link_pairs link_wear_rooms link_backdrops link_days link_quiet link_tags link_folders link_topics link_bookmarks link_card_swaps link_gifts link_invites link_requests link_request_notes link_reports friend_reports link_packets group_roles group_bans group_mutes group_plans link_ask_blocks link_sticker_packs link_reminders link_wear_gifts link_old_handles link_members link_tag_members link_badges',
      '伺服器寫的，或只有編號和次數': 'link_ai_scopes link_ai_uses link_bundles link_holds link_host_bank link_host_votes link_letters link_limits link_looks link_match_deals link_match_works link_media link_meets link_moment_notes link_rate friend_pulse mini_files mini_flow_queue mini_kinds draw_sheets group_log',
      '一對一通話、一起玩：每個聊天室只有一列，蓋掉重寫': 'friend_calls friend_activities friend_reactions',
      '一起玩：每一輪一列，內容是秤過的筆畫疊起來的；檢舉一天十次': 'link_party_turns link_party_reports',
      '在哪裡、正在看什麼：每人一列，不到 200 字': 'stage_here',
    }
    const ok = new Set(Object.values(small).join(' ').split(' ').map((x) => 'warmth_' + x))
    const all = await run(`select c.relname t, exists (select from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'warmth_weigh') w from pg_class c
      where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace and c.relname ~ '^warmth_(link|mini|group|draw|study|stage|friend)' and exists (select from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.atttypid::regtype::text in ('text', 'jsonb', 'bytea', 'text[]')) order by 1`)
    assert.equal(all.filter((x) => !x.w && !ok.has(x.t)).map((x) => x.t).join(' '), '', '沒有秤重，也沒有說明原因')
    assert.equal(all.filter((x) => x.w && ok.has(x.t)).map((x) => x.t).join(' '), '', '已經秤重了，不用列在例外裡')
    // 改的時候只看觸發器裡列出來的欄位：舊的表加了新的大欄位，也要加進去。下面這幾欄每列不到幾百字
    const tiny = 'link_den_items.t link_den_lists.t link_party_rooms.ext link_party_rooms.pos link_profiles.ask link_profiles.mood link_profiles.privacy link_rooms.book_topics link_wear.auto'.split(' ').map((x) => 'warmth_' + x)
    const cols = await run(`select c.relname || '.' || a.attname c from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.atttypid in ('jsonb'::regtype, 'bytea'::regtype)
      where g.tgname = 'warmth_weigh' and cardinality(g.tgattr::smallint[]) > 0 and a.attnum <> all (g.tgattr::smallint[]) order by 1`)
    assert.equal(cols.map((x) => x.c).filter((x) => !tiny.includes(x)).join(' '), '', '改這一欄的時候沒有秤重')
  })

  /* ---------- 次數 ---------- */
  await gate('計次本身不占空間：一分鐘幾百次的合併成幾列，次數照樣準，過了時間就恢復', async () => {
    const { a } = await pair(), hit = (what, max, span) => run('select public.warmth_link__hit($1, $2, $3, $4::interval, $5)', a.id, what, max, span, '太快了'), rows = async (what) => Number(await one('select count(*) from public.warmth_link_rate where user_id = $1 and what = $2', a.id, what))
    for (let i = 0; i < 900; i++) await hit('t_many', 900, '1 minute')
    await refused(hit('t_many', 900, '1 minute'), 'LINK_RATE', '第 901 次'); assert.ok(await rows('t_many') <= 21, `900 次留下 ${await rows('t_many')} 列`)
    await run("update public.warmth_link_rate set at = at - interval '61 seconds' where what = 't_many'"); await hit('t_many', 900, '1 minute')
    for (let i = 0; i < 5; i++) await hit('t_few', 5, '1 day'); assert.equal(await rows('t_few'), 5, '次數少的一次一列（匯出要看是什麼時候）'); await refused(hit('t_few', 5, '1 day'), 'LINK_RATE')
    // 再也沒用到的那幾種，每天清掉；一天以內的不能清（不然次數就歸零了）
    await run("update public.warmth_link_rate set at = now() - interval '4 days' where what = 't_many'"); await run("update public.warmth_link_rate set at = now() - interval '23 hours' where what = 't_few'")
    await run('select public.warmth_link__base_sweep()'); assert.equal(await rows('t_many'), 0); assert.equal(await rows('t_few'), 5)
  })
  await gate('計次本身不占空間：同一件事整天每幾秒做一次，只留還沒過期的那幾列', async () => {
    const { a } = await pair(), rows = async (what) => Number(await one('select count(*) from public.warmth_link_rate where user_id = $1 and what = $2', a.id, what))
    // 每做一次就讓時間過三秒。一天是 28,800 次；五十幾種一分鐘的限制都這樣做，留兩天就是幾百 MB
    for (const [what, max] of [['t_many', 240], ['t_few', 30]]) {
      await run(`do $x$ begin for i in 1..300 loop perform public.warmth_link__hit('${a.id}', '${what}', ${max}, '1 minute', ''); update public.warmth_link_rate set at = at - interval '3 seconds' where user_id = '${a.id}' and what = '${what}'; end loop; end $x$`)
      assert.ok(await rows(what) <= 22, `一刻鐘裡做了 300 次，留下 ${await rows(what)} 列`)
    }
    for (let i = 0; i < 3; i++) await run("select public.warmth_link__hit($1, 't_day', 3, '1 day', '')", a.id); await refused(run("select public.warmth_link__hit($1, 't_day', 3, '1 day', '')", a.id), 'LINK_RATE', '一天的限制還是照算')
  })
  await gate('每一種次數只有一種期限（過了期限就清掉，同一個名字配兩種期限會算錯）', async () => {
    const src = await run("select proname, regexp_replace(prosrc, '--[^\n]*', '', 'g') s from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'warmth_link__hit\\('"), spans = new Map()
    for (const { s } of src) for (const [, what, span] of s.matchAll(/__hit\(\s*[^,()]+(?:\([^)]*\))?[^,()]*,\s*'([a-z0-9_]+)'\s*,[^,]+,\s*(?:interval\s*)?'([^']+)'/g)) spans.set(what, new Set([...(spans.get(what) ?? []), span]))
    assert.ok(spans.size > 100, `只找到 ${spans.size} 種`); assert.deepEqual([...spans].filter(([, v]) => v.size > 1).map(([k, v]) => k + '：' + [...v]), [])
  })
  await gate('不同功能的次數不會互相占用', async () => {
    const { a, b, room } = await pair(), c = await join('新朋友')
    for (let i = 0; i < 45; i++) await a.rpc('find', { p_room: room, p_query: '早安' + i })
    assert.equal((await a.rpc('lookup', { p_by: 'code', p_key: c.code })).found, true, '在聊天裡找了幾十次，還是能加好友')
    const t = (await a.rpc('topic', { p_name: '主題' })).id ?? (await run('select id from public.warmth_link_topics where owner = $1', a.id).catch(() => run('select id from public.warmth_link_topics limit 1')))[0].id
    for (let i = 0; i < 45; i++) await a.rpc('topic', { p_id: t, p_name: '主題' + i })
    const g = (await a.call('group_create', '同好會', [b.id])).room, fo = (await a.rpc('chan_save', { p_room: g, p_id: null, p_patch: { chan: 'forum', name: '討論區' } })).id
    await a.rpc('forum_save', { p_room: fo, p_id: id(), p_item: { title: '改書籤的分類，不會用掉討論區的次數', body: '內文' } })
    const n = await a.say(room, '玩嗎'); for (let i = 0; i < 65; i++) { if (i % 25 === 0) await run("update public.warmth_link_rate set at = at - interval '2 minutes' where user_id = $1", a.id); await a.rpc('game_later', { p_id: n.id, p_on: !(i % 2) }).catch((e) => assert.doesNotMatch(e.message, /LINK_RATE/)) }
    await a.rpc('later_set', { p_id: id(), p_room: room, p_body: '定時', p_due: new Date(Date.now() + 36e5).toISOString() })
  })
  await gate('群組管理紀錄塞不爆：禁言一直開關', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room; await limit('day', 80); await limit('database', 100000)
    await already(a, 'group_log', 900); let n = 0, why = ''; for (; n < 300 && !why; n++) await a.rpc('mute', { p_room: g, p_user: b.id, p_minutes: n % 2 ? 0 : 10, p_why: '為什麼'.repeat(15) }).catch((e) => { why = e.message })
    assert.match(why, /^LINK_RATE: 今天的管理操作太多了/, `開關了 ${n} 次都沒有人擋`); assert.ok(n > 50 && n <= 101, String(n))
    await run("update public.warmth_link_rate set at = at - interval '1 day' where user_id = $1", a.id); await a.rpc('remove', { p_room: g, p_user: b.id, p_ban: true })
  })
  await gate('收來的名片一直換新（一份幾十 KB）有次數上限；改備註不算', async () => {
    const { a, b } = await pair(), c = id(); await limit('day', 1000)
    await a.rpc('card_save', { p_id: c, p_card: { purpose: 'daily', title: '名片', see: 'friends', data: Array.from({ length: 20 }, (_, i) => ({ k: 'c' + i, l: '欄位', v: junk(1190) })) } })
    const r = await b.rpc('card_keep', { p_id: c }), k = r.id ?? r.kept?.id ?? (await run('select id from public.warmth_link_card_kept where keeper = $1', b.id))[0].id
    let n = 0, why = ''; for (; n < 400 && !why; n++) await b.rpc('card_kept_set', { p_id: k, p_patch: { take: 'new' } }).catch((e) => { why = e.message })
    assert.match(why, /^LINK_RATE: /, `換了 ${n} 次都沒有人擋`); assert.equal(n, 121); for (let i = 0; i < 200; i++) await b.rpc('card_kept_set', { p_id: k, p_patch: { note: '備註' + i } })
  })

  /* ---------- 排程：一筆出錯、一個人卡著，都不能連累別人；一輪不能把聊天室鎖太久 ---------- */
  const folk = async (key, n, face = 0) => {   // n 個沒有登入的人，編號是 md5(key || 1…n)；face＝頭像大約幾 KB
    await bulk("insert into auth.users(id, email) select md5($1 || g)::uuid, md5($1 || g) || '@test.invalid' from generate_series(1, $2::integer) g", key, n)
    await bulk(`insert into public.warmth_link_profiles(id, user_id, code, nickname, handle, uid, avatar) select md5($1 || g)::uuid, md5($1 || g)::uuid, translate(upper(substr(md5($1 || g), 1, 8)), '01', 'XY'), '路人' || g, 'c' || substr(md5($1 || g), 1, 18), 900000000 + (hashtextextended($1 || g, 0) & 1073741823),
      case when $3::integer > 0 then 'data:image/png;base64,' || repeat(md5($1 || g), $3::integer * 32) end from generate_series(1, $2::integer) g`, key, n, face)
    await bulk('insert into public.warmth_friend_pulse(pid) select md5($1 || g)::uuid from generate_series(1, $2::integer) g', key, n)
  }
  const crowd = async (room, n) => { await folk(room, n); await bulk('insert into public.warmth_link_members(room_id, user_id) select $1::text::uuid, md5($1 || g)::uuid from generate_series(1, $2::integer) g', room, n) }   // 直接進群。一個群最多 50 人
  const pals = async (p, key, n, face) => {   // n 位好友，各有一個私聊 md5('房' || key || 1…n)
    await folk(key, n, face)
    await bulk("insert into public.warmth_link_friends(user_id, friend_id) select x.* from generate_series(1, $3::integer) g, lateral (values ($1::uuid, md5($2 || g)::uuid), (md5($2 || g)::uuid, $1::uuid)) x", p.id, key, n)
    await bulk("insert into public.warmth_link_rooms(id, kind, a_id, b_id) select md5('房' || $2 || g)::uuid, 'direct', least($1::uuid, md5($2 || g)::uuid), greatest($1::uuid, md5($2 || g)::uuid) from generate_series(1, $3::integer) g", p.id, key, n)
    await bulk("insert into public.warmth_link_members(room_id, user_id) select md5('房' || $2 || g)::uuid, x from generate_series(1, $3::integer) g, lateral (values ($1::uuid), (md5($2 || g)::uuid)) v(x)", p.id, key, n)
  }
  const left = async (sql, ...v) => Number(await one('select count(*) from public.' + sql, ...v))
  const timed = async (sql, ...v) => { const t = performance.now(), r = await run(sql, ...v), ms = performance.now() - t; if (MEASURE) console.log(`    ${ms.toFixed(0)} ms　${sql.slice(0, 90)}`); return { ms, v: r[0] && Object.values(r[0])[0] } }
  await gate('一天塞不滿：一口氣解除幾百位好友（每個聊天室都留一份當時的照片）；滿了只是不留照片，人一定走得了；又加回來的那一份之後清掉', async () => {
    const a = await join('朋友很多的'), n = 60; await a.rpc('profile_set', { p_avatar: pic(190000) }); await pals(a, '走', n); const f = (await run("select md5('走' || g)::uuid id from generate_series(1, $1::integer) g", n)).map((x) => x.id)
    await limit('day', 3); await limit('database', 100000); await run("select setval('public.warmth_link_meter_' || i, 1) from generate_series(0, 127) i"); await run('delete from public.warmth_link_rate')
    const from = await size(); for (const [i, x] of f.entries()) await (i % 3 ? a.call('unfriend', x) : a.call('block', x)); const grew = (await size() - from) / MB
    if (MEASURE) console.log(`    ${n} 位 → 多 ${grew.toFixed(1)} MB`)
    assert.ok(grew < 6, `解除 ${n} 位好友占了 ${grew.toFixed(1)} MB`); assert.equal(await left('warmth_link_friends where user_id = $1', a.id), 0, '每一位都真的解除了')
    await a.rpc('profile_set', { p_name: '後來改的名字' }).catch(() => run("update public.warmth_link_profiles set nickname = '後來改的名字' where id = $1", a.id))
    const seen = []; for (const i of [1, n - 1]) { const s = await session({ uid: f[i] }); used.push(s.c); seen.push((await s.call('rooms')).rooms[0].peer) }
    assert.deepEqual(seen.map((x) => [x.nickname, !!x.avatar]), [['朋友很多的', true], ['朋友很多的', false]], '名字都停在那一刻；照片放得下的才留')
    const room = await one("select md5('房走2')::uuid"); await bulk('insert into public.warmth_link_members(room_id, user_id) values ($1, $2)', room, a.id); await run('select public.warmth_link__chat_sweep()')
    assert.deepEqual([await left('warmth_link_rooms where id = $1 and was is null', room), await left("warmth_link_rooms where kind = 'direct' and $1 in (a_id, b_id) and was is not null", a.id)], [1, n - 1], '兩個人又都在的才清，別的留著')
  })
  await gate('定時訊息：四個人同一分鐘排了一百則要傳進大群，一輪不會把大家鎖在外面', async () => {
    const people = []; for (let i = 0; i < 4; i++) people.push(await join('排排' + i)); const [a] = people, z = await join('朋友'); await friend(a, z); const g = (await a.call('group_create', '大群', [z.id])).room
    await crowd(g, 45); for (const p of people.slice(1)) await run('insert into public.warmth_link_members(room_id, user_id) values ($1, $2)', g, p.id)
    for (const p of people) await bulk("insert into public.warmth_link_later(id, pid, room_id, body, due, run_at) select gen_random_uuid(), $1, $2, '定時 ' || x, now() - interval '1 minute', now() - interval '1 minute' from generate_series(1, 28) x", p.id, g)
    const rev = () => one('select max(p.rev) from public.warmth_friend_pulse p where p.pid = md5($1 || 1)::uuid', g).then(Number), was = await rev(), r = await timed('select public.warmth_link__chat_tick()'), sent = r.v.sent
    assert.ok(r.ms < 7000, `一輪跑了 ${(r.ms / 1000).toFixed(1)} 秒，這段時間群裡誰都不能說話`); assert.ok(await rev() - was <= 6, `一輪叫了同一個人 ${await rev() - was} 次`)
    for (let i = 0; i < 12 && sent < 112; i++) if (!(await one('select public.warmth_link__chat_tick()')).sent) break
    assert.equal(Number(await one("select count(*) from public.warmth_link_messages where room_id = $1 and kind = 'text'", g)), 112, '一則都沒有少，也沒有多')
  })
  await gate('定時訊息：有一則送不出去、寫的人又正在收別人的訊息，別人的照樣送', async () => {
    const { a, b, room } = await pair(), { a: c, room: other } = await pair(), e = await join('第三個人'), chat = await friend(e, a), due = new Date(Date.now() + 36e5).toISOString()
    await a.rpc('later_set', { p_id: id(), p_room: room, p_body: '送不出去的', p_due: due }); await c.rpc('later_set', { p_id: id(), p_room: other, p_body: '準時送到', p_due: due }); await b.call('block', a.id)
    await run("update public.warmth_link_later set run_at = now() - interval '1 minute' - case when pid = $1 then interval '1 second' else interval '0' end", a.id)
    await e.c.query('begin'); await e.say(chat, '正在傳')
    const r = await one('select public.warmth_link__chat_tick()').catch((x) => x); await e.c.query('commit'); assert.ok(!(r instanceof Error), '整批都沒有送：' + r.message)
    assert.equal(Number(await one("select count(*) from public.warmth_link_messages where room_id = $1 and body = '準時送到'", other)), 1); assert.equal(await one('select state from public.warmth_link_later where pid = $1', a.id), 'fail')
  })
  await gate('自動化：幾百條規則都設同一分鐘，一輪不會卡住聊天室；沒輪到的下一輪接著做', async () => {
    const { a, b } = await pair(), rooms = []; for (let i = 0; i < 12; i++) rooms.push((await a.call('group_create', '群' + i, [b.id])).room); for (const g of rooms) await crowd(g, 48)
    await run(`insert into public.warmth_mini_items(id, room_id, app, kind, author, editor, title, data, rev) select gen_random_uuid(), r, 'flow', 'rule', $1, $1, '規則' || g,
      jsonb_build_object('tz', 'Asia/Taipei', 'when', '{"t":"time","at":"08:00","days":[1,2,3,4,5,6,7],"tz":"Asia/Taipei"}'::jsonb, 'then', '{"t":"say","text":"早安","loud":true}'::jsonb), g from unnest($2::uuid[]) r, generate_series(1, 25) g`, a.id, rooms)
    await run("update public.warmth_mini_flow_next set run_at = now() - interval '1 minute'"); const rev = () => one('select rev from public.warmth_friend_pulse where pid = $1', b.id).then(Number), was = await rev(), r = await timed('select public.warmth_link__flow_tick()')
    assert.ok(r.ms < 7000, `一輪跑了 ${(r.ms / 1000).toFixed(1)} 秒`); assert.ok(await rev() - was <= 6, `一輪叫了同一個人 ${await rev() - was} 次`)
    for (let i = 0; i < 12; i++) if (!(await one('select public.warmth_link__flow_tick()'))) break
    assert.equal(Number(await one("select count(*) from public.warmth_link_messages where room_id = any ($1::uuid[]) and body = '早安'", rooms)), 300, '每一條剛好說一次')
  })
  const phones = async () => { if (await one("select to_regclass('public.warmth_push_queue') is null")) await db.query((await readFile(new URL('../../supabase/sql/push.sql', import.meta.url), 'utf8')).match(/create table if not exists public\.warmth_push_subs[\s\S]*?(?=\n-- 小設定)/)[0]); await bulk("insert into public.warmth_push_subs(user_id, device_id, endpoint, p256dh, auth) select user_id, 'd', 'https://push.test.invalid/' || user_id, 'x', 'x' from public.warmth_link_profiles on conflict do nothing") }
  await gate('通知灌不爆：五十人的群裡放幾百件到期提醒，不會替每個人各排幾百則通知；別人的提醒不會被擠掉', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '大群', [b.id])).room, { a: c, b: d, room } = await pair(); await crowd(g, 48); await phones(); await run('delete from public.warmth_push_queue')
    const task = (i, due) => ({ op: 'put', kind: 'task', id: id(), item: { title: '待辦' + i, due, data: { remind: 0 } } }), due = new Date(Date.now() + 60e3).toISOString()
    for (let k = 0; k < 3; k++) await a.many(g, 'todo', Array.from({ length: 300 }, (_, i) => task(i, due))); await c.put(room, 'todo', 'task', { title: '別人的', due, data: { remind: 0 } })
    await run("update public.warmth_todo_bells set ring = now() - interval '1 minute' + case when item in (select id from public.warmth_mini_items where author = $1) then interval '10 seconds' else interval '0' end", c.id)
    const was = await size(); await run('select public.warmth_link__flow_tick()'); assert.equal(await left("warmth_push_queue where user_id = $1 and tag like 'link:todo:%'", d.uid), 1, '別人的提醒第一輪就要排進去')
    for (let i = 0; i < 40 && await left('warmth_todo_bells'); i++) await run('select public.warmth_link__flow_tick()')
    const n = await left('warmth_push_queue'), mb = (await size() - was) / MB; if (MEASURE) console.log(`    ${n} 則通知，${mb.toFixed(0)} MB`); assert.ok(n <= 2200, `九百件待辦排了 ${n} 則通知，${mb.toFixed(0)} MB`); assert.equal(await left('warmth_todo_bells'), 0)
  })
  // 推播一分鐘只送得出一百則（supabase/functions/push 的 TICK_MAX），先到期的先送，晚了半小時的就不送。這個人的通知第幾分鐘才輪到
  const wait = async (uid) => {
    const rows = await run("select user_id u, extract(epoch from due_at - now())::float / 60 m from public.warmth_push_queue where sent_at is null and cancelled_at is null order by due_at, id")
    for (let t = 1; t < 120; t++) if (rows.splice(0, Math.min(100, rows.filter((x) => x.m <= t).length)).some((x) => x.u === uid)) return t
    return 120
  }
  await gate('通知不塞車：一個人同時在十個群說話、排十則定時訊息、自己設幾百個提醒，別人的通知都不用排在後面等；他引起的也還是會送到', async () => {
    const { a, b } = await pair(), { a: c, b: d, room } = await pair(), all = []; for (let i = 0; i < 10; i++) { const g = (await a.call('group_create', '群' + i, [b.id])).room; await crowd(g, 48); all.push(g) } await phones()
    const clear = async () => { await run('delete from public.warmth_push_queue'); await run("delete from public.warmth_link_rate where what = 'push'") }, last = await one('select md5($1 || 5)::uuid', all[9])
    const calm = async (what) => { await c.say(room, '在嗎'); const t = await wait(d.uid); assert.ok(t <= 2, `${what}：別人的通知第 ${t} 分鐘才送得出去`); await run("update public.warmth_push_queue set sent_at = now() where user_id = $1", d.uid) }
    await clear(); await a.say(all[0], '大家好'); assert.equal(await left("warmth_push_queue where due_at < now() + interval '30 seconds'"), 49, '只在一個群說話：馬上通知'); for (const g of all.slice(1)) await a.say(g, '大家好')
    await calm('在十個群說話'); assert.equal(await left('warmth_push_queue where sent_at is null'), 490, '往後排的還是會送到'); await b.say(all[9], '我也來'); assert.ok(await wait(last) <= 2, '排在後面的群有別人說話，就不用再等')
    await clear(); await bulk("update public.warmth_link_messages set created_at = created_at - interval '1 hour' where sender_id = $1", a.id)
    for (const g of all) await bulk("insert into public.warmth_link_later(id, pid, room_id, body, due, run_at) values (gen_random_uuid(), $1, $2, '定時', now() - interval '1 minute', now() - interval '1 minute')", a.id, g)
    await run('select public.warmth_link__chat_tick()'); assert.equal(await left('warmth_push_queue where sent_at is null'), 490); await calm('十則定時訊息')
    await clear(); const due = new Date(Date.now() + 60e3).toISOString(); await a.many(all[0], 'todo', Array.from({ length: 300 }, (_, i) => ({ op: 'put', kind: 'task', id: id(), item: { title: '待辦' + i, due, duty: b.id, data: { remind: 0 } } })))
    await clear(); await run("update public.warmth_todo_bells set ring = now() - interval '1 minute'"); for (let i = 0; i < 20 && await left('warmth_todo_bells'); i++) await run('select public.warmth_link__flow_tick()')
    if (MEASURE) console.log('    提醒 ' + await left('warmth_push_queue') + ' 則'); await calm('三百個提醒')
  })
  for (const [name, ready, tick, done] of [
    ['時間膠囊', async (a, room) => { const x = await a.put(room, 'capsule', 'capsule', { title: '信', body: '嗨', opens: new Date(Date.now() + 864e5).toISOString() }); await bulk("update public.warmth_mini_items set opens = now() - interval '1 minute' where id = $1", x.id); return x.id }, 'capsule_ring', "state = 'open'"],
    ['投票到期', async (a, room) => { const x = (await a.rpc('poll_add', { p_room: room, p_item: { title: '吃什麼', data: { type: 'one', options: [{ t: '飯' }, { t: '麵' }], until: new Date(Date.now() + 864e5).toISOString() } } }).catch(() => null))
      const i = x?.item?.id ?? x?.id ?? (await a.put(room, 'poll', 'poll', { title: '吃什麼', data: { type: 'one', options: [{ id: 'a', t: '飯' }, { id: 'b', t: '麵' }], until: new Date(Date.now() + 864e5).toISOString().slice(0, 19) + 'Z' } })).id
      await bulk(`update public.warmth_mini_items set data = data || '{"until":"2020-01-01T00:00:00Z"}' where id = $1`, i); return i }, 'cal_sweep', "state <> ''"],
  ]) await gate(`排程不等人：有一個聊天室正忙著，${name}照樣處理別的聊天室`, async () => {
    const { a, room } = await pair(), { a: c, room: other } = await pair(), x = await ready(a, room), y = await ready(c, other)
    await a.c.query('begin'); await a.put(room, 'notes', 'page', { title: '還沒寫完', body: '…' })   // 占著這個聊天室
    await run("set statement_timeout = '6s'"); const r = await run(`select public.warmth_link__${tick}()`).catch((e) => e); await run("set statement_timeout = '30s'"); await a.c.query('commit')
    assert.ok(!(r instanceof Error), '等一個聊天室，等到整批失敗：' + r.message); const ok = (i) => one(`select ${done} from public.warmth_mini_items where id = $1`, i)
    assert.equal(await ok(y), true, '別的聊天室要處理好'); assert.equal(await ok(x), false); await run(`select public.warmth_link__${tick}()`); assert.equal(await ok(x), true, '忙完了，下一輪就輪到它')
  })

  const body = (room, text) => one('select count(*) from public.warmth_link_messages where room_id = $1 and body = $2', room, text).then(Number)
  await gate('排程不等人：一個人占著自己的聊天室不放，又在裡面排了十幾則定時訊息，別人的第一輪就送；他忙完之後，自己的也照順序送完', async () => {
    const { a, room } = await pair(), { a: c, room: other } = await pair(), due = new Date(Date.now() + 36e5).toISOString(), n = 14
    for (let i = 0; i < n; i++) await a.rpc('later_set', { p_id: id(), p_room: room, p_body: '佔' + i, p_due: due }); await c.rpc('later_set', { p_id: id(), p_room: other, p_body: '準時送到', p_due: due })
    await run("update public.warmth_link_later l set run_at = x.t, due = x.t from (select id, now() - interval '2 minutes' + case when pid = $1 then substr(body, 2)::integer * interval '1 second' else interval '1 minute' end t from public.warmth_link_later) x where x.id = l.id", a.id)
    await a.c.query('begin'); await a.say(room, '占著'); await run('select public.warmth_link__chat_tick()'); const got = await body(other, '準時送到'); await a.c.query('commit')
    assert.equal(got, 1, '別人的定時訊息，第一輪就要送'); await run('select public.warmth_link__chat_tick()')
    for (let i = 0; i < 4 && await left('warmth_link_later'); i++) { await rest(); await run("update public.warmth_link_later set run_at = now() - interval '1 second' where run_at > now()"); await run('select public.warmth_link__chat_tick()') }
    assert.deepEqual((await run("select body from public.warmth_link_messages where room_id = $1 and body like '佔%' order by id", room)).map((x) => x.body), Array.from({ length: n }, (_, i) => '佔' + i), '每一則一次，順序不變')
  })
  await gate('排程不等人：自動化也一樣；聊天室正忙著的時候說一句話，不會替每一條規則各等一次', async () => {
    const { a, b, room } = await pair(), { a: c, b: d, room: other } = await pair(), rule = (p, r, text) => p.put(r, 'flow', 'rule', { title: text, data: { when: { t: 'word', w: '開飯' }, then: { t: 'say', text } } })
    for (let i = 0; i < 20; i++) await rule(a, room, '占位' + i); await rule(c, other, '自動回覆')
    const hold = async (r) => { const x = await connect(); used.push(x); await x.query('begin'); await x.query('select 1 from public.warmth_mini_rooms where room_id = $1 for update', [r]); return () => x.query('commit') }   // 一次存四百筆的時候，那幾秒鎖住的就是這一列
    const mine = await hold(room), t = performance.now(); await b.say(room, '開飯'); const ms = performance.now() - t, theirs = await hold(other); await d.say(other, '開飯'); await theirs()
    assert.equal(await left('warmth_mini_flow_queue'), 21); await run('select public.warmth_link__flow_tick()'); const ok = await body(other, '自動回覆'); await mine()
    assert.equal(ok, 1, '別人的自動化，第一輪就要做'); assert.ok(ms < 4000, `說一句話等了 ${(ms / 1000).toFixed(1)} 秒`)
    for (let i = 0; i < 8 && await left('warmth_mini_flow_queue'); i++) await run('select public.warmth_link__flow_tick()'); let done = 0; for (let i = 0; i < 20; i++) done += await body(room, '占位' + i); assert.equal(done, 20, '忙完之後每一條做一次')
  })

  await gate('自動化：二十條規則都做不成，一次勾完一百件待辦，不會每一件都全部再試一遍、把整個群鎖住幾十秒；做得成的照樣做', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '群', [b.id])).room, tasks = Array.from({ length: 100 }, () => id()), done = (x) => a.many(g, 'todo', x.map((k) => ({ id: k, item: { state: 'done' } })))
    const rule = (title, then) => a.put(g, 'flow', 'rule', { title, data: { when: { t: 'done' }, then } }); for (let i = 0; i < 19; i++) await rule('做不成' + i, { t: 'todo', text: '接著做 {什麼}', days: 1 }); await rule('做得成', { t: 'say', text: '做完了' })
    await a.many(g, 'todo', tasks.map((k, i) => ({ id: k, kind: 'task', item: { title: '事' + i } }))); await bulk("insert into public.warmth_mini_items(id, room_id, app, kind, author, editor, title, rev) select gen_random_uuid(), $1, 'todo', 'task', $2, $2, 'x', x from generate_series(1, 2900) x", g, a.id)   // 待辦已經放滿：規則要再加一件，每次都失敗
    const t = performance.now(); await done(tasks); const ms = performance.now() - t, runs = (await run("select title, data ->> 'ok' ok from public.warmth_mini_items where room_id = $1 and app = 'flow' and kind = 'run'", g))
    if (MEASURE) console.log(`    ${Math.round(ms)} ms，${runs.length} 筆紀錄`)
    assert.equal(await body(g, '做完了'), 30, '做得成的，一小時照樣做三十次'); assert.ok(runs.length <= 30 + 19 * 3 + 1, `試了 ${runs.length} 次`); assert.ok(ms < 5000, `花了 ${(ms / 1000).toFixed(1)} 秒`)
    const old = (cond) => run(`update public.warmth_mini_items set made = made - interval '61 minutes' where room_id = $1 and kind = 'run' and ${cond}`, g), finish = async (title) => { const x = await a.put(g, 'todo', 'task', { title }); await a.put(g, 'todo', 'task', { state: 'done' }, { id: x.id, ver: x.ver }) }
    await old("data ->> 'ok' = 'true'"); await bulk("update public.warmth_mini_items set gone = true where id in (select id from public.warmth_mini_items where room_id = $1 and title = 'x' limit 1)", g)
    const fix = (await run("select id, ver from public.warmth_mini_items where room_id = $1 and kind = 'rule' and title = '做不成0'", g))[0]; await a.put(g, 'flow', 'rule', { data: { when: { t: 'done' }, then: { t: 'say', text: '改好了' } } }, { id: fix.id, ver: fix.ver })
    await finish('改完再一件'); assert.equal(await body(g, '改好了'), 1, '規則改過就馬上再試'); await old('true'); await bulk("update public.warmth_mini_items set gone = true where room_id = $1 and title = 'x'", g)
    await finish('新的'); assert.equal(await left("warmth_mini_items where room_id = $1 and app = 'todo' and title = '接著做 新的'", g), 18, '過了一小時、放得下了，就照樣做')
  })

  /* ---------- 刪得掉 ---------- */
  await gate('叫醒灌不爆：一直切換「正在輸入」、一直刪掉又復原，不會讓全群的手機一直重新讀取；別人的、照常聊天的不受影響', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '大群', [b.id])).room, item = await a.put(g, 'todo', 'task', { title: '待辦', data: {} }); await crowd(g, 48); await a.rpc('privacy', { p_options: { presence: 'online' } }); await run('delete from public.warmth_link_rate where user_id = $1', a.id)
    const rev = () => one('select rev from public.warmth_friend_pulse where pid = md5($1 || 1)::uuid', g).then(Number); let was = await rev()
    for (let i = 0; i < 300; i++) { await a.call('status', g, 'typing'); await a.call('status', g, 'stop') } let n = await rev() - was; assert.ok(n > 100 && n <= 420, `切換 600 次，全群每個人被叫了 ${n} 次`)
    was = await rev(); await a.say(g, '一般的訊息'); assert.ok(await rev() > was, '說話照樣馬上看得到')
    await run("insert into public.warmth_link_rate(user_id, what, n) values ($1, 'wake', 75000)", a.id); was = await rev(); for (let i = 0; i < 40; i++) await a.rpc('mini_drop', { p_id: item.id, p_back: i % 2 === 1 }); n = await rev() - was; assert.ok(n < 5, `滿了之後又叫了 ${n} 次`)
    was = await rev(); await b.say(g, '別人說話'); assert.ok(await rev() > was); await a.say(g, '還是送得出去'); assert.equal((await b.call('messages', g)).messages.at(-1).body, '還是送得出去')
    await run("update public.warmth_link_rate set at = at - interval '11 minutes' where user_id = $1 and what = 'wake'", a.id); was = await rev(); await a.say(g, '過了十分鐘'); assert.ok(await rev() > was); assert.ok(await left("warmth_link_rate where user_id = $1 and what = 'wake'", a.id) < 3, '過期的順手清掉')
  })
  await gate('五十人的群：每個人各自看過一則訊息，不用每次都叫醒全群；自己的其他裝置、私聊的「已讀」照舊', async () => {
    const { a, b, room } = await pair(), all = [b]; for (const name of ['丙', '丁', '戊']) { const x = await join(name); await friend(a, x); all.push(x) }
    const g = (await a.call('group_create', '大群', all.map((x) => x.id))).room; await crowd(g, 45); const m = await a.say(g, '大家看一下'), mine = (p) => one('select rev from public.warmth_friend_pulse where pid = $1', p.id).then(Number)
    const sum = () => one('select sum(p.rev) from public.warmth_friend_pulse p join public.warmth_link_members m on m.user_id = p.pid and m.room_id = $1', g).then(Number), was = await sum(), own = await mine(b)
    for (const x of all) await x.call('read', g, m.id); const n = await sum() - was
    assert.ok(await mine(b) > own, '自己的其他裝置也要變成已讀'); assert.ok(n <= 8, `四個人看過一則訊息，全群一共被叫了 ${n} 次`)
    const d = await a.say(room, '私聊'); let w = await mine(a); await b.call('delivered', [d.id]); assert.ok(await mine(a) > w, '已送達'); w = await mine(a); await b.call('read', room, d.id); assert.ok(await mine(a) > w, '已讀'); assert.equal((await a.call('messages', room)).seen, d.id)
  })
  await gate('會一次刪很多列的表：每一個指過去的欄位都有索引（不然每刪一列就從頭找一遍）', async () => {
    const bad = await run(`with fk as (select c.conrelid, c.confrelid, c.conkey[1] col, c.conrelid::regclass::text || '.' || a.attname name from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
        where c.contype = 'f' and cardinality(c.conkey) = 1 and c.confrelid = any (array['warmth_link_messages', 'warmth_mini_items', 'warmth_link_moments', 'warmth_link_moment_comments', 'warmth_group_topics', 'warmth_group_replies', 'warmth_link_den_lists',
          'warmth_link_den_items', 'warmth_link_bundles', 'warmth_link_media', 'warmth_link_cards', 'warmth_link_asks']::regclass[]))
      select name || ' → ' || confrelid::regclass v from fk where not exists (select from pg_index i where i.indrelid = fk.conrelid and i.indkey[0] = fk.col
        and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) ~ ('^\\(?' || (select attname from pg_attribute where attrelid = fk.conrelid and attnum = fk.col) || ' IS NOT NULL\\)?$'))) order by 1`)
    assert.deepEqual(bad.map((x) => x.v), [])
  })
  await gate('討論區被洗了幾萬則回覆：主題還是刪得掉', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '同好會', [b.id])).room, fo = (await a.rpc('chan_save', { p_room: g, p_id: null, p_patch: { chan: 'forum', name: '討論區' } })).id, t = id()
    await b.rpc('forum_save', { p_room: fo, p_id: t, p_item: { title: '洗版', body: '洗' } })
    await bulk("insert into public.warmth_group_replies(id, topic, author, body) select gen_random_uuid(), case when g <= 2500 then $1::uuid else gen_random_uuid() end, $2, '洗版' || g from generate_series(1, 40000) g", t, b.id)
    const x = Date.now(); await a.rpc('forum_drop', { p_id: t }); assert.ok(Date.now() - x < 4000, `刪了 ${Date.now() - x} ms`); assert.equal(Number(await one('select count(*) from public.warmth_group_replies where topic = $1', t)), 0)
  })
  const talk = (room, from, n) => bulk("insert into public.warmth_link_messages(room_id, sender_id, kind, body) select $1, $2, 'text', '話' || g from generate_series(1, $3::integer) g", room, from, n)
  const quick = async (why, most, fn) => { const t = performance.now(), r = await fn(), ms = performance.now() - t; assert.ok(ms < most, `${why}花了 ${(ms / 1000).toFixed(1)} 秒`); return r }
  await gate('聊很多的聊天室：最後一個人退得出去，頻道、私聊也刪得掉；內容之後分批清，這段時間誰都看不到', async () => {
    const { a, b, room } = await pair(), z = await join('路人'), g = (await a.call('group_create', '老群', [b.id])).room, ch = (await a.rpc('chan_save', { p_room: g, p_id: null, p_patch: { chan: 'text', name: '閒聊' } })).id
    const { code } = (await a.rpc('group_set', { p_room: g, p_patch: { enter: 'apply' } })).set, root = await a.say(ch, '開個話題'), th = (await b.call('thread', root.id)).id
    for (const r of [g, ch, room, th]) await talk(r, a.id, 6000); await run('analyze public.warmth_link_messages')
    await quick('刪頻道', 1500, () => a.rpc('chan_drop', { p_room: g, p_id: ch })); await b.call('leave', g); await quick('最後一個人退群', 1500, () => a.call('leave', g))
    await quick('刪掉整個私聊', 1500, async () => { await a.call('unfriend', b.id); await b.call('unfriend', a.id) })
    const all = [g, ch, room, th]; assert.ok(await left("warmth_link_messages where room_id = any ($1::uuid[]) and kind = 'text'", all) >= 24000, '不在按下去的當下刪：幾萬則會超過伺服器給的時間，整個退回，永遠刪不掉'); for (const p of [a, b]) { const s = JSON.stringify([await p.call('rooms'), await p.call('groups').catch(() => null)]); for (const r of all) { assert.ok(!s.includes(r)); await refused(p.call('messages', r), 'LINK_'); await refused(p.say(r, '還在嗎'), 'LINK_') } }
    await refused(z.call('join_look', code), 'LINK_NOT_FOUND')
    const again = await friend(a, b); assert.notEqual(again, room, '重新加好友是新的聊天'); assert.ok(!(await a.call('messages', again)).messages.some((m) => /^話/.test(m.body)), '以前的內容不會回來')
    assert.ok(await left('warmth_link_messages where room_id = any ($1::uuid[])', all) > 0); let n = 0; for (; n < 20 && await left('warmth_link_rooms where id = any ($1::uuid[])', all); n++) await quick('清一輪', 9000, () => run("select public.warmth_link__dust('5 seconds')"))
    assert.deepEqual([await left('warmth_link_messages where room_id = any ($1::uuid[])', all), await left('warmth_link_rooms where id = any ($1::uuid[])', all)], [0, 0]); await b.say(again, '新的聊天照常')
  })
  await gate('註銷：聊很多、好友幾百位的帳號，分幾輪清完，最後真的刪得掉；別人的聊天照常', async () => {
    await db.query(await readFile(new URL('../../supabase/migrations/20270506_warmth_account_closing.sql', import.meta.url), 'utf8'))
    const { a, b, room } = await pair(), g = (await a.call('group_create', '群', [b.id])).room, solo = (await a.call('group_create', '一個人的群', [b.id])).room; await b.call('leave', solo)
    await pals(a, '朋', 300)
    await bulk("insert into public.warmth_link_messages(room_id, sender_id, kind, body) select md5('房朋' || (g % 300 + 1))::uuid, $1, 'text', '話' || g from generate_series(1, 5000) g", a.id)
    for (const r of [room, g, solo]) await talk(r, a.id, 5000); await run('analyze'); await b.say(g, '我說的')
    await run("insert into public.warmth_account_closings(user_id, due_at) values ($1, now() - interval '1 minute')", a.uid)
    let r, n = 0; do r = await quick('一輪', 9000, () => one('select public.warmth_account_begin($1)', a.uid)); while (r.reason === 'busy' && ++n < 20)
    assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(await left('warmth_link_messages where sender_id = $1', a.id), 0, '最後那一步只有十秒，不能把幾萬則留給它'); await quick('最後刪掉帳號', 6000, () => run('delete from auth.users where id = $1', a.uid))
    assert.equal(await left('warmth_link_profiles where id = $1', a.id), 0); assert.equal(await left("warmth_link_messages where room_id = $1 and sender_id is null and kind = 'text'", g), 5000, '他在群裡說過的話留著，沒有名字'); await b.say(g, '群還在')
    for (let i = 0; i < 20 && await left('warmth_link_rooms where gone is not null'); i++) await run('select public.warmth_link__dust()')
    assert.deepEqual([await left('warmth_link_messages where room_id = any ($1::uuid[])', [room, solo]), await left("warmth_link_rooms where kind = 'direct' and $1 in (a_id, b_id)", a.id), await left('warmth_link_rooms where id = $1', solo)], [0, 0, 0])
  })
  await gate('每天清檔案：幾百個檔案配上幾千頁筆記也清得完；還在用的（含舊版本裡的）留著', async () => {
    const { a, b, room } = await pair(), keep = [id(), id(), id(), id()]
    const page = await a.put(room, 'notes', 'page', { title: '第一頁', body: '附件 ' + keep[0], data: {} }), page2 = await b.put(room, 'notes', 'page', { title: '第二頁', body: '附件 ' + keep[1] }); await b.put(room, 'notes', 'page', { title: '第二頁', body: '拿掉了' }, { id: page2.id, ver: page2.ver })
    await run("insert into public.warmth_mini_past(item, ver, title, body, data, editor) select id, 0, title, $2, '{}', author from public.warmth_mini_items where id = $1 on conflict do nothing", page2.id, '舊的寫著 ' + keep[1])
    await bulk("insert into public.warmth_mini_items(id, room_id, app, kind, author, editor, title, body, rev) select gen_random_uuid(), $1, 'notes', 'page', $2, $2, '頁' || g, (select string_agg(md5(g || ':' || i), '') from generate_series(1, 250) i), g from generate_series(1, 3000) g", room, b.id)
    await bulk("insert into public.warmth_mini_blobs(id, room_id, author, name, mime, size, data, at) select case when g <= 2 then ($3::uuid[])[g] else gen_random_uuid() end, $1, $2, 'x', 'image/png', 30, 'data:image/png;base64,AAAA', now() - interval '3 days' from generate_series(1, 300) g", room, a.id, keep)
    await bulk("insert into public.warmth_mini_files(id, room_id, author, name, mime, size, parts, have, at) select case when g <= 2 then ($3::uuid[])[g] else gen_random_uuid() end, $1, $2, 'x', 'application/pdf', 30, 1, 1, now() - interval '3 days' from generate_series(1, 300) g", room, a.id, keep)
    for (const [fn, t] of [['mini_sweep', 'mini_blobs'], ['files_sweep', 'mini_files']]) {
      await quick(t, 5000, () => run(`select public.warmth_link__${fn}()`)); assert.deepEqual((await run(`select id from public.warmth_${t} where room_id = $1 order by id`, room)).map((x) => x.id), keep.slice(0, 2).sort(), t)
    }
  })

  /* ---------- 好友很多的時候，列表也要打得開 ---------- */
  await gate('朋友圈：幾百位好友發的都不給我看，時間線和紅點也不會轉半分鐘', async () => {
    const { a, b } = await pair(); await pals(a, '圈', 400); await run('update public.warmth_link_friends set see_me = true where friend_id = $1 and hashtext(user_id::text) % 2 = 0', a.id)
    await bulk(`insert into public.warmth_link_moments(owner, type, body, data, see, see_ids, at) select md5('圈' || 1 + g % 400)::uuid, 'text', '今天 ' || g, '{}', case when f.see_me then (array['picked', 'except'])[1 + g % 2] else 'friends' end,
      case when not f.see_me then '{}' when g % 2 = 0 then array[md5('圈1')::uuid] else array[$1::uuid] end, now() - g * interval '1 minute' from generate_series(1, 8000) g join public.warmth_link_friends f on f.user_id = md5('圈' || 1 + g % 400)::uuid and f.friend_id = $1`, a.id)
    const [x, y] = await run(`insert into public.warmth_link_moments(owner, type, body, data, see, see_ids) values (md5('圈1')::uuid, 'text', '公開的', '{}', 'public', '{}'), ($1, 'text', '選了我的', '{}', 'picked', array[$2::uuid]) returning id`, b.id, a.id); await run('update public.warmth_link_friends set see_me = true where friend_id = $1 and user_id = $2', a.id, b.id); await run('analyze')
    assert.deepEqual((await quick('時間線', 3000, () => a.call('moments'))).list.map((m) => m.id), [y.id, x.id].map(Number)); await quick('紅點', 3000, () => a.call('moment_badge'))
    // 提到我幾千次、再把那則動態藏起來：紅點不用每一則都問一次看不看得到
    await bulk("insert into public.warmth_link_moment_notes(pid, actor, moment, kind) select $1, m.owner, m.id, 'like' from public.warmth_link_moments m", a.id); await run('analyze public.warmth_link_moment_notes')
    assert.equal((await quick('有幾千則藏起來的通知', 3000, () => a.call('moment_badge'))).notes, 2); await run('begin'); await run("set local track_functions = 'all'"); await run('select count(*) from public.warmth_link__moment_notes($1, 0, 9223372036854775807, 100)', a.id)
    const asked = Number(await one("select coalesce(sum(calls), 0) from pg_stat_xact_user_functions where funcname = 'warmth_link__moment_sees'")); await run('rollback'); assert.ok(asked < 50, `問了 ${asked} 次看不看得到`)
  })
  // 做這件事的時候，伺服器裡的某個函式被叫了幾次（跟機器快慢無關）
  await run('grant set on parameter track_functions to authenticated')
  const calls = async (p, name, fn) => { await p.c.query('begin'); await p.c.query("set local track_functions = 'all'"); const r = await fn(), n = Number((await p.c.query('select coalesce(sum(calls), 0) n from pg_stat_xact_user_functions where funcname = $1', [name])).rows[0].n); await p.c.query('commit'); return { n, r } }
  await gate('同好匹配：參加的人多、喜歡的又都一樣，抽一次不會把「這部有幾個人喜歡」數幾萬遍', async () => {
    const { a } = await pair(), n = 300; await folk('同好', n); await limit('day', 1000); await limit('database', 100000); await a.rpc('match_set', { p_seat: { kinds: ['anime'], lines: { anime: '一起補番' } }, p_on: true })
    await bulk("insert into public.warmth_link_match_seats(p, on_, kinds, n) select md5('同好' || g)::uuid, true, array['anime'], 100 from generate_series(1, $1::integer) g", n)
    await bulk("insert into public.warmth_link_match_works(p, k, s) select x.p, 't:作品' || k, 1 from (select md5('同好' || g)::uuid p from generate_series(1, $2::integer) g union all select $1::uuid) x, generate_series(1, 100) k on conflict do nothing", a.id, n); await run('analyze public.warmth_link_match_works')
    const { n: asked, r } = await calls(a, 'warmth_link__match_w', () => quick('抽一次', 6000, () => a.rpc('match_draw'))); assert.equal(r.deck.length, 5); assert.ok(asked < 2000, `算了 ${asked} 次`)
  })
  await gate('回憶冊：五十人的群、寫滿的一本，請大家看的時候整本只讀一兩次，不是每個人各讀一次', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '群', [b.id])).room; await crowd(g, 45); const book = await a.put(g, 'yearbook', 'book', { title: '回憶冊', data: { p: junk(150000), who: b.id } })
    const { n, r } = await calls(a, 'warmth_link__book_refs', () => a.put(g, 'yearbook', 'book', { state: 'ask' }, { id: book.id, ver: book.ver })); assert.equal(r.state, 'ask'); assert.ok(n > 0 && n < 6, `整本讀了 ${n} 次`)
    assert.deepEqual(new Set((await a.rpc('book_who', { p_id: book.id })).who), new Set([a.id, b.id]), '做書的人、書裡寫到的人')
  })
  await gate('聊天列表和好友：看過的頭像不再傳（這兩個一直在問），畫面拿到的一樣完整；換頭像馬上看得到；舊的伺服器照樣能用', async () => {
    const { a, b } = await pair(), g = (await a.call('group_create', '群', [b.id])).room; await pals(a, '臉', 200, 20); await b.rpc('profile_set', { p_nick: '朋友', p_avatar: pic(9000) }); await a.rpc('room_update', { p_room: g, p_patch: { avatar: pic(9000) } }).catch(() => {})
    let bytes = 0; const page = (old) => {   // 網站自己的 os/link-api.js，問的是真的函式
      const { win, load } = sandbox(); win.YowenID = { mode: 'supabase', session: () => ({ id: 'A' }), accessToken: async () => 'A' }; win.WOS = { live: true, api: async () => ({}) }
      win.fetch = async (url, o) => { const args = JSON.parse(o.body); if (old && args.p_known) return response({ code: 'PGRST202', message: 'Could not find the function' }, 404); const v = await a.rpc(url.split('warmth_link_')[1], args); bytes = JSON.stringify(v).length; return response(v) }
      load('link-api'); return async (fn) => JSON.stringify((await win.WarmthLink.rpc(fn, {}))[fn])
    }
    const now = page(false), before = page(true)
    for (const fn of ['rooms', 'friends']) {
      const all = await now(fn), first = bytes, again = await now(fn), next = bytes; if (MEASURE) console.log(`    ${fn}：第一次 ${first >> 10} KB，之後 ${next >> 10} KB`)
      assert.equal(again, all); assert.equal(await before(fn), all); assert.ok(next < 160 * 1024 && (fn === 'friends' || first > 3e6), `${fn} 每次都傳 ${next >> 10} KB`); assert.equal(all.split('data:image/png').length - 1 >= 201, true)
    }
    const face = pic(9000); await b.rpc('profile_set', { p_nick: '朋友', p_avatar: face }); assert.ok((await now('rooms')).includes(face)); assert.ok((await now('friends')).includes(face)); assert.ok(bytes < 160 * 1024)
  })
  // 這個請求從那張表讀了幾列（跟機器快慢無關）
  const reads = async (p, table, fn) => { await p.c.query('begin'); await p.c.query('select pg_stat_clear_snapshot()'); const n = async () => Number((await p.c.query('select seq_tup_read + coalesce(idx_tup_fetch, 0) n from pg_stat_xact_user_tables where relname = $1', [table])).rows[0].n), was = await n(), r = await fn(), read = await n() - was; await p.c.query('commit'); return { read, r } }
  await gate('話說得多的人，每傳一則不用把自己以前說過的全部數一遍', async () => {
    const { a, b, room } = await pair(), g = (await a.call('group_create', '群', [b.id])).room; await a.rpc('group_set', { p_room: g, p_patch: { bot: { on: true, flood: 10 } } }); await bulk("insert into public.warmth_link_messages(room_id, sender_id, kind, body, created_at) select ($1::uuid[])[1 + g % 2], $2, 'text', '話' || g, now() - interval '1 day' + g * interval '1 second' from generate_series(1, 6000) g", [room, g], b.id); await run('analyze public.warmth_link_messages')
    for (const r of [room, g]) { const x = await reads(b, 'warmth_link_messages', () => b.say(r, '你好')); assert.ok(x.read < 400, `傳一則讀了 ${x.read} 列`) }
  })
  await gate('把坑單分享到已經有幾千部的書架：不會每一部都把整間翻一遍（這段時間別人寫不了東西）', async () => {
    const { a, b, room } = await pair(); await bulk(`insert into public.warmth_mini_items(id, room_id, app, kind, title, data, vault, rev) select gen_random_uuid(), $1, 'library', 'work', '舊的' || g, jsonb_build_object('key', 'w:舊的' || g || '@anime', 'cat', 'anime'), jsonb_build_object($2::text, '舊的' || g), g from generate_series(1, 3000) g`, room, b.id); await run('analyze public.warmth_mini_items')
    const { read, r } = await reads(a, 'warmth_mini_items', () => a.rpc('club_share', { p_room: room, p_put: JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ k: `w:${i < 30 ? '舊的' : '新的'}${i + 1}@anime`, t: '作品' + i, s: 'doing' }))) })); assert.equal(r.n, 60); assert.ok(read < 20000, `分享 60 部讀了 ${read} 列`)
    assert.equal(await left("warmth_mini_items where room_id = $1 and app = 'library'", room), 3030, '同一部不會變成兩部')
  })
  await gate('列表裡「我是誰」只查一次，不會每一列都查', async () => {
    assert.deepEqual((await run("select proname from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'from \\(select public\\.warmth_link__me\\(\\) (as )?id\\)'")).map((x) => x.proname), [], '這幾支要寫 offset 0')
  })

  await gate('每一個排程：上面塞進來的東西全部放成一年多以前的，照樣一個一個跑得完', async () => {
    const { readdir } = await import('node:fs/promises'), dir = new URL('../../supabase/migrations/', import.meta.url), jobs = new Map(), skipped = [], failed = []
    for (const f of (await readdir(dir)).filter((x) => x > '20270117')) for (const m of (await readFile(new URL(f, dir), 'utf8')).matchAll(/cron\.schedule\('([a-z0-9-]+)', '[^']+', 'select public\.(\w+)\(\)'\)/g)) jobs.set(m[1], m[2])
    assert.ok(jobs.size >= 20, `只找到 ${jobs.size} 個排程`)
    // 時間欄位往回推 500 天：該過期的全部一起過期。推不動的（有先後規定的欄位）就留著
    for (const { t, c } of await run(`select c.relname t, a.attname c from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.atttypid = 'timestamptz'::regtype and a.attgenerated = '' where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace and c.relname ~ '^warmth_(link|mini|group|draw|study|stage|friend|push)' and c.relname not in ('warmth_link_rate')`))
      await bulk(`update public.${t} set ${c} = ${c} - interval '500 days' where ${c} is not null`).catch((e) => { if (!/check constraint/.test(e.message)) throw e })
    for (const [name, fn] of jobs) { if (!await one('select count(*) > 0 from pg_proc where proname = $1', fn)) { skipped.push(fn); continue } const t = performance.now(); try { await run(`select public.${fn}()`) } catch (e) { failed.push(`${name}：${e.message}`) } if (MEASURE) console.log(`    ${name} ${(performance.now() - t).toFixed(0)} ms`) }
    assert.deepEqual(failed, []); assert.deepEqual(skipped.filter((x) => !['warmth_account_sweep', 'warmth_action_sweep'].includes(x)), [], '只有註銷、AI 這兩支可能不在這個測試庫裡')
  })

  /* ---------- 早就上線的跑團、雙人小遊戲、電台、共同創作（202701xx） ---------- */
  // 也寫得進同一個資料庫，而且每一步都留著、不清掉。這幾支不在上面的測試庫裡：放在最後才載入，再跑一次 20270505，和正式環境的先後一樣
  let loaded = false; const older = async () => { if (loaded) return; loaded = true; await db.query(`create schema if not exists extensions; create extension if not exists pgcrypto with schema extensions; create schema if not exists storage;
    create table if not exists storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint); create table if not exists storage.objects(bucket_id text, name text, metadata jsonb, primary key(bucket_id, name));
    create or replace function storage.foldername(text) returns text[] language sql stable as $$select string_to_array($1, '/')$$`); for (const f of ['20261204_warmth_identities', '20261205_warmth_idn_pin_old', '20261206_warmth_cloud_save', '20261208_warmth_idn_lock_redact', '20261212_warmth_character_library', '20261215_warmth_community_library', '20261229_warmth_forum', '20261231_warmth_save_history', '20261232_warmth_script_library', '20270108_warmth_save_versions', '20270118_warmth_table', '20270120_warmth_air', '20270122_warmth_play', '20270124_warmth_studio', '20270201_warmth_studio_takes', '20270207_warmth_studio_cut', '20270208_warmth_studio_layers', '20270210_warmth_studio_live', '20270505_warmth_link_safety']) await db.query(await readFile(new URL(`../../supabase/migrations/${f}.sql`, import.meta.url), 'utf8')) }
  await gate('一天塞不滿：跑團一直加存檔點（每一份都把場景和看得到的線索再存一遍）', async () => {
    await older(); const a = await join('主持人'), end = { id: 'e', name: '終', text: '完' }, clues = Array.from({ length: 40 }, (_, i) => ({ id: 'c' + i, name: '線索' + i, text: han(480) }))
    const g = (await a.rpc('table_create', { p_nonce: id(), p_title: '夜', p_rules: 'warmth', p_story: { title: '雨夜', clues, npcs: [], endings: [end], scenes: [{ id: 's', name: '屋', read: han(1900), spots: [], exits: [], finale: [{ label: '結束', ending: 'e' }] }] } })).game
    const act = async (op, body = {}) => a.rpc('table_change', { p_game: g, p_rev: await one('select rev from warmth_table_private.games where id = $1', g), p_nonce: id(), p_action: op, p_body: body })
    await act('card', { name: '甲', title: '旅人', attrs: { heart: 1, wit: 1, body: 1, grace: 0 }, ai: false }); await act('start'); for (let i = 0; i < 40; i++) await act('reveal', { i })
    await flood(a, () => act('checkpoint', { text: '點' }))
  })
  await gate('一天塞不滿：電台一直說話', async () => {
    await older(); const { a, b } = await pair(), g = (await a.call('group_create', '群', [b.id])).room; let s, n = 0
    const fresh = async () => { s = (await a.rpc('air_create', { p_room: g, p_nonce: id(), p_title: '夜', p_mode: 'radio', p_due: null })).id; n = 0; if (await one('select started is null from warmth_air_private.shows where id = $1', s)) await act('open') }
    const act = async (op, body = {}) => a.rpc('air_action', { p_show: s, p_nonce: id(), p_act: op, p_body: body, p_edition: Number(await one('select edition from warmth_air_private.shows where id = $1', s)) })
    await fresh(); await flood(a, async () => { if (++n > 2300) { await act('end'); await fresh() } await act('note', { text: han(600) }) }, { pre: 0.7 })
  })

  for (const [what, opt, patch] of [['頭像和封面一直換', { twice: true }, () => ({ avatar: pic(290000), cover: pic(580000) })], ['一直改同一個字（每一次都留一列紀錄）', { most: 200 }, () => ({ bio: '哈' })]])
    await gate('一小時塞不滿：帳號身分（還沒開過好友的帳號也算），' + what, async () => {
      await older(); const uid = id(); await run('insert into auth.users(id, email) values ($1, $2)', uid, uid + '@test.invalid'); const { c } = await session({ uid }); used.push(c)
      const me = (await c.query('select public.warmth_idn_list() v')).rows[0].v.identities[0].identity_id; await flood(null, () => c.query('select public.warmth_idn_update($1, $2)', [me, JSON.stringify(patch())]), opt)
    })
  await gate('一小時塞不滿：自己投稿的劇本，封面一直換', async () => {
    await older(); const uid = id(); await run('insert into auth.users(id, email) values ($1, $2)', uid, uid + '@test.invalid'); const { c } = await session({ uid }); used.push(c)
    const x = (await c.query("insert into public.warmth_script_library(title, intro, author_name, decl_own, decl_cover, decl_real) values ('劇本', '介紹', '我', true, true, true) returning id")).rows[0].id
    await flood(null, () => c.query('update public.warmth_script_library set cover = $1, decl_own = true, decl_cover = true, decl_real = true where id = $2', [pic(200000), x]), { twice: true })
  })
  await gate('一小時塞不滿：全站討論區發了又刪（一天十篇是數還在的，刪掉就不算）', async () => {
    await older(); const uid = id(); await run('insert into auth.users(id, email) values ($1, $2)', uid, uid + '@test.invalid'); const { c } = await session({ uid }); used.push(c); await c.query("select set_config('request.jwt.claim.role', 'authenticated', false)")
    await flood(null, async () => { const x = (await c.query("insert into public.warmth_forum_posts(author_name, board, title, body, image, thumb) values ('我', 'daily', '標題', '內容', $1, $2) returning id", [pic(440000), pic(76000)])).rows[0].id; await c.query('delete from public.warmth_forum_posts where id = $1', [x]) }, { twice: true })
  })
  const saver = async () => {
    await older(); const uid = id(); await run('insert into auth.users(id, email) values ($1, $2)', uid, uid + '@test.invalid'); const { c } = await session({ uid }); used.push(c); let rev = 0
    return async (files, long) => { rev = (await c.query('select public.warmth_save_commit($1, $2, $3) v', ['origin', rev, JSON.stringify({ files: Array.from({ length: files }, () => ({ p: junk(long), h: junk(64), n: 1, z: 1 })) })])).rows[0].v.rev }
  }
  await gate('一小時塞不滿：雲端存檔一直存（每一次都把上一份清單留成舊版本）', async () => { const save = await saver(); await flood(null, () => save(400, 300), { twice: true }) })
  await gate('雲端存檔：四千個檔案的人整個小時每 45 秒自動存一次，資料庫又快滿了，每一次都存得進去', async () => {
    const save = await saver(); await run("select setval('public.warmth_link_meter_' || i, 1) from generate_series(0, 127) i")   // 份量和上限都縮成十分之一：四百個檔案、8 MB
    await limit('day', 8); await limit('database', Math.round(await size() / MB / 1.3)); await run("select setval('public.warmth_link_meter_ok', 1)"); for (let n = 0; n < 82; n++) await save(400, 60); await limit('database', 100000)
  })
  await gate('帳號身分：今天放滿了、資料庫也快滿了，第一次登入、切換身分、改名字照樣可以', async () => {
    await older(); const uid = id(); await run('insert into auth.users(id, email) values ($1, $2)', uid, uid + '@test.invalid'); const { c } = await session({ uid }); used.push(c); const go = async (sql, ...v) => (await c.query(sql, v)).rows[0].v
    await limit('day', 1); await limit('database', Math.round(await size() / MB / 1.3)); await run("select setval('public.warmth_link_meter_ok', 1)"); const main = (await go('select public.warmth_idn_list() v')).identities[0].identity_id
    const two = await go("select public.warmth_idn_create(p_req => 'q1', p_type => 'daily', p_nickname => '另一個我') v"); assert.ok(two.identity_id, JSON.stringify(two)); await go('select public.warmth_idn_switch($1) v', two.identity_id); assert.equal((await go('select public.warmth_idn_update($1, $2) v', main, '{"nickname":"新名字"}')).nickname, '新名字')
    await run("select setval('public.warmth_link_meter_ok', 1)"); await refused(go('select public.warmth_idn_update($1, $2) v', main, JSON.stringify({ avatar: pic(290000) })), 'LINK_', '圖片先停'); await limit('database', 100000)
  })
  await gate('被擋下來的時候，身分、角色庫、劇本庫的畫面說得出原因（不是「連不上伺服器」，也沒有代碼）', async () => {
    for (const f of ['yw-idn.js', 'os/char-lib.js', 'os/script-lib.js']) { const rx = /\bm = \/(\S.*?)\/\.exec\(msg/.exec(await readFile(new URL('../../' + f, import.meta.url), 'utf8'))[1]; assert.equal(new RegExp(rx).exec('LINK_LIMIT: 今天放的東西太多了，晚一點再繼續')?.[2], '今天放的東西太多了，晚一點再繼續', f) }
  })
  await gate('早就上線的那幾支：放得下大段內容的表也都有秤重', async () => {
    // 不用秤的：只有編號、簽章和短字（每一步一列，內容在秤過的那一張）；每個人、每個工作室只有一列，蓋掉重寫；連線用的，幾十秒就清掉；邀請和開場一天只有幾次
    const small = { air: 'actions envelopes shows', link: 'card_reviews foreground_turns', play: 'games', studio: 'cuts marks passes receipts', table: 'pawns people receipts reports signals' }
    await older(); const ok = new Set(Object.entries(small).flatMap(([k, v]) => v.split(' ').map((x) => `warmth_${k}_private.${x}`))), all = await run(`select n.nspname || '.' || c.relname t, exists (select from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'warmth_weigh') w from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname ~ '^warmth_[a-z]+_private$' and exists (select from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.atttypid::regtype::text in ('text', 'jsonb', 'bytea', 'text[]')) order by 1`)
    assert.equal(all.filter((x) => x.w).length, 9); assert.equal(all.filter((x) => !x.w && !ok.has(x.t)).map((x) => x.t).join(' '), '', '沒有秤重，也沒有說明原因')
  })

  if (broken.length) { console.log(`${broken.length} 項沒過：` + broken.join('、')); process.exitCode = 1 }
})
