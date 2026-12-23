// 剪藏的純邏輯：網址、貼上一串分頁、畫線找回位置、連結狀態、離線問答、小程式、變動比較。
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanUrl, plainUrl, urlKey, sameUrl, siteOf, urlsIn, onlyUrl, archiveLinks, textLink, letterOf } from '../../chizu/modules/clipper/url.mjs';
import { findQuote, anchor } from '../../chizu/modules/clipper/marks.mjs';
import { stateOf, isBroken } from '../../chizu/modules/clipper/check.mjs';
import { related } from '../../chizu/modules/clipper/answer.mjs';
import { compare } from '../../chizu/modules/clipper/changes.mjs';
import { bookmarklet } from '../../chizu/modules/clipper/bookmarklet.mjs';

test('網址：補 https、擋掉不是網址的、去掉追蹤參數', () => {
  assert.equal(cleanUrl(' example.com/a '), 'https://example.com/a'); assert.equal(cleanUrl('javascript:alert(1)'), ''); assert.equal(cleanUrl('data:text/html,x'), ''); assert.equal(cleanUrl('今天要買牛奶'), ''); assert.equal(cleanUrl('https://a b.com'), '');
  assert.equal(plainUrl('https://a.com/x?utm_source=line&id=3&fbclid=zz'), 'https://a.com/x?id=3'); assert.equal(siteOf('https://news.site.com.tw/a'), 'site.com.tw'); assert.equal(siteOf('https://m.a.co.jp/'), 'a.co.jp');
});
test('同一頁的不同寫法認得出來，不同頁不會混在一起', () => {
  for (const u of ['http://www.example.com/a/', 'https://example.com/a?utm_medium=x#top', 'https://m.example.com/a']) assert.ok(sameUrl('https://example.com/a', u), u);
  assert.ok(!sameUrl('https://example.com/a', 'https://example.com/b')); assert.ok(!sameUrl('https://example.com/?id=1', 'https://example.com/?id=2')); assert.ok(!sameUrl('https://app.com/#/one', 'https://app.com/#/two')); assert.equal(urlKey('https://example.com/?b=2&a=1'), urlKey('https://example.com/?a=1&b=2'));
});
test('貼上一串分頁：標題在前面、在上一行、Markdown 都認得，重複的只留一次', () => {
  const l = urlsIn('京都市 https://a.com/kyoto\n- [嵐山](https://b.com/x_(y))\n清水寺\nhttps://c.com/3\nhttps://a.com/kyoto/\n看這裡：https://d.com/4。'); assert.deepEqual(l.map((x) => x.url), ['https://a.com/kyoto', 'https://b.com/x_(y)', 'https://c.com/3', 'https://d.com/4']); assert.deepEqual(l.slice(0, 3).map((x) => x.title), ['京都市', '嵐山', '清水寺']);
  assert.equal(onlyUrl('https://a.com/1').url, 'https://a.com/1'); assert.equal(onlyUrl('好文章\nhttps://a.com/1').title, '好文章'); assert.equal(onlyUrl('https://a.com/1 https://a.com/2'), null); assert.equal(onlyUrl('寫了一大段\n第二行\n第三行\n第四行 https://a.com/1'), null);
});
test('畫線：內容改過、空白不同、跨段落都找得回來；真的沒有就說沒有', () => {
  const t = '前面多了一句。山上的雨下來之後，不會馬上流走。\n落葉層先把水留住。水走得慢。水走得慢。'; const at = anchor(t, { from: 0, to: 11, text: '山上的雨下來之後，不會' }); assert.equal(t.slice(at.from, at.to), '山上的雨下來之後，不會');
  const two = findQuote(t, '不會馬上流走。落葉層先把'); assert.equal(t.slice(two.from, two.to), '不會馬上流走。\n落葉層先把'); assert.equal(findQuote(t, '從來沒有寫過這一句'), null); assert.equal(findQuote(t, '水走得慢。', t.length).from, t.lastIndexOf('水走得慢。'));
});
test('連結狀態：403、429 不算失效；404 才算', () => { assert.equal(stateOf(404), 'gone'); assert.equal(stateOf(410), 'gone'); assert.equal(stateOf(403), 'closed'); assert.equal(stateOf(429), 'closed'); assert.equal(stateOf(503), 'error'); assert.equal(stateOf(200), 'ok'); assert.ok(isBroken({ state: 'gone' }) && !isBroken({ state: 'closed' }) && !isBroken({ state: 'error' }) && !isBroken(null)); });
test('沒有模型時只找得出有關的句子，沒有關係的問題回空的', async () => {
  const t = '大約三成雨水滲進土裡。\n研究人員量到的平均停留時間是 4.2 年，比過去估計的久。\n泉水不一定可以直接喝，上游如果有農地，肥料會滲下去。'; assert.match((await related(t, '平均停留多久？'))[0].text, /4\.2 年/); assert.match((await related(t, '泉水可以直接喝嗎'))[0].text, /不一定/); assert.deepEqual(await related(t, '太空梭幾點發射'), []);
});
test('備份與原文位置的連結', () => { assert.equal(archiveLinks('https://a.com/x', '2026-03-02').near, 'https://web.archive.org/web/20260302/https://a.com/x'); assert.equal(textLink('https://a.com/x#top', '水走得慢'), 'https://a.com/x#:~:text=' + encodeURIComponent('水走得慢')); assert.match(textLink('https://a.com', 'a-b'), /a%2Db/); assert.equal(textLink('', 'x'), ''); });
test('書籤小程式是一行合法的程式，只認自己打開的視窗', () => { const code = bookmarklet('https://x.test/chizu/'); assert.ok(code.startsWith('javascript:') && !/\n/.test(code)); const src = decodeURIComponent(code.slice(11)); new Function(src); assert.match(src, /e\.source\s*!==\s*w/); assert.match(src, /https:\/\/x\.test/); });
test('網站的字母圖：同一個網站永遠同一個顏色，不需要連線', () => { assert.deepEqual(letterOf('https://www.a.com/1'), letterOf('https://a.com/2')); assert.equal(letterOf('https://a.com', '山邊讀物').letter, '山'); });
test('變動：選單、數字小變不算，指定的字出現才算', async () => {
  assert.equal(await compare('開放時間\n瀏覽 120 次', '開放時間\n瀏覽 121 次'), null); const d = await compare('週六開到五點\n週日休息', '週六開到九點\n週日休息'); assert.deepEqual([d.added, d.removed], [['週六開到九點'], ['週六開到五點']]); assert.equal(await compare('缺貨', '缺貨\n新的公告', { words: ['有貨'] }), null); assert.ok(await compare('目前沒有', '目前有貨', { words: ['有貨'] }));
});
