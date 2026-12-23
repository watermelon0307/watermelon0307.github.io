// 一起聽、一起看、直播的規則：進度由伺服器蓋章、誰能控制、來源只收合法的、座位上限、封鎖與保護帳號。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), sleep = (t) => new Promise((r) => setTimeout(r, t))
await withRoomDatabase('20270429_warmth_link_mini_stage.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.raw = (sql) => s.c.query(sql)
    p.put = async (room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.stage = (room, app, op, a = {}, item = null) => p.rpc('stage', { p_room: room, p_app: app, p_item: item, p_op: op, p: a })
    p.items = async (room, app) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items
    p.live = (item, action, sid, o = {}) => p.rpc('live', { p_item: item, p_action: action, p_session: sid, p_after: o.after || 0, p_to: o.to || null, p_body: o.body || {} })
    p.file = async (room, name, mime, bytes = 40, size = null) => { const f = id(), data = Buffer.alloc(bytes, 7); await p.rpc('mini_file_put', { p_room: room, p_id: f, p_part: 0, p_data: data.toString('base64'), p_info: { name, mime, size: size || bytes, of: 1 } }); return f }
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '音樂台', [b.id, c.id])).room

  // ---------- 來源 ----------
  const song = { title: '夜航', data: { src: 'orig', ref: 'orbit', dur: 96 } }
  const t1 = await a.put(ab, 'music', 'track', { ...song, pos: 1 }), t2 = await b.put(ab, 'music', 'track', { title: '紙飛機', data: { src: 'orig', ref: 'paper', dur: 96 }, pos: 2 }), t3 = await a.put(ab, 'music', 'track', { title: '潮池', data: { src: 'orig', ref: 'pool', dur: 96 }, pos: 3 })
  await fails(a.put(ab, 'music', 'track', { title: '外站', data: { src: 'url', ref: 'https://example.com/a.mp3' } }), 'LINK_BAD')
  await fails(a.put(ab, 'music', 'track', { title: '假的', data: { src: 'orig', ref: '周某某' } }), 'LINK_BAD')
  await fails(a.put(ab, 'music', 'track', { title: '假的', data: { src: 'yt', ref: '"><script>' } }), 'LINK_BAD')
  const mine = await a.file(ab, 'demo.mp3', 'audio/mpeg'), movie = await a.file(ab, 'clip.webm', 'video/webm')
  await fails(a.put(ab, 'music', 'track', { title: '自己的', data: { src: 'file', ref: mine } }), 'LINK_FORBIDDEN')
  await fails(b.put(ab, 'music', 'track', { title: '拿別人的', data: { src: 'file', ref: mine, ok: true } }), 'LINK_NOT_FOUND')
  await fails(a.put(group, 'music', 'track', { title: '別的聊天室', data: { src: 'file', ref: mine, ok: true } }), 'LINK_NOT_FOUND')
  await fails(a.put(ab, 'music', 'track', { title: '影片', data: { src: 'file', ref: movie, ok: true } }), 'LINK_TOO_BIG')
  const own = await a.put(ab, 'music', 'track', { title: '自己的', data: { src: 'file', ref: mine, ok: true, dur: 30 }, pos: 4 })
  ok('來源只收本人放上來並確認有權分享的檔案、站內原創曲、YouTube 編號')

  // ---------- 播放：伺服器蓋時間 ----------
  await fails(a.put(ab, 'music', 'deck', { title: '偷建' }), 'LINK_FORBIDDEN')
  let r = await a.stage(ab, 'music', 'play'); const deck = r.item
  assert.equal(deck.data.play.t, t1.id); assert.equal(deck.data.play.on, true); assert.ok(Math.abs(deck.data.play.at - Date.now()) < 5000); assert.equal(deck.author, undefined)
  await sleep(1100)
  r = await b.stage(ab, 'music', 'here'); assert.deepEqual(r.here.map((x) => x.p).sort(), [a.id, b.id].sort()); assert.equal(r.item.data.play.on, true, '還有人在聽就不會停')
  r = await b.stage(ab, 'music', 'pause', { pos: 1.2 }); assert.equal(r.item.data.play.pos, 1.2); assert.equal(r.item.data.play.on, false)
  r = await a.stage(ab, 'music', 'pause', { pos: 80 }); assert.ok(r.item.data.play.pos < 3, '差太多的位置不採用')
  r = await a.stage(ab, 'music', 'seek', { pos: 60 }); assert.equal(r.item.data.play.pos, 60)
  await fails(a.stage(ab, 'music', 'seek', { pos: 'x' }), 'LINK_BAD'); await fails(a.stage(ab, 'music', 'explode'), 'LINK_BAD')
  r = await a.stage(ab, 'music', 'play'); const n = r.item.data.play.n
  const [x, y] = await Promise.all([a.stage(ab, 'music', 'next', { n }), b.stage(ab, 'music', 'next', { n })])
  assert.equal([x, y].filter((q) => q.late).length, 1); r = await a.stage(ab, 'music', 'look'); assert.equal(r.item.data.play.t, t2.id, '兩台同時換下一首，只跳一首')
  r = await a.stage(ab, 'music', 'prev', { n: r.item.data.play.n }); assert.equal(r.item.data.play.t, t1.id)
  await fails(a.put(ab, 'music', 'deck', { data: { play: { t: t3.id, on: true } } }, { id: deck.id, ver: r.item.ver }), 'LINK_FORBIDDEN')
  await fails(a.put(ab, 'music', 'track', { state: 'done' }, { id: t3.id, ver: t3.ver }), 'LINK_FORBIDDEN')
  ok('播放、暫停、跳轉、上下首由伺服器決定；同時按只算一次；進度不能從旁邊改')

  // ---------- 排法 ----------
  await a.stage(ab, 'music', 'set', { order: 'vote' }); await b.rpc('mini_mark', { p_id: own.id, p_kind: 'like', p_value: 'true' })
  r = await a.stage(ab, 'music', 'next', { n: r.item.data.play.n }); assert.equal(r.item.data.play.t, own.id, '票多的先')
  await a.stage(ab, 'music', 'set', { order: 'turn' }); await a.put(ab, 'music', 'track', { title: '再一首', data: { src: 'orig', ref: 'kite', dur: 96 }, pos: 0 })
  r = await a.stage(ab, 'music', 'next', { n: r.item.data.play.n }); const order = [r.item.data.play.t]; r = await a.stage(ab, 'music', 'next', { n: r.item.data.play.n }); order.push(r.item.data.play.t)
  assert.ok(order.includes(t2.id), '輪流：兩首之內一定輪到對方點的')
  await a.stage(ab, 'music', 'set', { order: 'list', loop: false }); for (let i = 0; i < 4 && (r = await a.stage(ab, 'music', 'look')).item.data.play.on; i++) r = await a.stage(ab, 'music', 'next', { n: r.item.data.play.n })
  assert.equal(r.item.data.play.on, false, '不循環：放完就停'); await a.stage(ab, 'music', 'set', { loop: true }); r = await a.stage(ab, 'music', 'next', { n: r.item.data.play.n }); assert.equal(r.item.data.play.on, true)
  ok('照順序、照票數、輪流點歌；放完停下或從頭再來')

  // ---------- 主持人 ----------
  await a.put(group, 'music', 'track', song); const gt = await c.put(group, 'music', 'track', { title: '港', data: { src: 'yt', ref: 'dQw4w9WgXcQ', dur: 212 }, pos: 5 })
  await b.stage(group, 'music', 'play'); r = await b.stage(group, 'music', 'set', { who: 'host', host: b.id }); assert.equal(r.item.data.host, b.id)
  await fails(c.stage(group, 'music', 'pause'), 'LINK_FORBIDDEN'); await a.stage(group, 'music', 'pause'); await b.stage(group, 'music', 'play')
  const first = (await c.items(group, 'music')).find((q) => q.title === '夜航')
  await fails(c.put(group, 'music', 'track', { pos: 99 }, { id: first.id, ver: first.ver }), 'LINK_FORBIDDEN'); await fails(c.put(group, 'music', 'track', { title: '改名' }, { id: first.id, ver: first.ver }), 'LINK_FORBIDDEN')
  const lyr = await c.put(group, 'music', 'track', { body: '[00:01.00]第一句' }, { id: first.id, ver: first.ver }); assert.equal(lyr.body, '[00:01.00]第一句')
  await fails(b.stage(group, 'music', 'set', { host: z.id }), 'LINK_BAD'); await fails(z.stage(group, 'music', 'look'), 'LINK_FORBIDDEN'); await fails(z.rpc('stage_now', { p_room: group }), 'LINK_FORBIDDEN')
  const now = await c.rpc('stage_now', { p_room: group }); assert.equal(now.music.title, '夜航'); assert.ok(now.music.here.includes(b.id))
  ok('主持人模式：別人不能暫停、排歌，歌詞誰都能幫忙貼；外人看不到')

  // ---------- 走光了就停在那一刻 ----------
  await db.query(`update warmth_stage_here set at = now() - interval '5 minutes' where room_id = $1`, [group]); await db.query(`update warmth_mini_items set data = jsonb_set(data, '{play}', data -> 'play' || jsonb_build_object('on', true, 'pos', 10, 'at', (extract(epoch from now() - interval '5 minutes 20 seconds') * 1000)::bigint)) where id = $1`, [r.item.id]).catch(() => {})
  await db.query(`set warmth.stage = 'on'`); await db.query(`update warmth_mini_items set data = jsonb_set(data, '{play}', data -> 'play' || jsonb_build_object('on', true, 'pos', 10, 'at', (extract(epoch from now() - interval '5 minutes 20 seconds') * 1000)::bigint)) where id = $1`, [r.item.id]); await db.query(`set warmth.stage = ''`)
  r = await c.stage(group, 'music', 'here'); assert.equal(r.item.data.play.on, false); assert.ok(Math.abs(r.item.data.play.pos - 30) < 1.5, String(r.item.data.play.pos))
  await b.stage(group, 'music', 'here'); await b.stage(group, 'music', 'play'); await c.stage(group, 'music', 'bye'); assert.equal((await b.stage(group, 'music', 'look')).item.data.play.on, true); r = await b.stage(group, 'music', 'bye'); assert.equal(r.item.data.play.on, false)
  ok('大家都離開：停在最後有人的那一刻，下次從那裡接')

  // ---------- 放映 ----------
  const show = await a.put(ab, 'cinema', 'show', { title: '海邊', data: { src: 'file', ref: movie, ok: true, dur: 120 }, due: new Date(Date.now() + 36e5).toISOString() })
  await fails(a.put(ab, 'cinema', 'show', { title: '盜版站', data: { src: 'url', ref: 'https://x.test/a.m3u8' } }), 'LINK_BAD'); await a.put(ab, 'cinema', 'show', { title: '自己打開', data: { src: 'own', dur: 5400 } }); await a.put(ab, 'cinema', 'show', { title: '嗶', data: { src: 'bili', ref: 'BV1xx411c7mD' } })
  await fails(b.stage(ab, 'cinema', 'play', {}, show.id), 'LINK_BAD'); r = await b.stage(ab, 'cinema', 'start', {}, show.id); assert.equal(r.item.state, 'play'); assert.ok(r.item.data.play.at - r.now > 2500, '倒數三秒才開始')
  await fails(a.put(ab, 'cinema', 'show', { data: { ref: 'dQw4w9WgXcQ', src: 'yt' } }, { id: show.id, ver: r.item.ver }), 'LINK_TOO_LATE')
  await b.put(ab, 'cinema', 'note', { parent: show.id, body: '這裡好美', data: { t: 12.5, c: 1 } }); await fails(b.put(ab, 'cinema', 'note', { parent: show.id, body: '沒有時間' }), 'LINK_BAD'); await fails(b.put(ab, 'cinema', 'note', { body: '沒有片', data: { t: 1 } }), 'LINK_GONE')
  await a.rpc('mini_mark', { p_id: show.id, p_kind: 'rate', p_value: { n: 8, t: '海很好看' } }); r = await a.stage(ab, 'cinema', 'over', {}, show.id); assert.equal(r.item.state, 'done'); await fails(a.stage(ab, 'cinema', 'play', {}, show.id), 'LINK_TOO_LATE')
  ok('放映：倒數開演、開演後不能換片、彈幕一定有時間點、散場後不能再播')

  // ---------- 直播 ----------
  const sid = () => id(), live = await a.put(group, 'live', 'live', { title: '畫封面', data: { src: 'camera' } }), sa = sid(), sb = sid(); assert.equal(live.state, 'on')
  await fails(b.live(live.id, 'enter', sb), 'LINK_WAIT'); r = await a.live(live.id, 'enter', sa); assert.equal(r.host, true); r = await b.live(live.id, 'enter', sb); assert.deepEqual(r.peers.map((q) => q.user), [a.id]); assert.equal(r.host, false)
  const sc = sid(); r = await c.live(live.id, 'enter', sc); assert.deepEqual(r.peers.map((q) => q.user), [a.id], '觀眾之間不連'); r = await a.live(live.id, 'sync', sa); assert.equal(r.peers.length, 2)
  await a.live(live.id, 'signal', sa, { to: sb, body: { type: 'offer', sdp: 'v=0\r\n' } }); await fails(b.live(live.id, 'signal', sb, { to: sc, body: { type: 'offer', sdp: 'v=0\r\n' } }), 'LINK_GONE'); await fails(a.live(live.id, 'signal', sa, { to: sb, body: { type: 'offer', sdp: 'v=0', x: 1 } }), 'LINK_BAD')
  r = await b.live(live.id, 'sync', sb); assert.equal(r.pending[0].body.type, 'offer'); assert.equal((await c.live(live.id, 'sync', sc)).pending.length, 0, '別人的連線資料看不到'); assert.equal((await b.live(live.id, 'sync', sb, { after: r.pending[0].id })).pending.length, 0)
  assert.equal((await b.live(live.id, 'like', sb, { body: { n: 3 } })).likes, 3); await fails(z.live(live.id, 'enter', sid()), 'LINK_FORBIDDEN'); await fails(b.put(group, 'live', 'live', { title: '搶', data: { src: 'camera' } }), 'LINK_ALREADY')
  const route = await b.rpc('voice_route', { p_kind: 'live', p_room: live.id, p_session: sb }); assert.equal(route.v, 1); await fails(b.rpc('voice_route', { p_kind: 'live', p_room: live.id, p_session: sid() }), 'LINK_ROUTE_DENIED')
  assert.equal((await b.rpc('stage_now', { p_room: group })).live.n, 2)
  await fails(b.put(group, 'live', 'live', { title: '改名' }, { id: live.id, ver: live.ver }), 'LINK_FORBIDDEN')
  await b.put(group, 'live', 'say', { parent: live.id, body: '線條好漂亮' })
  // 坐滿：把座位塞到 8 個
  const crowd = []; for (let i = 0; i < 6; i++) { const p = await join('觀眾' + i); await friend(a, p); await a.call('invite', group, [p.id]); await p.live(live.id, 'enter', sid()); crowd.push(p) }
  const late = await join('第九位'); await friend(a, late); await a.call('invite', group, [late.id]); await fails(late.live(live.id, 'enter', sid()), 'LINK_LIMIT')
  await a.call('block', crowd[0].id); await fails(crowd[0].live(live.id, 'enter', sid()), 'LINK_NOT_FOUND')
  await a.put(group, 'live', 'live', { state: 'done', body: '畫了封面' }, { id: live.id, ver: live.ver }); await fails(b.live(live.id, 'sync', sb), 'LINK_GONE'); await fails(b.put(group, 'live', 'say', { parent: live.id, body: '晚了' }), 'LINK_GONE')
  await a.rpc('mini_apps', { p_room: group, p_action: 'config', p_app: 'live', p_data: { who: 'lead' } }); await fails(b.put(group, 'live', 'live', { title: '我也要', data: { src: 'camera' } }), 'LINK_FORBIDDEN')
  ok('直播：一次一場、最多 8 位觀眾、觀眾之間不連、信號只給對方、封鎖進不來、群主可以只開放管理者')

  // ---------- 解除好友、保護帳號、內部函式、匯出 ----------
  await a.call('unfriend', b.id); await fails(b.stage(ab, 'music', 'play'), 'LINK_NOT_FRIEND'); assert.ok((await b.stage(ab, 'music', 'look')).item)
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)'); await db.query(`insert into public.warmth_caps values ($1, '{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, [c.uid])
  await a.rpc('mini_apps', { p_room: group, p_action: 'config', p_app: 'live', p_data: { who: 'all' } }); await fails(c.put(group, 'live', 'live', { title: '直播', data: { src: 'camera' } }), 'LINK_CALL_PROTECTED'); await c.put(group, 'live', 'live', { title: '畫板', data: { src: 'board', canvas: id() } })
  for (const f of ['warmth_link__stage_next(null,null,null)', 'warmth_link__export_stage(null)', 'warmth_link__stage_tell(null,null)']) await assert.rejects(a.raw('select public.' + f), /permission denied/)
  await assert.rejects(a.raw('select * from public.warmth_stage_seats'), /permission denied/)
  const out = (await db.query('select public.warmth_link__export_stage($1) v', [a.id])).rows[0].v; assert.ok(out.items.some((q) => q.title === '夜航') && out.items.some((q) => q.rate?.n === 8))
  await db.query('select public.warmth_link__stage_sweep()')
  ok('不是好友就只能看；保護帳號不能直播，畫板可以；內部函式叫不到；匯得出自己的')
})
