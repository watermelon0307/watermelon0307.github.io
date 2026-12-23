// 分享：敏感內容檢查、遮起來、筆記網站的產生。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSecrets, maskText, maskNote, checkShare, isPrivate } from '../../chizu/modules/notes/share/check.mjs';
import { buildSite } from '../../chizu/modules/notes/share/site.mjs';
import { mdToBlocks } from '../../chizu/fmt/md.mjs';
import { blocksToText } from '../../chizu/fmt/blocks.mjs';
const kinds = (s) => findSecrets(s).map((x) => x.kind), B = (md) => mdToBlocks(md, { keepTitle: true }).blocks, n = (id, title, md, x = {}) => ({ id, title, blocks: B(md), tags: [], day: '2026-12-24', folder: [], ...x });

test('看得出密碼、證件、卡號、帳號、手機、信箱與金鑰；一般的數字不亂抓', () => {
  assert.deepEqual(kinds('Wi-Fi 密碼：cheese123，帳號 012-3456789012'), ['密碼', '銀行帳號']); assert.deepEqual(kinds('A123456789 和 A123456780'), ['身分證字號'], '檢查碼不對的不算'); assert.deepEqual(kinds('4111 1111 1111 1111'), ['信用卡號']); assert.deepEqual(kinds('打 0912-345-678 或寄 a.b@example.com'), ['手機號碼', '電子信箱']); assert.deepEqual(kinds('ghp_' + 'a1B2'.repeat(9)), ['金鑰']);
  assert.deepEqual(kinds('2026-12-24 花了 1,280 元，訂單 1234567890123456，第 0912 頁，密碼要記得改'), []);
});
test('遮起來：只遮那一段，標題、表格、分欄裡的也遮，原本的筆記不動', () => {
  assert.equal(maskText('密碼：cheese123，改天換'), '密碼：●●●●，改天換'); const src = { title: '找 0912345678', blocks: [...B('| 誰 | 電話 |\n| --- | --- |\n| 安 | 0912-345-678 |'), { id: 'c', type: 'columns', cols: [{ id: 'k', blocks: B('信箱 a@b.tw') }] }] }, out = JSON.stringify(maskNote(src)); assert.ok(!/0912|a@b\.tw/.test(out)); assert.match(JSON.stringify(src), /0912-345-678/);
});
test('上鎖的一律不給，私人的要先說', () => { const r = checkShare([{ id: 'a', sealed: { iv: 1 } }, { id: 'b', tags: ['私人'], blocks: [] }, { id: 'c', tags: [], blocks: B('電話 0912345678') }], (x) => blocksToText(x.blocks || [])); assert.deepEqual(r.locked.map((x) => x.id), ['a']); assert.deepEqual(r.secret.map((x) => x.id), ['b']); assert.equal(r.found[0].text, '09●●●8', '提醒裡也不能把整串寫出來'); assert.ok(isPrivate({ secret: true })); });

const site = () => buildSite({ title: '我的筆記', notes: [n('note_aaaaa', '細胞呼吸', '三個階段。\n\n## 克氏循環\n\n在粒線體。', { folder: ['生物'], tags: ['高二'] }), n('note_bbbbb', '期末複習', '先看 [[細胞呼吸]]，再看 [[細胞呼吸#克氏循環]] 和 [[沒有放進來的]]。\n\n<script>alert(1)</script>'), n('note_ccccc', '<img src=x onerror=alert(1)>', '標題怪怪的')] });
test('筆記網站：一則一頁、互相連得到、沒放進來的不留死連結', () => {
  const { files, count, links } = site(), page = (id) => files[Object.keys(files).find((k) => k.includes(id))]; assert.equal(count, 3); assert.equal(links, 1); const b = page('bbbbb'), a = page('aaaaa'), id = /<h2[^>]*id="([^"]+)"[^>]*>克氏循環/.exec(a)[1];
  assert.match(b, /href="\.\.\/n\/note-aaaaa\.html"[^>]*>細胞呼吸/); assert.ok(b.includes(`note-aaaaa.html#${id}"`), '連到小標題要停在那裡'); assert.ok(!/href="[^"]*">沒有放進來的/.test(b)); assert.match(b, /沒有放進來的/); assert.match(a, /提到這裡的筆記[\s\S]*期末複習/); assert.ok(!/提到這裡的筆記/.test(b));
  for (const k of ['index.html', '404.html', 'site.css', 'site.js', 'search.js', '.nojekyll', '怎麼放上網.txt']) assert.ok(k in files, k); assert.match(files['index.html'], /生物[\s\S]*細胞呼吸/);
});
test('筆記網站：內容裡的程式碼不會跑，搜尋資料讀得起來', () => { const { files } = site(), all = Object.entries(files).filter(([k]) => k.endsWith('.html')).map(([, v]) => v).join('\n'); assert.ok(!/<script>alert|<img src=x/.test(all)); const w = {}; new Function('window', files['search.js'])(w); assert.equal(w.NOTES.length, 3); assert.match(w.NOTES[0].x, /粒線體/); assert.ok(!files['search.js'].includes('</script')); });
test('筆記網站：不想被搜到就加上標記；空的資料夾說清楚', () => { const { files } = buildSite({ title: 'x', notes: [n('note_1', 'a', 'b')], index: false }); assert.match(files['index.html'], /noindex/); assert.match(files['robots.txt'], /Disallow: \//); assert.throws(() => buildSite({ title: 'x', notes: [] }), /沒有可以放/); });
