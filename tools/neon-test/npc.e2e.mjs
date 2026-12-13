// 市民系統（os/neon/sys/npc.js）瀏覽器端到端測試：通訊錄 → 認識一個人 → 話題（每日上限）→ 送禮（扣背包）→ 邀約（共同回憶）→ 重新整理後還在
//   node tools/neon-test/npc.e2e.mjs        （截圖放在 NEON_SHOTS 或系統暫存資料夾）
import { openCity, checks, sheetText, sheetTitle, closeAll, snap, reload, shot, rows } from './lib.mjs';

const T = checks('市民系統');
const env = await openCity({ quiet: true, coin: 6000, seed: { dist: 'alley', loc: 0, min: 18 * 60, inv: { 'gift.flower': 2, 'cvs.pudding': 3, 'tea.jasmine': 2 } } });
const { page } = env;
const top = () => page.locator('.nui-ov').last();
const R = (id) => page.evaluate((i) => window.NeonNPC.rel(i), id);
async function tap(sel, text) {
  const b = text ? top().locator(sel, { hasText: text }).first() : top().locator(sel).first();
  await b.scrollIntoViewIfNeeded();
  await b.click();
  await page.waitForTimeout(350);
}

try {
  T.section('載入');
  const info = await page.evaluate(() => ({ has: !!window.NeonNPC, ok: window.NeonWorld.bootInfo.ok, hooks: ['npc.card', 'npc.list', 'npc.invite'].map((k) => window.NeonWorld.ui.has(k)), n: window.NeonNPC ? window.NeonNPC.all().length : 0 }));
  T.ok(info.has, 'NeonNPC 載入了');
  T.ok(info.ok.indexOf('sys/npc.js') >= 0, 'world.js 的開機清單載到 sys/npc.js');
  T.eq(info.hooks, [true, true, true], '三個掛點都登記了');
  T.ok(info.n >= 110, '名冊 ' + info.n + ' 人');
  const s0 = await snap(page);
  T.eq([s0.dist, s0.locName, s0.min], ['alley', '舊巷夜市', 1080], '站在舊巷夜市、18:00');

  T.section('通訊錄 → 這附近 → 認識一個人');
  await page.evaluate(() => window.NeonWorld.ui.open('npc.list', {}));
  await page.waitForTimeout(400);
  T.eq(await sheetTitle(page), '認識的人', '通訊錄開起來了');
  T.ok(/還沒有認識任何人/.test(await sheetText(page)), '一開始沒有認識的人');
  await tap('button.nnp-chip', '這附近');
  const nearRows = (await rows(page)).filter((r) => /還沒說過話/.test(r.title));
  T.ok(nearRows.length > 0, '這附近有 ' + nearRows.length + ' 個人');
  T.ok(nearRows.every((r) => r.h >= 44), '清單列至少 44px 高');
  // 挑一位現在沒在上班的成年人
  const pickName = await page.evaluate((titles) => {
    const N = window.NeonNPC, s = window.NeonHost.snap();
    const p = N.all().find((x) => x.adult && titles.some((t) => t.indexOf(x.n) === 0) && N.where(x.id).kind !== 'work' && N.where(x.id).spot === s.locName);
    return p ? p.n : '';
  }, nearRows.map((r) => r.title));
  T.ok(!!pickName, '挑一位沒在上班的人：' + pickName);
  await tap('button.nui-row', pickName);
  const id = await page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); return a[a.length - 1].getAttribute('data-npc'); });
  T.ok(!!id, '聊天畫面打開了（' + id + '）');
  T.eq(await page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); return a[a.length - 1].getAttribute('data-nnp'); }), 'talk', '是聊天畫面');
  const r0 = await R(id);
  T.eq(r0.met, 1, '開口就認識了（rel().met === 1）');
  T.ok(/你認識了/.test(await sheetText(page)), '畫面上寫「你認識了…」');
  await shot(page, 'npc-talk-1');

  T.section('話題：每天第一次才有效果，有上限');
  const cap = await page.evaluate(() => window.NeonNPC.R.CAP);
  const m0 = (await snap(page)).min;
  await tap('button[data-topic="daily"]');
  const r1 = await R(id);
  T.eq(r1.fam, r0.fam + 2, '聊日常：熟悉 +2');
  T.eq((await snap(page)).min, m0 + 5, '過了 5 分鐘');
  T.ok((await top().locator('.nnp-b.me').count()) >= 1, '對話紀錄有你說的話');
  await tap('button[data-topic="daily"]');
  T.eq((await R(id)).fam, r1.fam, '同一個話題再聊：關係不變');
  T.eq((await snap(page)).min, m0 + 5, '也不花時間');
  for (const k of ['here', 'hobby', 'city', 'work']) await tap('button[data-topic="' + k + '"]');
  const r2 = await R(id);
  T.ok(r2.fam - r0.fam <= cap[0] && r2.fam - r0.fam >= 4, '熟悉度一天最多 +' + cap[0] + '（實際 +' + (r2.fam - r0.fam) + '）');
  T.ok(/熟悉今天已經加到上限了/.test(await sheetText(page)), '畫面上說熟悉度今天加到上限了');
  T.ok((await top().locator('button[data-topic="deep"][disabled]').count()) === 1, '深談還沒解鎖（灰的）');
  const chipH = await top().locator('button.nnp-chip').first().evaluate((e) => e.getBoundingClientRect().height);
  T.ok(chipH >= 44, '話題膠囊至少 44px 高（' + chipH + '）');
  await shot(page, 'npc-talk-2');

  T.section('送禮：從背包扣掉');
  await tap('button.nui-row', '送禮');
  T.ok(/送禮給/.test(await sheetTitle(page)), '送禮畫面');
  await shot(page, 'npc-gift');
  await tap('button.nui-row', '小花束');
  const s2 = await snap(page);
  T.eq(s2.inv['gift.flower'], 1, '小花束剩 1 束');
  T.ok(/送給你，小花束/.test(await sheetText(page)), '聊天紀錄有送禮與對方的回應');
  const gw = await top().locator('button.nui-row', { hasText: '送禮' }).first().isDisabled();
  T.ok(gw, '一天只能送一次（按鈕變灰）');

  T.section('邀約：一起做一件事、記下共同回憶');
  await closeAll(page);
  // 準備情境：直接把關係調到「熟人」（只用來測試）
  await page.evaluate((i) => { const st = window.NeonWorld.store('npc'), x = st.get(); const r = x.r[i]; r[1] = 40; r[2] = 30; r[3] = 10; r[4] = 30; st.save(); }, id);
  const pick = await page.evaluate((i) => { const N = window.NeonNPC; const a = N.acts(i).find((x) => !x.why && x.need <= 2 && !N.R.busy(i, x.k)); return a ? { k: a.k, n: a.n, cost: a.cost } : null; }, id);
  T.ok(!!pick, '有可以一起做的事：' + (pick && pick.n));
  await page.evaluate((i) => window.NeonWorld.ui.open('npc.invite', { arg: i }), id);
  await page.waitForTimeout(400);
  T.ok(/邀請/.test(await sheetTitle(page)), '邀約畫面');
  const ir = await rows(page);
  T.ok(ir.length >= 10 && ir.some((r) => r.dis && /以後|不適合|時間/.test(r.sub)), '列出全部活動，不行的寫原因');
  await shot(page, 'npc-invite');
  const c0 = (await snap(page)).coin;
  await tap('button.nui-row', pick.n);
  const txt = await sheetText(page);
  T.ok(/記下了一則共同回憶/.test(txt), '對方答應，記下共同回憶');
  await shot(page, 'npc-invite-done');
  const r3 = await R(id);
  T.ok(r3.mem.length === 1 && /^一起在/.test(r3.mem[0]), '共同回憶：' + r3.mem[0]);
  T.eq((await snap(page)).coin, c0 - pick.cost, '付了 ' + pick.cost + ' NC');
  T.ok(r3.sync > 0, '默契增加了');
  await tap('button.nui-b', '好');
  await closeAll(page);

  T.section('檔案卡');
  await page.evaluate((i) => window.NeonNPC.card(i), id);
  await page.waitForTimeout(400);
  const ct = await sheetText(page);
  T.ok(/共同回憶/.test(ct) && ct.indexOf(r3.mem[0]) >= 0, '檔案卡列出共同回憶');
  T.ok(/熟悉/.test(ct) && /信任/.test(ct) && /默契/.test(ct) && /親近/.test(ct), '四個關係維度');
  await shot(page, 'npc-card');
  await page.locator('.nui-ov').last().locator('.nui-bd').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await shot(page, 'npc-card-bottom');
  await closeAll(page);

  T.section('重新整理後還在');
  await reload(page, { quiet: true });
  const r4 = await R(id);
  T.eq(r4.mem, r3.mem, '共同回憶還在');
  T.eq([r4.fam, r4.trust, r4.sync, r4.close, r4.met], [r3.fam, r3.trust, r3.sync, r3.close, r3.met], '關係數值還在');
  T.eq((await snap(page)).inv['gift.flower'], 1, '送掉的花沒有回來');
  await page.evaluate(() => window.NeonWorld.ui.open('npc.list', {}));
  await page.waitForTimeout(400);
  const lr = await rows(page);
  T.ok(lr.some((r) => r.title.indexOf(pickName) === 0 && r.right === r4.levelName), '通訊錄列出' + pickName + '（' + r4.levelName + '）');
  await shot(page, 'npc-list');
  await closeAll(page);
  const ph = await page.evaluate(() => { const P = window.NeonPhone; if (!P || typeof P.apps !== 'function') return null; try { return P.apps().map((a) => a.id || a); } catch (e) { return null; } });
  if (ph) T.ok(ph.indexOf('contacts') >= 0, '手機有「通訊錄」App');
  else T.ok(true, '（手機系統還沒載入：通訊錄 App 之後在 W.ready 登記）');

  T.section('沒有錯誤');
  T.eq(env.errors, [], '沒有錯誤（' + env.errors.slice(0, 3).join(' | ') + '）');
} catch (e) {
  T.ok(false, '測試中斷：' + ((e && e.stack) || e));
  try { await shot(page, 'npc-fail'); } catch (e2) {}
}
await env.finish(T);
