/* 長文排版（瀏覽器裡開真的一對一聊天）：node tools/check/chat-prose.e2e.mjs
   訊息一個字都不可以變：畫面上的 textContent、存著的 text（長按複製、搜尋、朗讀讀的都是它）都等於原文；訊息裡的 HTML 只能是字；
   逐字顯示時每一步都和目前的字一樣、版面不閃出星號；信頭只有真的資料（沒有就沒有那一行）；換到別的排版要拿得乾乾淨淨。 */
import './chat-prose-stream.test.mjs';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  try { const b = readFileSync(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const browser = process.env.CHECK_WEBKIT==='1' ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const LONG = '## 信的第一頁\n\n她把傘收起來，水珠沿著傘骨滑到木地板上。「你走得*很慢*。」她沒有回頭，只是把燈轉亮了一點，**剛好照得到你**。\n\n***\n\n*她把椅子挪開半步。*\n　　第七次掃過來時（我數過），牆上有兩個影子。';
const EVIL = '<img src=x onerror="window.pwned=1"><b>粗</b> & <script>window.pwned=1</scr' + 'ipt>\n\n「<i>斜</i>」*<u>動</u>*';
const MATH = '2*3*4 還有 a*b*c，單獨一個 * 也不能不見';
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei' }), errs = []; page.on('pageerror', (e) => errs.push(e.message));
  // 固定台北深夜的日期，避免測試途中跨日。保留真正的計時器和逐字動畫。
  await page.clock.setFixedTime(new Date('2028-03-01T23:30:00+08:00'));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/os/Main.dc.html');
  await page.waitForFunction(() => window.WOS && window.WCS && WOS.instance && WOS.instance(), null, { timeout: 60000 });

  // 一、不是長文的排版：這支程式根本不載
  await page.evaluate(() => WCS.set('warmth')); await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => [!!window.YWProse, !!document.getElementById('yw-prose-css')]), [false, false], '別的排版不可以載入長文程式');

  // 二、放一段對話：前天一則、今天幾則
  await page.evaluate(({ LONG, EVIL, MATH }) => {
    const I = WOS.instance(), who = Object.keys(I.state.threads)[0], n = Date.now(), M = 60000; let id = 88000;
    const g = (from, text, ago) => ({ id: ++id, sid: 'pz' + id, srv: true, from, text, ts: n - ago });
    window.src = [g('npc', '前天說過的話', 49 * 60 * M), g('me', '好。', 48 * 60 * M), g('npc', LONG, 4), g('me', EVIL, 3), g('npc', MATH, 2), g('npc', '明天見。', 1)];
    I.setState((s) => ({ who, view: 'chat', typing: null, threads: Object.assign({}, s.threads, { [who]: window.src }) }));
    WCS.set('crystal');
  }, { LONG, EVIL, MATH });
  await page.waitForFunction(() => window.YWProse && document.querySelector('.cp-long') && document.querySelector('.cp-head'), null, { timeout: 20000 });
  const texts = () => page.evaluate(() => [...document.querySelectorAll('#msglist .xp-bub')].map((b) => (b.querySelector('.xs-orig,.sc-interp') || b).textContent));
  const saved = () => page.evaluate(() => { const I = WOS.instance(); return I.state.threads[I.state.who].map((m) => m.text); });
  const want = ['前天說過的話', '好。', LONG, EVIL, MATH, '明天見。'];
  assert.deepEqual(await texts(), want, '畫面上的字要和原文一字不差'); assert.deepEqual(await saved(), want, '存著的訊息不可以被改');
  assert.deepEqual(await page.evaluate(() => [window.pwned === undefined, document.querySelectorAll('.cp img, .cp script, .cp b, .cp u, .cp i').length]), [true, 0], '訊息裡的 HTML 只能當成字');

  // 三、排得對：小標、引號、強調、動作、花飾；看得見的字裡沒有星號
  const seen = await page.evaluate(() => { const c = document.querySelector('.cr-their .cp-long'), v = (s) => [...c.querySelectorAll(s)].map((e) => e.innerText.trim()); return { h: v('.cp-h'), q: v('.cp-q'), b: v('.cp-b'), a: v('.cp-a'), hr: v('.cp-hr'), n: v('.cp-n'), all: c.innerText, indent: getComputedStyle(c.querySelector('.cp-p')).textIndent }; });
  assert.deepEqual([seen.h, seen.q, seen.b, seen.a, seen.hr.length, seen.n], [['信的第一頁'], ['「你走得很慢。」'], ['剛好照得到你'], ['很慢', '她把椅子挪開半步。'], 1, ['（我數過）']]);
  assert.ok(!/[*#]/.test(seen.all), '記號不可以露出來：' + seen.all); assert.ok(parseFloat(seen.indent) > 20, '段落首行要縮排 ' + seen.indent);
  assert.ok(await page.evaluate((t) => [...document.querySelectorAll('.xp-bub')].some((b) => b.innerText.includes(t)), MATH), '算式裡的星號要看得見');

  // 清單、小數、程式碼不是「自成一段的短句」：不可以放大；真的短句才放大
  assert.deepEqual(await page.evaluate(() => YWProse.parse('今天要做的事，我替你排好了：\n1. 先吃飯\n- 再睡覺\n`code`\n1.5 度而已\n茶還是熱的\n其他的明天再說，今天就先到這裡，別再撐著了，燈我來關，門我會鎖。', false).blocks.map((b) => [!!b.li, !!b.key])),
    [[false, false], [true, false], [true, false], [true, false], [false, true], [false, true], [false, false]], '清單不可以當成短句放大');

  // 四、信頭：前天一張、今天一張；沒有天氣就沒有那一行，有了才出現，而且是存著的那一筆
  const heads = () => page.evaluate(() => [...document.querySelectorAll('.cp-head')].map((e) => ({ today: e.classList.contains('is-today'), d: e.querySelector('.cp-dd').textContent, t: e.querySelector('.cp-dt').textContent, sky: (e.querySelector('.is-sky') || {}).textContent || null, sign: (e.querySelector('.is-sign') || {}).textContent || null })));
  let h = await heads(); const day = await page.evaluate(() => [String(new Date(src[0].ts).getDate()), String(new Date(src[2].ts).getDate())]);
  assert.deepEqual(h.map((x) => [x.today, x.d, x.sky]), [[false, day[0], null], [true, day[1], null]], '一天一張信頭，沒有天氣就不寫'); assert.ok(h.every((x) => /\d/.test(x.t)));
  // 2 月 28 日 22:30 和 23:30 共用一張。把第二則改到 2 月 29 日
  // 00:30，必須多出一張。換回原時間之後才能繼續驗證今天的天氣。
  assert.deepEqual(day, ['28', '1']);
  const moveSecond = async (across) => {
    await page.evaluate((across) => {
      const I = WOS.instance(), who = I.state.who;
      const rows = src.slice();
      if (across) rows[1] = { ...src[1], ts: src[1].ts + 3600000 };
      I.setState((s) => ({ threads: { ...s.threads, [who]: rows } }));
    }, across);
    await page.waitForFunction(n => document.querySelectorAll('.cp-head').length === n, across ? 3 : 2);
    const dates = (await heads()).map(x => [x.today, x.d, x.sky]);
    assert.deepEqual(dates, across
      ? [[false, '28', null], [false, '29', null], [true, '1', null]]
      : [[false, '28', null], [true, '1', null]]);
    assert.deepEqual(await texts(), want);
    assert.deepEqual(await saved(), want);
  };
  await moveSecond(true);
  await moveSecond(false);
  console.log('✓ 台北深夜同日兩則共用信頭，跨閏日分開，回復後沒有多餘信頭');
  await page.evaluate(() => {
    localStorage.setItem('warmth.bottle.v1', JSON.stringify({ v: 1, city: { name: '淡水', lat: 25.17, lon: 121.44 } }));
    localStorage.setItem('warmth.bottle.wx', JSON.stringify({ '25.17,121.44': { at: Date.now() - 6e5, data: { cur: { code: 61, temp: 17.3 } } } })); WOS.instance().setState({});
  });
  await page.waitForFunction(() => document.querySelector('.is-sky'), null, { timeout: 5000 }); assert.equal((await heads())[1].sky, '淡水 · 雨 · 17°');
  await page.evaluate(() => { localStorage.setItem('warmth.bottle.wx', JSON.stringify({ '25.17,121.44': { at: Date.now() - 5 * 36e5, data: { cur: { code: 61, temp: 17.3 } } } })); WOS.instance().setState({}); });
  await page.waitForFunction(() => !document.querySelector('.is-sky'), null, { timeout: 5000 });   // 太舊的不算

  // 五、逐字顯示：每多一個字，畫面都等於目前的字；露出來的字沒有星號
  const bad = await page.evaluate(async (LONG) => {
    const I = WOS.instance(), who = I.state.who, subs = new Set(); let chunk = null;
    const store = { subscribe: (f) => { subs.add(f); return () => subs.delete(f); }, read: () => chunk };
    (I.__textStreams ||= new Map()).set('pzlive', store); chunk = { text: '#', at: 0 };
    const old = I.renderVals; let live = true;   // 平常由 adapters.js／chat-plus.js 標上「這一則還在出字」；這裡單開一頁，自己標
    I.renderVals = function () { const v = old.apply(this, arguments), m = v.msgs && v.msgs[v.msgs.length - 1]; if (live && m && m.text === '…') m.xStream = 'pzlive'; return v; };
    I.setState((s) => ({ threads: Object.assign({}, s.threads, { [who]: s.threads[who].concat([{ id: 88900, sid: 'pzlive', srv: true, from: 'npc', text: '…', ts: Date.now() }]) }) }));
    await new Promise((r) => setTimeout(r, 500)); const out = [], q = () => [...document.querySelectorAll('#msglist .xp-bub')].pop().querySelector('.xs-orig'); if (q().textContent.length > 1) return ['找不到正在出字的氣泡'];
    for (let i = 3; i <= LONG.length; i++) {
      chunk = { text: LONG.slice(0, i), at: 0 }; subs.forEach((f) => f()); await new Promise((r) => (i % 8 ? queueMicrotask(r) : requestAnimationFrame(r)));
      const e = q(); if (e.textContent !== chunk.text) out.push(i + '：' + e.textContent.slice(-20)); else if (/\*/.test(e.innerText)) out.push(i + ' 露出星號：' + e.innerText.slice(-20));
    }
    // Count actual format elements in React, not tokens. Check that a stream
    // can grow, shrink and replace earlier lines in the same mounted bubble.
    const savedReact = window.React, prefix = '「看，窗外在下雨。」 *她說* **記得帶傘**。\n'.repeat(96);
    let paragraphs = 0;
    try {
      window.React = { ...savedReact, createElement(tag, props, ...args) {
        if (props?.className?.split(' ').includes('cp-p')) paragraphs++;
        return savedReact.createElement(tag, props, ...args);
      }};
      const step = async text => {
        chunk = {text,at:0};
        subs.forEach(f=>f());
        await new Promise(done=>queueMicrotask(done));
        if (q().textContent!==text) throw Error('visible stream mismatch');
      };
      await step(prefix+'一');
      const line = q().querySelector('.cp-p');
      const first = paragraphs;
      for (let n=2; n<=81; n++) await step(prefix+'一'.repeat(n));
      if (!line || line!==q().querySelector('.cp-p')) throw Error('first paragraph lost');
      window.proseWork = {first,updates:80,rebuilt:paragraphs-first};
      await step(prefix.slice(0,-28));
      await step('【修正】\n前一句改成「明天見」。');
    } finally { window.React = savedReact; }
    window.stop = () => { live = false; I.__textStreams.delete('pzlive'); I.setState((s) => ({ threads: Object.assign({}, s.threads, { [who]: src }) })); }; return out.slice(0, 4);
  }, LONG);
  assert.deepEqual(bad, [], '逐字顯示');
  const work = await page.evaluate(()=>window.proseWork);
  console.log(browser.browserType().name(), work);
  assert.ok(work.first>=97);
  assert.ok(work.rebuilt<=work.updates+2);
  await page.evaluate(() => stop()); await page.waitForTimeout(300);

  // 六、三種長文排版都用得上；換走之後節點、樣式都不留，字還是原文
  for (const id of ['bluefly', 'jadedesk']) {
    await page.evaluate((id) => WCS.set(id), id); await page.waitForTimeout(500);
    assert.deepEqual(await texts(), want, id); assert.ok(await page.evaluate(() => document.querySelectorAll('.cp-long').length >= 2 && document.querySelectorAll('.cp-head').length === 2 && document.documentElement.scrollWidth <= innerWidth), id + '：要排成書頁、不可以橫向捲');
  }
  await page.evaluate(() => WCS.set('warmth')); await page.waitForFunction(() => !document.querySelector('.cp,.cp-head,.cp-k,#yw-prose-css'), null, { timeout: 5000 });
  assert.deepEqual(await texts(), want, '換走之後'); assert.deepEqual(await saved(), want);
  // 換回來也要好好的
  await page.evaluate(() => WCS.set('jadedesk')); await page.waitForFunction(() => document.querySelector('.cp-long') && document.getElementById('yw-prose-css'), null, { timeout: 5000 });
  assert.deepEqual(errs, []); console.log('長文排版：通過');
} finally { await browser.close(); srv.close(); }
