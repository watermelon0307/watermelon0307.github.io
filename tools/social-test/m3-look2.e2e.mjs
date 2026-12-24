// 專案管理的每一頁和面板：霧、夜，手機、平板都要乾淨（字不被切、按得到、對比夠、不疊在一起）。
import { account, befriend, open, sleep, done } from './kit.mjs';
import { P, until, clean, start, halfway } from './m3-lib.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b); await open(a); until.look = [a]; await halfway(a, b, room);
const top = '.so-view:not([inert])', f = () => a.frame(P), back = async () => { await f().locator('.so-view:not([inert]) .so-bar button[aria-label="返回"]').last().click(); await sleep(380); }, shut = async () => { await f().locator('.so-sheet button[aria-label="關閉"]').last().click(); await sleep(340); }, tab = async (n) => { await f().locator('.prj-tabs button', { hasText: n }).click(); await sleep(400); };
const more = async (t) => { await f().locator('.prj-page .so-bar-r button').last().click(); await f().locator('.so-menu button', { hasText: t }).first().click(); await sleep(400); };
for (const [w, h] of [[390, 844], [820, 1180]]) for (const tone of ['mist', 'night']) {
  const at = ' ' + tone + w, ok = (t) => clean(a, t + at); await a.size(w, h); await a.tone(tone); await a.nav('Chat.html#room=' + room).catch(() => {}); await sleep(300); await start(a, room, 'project', null, top + '.prj-home');
  await ok('圖櫃'); await f().locator(top + ' .so-foot button', { hasText: '新的專案' }).click(); await sleep(420); await ok('挑一份開頭'); await f().locator('.prj-kits button').nth(1).click(); await sleep(420); await ok('新的專案'); await shut(); await back(); await f().locator(top + ' .dr', { hasText: '畢業展' }).click(); await sleep(450);
  for (const t of ['概要', '看板', '我的', '時間', '進度']) { await tab(t); await ok(t); } await f().locator(top + ' .so-foot button', { hasText: '寫這週的進度' }).click(); await sleep(420); await ok('這週的進度'); await shut();
  await tab('概要'); await f().locator('.prj-page > .so-body').evaluate((x) => { x.scrollTop = 1e4; }); await sleep(200); await ok('概要下面'); await f().locator('.prj-page > .so-body').evaluate((x) => { x.scrollTop = 0; }); await f().locator('.prj-goals li button', { hasText: '送印' }).click(); await sleep(400); await ok('里程碑'); await shut();
  for (const t of ['名稱和期間', '欄', '標籤', '找卡片']) { await more(t); await ok(t); await shut(); }
  await tab('看板'); await f().locator('.prj-t > .hd', { hasText: '寫序' }).first().click(); await sleep(450); await ok('卡片'); await f().locator('.prj-one > .so-body').evaluate((x) => { x.scrollTop = 1e4; }); await sleep(200); await ok('卡片下面'); await back();
}
if (a.errors.length) throw new Error(a.errors.join('\n')); console.log('✓ 專案管理：霧和夜、手機和平板，每一頁和面板都乾淨'); await done();
