// 讀圖的排版規則：不開瀏覽器，直接在 Node 裡用同一顆辨識核心讀幾張小圖。
// 圖在 ocr/ 底下（灰階 PNG，用文泉驛正黑畫的），每一張守一種曾經讀錯的排法。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync, inflateSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const V = fileURLToPath(new URL('../../chizu/vendor/tesseract/', import.meta.url)), at = (n) => new URL(`./ocr/${n}.png`, import.meta.url);
// 辨識核心是給瀏覽器和 worker 用的寫法，在 Node 裡要先給它 require 和 __dirname
globalThis.require = createRequire(V); globalThis.__dirname = V;

/** 8 位元灰階、沒有交錯的 PNG → { w, h, data } */
function gray(name) {
  const b = readFileSync(at(name)), w = b.readUInt32BE(16), h = b.readUInt32BE(20), parts = [];
  assert.deepEqual([b[24], b[25], b[28]], [8, 0, 0], `${name}.png 要是 8 位元灰階、不交錯`);
  for (let p = 8; p < b.length; p += 12 + b.readUInt32BE(p)) if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + b.readUInt32BE(p)));
  const raw = inflateSync(Buffer.concat(parts)), data = new Uint8Array(w * h), paeth = (a, c, d) => { const p = a + c - d, pa = Math.abs(p - a), pb = Math.abs(p - c), pc = Math.abs(p - d); return pa <= pb && pa <= pc ? a : pb <= pc ? c : d; };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)], o = y * w;
    for (let x = 0; x < w; x++) {
      const left = x ? data[o + x - 1] : 0, up = y ? data[o - w + x] : 0, ul = x && y ? data[o - w + x - 1] : 0, v = raw[y * (w + 1) + 1 + x];
      data[o + x] = (v + (f === 1 ? left : f === 2 ? up : f === 3 ? (left + up) >> 1 : f === 4 ? paeth(left, up, ul) : 0)) & 255;
    }
  }
  return { w, h, data };
}

let ready;
const reader = () => (ready ||= (async () => {
  const { Reader } = await import('../../chizu/ocr/engine.mjs'), mod = await import(V + 'core-lstm.mjs');
  const core = await mod.default({ wasmBinary: readFileSync(V + 'core-lstm.wasm'), TesseractProgress() {}, print() {}, printErr() {} });
  const r = new Reader(core, async (l) => new Uint8Array(gunzipSync(readFileSync(V + l + '.gz')))), strip = r.strip.bind(r);
  r.calls = 0; r.strip = (...a) => { r.calls++; return strip(...a); };
  return r;
})());
// 辨識核心自己會往 console 印東西，讀的時候先關掉
async function read(name) { const r = await reader(), { error, warn } = console; console.error = console.warn = () => {}; try { r.calls = 0; const o = await r.read(gray(name), {}); return { lines: o.lines.map((l) => l.text), calls: r.calls }; } finally { Object.assign(console, { error, warn }); } }

test('大標題底下緊貼著一行小字：兩行都要讀到', { timeout: 120000 }, async () => {
  // 細修小字那一列時，切進來的標題下半截很像「上下結構的半個字」，以前會被併進去，整行變亂碼之後丟掉
  assert.deepEqual((await read('tight-title')).lines, ['期末專題成果發表會', '12 月 31 日下午 1 點在圖書館三樓']);
  assert.deepEqual((await read('tight-title-over')).lines, ['畢業成果展', '12/31（四）下午兩點 設計館']);
});
test('上下結構的字排成一行，還是併回同一行', { timeout: 120000 }, async () => {
  assert.deepEqual((await read('stacked')).lines, ['體育', '星星', '體育', '電費　答案', '電費 1200 元']);
});
test('中文頁面上自己一行的一兩個英文字母：排在內文裡的留著，縮在角落的才丟', { timeout: 120000 }, async () => {
  assert.deepEqual((await read('label-xl')).lines, ['商品名稱：羊毛外套', '尺寸', 'XL']);
  assert.deepEqual((await read('answer-b')).lines, ['第一題的答案是哪一個', '請寫在下面的格子裡', '答案', 'B']);
  // 四個角的裁切線（8px 粗、貼著圖邊）：左下那個會被認成很有把握的 L（93），其他幾個被認成 r、1、本。
  // 都在內文的斜對角、又貼著圖的邊，不是字。以前這張留下了「L」「1」「本」：另外幾個角被算進內文，範圍變成整張圖，L 就不算在外面
  assert.deepEqual((await read('corner')).lines, ['今天下午三點在圖書館門口見面', '記得帶學生證和上次借的書', '有事先打電話給我']);
});
test('中文頁面右下、右上角的 OK、姓名縮寫、答案：在斜對角但沒有貼著圖邊，是字，要留著', { timeout: 120000 }, async () => {
  // 以前只要左右、上下都超出內文就丟，不管它離圖邊多遠
  assert.deepEqual((await read('ok-right')).lines, ['資料都整理好放在桌上了', '下午三點前幫我確認一次', '沒問題就回我一聲', 'OK']);
  assert.deepEqual((await read('answer-a')).lines, ['下列哪一個是哺乳類動物', '請把答案寫在右下角', '只能寫一個英文字母', 'A']);
  // 右上角的縮寫排在內文前面還是後面，是分欄的事，這裡只看它有沒有留著
  const top = (await read('initials-top')).lines;
  assert.deepEqual([top.filter((t) => t !== 'JW'), top.filter((t) => t === 'JW')], [['請假單已經收到了', '主管簽名之後會通知你', '有問題再跟我說'], ['JW']]);
});
test('表格：每一格不重複認太多次', { timeout: 120000 }, async () => {
  const r = await read('table');
  assert.deepEqual(r.lines, ['品名　數量　金額　時間', '鉛筆 2B　12 支　100 元　12 月', '膠帶　3 捲　1,280 元　2026 年', '教室　A101 室　30 元　101 號']);
  // 這張 4×4 的表現在認 21 次；同一條切過兩次、沒必要的換語言重認加回來會到 35 次
  assert.ok(r.calls <= 24, `認了 ${r.calls} 次`);
});
