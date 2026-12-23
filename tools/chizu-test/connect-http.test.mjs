// 第三方連接：送出請求與分辨錯誤。每一種連不上都要說得出原因和下一步
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fake } from './connect-fake.mjs';
import { request, checkUrl } from '../../chizu/connect/http.mjs';
import { secrets } from '../../chizu/core/secrets.mjs';

const s = await fake(({ path, query, headers, text }) => {
  if (path === '/slow') return 'hang';
  if (path === '/drop') return 'drop';
  if (path === '/html') return { headers: { 'Content-Type': 'text/html' }, body: '<!doctype html><title>登入</title>' };
  if (path === '/echo') return { status: 400, body: { message: `bad token ${headers.authorization}` } };
  if (path === '/busy') return { status: 429, headers: { 'Retry-After': '7' }, body: { message: 'slow down' } };
  if (path === '/post') return { body: { got: text, type: headers['content-type'] } };
  return { status: +query.s || 200, body: { ok: true, 名稱: '起司' } };
});
after(() => s.close());
const bad = (path, o) => request(s.url + path, { name: '測試服務', ...o }).then(() => assert.fail('應該要失敗'), (e) => e);

test('正常：JSON、網址參數、送 JSON 與表單', async () => {
  const r = await request(s.url + '/a', { query: { q: '中文 空格', 空的: undefined } });
  assert.equal(r.data.名稱, '起司'); assert.deepEqual(s.last().query, { q: '中文 空格' });
  assert.equal(JSON.parse((await request(s.url + '/post', { method: 'POST', json: { 標題: '買牛奶' } })).data.got).標題, '買牛奶');
  assert.match((await request(s.url + '/post', { method: 'POST', form: { a: '1 2' } })).data.type, /x-www-form-urlencoded/);
});
test('狀態碼：帳密錯、權限不夠、找不到、太頻繁、對方壞掉，各有各的說法和步驟', async () => {
  for (const [status, code] of [[401, 'auth'], [403, 'forbidden'], [404, 'notfound'], [500, 'server'], [503, 'server']]) {
    const e = await bad(`/x?s=${status}`); assert.equal(e.code, code, String(status)); assert.equal(e.status, status); assert.ok(e.steps.length, `${status} 沒有下一步`); assert.match(e.message, /[\u4e00-\u9fff]/);
  }
  const busy = await bad('/busy'); assert.equal(busy.code, 'rate'); assert.equal(busy.retryAfter, 7);
});
test('服務自己的說法優先；允許的狀態碼不算失敗', async () => {
  const e = await bad('/x?s=404', { hints: { 404: { message: '沒有這個儲存庫', steps: ['檢查名稱'], code: 'url' } } });
  assert.equal(e.message, '沒有這個儲存庫'); assert.equal(e.code, 'url');
  assert.equal((await request(s.url + '/x?s=404', { accept: [404] })).status, 404);
});
test('沒有回應會逾時，不會一直等；使用者按停止是另一回事', async () => {
  const t = Date.now(), e = await bad('/slow', { timeout: 0.3 }); assert.equal(e.code, 'timeout'); assert.ok(Date.now() - t < 3000);
  const c = new AbortController(), p = bad('/slow', { signal: c.signal }); setTimeout(() => c.abort(), 50); assert.equal((await p).code, 'stopped');
});
test('連不到、中途斷線、回來的是網頁不是資料', async () => {
  const gone = await request('http://127.0.0.1:9/x', { name: '測試服務' }).catch((e) => e); assert.equal(gone.code, 'unreachable'); assert.ok(gone.steps.length);
  assert.equal((await bad('/drop')).code, 'unreachable');
  const html = await bad('/html'); assert.ok(['url', 'format'].includes(html.code)); assert.ok(html.steps.length);
});
test('網址：不是 https 的外部網址、看不懂的網址，先擋下來並說明', () => {
  assert.equal(checkUrl('http://localhost:11434').port, '11434'); assert.equal(checkUrl('https://a.example.com/x').host, 'a.example.com');
  for (const u of ['http://192.168.1.20:5005', 'ftp://a.com', '不是網址', '', 'javascript:alert(1)']) assert.throws(() => checkUrl(u), (e) => e.steps.length > 0 && /[\u4e00-\u9fff]/.test(e.message), u);
});
test('金鑰或標頭混進中文：說清楚是哪一個，不會說成連不上，也不會送出去', async () => {
  const n = s.hits.length, key = await bad('/a', { headers: { Authorization: 'Bearer 我的金鑰' } }), other = await bad('/a', { headers: { 'X-Title': '標題' } }); assert.equal(key.code, 'auth'); assert.equal(other.code, 'bad'); assert.match(other.message, /X-Title/); assert.equal(s.hits.length, n);
});
test('對方把金鑰印在錯誤訊息裡，顯示與紀錄也看不到', async () => {
  await secrets.set('測試金鑰', 'my-private-value-123', {}); const e = await bad('/echo', { headers: { Authorization: 'Bearer ' + await secrets.use('測試金鑰') } });
  assert.doesNotMatch(JSON.stringify({ ...e, m: e.message }), /my-private-value-123/);
});
