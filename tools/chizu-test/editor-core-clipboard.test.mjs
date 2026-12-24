// 區塊編輯器：複製、剪下、各種貼上、拖檔案進來、連結與標籤的小選單（真的瀏覽器）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { lab } from './editor-lab.mjs';

const P = (content, more) => ({ type: 'paragraph', content, ...more });
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
test('剪貼簿與小選單', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop' }), key = (k) => page.keyboard.press(k);
    const start = async (blocks, props) => { await page.evaluate(() => { document.querySelector('#lab')?.remove(); }); const ed = await lab(page, { blocks, props }); await ed.caret(0, 0); return ed; };

    await t.test('自己的區塊剪下貼回，一模一樣，編號也不變', async () => {
      const ed = await start([{ type: 'heading', level: 2, content: '標**題**' }, { type: 'checkbox', content: '做事', checked: true, indent: 0 }, { type: 'bullet', content: '子項', indent: 1 }, P('')]);
      const before = await ed.blocks();
      await ed.caret(0, 0, 2, 2); const data = await ed.copy(true);
      assert.match(data['text/plain'], /^## 標\*\*題\*\*\n\n- \[x\] 做事/); assert.match(data['text/html'], /<h2[^>]*>標<strong>題<\/strong><\/h2>/);
      await ed.caret(-1, 0); await ed.paste(data);
      const after = (await ed.blocks()).filter((b) => b.content); assert.deepEqual(after.map((b) => [b.id, b.type, b.content, b.checked, b.indent]), before.slice(0, 3).map((b) => [b.id, b.type, b.content, b.checked, b.indent]));
      await ed.caret(1, 1, 1, 2); const part = await ed.copy(); assert.equal(part['text/plain'], '題'); await ed.caret(-1, 2); await ed.paste(part); assert.match((await ed.md()).split('\n').pop(), /\*\*題\*\*$/);
    });

    await t.test('網頁、Markdown、多段純文字、只貼文字', async () => {
      const ed = await start([P('')]);
      await ed.paste({ 'text/html': '<meta charset="utf-8"><h2>標題</h2><p>一段 <b>粗</b> <a href="https://a.tw">連結</a><script>alert(1)</script></p><ul><li>甲<ul><li>乙</li></ul></li></ul><table><tr><th>欄</th></tr><tr><td>值</td></tr></table>', 'text/plain': 'x' });
      let b = await ed.blocks(); assert.deepEqual(b.map((x) => [x.type, x.indent]).slice(0, 5), [['heading', 0], ['paragraph', 0], ['bullet', 0], ['bullet', 1], ['table', 0]]); assert.equal(b[1].content, '一段 **粗** [連結](https://a.tw)');
      const md = await start([P('前後')]); await md.caret(0, 1); await md.paste({ 'text/plain': '# 大\n- 甲\n- 乙\n\n```js\nlet a\n```' });
      assert.equal((await md.md()).split('\n').slice(0, 4).join('|'), 'paragraph:前|heading1:大|bullet:甲|bullet:乙'); assert.equal((await md.md()).endsWith('paragraph:後'), true);
      const plain = await start([P('')]); await plain.paste({ 'text/plain': '第一行\n第二行 *不是斜體\n第三行' }); assert.equal(await plain.md(), 'paragraph:第一行\nparagraph:第二行 *不是斜體\nparagraph:第三行'); assert.equal(await plain.sel(), '2:3');
      // 這組鍵平常是叫出剪貼簿面板（裡面 Shift+Enter 就是只貼文字）；使用者把面板的快捷鍵拿掉以後，才輪到編輯器自己的只貼文字
      await page.evaluate(async () => { const { settings } = await import('/chizu/core/settings.mjs'); settings.set('keys.custom', { 'clipboard.panel': '' }); });
      const only = await start([P('')]); await page.evaluate(() => document.activeElement?.blur()); await only.caret(0, 0); // 按鍵和貼上在真的瀏覽器裡是緊接著的，要放在同一次裡送；分開送，電腦忙的時候會隔太久
      await page.evaluate(() => { const at = document.activeElement, d = new DataTransfer(); d.setData('text/html', '<h1>大</h1>'); d.setData('text/plain', '# 大'); at.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', code: 'KeyV', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); at.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); assert.equal(await only.md(), 'paragraph:# 大'); await page.evaluate(async () => { const { settings } = await import('/chizu/core/settings.mjs'); settings.set('keys.custom', undefined); });
      const bad = await start([P('[點](javascript:alert(1))'), P('')]); await bad.caret(1, 0);          // 貼進來的東西不能夾帶會執行的內容
      await bad.paste({ 'text/html': '<p><a href="javascript:alert(1)">壞</a> <a href="https://b.tw">好</a><img src="x" onerror="window.hurt=1"></p>' }); await bad.paste({ 'text/html': `<div data-chizu-slice="${encodeURIComponent(JSON.stringify({ v: 1, blocks: [{ type: 'paragraph', content: '[x](javascript:alert(2))' }, { type: '沒有這種', content: '<img src=x onerror=window.hurt=2>' }] }))}">x</div>`, 'text/plain': 'x' });
      await page.waitForTimeout(120); assert.deepEqual(await page.evaluate(() => [window.hurt, [...document.querySelectorAll('#lab a')].map((a) => a.getAttribute('href'))]), [undefined, ['https://b.tw']]);
    });

    await t.test('網址：貼在選取的字上變連結；圖片與檔案存進裝置', async () => {
      const ed = await start([P('看這裡喔'), P('')]);
      await ed.caret(0, 1, 0, 3); await ed.paste({ 'text/plain': 'https://example.com/a' }); assert.equal((await ed.blocks())[0].content, '看[這裡](https://example.com/a)喔');
      await ed.caret(1, 0); await ed.paste({ 'text/plain': 'https://example.com/b' }); assert.equal((await ed.blocks())[1].content, 'https://example.com/b'); assert.equal(await page.locator('#lab .ed-a').count(), 2);
      await key('Enter'); await ed.paste({ files: [{ name: '照片.png', type: 'image/png', b64: PNG }, { name: '報告.pdf', type: 'application/pdf', b64: PNG }] }); await page.waitForTimeout(250);
      const b = (await ed.blocks()).slice(-2); assert.deepEqual(b.map((x) => x.type), ['image', 'file']); assert.match(b[0].blobId, /^blob_/); assert.equal(b[1].name, '報告.pdf');
    });

    await t.test('[[ 挑筆記、沒有就建立；@ 認得日期；# 挑標籤；/ 換成區塊', async () => {
      const ed = await start([P('')]);
      await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); store.create('note', { title: '測試用的筆記', tags: ['讀書'], blocks: [] }); store.create('person', { title: '王小美' }); });
      await ed.caret(0, 0); await ed.type('[['); await ed.ime(['測試'], '測試用'); await key('Enter'); assert.equal((await ed.blocks())[0].content, '[[測試用的筆記]]');
      await ed.type(' [['); await ed.ime(['新'], '還沒有的'); await key('Enter'); assert.match((await ed.blocks())[0].content, /\[\[還沒有的\]\]$/); assert.equal(await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); return store.all('note').filter((n) => n.title === '還沒有的').length; }), 1);
      await key('Enter'); await ed.type('@'); await ed.ime(['明'], '明天'); await key('Enter'); assert.match((await ed.blocks())[1].content, /^\[@.+\]\(#\/calendar\/\d{4}-\d\d-\d\d\) $/);
      await ed.type('@'); await ed.ime(['小'], '小美'); await key('Enter'); assert.match((await ed.blocks())[1].content, /\[@王小美\]\(#\/contacts\/person_\w+\) $/);
      await ed.type('#'); await ed.ime(['讀'], '讀'); await key('Enter'); assert.match((await ed.blocks())[1].content, /#讀書 $/);
      await key('Enter'); await ed.type('/h2'); await key('Enter'); await ed.type('ok'); assert.equal((await ed.md()).split('\n').pop(), 'heading2:ok');
      await key('Enter'); await ed.type('1/2 '); await ed.type('/'); await key('Escape'); await ed.type('x'); assert.equal((await ed.md()).split('\n').pop(), 'paragraph:1/2 /x');
    });

    await t.test('只有一段的 RichText：貼多段會接成一段，不會跑出區塊', async () => {
      await page.evaluate(() => { document.querySelector('#lab')?.remove(); });
      await page.evaluate(async () => { const ed = await import('/chizu/editor/index.mjs'), lib = await import('/chizu/core/lib.mjs'), box = document.createElement('div'); box.id = 'lab'; box.style.cssText = 'position:fixed;inset:0;z-index:70;background:var(--bg);padding:40px'; document.body.append(box); const App = () => { const [v, set] = lib.useState('一**二**'); window.rich = v; return lib.html`<${ed.RichText} value=${v} onChange=${set} singleLine />`; }; lib.render(lib.html`<${App} />`, box); });
      await page.click('#lab .ed-txt'); await key('End'); await page.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/html', '<h1>三</h1><p>四 <i>五</i></p>'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
      await key('Enter'); await page.keyboard.type('x'); await page.waitForTimeout(30); assert.equal(await page.evaluate(() => window.rich), '一**二**三 四 *五x*');
    });
    assert.deepEqual(page.errors.filter((e) => !/404|模組「.+」沒有載入/.test(e)), []);
  });
});
