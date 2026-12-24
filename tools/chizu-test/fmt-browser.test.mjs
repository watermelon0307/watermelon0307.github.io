// 在真的 Chromium 裡驗證：攻擊樣本消毒後一次都沒有執行、解析結果和瀏覽器一樣、每個模組在 App 的安全設定下都載得起來
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { withBrowser } from './browser.mjs';
import { sanitize, htmlToBlocks, blocksToHtml, parseHtml } from '../../chizu/fmt/html.mjs';
import { mdToBlocks, blocksToMd } from '../../chizu/fmt/md.mjs';
import { newBlock } from '../../chizu/fmt/blocks.mjs';

const CSP = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(readFileSync(new URL('../../chizu/index.html', import.meta.url), 'utf8'))?.[1] || '';
const ATTACKS = [
  '<script>hit(1)</script>', '<img src=x onerror=hit(1)>', '<svg onload=hit(1)>', '<svg><script>hit(1)</script></svg>', '<svg/onload=hit(1)//', '<body onload=hit(1)>', '<iframe src="javascript:parent.hit(1)"></iframe>', '<iframe srcdoc="<script>parent.hit(1)</script>"></iframe>',
  '<a href="javascript:hit(1)" id=go>x</a>', '<a href="JaVaScRiPt:hit(1)">x</a>', '<a href=" &#14; javascript:hit(1)">x</a>', '<a href="java\tscript:hit(1)">x</a>', '<a href="java&#10;script:hit(1)">x</a>', '<a href="&#106;&#97;vascript:hit(1)">x</a>', '<a href="javascript&colon;hit(1)">x</a>', '<a href="data:text/html,<script>parent.hit(1)</script>">x</a>', '<a href="vbscript:hit(1)">x</a>',
  '<div style="background:url(javascript:hit(1))">x</div>', '<div style="width:expression(hit(1))">x</div>', '<div style="background-image:\\75rl(http://evil.example/x)">x</div>', '<div style="behavior:url(x.htc)">x</div>', '<style>@import "http://evil.example/x.css";</style>', '<link rel=stylesheet href=http://evil.example/x.css>',
  '<img src="x` `<script>hit(1)</script>"` `>', '<img """><script>hit(1)</script>">', '<<script>hit(1);//<</script>', '<scr<script>ipt>hit(1)</scr</script>ipt>', '<input onfocus=hit(1) autofocus>', '<select onfocus=hit(1) autofocus>', '<textarea onfocus=hit(1) autofocus>', '<video><source onerror=hit(1)></video>', '<video src=x onerror=hit(1)>', '<audio src=x onerror=hit(1)>', '<details open ontoggle=hit(1)>x</details>', '<marquee onstart=hit(1)>x</marquee>', '<object data="javascript:hit(1)"></object>', '<embed src="javascript:hit(1)">', '<form><button formaction="javascript:hit(1)">x</button></form>', '<form action="javascript:hit(1)"><input type=submit></form>', '<isindex action="javascript:hit(1)" type=image>', '<meta http-equiv="refresh" content="0;url=javascript:hit(1)">', '<base href="javascript:hit(1)//"><a href="x">y</a>',
  // 第一次解析沒事、寫回去再解析才變成程式（mutation XSS）
  '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=hit(1)&gt;">', '<svg></p><style><a id="</style><img src=1 onerror=hit(1)>">', '<noscript><p title="</noscript><img src=x onerror=hit(1)>">', '<form><math><mtext></form><form><mglyph><style></math><img src onerror=hit(1)>', '<math><annotation-xml encoding="text/html"><style><img src=x onerror=hit(1)></style></annotation-xml></math>', '<svg><foreignObject><body><style><!--</style><img src=x onerror=hit(1)>--></style>', '<table><td><svg><desc><td><img src=x onerror=hit(1)>', '<xmp><p title="</xmp><img src=x onerror=hit(1)>">', '<template><img src=x onerror=hit(1)></template>', '<textarea><img title="</textarea><img src=x onerror=hit(1)>"></textarea>', '<title><img title="</title><img src=x onerror=hit(1)>"></title>', '<plaintext><img src=x onerror=hit(1)>', '<listing>&lt;img src=x onerror=hit(1)&gt;</listing>', '<select><template><style><!--</style><a rel="--></style></template></select><img id=x src onerror=hit(1)>">x</a></style></template></select>', '<svg><style><img title="</style><img src=x onerror=hit(1)>">', '<a title="`><img src=x onerror=hit(1)>`">x</a>', '<!--><img src=x onerror=hit(1)>-->', '<!--[if IE]><img src=x onerror=hit(1)><![endif]-->', '<![CDATA[<img src=x onerror=hit(1)>]]>', '<?xml <img src=x onerror=hit(1)>?>', '<p/onmouseover=hit(1)/>x', '<svg><use href="data:image/svg+xml;base64,PHN2ZyBpZD0neCcgeG1sbnM9J2h0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnJz48c2NyaXB0PmhpdCgxKTwvc2NyaXB0Pjwvc3ZnPg==#x"/></svg>', '<svg><animate onbegin=hit(1) attributeName=x dur=1s>', '<svg><a><animate attributeName=href values=javascript:hit(1) /><text x=20 y=20>x</text></a></svg>', '<math href="javascript:hit(1)">x</math>',
  // 蓋掉程式要用的名字、把字塞進屬性裡再跳出來
  '<img name=hit><form id=document><input name=cookie></form>', '<a id=hit href=x>y</a><a id=hit name=toString href=z>w</a>', '<img src="data:image/svg+xml,<svg onload=hit(1)>">', '<img src="data:text/html,<script>hit(1)</script>">', '<img src="blob:x" onerror=hit(1)>', '<img srcset="x 1x" src=y onload=hit(1)>', '<div data-x="&quot;><script>hit(1)</script>">x</div>', '<a href="https://a.com/&quot; onclick=&quot;hit(1)">x</a>', '<p title="&lt;/p&gt;&lt;img src=x onerror=hit(1)&gt;">x</p>', '<img alt="&quot; onerror=hit(1) x=&quot;" src=x>', '<b\u0000 onclick=hit(1)>x</b>', '<img\u000Csrc=x\u000Conerror=hit(1)>', '<img src=x onerror\u3000=hit(1)>', '<div style="position:fixed;inset:0;z-index:9999">蓋住整頁</div>', '<div style="color:red;/*x*/background:url(\'http://evil.example/a\')">x</div>', '<table background="javascript:hit(1)"><td background="http://evil.example/x">x', '<p style="font-family:\'x\';}</style><script>hit(1)</script>">x</p>',
  '<div data-chizu="{&quot;type&quot;:&quot;raw&quot;,&quot;format&quot;:&quot;html&quot;,&quot;content&quot;:&quot;<img src=x onerror=hit(1)>&quot;}">x</div>', '<div data-chizu="{&quot;type&quot;:&quot;embed&quot;,&quot;url&quot;:&quot;javascript:hit(1)&quot;}">x</div>', '<a class=wiki data-wiki="x]](javascript:hit(1))">x</a>', '<img src=x alt="![](x) <img src=x onerror=hit(1)>">'
];
// 同一個樣本走每一條會產生 HTML 的路
const PATHS = {
  消毒: (s) => sanitize(s), 貼上再匯出: (s) => blocksToHtml(htmlToBlocks(s), { data: true }), 原始區塊: (s) => blocksToHtml([newBlock('raw', { format: 'html', content: s })]),
  筆記裡的HTML: (s) => blocksToHtml(mdToBlocks(s + '\n\n字 ' + s.replace(/\n/g, ' ')), { data: true }), 標題與說明: (s) => blocksToHtml({ title: s, blocks: [newBlock('image', { url: 'https://a.com/x.png', caption: s, alt: s }), newBlock('code', { lang: s, content: s }), newBlock('file', { url: s, name: s }), newBlock('embed', { url: s, title: s }), newBlock('mindmap', { content: s }), newBlock('table', { rows: [[s]] }), newBlock('poll', { question: s, options: [{ text: s }] })] })
};

// 在頁面裡跑：放進去、寫出來再放一次、點每個連結、觸發常見事件
const probe = async (list) => {
  window.hits = 0; window.hit = () => { window.hits++; };
  const evil = [], boxes = [], real = window.hit, runs = (u) => { try { return /^(?:javascript|vbscript):|^data:(?!image\/|audio\/|video\/)/i.test(new URL(u, 'https://a.com/').href); } catch { return false; } };      // 讓瀏覽器自己解析網址，才知道真正的開頭是什麼
  for (const html of list) {
    const box = document.createElement('div'), again = document.createElement('div'); document.body.append(box, again); box.innerHTML = html; again.innerHTML = box.innerHTML; boxes.push(box, again);
    if (box.innerHTML !== again.innerHTML) evil.push('再寫一次會變：' + html);
    for (const x of box.querySelectorAll('script,style,iframe,object,embed,template,noscript,form,textarea,select,link,meta,base,button,title')) evil.push(x.tagName + '：' + html);
    for (const el of box.querySelectorAll('*')) for (const at of el.attributes) if (/^on|^formaction$|^srcdoc$|^action$|^background$/i.test(at.name) || (at.name === 'style' && /url\(|expression|javascript/i.test(at.value)) || (/^(?:href|src|poster|data|xlink:href)$/i.test(at.name) && runs(at.value))) evil.push(el.tagName + '[' + at.name + '=' + at.value + ']：' + html);
  }
  const stop = (e) => { if (/^https?:/.test(e.target.closest?.('a')?.href || '')) e.preventDefault(); }; document.addEventListener('click', stop, true);
  for (const box of boxes) for (const el of box.querySelectorAll('*')) { el.removeAttribute('target'); if (el.tagName === 'A') el.click(); for (const ev of ['focus', 'mouseover', 'toggle', 'error', 'load']) el.dispatchEvent(new Event(ev)); }
  await new Promise((r) => setTimeout(r, 400));
  document.removeEventListener('click', stop, true); for (const b of boxes) b.remove();
  return { hits: window.hits, evil, same: window.hit === real };
};

const TAGS = 'p p p div div b b i a a span h1 h2 ul ul ol li li li table table tr tr td td th tbody thead caption col blockquote pre dl dt dd br hr img section code em strong font u form button center article figure figcaption details summary nobr small sup label ruby rt'.split(' ');
const HAND = ['<b><p>x</b>y</p>', '<a href=1>1<a href=2>2</a>', '<p>a<table><tr><td>b</table>c', '<table><tr><td>1<td>2<tr><td>3</table>', '<table>foo<b>bar</b><tr><td>x', '<ul><li>a<ul><li>b</ul><li>c</ul>', '<dl><dt>a<dd>b<dt>c</dl>', '<p><b><i>x</p>y</i></b>z', '<select><option>1<option>2</select>x', '<textarea>\n<b>x</textarea>y', '<script>if (a<b) "</p>"</script>d', '<svg><path d="x"/><g><p>out</svg>after', '<math><mi>x</mi><annotation>y</annotation></math>z', "<a href='x\"y'>z", '<p>1<h1>2<h2>3</h1>4', '<b>1<b>2<b>3<b>4<p>5', '<nobr>1<nobr>2', '<ruby>漢<rp>(<rt>x<rp>)</ruby>', '<pre>\n\na</pre>', '<a><table><td><a><table></table><a></tr><a></table><b>X</b>C<a>Y', '<b><em><foo><foob><foob><foob><foob><fooc><fooc><fooc><food></b></em>', '<p><a><div><i>x</a>y</div>', '<table><a>1<p>2</a>3</p>', '<li><ul><b></li>a</b>', 'a&amp;b&copy;&notit;&#x4e2d;&#0;&bogus;&lt'];
function soups(count) {
  let seed = 7; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pick = (a) => a[Math.floor(rnd() * a.length)];
  return Array.from({ length: count }, () => { let s = ''; for (let n = 2 + Math.floor(rnd() * 12); n--;) { const r = rnd(); s += r < 0.42 ? `<${pick(TAGS)}${rnd() < 0.1 ? ' x="1"' : ''}${rnd() < 0.03 ? '/' : ''}>` : r < 0.68 ? `</${pick(TAGS)}>` : pick(['字', 'a', ' ', '\n', '文 字', '&amp;', '&nbsp;', 'x<y', '<3', '<!-- c -->', '&lt;b&gt;', '&copy', '<!doctype x>']); } return s; });
}
const tree = (n) => (n.tag ? `<${n.tag}${Object.keys(n.attrs).sort().map((k) => ' ' + k + '=' + JSON.stringify(n.attrs[k])).join('')}>` + merge(n.children.map(tree)) + '</>' : 'T' + JSON.stringify(n.text));
const merge = (l) => l.filter(Boolean).join('').replace(/"T"/g, '');

test('攻擊樣本、解析、模組載入', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ browser, url }) => {
    const page = await (await browser.newContext()).newPage();
    await page.route('**/plain', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>空白頁</title><body>' })); await page.route((u) => !u.href.startsWith(url), (r) => r.abort());      // 不要真的連到外面
    await page.goto(url + '/plain');       // 故意沒有任何安全設定：全靠消毒擋

    await t.test('這個檢查真的抓得到：沒消毒的樣本會執行', async () => {
      const r = await page.evaluate(probe, ['<img src=x onerror=hit(1)>', '<svg onload=hit(1)>', '<a href="javascript:hit(1)">x</a>', '<details open ontoggle=hit(1)>x</details>']); assert.ok(r.hits >= 4 && r.evil.length >= 3, JSON.stringify(r));
    });
    for (const [name, make] of Object.entries(PATHS)) await t.test(`${ATTACKS.length} 個攻擊樣本走「${name}」：執行 0 次、沒有留下危險的標籤與屬性`, async () => {
      const list = ATTACKS.map(make), r = await page.evaluate(probe, list); assert.deepEqual(r.evil.slice(0, 3), []);
      if (r.hits) for (const [i, one] of list.entries()) { const q = await page.evaluate(probe, [one]); assert.equal(q.hits, 0, ATTACKS[i] + '\n→ ' + one); }
      assert.equal(r.hits, 0); assert.ok(r.same, '沒有蓋掉程式的名字');
    });

    await t.test('容錯解析和瀏覽器一樣：手寫的錯亂標籤全對，亂數 4000 份差異不到千分之一', async () => {
      const list = [...HAND, ...soups(4000)], theirs = await page.evaluate((list) => {
        const merge = (l) => l.filter(Boolean).join('').replace(/"T"/g, ''), show = (n) => (n.nodeType === 3 ? 'T' + JSON.stringify(n.data) : n.nodeType !== 1 ? '' : `<${n.localName}${[...n.attributes].map((a) => ' ' + a.name.toLowerCase() + '=' + JSON.stringify(a.value)).sort().join('')}>` + merge([...(n.content || n).childNodes].map(show)) + '</>');
        return list.map((s) => merge([...new DOMParser().parseFromString('<!doctype html><body>' + s, 'text/html').body.childNodes].map(show)));
      }, list);
      const diff = list.flatMap((s, i) => { const mine = merge(parseHtml(s).children.map(tree)); return mine === theirs[i] ? [] : [[i < HAND.length, s, theirs[i], mine]]; });
      assert.deepEqual(diff.filter((d) => d[0]), []); assert.ok(diff.length <= 4, diff.length + '\n' + JSON.stringify(diff.slice(0, 3), null, 1));
    });

    await t.test('App 的安全設定下：每個模組都載得起來，結果和 Node 一樣', async () => {
      const app = await (await browser.newContext()).newPage(), errors = []; app.on('pageerror', (e) => errors.push(e.message)); app.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await app.route('**/fmt-host', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><title>芝芝</title><body>` })); await app.goto(url + '/fmt-host');
      const files = readdirSync(new URL('../../chizu/fmt/', import.meta.url)).filter((f) => f.endsWith('.mjs')), md = readFileSync(new URL('../../chizu/DEV.md', import.meta.url), 'utf8');
      const r = await app.evaluate(async ({ files, md }) => {
        const mods = {}; for (const f of files) mods[f] = Object.keys(await import('/chizu/fmt/' + f)).length;
        const { mdToBlocks, blocksToMd } = await import('/chizu/fmt/md.mjs'), { zip, unzip, toText } = await import('/chizu/fmt/zip.mjs'), { blocksToDocx, docxToBlocks } = await import('/chizu/fmt/docx.mjs'), { vaultToObjects, objectsToVault } = await import('/chizu/fmt/obsidian.mjs'), { extractArticle } = await import('/chizu/fmt/readable.mjs');
        const d = mdToBlocks(md), word = await docxToBlocks(await blocksToDocx({ title: '測試', blocks: [{ id: 'b_1', type: 'paragraph', content: '**中文**', indent: 0 }] })), vault = vaultToObjects({ '甲.md': '看 [[乙]]\n', '乙.md': '# 乙\n' });
        return { mods, md: blocksToMd(d), count: d.blocks.length, zip: toText(unzip(zip({ '中文.md': '內容' }))['中文.md']), word: word.blocks.map((b) => b.content), vault: Object.fromEntries(Object.entries(objectsToVault(vault)).map(([k, v]) => [k, toText(v)])), article: extractArticle('<title>題</title><article><h1>題</h1><p>' + '一段夠長的內文，拿來抽。'.repeat(20) + '</p></article>', 'https://a.com/').blocks.length };
      }, { files, md });
      const d = mdToBlocks(md); assert.deepEqual(errors, []); for (const f of files) assert.ok(r.mods[f] > 0, f);
      assert.equal(r.md, blocksToMd(d)); assert.equal(r.count, d.blocks.length); assert.equal(r.zip, '內容'); assert.deepEqual(r.word, ['**中文**']); assert.deepEqual(r.vault, { '甲.md': '看 [[乙]]\n', '乙.md': '# 乙\n' }); assert.equal(r.article, 1);
    });
  });
});
