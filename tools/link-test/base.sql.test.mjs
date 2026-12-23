// 社交功能共用的底子：設定同步、個人媒體、推播、檢舉、AI 讀取授權。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270404_warmth_link_base.sql', async ({ db, person, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b); await pal(a, c)

  // ---------- 設定 ----------
  await a.call('pref_set', 'draft:' + ab, JSON.stringify({ text: '晚點說' }))
  assert.deepEqual((await a.call('prefs', 'draft:'))['draft:' + ab].v, { text: '晚點說' })
  assert.deepEqual(await b.call('prefs', ''), {})
  const late = await a.call('pref_set', 'draft:' + ab, JSON.stringify({ text: '舊的' }), new Date(Date.now() - 60000))
  assert.equal(late.newer, true); assert.equal(late.v.text, '晚點說')
  await a.call('pref_set', 'draft:' + ab, null); assert.deepEqual(await a.call('prefs', 'draft:'), {})
  await fails(a.call('pref_set', 'BAD KEY', '1'), 'LINK_BAD')
  await fails(a.call('pref_set', 'big', JSON.stringify('x'.repeat(33000))), 'LINK_TOO_BIG')
  ok('設定跟著帳號走，舊的裝置不會蓋掉新的，別人看不到')

  // ---------- 媒體 ----------
  const img = 'data:image/png;base64,' + Buffer.from('hello').toString('base64'), m = id(), v = id()
  assert.equal((await a.call('media_put', m, img, '{"name":"海.png","w":20,"h":10}')).ready, true)
  assert.equal((await a.call('media_put', m, img, '{"name":"海.png","w":20,"h":10}')).have, 1, '重送不會變兩份')
  assert.equal((await b.call('media', m)).data, img)
  const part = (t) => 'data:video/mp4;base64,' + Buffer.from(t).toString('base64')
  assert.equal((await a.call('media_put', v, part('one'), '{"part":0,"of":2}')).ready, false)
  await fails(b.call('media', v), 'LINK_NOT_FOUND')
  assert.equal((await a.call('media_put', v, part('two'), '{"part":1,"of":2}')).ready, true)
  assert.equal(Buffer.from((await b.call('media', v, 1)).data.split(',')[1], 'base64').toString(), 'two')
  await fails(b.call('media_put', m, img), 'LINK_BAD')
  await fails(a.call('media_put', id(), 'data:image/svg+xml;base64,PGI+'), 'LINK_BAD')
  await fails(a.call('media_put', id(), 'data:text/html;base64,PGI+'), 'LINK_BAD')
  await fails(a.call('media_put', id(), img, '{"part":0,"of":9}'), 'LINK_TOO_BIG')
  assert.equal((await b.call('media_drop', [m])).gone, 0, '別人的刪不掉')
  assert.deepEqual(await one('select public.warmth_link__media_use($1,$2,$3) v', a.id, 'moment:1', [m, id()]), [m])
  assert.deepEqual(await one('select public.warmth_link__media_use($1,$2,$3) v', b.id, 'moment:2', [m]), [], '不能拿別人的檔案當自己的')
  await db.query(`update warmth_link_media set at = now() - interval '3 days'`)
  await one('select public.warmth_link__base_sweep() v')
  assert.deepEqual((await a.call('media_mine')).files.map((x) => x.id), [m])
  const d = await person('小白'); assert.equal((await d.call('media', m)).data, img)
  await pal(a, d); await d.call('block', a.id); assert.equal((await d.call('media', m)).data, img, '自己封鎖別人不會讓圖不見：不然試一下就知道另一個身分是誰')
  await d.call('unblock', a.id); await a.call('block', d.id); await fails(d.call('media', m), 'LINK_NOT_FOUND'); await fails(c.call('media', id()), 'LINK_NOT_FOUND')
  assert.equal((await c.call('media', m)).name, '海.png')
  ok('圖片與影片可以分段傳、重送不重複；不收網頁與 SVG；沒人用的兩天後清掉；封鎖之後拿不到')
  const mb = (n, v) => db.query('update public.warmth_link_limits set mb = $2 where name = $1', [n, v]), wav = 'data:audio/wav;base64,' + Buffer.alloc(500000, 1).toString('base64'), id2 = (n) => '00000000-0000-4000-8000-00000000000' + n
  await mb('person', 1); await a.call('media_put', id2(1), wav, { name: '一' }); await a.call('media_put', id2(2), wav, { name: '二' })
  await fails(a.call('media_put', id2(3), wav, { name: '三' }), 'LINK_LIMIT'); assert.equal((await a.call('media_mine')).max, 1048576)
  await mb('person', 60); await mb('database', 1); await fails(a.call('media_put', id2(3), wav, { name: '三' }), 'LINK_FULL')
  await mb('database', 400); await a.call('media_put', id2(3), wav, { name: '三' }); await a.call('media_drop', [id2(1), id2(2), id2(3)])
  ok('空間上限寫在表裡：一個人滿了說清楚，整個資料庫快滿了就先不收照片，改大馬上能用')

  // ---------- AI 授權 ----------
  const room = (await a.call('group_create', '三個人', [b.id, c.id])).id ?? (await a.call('rooms')).rooms.find((x) => x.kind === 'group').id
  await a.call('send', room, 'text', '同意之前說的'); await b.call('send', room, 'text', '小藍的祕密'); await c.call('send', room, 'text', 'Akira 說的話')
  const lines = (p, feature = 'digest') => one('select public.warmth_link__ai_lines($1,$2,$3) v', p.uid, room, feature)
  assert.deepEqual(await lines(a), { ok: false, why: 'consent' })
  let s = await a.call('ai_scope', room, 'digest', true); assert.equal(s.mine, true); assert.equal(s.ok, false)
  let r = await lines(a); assert.deepEqual(r.lines, []); assert.equal(r.missing, 2)
  assert.ok(!JSON.stringify(r).includes('祕密'))
  await a.call('ai_scope', room, 'digest', true, true); r = await lines(a); assert.deepEqual(r.lines.map((x) => x.text), ['同意之前說的'])
  await c.call('ai_scope', room, 'digest', true); await c.call('send', room, 'text', '同意之後說的')
  r = await lines(a); assert.deepEqual(r.lines.map((x) => [x.by, x.text]), [['小安', '同意之前說的'], ['Akira', '同意之後說的']]); assert.equal(r.missing, 1)
  assert.deepEqual((await lines(a, 'memoir')).why, 'consent', '每個用途分開同意')
  await c.call('ai_scope', room, 'digest', false); assert.equal((await lines(a)).lines.length, 1, '收回之後馬上讀不到')
  s = await a.call('ai_scope', room, 'digest', true, false); assert.equal(s.people.find((x) => x.id === a.id).all, false); assert.deepEqual((await lines(a)).lines, [], '再同意一次但沒勾「包括之前的」：之前的就讀不到了')
  await a.call('send', room, 'text', '改成從現在開始'); await a.call('ai_scope', room, 'digest', true, false); assert.equal((await lines(a)).lines.length, 1, '本來就是從某天開始的，再按一次不會往後推')
  assert.equal((await a.call('ai_scopes')).scopes.length, 1); await a.call('ai_scopes', true); assert.equal((await a.call('ai_scopes')).scopes.length, 0)
  const z = await person('路人'); assert.equal((await one('select public.warmth_link__ai_lines($1,$2,$3) v', z.uid, room, 'digest')).why, 'member')
  await fails(z.call('ai_scope', room, 'digest', true), 'LINK_FORBIDDEN')
  ok('AI 只讀得到同意的人、同意範圍內說的話；每個用途分開；收回馬上生效')

  // ---------- 推播 ----------
  await db.query(`create table public.warmth_push_subs(user_id uuid); create table public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text not null, body text not null, url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  await db.query('insert into public.warmth_push_subs values ($1),($2)', [b.uid, c.uid])
  const push = (ids, kind = 'message') => db.query(`select public.warmth_link__push($1,$2,'藍瀨','傳了一則訊息','#','room:x')`, [ids, kind])
  await push([a.id, b.id, c.id]); await push([b.id])
  assert.equal(await one('select count(*)::int v from public.warmth_push_queue'), 2, '沒有開通知的裝置不排；同一個聊天室只排一則')
  await db.query('select public.warmth_link__push_off($1,$2)', [b.id, 'room:x'])
  assert.equal(await one('select count(*)::int v from public.warmth_push_queue where cancelled_at is null'), 1)
  await c.call('pref_set', 'notify', '{"message":false}'); await db.query('delete from public.warmth_push_queue'); await push([b.id, c.id])
  assert.equal(await one('select count(*)::int v from public.warmth_push_queue'), 1, '關掉的種類不通知')
  ok('推播只通知有開的人，看過就收回，內容不含訊息')

  const open_ = (await db.query(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)).rows
  assert.deepEqual(open_, [])
  assert.deepEqual((await db.query(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_a%' and has_function_privilege('service_role',p.oid,'execute')`)).rows.map((x) => x.proname).filter((x) => x === 'warmth_link__ai_lines'), ['warmth_link__ai_lines'])
  ok('內部函式不能從瀏覽器叫；讀聊天給 AI 的那一支只有伺服器能用')
})
