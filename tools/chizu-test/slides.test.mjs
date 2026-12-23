// 起司簡報的規則：大綱怎麼變成投影片、換版型不掉字、太滿會拆、分節跟著走、每套主題每種比例都不會跑出紙外。
import test from 'node:test';
import assert from 'node:assert/strict';
const R = new URL('../../chizu/modules/slides/', import.meta.url), get = (f) => import(new URL(f, R));
const { newSlide, item, adapt, unseen, wordsOf, norm, LAYOUTS, RATIOS, layoutOf, moveSlide } = await get('model.mjs'), { textToDraft, draftToSlides, noteToDraft, deckToMd, deckToBlocks, blocksToDeck } = await get('outline.mjs');
const { sceneOf, crowded, splitSlide, toFree, toPlain } = await get('scene.mjs'), { LOOKS } = await get('looks.mjs'), { cuts, cutText, plain } = await get('measure.mjs'), { list: templates } = await get('templates.mjs');
const slidesOf = (md, o) => { const d = textToDraft(md); return draftToSlides({ ...d, title: d.title || '測試' }, o); }, lays = (l) => l.map((s) => s.lay);

test('一段 Markdown 排成投影片：封面、章節、條列、流程、時間軸、表格、引言各用對的版型', () => {
  const list = slidesOf('# 開店計畫\n\n## 為什麼要做\n- 附近沒有早餐店\n- 學生很多\n\n## 三個步驟\n1. 找店面\n2. 試賣兩週\n3. 正式開門\n\n## 時間\n- 3 月：簽約\n- 4 月：裝潢\n- 5 月：開幕\n\n## 價目\n| 品項 | 價錢 |\n| --- | --- |\n| 蛋餅 | 35 |\n| 豆漿 | 20 |\n\n## 客人說\n> 早上只要能快一點，貴五塊也可以。\n');
  assert.equal(list[0].lay, 'cover'); assert.equal(list[0].title, '開店計畫'); assert.deepEqual(lays(list).slice(1, 6), ['bullets', 'steps', 'timeline', 'table', 'quote']); assert.deepEqual(list[4].table.rows[1], ['蛋餅', '35']); assert.equal(list[3].items[0].w, '3 月');
});
test('沒有標題的一大段文字也排得出來，一張不會塞太多', () => {
  const list = slidesOf('我們花了三個月觀察門口的隊伍。大部分的人都是點餐的時候才開始想要吃什麼。飲料全部要等同一台機器。早上八點到八點半的人最多，平均要等十三分鐘。有三成的人看到隊伍就走了。後來我們把菜單放到門口，等待的時間少了一半。接下來想試試看先用手機點餐。這樣到店裡就可以直接拿走。');
  assert.ok(list.length >= 2); const deck = { slides: list, ratio: '16:9', look: {} }; list.forEach((_, i) => assert.equal(sceneOf(deck, i).issues.filter((x) => x.kind === 'over').length, 0, `第 ${i + 1} 張放不下`));
  assert.equal(textToDraft('').draft.length, 0); assert.equal(textToDraft('   \n\n').draft.length, 0);
});
test('很長的條列自動分成好幾張，一個重點都沒有掉', () => {
  const words = Array.from({ length: 23 }, (_, i) => `第 ${i + 1} 個重點，寫得比較長一點看看會怎麼樣`), list = slidesOf('## 很多重點\n' + words.map((w) => '- ' + w).join('\n'), { cover: false });
  assert.ok(list.length >= 3); assert.deepEqual(list.flatMap((s) => s.items.map((x) => x.t)), words); assert.ok(list.every((s) => s.title.includes('很多重點')));
});
test('換版型再換回來，字都還在', () => {
  const s = newSlide('bullets', { title: '標題', items: [item('甲：第一'), item('乙：第二'), item('丙', { lv: 1 }), item('丁')], notes: '備註' }), chars = (x) => [...plain(wordsOf(x, { notes: true })).replace(/[\s：:|]/g, '')].sort().join('');
  for (const l of LAYOUTS.filter((x) => !['free', 'chart', 'table'].includes(x.id))) { const there = adapt(s, l.id), back = adapt(there, 'bullets'), lost = [...chars(s)].filter((c) => !(chars(there) + chars({ ...newSlide(), items: (unseen(there) || []).map?.((t) => item(String(t?.t ?? t))) || [] })).includes(c)); assert.deepEqual(lost, [], `換成「${l.name}」少了 ${lost}`); assert.equal(chars(back), chars(s), `從「${l.name}」換回來不一樣`); }
  const free = toFree({ slides: [s], ratio: '16:9', look: {} }, 0); assert.equal(free.lay, 'free'); assert.match(wordsOf(free), /標題[\s\S]*甲/); const plainAgain = toPlain(free); assert.ok(plainAgain.title === '標題' || wordsOf(plainAgain).includes('標題'));
});
test('太滿會提醒，拆開之後每一張都放得下', () => {
  const s = newSlide('bullets', { title: '太多了', items: Array.from({ length: 16 }, (_, i) => item(`這是第 ${i + 1} 個重點，字也不少，要讓它放不下`)) }), deck = { slides: [s], ratio: '16:9', look: {} }, warn = crowded(deck, 0); assert.ok(warn?.split && warn.text.length > 4);
  let n = 0; const parts = splitSlide(deck, 0, () => 'n' + ++n); assert.ok(parts.length > 1); assert.equal(parts.flatMap((p) => p.items).length, 16); assert.equal(new Set(parts.map((p) => p.id)).size, parts.length); parts.forEach((_, i) => assert.ok(!crowded({ ...deck, slides: parts }, i), `拆完第 ${i + 1} 張還是太滿`));
  assert.ok(!crowded({ ...deck, slides: [newSlide('bullets', { title: '剛好', items: [item('一'), item('二')] })] }, 0));
});
test('每套主題、每種比例、每個版型：東西都在紙裡面，最小的字也看得清楚', () => {
  const rows = [['品項', '數量'], ['牛奶', '10'], ['鹽', '1']], deck = (theme, ratio) => ({ ratio, look: { theme }, slides: LAYOUTS.filter((l) => l.id !== 'free').map((l) => newSlide(l.id, { title: '一個普通長度的標題放在這裡', sub: '副標題', by: '名字', heads: ['左邊', '右邊'], items: Array.from({ length: 4 }, (_, i) => item(`重點 ${i + 1}`, { c: i % 2, d: '說明', w: `${i + 1} 月` })), pics: [{ id: 'p', src: 'x', ar: 1.5 }], table: { rows, head: true } })) });
  for (const t of LOOKS) for (const r of RATIOS) { const d = deck(t.id, r.v); d.slides.forEach((s, i) => { const sc = sceneOf(d, i), where = `${t.id} ${r.v} ${s.lay}`; for (const e of sc.els) { if (e.k !== 'text' || e.ghost) continue; assert.ok(e.x > -1 && e.y > -1 && e.x + e.w < sc.W + 1 && e.y < sc.H, `${where}：${e.path} 跑出去了`); assert.ok(e.size >= 10, `${where}：${e.path} 的字太小 ${e.size}`); } }); }
  assert.equal(LOOKS.length, 8);
});
test('搬動投影片：節名留在原本的節，放在交界時照放進去的那一節算', () => {
  const s = (id, sec) => ({ id, ...(sec ? { sec } : {}) }), list = [s('a'), s('b', '一'), s('c'), s('d', '二'), s('e')], show = (l) => l.map((x) => (x.sec ? x.sec + ':' : '') + x.id).join(' ');
  assert.equal(show(moveSlide(list, 'b', 4)), 'a 一:c 二:d e b'); assert.equal(show(moveSlide(list, 'e', 1, 'b')), 'a 一:e b c 二:d'); assert.equal(show(moveSlide(list, 'a', 3, 'd')), '一:b c 二:d a e'); assert.equal(show(moveSlide(list, 'c', 0)), 'c a 一:b 二:d e');
});
test('標題折行不會把一個詞切開', () => {
  const at = (t, w) => cutText({ t, cut: cuts(t, w, 50, { weight: 700 }) }, '|'); assert.equal(at('一公斤的硬起司，大約要用掉十公升牛奶。', 620), '一公斤的硬起司，|大約要用掉十公升牛奶。'); assert.equal(at('起司是怎麼變成起司的', 340), '起司是怎麼|變成起司的'); assert.equal(at('短標題', 400), '短標題'); assert.equal(cuts('有 **粗體** 的標題就不管了，讓瀏覽器自己排', 300, 50), null);
});
test('改大綱只動到有改的那一張，圖片、備註、版型都留著', () => {
  const a = newSlide('cover', { title: '封面' }), b = newSlide('steps', { title: '步驟', items: [item('一', { d: '說明' }), item('二')], notes: '備註', pics: [{ id: 'p', src: 'x' }] }), c = newSlide('bullets', { title: '重點', items: [item('甲')] }), now = [a, b, c], blocks = deckToBlocks(now), k = blocks.findIndex((x) => x.content === '甲'); assert.ok(k > 0);
  assert.deepEqual(blocksToDeck(blocks, now).flat().map((s, i) => s === now[i]), [true, true, true]); const next = blocksToDeck(blocks.map((x, i) => (i === k ? { ...x, content: '甲改過' } : x)), now).flat(); assert.equal(next[1], b); assert.equal(next[2].items[0].t, '甲改過');
});
test('Markdown 匯出再貼回來，標題和重點一樣', () => {
  const deck = { title: '來回', slides: [newSlide('cover', { title: '來回' }), newSlide('bullets', { title: '第一張', items: [item('甲'), item('乙', { lv: 1 })] }), newSlide('table', { title: '表', table: { rows: [['a', 'b'], ['1', '2']], head: true } })] }, again = slidesOf(deckToMd(deck)); assert.deepEqual(again.map((s) => s.title), ['來回', '第一張', '表']); assert.deepEqual(again[1].items.map((x) => [x.t, x.lv || 0]), [['甲', 0], ['乙', 1]]); assert.deepEqual(again[2].table.rows, [['a', 'b'], ['1', '2']]);
});
test('範本都是能直接改的內容，沒有一張放不下，也沒有假字', () => {
  assert.ok(templates.length >= 8); for (const t of templates) { const o = t.make({}), all = o.slides.map((s) => wordsOf(s, { notes: true })).join('\n'); assert.ok(o.slides.length >= 6, t.name); assert.ok(new Set(o.slides.map((s) => s.lay)).size >= 4, `${t.name} 版型太單調`); assert.doesNotMatch(all, /lorem|ipsum|範例文字|假字|XXX/i); o.slides.forEach((s, i) => { assert.ok(!sceneOf(o, i).issues.some((x) => x.kind === 'over'), `${t.name} 第 ${i + 1} 張放不下`); assert.ok(layoutOf(norm(s).lay)); }); }
});
test('從筆記排：小標變成一張，條列變成重點，圖留著', () => {
  const d = noteToDraft({ title: '讀書筆記', blocks: [{ id: '1', type: 'heading', level: 2, content: '第一章' }, { id: '2', type: 'bullet', content: '重點一' }, { id: '3', type: 'bullet', content: '重點二' }, { id: '4', type: 'image', src: 'blob_01ARZ3NDEKTSV4RRFFQ69G5FAV', caption: '圖' }] }), list = draftToSlides({ ...d, title: d.title }); assert.equal(list[0].title, '讀書筆記'); assert.equal(list[1].title, '第一章'); assert.equal(list.flatMap((s) => s.pics || []).length, 1);
});
