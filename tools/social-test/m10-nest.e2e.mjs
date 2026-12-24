// 共享空間：兩個人同時佈置同一間房間。各搬各的都留著、同一件先到的算、用手拖會對齊、只復原自己的、斷線不會亂、留言和腳印、牆上的月曆跟共同日程連著。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, panel, tap, check, until, sees, start, go, back, more, put, items, guard, fine, clean, PAD } from './m10-lib.mjs';
const a = await account('一禾'), b = await account('阿哲'), room = await befriend(a, b); await Promise.all([start(a), start(b)]); guard('m10-nest', a, b);
const home = async () => (await items(a, room, 'nest', 'room'))[0], things = async () => Object.entries((await home()).data).filter(([k, v]) => k.startsWith('o:') && v), drawn = (x) => F(x).evaluate(() => [...document.querySelectorAll('.so-view:not([inert]) .nest-svg > [data-o], .so-view:not([inert]) .nest-svg > g [data-o]')].map((n) => n.getAttribute('data-o')).filter((v, i, l) => l.indexOf(v) === i).sort().join());
const box = async (x, id) => { const l = await top(x).locator('.nest-svg [data-o="' + id + '"]').evaluateAll((ns) => ns.map((n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })); const f = await F(x).frameElement().then((e) => e.boundingBox()), u = l.reduce((s, r) => [Math.min(s[0], r[0]), Math.min(s[1], r[1]), Math.max(s[2], r[2]), Math.max(s[3], r[3])], [1e9, 1e9, -1e9, -1e9]); return { x: f.x + (u[0] + u[2]) / 2, y: f.y + (u[1] + u[3]) / 2, r: u }; };
const drag = async (x, id, dx, dy) => { const p = await box(x, id); await x.p.mouse.move(p.x, p.y); await x.p.mouse.down(); for (let i = 1; i <= 8; i++) await x.p.mouse.move(p.x + dx * i / 8, p.y + dy * i / 8); await sleep(120); await x.p.mouse.up(); };

// ---- 兩個人都在挑房型，一個先住進去 ----
await Promise.all([go(a, room, 'nest'), go(b, room, 'nest')]); await top(a).locator('#nest-new').fill('河邊的公寓'); await tap(a, '住進來'); await until('對方那邊自己跟著進到同一間', async () => (await top(b).locator('.nest-cap h2').innerText()) === '河邊的公寓', 20000); await until('兩邊看到一樣的家具', async () => { const p = await drawn(a); return p.length > 50 && p === (await drawn(b)); });
check((await things()).length >= 20, '附家具的房型一進去就擺好了');

// ---- 一起佈置：同時放、同時搬不同的東西 ----
await Promise.all([tap(a, '佈置'), tap(b, '佈置')]); await until('看得到對方也在佈置', async () => (await top(a).locator('.so-bar').innerText()).includes('阿哲也在佈置')); const n0 = (await things()).length; await tap(b, '植物', { role: 'radio' }); await Promise.all([tap(a, '放編繩木椅'), tap(b, '放虎尾蘭')]); await until('同一秒各放一件，兩件都在', async () => { const l = (await things()).map(([, o]) => o.k); return l.length === n0 + 2 && l.includes('wish') && l.includes('snake'); }); await until('兩邊的畫面一樣', async () => (await drawn(a)) === (await drawn(b)));
const chair = (await things()).find(([, o]) => o.k === 'wish')[0].slice(2), at = async (id) => { const o = (await home()).data['o:' + id]; return o && [o.x, o.y, o.r || 0].join(); }; let was = await at(chair); await drag(a, chair, 26, 15); await until('用手拖得動，落在格子上', async () => { const now = await at(chair); return now && now !== was && now.split(',').every((v) => Number.isInteger(+v)); }); await until('對方那邊說得出是誰動了什麼', async () => (await top(b).locator('.so-bar').innerText()).includes('編繩木椅'));
// 復原只復原自己的：對方按復原，收回的是他放的植物，我的椅子還在；再重做回來
await tap(b, '復原'); await until('只收回自己放的那一件', async () => { const l = (await things()).map(([, o]) => o.k); return !l.includes('snake') && l.includes('wish'); }); await tap(b, '重做'); await until('重做就回來', async () => (await things()).some(([, o]) => o.k === 'snake'));
// 同一件，兩個人同一秒動：一樣的結果，慢的那個知道是誰先動的
was = await at(chair); await F(b).locator('.nest-cats').getByRole('button', { name: '家具表' }).click(); await sleep(400); await panel(b).getByRole('button', { name: /編繩木椅/ }).first().click(); await sleep(400); await Promise.all([tap(a, '轉', { ms: 0 }), tap(b, '轉', { ms: 0 })]); await sleep(900); await until('兩邊最後是同一個樣子', async () => { const [p, q] = await Promise.all([a, b].map(async (x) => JSON.stringify(await box(x, chair).then((y) => y.r.map(Math.round))))); return p === q && (await at(chair)) !== was; });

// ---- 收走、復原 ----
await tap(a, '收走'); await until('收走了，對方那邊也不見了', async () => !(await at(chair)) && !(await drawn(b)).split(',').includes(chair)); await tap(a, '復原'); await until('自己收走的放回來了', async () => !!(await at(chair)));

// ---- 斷線：做的事先看得到，連不上就退回去，連上後兩邊一樣 ----
await b.ctx.setOffline(true); await tap(b, '燈', { role: 'radio' }); await top(b).locator('.nest-cell').first().click(); await sleep(5200); await b.ctx.setOffline(false); await sleep(1500); await until('連上以後，兩邊跟伺服器都一樣', async () => { const ids = (await things()).map(([k]) => k.slice(2)).sort().join(); return ids === (await drawn(a)) && ids === (await drawn(b)); }, 25000);

// ---- 大小、牆、改名字 ----
if (await top(a).getByRole('button', { name: '回到目錄' }).count()) await tap(a, '回到目錄'); await tap(a, '房間', { role: 'radio' }); await tap(a, '大小', { role: 'tab' }); const small = (await home()).data.w; await top(a).locator('.nest-size .so-seg').first().locator('[aria-selected="false"]').first().click(); await sleep(500); await until('改小之後，每件東西都還在房間裡', async () => { const d = (await home()).data; return d.w !== small && Object.entries(d).filter(([k, v]) => k.startsWith('o:') && v && !v.s).every(([, o]) => o.x >= 0 && o.y >= 0 && o.x <= d.w && o.y <= d.d); }); await clean(a, '佈置', { sizes: PAD, shot: 'm10-edit' });

// ---- 留言、腳印、活的東西 ----
await back(b); await tap(b, '留句話'); await panel(b).locator('#nest-note').fill('這盞燈留給我看書'); await tap(b, '留下', { in: panel(b) }); await back(a); await sees(a, '這盞燈留給我看書', '留言自己出現在對方那邊'); await tap(a, '喜歡這則留言'); await until('喜歡也看得到', async () => (await items(b, room, 'nest', 'visit')).some((x) => x.marks?.some((m) => m.k === 'like'))); await until('腳印', async () => (await items(a, room, 'nest', 'visit')).filter((x) => x.data.k === 'step').length === 2);
const due = new Date(Date.now() + 3 * 864e5).toISOString(); await put(b, room, 'calendar', 'event', { title: '去看河堤的燈', due, data: { start: due, end: new Date(Date.parse(due) + 36e5).toISOString(), tz: 'Asia/Taipei' } }); await more(a, '家具表'); await panel(a).getByRole('button', { name: /掛曆/ }).first().click(); await until('牆上的掛曆是共同日程的下一件事', async () => (await top(a).locator('.nest-cap').innerText()).includes('去看河堤的燈')); await tap(a, '打開共同日程'); await until('點下去就到共同日程', async () => !(await top(a).locator('.nest-cap').count()) && (await top(a).innerText()).includes('去看河堤的燈'), 20000); await back(a);

// ---- 拍下來、收掉 ----
await clean(a, '看房間', { sizes: PAD, shot: 'm10-room' }); await tap(a, '拍下來'); await until('照片沖好了', async () => (await top(a).locator('.nest-print img').evaluate((i) => i.naturalWidth)) > 1000, 20000); await tap(a, '傳到聊天'); await until('聊天裡有那張照片', async () => (await b.rpc('messages', { p_room: room })).messages.some((m) => m.kind === 'image'), 20000); await more(a, '收掉這間房間'); await sees(b, '這間房間收掉了', '對方正在看的也跟著收掉'); await F(a).locator('.so-toast').getByRole('button', { name: '復原' }).click(); await until('復原，兩邊都回來了', async () => (await top(b).innerText()).includes('河邊的公寓'));
fine(a, b); await done(); process.exit(0);
