// 共同寵物、像素農場、共享空間：兩個帳號走一遍。領養→對方照顧看得到→種田、幫忙澆水、收成→收成餵寵物→換家具擺進房間→對方同時看到→從聊天的卡片打開→斷線再連上。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b), errors = [];
await Promise.all([open(a), open(b)]);
const until = async (fn, what, ms = 14000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => false); if (v) return v; await sleep(150); } assert.fail('等不到：' + what); }, ok = (t) => console.log('✓ ' + t);
const mini = async (p, app) => { await p.nav('Home.dc.html'); await p.nav('Mini.html#room=' + room + '&app=' + app); const f = await until(async () => p.frame('Mini.html'), app); await f.locator('.so-view .so-bar').first().waitFor(); return f; };
const T = '.so-view:nth-last-child(1 of .so-view) ', items = async (p, app, kind) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((x) => !x.gone && x.kind === kind);
const said = (f, t) => until(() => f.locator('.so-toast', { hasText: t }).count(), t);

// 寵物：領養、對方摸一下這邊馬上看到
let f = await mini(a, 'pet'), g = await mini(b, 'pet'); await f.fill('.mpt-form input', '麻糬'); await f.click(T + '.so-foot .so-btn.main');
await until(async () => (await items(a, 'pet', 'pet')).length === 1, '領養'); await g.locator('.so-bar', { hasText: '麻糬' }).waitFor({ timeout: 12000 }); ok('領養，對方那邊跟著出現');
await g.locator(T + '.mpt-act').nth(1).click(); await until(() => f.locator('.mpt-now p', { hasText: '藍瀨' }).count(), '看到對方陪牠玩'); ok('對方照顧，這邊即時看到');

// 農場：整批翻土、播種、澆水；對方幫忙澆水；熟了收成
f = await mini(a, 'farm'); g = await mini(b, 'farm'); const main = (x) => x.locator(T + '.mfm-foot .so-btn.main');
await main(f).click(); await until(async () => (await items(a, 'farm', 'plot')).filter((x) => x.state === 'till').length === 12, '翻土'); await f.locator(T + '.mfm-foot .so-btn.main', { hasText: '播種 12 格' }).waitFor(); await main(f).click();
await until(async () => (await items(a, 'farm', 'plot')).filter((x) => x.state === 'grow').length === 12, '播種'); await g.locator(T + '.mfm-foot .so-btn.main', { hasText: '澆水 12 格' }).waitFor(); await main(g).click();
await until(async () => (await items(a, 'farm', 'plot')).every((x) => x.data.help === b.me.id), '對方澆水算幫忙'); await until(() => f.locator('.so-toast', { hasText: '藍瀨' }).count(), '看到對方澆水'); ok('翻土、播種，對方幫忙澆水');
await assert.rejects(b.rpc('farm_work', { p_room: room, p_act: 'pick', p_cells: [0], p_crop: null }).then((r) => { if (!r.did.length) throw new Error('沒熟'); }), /沒熟|LINK/, '沒熟不能收'); ok('時間由伺服器算，沒熟收不了');
if (process.env.MINI_PETS_GROW) { const { execFileSync } = await import('node:child_process'); execFileSync(process.env.MINI_PETS_GROW, [room]);
  f = await mini(a, 'farm'); await f.locator(T + '.mfm-foot .so-btn.main', { hasText: '收成 12 格' }).waitFor(); await main(f).click(); await said(f, '收成'); const barn = (await items(a, 'farm', 'farm'))[0].data.barn; assert.ok(Object.values(barn)[0] > 12, '有人幫忙會多收');
  f = await mini(a, 'pet'); await f.locator(T + '.mpt-act').nth(0).click(); await f.locator('.so-sheet .mpt-food', { hasText: '胡蘿蔔' }).first().click(); await until(async () => (await items(a, 'farm', 'farm'))[0].data.barn.carrot === barn.carrot - 1, '吃掉一個'); ok('收成可以餵寵物'); }

// 房間：住進去、換到的家具、搬沙發對方看得到、不能擺沒有的
f = await mini(a, 'nest'); await f.locator(T + '.mnt-looks button').nth(0).waitFor(); await f.click(T + '.so-foot .so-btn.main'); const nest = await until(async () => (await items(a, 'nest', 'room'))[0], '房間'); g = await mini(b, 'nest'); await g.locator('.mnt-foot').waitFor();
await until(() => f.locator('.so-bar', { hasText: '藍瀨也在' }).count(), '看到對方也在'); await until(() => f.locator('.mnt-crowd .so-av').count(), '頭像站在房間裡'); ok('看得到對方現在也在');
await f.locator(T + '.mnt-foot .so-btn.main').click(); const box = await f.locator(T + '.mnt-box').boundingBox(), sofa = Object.entries(nest.data).find(([, x]) => x?.k === 'sofa')[0], at = (x, y) => [box.x + x * box.width, box.y + y * box.height];
await a.p.mouse.move(...at(.2, .56)); await a.p.mouse.down(); await a.p.mouse.move(...at(.25, .6)); await a.p.mouse.move(...at(.42, .8), { steps: 4 }); await a.p.mouse.up();
const moved = await until(async () => { const r = (await items(b, 'nest', 'room'))[0].data[sofa]; return (r.x !== nest.data[sofa].x || r.y !== nest.data[sofa].y) && r; }, '沙發搬了'); assert.ok(moved.x >= 0 && moved.x <= 92); ok('搬家具，對方那邊的房間也變了');
await f.click(T + '.so-bar .so-ib[aria-label="復原"]'); await until(async () => (await items(b, 'nest', 'room'))[0].data[sofa].y === nest.data[sofa].y, '復原'); ok('一步一步復原');
await assert.rejects(b.rpc('mini_put', { p_room: room, p_app: 'nest', p_kind: 'room', p_id: nest.id, p_item: { data: { f_hack: { k: 'cornlamp', x: 10, y: 10, r: 0 } } }, p_ver: (await items(b, 'nest', 'room'))[0].ver }), /農場/); ok('農場的家具沒換到就擺不出來');
await g.click(T + '.mnt-foot .so-btn >> nth=0'); await g.fill('.so-sheet textarea', '燈幫你留著'); await g.click('.so-sheet .so-btn.main'); await f.click(T + '.so-bar .so-btn'); await f.locator(T + '.mnt-paper', { hasText: '燈幫你留著' }).waitFor({ timeout: 12000 }); ok('小紙條');

// 換整套、還原
await f.locator(T + '.so-row', { hasText: '換個樣子' }).click(); await f.locator(T + '.mnt-look', { hasText: '和室晚風' }).click(); await f.locator(T + '.so-foot .so-btn', { hasText: '套用' }).click(); await until(async () => Object.values((await items(b, 'nest', 'room'))[0].data).some((x) => x?.k === 'kotatsu'), '換成和室');
await f.locator('.so-toast button', { hasText: '還原' }).click(); await until(async () => { const r = (await items(b, 'nest', 'room'))[0]; return r.title === '北歐午後' && r.data[sofa]?.k === 'sofa' && !Object.values(r.data).some((x) => x?.k === 'kotatsu'); }, '還原'); await f.locator(T + '.mnt-foot').waitFor(); ok('換整套樣子、一鍵還原');

// 發到聊天，從卡片打開
await f.click(T + '.so-bar .so-ib >> nth=-1'); await f.locator('.so-menu button', { hasText: '發到聊天' }).click(); await said(f, '發到聊天');
await b.nav('Link.html#room=' + room); const c = await until(async () => b.frame('Link.html'), '聊天室'); const card = c.locator('button', { hasText: '北歐午後' }).last(); await card.waitFor({ timeout: 14000 }); await card.click(); await c.locator('.mnt-foot').waitFor({ timeout: 14000 }); ok('從聊天的卡片打開房間');

// 斷線：說得出來、不當掉；連上就好
await a.p.context().setOffline(true); await f.click(T + '.mnt-foot .so-btn >> nth=0'); await f.fill('.so-sheet textarea', '等一下回來'); await f.click('.so-sheet .so-btn.main'); await sleep(5000); assert.equal(await f.locator('.mnt-scene').count(), 1); assert.ok(await f.locator('.so-sheet textarea').count(), '沒送出去之前，寫的字還在');
await a.p.context().setOffline(false); await sleep(1500); await f.locator('.so-sheet .so-btn.main').click({ timeout: 2500 }).catch(() => {}); await until(async () => (await items(b, 'nest', 'visit')).some((x) => x.body === '等一下回來'), '連上之後寫進去'); ok('斷線、連回來');

// 解除好友：只能看
await b.rpc('unfriend', { p_friend: a.me.id }); f = await mini(a, 'farm'); await f.locator('.mi-lock').waitFor(); assert.equal(await f.locator('.mfm-foot').count(), 0); ok('不是好友之後只能看');
assert.deepEqual([...errors, ...a.errors.filter((e) => !/ERR_INTERNET|Failed to load|fetch/i.test(JSON.stringify(e))), ...b.errors], []); 
await Promise.race([done(), sleep(6000)]); process.exit(0);   // 切過離線的 Chromium 偶爾關不掉，結果已經確認完，不等它
