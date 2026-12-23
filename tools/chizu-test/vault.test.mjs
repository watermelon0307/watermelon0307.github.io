// 密碼箱的加密、產生密碼、檢查碼。不開瀏覽器：node --test tools/chizu-test/vault.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const at = (f) => import(`../../chizu/modules/vault/${f}.mjs`);
const C = await at('crypt'), G = await at('gen'), K = await at('kinds'), { checkup } = await at('health');
const FAST = { iterations: 1000 };                                                   // 次數寫在 head 裡，測試用少一點比較快
const PASS = '起司蛋糕-maple-otter-27';

test('預設次數至少 60 萬，而且次數跟著 head 走', async () => {
  assert.ok(C.ITERATIONS >= 600000);
  const { head } = await C.createVault(PASS); assert.equal(head.pass.iterations, C.ITERATIONS); assert.equal(head.code.iterations, C.ITERATIONS);
  assert.ok(await C.openVault(head, { password: PASS }));
});
test('主密碼、復原碼打得開；錯的打不開；拿到的金鑰不能匯出', async () => {
  const { head, key, code } = await C.createVault(PASS, FAST), row = await C.seal(key, 'row', 'a', { 標題: '銀行', 密碼: 'p@ss' });
  for (const by of [{ password: PASS }, { password: PASS.normalize('NFD') }, { code }, { code: code.toLowerCase().replace(/-/g, ' ') }]) assert.deepEqual(await C.unseal(await C.openVault(head, by), 'row', 'a', row), { 標題: '銀行', 密碼: 'p@ss' });
  for (const by of [{ password: PASS + ' ' }, { password: '' }, { code: C.newCode() }, { code: '' }, { device: { id: new Uint8Array(3), secret: new Uint8Array(32) } }]) await assert.rejects(C.openVault(head, by), { code: 'wrong' });
  assert.equal(key.extractable, false); await assert.rejects(crypto.subtle.exportKey('raw', key));
  assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/);
});
test('動到任何一個位元、換了位置、換了次數，都打不開', async () => {
  const { head, key } = await C.createVault(PASS, FAST), row = await C.seal(key, 'row', 'a', { v: 1 });
  for (const at of [0, 40, row.box.length - 1]) { const box = row.box.slice(); box[at] ^= 1; await assert.rejects(C.unseal(key, 'row', 'a', { iv: row.iv, box }), { code: 'damaged' }); }
  const iv = row.iv.slice(); iv[0] ^= 1; await assert.rejects(C.unseal(key, 'row', 'a', { iv, box: row.box }), { code: 'damaged' });
  await assert.rejects(C.unseal(key, 'row', 'b', row), { code: 'damaged' }); await assert.rejects(C.unseal(key, 'part', 'a', row), { code: 'damaged' });
  const box = head.pass.box.slice(); box[5] ^= 1; await assert.rejects(C.openVault({ ...head, pass: { ...head.pass, box } }, { password: PASS }), { code: 'wrong' });
  await assert.rejects(C.openVault({ ...head, pass: { ...head.pass, iterations: 1 } }, { password: PASS }), { code: 'wrong' });
});
test('改主密碼：每一筆都不用重做，舊的主密碼失效，復原碼照樣能用', async () => {
  const { head, key, code } = await C.createVault(PASS, FAST), row = await C.seal(key, 'row', 'a', 'x');
  const { head: next } = await C.rewrap(head, { password: PASS }, { password: '新的主密碼-river' }, FAST);
  assert.equal(await C.unseal(await C.openVault(next, { password: '新的主密碼-river' }), 'row', 'a', row), 'x'); assert.equal(await C.unseal(await C.openVault(next, { code }), 'row', 'a', row), 'x');
  await assert.rejects(C.openVault(next, { password: PASS }), { code: 'wrong' }); await assert.rejects(C.rewrap(head, { password: '亂猜' }, { password: 'x' }, FAST), { code: 'wrong' });
  const secret = C.randomBytes(32), id = C.randomBytes(16), { head: withDevice } = await C.rewrap(next, { code }, { device: { id, secret, salt: C.randomBytes(32), name: '手機' } }, FAST);
  assert.equal(await C.unseal(await C.openVault(withDevice, { device: { id, secret } }), 'row', 'a', row), 'x');
  await assert.rejects(C.openVault(withDevice, { device: { id, secret: C.randomBytes(32) } }), { code: 'wrong' });
});
test('長度也看不出來：短的都一樣大，每次的亂數都不同', async () => {
  const { key } = await C.createVault(PASS, FAST), a = await C.seal(key, 'row', 'a', null), b = await C.seal(key, 'row', 'b', { title: '長一點'.repeat(100) }), c = await C.seal(key, 'row', 'a', null);
  assert.equal(a.box.length, b.box.length); assert.notDeepEqual(a.box, c.box); assert.notDeepEqual(a.iv, c.iv);
});
test('照片切成一樣大的小塊，少一塊、換順序都會拒絕', async () => {
  const { key } = await C.createVault(PASS, FAST), bytes = C.randomBytes(60000), big = new Uint8Array(150000).map((_, i) => bytes[i % 60000]), { ref, rows } = await C.sealBytes(key, big);
  assert.equal(rows.length, 3); assert.ok(rows.every(([, r]) => r.box.length === 65536)); assert.deepEqual(await C.unsealBytes(key, ref, rows.map(([, r]) => r)), big);
  await assert.rejects(C.unsealBytes(key, ref, [rows[1][1], rows[0][1], rows[2][1]]), { code: 'damaged' }); await assert.rejects(C.unsealBytes(key, ref, [rows[0][1], rows[1][1]]), { code: 'damaged' });
});
test('單獨上鎖的一包：對的密碼才打得開', async () => {
  const text = await C.sealWith('夜貓子', { doc: '祕密' }); assert.ok(!text.includes('祕密')); assert.deepEqual(await C.openSealed('夜貓子', text), { doc: '祕密' }); await assert.rejects(C.openSealed('不對', text), { code: 'wrong' });
});
test('產生的密碼照設定來，詞組也是', () => {
  for (let i = 0; i < 40; i++) { const p = G.makePassword({ length: 16 }); assert.equal(p.length, 16); assert.match(p, /[a-z]/); assert.match(p, /[A-Z]/); assert.match(p, /\d/); assert.match(p, /[^a-zA-Z0-9]/); assert.doesNotMatch(p, /[Il1O0o]/); }
  assert.match(G.makePassword({ length: 12, upper: false, sign: false, clear: false }), /^[a-z0-9]{12}$/); assert.match(G.makePhrase({ words: 4, number: false }), /^[a-z]+(-[a-z]+){3}$/); assert.match(G.makePin({ length: 8 }), /^\d{8}$/);
  assert.notEqual(G.makePassword(), G.makePassword());
});
test('強度：常見的、生日、鍵盤順序都算好猜；亂數才算強', () => {
  for (const p of ['password1', 'P@ssw0rd', 'ji32k7au4a83', '1qaz2wsx', '19950307', '0840307', '0912345678', 'aaaaaaaaaaaa', 'abc123abc123']) assert.equal(G.strength(p).level, 0, p);
  assert.ok(G.strength(G.makePassword({ length: 20 })).level >= 3); const phrase = { ...G.GEN, mode: 'words' }; assert.ok(G.strength(G.makePhrase(phrase)).level >= 3); assert.ok(G.strength('我家的貓很可愛').level < 3);
});
test('檢查：重複、好猜、太久沒換，同一筆只算一次', () => {
  const now = Date.parse('2026-12-23'), it = (id, pass, createdAt = '2026-11-01T00:00:00Z') => ({ id, type: 'login', f: { pass }, createdAt });
  const r = checkup([it('a', 'password'), it('b', 'password'), it('c', 'kT7#vQ2!mZp9Lw4x', '2025-01-01T00:00:00Z'), it('d', 'rB5$nX8@hJd3Yq6e'), { ...it('e', 'password'), deletedAt: 'x' }], { now, oldDays: 365 });
  assert.deepEqual([r.total, r.bad, r.reused.map((g) => g.map((x) => x.id)), r.weak.map((x) => x.id), r.old.map((x) => x.id)], [4, 3, [['a', 'b']], ['a', 'b'], ['c']]);
});
test('號碼檢查：身分證、居留證、卡號、有效期限', () => {
  assert.ok(K.twid('A123456789')); assert.ok(!K.twid('A123456788')); assert.ok(K.twid('a123456789')); assert.ok(!K.twid('A12345678'));
  assert.ok(K.luhn('4242 4242 4242 4242')); assert.ok(!K.luhn('4242 4242 4242 4241')); assert.equal(K.groupCard('378282246310005'), '3782 822463 10005'); assert.equal(K.brandOf('3530111333300000'), 'JCB'); assert.equal(K.brandOf('5555555555554444'), 'Mastercard');
  const card = { ...K.fresh('card'), f: { until: '02/28' } }; assert.equal(K.untilOf(card), '2028-02-29'); assert.equal(K.expiry(card, '2028-02-20').text, '剩 9 天'); assert.equal(K.expiry(card, '2028-03-01').state, 'gone');
  assert.equal(K.cover({ tail: true }, '4242424242424242'), '••••  4242'); assert.equal(K.cover({}, 'abc').length, K.cover({}, 'a long password').length);
});
test('網址只會變成一般網頁；Wi-Fi 的 QR 內容來回一樣', () => {
  assert.equal(K.siteURL('javascript:alert(1)'), null); assert.equal(K.siteURL('data:text/html,x'), null); assert.equal(K.hostOf('www.example.com/a?b'), 'example.com'); assert.equal(K.hostOf('https://mail.google.com/x'), 'mail.google.com');
  const f = { ssid: '我家;Wi-Fi "5G"', pass: 'a\\b:c,d;', sec: 'wpa', hidden: true }; assert.deepEqual(K.readWifi(K.wifiText(f)), f); assert.deepEqual(K.readWifi(K.wifiText({ ssid: 'cafe', sec: 'none' })), { ssid: 'cafe', pass: '', sec: 'none', hidden: false }); assert.equal(K.readWifi('https://x.y'), null);
});
