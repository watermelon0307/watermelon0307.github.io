// 讀圖：真的在瀏覽器裡下載核心、開背景工作、認字；離線再讀一次；停得掉。圖是當場畫的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const draw = `window.draw = (w, h, bg, ink, lines, { size = 26, turn = 0, font = "'Noto Sans CJK TC', sans-serif" } = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = ink; g.font = size + 'px ' + font; g.textBaseline = 'top'; g.translate(w / 2, h / 2); g.rotate(turn * Math.PI / 180); g.translate(-w / 2, -h / 2); for (const [t, x, y] of lines) g.fillText(t, x, y); return c; };
window.squash = (s) => s.normalize('NFKC').replace(/\\s+/g, '').replace(/[，。、：；！？「」,.:;!?]/g, '');`;

test('讀圖：淺色、深色、歪的、表格、英文，離線再讀，中途停掉', { timeout: 200000 }, () =>
  withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/index.html#/capture' });
    await page.evaluate(draw);
    const read = (args, opts = {}) =>
      page.evaluate(
        async ([args, opts]) => {
          const m = await import('/chizu/ocr/index.mjs'),
            c = draw(...args),
            t = performance.now(),
            steps = [];
          const r = await m.readText(c, { ...opts, onProgress: (k, s) => steps.push(s) });
          return { ...r, ms: Math.round(performance.now() - t), steps: [...new Set(steps)], plain: squash(r.text) };
        },
        [args, opts],
      );
    // 辨識本來就不會每個字都對：一句裡錯一成以內算過
    const near = (a, b) => {
      let p = Array.from({ length: b.length + 1 }, () => 0);
      for (let i = 1; i <= a.length; i++) {
        const c = [i];
        for (let j = 1; j <= b.length; j++)
          c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        p = c;
      }
      return Math.min(...p);
    };
    const has = (r, ...want) => {
      for (const w of want) assert.ok(near(w, r.plain) <= w.length * 0.1, `「${w}」不在讀到的文字裡：${r.text}`);
    };

    assert.deepEqual(
      await page.evaluate(() => import('/chizu/ocr/index.mjs').then((m) => m.langsReady())),
      [],
      '還沒讀過就不該說準備好了',
    );
    const a = await read([
      900,
      260,
      '#fffdf7',
      '#2b241c',
      [
        ['明天下午三點半開會，請帶筆電。', 40, 40],
        ['報告星期五以前交給王老師', 40, 100],
        ['電話 0912-345-678', 40, 160],
      ],
    ]);
    has(a, '明天下午三點半開會', '星期五以前交給王老師', '0912-345-678');
    assert.equal(a.by, 'local');
    assert.ok(a.steps.includes('準備文字資料'));
    assert.equal(a.lines.length, 3);
    const b = a.lines[1].box;
    assert.ok(
      Math.abs(b.x - 40) < 12 && Math.abs(b.y - 100) < 16 && b.w > 260,
      `位置要對得上原圖：${JSON.stringify(b)}`,
    );
    assert.ok(a.lines[0].confidence > 70);

    has(
      await read([
        900,
        200,
        '#1d1a17',
        '#efe6d8',
        [
          ['深色模式的截圖也要讀得到', 40, 40],
          ['購物清單：牛奶、雞蛋、起司', 40, 100],
        ],
      ]),
      '深色模式的截圖也要讀得到',
      '雞蛋',
    );
    has(
      await read([
        1000,
        420,
        '#ffffff',
        '#333',
        [
          ['照片拍歪了一點點還是要能讀', 180, 150],
          ['每一行都不可以漏掉任何字', 180, 210],
        ],
        { turn: 6 },
      ]),
      '照片拍歪了一點點還是要能讀',
      '每一行都不可以漏掉任何字',
    );
    const en = await read(
      [
        900,
        160,
        '#fff',
        '#222',
        [
          ['The meeting starts at 10:30 in Room 204.', 40, 40],
          ['Please bring your laptop.', 40, 90],
        ],
      ],
      { langs: ['eng'] },
    );
    assert.match(en.text, /meeting starts at 10:30 in Room 204/);

    // 下載過就能離線：斷網、把背景工作關掉重開
    assert.deepEqual((await page.evaluate(() => import('/chizu/ocr/index.mjs').then((m) => m.langsReady()))).sort(), [
      'chi_tra',
      'eng',
    ]);
    const off = await page.evaluate(async () => {
      const names = await caches.open('chizu-ocr').then((c) => c.keys());
      const real = window.fetch;
      window.fetch = () => Promise.reject(new TypeError('離線'));
      try {
        const m = await import('/chizu/ocr/stock.mjs');
        return { n: names.length, size: (await m.model('chi_tra')).length };
      } finally {
        window.fetch = real;
      }
    });
    assert.equal(off.n, 3);
    assert.ok(off.size > 2e6);

    const stop = await page.evaluate(async () => {
      const m = await import('/chizu/ocr/index.mjs'),
        stop = new AbortController(),
        c = draw(
          1400,
          1600,
          '#fff',
          '#222',
          Array.from({ length: 30 }, (_, i) => ['這是很長的一頁文章，讀到一半就按了停止。', 40, 30 + i * 50]),
        );
      const t = performance.now();
      setTimeout(() => stop.abort(), 700);
      try {
        await m.readText(c, { signal: stop.signal });
        return 'done';
      } catch (e) {
        return { name: e.name, ms: performance.now() - t };
      }
    });
    assert.equal(stop.name, 'AbortError');
    assert.ok(stop.ms < 2500, `停止要很快：${stop.ms}`);
    const bad = await page.evaluate(() =>
      import('/chizu/ocr/index.mjs').then((m) =>
        m.readText(new Blob(['x'], { type: 'image/png' })).then(
          () => '',
          (e) => e.message,
        ),
      ),
    );
    assert.match(bad, /打不開/);
    console.log([a, en].map((r) => `${r.ms}ms 信心 ${r.confidence}`).join('、'));
    assert.deepEqual(page.errors, []);
  }),
);
