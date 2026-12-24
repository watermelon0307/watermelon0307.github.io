// 群組：身分組與權限、頻道、公告、加入審核、管家、禁言、論壇、語音、三人小群。只用本機臨時 PostgreSQL。
// 重點都是「不該能做的真的做不到」，不是畫面藏起來。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
const J = JSON.stringify
await withRoomDatabase('20270413_warmth_link_groups.sql', async ({ db, person, load }) => {
  await load(); await load()
  const fails = (p, code, why) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}${why ? '（' + why + '）' : ''}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const [a, b, c, d, z] = await Promise.all(['阿玄', '小滿', 'Kai', '丁', '路人'].map((n) => person(n)))
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b); await pal(a, c); await pal(a, d); await pal(b, z)
  const say = (p, room, text) => p.call('send', room, 'text', text)
  const texts = async (p, room) => (await p.call('messages', room)).messages.filter((m) => m.kind === 'text' && !m.recalled).map((m) => m.body)

  // ---------- 小群什麼都不用設定 ----------
  const g = (await a.call('group_create', '週末小隊', [b.id, c.id])).room
  let info = await b.call('room', g)
  assert.deepEqual([info.chans, info.roles, info.news, info.rules], [[], [], null, null]); assert.equal(info.me.level, 0)
  assert.ok(info.me.rights.includes('talk') && !info.me.rights.includes('manage'))
  assert.equal(await one('select count(*)::int v from public.warmth_groups'), 0, '沒設定過就沒有任何多出來的資料')
  await fails(b.call('group_set', g, J({ about: 'x' })), 'LINK_FORBIDDEN'); await fails(b.call('chan_save', g, null, J({ chan: 'text', name: 'x' })), 'LINK_FORBIDDEN')
  await fails(b.call('role_save', g, null, J({ name: 'x' })), 'LINK_FORBIDDEN'); await fails(b.call('mute', g, c.id, 5, ''), 'LINK_FORBIDDEN'); await fails(b.call('remove', g, c.id), 'LINK_FORBIDDEN')
  await fails(z.call('group_get', g), 'LINK_FORBIDDEN'); await fails(a.call('group_get', ab), 'LINK_BAD')
  ok('小群沒有任何預設設定；一般成員改不了設定、頻道、身分組、別人')

  // ---------- 身分組與權限 ----------
  await a.call('role_give', g, b.id, ['admin']); assert.equal((await b.call('room', g)).me.level, 2)
  const roles = (await a.call('room', g)).roles; assert.deepEqual(roles.map((r) => r.kind), ['owner', 'admin', 'host', 'maker', 'member'])
  const vip = (await a.call('role_save', g, null, J({ name: '畫師', tone: 2, rights: ['talk', 'media', 'pin'] }))).id
  await fails(a.call('role_save', g, null, J({ name: '畫師' })), 'LINK_ALREADY')
  await fails(a.call('role_save', g, 'member', J({ rights: ['view', 'manage'] })), 'LINK_BAD', '管理權限不能給所有人')
  await fails(b.call('role_save', g, null, J({ name: '副手', rights: ['view', 'manage'] })), 'LINK_FORBIDDEN', '管理員不能再做出管理員')
  await fails(b.call('role_give', g, c.id, ['admin']), 'LINK_FORBIDDEN'); await fails(b.call('role_save', g, 'admin', J({ name: '老大' })), 'LINK_FORBIDDEN')
  await b.call('role_give', g, c.id, ['host']); assert.equal((await c.call('room', g)).me.level, 1)
  await fails(c.call('role_give', g, c.id, ['admin']), 'LINK_FORBIDDEN', '自己升自己'); await fails(c.call('remove', g, b.id), 'LINK_FORBIDDEN'); await fails(c.call('mute', g, b.id, 5, ''), 'LINK_FORBIDDEN')
  await b.call('role_give', g, c.id, [vip]); assert.equal((await c.call('room', g)).me.level, 0)
  await a.call('role_save', g, 'member', J({ rights: ['view', 'talk'] })); info = await c.call('room', g)
  assert.ok(info.me.rights.includes('pin') && info.me.rights.includes('media') && !info.me.rights.includes('invite'))
  await fails(c.call('invite', g, [d.id]), 'LINK_FORBIDDEN'); await fails(c.call('send', g, 'card', '', J({ card: { t: 'nope' } })), 'LINK_')
  await a.call('role_save', g, vip, J({ rights: ['talk'] }))
  await fails(c.call('send', g, 'image', '', J({ img: 'data:image/png;base64,iVBORw0KGgo=', w: 1, h: 1 })), 'LINK_FORBIDDEN', '不能傳圖')
  await fails(c.call('group_pin', (await say(a, g, '釘這個')).id), 'LINK_FORBIDDEN')
  const seen = await a.call('role_view', g, 'member'); assert.deepEqual(seen.rights, ['view', 'talk']); await fails(c.call('role_view', g, 'member'), 'LINK_FORBIDDEN')
  await a.call('role_save', g, 'member', J({ rights: ['view', 'talk', 'media', 'mini', 'invite', 'ai'] }))
  await fails(a.call('role_drop', g, 'host'), 'LINK_BAD'); await a.call('role_drop', g, vip); assert.equal((await a.call('room', g)).roles.length, 5)
  for (let i = 0; i < 12; i++) await a.call('role_save', g, null, J({ name: '組' + i })); await fails(a.call('role_save', g, null, J({ name: '第十三' })), 'LINK_LIMIT')
  ok('身分組：改名改色改權限；給不出自己沒有的權限，也管不到同級以上的人；最多 12 個')

  // ---------- 頻道 ----------
  const open_ = (await a.call('chan_save', g, null, J({ chan: 'text', name: '日常' }))).id
  const shut = (await a.call('chan_save', g, null, J({ chan: 'text', name: '管理室', over: [{ role: 'member', deny: ['view'] }, { role: 'admin', allow: ['view'] }] }))).id
  assert.deepEqual((await c.call('room', g)).chans.map((x) => x.name), ['日常'], '看不到的頻道連名字都不給'); assert.deepEqual((await b.call('room', g)).chans.map((x) => x.name), ['日常', '管理室'])
  assert.ok(!J(await c.call('messages', g)).includes('管理室'), '大廳也不說')
  await say(b, shut, '這件事先別說')
  for (const p of [c.call('room', shut), c.call('messages', shut), c.call('history', shut, null, null, 0), say(c, shut, '？'), c.call('read', shut)]) await assert.rejects(p)
  await fails(c.call('room', shut), 'LINK_'); await fails(c.call('messages', shut), 'LINK_'); await fails(z.call('messages', open_), 'LINK_')
  assert.ok(!J(await c.call('group_get', g)).includes('管理室')); assert.ok(!J(await c.call('rooms')).includes('先別說'))
  await say(b, open_, '今天喝什麼'); const line = (await c.call('rooms')).rooms.filter((r) => r.kind === 'group'); assert.equal(line.length, 1); assert.equal(line[0].last.chan, '日常'); assert.ok(line[0].unread >= 1)
  assert.equal((await c.call('room', open_)).main.id, g); await c.call('read', open_)
  assert.equal((await c.call('room', g)).chans[0].unread, undefined)
  // 列表說我清空到哪一則：別台裝置留著的那一份才知道要刪（os/social/last.mjs）。只有清空的人自己變
  const wiped = (await c.call('clear', g)).cleared, cutOf = async (p) => (await p.call('rooms')).rooms.find((r) => r.id === g).cut; assert.ok(wiped > 0); assert.equal(await cutOf(c), wiped); assert.equal(await cutOf(a), 0)
  // 唯讀頻道
  await a.call('chan_save', g, open_, J({ over: [{ role: 'member', deny: ['talk'] }] })); await fails(say(c, open_, '我也要'), 'LINK_FORBIDDEN'); await say(a, open_, '這裡先唯讀'); await a.call('chan_save', g, open_, J({ over: [] })); await say(c, open_, '可以了')
  await fails(c.call('chan_drop', g, open_), 'LINK_FORBIDDEN'); await fails(a.call('chan_save', g, null, J({ chan: 'text', name: '日常' })), 'LINK_ALREADY')
  // 加入、離開跟著主群走
  await a.call('invite', g, [d.id]); assert.deepEqual((await d.call('room', g)).chans.map((x) => x.name), ['日常']); assert.deepEqual(await texts(d, open_), [], '新來的只看得到之後的')
  await a.call('role_give', g, d.id, ['admin']); assert.ok((await d.call('room', shut)).id); assert.deepEqual(await texts(d, shut), [])
  await a.call('role_give', g, d.id, []); await fails(d.call('room', shut), 'LINK_', '拿掉身分就看不到')
  await d.call('leave', g); assert.equal(await one('select count(*)::int v from public.warmth_link_members where user_id=$1 and room_id in ($2,$3,$4)', d.id, g, open_, shut), 0); await fails(d.call('messages', open_), 'LINK_')
  await a.call('invite', g, [d.id]); await d.call('leave', open_); assert.equal(await one('select count(*)::int v from public.warmth_link_members where user_id=$1 and room_id=any($2)', d.id, [g, open_]), 0, '從頻道裡退出＝退出整個群')
  await fails(a.call('invite', ab, [d.id]), 'LINK_BAD')
  // 頻道裡的訊息串：看不到頻道的人也看不到
  const th = await b.call('thread', (await say(b, shut, '細節在這裡談')).id); await say(b, th.id, '串裡的話'); await fails(c.call('messages', th.id), 'LINK_'); await fails(say(c, th.id, '？'), 'LINK_'); assert.deepEqual(await texts(a, th.id), ['串裡的話'])
  assert.equal(await one('select public.warmth_link__top_id($1) v', th.id), g); assert.deepEqual((await b.call('room', g)).chans.map((x) => x.name), ['日常', '管理室'], '訊息串不算頻道')
  // AI 同意：頻道不繼承主群的
  await a.call('ai_scope', g, 'digest', true); assert.equal((await one('select public.warmth_link__ai_lines($1,$2,$3) v', a.uid, open_, 'digest')).ok, false)
  ok('頻道：看不到的人連名字、訊息、列表都拿不到；唯讀；成員跟著主群進出；AI 同意不會跟過去')

  // ---------- 公告 ----------
  const n1 = id(); await a.call('notice_save', g, n1, J({ title: '週六集合', body: '兩點，東門', top: true, loud: true }))
  assert.equal((await c.call('room', g)).news.title, '週六集合'); assert.equal((await c.call('room', open_)).news.seen, false, '頻道裡也看得到')
  await c.call('notice_seen', n1); assert.equal((await c.call('room', g)).news.seen, true); assert.equal((await a.call('notices', g)).items[0].n, 2); assert.equal((await c.call('notices', g)).items[0].n, undefined)
  await fails(c.call('notice_save', g, id(), J({ title: 'x' })), 'LINK_FORBIDDEN'); assert.equal((await c.call('notice_drop', id())).gone, true); await fails(c.call('notice_drop', n1), 'LINK_FORBIDDEN'); await fails(z.call('notices', g), 'LINK_'); assert.equal((await z.call('notice_seen', n1)).ok, false)
  await a.call('room_update', g, J({ notice: '舊版寫的\n第二行' })); assert.equal((await b.call('room', g)).news.title, '舊版寫的'); assert.equal((await b.call('room', g)).notice, '舊版寫的\n第二行')
  await a.call('room_update', g, J({ notice: '' })); assert.equal((await b.call('room', g)).news, null)
  const other = (await a.call('group_create', '另一群', [b.id])).room; await fails(a.call('notice_save', other, n1, J({ title: '搬過來' })), 'LINK_NOT_FOUND')
  ok('公告：置頂、看過幾人只給管理者；新舊版 App 互通；別的群改不到')

  // ---------- 加入方式 ----------
  assert.equal((await b.call('group_get', g)).set.code, undefined, '邀請制沒有連結')
  let s = (await a.call('group_set', g, J({ enter: 'apply', questions: ['怎麼認識大家的？'], about: '週末一起出門' }))).set; const code = s.code; assert.match(code, /^[2-9A-HJ-NP-Z]{10}$/)
  await fails(z.call('join_look', 'AAAAAAAAAA'), 'LINK_NOT_FOUND')
  let look = await z.call('join_look', code.toLowerCase()); assert.deepEqual([look.name, look.state, look.questions.length, look.friends], ['週末小隊', 'open', 1, 1]); assert.ok(!('room' in look) && !('members' in look), '還沒進群，不給成員名單')
  await fails(z.call('join_apply', code, '嗨', []), 'LINK_BAD'); await z.call('join_apply', code, '小滿介紹的', ['小滿的朋友']); assert.equal((await z.call('join_look', code)).state, 'wait')
  await fails(z.call('messages', g), 'LINK_'); await fails(c.call('joins', g), 'LINK_FORBIDDEN'); assert.equal((await b.call('room', g)).waits, 1); assert.equal((await c.call('room', g)).waits, null)
  const j1 = (await b.call('joins', g)).items[0]; assert.equal(j1.answers[0].a, '小滿的朋友'); await fails(c.call('join_answer', j1.id, true), 'LINK_FORBIDDEN')
  await b.call('join_answer', j1.id, true); assert.equal((await z.call('room', g)).name, '週末小隊'); assert.deepEqual(await texts(z, g), []); assert.equal((await z.call('join_look', code)).state, 'in')
  await b.call('remove', g, z.id, true); await fails(z.call('join_apply', code, '', ['再一次']), 'LINK_FORBIDDEN'); await fails(b.call('invite', g, [z.id]), 'LINK_FORBIDDEN'); assert.equal((await b.call('bans', g)).bans.length, 1); await fails(c.call('bans', g), 'LINK_FORBIDDEN')
  await b.call('ban_off', g, z.id)
  await a.call('group_set', g, J({ enter: 'review' })); await b.call('role_give', g, c.id, []); await pal(c, z)
  assert.deepEqual(await c.call('invite', g, [z.id]), { added: 0, waiting: 1 }); const j2 = (await a.call('joins', g)).items.find((x) => x.state === 'wait'); assert.equal(j2.inviter.nickname, 'Kai'); await a.call('join_answer', j2.id, false); await fails(z.call('room', g), 'LINK_')
  const fresh = (await a.call('group_set', g, J({ code: 'new' }))).set.code; assert.notEqual(fresh, code); await fails(z.call('join_look', code), 'LINK_NOT_FOUND')
  await a.call('group_set', g, J({ enter: 'invite' })); await fails(z.call('join_look', fresh), 'LINK_NOT_FOUND', '改回邀請制，連結馬上失效')
  await db.query(`create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)`); await db.query(`insert into public.warmth_caps values ($1,'{"minor":true}')`, [z.uid])
  await a.call('group_set', other, J({ enter: 'apply' })); const kid = (await a.call('group_get', other)).set.code; assert.equal((await z.call('join_look', kid)).state, 'protected'); await fails(z.call('join_apply', kid), 'LINK_PROTECTED'); await db.query('delete from public.warmth_caps')
  ok('加入：申請制、管理審核、黑名單、換連結；沒進群的人看不到成員與訊息')

  // ---------- 入群須知 ----------
  await a.call('group_set', g, J({ enter: 'invite', rules: '不劇透，不催稿', rules_on: true, hello: '歡迎 {名字} 來到 {群名}' }))
  await say(c, g, '本來就在的人不用重新同意'); await pal(d, c).catch(() => 0)
  await c.call('invite', g, [d.id]); assert.equal((await d.call('room', g)).me.hush.why, 'rules'); assert.ok(J(await d.call('messages', g)).includes('歡迎 丁 來到 週末小隊'))
  await fails(say(d, g, '嗨'), 'LINK_FORBIDDEN'); await fails(say(d, open_, '嗨'), 'LINK_FORBIDDEN', '頻道也算'); await fails(d.call('mini_put', g, 'todo', 'task', id(), J({ title: 'x' })), 'LINK_FORBIDDEN'); await fails(d.call('guest_set', g, '角色', null, 'k'), 'LINK_FORBIDDEN')
  await d.call('rules_ok', g); await say(d, g, '嗨'); await a.call('group_set', g, J({ rules_again: true })); await fails(say(c, g, '再同意一次'), 'LINK_FORBIDDEN'); await say(a, g, '管理者不用'); await c.call('rules_ok', open_); await say(c, g, '好')
  await a.call('group_set', g, J({ rules_on: false })); await say(d, g, '關掉就都能說')
  ok('入群須知：沒同意不能發言、不能動小程式、不能帶角色；重新要求時大家都要再看一次')

  // ---------- 禁言與收回 ----------
  await b.call('mute', g, d.id, 30, '先冷靜'); assert.equal((await d.call('room', g)).me.hush.note, '先冷靜'); assert.equal((await b.call('room', g)).members.find((m) => m.id === d.id).hush.why, 'mute'); assert.equal((await c.call('room', g)).members.find((m) => m.id === d.id).hush, undefined, '別人看不到誰被禁言')
  for (const r of [g, open_]) await fails(say(d, r, '？'), 'LINK_FORBIDDEN')
  await fails(b.call('mute', g, a.id, 5, ''), 'LINK_FORBIDDEN'); await fails(b.call('mute', g, b.id, 5, ''), 'LINK_BAD')
  await d.call('leave', g); await a.call('invite', g, [d.id]); await fails(say(d, g, '退出再進來'), 'LINK_FORBIDDEN'); await b.call('mute', g, d.id, 0, ''); await say(d, g, '回來了')
  const m1 = await say(d, g, '說錯話'); await fails(c.call('wipe', m1.id), 'LINK_FORBIDDEN'); await b.call('wipe', m1.id); assert.ok(!(await texts(a, g)).includes('說錯話')); await fails(b.call('wipe', (await say(a, g, '群主的')).id), 'LINK_FORBIDDEN'); await fails(z.call('wipe', m1.id), 'LINK_')
  await fails(a.call('wipe', (await say(b, ab, '私聊')).id), 'LINK_BAD')
  const logs = (await b.call('group_log', g)).items; assert.ok(['mute', 'unmute', 'wipe', 'kick', 'role_new', 'chan_new'].every((w) => logs.some((l) => l.what === w) || logs.length === 40)); await fails(c.call('group_log', g), 'LINK_FORBIDDEN'); assert.ok(!J(logs).includes('說錯話'), '紀錄不留訊息內容')
  ok('禁言：退出再進來也還在；只能管比自己低的人；收回不留內容；都有紀錄')

  // ---------- 管家 ----------
  await a.call('group_set', g, J({ bot: { on: true, links: 'new', fresh: 1440, words: ['代購', '加 V'], hosts: ['https://www.Example.com/x'], flood: 10 } }))
  const age = () => db.query(`update public.warmth_link_messages set created_at = created_at - interval '5 minutes'`); await age()   // 測試傳得太快，會被當成洗版
  const w1 = await say(d, g, '找代 購嗎'); assert.ok(!(await texts(c, g)).some((x) => x.includes('代 購')), '中間加空白也擋得住')
  await say(d, g, '看 evil.xyz/abc'); assert.ok(!(await texts(c, g)).some((x) => x.includes('evil'))); await say(d, g, '看 https://a.example.com/1'); assert.ok((await texts(c, g)).some((x) => x.includes('a.example.com')))
  for (const [t, want] of [['看evil.xyz看看', 'link'], ['點https://evil.xyz。', 'link'], ['看a.example.com看', null], ['看v1.2看', null]])   // 貼在中文字旁邊也要認得（正式站的文字規則把中文當成同一個字）
    assert.equal((await db.query('select public.warmth_link__bot_catch($1, true, $2) v', [J({ on: true, links: 'new', words: [], hosts: ['example.com'] }), t])).rows[0].v, want, t)
  await say(a, g, '群主可以貼 evil.xyz'); assert.ok((await texts(c, g)).some((x) => x.includes('evil')))
  await say(d, g, 'v1.2 版本 3.5 分'); assert.ok((await texts(c, g)).some((x) => x.includes('v1.2')), '數字不當連結'); assert.ok(w1.id)
  await db.query(`update public.warmth_link_members set joined_at = now() - interval '3 days' where user_id=$1`, [d.id]); await age(); await say(d, g, '老成員貼 evil.xyz'); assert.ok((await texts(c, g)).some((x) => x.includes('老成員')))
  for (let i = 0; i < 4; i++) await say(d, g, '+1'); await fails(say(d, g, '+1'), 'LINK_FORBIDDEN', '洗版'); const h = (await d.call('room', g)).me.hush; assert.equal(h.auto, true)
  assert.ok((await b.call('group_log', g)).items.some((l) => l.what === 'mute' && !l.actor)); await a.call('mute', g, d.id, 0, '')
  const tame = (await say(d, g, '普通')).id; await fails(d.call('manage', tame, 'edit', '其實是代購'), 'LINK_FORBIDDEN', '改成違規的字'); await d.call('manage', tame, 'edit', '很普通')
  const t2 = (await d.call('thread', tame)).id; await age(); await say(d, t2, '串裡也找代購'); assert.deepEqual(await texts(c, t2), [])
  assert.equal((await c.call('group_get', g)).set.bot, undefined, '關鍵字只有管理者看得到')
  await a.call('group_set', g, J({ bot: { on: false } })); ok('管家：關鍵字、新成員連結、白名單、洗版自動禁言；改訊息也擋；管理者不受限')

  // ---------- 論壇 ----------
  const fo = (await a.call('chan_save', g, null, J({ chan: 'forum', name: '討論區', tags: ['劇情', '考據'] }))).id, t1 = id(), y1 = id()
  await fails(say(c, fo, '不能在論壇聊天'), 'LINK_BAD'); await c.call('forum_save', fo, t1, J({ title: '第三集那封信', body: '到底是誰寫的', tag: '劇情' }))
  assert.equal((await b.call('room', g)).chans.find((x) => x.id === fo).unread, 1); assert.equal((await b.call('forum', fo)).items[0].new, true); await b.call('forum_get', t1); assert.equal((await b.call('forum', fo)).items[0].new, undefined)
  await b.call('forum_say', t1, y1, '我猜是姊姊', [], null); await b.call('forum_say', t1, y1, '我猜是姊姊（改）', [], null); let ft = await c.call('forum_get', t1); assert.deepEqual([ft.topic.n, ft.replies.items.length, ft.replies.items[0].body], [1, 1, '我猜是姊姊（改）'])
  await fails(d.call('forum_save', fo, t1, J({ title: '改你的' })), 'LINK_FORBIDDEN'); await fails(d.call('forum_drop', t1), 'LINK_FORBIDDEN'); await fails(d.call('forum_unsay', y1), 'LINK_FORBIDDEN'); await fails(d.call('forum_set', t1, J({ top: true })), 'LINK_FORBIDDEN')
  await c.call('forum_set', t1, J({ done: true })); await a.call('forum_set', t1, J({ shut: true, top: true })); await fails(d.call('forum_say', t1, id(), '晚了', [], null), 'LINK_FORBIDDEN')
  await fails(z.call('forum', fo), 'LINK_'); await fails(z.call('forum_get', t1), 'LINK_NOT_FOUND'); assert.equal((await z.call('forum_drop', t1)).gone, true); assert.ok((await a.call('forum_get', t1)).topic)
  assert.equal((await a.call('forum', fo, null, '考據')).items.length, 0); assert.equal((await a.call('forum', fo, null, '', '那封信')).items.length, 1)
  await b.call('block', c.id); assert.equal((await b.call('forum', fo)).items.length, 0); await fails(b.call('forum_get', t1), 'LINK_NOT_FOUND'); await b.call('unblock', c.id)
  for (let i = 0; i < 35; i++) await db.query(`insert into public.warmth_group_topics(id,room_id,author,title,last_by,last_at) values ($1,$2,$3,$4,$3,now() - make_interval(mins => $5))`, [id(), fo, a.id, '第 ' + i + ' 題', i + 5])
  const p1 = await a.call('forum', fo); assert.equal(p1.more, true); const p2 = await a.call('forum', fo, p1.items.at(-1).last_at); assert.equal(p1.items.length + p2.items.length, 36); assert.equal(new Set([...p1.items, ...p2.items].map((x) => x.id)).size, 36)
  await a.call('forum_drop', t1); assert.equal(await one('select count(*)::int v from public.warmth_group_replies'), 0)
  ok('論壇：主題、回覆、分類、搜尋、分頁；已解決與鎖定；別人的改不了，封鎖的人看不到')

  // ---------- 語音 ----------
  const vo = (await a.call('chan_save', g, null, J({ chan: 'voice', name: '客廳' }))).id, s1 = id(), s2 = id()
  await a.call('room_voice', vo, 'enter', s1); const v = await b.call('room_voice', vo, 'enter', s2); assert.deepEqual(v.peers.map((x) => x.id), [s1]); assert.deepEqual((await c.call('room', g)).chans.find((x) => x.id === vo).live, [a.id, b.id])
  await b.call('room_voice', vo, 'signal', s2, 0, s1, J({ type: 'offer', sdp: 'v=0 x' })); assert.equal((await a.call('room_voice', vo, 'sync', s1)).pending[0].from, s2); await fails(z.call('room_voice', vo, 'enter', id()), 'LINK_'); await fails(b.call('room_voice', vo, 'signal', s1, 0, s2, J({ type: 'offer', sdp: 'v=0' })), 'LINK_GONE', '冒用別人的連線')
  await a.call('mute', g, b.id, 5, ''); assert.deepEqual((await c.call('room', g)).chans.find((x) => x.id === vo).live, [a.id], '禁言就請出語音'); await fails(b.call('room_voice', vo, 'enter', id()), 'LINK_FORBIDDEN'); await a.call('mute', g, b.id, 0, ''); await a.call('room_voice', vo, 'leave', s1)
  ok('語音頻道：看得到誰在裡面；只有成員連得進去；被禁言就斷線')

  // ---------- 小程式屬於主群 ----------
  const w = id(); await c.call('mini_put', open_, 'works', 'work', w, J({ title: '海報', body: '畫了三天' })); assert.equal((await a.call('mini', g, 'works')).items[0].id, w)
  await fails(d.call('mini_put', g, 'works', 'work', w, J({ title: '改你的' }), 1), 'LINK_FORBIDDEN'); await fails(z.call('mini', g, 'works'), 'LINK_')
  ok('工坊：頻道裡放的作品屬於整個群；只有本人和管理者改得了')

  // ---------- 三人小群 ----------
  const tr = (await a.call('trio', b.id, '沈硯', null, 'char:1')).room; info = await b.call('room', tr); assert.equal(info.trio, true); assert.equal(info.guests[0].name, '沈硯'); assert.equal(info.members.length, 2)
  await say(b, tr, '還沒同意之前說的'); assert.ok(!(await a.call('rooms')).rooms.find((r) => r.id === ab).ai, '原本的私聊不動'); await fails(z.call('trio', a.id, '沈硯'), 'LINK_'); await fails(a.call('trio', b.id, ''), 'LINK_BAD')
  ok('三人小群：另外開一個群，帶一個角色進去；原本的私聊沒有 AI')

  // ---------- 匯出 ----------
  const ex = await one('select public.warmth_link__export_groups($1) v', a.id); assert.ok(ex.groups.length && ex.news.length && ex.topics.length && !J(ex).includes('我猜是姊姊'))

  // ---------- 封鎖群裡的人：看得到哪幾則，核對變動時給的也是那幾則（少給一則，畫面會當成他收回了） ----------
  { const k = (await a.call('group_create', '封鎖的對照', [b.id, c.id])).room; await say(b, k, '早'); await say(a, k, '晚上要不要一起看'); await a.call('room_update', k, J({ name: '改過的群名' }))
    const both = async () => { const seen = (await b.call('messages', k)).messages.map((m) => m.id), all = (await db.query('select id from warmth_link_messages where room_id=$1', [k])).rows.map((x) => Number(x.id)); return [seen, Object.keys(await b.call('changes', k, all)).map(Number).sort((x, y) => x - y), all.length] }
    let [seen, got, all] = await both(); assert.deepEqual(got, seen); assert.equal(seen.length, all)
    await b.call('block', a.id); [seen, got, all] = await both(); assert.deepEqual(got, seen); assert.equal(seen.length, all - 1, '只少他說的那一句；改群名那一行還在'); }

  // ---------- 手上有的頭像不再傳：每張都附短碼，短碼一樣就不送；換了的那一張才送 ----------
  { const pic = (n) => 'data:image/webp;base64,' + Buffer.from(String(n).repeat(60)).toString('base64')
    const [a, b, c] = await Promise.all(['甲', '乙', '丙'].map((n) => person(n))), ab = await pal(a, b); await pal(a, c)
    await a.call('profile_set', null, pic('a')); await c.call('profile_set', null, pic('c'))
    const k = (await a.call('group_create', '頭像的對照', [b.id, c.id])).room; await a.call('room_update', k, J({ avatar: pic('群') })); await a.call('guest_set', k, '沈硯', pic('沈'), 'char:7')
    const ch = (await a.call('chan_save', k, null, J({ chan: 'text', name: '日常' }))).id
    const all = (r) => [[r.id, r], ...r.members.map((m) => [m.id, m]), ...r.guests.map((x) => [`g:${x.owner}:${x.key}`, x]), ...(r.main ? [[r.main.id, r.main]] : []), ...(r.peer ? [[r.peer.id, r.peer]] : [])]
    const known = (r) => J(Object.fromEntries(all(r).map(([i, x]) => [i, x.face])))
    const fill = (r, from) => { const have = new Map(all(from)); for (const [i, x] of all(r)) if (!x.avatar && have.get(i)?.face === x.face) x.avatar = have.get(i).avatar; return r }
    for (const [p, room, name] of [[b, k, '群'], [b, ch, '頻道'], [b, ab, '私聊']]) {
      const full = await p.call('room', room), lean = await p.call('room', room, known(full))
      assert.ok(all(full).every(([, x]) => /^[0-9a-f]{10}$/.test(x.face)), name + '：每一張都有短碼'); assert.ok(J(full).includes('data:image')); assert.ok(!J(lean).includes('data:image'), name + '：都有了就一張都不送')
      assert.deepEqual(fill(lean, full), full, name + '：補回去跟原來一樣')
      assert.deepEqual(await p.call('room', room, J({ [a.id]: 'ffffffffff', [z.id]: null })), full, name + '：短碼對不上就照送')
    }
    const before = await b.call('room', k); await c.call('profile_set', null, pic('新')); const after = await b.call('room', k, known(before))
    assert.deepEqual(all(after).filter(([, x]) => x.avatar).map(([i]) => i), [c.id], '只送換過的那一張'); assert.equal(after.members.find((m) => m.id === c.id).avatar, pic('新'))
    const set = await b.call('group_get', k, known(after)); assert.ok(!J(set).includes('data:image') && set.members.length === 3, '群資料頁也一樣')
    assert.equal(await one('select face v from public.warmth_link_profiles where id=$1', a.id), after.members.find((m) => m.id === a.id).face, '跟聊天列表、好友清單用同一套短碼')
    ok('手上有的頭像不再傳：群、頻道、私聊、角色都一樣；換過的那一張才送') }

  // ---------- 群主離開、解散 ----------
  await a.call('leave', g); info = await b.call('room', g); assert.equal(info.owner, b.id, '管理員先接'); assert.equal((await b.call('room', open_)).owner, b.id)
  await db.query('delete from public.warmth_link_profiles where id=$1', [b.id]); info = await c.call('room', g); assert.equal(info.owner, d.id, '沒有管理員就給最早加入的'); await d.call('leave', g); await c.call('leave', g)
  assert.equal(await one('select count(*)::int v from public.warmth_link_rooms where id=$1 or parent=$1', g), 0); assert.equal(await one('select count(*)::int v from public.warmth_group_log where room_id=$1', g), 0)
  ok('群主離開或註銷：管理員接手；沒人了就整個清掉')

  assert.deepEqual((await db.query(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)).rows, [])
  assert.deepEqual((await db.query(`select c.relname from pg_class c where c.relnamespace='public'::regnamespace and c.relname like 'warmth\\_group%' and c.relkind='r' and (not c.relrowsecurity or has_table_privilege('authenticated',c.oid,'select'))`)).rows, [])
  ok('匯出只有自己寫的；內部函式與表格瀏覽器碰不到')
})
