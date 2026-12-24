// 真人朋友圈：誰看得到（標籤、名單、封鎖、好友設定、保護中的帳號、限時、定時）、留言只給共同好友、翻頁、互動、投票、卡片、推播。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
const J = JSON.stringify, sorted = (x) => [...x].sort()
await withRoomDatabase('20270320_warmth_link_moments.sql', async ({ db, session: connect, load }) => {
  await load(); await load()
  const lines = [], session = async (p) => { const s = await connect(p); lines.push(s.c); return s }
  const leave = () => Promise.all(lines.splice(0).map((c) => c.end()))   // 這個測試的人很多：每一段結束就把連線還回去
  const person = async (name) => { const uid = id(); await db.query('insert into auth.users(id,email) values ($1,$2)', [uid, uid + '@test.invalid']); const { call } = await session({ uid }); return { ...(await call('hello', name)), call, uid } }
  const fails = (p, code, text) => assert.rejects(p, (e) => (e.message.startsWith(code) && (!text || e.message.includes(text)) ? true : assert.fail(`${code} ${text || ''} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const set = (x, y, patch) => x.call('friend_set', y.id, J(patch))
  const open = async (x, y) => { const room = await pal(x, y); await set(x, y, { see_me: true }); await set(y, x, { see_me: true }); return room }
  const post = async (p, d, key = id()) => { await p.call('moment_post', key, J(d)); return key }
  const feed = async (p, o = {}) => (await p.call('moments', J({ limit: 30, ...o }))).posts
  const img = (t) => 'data:image/png;base64,' + Buffer.from(t).toString('base64')
  const photo = async (p, t = 'x' + Math.random(), info = { w: 1200, h: 800 }) => { const m = id(); await p.call('media_put', m, img(t), J(info)); return m }
  const gone = (p) => fails(p, 'LINK_NOT_FOUND')
  await db.query(`create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')`)
  await db.query(`create table public.warmth_push_subs(user_id uuid); create table public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text not null, body text not null, url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)

  // ---------- 誰看得到：每一種人 × 每一種範圍 × 每一種狀態，和一份獨立寫的規則對答案 ----------
  {
    const a = await person('小安'), kid = await person('小葵'); await db.query('insert into public.warmth_caps values ($1,$2)', [kid.uid, '{"minor":true}'])
    const names = ['好友', '標籤', '名單', '沒開放', '不看', '隱藏', '路人', '被封鎖', '封鎖人'], v = {}
    for (const n of names) v[n] = await person(n)
    const roles = Object.entries(v), tag = {}
    for (const w of [a, kid]) {
      for (const [n, p] of roles) if (n !== '路人') await open(w, p)
      tag[w.id] = (await w.call('tag_save', null, '死黨', 1, [v['標籤'].id])).id
      await set(w, v['沒開放'], { see_me: false }); await set(v['不看'], w, { see_them: false }); await set(v['隱藏'], w, { hidden: true })
      await w.call('block', v['被封鎖'].id); await v['封鎖人'].call('block', w.id)
      for (const [n, p] of roles) if (!['路人', '被封鎖', '封鎖人'].includes(n)) await set(p, w, { special: true })
    }
    await db.query('insert into public.warmth_push_subs select user_id from public.warmth_link_profiles')
    assert.ok(tag[a.id] && tag[kid.id])
    const shapes = (w) => ({ all: { who: 'all' }, friends: { who: 'friends' }, tag: { who: 'tags', tags: [tag[w.id]] }, list: { who: 'tags', people: [v['名單'].id] }, both: { who: 'tags', tags: [tag[w.id]], people: [v['名單'].id] },
      notag: { who: 'except', tags: [tag[w.id]] }, nolist: { who: 'except', people: [v['名單'].id] }, me: { who: 'me' } })
    const rule = (w, n, s) => { // 獨立的答案
      if (n === '被封鎖' || n === '封鎖人' || n === '沒開放' || s === 'me') return false
      if (n === '路人') return s === 'all' && w !== kid
      if (s === 'tag') return n === '標籤'
      if (s === 'list') return n === '名單'
      if (s === 'both') return n === '標籤' || n === '名單'
      if (s === 'notag') return n !== '標籤'
      if (s === 'nolist') return n !== '名單'
      return true
    }
    const quiet = (n) => ['不看', '隱藏', '路人'].includes(n), all = []
    const rev = async () => Object.fromEntries((await db.query('select pid, rev::int from public.warmth_friend_pulse')).rows.map((r) => [r.pid, r.rev]))
    for (const w of [a, kid]) for (const [s, d] of Object.entries(shapes(w))) {
      await db.query('delete from public.warmth_push_queue'); const before = await rev(), pic = await photo(w), key = await post(w, { text: `給${s}看的 #日常`, photos: [{ id: pic }], ...d }); all.push({ w, s, key, pic })
      const pushed = (await db.query(`select user_id from public.warmth_push_queue where id like 'link:moment-by:%'`)).rows.map((r) => r.user_id), should = roles.filter(([n]) => rule(w, n, s) && !quiet(n)).map(([, p]) => p.uid)
      assert.deepEqual(sorted(pushed), sorted(should), `推播只給看得到又沒關掉的人（${s}）`)
      const after = await rev(), woken = [...roles, ['自己', w]].filter(([, p]) => after[p.id] > before[p.id]).map(([n]) => n)
      assert.deepEqual(sorted(woken), sorted(['自己', ...roles.filter(([n]) => rule(w, n, s) && n !== '路人').map(([n]) => n)]), `只叫醒看得到的人（${s}）`)
    }
    for (const [n, p] of roles) {
      const main = new Set((await feed(p)).map((x) => x.id))
      for (const w of [a, kid]) {
        const list = ['被封鎖', '封鎖人'].includes(n) ? (await gone(p.call('moments', J({ user: w.id }))), []) : await feed(p, { user: w.id }), has = new Set(list.map((x) => x.id)), topic = new Set((await feed(p, { topic: '日常' })).map((x) => x.id))
        for (const x of all.filter((y) => y.w === w)) {
          const can = rule(w, n, x.s), say = `${n} 看 ${x.s}`
          assert.equal(has.has(x.key), can, say + '（個人頁）'); assert.equal(main.has(x.key), can && !quiet(n), say + '（動態流）'); assert.equal(topic.has(x.key), can && !quiet(n), say + '（話題）')
          if (can) {
            const g = (await p.call('moment', x.key)).post; assert.equal(g.photos[0].id, x.pic)
            assert.ok(!('who' in g) && !('tags' in g) && !('people' in g) && !('state' in g), '別人不會知道作者選了給誰看')
            assert.equal((await p.call('media', x.pic)).id, x.pic)
            if (n === '路人') { await fails(p.call('moment_react', x.key, 'tea'), 'LINK_FORBIDDEN'); await fails(p.call('moment_say', x.key, id(), '嗨'), 'LINK_FORBIDDEN') }
          } else {
            await gone(p.call('moment', x.key)); await gone(p.call('moment_talk', x.key, null)); await gone(p.call('moment_react', x.key, 'tea')); await gone(p.call('moment_say', x.key, id(), '嗨'))
            await gone(one('select public.warmth_link__card_moment($1,null,$2) v', p.id, J({ id: x.key }))); await gone(one('select public.warmth_link__evidence_moment($1,$2) v', p.id, x.key))
          }
          if (n.includes('封鎖')) await gone(p.call('media', x.pic))
        }
        assert.ok(!J(list).includes(all.find((x) => x.w === w && x.s === 'me').pic), '看不到的動態，檔案編號也不會出現')
      }
    }
    for (const w of [a, kid]) assert.equal((await feed(w, { user: w.id })).length, 8, '自己的都看得到')
    ok('一則動態給誰看：九種人 × 八種範圍，動態流、個人頁、話題、單則、圖片、卡片、檢舉、推播、喚醒都一致；保護中的帳號選「所有人」也只到好友')

    // 狀態：過期、還沒到、被檢舉藏起來、刪掉、只顯示最近幾天、陌生人關閉
    const f = v['好友'], s = v['路人'], key = await post(a, { text: '測試狀態', who: 'all' }), c1 = id(); await f.call('moment_say', key, c1, '收到'); await f.call('moment_react', key, 'star')
    const sees = async (p) => { try { await p.call('moment', key); return (await feed(p, { user: a.id })).some((x) => x.id === key) } catch (e) { assert.ok(e.message.startsWith('LINK_NOT_FOUND')); assert.ok(!(await feed(p, { user: a.id })).some((x) => x.id === key)); return false } }
    const state = async (sql, mine, friend, stranger, why, name) => {
      await db.query(`update public.warmth_link_moments set at = now() - interval '1 minute', until = null, hidden_at = null, gone_at = null where id = $1`, [key]); if (sql) await db.query(`update public.warmth_link_moments set ${sql} where id = $1`, [key])
      assert.deepEqual([await sees(a), await sees(f), await sees(s)], [mine, friend, stranger], why)
      if (name !== undefined) assert.equal((await a.call('moment', key)).post.state ?? null, name, why)
      if (!friend) { await gone(f.call('moment_react', key, 'tea')); await gone(one('select public.warmth_link__evidence_comment($1,$2) v', f.id, c1)) }
    }
    await state('', true, true, true, '正常'); await state(`until = now() - interval '1 second'`, true, false, false, '限時過了只剩自己', 'past'); await state(`until = now() + interval '1 hour'`, true, true, true, '限時還沒到', null)
    await state(`at = now() + interval '1 hour'`, true, false, false, '還沒發布', 'later'); await state('hidden_at = now()', true, false, false, '被檢舉', 'hidden'); await state('gone_at = now()', false, false, false, '刪掉了')
    await a.call('pref_set', 'moments', J({ days: 3 })); await state(`at = now() - interval '4 days'`, true, false, false, '只顯示最近三天'); await state(`at = now() - interval '2 days'`, true, true, true, '三天內')
    assert.equal((await f.call('moments', J({ user: a.id }))).head.days, 3); assert.equal((await a.call('moments', J({ user: a.id }))).head.days, undefined)
    await a.call('pref_set', 'moments', J({ strangers: false })); await state('', true, true, false, '不給陌生人看'); await a.call('pref_set', 'moments', null)
    await set(a, f, { see_me: false }); await state('', true, false, true, '後來關掉這位好友'); await set(a, f, { see_me: true })
    ok('限時、定時、被檢舉、刪掉、只顯示最近幾天、不給陌生人看、後來才關掉的好友，都馬上生效')

    // 「不給這個標籤看」的人，標籤刪掉之後也不會突然看得到；改成別的範圍就照新的
    const t2 = (await a.call('tag_save', null, '同事', 2, [f.id])).id, k2 = await post(a, { text: '不想讓同事看到', who: 'except', tags: [t2] }); await gone(f.call('moment', k2))
    await a.call('tag_drop', t2); await gone(f.call('moment', k2)); await a.call('moment_edit', k2, J({ text: '改了一個字' })); await gone(f.call('moment', k2))
    await a.call('moment_edit', k2, J({ who: 'friends' })); assert.equal((await f.call('moment', k2)).post.text, '改了一個字')
    ok('「不給誰看」記得當下的那些人，標籤刪掉不會外洩')
    await leave()
  }

  // ---------- 留言和回應：只看得到作者的、和自己好友的 ----------
  {
    const a = await person('作者'), b = await person('阿澤'), c = await person('藍瀨'), d = await person('Mika'), s = await person('過路')
    for (const p of [b, c, d]) await open(a, p); await open(b, c)
    const key = await post(a, { text: '週末要去哪裡', who: 'all' }), cb = id(), cc = id(), cd = id(), ra = id(), rb = id()
    await b.call('moment_say', key, cb, '海邊'); await c.call('moment_say', key, cc, '跟你去', cb); await d.call('moment_say', key, cd, '我不去'); await a.call('moment_say', key, ra, '好可惜', cd); await a.call('moment_say', key, rb, '下次一起')
    for (const [p, k] of [[b, 'tea'], [c, 'tea'], [d, 'cake'], [a, 'flower']]) await p.call('moment_react', key, k)
    const look = async (p) => { const m = (await p.call('moment', key)).post, l = (await feed(p, { user: a.id }))[0]; assert.equal(m.talks, m.said.length); assert.equal(l.talks, m.talks, '數量也只算看得到的'); assert.equal(l.said.length, Math.min(3, m.said.length)); return { said: m.said.map((x) => x.text), n: Object.fromEntries(m.reacts.map((x) => [x.k, x.n])), who: sorted(m.reacts.flatMap((x) => x.who)), pack: (await p.call('moment', key)).people } }
    const va = await look(a), vb = await look(b), vc = await look(c), vd = await look(d), vs = await look(s)
    assert.deepEqual(va.said, ['海邊', '跟你去', '我不去', '好可惜', '下次一起']); assert.deepEqual(va.n, { tea: 2, cake: 1, flower: 1 })
    assert.deepEqual(vb.said, ['海邊', '跟你去', '下次一起']); assert.deepEqual(vb.n, { tea: 2, flower: 1 }); assert.deepEqual(vc.said, vb.said)
    assert.deepEqual(vd.said, ['我不去', '好可惜', '下次一起']); assert.deepEqual(vd.n, { cake: 1, flower: 1 }); assert.deepEqual(vs.said, ['下次一起']); assert.deepEqual(vs.who, [a.id])
    assert.ok(!vb.pack[d.id] && !vd.pack[b.id] && !vs.pack[b.id], '沒看到的人連名字都不會傳出來'); assert.equal(va.pack[b.id].nickname, '阿澤')
    await gone(d.call('moment_say', key, id(), '你誰', cb)); await gone(one('select public.warmth_link__evidence_comment($1,$2) v', d.id, cb))
    assert.equal((await one('select public.warmth_link__evidence_comment($1,$2) v', b.id, cc)).target, c.id)
    await b.call('block', c.id); assert.deepEqual((await look(b)).said, ['海邊', '下次一起']); assert.deepEqual((await look(c)).said, ['下次一起'], '回覆的對象看不到，那句也不留著'); assert.deepEqual((await look(a)).said, va.said)
    const h = await person('共同'); await open(a, h); await open(h, c); assert.deepEqual((await look(h)).said, ['下次一起']); const c3 = id(); await c.call('moment_say', key, c3, '改去山上'); assert.deepEqual((await look(h)).said, ['下次一起', '改去山上'])
    await a.call('block', c.id); assert.deepEqual((await look(h)).said, ['下次一起'], '作者封鎖的人說的話，大家都看不到了')
    // 刪留言：自己的、作者刪任何一則；誰刪的誰復原
    await gone(d.call('moment_unsay', rb)); await d.call('moment_unsay', cd); assert.ok(!(await look(a)).said.includes('我不去')); await gone(a.call('moment_unsay', cd, true)); await d.call('moment_unsay', cd, true); assert.ok((await look(a)).said.includes('我不去'))
    await a.call('moment_unsay', cd); await gone(d.call('moment_unsay', cd, true)); await a.call('moment_unsay', cd, true)
    await db.query('select public.warmth_link__hide_comment($1)', [cd]); assert.ok(!(await look(a)).said.includes('我不去')); assert.ok((await look(d)).said.includes('我不去'))
    await a.call('moment_edit', key, J({ talk: false })); await fails(b.call('moment_say', key, id(), '還能說嗎'), 'LINK_FORBIDDEN'); await a.call('moment_say', key, id(), '作者還可以')
    ok('留言和回應只看得到作者和共同好友的，數量、名字也一樣；封鎖、刪除、復原、關閉留言都對')
    await leave()
  }

  // ---------- 發布：重送、限制、內容檢查、修改 ----------
  {
    const a = await person('阿寧'), b = await person('Ren'); const room = await open(a, b), key = id(), pics = []
    for (let i = 0; i < 4; i++) pics.push({ id: await photo(a, 'p' + i, { w: 1000 + i, h: 800 }), alt: i ? '' : '  窗邊的貓\n ' })
    const d = { text: '\r\n早安  #咖啡#早晨 #1 看 http://x.tw/#no\n\n\n\n\n\n下一段 @Ren  ', photos: pics, mentions: [b.id, id()], place: '台南 神農街', mood: { key: 'rest', text: '發呆', emoji: '' } }
    const r = await a.call('moment_post', key, J(d)); assert.equal(r.reach, 1)
    assert.equal(r.post.text, '早安  #咖啡#早晨 #1 看 http://x.tw/#no\n\n\n下一段 @Ren'); assert.deepEqual(r.post.topics, ['咖啡', '早晨']); assert.deepEqual(r.post.tagged, [{ id: b.id, name: 'Ren' }]); assert.equal(r.post.kind, 'photo'); assert.equal(r.post.photos[0].alt, '窗邊的貓'); assert.equal(r.post.photos[1].w, 1001); assert.equal(r.post.place, '台南 神農街')
    assert.equal((await a.call('moment_post', key, J({ text: '別的' }))).post.text, r.post.text, '重送是同一則'); await fails(b.call('moment_post', key, J({ text: '搶編號' })), 'LINK_BAD')
    const s1 = await session(a), s2 = await session(a), k3 = id(), both = await Promise.all([s1.call('moment_post', k3, J({ text: '同時送兩次 @Ren', mentions: [b.id] })), s2.call('moment_post', k3, J({ text: '同時送兩次 @Ren', mentions: [b.id] }))]); assert.equal(both[0].post.id, both[1].post.id)
    const say = id(); await Promise.all([(await session(b)).call('moment_say', key, say, '同時'), (await session(b)).call('moment_say', key, say, '同時')]); assert.equal((await a.call('moment', key)).post.talks, 1); assert.equal(await one(`select count(*)::int v from public.warmth_link_moment_notes where comment = $1`, say), 1, '通知也只有一筆')
    assert.deepEqual(sorted((await db.query(`select media from public.warmth_link_media_uses where ref = $1`, ['moment:' + key])).rows.map((x) => x.media)), sorted(pics.map((p) => p.id)))
    const other = await photo(b), bad = (x, code, text) => fails(a.call('moment_post', id(), J(x)), code, text)
    await bad({ text: '' }, 'LINK_BAD'); await bad({ text: '字'.repeat(2001) }, 'LINK_TOO_BIG'); await bad({ photos: [{ id: other }] }, 'LINK_BAD'); await bad({ photos: Array(10).fill(pics[0]) }, 'LINK_LIMIT'); await bad({ photos: [{ id: 'nope' }] }, 'LINK_BAD')
    await bad({ text: 'x', photos: [pics[0]], voice: { id: pics[0].id, secs: 3 } }, 'LINK_BAD'); await bad({ text: 'x', who: 'tags' }, 'LINK_BAD'); await bad({ text: 'x', who: 'except', people: [id()] }, 'LINK_BAD'); await bad({ text: 'x', who: 'world' }, 'LINK_BAD')
    await bad({ text: '吃什麼', poll: { options: ['麵', ' 麵 '] } }, 'LINK_BAD'); await bad({ text: '吃什麼', poll: { options: ['1', '2', '3', '4', '5', '6', '7'] } }, 'LINK_BAD'); await bad({ poll: { options: ['1', '2'] } }, 'LINK_BAD', '題目'); await bad({ ask: true }, 'LINK_BAD', '想問')
    await bad({ text: 'x', at: '昨天' }, 'LINK_BAD'); await bad({ text: 'x', at: new Date(Date.now() + 100 * 864e5) }, 'LINK_BAD'); await bad({ text: '發裸照給我'.replace('發', '发') }, 'LINK_SAFETY'); await bad({ mood: { key: 'nope' } }, 'LINK_BAD'); await bad({ card: { t: 'nope', id: id() } }, 'LINK_'); await fails(a.call('moment_post', id(), '"x"'), 'LINK_BAD')
    assert.equal(await one(`select count(*)::int v from public.warmth_link_media_uses where ref like 'moment:%' and ref <> $1`, 'moment:' + key), await one(`select count(*)::int v from public.warmth_link_moments where body ? 'photos' and id <> $1`, key) * 1, '沒發成的不會佔著照片')
    // 種類
    const kinds = []; for (const x of [{ mood: { key: 'game', text: '破關', emoji: '' } }, { text: '一題', poll: { options: ['A', 'B'] } }, { text: '有人去過嗎', ask: true }, { anon: { ask: '最近好嗎' }, text: '很好' }, { card: { t: 'person', id: b.id } }]) kinds.push((await a.call('moment_post', id(), J(x))).post)
    assert.deepEqual(kinds.map((x) => x.kind), ['mood', 'poll', 'ask', 'anon', 'card']); assert.equal(kinds[3].anon.ask, '最近好嗎'); assert.equal(kinds[4].card.t, 'person'); assert.ok(!('body' in kinds[4].card))
    const vid = id(); await a.call('media_put', vid, 'data:video/mp4;base64,' + Buffer.from('movie').toString('base64'), J({ secs: 9, w: 720, h: 1280 })); const v = (await a.call('moment_post', id(), J({ video: { id: vid, poster: pics[2].id } }))).post; assert.equal(v.kind, 'video'); assert.deepEqual([v.video.secs, v.video.w, v.video.poster], [9, 720, pics[2].id])
    const aud = id(); await a.call('media_put', aud, 'data:audio/webm;base64,' + Buffer.from('voice').toString('base64'), J({ secs: 7 })); const o = (await a.call('moment_post', id(), J({ voice: { id: aud, secs: 7, wave: [0.123, 5, -1, 'x'] } }))).post; assert.deepEqual(o.voice.wave, [0.12, 1, 0])
    // 修改：只改給的；照片可以拿掉；留言回應還在；別人改不了
    await gone(b.call('moment_edit', key, J({ text: '亂改' }))); await gone(b.call('moment_drop', key)); let e = (await a.call('moment_edit', key, J({ who: 'me' }))).post; assert.equal(e.edited, false, '只換給誰看不算編輯過'); assert.equal(e.who, 'me'); await gone(b.call('moment', key))
    await b.call('profile_set', 'Ren 改名'); e = (await a.call('moment_edit', key, J({ who: 'friends', text: '改好了 @Ren', photos: [pics[3], pics[0]] }))).post; assert.equal(e.edited, true); assert.deepEqual(e.photos.map((x) => x.id), [pics[3].id, pics[0].id]); assert.deepEqual(e.tagged.map((x) => x.id), [b.id], '對方改了暱稱，提到他的還在'); assert.equal(e.talks, 1)
    e = (await a.call('moment_edit', key, J({ photos: null, place: null, mood: null, text: '只剩字' }))).post; assert.deepEqual([e.kind, e.photos, e.place, e.mood, e.tagged], ['text', undefined, undefined, undefined, []]); assert.equal(await one(`select count(*)::int v from public.warmth_link_media_uses where ref = $1`, 'moment:' + key), 0)
    // 刪掉、復原、清理
    await a.call('moment_drop', key); await gone(b.call('moment', key)); await gone(a.call('moment_edit', key, '{}')); await a.call('moment_drop', key, true); assert.equal((await b.call('moment', key)).post.talks, 1)
    await a.call('moment_drop', key); await db.query(`update public.warmth_link_moments set gone_at = now() - interval '25 hours' where id = $1`, [key]); await gone(a.call('moment_drop', key, true)); assert.equal(await one('select public.warmth_link__moments_sweep() v'), 1); assert.equal(await one(`select count(*)::int v from public.warmth_link_moment_comments where moment = $1`, key), 0)
    // 上限
    await db.query(`insert into public.warmth_link_rate(user_id, what) select $1, 'moment' from generate_series(1, 60)`, [b.id]); await fails(b.call('moment_post', id(), J({ text: '第 61 則' })), 'LINK_RATE'); void room
    ok('發布重送不重複；內容、長度、檔案、投票、時間都檢查；修改只動給的那幾項；刪掉能復原，一天後真的清掉')
    await leave()
  }

  // ---------- 投票 ----------
  {
    const a = await person('題主'), b = await person('甲'), c = await person('乙'), s = await person('丙'); await open(a, b); await open(a, c)
    const key = await post(a, { text: '晚餐', who: 'all', poll: { options: ['火鍋', '拉麵', '咖哩'], hours: 24 } }), see = async (p) => (await p.call('moment', key)).post.poll
    assert.equal((await see(b)).sums, undefined, '還沒投先不說票數'); assert.deepEqual((await see(a)).sums, [0, 0, 0]); await b.call('moment_vote', key, [1]); assert.deepEqual((await see(b)).sums, [0, 1, 0]); assert.equal((await see(c)).total, 1); assert.equal((await see(c)).sums, undefined)
    await b.call('moment_vote', key, [2]); await c.call('moment_vote', key, [2]); const r = await see(a); assert.deepEqual([r.sums, r.total, r.mine], [[0, 0, 2], 2, []]); assert.ok(!J(await a.call('moment', key)).includes('picks'), '作者也不知道誰投了什麼')
    await fails(b.call('moment_vote', key, [0, 1]), 'LINK_BAD'); await fails(b.call('moment_vote', key, [9]), 'LINK_BAD'); await fails(s.call('moment_vote', key, [0]), 'LINK_FORBIDDEN'); await a.call('moment_edit', key, J({ poll: { options: ['換掉', '選項'] }, text: '晚餐吃什麼' })); assert.deepEqual((await see(b)).options, ['火鍋', '拉麵', '咖哩'], '發出去不能換選項')
    await db.query(`update public.warmth_link_moments set body = jsonb_set(body, '{poll,until}', to_jsonb(now() - interval '1 second')) where id = $1`, [key]); await fails(c.call('moment_vote', key, [0]), 'LINK_TOO_LATE'); assert.deepEqual((await see(s)).sums, [0, 0, 2], '結束之後都看得到結果')
    const m = await post(a, { text: '可以選很多', poll: { options: ['一', '二', '三'], multi: true } }); assert.deepEqual((await b.call('moment_vote', m, [2, 0, 0])).post.poll.mine, [0, 2]); await fails(b.call('moment_vote', key.replace(/^./, (x) => (x === '0' ? '1' : '0')), [0]), 'LINK_NOT_FOUND')
    ok('投票先投才看得到結果，誰投了什麼誰都不知道，結束就不能再投')
    await leave()
  }

  // ---------- 互動消息、紅點、推播 ----------
  {
    const a = await person('小禾'), b = await person('知夏'), c = await person('秋'); for (const p of [b, c]) await open(a, p); await open(b, c); await set(a, b, { remark: '夏夏' })
    await db.query('delete from public.warmth_push_queue; delete from public.warmth_push_subs'); await db.query('insert into public.warmth_push_subs values ($1),($2),($3)', [a.uid, b.uid, c.uid])
    const q = async (p, tag = 'moment:%') => (await db.query(`select title, body, url, cancelled_at from public.warmth_push_queue where user_id = $1 and id like 'link:' || $2 order by body`, [p.uid, tag])).rows, badge = (p) => p.call('moment_badge')
    assert.deepEqual(await badge(b), { notes: 0, fresh: false }); const key = await post(a, { text: '@知夏 @秋 出來玩', mentions: [b.id, c.id], who: 'tags', people: [b.id] })
    assert.deepEqual(await badge(b), { notes: 1, fresh: true }); assert.deepEqual(await badge(c), { notes: 0, fresh: false }, '看不到這則的人，提到他也不通知'); assert.deepEqual((await q(b)).map((x) => [x.title, x.body, x.url]), [['小禾', '在動態裡提到你', '/link/moment/' + key]]); assert.equal((await q(c)).length, 0)
    await feed(b, { seen: true }); assert.equal((await badge(b)).fresh, false); await a.call('moment_edit', key, J({ who: 'friends' })); let n = await c.call('moment_notes'); assert.equal(n.list.length, 0, '只換範圍不補通知')
    const say = id(); await b.call('moment_react', key, 'tea'); await b.call('moment_say', key, say, '幾點'); await c.call('moment_say', key, id(), '我也要', say)
    assert.equal((await badge(a)).notes, 3); assert.deepEqual((await q(a)).map((x) => x.title), ['夏夏'], '同一則動態的互動收成一則推播，用我取的備註'); assert.ok(!J(await q(a)).includes('幾點'))
    n = await a.call('moment_notes'); assert.deepEqual(n.list.map((x) => [x.kind, x.who, x.fresh]), [['comment', c.id, true], ['comment', b.id, true], ['react', b.id, true]]); assert.equal(n.list[1].text, '幾點'); assert.equal(n.list[2].react, 'tea'); assert.equal(n.people[b.id].remark, '夏夏'); assert.equal((await badge(a)).notes, 0)
    const rev = () => one('select rev::int v from public.warmth_friend_pulse where pid = $1', a.id), r0 = await rev(); assert.equal((await a.call('moment_notes')).list[0].fresh, false); assert.equal(await rev(), r0, '沒有新的就不叫醒，不會一直互相叫')
    n = await b.call('moment_notes'); assert.deepEqual(n.list.map((x) => x.kind), ['reply', 'mention'])
    // 按了又收回：消息跟著消失，也不會一直推播
    await db.query(`update public.warmth_push_queue set sent_at = now()`); await b.call('moment_react', key, null); assert.equal((await a.call('moment_notes')).list.length, 2); await b.call('moment_react', key, 'cake'); assert.equal((await a.call('moment_notes')).list.length, 3); assert.equal(await one(`select count(*)::int v from public.warmth_push_queue where sent_at is null`), 0, '來回按不會重複推播')
    await b.call('moment_unsay', say); assert.deepEqual((await a.call('moment_notes')).list.map((x) => x.kind), ['comment', 'react'], '留言刪掉，消息也消失')
    // 關掉通知、不看他、藏起來、刪掉動態 → 收回還沒送的
    await c.call('pref_set', 'notify', '{"moment":false}'); await db.query('delete from public.warmth_push_queue'); const k2 = await post(a, { text: '@知夏 @秋 第二次', mentions: [b.id, c.id] }); assert.deepEqual([(await q(b)).length, (await q(c)).length], [1, 0]); assert.equal((await badge(c)).notes, 1)
    await a.call('moment_drop', k2); assert.ok((await q(b))[0].cancelled_at); assert.equal((await badge(c)).notes, 0); await set(b, a, { see_them: false }); await db.query('delete from public.warmth_push_queue'); await post(a, { text: '@知夏 第三次', mentions: [b.id] }); assert.equal((await q(b)).length, 0, '說好不看他的動態，就不打擾'); assert.equal((await badge(b)).fresh, false)
    await set(b, a, { see_them: true }); const k4 = await post(a, { text: '@知夏 第四次', mentions: [b.id] }); assert.equal((await q(b)).length, 1); await a.call('moment_edit', k4, J({ who: 'me' })); assert.ok((await q(b))[0].cancelled_at, '改成看不到，沒送的推播也收回')
    ok('互動消息、未讀數、推播都只給看得到的人；同一則收成一條；刪掉或改範圍會收回')

    // 定時：到時間才看得到、才通知；當下看不到的人不通知
    await db.query('delete from public.warmth_push_queue'); await set(b, a, { special: true }); await set(c, a, { special: true })
    const k5 = id(), later = (await a.call('moment_post', k5, J({ text: '@知夏 生日快樂', mentions: [b.id], at: new Date(Date.now() + 36e5), day24: true }))).post; assert.equal(later.state, 'later'); assert.ok(new Date(later.until) - new Date(later.at) === 864e5)
    assert.equal((await db.query('select 1 from public.warmth_push_queue')).rowCount, 0); await gone(b.call('moment', k5)); assert.ok(!(await feed(a)).some((x) => x.id === k5), '還沒發布的不混在動態流裡'); assert.ok((await feed(a, { user: a.id })).some((x) => x.id === k5)); await fails(a.call('moment_react', k5, 'tea'), 'LINK_TOO_LATE')
    await set(a, c, { see_me: false }); await db.query(`update public.warmth_link_moments set at = now() - interval '1 second' where id = $1`, [k5]); const nb = (await badge(b)).notes; assert.ok(nb >= 1); assert.deepEqual((await db.query(`select user_id, body from public.warmth_push_queue`)).rows.map((x) => [x.user_id, x.body]), [[b.uid, '在動態裡提到你']]); assert.equal((await badge(b)).notes, nb, '只通知一次')
    await set(a, c, { see_me: true }); const k6 = await post(a, { text: '排程', at: new Date(Date.now() + 36e5) }); assert.equal((await a.call('moment_edit', k6, J({ now: true }))).post.state, undefined); assert.equal((await b.call('moment', k6)).post.text, '排程'); assert.equal(await one(`select count(*)::int v from public.warmth_push_queue where id = $1`, `link:moment-by:${a.id}:${c.id}`), 1)
    const k7 = await post(a, { text: '改時間', at: new Date(Date.now() + 36e5) }), t7 = new Date(Date.now() + 72e5); assert.equal(+new Date((await a.call('moment_edit', k7, J({ at: t7 }))).post.at), +t7); await a.call('moment_edit', k5, J({ stay: true })); assert.equal((await a.call('moment', k5)).post.until, undefined)
    ok('定時發布到時間才出現、才通知，只通知那一刻看得到的人；限時的可以留下來')
    await leave()
  }

  // ---------- 翻頁 ----------
  {
    const a = await person('讀者'), b = await person('話多'), c = await person('神秘'); await open(a, b); await open(a, c); const t0 = Date.now() - 864e5, keys = []
    const seed = async (p, n, who, at) => (await db.query(`insert into public.warmth_link_moments(id, author, kind, text, who, at) select gen_random_uuid(), $1, 'text', '第 ' || g || ' 則', $2, to_timestamp($3::float8 / 1000) - (g / 3) * interval '1 second' from generate_series(1, $4) g returning id`, [p.id, who, at, n])).rows.map((r) => r.id)
    keys.push(...(await seed(b, 70, 'friends', t0)), ...(await seed(c, 400, 'tags', t0 - 1e6)), ...(await seed(b, 5, 'friends', t0 - 9e6)))
    const got = []; let next = null, empty = 0
    for (let i = 0; i < 20; i++) { const r = await a.call('moments', J({ limit: 15, ...(next && { before: next }) })); got.push(...r.posts.map((x) => x.id)); if (!r.posts.length) empty++; next = r.next; if (i === 1) { await post(b, { text: '翻到一半又發一則' }); await b.call('moment_drop', r.posts[14].id) } if (!next) break }
    assert.equal(next, undefined, '翻得到底'); assert.equal(new Set(got).size, got.length, '不重複'); assert.equal(got.length, 75, '同一秒的、中間夾著四百則看不到的，一則都不漏'); assert.ok(empty <= 2); assert.ok(!got.some((x) => keys.slice(70, 470).includes(x)))
    const r1 = await a.call('moments', J({ limit: 5 })); assert.deepEqual(r1.people[b.id].avatar === undefined && r1.people[b.id].face?.length, 10); const known = { [b.id]: r1.people[b.id].face }; assert.equal((await a.call('moments', J({ limit: 5 }), J(known))).people[b.id].avatar, undefined)
    await b.call('profile_set', null, img('face')); assert.ok((await a.call('moments', J({ limit: 5 }), J(known))).people[b.id].avatar.startsWith('data:image/png')); await fails(a.call('moments', J({ before: { at: 'x', id: 'y' } })), 'LINK_BAD')
    const kc = await post(a, { text: '很多留言' }); await db.query(`insert into public.warmth_link_moment_comments(id, moment, who, text) select gen_random_uuid(), $1, $2, '留言 ' || g from generate_series(1, 95) g`, [kc, b.id]); const m = (await a.call('moment', kc)).post; assert.equal(m.talks, 95); assert.equal(m.said.length, 40); const p2 = await a.call('moment_talk', kc, m.said[0].n), p3 = await a.call('moment_talk', kc, p2.said[0].n); assert.deepEqual([...p3.said, ...p2.said, ...m.said].map((x) => x.text), Array.from({ length: 95 }, (_, i) => '留言 ' + (i + 1)))
    ok('翻頁不重複、不漏；中間有人發文或刪文也一樣；頭像沒變不重傳')
    await leave()
  }

  // ---------- 卡片、檢舉、開放設定、帳號刪除 ----------
  {
    const a = await person('卡主'), b = await person('卡友'), c = await person('卡客'); const ab = await open(a, b), ac = await open(a, c), bc = await open(b, c), pic = await photo(a), group = (await a.call('group_create', '三人', [b.id, c.id])).id ?? (await a.call('rooms')).rooms.find((x) => x.kind === 'group').id
    const card = (p, room, k) => one('select public.warmth_link__card($1,$2,$3) v', p.id, room, J({ t: 'moment', id: k, title: '亂寫的標題' })), key = await post(a, { text: '只給卡友看的祕密', photos: [{ id: pic }], who: 'tags', people: [b.id] })
    let x = await card(a, ab, key); assert.deepEqual([x.t, x.id, x.title, x.sub, x.cover], ['moment', key, '只給卡友看的祕密', '卡主', pic]); for (const r of [ac, group, null]) { x = await card(a, r, key); assert.equal(x.title, '卡主的動態'); assert.ok(!J(x).includes(pic) && !J(x).includes('祕密'), '聊天室裡有人看不到，就只說是誰的動態') }
    x = await card(b, bc, key); assert.equal(x.title, '卡主的動態'); await gone(card(c, bc, key)); await a.call('moment_edit', key, J({ forward: false })); await fails(card(b, ab, key), 'LINK_FORBIDDEN'); assert.equal((await card(a, ab, key)).title, '只給卡友看的祕密'); assert.equal((await b.call('moment', key)).post.forward, false)
    const pub = await post(a, { text: '公開的', who: 'all' }); assert.equal((await card(b, bc, pub)).title, '公開的'); assert.equal((await b.call('moment_post', id(), J({ text: '推薦', card: { t: 'moment', id: pub } }))).post.card.title, '公開的')
    const later = await post(a, { text: '還沒', at: new Date(Date.now() + 36e5) }); await fails(card(a, ab, later), 'LINK_TOO_LATE')
    // 真的送進聊天室
    await a.call('send', ab, 'card', '', J({ card: { t: 'moment', id: key } })); const sent = (await b.call('messages', ab)).messages?.at(-1) ?? (await b.call('messages', ab)).at?.(-1); assert.ok(J(sent).includes('只給卡友看的祕密'))
    const ev = await one('select public.warmth_link__evidence_moment($1,$2) v', b.id, key); assert.equal(ev.target, a.id); assert.equal(ev.evidence.text, '只給卡友看的祕密'); await db.query('select public.warmth_link__hide_moment($1)', [key]); await gone(b.call('moment', key)); assert.equal((await a.call('moment', key)).post.state, 'hidden')
    // 寫的時候先看卡片：看完什麼紀錄都不留，別人的照樣擋；草稿裡的照片不會被當成沒人用的清掉
    await db.query(`create table public.probe(n int); create function public.warmth_link__card_probe(p_me uuid, p_room uuid, p_card jsonb) returns jsonb language plpgsql volatile as $f$ begin insert into public.probe values (1); return jsonb_build_object('id', p_me, 'title', '試一張', 'body', '[試] 一張'); end $f$`)
    assert.deepEqual(await a.call('moment_card', J({ t: 'probe', title: '亂寫的' })), { t: 'probe', id: a.id, title: '試一張' }); assert.equal(await one('select count(*)::int v from public.probe'), 0, '只是看看，不能記成分享過了')
    await b.call('moment_post', id(), J({ card: { t: 'probe' } })); assert.equal(await one('select count(*)::int v from public.probe'), 1); await fails(b.call('moment_card', J({ t: 'moment', id: later })), 'LINK_NOT_FOUND'); await fails(b.call('moment_card', J({ t: 'nothing' })), 'LINK_BAD'); await fails(b.call('moment_card', J('字')), 'LINK_BAD')
    const mine = await photo(a), theirs = await photo(b), loose = await photo(a); assert.deepEqual(await a.call('moment_draft', [mine, theirs, id()]), { kept: [mine] }); await db.query(`update public.warmth_link_media set at = now() - interval '3 days' where id = any ($1)`, [[mine, loose]]); await db.query('select public.warmth_link__base_sweep()')
    const left = async () => one('select coalesce(array_agg(id::text), array[]::text[]) v from public.warmth_link_media where id = any ($1)', [mine, loose]); assert.deepEqual(await left(), [mine]); assert.deepEqual(await a.call('moment_draft', []), { kept: [] }); await db.query('select public.warmth_link__base_sweep()'); assert.deepEqual(await left(), []); await fails(a.call('moment_draft', Array.from({ length: 25 }, id)), 'LINK_LIMIT')
    const stale = await photo(a), kept = await photo(b); await a.call('moment_draft', [stale]); await b.call('moment_draft', [kept]); await b.call('pref_set', 'draft:moment', J({ text: '還在寫' }), new Date()); await db.query(`update public.warmth_link_media set at = now() - interval '91 days' where id = any ($1)`, [[stale, kept]])
    await db.query('select public.warmth_link__moments_sweep()'); assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where media = any ($1)', [[stale, kept]]), 1, '草稿早就沒有了的才放掉')
    // 會有幾位看得到；一次開放很多位
    let r = await a.call('moment_reach', 'friends'); assert.deepEqual([r.n, r.friends, r.closed], [2, 2, 0]); r = await a.call('moment_reach', 'except', null, [b.id]); assert.deepEqual(r.ids, [c.id]); assert.equal((await a.call('moment_reach', 'me')).n, 0)
    r = await a.call('moment_doors', null, [b.id, c.id]); assert.deepEqual(r, { open: 0, friends: 2 }); assert.equal((await a.call('moment_reach', 'friends')).n, 0); await gone(b.call('moment', pub)); await a.call('moment_doors', [b.id, c.id, id()]); assert.equal((await b.call('moment', pub)).post.text, '公開的'); await b.call('moment_doors', null, null, null, [a.id]); assert.ok(!(await feed(b)).some((y) => y.author === a.id)); await b.call('moment_doors', null, null, [a.id]); assert.ok((await feed(b)).some((y) => y.author === a.id))
    // 只看特別關注：不含自己
    await set(b, a, { special: true }); await post(b, { text: '自己的' }); await post(c, { text: '不特別' }); assert.deepEqual([...new Set((await feed(b, { special: true })).map((y) => y.author))], [a.id])
    // 解除好友、刪帳號
    await b.call('moment_say', pub, id(), '留一句'); await b.call('unfriend', a.id).catch(() => a.call('unfriend', b.id)); await gone(one('select public.warmth_link__evidence_moment($1,$2) v', b.id, key)); assert.equal((await b.call('moment', pub)).post.pal, false, '不是好友了，公開的還看得到，但不能再留言'); await fails(b.call('moment_say', pub, id(), '再一句'), 'LINK_FORBIDDEN')
    await db.query('delete from public.warmth_link_profiles where id = $1', [a.id]); assert.equal(await one('select count(*)::int v from public.warmth_link_moments where author = $1', a.id), 0); assert.equal(await one(`select count(*)::int v from public.warmth_link_media_uses where ref = $1`, 'moment:' + key), 0)
    ok('分享成卡片只帶出大家都看得到的；檢舉有根據、能藏起來；開放設定一次改很多位；帳號刪掉就跟著清乾淨')
  }
})
console.log('朋友圈（真人）全部通過')
