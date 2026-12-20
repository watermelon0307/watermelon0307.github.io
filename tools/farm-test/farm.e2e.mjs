/* 小小田園 · 瀏覽器整合測試：node tools/farm-test/farm.e2e.mjs
   真的開頁面、用鍵盤與點擊玩一輪：建立世界 → 出門 → 鋤地播種澆水 → 睡覺換日存檔 → 重新整理讀檔 → AI 居民澆水 → 釣魚 → 商店 → 手機版面。
   用 --shots <資料夾> 會把幾個畫面存成圖。 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shotsAt = process.argv.indexOf('--shots'), SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : '';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.md': 'text/plain' };
const server = http.createServer((req, res) => {
  // A top-level Chromium visit also asks the test origin for a site icon.
  // Farm normally runs inside the OS frame. Keep errors on every app asset.
  if (req.url === '/favicon.ico') { res.writeHead(204).end(); return; }
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL = 'http://127.0.0.1:' + server.address().port + '/os/Farm.html';
let pass = 0, failed = 0;
function ok(c, name, extra) { if (c) { pass++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
const problems = [];
async function open(viewport, touch) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: !!touch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push('頁面錯誤：' + e.message));
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /FarmArt\] 沒有這張圖/.test(t)) problems.push(m.type() + '：' + t.slice(0, 200)); });
  await page.goto(URL); await page.waitForSelector('#ftitle h1');
  return { ctx, page };
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const st = (page, fn, arg) => page.evaluate(fn, arg);
const me = (page) => st(page, () => { const a = PixelFarm.me(); return a && { map: a.map, x: a.x, y: a.y, dir: a.dir, energy: a.energy, slot: a.slot, tut: a.tut | 0, water: a.water, inv: a.inv.map((s) => s && s.id) }; });
async function hold(page, key, ms) { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); await sleep(60); }
async function until(page, fn, ms, arg) { try { await page.waitForFunction(fn, arg, { timeout: ms || 8000 }); return true; } catch { return false; } }
/* 走到某一格的中央（鍵盤）：看著狀態修正方向，最多 12 秒 */
async function walkTo(page, x, y) {
  const t0 = Date.now(); let last = '';
  while (Date.now() - t0 < 12000) {
    const a = await me(page), dx = x + 0.5 - a.x, dy = y + 0.5 - a.y; if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) break;
    const k = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w');
    if (k !== last) { if (last) await page.keyboard.up(last); await page.keyboard.down(k); last = k; }
    await sleep(Math.max(20, Math.min(220, Math.max(Math.abs(dx), Math.abs(dy)) * 200)));
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 1.2) { await page.keyboard.up(last); last = ''; }
  }
  if (last) await page.keyboard.up(last); await sleep(80);
}
// Check the same target the game uses. Turning moves the character a
// little, and on a busy renderer 35 ms can span zero frames or two. Let
// the previous swing finish, line up, then press Space exactly once.
async function tend(page, key) {
  const [dir, x, y] = {a:[6,14,13], w:[4,15,12], s:[0,15,14]}[key];
  const aimed = () => st(page, ([dir,x,y]) => {
    const tile = PixelFarm.target();
    return PixelFarm.me().dir === dir && tile[0] === x && tile[1] === y;
  }, [dir,x,y]);
  await page.waitForFunction(() => PixelFarm.scene.useT <= 0);
  for (let tries = 0; tries < 4 && !(await aimed()); tries++) {
    await walkTo(page, 15, 13);
    if (await aimed()) break;
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(d => PixelFarm.me().dir === d, dir, {timeout: 2500});
    } finally {
      await page.keyboard.up(key);
    }
  }
  if (!(await aimed())) throw new Error('無法對準田格 ' + x + ',' + y);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !PixelFarm.useEdge && PixelFarm.scene.useT <= 0);
}

console.log('建立世界');
let { ctx, page } = await open({ width: 1280, height: 800 });
ok(await page.textContent('#ftitle h1') === '小小田園' && !(await page.$('text=繼續')), '標題畫面；沒有存檔時只有「建立新的田園」');
await page.click('text=建立新的田園');
await page.fill('.ffield input', '測試世界'); await page.click('text=下一步');
ok((await page.$$('.ftype')).length === 6, '六種農場地形可以選，各有真的生成的縮圖');
await page.click('.ftype:has-text("河畔農場")'); await page.click('text=下一步');
await page.click('text=下一步'); ok(await page.$('.fpanel.k-wizard .flook'), '沒填角色名字不能往下');
await page.fill('.ffield input', '小田');
const before = await st(page, () => document.querySelector('.flookprev canvas').toDataURL());
await page.click('.frowopt:has-text("髮型") >> text=▶'); await page.click('.frowopt.col:has-text("髮色") .fsw button >> nth=9');
const after = await st(page, () => document.querySelector('.flookprev canvas').toDataURL());
ok(before !== after, '捏臉：換髮型、髮色，預覽的像素人物跟著變');
await shot(page, '01-look');
await page.click('text=下一步'); await page.fill('.ffield input', '測試農場'); await page.click('text=下一步');
await page.waitForSelector('.fcastc'); await page.click('.fcastc:has-text("阿穗")'); await page.click('text=下一步');
ok(/阿穗/.test(await page.textContent('.fsum')), '確認頁列出邀請的居民');
await page.click('text=開始第一天');
ok(await until(page, () => PixelFarm.scene && PixelFarm.me() && document.body.dataset.screen === 'game' && PixelFarm.scene.views.p1), '進入遊戲：場景建好、人物出現');
let s = await st(page, () => ({ type: PixelFarm.state.type, gold: PixelFarm.state.gold, n: PixelFarm.state.order.length, ai: PixelFarm.state.actors.ai_helper_sui && PixelFarm.state.actors.ai_helper_sui.kind, saved: !!localStorage.getItem('warmth.farm.v1.index'), z: PixelFarm.zoom, cw: PixelFarm.game.canvas.width, css: PixelFarm.game.canvas.getBoundingClientRect().width, ir: getComputedStyle(PixelFarm.game.canvas).imageRendering }));
ok(s.type === 'river' && s.gold === 500 && s.n === 2 && s.ai === 'ai' && s.saved, '世界：河畔農場、500 金幣、你和阿穗兩個人，已經存檔', s);
ok(Number.isInteger(s.z) && Math.abs(s.css - s.cw * s.z) < 1 && /pixelated|crisp/.test(s.ir), '像素清晰：整數倍率 ' + s.z + '×、最近鄰縮放', s);
ok(/小田/.test(await page.textContent('#fname')) && /春 1 日/.test(await page.textContent('#fday')) && /新手教學 1\/6/.test(await page.textContent('#fquest')), 'HUD：名字、日期、任務追蹤');

console.log('走路與新手教學');
await walkTo(page, 6, 8);
await page.keyboard.down('s');
try {
  ok(await until(page, () => PixelFarm.me().map === 'farm'), '用鍵盤走到門口，出門到農場');
} finally {
  await page.keyboard.up('s');
}
// Moving left immediately after the warp into (24,7) hits the mailbox
// at (21,7). Follow the lane before crossing the field on row 13. The
// number of frames spent changing maps varies between CI and desktop.
await walkTo(page, 24, 13);
const lane = await me(page);
ok(Math.floor(lane.x) === 24 && Math.floor(lane.y) === 13, '沿著家門前的小路走到田邊', lane);
ok((await me(page)).tut === 1 && /2\/6/.test(await page.textContent('#fquest')), '教學前進到第 2 步');
await walkTo(page, 15, 13);
let a = await me(page); ok(Math.floor(a.x) === 15 && Math.floor(a.y) === 13, '走到田中間（15,13）', a);
await page.keyboard.press('1');
for (const k of ['a', 'w', 's']) await tend(page, k);
let soil = await st(page, () => Object.keys(PixelFarm.state.maps.farm.soil).length);
ok(soil === 3 && (await me(page)).tut === 2, '鋤了 3 格田，教學到第 3 步', { soil, tut: (await me(page)).tut });
await walkTo(page, 15, 13); await page.keyboard.press('7');   // 點方向鍵轉身會走一小步，每一輪先站回格子中央
for (const k of ['a', 'w', 's']) await tend(page, k);
await walkTo(page, 15, 13); await page.keyboard.press('2');
for (const k of ['a', 'w', 's']) await tend(page, k);
s = await st(page, () => { const m = PixelFarm.state.maps.farm; return Object.values(m.soil).map((so) => [so.c && so.c.id, so.w]); });
a = await me(page);
ok(s.length === 3 && s.every((x) => x[0] === 'turnip' && x[1] === 1) && a.tut === 4 && a.water === 17 && a.energy < 100, '播種、澆水各 3 格：田裡有濕的蕪菁、水壺少 3 格、體力有扣', { s, a: { tut: a.tut, water: a.water, e: a.energy } });
ok(await st(page, () => Object.keys(PixelFarm.scene.crops).length === 3 && PixelFarm.scene.lSoil.getTilesWithin().filter((t) => t.index >= 0).length === 3), '畫面上真的有 3 格田與 3 株作物');
await shot(page, '02-field');
await page.keyboard.press('b'); ok(await page.$('.fpanel.k-bag .fgrid'), '按 B 打開背包');
await page.click('.fpanel.k-bag .fslot >> nth=6'); ok(/蕪菁種子/.test(await page.textContent('.fdetail')), '點種子看得到說明');
await page.keyboard.press('Escape'); ok(!(await page.$('.fpanel')), 'Esc 關掉面板');

console.log('睡覺、換日、存檔');
await st(page, () => { const a = PixelFarm.me(); PixelFarm.do({ t: 'note', k: 'tut', v: 5 }); a.map = 'house'; a.x = 10.5; a.y = 4.6; a.dir = 4; PixelFarm.state.tomorrow = 'sun'; });
await sleep(400); await page.keyboard.press('e');
ok(await page.waitForSelector('.fpanel.k-bed', { timeout: 3000 }).then(() => true, () => false), '在床邊按互動，問要不要睡', await st(page, () => ({ p: PixelFarm.paused, panel: FarmUI.panel(), a: [PixelFarm.me().map, PixelFarm.me().x, PixelFarm.me().y, PixelFarm.me().dir], mk: PixelFarm.scene.mapKey, err: PixelFarm.lastErr, hid: document.hidden })));
await page.click('.fpanel.k-bed .fnav .pri');
ok(await page.waitForSelector('.fpanel.k-day', { timeout: 4000 }).then(() => true, () => false), '睡覺後出現早安結算');
s = await st(page, () => ({ day: PixelFarm.state.day, st: Object.values(PixelFarm.state.maps.farm.soil).map((so) => so.c.st), e: PixelFarm.me().energy, tut: PixelFarm.me().tut, saved: JSON.parse(localStorage.getItem('warmth.farm.v1.w.' + PixelFarm.state.id)).day, bak: !!localStorage.getItem('warmth.farm.v1.b.' + PixelFarm.state.id) }));
ok(s.day === 1 && s.st.every((x) => x === 1) && s.e === 100 && s.tut === 6 && s.saved === 1 && s.bak, '到第 2 天：作物長一階、體力回滿、教學完成、存檔與前一天的備份都在', s);
await page.click('text=開始這一天');
await page.reload(); await page.waitForSelector('#ftitle h1');
ok(/繼續：測試農場/.test(await page.textContent('.ft-btns')), '重新整理後標題有「繼續」');
await page.click('text=繼續'); await until(page, () => PixelFarm.scene && PixelFarm.me() && PixelFarm.scene.views.p1);
s = await st(page, () => ({ day: PixelFarm.state.day, crops: Object.values(PixelFarm.state.maps.farm.soil).filter((so) => so.c).length, name: PixelFarm.me().name, ai: !!PixelFarm.state.actors.ai_helper_sui }));
ok(s.day === 1 && s.crops === 3 && s.name === '小田' && s.ai, '讀檔：第 2 天、3 株作物、居民都還在', s);

console.log('AI 居民');
await st(page, () => { const S = PixelFarm.state; S.weather = 'sun'; Object.values(S.maps.farm.soil).forEach((so) => { so.w = 0; }); S.min = 480; FarmAI.applyOrder(S, 'ai_helper_sui', 'water'); const a = PixelFarm.me(); a.map = 'farm'; a.x = 18.5; a.y = 12.5; });
const ai0 = await st(page, () => { const b = PixelFarm.state.actors.ai_helper_sui; return { map: b.map, x: b.x, y: b.y, e: b.energy, w: b.water }; });
const watered = await until(page, () => Object.values(PixelFarm.state.maps.farm.soil).every((so) => so.w === 1), 60000);
const ai1 = await st(page, () => { const b = PixelFarm.state.actors.ai_helper_sui; return { map: b.map, x: b.x, y: b.y, e: b.energy, w: b.water, status: FarmAI.status(PixelFarm.state, b.id), view: !!PixelFarm.scene.views[b.id] }; });
ok(watered && ai1.map === 'farm' && ai1.e < ai0.e && ai1.w === ai0.w - 3 && ai1.view, '交代阿穗澆水：他自己從家裡走到田邊把 3 格澆完（扣了他的體力和水）', { ai0, ai1 });
ok(/幫我澆水/.test(ai1.status), '成員狀態寫得出他在做什麼：' + ai1.status);
await shot(page, '03-ai');
await page.keyboard.press('m'); ok(/阿穗/.test(await page.textContent('.fpanel.k-members')) && /聯機還沒開放/.test(await page.textContent('.fpanel.k-members')), '成員面板列出居民；真人聯機誠實標示還沒開放');
await page.click('.fpanel.k-members >> text=交代'); await page.waitForSelector('.fpanel.k-talk');
await page.click('.fpanel.k-talk >> text=去釣魚'); await sleep(300);
ok(await st(page, () => PixelFarm.state.ai.ai_helper_sui.order === 'fish') && /水邊/.test(await page.textContent('.ftalklog')), '在對話裡交代「去釣魚」，他接下來的工作改了');
await page.keyboard.press('Escape');

console.log('釣魚');
const spot = await st(page, () => { const S = PixelFarm.state, m = S.maps.farm, G = FarmData.G; for (let y = 3; y < m.h - 2; y++) for (let x = 3; x < m.w - 3; x++) if (m.g[y * m.w + x] === G.WATER && m.g[y * m.w + x - 1] === G.GRASS && FarmSim.walkable(S, 'farm', x - 1, y) && m.g[y * m.w + x + 1] === G.WATER) { const a = PixelFarm.me(); a.x = x - 0.5; a.y = y + 0.5; a.dir = 2; return [x, y]; } return null; });
await sleep(300); await page.keyboard.press('6'); await sleep(100);
await page.keyboard.down('Space'); await sleep(450);
ok(await st(page, () => PixelFarm.fish && PixelFarm.fish.phase === 'charge' && !document.getElementById('fcharge').hidden), '拿釣竿面向水面按住：出現力道條');
await page.keyboard.up('Space');
ok(await until(page, () => PixelFarm.fish && PixelFarm.fish.phase === 'wait' && PixelFarm.scene.casts.p1, 3000), '放開就拋竿，浮標落在水面');
ok(await until(page, () => PixelFarm.fish && PixelFarm.fish.phase === 'bite', 9000), '等一下有魚上鉤（跳出提示）');
await page.keyboard.press('Space');
ok(await page.waitForSelector('.fpanel.k-fishgame .fgtrack', { timeout: 3000 }).then(() => true, () => false), '按下去進入拉線小遊戲');
// Read the actual rendered positions. The green bar has momentum, so
// release before it reaches the fish and start lifting before it falls
// past the target. No writes to the simulation, catches or inventory.
const played = await st(page, () => new Promise((res) => {
  const t0=performance.now();
  let down=false,at,position,previous,frames=0;
  const key=d=>window.dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{key:' '}));
  const finish=done=>{
    if(down)key(false);
    res({done,ms:performance.now()-t0,frames});
  };
  function tick(now){
    const bar=document.querySelector('.fgbar'),fish=document.querySelector('.fgfish');
    if(!bar||!fish)return finish(true);
    if(now-t0>40000)return finish(false);
    const center=parseFloat(bar.style.bottom||0)+bar.offsetHeight/2;
    const target=parseFloat(fish.style.bottom)+fish.offsetHeight/2;
    if(Number.isFinite(target)){
      const dt=at==null?0:Math.max(.001,Math.min(.05,(now-at)/1000));
      const velocity=dt?(center-position)/dt:0;
      const drift=dt?(target-previous)/dt:0;
      const lead=Math.max(-18,Math.min(18,drift*.09));
      const stop=velocity*Math.abs(velocity)/(velocity>0?840:1040);
      const want=center+stop<target+lead;
      if(want!==down){down=want;key(down);}
      at=now;position=center;previous=target;frames++;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}));
await sleep(300);
s = await st(page, () => ({ fish: PixelFarm.me().inv.filter((x) => x && FarmData.ITEMS[x.id].kind === 'fish').map((x) => x.id), caught: PixelFarm.state.stats.caught, paused: PixelFarm.paused, xp: PixelFarm.me().xp.fish }));
ok(played.done && s.fish.length === 1 && s.xp > 0 && s.paused === 0, '照著魚的位置按住／放開，把魚釣起來：背包多一條' + (s.fish[0] ? FarmDataName(s.fish[0]) : ''), { played, s });
function FarmDataName(id) { return '（' + id + '）'; }

console.log('村莊商店');
await st(page, () => { const S = PixelFarm.state, a = PixelFarm.me(); S.min = 600; a.map = 'village'; a.x = 9.5; a.y = 12.4; a.dir = 4; });
await until(page, () => PixelFarm.scene.mapKey === 'village'); await sleep(200);
await hold(page, 'w', 250);
ok(await page.waitForSelector('.fpanel.k-shop', { timeout: 3000 }).then(() => true, () => false), '走到種子行門口往上走，進店');
const g0 = await st(page, () => PixelFarm.state.gold);
await page.click('.fpanel.k-shop .frow:has-text("馬鈴薯種子") >> text=買 1');
s = await st(page, () => ({ gold: PixelFarm.state.gold, n: FarmSim.count(PixelFarm.me(), 'seed_potato') }));
ok(s.gold === g0 - 40 && s.n === 1, '買 1 包馬鈴薯種子：金幣少 40、背包多 1 包', s);
await page.click('.fpanel.k-shop .ftabs >> text=賣'); await page.click('.fpanel.k-shop >> text=/全賣/ >> nth=0');
ok(await st(page, (g) => PixelFarm.state.gold > g, s.gold), '把釣到的魚賣掉，金幣增加');
await shot(page, '04-shop'); await page.keyboard.press('Escape');
await st(page, () => { PixelFarm.state.min = 1300; }); await sleep(700);
ok(await st(page, () => PixelFarm.scene.dark.alpha > 0.4 && PixelFarm.scene.lights.length > 0), '晚上畫面變暗、店和石燈籠亮起來');
await shot(page, '05-night');
await ctx.close();

console.log('手機版面（390×844，觸控）');
({ ctx, page } = await open({ width: 390, height: 844 }, true));
await page.click('text=建立新的田園'); for (const v of ['手機世界', null, '阿田', '手機農場', null]) { if (v) await page.fill('.ffield input', v); await page.click('text=下一步'); await sleep(120); }
await page.click('text=開始第一天'); await until(page, () => PixelFarm.scene && PixelFarm.scene.views.p1);
s = await st(page, () => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; }; return { pad: !document.getElementById('fpad').hidden, stick: r('fstick'), A: r('fbtnA'), hot: r('fhot'), stat: r('fstat'), date: r('fdate'), quest: r('fquest'), tools: r('ftools'), sw: document.documentElement.scrollWidth, z: PixelFarm.zoom }; });
const inside = (r) => r[0] >= 0 && r[1] >= 0 && r[2] <= 390 && r[3] <= 844, hit = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
ok(s.pad && s.sw <= 390 && ['stick', 'A', 'hot', 'stat', 'date', 'quest', 'tools'].every((k) => inside(s[k])), '搖桿、動作鍵、快捷欄、狀態、日期都在畫面裡，沒有橫向捲動', s);
ok(!hit(s.quest, s.tools) && !hit(s.stat, s.date) && !hit(s.hot, s.stick) && !hit(s.hot, s.A) && !hit(s.quest, s.date), 'HUD 各塊互不重疊', s);
const p0 = await me(page);
const sb = await page.$eval('#fstick', (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await page.dispatchEvent('#fstick', 'pointerdown', { pointerId: 5, clientX: sb[0], clientY: sb[1], bubbles: true });
await page.dispatchEvent('#fstick', 'pointermove', { pointerId: 5, clientX: sb[0] - 40, clientY: sb[1], bubbles: true });
// Rendering the first mobile map can consume most of a fixed 500ms hold.
// Release once the same one-tile movement criterion is observable.
await until(page, x => PixelFarm.me().x < x - 1, 2500, p0.x);
await page.dispatchEvent('#fstick', 'pointerup', { pointerId: 5, clientX: sb[0] - 40, clientY: sb[1], bubbles: true });
const p1 = await me(page); ok(p1.x < p0.x - 1 && Math.abs(p1.y - p0.y) < 0.3, '拖搖桿往左，人物往左走', { p0: [p0.x, p0.y], p1: [p1.x, p1.y] });
await st(page, () => { const a = PixelFarm.me(); a.map = 'farm'; a.x = 15.5; a.y = 13.5; a.dir = 6; PixelFarm.do({ t: 'slot', i: 0 }); }); await until(page, () => PixelFarm.scene.mapKey === 'farm'); await sleep(250);
ok(await page.textContent('#fbtnA') === '鋤地', '動作鍵的字跟著面前那一格變：「鋤地」');
await page.dispatchEvent('#fbtnA', 'pointerdown', { pointerId: 6, bubbles: true }); await sleep(150); await page.dispatchEvent('#fbtnA', 'pointerup', { pointerId: 6, bubbles: true }); await sleep(200);
ok(await st(page, () => !!PixelFarm.state.maps.farm.soil[13 * 56 + 14]), '按動作鍵鋤地');
const tapAt = await st(page, () => { const cam = PixelFarm.scene.cameras.main, z = PixelFarm.zoom, r = PixelFarm.game.canvas.getBoundingClientRect(); return [r.left + ((15 + 0.5) * 32 - cam.scrollX) * z, r.top + ((12 + 0.5) * 32 - cam.scrollY) * z]; });
await page.mouse.click(tapAt[0], tapAt[1]); await sleep(250);
ok(await st(page, () => !!PixelFarm.state.maps.farm.soil[12 * 56 + 15]), '直接點旁邊的格子也能鋤');
await shot(page, '06-phone');
await ctx.close();

ok(problems.length === 0, '整輪沒有頁面錯誤、沒有缺圖', problems.slice(0, 8));
console.log('\n結果：' + pass + ' 項通過，' + failed + ' 項失敗');
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
