// 掃碼、邀請、狀態、隱私、檢舉背後的資料庫規則：陌生人做得到什麼由開關決定，檢舉記得準、藏得準。
// 只用本機的臨時 PostgreSQL，不連網。
import { strict as assert } from 'node:assert'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270326_warmth_link_reach.sql', async ({ db, person, session, load }) => {
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const rows = async (sql, ...v) => (await db.query(sql, v)).rows
  const one = async (sql, ...v) => Object.values((await rows(sql, ...v))[0] ?? {})[0]
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    return p
  }
  const look = (p, key, by = 'auto') => p.rpc('lookup', { p_by: by, p_key: String(key) })
  const apply = (p, t, note = '', opts = {}) => p.rpc('apply', { p_user: t.id, p_note: note, p_opts: opts })
  const set = (p, o) => p.rpc('privacy', { p_options: o })
  const pal = async (x, y) => { await look(x, y.code, 'code'); await apply(x, y); return (await y.rpc('respond', { p_id: (await y.rpc('requests')).incoming.find((r) => r.from.id === x.id).id, p_accept: true })).room }
  const minor = (p) => db.query(`insert into public.warmth_caps values ($1, '{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, [p.uid])

  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), s = await join('路人')
  await db.query('update auth.users set phone = $2 where id = $1', [a.uid, '886912345678'])

  // ---------- 加我的方式：關掉之後陌生人就真的找不到 ----------
  let p = await a.rpc('privacy')
  assert.equal(p.auto, false); assert.equal(p.phone, false); assert.equal(p.tel, '678'); assert.equal((await b.rpc('privacy')).tel, null)
  for (const [k, key] of [['handle', a.handle], ['uid', (await a.rpc('hello')).uid]]) {
    assert.equal((await look(s, key)).person?.id, a.id, k)
    assert.equal((await set(a, { [k]: false }))[k], false); assert.equal((await look(s, key)).found, false, k + ' 關掉')
    await set(a, { [k]: true })
  }
  assert.equal(p.searchable, false, '暱稱搜尋預設關'); assert.equal((await s.rpc('search', { p_query: '藍瀨' })).length, 0); await set(a, { searchable: true }); assert.equal((await s.rpc('search', { p_query: '藍瀨' })).length, 1)
  assert.deepEqual((await s.rpc('phones', { p_phones: ['+886 912-345-678'] })).people, []); await set(a, { phone: true })
  assert.equal((await s.rpc('phones', { p_phones: ['+886 912-345-678', '0912345678'] })).people[0].person.id, a.id)
  await set(a, { requests: false }); assert.equal((await look(s, a.code, 'code')).found, false); assert.equal((await apply(s, a)).state, 'not_found', '整個關掉之後，剛才找到過的也不能加')
  await set(a, { requests: true })
  const t1 = await join('路人乙'), t2 = await join('路人丙'); await look(t1, a.code, 'code'); await look(t2, a.code, 'code')
  assert.equal((await apply(t1, a, '嗨', { talk: true })).state, 'pending_out'); await set(a, { strangers: false }); await fails(apply(t2, a, '嗨', { talk: true }), 'LINK_FORBIDDEN'); await set(a, { strangers: true })
  await fails(set(a, { presence: 'away' }), 'LINK_BAD')
  ok('隱私開關真的改變陌生人做得到的事；手機號碼只回最後三碼給本人')

  // ---------- 直接通過 ----------
  assert.equal((await set(a, { auto: true })).auto, true)
  await look(c, a.code, 'code'); let r = await apply(c, a, '', { remark: '海邊' })
  assert.equal(r.state, 'friend'); assert.ok(r.room)
  let cs = await c.rpc('contacts'); assert.equal(cs.friends[0].remark, '海邊'); assert.equal(cs.friends[0].source.by, 'code'); assert.equal(cs.friends[0].source.out, true)
  assert.equal((await a.rpc('contacts')).friends[0].source.out, false); assert.deepEqual((await a.rpc('requests')).incoming.filter((x) => x.from.id === c.id), [])
  const d = await join('小葵'), e = await join('Mio'), f = await join('Ken')
  await a.rpc('ask', { p_question: '我們在哪裡認識的', p_answer: '漫展' })
  await look(d, a.code, 'code')
  assert.deepEqual(await apply(d, a), { state: 'ask', question: '我們在哪裡認識的' })
  assert.equal((await apply(d, a, '', { answer: '網路上' })).state, 'wrong'); assert.equal((await apply(d, a, '', { answer: ' 漫展！' })).state, 'friend', '答對就直接通過')
  await a.rpc('ask', { p_question: '你喜歡哪一部', p_answer: '' })
  await look(e, a.code, 'code'); assert.equal((await apply(e, a, '', { answer: '葬送的芙莉蓮' })).state, 'pending_out', '沒有標準答案的，要本人看過')
  let inv = await a.rpc('invite_new', { p_opts: { title: '社團', uses: 3, hours: 24 } })
  await look(f, inv.code, 'invite'); assert.equal((await apply(f, a)).state, 'pending_out', '設了問題，用邀請來的跳過問題但要本人確認')
  await a.rpc('ask', { p_question: '' })
  // 婉拒過的人，在期限內再按也不會自動通過
  await set(a, { auto: false }); const g = await join('阿哲'); await look(g, a.code, 'code'); await apply(g, a)
  await a.rpc('respond', { p_id: (await a.rpc('requests')).incoming.find((x) => x.from.id === g.id).id, p_accept: false })
  await set(a, { auto: true }); assert.equal((await apply(g, a)).state, 'pending_out')
  const kid = await join('小光'); await minor(kid)
  assert.equal((await set(kid, { auto: true, strangers: true, handle: true })).auto, false); await look(s, kid.code, 'code'); assert.equal((await apply(s, kid)).state, 'pending_out', '受保護帳號一定要自己確認')
  await set(a, { auto: false })
  ok('直接通過：預設關、答對才過、開放題與邀請仍要確認、婉拒過的不算、受保護帳號不能開')

  // ---------- 狀態給誰看 ----------
  const ab = await pal(b, a); assert.ok(ab)
  const tag = (await a.rpc('tag_save', { p_name: '同好', p_members: [b.id] })).id
  const seen = async (who) => (await who.rpc('contacts')).friends.find((x) => x.id === a.id)?.mood ?? null
  const mood = (o) => a.rpc('mood', { p_mood: { key: 'custom', text: '窩著看海', icon: 'waves', minutes: 60, ...o } })
  r = await mood({}); assert.equal(r.icon, 'waves'); assert.equal(r.who, undefined); assert.equal((await seen(b)).text, '窩著看海'); assert.ok(await seen(c))
  r = await mood({ who: 'tags', tags: [tag, 'x', '--------------------------------------'.slice(0, 36)], people: [] })
  assert.deepEqual([r.who, r.tags], ['tags', [tag]]); assert.equal(await seen(c), null)
  const m = await seen(b); assert.equal(m.text, '窩著看海'); assert.deepEqual([m.who, m.tags, m.people], [undefined, undefined, undefined], '看得到的人不會知道自己是被挑出來的')
  assert.equal((await a.rpc('hello')).mood.who, 'tags')
  await mood({ who: 'except', tags: [tag] }); assert.equal(await seen(b), null); assert.ok(await seen(c))
  await mood({ who: 'tags', people: [c.id] }); assert.equal(await seen(b), null); assert.ok(await seen(c))
  await mood({ who: 'me' }); assert.equal(await seen(b), null); assert.equal(await seen(c), null); assert.equal((await a.rpc('hello')).mood.text, '窩著看海')
  await fails(mood({ who: 'all' }), 'LINK_BAD'); assert.equal((await mood({ icon: '<img src=x>' })).icon, undefined)
  await db.query(`update public.warmth_link_profiles set mood = mood || jsonb_build_object('until', now() - interval '1 second') where id = $1`, [a.id]); assert.equal(await seen(b), null)
  await a.rpc('mood', { p_mood: null }); assert.equal(await seen(b), null)
  ok('狀態可以只給標籤、不給某些人、只有自己；別人拿到的資料看不出名單；時間到就沒了')

  // ---------- 邀請：停用與復原 ----------
  const h = await join('後來的人'), code = (await a.rpc('invite_new', { p_opts: { title: '讀書會', uses: 2, hours: 5 } })).code
  assert.match(code, /^[2-9A-HJ-NP-Z]{10}$/)
  const row = async (p2, c2) => (await p2.rpc('invites')).invites.find((x) => x.code === c2)
  const was = (await row(a, code)).expires; assert.equal((await look(h, code, 'invite')).found, true)
  await b.rpc('invite_drop', { p_code: code }); assert.equal((await row(a, code)).live, true, '別人停不掉我的邀請')
  await a.rpc('invite_drop', { p_code: code }); assert.deepEqual([(await row(a, code)).live, (await row(a, code)).stopped, (await row(a, code)).back], [false, true, true])
  assert.deepEqual(await look(h, code, 'invite'), { found: false, why: 'gone' }); assert.equal((await apply(h, a)).state, 'pending_out', '看過名片了，照一般申請走')
  await b.rpc('invite_drop', { p_code: code, p_back: true }); assert.equal((await row(a, code)).live, false)
  await a.rpc('invite_drop', { p_code: code, p_back: true }); assert.deepEqual([(await row(a, code)).live, (await row(a, code)).expires], [true, was], '復原之後期限不變')
  const i2 = await join('同學甲'), i3 = await join('同學乙'), i4 = await join('同學丙')
  for (const x of [i2, i3]) { assert.equal((await look(x, code, 'invite')).found, true); assert.equal((await apply(x, a)).state, 'pending_out') }
  assert.deepEqual([(await row(a, code)).used, (await row(a, code)).live], [2, false]); assert.deepEqual(await look(i4, code, 'invite'), { found: false, why: 'gone' }, '次數用完')
  const old = (await a.rpc('invite_new', { p_opts: { hours: 1 } })).code; await db.query('update public.warmth_link_invites set expires_at = now() where code = $1', [old])
  assert.deepEqual(await look(i4, old, 'invite'), { found: false, why: 'gone' }, '過期'); await a.rpc('invite_drop', { p_code: old, p_back: true }); assert.deepEqual([(await row(a, old)).live, (await row(a, old)).back], [false, false], '自然過期的不能復原')
  await a.rpc('invite_drop', { p_code: old }); assert.equal(await row(a, old), undefined, '失效的再刪一次才拿掉')
  const auto = (await a.rpc('invite_new', { p_opts: { auto: true, hours: 2 } })).code
  await look(i4, auto, 'invite'); assert.equal((await apply(i4, a)).state, 'friend'); assert.equal((await look(h, auto, 'invite')).found, false)
  await fails(kid.rpc('invite_new', { p_opts: { auto: true, hours: 2 } }), 'LINK_SAFETY')
  ok('邀請：停用馬上失效、可以復原、別人動不了；用完與過期都打不開；免審核一次就失效')

  // ---------- 封鎖 ----------
  const x = await join('騷擾帳號'), y = await join('不認識')
  await fails(a.rpc('block', { p_user: y.id }), 'LINK_NOT_FOUND')
  await look(a, x.code, 'code'); assert.equal((await a.rpc('block', { p_user: x.id })).blocked, true, '自己找到過的人可以封鎖'); assert.equal((await look(x, a.code, 'code')).found, false)
  await db.query('delete from public.warmth_link_looks'); assert.equal((await a.rpc('unblock', { p_user: x.id })).unblocked, true)
  assert.equal((await a.rpc('block', { p_user: x.id })).blocked, true, '解除之後可以馬上復原')
  await a.rpc('unblock', { p_user: x.id }); await db.query(`update public.warmth_link_rate set at = now() - interval '25 hours' where what like 'unblock:%'`); await fails(a.rpc('block', { p_user: x.id }), 'LINK_NOT_FOUND')
  await pal(x, a); await a.rpc('block', { p_user: x.id }); assert.equal((await a.rpc('contacts')).friends.some((q) => q.id === x.id), false); await a.rpc('unblock', { p_user: x.id })
  assert.equal((await a.rpc('contacts')).friends.some((q) => q.id === x.id), false, '解除封鎖不會變回好友')
  ok('封鎖只限有過交集的人，解除按錯了可以接回去')

  // ---------- 檢舉 ----------
  const report = (who, kind, ref, reason = '騷擾', note = '') => who.rpc('report_item', { p_kind: kind, p_ref: String(ref), p_reason: reason, p_note: note })
  const saved = async (who, kind) => rows('select * from public.warmth_link_reports where reporter = $1 and kind = $2 order by id', who.id, kind)
  await fails(report(s, 'user', y.id), 'LINK_NOT_FOUND'); await fails(report(s, 'user', 'abc'), 'LINK_NOT_FOUND')
  await look(s, y.code, 'code'); r = await report(s, 'user', y.id, '詐騙', '  說要我先匯款  '); assert.deepEqual(r, { count: 1, hidden: false })
  let [z] = await saved(s, 'user'); assert.deepEqual([z.target, z.reason, z.note, z.evidence.name], [y.id, '詐騙', '說要我先匯款', '不認識'])
  await db.query('delete from public.warmth_link_looks where viewer = $1', [s.id]); assert.equal((await s.rpc('block', { p_user: y.id })).blocked, true, '檢舉完可以馬上封鎖')
  await fails(report(s, 'user', s.id), 'LINK_BAD'); await fails(report(s, 'user', y.id, '不喜歡'), 'LINK_BAD')

  const say = (who, text) => who.rpc('send', { p_room: ab, p_kind: 'text', p_body: text })
  const ids = []; for (let i = 1; i <= 7; i++) ids.push((await say(i % 2 ? a : b, '第' + i + '句')).message?.id ?? (await one('select max(id) from public.warmth_link_messages where room_id = $1', ab)))
  const bad = Number(ids[5]); await a.rpc('recall', { p_id: Number(ids[3]) }).catch(() => b.rpc('recall', { p_id: Number(ids[3]) }))
  await report(a, 'message', bad); [z] = await saved(a, 'message'); assert.deepEqual([z.ref, z.target, z.evidence.lines.map((l) => l.text)], [String(bad), b.id, ['第6句']])
  await report(a, 'message', bad + '+5', '兒少安全'); let all = await saved(a, 'message'); assert.equal(all.length, 1, '同一則再檢舉只更新原本那一筆')
  assert.equal(all[0].reason, '兒少安全'); assert.deepEqual(all[0].evidence.again.lines.map((l) => l.text), ['你們已經是聯機好友了，打個招呼吧', '第1句', '第2句', '第3句', '第5句', '第6句'].slice(1), '前五則不含系統訊息與收回的')
  await fails(report(c, 'message', bad), 'LINK_NOT_FOUND'); await fails(report(a, 'message', bad + '+50'), 'LINK_NOT_FOUND'); await fails(report(a, 'message', 'x'), 'LINK_NOT_FOUND'); await fails(report(a, 'message', ids[0]), 'LINK_BAD')
  const long = (await say(b, '很長'.repeat(900))) && await one('select max(id) from public.warmth_link_messages where room_id = $1', ab)
  for (let i = 0; i < 5; i++) await say(b, '「' + '字'.repeat(1200) + '」')
  const last = await one('select max(id) from public.warmth_link_messages where room_id = $1', ab); await report(a, 'message', last + '+5')
  z = (await saved(a, 'message')).at(-1); assert.equal(z.evidence.lines.length, 6); assert.ok(z.evidence.lines.every((l) => l.text.length <= 500)); assert.ok(long < last)
  await fails(report(b, 'message', last), 'LINK_BAD')
  ok('檢舉帳號與訊息：看不到的不能檢舉、同一則只有一筆、前後文五則、每則最多 500 字')

  // ---------- 讓對方知道我讀了 ----------
  const [m1, m2] = [t1, t2], dm = await pal(m1, m2), sent = (await m2.rpc('send', { p_room: dm, p_kind: 'text', p_body: '到了嗎', p_client_id: 'receipt-1', p_meta: {} })).id
  const marks = async () => { const q = await m2.rpc('messages', { p_room: dm }); return [Number(q.seen) >= Number(sent), Number(q.delivered) >= Number(sent)] }
  assert.deepEqual(await marks(), [false, false]); await m1.rpc('read', { p_room: dm }); assert.deepEqual(await marks(), [true, true])
  await set(m1, { receipts: false }); assert.deepEqual(await marks(), [false, true], '關掉之後只看得到已送達'); assert.equal(Number((await m1.rpc('messages', { p_room: dm })).read) >= Number(sent), true, '自己的已讀不受影響')
  await set(m1, { receipts: true }); assert.deepEqual(await marks(), [true, true])
  ok('讓對方知道我讀了：關掉就只剩已送達，打開又看得到')

  // ---------- 公開內容：三個人檢舉先藏起來 ----------
  await db.query(`create table public.stub_posts(id text primary key, owner uuid, body text, hidden boolean not null default false);
    create function public.warmth_link__evidence_stub(p_me uuid, p_ref text) returns jsonb language plpgsql security definer set search_path = '' as $f$
    declare q public.stub_posts; begin select * into q from public.stub_posts where id = p_ref; if q.id is null then raise exception 'LINK_NOT_FOUND: 找不到'; end if;
      return jsonb_build_object('target', q.owner, 'evidence', jsonb_build_object('text', q.body)); end $f$;
    create function public.warmth_link__hide_stub(p_ref text) returns void language sql security definer set search_path = '' as $f$ update public.stub_posts set hidden = true where id = p_ref $f$;
    create function public.warmth_link__evidence_plain(p_me uuid, p_ref text) returns jsonb language sql security definer set search_path = '' as $f$ select jsonb_build_object('target', null, 'evidence', jsonb_build_object('text', repeat('長', 5000))) $f$;`)
  await db.query('insert into public.stub_posts(id, owner, body) values ($1, $2, $3)', ['p1', a.id, '原本的內容'])
  const hidden = () => one(`select hidden from public.stub_posts where id = 'p1'`)
  assert.deepEqual(await report(b, 'stub', 'p1'), { count: 1, hidden: false }); assert.deepEqual(await report(b, 'stub', 'p1', '其他', '改個原因'), { count: 1, hidden: false }, '同一個人再按不會多算')
  await db.query(`update public.stub_posts set body = '改掉了' where id = 'p1'`); await report(b, 'stub', 'p1', '不當內容')
  z = (await saved(b, 'stub'))[0]; assert.deepEqual([z.evidence.text, z.evidence.again.text], ['原本的內容', '改掉了'], '事後改掉也查得到')
  await db.query('delete from public.warmth_link_rate'); const both = await Promise.all([report(c, 'stub', 'p1'), report(d, 'stub', 'p1')])
  assert.deepEqual(both.map((q) => q.count).sort(), [2, 3]); assert.equal(both.filter((q) => q.hidden).length, 1); assert.equal(await hidden(), true)
  await db.query(`update public.warmth_link_reports set state = 'kept' where kind = 'stub'; update public.stub_posts set hidden = false`)
  assert.deepEqual(await report(e, 'stub', 'p1'), { count: 1, hidden: false }, '看過沒問題之後重新計算'); assert.equal(await hidden(), false)
  assert.equal((await report(b, 'plain', 'x')).hidden, false, '沒有隱藏函式的種類只記錄'); assert.ok((await saved(b, 'plain'))[0].evidence.text.length <= 1800)
  for (const k of ['nothing', 'user(uuid', 'Stub', '', 'a']) await fails(report(b, k, 'p1'), 'LINK_BAD'); await fails(report(b, 'stub', 'x'.repeat(81)), 'LINK_NOT_FOUND')
  await db.query('delete from public.warmth_link_rate'); await db.query(`insert into public.stub_posts(id, owner, body) select 'n' || i, $1, '' from generate_series(1, 12) i`, [a.id])
  for (let i = 1; i <= 10; i++) await report(f, 'stub', 'n' + i); await fails(report(f, 'stub', 'n11'), 'LINK_RATE')
  await fails(b.call('_evidence_user', a.id, y.id), 'permission denied')
  ok('公開內容三個不同的人檢舉就先藏；同時送也數得對；看過沒問題會重新算；一天最多十次')
})
