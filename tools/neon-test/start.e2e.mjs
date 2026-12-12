// 新霓市・新人生設定、市民身分證、市政府櫃台、世界模式、存檔管理（os/neon/sys/start.js）的瀏覽器測試
//   NEON_SHOTS=<放截圖的資料夾> node tools/neon-test/start.e2e.mjs
// 真的開新霓市、用滑鼠點：新人生的小膠囊 → 六步設定（含回上一步、重新整理不能重骰）→ 確認一次寫入 → 身分證 → 入城演出（播完、跳過、減少動態）
// → id.card／start.gov（櫃台換發）／start.modes（換模式、冷卻）／start.saves（存入、匯出下載、匯入、讀取後重新載入、刪除、標題畫面）
// → 離線回來的摘要 → 舊存檔的「補做人生設定」。最後檢查頁面沒有錯誤。
import fs from 'fs';
import os from 'os';
import path from 'path';
import { openCity, checks, act, clickRow, clickBtn, rows, sheetText, sheetTitle, sheetCount, closeAll, snap, reload, shot, waitCity } from './lib.mjs';

const T = checks('新人生設定／身分證／存檔（start）');
const TMP = fs.mkdtempSync(path.join(process.env.NEON_SHOTS ? path.dirname(process.env.NEON_SHOTS) : os.tmpdir(), 'start-e2e-'));
const env = await openCity({ age: 24, name: '測試市民', quiet: true });
const { page } = env;

const top = () => page.locator('.nui-ov').last();
const topNs = () => page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); return a.length ? a[a.length - 1].getAttribute('data-ns') || '' : ''; });
const stepOf = () => page.evaluate(() => { const e = document.querySelector('.nui-sh[data-ns="setup"]'); return e ? e.getAttribute('data-step') : ''; });
const status = () => page.evaluate(() => window.NeonStart.status());
const store = () => page.evaluate(() => window.NeonHost.ext('start'));
const ledger = () => page.evaluate(() => window.NeonWorld.ledger());
const ls = (k) => page.evaluate((key) => localStorage.getItem(key), k);
const slot = (n) => page.evaluate((i) => window.NeonStart.slot(i), n);
const cards = () => page.evaluate(() => [...document.querySelectorAll('.nui-sh[data-ns="setup"] .ns-tc')].map((c) => c.getAttribute('data-k').slice(4)));
const tapK = async (k) => { const b = top().locator('[data-k="' + k + '"]').first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(200); };
const inSlot = async (n, text) => { const b = top().locator('[data-slot="' + n + '"] button.nui-b', { hasText: text }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(250); };
const box = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0 && getComputedStyle(e).display !== 'none' }; }, sel);
// 最上層畫面有沒有東西超出左右邊界、按得到的東西有沒有小於 44px
const layout = () => page.evaluate(() => {
  const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return { wide: [], small: [] };
  const sh = a[a.length - 1], r0 = sh.getBoundingClientRect(), wide = [], small = [];
  sh.querySelectorAll('*').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && (r.left < r0.left - 1 || r.right > r0.right + 1)) wide.push(e.tagName + '.' + e.className); });
  sh.querySelectorAll('button, label.nui-b').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5)) small.push((e.textContent || '').trim().slice(0, 12) + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); });
  return { wide: wide.slice(0, 5), small: small.slice(0, 5) };
});
const okLayout = async (name) => { const l = await layout(); T.eq(l, { wide: [], small: [] }, name + '：沒有超出邊界、按鈕都至少 44px'); };
const sleep = async () => {
  const d0 = (await snap(page)).day;
  await page.evaluate(() => { if (window.NeonUI) window.NeonUI.closeAll(); return window.NeonHost.sleep(); });
  await page.waitForFunction((d) => { const s = window.NeonHost.snap(); return s.day === d + 1 && !window.NeonHost.busy(); }, d0, { timeout: 30000 });
  await page.waitForTimeout(900);
  await page.evaluate(() => { if (window.NeonUI) window.NeonUI.closeAll(); });   // 別的系統在換日時開的畫面先關掉
};
const openSaves = async () => { await closeAll(page); await act(page, '城市選單'); await clickRow(page, '存檔與世界設定'); await page.waitForTimeout(300); };

try {
  // ============================================================
  T.section('開新人生：不擋畫面的小膠囊');
  T.ok(await page.evaluate(() => !!window.NeonStart && ['id.card', 'start.modes', 'start.gov', 'start.saves'].every((k) => window.NeonWorld.ui.has(k))), 'NeonStart 載入了，四個掛點都在');
  T.ok(env.missing.indexOf('/os/neon/sys/start.js') < 0, 'os/neon/sys/start.js 載得到');
  await page.waitForSelector('[data-ns="pill-setup"]', { timeout: 15000 });
  const st0 = await status();
  T.eq([st0.born, st0.pending, st0.done], [true, true, false], '這段人生還沒設定（pending）');
  T.eq(await sheetCount(page), 0, '沒有自動跳出擋住畫面的面板');
  const pb = await box('[data-ns="pill-setup"]'), px = await box('[data-ns="pill-setup"] .ns-pill-x'), pm = await box('[data-ns="pill-setup"] .ns-pill-b');
  T.ok(pb && pb.vis && pb.x >= 0 && pb.x + pb.w <= 390 && pb.y >= 110 && pb.y + pb.h <= 435, '小膠囊在場景區上方（' + JSON.stringify(pb) + '），沒有蓋到狀態列、故事面板和行動列');
  T.ok(px.w >= 44 && px.h >= 44 && pm.h >= 44, '膠囊的兩顆按鈕都至少 44px');
  T.eq((await snap(page)).coin, 30000, '本體先給 30,000 NC');
  await shot(page, 'start-01-city-pill');
  // 膠囊在的時候，原本的行動還是按得到
  await act(page, '城市選單');
  T.ok((await sheetCount(page)) >= 1, '膠囊在的時候「城市選單」照樣打得開');
  await closeAll(page);

  // ============================================================
  T.section('設定流程：世界模式');
  await page.locator('[data-ns="pill-setup"] .ns-pill-b').click();
  await page.waitForSelector('.nui-sh[data-ns="setup"]');
  await page.waitForTimeout(400);
  T.eq([await sheetTitle(page), await stepOf()], ['世界模式', 'mode'], '點膠囊開始：第一步是世界模式');
  T.eq(await box('[data-ns="pill-setup"]'), null, '流程開著的時候膠囊收起來');
  let rs = await rows(page);
  T.eq(rs.map((r) => r.title), ['自由人生', '沉浸人生', '輕鬆人生', '校園人生', '偶像人生', '創業人生', '科技人生', '自訂沙盒', '故事人生', '觀察者模式'], '十種世界模式');
  T.eq(rs.filter((r) => r.dis).map((r) => r.title), ['觀察者模式'], '只有觀察者模式不能選');
  T.ok(/開發中/.test(rs[9].sub) && /開發中/.test(rs[9].right), '觀察者模式標示開發中');
  T.ok(rs.every((r) => r.h >= 44), '每一列都至少 44px');
  await okLayout('世界模式');
  await shot(page, 'start-02-mode');
  await clickRow(page, '自訂沙盒');
  T.eq(await top().locator('.ns-step').count(), 4, '自訂沙盒：四個可以調的倍率');
  await tapK('rule-price-'); await tapK('rule-xp+');
  T.eq((await store()).draft.rules, { price: 0.9, wage: 1, rent: 1, xp: 1.1 }, '調整的倍率存在草稿裡');
  await okLayout('自訂沙盒');
  await shot(page, 'start-03-mode-sandbox');
  await clickRow(page, '故事人生');
  T.ok(await top().locator('button.nui-b', { hasText: '下一步' }).isDisabled(), '故事人生還沒選來歷：下一步按不下去');
  await clickRow(page, '一封沒寄出的信');
  T.ok(!(await top().locator('button.nui-b', { hasText: '下一步' }).isDisabled()), '選了來歷可以往下');
  await shot(page, 'start-04-mode-story');
  await clickRow(page, '輕鬆人生');
  T.ok(/物價 ×0.85/.test(await sheetText(page)) && /房租 ×0.8/.test(await sheetText(page)), '選了輕鬆人生：列出實際的效果');
  await clickBtn(page, '下一步');

  T.section('設定流程：人生起點、家庭背景（可以回上一步）');
  T.eq([await sheetTitle(page), await stepOf()], ['人生起點', 'path'], '第二步');
  T.eq((await rows(page)).length, 9, '九種人生起點');
  await clickRow(page, '藝術創作者');
  await okLayout('人生起點');
  await shot(page, 'start-05-path');
  await clickBtn(page, '上一步');
  T.eq(await stepOf(), 'mode', '回上一步');
  T.ok(/已選/.test((await rows(page)).find((r) => r.title === '輕鬆人生').right), '回去之後選擇還在');
  await clickBtn(page, '下一步');
  T.ok(/已選/.test((await rows(page)).find((r) => r.title === '藝術創作者').right), '再往下，起點也還在');
  await clickBtn(page, '下一步');
  T.eq([await sheetTitle(page), await stepOf()], ['家庭背景', 'fam'], '第三步');
  T.eq((await rows(page)).map((r) => r.right), ['8,000 NC', '5,000 NC', '12,000 NC', '15,000 NC', '80,000 NC', '30,000 NC', '25,000 NC', '自由設定'], '八種家庭背景與起始資金');
  await clickRow(page, '自訂背景');
  await tapK('funds+');
  T.eq((await store()).draft.funds, 25000, '自訂背景的資金可以調');
  await clickRow(page, '商業家庭');
  T.ok(/會再補 50,000 NC/.test(await sheetText(page)), '說明確認時會補多少');
  await okLayout('家庭背景');
  await shot(page, 'start-06-family');
  await clickBtn(page, '下一步');

  T.section('設定流程：天賦抽卡（免費、一次、可重抽一次、重新整理不能重骰）');
  T.eq([await sheetTitle(page), await stepOf()], ['天賦抽卡', 'tal'], '第四步');
  T.ok(/免費/.test(await sheetText(page)) && /SSR 5%、SR 15%、R 35%、N 45%/.test(await sheetText(page)), '免費；機率公布在畫面上');
  await shot(page, 'start-07-talent-before');
  await clickRow(page, '機率與全部天賦');
  T.ok(/保證|SR（75%）/.test(await sheetText(page)) && /過目不忘/.test(await sheetText(page)), '機率表列出全部天賦與保底規則');
  await shot(page, 'start-08-talent-odds');
  await top().locator('.nui-x').first().click(); await page.waitForTimeout(300);
  await clickBtn(page, '抽三張天賦卡');
  const seed = (await store()).seed;
  const c1 = await cards();
  T.eq(c1, await page.evaluate((s) => window.NeonStart.R.draw(s, 0), seed), '抽到的三張照這段人生的種子');
  T.eq(await top().locator('button.nui-b', { hasText: '抽三張天賦卡' }).count(), 0, '抽過就沒有再抽的按鈕');
  T.eq((await snap(page)).coin, 30000, '抽卡不花霓幣');
  await okLayout('天賦卡');
  await shot(page, 'start-09-talent-cards');
  await closeAll(page);
  T.ok(await page.locator('[data-ns="pill-setup"]').isVisible(), '中途關掉：膠囊回來，可以再接著做');
  await reload(page, { quiet: true });
  await page.waitForSelector('[data-ns="pill-setup"]', { timeout: 15000 });
  T.ok((await status()).pending, '重新整理之後還是待設定，膠囊還在');
  await page.locator('[data-ns="pill-setup"] .ns-pill-b').click();
  await page.waitForSelector('.nui-sh[data-ns="setup"]'); await page.waitForTimeout(400);
  T.eq([await stepOf(), await cards()], ['tal', c1], '重新整理之後回到同一步、同樣三張（不能重骰）');
  await clickBtn(page, '重抽一次');
  const c2 = await cards();
  T.eq(c2, await page.evaluate((s) => window.NeonStart.R.draw(s, 1), seed), '重抽換成第二組');
  T.ok(await page.evaluate((ids) => ids.some((id) => { const t = window.NeonStart.R.TALENTS.find((x) => x.id === id); return t.r === 'SR' || t.r === 'SSR'; }), c2), '重抽的那組至少一張 SR 以上');
  T.ok(await top().locator('button.nui-b', { hasText: '已經重抽過了' }).isDisabled(), '重抽只有一次');
  T.ok(await top().locator('button.nui-b', { hasText: '下一步' }).isDisabled(), '還沒選卡不能往下');
  await top().locator('.ns-tc').first().click(); await page.waitForTimeout(250);
  T.eq((await store()).draft.pick, c2[0], '點卡片選它');
  await shot(page, 'start-10-talent-picked');
  await clickBtn(page, '下一步');

  T.section('設定流程：初始技能');
  T.eq([await sheetTitle(page), await stepOf()], ['初始技能', 'skill'], '第五步');
  T.ok(/你有 8 點可以自由分配，已經用了 0 點/.test(await sheetText(page)), '商業家庭＋藝術創作者：8 點');
  await tapK('sk-cook+'); await tapK('sk-cook+'); await tapK('sk-cook-');
  T.eq((await store()).draft.alloc, { cook: 1 }, '加兩點、減一點');
  await clickBtn(page, '幫我平均分配');
  T.ok(/已經用了 8 點/.test(await sheetText(page)), '平均分配把點數用完');
  await okLayout('初始技能');
  await shot(page, 'start-11-skill');
  await clickBtn(page, '下一步');

  T.section('確認：一次寫入');
  T.eq([await sheetTitle(page), await stepOf()], ['確認人生檔案', 'ok'], '第六步');
  const txtOk = await sheetText(page);
  T.ok(/30,000 NC → 80,000 NC/.test(txtOk) && /輕鬆人生/.test(txtOk) && /藝術創作者/.test(txtOk) && /商業家庭/.test(txtOk), '確認頁列出全部選擇與霓幣變化');
  const s0 = await snap(page);
  T.eq([s0.coin, s0.items.length, Object.keys(s0.skill).length, Object.keys(s0.flags).filter((k) => k.indexOf('start.') === 0).length], [30000, 0, 0, 0], '確認之前什麼都還沒寫入');
  await okLayout('確認頁');
  await shot(page, 'start-12-confirm');
  const draft = (await store()).draft;
  await clickBtn(page, '確認，開始這段人生');
  await page.waitForTimeout(500);
  const s1 = await snap(page), st1 = await status(), led1 = (await ledger()).filter((e) => e.src === 'start');
  T.eq(s1.coin, 80000, '霓幣變成商業家庭的 80,000');
  T.eq(led1.map((e) => [e.amt, e.memo, e.bal]), [[50000, '起始資金（商業家庭）', 80000]], '帳本記了一筆 +50,000');
  T.eq(s1.skill, await page.evaluate((d) => window.NeonStart.R.skillXp(d), draft), '技能經驗照分配的給');
  T.eq(s1.items.map((x) => x.id), ['start.idcard', 'start.fam.biz', 'start.kit.artist'], '收藏：身分證、名片夾、速寫本');
  T.eq([s1.inv['cvs.water'], s1.inv['cvs.noodle'], s1.rep.core, s1.rep.green, s1.attr.cre - s0.attr.cre], [2, 2, 8, 4, 1], '輕鬆人生的起始物資、地區聲望、能力');
  T.eq([s1.flags['start.mode'], s1.flags['start.path'], s1.flags['start.fam'], s1.flags['start.tal']], ['easy', 'artist', 'bizfam', c2[0]], '旗標');
  T.eq([st1.done, st1.pending, st1.mode, st1.talent, st1.id.name, st1.id.dist, st1.id.day, /^[A-Z]{2,4}-/.test(st1.id.no)], [true, false, 'easy', c2[0], '測試市民', 'alley', 1, true], '設定寫進存檔；身分證：姓名、區、發證日、編號');
  T.eq(await page.evaluate(() => [window.NeonWorld.mod('rent', {}), window.NeonStart.mode()]), await page.evaluate((id) => [window.NeonStart.R.mod({ mode: 'easy', tal: id }, 'rent', {}, { min: 480, lv: () => 1 }) || 1, { id: 'easy', n: '輕鬆人生' }], c2[0]), '世界模式的倍率開始生效（W.mod）');
  T.eq([await sheetTitle(page), await stepOf()], ['人生檔案建立完成', 'done'], '完成頁');
  const cardBox = await box('.nui-sh[data-ns="setup"] [data-ns="idcard"] svg');
  T.ok(cardBox && cardBox.w > 300 && cardBox.w <= 390 && Math.abs(cardBox.h / cardBox.w - 214 / 340) < 0.02, '完成頁有程式畫的身分證（' + JSON.stringify(cardBox) + '）');
  T.ok(/新霓市市民身分證/.test(await page.evaluate(() => document.querySelector('[data-ns="idcard"] svg').textContent)) && /僅供新霓市遊戲世界使用/.test(await page.evaluate(() => document.querySelector('[data-ns="idcard"] svg').textContent)), '證件上有名稱與「僅供新霓市遊戲世界使用」');
  await okLayout('完成頁');
  await shot(page, 'start-13-done-idcard');

  // ============================================================
  T.section('入城演出：播完');
  await clickBtn(page, '搭列車進城');
  await page.waitForSelector('.ns-intro', { timeout: 5000 });
  T.eq(await page.evaluate(() => document.querySelector('.ns-intro').getAttribute('data-mode')), 'play', '一般情況是動畫');
  const sk = await box('.ns-intro .ns-skip');
  T.ok(sk && sk.w >= 44 && sk.h >= 44, '跳過鈕至少 44px');
  const seen = {};
  const lit = async () => page.evaluate(() => { const c = document.querySelector('.ns-intro canvas'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, tot = 0; for (let i = 0; i < d.length; i += 4 * 53) { tot++; if (d[i] + d[i + 1] + d[i + 2] > 90) n++; } return { n, tot, w: c.width, h: c.height, scene: document.querySelector('.ns-intro').getAttribute('data-scene'), cap: document.querySelector('.ns-intro .ns-cap').textContent }; });
  for (const want of ['out', 'win', 'dist', 'sta', 'end']) {
    await page.waitForFunction((k) => { const e = document.querySelector('.ns-intro'); return !e || e.getAttribute('data-scene') === k; }, want, { timeout: 40000 });
    await page.waitForTimeout(want === 'dist' ? 2700 : 900);
    const f = await lit(); if (!f) break;
    seen[f.scene] = f;
    await page.screenshot({ path: path.join(process.env.NEON_SHOTS || TMP, 'start-14-intro-' + want + '.png') });
  }
  T.eq(Object.keys(seen), ['out', 'win', 'dist', 'sta', 'end'], '五幕都出現：城市外圍、車窗天際線、六區掠影、列車進站、歡迎');
  T.ok(Object.keys(seen).every((k) => seen[k].n > seen[k].tot * 0.03), '每一幕畫布上都有畫面（亮的像素：' + Object.keys(seen).map((k) => k + ' ' + Math.round(seen[k].n / seen[k].tot * 100) + '%').join('、') + '）');
  T.ok(seen.out && /列車/.test(seen.out.cap) && seen.dist && /區 · /.test(seen.dist.cap) && seen.sta && /進站/.test(seen.sta.cap), '字幕跟著場景換');
  await page.waitForSelector('.ns-intro', { state: 'detached', timeout: 40000 });
  await page.waitForTimeout(400);
  T.eq(await sheetCount(page), 0, '播完自動結束，面板關掉，回到城市');
  T.eq(await box('[data-ns="pill-setup"]'), null, '設定完成後膠囊不再出現');
  T.eq((await snap(page)).coin, 80000, '看演出不會改變任何數值');
  await shot(page, 'start-15-city-after');

  // ============================================================
  T.section('存檔與世界設定（城市選單 → start.saves）');
  await openSaves();
  T.eq([await sheetTitle(page), await topNs()], ['存檔與世界設定', 'saves'], '從城市選單打開');
  T.eq(await top().locator('[data-ns="slot"]').count(), 3, '三個手動存檔欄位');
  T.ok(/測試市民/.test(await sheetText(page)) && /第 1 天/.test(await sheetText(page)) && /80,000 NC/.test(await sheetText(page)), '顯示目前的進度');
  T.ok(!(await rows(page)).some((r) => /人生設定/.test(r.title)), '已經做過設定：沒有「補做人生設定」');
  await okLayout('存檔管理');
  await shot(page, 'start-16-saves-empty');
  await inSlot(1, '把目前進度存到這裡');
  await page.waitForFunction(() => !!localStorage.getItem('warmth.neon.slot.1'), null, { timeout: 15000 });
  await page.waitForTimeout(400);
  const sl1 = await slot(1), raw1 = JSON.parse(await ls('warmth.neon.slot.1'));
  T.eq([sl1.ok, sl1.sum.name, sl1.sum.day, sl1.sum.coin], [true, '測試市民', 1, 80000], '欄位 1：名字、天數、霓幣摘要');
  T.ok(Math.abs(sl1.at - Date.now()) < 120000 && raw1.v === 1 && raw1.save.v === 1 && raw1.save.ext.start.done === 1, '記下存檔時間；內容是 warmth.neon.save 的複本');
  T.eq(JSON.stringify(raw1.save), JSON.stringify(JSON.parse(await ls('warmth.neon.save'))), '跟自動存檔一模一樣');
  T.ok(/欄位 1：測試市民 · 第 1 天/.test(await sheetText(page)) && /存檔時間/.test(await sheetText(page)), '畫面更新');
  await okLayout('存檔管理（有存檔）');
  await shot(page, 'start-17-saves-slot1');

  T.section('匯出成 JSON 檔下載');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), inSlot(1, '匯出')]);
  const file = path.join(TMP, dl.suggestedFilename());
  await dl.saveAs(file);
  T.ok(/^neoncity-.+-day1\.json$/.test(dl.suggestedFilename()), '下載的檔名：' + dl.suggestedFilename());
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  T.eq([doc.app, doc.kind, doc.v, doc.sum.name, doc.sum.day, doc.save.coin], ['neon-city', 'save', 1, '測試市民', 1, 80000], '匯出檔的內容');
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), clickBtn(page, '匯出目前進度')]);
  T.ok(/\.json$/.test(dl2.suggestedFilename()), '目前的進度也能直接匯出');

  T.section('市民身分證（從存檔畫面點進去：id.card）');
  await clickRow(page, '市民身分證');
  T.eq([await sheetTitle(page), await topNs()], ['市民身分證', 'card'], '身分證畫面');
  const txtCard = await sheetText(page);
  T.ok(txtCard.indexOf(st1.id.no) >= 0 && /市民元年 4 月 7 日/.test(txtCard) && /舊巷市集區/.test(txtCard) && /正式市民/.test(txtCard), '編號、發證日（遊戲日曆）、行政區、身分狀態');
  const reRow = (await rows(page)).find((r) => /補發／換發身分證/.test(r.title));
  T.ok(reRow && reRow.dis && /市政府櫃台/.test(reRow.sub), '不在櫃台：補發按不下去，寫明要去市政府');
  T.ok(await page.evaluate(() => { const s = document.querySelector('.nui-sh[data-ns="card"] [data-ns="idcard"] svg'); return !!s && s.querySelectorAll('path').length > 8 && s.getBoundingClientRect().width > 300; }), '證件上有頭像');
  await okLayout('身分證');
  await shot(page, 'start-18-idcard');
  await closeAll(page);

  // ============================================================
  T.section('世界模式（start.modes）：換模式、冷卻');
  await openSaves();
  await clickRow(page, '世界模式');
  T.eq([await sheetTitle(page), await topNs()], ['世界模式', 'modes'], '世界模式畫面');
  rs = await rows(page);
  T.ok(/目前/.test(rs.find((r) => r.title === '輕鬆人生').right), '標出目前的模式');
  T.eq(rs.filter((r) => r.dis).map((r) => r.title), ['故事人生', '觀察者模式'], '故事人生（只能開局選）、觀察者模式（開發中）不能選');
  await okLayout('世界模式清單');
  await shot(page, 'start-19-modes');
  const keep = await snap(page);
  await clickRow(page, '沉浸人生');
  T.eq(await topNs(), 'mode-ask', '先確認');
  T.ok(/不會重新發放/.test(await sheetText(page)), '說明不會重新發放起始條件');
  await shot(page, 'start-20-mode-ask');
  await clickBtn(page, '確認更換');
  await page.waitForTimeout(400);
  const s2 = await snap(page);
  T.eq([(await status()).mode, s2.flags['start.mode'], (await store()).modeDay], ['immer', 'immer', 1], '換成沉浸人生：存檔與旗標都更新');
  T.eq([s2.coin, s2.skill, s2.inv, s2.items.length], [keep.coin, keep.skill, keep.inv, keep.items.length], '換模式不會重發霓幣、技能、物品');
  T.ok(/再過 7 天才能換/.test(await sheetText(page)), '寫明冷卻');
  T.eq((await rows(page)).filter((r) => !r.dis).map((r) => r.title), ['沉浸人生'], '冷卻中其他模式按不下去');
  T.eq(await page.evaluate(() => window.NeonStart.switchMode('easy').ok), false, '冷卻中直接呼叫也換不了');
  await closeAll(page);

  // ============================================================
  T.section('市政府櫃台（start.gov）：查看世界設定、換發身分證');
  await sleep();
  const d2 = await snap(page);
  T.eq(d2.day, 2, '睡到第 2 天');
  // 市政府場所還沒做好時，用掛點（跟場所呼叫的方式一樣，帶著 venue）
  await page.evaluate(() => window.NeonWorld.ui.open('start.gov', { venue: { id: 'core.cityhall', name: '新霓市市政府' } }));
  await page.waitForTimeout(400);
  T.eq([await sheetTitle(page), await topNs()], ['新霓市市政府', 'gov'], '市政府櫃台');
  const txtGov = await sheetText(page);
  T.ok(/市民服務櫃台/.test(txtGov) && /世界設定/.test(txtGov) && /沉浸人生/.test(txtGov) && /藝術創作者/.test(txtGov) && /商業家庭/.test(txtGov) && /天賦效果/.test(txtGov), '看得到世界設定與市民資料');
  await okLayout('市政府');
  await shot(page, 'start-21-gov');
  await clickRow(page, '補發／換發身分證');
  await page.waitForTimeout(500);
  const s3 = await snap(page), id3 = (await status()).id;
  T.eq([s3.coin, s3.min, id3.n, id3.no, id3.day], [d2.coin - 60, d2.min + 15, 2, st1.id.no, 2], '換發：工本費 60 NC、15 分鐘；編號不變、發證日更新');
  T.eq((await ledger())[0].memo, '身分證換發工本費', '帳本記了工本費');
  T.eq(s3.items.filter((x) => x.id === 'start.idcard').length, 1, '收藏裡還是一張身分證');
  T.eq(await topNs(), 'card', '辦完直接看新的證');
  T.ok(/第 2 次發證/.test(await sheetText(page)) && /市民元年 4 月 8 日/.test(await sheetText(page)), '新證：第 2 次發證、發證日是今天');
  T.ok((await rows(page)).find((r) => /補發／換發身分證/.test(r.title)).dis, '同一天不能再辦');
  await shot(page, 'start-22-idcard-reissued');
  await closeAll(page);
  await page.evaluate(() => window.NeonWorld.ui.open('id.card', { venue: 'core.cityhall' }));
  await page.waitForTimeout(300);
  T.eq(await topNs(), 'card', 'id.card 掛點（帶 venue）開得起來');
  await closeAll(page);

  // ============================================================
  T.section('存檔：匯入、讀取（重新載入）、刪除');
  await openSaves();
  T.ok(/第 2 天/.test(await sheetText(page)), '目前的進度是第 2 天');
  await inSlot(2, '把目前進度存到這裡');
  await page.waitForFunction(() => !!localStorage.getItem('warmth.neon.slot.2'), null, { timeout: 15000 });
  await page.waitForTimeout(400);
  T.eq([(await slot(2)).sum.day, (await slot(1)).sum.day], [2, 1], '欄位 2 存了第 2 天；欄位 1 還是第 1 天');
  // 匯入壞檔案
  await top().locator('input.ns-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"neon-city","kind":"save","save":{"v":1}}') });
  await page.waitForSelector('.nui-sh[data-ns="import-bad"]', { timeout: 10000 });
  T.ok(/不能匯入/.test(await sheetTitle(page)), '格式不對的檔案：說明不能匯入');
  T.eq(await slot(3), null, '沒有匯入任何東西');
  await shot(page, 'start-23-import-bad');
  await top().locator('.nui-x').first().click(); await page.waitForTimeout(300);
  // 匯入剛才下載的檔案
  await top().locator('input.ns-file').setInputFiles(file);
  await page.waitForSelector('.nui-sh[data-ns="import"]', { timeout: 10000 });
  T.ok(/測試市民 · 第 1 天/.test(await sheetText(page)) && /會蓋掉：測試市民 · 第 2 天/.test(await sheetText(page)), '匯入：顯示檔案的摘要，有資料的欄位寫明會蓋掉');
  await okLayout('匯入');
  await shot(page, 'start-24-import');
  await clickRow(page, '放進欄位 3');
  T.eq([(await slot(3)).ok, (await slot(3)).sum.day, (await slot(3)).sum.coin], [true, 1, 80000], '匯入到欄位 3');
  T.eq((await snap(page)).day, 2, '匯入不會直接換掉目前的進度');
  await shot(page, 'start-25-saves-full');
  // 刪除欄位 2
  await inSlot(2, '刪除');
  T.eq(await topNs(), 'confirm', '刪除之前先確認');
  await clickBtn(page, '取消');
  T.ok(!!(await slot(2)), '取消就不刪');
  await inSlot(2, '刪除'); await clickBtn(page, '刪除');
  T.eq([await slot(2), !!(await slot(1)), !!(await slot(3))], [null, true, true], '欄位 2 清空，其他不受影響');
  // 讀取欄位 3（第 1 天、80,000）
  await inSlot(3, '讀取');
  T.eq(await topNs(), 'confirm', '讀取之前先確認');
  T.ok(/目前的進度（測試市民 · 第 2 天）會換成這一格/.test(await sheetText(page)), '說明目前的進度會被換掉');
  await shot(page, 'start-26-load-confirm');
  await Promise.all([page.waitForNavigation({ timeout: 30000 }), clickBtn(page, '讀取並重新載入')]);
  const cont = page.locator('button', { hasText: '繼續 ·' }).first();
  await cont.waitFor({ state: 'visible', timeout: 30000 });
  T.ok(/第 1 天/.test(await cont.innerText()), '重新載入後標題畫面的存檔是第 1 天');

  T.section('標題畫面的「存檔與設定」');
  await page.waitForSelector('#tisaves', { state: 'visible', timeout: 30000 });
  await shot(page, 'start-27-title');
  await page.locator('#tisaves').click();
  await page.waitForSelector('.nui-sh[data-ns="saves"]', { timeout: 10000 });
  T.eq(await sheetTitle(page), '存檔與設定', '標題畫面也能開存檔管理');
  T.ok(/欄位 1：測試市民 · 第 1 天/.test(await sheetText(page)) && /欄位 3：測試市民 · 第 1 天/.test(await sheetText(page)) && /欄位 2：空的/.test(await sheetText(page)), '欄位都還在（重新整理後還在）');
  T.ok(!(await rows(page)).some((r) => r.title === '世界模式'), '標題畫面沒有世界模式那幾列');
  await okLayout('標題畫面的存檔管理');
  await shot(page, 'start-28-title-saves');
  await closeAll(page);
  await cont.click();
  await waitCity(page);
  const s4 = await snap(page), st4 = await status();
  T.eq([s4.day, s4.coin, st4.mode, st4.id.n, st4.done], [1, 80000, 'easy', 1, true], '讀取成功：回到第 1 天、80,000 NC、輕鬆人生、第 1 次發證的身分證');
  T.eq(await box('[data-ns="pill-setup"]'), null, '讀回來的進度已經做過設定：沒有膠囊');
  T.eq(await box('[data-ns="pill-away"]'), null, '剛剛才離開：沒有「歡迎回來」');

  // ============================================================
  T.section('入城演出：跳過、減少動態');
  await openSaves();
  await clickRow(page, '重看入城演出');
  await page.waitForSelector('.ns-intro', { timeout: 5000 });
  await page.waitForTimeout(600);
  await page.locator('.ns-intro .ns-skip').click();
  await page.waitForSelector('.ns-intro', { state: 'detached', timeout: 5000 });
  T.eq(await topNs(), 'saves', '按跳過立刻結束，回到原本的畫面');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await clickRow(page, '重看入城演出');
  await page.waitForSelector('.ns-intro', { timeout: 5000 });
  T.eq(await page.evaluate(() => document.querySelector('.ns-intro').getAttribute('data-mode')), 'still', '減少動態：改成一張一張的靜態畫面');
  const nx = await box('.ns-intro .ns-next');
  T.ok(nx && nx.w >= 44 && nx.h >= 44, '下一幕按鈕至少 44px');
  const stills = [];
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(250);
    stills.push(await page.evaluate(() => document.querySelector('.ns-intro').getAttribute('data-scene')));
    await page.screenshot({ path: path.join(process.env.NEON_SHOTS || TMP, 'start-29-still-' + (i + 1) + '.png') });
    await page.locator('.ns-intro .ns-next').click();
  }
  T.eq(stills, ['out', 'win', 'dist', 'sta', 'end'], '五張靜態畫面照順序');
  await page.waitForSelector('.ns-intro', { state: 'detached', timeout: 5000 });
  T.ok(true, '最後一張按「進入城市」結束');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await closeAll(page);

  // ============================================================
  T.section('離線回來：只有說明，沒有收入');
  await page.waitForTimeout(800);
  const before = await snap(page);
  // 頁面關掉的時候會記下「現在」；這裡模擬真的離開了 5 小時 20 分：等舊頁面關掉之後、新頁面的程式還沒跑之前，把那個時間往前撥
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('neon-e2e-away')) { sessionStorage.setItem('neon-e2e-away', '1'); localStorage.setItem('warmth.neon.seen', String(Date.now() - (5 * 3600000 + 20 * 60000))); } } catch (e) {} });
  await reload(page, { quiet: true });
  await page.waitForSelector('[data-ns="pill-away"]', { timeout: 15000 });
  T.ok(/你離開了 5 小時 2\d 分/.test(await page.locator('[data-ns="pill-away"]').innerText()) && /城市照常運轉/.test(await page.locator('[data-ns="pill-away"]').innerText()), '回來時的小膠囊：離開了多久、城市照常運轉');
  T.eq(await sheetCount(page), 0, '不會自動跳出面板');
  const after = await snap(page);
  T.eq([after.coin, after.day, after.min, after.items.length, after.inv, after.skill, after.fans], [before.coin, before.day, before.min, before.items.length, before.inv, before.skill, before.fans], '離開 5 小時：霓幣、時間、物品、技能都沒變（沒有離線收入）');
  T.eq((await ledger()).filter((e) => e.day === after.day && e.amt > 0 && e.src !== 'start').length, 0, '帳本沒有多出任何收入');
  await shot(page, 'start-30-away-pill');
  await page.locator('[data-ns="pill-away"] .ns-pill-b').click();
  await page.waitForSelector('.nui-sh[data-ns="away"]');
  T.ok(/你離開了 5 小時/.test(await sheetText(page)) && /這段時間城市照常運轉/.test(await sheetText(page)) && /沒有任何收入、道具或進度變化/.test(await sheetText(page)), '摘要：離開多久、城市照常運轉、沒有收入');
  await okLayout('歡迎回來');
  await shot(page, 'start-31-away');
  await clickRow(page, '離線時的城市');
  T.eq((await rows(page)).map((r) => [r.title, r.dis]), [['完全暫停', false], ['輕度模擬', true], ['持續世界', true], ['自訂模式', true]], '四種離線模式：只有完全暫停能用，其他標示開發中');
  await shot(page, 'start-32-offline');
  await closeAll(page);
  T.eq(await box('[data-ns="pill-away"]'), null, '看過之後膠囊收掉');
  T.eq((await snap(page)).coin, before.coin, '看完摘要霓幣還是一樣');

  // ============================================================
  T.section('舊存檔（沒做過設定的人生）：不強迫，只在選單裡有「補做人生設定」');
  await page.waitForTimeout(700);
  await page.evaluate(() => sessionStorage.setItem('neon-e2e-patch', JSON.stringify({ coin: 4321, ext: { start: null }, items: [], skill: {}, flags: {} })));
  await reload(page, { wait: 0, quiet: true });
  await page.waitForTimeout(800);
  const stOld = await status();
  T.eq([stOld.born, stOld.pending, stOld.done], [false, false, false], '這份存檔沒有設定紀錄');
  T.eq([await box('[data-ns="pill-setup"]'), await sheetCount(page)], [null, 0], '舊存檔：沒有膠囊、沒有自動跳出的面板');
  await openSaves();
  const rowOld = (await rows(page)).find((r) => r.title === '補做人生設定');
  T.ok(rowOld && !rowOld.dis, '存檔與世界設定裡有「補做人生設定」');
  await shot(page, 'start-33-old-save-entry');
  await clickRow(page, '補做人生設定');
  T.eq([await topNs(), await stepOf()], ['setup', 'mode'], '點了開始流程');
  await clickRow(page, '科技人生'); await clickBtn(page, '下一步');
  await clickRow(page, '科技人才'); await clickBtn(page, '下一步');
  await clickRow(page, '商業家庭');
  T.ok(/起始資金不再調整/.test(await sheetText(page)), '說明舊存檔的霓幣不會變');
  await clickBtn(page, '下一步');
  await clickBtn(page, '自己選一個普通天賦');
  await clickRow(page, '愛動手');
  await shot(page, 'start-34-self-pick');
  await clickBtn(page, '下一步'); await clickBtn(page, '幫我平均分配'); await clickBtn(page, '下一步');
  T.ok(/不變（4,321NC）/.test((await sheetText(page)).replace(/\s+/g, '')), '確認頁：霓幣不變');
  const draft5 = await page.evaluate(() => JSON.parse(JSON.stringify(window.NeonWorld.store('start').get().draft)));
  const want5 = await page.evaluate((d) => window.NeonStart.R.skillXp(d), draft5);
  await clickBtn(page, '確認，開始這段人生');
  await page.waitForTimeout(400);
  const s5 = await snap(page), st5 = await status();
  T.eq([s5.coin, st5.done, st5.mode, st5.talent, s5.items.some((x) => x.id === 'start.idcard'), JSON.stringify(Object.keys(s5.skill).sort().map((k) => [k, s5.skill[k]])) === JSON.stringify(Object.keys(want5).sort().map((k) => [k, want5[k]]))], [4321, true, 'tech', 'tinker', true, true], '補做完成：霓幣不變（沒有多拿 80,000），模式、天賦、身分證、技能都套用');
  T.eq(await top().locator('button.nui-b', { hasText: '搭列車進城' }).count(), 0, '補做的不播入城演出');
  await clickBtn(page, '完成');
  await page.waitForTimeout(300);
  T.eq(await topNs(), 'saves', '回到存檔與世界設定');
  T.ok(!(await rows(page)).some((r) => /人生設定/.test(r.title)), '做完之後入口不見了（只有一次）');
  await closeAll(page);
  await reload(page, { quiet: true });
  const st6 = await status();
  T.eq([st6.done, st6.mode, st6.talent, (await snap(page)).coin], [true, 'tech', 'tinker', 4321], '重新整理之後都還在');

  // ============================================================
  T.section('頁面沒有錯誤');
  T.eq(env.errors, [], '沒有沒接住的錯誤、console.error、載不到的檔案');
  T.eq(env.warns.filter((w) => /新霓市人生設定/.test(w)), [], '這個系統沒有印警告');
} catch (e) {
  T.ok(false, '測試中斷：' + ((e && e.stack) || e));
  try { await shot(page, 'start-99-crash'); } catch (e2) {}
}
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
await env.finish(T);
