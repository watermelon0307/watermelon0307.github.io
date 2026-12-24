// 讀 QR 與條碼：檔案、畫布、像素、反白、歪的、一張好幾個都要讀得到。測試用的瀏覽器沒有內建的，走的是自己放的解碼器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('讀 QR 與條碼', { timeout: 200000 }, () =>
  withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/index.html#/scan' });
    const r = await page.evaluate(async () => {
      const { readCodes } = await import('/chizu/ocr/codes.mjs'),
        { qrCells } = await import('/chizu/modules/toolbox/logic/qr.mjs'),
        out = { native: typeof BarcodeDetector };
      const paint = async (g, text, x, y, size, ink = '#111') => {
        const rows = await qrCells(text),
          n = rows.length,
          k = size / n;
        g.fillStyle = ink;
        for (let r = 0; r < n; r++)
          for (let c = 0; c < n; c++) if (rows[r][c]) g.fillRect(x + c * k, y + r * k, k + 0.5, k + 0.5);
      };
      const board = (w, h, bg = '#fff') => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        return [c, g];
      };
      const texts = async (s) => (await readCodes(s)).map((x) => x.text);
      {
        const [c, g] = board(500, 500);
        await paint(g, 'https://example.com/喝茶?a=1', 90, 90, 300);
        out.canvas = await readCodes(c);
        out.blob = await texts(await new Promise((ok) => c.toBlob(ok)));
        out.data = await texts(g.getImageData(0, 0, 500, 500));
      }
      {
        const [c, g] = board(500, 500, '#222');
        await paint(g, 'dark-mode', 100, 100, 300, '#fff');
        out.dark = await texts(c);
      }
      {
        const [c, g] = board(800, 800);
        g.translate(400, 400);
        g.rotate(0.4);
        await paint(g, 'WIFI:T:WPA;S:home;P:12345678;;', -160, -160, 320);
        out.turned = await texts(c);
      }
      {
        const [c, g] = board(1200, 600);
        await paint(g, 'first', 80, 120, 300);
        await paint(g, 'second', 760, 160, 300);
        out.two = (await texts(c)).sort();
      }
      {
        const [c, g] = board(2600, 1900);
        await paint(g, 'small in a big photo', 1900, 1300, 260);
        out.small = await texts(c);
      }
      {
        const L = [
            '0001101',
            '0011001',
            '0010011',
            '0111101',
            '0100011',
            '0110001',
            '0101111',
            '0111011',
            '0110111',
            '0001011',
          ],
          G = L.map((s) =>
            [...s]
              .reverse()
              .map((b) => (b === '1' ? '0' : '1'))
              .join(''),
          ),
          P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
        const code = '4710088432193',
          d = [...code].map(Number);
        let bits = '101';
        d.slice(1, 7).forEach((v, i) => {
          bits += (P[d[0]][i] === 'L' ? L : G)[v];
        });
        bits += '01010';
        d.slice(7).forEach((v) => {
          bits += [...L[v]].map((b) => (b === '1' ? '0' : '1')).join('');
        });
        bits += '101';
        const [c, g] = board(700, 300);
        g.fillStyle = '#111';
        [...bits].forEach((b, i) => {
          if (b === '1') g.fillRect(100 + i * 5, 40, 5, 200);
        });
        out.ean = await readCodes(c);
      }
      {
        const [c, g] = board(600, 400);
        g.fillStyle = '#333';
        g.font = '40px sans-serif';
        g.fillText('這裡沒有條碼', 100, 200);
        out.none = await texts(c);
      }
      return out;
    });
    assert.equal(r.canvas[0].text, 'https://example.com/喝茶?a=1');
    assert.equal(r.canvas[0].format, 'qr_code');
    assert.ok(
      Math.abs(r.canvas[0].box.x - 90) < 14 && Math.abs(r.canvas[0].box.w - 300) < 24,
      JSON.stringify(r.canvas[0].box),
    );
    assert.deepEqual([r.blob, r.data], [[r.canvas[0].text], [r.canvas[0].text]]);
    assert.deepEqual(r.dark, ['dark-mode']);
    assert.deepEqual(r.turned, ['WIFI:T:WPA;S:home;P:12345678;;']);
    assert.deepEqual(r.two, ['first', 'second']);
    assert.deepEqual(r.small, ['small in a big photo']);
    assert.equal(r.ean[0].text, '4710088432193');
    assert.equal(r.ean[0].format, 'ean_13');
    assert.deepEqual(r.none, []);
    assert.deepEqual(page.errors, []);
  }),
);
