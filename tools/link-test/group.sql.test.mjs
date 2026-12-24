// 群組：身分高低、禁言走不走得過去、頻道看不看得到、加入連結與審核、公告、機器人、記錄。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
const FILE = new URL('../../supabase/migrations/20270314_warmth_link_group.sql', import.meta.url)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code, text) => assert.rejects(p, (e) => (e.message.startsWith(code) && (!text || e.message.includes(text)) ? true : assert.fail(`${code} ${text || ''} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const val = async (sql, ...v) => Object.values((await run(sql, ...v))[0] || {})[0]
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  const arm = (p, s) => {
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !(args[x] instanceof Date) && !(Array.isArray(args[x]) && /ids|roles/.test(x)) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.say = (room, body, kind = 'text', meta = {}) => p.rpc('send', { p_room: room, p_kind: kind, p_body: body, p_meta: meta, p_client_id: id() })
    p.look = (room) => p.rpc('group', { p_room: room })
    p.list = async () => { const r = await p.rpc('rooms'); return { ...r, get: (x) => r.rooms.find((y) => y.id === x), ch: (x) => r.channels.find((y) => y.id === x) } }
    return p
  }
  const come = async (name) => { const p = await person(name); return arm(p, await session(p)) }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming.find((q) => q.from.id === x.id).id, true)).room }
  const quick = async (x, y) => run('insert into public.warmth_link_friends(user_id, friend_id) values ($1,$2),($2,$1) on conflict do nothing', x, y)
  const cool = () => run('delete from public.warmth_link_rate')
  const age = (p, t = '5 minutes') => run('update public.warmth_link_messages set created_at = now() - $2::interval where sender_id = $1', p.id, t)   // 當作是之前說的

  const o = await come('小安'), a = await come('藍瀨'), b = await come('Akira'), c = await come('阿落'), z = await come('路人')
  const oa = await friend(o, a); await friend(o, b); await friend(o, c)
  const G = (await o.rpc('group_create', { p_name: '週末去漫展', p_ids: [a.id, b.id, c.id] })).room

  // ---------- 一開始 ----------
  let g = await o.look(G)
  assert.deepEqual([g.name, g.members.length, g.roles.map((r) => r.name), g.rights], ['週末去漫展', 4, ['管理員'], ['talk', 'media', 'mini', 'invite', 'ai']])
  assert.equal(g.me.rights.length, 15); assert.equal(g.me.rank, 0)
  assert.equal((await b.look(G)).words, null, '沒有權限的人看不到禁用字詞')
  assert.ok(g.members.every((m) => m.face)); const known = Object.fromEntries(g.members.map((m) => [m.id, m.face]))
  await run("update public.warmth_link_profiles set avatar = 'data:image/png;base64,AAAA' where id = $1", b.id)
  g = await o.rpc('group', { p_room: G, p_known: known }); assert.deepEqual(g.members.filter((m) => m.avatar).map((m) => m.id), [b.id], '只重傳換過的照片')
  await fails(z.look(G), 'LINK_FORBIDDEN'); await fails(o.look(oa), 'LINK_BAD')
  ok('新的群有預設規則和管理員身分組；群外的人、私聊都打不開設定')

  // ---------- 身分高低 ----------
  const admin = g.roles[0].id
  await fails(a.rpc('hush', { p_room: G, p_user: b.id, p_minutes: 10 }), 'LINK_FORBIDDEN')
  await o.rpc('role_give', { p_room: G, p_user: a.id, p_roles: [admin] })
  await a.rpc('hush', { p_room: G, p_user: b.id, p_minutes: 10 })
  await fails(a.rpc('hush', { p_room: G, p_user: o.id, p_minutes: 10 }), 'LINK_FORBIDDEN'); await fails(a.rpc('kick', { p_room: G, p_user: o.id }), 'LINK_FORBIDDEN'); await fails(a.rpc('remove', { p_room: G, p_user: o.id }), 'LINK_FORBIDDEN')
  await o.rpc('role_give', { p_room: G, p_user: c.id, p_roles: [admin] })
  await fails(a.rpc('kick', { p_room: G, p_user: c.id }), 'LINK_FORBIDDEN', '一樣'); await fails(a.rpc('hush', { p_room: G, p_user: a.id, p_minutes: 10 }), 'LINK_FORBIDDEN')
  await fails(a.rpc('role_give', { p_room: G, p_user: b.id, p_roles: [admin] }), 'LINK_FORBIDDEN'); await fails(a.rpc('role_save', { p_room: G, p_id: id(), p_data: { name: '副手' } }), 'LINK_FORBIDDEN')
  await fails(a.rpc('owner_set', { p_room: G, p_user: a.id }), 'LINK_FORBIDDEN'); await fails(b.rpc('group_set', { p_room: G, p_patch: { quiet: true } }), 'LINK_FORBIDDEN')
  await o.rpc('role_give', { p_room: G, p_user: a.id, p_roles: [] }); await fails(a.rpc('hush', { p_room: G, p_user: b.id, p_minutes: 0 }), 'LINK_FORBIDDEN'); await o.rpc('role_give', { p_room: G, p_user: a.id, p_roles: [admin] })
  await a.rpc('hush', { p_room: G, p_user: b.id, p_minutes: 0 })
  // 能管理身分組的人：只能碰比自己低的，也不能給出自己沒有的權限
  const lead = id(), helper = id()
  await o.rpc('role_save', { p_room: G, p_id: lead, p_data: { name: '組長', tone: 3, rights: ['role', 'mute', 'hack'] } })
  g = await o.rpc('role_save', { p_room: G, p_id: helper, p_data: { name: '小幫手', tone: 5, rights: ['pin'] } })
  assert.deepEqual(g.roles.map((r) => [r.name, r.rights]), [['管理員', g.roles[0].rights], ['組長', ['mute', 'role']], ['小幫手', ['pin']]]); assert.ok(!g.roles[0].rights.includes('role'))
  await o.rpc('role_give', { p_room: G, p_user: c.id, p_roles: [lead] })
  await fails(c.rpc('role_save', { p_room: G, p_id: admin, p_data: { name: '我最大' } }), 'LINK_FORBIDDEN'); await fails(c.rpc('role_save', { p_room: G, p_id: helper, p_data: { rights: ['pin', 'kick'] } }), 'LINK_FORBIDDEN')
  await fails(c.rpc('role_give', { p_room: G, p_user: c.id, p_roles: [lead, admin] }), 'LINK_FORBIDDEN'); await fails(c.rpc('role_give', { p_room: G, p_user: b.id, p_roles: [helper] }), 'LINK_FORBIDDEN', '只能給')
  await fails(c.rpc('role_order', { p_room: G, p_ids: [lead, admin, helper] }), 'LINK_FORBIDDEN'); await fails(c.rpc('role_drop', { p_id: admin }), 'LINK_FORBIDDEN')
  await o.rpc('group_set', { p_room: G, p_patch: { rights: ['talk', 'mini', 'invite', 'ai'] } }); await fails(c.rpc('group_set', { p_room: G, p_patch: { rights: ['talk', 'media', 'mini', 'invite', 'ai'] } }), 'LINK_FORBIDDEN', '自己沒有'); await o.rpc('group_set', { p_room: G, p_patch: { rights: ['talk', 'media', 'mini', 'invite', 'ai'] } })
  await c.rpc('role_save', { p_room: G, p_id: helper, p_data: { rights: ['pin', 'mute'] } })
  g = await o.rpc('role_order', { p_room: G, p_ids: [lead, admin, helper] }); assert.deepEqual(g.roles.map((r) => r.name), ['組長', '管理員', '小幫手'])
  await c.rpc('hush', { p_room: G, p_user: a.id, p_minutes: 5 }); await c.rpc('hush', { p_room: G, p_user: a.id, p_minutes: 0 }); await fails(a.rpc('kick', { p_room: G, p_user: c.id }), 'LINK_FORBIDDEN')
  await o.rpc('role_order', { p_room: G, p_ids: [admin, lead, helper] }); await o.rpc('role_give', { p_room: G, p_user: c.id, p_roles: [] })
  await fails(o.rpc('role_save', { p_room: G, p_id: id(), p_data: { name: '' } }), 'LINK_BAD')
  for (let i = 3; i < 20; i++) await o.rpc('role_save', { p_room: G, p_id: id(), p_data: { name: '身分' + i } })
  await fails(o.rpc('role_save', { p_room: G, p_id: id(), p_data: { name: '第 21 個' } }), 'LINK_LIMIT')
  for (const r of (await o.look(G)).roles.slice(3)) await o.rpc('role_drop', { p_id: r.id })
  ok('身分高低：不能動比自己高或一樣高的人，不能給出自己沒有的權限，改了馬上生效')
  await cool()

  // ---------- 禁言：哪一條路都走不過去 ----------
  await b.rpc('guest_set', { p_room: G, p_name: '晨光', p_avatar: null, p_key: 'bot-b' })
  const { epoch } = await o.call('ai', G)
  for (const p of [o, a, b, c]) await p.call('ai', G, true, null, false, epoch)
  const before = await b.say(G, '禁言之前說的'), ask = await o.rpc('direct_guest', { p_room: G, p_owner: b.id, p_key: 'bot-b', p_epoch: epoch, p_body: '晨光你覺得呢', p_client_id: id() })
  const turn = await b.call('begin_turn', G, 'bot-b', epoch, ask.id, ask.id)
  await a.rpc('hush', { p_room: G, p_user: b.id, p_minutes: 60 })
  const head = await val('select max(id) from public.warmth_link_messages where sender_id = $1', b.id)
  const mute = (p) => fails(p, 'LINK_MUTED', '被禁言')
  await mute(b.say(G, '讓我說')); await mute(b.say(G, '', 'sticker', { id: 'cat', name: '貓' })); await mute(b.say(G, '嗨', 'voice', { dur: 2 }))
  await mute(b.say(G, '', 'image', { img: 'data:image/png;base64,AAAA' })); await mute(b.say(G, '', 'redpacket', { amount: 10, count: 2 })); await mute(b.say(G, '', 'card', { card: { t: 'person', id: b.id } }))
  await mute(b.say(G, '我不是我', 'bot', { epoch })); await mute(b.rpc('send_turn', { p_room: G, p_key: 'bot-b', p_body: '代替我說', p_epoch: epoch, p_origin: ask.id, p_trigger: ask.id, p_seen: ask.id, p_client_id: id() }))
  await mute(b.rpc('send_checked', { p_room: G, p_key: 'bot-b', p_body: '代替我說', p_epoch: epoch, p_origin: ask.id, p_trigger: ask.id, p_seen: ask.id, p_client_id: id(), p_stamp: turn.stamp }))
  await mute(b.rpc('direct_guest', { p_room: G, p_owner: b.id, p_key: 'bot-b', p_body: '點名說話', p_epoch: epoch, p_client_id: id() }))
  await mute(b.rpc('mini_share', { p_room: G, p_app: 'todo', p_title: '用小程式說話' })); await mute(b.rpc('mini_put', { p_room: G, p_app: 'todo', p_kind: 'task', p_id: id(), p_item: { title: '用待辦說話' } }))
  await mute(b.rpc('manage', { p_id: before.id, p_action: 'edit', p_body: '改舊的來說話' }))
  // 直接寫進訊息表的舊功能（小遊戲邀請、離線代答）也過不去
  for (const kind of ['activity', 'bot', 'text']) await fails(run(`select public.warmth_link__post($1,$2,'${kind}','繞過去','{}'::jsonb,null,'繞過去')`, G, b.id), 'LINK_MUTED')
  assert.equal(await val('select max(id) from public.warmth_link_messages where sender_id = $1', b.id), head, '一則都沒有留下')
  assert.equal(await val('select body from public.warmth_link_messages where id = $1', before.id), '禁言之前說的')
  let r = await b.rpc('room', { p_room: G }); assert.equal(r.gag.why, 'mute'); assert.ok(new Date(r.gag.until) - Date.now() > 58 * 60000)
  assert.equal(r.members.find((m) => m.id === b.id).hush != null, true); assert.equal((await z.call('hello', '路人')).id, z.id)
  assert.equal((await c.rpc('room', { p_room: G })).members.find((m) => m.id === b.id).hush, undefined, '沒有權限的人看不到誰被禁言')
  await b.rpc('recall', { p_id: before.id }); await b.rpc('read', { p_room: G, p_upto: ask.id })
  await run("update public.warmth_link_members set hush_until = now() - interval '1 second' where room_id = $1 and user_id = $2", G, b.id)
  await b.say(G, '時間到了'); assert.equal((await b.rpc('room', { p_room: G })).gag, null)
  await fails(a.rpc('hush', { p_room: G, p_user: b.id, p_minutes: 99999 }), 'LINK_BAD'); await fails(a.rpc('hush', { p_room: G, p_user: z.id, p_minutes: 5 }), 'LINK_NOT_FOUND')
  ok('被禁言的人：訊息、貼圖、紅包、卡片、AI 角色、點名、小程式、改舊訊息、直接寫表，全部過不去；時間到自動恢復')
  await cool()

  // ---------- 發言規則 ----------
  await a.rpc('group_set', { p_room: G, p_patch: { quiet: true } }); await fails(b.say(G, '安靜'), 'LINK_MUTED', '全員禁言'); await a.say(G, '管理員可以說'); assert.equal((await b.rpc('room', { p_room: G })).gag.why, 'quiet')
  await a.rpc('group_set', { p_room: G, p_patch: { quiet: false, slow: 30 } }); await age(b)
  await b.say(G, '第一句'); await fails(b.say(G, '第二句'), 'LINK_RATE', '慢速模式'); await a.say(G, '管理員'); await a.say(G, '不受限')
  r = await b.rpc('room', { p_room: G }); assert.equal(r.slow, 30); assert.ok(new Date(r.wait) > new Date(r.now)); assert.equal((await a.rpc('room', { p_room: G })).slow, 0)
  await age(b, '40 seconds'); await b.say(G, '第二句')
  await a.rpc('group_set', { p_room: G, p_patch: { slow: 0 } }); await fails(a.rpc('group_set', { p_room: G, p_patch: { slow: 99999 } }), 'LINK_BAD')
  await age(b)
  for (let i = 0; i < 3; i++) await b.say(G, '買一送一'); await fails(b.say(G, ' 買一送一 '), 'LINK_RATE', '同一句')
  for (let i = 0; i < 17; i++) await b.say(G, '洗版' + i); await fails(b.say(G, '第二十一句'), 'LINK_RATE', '太快')
  await age(b)
  g = await o.rpc('group_set', { p_room: G, p_patch: { words: ['加賴', ' 加賴 ', 'casino', '', '賭 場', 'x'.repeat(30)] } }); assert.deepEqual(g.words, ['加賴', 'casino', '賭 場', 'x'.repeat(20)])
  for (const t of ['快加賴找我', '加 賴', '加\u200b。賴！', 'CASINO online', 'ｃａｓｉｎｏ', '去賭場玩']) await fails(b.say(G, t), 'LINK_FORBIDDEN', '這個群不能說')
  await fails(o.say(G, '群主也不能加賴'), 'LINK_FORBIDDEN'); const fine = await b.say(G, '加油，賴床中'); await fails(b.rpc('manage', { p_id: fine.id, p_action: 'edit', p_body: '加賴' }), 'LINK_FORBIDDEN', '改一下再存')
  await fails(b.rpc('mini_share', { p_room: G, p_app: 'todo', p_title: '加賴領好康' }), 'LINK_FORBIDDEN')
  await fails(o.rpc('group_set', { p_room: G, p_patch: { words: Array.from({ length: 101 }, (_, i) => '字' + i) } }), 'LINK_LIMIT'); await fails(o.rpc('group_set', { p_room: G, p_patch: { nothing: 1 } }), 'LINK_BAD')
  await o.rpc('group_set', { p_room: G, p_patch: { words: [], rights: ['talk', 'invite'] } })
  await fails(b.say(G, '', 'image', { img: 'data:image/png;base64,AAAA' }), 'LINK_FORBIDDEN', '圖片'); await fails(b.say(G, '', 'sticker', { name: '其實是照片', img: 'data:image/png;base64,AAAA' }), 'LINK_FORBIDDEN', '自己做的表情'); await b.say(G, '', 'sticker', { id: 'cat', name: '貓' }); await fails(b.rpc('mini_put', { p_room: G, p_app: 'todo', p_kind: 'task', p_id: id(), p_item: { title: '一件事' } }), 'LINK_FORBIDDEN', '小程式'); await fails(b.rpc('mini_share', { p_room: G, p_app: 'todo' }), 'LINK_FORBIDDEN')
  await fails(c.rpc('guest_set', { p_room: G, p_name: '夜色', p_avatar: null, p_key: 'bot-c' }), 'LINK_FORBIDDEN', 'AI'); await fails(b.say(G, '還能說嗎', 'bot', { epoch: (await b.call('ai', G)).epoch }), 'LINK_FORBIDDEN'); await a.say(G, '', 'image', { img: 'data:image/png;base64,AAAA' })
  await o.rpc('group_set', { p_room: G, p_patch: { rights: ['media'] } }); await fails(b.say(G, '沒有發言權'), 'LINK_MUTED', '身分組'); await fails(b.rpc('invite', { p_room: G, p_ids: [o.id] }), 'LINK_FORBIDDEN')
  await o.rpc('role_give', { p_room: G, p_user: b.id, p_roles: [helper] }); await o.rpc('role_save', { p_room: G, p_id: helper, p_data: { rights: ['talk'] } }); await b.say(G, '身分組給了發言權')
  await o.rpc('group_set', { p_room: G, p_patch: { rights: ['talk', 'media', 'mini', 'invite', 'ai'] } }); await o.rpc('role_give', { p_room: G, p_user: b.id, p_roles: [] })
  await b.rpc('mini_put', { p_room: G, p_app: 'todo', p_kind: 'task', p_id: id(), p_item: { title: '又可以用了' } })
  ok('全員禁言、慢速模式、防洗版、禁用字詞、傳圖片／小程式／AI 的權限，都由伺服器擋，改寫舊訊息也一樣')
  await cool()

  // ---------- 頻道 ----------
  const chat = id(), staff = id(), news = id()
  g = await a.rpc('channel_save', { p_room: G, p_id: chat, p_data: { name: '閒聊', cat: '日常', about: '什麼都可以說' } }); assert.equal(g.channels[0].n, 4)
  await a.rpc('channel_save', { p_room: G, p_id: chat, p_data: { name: '閒聊', cat: '日常' } })
  await o.rpc('channel_save', { p_room: G, p_id: staff, p_data: { name: '幹部', open: false, roles: [helper] } }); await a.rpc('channel_save', { p_room: G, p_id: news, p_data: { name: '情報', kind: 'news' } })
  assert.deepEqual((await o.look(G)).channels.map((x) => [x.name, x.kind, x.n]), [['閒聊', 'text', 4], ['幹部', 'text', 2], ['情報', 'news', 4]])
  await fails(b.rpc('channel_save', { p_room: G, p_id: id(), p_data: { name: '偷開' } }), 'LINK_FORBIDDEN'); await fails(a.rpc('channel_save', { p_room: G, p_id: oa, p_data: { name: '拿別的聊天室' } }), 'LINK_NOT_FOUND')
  const secret = await a.say(staff, '幹部才看得到的話'), hi = await b.say(chat, '大家好')
  await fails(b.say(news, '我也要發'), 'LINK_MUTED', '只發公告'); await a.say(news, '下週六集合')
  let l = await c.list(); assert.equal(l.rooms.filter((x) => x.kind === 'group').length, 1, '頻道不在主清單裡'); assert.equal(l.ch(chat).unread, 1); assert.equal(l.ch(staff), undefined)
  const base = (await o.list()).get(G).unread; await b.say(chat, '再一句'); assert.equal((await o.list()).get(G).unread, base + 1, '頻道的未讀併到群上')
  l = (await o.list()).get(G); assert.deepEqual([l.last.text, l.last.channel, l.last.by], ['再一句', chat, '#閒聊 Akira'])
  await o.rpc('room_update', { p_room: chat, p_patch: { muted: true } }); assert.equal((await o.list()).get(G).unread, base - 1, '頻道單獨免打擾就不併進來'); assert.equal((await o.list()).ch(chat).unread, 2)
  await o.rpc('room_update', { p_room: G, p_patch: { muted: true } }); assert.ok((await o.list()).channels.every((x) => x.muted)); await o.rpc('room_update', { p_room: G, p_patch: { muted: false } })
  const strip = await b.rpc('channels', { p_room: chat }); assert.deepEqual([strip.room, strip.channels.map((x) => x.name)], [G, ['閒聊', '情報']]); assert.deepEqual([strip.lobby.id, strip.lobby.unread, strip.lobby.muted], [G, (await b.rpc('group', { p_room: chat })).lobby.unread, false])
  // 看不到的頻道：每一支讀取的函式都要像不存在
  const nope = (p) => fails(p, 'LINK_FORBIDDEN')
  await nope(b.rpc('messages', { p_room: staff })); await nope(b.rpc('room', { p_room: staff })); await nope(b.rpc('changes', { p_room: staff, p_ids: [secret.id] })); await nope(b.rpc('history', { p_room: staff })); await nope(b.rpc('history_page', { p_room: staff })); assert.deepEqual(await b.rpc('saved', { p_room: staff }), [])
  await nope(b.rpc('status', { p_room: staff })); await nope(b.rpc('read', { p_room: staff, p_upto: secret.id })); await nope(b.rpc('react', { p_id: secret.id, p_emoji: '👍' })); await nope(b.rpc('manage', { p_id: secret.id, p_action: 'save' })); await nope(b.say(staff, '偷說')); await nope(b.rpc('mini', { p_room: staff }))
  await nope(b.rpc('channels', { p_room: staff })); await nope(b.look(staff)); await nope(b.rpc('mini_share', { p_room: staff, p_app: 'todo' })); await fails(b.rpc('channel_drop', { p_id: staff }), 'LINK_NOT_FOUND')
  assert.ok(!JSON.stringify([await b.rpc('search', { p_query: '幹部' }), await b.rpc('rooms'), await b.look(G), await b.rpc('room', { p_room: G })]).includes('幹部'), '名字和內容都不露出')
  await nope(b.say(chat, '引用', 'text', { reply: secret.id }))
  // 給身分組：馬上看得到，但看不到之前的話；拿掉身分組：馬上看不到
  await o.rpc('role_give', { p_room: G, p_user: b.id, p_roles: [helper] })
  let m = await b.rpc('messages', { p_room: staff }); assert.deepEqual(m.messages, [], '後來才加入的看不到之前的話'); const mineThere = await b.say(staff, '我進來了'); await b.rpc('manage', { p_id: mineThere.id, p_action: 'save' }); assert.equal((await b.rpc('saved', { p_room: staff })).length, 1); await nope(b.rpc('react', { p_id: secret.id, p_emoji: '👍' }))
  await o.rpc('role_give', { p_room: G, p_user: b.id, p_roles: [] }); await nope(b.rpc('messages', { p_room: staff })); assert.deepEqual(await b.rpc('saved', { p_room: staff }), [], '收藏過的也看不到'); await nope(b.rpc('recall', { p_id: mineThere.id }))
  // 在頻道裡叫群的動作＝對整個群
  r = await b.rpc('room', { p_room: chat }); assert.deepEqual([r.name, r.parent, r.group.name, r.channel.kind, r.members.length], ['閒聊', G, '週末去漫展', 'text', 4])
  await b.rpc('room_update', { p_room: chat, p_patch: { nick: '阿吉' } }); assert.equal((await o.rpc('room', { p_room: chat })).members.find((x) => x.id === b.id).nick, '阿吉'); assert.equal((await o.rpc('room', { p_room: G })).members.find((x) => x.id === b.id).nick, '阿吉')
  await b.rpc('mini_put', { p_room: chat, p_app: 'todo', p_kind: 'task', p_id: id(), p_item: { title: '在頻道裡新增' } }); assert.ok((await c.rpc('mini', { p_room: G, p_app: 'todo' })).items.some((x) => x.title === '在頻道裡新增'))
  g = await a.rpc('channel_order', { p_room: G, p_list: [{ id: news, cat: '重要' }, { id: chat }] }); assert.deepEqual(g.channels.map((x) => [x.name, x.cat]), [['情報', '重要'], ['閒聊', '日常'], ['幹部', '']])
  // 公告頻道：後來加入的人看得到之前的公告；文字頻道開放給更多人，之前的話不會露出來
  await o.rpc('channel_save', { p_room: G, p_id: staff, p_data: { open: true } }); assert.deepEqual((await b.rpc('messages', { p_room: staff })).messages, []); await o.rpc('channel_save', { p_room: G, p_id: staff, p_data: { open: false, roles: [] } }); await nope(b.rpc('messages', { p_room: staff }))
  const d = await come('小夜'); await friend(d, o); await o.rpc('invite', { p_room: G, p_ids: [d.id] })
  assert.ok((await d.rpc('messages', { p_room: news })).messages.some((x) => x.body === '下週六集合')); assert.deepEqual((await d.rpc('messages', { p_room: chat })).messages, []); await nope(d.rpc('messages', { p_room: staff })); assert.equal((await d.list()).get(G).unread, 0, '剛加入不會有一堆沒讀')
  // 移出：頻道一起離開
  await d.say(chat, '新來的'); await a.rpc('kick', { p_room: G, p_user: d.id }); for (const x of [G, chat, news]) await nope(d.rpc('messages', { p_room: x })); assert.deepEqual((await d.list()).channels, []); assert.equal(await val('select count(*)::int from public.warmth_link_members where user_id = $1 and room_id <> all (select id from public.warmth_link_rooms where kind = $2)', d.id, 'direct'), 0)
  assert.ok(!JSON.stringify(await b.rpc('groups')).includes(chat)); assert.equal((await b.rpc('contacts')).groups, 1, '頻道不算一個群')
  ok('頻道：成員自動跟著群和身分組，未讀併到群上，看不到的頻道從每一支函式都讀不到，移出就一起離開')
  await cool()

  // ---------- 加入連結 ----------
  let j = await b.rpc('join_new', { p_room: G, p_opts: { hours: 24, uses: 2, title: '漫展限定' } }); const code = j.code
  assert.match(code, /^[2-9A-HJ-NP-Z]{10}$/); assert.deepEqual(j.links.map((x) => [x.title, x.uses, x.used, x.live, x.mine]), [['漫展限定', 2, 0, true, true]])
  r = await z.rpc('join_look', { p_code: code.toLowerCase().replace(/(.{5})/, '$1-') }); assert.deepEqual([r.state, r.name, r.n, r.by.nickname, r.review, r.room], ['open', '週末去漫展', 4, 'Akira', false, null]); assert.equal(r.members, undefined)
  assert.equal((await z.rpc('join_look', { p_code: 'AAAAAAAAAA' })).state, 'gone'); assert.equal((await b.rpc('join_look', { p_code: code })).state, 'in')
  assert.deepEqual(await z.rpc('join_ask', { p_code: code }), { state: 'in', room: G }); assert.deepEqual(await z.rpc('join_ask', { p_code: code }), { state: 'in', room: G }, '重按不會出錯'); assert.equal((await b.rpc('joins', { p_room: G })).links[0].used, 1)
  await z.say(chat, '我加入了')
  // 黑名單：換一條連結、請別人邀請都進不來，也不說是黑名單
  await a.rpc('kick', { p_room: G, p_user: z.id, p_ban: true }); const second = (await o.rpc('join_new', { p_room: G })).code
  for (const x of [code, second]) { assert.equal((await z.rpc('join_look', { p_code: x })).state, 'closed'); await fails(z.rpc('join_ask', { p_code: x }), 'LINK_FORBIDDEN', '現在不能加入這個群') }
  await friend(z, b); await fails(b.rpc('invite', { p_room: G, p_ids: [z.id] }), 'LINK_FORBIDDEN', '現在不能加入'); assert.deepEqual((await a.rpc('bans', { p_room: G })).people.map((x) => x.nickname), ['路人']); await fails(b.rpc('bans', { p_room: G }), 'LINK_FORBIDDEN')
  await a.rpc('unban', { p_room: G, p_user: z.id }); assert.equal((await z.rpc('join_look', { p_code: second })).state, 'open')
  // 審核
  await o.rpc('group_set', { p_room: G, p_patch: { review: true, question: '最喜歡哪一部？' } }); r = await z.rpc('join_look', { p_code: second }); assert.deepEqual([r.state, r.review, r.question], ['open', true, '最喜歡哪一部？'])
  await fails(z.rpc('join_ask', { p_code: second, p_answer: '  ' }), 'LINK_BAD', '先回答'); assert.deepEqual(await z.rpc('join_ask', { p_code: second, p_answer: '夏目友人帳' }), { state: 'wait' }); assert.deepEqual(await z.rpc('join_ask', { p_code: second, p_answer: '再送一次' }), { state: 'wait' })
  await fails(z.rpc('messages', { p_room: G }), 'LINK_FORBIDDEN'); await fails(b.rpc('join_list', { p_room: G }), 'LINK_FORBIDDEN'); assert.equal((await b.rpc('room', { p_room: G })).asks, 0); assert.equal((await a.rpc('room', { p_room: G })).asks, 1)
  j = await a.rpc('join_list', { p_room: G }); assert.deepEqual(j.waiting.map((x) => [x.person.nickname, x.answer, x.by, x.link]), [['路人', '夏目友人帳', '小安', true]])
  await z.rpc('join_undo', { p_code: second }); assert.equal((await z.rpc('join_look', { p_code: second })).state, 'open'); await z.rpc('join_ask', { p_code: second, p_answer: '夏目友人帳' })
  j = await a.rpc('join_list', { p_room: G }); await fails(b.rpc('join_decide', { p_id: j.waiting[0].id, p_ok: true }), 'LINK_FORBIDDEN'); j = await a.rpc('join_decide', { p_id: j.waiting[0].id, p_ok: false }); assert.equal(j.waiting.length, 0); assert.equal(j.done[0].ok, false)
  assert.equal((await z.rpc('join_look', { p_code: second })).state, 'closed', '被婉拒看起來跟黑名單一樣'); await run("update public.warmth_link_join_queue set done_at = now() - interval '2 days' where state = 'no'"); await z.rpc('join_ask', { p_code: second, p_answer: '真的很想加入' })
  j = await a.rpc('join_list', { p_room: G }); const both = await Promise.all([a.rpc('join_decide', { p_id: j.waiting[0].id, p_ok: true }), o.rpc('join_decide', { p_id: j.waiting[0].id, p_ok: true })]); assert.equal(both.filter((x) => x.late).length, 1, '兩個管理員同時按，只算一次')
  await z.say(chat, '通過了'); assert.equal(await val("select count(*)::int from public.warmth_link_messages where room_id = $1 and body = '路人 加入群聊'", G), 1)
  // 開了審核，一般成員邀請好友也要等
  assert.deepEqual(await b.rpc('invite', { p_room: G, p_ids: [z.id] }), { added: 0, waiting: 0 }); await friend(d, b); assert.deepEqual(await b.rpc('invite', { p_room: G, p_ids: [d.id] }), { added: 0, waiting: 1 }); assert.deepEqual(await o.rpc('invite', { p_room: G, p_ids: [d.id] }), { added: 1, waiting: 0 }); assert.equal((await a.rpc('join_list', { p_room: G })).waiting.length, 0)
  // 連結跟著人：被移出、沒有邀請權、封鎖、過期、停用
  await o.rpc('group_set', { p_room: G, p_patch: { review: false } }); await a.rpc('kick', { p_room: G, p_user: d.id })
  const e = await come('阿楓'), look = (c2) => e.rpc('join_look', { p_code: c2 }).then((x) => x.state); assert.equal(await look(code), 'open')
  await o.rpc('group_set', { p_room: G, p_patch: { rights: ['talk'] } }); assert.equal(await look(code), 'gone'); assert.equal(await look(second), 'open'); await o.rpc('group_set', { p_room: G, p_patch: { rights: ['talk', 'media', 'mini', 'invite', 'ai'] } })
  await run('insert into public.warmth_link_blocks(user_id, blocked_id) values ($1,$2)', e.id, b.id); assert.equal(await look(code), 'gone'); await fails(e.rpc('join_ask', { p_code: code }), 'LINK_GONE'); await run('delete from public.warmth_link_blocks where user_id = $1', e.id)
  await run("update public.warmth_link_joins set expires_at = now() - interval '1 minute' where code = $1", code); assert.equal(await look(code), 'gone'); await fails(b.rpc('join_drop', { p_code: second }), 'LINK_FORBIDDEN'); await fails(e.rpc('join_drop', { p_code: second }), 'LINK_NOT_FOUND')
  const third = (await z.rpc('join_new', { p_room: chat })).code; assert.equal(await look(third), 'open'); await a.rpc('kick', { p_room: G, p_user: z.id }); assert.equal(await look(third), 'gone', '被移出的人發的連結一起失效')
  await o.rpc('join_drop', { p_code: second }); assert.equal(await look(second), 'gone'); await fails(b.rpc('join_new', { p_room: G, p_opts: { uses: 0 } }), 'LINK_BAD'); await fails(e.rpc('join_new', { p_room: G }), 'LINK_FORBIDDEN')
  // 受保護帳號
  const y = await come('小光'); await run('insert into public.warmth_caps values ($1,$2)', y.uid, '{"minor":true}'); const four = (await o.rpc('join_new', { p_room: G })).code
  assert.equal((await y.rpc('join_look', { p_code: four })).state, 'guard'); await fails(y.rpc('join_ask', { p_code: four }), 'LINK_SAFETY'); await quick(y.id, o.id); assert.equal((await y.rpc('join_ask', { p_code: four })).state, 'in'); await fails(y.rpc('join_new', { p_room: G }), 'LINK_SAFETY'); await y.rpc('leave', { p_room: G })
  ok('加入連結：期限、次數、停用、審核、黑名單換連結也進不來、受保護帳號只能加入好友邀請的群')
  await cool()

  // ---------- 最後一個位子 ----------
  const s = await session({ uid: id() }), crowd = []
  for (let i = 0; i < 48; i++) { const u = id(); await run('insert into auth.users(id, email) values ($1,$2)', u, u + '@test.invalid'); await s.c.query("select set_config('request.jwt.claim.sub',$1,false)", [u]); crowd.push((await s.c.query("select public.warmth_link_hello('人'||$1) v", [String(i)])).rows[0].v.id) }
  const n0 = await val('select count(*)::int from public.warmth_link_members where room_id = $1', G)
  await run('insert into public.warmth_link_members(room_id, user_id) select $1, unnest($2::uuid[])', G, crowd.slice(0, 49 - n0))
  assert.equal(await val('select count(*)::int from public.warmth_link_members where room_id = $1', chat), 49, '頻道的成員也跟著')
  const race = await Promise.allSettled([z, d, e].map((p) => p.rpc('join_ask', { p_code: four }))); assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1, '只有一個人搶到'); assert.ok(race.filter((x) => x.status === 'rejected').every((x) => x.reason.message.startsWith('LINK_LIMIT')))
  assert.equal(await val('select count(*)::int from public.warmth_link_members where room_id = $1', G), 50)
  const outsider = [z, d, e][race.findIndex((x) => x.status === 'rejected')]; assert.equal((await outsider.rpc('join_look', { p_code: four })).state, 'full'); await quick(o.id, outsider.id); await fails(o.rpc('invite', { p_room: G, p_ids: [outsider.id] }), 'LINK_LIMIT')
  await run('delete from public.warmth_link_members where room_id = $1 and user_id = any ($2)', G, [...crowd, z.id, d.id, e.id]); assert.equal(await val('select count(*)::int from public.warmth_link_members where room_id = $1', chat), 4)
  ok('同時搶最後一個位子，不會超過 50 人')

  // ---------- 公告 ----------
  const p1 = id(); let n = await a.rpc('news_save', { p_room: G, p_id: p1, p_title: '集合時間', p_body: '週六早上九點\n台大校門口', p_pin: true }); assert.deepEqual([n.title, n.pin, n.read, n.reads, n.of], ['集合時間', true, true, 0, 3])
  await a.rpc('news_save', { p_room: G, p_id: p1, p_title: '集合時間', p_body: '週六早上九點\n台大校門口', p_pin: true }); assert.equal(await val("select count(*)::int from public.warmth_link_messages where room_id = $1 and body like '%發布了公告%'", G), 1, '重送不會發兩次')
  r = await b.rpc('room', { p_room: chat }); assert.equal(r.fresh.title, '集合時間'); assert.equal((await a.rpc('room', { p_room: G })).fresh, null); assert.equal((await b.rpc('room', { p_room: G })).notice, '集合時間\n週六早上九點\n台大校門口')
  await b.rpc('news_read', { p_ids: [p1] }); await b.rpc('news_read', { p_ids: [p1] }); assert.equal((await b.rpc('room', { p_room: G })).fresh, null); assert.equal((await a.rpc('news', { p_room: G })).items[0].reads, 1)
  r = await a.rpc('news_readers', { p_id: p1 }); assert.deepEqual([r.read.map((x) => x.name), r.unread.map((x) => x.name).sort()], [['阿吉'], ['小安', '阿落'].sort()]); await fails(b.rpc('news_readers', { p_id: p1 }), 'LINK_NOT_FOUND')
  await fails(b.rpc('news_save', { p_room: G, p_id: id(), p_title: '我也要發' }), 'LINK_FORBIDDEN'); await fails(a.rpc('news_save', { p_room: G, p_id: id(), p_title: ' ' }), 'LINK_BAD'); await fails(z.rpc('news', { p_room: G }), 'LINK_FORBIDDEN'); await fails(z.rpc('news_drop', { p_id: p1 }), 'LINK_NOT_FOUND')
  const more = []; for (let i = 2; i <= 6; i++) { const x = id(); more.push(x); await a.rpc('news_save', { p_room: G, p_id: x, p_title: '第 ' + i + ' 則', p_pin: i <= 5 }) }
  await fails(a.rpc('news_pin', { p_id: more[4], p_on: true }), 'LINK_LIMIT', '最多置頂 5 則'); await a.rpc('news_pin', { p_id: p1, p_on: false }); await a.rpc('news_pin', { p_id: more[4], p_on: true }); n = (await b.rpc('news', { p_room: G })).items; assert.deepEqual(n.map((x) => x.pin), [true, true, true, true, true, false])
  await a.rpc('news_drop', { p_id: more[4] }); assert.equal((await b.rpc('news', { p_room: G })).items.length, 5); await a.rpc('news_drop', { p_id: more[4], p_back: true }); assert.equal((await b.rpc('news', { p_room: G })).items.length, 6)
  await fails(b.rpc('room_update', { p_room: G, p_patch: { notice: '舊版網頁' } }), 'LINK_FORBIDDEN'); await o.rpc('room_update', { p_room: G, p_patch: { notice: '從舊版網頁寫的' } }); r = await b.rpc('room', { p_room: G }); assert.deepEqual([r.notice, r.fresh.title], ['從舊版網頁寫的', '群公告'])
  await fails(b.rpc('room_update', { p_room: G, p_patch: { name: '改群名' } }), 'LINK_FORBIDDEN'); await a.rpc('room_update', { p_room: G, p_patch: { name: '漫展小隊' } }); assert.equal((await b.rpc('room', { p_room: chat })).group.name, '漫展小隊')
  ok('公告：重送不會變兩則，最多置頂 5 則，已讀算得出來，只有發的人看得到誰讀了；舊版的群公告照樣能用')

  // ---------- 機器人 ----------
  await cool(); await a.rpc('group_set', { p_room: G, p_patch: { welcome: '歡迎 {名字}，先看公告' } })
  const rule = id(), timer = id(); await a.rpc('bot_save', { p_room: G, p_id: rule, p_data: { kind: 'reply', words: ['票', '門票'], say: '{名字}，票在公告裡', gap: 60 } })
  await fails(b.rpc('bots', { p_room: G }), 'LINK_FORBIDDEN'); await fails(a.rpc('bot_save', { p_room: G, p_id: id(), p_data: { kind: 'reply', words: [], say: '好' } }), 'LINK_BAD'); await fails(a.rpc('bot_save', { p_room: G, p_id: id(), p_data: { kind: 'reply', words: ['好'], say: '' } }), 'LINK_BAD')
  const bots = () => run("select room_id, body, meta, sender_id from public.warmth_link_messages where kind = 'system' and meta ? 'bot' order by id")
  await b.say(chat, '請問門票去哪買'); let t = await bots(); assert.deepEqual(t.map((x) => [x.room_id, x.body, x.meta.bot, x.sender_id]), [[chat, '阿吉，票在公告裡', 'reply', null]])
  await c.say(chat, '票呢'); assert.equal((await bots()).length, 1, '一分鐘內不重複'); await run("update public.warmth_link_bot_rules set last_at = now() - interval '2 minutes'"); await c.say(G, '票呢'); assert.equal((await bots()).at(-1).body, '阿落，票在公告裡')
  await a.rpc('bot_save', { p_room: G, p_id: rule, p_data: { exact: true, gap: 0 } }); const before2 = (await bots()).length; await c.say(G, '買票'); assert.equal((await bots()).length, before2); await c.say(G, ' 票 '); assert.equal((await bots()).length, before2 + 1); await a.rpc('bot_save', { p_room: G, p_id: rule, p_data: { live: false } }); await c.say(G, '票'); assert.equal((await bots()).length, before2 + 1)
  await friend(d, a); await a.rpc('invite', { p_room: G, p_ids: [d.id] }); assert.equal((await bots()).at(-1).body, '歡迎 小夜，先看公告'); assert.equal((await d.list()).get(G).unread, 0)
  // 定時公告
  j = await a.rpc('bot_save', { p_room: G, p_id: timer, p_data: { kind: 'timer', say: '今天記得打卡', mins: 540, tz: 'Asia/Taipei', days: [1, 3], channel: chat } }); const at = new Date(j.rules.find((x) => x.id === timer).next)
  assert.equal(at.getUTCHours(), 1); assert.ok([1, 3].includes(at.getUTCDay())); assert.ok(at > new Date() && at - Date.now() < 7 * 864e5)
  const due = (x) => run(`update public.warmth_link_bot_rules set next_at = now() - $2::interval where id = $1`, timer, x), said = () => run("select id from public.warmth_link_messages where room_id = $1 and meta ->> 'bot' = 'timer'", chat).then((x) => x.length)
  const u0 = (await c.list()).ch(chat).unread; await due('1 minute'); assert.equal(await val('select public.warmth_link__bot_tick()'), 1); assert.equal(await said(), 1); assert.equal(await val('select public.warmth_link__bot_tick()'), 0, '同一次只說一遍'); assert.equal((await c.list()).ch(chat).unread, u0 + 1, '定時公告算沒讀')
  await due('2 hours'); await Promise.all([c.rpc('rooms'), b.rpc('rooms'), o.rpc('rooms')]); assert.equal(await said(), 2, '排程沒跑時，誰先打開就補上，也只補一次'); await due('20 hours'); await c.rpc('rooms'); assert.equal(await said(), 2, '錯過太久就不補'); assert.ok((await val('select next_at from public.warmth_link_bot_rules where id = $1', timer)) > new Date())
  await fails(a.rpc('bot_save', { p_room: G, p_id: id(), p_data: { kind: 'timer', say: '好', mins: 1, tz: 'Mars/Base' } }), 'LINK_BAD'); for (let i = 1; i < 10; i++) await a.rpc('bot_save', { p_room: G, p_id: id(), p_data: { kind: 'timer', say: '好', mins: i } }); await fails(a.rpc('bot_save', { p_room: G, p_id: id(), p_data: { kind: 'timer', say: '好', mins: 99 } }), 'LINK_LIMIT')
  await a.rpc('channel_drop', { p_id: chat }); assert.equal(await val('select channel from public.warmth_link_bot_rules where id = $1', timer), null, '頻道刪了就改到大廳說')
  ok('機器人：歡迎詞、關鍵字回覆有冷卻、定時公告只說一次；排程沒跑也會補')

  // ---------- 記錄、卡片、檢舉 ----------
  r = await a.rpc('group_log', { p_room: G }); assert.ok(r.items.some((x) => x.act === 'kick' && x.by.name === '藍瀨' && x.who)); await fails(b.rpc('group_log', { p_room: G }), 'LINK_FORBIDDEN')
  const seen = []; for (let before = null, i = 0; i < 12; i++) { const x = await a.rpc('group_log', { p_room: G, p_before: before }); seen.push(...x.items.map((y) => y.act)); if (!x.more) break; before = x.items.at(-1).id }
  for (const x of ['hush', 'unhush', 'ban', 'unban', 'role_new', 'role_give', 'channel_new', 'channel_drop', 'link_new', 'approve', 'decline', 'news_new', 'quiet', 'slow', 'words', 'bot_new', 'join']) assert.ok(seen.includes(x), '記錄裡要有 ' + x)
  const card = await b.say(oa === null ? G : (await b.list()).rooms.find((x) => x.kind === 'direct').id, '', 'card', { card: { t: 'room', id: G, title: '假名字' } }); assert.deepEqual([card.meta.card.title, card.meta.card.sub, card.body], ['漫展小隊', '5 位成員', '[群聊邀請] 漫展小隊']); assert.equal((await e.rpc('join_look', { p_code: card.meta.card.code })).state, 'open')
  assert.equal((await b.say((await b.list()).rooms.find((x) => x.kind === 'direct').id, '', 'card', { card: { t: 'room', id: G } })).meta.card.code, card.meta.card.code, '同一個人沿用同一個邀請碼'); const once = (await b.rpc('join_new', { p_room: G, p_opts: { uses: 1, hours: 2 } })).code; assert.equal((await b.say((await b.list()).rooms.find((x) => x.kind === 'direct').id, '', 'card', { card: { t: 'room', id: G, code: once } })).meta.card.code, once, '指定只能用一次的連結，就不會換成不限次數的'); await fails(e.say((await e.rpc('rooms')).rooms[0]?.id ?? G, '', 'card', { card: { t: 'room', id: G } }), 'LINK_FORBIDDEN')
  assert.equal((await run('select public.warmth_link__evidence_room($1,$2) v', b.id, G))[0].v.target, o.id); assert.equal((await run('select public.warmth_link__evidence_room($1,$2) v', e.id, card.meta.card.code))[0].v.target, o.id); await fails(run('select public.warmth_link__evidence_room($1,$2) v', e.id, G), 'LINK_NOT_FOUND')
  ok('管理記錄只有管理的人看得到；邀請卡片帶真的邀請碼；檢舉一個群要看得到它才行')

  // ---------- 同時動手 ----------
  const five = id(); await o.rpc('channel_save', { p_room: G, p_id: five, p_data: { name: '同時' } }); await cool()
  const jobs = []; for (let i = 0; i < 12; i++) jobs.push(b.say(five, '說話' + i), c.say(G, '大廳' + i), a.rpc('hush', { p_room: G, p_user: d.id, p_minutes: i % 2 ? 0 : 1 }), o.rpc('role_give', { p_room: G, p_user: d.id, p_roles: i % 2 ? [] : [helper] }), o.rpc('channel_save', { p_room: G, p_id: five, p_data: { about: '第 ' + i } }))
  const done = await Promise.allSettled(jobs); assert.deepEqual([...new Set(done.filter((x) => x.status === 'rejected').map((x) => x.reason.message))].filter((x) => !/^LINK_RATE/.test(x)), [], '沒有互相卡死')
  ok('一邊說話一邊管理，不會互相卡住')

  // ---------- 再跑一次這個檔案、群主離開 ----------
  const count = () => run('select (select count(*) from public.warmth_link_roles) r, (select count(*) from public.warmth_link_news) n, (select count(*) from public.warmth_link_members) m'); const c0 = await count(); await db.query(await readFile(FILE, 'utf8')); assert.deepEqual(await count(), c0, '重跑不會多出東西')
  const old = (await o.rpc('group_create', { p_name: '舊的群', p_ids: [a.id] })).room; await run("delete from public.warmth_link_group_rules where room_id = $1", old); await run('delete from public.warmth_link_roles where room_id = $1', old); await run("update public.warmth_link_rooms set notice = E'先看這裡\\n第二行' where id = $1", old); await db.query(await readFile(FILE, 'utf8'))
  r = await a.look(old); assert.deepEqual([r.roles.length, r.news.map((x) => [x.title, x.body, x.pin])], [1, [['先看這裡', '第二行', true]]], '之前的群公告變成一則置頂公告')
  await o.rpc('leave', { p_room: five }); r = await a.rpc('room', { p_room: five }); assert.equal(r.owner, a.id, '最早進群的人接手，頻道跟著換'); assert.equal((await a.look(G)).me.rank, 0); await nope(o.rpc('messages', { p_room: five })); await nope(o.look(G))
  await a.rpc('owner_set', { p_room: G, p_user: b.id }); assert.equal((await b.rpc('room', { p_room: five })).me.owner, true)
  for (const p of [a, b, c, d]) await p.rpc('leave', { p_room: G }); assert.equal(await val('select count(*)::int from public.warmth_link_rooms where id = $1 or parent = $1', G), 0, '最後一個人離開，群和頻道一起消失'); assert.equal(await val('select count(*)::int from public.warmth_link_members where room_id = any ($1)', [G, five, news, staff]), 0)
  ok('重跑不會重複；群主離開有人接手；最後一個人離開就全部清掉')
})
