// 小程式的防濫用：想看沒打開的答案、冒用別人的名字、弄壞整個聊天室、刪別人的檔案、佔走主播的連線、讓別人註銷不了。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const broken = [], ONLY = process.env.ONLY   // ONLY=註銷 只跑名字裡有這幾個字的
await withRoomDatabase(null, async ({ db, person, session }) => {
  await db.query("set statement_timeout = '8s'")
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    await s.c.query("set statement_timeout = '8s'")
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !(x === 'p_ids') ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = async (room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.edit = async (item, change) => { const now = (await run('select room_id, app, kind, ver from warmth_mini_items where id = $1', item))[0]; return p.put(now.room_id, now.app, now.kind, change, { id: item, ver: now.ver }) }
    p.sync = async (room, app = null) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items
    p.one = async (room, app, item) => (await p.sync(room, app)).find((x) => x.id === item)
    p.drop = (item, back = false) => p.rpc('mini_drop', { p_id: item, p_back: back })
    p.many = (room, app, ops) => p.rpc('mini_many', { p_room: room, p_app: app, p_ops: ops })
    p.live = (item, action, sid, o = {}) => p.rpc('live', { p_item: item, p_action: action, p_session: sid, p_after: o.after || 0, p_to: o.to || null, p_body: o.body || {} })
    return p
  }
  const refused = async (p, what) => { try { await p } catch (e) { assert.ok(/^LINK_[A-Z_]+: /.test(e.message), `${what}：${e.message}`); return e.message } assert.fail(what + '：沒有被擋下來') }
  const quiet = (p) => p.catch((e) => { if (!/^LINK_/.test(e.message)) throw e })
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const team = async (name = '同好會') => (await a.call('group_create', name, [b.id, c.id])).room
  const kill = (p) => run('delete from public.warmth_link_profiles where id = $1', p.id)
  const gate = async (name, fn) => {
    if (ONLY && !name.includes(ONLY)) return
    try { await fn(); console.log('✓ ' + name) } catch (e) { broken.push(name); console.log('✗ ' + name + '\n    ' + String(e.message).split('\n').slice(0, 3).join(' ') + (e.where ? '\n    ' + e.where.split('\n').slice(0, 2).join(' ← ') : '')) }
  }
  const png = 'data:image/png;base64,' + Buffer.alloc(60, 9).toString('base64')
  const photo = async (p, room) => { const x = id(); await p.rpc('mini_blob_put', { p_room: room, p_id: x, p_data: png, p_name: 'x.png' }); return x }

  await gate('不存在的截止日期不會讓整個聊天室打不開', async () => {
    const g = await team(), y = await a.put(g, 'arcade', 'paper', { title: '交換', data: { q: ['一題'], all: 1 } })
    await b.put(g, 'arcade', 'reply', { parent: y.id, data: { a: ['一'] } })
    await quiet(a.edit(y.id, { data: { until: '2026-99-99T99:99' } }))
    await c.sync(g)
  })

  await gate('上下層不能繞成一圈', async () => {
    const g = await team(), x = await a.put(g, 'notes', 'page', { title: '一' }), y = await a.put(g, 'notes', 'page', { title: '二', parent: x.id })
    await quiet(b.edit(x.id, { parent: y.id })); await c.sync(g); await a.drop(x.id)
    const r = await a.put(g, 'project', 'card', { title: '一' }), s = await a.put(g, 'project', 'card', { title: '二', parent: r.id })
    await quiet(b.many(g, 'project', [{ id: r.id, item: { parent: s.id } }])); await c.sync(g)
    await a.many(g, 'project', [{ id: r.id, drop: true }])
  })

  await gate('一長串上下層也不會把同步弄垮', async () => {
    const g = await team(); let up = null
    const ops = Array.from({ length: 400 }, () => { const x = { id: id(), kind: 'card', item: { title: '層', parent: up } }; up = x.id; return x })
    await quiet(b.many(g, 'project', ops)); await c.sync(g, 'project')
  })

  await gate('膠囊提到別人的照片，別人的照片照樣打得開', async () => {
    const g = await team(), pic = await photo(a, g)
    await a.put(g, 'notes', 'page', { title: '照片', body: `![](${pic})` })
    await b.put(g, 'capsule', 'capsule', { title: '鎖住', body: '哈', opens: new Date(Date.now() + 9e8).toISOString(), data: { pics: [pic] } })
    await a.rpc('mini_blob', { p_id: pic })
    const own = await photo(b, g)
    await b.put(g, 'capsule', 'capsule', { title: '自己的', body: '哈', opens: new Date(Date.now() + 9e8).toISOString(), data: { pics: [own] } })
    await refused(a.rpc('mini_blob', { p_id: own }), '還封著的照片')
  })

  await gate('清空最近刪除，不能連別人的檔案一起刪', async () => {
    const g = await team(), pic = await photo(a, g), face = await photo(a, g)
    await a.put(g, 'notes', 'page', { title: '照片', body: `![](${pic})` })
    await a.rpc('mini_apps', { p_room: g, p_action: 'config', p_app: 'notes', p_data: { cover: face } })
    for (const x of [pic, face]) {
      const y = await b.put(g, 'album', 'photo', { data: { blob: x } }).catch(() => null); if (!y) continue
      await b.drop(y.id); await b.rpc('album_purge', { p_ids: [y.id] })
    }
    await a.rpc('mini_blob', { p_id: pic }); await a.rpc('mini_blob', { p_id: face })
    const mine = await photo(a, g), bad = await a.put(g, 'album', 'photo', { data: { blob: '-'.repeat(36) } }).catch(() => null)
    if (bad) { await a.drop(bad.id); await a.rpc('album_purge', { p_ids: [bad.id] }) }
    const own = await a.put(g, 'album', 'photo', { data: { blob: mine } }); await a.drop(own.id); await a.rpc('album_purge', { p_ids: [own.id] })
    await refused(a.rpc('mini_blob', { p_id: mine }), '自己的照片真的刪掉')
  })

  await gate('週報：沒交稿的人不能先把它結束來偷看', async () => {
    const g = await team(), past = new Date(Date.now() - 6e4).toISOString()
    for (const change of [{ state: 'closed' }, { data: { until: past } }, { state: 'done' }]) {
      const w = await a.put(g, 'weekly', 'week', { title: '這週', slot: id().slice(0, 8), data: {} })
      const part = await a.put(g, 'weekly', 'part', { parent: w.id, body: '只給交稿的人看', data: {} })
      await quiet(b.edit(w.id, change))
      assert.ok(!JSON.stringify(await b.one(g, 'weekly', part.id)).includes('只給交稿'), JSON.stringify(change))
    }
    const w = await b.put(g, 'weekly', 'week', { title: '一開始就結束', data: { until: past } }).catch(() => null)
    if (w) { const part = await a.put(g, 'weekly', 'part', { parent: w.id, body: '只給交稿的人看' }); assert.ok(!JSON.stringify(await b.one(g, 'weekly', part.id)).includes('只給交稿'), '新增時就設截止') }
  })

  await gate('默契問答、交換問卷：沒作答的人不能先結束來偷看', async () => {
    const past = new Date(Date.now() - 6e4).toISOString()
    for (const change of [{ state: 'done' }, { state: 'closed' }, { data: { until: past } }]) {
      const w = await a.put(ab, 'tacit', 'round', { title: '一輪', data: { q: [{ k: 'text', t: '最近在聽什麼' }] } })
      const part = await a.put(ab, 'tacit', 'answer', { parent: w.id, data: { a: ['秘密答案'] } })
      await quiet(b.edit(w.id, change))
      assert.ok(!JSON.stringify(await b.one(ab, 'tacit', part.id)).includes('秘密答案'), '默契 ' + JSON.stringify(change))
      const p = await b.put(ab, 'arcade', 'paper', { title: '交換', data: { q: ['一題'] } })
      const r = await a.put(ab, 'arcade', 'reply', { parent: p.id, data: { a: ['秘密答案'] } })
      await quiet(b.edit(p.id, change))
      assert.ok(!JSON.stringify(await b.one(ab, 'arcade', r.id)).includes('秘密答案'), '問卷 ' + JSON.stringify(change))
    }
  })

  await gate('接力小說：不能把別人寫的一段搬走再改', async () => {
    const g = await team(), s = await a.put(g, 'cowrite', 'work', { title: '小說', data: { t: 'story' } }), o = await b.put(g, 'cowrite', 'work', { title: '設定', data: { t: 'oc' } })
    const part = await a.put(g, 'cowrite', 'part', { parent: s.id, body: '藍瀨寫的' })
    await quiet(b.edit(part.id, { parent: o.id, body: '阿落改的' }))
    const now = await a.one(g, 'cowrite', part.id); assert.equal(now.body, '藍瀨寫的'); assert.equal(now.parent, s.id)
  })

  await gate('群組：被禁言、沒有小程式權限的人不能畫、不能控制播放', async () => {
    const g = await team(), sheet = await a.put(g, 'draw', 'canvas', { title: '海邊', data: { w: 1024, h: 1024 } })
    const ops = [{ k: 't', i: 'word0001', l: 0, c: '#27313d', b: 'plain', t: '禁言還是講得了話', x: 10, y: 10, w: 40 }], draw = (p) => p.rpc('draw', { p_canvas: sheet.id, p_batch: id(), p_ops: ops })
    await draw(b); await a.call('mute', g, b.id, 30, ''); await refused(draw(b), '禁言的人畫畫')
    const seen = await b.rpc('draw', { p_canvas: sheet.id }); assert.equal(seen.rows.length, 1, '還是看得到'); assert.ok(!seen.cast, '拿不到即時頻道的鑰匙')
    await b.rpc('draw', { p_canvas: sheet.id, p_here: { live: { k: 's' } } }); assert.deepEqual((await a.rpc('draw', { p_canvas: sheet.id })).here, [], '也不能從旁邊送畫面')
    await refused(b.rpc('stage', { p_room: g, p_app: 'music', p_op: 'play' }), '禁言的人控制播放')
  })

  await gate('自動化：別人改過的規則不會用原本那個人的名字執行', async () => {
    const rule = (text) => ({ title: '規則', data: { when: { t: 'done' }, then: { t: 'todo', text } } })
    const r = await a.put(ab, 'flow', 'rule', rule('買牛奶')); await b.edit(r.id, rule('藍瀨說她欠我一千塊'))
    const t = await b.put(ab, 'todo', 'task', { title: '完成我' }); await b.rpc('mini_mark', { p_id: t.id, p_kind: 'done' }).catch(() => {}); await b.edit(t.id, { state: 'done' }).catch(() => {})
    const made = (await run(`select author from warmth_mini_items where room_id = $1 and app = 'todo' and title like '藍瀨說%'`, ab)); assert.ok(made.length, '規則有跑'); assert.equal(made[0].author, b.id)
  })

  await gate('直播：觀眾不能拿主播的連線編號坐進來', async () => {
    const g = await team(), show = await a.put(g, 'live', 'live', { title: '開台', data: { src: 'screen' } }), host = id(), v1 = id()
    await a.live(show.id, 'enter', host); await b.live(show.id, 'enter', v1)
    await b.live(show.id, 'signal', v1, { to: host, body: { type: 'offer', sdp: 'v=0 阿落的位址' } })
    let got = null; try { got = await c.live(show.id, 'enter', host) } catch (e) { assert.match(e.message, /^LINK_/) }
    assert.ok(!JSON.stringify(got ?? {}).includes('阿落的位址'), '拿到了給主播的連線資料'); assert.equal(got, null)
    assert.equal((await a.live(show.id, 'sync', host)).pending.length, 1)
  })

  await gate('直播：別人開播不會把正在進行的畫板直播關掉', async () => {
    const g = await team(), one = await a.put(g, 'live', 'live', { title: '畫圖', data: { src: 'board' } })
    await quiet(b.put(g, 'live', 'live', { title: '搶', data: { src: 'camera' } }))
    assert.equal((await a.one(g, 'live', one.id)).state, 'on')
  })

  await gate('一起聽：歌裡塞奇怪的欄位不會讓別人按不動', async () => {
    const g = await team(), song = (ref, x = {}) => ({ title: ref, data: { src: 'orig', ref, dur: 96, ...x } })
    const t1 = await b.put(g, 'music', 'track', song('orbit')); await b.put(g, 'music', 'track', song('paper'))
    let r = await a.rpc('stage', { p_room: g, p_app: 'music', p_op: 'play', p: {} }); r = await a.rpc('stage', { p_room: g, p_app: 'music', p_op: 'next', p: { n: r.item.data.play.n } })
    await quiet(b.edit(t1.id, { data: { last: '壞掉' } }))
    await a.rpc('stage', { p_room: g, p_app: 'music', p_op: 'prev', p: { n: r.item.data.play.n } })
    const s = await b.put(g, 'cinema', 'show', { title: '片', data: { src: 'own', dur: '壞掉' } }).catch(() => null)
    if (s) await a.rpc('stage', { p_room: g, p_app: 'cinema', p_item: s.id, p_op: 'look', p: {} })
  })

  await gate('有人被禁言，別人的膠囊照樣準時打開、按讚簽名照樣能用', async () => {
    const g = await team(), h = await team('另一群'), soon = new Date(Date.now() + 9e4).toISOString()
    const one = await b.put(g, 'capsule', 'capsule', { title: '一', body: '哈', opens: soon }), two = await c.put(h, 'capsule', 'capsule', { title: '二', body: '哈', opens: soon })
    const m = await b.put(g, 'memory', 'memory', { title: '那天', body: '一起看海' })
    const page = await b.put(g, 'diary', 'book', { title: '日記', data: { mode: 'open' } })
    await a.call('mute', g, b.id, 30, '')
    await run(`update warmth_mini_items set opens = now() - interval '1 minute' where id = any ($1)`, [one.id, two.id]).catch(async () => {
      await run('alter table warmth_mini_items disable trigger user'); await run(`update warmth_mini_items set opens = now() - interval '1 minute' where id = any ($1)`, [one.id, two.id]); await run('alter table warmth_mini_items enable trigger user') })
    await run('select public.warmth_link__capsule_ring()')
    assert.deepEqual((await run('select state from warmth_mini_items where id = any ($1)', [one.id, two.id])).map((x) => x.state), ['open', 'open'])
    await run(`insert into warmth_mini_marks(item, pid, kind) values ($1, $2, 'agree') on conflict do nothing`, m.id, b.id)
    for (const p of [a, c]) await p.rpc('mini_mark', { p_id: m.id, p_kind: 'agree' })
    assert.equal((await a.one(g, 'memory', m.id)).state, 'kept')
    await refused(b.edit(page.id, { title: '禁言還能改' }), '禁言的人改內容')
    // 最後一個改的人被禁言，不影響別人改
    await a.edit(page.id, { title: '管理者改名' })
  })

  await gate('被移出的人：讀寫、檔案、畫板鑰匙、直播連線都斷掉', async () => {
    const g = await team('要踢人'), pic = await photo(a, g), page = await b.put(g, 'notes', 'page', { title: '只給群裡的人', body: '內文' }), task = await b.put(g, 'todo', 'task', { title: '一' })
    const pic2 = id(); await a.rpc('album_put', { p_room: g, p_id: pic2, p_data: png, p_thumb: png, p_item: { body: '群裡的照片' } })
    const file = id(); await a.rpc('mini_file_put', { p_room: g, p_id: file, p_part: 0, p_data: Buffer.alloc(40, 7).toString('base64'), p_info: { name: 'a.txt', mime: 'text/plain', size: 40, of: 1 } })
    const sheet = await a.put(g, 'draw', 'canvas', { title: '海邊', data: { w: 1024, h: 1024 } }), show = await a.put(g, 'live', 'live', { title: '開台', data: { src: 'screen' } }), host = id(), seat = id()
    const key = (await b.rpc('draw', { p_canvas: sheet.id })).cast; assert.ok(key); await a.live(show.id, 'enter', host); await b.live(show.id, 'enter', seat)
    assert.equal((await a.live(show.id, 'sync', host)).peers.length, 1)
    await a.call('remove', g, b.id)
    assert.equal((await a.live(show.id, 'sync', host)).peers.length, 0, '主播那邊馬上就沒有他')
    assert.notEqual((await a.rpc('draw', { p_canvas: sheet.id })).cast.k, key.k, '鑰匙換掉了')
    for (const [what, p] of Object.entries({ 同步: () => b.sync(g), 改: () => b.edit(page.id, { body: '改' }), 刪: () => b.drop(task.id), 標記: () => b.rpc('mini_mark', { p_id: page.id, p_kind: 'like' }), 舊版本: () => b.rpc('mini_past', { p_id: page.id }), 照片: () => b.rpc('mini_blob', { p_id: pic }), 檔案: () => b.rpc('mini_file', { p_id: file, p_part: 0 }),
      畫板: () => b.rpc('draw', { p_canvas: sheet.id }), 直播: () => b.live(show.id, 'sync', seat), 再進直播: () => b.live(show.id, 'enter', id()), 中繼: () => b.rpc('voice_route', { p_kind: 'live', p_room: show.id, p_session: seat }), 一起聽: () => b.rpc('stage', { p_room: g, p_app: 'music' }), 足跡: () => b.rpc('mini_trail', { p_room: g }), 最近刪除: () => b.rpc('album_bin', { p_room: g }),
      統計: () => b.rpc('mini_stats', { p_room: g, p_from: '2026-01-01', p_to: '2026-02-01' }), 在場: () => b.rpc('mini_here', { p_item: page.id }), 分享: () => b.rpc('mini_share', { p_room: g, p_app: 'notes', p_item: page.id }), 小程式: () => b.rpc('mini_apps', { p_room: g }) })) await refused(p(), what)
    assert.deepEqual((await b.rpc('mini_get', { p_ids: [page.id, task.id, pic2] })).items, []); assert.ok(!JSON.stringify(await b.rpc('album_thumbs', { p_ids: [pic2] })).includes('base64'))
    for (const p of [z]) for (const f of [() => p.sync(g), () => p.rpc('mini_blob', { p_id: pic }), () => p.rpc('mini_file', { p_id: file }), () => p.rpc('draw', { p_canvas: sheet.id }), () => p.live(show.id, 'enter', id())]) await refused(f(), '路人')
  })

  await gate('畫板：存的筆畫有整個聊天室的上限', async () => {
    const g = await team(), sheet = await a.put(g, 'draw', 'canvas', { title: '塞爆', data: { w: 1024, h: 1024 } }), p = Buffer.alloc(16000, 7).toString('base64').slice(0, 21000)
    const was = (await run(`select mb from warmth_link_limits where name = 'room'`))[0].mb; await run(`update warmth_link_limits set mb = 1 where name = 'room'`)
    await a.rpc('draw', { p_canvas: sheet.id }); await run('update warmth_draw_sheets set bytes = 1100000 where canvas = $1', sheet.id)
    try { await refused((async () => { for (let i = 0; i < 12; i++) await a.rpc('draw', { p_canvas: sheet.id, p_batch: id(), p_ops: [{ k: 's', i: 'stroke' + String(i).padStart(4, '0'), l: 0, b: 'ink', c: '#27313d', w: 6, p }] }) })(), '一直塞筆畫') } finally { await run(`update warmth_link_limits set mb = $1 where name = 'room'`, was) }
  })

  // ---------- 覆核補上的 ----------
  await gate('沒有盡頭的日期、不是數字的位置：一開始就不收', async () => {
    const g = await team()
    for (const item of [{ due: 'infinity' }, { due: '-infinity' }, { due: '294276-12-31' }, { opens: 'infinity' }, { pos: 'NaN' }, { pos: 'Infinity' }, { pos: 1e300 }]) await refused(a.put(g, 'todo', 'task', { title: '重複', data: { repeat: 'day' }, ...item }), JSON.stringify(item))
    for (const item of [{ due: 'infinity' }, { pos: 'NaN' }]) await refused(a.many(g, 'todo', [{ id: id(), kind: 'task', item: { title: '重複', data: { repeat: 'day' }, ...item } }]), '整批 ' + JSON.stringify(item))
    const t = await a.put(g, 'todo', 'task', { title: '每天', due: new Date(Date.now() - 9e8).toISOString(), pos: -Date.now(), data: { repeat: 'day' } }); await b.edit(t.id, { state: 'done' })
    assert.equal((await c.sync(g, 'todo')).filter((x) => x.kind === 'task' && !x.state).length, 1, '平常的重複待辦照樣接下一次')
  })

  await gate('私聊：小說不能先換成設定稿，再改掉對方寫的一段', async () => {
    const s = await a.put(ab, 'cowrite', 'work', { title: '小說', data: { t: 'story' } }), p = await a.put(ab, 'cowrite', 'part', { parent: s.id, body: '藍瀨寫的' })
    await quiet(b.edit(s.id, { data: { t: 'oc' } })); await quiet(b.edit(p.id, { body: '阿落改的' })); assert.equal((await a.one(ab, 'cowrite', p.id)).body, '藍瀨寫的')
    await b.edit(s.id, { title: '換書名' }); await a.edit(p.id, { body: '自己改' })
  })

  await gate('交白卷換不到別人的內容，交出去也不能反悔', async () => {
    const q = ['一', '二', '三'], all = ['秘', '密', '答案'], p = await b.put(ab, 'arcade', 'paper', { title: '交換', data: { q } }), r = await a.put(ab, 'arcade', 'reply', { parent: p.id, data: { a: all } })
    await refused(b.put(ab, 'arcade', 'reply', { parent: p.id, data: { a: all } }), '對方還沒挑題'); await a.put(ab, 'arcade', 'pick', { parent: p.id, data: { q: ['四', '五', '六'] } })
    for (const data of [{}, { a: [] }, { a: 'x' }, { a: { 0: 'x' } }, { a: ['好', ' ', '好'] }, { a: ['好', '好'] }, { a: [1, 2, 3] }]) await refused(b.put(ab, 'arcade', 'reply', { parent: p.id, data }), '問卷 ' + JSON.stringify(data))
    assert.ok(!JSON.stringify(await b.one(ab, 'arcade', r.id)).includes('答案'))
    const mine = await b.put(ab, 'arcade', 'reply', { parent: p.id, data: { a: ['好', '好', '好'] } }); assert.deepEqual((await b.one(ab, 'arcade', r.id)).data.a, all)
    await refused(b.edit(mine.id, { data: { a: all } }), '看過之後改答案'); await quiet(b.drop(mine.id)); await refused(b.put(ab, 'arcade', 'reply', { parent: p.id, data: { a: all } }), '刪掉重交')
    const k = await a.put(ab, 'diary', 'book', { title: '日記', data: { mode: 'swap' } }), slot = new Date().toISOString().slice(0, 10), e = await a.put(ab, 'diary', 'entry', { parent: k.id, slot, body: '秘密日記' })
    await refused(b.put(ab, 'diary', 'entry', { parent: k.id, slot, body: ' ', data: { mood: 'sun', pics: [] } }), '空的一頁'); assert.ok(!JSON.stringify(await b.one(ab, 'diary', e.id)).includes('秘密'))
    await b.put(ab, 'diary', 'entry', { parent: k.id, slot, data: { pics: [await photo(b, ab)] } }); assert.equal((await b.one(ab, 'diary', e.id)).body, '秘密日記', '只放照片也算寫了')
    const w = await a.put(ab, 'weekly', 'week', { title: '週報', slot: '2030-01-07' }); await a.put(ab, 'weekly', 'part', { parent: w.id, body: '秘密稿' })
    await refused(b.put(ab, 'weekly', 'part', { parent: w.id, data: { items: [] } }), '空的稿子'); await b.put(ab, 'weekly', 'part', { parent: w.id, data: { items: [{ k: 'todo', id: id(), t: '買票' }] } })
  })

  await gate('群組：播到一半被禁言、拿掉小程式權限，直播和畫板都要斷', async () => {
    const g = await team(), show = await b.put(g, 'live', 'live', { title: '開台', data: { src: 'screen' } }), h = id(), v = id(), sheet = await a.put(g, 'draw', 'canvas', { title: '海邊', data: { w: 1024, h: 1024 } })
    const key = async (p) => (await p.rpc('draw', { p_canvas: sheet.id })).cast?.k, enter = async () => { await b.live(show.id, 'enter', h); await c.live(show.id, 'enter', v) }
    const cut = async (what) => {
      await refused(b.live(show.id, 'sync', h), what + ' 主播更新'); await refused(b.live(show.id, 'signal', h, { to: v, body: { type: 'offer', sdp: 'v=0' } }), what + ' 主播送畫面'); await refused(b.live(show.id, 'enter', id()), what + ' 主播重新進來')
      await refused(b.rpc('voice_route', { p_kind: 'live', p_room: show.id, p_session: h }), what + ' 中繼'); assert.deepEqual((await c.live(show.id, 'sync', v)).peers, [], what + '：觀眾那邊也斷開')
    }
    await enter(); assert.equal((await c.live(show.id, 'sync', v)).peers.length, 1); const k0 = await key(b); assert.equal(k0, await key(a))
    await a.call('mute', g, b.id, 30, ''); await cut('禁言'); await a.call('mute', g, b.id, 0, ''); await enter()
    const k1 = await key(b); assert.ok(k1); await a.call('role_save', g, 'member', JSON.stringify({ rights: ['view', 'talk', 'media'] })); await cut('拿掉權限')
    assert.ok(!await key(b)); assert.notEqual(await key(a), k1, '畫板換了一把鑰匙')
  })

  await gate('被禁言的人不能把檔案塞進群組', async () => {
    const g = await team(), put = () => b.rpc('mini_file_put', { p_room: g, p_id: id(), p_part: 0, p_data: 'aGk=', p_info: { name: '嗨.txt', mime: 'text/plain', size: 2, of: 1 } })
    await put(); await a.call('mute', g, b.id, 30, ''); await refused(put(), '禁言的人放檔案')
  })

  await gate('註銷：留下來的那一頁，舊版本裡也沒有他寫的字', async () => {
    const d = await join('要走的人'); await friend(a, d); const g = (await a.call('group_create', '筆記', [b.id, d.id])).room
    const p = await d.put(g, 'notes', 'page', { title: '頁', body: '第一版的秘密' }); await run(`update warmth_mini_items set changed = now() - interval '1 hour' where id = $1`, p.id); await d.edit(p.id, { body: '第二版' })
    await a.put(g, 'notes', 'page', { title: '子頁', parent: p.id, body: '別人的' }); assert.ok((await a.rpc('mini_past', { p_id: p.id })).past.length)
    await kill(d); assert.ok(await a.one(g, 'notes', p.id)); assert.ok(!JSON.stringify(await a.rpc('mini_past', { p_id: p.id })).includes('秘密'))
  })

  // ---------- 註銷 ----------
  await gate('註銷：底下隔兩層有別人寫的東西，不會被一起帶走', async () => {
    const d = await join('要走的人'); await friend(a, d); const g = (await a.call('group_create', '專案', [b.id, d.id])).room
    const p = await d.put(g, 'project', 'project', { title: '案子' }), k = await d.put(g, 'project', 'card', { title: '卡', parent: p.id }), l = await b.put(g, 'project', 'log', { body: '阿落的紀錄', parent: k.id })
    const lone = await d.put(g, 'project', 'project', { title: '自己的' }); await d.put(g, 'project', 'card', { title: '自己的卡', parent: lone.id })
    await kill(d)
    assert.equal((await a.one(g, 'project', l.id))?.body, '阿落的紀錄'); assert.equal(await a.one(g, 'project', lone.id), undefined)
    assert.equal((await run('select count(*)::int n from warmth_mini_items where author = $1', d.id))[0].n, 0)
  })

  await gate('註銷：每一種小程式的東西、每一種狀態都擋不住，也不留下名字', async () => {
    const kinds = await run('select app, kind from warmth_mini_kinds order by 1, 2'), states = ['', 'done', 'closed', 'kept', 'on', 'open', 'ask', 'play', 'canceled'], stuck = []
    const d = await join('要走的人'); await friend(a, d); const g = (await a.call('group_create', '全部', [b.id, d.id])).room, h = (await d.call('requests').then(() => run(`select id from warmth_link_rooms where kind = 'direct' and $1 in (a_id, b_id)`, d.id)))[0].id
    await run('alter table warmth_mini_items disable trigger user')
    const rows = []
    for (const room of [g, h]) for (const k of kinds) for (const state of states) for (const [author, editor, duty] of [[d.id, d.id, null], [d.id, a.id, d.id], [a.id, a.id, d.id], [a.id, d.id, null]]) {
      const x = id(), data = { t: 'story', mode: 'swap', options: [{ t: '一' }, { t: '二' }], who: [d.id, a.id], src: 'screen', when: { t: 'done' }, then: { t: 'todo', text: '好' }, w: 512, h: 512 }
      await run(`insert into warmth_mini_items(id, room_id, app, kind, author, editor, duty, state, title, body, data) values ($1,$2,$3,$4,$5,$6,$7,$8,'題','內文',$9) on conflict do nothing`, x, room, k.app, k.kind, author, editor, duty, state, JSON.stringify(data))
      if (!(await run('select 1 from warmth_mini_items where id = $1', x)).length) continue   // 一個聊天室只有一個的（農場、音樂台）
      await run(`insert into warmth_mini_items(id, room_id, app, kind, author, editor, parent, title, body) values ($1,$2,$3,$4,$5,$5,$6,'別人','別人的') on conflict do nothing`, id(), room, k.app, k.kind, a.id, x)
      rows.push({ x, what: `${k.app}/${k.kind} 狀態「${state}」 ${author === d.id ? '自己' : '別人'}寫 ${editor === d.id ? '自己' : '別人'}改${duty ? ' 有負責人' : ''} ${room === g ? '群組' : '私聊'}` })
    }
    await run('alter table warmth_mini_items enable trigger user')
    await a.call('mute', g, d.id, 30, '')
    const stop = await kill(d).then(() => null, (e) => e)
    if (stop) {   // 說清楚是哪一種卡住
      stuck.push(stop.message.split('\n')[0])
      for (const r of rows) await run(`update warmth_mini_items set author = case when author = $2 then null else author end, duty = case when duty = $2 then null else duty end, body = case when author = $2 then '' else body end where id = $1`, r.x, d.id).catch((e) => stuck.push(r.what + ' ← ' + e.message))
    }
    if (stuck.length) { const sum = {}; for (const s of stuck) { const k = s.replace(/狀態.*?」 /, ''); sum[k] = (sum[k] || 0) + 1 } console.log(Object.entries(sum).map(([k, n]) => `      ${n}× ${k}`).join('\n')) }
    assert.equal(stuck.length, 0, `${stuck.length} 種會卡住註銷`)
    assert.equal((await run('select count(*)::int n from warmth_mini_items where author = $1 or duty = $1', d.id))[0].n, 0)
  })
})
assert.deepEqual(broken, [], '還有沒守住的')
