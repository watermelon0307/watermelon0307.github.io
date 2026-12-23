// 書籤檔的讀寫：各家匯出的格式、巢狀資料夾、壞掉的列、寫出去再讀回來要一樣。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readBookmarks, toNetscape, toCsv, toMarkdown, toIso } from '../../chizu/modules/bookmarks/io.mjs';

const CHROME = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file. -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8"><TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1600000000" LAST_MODIFIED="0" PERSONAL_TOOLBAR_FOLDER="true">書籤列</H3>
    <DL><p>
        <DT><A HREF="https://a.com/?x=1&amp;y=2" ADD_DATE="1600000001" ICON="data:image/png;base64,AAA=">A &amp; B 的「筆記」</A>
        <DT><H3>旅行</H3>
        <DL><p>
            <DT><H3>日本/關西</H3>
            <DL><p>
                <DT><A HREF="https://kyoto.example/" ADD_DATE="1600000002" TAGS="京都,秋天">京都</A>
                <DD>紅葉的時間表
            </DL><p>
            <DT><A HREF="https://trip.example/">行程</A>
        </DL><p>
    </DL><p>
    <DT><H3>其他書籤</H3>
    <DL><p>
        <DT><A HREF="javascript:void(0)">小程式</A>
        <DT><A HREF="chrome://settings">設定</A>
        <DT><A HREF="https://z.example/">最後</A>
    </DL><p>
</DL><p>`;
test('瀏覽器的書籤檔：巢狀資料夾、標籤、備註、時間；不是網頁的不收', () => {
  const r = readBookmarks(CHROME); assert.equal(r.kind, 'browser'); assert.equal(r.bad, 2); assert.deepEqual(r.items.map((b) => [b.title, b.folder]), [['A & B 的「筆記」', ''], ['京都', '旅行/日本／關西'], ['行程', '旅行'], ['最後', '']]);
  assert.equal(r.items[0].url, 'https://a.com/?x=1&y=2'); assert.deepEqual(r.items[1].tags, ['京都', '秋天']); assert.equal(r.items[1].desc, '紅葉的時間表'); assert.equal(r.items[1].savedAt, '2020-09-13T12:26:42.000Z');
});
test('Safari 的閱讀列表變成稍後讀', () => { const r = readBookmarks('<DL><p><DT><H3 FOLDED id="com.apple.ReadingList">Reading List</H3><DL><p><DT><A HREF="https://a.com/1">一</A></DL><p><DT><A HREF="https://a.com/2">二</A></DL>'); assert.deepEqual(r.items.map((b) => [b.later, b.folder]), [[true, ''], [false, '']]); });
test('Pocket 的 HTML 與 CSV：沒讀的是稍後讀，封存的是讀過', () => {
  const h = readBookmarks('<!DOCTYPE html><html><head><title>Pocket Export</title></head><body><h1>Unread</h1><ul><li><a href="https://a.com/1" time_added="1600000000" tags="x,y">一</a></li></ul><h1>Read Archive</h1><ul><li><a href="https://a.com/2" time_added="1600000000" tags="">二</a></li></ul></body></html>'); assert.equal(h.kind, 'pocket'); assert.deepEqual(h.items.map((b) => [b.later, !!b.readAt, b.tags.length]), [[true, false, 2], [false, true, 0]]);
  const c = readBookmarks('title,url,time_added,tags,status\n"逗號, 在標題裡",https://a.com/1,1600000000,x|y,unread\nB,https://a.com/2,1600000000,,archive\n壞的,not a url,1,,unread\n'); assert.equal(c.kind, 'pocket'); assert.equal(c.bad, 1); assert.deepEqual(c.items.map((b) => [b.title, b.tags.join(), b.later]), [['逗號, 在標題裡', 'x,y', true], ['B', '', false]]);
});
test('Raindrop、Instapaper、自己做的中文表格', () => {
  const r = readBookmarks('id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite\n1,標題,"我的\n備註",摘要,https://a.com/1,設計 / 字體,"字, 排版",2024-05-01T08:00:00.000Z,,,true\n2,B,,,https://a.com/2,Unsorted,,2024-05-01T08:00:00.000Z,,,false'); assert.equal(r.kind, 'raindrop'); assert.deepEqual([r.items[0].folder, r.items[0].desc, r.items[0].tags.join(), r.items[0].pinned, r.items[1].folder], ['設計/字體', '我的\n備註', '字,排版', true, '']);
  const i = readBookmarks('URL,Title,Selection,Folder,Timestamp\nhttps://a.com/1,一,,Unread,1600000000\nhttps://a.com/2,二,畫起來的,食譜,1600000000'); assert.equal(i.kind, 'instapaper'); assert.deepEqual(i.items.map((b) => [b.folder, b.later, b.desc]), [['', true, ''], ['食譜', false, '畫起來的']]);
  assert.deepEqual(readBookmarks('名稱,網址,資料夾,標籤\n一,https://a.com/1,工作,甲、乙').items[0].folder, '工作');
});
test('Firefox 的 JSON 備份、一串網址、完全不是書籤的檔案', () => {
  const j = readBookmarks(JSON.stringify({ title: '', children: [{ title: 'menu', children: [{ title: '一', uri: 'https://a.com/1', dateAdded: 1600000000000000 }, { title: '查', uri: 'place:sort=8' }] }] })); assert.equal(j.items.length, 1); assert.equal(j.items[0].savedAt, '2020-09-13T12:26:40.000Z'); assert.equal(j.bad, 1);
  assert.equal(readBookmarks('一 https://a.com/1\n二 https://a.com/2').items.length, 2); assert.equal(readBookmarks('只是一段文字，沒有網址').items.length, 0); assert.equal(readBookmarks('').items.length, 0); assert.equal(readBookmarks('<a href="https://a.com').items.length, 0);
});
test('匯出再匯入一模一樣，奇怪的字不會壞掉', () => {
  const list = [{ title: '<b>"A" & B</b>', url: 'https://a.com/?x=1&y=2', folder: '工作/專案', tags: ['一', '二'], desc: '=HYPERLINK("x")', savedAt: '2024-05-01T08:00:00.000Z', pinned: true }, { title: '普通', url: 'https://b.com/x_(y)', folder: '', tags: [], desc: '', savedAt: '2024-05-02T08:00:00.000Z' }], key = (b) => [b.title, b.url, b.folder, b.tags.join()];
  const back = readBookmarks(toNetscape(list)).items; assert.deepEqual(back.map(key), list.map(key)); assert.equal(back[0].savedAt, list[0].savedAt); const csv = toCsv(list); assert.deepEqual(readBookmarks(csv).items.map(key), list.map(key)); assert.ok(!/(^|,)"?=HYPERLINK/.test(csv), 'CSV 不能變成算式'); assert.match(toMarkdown(list), /## 工作 › 專案[\s\S]*x=1&y=2/); assert.match(toMarkdown(list), /x_%28y%29/);
});
test('五千個書籤一秒內讀完', () => { const big = '<DL><p>' + Array.from({ length: 5000 }, (_, i) => `<DT><A HREF="https://a.com/${i}" ADD_DATE="1600000000" ICON="data:image/png;base64,${'A'.repeat(400)}">第 ${i} 個</A>`).join('\n') + '</DL>', t = Date.now(); assert.equal(readBookmarks(big).items.length, 5000); assert.ok(Date.now() - t < 1000); });
test('時間的各種寫法', () => { assert.equal(toIso('1600000000'), '2020-09-13T12:26:40.000Z'); assert.equal(toIso(1600000000000), '2020-09-13T12:26:40.000Z'); assert.equal(toIso('0'), ''); assert.equal(toIso('不是時間'), ''); });
