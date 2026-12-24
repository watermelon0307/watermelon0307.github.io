// 截圖與辨識在瀏覽器裡：貼上、標註、馬賽克真的蓋掉、裁掉的真的不見、讀字找待辦、壓縮、錄影。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const KIT = () => {
  globalThis.kit = {
    store: () => import('/chizu/core/store.mjs').then((m) => m.store),
    shots: () => import('/chizu/modules/capture/data.mjs').then((m) => m.shots()),
    // 左半紅、右半藍，中間有字
    async picture(text = '機密 1234', w = 800, h = 600) {
      await document.fonts.load('60px "Noto Sans TC"', text);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d33';
      g.fillRect(0, 0, 100, 100);
      g.fillStyle = '#33d';
      g.fillRect(w - 100, h - 100, 100, 100);
      g.fillStyle = '#222';
      g.font = '60px "Noto Sans TC", sans-serif';
      text.split('\n').forEach((t, i) => g.fillText(t, 200, 200 + i * 90));
      return c;
    },
    async pixels(blobId) {
      const { pixelsOf } = await import('/chizu/ocr/image.mjs'),
        p = await pixelsOf(blobId);
      return {
        w: p.width,
        h: p.height,
        at: (x, y) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 3)],
      };
    },
  };
};
test('貼上 → 標註 → 存檔：馬賽克蓋掉像素、裁掉的不在檔案裡、原本的底圖也換掉', { timeout: 200000 }, () =>
  withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/index.html#/capture' });
    await page.waitForSelector('.cp-ways');
    await page.evaluate(KIT);
    await page.evaluate(async () => {
      const c = await kit.picture(),
        b = await new Promise((r) => c.toBlob(r)),
        dt = new DataTransfer();
      dt.items.add(new File([b], 'image.png', { type: 'image/png' }));
      document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await page.waitForSelector('.cp-bar');
    await page.waitForTimeout(500);
    const first = await page.evaluate(async () => (await kit.shots())[0]);
    assert.equal(first.width, 800);
    const box = await page.locator('.cp-stage').boundingBox(),
      k = Math.min((box.width - 56) / 800, (box.height - 56) / 600, 1.6),
      X = box.x + (box.width - 800 * k) / 2,
      Y = box.y + (box.height - 600 * k) / 2,
      at = (x, y) => [X + x * k, Y + y * k],
      drag = async (a, b) => {
        await page.mouse.move(...at(...a));
        await page.mouse.down();
        await page.mouse.move(...at(...b), { steps: 5 });
        await page.mouse.up();
      },
      tool = (n) => page.locator('.cp-bar button', { hasText: n }).first().click();
    await tool('馬賽克');
    await drag([180, 130], [560, 230]);
    await tool('箭頭');
    await drag([120, 400], [300, 480]);
    await tool('文字');
    await page.mouse.click(...at(400, 420));
    await page.waitForSelector('.cp-type');
    await page.keyboard.type('看這裡');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+Shift+z');
    await tool('裁切');
    await page.waitForTimeout(100);
    await drag([0, 0], [150, 120]);
    await page.getByRole('button', { name: '裁好了' }).click();
    await page.waitForTimeout(100);
    await page.locator('.cz-ph-a .is-primary').click();
    await page.waitForSelector('.cp-send');
    const r = await page.evaluate(async (first) => {
      const o = (await kit.shots())[0],
        p = await kit.pixels(o.blobId),
        raw = await kit.pixels(o.shot.raw),
        { blobs } = await import('/chizu/core/blobs.mjs');
      let edges = 0;
      for (let y = 34; y < 90; y += 7)
        for (let x = 40; x < 400; x++) if (Math.abs(raw.at(x, y)[1] - raw.at(x + 1, y)[1]) > 40) edges++;
      return {
        w: p.w,
        h: p.h,
        rw: raw.w,
        corner: p.at(5, 5),
        edges: edges / 8,
        marks: o.shot.marks.map((m) => m.t),
        gone: !(await blobs.get(first)),
        end: p.at(p.w - 5, p.h - 5),
      };
    }, first.shot.raw);
    assert.ok(Math.abs(r.w - 650) <= 3 && Math.abs(r.h - 480) <= 3, JSON.stringify(r));
    assert.equal(r.rw, r.w);
    assert.ok(r.corner[1] > 200, '裁掉的紅角還在');
    assert.ok(r.end[2] > 180 && r.end[0] < 90);
    assert.ok(r.edges < 34, '馬賽克下面還看得到筆畫 ' + r.edges);
    assert.ok(r.gone, '沒蓋住的舊底圖要刪掉');
    assert.deepEqual(r.marks.sort(), ['arrow', 'text']);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    assert.deepEqual(page.errors, []);
  }),
);
test('讀字、找出待辦、壓到指定大小、工具叫得到', { timeout: 200000 }, () =>
  withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/index.html#/capture' });
    await page.waitForSelector('.cp-ways');
    await page.evaluate(KIT);
    const r = await page.evaluate(async () => {
      const { addShot } = await import('/chizu/modules/capture/data.mjs'),
        { runTool } = await import('/chizu/core/registry.mjs'),
        c = await kit.picture('記得星期五前交報告\n12 月 30 日下午三點開會', 1100, 600),
        o = await addShot(c, { by: 'paste' }),
        store = await kit.store(),
        read = await runTool('read_image_text', { file: o.id }),
        todo = await runTool('read_image_text', { file: o.id, as: 'todo' }),
        n = document.createElement('canvas');
      n.width = n.height = 900;
      const g = n.getContext('2d'),
        d = g.createImageData(900, 900);
      for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
      g.putImageData(d, 0, 0);
      const big = await addShot(n, { by: 'file', name: '雜訊.png' }),
        small = await runTool('compress_image', { file: big.id, format: 'jpg', max_kb: 150 }),
        color = await runTool('pick_color', { color: '#ffd66b' });
      return {
        read: read.data,
        made: todo.ids.map((id) => {
          const x = store.get(id);
          return [x.kind, x.title, x.attachments?.length];
        }),
        big: big.size,
        small: small.data,
        color: color.message,
        screen: (await runTool('capture_screen', {})).open,
        notice: await (
          await import('/chizu/modules/capture/read.mjs')
        ).findTodos(
          '公告\n各位同學好，期末專題請於 12 月 28 日（一）\n晚上 23:59 前上傳到數位學習平台。\n有問題請寄信到 ta@cs.example.edu.tw',
        ),
      };
    });
    assert.match(r.read.text.replace(/\s/g, ''), /星期五前交報告/);
    assert.equal(r.read.by, 'local');
    assert.ok(r.made.length >= 2, JSON.stringify(r.made));
    assert.ok(r.made.some((x) => x[0] === 'event') && r.made.some((x) => x[0] === 'task'), JSON.stringify(r.made));
    assert.ok(r.made.every((x) => x[2] === 1));
    assert.ok(r.small.after <= 150 * 1024 && r.small.after < r.big, JSON.stringify(r.small));
    assert.match(r.color, /#FFD66B/);
    assert.equal(r.notice.length, 1, JSON.stringify(r.notice));
    assert.match(r.notice[0].data.due, /-12-28$/);
    assert.equal(r.notice[0].data.dueTime, '23:59');
    assert.equal(r.screen, '#/capture?do=grab');
    assert.deepEqual(page.errors, []);
  }),
);
test('截畫面、只錄一塊、暫停、存起來、釘在上面', { timeout: 200000 }, () =>
  withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/index.html#/capture' });
    await page.waitForSelector('.cp-ways');
    await page.evaluate(KIT);
    // 沒有真的螢幕可以選，用一段會動的畫布當作被選到的視窗
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 1280;
      c.height = 720;
      const g = c.getContext('2d');
      let n = 0;
      setInterval(() => {
        g.fillStyle = n++ % 2 ? '#2a7' : '#295';
        g.fillRect(0, 0, 1280, 720);
        g.fillStyle = '#fff';
        g.fillRect((n * 13) % 1200, 300, 80, 80);
      }, 40);
      navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(25);
    });
    await page.keyboard.press('Alt+1');
    await page.waitForSelector('.cp-bar', { timeout: 15000 });
    assert.deepEqual(
      await page.evaluate(async () => {
        const o = (await kit.shots())[0];
        return [o.width, o.height, o.shot.by];
      }),
      [1280, 720, 'screen'],
    );
    await page.evaluate(async () => (await import('/chizu/modules/capture/pins.mjs')).pinShot((await kit.shots())[0]));
    await page.waitForSelector('.cp-pin img');
    const pin = page.locator('.cp-pin'),
      a = await pin.boundingBox();
    await page.mouse.move(a.x + 60, a.y + 90);
    await page.mouse.down();
    await page.mouse.move(a.x - 140, a.y + 190, { steps: 5 });
    await page.mouse.up();
    const b = await pin.boundingBox();
    assert.ok(Math.abs(a.x - b.x - 200) < 4 && Math.abs(b.y - a.y - 100) < 4, JSON.stringify([a, b]));
    await pin.hover();
    await pin.getByRole('button', { name: '拿掉' }).click();
    assert.equal(await page.locator('.cp-pin').count(), 0);
    await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/capture/record')));
    await page.getByRole('button', { name: '只錄一塊' }).click();
    await page.locator('.cp-setup .cz-seg button', { hasText: '不用' }).click();
    await page.getByRole('button', { name: '開始錄' }).click();
    await page.waitForSelector('.cp-area video');
    await page.getByRole('button', { name: '錄這一塊' }).click();
    await page.waitForSelector('.cp-onair');
    await page.waitForTimeout(1300);
    await page.getByRole('button', { name: '暫停' }).click();
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: '繼續' }).click();
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: '錄好了' }).click();
    await page.waitForSelector('.cp-video');
    const v = await page.evaluate(async () => {
      const el = document.querySelector('.cp-video');
      await new Promise((r) => (el.readyState ? r() : el.addEventListener('loadedmetadata', r, { once: true })));
      const { rec } = await import('/chizu/modules/capture/record.mjs');
      return { w: el.videoWidth, h: el.videoHeight, size: rec.value.blob.size, ms: rec.value.ms };
    });
    assert.ok(Math.abs(v.w - 896) <= 2 && Math.abs(v.h - 504) <= 2, JSON.stringify(v));
    assert.ok(v.size > 2000 && v.ms > 1500 && v.ms < 4200, JSON.stringify(v));
    await page.getByRole('button', { name: '存起來' }).click();
    await page.waitForFunction(() => location.hash.startsWith('#/media/'));
    assert.deepEqual(page.errors, []);
  }),
);
