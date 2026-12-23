// 名片工坊的伺服器檢查：自訂樣式只收數值清單、自由排版的零件、看不到的零件不送出、音樂與二維碼的條件。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270503_warmth_link_studio.sql', async ({ db, person, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const J = JSON.stringify, has = (x, t) => J(x).includes(t)
  const a = await person('阿落'), b = await person('藍瀨'), z = await person('路人')
  await a.call('request', b.code, ''); await b.call('respond', (await b.call('requests')).incoming.find((r) => r.from.id === a.id).id, true)
  const save = (p, card, patch) => p.call('card_save', card, J(patch), null), see = (p, card, as = null, code = null) => p.call('card', card, code, null, null, as)
  const put = async (p, mime, size) => { const m = id(), of = Math.ceil(size / 500000); for (let i = 0; i < of; i++) await p.call('media_put', m, 'data:' + mime + ';base64,' + Buffer.alloc(Math.min(500000, size - i * 500000), i + 1).toString('base64'), J({ part: i, of })); return m }
  const card = id(), data = [{ k: 'name', v: '阿落' }, { k: 'line', v: '日系文化' }, { k: 'mbti', v: 'INFP', see: 'friends' }, { k: 'motto', v: [{ t: '秘密' }], see: 'me' }, { k: 'pix', v: { hair: 'bob', hc: 2, sg: '1,2 3,4' } }]
  const look = (x) => save(a, card, { look: { theme: 'jirai', ...x } })
  await save(a, card, { purpose: 'daily', title: '日常', data, see: 'friends' })

  // ---------- 自訂樣式 ----------
  let r = await look({ css: [{ s: 'name', fs: 900, fg: '#AABBCC', bo: { w: 1, s: 'solid', c: '#ffffff' }, gr: { a: 90, c: ['#ffffff', '#00000080'] } }] })
  assert.deepEqual(r.look.css, [{ s: 'name', fs: 72, fg: '#aabbcc', bo: { w: 1, s: 'solid', c: '#ffffff' }, gr: { a: 90, c: ['#ffffff', '#00000080'] } }], '數值收在上下限裡，色碼小寫')
  for (const css of [
    '.name{color:red}', '@import url(//x)', { s: 'name' }, [{ s: 'body', fs: 20 }], [{ s: 'name', position: 'fixed' }], [{ s: 'name', fg: 'red' }], [{ s: 'name', fg: 'url(https://x.y/a)' }], [{ s: 'name', fg: '#fff;position:fixed' }],
    [{ s: 'name', fs: '20px' }], [{ s: 'name', bg: 'expression(1)' }], [{ s: 'name', ff: 'x' }], [{ s: 'name', sh: { x: 0, y: 0, b: 3, c: 'var(--x)' } }], [{ s: 'name', sh: '0 0 3px red' }], [{ s: 'name', gr: { a: 0, c: ['#ffffff'] } }], [{ s: 'name', gr: { a: 0, c: ['#ffffff', 'url(x)'] } }],
    [{ s: 'name', fs: 20 }, { s: 'name', fs: 21 }], ['x'], [{ fs: 20 }], [{ s: 'name', bo: { w: 1, s: 'groove', c: '#ffffff' } }]
  ]) await fails(look({ css }), 'LINK_BAD')
  await fails(look({ css: Array.from({ length: 41 }, () => ({ s: 'name', fs: 20 })) }), 'LINK_TOO_BIG')
  assert.equal((await look({ css: [] })).look.css, undefined)
  ok('自訂樣式只收解析好的數值；字串、網址、沒看過的零件與屬性一律退回')

  // ---------- 自由排版 ----------
  const part = (t, x = {}) => ({ t, x: 100, y: 100, w: 80, ...x })
  r = await look({ layout: [part('f', { k: 'name', z: 999, evil: '<b>', c: 'red', fo: 'serif', r: 400 }), part('zzz'), part('img', { img: 'javascript:1' }), part('txt', { tx: '<img src=x onerror=alert(1)>' }), part('stk', { k: 'star' }), part('bdg', { k: 'king' })] })
  assert.deepEqual(r.look.layout[0], { t: 'f', x: 100, y: 100, w: 80, k: 'name', z: 160, fo: 'serif', r: 180, i: 'p1' })
  assert.deepEqual(r.look.layout.map((x) => x.t), ['f', 'txt', 'stk'], '不認得的、沒有圖的、沒拿到的徽章都不收'); assert.equal(new Set(r.look.layout.map((x) => x.i)).size, 3)
  await fails(look({ layout: Array.from({ length: 41 }, () => part('stk', { k: 'star' })) }), 'LINK_TOO_BIG'); await fails(look({ layout: [{ t: 'stk', k: 'star' }] }), 'LINK_BAD'); await fails(look({ layout: [part('txt', { tx: 'x'.repeat(121) })] }), 'LINK_TOO_BIG')
  assert.deepEqual((await look({ back: { k: 'grad', a: '#FFFFFF', b: 'url(x)', g: 999 }, fx: { k: 'snow', n: 9, c: 'x' } })).look, { theme: 'jirai', back: { k: 'grad', a: '#ffffff', g: 360 }, fx: { k: 'snow', n: 3 } })
  assert.equal((await look({ back: { k: 'fixed' }, fx: { k: 'evil' } })).look.fx, undefined)
  for (const frame of ['https://evil.example/f.png', '//evil.example/f', { src: 'https://evil.example/f' }]) assert.equal((await look({ frame })).look.frame, undefined, '頭像框只收編號'); assert.equal((await look({ frame: 'sweet-5-0' })).look.frame, 'sweet-5-0')
  ok('零件的設定照表收：多的鍵、壞的顏色、超出範圍的數值都不會存進去')

  // ---------- 看不到的零件不送出 ----------
  const L = { layout: [part('f', { k: 'name', i: 'a' }), part('f', { k: 'mbti', i: 'b' }), part('f', { k: 'motto', i: 'c' }), part('txt', { tx: '只給好友', see: 'friends', i: 'd' }), part('txt', { tx: '自己的筆記', see: 'me', i: 'e' }), part('person', { i: 'f' }), part('radar', { i: 'g' }), part('qr', { i: 'h' })], opt: { qr: true, foot: 'X' } }
  await look(L); const ids = (c) => c.look.layout.map((x) => x.i).join('')
  assert.equal(ids(await see(a, card)), 'abcdefgh'); let v = await see(b, card); assert.equal(ids(v), 'abdf'); assert.ok(!has(v, '自己的筆記')); assert.ok(!has(v, '"see"')); assert.equal(v.code, undefined); assert.equal(v.look.opt.qr, undefined); assert.equal(v.look.opt.foot, 'X')
  await save(a, card, { see: 'public' }); v = await see(z, card); assert.equal(ids(v), 'afh', '陌生人：好友限定的欄位與零件都不在'); assert.ok(!has(v, '只給好友')); assert.match(v.code, /./, '畫得出二維碼')
  assert.equal(ids(await see(a, card, 'other')), 'afh'); assert.equal(ids(await see(b, card)), 'abdfh')
  await b.call('card_keep', card, true, null, null); const k = (await b.call('card_kept', '{}')); assert.ok(!has(k, '自己的筆記'), '名片夾裡也沒有')
  await look({ layout: [part('txt', { tx: '全部藏起來', see: 'me' })] }); assert.deepEqual((await see(z, card)).look.layout, [], '全部都看不到時還是自由排版，不會變回別的樣子')
  await look({ theme: 'mist' }); assert.equal((await see(z, card)).code, undefined, '沒有放二維碼就不送分享碼')
  ok('零件自己的可見範圍、欄位的可見範圍都由伺服器拿掉；分享碼只在公開又有放二維碼時才送')

  // ---------- 音樂 ----------
  const song = await put(a, 'audio/mpeg', 60000), big = await put(a, 'audio/mpeg', 2200000), other = await put(b, 'audio/mpeg', 5000), pic = await put(a, 'image/png', 400)
  await fails(look({ music: { snd: song, t: '晴天雨' } }), 'LINK_BAD'); await fails(look({ music: { snd: big, ok: true } }), 'LINK_TOO_BIG'); await fails(look({ music: { snd: other, ok: true } }), 'LINK_BAD'); await fails(look({ music: { snd: pic, ok: true } }), 'LINK_BAD'); await fails(look({ music: { snd: 'x', ok: true } }), 'LINK_BAD')
  await look({ music: { snd: song, t: '晴天雨', secs: 90, ok: true }, back: { k: 'img', img: pic } }); assert.equal((await db.query('select count(*)::int n from warmth_link_media_uses where media = any($1)', [[song, pic]])).rows[0].n, 2, '用到的檔案有記下來，不會被清掉')
  assert.match((await z.call('media', song)).data, /^data:audio/, '看名片的人聽得到')
  ok('音樂要本人上傳、2 MB 以內、勾選過有權使用')

  // ---------- 像素身分證的證號 ----------
  await save(a, card, { see: 'public', look: { theme: 'idcard' } }); const uid = (await db.query('select uid from warmth_link_profiles where id=$1', [a.id])).rows[0].uid
  assert.equal(String((await see(z, card)).owner.uid), String(uid)); await a.call('privacy', J({ uid: false }))
  assert.equal((await see(z, card)).owner.uid, undefined, '關掉用 UID 找到我，證號就不送')
  await look({ theme: 'mist' }); assert.equal((await see(z, card)).owner.uid, undefined)
  await save(a, card, { alias: true, see: 'link', look: { theme: 'idcard' } }); const code = (await see(a, card)).code, al = await see(z, null, null, code); assert.equal(al.owner, undefined); assert.ok(!has(al, String(uid)), '另一個身分的身分證不會有 UID')
  ok('證號只給可以用 UID 找到他的人；另一個身分永遠沒有')
  // 內部函式不能從外面叫
  const open = (await db.query("select proname from pg_proc where proname in ('warmth_link__pc_css','warmth_link__pc_layout','warmth_link__pc_look','warmth_link__pc_lookfor','warmth_link__pc_json','warmth_link__pc_shape') and has_function_privilege('authenticated', oid, 'execute')")).rows
  assert.deepEqual(open, []); ok('內部函式沒有對外開放')
})
