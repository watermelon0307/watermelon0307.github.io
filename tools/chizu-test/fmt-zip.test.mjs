// 壓縮檔與檔案內容的辨認：中文檔名、別的軟體壓的檔、壞掉的檔、各種文字編碼、圖片種類與大小
import test from 'node:test';
import assert from 'node:assert/strict';
import { zip, unzip, listZip, toText, toBytes, safePath, crc32, ZipError } from '../../chizu/fmt/zip.mjs';
import { extOf, mediaKind, mimeOf, fileName, sniffImage, extOfMime, imageSize } from '../../chizu/fmt/media.mjs';

const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64')), hex = (s) => new Uint8Array(Buffer.from(s, 'hex'));

test('包起來再解開：中文檔名、表情符號、空檔、空資料夾、位元組都一樣', () => {
  const files = { '筆記/微積分 😀.md': '# 你好\n'.repeat(1000), '圖/a.png': new Uint8Array([1, 2, 3]), '空.txt': '', '空資料夾/': '', '/開頭斜線.txt': 'a', '反\\斜線.txt': 'b', big: { data: 'x'.repeat(9999), level: 0 } };
  const z = zip(files, { now: '2026-12-24T15:00:00' }), out = unzip(z), list = listZip(z);
  assert.deepEqual(Object.keys(out), ['筆記/微積分 😀.md', '圖/a.png', '空.txt', '空資料夾/', '開頭斜線.txt', '反/斜線.txt', 'big']);
  assert.equal(toText(out['筆記/微積分 😀.md']), files['筆記/微積分 😀.md']); assert.deepEqual([...out['圖/a.png']], [1, 2, 3]); assert.equal(out['空.txt'].length, 0); assert.equal(out.big.length, 9999);
  assert.ok(z.length < 13000 && z.length > 10000, '文字有壓縮，指定不壓的沒有'); assert.equal(list.find((e) => e.name === '空資料夾/').dir, true); assert.equal(list[0].mtime, new Date('2026-12-24T15:00:00').getTime());
  assert.equal(listZip(zip({ a: '1' }))[0].mtime, undefined, '沒給時間就是沒有日期'); assert.deepEqual(zip({ a: '1' }), zip({ a: '1' }), '同樣的內容包出來一樣'); assert.deepEqual(unzip(zip({})), {});
  assert.equal(crc32(toBytes('123456789')), 0xCBF43926); assert.throws(() => zip({ a: 5 }), /文字或位元組/);
});

// 把檔名換成指定的位元組，並拿掉「檔名是 UTF-8」的記號：等於舊軟體壓的檔
function legacyZip(name) {
  const z = zip({ ['X'.repeat(name.length)]: '內容' });
  for (let i = 0; i + name.length <= z.length; i++) if (z.subarray(i, i + name.length).every((c) => c === 88)) z.set(name, i);
  return z;
}
test('檔名沒標編碼：Windows 的 Big5、GBK、日文、舊 Mac 的 UTF-8 都猜得對', () => {
  for (const [bytes, want] of [[hex('b14dc344b3f8a7692fb2c4a440b3b920bafcbdd72e747874'), '專題報告/第一章 緒論.txt'], [hex('d7a8cce2b1a8b8e62fb5dad2bbd5c220d0f7c2db2e747874'), '专题报告/第一章 绪论.txt'], [hex('838c837c815b83672f82cd82b682df82c92e747874'), 'レポート/はじめに.txt'], [toBytes('報告/第一章.txt'), '報告/第一章.txt']]) assert.deepEqual(Object.entries(unzip(legacyZip(bytes))).map(([k, v]) => [k, toText(v)]), [[want, '內容']]);
});

test('別的程式壓的檔：串流寫法、zip64、前面多了東西、有註解；路徑跑不出去', () => {
  const stream = b64('UEsDBC0ACAgAAAF4mF0AAAAA//////////8KABQA5Liy5rWBLnR4dAEAEAAAAAAAAAAAAAAAAAAAAAAA5YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a655YWn5a65UEsHCCy1KLt4AAAAAAAAAHgAAAAAAAAAUEsBAi0DLQAICAAAAXiYXSy1KLt4AAAAeAAAAAoAAAAAAAAAAAAAAIABAAAAAOS4sua1gS50eHRQSwUGAAAAAAEAAQA4AAAAzAAAAAAA');
  assert.equal(toText(unzip(stream)['串流.txt']), '內容'.repeat(20)); assert.equal(listZip(stream)[0].mtime, new Date(2026, 11, 24, 15, 0, 2).getTime());
  assert.equal(toText(unzip(b64('IyEvYmluL3NoClBLAwQUAAAAAAAAACEAgxbcjAEAAAABAAAABQAAAGEudHh0eFBLAQIUAxQAAAAAAAAAIQCDFtyMAQAAAAEAAAAFAAAAAAAAAAAAAACAAQAAAABhLnR4dFBLBQYAAAAAAQABADMAAAAkAAAABgDoqLvop6M='))['a.txt']), 'x');
  const evil = b64('UEsDBBQAAAAAAAAAIQCDFtyMAQAAAAEAAAAQAAAALi4vLi4vZXRjL3Bhc3N3ZHhQSwMEFAAAAAAAAAAhABUm2/sBAAAAAQAAAAwAAABDOlx3aW5cYS50eHR5UEsDBBQAAAAAAAAAIQCvd9JiAQAAAAEAAAAIAAAAL2Ficy50eHR6UEsDBBQAAAgAAAAAIQASC2McAQAAAAEAAAARAAAAY2FmZcyBL+OBi+OCmS50eHR3UEsBAhQDFAAAAAAAAAAhAIMW3IwBAAAAAQAAABAAAAAAAAAAAAAAAIABAAAAAC4uLy4uL2V0Yy9wYXNzd2RQSwECFAMUAAAAAAAAACEAFSbb+wEAAAABAAAADAAAAAAAAAAAAAAAgAEvAAAAQzpcd2luXGEudHh0UEsBAhQDFAAAAAAAAAAhAK930mIBAAAAAQAAAAgAAAAAAAAAAAAAAIABWgAAAC9hYnMudHh0UEsBAhQDFAAACAAAAAAhABILYxwBAAAAAQAAABEAAAAAAAAAAAAAAIABgQAAAGNhZmXMgS/jgYvjgpkudHh0UEsFBgAAAAAEAAQA7QAAALEAAAAAAA==');
  assert.deepEqual(Object.keys(unzip(evil)), ['etc/passwd', 'win/a.txt', 'abs.txt', 'café/が.txt']);
  assert.equal(safePath('a/./b/../c//d/'), 'a/c/d/'); assert.equal(safePath('../..'), ''); const odd = unzip(zip({ ['__proto__']: 'x', constructor: 'y' })); assert.equal(Object.getPrototypeOf(odd), Object.prototype); assert.equal(toText(odd.constructor), 'y');
});

test('壞掉的檔：說得出哪裡不對，也可以跳過壞的那一個', () => {
  const z = zip({ 'a.txt': 'hello world '.repeat(50), 'b.txt': '好的' }), says = (bytes, re, opts) => assert.throws(() => unzip(bytes, opts), (e) => e instanceof ZipError && re.test(e.message));
  says(new Uint8Array(5), /不是 ZIP/); says(toBytes('<html>找不到</html>'.repeat(9)), /不是 ZIP/); says(z.slice(0, z.length - 30), /不完整/); says(z, /超過 0 MB/, { maxBytes: 10 });
  const flip = (at, v) => { const c = z.slice(); c[at] = v ?? c[at] ^ 0xFF; return c; }, dir = z.length - 22 - (new DataView(z.buffer, z.byteOffset).getUint32(z.length - 10, true));
  says(flip(45), /「a\.txt」/); says(flip(dir), /目錄壞了/); says(flip(dir + 8, 1), /密碼/);
  says(b64('UEsDBC4AAAAMAAAAIQADimKsJwAAADIAAAAFAAAAYS50eHRCWmg5MUFZJlNZkAJFogAAAhCAAAEAQCAAIQCCCxdyRThQkJACRaJQSwECLgMuAAAADAAAACEAA4pirCcAAAAyAAAABQAAAAAAAAAAAAAAgAEAAAAAYS50eHRQSwUGAAAAAAEAAQAzAAAASgAAAAAA'), /壓縮方式不支援/);
  const errors = [], rest = unzip(flip(45), { onError: (m, name) => errors.push([name, m]) }); assert.deepEqual(Object.keys(rest), ['b.txt']); assert.equal(errors[0][0], 'a.txt');
  assert.deepEqual(Object.keys(unzip(flip(45), { filter: (e) => e.name === 'b.txt' })), ['b.txt'], '不要的不會去解');
});

test('文字檔的編碼：UTF-8、UTF-16、Big5、GBK、日文都讀得出來', () => {
  assert.equal(toText(toBytes('\uFEFF有開頭記號')), '有開頭記號'); assert.equal(toText('已經是文字'), '已經是文字'); assert.equal(toText(new Uint8Array()), '');
  for (const [bytes, want] of [['ab42a455a446a440bee3a95da141abd1a466aababf4fc1d9ab47b5dba143', '雨下了一整夜，巷口的燈還亮著。'], ['d3eacfc2c1cbd2bbd5fbd2b9a3accfefbfdab5c4b5c6bbb9c1c1d7c5a1a3', '雨下了一整夜，巷口的灯还亮着。'], ['8da193fa82cd82c682c482e08aa682a282c582b782cb8142', '今日はとても寒いですね。'], ['fffe2d4e87652000610062006300', '中文 abc'], ['feff4e2d65870020006100620063', '中文 abc'], ['2d4e87652000610062006300', '中文 abc'], ['4e2d65870020006100620063', '中文 abc']]) assert.equal(toText(hex(bytes)), want);
  const cut = toBytes('很長的一份中文文字，'.repeat(50)).slice(0, -1); assert.ok(toText(cut).startsWith('很長的一份中文文字，'), '最後一個字被切斷，前面照樣是 UTF-8');
});

const IMAGES = {
  'image/png': ['iVBORw0KGgoAAAANSUhEUgAAACUAAAAVCAIAAABOhrD5AAAAJ0lEQVR42mM8oWHDQEfAxEBfMGrfqH2j9o3aN2rfqH2j9o3aRykAAI05AVYiX9gTAAAAAElFTkSuQmCC'],
  'image/jpeg': ['/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAKBueIx4ZKCMgoy0qqC+8P//8Nzc8P//////////////////////////////////////////////////////////wAALCAAVACUBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAAAAA//Z', '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAKBueIx4ZKCMgoy0qqC+8P//8Nzc8P//////////////////////////////////////////////////////////wgALCAAVACUBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAAAAEAAf/EABQQAQAAAAAAAAAAAAAAAAAAADD/2gAIAQEAAQUCf//Z'],
  'image/gif': ['R0lGODdhJQAVAIEAAMgoPAAAAAAAAAAAACwAAAAAJQAVAEAILwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqRJkgEBADs='],
  'image/bmp': ['Qk3mAAAAAAAAAD4AAAAoAAAAJQAAABUAAAABAAEAAAAAAKgAAADEDgAAxA4AAAIAAAACAAAAAAAAAP///wAAAAAAAAAAAAAA'],
  'image/webp': ['UklGRjwAAABXRUJQVlA4IDAAAADwAgCdASolABUAP83m7XA/uDIrJWgD8DmJZwAAKUNt8AD+y7e9X/522i0u0AAAAAA=', 'UklGRh4AAABXRUJQVlA4TBEAAAAvJAAFAAdQlCKXp/+BiOh/AAA=']
};
test('圖片：看內容認種類、讀長寬，直拍的照片會把長寬對調', () => {
  for (const [mime, list] of Object.entries(IMAGES)) for (const s of list) { assert.equal(sniffImage(b64(s)), mime); assert.deepEqual(imageSize(b64(s)), { w: 37, h: 21 }, mime); }
  assert.deepEqual(imageSize(b64('UklGRl4AAABXRUJQVlA4WAoAAAAQAAAAKwEAAQAAQUxQSAoAAAABB1CyiAhERP8DVlA4IC4AAACwAwCdASosAQIAP83m8HI/uDMsIagD8DmJaQAADHThw4cOHDhugAD+6WMoAAAA')), { w: 300, h: 2 });
  const exif = (n) => b64('/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAA?AAAAAAAD/2wBDAKBueIx4ZKCMgoy0qqC+8P//8Nzc8P//////////////////////////////////////////////////////////wAALCAAVACUBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAAAAA//Z'.replace('?', n));          // 方向記號：Y＝轉 90 度、M＝上下顛倒
  assert.deepEqual(imageSize(exif('Y')), { w: 21, h: 37 }); assert.deepEqual(imageSize(exif('M')), { w: 37, h: 21 });
  const svg = (s) => imageSize(toBytes(s)); assert.deepEqual(svg('<?xml version="1.0"?><svg width="40px" height="20" viewBox="0 0 1 1"/>'), { w: 40, h: 20 }); assert.deepEqual(svg('<svg viewBox="0 0 64 32.4">'), { w: 64, h: 32 }); assert.equal(svg('<svg><rect/></svg>'), null);
  assert.equal(sniffImage(b64('AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYx')), 'image/avif'); for (const bad of [new Uint8Array(), toBytes('一段文字而已，不是圖片'), new Uint8Array(400), b64(IMAGES['image/jpeg'][0]).slice(0, 60)]) assert.equal(imageSize(bad), null);
});

test('檔名：副檔名、種類、網址裡的檔名', () => {
  assert.equal(extOf('報告.v2.PDF'), 'pdf'); assert.equal(extOf('https://a.com/b.png?x=1.jpg#c'), 'png'); assert.equal(extOf('C#筆記'), ''); assert.equal(extOf('.gitignore'), ''); assert.equal(extOf('資料夾.d/檔名'), '');
  assert.deepEqual(['a.png', 'a.m4a', 'a.mov', 'a.pdf', '第 1.5 章', '筆記'].map(mediaKind), ['image', 'audio', 'video', 'file', null, null]); assert.equal(mimeOf('a.docx').includes('wordprocessingml'), true); assert.equal(mimeOf('a.xyz'), 'application/octet-stream');
  assert.equal(fileName('https://a.com/x/%E5%9C%96.png?v=2'), '圖.png'); assert.equal(fileName('附件/100%.png'), '100%.png'); assert.equal(fileName('a\\b\\c.txt'), 'c.txt'); assert.equal(extOfMime('image/jpeg; q=1'), 'jpg'); assert.equal(extOfMime('audio/mpeg'), 'mp3'); assert.equal(extOfMime('x/y'), 'bin');
});
