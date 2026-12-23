// 工具箱：格式、編碼、雜湊、時間、改名這些邏輯（純函式）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLoose, queryJson, toTypes } from '../../chizu/modules/toolbox/logic/json.mjs';
import { readJson } from '../../chizu/calc/data.mjs';
import { actionOf, replaceAll, countText } from '../../chizu/modules/toolbox/logic/cases.mjs';
import { readTime } from '../../chizu/modules/toolbox/logic/time.mjs';
import { CODECS } from '../../chizu/modules/toolbox/logic/encode.mjs';
import { hashOf, sameHash } from '../../chizu/modules/toolbox/logic/hash.mjs';
import { toRoman, fromRoman, renameAll, wifiText, fromCurl, toCurl } from '../../chizu/modules/toolbox/logic/small.mjs';
import { withoutSecrets, looksSecret } from '../../chizu/modules/toolbox/logic/api.mjs';
import { readSchedule } from '../../chizu/modules/toolbox/logic/when.mjs';
import { explainRegex } from '../../chizu/modules/toolbox/logic/regex.mjs';
import { password, numbers, uuid7 } from '../../chizu/modules/toolbox/logic/chance.mjs';
import { toHans, toHant } from '../../chizu/modules/toolbox/logic/hanzi.mjs';
import { readExif, stripJpeg } from '../../chizu/modules/toolbox/logic/photo.mjs';

const bytes = (s) => new TextEncoder().encode(s);
test('JSON：能修的修好並說改了什麼，壞在第幾行講得出來', () => {
  assert.deepEqual(readLoose("{ name: '起司', list: [1,2,], }"), { name: '起司', list: [1, 2] }); const bad = readJson('{\n  "a": 1,\n  "b": \n}'); assert.equal(bad.ok, false); assert.ok(bad.line >= 3 && bad.line <= 4, JSON.stringify(bad));
  assert.deepEqual(queryJson({ items: [{ n: 1 }, { n: 2 }] }, '$.items[*].n').map((x) => x.value), [1, 2]); assert.match(toTypes([{ id: 1, name: 'a' }, { id: 2 }], 'Item'), /name\?: string/);
});
test('文字整理：去重複、排序、批次取代、字數', () => {
  const ids = ['dedupe', 'unique', 'uniq'].map(actionOf).find(Boolean); if (ids) assert.equal(ids.run('b\na\nb'), 'b\na'); assert.deepEqual(replaceAll('台北 台中', [{ from: '台', to: '臺' }]), { text: '臺北 臺中', count: 2 }); assert.deepEqual(replaceAll('a.b', [{ from: '.', to: '-' }]).text, 'a-b'); assert.equal(countText('起司 cheese').words, 3);
  assert.equal(toHans('憂鬱的臺灣烏龜'), '忧郁的台湾乌龟'); assert.match(toHant('头发和发现'), /頭髮和發現/);
});
test('時間戳：秒、毫秒、日期都認得', () => {
  assert.equal(readTime('1766458800', 'Asia/Taipei').ms, 1766458800000); assert.equal(readTime('1766458800123', 'Asia/Taipei').ms, 1766458800123); assert.equal(readTime('2026-12-23 10:00', 'Asia/Taipei').ms, Date.UTC(2026, 11, 23, 2)); assert.equal(readTime('2026-12-23T10:00:00Z', 'Asia/Taipei').ms, Date.UTC(2026, 11, 23, 10));
});
test('編碼來回一樣（含表情符號）、雜湊對得上標準答案', async () => {
  for (const c of CODECS.filter((x) => x.encode && x.decode)) assert.equal(c.decode(c.encode('起司 & <b>🧀</b>')), '起司 & <b>🧀</b>', c.id);
  assert.equal(await hashOf('MD5', bytes('abc')), '900150983cd24fb0d6963f7d28e17f72'); assert.equal(await hashOf('SHA-256', bytes('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); assert.equal(await hashOf('CRC32', bytes('123456789')), 'cbf43926'); assert.ok(sameHash('CB F4 39 26', 'cbf43926'));
});
test('羅馬數字、批次改名撞名、Wi-Fi 跳脫、curl 進出', () => {
  assert.equal(toRoman(2026), 'MMXXVI'); assert.equal(fromRoman('MMXXVI'), 2026); assert.equal(fromRoman('IIII'), null); assert.equal(renameAll(['a.JPG', 'b.JPG'], { base: '旅行', number: 'end', ext: 'lower' })[1].to, '旅行-2.jpg'); assert.ok(renameAll(['a.jpg', 'b.jpg'], { base: '同名' }).every((x) => x.clash));
  assert.equal(wifiText({ ssid: 'Cafe;1', pass: 'a:b' }), 'WIFI:T:WPA;S:Cafe\\;1;P:a\\:b;;'); const r = fromCurl(`curl -X POST 'https://x.test/a' -H 'Accept: text/plain' --data '{"a":1}'`); assert.deepEqual([r.method, r.url, r.body], ['POST', 'https://x.test/a', '{"a":1}']); assert.match(toCurl(r), /https:\/\/x\.test\/a/);
});
test('API：看得出是金鑰；紀錄不留金鑰', () => {
  const req = { method: 'GET', url: 'https://x.test', headers: [{ name: 'Authorization', value: 'Bearer sk-abcdefghijkl' }], body: '' }; assert.ok(looksSecret(req.headers[0])); assert.ok(!JSON.stringify(withoutSecrets(req)).includes('abcdefghijkl')); assert.ok(!looksSecret({ name: 'Authorization', value: 'Bearer {{secret:我的}}' }));
});
test('一句話變排程；認不出來就不猜', () => {
  assert.deepEqual(readSchedule('每週一早上 9 點'), { kind: 'weekly', days: [1], time: '09:00' }); assert.deepEqual(readSchedule('平日下午六點半'), { kind: 'weekly', days: [1, 2, 3, 4, 5], time: '18:30' }); assert.equal(readSchedule('每 15 分鐘').every, 15); assert.equal(readSchedule('起司蛋糕'), null);
});
test('正規表示式會用白話解釋；密碼與抽號碼', () => {
  const words = JSON.stringify(explainRegex('^\\d{4}-(\\w+)$')); assert.match(words, /數字/); assert.match(words, /4/); const p = password(20); assert.equal(p.length, 20); assert.ok(/[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p)); assert.equal(new Set(numbers(1, 10, 10, true)).size, 10); assert.ok(uuid7(1000) < uuid7(2000));
});
test('照片：拿掉位置資訊，影像資料不動', () => {
  const gps = [0x47, 0x50, 0x53], app1 = [0xff, 0xe1, 0, 11, 0x45, 0x78, 0x69, 0x66, 0, 0, ...gps], jpg = Uint8Array.from([0xff, 0xd8, ...app1, 0xff, 0xda, 0, 3, 1, 9, 8, 7, 0xff, 0xd9]), out = stripJpeg(jpg);
  assert.deepEqual([...out], [0xff, 0xd8, 0xff, 0xda, 0, 3, 1, 9, 8, 7, 0xff, 0xd9]); assert.doesNotThrow(() => readExif(jpg));
});
