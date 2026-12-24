// 文字樣式：換大小、字體、對齊；存成 Markdown、網頁、Word 再讀回來都還在；頁面設定記得上次選的，列印照著做。
import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineTokens, tokensToInline, sameInline } from '../../chizu/fmt/blocks.mjs';
import { mdToBlocks, blocksToMd } from '../../chizu/fmt/md.mjs';
import { blocksToHtml, htmlToBlocks } from '../../chizu/fmt/html.mjs';
import { blocksToDocx, docxToBlocks } from '../../chizu/fmt/docx.mjs';
import { unzip, toText } from '../../chizu/fmt/zip.mjs';
import { printDocument, withKai } from '../../chizu/fmt/print.mjs';
import { withBrowser, overflow } from './browser.mjs';
import { lab } from './editor-lab.mjs';

const P = (content, more) => ({ type: 'paragraph', content, ...more }), LINE = '先[說重點]{size=xl font=kai}，再[**細講**]{u c=taro bg=matcha size=s}和[程式]{font=mono}', DOC = [{ type: 'heading', level: 2, content: '[秋季]{size=l}企劃', align: 'center' }, P(LINE), P('[明體]{font=ming}結尾', { align: 'right' })];
const BLOCKS = DOC.map((b, i) => ({ id: 'b_' + i, indent: 0, ...b })), seen = (blocks) => blocks.map((b) => [b.type, b.content, b.align || '']), WANT = DOC.map((b) => [b.type, b.content, b.align || '']);

test('大小與字體記在內容裡：寫得出來、讀得回來，不認得的當文字', () => {
  for (const s of [LINE, '[大]{size=l}[小]{size=s}', '[明]{font=ming}', '[連結](https://a.tw)和[**粗**體]{size=xl}']) assert.ok(sameInline(inlineTokens(s), inlineTokens(tokensToInline(inlineTokens(s)))), s);
  assert.equal(tokensToInline(inlineTokens('[字]{size=l font=kai}')), '[字]{size=l font=kai}'); assert.equal(inlineTokens('[字]{size=huge}')[0].t, 'text');
  const [outer] = inlineTokens('[字]{bg=matcha size=l}'); assert.deepEqual([outer.t, outer.children[0].t], ['size', 'bg'], '底色要在大小裡面，才會跟著字的高度');
});
test('存成 Markdown、網頁、Word 再讀回來，大小、字體、對齊都還在', async () => {
  const doc = { blocks: BLOCKS };
  assert.deepEqual(seen(mdToBlocks(blocksToMd(doc)).blocks), WANT, 'Markdown');
  const ob = blocksToMd(doc, { flavor: 'obsidian' }); assert.match(ob, /font-size:1\.25em/);
  for (const o of [{}, { standalone: true, title: false }]) { const page = blocksToHtml(doc, o); assert.match(page, /text-align:center/); assert.deepEqual(seen(htmlToBlocks(page).blocks ?? htmlToBlocks(page)), WANT, o.standalone ? '整頁' : '片段'); }
  const file = blocksToDocx(doc), xml = toText(unzip(file)['word/document.xml']); assert.match(xml, /w:eastAsia="DFKai-SB"/); assert.match(xml, /<w:jc w:val="center"\/>/); assert.match(xml, new RegExp(`<w:sz w:val="${Math.round(30 * 1.25)}"/>`), '標題裡的大字照標題的大小放大');
  const back = await docxToBlocks(file); assert.deepEqual(seen(back.blocks), WANT, 'Word');
});
test('別人的文件整篇標楷體、12 級字，不會每一段都被標上字體', () => {
  const l = htmlToBlocks('<p style="font-family:標楷體;font-size:12pt">甲</p><p><span style="font-family:DFKai-SB;font-size:16px">乙</span></p>'); assert.deepEqual((l.blocks ?? l).map((b) => b.content), ['甲', '乙']);
});
test('紙張：B5、自訂大小、橫的；Word 照同一份設定', () => {
  assert.match(printDocument('<p>x</p>', 't', { paper: 'B5' }), /@page\{size:182mm 257mm/); assert.match(printDocument('<p>x</p>', 't', { paper: [100, 150], landscape: true, margin: 8, footer: false }), /@page\{size:150mm 100mm;margin:8mm 8mm 8mm 8mm;\}/); assert.match(printDocument('<p>x</p>', 't', { paper: [0, 'x'] }), /size:210mm 297mm/);
  const files = unzip(blocksToDocx({ blocks: BLOCKS }, { page: 'B5', landscape: true, margin: 10, footer: { text: '內部用', num: false } })), xml = toText(files['word/document.xml']), foot = toText(files['word/footer1.xml']); assert.match(xml, /<w:pgSz w:w="14570" w:h="10318" w:orient="landscape"\/><w:pgMar w:top="567" w:right="567"/); assert.match(foot, /內部用/); assert.ok(!foot.includes('NUMPAGES'));
  const kai = withKai(printDocument(blocksToHtml({ blocks: BLOCKS }, { standalone: true }), 't'), 'https://x.tw/fonts/iansui.css'); assert.match(kai, /font-src data: https:\/\/x\.tw/); assert.match(kai, /<link rel="stylesheet" href="https:\/\/x\.tw\/fonts\/iansui\.css"><\/head>/); assert.equal(withKai('<p>沒有楷體</p>'), '<p>沒有楷體</p>');
});

test('畫面', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    await t.test('桌面：選字換大小、字體、對齊，按 Enter 接著對齊，復原回得去', async () => {
      const page = await open({ size: 'desktop' }), ed = await lab(page, { blocks: [P('第一段文字'), { type: 'bullet', content: '清單' }] }), tap = async (key, name) => { await page.click(`.ed-bar [aria-label="${key}"]`); await page.click(`.ed-panel button:has-text("${name}")`); await page.waitForTimeout(260); };
      await ed.caret(0, 1, 0, 3); await page.waitForSelector('.ed-bar'); await tap('字的大小', '特大'); assert.equal((await ed.blocks())[0].content, '第[一段]{size=xl}文字'); await tap('字體', '楷體'); assert.equal((await ed.blocks())[0].content, '第[一段]{size=xl font=kai}文字');
      const big = await page.evaluate(() => { const el = document.querySelector('#lab .s-xl'); return [parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(el.parentElement).fontSize), getComputedStyle(el.querySelector('.f-kai') || el).fontFamily]; }); assert.ok(Math.abs(big[0] - 1.6) < .01); assert.match(big[1], /Kaiti/);
      await tap('對齊', '置中'); assert.equal((await ed.blocks())[0].align, 'center'); assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#lab .ed-txt')).textAlign), 'center'); assert.equal(await ed.sel(), '0:1→0:3', '選取還在');
      await tap('字的大小', '一般'); await tap('字體', '內文'); assert.equal((await ed.blocks())[0].content, '第一段文字'); await ed.caret(0, 5); await page.keyboard.press('Enter'); await page.keyboard.type('x'); assert.deepEqual((await ed.blocks()).map((b) => b.align || ''), ['center', 'center', '']);
      for (let i = 0; i < 12; i++) await page.keyboard.press('Control+z'); assert.deepEqual((await ed.blocks()).map((b) => [b.content, b.align || '']), [['第一段文字', ''], ['清單', '']]);
      await ed.caret(1, 0, 1, 2); await page.waitForSelector('.ed-bar'); assert.equal(await page.locator('.ed-bar [aria-label="對齊"]').isDisabled(), true, '清單不能置中'); assert.deepEqual(page.errors.filter((e) => !/404|more-tools/.test(e)), []);
    });
    await t.test('手機：一顆「文字樣式」打開整份，選了就套用', async () => {
      const page = await open({ size: 'phone' }), ed = await lab(page, { blocks: [P('第一段文字')] }); await page.tap('#lab .ed-txt'); await page.waitForTimeout(400); await ed.caret(0, 0, 0, 3); await page.waitForTimeout(120);
      const pick = async (row, name) => { await page.tap('.ed-key [aria-label="文字樣式"]'); await page.waitForSelector('.ed-panel'); await page.waitForTimeout(350); assert.deepEqual(await page.locator('.ed-panel section > b').allTextContents(), ['大小', '字體', '文字顏色', '底色', '對齊']); await page.tap(`.ed-panel [aria-label="${row}"] button:has-text("${name}")`); await page.waitForTimeout(500); };
      await pick('大小', '大'); await pick('對齊', '靠右'); const [b] = await ed.blocks(); assert.equal(b.content, '[第一段]{size=l}文字'); assert.equal(b.align, 'right'); assert.deepEqual(await overflow(page), []);
    });
    await t.test('筆記匯出 PDF：先選紙張與邊界，照設定印，下次打開還記得', async () => {
      const page = await open({ size: 'desktop', path: '/chizu/#/notes', init: () => { window.print = () => {}; } }); await page.waitForSelector('html[data-ready]'); const id = await page.evaluate((blocks) => import('/chizu/core/store.mjs').then(({ store }) => store.create('note', { title: '秋季企劃', type: 'block_document', blocks: blocks.map((b, i) => ({ indent: 0, ...b, id: 'b_' + i })) }).id), DOC);
      const share = () => page.evaluate((i) => import('/chizu/modules/notes/share/index.mjs').then((m) => { m.openShare([i]); }), id); await share(); await page.click('.ntsh-ways button:has-text("PDF")'); await page.waitForSelector('.ed-pg');
      await page.click('.ed-pg .cz-sel'); await page.click('.cz-menu button:has-text("B5")'); await page.click('.ed-pg [role="tab"]:has-text("橫的")'); await page.click('.ed-pg [aria-label="邊界"] [role="tab"]:has-text("窄")'); await page.click('.ed-pg [aria-label="頁首"] [role="tab"]:has-text("自己打")'); await page.fill('[aria-label="頁首的字"]', '內部草稿');
      await page.click('button:has-text("打開列印視窗")'); await page.waitForSelector('iframe[title="列印用"]', { state: 'attached' }); const doc = await page.evaluate(() => document.querySelector('iframe[title="列印用"]').srcdoc); assert.match(doc, /@page\{size:257mm 182mm;margin:14mm 11mm 14mm 11mm;@top-center\{content:"內部草稿"/); assert.match(doc, /counter\(page\) " \/ " counter\(pages\)/); assert.match(doc, /text-align:center/);
      await page.reload(); await page.waitForSelector('html[data-ready]'); await share(); await page.click('.ntsh-ways button:has-text("PDF")'); await page.waitForSelector('.ed-pg'); assert.match(await page.locator('.ed-pg .cz-sel').textContent(), /B5/); assert.equal(await page.inputValue('[aria-label="頁首的字"]'), '內部草稿'); assert.deepEqual(await overflow(page), []);
    });
  });
});

test('用說的改文字樣式：聽得懂對齊、大小、字體、顏色；只改樣式，不動文字', async () => {
  const { readLook, styleBlocks } = await import('../../chizu/modules/notes/types/letters.mjs'), has = (t) => ['結論', '第一段'].includes(t);
  for (const [said, want] of Object.entries({ '把標題置中': { part: 'heads', align: 'center' }, '幫我把所有標題都靠右': { part: 'heads', align: 'right' }, '把『結論』放大一點': { find: '結論', size: 'l' }, '結論改成紅色': { find: '結論', color: 'strawberry' }, '整篇改成標楷體': { part: 'all', font: 'kai' }, '把『第一段』這三個字標成黃色底': { find: '第一段', bg: 'cheese' }, '全文改成一般字體': { part: 'all', font: 'body' } })) assert.deepEqual(readLook(said, has), want, said);
  for (const said of ['把會議移到中間', '把預算放大一倍', '把標題改成秋季企劃', '把客廳漆成紅色', '結論是什麼', '字體有哪些']) assert.equal(readLook(said, has), null, said);
  const blocks = [{ id: 'a', type: 'heading', level: 2, content: '結論', indent: 0 }, { id: 'b', type: 'paragraph', content: '先說**結論**，再說結論的理由', indent: 0 }, { id: 'c', type: 'bullet', content: '結論', indent: 0, locked: true }, { id: 'd', type: 'columns', cols: [{ id: 'x', blocks: [{ id: 'e', type: 'paragraph', content: '沒有', indent: 0 }] }] }];
  const big = styleBlocks(blocks, { find: '結論', size: 'l' }); assert.equal(big.count, 2); assert.equal(big.blocks[2], blocks[2], '鎖定的不動'); assert.match(big.blocks[1].content, /結論[^{]*\{size=l\}.*\{size=l\}/); assert.equal(styleBlocks(big.blocks, { find: '結論', size: 'l' }).count, 0, '已經是了就不算有改'); assert.equal(styleBlocks(big.blocks, { find: '結論', size: 'normal' }).blocks[1].content, blocks[1].content, '改回一般就是原本的樣子');
  assert.deepEqual(styleBlocks(blocks, { part: 'heads', align: 'center' }).blocks.map((b) => b.align), ['center', undefined, undefined, undefined]); assert.equal(styleBlocks(blocks, { part: 'all', font: 'kai' }).blocks[3].cols[0].blocks[0].content, '[沒有]{font=kai}', '並排的欄位裡也改');
});
test('對著打開的筆記說一句：先看要改幾段，做完可以復原，也留一版', { timeout: 60000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/' }); await page.waitForFunction(() => document.documentElement.dataset.ready !== undefined);
  const r = await page.evaluate(async () => {
    const { store } = await import('/chizu/core/store.mjs'), { go } = await import('/chizu/core/router.mjs'), { moreReady } = await import('/chizu/core/registry.mjs'); await moreReady(); const n = store.create('note', { title: '樣式', blocks: [{ id: 'h1', type: 'heading', level: 2, content: '重點', indent: 0 }, { id: 'p1', type: 'paragraph', content: '內容', indent: 0 }] });
    const { default: tools } = await import('/chizu/modules/notes/types/tools.mjs'), t = tools.find((x) => x.name === 'style_note'), before = await t.match('把標題置中', {}); go('#/notes/' + n.id); await new Promise((ok) => setTimeout(ok, 900)); const m = await t.match('把標題置中', {}), look = await t.preview(m.args), done = await t.run(m.args), now = store.peek(n.id).blocks[0].align; store.undo(); const back = store.peek(n.id).blocks[0].align;
    const { versionsOf } = await import('/chizu/core/versions.mjs'); let why = ''; try { await t.run({ note: n.id, find: '沒有這幾個字', size: 'l' }); } catch (e) { why = e.message; } return { before, args: m.args, id: n.id, text: look.text, message: done.message, now, back: back || '', kept: versionsOf ? (await versionsOf(n.id)).length : 1, why };
  });
  assert.equal(r.before, null, '沒有打開筆記就不接'); assert.deepEqual(r.args, { note: r.id, part: 'heads', align: 'center' }); assert.match(r.text, /會改 1 段/); assert.match(r.message, /置中/); assert.deepEqual([r.now, r.back], ['center', '']); assert.ok(r.kept >= 1); assert.match(r.why, /沒有「沒有這幾個字」/);
}, { timeout: 55000 }));
