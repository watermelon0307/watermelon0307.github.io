// 兩個帳號走一遍：共享資料庫（同時改不同格、800 列的速度）、專案看板（手指長按拖到另一欄）、共同待辦（指派給對方、對方做完）、參考板（拖、縮放、看得到對方正在拖）、
// 聊天裡「貼到便利貼」、斷線再連、解除好友之後只能看。拖曳與縮放都用真的觸控事件（CDP）。
//   LOCAL_WEB_URL=… LOCAL_SUPABASE_URL=… node tools/social-test/mini-boards.e2e.mjs
import { strict as assert } from 'node:assert';
import { randomUUID as id } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
const ok = (t) => console.log('✓ ' + t);
const until = async (fn, what, ms = 9000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) assert.fail('等不到：' + what); await sleep(120); } };
async function finger(x) {
  const c = await x.p.context().newCDPSession(x.p), send = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([px, py], i) => ({ x: px, y: py, id: i })) });
  return { up: () => send('touchEnd', []), tap: async (p) => { await send('touchStart', [p]); await sleep(40); await send('touchEnd', []); },
    async drag(from, to, { hold = 380, rest = 150, up = true } = {}) { await send('touchStart', [from]); await sleep(hold); for (let i = 1; i <= 12; i++) { await send('touchMove', [from.map((v, k) => v + ((to[k] - v) * i) / 12)]); await sleep(18); } await sleep(rest); if (up) await send('touchEnd', []); },
    async pinch([x0, y0], a, b) { const at = (r) => [[x0 - r, y0], [x0 + r, y0]]; await send('touchStart', at(a)); for (let i = 1; i <= 10; i++) { await send('touchMove', at(a + ((b - a) * i) / 10)); await sleep(18); } await send('touchEnd', []); } };
}
const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
try {
  const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
  const put = async (x, app, kind, item) => { const i = id(); await x.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: i, p_item: item, p_ver: null }); return i; };
  const many = (x, app, ops) => x.rpc('mini_many', { p_room: room, p_app: app, p_ops: ops }), items = async (x, app) => (await x.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items;
  await Promise.all([open(a), open(b)]); const F = () => a.frame('Mini.html'), G = () => b.frame('Mini.html'), go = (x, app, item) => x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : ''));

  // ---------- 表格 ----------
  const sheet = await put(a, 'table', 'sheet', { title: '年末大掃除', data: { c_t: { n: '項目', t: 'text', o: 0 }, c_n: { n: '花費', t: 'num', o: 1 }, c_m: { n: '備註', t: 'text', o: 2 } } });
  await many(a, 'table', [{ id: id(), kind: 'row', item: { title: '窗簾送洗', parent: sheet, pos: 1024, data: { n: 300 } } }, { id: id(), kind: 'row', item: { title: '冰箱除霜', parent: sheet, pos: 2048 } }]);
  await Promise.all([go(a, 'table', sheet), go(b, 'table', sheet)]); const cell = (X, row, n) => X().locator('.tb-row', { hasText: row }).locator('.tb-c').nth(n);
  await cell(F, '窗簾', 1).waitFor(); await cell(G, '窗簾', 2).waitFor(); await Promise.all([cell(F, '窗簾', 1).click(), cell(G, '窗簾', 2).click()]);
  const inA = F().locator('.tb-dock input').first(), inB = G().locator('.tb-dock :is(input, textarea)').first(); await inA.fill('480'); await inB.fill('星期三拿'); await Promise.all([inA.press('Enter'), inB.press('Enter')]);
  await until(async () => { const r = (await items(a, 'table')).find((x) => x.title === '窗簾送洗'); return r.data.n === 480 && r.data.m === '星期三拿'; }, '兩個人改的格子都留下'); await until(async () => /480/.test(await cell(G, '窗簾', 1).innerText()) && /星期三拿/.test(await cell(F, '窗簾', 2).innerText()), '兩邊都看到對方改的');
  ok('兩個人同時改同一列的不同格，兩格都留下');
  await F().locator('.tb-dock [aria-label="好了"]').click(); await F().locator('input[aria-label="加一筆"]').evaluate((el) => { const d = new DataTransfer(); d.setData('text', '項目\t花費\t次數\n拖把\t250\t3\n抹布\t60\t12'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await F().locator('.so-btn.main', { hasText: '匯入 2 列' }).click(); await until(async () => (await items(b, 'table')).some((x) => x.title === '抹布' && x.data.n === 60) && /拖把/.test(await G().locator('.so-view').last().innerText()), '貼上的兩列'); await F().locator('.tb-row', { hasText: '拖把' }).waitFor(); ok('從試算表貼上幾列，連新的數字欄一起匯入');
  const big = await put(a, 'table', 'sheet', { title: '書單', data: { c_t: { n: '書名', t: 'text', o: 0 }, c_n: { n: '頁數', t: 'num', o: 1, s: 'sum' }, c_d: { n: '日期', t: 'date', o: 2 }, c_m: { n: '備註', t: 'text', o: 3 } } });
  for (let i = 0; i < 800; i += 200) await many(a, 'table', Array.from({ length: 200 }, (_, k) => ({ id: id(), kind: 'row', item: { title: '第 ' + (i + k + 1) + ' 本', parent: big, pos: (i + k + 1) * 1024, data: { n: 200 + k, d: '2026-0' + (1 + (k % 9)) + '-11', m: '備註 ' + k } } })));
  await a.nav('Friends.html'); await go(a, 'table'); await F().locator('button:visible', { hasText: '書單' }).first().waitFor();
  const spent = await F().evaluate(() => new Promise((r) => { const t = performance.now(); [...document.querySelectorAll('button')].find((x) => /書單/.test(x.textContent)).click(); const look = () => { const v = [...document.querySelectorAll('.so-view')].at(-1); if (v.querySelectorAll('.tb-row').length > 8) requestAnimationFrame(() => r(performance.now() - t)); else requestAnimationFrame(look); }; look(); }));
  assert.ok(spent < 1000, '800 列打開花了 ' + Math.round(spent) + ' 毫秒'); ok('800 列的表格 ' + Math.round(spent) + ' 毫秒打開');

  // ---------- 專案 ----------
  const proj = await put(a, 'project', 'project', { title: '候鳥不寄信', data: { type: 'novel', unit: '字', goal: 60000, l_a: { n: '大綱', o: 0 }, l_b: { n: '草稿', o: 1 }, l_z: { n: '完稿', o: 2, end: true } } });
  await many(a, 'project', ['第一章', '第二章'].map((title, i) => ({ id: id(), kind: 'card', item: { title, parent: proj, state: 'a', pos: (i + 1) * 1024 } }))); await Promise.all([go(a, 'project', proj), go(b, 'project', proj)]);
  const card = (X, t) => X().locator('.ln-card', { hasText: t }), T = await finger(a); await card(F, '第二章').waitFor(); await card(G, '第二章').waitFor(); await sleep(500);
  const from = await mid(card(F, '第二章')), to = [378, from[1] - 20]; await T.drag(from, to, { rest: 700 });
  const lane = await until(async () => { const c = (await items(b, 'project')).find((x) => x.title === '第二章'); return c.state !== 'a' && c.state; }, '卡片換了欄'); await until(() => G().evaluate(() => [...document.querySelectorAll('.ln-lane')].findIndex((l) => /第二章/.test(l.textContent)) > 0), '對方看到卡片在別的欄');
  assert.ok(['b', 'z'].includes(lane)); ok('手指按住卡片，拖到旁邊的欄，對方也看到');

  // 成員：幫對方排分工，對方看到自己的分工和手上的卡片
  const chap = (await items(a, 'project')).find((x) => x.title === '第一章'); await b.rpc('mini_put', { p_room: room, p_app: 'project', p_kind: 'card', p_id: chap.id, p_item: { duty: b.me.id }, p_ver: chap.ver }); const tab = (X) => X().locator('.pj-view .so-seg button', { hasText: '成員' }).click(); await tab(F);
  await F().locator('.so-row', { hasText: '藍瀨' }).click(); await F().locator('.so-sheet .so-chip', { hasText: '校稿' }).click(); await F().locator('.so-sheet .so-row', { hasText: '第一章' }).waitFor(); await F().locator('.so-sheet .so-btn.main').click(); await tab(G); await G().locator('.so-row', { hasText: '校稿' }).filter({ hasText: '進行中 1' }).waitFor(); ok('專案成員：分工與進行中的卡片兩邊都看得到');

  // 對方改過的 App 可以把「網址」存成一段程式或自己寫的一頁：點了只說打不開，不開新分頁
  await put(b, 'project', 'doc', { title: '角色設定集', parent: proj, data: { u: "javascript:top.zx=1" } }); await b.rpc('mini_put', { p_room: room, p_app: 'project', p_kind: 'card', p_id: chap.id, p_item: { data: { a_x: { u: 'data:text/html,<script>top.zx=2</script>', n: '第一章草稿', o: 1 } } }, p_ver: (await items(b, 'project')).find((x) => x.id === chap.id).ver });
  const tabs = []; a.p.context().on('page', (q) => tabs.push(q.url())); const refused = (what) => until(async () => /這個網址不能打開/.test(await F().locator('.so-toast').innerText()), what); await F().locator('.pj-view .so-seg button', { hasText: '文件' }).click(); await F().locator('.pj-doc .open', { hasText: '角色設定集' }).click(); await refused('文件的壞網址');
  await sleep(3600); await go(a, 'project', chap.id); await F().locator('.pj-file button', { hasText: '第一章草稿' }).click(); await refused('附件的壞網址'); assert.deepEqual([tabs, await a.p.evaluate(() => window.zx)], [[], undefined]); ok('專案的文件、附件：網址不是 https 的點了不會開');

  // ---------- 共同待辦 ----------
  await Promise.all([go(a, 'todo'), go(b, 'todo')]); const ask = F().getByPlaceholder('新增待辦'), task = (X) => X().locator('.mi-todo', { hasText: '訂展覽門票' }); await ask.fill('訂展覽門票'); await ask.press('Enter'); await task(F).locator('.open').click();
  const form = F().locator('.so-sheet:not(.out)').last(); await form.getByText('藍瀨').last().click(); await form.getByPlaceholder('新增子項').fill('查票價'); await form.getByPlaceholder('新增子項').press('Enter'); await form.getByText('子項 0/1').waitFor(); await form.getByText('儲存', { exact: true }).click();
  await until(async () => (await items(b, 'todo')).find((x) => x.title === '訂展覽門票')?.duty === b.me.id, '指派給對方'); await task(G).getByText('0/1').waitFor(); await task(G).locator('.tick').click();
  await F().getByText('已完成 1').click(); await until(async () => /藍瀨/.test(await task(F).innerText()), '看得到是誰做完的'); ok('共同待辦：新增、加子項、指派給對方；對方打勾，這邊看到是誰做完的');

  // ---------- 參考板 ----------
  const wall = await put(b, 'board', 'board', { title: '新房間', data: { look: 'wall' } }), pin = (body, x, y, data = {}) => ({ id: id(), kind: 'pin', item: { body, parent: wall, pos: 1024 + y + x, data: { t: 'note', c: 't1', x, y, w: 180, ...data } } }), P = [pin('床靠窗', 0, 0), pin('紗簾', 240, 0), pin('先量窗台', 0, 220), { ...pin('', 260, 240), item: { parent: wall, pos: 9999, data: { t: 'color', hex: '#8FA3BF', x: 260, y: 240, w: 110 } } }];
  await many(b, 'board', P); await Promise.all([go(a, 'board', wall), go(b, 'board', wall)]); const on = (X, t) => X().locator('.bd-pin', { hasText: t }), spot = (X, t) => on(X, t).evaluate((e) => e.style.transform);
  await on(F, '床靠窗').waitFor(); await on(G, '床靠窗').waitFor(); await sleep(900);
  const was = await spot(F, '先量窗台'), p0 = await mid(on(F, '先量窗台')); await T.drag(p0, [p0[0] + 60, p0[1] + 40], { hold: 10 }); await sleep(700); assert.equal(await spot(F, '先量窗台'), was, '滑過去不能把東西拖走'); assert.notDeepEqual((await mid(on(F, '先量窗台'))).map(Math.round), p0.map(Math.round), '畫面有跟著移動');
  const p1 = await mid(on(F, '先量窗台')); await T.drag(p1, [p1[0] + 40, p1[1] + 120], { up: false, rest: 200 }); await until(async () => (await G().locator('.bd-who').allInnerTexts()).join() === 'Haru', '對方看到誰正在拖'); await T.up();
  await until(async () => { const x = (await items(b, 'board')).find((q) => q.id === P[2].id).data; return x.y > 260 && (await spot(G, '先量窗台')) === `translate3d(${x.x}px, ${x.y}px, 0px)`; }, '放下之後兩邊位置一樣'); await until(async () => !(await G().locator('.bd-who').count()), '名字收掉');
  ok('按住才拿得起來，對方看得到名字，放下後位置一樣');
  const pct = async () => +(await F().locator('.bd-zoom span').innerText()).replace('%', ''), k0 = await pct(); await T.pinch([195, 420], 90, 45); await until(async () => (await pct()) < k0 * .7, '兩指縮小'); const k1 = await pct(); await T.pinch([195, 420], 45, 110); await until(async () => (await pct()) > k1 * 1.6, '兩指放大'); ok('兩指縮放');
  await F().locator('.bd-zoom').click(); await F().locator('.so-menu button', { hasText: '看全部' }).click(); await sleep(500);
  await T.tap([30, 720]); await sleep(150); await F().locator('.bd-tool', { hasText: '更多' }).click(); await F().locator('.so-menu button', { hasText: '整理' }).click(); await until(async () => (await items(b, 'board')).filter((x) => x.kind === 'pin').every((x) => x.data.w === 220 || x.data.t === 'color'), '整理'); await F().locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => (await items(b, 'board')).find((x) => x.id === P[1].id).data.x === 240, '復原'); ok('整理成幾欄，按復原全部回到原位');
  // 同一頁已經開過專案的看板：看板的樣式不能跑到牆上的連結卡片
  await put(b, 'board', 'pin', { title: '這家店的窗簾有很多種布料可以挑，價錢也寫得很清楚', parent: wall, pos: 9000, data: { t: 'link', u: 'https://example.com/curtain', x: 0, y: 420, w: 200 } }); const link = on(F, '這家店的窗簾'); await link.waitFor();
  const wide = await link.evaluate((e) => [e.offsetWidth, e.querySelector('b').offsetWidth]); assert.ok(wide[1] <= wide[0], '連結的字超出卡片 ' + wide); assert.ok(await F().evaluate(() => [...document.styleSheets].some((x) => /lanes\.css/.test(x.href || ''))), '同一頁開過看板'); ok('開過專案之後，牆上的連結卡片還是好好的');

  // ---------- 聊天：貼到便利貼 ----------
  const say = (w, t) => w.rpc('send', { p_room: room, p_kind: 'text', p_body: t, p_meta: {}, p_client_id: id() }); await say(b, 'Wi-Fi 密碼貼在冰箱側邊'); await a.nav('Link.html#room=' + room); const L = a.frame('Link.html'), msg = L.locator('.lk-msg', { hasText: 'Wi-Fi' }).locator('[data-menu]').first(); await msg.waitFor(); await sleep(400);
  await msg.click({ button: 'right' }); const stick = L.getByRole('menuitem', { name: '貼到便利貼', exact: true }); await L.locator('.lkc-acts').waitFor(); if (!await stick.count()) await L.locator('.lkc-more').click(); await stick.click(); await L.locator('button', { hasText: '看看' }).waitFor(); const made = await items(b, 'board'), note = made.find((x) => /Wi-Fi/.test(x.body)); assert.equal(made.find((x) => x.id === note.parent).data.look, 'notes');
  await L.locator('button', { hasText: '看看' }).click(); await L.locator('.bd-note', { hasText: 'Wi-Fi' }).waitFor(); ok('長按訊息貼到便利貼，沒有就自動開一面');
  await go(b, 'board', note.parent); await G().locator('.bd-note', { hasText: 'Wi-Fi' }).waitFor(); await G().locator('.bd-quick textarea').fill('謝啦，記下來了'); await G().locator('.bd-quick .go').click(); await L.locator('.bd-note', { hasText: '記下來了' }).waitFor(); ok('兩個人寫在同一面便利貼');
  await L.evaluate(() => { WarmthLinkExt.over.close(true); WarmthLinkExt.mini(); }); await L.locator('.mi-tile', { hasText: '便利貼' }).click(); await L.locator('.bd-note', { hasText: '記下來了' }).waitFor(); assert.equal((await items(a, 'board')).filter((x) => x.data.look === 'notes').length, 1); ok('抽屜的「便利貼」直接到同一面');

  // ---------- 斷線 ----------
  await b.ctx.setOffline(true); await G().locator('.bd-quick textarea').fill('斷線的時候寫的'); await G().locator('.bd-quick .go').click(); const redo = G().locator('.so-toast button', { hasText: '再試' }); await redo.waitFor(); await b.ctx.setOffline(false); await redo.click(); await L.locator('.bd-note', { hasText: '斷線的時候寫的' }).waitFor(); ok('斷線寫的不會不見，連上按再試就貼上');

  // ---------- 解除好友：只能看 ----------
  await go(a, 'board', wall); await on(F, '床靠窗').waitFor(); await b.rpc('unfriend', { p_friend: a.me.id }); await assert.rejects(b.rpc('mini', { p_room: room, p_app: 'board', p_since: 0 }));
  const p2 = await mid(on(F, '床靠窗')), y0 = (await items(a, 'board')).find((x) => x.id === P[0].id).data.y; await T.drag(p2, [p2[0], p2[1] + 90]); await F().locator('.bd-view .mi-lock').waitFor(); await sleep(300); assert.equal((await items(a, 'board')).find((x) => x.id === P[0].id).data.y, y0); assert.equal(await F().locator('.bd-tool').count(), 0); ok('被解除好友：正開著的牆馬上變成只能看，拖了也不會存');
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
} finally { await done(); }
process.exit(0);   // 觸控事件用過之後，無頭瀏覽器有時不會自己結束，讓 Playwright 在離開時收掉
