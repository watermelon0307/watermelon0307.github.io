// 錄音筆的計算：音量拉平、跳過安靜、剪完時間怎麼挪、自己寫的 WebM 和 AAC 檔頭。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepPart, leveler, mergeParts, roomFor, roomText, savedBy, skipTo } from '../../chizu/modules/recorder/sound.mjs';
import { adtsFile, sizeFor, webmFile, FORMATS } from '../../chizu/modules/recorder/encode.mjs';
import { openMkv } from '../../chizu/modules/media/engine/mkv.mjs';

const RATE = 16000, tone = (sec, amp) => Float32Array.from({ length: Math.round(sec * RATE) }, (_, i) => amp * Math.sin((2 * Math.PI * 220 * i) / RATE)), rms = (d, a, b) => { let s = 0; for (let i = Math.floor(a * RATE); i < b * RATE; i++) s += d[i] ** 2; return Math.sqrt(s / ((b - a) * RATE)); };

test('音量拉平：小聲的拉上來、大聲的壓下去，不破音，安靜的地方不放大', () => {
  const hiss = Float32Array.from({ length: 3 * RATE }, (_, i) => 0.001 * Math.sin(i)), d = new Float32Array(12 * RATE); d.set(tone(4, 0.03), 0); d.set(hiss, 4 * RATE); d.set(tone(5, 0.7), 7 * RATE);
  const out = leveler(RATE)(d), quiet = rms(out, 1.5, 3.5), loud = rms(out, 9, 11.5); assert.ok(loud / quiet < 1.6, `大小聲差 ${(loud / quiet).toFixed(2)} 倍`); assert.ok(quiet > rms(d, 1.5, 3.5) * 3); assert.ok(out.reduce((m, x) => Math.max(m, Math.abs(x)), 0) < 1); assert.ok(rms(out, 5.5, 6.2) < 0.004, '底噪沒有跟著變大');
});
test('分成好幾段餵，和一次餵，接縫的音量是連著的', () => { const d = tone(6, 0.04), even = leveler(RATE), a = even(d.slice(0, 3 * RATE)), b = even(d.slice(3 * RATE)); assert.ok(Math.abs(rms(a, 2.5, 2.95) - rms(b, 0.05, 0.5)) < 0.02); });
test('跳過安靜：頭尾留一點，短的停頓不跳', () => {
  const quiet = [[2, 6], [10, 10.6], [20, 30]]; assert.equal(skipTo(quiet, 1), null); assert.equal(skipTo(quiet, 2.1), null); assert.ok(Math.abs(skipTo(quiet, 2.5) - 5.8) < 1e-9); assert.equal(skipTo(quiet, 5.9), null); assert.equal(skipTo(quiet, 10.4), null); assert.ok(Math.abs(skipTo(quiet, 21) - 29.8) < 1e-9); assert.ok(savedBy(quiet) > 12.8);
});
test('還能錄多久：收尾要寫兩次所以算一半；講成人話', () => { assert.equal(roomFor({}), Infinity); const s = roomFor({ used: 0, quota: 1e9 }, 64000); assert.ok(s > 60000 && s < 62000); assert.equal(roomText(30), '空間快滿了'); assert.equal(roomText(1800), '還能錄約 30 分鐘'); assert.equal(roomText(3600 * 2.6), '還能錄約 2.5 小時'); assert.match(roomText(1e6), /100 小時以上/); assert.equal(roomText(Infinity), ''); });
test('剪頭尾：標記和逐字稿跟著挪，剪掉的不留', () => {
  const o = { marks: [{ id: 'a', t: 1 }, { id: 'b', t: 5, text: '重點' }, { id: 'c', t: 30 }], transcript: [{ t: 0, end: 2, text: '一' }, { t: 3, end: 6, text: '二' }, { t: 9, end: 14, text: '三' }, { t: 20, end: 22, text: '四' }], chapters: [{ t: 0, title: '頭' }, { t: 5, title: '中' }] }, k = keepPart(o, 4, 12);
  assert.deepEqual(k.marks, [{ id: 'b', t: 1, text: '重點' }]); assert.deepEqual(k.transcript.map((l) => [l.t, l.end, l.text]), [[0, 2, '二'], [5, 8, '三']]); assert.deepEqual(k.chapters, [{ t: 1, title: '中' }]);
});
test('合併：後面的往後挪，每段開頭留一個標記', () => { const m = mergeParts([{ title: '上午', duration: 10, marks: [{ t: 2, text: 'x' }], transcript: [{ t: 1, end: 2, text: 'a' }] }, { title: '下午', duration: 5, transcript: [{ t: 1, end: 3, text: 'b' }] }]); assert.equal(m.duration, 15); assert.deepEqual(m.marks.map((x) => [x.t, x.text]), [[0, '上午'], [2, 'x'], [10, '下午']]); assert.deepEqual(m.transcript.map((x) => [x.t, x.end]), [[1, 2], [11, 13]]); });
test('自己寫的 WebM 讀得回來：長度、聲音軌、可以跳著播的目錄', async () => {
  const f = webmFile(48000); for (let i = 0; i < 600; i++) f.add(Uint8Array.of(0xf8, i & 255, 1, 2), i * 20); const blob = await f.done(12), m = await openMkv(blob); assert.equal(blob.type, 'audio/webm'); assert.ok(Math.abs(m.seconds - 12) < 0.1, String(m.seconds)); assert.equal(m.tracks[0].type, 'audio'); assert.match(new TextDecoder('latin1').decode(await blob.arrayBuffer()), /\x1c\x53\xbb\x6b/, '有目錄');
});
test('AAC 的檔頭：同步字、取樣率、長度都對', async () => { const f = adtsFile(44100); f.add(new Uint8Array(300)); const b = new Uint8Array(await (await f.done()).arrayBuffer()); assert.equal(b.length, 307); assert.equal(b[0], 0xff); assert.equal(b[1] & 0xf6, 0xf0); assert.equal((b[2] >> 2) & 15, 4); assert.equal(((b[3] & 3) << 11) | (b[4] << 3) | (b[5] >> 5), 307); assert.ok(sizeFor(FORMATS.wav, 60) > 5.7e6); });
