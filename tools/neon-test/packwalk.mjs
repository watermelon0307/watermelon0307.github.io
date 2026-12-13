// 新霓市・資料包走訪（真的瀏覽器）
//
//   node tools/neon-test/packwalk.mjs os/neon/w/street.js [更多檔案…]
//   環境變數：NEON_SHOTS＝截圖資料夾（每一包三張：這一帶、場所清單、物件卡；沒給就放系統暫存資料夾的 neon-walk/）
//            WALK_ONLY＝只走這些場所 id（逗號分開）
//
// 做法：開一個有很多霓幣的新霓市（390×844），載入資料包，對每一個場所：
//   1. 用 NeonVenue.open 開門（要門票就按「買票進場」；打烊了先確認門口的告示，再用員工身分進去走）
//   2. 每一個房間（分頁）都切過去，清單裡每一個物件都打開物件卡
//   3. 卡片上每一個「現在能按」的簡單動作都按一次：一般動作、閱讀（按「看完了」）、換款式（選另一款）、
//      貨架（放一件進購物袋 → 結帳 → 付款，只買一次）、收納（背包裡有符合的東西就放一個再拿回來）；
//      小遊戲、系統畫面、交談、移動（go／room）不按，只計數。
//      按完之後要嘛存檔真的變了（數值、背包、物件狀態、冷卻、圖鑑…），要嘛卡片上寫了原因。
//   4. 不能按的動作一定要寫原因。
//   5. 抽幾個改過狀態的物件，重新整理後檢查狀態還在。
// 有任何頁面錯誤、沒有反應的按鈕、沒有原因的灰按鈕，就以 1 結束。
import fs from 'fs';
import os from 'os';
import path from 'path';
import { openCity, checks, snap, apply, reload, shot, quiet, closeAll, wait, ROOT } from './lib.mjs';

const files = process.argv.slice(2).filter((a) => a[0] !== '-');
if (!files.length) { console.log('用法：node tools/neon-test/packwalk.mjs os/neon/w/<包>.js [更多檔案…]'); process.exit(1); }
const ONLY = (process.env.WALK_ONLY || '').split(',').filter(Boolean);
const SHOTS = process.env.NEON_SHOTS || path.join(os.tmpdir(), 'neon-walk');
const T = checks('資料包走訪');

// 檔案 → 資料包 id（照原始碼裡的 W.pack('id', …) 找）
const packs = files.map((f) => {
  const abs = path.resolve(ROOT, f), rel = path.relative(path.join(ROOT, 'os/neon'), abs).split(path.sep).join('/');
  if (!fs.existsSync(abs)) { console.log('✗ 找不到檔案：' + f); process.exit(1); }
  const src = fs.readFileSync(abs, 'utf8'), ids = [];
  src.replace(/\.pack\(\s*'([a-z0-9-]+)'/g, (m, id) => { ids.push(id); return m; });
  return { file: f, rel, ids };
});

const env = await openCity({ age: 24, coin: 200000, quiet: true, seed: { min: 600, en: 90, food: 80, mood: 70 } });
const { page } = env;
page.setDefaultTimeout(20000);
const top = () => page.locator('.nui-ov').last();
const screens = () => page.evaluate(() => window.NeonVenue ? window.NeonVenue.screens() : []);

// 狀態的指紋：數值、背包、收藏、物件狀態、冷卻、每日次數、圖鑑、相簿、人生紀錄
async function finger(code, vid) {
  return page.evaluate(([code, vid]) => {
    const W = window.NeonWorld, s = W.snap(), L = window.NeonLib, x = W.wst(code).get();
    const keyHit = (o) => Object.keys(o || {}).filter((k) => k.indexOf(code + ':') === 0).map((k) => k + '=' + JSON.stringify(o[k])).sort().join('|');
    return JSON.stringify({ coin: s.coin, en: Math.round(s.en), food: Math.round(s.food), mood: Math.round(s.mood), min: s.min, day: s.day, ap: s.ap, inv: s.inv, items: (s.items || []).map((i) => i.id), skill: s.skill, attr: s.attr, rep: s.rep, clues: s.clues,
      st: W.st(code), cd: keyHit(x.cd), cap: keyHit(x.cap), tk: JSON.stringify(W.wst(vid).get().tk),
      lib: L ? [L.coll.count(), L.album.count(), L.life.count()] : null });
  }, [code, vid]);
}
// 每個場所開始前：時間撥回白天、精力飽食補滿（只用來準備情境）
async function freshen() {
  const s = await snap(page);
  if (s.min > 18 * 60 || s.min < 9 * 60) {
    await closeAll(page);
    await page.evaluate(() => window.NeonHost.sleep({ stay: true }));
    await wait(1500); await closeAll(page);
  }
  const s2 = await snap(page);
  if (s2.min < 600) await apply(page, { min: 600 - s2.min }, 'walk');
  await apply(page, { en: Math.max(0, 90 - Math.round(s2.en)), food: Math.max(0, 80 - Math.round(s2.food)), mood: Math.max(0, 70 - Math.round(s2.mood)) }, 'walk');
}
async function cardRows() {
  return page.evaluate(() => {
    const a = document.querySelectorAll('.nui-ov .nui-sh'), sh = a[a.length - 1]; if (!sh) return [];
    return [...sh.querySelectorAll('button.nui-row[data-act]')].map((r) => ({ id: r.getAttribute('data-act'), kind: r.getAttribute('data-kind'), ok: r.getAttribute('data-ok') === '1', dis: r.disabled, title: (r.querySelector('.rt b') || {}).textContent || '', sub: (r.querySelector('.rt span') || {}).textContent || '', right: (r.querySelector('.rr') || {}).textContent || '', h: Math.round(r.getBoundingClientRect().height) }));
  });
}
async function resText() { return page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'), sh = a[a.length - 1], r = sh && sh.querySelector('.nvn-res'); return r ? r.textContent : ''; }); }
async function clickAct(id) { const b = top().locator('button.nui-row[data-act="' + id + '"]').first(); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(450); }

const summary = [];
const changedSample = [];
let shotN = 0;
for (const P of packs) {
  T.section('資料包 ' + P.file + '（' + P.ids.join('、') + '）');
  const loaded = await page.evaluate((rel) => window.NeonWorld.load(rel).then(() => true, (e) => String(e && e.message || e)), P.rel);
  T.ok(loaded === true || (await page.evaluate((ids) => ids.every((id) => window.NeonWorld.packs().indexOf(id) >= 0), P.ids)), '載入 ' + P.rel + (loaded === true ? '' : '（' + loaded + '）'));
  const venues = await page.evaluate((ids) => window.NeonWorld.venues().filter((v) => ids.indexOf(v.pack) >= 0).map((v) => ({ id: v.id, name: v.name, rooms: (v.rooms || []).map((r) => r[0]), hours: v.hours || null, ticket: !!v.ticket, n: v.objs.length })), P.ids);
  T.ok(venues.length > 0, '有場所：' + venues.map((v) => v.name).join('、'));
  // 第一張截圖：這一帶（如果這一包的場所在目前的地點看得到）
  await closeAll(page);
  await page.evaluate(() => window.NeonVenue.view('list'));
  await page.evaluate(() => window.NeonVenue.area());
  await wait(600);
  const shotArea = await shot(page, (++shotN) + '-' + P.ids[0] + '-area', SHOTS);
  let shotVenue = false, shotCard = false;
  for (const v of venues) {
    if (ONLY.length && ONLY.indexOf(v.id) < 0) continue;
    const S = { id: v.id, name: v.name, objs: 0, run: 0, skip: {}, dis: 0, nowhy: [], dead: [], fail: [], asStaff: false };
    summary.push(S);
    await closeAll(page); await freshen();
    await page.evaluate((id) => window.NeonVenue.open(id), v.id); await wait(500);
    let sc = await screens();
    if (sc.indexOf('ticket') >= 0) { await top().locator('button.nui-b', { hasText: '買票進場' }).click(); await wait(500); sc = await screens(); T.ok(sc.indexOf('venue') >= 0, v.name + '：買票進場'); }
    if (sc.indexOf('door') >= 0) {
      const txt = await page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); return a[a.length - 1].innerText; });
      T.ok(/營業時間|沒有開放|不能進去/.test(txt), v.name + '：門口寫了為什麼不能進去');
      // 以員工身分進去走（打烊時員工進得去）
      await page.evaluate((id) => { window.__walkStaff = id; if (!window.__walkRole) { window.__walkRole = 1; window.NeonWorld.roles.push((vid) => (vid === window.__walkStaff ? 'staff' : null)); } }, v.id);
      S.asStaff = true;
      await closeAll(page); await page.evaluate((id) => window.NeonVenue.open(id), v.id); await wait(500); sc = await screens();
    }
    T.ok(sc.indexOf('venue') >= 0, v.name + '：進得去');
    if (sc.indexOf('venue') < 0) { S.fail.push('進不去'); continue; }
    const rooms = v.rooms.length ? v.rooms : [''];
    for (let ri = 0; ri < rooms.length; ri++) {
      const room = rooms[ri];
      if (room) {
        const tab = top().locator('.nvn-tab[data-room="' + room + '"]');
        if (await tab.count()) { await tab.click(); await wait(350); }
        const locked = await top().locator('.nvn-tab[data-room="' + room + '"][data-lock="1"]').count();
        if (locked) { S.skip.gate = (S.skip.gate || 0) + 1; continue; }
      }
      const codes = await page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); return [...a[a.length - 1].querySelectorAll('button.nui-row[data-obj]')].filter((b) => b.getAttribute('data-decor') !== '1').map((b) => b.getAttribute('data-obj')); });
      if (!shotVenue) { shotVenue = true; await shot(page, (++shotN) + '-' + P.ids[0] + '-venue', SHOTS); }
      for (const code of codes) {
        S.objs++;
        await page.evaluate((c) => window.NeonVenue.card(c), code); await wait(350);
        if (!shotCard) { shotCard = true; await shot(page, (++shotN) + '-' + P.ids[0] + '-card', SHOTS); }
        const list = await cardRows();
        T.ok(list.length > 0 || (await page.evaluate(() => /現在沒有可以做的事/.test(document.querySelector('.nui-ov:last-child').innerText))), code + ' 的卡片有動作');
        list.forEach((x) => { if (x.h < 44) S.fail.push(code + ':' + x.id + ' 按鈕只有 ' + x.h + 'px 高'); });
        for (const x0 of list) {
          const now = (await cardRows()).find((y) => y.id === x0.id) || x0;
          if (!now.ok) { S.dis++; if (!now.sub && !now.right) S.nowhy.push(code + ':' + now.id); continue; }
          if (['mini', 'ui', 'talk'].indexOf(now.kind) >= 0) { S.skip[now.kind] = (S.skip[now.kind] || 0) + 1; continue; }
          const nav = await page.evaluate(([c, id]) => { const a = window.NeonWorld.obj(c).actions.find((q) => q.id === id); return a.go != null || a.room != null; }, [code, now.id]);
          if (nav) { S.skip.move = (S.skip.move || 0) + 1; continue; }
          const before = await finger(code, v.id);
          let ok = true, note = '';
          try {
            await clickAct(now.id);
            const top1 = (await screens()).slice(-1)[0];
            if (now.kind === 'read') {
              if (top1 !== 'read') throw new Error('沒有開閱讀畫面');
              await top().locator('button.nui-b', { hasText: '看完了' }).click(); await wait(450);
            } else if (now.kind === 'pick') {
              if (top1 !== 'pick') throw new Error('沒有開款式選擇');
              const alt = top().locator('button.nui-row[data-pick]:not([disabled])').first();
              if (!(await alt.count())) throw new Error('沒有其他款式可以選');
              await alt.click(); await wait(450);
            } else if (now.kind === 'shop') {
              if (top1 !== 'shop') throw new Error('沒有開貨架');
              const plus = top().locator('[data-k="q+"]:not([disabled])').first();
              if (await plus.count()) {
                await plus.click(); await wait(250);
                await top().locator('button.nui-b', { hasText: '結帳' }).click(); await wait(350);
                await top().locator('button.nui-b', { hasText: '付款' }).click(); await wait(450);
                if ((await screens()).slice(-1)[0] !== 'receipt') throw new Error('付款後沒有收據：' + (await resText()));
                await top().locator('button.nui-b', { hasText: '好' }).click(); await wait(300);
              } else note = '貨架上沒有能放進購物袋的東西';
              while (['shop', 'checkout', 'receipt'].indexOf((await screens()).slice(-1)[0]) >= 0) { await top().locator('.nui-x').first().click(); await wait(250); }
            } else if (now.kind === 'box') {
              if (top1 !== 'box') throw new Error('沒有開收納畫面');
              const put = top().locator('[data-k="put"]:not([disabled])').first();
              if (await put.count()) {
                await put.click(); await wait(400);
                const mid = await finger(code, v.id);
                if (mid === before) throw new Error('放進去之後狀態沒有變');
                const take = top().locator('[data-k="take"]').first();
                await take.click(); await wait(400);
              } else note = '背包裡沒有可以放的東西';
              await top().locator('.nui-x').first().click(); await wait(250);
            }
          } catch (e) { ok = false; S.fail.push(code + ':' + now.id + ' ' + (e && e.message || e)); }
          if (!ok) { await closeAll(page); await page.evaluate((id) => window.NeonVenue.open(id), v.id); await wait(400); continue; }
          const after = await finger(code, v.id), res = await resText();
          S.run++;
          if (after === before && !res && !note && now.kind !== 'box') S.dead.push(code + ':' + now.id);
          if (after !== before) { const st = await page.evaluate((c) => JSON.stringify(window.NeonWorld.st(c)), code); const hit = changedSample.find((z) => z.code === code); if (hit) hit.st = st; else if (st !== '{}' && changedSample.length < 12) changedSample.push({ code, st }); }
          // 如果動作把卡片關掉了（例如移動），重新打開這個物件
          if ((await screens()).slice(-1)[0] !== 'card') { await page.evaluate((c) => window.NeonVenue.card(c), code); await wait(300); }
        }
        // 關掉卡片回到場所
        while ((await screens()).slice(-1)[0] !== 'venue' && (await screens()).length) { await top().locator('.nui-x').first().click(); await wait(220); }
        if (!(await screens()).length) { await page.evaluate((id) => window.NeonVenue.open(id), v.id); await wait(400); if (room) { const tab = top().locator('.nvn-tab[data-room="' + room + '"]'); if (await tab.count()) { await tab.click(); await wait(300); } } }
      }
    }
    await closeAll(page);
    if (S.asStaff) await page.evaluate(() => { window.__walkStaff = ''; });
    const skip = Object.keys(S.skip).map((k) => k + ' ' + S.skip[k]).join('、');
    console.log('  · ' + v.name + '（' + v.id + (S.asStaff ? '，以員工身分' : '') + '）：物件 ' + S.objs + '、按了 ' + S.run + '、不能按 ' + S.dis + (skip ? '、略過 ' + skip : ''));
    T.ok(S.objs >= Math.min(6, v.n), v.name + '：清單上列出了物件（' + S.objs + ' 個）');
    T.ok(!S.nowhy.length, v.name + '：不能按的按鈕都有原因' + (S.nowhy.length ? '（' + S.nowhy.join('、') + '）' : ''));
    T.ok(!S.dead.length, v.name + '：按了的動作都有改變或寫了原因' + (S.dead.length ? '（' + S.dead.join('、') + '）' : ''));
    T.ok(!S.fail.length, v.name + '：沒有失敗' + (S.fail.length ? '（' + S.fail.join('；') + '）' : ''));
  }
  T.ok(fs.existsSync(shotArea), '截圖放在 ' + SHOTS);
}

T.section('重新整理後狀態還在（抽樣）');
await closeAll(page);
// 別的物件的處理函式（POST）也可能改到樣本的狀態：重新整理前再讀一次最後的狀態
for (const z of changedSample) z.st = await page.evaluate((c) => JSON.stringify(window.NeonWorld.st(c)), z.code);
await reload(page, { quiet: true });
await page.evaluate((list) => Promise.all(list.map((r) => window.NeonWorld.load(r).catch(() => null))), packs.map((p) => p.rel));
for (const z of changedSample) {
  const st = await page.evaluate((c) => JSON.stringify(window.NeonWorld.st(c)), z.code);
  T.eq(st, z.st, z.code + ' 的狀態重新整理後還在');
}
if (!changedSample.length) console.log('  （這一包沒有改過物件狀態的動作，略過）');

T.section('頁面錯誤');
T.eq(env.errors, [], '沒有沒接住的錯誤、console.error、4xx／5xx');
const tot = summary.reduce((a, s) => { a.objs += s.objs; a.run += s.run; a.dis += s.dis; return a; }, { objs: 0, run: 0, dis: 0 });
console.log('\n走訪：場所 ' + summary.length + '、物件 ' + tot.objs + '、按了 ' + tot.run + ' 個動作、不能按 ' + tot.dis + ' 個（都有原因才算過）；截圖在 ' + SHOTS);
await env.finish(T);
