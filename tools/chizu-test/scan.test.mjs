// 掃描儀在瀏覽器裡：相機自動拍、選照片、換樣子、排順序、存成可以搜尋的 PDF。
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withBrowser } from './browser.mjs';
import { desk, y4m } from './scan-kit.mjs';

const dir = mkdtempSync(join(tmpdir(), 'chizu-cam-')),
  film = join(dir, 'cam.y4m'),
  scene = desk({
    w: 640,
    h: 480,
    quad: [
      [170, 40],
      [460, 50],
      [470, 440],
      [160, 430],
    ],
  });
writeFileSync(film, y4m([scene, scene]));
test.after(() => rmSync(dir, { recursive: true, force: true }));
test('相機：停穩就自動拍一張，同一張不會重複拍', { timeout: 200000 }, () =>
  withBrowser(
    async ({ open }) => {
      const page = await open({ size: 'phone', path: '/chizu/index.html#/scan/camera', permissions: ['camera'] });
      await page.waitForSelector('.sc-view polygon', { timeout: 20000 });
      await page.waitForSelector('.sc-last b', { timeout: 20000 });
      await page.waitForTimeout(2200);
      assert.equal(await page.locator('.sc-last b').textContent(), '1');
      await page.getByRole('button', { name: '拍這一頁' }).click();
      await page.waitForFunction(() => document.querySelector('.sc-last b')?.textContent === '2');
      await page.getByRole('button', { name: '好了', exact: true }).click();
      await page.waitForSelector('.sc-sheet');
      await page.waitForFunction(() => !document.querySelector('.sc-sheet i'), null, { timeout: 20000 });
      const p = await page.evaluate(async () => {
        const { store } = await import('/chizu/core/store.mjs');
        return store.all('scan')[0].pages;
      });
      assert.equal(p.length, 2);
      for (const x of p) {
        assert.ok(x.sure && x.out && x.raw, JSON.stringify(x));
        assert.ok(Math.abs(x.oh / x.ow - 1.34) < 0.16, `長寬比 ${x.oh / x.ow}`);
        assert.ok(Math.abs(x.quad[0][0] - 170 / 640) < 0.02, JSON.stringify(x.quad));
      }
      assert.deepEqual(page.errors, []);
    },
    {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-video-capture=${film}`,
      ],
    },
  ),
);

test('選照片：拉正、讀字、換樣子、排順序、PDF 搜尋得到字、復原刪掉的頁', { timeout: 200000 }, () =>
  withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/index.html#/scan' });
    await page.getByRole('button', { name: '選照片' }).waitFor();
    const photos = await page.evaluate(async () => {
      const make = async (lines, tilt) => {
        const c = document.createElement('canvas');
        c.width = 1100;
        c.height = 900;
        const g = c.getContext('2d');
        g.fillStyle = '#5a4636';
        g.fillRect(0, 0, 1100, 900);
        g.translate(550, 450);
        g.rotate(tilt);
        g.fillStyle = '#efece4';
        g.fillRect(-400, -300, 800, 600);
        g.fillStyle = '#26221e';
        g.font = '34px "Noto Sans TC", sans-serif';
        lines.forEach((t, i) => g.fillText(t, -350, -220 + i * 62));
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
        return [...new Uint8Array(await b.arrayBuffer())];
      };
      await document.fonts.load('34px "Noto Sans TC"', '社團會議紀錄第二頁');
      return [
        await make(['社團會議紀錄', '時間：12 月 28 日下午三點', '地點：活動中心二樓'], 0.08),
        await make(['第二頁', '下次開會前交報告'], -0.06),
      ];
    });
    const [fc] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: '選照片' }).click(),
    ]);
    await fc.setFiles(photos.map((b, i) => ({ name: `p${i}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b) })));
    await page.waitForFunction(
      () => document.querySelectorAll('.sc-sheet').length === 2 && !document.querySelector('.sc-sheet i'),
      null,
      { timeout: 25000 },
    );
    const pages = () =>
        page.evaluate(async () => {
          const { store } = await import('/chizu/core/store.mjs');
          return store.all('scan')[0].pages;
        }),
      first = await pages();
    assert.ok(
      first.every((p) => p.sure && Math.abs(p.ow / p.oh - 4 / 3) < 0.05),
      JSON.stringify(first.map((p) => [p.ow, p.oh, p.sure])),
    );
    await page.locator('.sc-sheet').first().click();
    await page.getByRole('radio', { name: '收據' }).click();
    await page.waitForFunction(async (old) => {
      const { store } = await import('/chizu/core/store.mjs'),
        p = store.all('scan')[0].pages[0];
      return p.look === 'receipt' && !p.busy && p.out !== old;
    }, first[0].out);
    await page.getByRole('button', { name: '轉 90 度' }).click();
    await page.waitForFunction(async () => {
      const { store } = await import('/chizu/core/store.mjs'),
        p = store.all('scan')[0].pages[0];
      return !p.busy && p.oh > p.ow;
    });
    for (let i = 0; i < 3; i++) {
      await page.waitForFunction(async () => {
        const { store } = await import('/chizu/core/store.mjs');
        return !store.all('scan')[0].pages[0].busy;
      });
      await page.getByRole('button', { name: '轉 90 度' }).click();
    }
    await page.waitForFunction(async () => {
      const { store } = await import('/chizu/core/store.mjs'),
        p = store.all('scan')[0].pages[0];
      return !p.busy && p.turn === 0;
    });
    await page.locator('.cz-ph-back').click();
    await page.waitForSelector('.sc-pile');
    await page.getByRole('button', { name: '拿去用' }).click();
    const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 40000 }),
        page.getByRole('button', { name: '存成 PDF' }).click(),
      ]),
      f = join(dir, 'a.pdf');
    await dl.saveAs(f);
    assert.match(dl.suggestedFilename(), /\.pdf$/);
    const got = await pages();
    assert.match(got[0].text.replace(/\s/g, ''), /社團會議紀錄/);
    assert.match(got[1].text.replace(/\s/g, ''), /下次開會前交報告/);
    const words = await page.evaluate(
      async (b) => {
        const lib = await import('/vendor/pdfjs/pdf.min.mjs');
        lib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
        const d = await lib.getDocument({ data: new Uint8Array(b) }).promise,
          out = [];
        for (let i = 1; i <= d.numPages; i++)
          out.push((await (await d.getPage(i)).getTextContent()).items.map((x) => x.str).join(''));
        return out;
      },
      [...readFileSync(f)],
    );
    assert.equal(words.length, 2);
    assert.match(words[0].replace(/\s/g, ''), /社團會議紀錄/);
    // 拖第二頁到最前面
    const ids = (await pages()).map((p) => p.id);
    const [one, two] = [
      await page.locator('.sc-sheet').nth(0).boundingBox(),
      await page.locator('.sc-sheet').nth(1).boundingBox(),
    ];
    await page.mouse.move(two.x + 40, two.y + 40);
    await page.mouse.down();
    await page.mouse.move(two.x + 20, two.y + 40, { steps: 3 });
    await page.mouse.move(one.x + 10, one.y + 40, { steps: 8 });
    await page.waitForTimeout(200);
    await page.mouse.up();
    assert.deepEqual(
      (await pages()).map((p) => p.id),
      [ids[1], ids[0]],
      '拖了沒有換順序',
    );
    await page.waitForTimeout(300); // 剛拖完的那一下不算點擊
    await page.locator('.sc-sheet').first().click();
    await page.getByRole('button', { name: '刪掉這一頁' }).click();
    assert.equal((await pages()).length, 1);
    await page.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.undo()));
    assert.equal((await pages()).length, 2);
    assert.deepEqual(page.errors, []);
  }),
);
