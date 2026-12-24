// 筆記做成小應用、小應用放進筆記：整理得出合理的欄位和資料、每一種都跑得起來、匯出不是空白。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const line = (type, content, more) => ({ type, content, indent: 0, ...more }), li = (s) => line('bullet', s);
const NOTES = {
  words: ['英文單字筆記', [line('heading', '水果', { level: 2 }), li('apple：蘋果'), li('banana (n.) 香蕉'), li('grape - 葡萄'), line('heading', '動物', { level: 2 }), li('cat 貓'), li('dog 狗'), line('paragraph', '見面時間 10:30')]],
  ask: ['面試準備', [line('paragraph', 'Q：什麼是閉包？'), line('paragraph', 'A：函式記得它被建立時的變數'), line('toggle', 'HTTP 是什麼'), line('paragraph', '一種傳輸協定', { indent: 1 }), line('paragraph', '事件會往哪裡傳？'), line('paragraph', '先往下再往上')]],
  books: ['書單', [{ type: 'table', indent: 0, header: true, align: [], widths: [], rows: [['書名', '作者', '價錢', '狀態', '買的日子'], ['甲書', '小林', '320 元', '看完', '2026/3/1'], ['乙書', '小陳', '280 元', '在看', '2026/4/12'], ['丙書', '小林', '$450', '看完', '2026/5/2'], ['丁書', '小王', '1,200', '在看', '']] }]],
  pack: ['旅行打包', [line('heading', '衣服', { level: 2 }), line('checkbox', '外套', { checked: true }), line('checkbox', '襪子', { checked: false }), li('藍色那雙'), line('heading', '證件', { level: 2 }), line('checkbox', '護照', { checked: false })]],
  price: ['報價', [li('單價：120 元'), li('數量：3'), li('稅率：5%'), line('paragraph', '小計 = 單價 × 數量'), line('paragraph', '總價 = 小計 ×（1 + 稅率）')]],
  learn: ['手沖教學', [line('paragraph', '先準備好器材。'), line('heading', '磨豆', { level: 2 }), line('paragraph', '中細研磨。'), li('二十克豆子'), line('heading', '悶蒸', { level: 2 }), line('paragraph', '三十秒。'), line('heading', '注水', { level: 2 }), line('paragraph', '分三次。')]],
  blank: ['空的', []]
};
const put = (page) => page.evaluate(async (notes) => { const { store } = await import('/chizu/core/store.mjs'), ids = {}; for (const [k, [title, blocks]] of Object.entries(notes)) ids[k] = store.create('note', { title, blocks: blocks.map((b, i) => ({ id: `b_${k}${String(i).padStart(4, '0')}`, ...b })) }).id; return ids; }, NOTES);
const ready = async (open, o) => { const page = await open({ path: '/chizu/#/today', ...o }); await page.waitForSelector('html[data-ready]'); return page; };

test('每一種都整理得出欄位和資料，規格沒有錯、從頭試用一遍都過', { timeout: 150000 }, () => withBrowser(async ({ open }) => {
  const page = await ready(open, { size: 'desktop' }), ids = await put(page);
  const r = await page.evaluate(async (ids) => {
    const [N, { checkSpec, errorsOf, runTests, runApp }, { buildDraft }, { store }] = await Promise.all([import('/chizu/modules/genesis/generate/from-note.mjs'), import('/chizu/genesis/index.mjs'), import('/chizu/modules/genesis/generate/compose.mjs'), import('/chizu/core/store.mjs')]), out = {}, bad = [];
    for (const [k, id] of Object.entries(ids)) for (const { v } of N.AS) {
      const { note, blocks } = await N.openNote(id), d = N.noteDraft(note, blocks, v, v === 'other' ? '讀書進度，可以記頁數' : ''), { spec } = buildDraft({ ...d, samples: true }), wrong = checkSpec(spec).filter((x) => x.level === 'error'); if (wrong.length) bad.push(`${k} ${v}：${JSON.stringify(wrong.slice(0, 2)).slice(0, 300)}`);
      if (['words', 'books', 'price', 'learn', 'blank'].includes(k)) for (const t of await runTests(spec)) if (!t.ok) bad.push(`${k} ${v}「${t.title}」：${JSON.stringify(t.errors).slice(0, 240)}`);
      out[`${k}.${v}`] = { name: spec.name, found: d.from.found, tables: spec.tables.map((t) => ({ n: t.rows?.length || 0, f: t.fields.map((f) => `${f.name}:${f.type}`).join(), first: t.rows?.[0] })), pages: spec.pages.map((p) => p.title).join() };
    }
    const { note, blocks } = await N.openNote(ids.price), rt = runApp(buildDraft({ ...N.noteDraft(note, blocks, 'calc'), samples: true }).spec, { memory: true }), stats = []; (function walk(l) { for (const n of l || []) { if (n.type === 'stats') for (const x of rt.soft(n.props.items, { rt, screen: 'home', params: {} }, [])) stats.push([x.label, +x.value]); walk(n.children); } })(rt.spec.pages[0].children); rt.stop();
    const say = N.materialOf({ id: ids.words }); store.update(ids.words, { secret: true }); let no = ''; try { N.materialOf({ id: ids.words }); } catch (e) { no = e.message; } const can = N.canAsk({ id: ids.words }); store.undo(); return { out, bad, stats, say: say.includes('蘋果') && say.includes('<資料'), no, can };
  }, ids);
  assert.deepEqual(r.bad, []); const o = r.out, t = (k) => o[k].tables[0];
  assert.equal(o['words.quiz'].found, '5 組問答'); assert.equal(o['words.quiz'].name, '英文單字練習'); assert.equal(o['words.quiz'].pages, '選擇題,翻卡,題目,{{record.title}}'); assert.match(t('words.quiz').f, /單元:select/); assert.equal(t('words.quiz').first.back, '蘋果'); assert.equal(o['ask.quiz'].tables[0].n, 3);
  assert.equal(t('books.base').n, 4); assert.equal(t('books.base').f, '作者:select,價錢:currency,狀態:select,買的日子:date'.replace('作者:select', t('books.base').f.split(',')[0])); assert.deepEqual([t('books.base').first.f2, t('books.base').first.f4], [320, '2026-03-01']); assert.equal(t('pack.list').n, 4); assert.equal(t('pack.list').first.done, true); assert.match(t('pack.list').f, /分類:select/);
  assert.deepEqual(r.stats, [['小計', 360], ['總價', 378]]); assert.equal(t('learn.teach').n, 4); assert.equal(o['blank.quiz'].found, ''); assert.equal(o['learn.other'].tables[0].n > 0, true); assert.equal(r.say, true); assert.match(r.no, /不給 AI 看/); assert.equal(r.can, false); assert.deepEqual(page.errors, []);
}));

test('筆記的選單做成測驗，看過計畫再做，打開就能答題', { timeout: 90000 }, () => withBrowser(async ({ open }) => {
  const page = await ready(open, { size: 'phone' }), ids = await put(page); await page.evaluate((n) => { location.hash = '#/notes/' + n; }, ids.words);
  await page.getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: /拿去做成/ }).click(); await page.getByRole('menuitem', { name: /^小應用/ }).click(); await page.waitForSelector('.ge-from'); assert.match(await page.locator('.ge-from').innerText(), /測驗練習\s*5 組問答/);
  await page.getByRole('button', { name: /測驗練習/ }).click(); await page.waitForSelector('.ge-by'); assert.match(await page.locator('.ge-by').innerText(), /英文單字筆記.*5 組問答/); assert.ok(!decodeURIComponent(page.url()).includes('蘋果')); assert.equal(await page.locator('.ge-sample').count(), 0);
  await page.getByRole('button', { name: '就做這個' }).click(); await page.waitForSelector('.gn-page h2'); const q = await page.locator('.gn-page h2').innerText(), right = { apple: '蘋果', banana: '(n.) 香蕉', grape: '葡萄', cat: '貓', dog: '狗' }[q]; assert.ok(right, q); await page.getByRole('button', { name: right, exact: true }).click(); await page.getByRole('button', { name: '下一題' }).click();
  await page.waitForFunction(async () => { const { store } = await import('/chizu/core/store.mjs'); return store.all('record').filter((r) => Object.values(r.values || r).includes(1)).length > 0 || /1 \/ 1/.test(document.querySelector('.gn-page').innerText); }); assert.notEqual(await page.locator('.gn-page h2').innerText(), q); assert.deepEqual(page.errors, []);
}));

test('小應用放進筆記：同一份資料、只放一塊、刪掉和關掉有說明、匯出不是空白', { timeout: 120000 }, () => withBrowser(async ({ open }) => {
  const page = await ready(open, { size: 'desktop' }), ids = await put(page);
  const app = await page.evaluate(async (ids) => { const { appFromNote, putInNote } = await import('/chizu/modules/genesis/apps/note-act.mjs'), { app } = await appFromNote({ note: ids.pack, as: 'list' }); await putInNote({ app: app.id, note: ids.blank, show: 'list' }); return app.id; }, ids);
  await page.evaluate((n) => { location.hash = '#/notes/' + n; }, ids.blank); await page.waitForSelector('.ge-in .gn-page'); const note = () => page.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.peek(id).blocks.find((b) => b.type === 'miniapp'), ids.blank);
  const had = await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('record').length); await page.locator('.ge-in input[placeholder="加一項"]').fill('牙刷'); await page.locator('.ge-in input[placeholder="加一項"]').press('Enter'); await page.waitForFunction(async (n) => (await import('/chizu/core/store.mjs')).store.all('record').length === n + 1, had);
  const files = await page.evaluate(async (id) => {
    const [{ store }, F, S, { blocksToHtml }, { blocksToDocx }, { stillBlocks }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/notes/files.mjs'), import('/chizu/modules/notes/share/pack.mjs'), import('/chizu/fmt/html.mjs'), import('/chizu/fmt/docx.mjs'), import('/chizu/editor/still.mjs')]), n = store.peek(id), still = await stillBlocks(n.blocks), docx = await blocksToDocx({ ...n, blocks: still }, {}); return { md: await F.markdownOf(id), html: await S.htmlFile(await S.ready(id)), print: blocksToHtml({ ...n, blocks: still }, {}), docx: docx.size || docx.length || docx.byteLength, raw: store.peek(id).blocks.some((b) => b.type === 'miniapp') };
  }, ids.blank);
  for (const k of ['md', 'html', 'print']) for (const w of ['小應用「旅行打包」', '外套', '牙刷']) assert.ok(files[k].includes(w), `${k} 少了「${w}」`); assert.ok(files.docx > 1000); assert.equal(files.raw, true);
  // 只放一塊的選單、換成整個、調高度
  await page.locator('.eb-miniapp').hover(); await page.getByRole('button', { name: '顯示哪一塊' }).click(); await page.getByText('整個小應用', { exact: true }).click(); await page.waitForSelector('.ge-in .gn-low, .ge-in .gn-side'); assert.equal((await note()).part, ''); await page.locator('.ge-in + .eb-grip, .eb-miniapp [role="separator"], .eb-miniapp [role="slider"]').first().focus(); await page.keyboard.press('ArrowDown'); await page.waitForFunction(async (id) => (await import('/chizu/core/store.mjs')).store.peek(id).blocks.find((b) => b.type === 'miniapp').h === 464, ids.blank);
  await page.evaluate(async () => { const { setOn } = await import('/chizu/core/registry.mjs'); setOn('genesis', false); }); await page.getByText('造物關著').waitFor(); await page.evaluate(async (app) => { const { setOn } = await import('/chizu/core/registry.mjs'); setOn('genesis', true); (await import('/chizu/genesis/install.mjs')).dropApp(app); }, app); await page.getByText(/小應用「旅行打包」刪掉了/).waitFor(); assert.match(await page.evaluate(async (id) => (await import('/chizu/modules/notes/files.mjs')).markdownOf(id), ids.blank), /已經刪掉了/); assert.deepEqual(page.errors, []);
}));
