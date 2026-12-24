#!/usr/bin/env node
/* TA 的世界：資料卡只留一顆按鈕，角色功能都收在分類面板裡。PLAYWRIGHT_MODULE=… node tools/quick-test/ta-world.e2e.mjs
   VIEW=pad 用平板尺寸；SHOT=資料夾 存截圖 */
import assert from 'node:assert/strict';
import { start, sleep } from '../look-test/rig.mjs';
const pad = process.env.VIEW === 'pad', r = await start(pad ? { width: 1040, height: 900 } : {}), ok = (t) => console.log('✓ ' + t), { page } = r;
const until = async (fn, what, n = 70) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(120); } assert.fail(what); };
const shot = async (n) => { if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/' + (pad ? 'pad-' : 'phone-') + n + '.png' }); };
// 畫面正中間那一頁是不是它（不只是背景載好）
const front = (pg) => page.evaluate((p) => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!e && e.tagName === 'IFRAME' && e.contentWindow.location.pathname.endsWith('/' + p); }, pg);
const ALL = { me: ['角色形象', '人格調配', '角色裝扮', '聲音設定', '角色檔案', '記憶海圖'], story: ['進入夢境', '特殊劇情', '平行世界', '角色日記', '小劇場'],
  life: ['TA 的手機', '共享手機', 'TA 的小號', '生活日程', '回憶相冊', '虛擬錢包', '拉 TA 進群聊'],
  perm: ['養成模式', '讓 TA 幫我記帳', '允許 TA 主動要求查崗', '讓 TA 幫我代購', 'TA 的驚喜代購', '讓 TA 用萬物互聯的工具', 'TA 能用的工具'] };
try {
  await page.addStyleTag({ content: '#wos-island{display:none!important}' });
  const A = r.ids[0]; let m = await r.chatWith(0);
  await m.waitForFunction(() => window.YWQuickChat && window.YWQuick && WOS.instance().renderVals().snoop?.has && WOS.instance().renderVals().shop?.has && WOS.instance().renderVals().mcpc?.has && WOS.instance().__xch);
  await m.evaluate(() => { const x = document.querySelector('.xm-banner [data-ban="x"]'); if (x) x.click(); });
  const card = m.locator('[role="dialog"][aria-label$=" 的資料卡"]'), tw = m.locator('.yq-s.tw.in');
  const world = async () => { m = r.main = await r.frame('Main.dc.html'); await until(() => m.evaluate((k) => WOS.instance()?.state.who === k && WOS.instance().state.view === 'chat', A.key), '回到聊天室');
    await m.evaluate(() => WOS.instance().setState({ prof: true })); await sleep(700); await card.locator('button[aria-label^="TA 的世界"]').click(); await tw.waitFor(); await sleep(420); };

  /* ---- 資料卡：只剩一顆，長條都不在了 ---- */
  await m.locator('.cr-who').first().click(); await sleep(700); await shot('card');
  const names = await card.evaluate((d) => [...d.querySelectorAll('button, a')].map((b) => (b.getAttribute('aria-label') || b.textContent).split('：')[0].trim()));
  assert.equal(names.filter((n) => n === 'TA 的世界').length, 1);
  for (const n of ['養成模式', '記憶館', '生命檔案', '寫一篇番外', '形象', '人格調配', '病嬌模式', 'TA 的小號', '進入夢境', '看 TA 的手機', '把手機給 TA 看', '讓 TA 幫我代購', 'TA 能用的工具']) assert.ok(!names.includes(n), '資料卡上還有「' + n + '」');
  assert.ok(names.includes('角色設定') && names.includes('聊天設定'), '最常用的兩個設定留在卡上');
  assert.ok(await card.evaluate((d) => d.scrollHeight <= d.clientHeight + 1 && d.scrollWidth <= d.clientWidth + 1), '整張資料卡不用捲');
  /* 相識紀念卡、快捷列、更多管理 */
  assert.match(await card.innerText(), /相識天數\s*1\s*天\s*相識紀念\s*\d+月\d+日\s*距離 30 天紀念日\s*還有 29 天\s*好感度\s*Lv\.0 · 初識\s*語音\s*一起聽\s*朋友圈\s*寫信\s*TA 的世界[\s\S]*角色設定[\s\S]*聊天設定[\s\S]*更多管理/, '順序照設計');
  assert.deepEqual(await card.evaluate((d) => [...d.querySelectorAll('button, a')].filter((b) => b.getBoundingClientRect().height < 41.5).map((b) => b.textContent)), []);
  const more = m.locator('.yq-s.tw-more.in'), DEL = ['刪除好友', '拉黑', '刪除角色'];
  for (const n of DEL) assert.ok(!names.includes(n), n + ' 要收在更多管理裡');
  const openMore = async () => { await card.locator('button[aria-label^="更多管理"]').click(); await more.waitFor(); await sleep(420); };
  await openMore(); await shot('more');
  assert.deepEqual(await more.locator('.tw-row b').allInnerTexts(), ['功能與隱私權限', ...DEL]);
  await more.locator('[data-q="perm"]').click(); await tw.waitFor(); await sleep(900);
  assert.equal(await tw.evaluate((d) => d.querySelector('.tw-tabs [aria-pressed="true"]').dataset.v), 'perm', '權限直接跳到那一區');
  await tw.press('Escape'); await tw.waitFor({ state: 'detached' });
  for (const [k, re] of [['unf', /刪除好友：小雪？/], ['blk', /把 小雪 拉黑？/], ['del', /刪除[\s\S]*小雪/]]) {
    await m.evaluate(() => WOS.instance().setState({ prof: true })); await sleep(700); await openMore(); await more.locator('[data-q="' + k + '"]').click(); await more.waitFor({ state: 'detached' });
    const ask = m.locator('[role="dialog"]:visible', { hasText: re }).last(); await ask.waitFor(); await ask.getByRole('button', { name: /^(取消|先不要|關閉|不了)/ }).first().click(); await sleep(600);
  }
  assert.equal(await m.evaluate(() => WOS.instance().renderVals().rel.blkN + WOS.instance().renderVals().rel.unfN), '拉黑刪除好友', '都會先問，取消就什麼都沒動');
  await m.evaluate(() => WOS.instance().setState({ prof: true })); await sleep(700); await card.locator('button[aria-label^="聊天設定"]').click(); const look = m.locator('[data-xm="look"]'); await look.waitFor(); await look.click();
  await until(() => m.evaluate(() => { const d = document.querySelector('[role="dialog"][aria-label="快速美化"]'); return d && getComputedStyle(d).visibility === 'visible' && d.getBoundingClientRect().top < innerHeight - 200; }), '聊天設定的主題打開快速美化'); await m.evaluate(() => WOS.instance().renderVals().lk.close()); await sleep(500);
  await m.locator('.cr-who').first().click(); await sleep(700);
  await card.locator('button[aria-label$="打開心情與好感"]').click(); await until(() => m.evaluate(() => WOS.instance().state.side), '好感度打開心情與好感');
  await m.evaluate(() => WOS.instance().setState({ side: false, prof: true })); await sleep(700);
  ok('資料卡：紀念卡含好感度；刪除和拉黑收在更多管理，都會先問');
  await card.locator('button[aria-label^="TA 的世界"]').click(); await tw.waitFor(); await sleep(450); await shot('panel');
  ok('資料卡：一顆「TA 的世界」，不用再往下捲');

  /* ---- 分類齊全、沒有擠出去、按得到 ---- */
  const got = await tw.evaluate((d) => { const o = {}; d.querySelectorAll('.tw-sec').forEach((s) => { o[s.dataset.cat] = [...s.querySelectorAll('[data-q="it"]')].map((b) => b.querySelector('b')?.textContent || b.querySelector('span').firstChild.textContent); }); return o; });
  assert.deepEqual(got, ALL);
  assert.deepEqual(await tw.evaluate((d) => [...d.querySelectorAll('button')].filter((b) => { const x = b.getBoundingClientRect(); return x.height < 38 || x.width < 44; }).map((b) => b.textContent)), []);
  assert.deepEqual(await tw.evaluate((d) => [...d.querySelectorAll('.tw-it b, .yq-chip')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)), [], '名字沒有被切');
  assert.ok(await tw.evaluate((d) => { const b = d.querySelector('.yq-body'); return b.scrollWidth <= b.clientWidth + 1; }), '沒有左右捲');
  assert.match(await tw.locator('.tw-h').innerText(), /小雪[\s\S]*TA 的世界[\s\S]*WORLD SPACE/);
  const tabOn = () => tw.evaluate((d) => d.querySelector('.tw-tabs [aria-pressed="true"]')?.dataset.v);
  assert.equal(await tabOn(), 'me');
  await tw.locator('.tw-tabs [data-v="perm"]').click(); await sleep(900); assert.equal(await tabOn(), 'perm'); await shot('perm');
  assert.ok(await tw.evaluate((d) => { const b = d.querySelector('.yq-body').getBoundingClientRect(), s = d.querySelector('[data-cat="perm"] [role="switch"]').getBoundingClientRect(); return s.top >= b.top && s.bottom <= b.bottom; }), '點分類就看得到那一區');
  await tw.locator('.tw-tabs [data-v="me"]').click(); await sleep(900); assert.equal(await tabOn(), 'me');
  await tw.evaluate((d) => { d.querySelector('.yq-body').scrollTop = 99999; }); await sleep(300); assert.equal(await tabOn(), 'perm', '自己捲，分類跟著亮');
  ok('四類 25 項都在、名字不被切、分類能跳也會跟著捲動');

  /* ---- 開關是真的，而且存進角色 ---- */
  const sw = (id) => tw.locator('[data-v="' + id + '"][role="switch"]'), on = (id) => sw(id).getAttribute('aria-checked');
  const g0 = await on('grow'); await sw('grow').click(); await until(async () => (await on('grow')) !== g0, '養成模式切換');
  await until(async () => { const b = (await r.api('/api/characters/' + A.id)).body, c = b.character || b; return String(c.data?.growth?.enabled !== false) !== g0; }, '養成模式存進角色資料');
  const s0 = await on('snoop'); await sw('snoop').click(); await until(async () => (await on('snoop')) !== s0, '查崗切換');
  assert.equal(await page.evaluate((id) => String(YWSnoop.allowAsk(id)), A.id), s0 === 'true' ? 'false' : 'true');
  await sw('snoop').click(); await sw('grow').click(); await until(async () => (await on('grow')) === g0, '換回來');
  await m.locator('.yq-s.tw').press('Escape'); await tw.waitFor({ state: 'detached' }); assert.ok(await card.isVisible(), '關掉回到資料卡'); await m.evaluate(() => WOS.instance().setState({ prof: false }));
  ok('開關：按了真的存、面板上馬上變，Esc 關掉回到資料卡');

  /* ---- 每一格都到得了，而且是這位角色 ---- */
  const back = async () => { await page.evaluate(() => WarmthOS.nav('Main.dc.html', {})); await sleep(500); };
  const PAGES = [['avatar', 'Avatar.html'], ['persona', 'Persona.html'], ['voice', 'Voice.html'], ['life', 'LifeFile.html'], ['memory', 'Memory.html'], ['dream', 'Dream.html'], ['shadow', 'Shadow.html'], ['theater', 'Theater.html'], ['alts', 'Alts.html'], ['day', 'Schedule.html'], ['group', 'Group.html'], ['tools', 'Connect.html']];
  for (const [id, pg] of PAGES) { await world(); await tw.locator('[data-v="' + id + '"][data-q="it"]').click(); await r.frame(pg); await until(() => front(pg), id + ' 沒有打開 ' + pg); await back(); }
  ok(PAGES.length + ' 格各自打開對的頁面');
  await world(); await tw.locator('[data-v="wear"]').click(); let f = await r.frame('Closet.dc.html'); await until(() => f.evaluate((k) => window.WOS?.instance?.()?.state?.rm?.who === k, A.key).catch(() => false), '衣櫃直接幫這位換裝'); await sleep(500); await shot('closet'); await back();
  await world(); await tw.locator('[data-v="album"]').click(); f = await r.frame('Album.html'); await until(() => f.evaluate((id) => !!document.querySelector('.pg[data-key="char:' + id + '"]'), A.id).catch(() => false), '相簿直接翻到這位'); await sleep(500); await shot('album'); await back();
  // 日記：手機鎖著時照原本的規則先問 TA，不繞過；開放之後直接翻到日記
  const said = () => f.evaluate(() => document.body.innerText).catch(() => '');
  await world(); await tw.locator('[data-v="diary"]').click(); f = await r.frame('TaPhone.html'); await until(async () => /要先問過 TA/.test(await said()), '鎖著就說要先問'); assert.ok(!/的日記/.test(await said())); await back();
  await r.api('/api/characters/' + A.id, { data: { growth: { enabled: false }, privacyLock: { phone: false, diary: false } } }, 'PUT');
  await world(); await tw.locator('[data-v="diary"]').click(); f = await r.frame('TaPhone.html'); await until(async () => !/要先問過 TA/.test(await said()) && /日記/.test(await said()) && (await f.evaluate(() => sessionStorage.getItem('warmth.taphone.app'))) === null, '開放後直接翻到日記').catch(async (e) => { console.log(await said()); throw e; }); await sleep(500); await shot('diary'); await back();
  await world(); await tw.locator('[data-v="pay"]').click(); await until(() => page.frames().some((x) => /\/os\/Pay\.html/.test(x.url())), '錢包'); await back();
  m = await r.frame('Main.dc.html'); await m.evaluate(() => { const b = document.querySelector('.wos-nest.on'); if (b && WOS.closeNested) WOS.closeNested(); }); await sleep(500);
  await world(); await tw.locator('[data-v="lines"]').click(); await tw.waitFor({ state: 'detached' }); await until(() => m.evaluate(() => /頻道|世界線|分支/.test([...document.querySelectorAll('[role="dialog"]')].filter((d) => d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden').map((d) => d.innerText).join(' '))), '頻道與分支'); await shot('lines');
  ok('衣櫃、相簿、日記、錢包、頻道與分支都直接到這位角色');
  assert.deepEqual(r.errs, [], '沒有程式錯誤');
  console.log('TA 的世界：全部通過');
} finally { await r.close(); }
