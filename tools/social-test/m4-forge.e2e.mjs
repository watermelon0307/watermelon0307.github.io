// 自訂小程式：拿現成的試玩、放上架、兩個人一起用；改程式碼、舊版本、停用、放到別的聊天、收掉再復原。
import { account, befriend, sleep, done } from './kit.mjs';
import { open, go, until, check, refused, audits, press, back, panel, top, put, items, soon, inside, guard, own } from './m4-lib.mjs';
const a = await account('予安'), b = await account('小藍'), c = await account('阿哲'), room = await befriend(a, b), other = await befriend(a, c); await open(a); await open(b, { width: 820, height: 1180, reduced: true }); guard('m4-forge', a, b);
const apps = async () => items(a, room, 'forge', 'app'), rows = async () => items(a, room, 'forge', 'store'), one = async (t) => (await apps()).find((x) => x.title === t), titles = (n) => [...document.querySelectorAll('.so-view:not([inert]) .forge-shelf:first-child .forge-cart:not(.blank) b')].map((x) => x.textContent).join() === n;

// ---- 試玩：有例子，內容不會留下來 ----
let A = await go(a, room, 'forge'), B = await go(b, room, 'forge'); await audits(a, '空的架子'); await audits(b, '平板，空的架子');
await A.getByRole('button', { name: /^抽籤，/ }).click(); let box = await inside(a); await until(box, '試玩裡有例子', () => document.querySelectorAll('#lots li').length === 4);
await box.fill('#new', '去看海、去爬山'); await box.click('#put'); await until(box, '一次放兩支', () => document.querySelectorAll('#lots li').length === 6); check(!(await rows()).length && !(await apps()).length, '試玩的時候伺服器上什麼都沒有'); await audits(a, '試玩');

// ---- 放上架：對方的架上自己出現，兩個人同時用 ----
await press(A, '放上架'); await A.waitForSelector('.forge-play:not(.try) .forge-frame'); await until(B, '對方的架上自己出現', titles, '抽籤', 3000); box = await inside(a); await until(box, '放上架之後從空的開始', () => document.querySelectorAll('#lots li').length === 0);
await B.locator('.forge-shelf').first().getByRole('button', { name: '抽籤' }).click(); const far = await inside(b); await box.fill('#new', '去看海'); await box.press('#new', 'Enter'); const t0 = Date.now(); await until(far, '我放一支，對方那邊就多一支', () => document.querySelector('#lots li')?.textContent.includes('去看海'), null, 4000); console.log('    （' + (Date.now() - t0) + ' 毫秒）');
await Promise.all([box.fill('#new', '去爬山').then(() => box.click('#put')), far.fill('#new', '在家睡覺').then(() => far.click('#put'))]); for (const f of [box, far]) await until(f, '兩個人同時放，兩支都在', () => document.querySelectorAll('#lots li').length === 3);
await far.click('#tube'); await until(box, '對方抽了，這邊看得到是誰抽到什麼', () => /小藍抽到的/.test(document.querySelector('#say').textContent)); check(await box.textContent('#say b') === await far.textContent('#say b'), '兩邊抽到的一樣'); await audits(b, '平板，跑著的小程式');
const raw = JSON.stringify(await box.evaluate(() => [mini.me, mini.people, mini.items()])); check(![a.me.id, b.me.id, a.session.access_token, room].some((x) => raw.includes(x)), '盒子裡看不到帳號編號、聊天室編號'); check(/"name":"予安"/.test(raw) && /"name":"小藍"/.test(raw), '看得到名字');

// ---- 斷線：存不進去會說，回來之後不會少 ----
await a.ctx.setOffline(true); await box.fill('#new', '斷線的時候放的'); await box.click('#put'); await until(A, '斷線的時候會說沒有存成功', () => !!document.querySelector('.so-toast.on'), null, 15000); await a.ctx.setOffline(false); await sleep(600); await box.fill('#new', '連回來再放'); await box.click('#put'); await until(far, '連回來之後照樣同步', () => [...document.querySelectorAll('#lots li')].some((x) => x.textContent.includes('連回來再放')), null, 12000);

// ---- 改程式碼 → 換上去 → 對方那邊換成新的 → 換回舊的 ----
await A.getByRole('button', { name: '這張卡帶' }).click(); await A.waitForSelector('.forge-back .forge-top'); await audits(a, '卡帶背面'); await press(A, '再改一次'); await sleep(400); await audits(a, '說要改哪裡'); await press(A, '自己改程式碼'); const code = A.locator('.forge-write textarea').last(), before = await code.inputValue();
await code.fill('只有字'); await press(A, '試試看'); await until(A, '不是網頁就說不是', () => /不是一份網頁/.test(document.querySelector('.forge-notes')?.textContent || '')); await code.fill(before.replace('再放一支', '再放一支籤')); await audits(a, '改程式碼'); await press(A, '試試看'); box = await inside(a); check(await box.getAttribute('#new', 'placeholder') === '再放一支籤', '先試玩改過的'); await press(A, '換上去');
await until(B, '對方正開著，自己換成新的', () => /換成第 2 版/.test(document.querySelector('.so-toast')?.textContent || ''), null, 5000); check(await (await inside(b)).getAttribute('#new', 'placeholder') === '再放一支籤', '新的程式碼'); check((await (await inside(b)).locator('#lots li').count()) >= 4, '存的東西都還在');
A = await go(a, room, 'forge', (await one('抽籤')).id); await A.getByRole('button', { name: '這張卡帶' }).click(); await press(A, '舊的版本'); await A.waitForSelector('.so-view:last-of-type .so-row'); await audits(a, '舊的版本'); await A.locator('.so-view').last().locator('.so-row').first().click(); check(await (await inside(a)).getAttribute('#new', 'placeholder') === '再放一支', '舊的那一版也能先試'); await press(A, '換回這一版'); await soon('換回舊的程式碼，版本往上加', async () => { const x = await one('抽籤'); return x.data.n === 3 && x.body === before; });

// ---- 名字與標籤、停用、清空 ----
A = await go(a, room, 'forge', (await one('抽籤')).id); await A.getByRole('button', { name: '這張卡帶' }).click(); await press(A, '換名字和標籤'); await panel(A).getByLabel('名字', { exact: true }).fill('今天去哪'); await panel(A).getByRole('radio', { name: '第 5 種顏色' }).click(); await audits(a, '貼標籤'); await press(panel(A), '好了'); await until(B, '對方那邊名字也換了', () => document.querySelector('.forge-play h1')?.textContent === '今天去哪');
await press(A, '先停用'); await until(B, '停用之後對方那邊蓋起來', () => /停用中/.test(document.querySelector('.forge-cover')?.textContent || '')); await press(B, '重新啟用'); await soon('兩個人的聊天，對方也能重新啟用', async () => (await one('今天去哪')).state === '');
await until(A, '這邊也知道又能用了', () => /先停用/.test(document.querySelector('.forge-back')?.textContent || '')); await press(A, '清空存的東西'); await press(panel(A), '清空'); await soon('存的東西清空，程式還在', async () => !(await rows()).length && !!(await one('今天去哪')));

// ---- 放到別的聊天、發到聊天、收掉再復原 ----
await sleep(500); await press(A, '放到別的聊天'); await panel(A).getByText('阿哲').click(); await press(panel(A), '傳送'); await soon('另一個聊天有一張全新的', async () => { const l = await items(c, other, 'forge'); return l.length === 1 && l[0].kind === 'app' && l[0].title === '今天去哪' && l[0].data.n === 1; }); check((await items(c, other, 'forge', 'app'))[0].body === before, '程式碼一樣');
await press(A, '從架上收掉'); await until(B, '對方正開著，會說被收掉了', () => /被收掉了/.test(document.querySelector('.forge-cover')?.textContent || '')); await A.locator('.so-toast button').click(); await soon('按復原就回來', async () => !!(await one('今天去哪')));

// ---- 沒有人幫忙做的時候：自己貼 ----
A = await go(a, room, 'forge'); await press(A, '做一個'); await A.waitForSelector('.forge-ask textarea'); await audits(a, '做一個'); await A.locator('.forge-ask textarea').fill('輪流選電影'); await sleep(900); A = await go(a, room, 'forge'); await press(A, '做一個'); check(await A.locator('.forge-ask textarea').inputValue() === '輪流選電影', '寫到一半的話還在');
await press(A, '自己貼程式碼'); await A.locator('.forge-write textarea').last().fill('<title>說早安</title><button id=b style="min-height:44px">早</button><p id=o></p><script>mini.on(l => o.textContent = l.map(x => x.data.t).join()); b.onclick = () => mini.save({ t: mini.me.name + "早" })</script>'); await audits(a, '自己貼'); await press(A, '試試看'); box = await inside(a); await box.click('#b'); await until(box, '自己寫的會動', () => document.querySelector('#o').textContent === '予安早');
await press(A, '放上架'); check(await panel(A).getByLabel('名字', { exact: true }).inputValue() === '說早安', '名字從程式碼裡拿'); await press(panel(A), '好了'); await soon('放上架了', async () => !!(await one('說早安')));

// ---- 沒有權限的人 ----
await a.rpc('block', { p_user: b.me.id }); await refused(put(b, room, 'forge', 'app', { title: 'x', body: '<p>x', data: {} }), 'LINK_', '不是好友之後放不上去');
check(!own(a).length && !own(b).length, '兩邊都沒有錯誤', [...own(a), ...own(b)]); await done();
