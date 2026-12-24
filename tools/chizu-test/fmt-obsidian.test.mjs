// 整個 Obsidian 筆記庫 ⇄ 物件：沒改的檔案一個位元組都不能變，改過的只動到改的地方，改名搬家後連結要跟著走
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { vaultToObjects, objectsToVault, linkResolver } from '../../chizu/fmt/obsidian.mjs';
import { newBlock, walk } from '../../chizu/fmt/blocks.mjs';
import { zip, unzip, listZip, toBytes, toText } from '../../chizu/fmt/zip.mjs';
import { fileTitle, uniquePath, diaryDate, LinkIndex } from '../../chizu/fmt/vault-paths.mjs';
import { cpu } from './cpu.mjs';

const PNG = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 64, 0, 0, 0, 200, 8, 2, 0, 0, 0, 1, 2, 3, 4]);
const VAULT = {
  '首頁.md': '---\ntags:\n  - 目錄\n  - 生活/日常\naliases: [主頁, Home]\ncreated: 2024-03-01\nrating: 5\nrelated: "[[專案/雨夜書店]]"\n---\n\n# 首頁\n\n歡迎，看 [[專案/雨夜書店|書店]]、[[index]]、[[筆記/index#第二節]]、[[主頁]]、[[不存在的筆記]]。\n\n\n* 用星號的清單\n* 第二項 #靈感\n\t* Tab 縮排\n\t\t* 再一層\n\n![[圖.png|300]]\n\n![封面](附件/%E5%9C%96.png)\n',
  'index.md': '根目錄的 index\n',
  '筆記/index.md': '筆記資料夾的 index\n\n## 第二節\n\n看 [另一篇](../%E9%A6%96%E9%A0%81.md) 與 [報告](../附件/報告.pdf)、[小節](雨.md#小節)。\n',
  '筆記/雨.md': '# 不同的標題\n\n## 小節\n\n一段話 ^abc123\n\n看 [[#小節]] 與 [[#^abc123]]\n\n> [!tip]- 收起來\n> 內容\n\n%%\n註解\n%%\n\n<div class="x">\n奇怪的 HTML\n</div>\n',
  '專案/雨夜書店.md': '\uFEFF---\r\nstatus: 進行中 # 註解要留著\r\ntags: 專案, 書店\r\n---\r\n\r\n## 待辦\r\n- [ ] 找店面 📅 2024-04-01\r\n- [x] 想名字\r\n- [/] 進行一半\r\n\r\n![[筆記/雨#小節]]\r\n![[筆記/雨#^abc123]]\r\n\r\n| 項目 | 價格 |\r\n|------|-----:|\r\n| 傘 \\| 架 | 300 |\r\n\r\n```js\r\nconst a = 1;\r\n```\r\n',
  '日記/2024/03/2024-03-01.md': '今天下雨。#天氣/雨\n', '日記/2024/03/隨筆.md': '不是日記',
  '附件/圖.png': PNG, '附件/報告.pdf': toBytes('%PDF-1.4'), '空資料夾/': new Uint8Array(0), '白板.canvas': '{"nodes":[],"edges":[]}',
  '壞掉的屬性.md': '---\na: [1, 2\nb: "x\n---\n內容\n', '沒有換行結尾.md': '一行', '空的.md': '', '只有屬性.md': '---\ntitle: 甲\n---\n',
  '註腳.md': '文字[^1]，[參照連結][r]。\n\n[^1]: 註腳\n\n[r]: https://example.com "標題"\n\n最後\n\n',
  '舊式標題.md': '大標\n====\n\n小標\n---\n\n    縮排的程式碼\n\n***\n\n1) 甲\n2) 乙\n\n   第二段\n3) 丙\n\n+ 加號\n\n+ 鬆的清單\n',
  '亂七八糟.md': '\n\n  前面有空行\\\n強制換行  \n再一行   \n\n\n\n<!-- 註解 -->\n\n<details><summary>展開</summary>\n\n藏起來的\n\n</details>\n\n==螢光== ~~刪除~~ $x^2$ `碼` **粗**體\n\n$$\n\\int x\n$$\n\n- [ ] 甲\n    - [x] 乙\n\n        程式\n\n> 引用\n> - 清單\n> > 巢狀\n\n| a |\n|---|\n\n尾巴\t\n'
};
const HIDDEN = { '.obsidian/app.json': '{"attachmentFolderPath":"附件"}', '.obsidian/daily-notes.json': '{"folder":"日記","format":"YYYY/MM/YYYY-MM-DD"}', '.obsidian/plugins/x/data.json': '{"apiKey":"sk-不能外流"}', '.trash/舊.md': '丟掉的', '.DS_Store': 'x', '__MACOSX/首頁.md': 'x', 'Thumbs.db': 'x' };

const textOf = (v) => (v === undefined ? undefined : typeof v === 'string' ? v : toText(v));
const sameBytes = (a, b) => { const x = toBytes(a), y = toBytes(b); return x.length === y.length && x.every((v, i) => v === y[i]); };
function sameVault(want, got, skip = []) {
  for (const k of Object.keys(want)) if (!skip.includes(k)) { assert.ok(k in got, '少了 ' + k); if (!sameBytes(want[k], got[k])) assert.equal(textOf(got[k]), textOf(want[k]), k); }
  for (const k of Object.keys(got)) if (!skip.includes(k)) assert.ok(k in want, '多了 ' + k);
}
const open = (files = { ...VAULT, ...HIDDEN }, opts) => { const r = vaultToObjects(files, opts); return { ...r, at: (p) => r.notes.find((n) => n.vault.path === p), file: (p) => r.attachments.find((a) => a.path === p), folder: (p) => r.folders.find((f) => f.vault.path === p) }; };

test('來回一趟：每個檔案一個位元組都沒變，設定與垃圾桶不匯入', () => {
  const r = open(), back = objectsToVault(r);
  sameVault(VAULT, back);
  assert.ok(!JSON.stringify([r.notes, r.warnings]).includes('sk-'), '外掛設定不能外流');
});

test('先存成 JSON 再讀回來也一樣（資料庫裡存的就是這樣）', () => {
  const { notes, folders, attachments } = open(), copy = JSON.parse(JSON.stringify({ notes, folders }));
  sameVault(VAULT, objectsToVault({ ...copy, attachments }));
});

test('筆記欄位：標題、標籤、別名、屬性、日記、連結、附件', () => {
  const r = open(), home = r.at('首頁.md'), shop = r.at('專案/雨夜書店.md');
  assert.equal(home.title, '首頁'); assert.notEqual(home.blocks[0].type, 'heading', '和檔名一樣的大標題不重複顯示');
  assert.deepEqual(home.tags, ['目錄', '生活/日常', '靈感']); assert.deepEqual(home.aliases, ['主頁', 'Home']);
  assert.equal(home.customProperties.rating, 5); assert.ok(!('tags' in home.customProperties)); assert.match(home.createdAt, /^2024-03-01T00:00:00[+-]\d\d:\d\d$/);
  assert.deepEqual(home.links.map((l) => r.notes.find((n) => n.id === l.to).vault.path).sort(), ['index.md', '專案/雨夜書店.md', '筆記/index.md'].sort());
  assert.ok(home.links.every((l) => l.rel === '提到'));
  assert.deepEqual(home.blocks.filter((b) => b.type === 'bullet').map((b) => b.indent), [0, 0, 1, 2]);
  const pics = home.blocks.filter((b) => b.type === 'image');
  assert.equal(pics.length, 2); assert.ok(pics.every((b) => b.blobId === r.file('附件/圖.png').id)); assert.match(pics[0].blobId, /^blob_[0-9A-Z]{26}$/);
  assert.deepEqual(shop.tags, ['專案', '書店']); assert.equal(shop.blocks[1].due, '2024-04-01');
  assert.equal(shop.blocks.find((b) => b.type === 'ref').to, r.at('筆記/雨.md').id);
  assert.equal(shop.blocks.find((b) => b.type === 'synced').blockId, r.at('筆記/雨.md').blocks[2].id, '區塊連結要對到真正的區塊');
  assert.equal(r.at('筆記/雨.md').title, '雨'); assert.equal(r.at('筆記/雨.md').blocks[0].content, '不同的標題');
  assert.deepEqual([r.at('日記/2024/03/2024-03-01.md').type, r.at('日記/2024/03/2024-03-01.md').date], ['journal', '2024-03-01']); assert.equal(r.at('日記/2024/03/隨筆.md').type, undefined);
  assert.ok(r.at('筆記/index.md').blocks[2].content.includes('[[首頁|另一篇]]')); assert.ok(r.at('筆記/index.md').blocks[2].content.includes('](chizu:blob/' + r.file('附件/報告.pdf').id));
  assert.equal(r.folder('日記/2024/03').parentId, r.folder('日記/2024').id); assert.equal(r.at('日記/2024/03/隨筆.md').folderId, r.folder('日記/2024/03').id);
});

test('轉不了的列進提醒，內容還在', () => {
  const r = open({ '甲.md': '![[不見了.png]]\n\n![](圖/也不見.jpg)\n\n<div>\n怪東西\n</div>\n', '乙.md': '---\na: [1\n---\n', '丙.md': new Uint8Array([0xA7, 0x41, 0xA6, 0x6E, 0xA1, 0x41, 0xA5, 0x40, 0xAC, 0xC9, 0x0A]) });
  const said = (p) => r.warnings.filter((w) => w.path === p).map((w) => w.message).join('｜');
  assert.match(said('甲.md'), /看不懂的內容，已原樣保留/); assert.match(said('甲.md'), /找不到這些附件：不見了\.png、圖\/也不見\.jpg/);
  assert.match(said('乙.md'), /屬性（YAML）/); assert.match(said('丙.md'), /不是 UTF-8/);
  assert.equal(r.at('丙.md').blocks[0].content, '你好，世界');
});

test('只改一項：其他行一個字都不動', () => {
  const edit = (path, change, want) => { const r = open(); change(r.at(path), r); const back = objectsToVault(r); sameVault(VAULT, back, [path]); assert.equal(back[path], want(VAULT[path])); };
  edit('首頁.md', (n) => { n.blocks[1].content = '改過的項目'; }, (s) => s.replace('* 用星號的清單', '* 改過的項目'));
  edit('首頁.md', (n) => { n.blocks[4].content = '最深一層'; }, (s) => s.replace('\t\t* 再一層', '\t\t* 最深一層'));
  edit('專案/雨夜書店.md', (n) => { n.blocks[1].checked = true; }, (s) => s.replace('- [ ] 找店面', '- [x] 找店面'));
  edit('專案/雨夜書店.md', (n) => { n.customProperties.status = '完成'; }, (s) => s.replace('進行中', '完成'));
  edit('註腳.md', (n) => { n.blocks.pop(); n.blocks.push(newBlock('paragraph', { content: '換掉' })); }, (s) => s.replace('最後', '換掉'));
  edit('舊式標題.md', (n) => { n.blocks.find((b) => b.content === '甲').content = '新的甲'; }, (s) => s.replace('1) 甲', '1) 新的甲'));
  edit('亂七八糟.md', (n) => { n.blocks.at(-1).content = '新尾巴'; }, (s) => s.replace('尾巴\t\n', '新尾巴\n'));
  edit('筆記/雨.md', (n) => { n.tags = ['新標籤']; }, (s) => '---\ntags:\n  - 新標籤\n---\n\n' + s);
  edit('空的.md', (n) => { n.blocks = [newBlock('todo' in n ? 'checkbox' : 'paragraph', { content: '有字了' })]; }, () => '有字了\n');
});

test('刪掉、插入、對調：讀回來就是改過的樣子', () => {
  const shape = (n) => { const out = []; walk(n.blocks, (b) => out.push([b.type, b.indent, String(b.content).replace(/blob_\w+/g, 'blob'), b.checked, b.level, JSON.stringify(b.rows)])); return out; };
  for (const path of Object.keys(VAULT).filter((p) => /\.md$/.test(p) && !/空的|只有屬性/.test(p))) {
    const count = open().at(path).blocks.length;
    for (let i = 0; i < count; i++) for (const how of ['刪', '插', '調']) {
      const r = open(), n = r.at(path), b = n.blocks;
      if (how === '刪') b.splice(i, 1); else if (how === '插') b.splice(i, 0, newBlock('paragraph', { content: '插進來的' })); else if (i) [b[i - 1], b[i]] = [b[i], b[i - 1]];
      const want = shape(n), back = objectsToVault(r); sameVault(VAULT, back, [path]);
      const again = open({ ...back, ...HIDDEN }).at(path), got = shape(again);
      if (how !== '調') assert.deepEqual(got, want, `${path} 第 ${i} 塊 ${how}`);
      else assert.equal(got.map((x) => x[2]).sort().join('\n'), want.map((x) => x[2]).sort().join('\n'), `${path} 第 ${i} 塊 ${how}`);
    }
  }
});

test('改名、搬家、資料夾改名：每個連結還是指到同一則', () => {
  const targets = (r) => new Map(r.notes.map((n) => [n.blocks.length + '|' + n.excerpt.slice(0, 6), n.links.map((l) => r.notes.find((x) => x.id === l.to).excerpt.slice(0, 8)).sort()]));
  const run = (change) => { const r = open(), before = targets(r); change(r); const back = objectsToVault(r), again = open(back); assert.deepEqual(targets(again), before); assert.equal(again.warnings.filter((w) => /找不到/.test(w.message)).length, 0); return { back, again }; };
  const a = run((r) => { r.at('首頁.md').title = '家'; r.at('專案/雨夜書店.md').title = '雨夜書店：二版?'; });
  assert.ok('家.md' in a.back && !('首頁.md' in a.back)); assert.ok(a.back['家.md'].includes('[[雨夜書店：二版？|書店]]')); assert.ok(a.back['家.md'].includes('# 家\n')); assert.ok(a.back['家.md'].includes('\n\n\n* 用星號的清單\n'));
  assert.deepEqual(a.again.at('專案/雨夜書店：二版？.md').aliases, ['雨夜書店：二版?'], '放不進檔名的標題變成別名');
  const b = run((r) => { r.at('筆記/index.md').folderId = null; r.at('專案/雨夜書店.md').folderId = r.folder('日記').id; });
  assert.ok(b.back['首頁.md'].includes('[[index]]、[[index 2#第二節]]')); assert.ok('專案/' in b.back, '搬空的資料夾還在');
  const c = run((r) => { r.folder('附件').title = '素材'; r.folder('筆記').title = '讀書'; });
  assert.ok(sameBytes(c.back['素材/圖.png'], PNG)); assert.ok(c.again.at('首頁.md').blocks.filter((x) => x.type === 'image').every((x) => x.blobId));
});

test('App 自己寫的筆記：檔名、同名、相簿、區塊引用、沒有路徑的附件', () => {
  const pic = { id: 'blob_01HZZZZZZZZZZZZZZZZZZZZZZZ', name: '貓.png', mime: 'image/png', bytes: PNG }, target = newBlock('paragraph', { content: '被引用的' });
  const files = objectsToVault({
    folders: [{ id: 'folder_a', kind: 'folder', title: '工作/生活' }, { id: 'folder_b', title: '子', parentId: 'folder_a' }], attachments: [pic, { ...pic, id: 'blob_02HZZZZZZZZZZZZZZZZZZZZZZZ' }],
    notes: [{ id: 'note_1', kind: 'note', title: '什麼是 A/B 測試？', folderId: 'folder_b', tags: ['實驗'], blocks: [target, newBlock('paragraph', { content: '有 #內文標籤' })] }, { id: 'note_2', kind: 'note', title: '同名', blocks: [newBlock('paragraph', { content: `看 ((${target.id})) 與 [[什麼是 A/B 測試？]]` }), newBlock('image', { blobId: pic.id, w: 50 })] },
      { id: 'note_3', kind: 'note', title: '同名', blocks: [newBlock('gallery', { items: [{ blobId: pic.id, caption: '甲' }] }), newBlock('chart', { chartType: 'bar', data: [{ 月: '一', 數: 3 }] })] }, { id: 'note_4', kind: 'note', title: '', blocks: [] }]
  });
  assert.deepEqual(Object.keys(files).sort(), ['同名 2.md', '同名.md', '工作／生活/子/什麼是 A／B 測試？.md', '未命名.md', '附件/貓 2.png', '附件/貓.png'].sort());
  const code = target.id.replace('b_', 'b-');
  assert.equal(files['工作／生活/子/什麼是 A／B 測試？.md'], `---\ntags:\n  - 實驗\naliases:\n  - 什麼是 A/B 測試？\n---\n\n被引用的 ^${code}\n\n有 #內文標籤\n`);
  assert.equal(files['同名.md'], `看 [[什麼是 A／B 測試？#^${code}]] 與 [[什麼是 A／B 測試？|什麼是 A/B 測試？]]\n\n![[貓.png|360]]\n`);
  const r = open(files), two = r.at('同名 2.md');
  assert.equal(two.blocks[0].type, 'gallery'); assert.equal(two.blocks[0].items[0].blobId, r.file('附件/貓.png').id); assert.deepEqual(two.blocks[1].data, [{ 月: '一', 數: 3 }]);
  assert.deepEqual(r.warnings, []); sameVault(files, objectsToVault(r));
});

test('外面多包一層資料夾、真的壓縮檔、修改時間', () => {
  const inside = { ...VAULT, ...HIDDEN }, files = Object.fromEntries(Object.entries(inside).map(([k, v]) => ['我的筆記庫/' + k, v])), bytes = zip(files, { now: new Date(2024, 4, 6, 7, 8, 10) });
  const times = Object.fromEntries(listZip(bytes).map((e) => [e.name, e.mtime])), r = open(unzip(bytes), { times });
  assert.ok(r.at('首頁.md'), '最上層要是筆記庫本身'); assert.match(r.at('index.md').updatedAt, /^2024-05-06T07:08:10/);
  sameVault(VAULT, unzip(zip(objectsToVault(r))));
});

test('連結要去哪裡：同名先找同資料夾，別名與相對路徑也認得', () => {
  const r = open(), go = linkResolver(r), to = (name, from) => { const x = go(name, r.at(from)); return x && (x.vault?.path || x.path); };
  assert.equal(to('index', '首頁.md'), 'index.md'); assert.equal(to('index', '筆記/雨.md'), '筆記/index.md'); assert.equal(to('主頁', '筆記/雨.md'), '首頁.md');
  assert.equal(to('圖.png', '首頁.md'), '附件/圖.png'); assert.equal(to('../首頁', '筆記/雨.md'), '首頁.md'); assert.equal(to('../../x', '筆記/雨.md'), null); assert.equal(to('沒有這則', '首頁.md'), null);
  const x = new LinkIndex([{ path: 'a/深/x.md', id: 1, kind: 'note' }, { path: 'b/x.md', id: 2, kind: 'note' }, { path: 'b/x.png', id: 3, kind: 'file' }]);
  assert.equal(x.resolve('x', '').id, 2, '同名取路徑最短的'); assert.equal(x.resolve('深/x', '').id, 1); assert.equal(x.resolve('X.PNG', '').id, 3); assert.equal(x.shortName({ path: 'a/深/x.md', kind: 'note' }), 'a/深/x');
});

test('檔名規則與日記日期', () => {
  assert.equal(fileTitle('a/b:c*d?"<e>|#^[f]'), 'a／b：c＊d？＂＜e＞｜＃＾［f］'); assert.equal(fileTitle('  ..  '), '未命名'); assert.equal(fileTitle('CON'), 'CON_'); assert.equal(fileTitle('結尾有點. '), '結尾有點');
  assert.ok(new TextEncoder().encode(fileTitle('字'.repeat(500)) + '.md').length <= 255);
  const taken = new Set(['a.md']); assert.equal(uniquePath('A.md', taken), 'A 2.md'); assert.equal(uniquePath('a.md', taken), 'a 3.md');
  assert.equal(diaryDate('2026-12-24.md'), '2026-12-24'); assert.equal(diaryDate('日記/2026年12月4日.md'), '2026-12-04'); assert.equal(diaryDate('2026-02-30.md'), null); assert.equal(diaryDate('2026-12-24 會議.md'), '2026-12-24'); assert.equal(diaryDate('第2026-12-24號.md'), null);
  assert.equal(diaryDate('日記/2024/3月/24.md', { folder: '日記', format: 'YYYY/M[月]/DD' }), '2024-03-24'); assert.equal(diaryDate('Daily/Friday, 03-01-24.md', { folder: 'Daily', format: 'dddd, MM-DD-YY' }), '2024-03-01');
});

test('真實的說明文件（這個 repo 裡的 .md）當筆記庫：來回一字不差', () => {
  const root = new URL('../../', import.meta.url), files = {};
  const scan = (dir, depth) => { for (const f of readdirSync(new URL(dir, root))) { if (/^(?:\.|node_modules)/.test(f)) continue; const p = dir + f, s = statSync(new URL(p, root)); if (s.isDirectory()) { if (depth < 2) scan(p + '/', depth + 1); } else if (/\.md$/i.test(f) && s.size < 200000) files[p] = new Uint8Array(readFileSync(new URL(p, root))); } };
  scan('', 0);
  assert.ok(Object.keys(files).length >= 3); sameVault(files, objectsToVault(vaultToObjects(files)));
});

test('兩千則筆記幾秒內讀完、寫完', () => {
  const files = {}; for (let i = 0; i < 2000; i++) files[`第${i % 40}組/筆記 ${i}.md`] = `---\ntags: [組${i % 40}]\n---\n\n## 今天\n\n- 接續 [[筆記 ${i - 1}]] 與 [[筆記 ${(i * 7) % 2000}|那則]]\n- [ ] 待辦 ${i} #標籤${i % 9}\n\n雨下了一整夜，巷口的燈還亮著，第 ${i} 則筆記寫到這裡。\n`;
  const t = cpu(), r = vaultToObjects(files), t1 = cpu(), back = objectsToVault(r), t2 = cpu();
  assert.equal(r.notes.length, 2000); sameVault(files, back);
  assert.ok(t1 - t < 6000 && t2 - t1 < 3000, `讀 ${Math.round(t1 - t)} ms、寫 ${Math.round(t2 - t1)} ms`);
});

// ── 日程：一件一檔 ──
const DAY_ID = (n) => 'event_01MAJWRBF8F21QV329PHVNF' + n;
const EVENTS = [
  { id: DAY_ID('0A1'), kind: 'event', title: '專案週會', startAt: '2026-12-24T15:00:00+08:00', endAt: '2026-12-24T16:00:00+08:00', timezone: 'Asia/Taipei', location: '台中', category: 'work', status: 'scheduled', description: '帶電腦', checklist: [{ title: '投影片', completed: true }, { title: '會議室鑰匙', completed: false }], participants: [{ name: '小美', personId: 'person_1' }], tags: ['專案'] },
  { id: DAY_ID('0A2'), kind: 'event', title: '日文課', startAt: '2026-12-28T19:00:00+08:00', endAt: '2026-12-28T20:30:00+08:00', timezone: 'Asia/Taipei', category: 'study', status: 'scheduled', recurrence: { freq: 'weekly', interval: 1, byWeekday: [1] }, exceptionDates: ['2027-01-04'], overrides: { '2026-12-28': { status: 'done' } } },
  { id: DAY_ID('0A3'), kind: 'event', title: '台東旅行', startAt: '2027-02-01', endAt: '2027-02-03', allDay: true, category: 'fun', status: 'cancelled' }
];
test('日程寫成 Markdown：一件一檔，時間、地點、重複、狀態、編號都在最上面，每次寫出來都一樣', () => {
  const files = objectsToVault({ notes: [], events: EVENTS }), names = Object.keys(files); assert.deepEqual(names, ['日程/2026-12-24 專案週會.md', '日程/2026-12-28 日文課.md', '日程/2027-02-01 台東旅行.md']);
  const a = files[names[0]], b = files[names[1]], c = files[names[2]]; for (const s of ['類型: 日程', '開始: 2026-12-24T15:00:00', '結束: 2026-12-24T16:00:00', '地點: 台中', '狀態: 還沒開始', '小美', `編號: ${DAY_ID('0A1')}`, '帶電腦', '- [x] 投影片', '- [ ] 會議室鑰匙']) assert.ok(a.includes(s), `要有「${s}」：\n${a}`);
  assert.match(b, /重複: 每週一/); assert.match(b, /重複規則: .*FREQ=WEEKLY;BYDAY=MO/); assert.match(b, /2027-01-04/); assert.match(b, /完成的日期/); assert.match(c, /開始: 2027-02-01\n結束: 2027-02-03/); assert.match(c, /狀態: 取消/); assert.deepEqual(objectsToVault({ events: [...EVENTS].reverse() }), files, '順序不同也一字不差');
});
test('日程再讀回來：同一個編號、同樣的內容，不會變成筆記，也不會多一個空資料夾', () => {
  const files = { ...objectsToVault({ notes: [], events: EVENTS }), '日程/': new Uint8Array(0), '讀書.md': '看 [[2026-12-24 專案週會]]\n' }, got = vaultToObjects(files, { tz: 'Asia/Taipei' }); assert.deepEqual(got.notes.map((n) => n.title), ['讀書']); assert.equal(got.folders.length, 0); assert.deepEqual(got.notes[0].links.map((l) => l.to), [EVENTS[0].id], '筆記連到日程');
  for (const e of EVENTS) { const r = got.events.find((x) => x.id === e.id); assert.ok(r?.vault.own); for (const k of ['title', 'startAt', 'endAt', 'location', 'category', 'status', 'description']) assert.equal(r[k] || '', e[k] || '', `${e.title} 的 ${k}`); assert.equal(!!r.allDay, !!e.allDay); }
  const week = got.events.find((x) => x.title === '日文課'); assert.deepEqual([week.recurrence.freq, week.recurrence.byWeekday, week.exceptionDates], ['weekly', [1], ['2027-01-04']]); assert.deepEqual(got.events.find((x) => x.title === '專案週會').checklist, EVENTS[0].checklist);
});
test('在 Obsidian 自己寫的日程：看得懂的時間收進來，看不懂的當筆記，多寫的屬性留著，複製的那份是新的一件', () => {
  const own = objectsToVault({ events: [EVENTS[0]] })['日程/2026-12-24 專案週會.md'], got = vaultToObjects({
    '看牙.md': '---\n類型: 日程\n開始: 2027/1/5 9:30\n地點: 診所\n心情: 緊張\n---\n記得帶健保卡\n', '壞的.md': '---\n類型: 日程\n開始: 下禮拜吧\n---\n字\n', '一般.md': '---\n類型: 食譜\n開始: 2027-01-05\n---\n字\n', '日程/2026-12-24 專案週會.md': own, '日程/2026-12-24 專案週會 1.md': own
  }, { tz: 'Asia/Taipei' });
  assert.deepEqual(got.notes.map((n) => n.title).sort(), ['一般', '壞的']); const t = got.events.find((e) => e.title === '看牙'); assert.deepEqual([t.startAt, t.endAt, t.location, t.description, t.vault.extra], ['2027-01-05T09:30:00+08:00', '2027-01-05T10:30:00+08:00', '診所', '記得帶健保卡', { 心情: '緊張' }]);
  const two = got.events.filter((e) => e.title.startsWith('專案週會')); assert.equal(two.length, 2); assert.equal(new Set(two.map((e) => e.id)).size, 2); assert.equal(two.filter((e) => e.vault.own).length, 1); assert.match(objectsToVault({ events: [{ ...t, vault: { extra: t.vault.extra } }] })['日程/2027-01-05 看牙.md'], /心情: 緊張/);
});
