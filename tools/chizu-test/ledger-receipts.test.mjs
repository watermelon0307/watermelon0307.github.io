// 收據：電子發票兩個 QR 解得出金額與品項，文字收據抓得到店名、日期、總額。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLeft, isRight, readInvoice } from '../../chizu/modules/receipts/einvoice.mjs';
import { fromText } from '../../chizu/modules/receipts/read.mjs';

const hex = (n) => n.toString(16).toUpperCase().padStart(8, '0');
// 左邊：號碼 10、民國日期 7、隨機碼 4、未稅 8、含稅 8、買方 8、賣方 8、驗證 24，然後是 :自行使用:品項數:總品項數:編碼:品名:數量:單價…
const left = (total, tail) => `AB12345678${'1151223'}1234${hex(Math.round(total / 1.05))}${hex(total)}0000000012345678${'x'.repeat(22)}==:**********:${tail}`;

test('左右兩個 QR 合起來：日期、號碼、總額、全部品項', () => {
  const l = left(250, '3:3:1:方格筆記本:1:85:中性筆:2:45'), r = '**:紙膠帶:1:75', x = readInvoice([r, l]); assert.ok(isLeft(l)); assert.ok(isRight(r));
  assert.deepEqual([x.invoice, x.date, x.total, x.seller], ['AB-12345678', '2026-12-23', 250, '12345678']); assert.deepEqual(x.items.map((i) => [i.name, i.qty, i.price]), [['方格筆記本', 1, 85], ['中性筆', 2, 90], ['紙膠帶', 1, 75]]); assert.ok(x.balanced); assert.equal(x.missing, 0);
});
test('只掃到左邊也有總額，說得出還少幾項；不是發票就不硬讀', () => {
  const x = readInvoice([left(250, '1:3:1:方格筆記本:1:85')]); assert.equal(x.total, 250); assert.equal(x.items.length, 1); assert.equal(x.missing, 2); assert.equal(readInvoice(['https://example.com/abc']), null); assert.equal(readInvoice(['**:只有右邊:1:20']), null);
});
test('一般收據的文字：店名、日期、總額、品項', async () => {
  const x = await fromText('巷口早餐店\n2026/12/20 08:12\n蛋餅 35\n大冰奶 40\n總計 75\n現金 100\n找零 25'); assert.equal(x.total, 75); assert.equal(x.date, '2026-12-20'); assert.match(x.shop, /巷口早餐店/); assert.equal(x.items.length, 2);
});
