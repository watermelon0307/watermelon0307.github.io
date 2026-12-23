// 筆記 ⇄ Markdown 檔案、WebDAV 要做什麼的判斷。node --test tools/social-test/notes-files.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { toFiles, fromFile, plan, locate, putPics, compareDav, print, safeName, unfront, front } from '../../os/mini/notes-files.mjs';
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const shelves = [{ id: id(1), title: '世界觀/一', body: '先讀[[港口]]', data: { type: 'wiki' } }, { id: id(2), title: '雜記', body: '', data: {} }];
const pages = [{ id: id(10), title: '港口', parent: id(1), made: 1, body: '![碼頭](pic:' + id(99) + ')\n\n[[燈塔: 守]]', data: { tags: ['地點', 'a: b'], cat: '地點', cover: id(98), facts: [{ k: '年代', v: '第三紀' }] } }, { id: id(11), title: '港口', parent: id(1), made: 2, body: '同名', data: {} }, { id: id(12), title: '', parent: null, made: 3, body: '沒有標題的', data: {} }];
test('匯出再讀回來一樣', () => {
  const { files, pics } = toFiles({ shelves, pages }), at = Object.fromEntries(files.map((f) => [f.path, f.text]));
  assert.deepEqual(Object.keys(at), ['世界觀／一/_首頁.md', '世界觀／一/港口.md', '世界觀／一/港口 2.md', '沒有標題.md']); assert.equal(pics.length, 2);
  const f = fromFile('世界觀／一/港口.md', at['世界觀／一/港口.md']); assert.equal(f.title, '港口'); assert.deepEqual(f.tags, ['地點', 'a: b']); assert.equal(f.cat, '地點'); assert.deepEqual(f.facts, [{ k: '年代', v: '第三紀' }]); assert.equal(f.id, id(10)); assert.equal(f.pics.length, 1);
  const where = locate(f.pics[0], f.path, pics.map((p) => p.path)); assert.equal(where, '附件/' + id(99).slice(0, 8) + '.jpg');
  assert.equal(putPics(f.body, new Map([[f.pics[0], id(99)]])), pages[0].body);
  assert.equal(fromFile('世界觀／一/_首頁.md', at['世界觀／一/_首頁.md']).type, 'wiki');
  assert.deepEqual(plan({ shelves, pages }, files.map((x) => fromFile(x.path, x.text))).map((x) => x.how), ['same', 'same', 'same']);
});
test('別的地方來的檔案：Obsidian 的圖、行內標籤清單、改過的頁', () => {
  const f = fromFile('世界觀／一\\港口.md', '\ufeff---\r\ntags: [x, "y z"]\r\nstatus: 草稿\r\n---\r\n新的內容 ![[圖 一.png|300]] ![](https://a.com/b.png)'); assert.deepEqual(f.tags, ['x', 'y z']); assert.deepEqual(f.facts, [{ k: 'status', v: '草稿' }]); assert.deepEqual(f.pics, ['圖 一.png']);
  assert.equal(putPics(f.body, new Map([['圖 一.png', id(5)]])), '新的內容 ![](pic:' + id(5) + ') ![](https://a.com/b.png)');
  const [p] = plan({ shelves, pages }, [f]); assert.equal(p.how, 'edit'); assert.equal(p.page.id, id(10)); assert.equal(plan({ shelves, pages }, [fromFile('新的.md', 'x')])[0].how, 'new');
  assert.equal(locate('pics/%E5%9C%96.png', 'a/b.md', ['a/pics/圖.png']), 'a/pics/圖.png'); assert.equal(locate('../../../etc/x.png', 'a/b.md', ['a/y.png']), null);
});
test('檔名、YAML 不會被怪字弄壞', () => {
  assert.equal(safeName('a/b:c?.'), 'a／b：c？'); assert.equal(safeName('...'), '沒有標題'); assert.equal(safeName('../../x'), '／..／x');
  for (const v of ['a: b', '- x', '"引號"', 'true', '12', '# 井', '結尾 ', "it's", 'back\\slash']) assert.equal(unfront(front({ k: v }) + '內文').meta.get('k'), v); assert.equal(unfront('---\n沒收尾').body, '---\n沒收尾');
});
test('WebDAV：只動一邊有改的，兩邊都改就留兩份，不自動刪', () => {
  const f = (n, t) => ({ page: id(n), path: n + '.md', text: t }), was = (n, t, e) => ({ path: n + '.md', print: print(t), etag: e });
  const old = { [id(1)]: was(1, 'a', 'e1'), [id(2)]: was(2, 'b', 'e2'), [id(3)]: was(3, 'c', 'e3'), [id(4)]: was(4, 'd', 'e4'), [id(5)]: was(5, 'e', 'e5'), [id(6)]: was(6, 'f', 'e6') };
  const r = compareDav(old, [f(1, 'a'), f(2, 'b2'), f(3, 'c'), f(4, 'd2'), f(5, 'e'), f(7, 'new')], new Map([['1.md', 'e1'], ['2.md', 'e2'], ['3.md', 'x3'], ['4.md', 'x4'], ['6.md', 'e6'], ['8.md', 'n']]));
  assert.equal(r.same, 1); assert.deepEqual(r.up.map((x) => x.path), ['2.md', '7.md']); assert.deepEqual(r.down, [{ path: '3.md', page: id(3) }, { path: '8.md' }]); assert.deepEqual(r.both.map((x) => x.path), ['4.md']); assert.deepEqual(r.left, [{ path: '5.md', side: 'here', page: id(5) }, { path: '6.md', side: 'there' }]);
});
test('WebDAV：這裡改了名字就搬過去，那邊也改過就留兩份', () => {
  const old = { [id(1)]: { path: 'a/x.md', made: 'a/x.md', etag: 'e', print: print('t') } }, f = { page: id(1), path: 'b/y.md', text: 't' };
  assert.deepEqual(compareDav(old, [f], new Map([['a/x.md', 'e']])).up, [{ ...f, from: 'a/x.md' }]); assert.equal(compareDav(old, [f], new Map([['a/x.md', 'e2']])).both.length, 1);
  assert.equal(compareDav(old, [f], new Map([['a/x.md', 'e'], ['b/y.md', 'z']])).up.length, 0, '新名字被佔走就先不搬');
});
