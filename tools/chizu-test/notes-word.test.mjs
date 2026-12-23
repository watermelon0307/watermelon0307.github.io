// 筆記匯出 Word、網頁、PDF 時的圖，和從 Word 匯入：圖要清楚、不超出版心、有替代文字，深色模式也是白紙；公式用 Word 自己的；圖片、表格、階層、標題匯得進來
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from './browser.mjs';
import { texToOmml } from '../../chizu/fmt/tex-out.mjs';

const PX = 9525, WIDE = 602;                                                         // 1 像素＝9525 EMU；A4 扣掉左右留白
const wave = (x0, y0) => Array.from({ length: 50 }, (_, i) => [x0 + i * 8, y0 + Math.sin(i / 3) * 30, 0.5]).flat();
const BLOCKS = [
  { type: 'chart', id: 'b_bar', chartType: 'bar', title: '每週支出', unit: '元', data: [{ 週: '第一週', 餐飲: 1820.300000000003, 交通: 420 }, { 週: '第二週', 餐飲: 1650, 交通: 380 }] },
  { type: 'mindmap', id: 'b_mind', content: '搬家\n  找房子\n    通勤時間\n  打包\n    書先裝箱\n  新家\n    量窗簾' },
  { type: 'diagram', id: 'b_flow', content: '開始 --> {超過 20 箱？}\n{超過 20 箱？} -- 是 --> 找搬家公司\n{超過 20 箱？} -- 否 --> 自己搬' },
  { type: 'diagram', id: 'b_long', content: Array.from({ length: 24 }, (_, i) => `第 ${i + 1} 步 --> 第 ${i + 2} 步`).join('\n') },
  { type: 'ink', id: 'b_ink', h: 240, paper: 'line', strokes: [{ b: 'pen', c: 'ink', s: 14, p: wave(80, 90) }] },
  { type: 'ink', id: 'b_blank', h: 240, strokes: [] },
  { type: 'chart', id: 'b_words', chartType: 'bar', data: [{ 名字: '小安', 城市: '台南' }] },
  { type: 'math', id: 'b_m1', content: 'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}' },
  { type: 'math', id: 'b_m2', content: '\\bra{\\phi} \\ket{\\psi} + \\sqrt{x}' },
  { type: 'columns', id: 'b_cols', cols: [{ w: 50, blocks: [{ type: 'paragraph', id: 'b_c1', content: '左邊', indent: 0 }] }, { w: 50, blocks: [{ type: 'chart', id: 'b_side', chartType: 'line', data: [{ 天: '一', 杯: 2 }, { 天: '二', 杯: 3 }], indent: 0 }] }] }
].map((b) => ({ indent: 0, ...b }));

await test('公式區塊直接換行會分成兩行；一條式子寫成好幾行的不拆開', () => {
  const lines = (tex) => (texToOmml(tex, { display: true }).match(/<m:eqArr>.*<\/m:eqArr>/)?.[0].match(/<m:e>/g) || []).length;
  assert.equal(lines('a = b\nc = d'), 2); assert.equal(lines('a = b \\\\\nc = d'), 2);
  assert.equal(lines('\\frac{a}\n{b}'), 0); assert.equal(lines('\\left( a\n+ b \\right)'), 0); assert.equal(lines('$$\nE = mc^2\n$$'), 0);
});

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', dark: true, path: '/chizu/#/settings' }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30000 });
  await page.evaluate(async (blocks) => {
    const at = (p) => import('/chizu/' + p), [{ store }, { blobs }, D, F, Z] = await Promise.all([at('core/store.mjs'), at('core/blobs.mjs'), at('modules/notes/data.mjs'), at('modules/notes/files.mjs'), at('fmt/zip.mjs')]);
    // 沒有打開過的 3D 模型：沒有預覽圖，匯出時才拍
    const V = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [1, 1, 2]], face = (t) => `facet normal 0 0 0\nouter loop\n${t.map((i) => 'vertex ' + V[i].join(' ')).join('\n')}\nendloop\nendfacet`, stl = `solid s\n${[[0, 2, 1], [0, 3, 2], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]].map(face).join('\n')}\nendsolid s`;
    const blobId = await blobs.put(new Blob([stl]), { name: '金字塔.stl' }), n = store.create('note', { type: 'block_document', title: '搬家', tags: [], folderId: null, ...D.noteFields({ blocks: [...blocks, { type: 'model3d', id: 'b_3d', blobId, name: '金字塔.stl', ext: 'stl', h: 320, indent: 0 }] }) });
    Object.assign(window, { id: n.id, F, Z, store, blobs, D });
    window.fileOf = async (ids, format) => { let got; const make = URL.createObjectURL; URL.createObjectURL = (b) => { got = b; return make.call(URL, b); }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = () => {}; try { await F.exportNotes(ids, format); } finally { URL.createObjectURL = make; HTMLAnchorElement.prototype.click = click; } return got; };
    // 一張圖有多大、第一個像素是不是白的、最深的顏色有多深
    window.look = async (blob) => { const i = await createImageBitmap(blob), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let dark = 255, clear = false; for (let k = 0; k < d.length; k += 4) { dark = Math.min(dark, (d[k] + d[k + 1] + d[k + 2]) / 3); clear ||= d[k + 3] < 255; } return { w: i.width, h: i.height, corner: [...d.slice(0, 3)], dark: Math.round(dark), clear }; };
  }, BLOCKS);

  await test('Word：圖表、心智圖、流程圖、手寫、3D 都是兩倍的圖，不超出版心，有替代文字；深色模式匯出還是白紙深字', async () => {
    const r = await page.evaluate(async () => {
      const files = Z.unzip(new Uint8Array(await (await fileOf([id], 'docx')).arrayBuffer())), xml = Z.toText(files['word/document.xml']), rels = Object.fromEntries([...Z.toText(files['word/_rels/document.xml.rels']).matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="([^"]+)"/g)].map((m) => [m[1] || m[4], m[2] || m[3]])), pics = [];
      for (const [d] of xml.matchAll(/<w:drawing>.*?<\/w:drawing>/g)) pics.push({ cx: +/cx="(\d+)"/.exec(d)[1], cy: +/cy="(\d+)"/.exec(d)[1], alt: /descr="([^"]*)"/.exec(d)[1], ...(await look(new Blob([files['word/' + rels[/r:embed="([^"]+)"/.exec(d)[1]]]]))) });
      return { pics, math: (xml.match(/<m:oMath>/g) || []).length, text: xml.replace(/<[^>]+>/g, ' ') };
    });
    assert.deepEqual(r.pics.map((p) => /^[^：「]+/.exec(p.alt)[0].split('，')[0]), ['長條圖', '心智圖', '流程圖', '流程圖', '手寫', '公式', '折線圖', '3D 模型']);
    for (const p of r.pics) {
      assert.ok(p.cx / PX <= WIDE + 1 && p.cy / PX <= 840, `放得進一頁：${p.alt.slice(0, 20)} ${p.cx / PX}x${p.cy / PX}`); assert.ok(p.w / (p.cx / PX) > 1.95, `要兩倍清楚：${p.alt.slice(0, 20)} ${p.w / (p.cx / PX)}`);
      assert.deepEqual(p.corner, [255, 255, 255], p.alt); assert.ok(!p.clear && p.dark < (/^3D/.test(p.alt) ? 230 : 110), `白紙上要看得到：${p.alt.slice(0, 20)} ${p.dark}`);
    }
    assert.match(r.pics[0].alt, /每週支出.*第一週 1820\.3 420/); assert.ok(r.pics[6].cx / PX < 300, '分欄裡的圖不超過那一欄');
    assert.equal(r.math, 1, '會排的公式用 Word 自己的，不會的才變成圖'); assert.match(r.text, /小安[\s\S]*台南/, '沒有數字的圖表留成表格'); assert.doesNotMatch(r.text, /手寫內容|（圖表）|\\bra/);
  });

  await test('網頁與列印：每一塊都有圖和替代文字，格線是淡的；列印時很長的圖縮到一頁', async () => {
    const r = await page.evaluate(async () => {
      const html = await (await fileOf([id], 'html')).text(), made = []; const see = new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((x) => x.tagName === 'IFRAME' && made.push(x)))); see.observe(document.documentElement, { childList: true, subtree: true });
      await F.exportNotes([id], 'pdf'); see.disconnect(); const doc = new DOMParser().parseFromString(html, 'text/html'), paper = made.at(-1).contentDocument, pics = (d) => [...d.querySelectorAll('figure img')].map((i) => ({ alt: i.alt, w: +i.getAttribute('width'), h: +i.getAttribute('height'), src: i.src.slice(0, 24) })), ink = [...doc.querySelectorAll('img')].find((i) => i.alt.startsWith('手寫'));
      return { web: pics(doc), print: pics(paper), loaded: [...paper.images].every((i) => i.naturalWidth > 0), lines: /<path d="M0 [^"]*" stroke="(#\w+)"/.exec(await (await fetch(ink.src)).text())[1], formula: doc.querySelectorAll('math').length, left: document.querySelectorAll('body > div[inert]').length };
    });
    assert.equal(r.web.length, 8); assert.ok(r.web.every((p) => p.alt && /^data:image\/(svg|png|webp)/.test(p.src)), JSON.stringify(r.web)); assert.equal(r.formula, 1); assert.equal(r.loaded, true); assert.equal(r.left, 0, '畫圖用的暫存畫面要收掉');
    assert.ok(Math.max(...r.web.map((p) => p.h)) > 1500 && Math.max(...r.print.map((p) => p.h)) <= 880, JSON.stringify([r.web[3], r.print[3]])); assert.ok(parseInt(r.lines.slice(1, 3), 16) > 200, '格線 ' + r.lines);
  });

  await test('有一塊畫不出來，其他的照樣匯出，那一塊留下文字', async () => {
    const text = await page.evaluate(async () => { const n = store.create('note', { type: 'block_document', title: '壞掉的模型', tags: [], folderId: null, ...D.noteFields({ blocks: [{ type: 'model3d', id: 'b_x', blobId: await blobs.put(new Blob(['不是模型']), { name: '壞.glb' }), name: '壞.glb', ext: 'glb', indent: 0 }, { type: 'paragraph', id: 'b_y', content: '後面的字', indent: 0 }] }) }); return Z.toText(Z.unzip(new Uint8Array(await (await fileOf([n.id], 'docx')).arrayBuffer()))['word/document.xml']).replace(/<[^>]+>/g, ' '); });
    assert.match(text, /3D 模型[\s\S]*後面的字/);
  });

  await test('從 Word 匯入：標題層級、清單層級、表格、每一張圖都在；留不住的會說', async () => {
    const r = await page.evaluate(async (list) => {
      const got = await F.importFiles([new File([new Uint8Array(list)], '旅行.docx')], { tags: ['旅行'] }), n = store.peek(got.notes[0].id), pics = n.blocks.filter((b) => b.type === 'image'); let size = 0; for (const b of pics) size += (await look(await blobs.blob(b.blobId))).w > 0 ? 1 : 0;
      return { id: n.id, title: n.title, tags: n.tags, hints: got.hints, failed: got.failed, heads: n.blocks.filter((b) => b.type === 'heading').map((b) => b.level + b.content), lists: n.blocks.filter((b) => ['bullet', 'numbered'].includes(b.type)).map((b) => b.indent + b.content), table: n.blocks.find((b) => b.type === 'table').rows, pics: pics.length, size, alt: pics[0].caption || pics[0].alt };
    }, [...readFileSync(new URL('./notes-word.docx', import.meta.url))]);
    assert.equal(r.title, '旅行計畫'); assert.deepEqual(r.tags, ['旅行']); assert.deepEqual(r.failed, []); assert.ok(Array.isArray(r.hints));
    assert.deepEqual(r.heads, ['1一、行程', '2第一天', '3早上', '2照片', '1二、花費', '2控制項裡的標題']); assert.deepEqual(r.lists, ['0帶水', '1保溫瓶', '2不鏽鋼的', '0帶傘', '0買票', '1去程', '1回程', '0訂房', '1第一點的甲', '2細節', '1第一點的乙']);
    assert.deepEqual(r.table.map((x) => x.slice(0, 2)), [['項目', '單價'], ['車票', '300'], ['住宿', '1800'], ['吃飯**（兩天）**', '500']]); assert.equal(r.pics, 4); assert.equal(r.size, 4); assert.equal(r.alt, '老街的照片');
    await page.evaluate((i) => import('/chizu/core/router.mjs').then((m) => m.go('#/notes/' + i)), r.id); await page.waitForFunction(() => { const i = document.querySelector('td .ed-im img'); return i?.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
    const again = await page.evaluate(async (i) => { const f = Z.unzip(new Uint8Array(await (await fileOf([i], 'docx')).arrayBuffer())); return { all: (Z.toText(f['word/document.xml']).match(/<w:drawing>/g) || []).length, cell: document.querySelector('td .ed-im img').width }; }, r.id);
    assert.deepEqual(again, { all: 5, cell: 76 }, '表格裡的圖看得到，再匯出也還在'); assert.deepEqual(page.errors, []);
  });
});
