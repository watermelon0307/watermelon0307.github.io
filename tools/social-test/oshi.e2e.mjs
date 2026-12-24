// 推角圖鑑、周邊與記帳、虛擬收藏：兩個帳號走一遍。
// 新增推角 → 周邊記帳（多幣別、退款）→ 記進歲序簿不重複 → 痛包 80 個徽章拖曳仍順 → 票根 → 存圖 → 放到主頁 → 好友只看得到那一件、價格看不到 → 收回 → 封鎖 → 離線照樣能改。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'); await befriend(a, b); const seed = { 'warmth.lang': 'zh-Hant' };
await open(a, { seed }); await open(b, { seed }); const L = (f) => f.locator('.so-view').last(), back = async (f) => { await L(f).locator('.so-bar > .so-ib').first().click(); await sleep(450); }, D = (f, fn, arg) => f.evaluate(fn, arg), ok = (t) => console.log('✓ ' + t);
const at = async (x, hash) => { await x.nav('Profile.html#' + hash); await sleep(900); return x.frame('Profile.html'); };

// ---------- 推角 ----------
let f = await at(a, 'oshi'); await L(f).locator('.md-none .so-btn, .so-empty .so-btn').first().click(); await sleep(400); await L(f).locator('#oe-name').fill('自創角色'); await L(f).locator('.so-fld', { hasText: '生日' }).locator('input').first().fill('8/31'); await L(f).locator('.so-foot .so-btn').click(); await sleep(700);
let p = await D(f, async () => (await import('/os/den/made.mjs')).people().map((x) => [x.name, x.state])); assert.deepEqual(p.map((x) => x[0]), ['自創角色']); ok('新增一位推角，沒有圖就用字牌');
await L(f).locator('.so-row', { hasText: '紀念日' }).click(); await sleep(500); await L(f).locator('.so-bar-r .so-ib').first().click(); await f.locator('.so-menu button', { hasText: '全部加入行事曆' }).click(); await f.locator('.so-btn', { hasText: '加入' }).last().click(); await f.locator('.so-toast', { hasText: '已加入' }).waitFor();
assert.deepEqual(await D(f, async () => (await WOS.api('/api/life/days')).items.filter((x) => x.kind === 'birthday').map((x) => x.show)), ['自創角色 的生日']); await back(f); ok('推角的生日寫進行事曆，寫的是「誰 的生日」');

// ---------- 周邊與記帳 ----------
await D(f, async () => { const { den, home, person, people } = await import('/os/den/made.mjs'), { dayKey } = await import('/os/social/time.mjs'), l = (await home('goods')).id, who = people()[0].id, day = dayKey(); await den.put([
  { list: l, title: '小數徽章', state: 'done', since: day, f: { type: '徽章', cost: 99.5, num: 2, place: '床底第二箱' }, 'x.cur': 'TWD', 'x.ship': 60, 'x.who': who }, { list: l, title: '日幣立牌', state: 'done', since: day, f: { type: '立牌', cost: 1500 }, 'x.cur': 'JPY', 'x.who': who }, { list: l, title: '退掉的', state: 'out', since: day, f: { type: '小卡', cost: 300 }, 'x.back': 200 }]); });
f = await at(a, 'goods'); await L(f).locator('.gd-bill').click(); await sleep(600); const bill = await L(f).innerText(); assert.match(bill, /1,500/); assert.doesNotMatch(bill, /1,859|1859/); ok('台幣和日圓各算各的，沒有匯率就不相加');
await L(f).getByRole('tab', { name: '年' }).click(); await sleep(300); const row = L(f).locator('.so-row', { hasText: '記進歲序簿' }); await row.scrollIntoViewIfNeeded(); await row.click(); await sleep(500);
const book = () => a.p.evaluate(() => new Promise((yes) => { const r = indexedDB.open('warmth-ledger'); r.onsuccess = () => { try { const q = r.result.transaction('tx').objectStore('tx').getAll(); q.onsuccess = () => { r.result.close(); yes(q.result.length); }; } catch { r.result.close(); yes(0); } }; r.onerror = () => yes(0); }));
assert.equal(await book(), 0); ok('還沒按確認，歲序簿一筆都沒寫'); await f.locator('.so-sheet .so-btn.main').click(); await sleep(1500); const n = await book(); assert.ok(n >= 1); await sleep(400); const again = L(f).locator('.so-row', { hasText: '記進歲序簿' }); if (await again.count()) { await again.click(); await sleep(500); const go = f.locator('.so-sheet .so-btn.main'); if (await go.count()) await go.click({ timeout: 1500 }).catch(() => {}); await sleep(800); } assert.equal(await book(), n); ok('確認後寫進歲序簿 ' + n + ' 筆，再按一次不重複');

// ---------- 痛包 ----------
await D(f, async () => { const { den, keep } = await import('/os/den/made.mjs'); const c = document.createElement('canvas'); c.width = c.height = 240; const g = c.getContext('2d'), im = []; for (const x of ['#5F7FB0', '#C98FAE', '#6FAEA6']) { g.fillStyle = x; g.fillRect(0, 0, 240, 240); im.push(await den.saveImage(c.toDataURL('image/jpeg', .8))); } const l = []; for (let i = 0; i < 84; i++) l.push(['b', i % 3, 22 + (i % 12) * 23, 26 + Math.floor(i / 12) * 30, 1, 0, 32]); await keep({ t: 'bag', title: '雨夜痛包', d: { f: 'ita', c: '#FBFAF7', mm: 32 }, im, a: l }); });
f = await at(a, 'vault'); await sleep(900); await L(f).locator('.vr-it.bag').click(); await sleep(500); await L(f).locator('.bg-pegs button').first().click(); await sleep(900); assert.equal(await L(f).locator('.bd-it').count(), 84);
const it = L(f).locator('.bd-it').nth(83), box = await it.boundingBox(), m = a.p.mouse, x0 = box.x + box.width / 2, y0 = box.y + box.height / 2;
await D(f, () => { const t = window.__t = []; let last = performance.now(); (function tick() { const now = performance.now(); t.push(now - last); last = now; if (t.length < 400) requestAnimationFrame(tick); })(); window.__job = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__job = Math.max(window.__job, e.duration); }).observe({ type: 'longtask' }); });
await m.move(x0, y0); await m.down(); for (let i = 1; i <= 60; i++) { await m.move(x0 - i * 2, y0 - Math.sin(i / 8) * 40); await sleep(8); } await m.up(); const frames = await D(f, () => { const t = window.__t.slice(2).sort((x, y) => x - y); return { mid: t[t.length >> 1], p95: t[Math.floor(t.length * .95)], long: window.__job }; });
const box2 = await it.boundingBox(); assert.ok(Math.abs(box2.x - box.x + 120) < 24, '徽章沒有跟著手指'); assert.ok(frames.mid < 34, JSON.stringify(frames)); ok('84 個徽章，拖曳時每格中位數 ' + frames.mid.toFixed(1) + ' 毫秒，95% 在 ' + frames.p95.toFixed(1) + ' 毫秒內，最長工作 ' + Math.round(frames.long) + ' 毫秒');
await L(f).locator('.so-bar-r .so-ib').first().click(); await sleep(300); const box3 = await L(f).locator('.bd-it').nth(83).boundingBox(); assert.ok(Math.abs(box3.x - box.x) < 3); ok('復原回到原位');

// ---------- 存圖、放到主頁 ----------
await L(f).locator('.so-bar-r .so-ib').nth(1).click(); await sleep(500); const down = a.p.waitForEvent('download', { timeout: 20000 }).catch(() => null); await f.locator('.so-sheet .so-row', { hasText: '存成圖片' }).click(); const file = await down; assert.ok(file, '沒有存成圖片'); const { statSync } = await import('node:fs'); assert.ok(statSync(await file.path()).size > 20000); ok('痛包存成圖片');
const hits = await D(f, async () => { const M = await import('/os/den/made.mjs'), { look } = await import('/os/den/vault-bag.mjs'), im = await createImageBitmap(await M.shoot(look(M.pieces('bag')[0], 300))), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0xC9) < 14 && Math.abs(d[i + 1] - 0x8F) < 14 && Math.abs(d[i + 2] - 0xAE) < 14) n++; return n / (d.length / 4); }); assert.ok(hits > .02, '存出來的圖裡沒有徽章的圖 ' + hits); ok('存出來的圖有徽章的圖案');
await sleep(600); await L(f).locator('.so-bar-r .so-ib').nth(1).click(); await sleep(500); await f.locator('.so-sheet .so-row', { hasText: '放到主頁' }).click(); await sleep(400); await f.locator('.so-sheet .so-btn', { hasText: '放上去' }).click(); await sleep(1800); await back(f); await back(f);
await D(f, async () => { const { den, home, keep } = await import('/os/den/made.mjs'); await keep({ t: 'ticket', title: '不給看的票根', d: { f: 'film', t: '不給看的票根', d: '2026-03-14' } }); await den.sync(); await den.share((await home('goods')).id, { see: 'friends' }); for (let i = 0; i < 40 && den.waiting; i++) await new Promise((r) => setTimeout(r, 250)); });

{   // 主頁沒佈置過：放上去的那一件好友在主頁就看得到，點下去是那一件，返回是他放出來的全部
  const h = await at(b, 'u=' + a.me.id), one = L(h).locator('.hm-vault .fig'); await one.first().waitFor(); assert.deepEqual((await one.allInnerTexts()).map((x) => x.trim().split('\n').at(-1)), ['雨夜痛包']);
  await one.first().click(); await L(h).locator('.bg-look .al-it').first().waitFor(); assert.match(await L(h).locator('.so-bar').innerText(), /雨夜痛包/); await back(h); assert.match(await L(h).innerText(), /的收藏/); ok('好友在主頁看得到放上去的那一件，點得開、回得來');
}
const g = await at(b, 'library=' + a.me.id); await sleep(900); await L(g).locator('.dn-cell', { hasText: '虛擬收藏' }).click(); await L(g).locator('.vr-show > div').first().waitFor(); assert.deepEqual(await L(g).locator('.vr-show b').allInnerTexts(), ['雨夜痛包']); assert.equal(await L(g).locator('.bg-look .al-it').count(), 84); ok('好友看得到痛包，看不到沒放上去的票根');
await L(g).locator('.vr-show button').first().click(); await sleep(500); await back(g); await back(g);
await L(g).locator('.dn-cell', { hasText: '周邊' }).click(); await sleep(1200); const seen = await D(g, async (id) => { const { den } = await import('/os/den/store.mjs'); const l = (await den.of(id)).find((x) => x.kind === 'goods'); return JSON.stringify(await den.open({ id: l.id })); }, a.me.id); assert.ok(!/床底|99\.5|1500/.test(seen)); assert.ok(seen.includes('小數徽章')); assert.doesNotMatch(await L(g).innerText(), /99\.5|1,500|床底/); ok('好友看得到周邊，看不到價格和放在哪裡'); await back(g);

const vault = await D(f, async () => (await (await import('/os/den/made.mjs')).home('vault')).id), sees = () => D(g, async (id) => { const { den } = await import('/os/den/store.mjs'); try { return (await den.open({ id }))?.items.length ?? null; } catch { return null; } }, vault);
assert.equal(await sees(), 1); await D(f, async () => { const { den, pieces } = await import('/os/den/made.mjs'); await den.put({ id: pieces('bag')[0].id, hide: true }); await den.sync(); for (let i = 0; i < 40 && den.waiting; i++) await new Promise((r) => setTimeout(r, 250)); }); assert.ok(!(await sees())); ok('收回之後好友看不到');

// ---------- 離線 ----------
await a.ctx.setOffline(true); await L(f).locator('.vr-dr', { hasText: '票根' }).click(); await sleep(600); await L(f).locator('.so-bar-r .so-ib').nth(1).click(); await sleep(500); await L(f).locator('.so-fld input').first().fill('離線做的票'); await L(f).locator('.so-foot .so-btn').click(); await sleep(700); assert.equal(await D(f, async () => (await import('/os/den/made.mjs')).pieces('ticket').length), 2); await a.ctx.setOffline(false); await D(f, () => dispatchEvent(new Event('online')));
assert.ok(await D(f, async () => { const { den } = await import('/os/den/store.mjs'); for (let i = 0; i < 50 && (den.waiting || den.state !== 'ok'); i++) await new Promise((r) => setTimeout(r, 300)); return den.state === 'ok' && !den.waiting; })); ok('離線做的票根，連線後自己同步');
await a.rpc('block', { p_user: b.me.id }); assert.equal(await sees(), null); ok('封鎖之後打不開');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();
