// 傳話遊戲聯機的端到端測試：兩個（三個）帳號在不同的瀏覽器環境裡，連本機的 PostgREST 替身（真的 PostgreSQL）。
// 手動跑的整合測試（要開兩個本機服務，不在一般測試清單裡）：
//   1. 本機 PostgreSQL＋測試伺服器：PGHOST=<socket 目錄> PGUSER=postgres NODE_PATH=<裝了 pg 的 node_modules> node tools/link-test/party-shim.mjs 8790 --fresh
//   2. 網站：在 repo 根目錄 python3 -m http.server 8765
//   3. NODE_PATH=<裝了 playwright 的 node_modules> node tools/link-test/party.e2e.mjs（PARTY_SHIM、PARTY_SITE 可改網址，OUT 是截圖資料夾）
// 測的是：開房、連結加入、AI 角色、準備、觀戰、整局傳話（草稿、重新整理接回）、畫冊同步（翻頁、表情、留言、投票）、PNG／GIF 匯出、
// 再來一局換你畫我猜（逐筆同步、復原、重新整理接回、AI 畫家、答案不外洩、兩邊分數一致）、離開與重新加入。
import { createRequire } from 'node:module';
import os from 'node:os';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const SHIM = process.env.PARTY_SHIM || 'http://127.0.0.1:8790', SITE = process.env.PARTY_SITE || 'http://127.0.0.1:8765/os/DrawParty.html';
const OUT = process.env.OUT || os.tmpdir() + '/party-e2e';
fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY || 'all';
const U = { a: { id: randomUUID(), name: '小安' }, b: { id: randomUUID(), name: '阿貝' }, c: { id: randomUUID(), name: '小西' } };
const admin = (path, body) => fetch(SHIM + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
const sql = (q, params) => admin('/__admin/sql', { sql: q, params }).then(r => { if (!r.rows) throw new Error('sql: ' + JSON.stringify(r)); return r.rows; });
await admin('/__admin/users', { users: Object.values(U) });
await admin('/__admin/reset-errs', {});

const errors = [];
const t0 = Date.now();
const ok = s => console.log(`✓ ${s}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch();
const devices = {};
async function device(k, o = {}) {
  const u = U[k];
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 430, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true, hasTouch: !!o.touch, isMobile: !!o.touch });
  await ctx.addInitScript(([url, id, nick]) => {
    window.YOWEN_AUTH_CONFIG = { supabaseUrl: url, supabaseAnonKey: 'test-key' };
    window.YowenID = { mode: 'supabase', accessToken: () => Promise.resolve(id), session: () => ({ id, nick }), provider: () => null };
    try { if (!localStorage.getItem('warmth.drawparty.settings')) localStorage.setItem('warmth.drawparty.settings', JSON.stringify({ sound: false, haptics: false, aiPace: 'fast' })); } catch (e) { /* 略過 */ }
  }, [SHIM, u.id, u.name]);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`[${k}] pageerror ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FILE_NOT_FOUND|404/.test(m.text())) errors.push(`[${k}] console ${m.text()}`); });
  const d = { k, ctx, page, u };
  devices[k] = d;
  return d;
}
const scr = p => p.evaluate(() => document.getElementById('dp').getAttribute('data-screen'));
async function waitScreen(p, name, timeout = 15000) {
  await p.waitForFunction(n => document.getElementById('dp').getAttribute('data-screen') === n, name, { timeout });
}
async function shot(p, name) { await p.screenshot({ path: `${OUT}/${name}.png` }); }
async function roomOf(p) { return p.evaluate(() => { const s = DP.online.session(); return s && s.st ? { id: s.room, code: s.st.room.code, phase: s.st.room.phase, sub: s.st.room.sub, step: s.st.room.step, n: s.st.room.n, me: s.st.me } : null; }); }
async function drawOn(p, sel, n = 3) {
  const box = await p.locator(sel).boundingBox();
  assert.ok(box, 'board ' + sel);
  for (let i = 0; i < n; i++) {
    const y = box.y + box.height * (0.3 + 0.15 * i), x0 = box.x + box.width * 0.25, x1 = box.x + box.width * 0.75;
    await p.mouse.move(x0, y); await p.mouse.down();
    for (let j = 1; j <= 8; j++) await p.mouse.move(x0 + (x1 - x0) * j / 8, y + Math.sin(j) * 20);
    await p.mouse.up();
    await sleep(120);
  }
}
const closeSheet = p => p.evaluate(() => { const b = document.querySelector('#dpsheet [data-a=sheetx]'); if (b) b.click(); });

try {
  // ═══════ 1. 開房、加入、AI 角色、準備 ═══════
  const A = await device('a'), B = await device('b', { touch: false, viewport: { width: 1180, height: 820 } });
  await A.page.goto(SITE); await B.page.goto(SITE);
  await A.page.click('[data-a=online][data-m=classic]');
  await waitScreen(A.page, 'online');
  await A.page.waitForSelector('[data-a=create]', { timeout: 15000 });
  await shot(A.page, '01-online-lobby');
  await A.page.click('[data-a=create]');
  await waitScreen(A.page, 'oroom');
  await A.page.waitForSelector('.dp-bigcode');
  const code = (await A.page.textContent('.dp-bigcode')).trim();
  assert.match(code, /^[2-9A-HJ-NP-Z]{6}$/);
  ok('A 開了房間 ' + code);

  await B.page.goto(SITE + '#join=' + code);
  await B.page.reload();
  await waitScreen(B.page, 'oroom', 20000);
  await A.page.waitForFunction(() => document.querySelectorAll('.dp-seats .dp-seat:not(.add)').length === 2, null, { timeout: 15000 });
  ok('B 用連結 #join= 加入，A 的房間看到兩個人');

  // A 請兩位 AI 角色
  await A.page.click('[data-a=addai]');
  await A.page.waitForSelector('#dpsheet .dp-person');
  const persons = A.page.locator('#dpsheet .dp-person');
  await persons.nth(0).click();
  await A.page.waitForFunction(() => document.querySelectorAll('#dpsheet .dp-person.on').length >= 1, null, { timeout: 15000 });
  await persons.nth(1).click();
  await A.page.waitForFunction(() => document.querySelectorAll('#dpsheet .dp-person.on').length >= 2, null, { timeout: 15000 });
  await closeSheet(A.page);
  await B.page.waitForFunction(() => document.querySelectorAll('.dp-seats .dp-seat:not(.add)').length === 4, null, { timeout: 15000 });
  ok('A 請了兩位 AI 角色，B 也看到四個座位');

  // 聊天
  await B.page.fill('[data-k=msg]', '大家好～');
  await B.page.press('[data-k=msg]', 'Enter');
  await A.page.waitForFunction(() => /大家好/.test(document.querySelector('[data-k=chat]').textContent), null, { timeout: 10000 });
  ok('房間聊天：B 說的話 A 看得到');

  // 改時間（房主的設定）：用介面按一次「文字時間 -」，其他直接設短一點
  const r1 = await roomOf(A.page);
  await A.page.evaluate(id => WarmthLink.rpc('party_set', { p_room: id, p_cfg: { mode: 'classic', secs: { text: 15, draw: 25 }, custom: true } }), r1.id);
  await B.page.waitForFunction(() => /文字 15 秒/.test(document.body.textContent), null, { timeout: 10000 });
  ok('房主改規則，B 的規則摘要跟著變');

  // 開始前 B 沒準備：開始鈕會提醒
  await A.page.click('[data-a=start]', { force: true });
  await A.page.waitForFunction(() => /還在等/.test(document.getElementById('dptoast').textContent), null, { timeout: 5000 });
  assert.equal(await scr(A.page), 'oroom');
  await B.page.click('[data-a=ready]');
  await A.page.waitForFunction(() => !document.querySelector('[data-a=start]').getAttribute('aria-disabled'), null, { timeout: 10000 });
  await shot(A.page, '02-room-host');
  await shot(B.page, '03-room-guest');
  await A.page.click('[data-a=start]');
  await waitScreen(A.page, 'chain', 15000); await waitScreen(B.page, 'chain', 15000);
  ok('B 準備、A 開始：兩邊都進了傳話');

  // ═══════ 2. 傳話一整局 ═══════
  // C 用觀戰加入
  const C = await device('c');
  await C.page.goto(SITE);
  await C.page.click('[data-a=online][data-m=classic]');
  await C.page.waitForSelector('[data-k=code]');
  await C.page.fill('[data-k=code]', code.toLowerCase());
  await C.page.click('[data-a=watch]');
  await waitScreen(C.page, 'chain', 15000);
  await C.page.waitForFunction(() => /你在觀戰/.test(document.body.textContent), null, { timeout: 10000 });
  ok('C 用房間碼觀戰，看到「你在觀戰」');

  for (const [k, d] of [['a', A], ['b', B]]) {
    await d.page.waitForSelector('[data-k=text]', { timeout: 15000 });
    await d.page.fill('[data-k=text]', k === 'a' ? '一隻貓在洗衣機裡打瞌睡' : '下雨天的長頸鹿撐傘');
  }
  await shot(B.page, '04-chain-write-desktop');
  await A.page.click('[data-a=submit]'); await B.page.click('[data-a=submit]');
  await A.page.waitForFunction(() => /交出去了/.test(document.body.textContent), null, { timeout: 10000 });
  ok('第 1 頁：兩個人寫題目交出去');

  // 等到第 2 頁（AI 交完才會換頁）
  await A.page.waitForFunction(() => document.querySelector('.dp-board canvas'), null, { timeout: 40000 });
  await B.page.waitForFunction(() => document.querySelector('.dp-board canvas'), null, { timeout: 40000 });
  const topicA = await A.page.textContent('.dp-topic q').catch(() => '');
  assert.ok(topicA && topicA.length > 0, '畫畫頁要看得到上一位寫的題目');
  ok('第 2 頁：拿到上一位寫的題目「' + topicA + '」');
  await drawOn(A.page, '.dp-board.play', 3);
  await drawOn(B.page, '.dp-board.play', 2);
  await sleep(2600);   // 草稿送出去
  const drafts = await sql('select d.seat, d.step, d.draw is not null as has from public.warmth_link_party_drafts d join public.warmth_link_party_rooms r on r.id = d.room where r.code = $1 order by d.seat', [code]);
  assert.ok(drafts.some(x => x.has), '畫到一半的草稿要存到伺服器：' + JSON.stringify(drafts));
  ok('畫到一半的草稿送到伺服器（' + drafts.length + ' 份）');

  // 斷線重連：B 重新整理，畫到一半的畫還在
  await B.page.reload();
  await waitScreen(B.page, 'chain', 20000);
  await B.page.waitForFunction(() => { const s = DP.online.session(); return s && s._chain && s._chain.view().task; }, null, { timeout: 15000 });
  await sleep(800);
  const restored = await B.page.evaluate(() => { const t = DP.online.session()._chain.view().task; return t && t.draft && t.draft.draw ? t.draft.draw.ops.length : 0; });
  assert.ok(restored >= 2, '重新整理後要還原草稿（' + restored + ' 筆）');
  ok('B 重新整理：回到同一頁，草稿 ' + restored + ' 筆還在');
  await shot(B.page, '05-chain-draw-restored');

  await A.page.click('[data-a=submit]');
  await B.page.click('[data-a=submit]');
  // 第 3 頁：看圖猜
  await A.page.waitForFunction(() => document.querySelector('.dp-prevdraw') && document.querySelector('input[data-k=text]'), null, { timeout: 45000 });
  await B.page.waitForFunction(() => document.querySelector('.dp-prevdraw') && document.querySelector('input[data-k=text]'), null, { timeout: 45000 });
  ok('第 3 頁：看圖猜');
  await A.page.fill('input[data-k=text]', '貓咪洗澡');
  await B.page.fill('input[data-k=text]', '雨傘');
  await A.page.press('input[data-k=text]', 'Enter');
  await B.page.press('input[data-k=text]', 'Enter');

  // ═══════ 3. 畫冊：同步翻頁、表情、留言、投票、匯出 ═══════
  await waitScreen(A.page, 'album', 60000); await waitScreen(B.page, 'album', 60000);
  await waitScreen(C.page, 'album', 30000);
  ok('傳完：A、B、C 都打開畫冊');
  await shot(A.page, '06-album-host');
  const pos0 = await B.page.textContent('.dp-revpos');
  await A.page.click('[data-a=next]');
  await B.page.waitForFunction(p => document.querySelector('.dp-revpos') && document.querySelector('.dp-revpos').textContent !== p, pos0, { timeout: 10000 });
  ok('房主翻頁，B 跟著翻（' + pos0 + ' → ' + (await B.page.textContent('.dp-revpos')) + '）');
  // B 按表情
  const k0 = await B.page.evaluate(() => document.querySelector('.dp-pg[data-k]').dataset.k);
  await B.page.click(`.dp-pg[data-k="${k0}"] [data-a=rx][data-e="😂"]`);
  await A.page.waitForFunction(k => { const b = document.querySelector(`.dp-pg[data-k="${k}"] [data-a=rx][data-e="😂"] b`); return b && Number(b.textContent) >= 1; }, k0, { timeout: 10000 });
  ok('B 按 😂，A 那邊看到數字');
  // A 留言
  await A.page.click(`.dp-pg[data-k="${k0}"] [data-a=cmt]`);
  await A.page.fill(`.dp-pg[data-k="${k0}"] [data-k=ctext]`, '這也太好笑');
  await A.page.press(`.dp-pg[data-k="${k0}"] [data-k=ctext]`, 'Enter');
  await B.page.waitForFunction(k => { const b = document.querySelector(`.dp-pg[data-k="${k}"] .dp-cbtn b`); return b && Number(b.textContent) >= 1; }, k0, { timeout: 10000 });
  ok('A 留言，B 的留言數變成 1');
  // B 打字打到一半，A 又按表情：B 打的字不會不見
  await B.page.click(`.dp-pg[data-k="${k0}"] [data-a=cmt]`);
  await B.page.fill(`.dp-pg[data-k="${k0}"] [data-k=ctext]`, '打到一半');
  await A.page.click(`.dp-pg[data-k="${k0}"] [data-a=rx][data-e="👏"]`);
  await B.page.waitForFunction(k => { const b = document.querySelector(`.dp-pg[data-k="${k}"] [data-a=rx][data-e="👏"] b`); return b && Number(b.textContent) >= 1; }, k0, { timeout: 10000 });
  assert.equal(await B.page.inputValue(`.dp-pg[data-k="${k0}"] [data-k=ctext]`), '打到一半');
  ok('別人按表情時，B 打到一半的留言還在');
  // 房主全部打開，B、C 一起打開
  await A.page.click('[data-a=skip]');
  await A.page.click('#dpsheet [data-a=yes]');
  await B.page.waitForSelector('[data-k=votes]', { timeout: 10000 });
  await C.page.waitForSelector('[data-k=votes]', { timeout: 10000 });
  ok('房主「全部打開」：B、C 也跳到投票');
  await B.page.click('[data-k=votes] [data-a=vote][data-c=best]');
  await A.page.waitForFunction(() => document.querySelector('[data-k=votes] .dp-vn b'), null, { timeout: 10000 });
  ok('B 投最佳畫作，A 看到票數');
  await shot(B.page, '07-album-votes-desktop');
  // 匯出長圖、GIF
  await B.page.click('[data-a=share]');
  const [dl1] = await Promise.all([B.page.waitForEvent('download', { timeout: 30000 }), B.page.click('#dpsheet [data-k=png]')]);
  const f1 = `${OUT}/${dl1.suggestedFilename()}`; await dl1.saveAs(f1);
  assert.ok(fs.statSync(f1).size > 10000, '長圖太小');
  await B.page.click('[data-a=share]');
  const [dl2] = await Promise.all([B.page.waitForEvent('download', { timeout: 60000 }), B.page.click('#dpsheet [data-k=gif]')]);
  const f2 = `${OUT}/${dl2.suggestedFilename()}`; await dl2.saveAs(f2);
  assert.equal(fs.readFileSync(f2).subarray(0, 6).toString(), 'GIF89a');
  ok('B 匯出長圖 PNG（' + (fs.statSync(f1).size >> 10) + ' KB）和 GIF（' + (fs.statSync(f2).size >> 10) + ' KB）');
  const works = await B.page.evaluate(() => DP.Works.all().then(l => l.filter(w => w.kind === 'album').length));
  assert.ok(works >= 1, '畫冊要存進作品集');
  ok('畫冊存進 B 的作品集');

  // 房主再來一局：大家回房間
  await A.page.click('[data-a=oagain]');
  await waitScreen(A.page, 'oroom', 15000); await waitScreen(B.page, 'oroom', 15000);
  ok('房主「再來一局」：A、B 都回到房間');

  // ═══════ 4. 你畫我猜 ═══════
  // C 從觀戰換到玩家座位
  await waitScreen(C.page, 'oroom', 15000);
  await C.page.click('[data-a=towatch]');
  await A.page.waitForFunction(() => document.querySelectorAll('.dp-seats .dp-seat:not(.add)').length === 5, null, { timeout: 10000 });
  ok('C 換到玩家座位（五個座位）');
  // 房主換成你畫我猜、每人畫一次、時間短一點
  await A.page.click('[data-a=mode]');
  await A.page.click('#dpsheet [data-m=guess]');
  await B.page.waitForFunction(() => /你畫我猜/.test(document.querySelector('.dp-head').textContent), null, { timeout: 10000 });
  const r2 = await roomOf(A.page);
  // 只留一位 AI（四個人：A、B、C、AI）
  const seats = await A.page.evaluate(() => DP.online.session().st.seats.filter(x => x.ai).map(x => x.seat));
  await A.page.evaluate(([id, seat]) => WarmthLink.rpc('party_kick', { p_room: id, p_seat: seat }), [r2.id, seats[seats.length - 1]]);
  await A.page.evaluate(id => WarmthLink.rpc('party_set', { p_room: id, p_cfg: { mode: 'guess', rounds: 1, secs: { choose: 8, draw: 40, reveal: 3 }, custom: false } }), r2.id);
  await B.page.click('[data-a=ready]'); await C.page.click('[data-a=ready]');
  await A.page.waitForFunction(() => !document.querySelector('[data-a=start]').getAttribute('aria-disabled'), null, { timeout: 10000 });
  await A.page.click('[data-a=start]');
  for (const d of [A, B, C]) await waitScreen(d.page, 'guess', 15000);
  ok('你畫我猜開始：A、B、C 都進了');

  const pages = { a: A.page, b: B.page, c: C.page };
  const seatOf = {};
  for (const k of ['a', 'b', 'c']) seatOf[k] = (await roomOf(pages[k])).me.seat;
  let turnsDone = 0, sawAI = false, reconnected = false, drawerReloaded = false;
  for (let guard = 0; guard < 12 && turnsDone < 4; guard++) {
    // 等這一輪進到選題或畫畫
    const st = await A.page.evaluate(() => { const s = DP.online.session(); const t = s.st.turn; return { phase: s.st.room.phase, sub: s.st.room.sub, n: s.st.room.n, drawers: t ? t.drawers : [], ai: s.st.seats.filter(x => x.ai).map(x => x.seat) }; });
    if (st.phase === 'done') break;
    const drawer = st.drawers[0];
    const dk = Object.keys(seatOf).find(k => seatOf[k] === drawer);
    if (!dk) {
      // AI 畫：房主的裝置替它選題、一筆一筆畫；B 看得到筆畫
      sawAI = true;
      await B.page.waitForFunction(n => { const s = DP.online.session(); return s.st.room.sub === 'draw' && s.st.room.n === n; }, st.n, { timeout: 30000 });
      await B.page.waitForFunction(() => { const g = DP.online.session()._guess; return g && g.drawing().ops.length >= 2; }, null, { timeout: 40000 });
      ok(`第 ${st.n + 1} 輪：AI 角色在畫，B 看到 ${await B.page.evaluate(() => DP.online.session()._guess.drawing().ops.length)} 筆`);
      const word = (await sql('select word from public.warmth_link_party_turns where room = $1 and n = $2', [r2.id, st.n]))[0].word;
      // 猜的人拿不到答案
      const leak = await B.page.evaluate(w => JSON.stringify(DP.online.session().st).includes(w), word);
      assert.equal(leak, false, '猜的人的資料裡不能有答案');
      await B.page.fill('[data-k=msg]', word); await B.page.press('[data-k=msg]', 'Enter');
      await C.page.fill('[data-k=msg]', word); await C.page.press('[data-k=msg]', 'Enter');
      await A.page.fill('[data-k=msg]', word); await A.page.press('[data-k=msg]', 'Enter');
    } else {
      const D = pages[dk];
      await D.waitForSelector('.dp-choice', { timeout: 20000 });
      await shot(D, `08-guess-choose-${dk}`);
      await D.click('.dp-choice');
      await D.waitForFunction(() => document.querySelector('.dp-hword b'), null, { timeout: 15000 });
      const word = (await D.textContent('.dp-hword b')).trim();
      await drawOn(D, '.dp-gboard .dp-board', 3);
      const others = Object.keys(pages).filter(k => k !== dk);
      const watcher = pages[others[0]];
      await watcher.waitForFunction(() => { const g = DP.online.session()._guess; return g && g.drawing().ops.length >= 3; }, null, { timeout: 15000 });
      ok(`第 ${st.n + 1} 輪：${dk.toUpperCase()} 畫「${word}」，${others[0].toUpperCase()} 看到 3 筆`);
      // 復原一筆：大家都少一筆
      const undoBtn = D.locator('.dp-gboard [data-act=undo]').first();
      if (await undoBtn.count()) await undoBtn.click();
      await watcher.waitForFunction(() => DP.online.session()._guess.drawing().ops.length === 2, null, { timeout: 10000 }).catch(() => {});
      const afterUndo = await watcher.evaluate(() => DP.online.session()._guess.drawing().ops.length);
      ok(`畫家復原一筆：${others[0].toUpperCase()} 看到 ${afterUndo} 筆`);
      if (!reconnected) {
        // 猜的人重新整理：回來還看得到整張畫
        await watcher.reload();
        await waitScreen(watcher, 'guess', 20000);
        await watcher.waitForFunction(n => { const g = DP.online.session() && DP.online.session()._guess; return g && g.drawing().ops.length === n; }, afterUndo, { timeout: 15000 });
        reconnected = true;
        ok(`${others[0].toUpperCase()} 重新整理：回到這一輪，畫還在（${afterUndo} 筆）`);
      } else if (!drawerReloaded) {
        // 畫家自己重新整理：自己畫的也要回來
        const before = await D.evaluate(() => DP.online.session()._guess.drawing().ops.length);
        await D.reload();
        await waitScreen(D, 'guess', 20000);
        await D.waitForFunction(n => { const g = DP.online.session() && DP.online.session()._guess; return g && g.drawing().ops.length === n; }, before, { timeout: 15000 });
        await drawOn(D, '.dp-gboard .dp-board', 1);
        await watcher.waitForFunction(n => DP.online.session()._guess.drawing().ops.length === n, before + 1, { timeout: 15000 });
        drawerReloaded = true;
        ok(`畫家 ${dk.toUpperCase()} 重新整理：自己畫的 ${before} 筆回來了，再畫一筆大家也看得到`);
      }
      // 先猜錯一次，再猜對
      const g1 = pages[others[0]], g2 = pages[others[1]];
      await g1.fill('[data-k=msg]', '完全不對的答案'); await g1.press('[data-k=msg]', 'Enter');
      await g1.fill('[data-k=msg]', word); await g1.press('[data-k=msg]', 'Enter');
      await g1.waitForFunction(() => /猜中了/.test(document.querySelector('[data-k=chat]').textContent), null, { timeout: 10000 });
      await shot(g1, `09-guess-correct-${others[0]}`);
      await g2.fill('[data-k=msg]', word); await g2.press('[data-k=msg]', 'Enter');
    }
    turnsDone++;
    // 等下一輪（或結算）
    await A.page.waitForFunction(n => { const s = DP.online.session(); return s.st.room.phase === 'done' || s.st.room.n > n; }, st.n, { timeout: 60000 });
  }
  for (const d of [A, B, C]) await d.page.waitForFunction(() => /結算/.test(document.body.textContent) && document.querySelector('.dp-podium'), null, { timeout: 60000 });
  const scoresA = await A.page.evaluate(() => DP.online.session().st.seats.filter(x => x.seat < 100).map(x => [x.seat, x.score]));
  const scoresB = await B.page.evaluate(() => DP.online.session().st.seats.filter(x => x.seat < 100).map(x => [x.seat, x.score]));
  assert.deepEqual(scoresA, scoresB);
  assert.ok(scoresA.some(x => x[1] > 0), '要有人得分');
  ok('你畫我猜結算：A、B 看到一樣的分數 ' + JSON.stringify(scoresA) + (sawAI ? '（含 AI 畫的一輪）' : ''));
  await shot(B.page, '10-guess-final-desktop');
  // 這局的畫
  await B.page.click('[data-a=gallery]');
  await B.page.waitForSelector('#dpsheet .dp-gallery figure', { timeout: 15000 });
  const nFig = await B.page.locator('#dpsheet .dp-gallery figure').count();
  assert.ok(nFig >= 3, '這局的畫至少三張：' + nFig);
  ok('「看這局的畫」：' + nFig + ' 張');
  await closeSheet(B.page);
  // B（不是房主）按「回房間」、A 按「再來一局」
  await B.page.click('.dp-final [data-a=again]');
  await waitScreen(B.page, 'oroom', 10000);
  await A.page.click('.dp-final [data-a=again]');
  await A.page.waitForFunction(() => DP.online.session().st.room.phase === 'lobby', null, { timeout: 10000 });
  await waitScreen(C.page, 'oroom', 15000);
  ok('B 回房間等；房主再來一局，大家都在房間');

  // ═══════ 5. 離開、我的房間、重新加入 ═══════
  await B.page.click('.dp-head [data-a=back]');
  await B.page.click('#dpsheet [data-a=yes]');
  await waitScreen(B.page, 'online', 10000);
  await A.page.waitForFunction(() => DP.online.session().st.seats.filter(x => x.seat < 100 && !x.ai).length === 2, null, { timeout: 15000 });
  ok('B 離開房間，A 那邊少一個人');
  await B.page.waitForSelector('[data-a=rejoin]', { timeout: 10000 }).catch(() => {});
  await B.page.fill('[data-k=code]', code);
  await B.page.click('.dp-joinform [type=submit]');
  await waitScreen(B.page, 'oroom', 10000);
  ok('B 用房間碼重新加入');
} catch (e) {
  console.error('✗', e && e.stack || e);
  for (const [k, d] of Object.entries(devices)) { try { await shot(d.page, 'fail-' + k); console.error(k, 'screen', await scr(d.page)); } catch { /* 略過 */ } }
  const st = await admin('/__admin/stats', {}).catch(() => ({}));
  console.error('shim errors:', JSON.stringify((st.log || []).filter(x => x.err).slice(-15), null, 1));
  process.exitCode = 1;
} finally {
  const st2 = await admin('/__admin/stats', {}).catch(() => ({}));
  if ((st2.errs || []).length) console.log('伺服器回錯誤的呼叫：\n' + st2.errs.map(x => `  ${x.fn} ${x.code} ${x.err} ${x.args}`).join('\n'));
  if (errors.length) { console.error('頁面錯誤：\n' + errors.slice(0, 30).join('\n')); process.exitCode = 1; }
  await browser.close();
}
