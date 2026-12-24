// 參考板的每一頁和面板：霧、夜，手機、平板都要乾淨（字不被切、按得到、對比夠、不疊在一起）。
import { account, befriend, open, sleep, done } from './kit.mjs';
import { P, until, clean, start, put, pictures, blob } from './m3-lib.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b); await open(a); until.look = [a];
const top = '.so-view:not([inert])', f = () => a.frame(P), back = async () => { await f().locator('.so-view:not([inert]) .so-bar button[aria-label="返回"]').last().click(); await sleep(380); }, shut = async () => { await f().locator('.so-sheet button[aria-label="關閉"]').last().click(); await sleep(340); };
const more = async (sel, t) => { await f().locator(sel + ' .so-bar-r button').last().click(); await f().locator('.so-menu button', { hasText: t }).first().click(); await sleep(420); };
const press = (sel) => f().locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; for (const k of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(k, o)); });

// 一面什麼都貼的牆
const pic = (await pictures(a, 3)); const im = []; for (const p of pic) im.push(await blob(a, room, p));
const board = await put(a, room, 'board', 'board', { title: '客廳要長怎樣', body: '先收集，週末再決定。', data: { wall: 'linen' } }), pin = (x, title, body, data, pos) => put(x, room, 'board', 'pin', { parent: board, title, body, pos, data });
const q = await pin(a, '窗邊的光', '', { t: 'photo', b: im[0], iw: 640, ih: 480, w: 230, x: -90, y: -60, r: -2 }, 1), n = await pin(b, '', '沙發不要太深', { t: 'note', c: 1, w: 150, h: 150, x: 130, y: -70, r: 2 }, 2); await pin(b, '', '', { t: 'photo', b: im[1], iw: 480, ih: 640, w: 150, x: 110, y: 130, r: 1 }, 3); await pin(a, '木地板的整理方法', '寫得很清楚', { t: 'link', u: 'https://example.com/floor', w: 220, x: -100, y: 110, r: -1 }, 4); await pin(a, '霧藍', '', { t: 'color', c: '#7D93AB', w: 72, x: -150, y: 220, r: 0 }, 5); await pin(a, '', '客廳', { t: 'text', s: 44, w: 100, x: -20, y: -210, r: 0 }, 6); const line = await pin(b, '同一個顏色', '', { t: 'line', a: q, b: n, s: 'arrow', c: 1 }, 7);

for (const [w, h] of [[390, 844], [820, 1180]]) for (const tone of ['mist', 'night']) {
  const at = ' ' + tone + w, ok = (t) => clean(a, t + at); await a.size(w, h); await a.tone(tone); await a.nav('Chat.html#room=' + room).catch(() => {}); await sleep(300);
  await start(a, room, 'board', null, top + '.brd-home'); await ok('牆的目錄'); await f().locator(top + ' .so-foot button', { hasText: '新的參考板' }).click(); await sleep(420); await ok('新的參考板'); await shut(); await f().locator(top + ' .brd-entry').first().click(); await f().locator('.brd-pin').first().waitFor(); await sleep(600); await ok('牆');
  for (const [t, id] of [['選到照片', q], ['選到便利貼', n]]) { await press(`.brd-pin[data-id="${id}"]`); await sleep(260); await ok(t); await f().locator('.brd-wall').press('Escape'); await sleep(200); } await press(`[data-line="${line}"] .hit`); await sleep(260); await ok('選到線'); await f().locator('.brd-wall').press('Escape'); await sleep(200);
  for (const t of ['便利貼', '連結', '色票', '文字']) { await f().locator('.brd-tray button', { hasText: t }).click(); await sleep(400); await ok('貼' + t); await shut(); }
  await more('.brd-page', '清單'); await ok('清單'); await back();
}
if (a.errors.length) throw new Error(a.errors.join('\n')); console.log('✓ 參考板：霧和夜、手機和平板，每一頁和面板都乾淨'); await done();
