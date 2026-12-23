/* 水影排版的封面與名片（瀏覽器裡跑）：node tools/check/chat-cover.e2e.mjs
   名片只放真的資料；展開不超過畫面三成五；往上翻、打字會收成頂欄；五顆按鈕一直按得到；換到別的排版要拿得乾乾淨淨。
   另外確認：使用者自己選過的氣泡顏色，緞帶與水影都不會蓋掉。 */
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const row = (who, bg, ink) => `<div class="cr-row cr-${who} g-first g-last" style="display:flex;max-width:84%${who === 'mine' ? ';align-self:flex-end' : ''}"><span class="cr-col" style="display:flex;flex-direction:column"><button class="xp-bub" style="padding: 9px 14px; background: ${bg}; color: ${ink}; border: 0">一則訊息</button></span></div>`;
const PAGE = `<!doctype html><html data-chat-style="tide"><head><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}</style>
<link rel="stylesheet" href="chat-styles.css"><link rel="stylesheet" href="chat-styles/tide.css"><link rel="stylesheet" href="chat-styles/ribbon.css"><link rel="stylesheet" href="character-theme.css"></head>
<body style="height:100vh"><div class="cr-room" style="position:relative;height:100vh;display:flex;flex-direction:column;overflow:hidden">
<div class="cr-top" style="display:flex">${['cr-back', 'cr-who', 'cr-aff', 'cr-look', 'cr-call', 'cr-video'].map((c) => `<button class="${c}"${c === 'cr-who' ? ' style="flex:1"' : ''}>${c === 'cr-who' ? '名字' : '·'}</button>`).join('')}</div>
<div id="msglist" class="cr-list" data-shape="def" style="position:relative;flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column">${(row('their', 'var(--cr-their)', 'var(--cr-their-ink)') + row('mine', 'var(--cr-mine)', 'var(--cr-mine-ink)')).repeat(14)}${row('their', '#FFE08A', '#402A00')}${row('mine', '#123456', '#FFFFFF')}</div>
<div class="cr-foot"><textarea id="draft" class="cr-input" rows="1" style="border:0"></textarea></div></div>
<script>var fit=null;window.WOS={adapt:function(n,f){fit=f}}</script><script src="chat-cover.js"></script>
<script>window.data={signature:'下雨天比較安靜',tags:{core:['慢熱','愛看書','夜貓子','第四個']}};
var inst={state:{who:'a'},setState:function(){this.renderVals()},__live:{charOf:{a:{data:data}}},renderVals:function(){return {npc:{name:'沈硯',bg:'#ABC',ink:'#123',mark:'硯'},dz:{meBg:'#FED',meInk:'#321',meMark:'我'}}}};
fit(inst);var l=document.getElementById('msglist');l.scrollTop=l.scrollHeight;</script></body></html>`;
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (p === '/os/t.html') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE); return; }
  try { const b = readFileSync(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/os/t.html');
  const mode = (m) => page.waitForFunction((m) => document.documentElement.getAttribute('data-tc') === m, m, { timeout: 4000 });
  const card = () => page.evaluate(() => { const q = (s) => document.querySelector('.tc ' + s); return { n: q('.tc-n').textContent, sig: q('.tc-q').hidden ? null : q('.tc-q').textContent, tags: q('.tc-tags').hidden ? [] : [...q('.tc-tags').children].map((x) => x.textContent), av: [q('.tc-me').textContent, q('.tc-ta').textContent], h: q('.tc-card').getBoundingClientRect().bottom / innerHeight }; });
  const taps = () => page.evaluate(() => ['cr-back', 'cr-aff', 'cr-look', 'cr-call', 'cr-video'].filter((c) => { const e = document.querySelector('.' + c), r = e.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width < 40 || r.height < 40 || !e.contains(h); }));
  await mode('open'); await page.waitForTimeout(400);
  let c = await card();
  assert.deepEqual([c.n, c.sig, c.tags, c.av], ['沈硯', '下雨天比較安靜', ['慢熱', '愛看書', '夜貓子'], ['我', '硯']], '名片要用角色自己的資料，標籤最多三個');
  assert.ok(c.h <= .351, '展開時不超過畫面高度的三成五：' + c.h); assert.deepEqual(await taps(), [], '展開時五顆按鈕都按得到');
  // 往上翻：收成一條頂欄，捲動位置不被推動
  const top = await page.evaluate(() => { const l = document.getElementById('msglist'); l.scrollTop = l.scrollHeight - l.clientHeight - 420; return l.scrollTop; });
  await mode('bar'); await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => document.getElementById('msglist').scrollTop), top, '收合不可以推動訊息'); assert.ok((await card()).h * 844 <= 65, '收合後只剩頂欄高'); assert.deepEqual(await taps(), [], '收合時五顆按鈕都按得到');
  await page.evaluate(() => { const l = document.getElementById('msglist'); l.scrollTop = l.scrollHeight; }); await mode('open');
  // 打字：收起；離開輸入框再展開
  await page.focus('#draft'); await mode('bar'); await page.evaluate(() => document.activeElement.blur()); await mode('open');
  // 沒有資料就不留空行；寫成句子的個性不拿來當標籤
  await page.evaluate(() => { inst.__live.charOf.a.data = { personality: '話不多，但是記得每個人喜歡吃什麼。' }; inst.renderVals(); }); await page.waitForTimeout(300);
  c = await card(); assert.deepEqual([c.sig, c.tags], [null, []], '沒有簽名與標籤就不顯示');
  // 自己選過的氣泡顏色不蓋掉
  const cols = () => page.evaluate(() => { const b = [...document.querySelectorAll('.xp-bub')].slice(-2); return b.map((x) => { const s = getComputedStyle(x); return [s.backgroundColor, s.color, s.borderImageSource]; }); });
  // 輸入框的字要在正中；換了桌布，選項卡的問題與名牌要有底
  const room = () => page.evaluate(() => {
    const d = getComputedStyle(document.getElementById('draft')), f = document.querySelector('.cr-room'), w = document.createElement('div'), x = document.createElement('div');
    w.setAttribute('style', 'position:absolute;inset:0;z-index:0;filter: none; opacity: 1'); f.prepend(w); x.className = 'xc-card'; document.getElementById('msglist').append(x);
    const out = { off: Math.abs(parseFloat(d.height) - parseFloat(d.paddingTop) - parseFloat(d.paddingBottom) - parseFloat(d.lineHeight)), pad: [d.paddingTop, d.paddingBottom], q: getComputedStyle(x).backgroundColor, n: getComputedStyle(document.querySelector('.cr-row.g-first'), '::before').backgroundColor };
    w.remove(); x.remove(); return out; });
  const okRoom = (o, n) => { assert.ok(o.off <= 1 && o.pad[0] === o.pad[1], n + '：輸入框的字沒有置中 ' + JSON.stringify(o)); assert.ok(/^rgb\(/.test(o.q), n + '：換桌布後選項卡要有底 ' + o.q); };
  okRoom(await room(), '水影');
  const own = [['rgb(255, 224, 138)', 'rgb(64, 42, 0)', 'none'], ['rgb(18, 52, 86)', 'rgb(255, 255, 255)', 'none']];
  assert.deepEqual(await cols(), own, '水影：自己選的氣泡顏色');
  // 換到別的排版：節點、屬性、變數都不留
  await page.evaluate(() => { document.documentElement.setAttribute('data-chat-style', 'ribbon'); dispatchEvent(new Event('wcs:change')); }); await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('.tc').length, document.documentElement.hasAttribute('data-tc'), /--tc-/.test(document.documentElement.getAttribute('style') || '')]), [0, false, false], '換走要拿乾淨');
  assert.deepEqual(await cols(), own, '緞帶：自己選的氣泡顏色');
  const rb = await room(); okRoom(rb, '緞帶'); assert.ok(/^rgb\(/.test(rb.n), '緞帶：換桌布後名牌要有底 ' + rb.n);
  // 橫放的手機：太矮就只用頂欄
  await page.evaluate(() => { document.documentElement.setAttribute('data-chat-style', 'tide'); dispatchEvent(new Event('wcs:change')); }); await mode('open');
  await page.setViewportSize({ width: 844, height: 390 }); await mode('bar');
  assert.deepEqual(errs, []); console.log('水影的封面與名片：通過');
} finally { await browser.close(); srv.close(); }
