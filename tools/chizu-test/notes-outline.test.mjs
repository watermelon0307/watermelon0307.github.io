// 排大綱、自己的指令指定模型。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { boot, fakeModel } from './notes-ai-kit.mjs';
import { outlineRows, headed } from '../../chizu/modules/notes/ai/logic.mjs';
import { mdToBlocks } from '../../chizu/fmt/md.mjs';

test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));                   // 載入資料層之後 Node 不會自己結束
const B = (md) => mdToBlocks(md, { keepTitle: true }).blocks, show = (rows) => rows.map((r) => '  '.repeat(r.level) + r.text);
const LONG = '主城的動線：從港口進城，沿著市集往上走到鐘樓，沿路要看得到海。燈光晚點補，先把路走順。\n\n角色的部分先做三位主角，每一位都要有自己的配色和招牌動作，不要彼此太像。服裝細節之後再補。\n\n短的一句。';
test('大綱：有小標題照層次、沒有的每段濃縮一行、一小段好幾件事一件一行', () => {
  assert.deepEqual(show(outlineRows(B('## 主城\n\n先排動線。\n\n### 燈光\n\n- 港口\n- 鐘樓\n\n## 角色'))), ['主城', '  先排動線', '  燈光', '    港口', '    鐘樓', '角色']);
  assert.deepEqual(show(outlineRows(B(LONG))), ['主城的動線', '  燈光晚點補，先把路走順', '角色的部分先做三位主角', '  服裝細節之後再補', '短的一句']);
  assert.deepEqual(show(outlineRows(B('最近想開發新的功能，還要整理角色資料。'), [{ title: '開發新的功能' }, { title: '整理角色資料' }])), ['開發新的功能', '整理角色資料']);
  assert.deepEqual(outlineRows([]), []);
  const blocks = B(LONG), after = headed(blocks, outlineRows(blocks)); assert.deepEqual(after.map((b) => b.type), ['heading', 'paragraph', 'heading', 'paragraph', 'paragraph']); assert.deepEqual(after.filter((b) => b.type === 'paragraph').map((b) => b.id), blocks.map((b) => b.id));
});

test('面板裡排大綱：改字、放在最前面、替每段加上小標題都先看過', async () => {
  await withBrowser(async ({ open }) => {
    const page = await boot(open, 'phone'), id = await page.add('主城', LONG); await page.nav('#/notes/' + id); await page.job(id, 'outline');
    await page.waitForSelector('.ntai-ol'); assert.equal(await page.locator('.ntai-ol > div').count(), 5); assert.deepEqual(await overflow(page), []);
    await page.getByRole('button', { name: '主城的動線', exact: true }).click(); await page.keyboard.press('Control+A'); await page.keyboard.type('城裡怎麼走'); await page.getByRole('button', { name: '調整「短的一句」' }).click(); await page.getByRole('menuitem', { name: '拿掉' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.ntai-ol > div').length === 4); await page.getByRole('button', { name: '加上小標題' }).click(); await page.getByRole('button', { name: /套用|換上|全部接受|接受全部/ }).last().click();
    await page.until((i) => S.peek(i).blocks.filter((b) => b.type === 'heading').length === 2, id); assert.equal((await page.lines(id))[0], '城裡怎麼走');
    await page.job(id, 'outline'); await page.waitForSelector('.ntai-ol'); await page.getByRole('button', { name: '放在最前面' }).click(); await page.until((i) => S.peek(i).blocks[0].content === '大綱' && S.peek(i).blocks[1].type === 'bullet', id); assert.deepEqual(page.errors, []);
  });
});

test('接了模型：大綱用模型的，原文找得到的段落才加標題；自己的指令可以指定模型', async () => {
  await withBrowser(async ({ open }) => {
    const page = await boot(open, 'desktop'), model = await fakeModel(page), id = await page.add('主城', LONG); await page.nav('#/notes/' + id);
    model.reply = JSON.stringify([{ level: 1, text: '進城的路線', quote: '主城的動線：從港口進城' }, { level: 1, text: '三位主角', quote: '角色的部分先做三位主角' }, { level: 2, text: '憑空的一段', quote: '筆記裡沒有的話' }]);
    await page.job(id, 'outline'); await page.getByRole('button', { name: '進城的路線', exact: true }).waitFor(); await page.getByText('芝芝寫的，可能有錯').waitFor(); await page.getByRole('button', { name: '加上小標題' }).click(); await page.getByRole('button', { name: /套用|換上|全部接受|接受全部/ }).last().click();
    await page.until((i) => S.peek(i).blocks.filter((b) => b.type === 'heading').map((b) => b.content).join() === '進城的路線,三位主角', id);
    await page.evaluate(async () => { const P = await import('/chizu/ai/providers.mjs'), p = P.providers().find((x) => x.id === 'oa'); P.saveProvider({ ...p, id: 'ob', name: '寫作專用', model: 'mock-writer' }); const { editRecipe } = await import('/chizu/modules/notes/ai/recipes.mjs'); editRecipe(); });
    await page.getByRole('textbox', { name: '名稱' }).fill('寫成故事'); await page.getByRole('textbox', { name: '要芝芝做什麼' }).fill('改寫成一段小故事'); await page.getByRole('button', { name: '跟平常一樣' }).click(); await page.getByRole('menuitemradio', { name: /寫作專用/ }).or(page.getByRole('menuitem', { name: /寫作專用/ })).first().click(); await page.getByRole('button', { name: '寫作專用' }).waitFor(); await page.getByRole('button', { name: '存起來' }).click();
    model.seen.length = 0; model.reply = '很久很久以前。'; await page.evaluate(async (i) => { const R = await import('/chizu/modules/notes/ai/recipes.mjs'); R.runRecipe(i, R.recipes().find((r) => r.name === '寫成故事')); }, id);
    await page.until(() => document.querySelector('.cz-sheet, .cz-dialog, [role=dialog]')); const t = Date.now(); while (!model.seen.length && Date.now() - t < 8000) await page.waitForTimeout(100); assert.equal(model.seen[0].model, 'mock-writer'); assert.deepEqual(page.errors, []);
  });
});
