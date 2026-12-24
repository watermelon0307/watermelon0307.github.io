// 遮蔽：網址裡的金鑰、標頭、JSON、錯誤訊息都要蓋掉；普通的參數、編號、文件連結不能被蓋掉。
// 測試用的「金鑰」都是現拼的，程式庫裡不會出現一整串看起來像真的東西。
import test from 'node:test';
import assert from 'node:assert/strict';
import { hide, hideText, looksLikeKey, DOT } from '../../chizu/core/redact.mjs';

const fake = (n = 32, seed = 'a7Kq9Zx2Lm') => seed.repeat(Math.ceil(n / seed.length)).slice(0, n), KEY = fake();
const gone = (s, v = KEY) => { const r = hideText(s); assert.ok(!r.includes(v), `沒有蓋掉：${s} → ${r}`); return r; }, same = (s) => assert.equal(hideText(s), s);

test('網址參數：名字說是金鑰的都蓋掉，不管多短；其他的留著', () => {
  assert.equal(hideText('https://api.example.com/v1?q=台北&api_key=abc123&page=2&id=42'), `https://api.example.com/v1?q=台北&api_key=${DOT}&page=2&id=42`);
  for (const name of ['api_key', 'apikey', 'apiKey', 'key', 'token', 'access_token', 'accessToken', 'refresh_token', 'sig', 'signature', 'sign', 'auth', 'password', 'pwd', 'secret', 'client_secret', 'X-Amz-Signature', 'subscription-key', 'jwt']) { assert.equal(hideText(`https://x.example.com/a?${name}=s3cr3t&lang=zh`), `https://x.example.com/a?${name}=${DOT}&lang=zh`, name); gone(`打不開 https://x.example.com/a?p=1&${name}=${KEY}（404）`); }
  assert.equal(hideText(`https://x.example.com/data?appid=${KEY}&units=metric`), `https://x.example.com/data?appid=${DOT}&units=metric`, '名字看不出來，但內容一看就是金鑰');
  gone(`grant_type=refresh&client_secret=${KEY}`); gone(`https://me:${KEY}@dav.example.com/dir`); gone(`https://api.telegram.org/bot123456789:${fake(35)}/getUpdates`, fake(35)); gone(`https://hooks.slack.com/services/T000/B000/${KEY}`); gone(`https://discord.com/api/webhooks/1234567890/${fake(60)}`, fake(60)); gone(`https://maker.example.com/trigger/x/with/key/${KEY}`);
});

test('普通的內容不能被蓋掉', () => {
  for (const s of ['https://example.com/search?q=token+secret&page=3&sort=key&per_page=50', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf', `https://docs.example.com/document/d/${fake(44)}/edit?usp=sharing`, `https://drive.example.com/uc?id=${fake(33)}`, 'https://example.com/a?next=2026-12-24T07:00:00.000Z&uuid=9f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b', 'https://example.com/?slug=how-to-write-better-notes-in-2026', 'blob_01MAVNYDG6AJ3X2052JE4526Q1 note_01MAVNYDG6AJ3X2052JE4526Q1',
    'commit 9fceb02d0ae598e95dc970b74767f19372d61af8 修好了', '密碼：請到設定頁改', '今天要買 token 圈 3 個，key=5', '這裡的 key 是「標題」，不是金鑰', 'secretary=小安', '{"page_token_count":3,"tokens":12}', 'https://example.com/?api_key={{secret:天氣}}&q={{vars.city}}', 'Authorization: Bearer {{secret:github}}', '標題 = 每週回顧', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==']) same(s);
  const o = { key: 'title', pass: true, passengers: '兩個人', sort: { key: 'date' }, id: fake(44), tokens: 30, variables: [{ name: 'city', value: '台北' }], cost: 5, list: [null, 1, 'a'] }; assert.deepEqual(hide(o), o);
});

test('標頭、JSON 文字、錯誤訊息、認得出是哪一家的金鑰', () => {
  gone(`Authorization: Bearer ${KEY}`); gone(`X-Api-Key: ${KEY}`); gone(`{"api_key":"${KEY}","q":"台北"}`); assert.match(hideText(`{"password":"短的","q":"台北"}`), /"q":"台北"/); assert.ok(!hideText('{"password":"p@ss 123"}').includes('p@ss')); gone(`Incorrect API key provided: ${KEY}. You can find it at…`); gone(`金鑰「${KEY}」無效`);
  for (const head of ['sk-', 'ghp_', 'github_pat_', 'xoxb-', 'AIza', 'glpat-', 'hf_', 'AKIA']) assert.equal(hideText(`看到 ${head}${KEY} 這個`), `看到 ${head.replace(/[-_]$/, '')}${DOT} 這個`); gone(`eyJ${fake(20)}.${fake(40)}.${fake(43)}`, fake(43));
});

test('一整包資料：看欄位名稱、看名稱與內容成對的；用過的機密一定蓋掉；蓋兩次結果一樣', () => {
  const raw = { url: `https://x.example.com/?key=${KEY}&page=1`, headers: { Authorization: `Bearer ${KEY}`, 'X-Token': 'abc', Accept: 'text/html' }, query: [{ name: 'api_key', value: 'abc123' }, { name: 'q', value: '台北' }], rows: [{ k: 'token', v: 'zzz' }], key: KEY, say: `用了 my-own-word 去問`, ref: { token: '{{secret:github}}' } };
  const r = hide(raw, ['my-own-word']), text = JSON.stringify(r); assert.ok(!text.includes(KEY) && !text.includes('my-own-word') && !text.includes('abc') && !text.includes('zzz'), text);
  assert.equal(r.url, `https://x.example.com/?key=${DOT}&page=1`); assert.deepEqual(r.query, [{ name: 'api_key', value: DOT }, { name: 'q', value: '台北' }]); assert.equal(r.headers.Accept, 'text/html'); assert.equal(r.ref.token, '{{secret:github}}'); assert.deepEqual(hide(r), r);
});

test('像不像金鑰', () => {
  for (const s of [KEY, fake(40), 'sk-' + fake(24), `123456789:${fake(35)}`]) assert.ok(looksLikeKey(s), s);
  for (const s of ['台北市信義區', 'https://example.com/a/b', 'hello', '2026-12-24T07:00:00+08:00', '0912345678', 'how-to-write-better-notes-in-2026', 'blob_01MAVNYDG6AJ3X2052JE4526Q1', '9f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b', 'user@example.com']) assert.ok(!looksLikeKey(s), s);
});

test('很長的內容也很快', () => { const long = `${'a-b_c.'.repeat(60000)} key=${KEY}&${'x=1&'.repeat(30000)}`, t = performance.now(); hideText(long); assert.ok(performance.now() - t < 1500, `花了 ${Math.round(performance.now() - t)} 毫秒`); });
