// 列印：紙張、邊界、頁首頁尾真的印成 PDF 來看；iframe 列印在和 App 一樣的安全設定下跑
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { withBrowser } from './browser.mjs';
import { printDocument, PAPERS } from '../../chizu/fmt/print.mjs';
import { blocksToHtml } from '../../chizu/fmt/html.mjs';
import { newBlock } from '../../chizu/fmt/blocks.mjs';

const style = (doc) => /<style data-print>([\s\S]*?)<\/style>/.exec(doc)[1];
const CSP = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(readFileSync(new URL('../../chizu/index.html', import.meta.url), 'utf8'))?.[1] || '';

test('組網頁：片段會包成一整頁，整份網頁只加設定；標題裡的怪字不會弄壞樣式', () => {
  const a = printDocument('<p>內容</p>', '甲 & 乙'); assert.match(a, /^<!DOCTYPE html>/); assert.ok(a.includes('<title>甲 &amp; 乙</title>') && a.includes('<p>內容</p>'));
  assert.ok(style(a).startsWith('@page{size:210mm 297mm;margin:18mm 17mm 20mm 17mm;@bottom-center{content:counter(page) " / " counter(pages);'), style(a).slice(0, 200));
  const whole = '<!DOCTYPE html><html><head><title>原本</title><style>a{}</style></head><body>x</body></html>', b = printDocument(whole, '新的 $& 標題', { paper: 'letter', landscape: true, margin: 5, footer: false });
  assert.ok(b.includes('<title>新的 $&amp; 標題</title>') && b.indexOf('data-print') > b.indexOf('a{}') && b.indexOf('data-print') < b.indexOf('</head>'));
  assert.ok(style(b).startsWith('@page{size:279.4mm 215.9mm;margin:5mm 5mm 5mm 5mm;}'), style(b).slice(0, 90));
  assert.ok(printDocument('<body>x</body>', '題').startsWith('<title>題</title><style data-print>'));
  const evil = printDocument('<p>x</p>', '</style><script>1</script>"\\\n', { header: '{title}', firstHeader: true });
  assert.equal(evil.match(/<\/style>/g).length, 2); assert.ok(!evil.includes('<script>'));
  assert.ok(style(printDocument('x', 't', { margin: [1, null, 3], header: 'h' })).includes('margin:14mm 17mm 14mm 17mm'), '有頁首頁尾時留白至少放得下一行字');
  assert.ok(style(printDocument('x', 't', { margin: 'nope', paper: 'nope' })).includes('size:210mm 297mm;margin:18mm'));
});

// 從 PDF 位元組讀出頁數、紙張大小、有沒有畫出文字
function pdfInfo(buf) {
  const s = buf.toString('latin1'), box = [...s.matchAll(/\/MediaBox \[([\d. ]+)\]/g)].map((m) => m[1].split(' ').slice(2).map((x) => Math.round(+x / 72 * 25.4)));
  let ink = 0; for (const m of s.matchAll(/stream\r?\n/g)) { const at = m.index + m[0].length, end = s.indexOf('endstream', at); try { ink += (inflateSync(buf.subarray(at, end)).toString('latin1').match(/\bT[jJ]\b/g) || []).length; } catch { /* 圖片、字型 */ } }
  return { pages: (s.match(/\/Type \/Page\b(?!s)/g) || []).length, box, ink };
}
const longNote = { title: '雨夜書店', blocks: Array.from({ length: 60 }, (_, i) => newBlock(i % 6 ? 'paragraph' : 'heading', { level: 2, content: `第 ${i} 段，雨下了一整夜，巷口的燈還亮著。` })) };

test('印成 PDF 與 iframe 列印', { timeout: 200000 }, async () => {
  await withBrowser(async ({ browser, url }) => {
    const paper = await (await browser.newContext()).newPage(), html = blocksToHtml(longNote, { standalone: true, theme: 'dark', print: true });
    for (const [opts, size] of [[{}, PAPERS.A4], [{ paper: 'Letter' }, PAPERS.Letter], [{ paper: 'A5', landscape: true }, [...PAPERS.A5].reverse()]]) {
      await paper.setContent(printDocument(html, '雨夜書店', opts));
      const r = pdfInfo(await paper.pdf({ preferCSSPageSize: true }));
      assert.ok(r.pages > 1); assert.deepEqual(r.box[0], size.map(Math.round));
    }
    await paper.emulateMedia({ media: 'print', colorScheme: 'dark' });
    assert.deepEqual(await paper.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color]), ['rgb(255, 255, 255)', 'rgb(29, 26, 23)'], '深色的筆記印出來也是白底黑字');

    // 和 App 同樣的安全設定；print 換成記錄，不然會真的跳視窗
    const ctx = await browser.newContext(), page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/print-host', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><title>芝芝</title><body>App</body>` }));
    await page.goto(url + '/print-host');
    const run = (html, title, opts, old) => page.evaluate(async ([html, title, opts, old]) => {
      const { printHTML } = await import('/chizu/fmt/print.mjs'), calls = [];
      if (old) CSSStyleSheet.prototype.replaceSync = () => {};
      const watch = new MutationObserver((list) => { for (const m of list) for (const el of m.addedNodes) if (el.tagName === 'IFRAME') el.addEventListener('load', () => { const d = el.contentDocument; el.contentWindow.print = () => calls.push({ title: document.title, inner: d.title, details: [...d.querySelectorAll('details')].every((x) => x.open), images: [...d.images].map((i) => i.naturalWidth), html: d.documentElement.outerHTML, ran: !!window.HACKED, sandbox: el.getAttribute('sandbox') }); }); });
      watch.observe(document.body, { childList: true });
      const twice = [printHTML(html, title, opts), printHTML(html, title, opts)];
      await Promise.all(twice); watch.disconnect();
      return { calls, frames: document.querySelectorAll('iframe').length };
    }, [html, title, opts, old]);
    const blob = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 30; c.height = 20; return new Promise((ok) => c.toBlob((b) => ok(URL.createObjectURL(b)))); });
    const a = await run(`<details><summary>收著</summary>裡面</details><img src="${blob}" loading="lazy"><img src="data:," alt=""><script>parent.HACKED = 1</script><img src="x" onerror="parent.HACKED = 1">`, '雨夜', {});
    assert.equal(a.calls.length, 1, '連按兩下只印一次'); assert.equal(a.frames, 1);
    const c = a.calls[0]; assert.equal(c.title, '雨夜'); assert.equal(c.inner, '雨夜'); assert.ok(c.details); assert.equal(c.images[0], 30, '圖片載完才印'); assert.equal(c.ran, false, '內容裡的程式不能跑'); assert.ok(!c.sandbox.includes('allow-scripts'));
    await page.waitForFunction(() => document.title === '芝芝', null, { timeout: 5000 });
    // 舊瀏覽器：頁首頁尾改用會重複的表頭表尾
    const b = await run(html, '雨夜書店', { header: { left: '{title}', right: '芝芝' }, footer: '第 {page} 頁' }, true), old = b.calls[0].html;
    assert.equal(b.frames, 1, '上一次的 iframe 會換掉'); assert.ok(old.includes('print-frame') && !old.includes('<tfoot>'), '頁碼算不出來就不印');
    await paper.emulateMedia({ media: null, colorScheme: null }); await paper.setContent('<!DOCTYPE html>' + old);
    const before = pdfInfo(await paper.pdf({ preferCSSPageSize: true })), plain = await paper.evaluate(() => { document.querySelector('.print-frame thead').remove(); }).then(() => paper.pdf({ preferCSSPageSize: true })).then(pdfInfo);
    assert.ok(before.pages > 2 && before.ink >= plain.ink + before.pages * 2 - 2, `每一頁都要有頁首：${JSON.stringify([before.pages, before.ink, plain.ink])}`);
    // 不能印的地方要講清楚
    const say = (ua) => page.evaluate(async (ua) => { Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true }); const { printHTML } = await import('/chizu/fmt/print.mjs'); return printHTML('<p>x</p>', 'x').then(() => '印了', (e) => e.name + '：' + e.message); }, ua);
    assert.match(await say('Mozilla/5.0 (iPhone) Safari Line/13.0'), /^PrintError：這個 App 裡的瀏覽器不能列印/);
    const popup = page.waitForEvent('popup'); assert.equal(await say('Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0'), '印了'); await (await popup).close();
    assert.deepEqual(errors.filter((e) => !/data:,|print-host|\/x\b|404|Blocked script execution|sandboxed|inline event handler|script-src/.test(e)), []);
  });
});
