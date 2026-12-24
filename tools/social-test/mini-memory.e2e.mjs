// 兩個帳號走一遍：聊天長按收進共同記憶 → 對方簽名；交換日記單邊看不到、都寫好一起打開；時間膠囊封好連自己都看不到；
// 願望做到了蓋章 → 出現在足跡；離線先看上次的；解除好友之後只能看。
//   LOCAL_WEB_URL=… LOCAL_SUPABASE_URL=… node tools/social-test/mini-memory.e2e.mjs
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
const ok = (t) => console.log('✓ ' + t);
const sql = (q) => execFileSync('psql', ['-qAt', '-d', process.env.DEV_DB, '-c', q], { env: { PGHOST: '127.0.0.1', PGPORT: '55471', PGUSER: 'warmth', ...process.env } }).toString().trim();
let db = !!process.env.DEV_DB; if (db) try { sql('select 1'); } catch { db = false; }
const until = async (fn, what, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) assert.fail('等不到：' + what); await sleep(200); } };
const day = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
try {
  const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
  const items = async (w, app) => (await w.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items;
  const go = async (w, app, item = '') => { await w.nav('Mini.html#room=' + room + '&app=' + app + (item && '&item=' + item) + '&n=' + Math.random()); await sleep(500); return until(async () => w.frame('Mini.html'), 'Mini.html'); };
  const top = (f) => f.locator('.so-view:not(.out)').last(), text = (f) => top(f).innerText();
  await b.rpc('send', { p_room: room, p_kind: 'text', p_body: '下次一起去看海', p_meta: {}, p_client_id: randomUUID() });
  await open(a); await open(b);

  // ---------- 共同記憶 ----------
  // 附加功能先扣著不給：這時候就長按（只按一次），等它到了要開出完整的選單，不能先跳出另一種、也不能沒反應
  let give; const late = new Promise((r) => { give = r; }); await a.ctx.route('**/os/link/ext.mjs*', async (r) => { await late; await r.continue(); });
  await a.nav('Link.html#room=' + room); const L = a.frame('Link.html');
  await L.waitForSelector('#lkroot .lk-msg .lk-bub, #lkroot .lk-msg');
  await L.evaluate(() => import('./context-menu.js').then(() => 1)); assert.equal(await L.evaluate(() => !!window.WarmthLinkExt?.mini), false, '附加功能還沒到');
  const hold = () => L.evaluate(() => { const m = [...document.querySelectorAll('#lkroot .lk-msg')].find((x) => x.textContent.includes('下次一起去看海')); if (!m) return; const t = m.querySelector('[data-menu]') || m, r = t.getBoundingClientRect(); t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 10 })); });
  await hold(); await sleep(300); assert.equal(await L.locator('.warmth-context').count(), 0); give(); await until(async () => await L.locator('.lkc-menu:not(.out)').count(), '長按選單');
  const pick = L.getByRole('menuitem', { name: '收進共同記憶', exact: true }); if (!await pick.count()) await L.locator('.lkc-more').click(); await a.shot('final-chat-menu'); await pick.click();
  const title = L.locator('.mem-paper textarea').first(); await title.waitFor(); await until(async () => (await title.inputValue()) === '下次一起去看海', '訊息帶進來了');
  await L.getByText('簽名送出').click(); await L.getByText('用名字').click();
  const page = await until(async () => (await items(b, 'memory')).find((x) => x.title === '下次一起去看海'), 'B 收到提議');
  assert.equal(page.state, undefined, '只有一個人簽名，不能算收進去'); assert.equal(page.data.quote.p, b.me.id);
  await b.nav('Link.html#room=' + room); let g = b.frame('Link.html'); await g.locator('.lk-minicard[data-app="memory"]', { hasText: '等你簽名：下次一起去看海' }).click(); await top(g).locator('.so-foot .so-btn.main', { hasText: '簽名' }).click(); await g.getByText('用名字').click();
  await until(async () => (await items(a, 'memory'))[0].state === 'kept', '兩個人都簽了'); await g.evaluate(() => WarmthLinkExt.over.close(true));
  await until(async () => !/等藍瀨簽名/.test(await L.locator('.mem-view').innerText()), 'A 即時看到');
  ok('長按訊息收進共同記憶：對方在聊天室看到「等你簽名」，點進去簽了才算');

  // ---------- 交換日記 ----------
  let f = await go(a, 'diary'); await f.getByText('開一本日記').last().click(); await f.getByText('開始寫').click(); await f.getByText('寫今天').last().waitFor();
  const book = (await items(a, 'diary')).find((x) => x.kind === 'book'); assert.equal(book.data.mode, 'swap');
  await top(f).locator('.so-foot .so-btn.main').click(); await f.locator('.di-write textarea').fill('A 的祕密：今天很想睡'); await f.getByText('分享', { exact: true }).last().click();
  const sealed = await until(async () => (await items(b, 'diary')).find((x) => x.kind === 'entry'), 'B 知道寫好了');
  assert.equal(sealed.sealed, 'both'); assert.equal(sealed.body, ''); assert.deepEqual(sealed.data, {});
  g = await go(b, 'diary'); await g.waitForSelector('.di-seal'); assert.ok(!(await g.locator('body').innerHTML()).includes('祕密'), '沒寫之前畫面裡也沒有內容');
  // 各自寫完再選要不要分享：先不分享，兩邊都還打不開；分享了才一起打開
  await top(g).locator('.so-foot .so-btn.main').click(); await g.locator('.di-write textarea').fill('B 今天吃了<img src=x onerror=alert(1)>橘子'); await g.getByText('先不分享', { exact: true }).click(); await until(async () => /只有自己看得到/.test(await text(g)), 'B 先留著');
  const kept = await until(async () => (await items(a, 'diary')).find((x) => x.kind === 'entry' && x.author === b.me.id), 'A 只知道有這一頁'); assert.equal(kept.sealed, 'keep'); assert.equal(kept.body, ''); await until(async () => /還沒分享/.test(await text(f)), 'A 看到還沒分享'); assert.ok(!(await f.locator('body').innerHTML()).includes('橘子'));
  assert.ok(!(await text(g)).includes('A 的祕密') && /你分享就打開/.test(await text(g)), '自己沒分享，也看不到對方的');
  await g.getByText('分享這一頁').click(); await until(async () => (await text(g)).includes('A 的祕密'), 'B 分享就看到 A 的'); await until(async () => (await text(f)).includes('橘子'), 'A 也打開了');
  assert.equal(await f.locator('.di-half img[src="x"]').count(), 0, '別人寫的字不會變成網頁');
  await f.locator('.di-half:visible').first().click(); await f.locator('.di-say input').fill('留一瓣給我'); await f.locator('.di-say button').click();
  await until(async () => (await items(b, 'diary')).some((x) => x.kind === 'note' && x.body === '留一瓣給我'), '旁邊的回覆');
  assert.equal((await items(a, 'diary')).filter((x) => x.kind === 'entry' && x.slot === day()).length, 2);
  ok('交換日記：單邊看不到，先不分享的留給自己，兩邊都分享才一起打開，可以在旁邊寫一句');

  // ---------- 時間膠囊 ----------
  f = await go(a, 'capsule'); await f.getByText('寫第一封').click(); await f.locator('.ca-write textarea').fill('到那天再說'); await f.getByText('裝進信封').click(); await f.getByLabel('信封上的字').last().fill('給明年'); await f.getByText('封起來').click();
  await f.locator('.so-toast button', { hasText: '發到聊天' }).click();
  const cap = await until(async () => (await items(a, 'capsule'))[0], '封好了'); assert.equal(cap.sealed, 'until'); assert.equal(cap.body, '', '連寫的人也拿不到'); assert.equal(cap.title, '給明年');
  await until(async () => /還有\s*36[56]\s*天/.test(await text(f)), '倒數'); assert.ok(!(await f.locator('body').innerHTML()).includes('到那天再說'));
  g = await go(b, 'capsule'); await until(async () => /給明年/.test(await text(g)), 'B 看得到信封');
  await assert.rejects(b.rpc('mini_mark', { p_id: cap.id, p_kind: 'seen', p_value: true }), /還不能打開/);
  // 發到聊天的那張卡片：點了是信封。到了日子聊天裡再多一張，點了直接是信（「到了日子」要改測試資料庫，沒有 DEV_DB 就略過）
  await b.nav('Link.html#room=' + room); g = b.frame('Link.html'); const env = g.locator('.lk-minicard[data-app="capsule"]'); await env.filter({ hasText: '給明年' }).click(); await until(async () => /還有\s*36[56]\s*天/.test(await text(g)), 'B 從卡片看到信封'); await g.evaluate(() => WarmthLinkExt.over.close(true));
  if (db) {
    sql(`update public.warmth_mini_items set opens = now() - interval '1 minute' where id = '${cap.id}'`); sql('select public.warmth_link__capsule_ring()');
    await env.filter({ hasText: '可以打開了：給明年' }).click(); await until(async () => /到那天再說/.test(await text(g)), '點卡片直接看到信'); await g.evaluate(() => WarmthLinkExt.over.close(true));
    await until(async () => /可以打開了/.test(await text(f)), 'A 的畫面跟著變'); assert.equal((await b.rpc('messages', { p_room: room, p_limit: 50 })).messages.filter((m) => m.meta?.item === cap.id).length, 2);
  }
  ok('時間膠囊：封好之後誰都看不到內容，只看得到信封與天數；到了日子聊天裡有一張卡片，點了就是信' + (db ? '' : '（到日子那一段略過：沒有 DEV_DB）'));

  // ---------- 願望 → 足跡 ----------
  f = await go(a, 'wish'); await f.getByText('許第一個願望').click(); await f.getByLabel('想做的事').last().fill('看流星'); await f.getByText('掛上去').click();
  const wish = await until(async () => (await items(b, 'wish'))[0], 'B 看到願望'); g = await go(b, 'wish', wish.id); await g.getByText('我也想').click();
  await until(async () => (await f.locator('.wi-tag.all:visible').count()) === 1, 'A 看到兩個人都想');
  await top(g).locator('.so-foot .so-btn.main').click(); await g.getByLabel('一句話').last().fill('看到兩顆'); await g.getByText('蓋章').click(); await g.locator('.wi-stamp:visible').first().waitFor();
  f = await go(a, 'trail'); await until(async () => /看流星[\s\S]*看到兩顆/.test(await text(f)), '足跡自動出現');
  await f.getByText('留一個腳印').click(); await f.getByLabel('一起做了什麼').fill('走路回家'); await f.getByText('留下', { exact: true }).click(); await until(async () => /走路回家/.test(await text(f)), '自己留的');
  g = await go(b, 'trail'); await until(async () => /走路回家/.test(await text(g)), 'B 也看得到');
  ok('願望：我也想、蓋章；足跡自動帶出，也能自己留');

  // ---------- 分享到聊天、離線、解除好友 ----------
  const step = (await items(a, 'trail'))[0]; await a.rpc('mini_share', { p_room: room, p_app: 'trail', p_item: step.id, p_title: '', p_client: randomUUID() });
  await b.nav('Link.html#room=' + room); const M = b.frame('Link.html'); await M.locator('.lk-minicard', { hasText: '走路回家' }).click(); await until(async () => /走路回家/.test(await M.locator('.lk-over .so-view').last().innerText()), '卡片點回來');
  await sleep(1700); await a.ctx.setOffline(true); f = await go(a, 'wish').catch(() => a.frame('Mini.html')); await until(async () => /願望牆[\s\S]*離線/.test(await text(f)), '離線先看上次的', 20000); await a.ctx.setOffline(false);
  await b.rpc('unfriend', { p_friend: a.me.id });
  f = await go(a, 'diary'); await until(async () => /你們現在不是好友/.test(await text(f)), '解除好友之後是唯讀'); assert.equal(await top(f).locator('.so-foot .so-btn.main').count(), 0);
  await assert.rejects(a.rpc('mini_put', { p_room: room, p_app: 'wish', p_kind: 'wish', p_id: randomUUID(), p_item: { title: 'x' }, p_ver: null }));
  ok('卡片點得回來；離線看得到上次的；解除好友後只能看');
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); console.log('回憶類小程式走完');
} finally { await done(); }
