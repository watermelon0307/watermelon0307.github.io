// 新霓市・手機 NEON OS（os/neon/sys/phone.js）的瀏覽器端到端測試
//   node tools/neon-test/phone.e2e.mjs            （NEON_SHOTS=資料夾 可以指定截圖放哪裡）
// 從城市行動「手機」打開桌面 → 已登記與「開發中」的 App → 設定（主題、桌布、字級、聲音）重新整理後還在 →
// 時鐘「等 30 分鐘」真的讓時間往前、鬧鐘 → 備忘錄新增／編輯／刪除 → 通知（城市橫幅、通知中心、點了開 App）→ NEON FOOD 不能開。
import { openCity, checks, act, sheetTitle, sheetCount, rows, closeAll, snap, reload, shot, wait } from './lib.mjs';

const T = checks('手機 NEON OS');
const env = await openCity({ age: 24, quiet: true, seed: { day: 3, min: 600 } });
const { page } = env;
const ev = (fn, arg) => page.evaluate(fn, arg);
const top = () => page.locator('.nui-ov').last();
async function tap(sel, what) { const b = top().locator(sel).first(); if (!(await b.count())) throw new Error('最上層畫面找不到 ' + (what || sel) + '（' + (await sheetTitle(page)) + '）'); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(420); }
const icon = (id) => tap('[data-app="' + id + '"]', 'App ' + id);
async function row(text) { const b = top().locator('button.nui-row', { hasText: text }).first(); if (!(await b.count())) throw new Error('找不到清單列：' + text + '（' + (await sheetTitle(page)) + '）'); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(420); }
async function btn(text) { const b = top().locator('button.nui-b', { hasText: text }).first(); if (!(await b.count())) throw new Error('找不到按鈕：' + text + '（' + (await sheetTitle(page)) + '）'); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(420); }
async function chip(text) { const b = top().locator('button.nui-chip', { hasText: text }).first(); if (!(await b.count())) throw new Error('找不到膠囊：' + text); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(380); }
async function back() { await top().locator('.nui-x').first().click(); await wait(380); }
const store = () => ev(() => JSON.parse(JSON.stringify(window.NeonWorld.store('phone').get())));
// 最上層畫面裡太小的按鈕（高度不到 44）
const small = () => ev(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return []; return [...a[a.length - 1].querySelectorAll('button, input, textarea')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().height)); });
const overflow = () => ev(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return 0; const bd = a[a.length - 1].querySelector('.nui-bd'); return bd ? Math.max(0, bd.scrollWidth - bd.clientWidth) : 0; });
async function look(name) {
  const sm = await small(), of = await overflow();
  T.ok(sm.length === 0, name + '：按鈕都夠大（≥44px）' + (sm.length ? ' → ' + sm.join('、') : ''));
  T.ok(of <= 1, name + '：沒有左右超出畫面' + (of > 1 ? '（多 ' + of + 'px）' : ''));
  await shot(page, 'phone-' + name);
}

try {
  T.section('從城市行動打開手機');
  const boot = await ev(() => ({ phone: !!(window.NeonPhone && window.NeonPhone.v), hook: window.NeonWorld.ui.has('phone.open'), sys: window.NeonWorld.sysList().indexOf('phone') >= 0 }));
  T.eq(boot, { phone: true, hook: true, sys: true }, 'NeonPhone 載入、登記 phone 系統與 phone.open 掛點');
  await act(page, '手機');
  T.eq(await sheetCount(page), 1, '按「手機」打開一層畫面');
  T.ok(await top().locator('.nph-home').count() === 1, '是手機桌面');
  const s0 = await snap(page);
  const status = await top().locator('[data-k="status"]').innerText();
  T.ok(status.indexOf(s0.hhmm) >= 0 && /%/.test(status) && /°/.test(status), '狀態列：遊戲時間、氣溫、電量（' + status.replace(/\s+/g, ' ') + '）');
  T.ok(status.indexOf(Math.round(s0.en) + '%') >= 0, '電量就是精力 ' + Math.round(s0.en) + '%');

  T.section('已登記的 App 與「開發中」');
  const apps = await ev(() => window.NeonPhone.apps().map((a) => ({ id: a.id, ok: a.ok, via: a.via })));
  const dom = await ev(() => [...document.querySelectorAll('.nui-ov .nph-home [data-app]')].map((b) => ({ id: b.getAttribute('data-app'), dis: b.disabled, soon: /開發中/.test(b.textContent), h: Math.round(b.getBoundingClientRect().height) })));
  T.eq(dom.length, 40, '桌面上有 40 個圖示（24 個規格 App ＋ 16 個手機工具與其他）');
  T.eq(dom.filter((d) => d.dis === apps.find((a) => a.id === d.id).ok).map((d) => d.id), [], '能不能按跟 NeonPhone.apps() 的 ok 一致');
  T.ok(dom.filter((d) => d.dis).every((d) => d.soon), '按不下去的都寫著「開發中」');
  T.ok(dom.filter((d) => !d.dis).every((d) => !d.soon), '可以按的沒有寫「開發中」');
  T.ok(dom.every((d) => d.h >= 44), '圖示都至少 44px 高');
  const okIds = apps.filter((a) => a.ok).map((a) => a.id);
  ['wallet', 'bank', 'stock', 'shop', 'news', 'calendar', 'settings', 'clock', 'notes', 'calc', 'map'].forEach((id) => T.ok(okIds.indexOf(id) >= 0, '可以開：' + id));
  T.eq(await ev(() => window.NeonPhone.apps().filter((a) => a.reg && window.NeonPhone.RESERVED.indexOf(a.id) < 0).map((a) => a.id)), [], '系統登記的 App 都在保留清單裡');
  console.log('    已接上：' + apps.filter((a) => a.ok).map((a) => a.id + '(' + a.via + ')').join(' '));
  console.log('    開發中：' + apps.filter((a) => !a.ok).map((a) => a.id).join(' '));
  T.eq(await top().locator('[data-app="food"]').isDisabled(), true, 'NEON FOOD（外賣）是灰的、按不下去');
  T.ok(/開發中/.test(await top().locator('[data-app="food"]').innerText()), 'NEON FOOD 寫「開發中」');
  T.eq(await ev(() => window.NeonPhone.open('food')), false, 'NeonPhone.open("food") 打不開');
  T.eq(await ev(() => window.NeonPhone.app({ id: 'food', n: '外賣', open: function () {} })), false, '別的系統也不能登記 NEON FOOD');
  T.eq(await sheetCount(page), 1, '還是只有桌面一層');
  const dockBottom = await ev(() => { const d = document.querySelector('.nui-ov .nph-dock'); return d ? Math.round(d.getBoundingClientRect().bottom) : 9999; });
  T.ok(dockBottom <= 844, '390×844 上不用捲動就看得到停靠列（底部 ' + dockBottom + 'px）');
  await look('home-neon');
  // 第 2 頁
  await top().locator('.nph-dot').nth(1).click(); await wait(700);
  const sl = await ev(() => document.querySelector('.nui-ov .nph-pages').scrollLeft);
  T.ok(sl > 100, '點第 2 個頁點，桌面捲到第 2 頁');
  T.eq(await top().locator('.nph-dot').nth(1).getAttribute('aria-current'), 'true', '頁點跟著變');
  await shot(page, 'phone-home-page2');
  await top().locator('.nph-dot').nth(0).click(); await wait(600);
  // 打開一個系統登記的 App：疊在桌面上，關掉回到桌面
  await icon('wallet');
  T.eq(await sheetCount(page), 2, '錢包疊在桌面上');
  T.ok((await sheetTitle(page)).length > 0, '錢包的畫面：' + (await sheetTitle(page)));
  await back();
  T.eq(await sheetCount(page), 1, '關掉錢包回到桌面');

  T.section('設定：主題、桌布、字級、聲音，重新整理後還在');
  await icon('settings');
  T.eq(await sheetTitle(page), '設定', '打開設定');
  await look('settings-neon');
  await chip('深色');
  T.ok(await ev(() => /t-dark/.test(document.querySelectorAll('.nui-ov .nui-sh')[1].className)), '設定畫面換成深色');
  await tap('[data-wall="aurora"]', '桌布 瀾核極光');
  await back();
  T.ok(await ev(() => /t-dark/.test(document.querySelector('.nui-ov .nph-home').className)), '桌面也換成深色');
  await look('home-dark');
  await icon('settings');
  await chip('淺色');
  await tap('[data-wall="mint"]', '桌布 薄荷汽水');
  await chip('大');
  await row('聲音');
  T.eq(await top().locator('button.nui-b', { hasText: '播放測試音' }).isDisabled(), true, '聲音關掉時「播放測試音」按不下去');
  await look('settings-light');
  await back();
  await look('home-light');
  const set1 = await ev(() => window.NeonPhone.settings());
  T.eq([set1.theme, set1.wall, set1.size, set1.sound], ['light', 'mint', 'l', false], '設定存好了');
  T.eq(await ev(() => window.NeonMini && window.NeonMini.kit && typeof window.NeonMini.kit.sound === 'function' ? window.NeonMini.kit.sound() : false), false, '小遊戲的聲音跟著手機靜音');
  await closeAll(page);
  await reload(page, { quiet: true });
  const set2 = await ev(() => window.NeonPhone.settings());
  T.eq([set2.theme, set2.wall, set2.size, set2.sound], ['light', 'mint', 'l', false], '重新整理之後設定還在');
  await act(page, '手機');
  T.ok(await ev(() => { const h = document.querySelector('.nui-ov .nph-home'); return !!h && /t-light/.test(h.className) && /fs-l/.test(h.className); }), '重新整理之後桌面照設定顯示');
  // 換回霓虹主題、打開聲音，後面的截圖用預設樣子
  await icon('settings'); await chip('霓虹'); await tap('[data-wall="night"]'); await chip('標準'); await row('聲音');
  T.eq(await top().locator('button.nui-b', { hasText: '播放測試音' }).isDisabled(), false, '聲音打開後可以播放測試音');
  await btn('播放測試音');
  await row('關於手機');
  const about = await top().innerText();
  T.ok(/NEON OS 1\.0/.test(about) && /存檔使用量/.test(about) && /phone/.test(about) && /world/.test(about), '關於手機：列出存檔裡每一份資料的大小');
  await look('about');
  await closeAll(page);

  T.section('時鐘：等 30 分鐘、鬧鐘');
  await act(page, '手機');
  await icon('clock');
  T.eq(await sheetTitle(page), '時鐘', '打開時鐘');
  const m0 = (await snap(page)).min;
  // 鬧鐘設在 20 分鐘後
  const alarmAt = m0 + 20, hhmm = String(Math.floor(alarmAt / 60)).padStart(2, '0') + ':' + String(alarmAt % 60).padStart(2, '0');
  await top().locator('input[data-k="al-time"]').fill(hhmm);
  await top().locator('input[data-k="al-name"]').fill('去寄信');
  await btn('新增鬧鐘');
  T.eq((await store()).al.map((a) => [a.hm, a.n, a.on]), [[alarmAt, '去寄信', 1]], '鬧鐘存好了');
  await look('clock');
  await row('等 30 分鐘');
  const s1 = await snap(page);
  T.eq(s1.min - m0, 30, '等 30 分鐘：遊戲時間真的往前 30 分（' + s0.hhmm + ' 起算）');
  T.ok(await top().locator('[data-k="now"]').innerText() === s1.hhmm, '時鐘畫面的時間跟著變');
  const nf = (await store()).nf;
  T.ok(nf.some((n) => n.app === 'clock' && /去寄信/.test(n.text)), '時間走過鬧鐘：手機收到鬧鐘通知');
  await closeAll(page);

  T.section('備忘錄：新增、編輯、刪除');
  await act(page, '手機');
  await icon('notes');
  T.eq(await sheetTitle(page), '備忘錄', '打開備忘錄');
  await btn('新增備忘');
  await top().locator('textarea[data-k="note-text"]').fill('週末去海堤看日落\n記得帶相機');
  await look('note-edit');
  await btn('儲存');
  T.eq((await store()).notes.map((n) => n.t), ['週末去海堤看日落\n記得帶相機'], '新增：存進去了');
  T.ok((await rows(page)).some((r) => r.title.indexOf('週末去海堤看日落') === 0), '清單上看得到第一行');
  await row('週末去海堤看日落');
  await top().locator('textarea[data-k="note-text"]').fill('週日去海堤看日落');
  await btn('儲存');
  T.eq((await store()).notes.map((n) => n.t), ['週日去海堤看日落'], '編輯：改好了');
  await look('notes');
  await row('週日去海堤看日落');
  await btn('刪除');
  T.eq((await store()).notes, [], '刪除：沒有了');
  await closeAll(page);

  T.section('計算機');
  await act(page, '手機');
  await icon('calc');
  for (const k of ['1', '2', '+', '7', '×', '2', '=']) await top().locator('[data-key="' + k + '"]').click();
  T.eq(await top().locator('[data-k="calc-disp"]').innerText(), '38', '12 + 7 × 2 照按的順序算出 38');
  await look('calc');
  await closeAll(page);

  T.section('通知：城市橫幅、通知中心、點了打開 App');
  T.eq(await ev(() => window.NeonPhone.notify({ app: 'clock', text: '測試：記得把衣服收進來', key: 'e2e.1' })), true, '送出一則通知');
  T.eq(await ev(() => window.NeonPhone.notify({ app: 'clock', text: '再送一次', key: 'e2e.1' })), false, '同一個 key 不重複');
  await page.locator('#nph-ban').waitFor({ state: 'visible', timeout: 5000 });
  T.ok(/記得把衣服收進來/.test(await page.locator('#nph-ban').innerText()), '城市裡出現橫幅');
  const bh = await page.locator('#nph-ban').boundingBox();
  T.ok(bh && bh.height >= 44, '橫幅夠大可以點');
  await shot(page, 'phone-banner');
  await page.locator('#nph-ban').click(); await wait(600);
  T.eq(await sheetCount(page), 2, '點橫幅：打開手機桌面＋時鐘');
  T.eq(await sheetTitle(page), '時鐘', '打開的是通知的 App');
  await back();
  await ev(() => { window.NeonPhone.notify({ app: 'bank', text: '帳單：本月水電費 320 NC，三天內到期', key: 'e2e.2' }); window.NeonPhone.notify({ app: 'shop', text: '包裹已經送到家門口了', key: 'e2e.3' }); });
  await wait(300);
  T.eq(await page.locator('#nph-ban').count(), 0, '手機開著時不出橫幅');
  const bell = await top().locator('[data-k="bell"]').innerText(), unread = await ev(() => window.NeonPhone.unread());
  T.ok(unread >= 2 && bell.indexOf(String(unread)) >= 0, '鈴鐺顯示未讀數（' + unread + '）');
  T.eq(await top().locator('[data-app="bank"] .bd').count(), 1, '銀行圖示有徽章');
  await tap('[data-k="bell"]', '鈴鐺');
  T.eq(await sheetTitle(page), '通知中心', '打開通知中心');
  T.ok((await rows(page)).some((r) => /包裹已經送到/.test(r.sub)), '列出通知');
  await look('center');
  await row('包裹已經送到');
  T.eq(await sheetCount(page), 2, '點通知：通知中心收起來、打開那個 App');
  T.eq(await ev(() => window.NeonPhone.unread('shop')), 0, '那個 App 的通知變已讀');
  await back();
  await tap('[data-k="bell"]', '鈴鐺');
  await btn('全部清除');
  T.eq((await store()).nf, [], '全部清除');
  await closeAll(page);

  T.section('地圖');
  await act(page, '手機');
  await icon('map');
  T.eq(await sheetTitle(page), '地圖', '打開地圖');
  T.eq(await top().locator('[data-k="dists"] .nph-line').count(), 6, '列出六個區');
  await look('map');
  await closeAll(page);

  T.section('減少動態');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await act(page, '手機');
  await icon('settings'); await row('動態桌布'); await back();
  const anim = await ev(() => getComputedStyle(document.querySelector('.nui-ov .nph-home')).animationName);
  T.eq(anim, 'none', '裝置設定減少動態時，動態桌布不會動');
  await icon('settings'); await row('動態桌布');
  await closeAll(page);

  T.section('沒有頁面錯誤');
  T.eq(env.errors, [], '整個過程沒有錯誤');
  T.eq(env.warns.filter((w) => /新霓市手機/.test(w) && !/NEON FOOD/.test(w)), [], '手機沒有印警告（除了故意測的「NEON FOOD 不接受登記」）');
} catch (e) {
  T.ok(false, '測試中斷：' + ((e && e.stack) || e));
  try { await shot(page, 'phone-error'); } catch (e2) {}
}
await env.finish(T);
