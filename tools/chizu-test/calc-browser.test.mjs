// 計算引擎在真的瀏覽器裡：XLSX（fflate 走全域）、正規表示式的逾時保護、公式、時區。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('瀏覽器裡能讀寫 XLSX、算公式、擋住跑不完的正規表示式', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/DEV.md' });
    const out = await page.evaluate(async () => {
      const { Book, toXLSX, fromXLSX, fromCSV, toCSV } = await import('/chizu/calc/sheet.mjs');
      const { runRegex, testRegex } = await import('/chizu/calc/regex.mjs');
      const { calculate, FUNCTIONS } = await import('/chizu/calc/formula.mjs');
      const book = new Book({ sheets: [{ name: '帳', cells: { A1: 120, A2: 3, A3: '=A1*A2', A4: '2026-12-24', A5: '=SORT(A1:A2)' } }] }, { now: '2026-12-24T09:00:00+08:00' });
      const bytes = toXLSX(book), back = new Book(fromXLSX(bytes), { now: '2026-12-24T09:00:00+08:00' });
      const csv = fromCSV(new TextEncoder().encode('\ufeff日期,金額\r\n2026/12/24,"1,200"\r\n'), {});
      const began = performance.now(), slow = await runRegex('(a+)+$', '', 'a'.repeat(40) + 'b', { timeout: 300 }), took = performance.now() - began;
      const fine = await runRegex('(\\d+)元', 'g', '50元 80元', { timeout: 3000 });
      return {
        size: bytes.length, isBytes: bytes instanceof Uint8Array, a3: back.sheet(0).value('A3'), a4: back.sheet(0).value('A4'), a6: back.sheet(0).value('A6'), csv: new Book(csv).sheet(0).value('B2'), csvOut: toCSV(back.sheet(0)).length,
        slow: slow.error, took, fine: fine.matches.map((m) => m.groups[0].text), safe: testRegex('(a+)+$', '', 'aaaa').risky, sum: calculate('=SUM(1,2,3)').value, count: FUNCTIONS.length
      };
    });
    assert.ok(out.isBytes && out.size > 1000);
    assert.equal(out.a3, 360);
    assert.equal(out.a4, '2026-12-24');
    assert.equal(out.a6, 120);
    assert.equal(out.csv, 1200);
    assert.ok(out.csvOut > 10);
    assert.match(out.slow, /停下來/);
    assert.ok(out.took < 2500, `逾時保護花了 ${out.took} 毫秒`);
    assert.deepEqual(out.fine, ['50', '80']);
    assert.equal(out.safe, true);
    assert.equal(out.sum, 6);
    assert.ok(out.count >= 150);
    assert.deepEqual(page.errors, []);
  });
});
