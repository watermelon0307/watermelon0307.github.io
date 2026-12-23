// PowerPoint 檔：寫出來的檔案每個零件都對得上、別的軟體打得開、自己讀回來不掉東西；讀不懂的要說白話。
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const R = new URL('../../chizu/', import.meta.url), get = (f) => import(new URL(f, R));
const { newSlide, item } = await get('modules/slides/model.mjs'), { deckToPptx } = await get('modules/slides/pptx-write.mjs'), { readPptx, PptxError } = await get('modules/slides/pptx-read.mjs'), { toSlides } = await get('modules/slides/pptx-deck.mjs'), { sceneOf } = await get('modules/slides/scene.mjs'), { unzip, zip, toText } = await get('fmt/zip.mjs'), { parseXml } = await get('fmt/xml.mjs'), { joinPath } = await get('fmt/xml.mjs');
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64')), opts = { asset: async () => ({ bytes: PNG, type: 'png', w: 10, h: 10 }), fontName: () => 'Noto Sans TC' };
const deck = (look = { theme: 'cream' }, ratio = '16:9') => ({ title: '測試 <簡報> & "引號"', ratio, look, trans: 'magic', foot: '頁尾', no: true, slides: [
  newSlide('cover', { title: '封面標題', sub: '副標', by: '名字', notes: '第一句\n第二句 & <重點>', sec: '開頭' }), newSlide('bullets', { title: '重點', items: [item('有 **粗體** 和 [連結](https://example.com/?a=1&b=2)'), item('第二層', { lv: 1 }), item('編號', { n: 1 })] }), newSlide('image', { title: '圖', items: [item('說明')], pics: [{ id: 'p1', src: 'x', cap: '圖說' }] }), newSlide('table', { title: '表格', sec: '後面', table: { rows: [['品項', '數量'], ['牛奶', '10'], ['鹽', '1']], head: true } }),
  newSlide('chart', { title: '圖表', table: { rows: [['', '去年', '今年'], ['一月', '10', '14'], ['二月', '12', '19']], head: true }, chart: { type: 'bar' } }), newSlide('bullets', { title: '跳過的', items: [item('不播')], skip: true }), newSlide('free', { els: [{ id: 'e1', k: 'text', x: 100, y: 80, w: 400, h: 60, t: '自由文字', size: 36, rot: 8 }, { id: 'e2', k: 'shape', s: 'star', x: 600, y: 100, w: 200, h: 200, t: '星' }, { id: 'e3', k: 'line', x1: 100, y1: 300, x2: 400, y2: 500, a2: 'arrow' }] })] });
const make = async (...a) => deckToPptx(deck(...a), opts);

test('壓縮檔裡每個零件都讀得懂，關聯指到的檔案都在，類型都有寫', async () => {
  for (const [look, ratio] of [[{ theme: 'cream' }, '16:9'], [{ theme: 'night' }, '9:16'], [{ theme: 'paper' }, '4:3']]) {
    const files = unzip(await make(look, ratio)), names = Object.keys(files), types = toText(files['[Content_Types].xml']); for (const n of names) if (/\.(xml|rels)$/.test(n)) { const x = parseXml(toText(files[n])); assert.ok(x.children.some((c) => c.tag), n + ' 是空的'); assert.doesNotMatch(toText(files[n]), /undefined|NaN|\[object/, n); }
    for (const n of names.filter((x) => x.endsWith('.rels'))) { const from = n.replace(/_rels\/([^/]*)\.rels$/, '$1'); for (const [, target, mode] of toText(files[n]).matchAll(/Target="([^"]+)"(?: TargetMode="(\w+)")?/g)) if (mode !== 'External') assert.ok(files[joinPath(from, target)], `${n} 指到不存在的 ${target}`); }
    for (const n of names.filter((x) => /^ppt\/.*\.xml$/.test(x))) assert.ok(types.includes(`/${n}"`), `${n} 沒有寫類型`);
  }
});
test('讀回來：標題、重點、備註、表格、圖表、分節、跳過都一樣', async () => {
  const d = deck(), r = readPptx(await make()), pics = new Map(r.slides.flatMap((s) => s.shapes.filter((e) => e.k === 'img').map((e) => [e.path, { src: 'blob_x', ar: 1 }]))), list = toSlides(r, 'arrange', pics); assert.equal(r.title, d.title); assert.equal(r.ratio, '16:9'); assert.equal(r.trans, 'magic');
  assert.deepEqual(list.map((s) => s.title || ''), ['封面標題', '重點', '圖', '表格', '圖表', '跳過的', '自由文字']); assert.equal(list[0].notes, d.slides[0].notes); assert.equal(list[0].sec, '開頭'); assert.equal(list[3].sec, '後面'); assert.equal(list[5].skip, true); assert.deepEqual(list[1].items.map((x) => [x.t, x.lv || 0]), [['有 **粗體** 和 [連結](https://example.com/?a=1&b=2)', 0], ['第二層', 1], ['編號', 0]]);
  assert.deepEqual(list[3].table.rows, d.slides[3].table.rows); assert.equal(list[4].chart.type, 'bar'); assert.deepEqual(list[4].table.rows, d.slides[4].table.rows); assert.equal(list[2].pics.length, 1);
  const kept = toSlides(r, 'keep', pics), free = kept[6].els, star = free.find((e) => e.s === 'star'), turned = free.find((e) => e.k === 'text' && e.t === '自由文字'); assert.ok(star && Math.abs(star.x - 600) < 2 && Math.abs(star.w - 200) < 2); assert.equal(turned.rot, 8); kept.forEach((_, i) => sceneOf({ slides: kept, ratio: '16:9', look: {} }, i));
});
test('python-pptx 打得開，字、備註、表格、圖表都是可以改的', { skip: spawnSync('python3', ['-c', 'import pptx']).status !== 0 && '這台沒有 python-pptx' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'slides-')), f = join(dir, 'a.pptx'); writeFileSync(f, await make()); const py = `import sys,json\nfrom pptx import Presentation\np=Presentation(sys.argv[1])\nprint(json.dumps([{'t':s.shapes.title.text_frame.text if s.shapes.title is not None else '','n':s.notes_slide.notes_text_frame.text if s.has_notes_slide else '','tb':[c.text for sh in s.shapes if sh.has_table for r in sh.table.rows for c in r.cells],'ch':[[x.name,list(x.values)] for sh in s.shapes if sh.has_chart for x in sh.chart.plots[0].series],'pic':sum(sh.shape_type==13 for sh in s.shapes)} for s in p.slides]))`;
  const out = spawnSync('python3', ['-I', '-c', py, f], { encoding: 'utf8' }); rmSync(dir, { recursive: true, force: true }); assert.equal(out.status, 0, out.stderr); const s = JSON.parse(out.stdout); assert.deepEqual(s.slice(0, 6).map((x) => x.t), ['封面標題', '重點', '圖', '表格', '圖表', '跳過的']); assert.equal(s[0].n, '第一句\n第二句 & <重點>'); assert.deepEqual(s[3].tb, ['品項', '數量', '牛奶', '10', '鹽', '1']); assert.deepEqual(s[4].ch, [['去年', [10, 12]], ['今年', [14, 19]]]); assert.equal(s[2].pic, 1);
});
test('打不開的檔案說白話，不是一串錯誤', () => {
  const bad = (b, re) => assert.throws(() => readPptx(b), (e) => e instanceof PptxError && re.test(e.message)); bad(new Uint8Array([1, 2, 3, 4, 5]), /不是 \.pptx/); bad(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]), /\.ppt/); bad(zip({ 'word/document.xml': new TextEncoder().encode('<a/>') }), /Word/); bad(zip({ 'Index/a.iwa': new Uint8Array([1]) }), /不是|Keynote/); bad(zip({ 'a.txt': new Uint8Array([65]) }), /找不到投影片/);
});
