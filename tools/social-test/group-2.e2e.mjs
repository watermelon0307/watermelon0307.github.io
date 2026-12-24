// 群組的每一頁：霧的手機、夜的平板各檢查一次（切字、按不到、對比、疊在一起）；拖一次頻道、改一次身分組，聊天室裡的機器人、慢速、長按選單照著變。
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { account, befriend, open, done, sleep } from './kit.mjs';
const until = async (fn, word, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await fn().catch(() => null); if (r) return r; await sleep(100); } throw new Error('沒有等到：' + word); };
const [a, b, c, n] = await Promise.all(['小滿', '夜航船的船長先生', '林以安', '阿落'].map((x) => account(x))); await befriend(a, b); await befriend(a, c);
const G = (await a.rpc('group_create', { p_name: '夜航讀書會', p_ids: [b.me.id, c.me.id] })).room, say = (x, room, t) => x.rpc('send', { p_room: room, p_kind: 'text', p_body: t, p_meta: {}, p_client_id: id() });
const mod = (await a.rpc('group', { p_room: G })).roles[0].id, read = id(), C = { talk: id(), news: id(), list: id(), staff: id() }, set = (p) => a.rpc('group_set', { p_room: G, p_patch: p });
await a.rpc('role_save', { p_room: G, p_id: read, p_data: { name: '領讀人', tone: 2, rights: ['notice', 'pin'] } }); await a.rpc('role_give', { p_room: G, p_user: c.me.id, p_roles: [mod, read] });
for (const [k, x] of Object.entries({ talk: { name: '閒聊', about: '什麼都可以說' }, news: { name: '活動', kind: 'news' }, list: { name: '書單', cat: '讀書' }, staff: { name: '幹部室', cat: '管理', open: false, roles: [mod] } })) await a.rpc('channel_save', { p_room: G, p_id: C[k], p_data: { kind: 'text', open: true, roles: [], cat: '', about: '', ...x } });
await a.rpc('news_save', { p_room: G, p_id: id(), p_title: '四月的書投票結束', p_body: '《夜航船》十一票，《山茶文具店》六票。', p_pin: false }); await a.rpc('news_save', { p_room: G, p_id: id(), p_title: '進群先看這三條', p_body: '一、不劇透。\n二、晚上十二點之後不標記全員。\n三、別人的感想不需要被糾正。', p_pin: true });
await set({ intro: '一個月讀一本，讀不完也沒關係。', review: true, question: '最近讀完的一本書是什麼？', words: ['代購', '加賴'], welcome: '歡迎 {名字}，先看一下公告。' }); const code = (await a.rpc('join_new', { p_room: G, p_opts: { title: '貼在限動', hours: 168 } })).code; await n.rpc('join_ask', { p_code: code, p_answer: '《挪威的森林》，我讀得很慢。' });
await a.rpc('bot_save', { p_room: G, p_id: id(), p_data: { kind: 'timer', say: '今天的進度讀了嗎？', mins: 1320, days: [1, 3], tz: 'UTC' } }); await a.rpc('bot_save', { p_room: G, p_id: id(), p_data: { kind: 'reply', words: ['群規'], say: '群規貼在公告最上面。', gap: 0 } });
await say(c, G, '這週讀到第四章'); await say(b, C.list, '下個月想提《挪威的森林》');

// ---------- 每一頁 ----------
await open(a); await a.nav('Social.html#group=' + G); const f = a.frame('Social.html'), bad = {}, seen = []; await f.waitForSelector('.gr-home .gr-toc');
const look = async (k, page = 'Social.html', x = a) => { seen.push(k); for (const [t, w, h] of [['mist', 390, 844], ['night', 820, 1180]]) { await x.tone(t); await x.size(w, h); const l = await x.audit(page); if (l.length) bad[k + '，' + t + ' ' + w] = l; } await x.tone('mist'); await x.size(390, 844); };
const push = (o) => f.evaluate(async ([room, o]) => { const { stageOf } = await import('./social/kit.mjs'), { go } = await import('./social/go.mjs'); await go(stageOf(document.querySelector('.so-in')), 'group', { room, ...o }); }, [G, o]);
const home = async () => { await f.evaluate(async () => { const { stageOf } = await import('./social/kit.mjs'), s = stageOf(document.querySelector('.so-in')); while (s.layers.length) s.layers.at(-1).close(); while (s.views.length > 1) { s.top.ask = null; s.pop(); } }); await sleep(300); };
const page = async (k, o, tap) => { await push(o); await sleep(600); if (tap) { await tap(); await sleep(500); } await look(k); await home(); }, text = (t) => () => f.getByText(t, { exact: true }).last().click();
await look('群組頁'); await f.getByLabel('改群資料').click(); await sleep(400); await look('改群資料'); await home();
await page('公告', { page: 'news' }); await page('一張公告', { page: 'news' }, text('進群先看這三條')); await page('寫公告', { page: 'news' }, text('寫公告'));
await page('成員', { page: 'members' }); await page('一個成員', { page: 'members' }, text('夜航船的船長先生')); await page('身分組', { page: 'roles' }); await page('改身分組', { page: 'roles' }, () => f.getByLabel(/^領讀人，1/).click());
await page('頻道', { page: 'channels' }); await page('改頻道', { page: 'channels' }, text('幹部室')); await page('加入方式', { page: 'doors' }); await page('邀請函', { page: 'doors' }, text('貼在限動')); await page('做邀請函', { page: 'doors' }, text('做一張邀請函')); await page('審核', { page: 'asks' }); await page('黑名單', { page: 'bans' });
await page('規則', { page: 'rules' }); await page('記錄', { page: 'log' }); await page('機器人', { page: 'bots' }); await page('歡迎詞', { page: 'bots' }, () => f.getByLabel('改歡迎詞').click()); await page('固定時間', { page: 'bots' }, text('今天的進度讀了嗎？')); await page('自動回覆', { page: 'bots' }, text('群規貼在公告最上面。'));
await f.evaluate(async (code) => { const { stageOf } = await import('./social/kit.mjs'), { go } = await import('./social/go.mjs'); await go(stageOf(document.querySelector('.so-in')), 'join', { code }); }, code); await sleep(700); await look('已經加入的邀請函'); await home();

// ---------- 拖著換順序 ----------
await push({ page: 'channels' }); const grip = f.getByLabel('閒聊，換順序'); await grip.waitFor(); await sleep(400);
const box = await grip.boundingBox(), to = await f.locator('.gr-index h3', { hasText: '管理' }).boundingBox(); await a.p.mouse.move(box.x + 20, box.y + 20); await a.p.mouse.down(); for (let i = 1; i <= 8; i++) await a.p.mouse.move(box.x + 20, box.y + 20 + (to.y - box.y - 24) * i / 8); await sleep(150); await a.p.mouse.up();
await until(async () => (await b.rpc('channels', { p_room: G })).channels.map((x) => x.name + '/' + x.cat).join() === '活動/,書單/讀書,閒聊/讀書', '拖過分類標題就換了分類，別人看到的順序也一樣'); await home();

// ---------- 聊天室 ----------
await a.p.close(); await open(c); await c.nav('Link.html#room=' + G); const k = c.frame('Link.html'); await k.waitForSelector('.gr-strip'); assert.deepEqual(await k.locator('.gr-strip .c').allInnerTexts().then((l) => l.map((t) => t.split('\n')[0])), ['大廳', '活動', '書單', '閒聊', '幹部室']);
await say(b, G, '請問群規在哪裡'); await k.locator('.gr-said .gr-bot', { hasText: '群規貼在公告最上面。' }).waitFor(); await look('聊天室', 'Link.html', c);
await a.rpc('role_give', { p_room: G, p_user: b.me.id, p_roles: [read] }); const line = k.locator('.lk-who', { hasText: '領讀人' }); await line.last().waitFor({ timeout: 20000 });
const m = await k.locator('.lk-bub', { hasText: '請問群規在哪裡' }).last().boundingBox(); await c.p.mouse.move(m.x + 30, m.y + 14); await c.p.mouse.down(); await sleep(650); await c.p.mouse.up(); for (const t of ['設為公告', '禁言', '移出']) await k.getByText(t, { exact: true }).last().waitFor(); await c.p.keyboard.press('Escape');
await a.rpc('role_give', { p_room: G, p_user: c.me.id, p_roles: [] }); await until(async () => !(await k.locator('.gr-strip .c', { hasText: '幹部室' }).count()), '拿掉身分組，看不到的頻道馬上不見');
await set({ slow: 30 }); await until(async () => /每 30 秒/.test(await k.locator('.lk-comp textarea').getAttribute('placeholder')), '慢速模式寫在輸入列'); await k.locator('.lk-comp textarea').fill('第四章的船長好可憐'); await k.locator('.lk-send').click(); await k.locator('.lk-send[data-wait]').waitFor(); assert.ok(+(await k.locator('.lk-send').getAttribute('data-wait')) > 15);
await set({ slow: 0, quiet: true }); await k.locator('.gr-why', { hasText: '現在全員禁言' }).waitFor(); await look('全員禁言', 'Link.html', c);
await k.locator('.lk-tt').click(); await k.locator('.gr-home').waitFor(); await look('從聊天室打開群組頁', 'Link.html', c); assert.equal(await k.locator('.gr-home').getByText('機器人').count(), 0, '沒有權限的人看不到不能做的事');

console.log('✓ ' + seen.length + ' 個畫面看過：' + seen.join('、')); assert.deepEqual(bad, {}); console.log('✓ 拖著換順序、身分組、機器人、慢速、全員禁言都馬上反應'); assert.deepEqual([a.errors, c.errors], [[], []]); await done();
