// 區塊編輯器：打字、輸入法、換行合併、方向鍵、行首快捷、行內格式、復原（真的瀏覽器）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { lab } from './editor-lab.mjs';

const P = (content, more) => ({ type: 'paragraph', content, ...more });
test('打字', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop' }), start = async (blocks, props) => { await page.evaluate(() => { document.querySelector('#lab')?.remove(); }); return lab(page, { blocks, props }); };
    const key = (k) => page.keyboard.press(k);

    await t.test('輸入法組字：不重複、不吃字，組字中的 Enter 與方向鍵是輸入法的', async () => {
      const ed = await start([P('你**好**嗎'), P('下一段')]);
      await ed.caret(0, 2); await ed.ime(['ㄨ', 'ㄨㄛ', 'ㄨㄛˇ', '我'], '我們');
      assert.equal(await ed.md(), 'paragraph:你**好我們**嗎\nparagraph:下一段');
      assert.equal(await ed.sel(), '0:4');
      await ed.ime(['ㄉ', 'ㄉㄜ˙']);
      for (const k of ['Enter', 'ArrowDown', 'Tab']) await page.evaluate((k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, isComposing: true, keyCode: 229 })), k);
      await ed.ime([], '的');
      assert.equal(await ed.md(), 'paragraph:你**好我們的**嗎\nparagraph:下一段');
      // 選起來再組字：先刪掉選到的，跨區塊也一樣
      await ed.caret(0, 1, 1, 2); await ed.ime(['ㄗ', '在'], '在');
      assert.equal(await ed.md(), 'paragraph:你在段');
      // 組到一半取消，內容不變；空白行也能組字
      await ed.ime(['ㄅ', '']); await key('Enter'); await ed.ime(['ㄍ', '剛剛'], '剛剛');
      assert.equal(await ed.md(), 'paragraph:你在\nparagraph:剛剛段');
      assert.equal(await ed.seen(), '你在\n剛剛段');
    });

    await t.test('組字時外面換掉內容，等組完再換，字不會不見', async () => {
      const ed = await start([P('甲'), P('乙')]);
      await ed.caret(0, 1); await ed.ime(['ㄅ', 'ㄅㄧ']);
      await page.evaluate(() => { const b = window.lab.blocks.slice(); b[1] = { ...b[1], content: '乙（同步來的）' }; window.lab.set(b); });
      await ed.ime([], '丙'); await page.waitForTimeout(40);
      assert.equal(await ed.md(), 'paragraph:甲丙\nparagraph:乙（同步來的）');
      assert.equal(await ed.sel(), '0:2');
    });

    await t.test('整塊選取時直接打字會接在後面；外面慢半拍送回舊內容時不吃字', async () => {
      let ed = await start([P('甲'), { type: 'divider' }, P('乙')]);
      await ed.caret(0, 0); await key('Escape'); await ed.type('ab'); await key('Escape'); await ed.ime(['ㄋ', 'ㄋㄧ'], '你'); await key('Escape'); await key('ArrowDown'); await ed.ime(['ㄏ'], '好');
      assert.equal(await ed.md(), 'paragraph:甲ab你\ndivider:\nparagraph:好\nparagraph:乙'); assert.equal(await ed.seen(), '甲ab你\n\n好\n乙');
      ed = await start([P('')]); await ed.caret(0, 0);
      for (const c of 'hello world') { await key(c === ' ' ? 'Space' : c); await page.evaluate(() => { const b = structuredClone(window.lab.blocks); setTimeout(() => window.lab.set(b), 5); }); }
      await page.waitForTimeout(400); assert.equal(await ed.md(), 'paragraph:hello world'); assert.equal(await ed.seen(), 'hello world'); assert.equal(await ed.sel(), '0:11');
    });
    await t.test('Enter 切開、Backspace 合併、清單、縮排、換行', async () => {
      const ed = await start([{ type: 'bullet', content: '甲乙' }, P('丙')]);
      await ed.caret(0, 1); await key('Enter'); assert.equal(await ed.md(), 'bullet:甲\nbullet:乙\nparagraph:丙');
      await key('Tab'); assert.equal(await ed.md(), 'bullet:甲\n  bullet:乙\nparagraph:丙');
      await key('End'); await key('Enter'); await key('Enter'); assert.equal((await ed.md()).split('\n')[2], 'bullet:'); await key('Enter'); assert.equal((await ed.md()).split('\n')[2], 'paragraph:');
      await key('Backspace'); assert.equal(await ed.sel(), '1:1'); await key('Shift+Tab'); assert.equal(await ed.md(), 'bullet:甲\nbullet:乙\nparagraph:丙');
      await ed.caret(2, 0); await key('Backspace'); assert.equal(await ed.md(), 'bullet:甲\nbullet:乙丙'); assert.equal(await ed.sel(), '1:1');
      await key('Shift+Enter'); await ed.type('x'); assert.equal(await ed.md(), 'bullet:甲\nbullet:乙\nx丙');
      await ed.caret(1, 0); await key('Backspace'); assert.equal((await ed.md()).startsWith('bullet:甲\nparagraph:乙'), true);
      await ed.caret(0, 1); await key('Delete'); assert.equal(await ed.md(), 'bullet:甲乙\nx丙');
    });

    await t.test('行首快捷與成對的符號', async () => {
      const ed = await start([P('')]);
      const line = async (typed) => { await ed.caret(-1, 0); await ed.type(typed); const b = (await ed.blocks()).at(-1); await page.evaluate(() => window.lab.set([window.lab.reg.createBlock('paragraph', {})])); await page.waitForTimeout(10); return b; };
      for (const [typed, type, more] of [['# 大', 'heading', { level: 1 }], ['###### 小', 'heading', { level: 6 }], ['- 甲', 'bullet'], ['* 甲', 'bullet'], ['1. 甲', 'numbered'], ['3. 甲', 'numbered', { start: 3 }], ['[] 甲', 'checkbox', { checked: false }], ['[x] 甲', 'checkbox', { checked: true }], ['> 甲', 'quote'], ['!! 甲', 'callout']]) {
        const b = await line(typed); assert.equal(b.type, type, typed); for (const k in more) assert.equal(b[k], more[k], typed); assert.equal(b.content, typed.split(' ').pop(), typed);
      }
      assert.equal((await line('```')).type, 'code');
      await ed.caret(-1, 0); await ed.type('---'); assert.equal(await ed.md(), 'divider:\nparagraph:'); assert.equal(await ed.sel(), '1:0');
      for (const [typed, want] of [['a **b** c', 'a **b** c'], ['*b* c', '*b* c'], ['~~b~~ c', '~~b~~ c'], ['==b== c', '==b== c'], ['`b` c', '`b` c'], ['$x^2$ c', '$x^2$ c'], ['[b](https://a.tw) c', '[b](https://a.tw) c']]) assert.equal((await line(typed)).content, want, typed);
      await ed.caret(-1, 0); await ed.type('a **粗** 字'); assert.equal(await page.evaluate(() => document.querySelector('#lab .ed-b:last-child strong').textContent), '粗'); assert.equal((await ed.seen()).split('\n').pop(), 'a 粗 字');
    });

    await t.test('快捷鍵加樣式，沒選字時套用到接下來打的字', async () => {
      const ed = await start([P('一二三四')]);
      await ed.caret(0, 1, 0, 3); await key('Control+b'); await key('Control+i'); assert.equal((await ed.blocks())[0].content, '一***二三***四');
      await key('Control+b'); await key('Control+i'); assert.equal((await ed.blocks())[0].content, '一二三四');
      await ed.caret(0, 4); await key('Control+u'); await ed.type('ab'); await key('Control+u'); await ed.ime(['ㄨ', '五'], '五'); assert.equal((await ed.blocks())[0].content, '一二三四[ab]{u}五');
    });

    await t.test('方向鍵跨區塊保持左右位置；三擊選整塊；Ctrl+A 先一塊再全部', async () => {
      const ed = await start([P('這是第一段比較長的文字在這裡'), P('短'), P('這是第三段也比較長的文字'), { type: 'divider' }, P('最後')]);
      await ed.caret(0, 9); await key('ArrowDown'); assert.equal(await ed.sel(), '1:1'); await key('ArrowDown'); assert.equal(await ed.sel(), '2:9'); await key('ArrowUp'); await key('ArrowUp'); assert.equal(await ed.sel(), '0:9');
      await ed.caret(2, 12); await key('ArrowRight'); assert.equal(await ed.sel(), 'pick 3'); await key('ArrowDown'); assert.equal(await ed.sel(), '4:0'); await key('ArrowUp'); assert.equal(await ed.sel(), 'pick 3'); await key('ArrowLeft'); assert.equal(await ed.sel(), '2:12');
      await ed.caret(1, 0); await key('ArrowLeft'); assert.equal(await ed.sel(), '0:14'); await key('Home'); assert.equal(await ed.sel(), '0:0');
      await ed.caret(0, 3); await key('Shift+ArrowDown'); assert.equal(await ed.sel(), '0:3→1:1');
      await key('Control+a'); await ed.caret(0, 2); await key('Control+a'); assert.equal(await ed.sel(), '0:0→0:14'); await key('Control+a'); assert.equal(await ed.sel(), '0:0→4:2');
      const box = await page.locator('#lab .ed-b').nth(2).boundingBox(); await page.mouse.click(box.x + 40, box.y + 14, { clickCount: 3 }); assert.equal(await ed.sel(), '2:0→2:12');
    });

    await t.test('滑鼠跨區塊選字，刪除、打字取代', async () => {
      const ed = await start([P('第一段文字'), { type: 'bullet', content: '第二項' }, P('第三段文字')]);
      const at = (i, x) => page.locator('#lab .ed-txt').nth(i).boundingBox().then((b) => [b.x + x, b.y + b.height / 2]), a = await at(0, 31), z = await at(2, 31);
      await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(a[0] + 20, a[1] + 20, { steps: 3 }); await page.mouse.move(...z, { steps: 5 }); await page.mouse.up();
      assert.equal(await ed.sel(), '0:2→2:2'); await key('Backspace'); assert.equal(await ed.md(), 'paragraph:第一段文字'); assert.equal(await ed.sel(), '0:2');
      await key('Control+z'); assert.equal(await ed.md(), 'paragraph:第一段文字\nbullet:第二項\nparagraph:第三段文字'); assert.equal(await ed.sel(), '0:2→2:2');
      await ed.type('A'); assert.equal(await ed.md(), 'paragraph:第一A段文字');
    });

    await t.test('復原一步一步合理，打錯了自動格式可以退回來', async () => {
      const ed = await start([P('')]);
      await ed.caret(0, 0); await ed.type('abc'); await key('Enter'); await ed.type('def'); await key('Control+z'); assert.equal(await ed.md(), 'paragraph:abc\nparagraph:');
      await key('Control+z'); assert.equal(await ed.md(), 'paragraph:abc'); await key('Control+z'); assert.equal(await ed.md(), 'paragraph:'); await key('Control+Shift+z'); assert.equal(await ed.md(), 'paragraph:abc');
      await ed.caret(0, 0); await ed.type('- '); assert.equal(await ed.md(), 'bullet:abc'); await key('Control+z'); assert.equal((await ed.blocks())[0].type, 'paragraph'); assert.match(await ed.seen(), /^- abc$/);
      const log = await page.evaluate(() => { const l = window.lab.log.slice(0, 3).map((x) => x.merge); return [l.every(Boolean), new Set(l).size]; }); assert.deepEqual(log, [true, 1]);
    });
    assert.deepEqual(page.errors.filter((e) => !/404|模組「.+」沒有載入/.test(e)), []);
  });
});
