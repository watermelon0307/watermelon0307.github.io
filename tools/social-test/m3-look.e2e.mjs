// 共享資料庫的每一頁和面板：霧、夜，手機、平板都要乾淨（字不被切、按得到、對比夠、不疊在一起）。
import { account, befriend, open, sleep, done } from './kit.mjs';
import { P, until, clean, start, put, pictures, blob } from './m3-lib.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b); await open(a); until.look = [a];
const top = '.so-view:not([inert])', f = () => a.frame(P), back = async () => { await f().locator('.so-view:not([inert]) .so-bar button[aria-label="返回"]').last().click(); await sleep(380); }, shut = async () => { await f().locator('.so-sheet button[aria-label="關閉"]').last().click(); await sleep(340); };
const more = async (sel, t) => { await f().locator(sel + ' .so-bar-r button').last().click(); await f().locator('.so-menu button', { hasText: t }).first().click(); await sleep(420); };

// 一張什麼欄位都有的表
const pic = (await pictures(a, 3)); const im = []; for (const p of pic) im.push(await blob(a, room, p));
const S = { 'c:t': { n: '書名' }, 'c:k1': { n: '作者', t: 'text', o: 1 }, 'c:k2': { n: '狀態', t: 'one', o: 2 }, 'c:k3': { n: '評分', t: 'star', o: 3, a: 'avg' }, 'c:k4': { n: '封面', t: 'pic', o: 4 }, 'c:k5': { n: '頁數', t: 'num', o: 5, a: 'sum' }, 'c:k6': { n: '讀完那天', t: 'date', o: 6 }, 'c:k7': { n: '誰推薦', t: 'who', o: 7 }, 'c:k8': { n: '哪裡買', t: 'link', o: 8 }, 'c:k9': { n: '每天讀', t: 'calc', o: 9, f: '[k5]/7', d: 1 }, 'c:ka': { n: '買了', t: 'check', o: 10 }, 'c:kb': { n: '借幾次', t: 'tally', o: 11 }, 'o:k2:a': { n: '想讀', c: 1, o: 0 }, 'o:k2:b': { n: '在讀', c: 0, o: 1 }, 'o:k2:c': { n: '讀完', c: 2, o: 2 }, 'v:x': { n: '還沒讀的', o: 1, as: 'grid', where: [{ c: 'k2', op: 'is', v: 'a' }], sort: [], group: null, hide: [] } };
const today = new Date().toISOString().slice(0, 8), sheet = await put(a, room, 'table', 'sheet', { title: '讀書會書單', body: '一個月一本，輪流挑。', data: S }), row = []; for (const [i, [t, k1, k2, k3, k5, d]] of [['複眼人', '吳明益', 'c', 5, 368, '05'], ['鹿川有許多糞', '李滄東', 'b', null, 304, null], ['房思琪的初戀樂園', '林奕含', 'a', null, 272, null], ['俗女養成記', '江鵝', 'a', 4, 336, '18']].entries()) row.push(await put([a, b][i % 2], room, 'table', 'row', { parent: sheet, title: t, pos: i, data: { k1, k2, ...(k3 && { k3 }), k5, ...(d && { k6: today + d }), k7: [i % 2 ? b.me.id : a.me.id], ...(i < 3 && { k4: [{ b: im[i], w: 480, h: 640 }] }), ...(i === 0 && { k8: { u: 'https://example.com/b/1', n: '獨立書店' } }), ka: i % 2 === 0, kb: i } }));

for (const [w, h] of [[390, 844], [820, 1180]]) for (const tone of ['mist', 'night']) {
  const at = ' ' + tone + w, ok = (t) => clean(a, t + at); await a.size(w, h); await a.tone(tone); await a.nav('Chat.html#room=' + room).catch(() => {}); await sleep(300); await start(a, room, 'table', null, top + '.tbl-home');
  await ok('目錄'); await f().locator(top + ' .so-foot button', { hasText: '新增表格' }).click(); await sleep(450); await ok('從哪裡開始'); await back(); await f().locator(top + ' .tbl-entry').first().click(); await f().locator('.tbl-r').first().waitFor(); await sleep(400); await ok('表格');
  for (const t of ['卡片', '看板', '日曆', '表格']) { await f().locator('.tbl-tabs button', { hasText: t }).click(); await sleep(380); await ok(t); }
  await f().locator('button[aria-label^="篩選與排序"]').click(); await sleep(380); await f().locator('.so-sheet button', { hasText: '加一個條件' }).click(); await sleep(150); await ok('篩選'); await f().locator('.so-sheet button', { hasText: '全部清掉' }).click(); await shut();
  await more('.tbl-page', '欄位'); await ok('欄位'); await shut(); await more('.tbl-page', '匯出'); await ok('匯出'); await shut(); await more('.tbl-page', '匯入'); await ok('匯入'); await shut();
  const first = f().locator('.tbl-r .tbl-c').first(); await first.click(); if (w > 600) await f().locator('.tbl-grid').press('Space'); await f().locator('.tbl-title').waitFor(); await sleep(400); await ok('一列'); await f().locator('.tbl-form .so-body').evaluate((x) => { x.scrollTop = 1e4; }); await sleep(150); await ok('一列下面'); await back();
}
if (a.errors.length) throw new Error(a.errors.join('\n')); console.log('✓ 共享資料庫：霧和夜、手機和平板，每一頁和面板都乾淨'); await done();
