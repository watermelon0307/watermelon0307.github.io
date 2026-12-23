// 把「已經有好友和聊天的舊資料庫」升級到真人社交系統：舊資料一筆不少，每個人看到的跟升級前一樣，重跑一次也不變。
// 舊資料用舊版自己的函式造出來（20270308 為止，就是正式站現在的樣子），再把 20270403 起的每一支依序套上去。
import { strict as assert } from 'node:assert'
import { randomUUID as uuid } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), FROM = '20270403_warmth_link_contacts.sql', DIR = new URL('../../supabase/migrations/', import.meta.url)
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

await withRoomDatabase(FROM, async ({ db, person }) => {
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await db.query(`create table if not exists public.warmth_push_subs(user_id uuid);
    create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text not null,
      body text not null, url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  // 正式站的預設：之後新建的函式，沒登入的人也叫得到。所以每一支都要自己收回權限，升級後要驗。
  await db.query('alter default privileges in schema public grant all on functions to anon, authenticated, service_role; alter default privileges in schema public grant all on tables to anon, authenticated, service_role')
  const rows = async (sql, ...v) => (await db.query(sql, v)).rows, apply = async () => { for (const f of (await readdir(DIR)).sort()) if (f >= FROM && /^\d+_warmth_link_[a-z_]+\.sql$/.test(f)) await db.query(await readFile(new URL(f, DIR), 'utf8')) }

  // ---------- 舊版的日常 ----------
  const a = await person('Haru'), b = await person('藍瀨'), c = await person('旅人'), d = await person('小禾'), e = await person('阿樹'), kid = await person('小朋友')
  await db.query("insert into public.warmth_caps(user_id, caps) values ($1, '{\"minor\":true}')", [kid.uid])
  const befriend = async (x, y, note = '') => { await x.call('request', y.code, note); return (await y.call('respond', (await y.call('requests')).incoming.find((r) => r.from.id === x.id).id, true)).room }
  const ab = await befriend(a, b, '我是 Haru'), ac = await befriend(a, c), ae = await befriend(a, e), ak = await befriend(a, kid), bc = await befriend(b, c)
  await a.call('remark', b.id, '小藍'); await b.call('preferences', a.id, { label: '家人' })
  await a.call('privacy', { presence: 'busy', searchable: true, requests: true }); await c.call('privacy', { searchable: false, requests: false })
  await d.call('request', a.code, '活動上認識的'); await a.call('request', d.code, '').catch(() => {})
  const f = await person('等回覆'); await f.call('request', b.code, '一起玩嗎')
  await e.call('block', a.id)
  let n = 0; const id = () => 'old' + ++n, say = (p, room, text, meta = {}) => p.call('send', room, 'text', text, meta, id())
  const first = await say(a, ab, '早安'), reply = await say(b, ab, '早，今天好冷', { reply: first.id }); await say(a, ab, '我要改字'); const gone = await say(a, ab, '這則要收回')
  await a.call('manage', (await a.call('messages', ab)).messages.at(-2).id, 'edit', '改好了'); await a.call('recall', gone.id)
  await b.call('send', ab, 'voice', '語音的字', { dur: 5 }, id()); await a.call('send', ab, 'sticker', '', { name: '開心', id: 'wm:happy' }, id()); await a.call('send', ab, 'image', '', { img: PNG, w: 1, h: 1 }, id())
  await b.call('send', ab, 'sticker', '', { name: '自己的', img: PNG }, id())
  const asset = await a.call('send', ab, 'asset', '', { name: 'note.txt', mime: 'text/plain', data: Buffer.from('舊檔案').toString('base64') }, id())
  await b.call('react', first.id, '❤️'); await a.call('manage', reply.id, 'save'); await a.call('manage', reply.id, 'pin'); await b.call('read', ab)
  const call = await a.call('create_activity', ab, 'voicecall', id()); await a.call('call', call.meta.activity, 'end'); await a.call('preferences', b.id, { label: '同學', messages: true, invites: false })
  const group = (await a.call('group_create', '週末吃飯', [b.id, c.id])).room; await a.call('room_update', group, JSON.stringify({ notice: '記得帶傘' })); await b.call('room_update', group, JSON.stringify({ nick: '藍', muted: true, pinned: true }))
  await say(c, group, '我會晚到'); await say(b, group, '收到'); await a.call('guest_set', group, '沈硯', null, 'shen'); await a.call('guest_card', group, 'shen', '安靜的書店老闆', true)
  await c.call('read', group); await c.call('clear', bc); await say(b, bc, '清掉之後的新訊息')
  const plan = await a.call('plans', group, 'list')
  await db.query('update public.warmth_link_profiles set active_at = null'); await db.query('update public.warmth_link_members set typing_at = null')

  // ---------- 升級前：每張表的每一列、每個人看到的每個畫面 ----------
  const everyone = { a, b, c, d, e, kid, f }, see = async () => {
    const out = {}
    for (const [who, p] of Object.entries(everyone)) {
      const get = async (key, ...v) => { try { out[who + '.' + key + (v.length ? ':' + v.map((x) => ({ [ab]: 'ab', [ac]: 'ac', [ae]: 'ae', [ak]: 'ak', [bc]: 'bc', [group]: 'group' })[x] || JSON.stringify(x)).join(',') : '')] = await p.call(key, ...v) } catch (x) { out[who + '.' + key + ':' + v.join(',')] = 'x ' + x.message.split(':')[0] } }
      await get('hello'); await get('friends'); await get('requests'); await get('rooms'); await get('blocks'); await get('privacy')
      for (const r of [ab, ac, ae, ak, bc, group]) { await get('room', r); await get('messages', r); await get('saved', r); await get('history', r); await get('guest_cards', r); await get('ai', r); await get('plans', r, 'list') }
      await get('asset', asset.id); await get('activity', call.meta.activity)
    }
    return out
  }
  const tables = (await rows("select table_name t, array_agg(column_name::text order by ordinal_position) cols from information_schema.columns where table_schema = 'public' and table_name like 'warmth\\_%' and table_name <> 'warmth_friend_pulse' and (table_name, column_name) <> ('warmth_link_friends', 'label') group by 1 order by 1"))   // pulse 只是「有變化」的計數；label 會搬成標籤，下面另外驗
  const stamp = async () => { const out = {}; for (const { t, cols } of tables) out[t] = (await rows(`select count(*)::int n, md5(coalesce(string_agg(md5(row(${cols.map((x) => '"' + x + '"').join(',')})::text), '' order by md5(row(${cols.map((x) => '"' + x + '"').join(',')})::text)), '')) h from public."${t}"`))[0]; return out }
  const screens = await see(), data = await stamp()
  assert.ok(Object.values(data).filter((x) => x.n).length >= 12, '舊資料要夠多種'); assert.equal(screens['a.friends'].friends.length, 4)
  ok('舊版的資料準備好了：' + Object.entries(data).filter(([, x]) => x.n).map(([t, x]) => t.replace(/^warmth_(link_|friend_)?/, '') + ' ' + x.n).join('、'))

  // ---------- 升級 ----------
  const labels = await rows("select user_id, friend_id, label from public.warmth_link_friends where label <> '' order by 1, 2"); assert.equal(labels.length, 2)
  await apply()
  assert.deepEqual(await rows('select m.pid as user_id, m.friend as friend_id, t.name as label from public.warmth_link_tag_members m join public.warmth_link_tags t on t.id = m.tag order by 1, 2'), labels, '以前的分組文字變成標籤，一個都不少')
  const after = await stamp(), moved = Object.keys(data).filter((t) => JSON.stringify(after[t]) !== JSON.stringify(data[t])); assert.deepEqual(moved, [], '升級不該改動舊資料表原有的欄位')
  ok('升級完：舊資料表每一列、每一欄都沒變')

  /** 升級後要「包含」升級前的全部；多出新的欄位可以，少了或變了不行 */
  const lost = (was, now, at, out = []) => {
    if (was === null || typeof was !== 'object') { if (JSON.stringify(was) !== JSON.stringify(now)) out.push(at + '：' + JSON.stringify(was)?.slice(0, 80) + ' → ' + JSON.stringify(now)?.slice(0, 80)); return out }
    if (Array.isArray(was)) { if (!Array.isArray(now) || now.length !== was.length) { out.push(at + '：數量 ' + was.length + ' → ' + now?.length); return out } was.forEach((x, i) => lost(x, now[i], at + '[' + i + ']', out)); return out }
    for (const k of Object.keys(was)) if (k !== 'now') lost(was[k], now?.[k], at + '.' + k, out)   // now＝伺服器的鐘
    return out
  }
  // 唯一刻意不同的：已經不是好友的人，不再從舊的「已接受」紀錄看到對方現在的名片
  const sent = screens['a.requests']; assert.ok(sent.outgoing.some((x) => x.to.nickname === '阿樹')); sent.outgoing = sent.outgoing.filter((x) => x.to.nickname !== '阿樹')
  const compare = async (label) => { const now = await see(), out = []; for (const k of Object.keys(screens)) lost(screens[k], now[k], k, out); assert.deepEqual(out, [], label) }
  await compare('舊網頁拿到的東西要跟升級前一樣'); ok('舊版網頁叫得到的每個功能，七個人各自看到的都跟升級前一樣')

  // ---------- 新版看得到舊資料 ----------
  const book = await a.call('contacts'), blue = book.friends.find((x) => x.id === b.id)
  assert.deepEqual(book.friends.map((x) => x.nickname).sort(), screens['a.friends'].friends.map((x) => x.nickname).sort()); assert.equal(blue.remark, '小藍'); assert.equal(blue.invites, false); assert.equal(blue.room, ab)
  assert.ok(JSON.stringify([blue.tags, blue.folder, book.tags, book.folders]).includes('同學') || (await a.call('friends')).friends.find((x) => x.id === b.id).label === '同學', '以前設的標籤還在')
  assert.deepEqual((await a.call('requests')).incoming.length + (await b.call('requests')).incoming.length, screens['a.requests'].incoming.length + screens['b.requests'].incoming.length, '還沒回的申請還在')
  assert.equal(book.friends.find((x) => x.id === c.id).see_me ?? false, false, '動態預設不開放'); assert.equal((await e.call('blocks')).length ?? (await e.call('blocks')).blocks?.length, 1)
  const news = await b.call('news', 0); assert.deepEqual([news.asks, news.pals].flat().filter((x) => Date.parse(x.at) < Date.now() - 6e4), [], '以前的申請與好友不補跳橫幅')
  await say(b, ab, '升級後第一則'); await a.call('send', group, 'text', '群組也是', {}, id()); assert.equal((await a.call('messages', ab)).messages.at(-1).body, '升級後第一則'); assert.equal((await c.call('messages', group)).messages.at(-1).body, '群組也是')
  assert.equal((await a.call('ai', group)).enabled ?? false, false, 'AI 不會因為升級就打開')
  await assert.rejects(d.call('messages', ab), /LINK_/); await assert.rejects(a.call('send', ae, 'text', '被封鎖', {}, id()), /LINK_/, '封鎖照舊'); ok('新版的通訊錄、申請、封鎖、聊天都接得上舊資料')

  // ---------- 權限：沒登入的人叫不到任何一支；內部的登入了也叫不到；表直接碰不到 ----------
  const open = await rows(`select proname from pg_proc where pronamespace = 'public'::regnamespace and starts_with(proname, 'warmth_link_') and has_function_privilege('anon', oid, 'execute')`); assert.deepEqual(open, [])
  const inner = await rows(`select proname from pg_proc where pronamespace = 'public'::regnamespace and starts_with(proname, 'warmth_link__') and has_function_privilege('authenticated', oid, 'execute')`); assert.deepEqual(inner, [])
  const bare = await rows(`select c.relname, p.priv from pg_class c, unnest(array['select','insert','update','delete','truncate']) p(priv), unnest(array['anon','authenticated']) r(role) where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname ~ '^warmth_(link|friend|mini|group|den)_' and has_table_privilege(r.role, c.oid, p.priv) and not (c.relname = 'warmth_friend_pulse' and p.priv = 'select' and r.role = 'authenticated')`); assert.deepEqual(bare, [])
  const naked = await rows(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'warmth\\_%' and not relrowsecurity and relname not in ('warmth_caps','warmth_push_subs','warmth_push_queue')`); assert.deepEqual(naked, []); ok('權限：沒登入叫不到、內部函式叫不到、資料表碰不到，每張表都有列層級保護')

  // ---------- 再套一次 ----------
  const mid = await see(), kept = await stamp(); await apply(); assert.deepEqual(await stamp(), kept); const again = await see(), diff = []; for (const k of Object.keys(mid)) lost(mid[k], again[k], k, diff); assert.deepEqual(diff, []); ok('重跑一次：什麼都沒變')
  void plan; void uuid
})
