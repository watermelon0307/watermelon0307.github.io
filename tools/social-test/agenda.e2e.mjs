// 聊天室裡約好的日程，在自己的行事曆也看得到：設定 › 待辦與行事曆的總表與月曆、工作空間的一週；點了打開那個聊天室的那一筆。
import { randomUUID } from 'node:crypto';
import { account, befriend, open, done, sleep } from './kit.mjs';
import assert from 'node:assert/strict';

const a = await account('藍瀨'), b = await account('Haru'); const room = await befriend(a, b);
const day = (n, h) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d; }, key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const put = (w, app, kind, item) => w.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: randomUUID(), p_item: item });
const go = (await put(b, 'calendar', 'event', { title: '一起去看煙火', due: day(2, 19).toISOString(), data: { start: day(2, 19).toISOString(), end: day(2, 21).toISOString() } })).item;
const no = (await put(b, 'calendar', 'event', { title: '不想去的早餐', due: day(3, 7).toISOString(), data: { start: day(3, 7).toISOString() } })).item; await a.rpc('mini_mark', { p_id: no.id, p_kind: 'join', p_value: { s: 'no' } });
await put(b, 'calendar', 'event', { title: '每週一起讀書', due: day(-6, 20).toISOString(), data: { start: day(-6, 20).toISOString(), repeat: 'week', tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
await put(b, 'todo', 'task', { title: '訂車票', due: day(-1, 12).toISOString(), duty: a.me.id });

await open(a); const settled = async (f, word) => { for (let i = 0; i < 40; i++) { if (await f.evaluate((w) => document.body.innerText.includes(w), word).catch(() => false)) return; await sleep(250); } throw new Error('沒有出現：' + word); };
await a.nav('Settings.dc.html#todo'); let f = a.frame('Settings.dc.html'); await settled(f, '一起去看煙火');
const rows = () => f.evaluate(() => [...document.querySelectorAll('.db-row')].map((r) => [r.querySelector('.db-tx b').textContent, r.querySelector('.db-tx small').textContent, r.querySelector('.db-in').textContent]));
let list = (await rows()).filter((r) => /聊天室/.test(r[1])); console.log(list);
assert.deepEqual(list.map((r) => r[0]), ['訂車票', '每週一起讀書', '一起去看煙火']); assert.match(list[0][2], /過了 1 天/); assert.match(list[2][1], /19:00.*和Haru的聊天室/);
await f.evaluate(() => [...document.querySelectorAll('.db-row')].find((r) => /煙火/.test(r.textContent)).scrollIntoView({ block: 'center' })); await sleep(300); await a.shot('agenda-list');
console.log('✓ 總表列出約好的活動、交給我的待辦；回答「不能去」的沒有列');
await f.evaluate(() => document.querySelector('[data-a="view"]').click()); await sleep(1500);
if (key(day(2, 19)).slice(0, 7) === key(new Date()).slice(0, 7)) { await f.evaluate((d) => document.querySelector('.db-day[data-d="' + d + '"]').click(), key(day(2, 19))); await sleep(300); assert.ok((await rows()).some((r) => r[0] === '一起去看煙火')); await a.shot('agenda-month'); console.log('✓ 月曆那一天也看得到'); }
await f.evaluate(() => document.querySelector('[data-a="view"]').click()); await sleep(1200);
await f.evaluate(() => { const i = document.querySelector('input[data-ov="pals"]'); i.click(); }); await sleep(300); assert.ok(!(await rows()).some((r) => /聊天室/.test(r[1]))); await f.evaluate(() => document.querySelector('input[data-ov="pals"]').click()); await sleep(900); assert.ok((await rows()).some((r) => r[0] === '一起去看煙火'));
console.log('✓ 可以關掉，再打開就回來');
await f.evaluate(() => [...document.querySelectorAll('.db-row')].find((r) => /煙火/.test(r.textContent)).click()); await sleep(2600);
f = a.frame('Mini.html'); assert.ok(f, '打開小程式頁'); await settled(f, '一起去看煙火'); await a.shot('agenda-open'); console.log('✓ 點了打開那個聊天室的那個活動');
await a.nav('Workspace.html'); f = a.frame('Workspace.html'); await sleep(2500);
await f.evaluate(() => document.querySelector('.ws-day[data-i="2"]').click()); await sleep(400);
const week = await f.evaluate(() => [...document.querySelectorAll('.ws-ev[data-src="room"]')].map((e) => e.innerText.replace(/\s+/g, ' '))); console.log(week); assert.ok(week.some((x) => /19:00 一起去看煙火 和Haru的聊天室 查看/.test(x)));
await f.evaluate(() => document.querySelector('.ws-ev[data-src="room"]').scrollIntoView({ block: 'center' })); await sleep(200); await a.shot('agenda-week'); console.log('✓ 工作空間的一週也有');
const local = await a.api('/api/life/calendar?from=' + key(new Date()) + '&to=' + key(day(6, 1))); assert.ok(!JSON.stringify(local).includes('煙火')); console.log('✓ 沒有寫進這台裝置的行事曆（角色讀不到）');
assert.deepEqual(a.errors, []); await done(); console.log('全部通過'); process.exit(0);
