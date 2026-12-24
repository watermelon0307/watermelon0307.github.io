/* 聊天排版的樣式檔怎麼載入（瀏覽器裡跑）：node tools/check/chat-styles.e2e.mjs
   預設排版不下載任何一份；選過的那一種在畫面出來前就載好；現選的插在同一個疊層位置；抓不到檔案也還能用、下次會再試。 */
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), hits = []; let broken = false;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><script>window.YWPreferences={chat:{keys:{layout:'warmth.chat.look.style'},layout:()=>localStorage.getItem('warmth.chat.look.style')||'warmth',setLayout:id=>{localStorage.setItem('warmth.chat.look.style',id);return true}}}</script>
<link rel="stylesheet" href="chat-styles.css"><link rel="stylesheet" href="chat-styles-art.css"><script src="chat-styles.js"></script><link rel="stylesheet" href="chat-err.css">
<script>window.first=getComputedStyle(document.documentElement).getPropertyValue('--c-ink').trim()</script></head><body></body></html>`;
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (p === '/os/t.html') { r.writeHead(200, { 'content-type': TYPE['.html'] }).end(PAGE); return; }
  if (/^\/os\/chat-styles\/\w+\.css$/.test(p)) { hits.push(p.slice(16, -4)); if (broken) { r.writeHead(503).end(); return; } }
  try { const b = readFileSync(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { r.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const browser = process.env.CHECK_WEBKIT === '1' ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage(), url = 'http://127.0.0.1:' + srv.address().port + '/os/t.html';
  const ink = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-ink').trim());
  const order = () => page.evaluate(() => [...document.querySelectorAll('link')].map((l) => l.dataset.wcs || l.getAttribute('href')));
  await page.goto(url);
  const ids = await page.evaluate(() => WCS.list.filter((s) => s.css).map((s) => s.id)), sheet = await page.evaluate(() => Object.fromEntries(WCS.list.map((s) => [s.id, s.css === true ? [s.id] : s.own ? [s.css, s.id] : [s.css]])))   /* own：共用版面在前，自己的在後 */, base = await ink();
  assert.deepEqual(hits, [], '預設排版不該下載任何一份獨立的樣式檔');
  // 現選：樣式到了才換，而且插在美術排版後面、其他樣式前面
  await page.evaluate((id) => new Promise((ok) => { WCS.on(ok); WCS.set(id); }), ids[0]);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.chatStyle), ids[0]);
  const picked = await ink(); assert.notEqual(picked, base, '換了排版顏色要跟著換');
  assert.deepEqual(hits, sheet[ids[0]], '只下載選到的那一份');
  assert.deepEqual(await order(), ['chat-styles.css', 'chat-styles-art.css', ...sheet[ids[0]], 'chat-err.css'], '疊層順序');
  // 重新打開：第一個腳本執行時就已經是這個排版的顏色（不會閃一下）
  hits.length = 0; await page.reload();
  assert.equal(await page.evaluate(() => window.first), picked, '畫面出來前就要載好');
  assert.deepEqual(await order(), ['chat-styles.css', 'chat-styles-art.css', ...sheet[ids[0]], 'chat-err.css'], '重開之後疊層順序一樣');
  assert.deepEqual(hits, sheet[ids[0]]);
  // 每一種都載得到，而且彼此的字色、底色不全相同
  for (const id of ids) await page.evaluate((id) => WCS.need(id), id);
  assert.deepEqual([...hits].sort(), [...new Set(ids.flatMap((x) => sheet[x]))].sort(), '每一份只下載一次');
  const looks = await page.evaluate((ids) => ids.map((id) => { document.documentElement.dataset.chatStyle = id; document.documentElement.dataset.chatKit = WCS.list.find((s) => s.id === id).css === true ? id : WCS.list.find((s) => s.id === id).css; const c = getComputedStyle(document.documentElement); return c.getPropertyValue('--cr-bg') + c.getPropertyValue('--cr-mine') + c.getPropertyValue('--c-ink'); }), ids);
  // 黑白剪貼的緞帶款刻意跟圓點款同一組黑白，差在版面、框線與拼貼
  assert.equal(new Set(looks.filter((_, i) => ids[i] !== 'scrapbow')).size, ids.length - 1, '每一種的配色都不同');
  // 共用版面＋自己一個檔的那幾種：只多載自己那兩份，現選、重開、再換到同組的另一種，都是共用的在前
  const pair = ids.filter((x) => sheet[x].length === 2); assert.ok(pair.length >= 2);
  await page.evaluate(() => localStorage.clear()); await page.goto(url); hits.length = 0;
  await page.evaluate((id) => new Promise((ok) => { WCS.on(ok); WCS.set(id); }), pair[0]); const two = await ink();
  assert.deepEqual([...hits].sort(), [...sheet[pair[0]]].sort(), '只下載共用版面和自己那一份');
  assert.deepEqual(await order(), ['chat-styles.css', 'chat-styles-art.css', ...sheet[pair[0]], 'chat-err.css'], '共用版面要排在自己的前面');
  hits.length = 0; await page.reload(); assert.equal(await page.evaluate(() => window.first), two); assert.deepEqual(hits, sheet[pair[0]]);
  hits.length = 0; await page.evaluate((id) => new Promise((ok) => { WCS.on(ok); WCS.set(id); }), pair[1]);
  assert.deepEqual(hits, [pair[1]], '換到同組的另一種只多載它自己'); const o = await order(); assert.ok(o.indexOf(sheet[pair[1]][0]) < o.indexOf(pair[1]) && o.at(-1) === 'chat-err.css', '疊層順序');
  // 抓不到：不會卡住，回到可用的預設配色；網路恢復再選一次就載得到
  await page.evaluate(() => localStorage.clear()); await page.goto(url); broken = true; hits.length = 0;
  const selected = ids.filter((x) => sheet[x].length === 1).at(-1), [file] = sheet[selected];
  const failedLinks = await page.evaluate((id) => new Promise((ok, fail) => {
    const unsubscribe = WCS.on(() => {
      unsubscribe();
      // The open picker also repaints when the preference notification arrives.
      try { WCS.attach({esc: String, svg: String, I: {check: ''}, layer: document.body}).gallery('', false); }
      catch (e) { fail(e); return; }
      ok([...document.querySelectorAll('link[data-wcs]')].map((link) => link.dataset.wcs));
    });
    WCS.set(id);
  }), selected);
  assert(!failedLinks.includes(file), '切換失敗後，通知訂閱者不能重複載入同一檔案');
  assert.equal(hits.filter((f) => f === file).length, 1);
  assert.equal(await ink(), base, '抓不到樣式時退回預設配色，字還是看得見');
  broken = false; assert.equal(await page.evaluate((id) => WCS.need(id), selected), true, '之後會再試一次'); assert.notEqual(await ink(), base);
  assert.equal(hits.filter((f) => f === file).length, 2);
  // The parser-inserted startup link must follow the same rules as late selection.
  broken = true; hits.length = 0;
  await page.reload();
  assert.equal(await page.evaluate(() => window.first), base);
  assert.deepEqual(hits, [file]);
  assert.deepEqual(await order(), ['chat-styles.css', 'chat-styles-art.css', 'chat-err.css']);
  assert.equal(await page.evaluate(() => WCS.get()), selected, '失敗仍保留選擇');
  broken = false;
  const retried = await page.evaluate(async (id) => {
    const button = document.createElement('button');
    button.setAttribute('data-p', id);
    const layout = WCS.attach({esc: String, svg: String, I: {check: ''}, layer: document.body});
    layout.act('th-cs-style', button);
    const count = document.querySelectorAll('link[data-wcs]').length;
    WCS.set(id);
    const a = WCS.need(id), b = WCS.need(id);
    return [count, a === b, await a, await b];
  }, selected);
  assert.deepEqual(retried, [1, true, true, true], '再點同一排版可以重試，重疊請求合併');
  assert.deepEqual(hits, [file, file]);
  assert.notEqual(await ink(), base);
  assert.deepEqual(await order(), ['chat-styles.css', 'chat-styles-art.css', file, 'chat-err.css']);
  // A reconnect retries the selected file only, without opening the picker.
  broken = true; hits.length = 0;
  await page.reload();
  assert.equal(await ink(), base);
  broken = false;
  assert.deepEqual(await page.evaluate(async () => {
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('online'));
    const count = document.querySelectorAll('link[data-wcs]').length;
    return [count, await WCS.need(WCS.get())];
  }), [1, true]);
  assert.deepEqual(hits, [file, file]);
  assert.notEqual(await ink(), base);
  // 共用版面已經載好、只有自己那一份失敗：網路恢復也要補上
  await page.evaluate(() => localStorage.clear()); await page.goto(url);
  await page.evaluate((id) => WCS.need(id), pair[1]);
  broken = true; await page.evaluate((id) => new Promise((ok) => { WCS.on(ok); WCS.set(id); }), pair[0]);
  broken = false; hits.length = 0;
  await page.evaluate(() => { window.dispatchEvent(new Event('online')); return WCS.need(WCS.get()); });
  assert.deepEqual(hits, [pair[0]], '只補失敗的那一份');
  // A stale completion must neither undo nor notify twice about the last choice.
  hits.length = 0;
  const raced = await page.evaluate(async (id) => {
    const changes = [], unsubscribe = WCS.on((value) => changes.push(value));
    WCS.set(id);
    WCS.set('warmth');
    WCS.set(id);
    await WCS.need(id);
    unsubscribe();
    return [WCS.get(), document.documentElement.dataset.chatStyle, changes];
  }, ids[0]);
  assert.deepEqual(raced, [ids[0], ids[0], ['warmth', ids[0]]]);
  assert.deepEqual(hits, sheet[ids[0]]);
  // Do not bring back a failed style after someone has switched away.
  broken = true; hits.length = 0;
  await page.reload();
  broken = false;
  assert.equal(await page.evaluate(() => {
    WCS.set('warmth');
    window.dispatchEvent(new Event('online'));
    return document.querySelectorAll('link[data-wcs]').length;
  }), 0);
  assert.equal(await ink(), base);
  assert.deepEqual(hits, sheet[ids[0]]);
  console.log('聊天排版載入與恢復共 ' + ids.length + ' 種，通過');
} finally { await browser.close(); srv.close(); }
