// 區塊編輯器：1,000 個區塊打一個字要在一格畫面（16ms）內；開啟與換行也不能卡
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { lab } from './editor-lab.mjs';

test('1,000 個區塊', { timeout: 200000 }, async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop' }), kinds = ['paragraph', 'bullet', 'numbered', 'checkbox', 'heading', 'quote'];
    const blocks = Array.from({ length: 1000 }, (_, i) => ({ type: kinds[i % 6], content: `第 ${i} 段，有**粗體**和 [連結](https://example.com/${i}) 與 #標籤，寫到一半的內容。`, indent: i % 6 === 2 ? 1 : 0 }));
    const ed = await lab(page, { blocks });
    await ed.caret(500, 4);
    // 從按下去到畫面排好：在頁面裡量，不算測試工具來回的時間
    await page.evaluate(() => { const root = window.lab.ref.current.surface.root, w = window; w.took = []; root.addEventListener('keydown', () => { w.at = performance.now(); }, true); root.addEventListener('input', () => { queueMicrotask(() => { void root.offsetHeight; w.took.push(performance.now() - w.at); }); }); });
    for (const c of 'the quick brown fox jumps over it') await page.keyboard.press(c === ' ' ? 'Space' : c, { delay: 5 });
    const took = (await page.evaluate(() => window.took)).sort((a, b) => a - b), mid = took[took.length >> 1], slow = took[Math.floor(took.length * 0.9)];
    assert.ok(took.length > 25);
    assert.ok(mid < 16, `打一個字中位數 ${mid.toFixed(1)}ms`);
    const split = await page.evaluate(() => { const s = window.lab.ref.current.surface, t = performance.now(); s.root.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertParagraph', bubbles: true, cancelable: true })); void s.root.offsetHeight; return performance.now() - t; });
    assert.ok(split < 60, `換行 ${split.toFixed(1)}ms`);
    console.log(`# 打一個字：中位數 ${mid.toFixed(1)}ms、九成在 ${slow.toFixed(1)}ms 內；換行 ${split.toFixed(1)}ms`);
    assert.equal((await ed.blocks()).length, 1001);
  });
});
