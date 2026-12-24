// 標籤、分組、隱藏的好友，最後把好友加到三百位：分組最多四層而且搬不進自己裡面、刪掉都能復原、
// 隱藏的人要打完整的名字才找得到、三百個人的通訊錄字母還是跳得準。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { account, befriend, open, done, sleep } from './kit.mjs';
const sql = (q) => { const r = spawnSync((process.env.PG_BIN ? process.env.PG_BIN + '/' : '') + 'psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', process.env.DEV_DB, '-c', q], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
const until = async (fn, word, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await Promise.resolve().then(fn).catch(() => null); if (r) return r; await sleep(100); } throw new Error('沒有等到：' + word); };
const a = await account('小安'), pals = []; for (const n of ['藍瀨', '阿落', '小滿', 'Haru', 'Akira']) { const p = await account(n); pals.push(p); await befriend(p, a); }
const F = () => a.frame('Social.html'), V = (sel) => F().locator('.so-view').last().locator(sel), tap = (sel, hasText) => F().locator(sel, hasText ? { hasText } : undefined).last().click(), flat = (t) => t.split(/\s*\n\s*/).filter((x) => [...x].length > 1 || /[\d你]/.test(x)).join('|');   // 沒有照片的頭像是一個字，不算
const seen = (sel) => V(sel).allInnerTexts().then((l) => l.map(flat)), has = (sel, word) => until(async () => (await seen(sel)).some((t) => t.includes(word)), sel + ' 裡的「' + word + '」'), lost = (sel, word) => until(async () => !(await seen(sel)).some((t) => t.includes(word)), sel + ' 不再有「' + word + '」'), none = () => until(async () => !(await F().locator('.so-sheet').count()), '面板收起來');
// 機器忙的時候換色調會慢半拍：不乾淨就等一下再看一次，還是不乾淨才算
const clean = async (what) => { for (const t of ['mist', 'night']) { await a.tone(t); let r = await a.audit('Social.html'); if (r.length) { await sleep(900); r = await a.audit('Social.html'); } assert.deepEqual(r, [], what + '，' + t); } await a.tone('mist'); };
const ask = async (text, ok) => { await F().locator('.so-sheet input').last().fill(text); await tap('.so-sf button', ok); await none(); }, choose = async (...names) => { for (const n of names) await tap('.so-sheet .so-row', n); await tap('.so-sf button'); await none(); }, more = (at) => at.locator('[aria-label*="更多"]').click();
const book = () => a.rpc('contacts');

// ---------- 標籤 ----------
await open(a); await a.nav('Social.html#tags'); await has('.pe-say', '還沒有標籤'); await clean('還沒有標籤'); await tap('.pe-hang.new button', '新標籤');
await F().locator('.so-sheet input').fill('讀書會'); await F().locator('.pe-inks button').nth(4).click(); await clean('新標籤'); await tap('.so-sf button', '做一張'); await has('.pe-tie', '讀書會|還沒有人'); await tap('.so-foot button', '貼到好友身上'); await choose('藍瀨', 'Haru'); await has('.pe-found', 'Haru'); await has('.pe-tie', '2 位'); await clean('一張標籤');
let b = await book(); assert.deepEqual([b.tags.map((t) => [t.name, t.color, t.n]), b.friends.filter((f) => f.tags.length).map((f) => f.nickname).sort()], [[['讀書會', 4, 2]], ['Haru', '藍瀨']]);
await more(V('.so-bar')); await tap('.so-menu button', '刪除'); await has('.pe-say', '還沒有標籤'); assert.equal((await book()).tags.length, 0); await F().locator('.so-toast.on button').click(); await has('.pe-hang', '讀書會|2 位'); console.log('✓ 做標籤、貼到人身上；刪掉可以復原，貼著的人也都回來');

// ---------- 分組 ----------
await tap('.pe-seg button', '分組'); await tap('.pe-file.new .tab', '新分組'); await ask('同好', '加上'); await has('.pe-file', '同好');
const file = (n) => V('.pe-file').filter({ hasText: n }); for (const [up, n] of [['同好', '日系'], ['日系', '鬼滅'], ['鬼滅', '無限城篇']]) { await more(file(up)); await tap('.so-menu button', '裡面再加一層'); await ask(n, '加上'); await has('.pe-file', n); }
await more(file('無限城篇')); assert.ok(await F().locator('.so-menu button', { hasText: '裡面再加一層' }).isDisabled(), '第四層底下不能再加'); await F().locator('.so-catch').click({ position: { x: 5, y: 5 } });
await tap('.pe-more.new'); await ask('家人', '加上'); await has('.pe-file', '家人'); await clean('分組');
await more(file('同好')); await tap('.so-menu button', '搬到'); assert.deepEqual((await F().locator('.so-sheet .so-row').allInnerTexts()).map(flat), ['最外層', '家人|會超過四層'], '自己和自己裡面的不能選'); assert.ok(await F().locator('.so-sheet .so-row', { hasText: '家人' }).isDisabled()); await tap('.so-sheet [aria-label="關閉"]'); await none();
await more(file('鬼滅')); await tap('.so-menu button', '搬到'); await tap('.so-sheet .so-row', '家人'); await none(); const path = async () => { const l = (await book()).folders, up = (f) => (f ? up(l.find((x) => x.id === f.parent)) + '／' + f.name : ''); return l.map((f) => up(f).slice(1)).sort(); };
await until(async () => (await path()).includes('家人／鬼滅／無限城篇'), '整疊一起搬過去'); assert.deepEqual(await path(), ['同好', '同好／日系', '家人', '家人／鬼滅', '家人／鬼滅／無限城篇']); console.log('✓ 分組最多四層；搬不進自己裡面，放不下的說明為什麼');
await file('日系').locator('.tab').click(); await has('.pe-open h2', '日系'); await tap('.so-foot button', '選人'); await choose('阿落', '小滿'); await has('.pe-open', '阿落'); await clean('一個分組'); await tap('.so-view:last-of-type [aria-label="返回"]'); await has('.pe-file', '同好|2');
await more(file('家人')); await tap('.so-menu button', '刪除'); await until(async () => (await path()).includes('鬼滅／無限城篇'), '裡面的往上一層'); await F().locator('.so-toast.on button').click(); await until(async () => (await path()).includes('家人／鬼滅／無限城篇'), '復原'); console.log('✓ 刪掉分組，人和裡面的分組都還在；也能復原');
await a.nav('Social.html#contacts'); await tap('.pe-way'); await tap('.so-menu button', '依分組'); await has('.pe-book', '同好|2|日系|2|阿落|小滿'); await V('.pe-fold').filter({ hasText: '日系' }).click(); await lost('.pe-book', '阿落'); await a.nav('Social.html#tags'); await a.nav('Social.html#contacts'); await has('.pe-book', '同好|2|日系|2'); assert.ok(!(await seen('.pe-book'))[0].includes('阿落'), '收起來的要記得'); await clean('依分組');
await tap('.pe-way'); await tap('.so-menu button', '依標籤'); await has('.pe-book', '讀書會|2|'); await clean('依標籤'); await tap('.pe-way'); await tap('.so-menu button', '依姓名'); console.log('✓ 通訊錄可以依分組、依標籤看，哪幾疊收起來會記得');

// ---------- 隱藏 ----------
await V('.pe-shelf[data-letter="X"] .pe-who').click({ button: 'right' }); await tap('.so-menu button', '隱藏'); await lost('.pe-book', '小滿'); const find = async (t) => { await V('.so-find input').fill(t); await sleep(150); return (await seen('.pe-found .pe-who')).length; };
assert.deepEqual([await find('小'), await find('小滿')], [0, 1], '打完整的名字才找得到'); await find(''); await until(async () => (await book()).friends.find((f) => f.nickname === '小滿').hidden, '隱藏存好');
await a.nav('Social.html#tags'); await tap('.pe-doors.last button', '隱藏的好友'); await has('.pe-found', '小滿'); await clean('隱藏的好友'); await tap('.pe-back button', '放回去'); await has('.so-empty', '沒有隱藏的好友'); await a.nav('Social.html#contacts'); await has('.pe-book', '小滿'); console.log('✓ 隱藏的好友不在清單裡，打完整的名字找得到，也能放回去');

// ---------- 三百位 ----------
sql(`with u as (insert into auth.users(email) select 'many' || n || '@example.com' from generate_series(1, 300) n returning id),
  p as (insert into public.warmth_link_profiles(user_id, code, nickname) select id, translate(upper(left(md5(id::text), 8)), '01', '23'), (array['王','李','張','劉','陳','楊','黃','趙','吳','周','徐','孫','馬','朱','胡','郭','何','高','林','羅','鄭','梁','謝','宋','唐','許','韓','馮','鄧','曹','Mina','Ken','さくら'])[1 + row_number() over () % 33] || (array['小明','雅婷','家豪','怡君','志明','淑芬'])[1 + row_number() over () % 6] from u returning id)
  insert into public.warmth_link_friends(user_id, friend_id) select '${a.me.id}'::uuid, id from p union all select id, '${a.me.id}'::uuid from p`);
await a.nav('Social.html#tags'); const t0 = Date.now(); await a.nav('Social.html#contacts'); await until(async () => (await V('.pe-who').count()) === 305, '三百零五位'); console.log('  畫出 305 位：' + (Date.now() - t0) + ' 毫秒（含換頁）');
const cdp = await a.ctx.newCDPSession(a.p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), rail = await V('.pe-rail').boundingBox(), keys = (await V('.pe-rail .l span').allInnerTexts());
await touch('touchStart', rail.x + 30, rail.y + 2); for (const k of ['Z', 'H', 'S', 'L', 'W', 'C']) { await touch('touchMove', rail.x + 30, rail.y + rail.height * (keys.indexOf(k) + .5) / keys.length); await sleep(160); const [gap, end] = await F().evaluate((k) => { const v = [...document.querySelectorAll('.so-view')].at(-1), b = v.querySelector('.so-body'); return [v.querySelector('[data-letter="' + k + '"]').getBoundingClientRect().top - b.getBoundingClientRect().top, b.scrollTop + b.clientHeight >= b.scrollHeight - 2]; }, k); assert.ok(Math.abs(gap) <= 1.5 || (end && gap > 0), k + ' 差了 ' + gap); } await touch('touchEnd');
const run = await F().evaluate(async () => { const b = [...document.querySelectorAll('.so-view')].at(-1).querySelector('.so-body'), max = b.scrollHeight - b.clientHeight, t = []; let last = performance.now(); for (let i = 0; i <= 90; i++) { b.scrollTop = max * i / 90; await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; } t.sort((x, y) => x - y); return { half: Math.round(t[45]), worst: Math.round(t.at(-1)) }; }); console.log('  從頭捲到尾 90 格：一半在 ' + run.half + ' 毫秒內，最慢 ' + run.worst + ' 毫秒'); assert.ok(run.half < 60, '捲起來會卡');
await clean('三百位'); await a.size(820, 1180); await sleep(400); await clean('三百位（平板）'); console.log('✓ 三百位好友：字母跳得準，捲得動');
assert.deepEqual(a.errors, []); await done(); console.log('全部通過'); process.exit(0);
