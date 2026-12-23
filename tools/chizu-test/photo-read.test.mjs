// 從圖片讀出日程與課表：在裝置上讀，不連網、不用模型。圖是當場畫的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const init = `window.paper = (w, h, rows) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c1c1c'; g.textBaseline = 'top'; for (const [text, x, y, size = 30] of rows) { g.font = size + "px 'Noto Sans CJK TC', sans-serif"; g.fillText(text, x, y); } return c; };
window.asFile = async (c, name) => new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], name, { type: 'image/png' });`;

test('圖片裡的日程與課表', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/calendar', init }), sent = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (!/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && !u.protocol.startsWith('blob') && !u.protocol.startsWith('data')) sent.push(u.hostname); });

  await test('格子課表：每一格變成每週一堂，教室和老師也分得出來', async () => {
    const r = await page.evaluate(async () => {
      const cols = [230, 430, 630, 830, 1030], days = ['週一', '週二', '週三', '週四', '週五'], c = paper(1240, 520, [...days.map((d, i) => [d, cols[i], 30]), ['08:10-09:00', 20, 120, 26], ['09:10-10:00', 20, 240, 26], ['13:10-14:00', 20, 360, 26], ['國文', 230, 110], ['A101', 230, 150], ['體育', 630, 230], ['統計學', 430, 350], ['C205', 430, 390], ['日文會話', 1030, 350], ['E301', 1030, 390]]);
      const { readFile } = await import('/chizu/modules/calendar/create/read-file.mjs'), got = await readFile(await asFile(c, '課表.png'), { date: '2026-12-21' });
      return got.forms.map((f) => [f.title, f.date, f.start, f.end, f.location, f.recurrence?.freq, f.recurrence?.byWeekday?.join()]);
    });
    const by = Object.fromEntries(r.map((x) => [x[0], x])); assert.equal(r.length, 4, JSON.stringify(r));
    assert.deepEqual(by['國文'], ['國文', '2026-12-21', '08:10', '09:00', 'A101', 'weekly', '1']); assert.deepEqual(by['體育']?.slice(1, 4), ['2026-12-23', '09:10', '10:00']); assert.deepEqual(by['統計學'], ['統計學', '2026-12-22', '13:10', '14:00', 'C205', 'weekly', '2']); assert.equal(by['日文會話']?.[1], '2026-12-25');
  });
  await test('活動海報：讀得出日期、時間', async () => {
    const r = await page.evaluate(async () => { const c = paper(900, 420, [['冬季插畫展開幕茶會', 60, 50, 46], ['時間：12月27日 下午2點到4點', 60, 170, 34], ['地點：華山文創園區', 60, 240, 34]]), { readFile } = await import('/chizu/modules/calendar/create/read-file.mjs'), g = await readFile(await asFile(c, '海報.png'), {}); return g.forms.map((f) => [f.title, f.date, f.start, f.end]); });
    assert.equal(r.length, 1, JSON.stringify(r)); assert.match(r[0][0], /插畫展/); assert.match(r[0][1], /-12-27$/); assert.deepEqual(r[0].slice(2), ['14:00', '16:00']);
  });
  await test('圖裡沒有日期：照實說，留著讀到的字；沒有模型就不問要不要給它看', async () => {
    const e = await page.evaluate(async () => { const c = paper(700, 200, [['今天的心情很好', 60, 70, 46]]), { readFile } = await import('/chizu/modules/calendar/create/read-file.mjs'); return readFile(await asFile(c, '塗鴉.png'), {}).then(() => null, (x) => ({ message: x.message, paste: x.paste, text: x.text, ask: !!x.ask })); });
    assert.match(e.message, /沒有找到日期/); assert.equal(e.paste, true); assert.match(e.text, /心情/); assert.equal(e.ask, false);
  });
  await test('學院的匯入課表：照片也讀得成課', async () => {
    const r = await page.evaluate(async () => {
      const cols = [230, 430, 630], c = paper(860, 360, [['星期一', 230, 30], ['星期二', 430, 30], ['星期三', 630, 30], ['1', 60, 120], ['2', 60, 230], ['國文', cols[0], 110], ['A101', cols[0], 150], ['微積分', cols[1], 220]]);
      const { readImage } = await import('/chizu/modules/academy/files-in.mjs'), { boxesOf } = await import('/chizu/ocr/boxes.mjs'), { readBoxes } = await import('/chizu/modules/academy/timetable-read.mjs'), { periods } = await import('/chizu/modules/academy/terms.mjs');
      const got = await readImage(await asFile(c, '課表.png')), list = periods(); return { slots: readBoxes(boxesOf(got.lines), list).slots.map((s) => [s.title, s.day, s.from, s.room]), one: list[0].from, two: list[1].from };
    });
    assert.deepEqual(r.slots, [['國文', 1, r.one, 'A101'], ['微積分', 2, r.two, '']]);
  });
  await test('全程沒有連到外面，也沒有錯誤', () => { assert.deepEqual([...new Set(sent)].filter((h) => !/supabase|google|gstatic/.test(h)), []); assert.deepEqual(page.errors.filter((e) => !/ERR_TUNNEL|Failed to load resource/.test(e)), []); });
}));
