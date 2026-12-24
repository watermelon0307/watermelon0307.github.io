// 共享空間、默契問答、AI 主持人在伺服器上的規則：答案什麼時候打得開、謎底誰拿得到、發牌和開票、通知。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), FILE = '../../supabase/migrations/20270337_warmth_link_stage.sql'
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const sql = await readFile(new URL(FILE, import.meta.url), 'utf8')
  await db.query(sql); await db.query(sql)
  await db.query(`create table if not exists public.warmth_push_subs (id uuid primary key default gen_random_uuid(), user_id uuid not null);
    create table if not exists public.warmth_push_queue (id text primary key, user_id uuid not null, device_id text, kind text not null check (kind in ('message', 'call', 'reminder', 'nudge')), title text not null check (char_length(title) <= 60),
      body text not null check (char_length(body) <= 120), url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz, created_at timestamptz not null default now())`)
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    await run('insert into public.warmth_push_subs(user_id) values ($1)', p.uid)
    const bind = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => bind(args[x])))).rows[0].v }
    p.sql = (q) => s.c.query(q)
    p.put = async (room, app, kind, item, opt = {}) => { const r = await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null }); return opt.raw ? r : r.item }
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    p.sync = (room, app) => p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })
    p.one = async (room, app, item) => (await p.sync(room, app)).items.find((x) => x.id === item)
    p.kids = async (room, app, item) => (await p.sync(room, app)).items.filter((x) => x.parent === item).sort((x, y) => x.rev - y.rev)
    p.deal = async (room, play, opt = {}, at = id()) => (await p.rpc('host_deal', { p_room: room, p_id: at, p_play: play, p_opt: opt })).item
    p.act = async (game, act, data = {}, turn = id()) => (await p.rpc('host_act', { p_id: game, p_turn: turn, p_act: act, p_data: data })).item
    p.peek = (game) => p.rpc('host_peek', { p_id: game })
    p.news = async () => { const r = await run('select title, body, url, tag from public.warmth_push_queue where user_id = $1 and sent_at is null and cancelled_at is null order by tag', p.uid); await run('update public.warmth_push_queue set sent_at = now() where user_id = $1', p.uid); return r }
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('一禾'), b = await join('阿哲'), c = await join('小滿'), d = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); await friend(a, d)
  const group = (await a.call('group_create', '週五桌遊', [b.id, c.id, d.id])).room, quiet = () => Promise.all([a, b, c, d].map((x) => x.news()))
  await quiet()

  // ---------- 共享空間 ----------
  const flat = await a.put(ab, 'nest', 'room', { title: '公寓', data: { w: 60, d: 60, 'o:a': { k: 'sofa', x: 1 }, 'o:b': { k: 'lamp', x: 5 } } })
  const moved = await b.put(ab, 'nest', 'room', { data: { 'o:b': { k: 'lamp', x: 9 }, 'o:a': null } }, { id: flat.id, ver: flat.ver }); assert.deepEqual([moved.data['o:b'].x, 'o:a' in moved.data], [9, false])
  assert.equal((await a.put(ab, 'nest', 'room', { data: { 'o:b': { k: 'lamp', x: 1 } } }, { id: flat.id, ver: flat.ver, raw: true })).conflict, true, '看到的是舊的，不蓋掉對方剛挪的')
  const step = await b.put(ab, 'nest', 'visit', { parent: flat.id, data: { k: 'step', at: 1, n: 1 } }); await fails(a.put(ab, 'nest', 'visit', { data: { k: 'step', at: 2, n: 9 } }, { id: step.id, ver: 1 }), 'LINK_FORBIDDEN')
  await fails(z.put(ab, 'nest', 'visit', { parent: flat.id, body: '路過' }), 'LINK_'); await fails(z.sync(ab, 'nest'), 'LINK_')
  for (let i = 1; i < 12; i++) await a.put(ab, 'nest', 'room', { title: '第 ' + i + ' 間' }); await fails(a.put(ab, 'nest', 'room', { title: '第十三間' }), 'LINK_LIMIT')
  ok('共享空間：一件家具一個鍵，兩個人各挪各的；別人的腳印不能改；最多十二間；外人看不到')

  // ---------- 默契問答 ----------
  await quiet()
  const day = id(), q1 = await a.put(ab, 'tacit', 'round', { title: '每天一題', data: { qs: ['早上第一件事'], people: [a.id, b.id], day: '2026-12-23' } }, { id: day })
  const twice = await b.put(ab, 'tacit', 'round', { title: '每天一題', data: { qs: ['早上第一件事'], people: [a.id, b.id], day: '2026-12-23' } }, { id: day, raw: true }); assert.equal(twice.again, true); assert.equal(twice.item.author, a.id, '兩個人同時打開今天這題，還是同一題')
  const aa = await a.put(ab, 'tacit', 'answer', { parent: q1.id, body: '先看窗外', data: { a: ['先看窗外'] } })
  let seen = await b.one(ab, 'tacit', aa.id); assert.equal(seen.sealed, 'both'); assert.equal(seen.body, ''); assert.deepEqual(seen.data, {}); assert.ok(!JSON.stringify(await b.sync(ab, 'tacit')).includes('窗外'))
  let n = await b.news(); assert.deepEqual(n.map((x) => [x.title, x.body, x.url]), [['一禾', '寫好答案了，換你', `/link/mini/${ab}/tacit/${q1.id}`]]); assert.equal((await a.news()).length, 0)
  const bb = await b.put(ab, 'tacit', 'answer', { parent: q1.id, data: { a: ['賴床'] } }); assert.equal((await b.one(ab, 'tacit', aa.id)).data.a[0], '先看窗外'); assert.equal((await a.one(ab, 'tacit', bb.id)).data.a[0], '賴床')
  n = await a.news(); assert.equal(n.length, 1); assert.match(n[0].body, /對答案/); assert.ok(!JSON.stringify(n).includes('賴床'))
  await fails(b.put(ab, 'tacit', 'answer', { parent: q1.id, data: { a: ['改一下'] } }), 'LINK_ALREADY')
  await b.mark(aa.id, 'judge', { j: 'o' }); await fails(a.mark(aa.id, 'judge', { j: 'o' }), 'LINK_FORBIDDEN'); assert.deepEqual((await a.one(ab, 'tacit', aa.id)).marks.map((m) => [m.p, m.v.j]), [[b.id, 'o']])
  const round = await a.put(group, 'tacit', 'round', { title: '食物', data: { qs: ['x'], people: [a.id, b.id, c.id] } }); await quiet()
  await c.put(group, 'tacit', 'answer', { parent: round.id, data: { a: [1] } }); assert.deepEqual([(await a.news()).length, (await b.news()).length, (await d.news()).length], [1, 1, 0], '沒有被算進這一回的人不用通知')
  await a.put(group, 'tacit', 'round', { state: 'done' }, { id: round.id, ver: 1 }); await fails(b.put(group, 'tacit', 'answer', { parent: round.id, data: { a: [2] } }), 'LINK_TOO_LATE'); assert.equal((await b.kids(group, 'tacit', round.id))[0].data.a[0], 1)
  const own = await a.put(ab, 'tacit', 'book', { title: '上班族限定', data: { 'q:a': { v: '第一題', n: 1 } } }); const more = await b.put(ab, 'tacit', 'book', { data: { 'q:b': { v: '第二題', n: 2 } } }, { id: own.id, ver: 1 }); assert.equal(Object.keys(more.data).length, 2)
  ok('默契問答：都寫了才打開，看不到內容也看不到長度；同一天兩個人是同一題；猜的對不對由本人說；通知不帶答案')

  // ---------- 海龜湯 ----------
  await quiet()
  const shelf = await a.rpc('host_shelf', { p_room: group }), text = JSON.stringify(shelf); assert.ok(shelf.soups.length >= 24); assert.ok(shelf.words >= 100 && shelf.pairs >= 100)
  const [{ truth, keys, cards }] = await run('select truth, keys, cards from public.warmth_host_soups where no = 1'); assert.ok(!text.includes(truth.slice(0, 12)) && !text.includes(keys[0]), '節目單沒有湯底'); await fails(z.rpc('host_shelf', { p_room: group }), 'LINK_')
  const gid = id(), soup = await a.deal(group, 'soup', { no: 1, by: 'me', who: [a.id, b.id, c.id, z.id] }, gid); assert.equal(soup.duty, a.id); assert.deepEqual(soup.data.who, [a.id, b.id, c.id], '不在聊天室的人不會進來')
  assert.equal((await a.rpc('host_deal', { p_room: group, p_id: gid, p_play: 'soup', p_opt: { no: 1 } })).again, true); await fails(b.deal(group, 'soup', { no: 1, by: 'card' }), 'LINK_ALREADY'); await fails(b.deal(group, 'soup', { no: 999 }), 'LINK_NOT_FOUND'); await fails(z.deal(group, 'soup', { no: 2 }), 'LINK_')
  n = await b.news(); assert.equal(n.length, 1); assert.match(n[0].body, /海龜湯/); assert.equal((await d.news()).length, 0)
  assert.equal((await a.peek(gid)).truth, truth); await fails(b.peek(gid), 'LINK_FORBIDDEN'); await fails(z.peek(gid), 'LINK_')
  for (const p of [a, b]) assert.ok(!JSON.stringify([await p.sync(group, 'host'), await p.rpc('mini_get', { p_ids: [gid] })]).includes(truth.slice(0, 12)), '同步的資料沒有湯底，主持人也要另外拿')
  // 不能動手腳
  for (const x of [{ duty: b.id }, { data: { by: 'ai' } }, { body: '改湯面' }, { state: 'zz' }]) await fails(a.put(group, 'host', 'game', x, { id: gid, ver: soup.ver }), 'LINK_FORBIDDEN')
  await fails(a.put(ab, 'host', 'game', { data: { play: 'spy' } }), 'LINK_BAD'); await fails(b.put(group, 'host', 'turn', { parent: gid, body: '假線索', data: { k: 'card', v: 'y' } }), 'LINK_BAD'); await fails(b.act(gid, 'card'), 'LINK_FORBIDDEN')
  const ask = await b.put(group, 'host', 'turn', { parent: gid, body: '鞋子壞了嗎', data: { k: 'ask' } }); n = await a.news(); assert.deepEqual(n.map((x) => [x.title, x.body]), [['阿哲', '問了一題，等你回答']]); assert.equal((await c.news()).length, 1, '開局那一則'); await fails(b.mark(ask.id, 'say', { v: 'y' }), 'LINK_FORBIDDEN')
  await a.mark(ask.id, 'say', { v: 'y', t: '每一雙都壞了' }); assert.match((await b.news())[0].body, /回答你了/); await c.mark(ask.id, 'like'); assert.equal((await b.news()).length, 0)
  const t1 = id(); await a.act(gid, 'card', {}, t1); await a.act(gid, 'card', {}, t1); let line = (await b.kids(group, 'host', gid)).filter((x) => x.data.k === 'card'); assert.deepEqual([line.length, line[0].body, line[0].data.v], [1, cards[0][0], cards[0][1]], '重送不會翻兩張')
  await fails(b.act(gid, 'end'), 'LINK_FORBIDDEN'); const done = await a.act(gid, 'end', { how: 'solved', who: b.id }); assert.equal(done.state, 'done'); assert.equal(done.data.end.who, b.id); assert.equal((await b.one(group, 'host', gid)).vault.truth, truth); assert.equal((await c.peek(gid)).truth, truth)
  await fails(a.put(group, 'host', 'game', { state: '' }, { id: gid, ver: done.ver }), 'LINK_TOO_LATE'); await fails(b.put(group, 'host', 'turn', { parent: gid, body: '還有', data: { k: 'ask' } }), 'LINK_TOO_LATE'); await fails(a.act(gid, 'card'), 'LINK_TOO_LATE')
  assert.equal((await b.rpc('host_shelf', { p_room: group })).soups.find((x) => x.no === 1).done, true); assert.equal((await b.deal(group, 'soup', { no: 1, by: 'card' })).data.no, 1, '喝完的可以再來一次')
  // 沒有人主持：翻線索。兩個人的聊天，對方也可以喊停
  const cardG = await a.deal(ab, 'soup', { no: 20, by: 'card' }); assert.equal(cardG.duty, undefined); await fails(a.peek(cardG.id), 'LINK_FORBIDDEN'); for (let i = 0; i < 5; i++) await (i % 2 ? a : b).act(cardG.id, 'card'); await fails(a.act(cardG.id, 'card'), 'LINK_LIMIT'); assert.equal((await b.act(cardG.id, 'end')).state, 'done')
  // 自己寫的湯；AI 出題的空碗由伺服器寫進去
  await fails(a.deal(ab, 'soup', { title: '沒有底', face: '湯面' }), 'LINK_BAD'); const mine = await b.deal(ab, 'soup', { title: '便當', face: '每天都帶兩個便當', truth: '另一個是給樓下的流浪貓' }); assert.ok(!JSON.stringify(await a.sync(ab, 'host')).includes('流浪貓')); await fails(a.put(ab, 'host', 'game', { duty: a.id }, { id: mine.id, ver: 1 }), 'LINK_FORBIDDEN')
  assert.equal((await a.put(ab, 'host', 'game', { state: 'done' }, { id: mine.id, ver: 1 })).vault.truth, '另一個是給樓下的流浪貓', '不玩了，看湯底')
  const ai = await a.deal(ab, 'soup', { by: 'ai' }); await run(`update public.warmth_mini_items set title = '空房間', body = '湯面', data = data - 'blank', vault = '{"truth":"祕密湯底"}' where id = $1`, ai.id); assert.ok(!JSON.stringify(await b.sync(ab, 'host')).includes('祕密湯底')); assert.equal((await b.act(ai.id, 'end', { how: 'solved', who: b.id })).vault.truth, '祕密湯底')
  ok('海龜湯：湯底只有主持人另外拿得到，結束才公開；不能改主持人、不能冒充、不能倒回去；線索一次一張')

  // ---------- 禁語 ----------
  await quiet()
  await fails(a.deal(ab, 'taboo', { who: [a.id] }), 'LINK_BAD')
  let g = await a.deal(ab, 'taboo', { who: [a.id, b.id], goal: 4, lv: 1 }); assert.equal(g.duty, a.id); assert.equal(g.data.n, 1); const { word, ban } = await a.peek(g.id); assert.equal(word.length, g.data.len); assert.equal(ban.length, 5); await fails(b.peek(g.id), 'LINK_FORBIDDEN')
  await fails(b.act(g.id, 'say', { say: '貓' }), 'LINK_BAD'); await fails(a.act(g.id, 'say', { say: '就是 ' + ban[0] + ' 啊' }), 'LINK_BAD'); if (/[一-鿿]/.test(word)) await fails(a.act(g.id, 'say', { say: '有「' + [...word][0] + '」' }), 'LINK_BAD')
  await quiet(); await a.act(g.id, 'say', { say: '嗯嗯那個啦' }); n = await b.news(); assert.match(n.at(-1).body, /換你猜/); assert.ok(!JSON.stringify(await b.sync(ab, 'host')).includes(word))
  await b.act(g.id, 'say', { say: '絕對不是這個' }); const hit = id(); g = await b.act(g.id, 'say', { say: '是 ' + word + ' 嗎？' }, hit); assert.deepEqual([g.data.hits, g.data.n, g.duty], [1, 2, b.id]); await b.act(g.id, 'say', { say: word }, hit); assert.equal((await b.one(ab, 'host', g.id)).data.hits, 1, '重送不會多算')
  assert.deepEqual((await a.kids(ab, 'host', g.id)).map((x) => x.data.k), ['clue', 'miss', 'hit']); await fails(a.peek(g.id), 'LINK_FORBIDDEN'); const w2 = (await b.peek(g.id)).word; assert.notEqual(w2, word)
  const simp = (await run('select public.warmth_link__stage_flat($1) v', w2))[0].v; await b.act(g.id, 'say', { say: '嗯嗯那個啦' }); g = await a.act(g.id, 'say', { say: simp }); assert.equal(g.data.hits, 2, '繁簡都算對')
  g = await a.act(g.id, 'pass'); assert.equal(g.duty, b.id); await fails(b.put(ab, 'host', 'turn', { parent: g.id, body: word, data: { k: 'hit' } }), 'LINK_BAD'); g = await b.act(g.id, 'pass'); assert.equal(g.state, 'done'); assert.equal(g.duty, undefined); assert.equal(g.vault.used.length, 4)
  const [first] = (await a.kids(ab, 'host', g.id)); await fails(a.put(ab, 'host', 'turn', { body: '改掉' }, { id: first.id, ver: 1 }), 'LINK_FORBIDDEN')
  ok('禁語：詞只有出題的人看得到；線索不能有題目的字和禁語；猜中換人換詞；繁簡、客氣話都算')

  // ---------- 誰是臥底 ----------
  await quiet()
  await fails(a.deal(ab, 'spy', { who: [a.id, b.id] }), 'LINK_BAD'); const four = [a, b, c, d]
  let s = await a.deal(group, 'spy', { who: four.map((p) => p.id), lv: 1 }); const words = {}; for (const p of four) words[p.id] = (await p.peek(s.id)).word
  const tally = {}; for (const w of Object.values(words)) tally[w] = (tally[w] || 0) + 1; assert.deepEqual(Object.values(tally).sort(), [1, 3]); const spy = four.find((p) => tally[words[p.id]] === 1), folk = four.filter((p) => p !== spy)
  assert.equal('vault' in (await b.one(group, 'host', s.id)), false); await fails(a.act(s.id, 'say', { say: '這個是' + words[a.id] }), 'LINK_BAD'); await fails(a.act(s.id, 'vote', { who: b.id }), 'LINK_TOO_LATE')
  await quiet(); for (const p of four.slice(0, 3)) s = await p.act(s.id, 'say', { say: '我的說法 ' + p.nickname }); assert.equal(s.data.step, 'say'); assert.equal(s.data.did.length, 3); assert.equal((await d.kids(group, 'host', s.id)).length, 0, '還沒到齊，看不到別人寫了什麼'); assert.equal((await a.peek(s.id)).say, '我的說法 ' + a.nickname)
  s = await d.act(s.id, 'say', { say: '我最後說' }); assert.equal(s.data.step, 'vote'); assert.equal((await a.kids(group, 'host', s.id)).length, 4); assert.match((await b.news()).at(-1).body, /換你投票/)
  await fails(a.act(s.id, 'vote', { who: a.id }), 'LINK_BAD'); await fails(b.act(s.id, 'go'), 'LINK_FORBIDDEN')
  const [f1, f2, f3] = folk; await spy.act(s.id, 'vote', { who: f1.id }); await f1.act(s.id, 'vote', { who: f2.id }); await f2.act(s.id, 'vote', { who: f1.id }); s = await f3.act(s.id, 'vote', { who: f1.id })
  assert.deepEqual([s.data.alive.length, s.data.r, s.data.step, s.state], [3, 2, 'say', undefined]); let out = (await a.kids(group, 'host', s.id)).at(-1); assert.deepEqual([out.data.k, out.data.out, out.data.spy, out.author], ['out', f1.id, false, undefined]); assert.equal(out.data.votes[spy.id], f1.id); await fails(f1.act(s.id, 'say', { say: '我還在' }), 'LINK_FORBIDDEN')
  await spy.act(s.id, 'say', { say: '第二輪' }); s = await a.act(s.id, 'go').catch(async (e) => { if (!/LINK_/.test(e.message)) throw e; return null }) || s; assert.equal(s.data.step, 'vote', '開局的人可以不等了')
  await f2.act(s.id, 'vote', { who: spy.id }); await spy.act(s.id, 'vote', { who: f2.id }); s = await f3.act(s.id, 'vote', { who: spy.id }); assert.deepEqual([s.state, s.data.win], ['done', 'folk']); assert.equal((await b.one(group, 'host', s.id)).vault.words[spy.id], words[spy.id])
  // 剩兩個人還沒抓到，臥底贏；有人離開就當作出局
  s = await a.deal(group, 'spy', { who: [a.id, b.id, c.id] }); const w3 = {}; for (const p of [a, b, c]) w3[p.id] = (await p.peek(s.id)).word; const odd = [a, b, c].find((p) => [a, b, c].filter((q) => w3[q.id] === w3[p.id]).length === 1), rest = [a, b, c].filter((p) => p !== odd)
  for (const p of [a, b, c]) await p.act(s.id, 'say', { say: '嗯' }); await odd.act(s.id, 'vote', { who: rest[0].id }); await rest[1].act(s.id, 'vote', { who: rest[0].id }); s = await rest[0].act(s.id, 'vote', { who: odd.id }); assert.deepEqual([s.state, s.data.win], ['done', 'spy'])
  ok('誰是臥底：每個人只拿得到自己的詞；都說完才一起打開、都投完才開票；平民贏、臥底贏、不等了')

  // ---------- 不需要謎底的玩法 ----------
  await quiet()
  const have = await a.put(group, 'host', 'game', { title: '我有你沒有', data: { play: 'have', who: [a.id, b.id, c.id], n: 5 } }); assert.match((await b.news())[0].body, /我有你沒有/); await quiet(); const h1 = await a.put(group, 'host', 'turn', { parent: have.id, body: '在飛機上哭過', data: { k: 'have' } }); await b.mark(h1.id, 'have', 'n'); await fails(a.mark(h1.id, 'have', 'y'), 'LINK_FORBIDDEN'); assert.match((await c.news())[0].body, /你呢/); assert.equal((await d.news()).length, 0)
  await fails(d.act(have.id, 'end'), 'LINK_FORBIDDEN'); assert.equal((await b.act(have.id, 'end')).state, 'done')
  const truthG = await a.put(ab, 'host', 'game', { title: '真心話', data: { play: 'truth', who: [a.id, b.id] } }); await quiet(); const tq = await a.put(ab, 'host', 'turn', { parent: truthG.id, body: '最近一次說謊', data: { k: 'q', to: b.id } }); assert.match((await b.news())[0].body, /問了你一題/); await b.put(ab, 'host', 'turn', { parent: truthG.id, body: '說我在路上了', data: { k: 'a', of: tq.id, to: a.id } }); n = await a.news(); assert.match(n[0].body, /回答你了/); assert.ok(!JSON.stringify(n).includes('路上'))
  await fails(a.put(ab, 'host', 'game', { data: { play: 'have' } }, { id: truthG.id, ver: 1 }), 'LINK_BAD')
  const table = await a.put(group, 'host', 'game', { title: '桌遊之夜', data: { play: 'table', who: [a.id, b.id, c.id] } }); await b.act(table.id, 'roll', { n: 3, d: 6 }); await c.act(table.id, 'draw'); const [r1, r2] = await a.kids(group, 'host', table.id); assert.equal(r1.data.v.length, 3); assert.ok(r1.data.v.every((x) => x >= 1 && x <= 6)); assert.deepEqual([...r2.data.v].sort(), [a.id, b.id, c.id].sort()); await fails(b.put(group, 'host', 'turn', { parent: table.id, data: { k: 'roll', d: 6, v: [6, 6, 6] } }), 'LINK_BAD'); await fails(b.act(table.id, 'say', { say: 'x' }), 'LINK_BAD')
  await fails(b.put(group, 'host', 'turn', { body: '沒有上層', data: { k: 'ask' } }), 'LINK_BAD')
  ok('我有你沒有、真心話、桌遊：骰子只能由主持人丟；只通知有份的人')

  // ---------- 誰能進來 ----------
  await b.call('unfriend', a.id); await fails(a.deal(ab, 'soup', { no: 3, by: 'card' }), 'LINK_NOT_FRIEND'); await fails(a.act(truthG.id, 'end'), 'LINK_NOT_FRIEND'); await fails(b.act(truthG.id, 'end'), 'LINK_FORBIDDEN'); assert.ok((await a.sync(ab, 'host')).items.length > 3, '留下的人還看得到舊的')
  await c.call('leave', group); await fails(c.act(table.id, 'roll'), 'LINK_FORBIDDEN'); await fails(c.rpc('host_shelf', { p_room: group }), 'LINK_FORBIDDEN')
  const [{ n: open }] = await run("select count(*)::int n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'warmth\\_link\\_\\_stage%' and has_function_privilege('authenticated', p.oid, 'execute')"); assert.equal(open, 0)
  for (const t of ['soups', 'words', 'pairs']) await assert.rejects(a.sql('select 1 from public.warmth_host_' + t), /permission denied/)
  ok('不是好友了只能看、離開群組就碰不到；題庫和內部函式都沒有開放')
})
console.log('m10: ok')
