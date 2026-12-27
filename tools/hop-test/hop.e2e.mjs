/* 兔兔跳跳（os/Hop.html）的瀏覽器驗收
   用法：node tools/hop-test/hop.e2e.mjs（HOP_SHOTS=資料夾 會存截圖；PLAYWRIGHT_MODULE 可以指定 Playwright 的位置；HOP_NO_GL=1 試沒有 WebGL 的情況）
   一、單獨打開遊戲頁（手機 390×844）：3D 畫面開起來、主畫面九種玩法都在；經典一局用滑鼠真的按住、放開，跳到結算；
       結算有挑戰碼，紀錄、糖果存進 warmth.hop.v1；不在餘溫裡時「分享」只能複製文字；被蓋住時合成音樂停、遊戲中會開暫停；
       挑戰碼前後夾著別的字也讀得懂，貼回去跟幽靈比；本機雙人競速是上下分割，按上半邊是玩家 2 在跳；
       派對：輪到你要按「準備好了」，摔下去換 AI，AI 自己會跳，可以跳過。
   二、平板橫向（1180×820）：選單在右邊，遊戲照常開。
   三、在餘溫裡（本機後端、示範帳號）：舊的取得紀錄不會重建圖示，從「遊戲」打開，先取得聊天組合包再分享；
       結算「分享 → ANGEL.NET」打開發文框、文字填好但沒有發出去；「分享 → 朋友圈」打開發文框，結算圖和文字都放好、也沒有發出去。
   四、版面保證（390×844、820×1180、1180×820）：每個畫面都沒有橫向捲動、按鈕至少 44×44、字至少 12px；
       暫停 → 設定 → 關掉回到暫停；玩法面板；排行空的時候能直接開局；AI 寫的台詞標「AI 生成」；分割畫面標出各自那一半。
   全程不能有頁面錯誤。WebGL 用 SwiftShader（CI 沒有 GPU）。 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { localBrowser } from '../check/browser-fixture.mjs';

const SHOTS = process.env.HOP_SHOTS ? resolve(process.env.HOP_SHOTS) : '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
// HOP_NO_GL=1：關掉 WebGL，試沒有 3D 的機器上遊戲怎麼說
const SWIFT = process.env.HOP_NO_GL ? ['--disable-3d-apis'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];
const NOISE = /Failed to load resource|ERR_FAILED|ERR_ABORTED|GPU stall|ReadPixels|WebGL: INVALID|swiftshader/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let GL = true;   // 瀏覽器有沒有 WebGL（手機那段先量）

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => {
  if (cond) { pass++; console.log('  ✓ ' + label); return true; }
  fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + JSON.stringify(detail).slice(0, 400))); return false;
};
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: resolve(SHOTS, name + '.png') }); };

async function open(viewport, label) {
  const L = await localBrowser(viewport, SWIFT);
  L.errs = [];
  L.page.on('pageerror', (e) => L.errs.push(label + ' pageerror: ' + String(e.message).slice(0, 300)));
  L.page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) L.errs.push(label + ' console: ' + m.text().slice(0, 300)); });
  L.page.setDefaultTimeout(15000);
  return L;
}
const booted = (fr) => fr.waitForFunction(() => window.__hop && window.__hop.G && window.__hop.S, null, { timeout: 40000 });
const screen = (fr) => fr.evaluate(() => document.getElementById('hop').getAttribute('data-screen'));
const ready = (fr, ms = 12000) => fr.waitForFunction(() => {
  const M = window.__hop.G.match; return !!(M && !M.frozen && !M.paused && M.me && M.me.st === 'ready');
}, null, { timeout: ms });

// 照到下一格中心的距離算要按多久（mult 是誤差倍率：1＝瞄準中心；over＝一定掉下去）；按住的時間用遊戲裡的時鐘量，畫面慢的機器也一樣準
async function jump(page, fr, how, at) {
  await ready(fr);
  const T = await fr.evaluate((how) => {
    const H = window.__hop, M = H.G.match, P = M.me, E = H.E;
    if (how === 'over') { for (const p of [1, 0.96, 0.9, 0.02]) if (E.predict(P.tr, P.run, p, M.t).kind === 'fall') return E.holdOf(p) + (p === 1 ? 0.2 : 0); return E.holdOf(1) + 0.2; }
    const w = E.where(P.tr, P.run, M.t), nx = E.plat(P.tr, P.run.idx + 1);
    if (!nx) return 0.3;
    return E.holdOf(Math.min(1, Math.hypot(nx.x - w.x, nx.z - w.z) / E.D_MAX * how));
  }, how);
  const vp = page.viewportSize(), [x, y] = at || [vp.width / 2, vp.height * 0.72];
  await page.mouse.move(x, y); await page.mouse.down();
  try {
    await fr.waitForFunction(t => {
      const M = window.__hop.G.match, P = M.me;
      if (P.st !== 'charge') throw Error('未進入蓄力，狀態為 ' + P.st);
      return M.t - P.c0 >= t - 0.012;
    }, T, { polling: 'raf', timeout: 12000 });
  } finally { await page.mouse.up(); }
  await fr.waitForFunction(() => { const M = window.__hop.G.match; return !M || M.over || !M.me || M.me.st !== 'air'; }, null, { timeout: 8000 }).catch(() => {});
}
const waitScreen = (fr, name, ms = 12000) => fr.waitForFunction((n) => document.getElementById('hop').getAttribute('data-screen') === n, name, { timeout: ms });

// ───────── 一、手機：單獨打開 ─────────
async function phone() {
  console.log('\n一、手機（單獨打開 os/Hop.html）');
  const L = await open({ width: 390, height: 844 }, '手機');
  const { page, base } = L;
  try {
    await page.goto(base + '/os/Hop.html');
    // 這個瀏覽器根本沒有 WebGL（例如某些 CI 機器）：不是遊戲壞了，只檢查遊戲照實說打不開 3D、沒有程式錯誤，3D 的部分略過
    GL = await page.evaluate(() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } });
    if (!GL) {
      console.log('  · 這個瀏覽器沒有 WebGL：3D 的部分略過');
      await page.waitForSelector('.hop-err', { timeout: 20000 }).catch(() => {});
      ok(/打不開 3D/.test(await page.evaluate(() => (document.querySelector('.hop-err') || {}).textContent || '')), '沒有 WebGL：主畫面照實說這台裝置打不開 3D 畫面');
      const ng = await page.evaluate(() => ({ retry: !!document.querySelector('.hop-err [data-a="retryBoot"]'), off: document.querySelectorAll('[data-a="mode"][aria-disabled="true"]').length }));
      ok(ng.retry && ng.off === 9, '沒有 WebGL：有「重試」按鈕，九種玩法都標成暫時不能按', ng);
      await page.click('[data-a="retryBoot"]');
      await page.waitForFunction(() => /還是打不開/.test(document.getElementById('hoptoast').textContent), null, { timeout: 15000 }).catch(() => {});
      ok(/還是打不開/.test(await page.evaluate(() => document.getElementById('hoptoast').textContent)), '沒有 WebGL：按「重試」真的再開一次，打不開照實說');
      return L;
    }
    const up = await booted(page).then(() => true, () => false);
    ok(up, '3D 畫面開起來（WebGL、場景、遊戲都就緒）', await page.evaluate(() => document.body.innerText.slice(0, 200)));
    if (!up) return L;
    await sleep(600);
    ok(await page.title() === '兔兔跳跳', '頁面標題是「兔兔跳跳」');
    const home = await page.evaluate(() => ({ screen: document.getElementById('hop').getAttribute('data-screen'), modes: window.__hop.D.MODES.map((m) => m.id),
      have: window.__hop.D.MODES.map((m) => !!document.querySelector('[data-a="mode"][data-m="' + m.id + '"]')), dock: ['rules', 'shop', 'board', 'ach', 'code'].map((a) => !!document.querySelector('.hop-dock [data-a="' + a + '"]')) }));
    ok(home.screen === 'home' && home.modes.length === 9 && home.have.every(Boolean), '主畫面：九種玩法都有按鈕（經典是最大的「開始」）', home);
    ok(home.dock.every(Boolean), '主畫面下方：玩法、收藏、排行、成就、挑戰碼', home.dock);
    ok(!/跳一跳/.test(await page.evaluate(() => document.body.innerText)), '畫面上沒有「跳一跳」這個名字');
    await shot(page, 'phone-home');

    // 經典：瞄準中心跳四次，第五次故意跳過頭
    await page.click('.hop-go[data-m="classic"]');
    await page.waitForFunction(() => window.__hop.G.match && window.__hop.G.match.kind === 'solo', null, { timeout: 8000 });
    ok(await screen(page) === 'play', '按「開始」進入經典模式');
    for (let i = 0; i < 4; i++) await jump(page, page, 1);
    const mid = await page.evaluate(() => { const M = window.__hop.G.match; return { idx: M.me.run.idx, score: M.me.run.score, hud: document.querySelector('.hop-score') && document.querySelector('.hop-score').textContent }; });
    ok(mid.idx >= 3 && mid.score >= 3, '真的用滑鼠按住、放開：四跳至少落在三格上，分數跟著加', mid);
    await shot(page, 'phone-classic');
    // 被別的畫面蓋住（外殼發 wos:covered）：開暫停、合成音樂停；露出來音樂再放
    const cov = await page.evaluate(() => {
      const S = window.HopSfx, log = [], orig = S.pause; S.pause = function (p) { log.push(p); return orig.apply(this, arguments); };
      document.dispatchEvent(new CustomEvent('wos:covered'));
      const r = { paused: !!window.__hop.G.match.paused, sheet: !document.getElementById('hopsheet').hidden };
      document.dispatchEvent(new CustomEvent('wos:uncovered'));
      S.pause = orig; r.log = log; return r;
    });
    ok(cov.paused && cov.sheet && cov.log[0] === true && cov.log[cov.log.length - 1] === false, '被蓋住：遊戲暫停、開暫停選單、合成音樂停；露出來音樂再放', cov);
    // A resumed frame can claim "ready" while the closing overlay still
    // intercepts pointerdown. Observe the transition, even on slow RAF.
    await page.evaluate(()=>{
      const game=window.__hop.G, pause=game.pause;
      window.hopTransitions=[];
      game.pause=function(on) {
        const r=pause.apply(this,arguments);
        if(!on) hopTransitions.push({hidden:document.getElementById('hopsheet').hidden,paused:game.match?.paused});
        return r;
      };
    });
    // Cover it again in the very same turn as "resume". A stale close
    // timer cannot resume the match underneath another application.
    await page.evaluate(()=>{
      document.querySelector('[data-a="resume"]').click();
      document.dispatchEvent(new CustomEvent('wos:covered'));
    });
    await page.waitForFunction(()=>document.querySelector('#hopsheet.on [data-a="resume"]'));
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('wos:uncovered')));
    await page.click('[data-a="resume"]');
    await ready(page);
    const transitions=await page.evaluate(()=>hopTransitions.slice());
    ok(transitions.length===1&&transitions[0].hidden&&transitions[0].paused===false,
       '收起暫停選單後才恢復遊戲，第一下就能蓄力',transitions);
    await jump(page, page, 'over');
    const toResult = await waitScreen(page, 'result').then(() => true, () => false);
    const res = await page.evaluate(() => { const r = window.__hop.play && window.__hop.play.res; return r && { score: r.score, jumps: r.jumps, code: r.code, gain: r.gain, mode: r.mode }; });
    ok(toResult && res && res.mode === 'classic' && res.score >= 3, '跳過頭掉下去 → 結算', res);
    ok(res && /^HOP1-[A-Za-z0-9_-]{12,}$/.test(res.code || ''), '結算有挑戰碼（HOP1- 開頭）', res && res.code);
    const saved = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('warmth.hop.v1')); } catch (e) { return null; } });
    ok(res && saved && saved.best && saved.best.classic === res.score && saved.codes && saved.codes.length >= 1 && saved.candy >= 0, '紀錄、挑戰碼、糖果存進 warmth.hop.v1', saved && { best: saved.best, candy: saved.candy, codes: (saved.codes || []).length });
    await shot(page, 'phone-result');

    // 分享：不在餘溫裡，朋友圈和 ANGEL.NET 不能按，複製可以
    await page.click('[data-a="shareMenu"]');
    await page.waitForSelector('#hopsheet:not([hidden]) .hop-row-pal');
    const menu = await page.evaluate(() => [...document.querySelectorAll('#hopsheet .hop-row-pal')].map((b) => ({ a: b.dataset.a, off: b.disabled, t: b.innerText.replace(/\s+/g, ' ') })));
    ok(menu.length === 3 && menu[0].a === 'share' && menu[0].off && menu[1].a === 'shareAn' && menu[1].off && menu[2].a === 'copyShare' && !menu[2].off, '分享選單：朋友圈、ANGEL.NET（沒在餘溫裡不能按）、複製文字', menu);
    await shot(page, 'phone-share');
    await page.click('[data-a="copyShare"]');
    // 畫質或成就提示退場後仍保留文字。等剪貼簿回報成功，並確認新提示已顯示。
    const copied = await page.locator('#hoptoast.on').filter({ hasText: /^已複製/ })
      .waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false);
    ok(copied, '按「複製文字」顯示已複製', copied ? '' : await page.locator('#hoptoast').textContent());

    // 挑戰碼：夾在別的字中間貼回去，跟幽靈比
    await page.click('[data-a="home"]');
    await waitScreen(page, 'home');
    await page.click('[data-a="code"]');
    const ta = (await page.$('#hopsheet:not([hidden]) [data-k="code"]')) || (await page.$('[data-k="code"]'));
    ok(!!ta, '「挑戰碼」可以貼上');
    await ta.fill('朋友說：來挑戰我 ' + res.code + ' 快點');
    await page.waitForFunction(() => /分/.test((document.querySelector('.hop-codeinfo') || {}).textContent || ''), null, { timeout: 4000 }).catch(() => {});
    const info = await page.evaluate(() => (document.querySelector('.hop-codeinfo') || {}).textContent || '');
    ok(new RegExp(res.score + ' 分').test(info), '挑戰碼前後夾著別的字也讀得懂，顯示對方分數', info);
    const bad = await page.evaluate((code) => { const g = window.__hop.E.decodeGhost(code); g.jumps[0].P = g.jumps[0].P > 500 ? 100 : 900; return window.__hop.E.replay(g).ok; }, res.code);
    ok(bad === false, '被改過的挑戰碼對不上分數（重算整條路）');
    await page.click('[data-a="codeGo"]');
    await page.waitForFunction(() => window.__hop.G.match && window.__hop.G.match.kind === 'ghost', null, { timeout: 8000 });
    await page.waitForFunction(() => !window.__hop.G.match.frozen, null, { timeout: 8000 });
    await jump(page, page, 1);
    const gh = await page.evaluate(() => { const M = window.__hop.G.match; return { split: document.getElementById('hophud').classList.contains('split'), target: M.cfg.ghost.score, ghostIdx: M.rival.run.idx, me: M.me.run.idx }; });
    ok(gh.split && gh.target === res.score && gh.me >= 1, '幽靈對決：上下分割，對手是剛剛那一局的分數，自己照常跳', gh);
    await page.evaluate(() => window.__hop.act('quit'));
    await waitScreen(page, 'home');

    // 本機雙人競速：按上半邊是玩家 2
    await page.evaluate(() => { const H = window.__hop; H.ST.ui.race = Object.assign({}, H.ST.ui.race, { type: 'local' }); H.save(); H.launch('race'); });
    await page.waitForFunction(() => { const M = window.__hop.G.match; return M && M.kind === 'race' && !M.frozen && M.rival && M.rival.st === 'ready' && M.me.st === 'ready'; }, null, { timeout: 12000 });
    await page.mouse.move(195, 200); await page.mouse.down(); await sleep(250);
    const p2 = await page.evaluate(() => { const M = window.__hop.G.match; return { p2: M.rival.st, p1: M.me.st, kind: M.rival.kind, split: document.getElementById('hophud').classList.contains('split') }; });
    await page.mouse.up();
    ok(p2.split && p2.kind === 'local' && p2.p2 === 'charge' && p2.p1 === 'ready', '本機雙人：上下分割，按上半邊是玩家 2 在蓄力，玩家 1 不動', p2);
    await shot(page, 'phone-race-local');
    await page.evaluate(() => window.__hop.act('quit'));
    await waitScreen(page, 'home');

    // 固定這一場的賽道與首位來賓，確保同一位 AI 有連續落地的機會。
    // 隨機路線（例如種子 39）可能在第一格後失足，下一輪本來就會換掉控制列。
    await page.evaluate(() => {
      const H = window.__hop, start = H.G.start;
      H.ST.ui.party = ['g0','g1','g2'].map(id=>({kind:'ai',id,lv:3}));
      H.save();
      H.G.start = cfg => start({...cfg, seed:1});
      try { H.launch('party'); } finally { H.G.start = start; }
    });
    await page.waitForSelector('.hop-banner [data-a="go"]', { timeout: 12000 });
    ok(/輪到你/.test(await page.evaluate(() => document.querySelector('.hop-banner').textContent)), '派對：先輪到你，要按「準備好了」');
    await page.click('.hop-banner [data-a="go"]', { force: true });
    await jump(page, page, 'over');
    const ai = await page.waitForFunction(() => { const M = window.__hop.G.match; return M && M.me && M.me.kind === 'ai' && M.me.run.idx >= 1 ? { name: M.me.name, idx: M.me.run.idx, cur: M.cur } : false; }, null, { timeout: 25000 }).then((h) => h.jsonValue(), () => null);
    ok(ai && ai.cur === 1, 'AI 玩家自己按、自己跳上平台', ai);
    // 「略過」按鈕不能每次分數一變就被換掉（按下到放開之間換掉，點擊會落空）
    await page.waitForSelector('[data-a="skip"]', { timeout: 5000 });
    const point = await page.evaluate(() => {
      const b=document.querySelector('[data-a="skip"]'), r=b.getBoundingClientRect();
      window.__sk=b;
      return [r.left+r.width/2,r.top+r.height/2];
    });
    await page.mouse.move(...point);
    await page.mouse.down();
    try {
      const previous=await page.evaluate(()=>window.__hop.G.match.me.shown);
      await page.waitForFunction(score=>{
        const m=window.__hop.G.match;
        if(m.cur!==1||m.turnDone)throw Error('檢查按鈕期間提前換人');
        return m.me.shown>score;
      },previous,{timeout:14000});
      ok(await page.evaluate(() => document.querySelector('[data-a="skip"]') === window.__sk), 'AI 跳上下一格時「快轉／略過」按鈕沒有被重畫（按得到）');
    } finally { await page.mouse.up(); }
    ok(await page.evaluate(()=>window.__hop.G.match.turnDone||window.__hop.G.match.cur>1), '按下後跨過一次分數更新，放開立即結束這一輪');
    const nxt = await page.waitForFunction(() => { const M = window.__hop.G.match; return M && M.cur >= 2 ? M.cur : false; }, null, { timeout: 8000 }).then((h) => h.jsonValue(), () => null);
    ok(nxt >= 2, '真的點「略過」換下一位', nxt);
    await page.evaluate(() => window.__hop.act('quit'));
  } catch (e) { ok(false, '手機流程跑完', String(e && e.message || e).split('\n')[0]); }
  return L;
}

// ───────── 二、平板橫向 ─────────
async function tablet() {
  console.log('\n二、平板橫向（1180×820）');
  const L = await open({ width: 1180, height: 820 }, '平板');
  const { page, base } = L;
  try {
    if (!GL) { console.log('  · 沒有 WebGL，略過'); return L; }
    await page.goto(base + '/os/Hop.html');
    const up = await booted(page).then(() => true, () => false);
    ok(up, '3D 畫面開起來');
    if (!up) return L;
    await sleep(500);
    const box = await page.evaluate(() => { const r = document.querySelector('#hopui .hop-panel').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right) }; });
    ok(box.left > 1180 * 0.4, '選單在右邊，左邊留給 3D 場景', box);
    await shot(page, 'tablet-home');
    await page.click('.hop-go[data-m="classic"]');
    await page.waitForFunction(() => window.__hop.G.match && window.__hop.G.match.kind === 'solo', null, { timeout: 8000 });
    await jump(page, page, 1);
    ok(await page.evaluate(() => window.__hop.G.match.me.run.idx >= 1), '橫向也能照常跳');
    await shot(page, 'tablet-play');
    const pause=await page.evaluate(async()=>{
      const g=window.__hop.G, render=window.__hop.S.renderer, draw=render.render;
      let frames=0;
      render.render=function(){frames++;return draw.apply(this,arguments);};
      const ticks=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())));
      try {
        document.dispatchEvent(new Event('wos:covered'));
        const at=g.match.t;
        await ticks();
        const covered=frames;
        document.dispatchEvent(new Event('wos:uncovered'));
        await ticks();
        return {covered,draws:frames,paused:g.match.paused,stationary:g.match.t===at};
      } finally {render.render=draw;}
    });
    ok(pause.covered===0 && pause.draws===0 && pause.paused && pause.stationary, '覆蓋及等待手動繼續時，WebGL 不空轉',pause);
    await page.click('[data-a="resume"]');
    await ready(page);
    await page.waitForFunction(at=>window.__hop.G.match.t>at,await page.evaluate(()=>window.__hop.G.match.t));
    ok(true,'按下繼續後遊戲時鐘恢復');
  } catch (e) { ok(false, '平板流程跑完', String(e && e.message || e).split('\n')[0]); }
  return L;
}

// ───────── 三、在餘溫裡 ─────────
async function frameOf(page, re, ms = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const f = page.frames().find((x) => re.test(x.url())); if (f) return f; await sleep(150); }
  throw new Error('沒有打開 ' + re);
}
async function playToResult(page, fr) {
  await fr.click('.hop-go[data-m="classic"]');
  await fr.waitForFunction(() => window.__hop.G.match && window.__hop.G.match.kind === 'solo', null, { timeout: 8000 });
  await jump(page, fr, 1);
  await jump(page, fr, 'over');
  await waitScreen(fr, 'result');
}
async function shell() {
  console.log('\n三、在餘溫裡（主畫面 → 遊戲 → 分享）');
  const L = await open({ width: 390, height: 844 }, '餘溫');
  const { page, base } = L;
  try {
    await page.addInitScript(() => {
      if (window !== top) return;
      Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
      sessionStorage.setItem('warmth.intro.session', '1');
      for (const [k, v] of Object.entries({ 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1',
        'warmth.create.auto': 'off', 'warmth.ost': '{"on":false}', yowen_session: JSON.stringify({ id: 'u_hop', login: 'local', nick: '測試' }),
        // 模擬舊版取得過遊戲的帳號。外殼分享流程以低畫質跑兩局，手機與平板仍測預設自動畫質。
        'warmth.hop.v1': JSON.stringify({ set: { quality: 'low' } }),
        'warmth.market.builtin': '["hop"]' })) localStorage.setItem(k, v);
    });
    await page.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.WarmthOS.homeReady, null, { timeout: 60000 });
    // 不呼叫模型：ANGEL.NET 背景寫文關掉、模型一呼叫就算失敗
    await page.evaluate(() => {
      const app = window.YWVecMemApp, db = app && app.db;
      window.__modelCalls = 0;
      if (app && app.llm) app.llm.get = () => ({ name: 'mock', stream() { window.__modelCalls++; throw Error('unexpected request'); } });
      if (db) { db.setSetting('angel:sim', false); db.setSetting('an:cfg', { freq: 'off', ai: false }); db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'"); }
    });
    const home = await frameOf(page, /\/os\/Home(\.dc)?\.html/);
    await home.waitForSelector('a.app[href="Games.html"]', { state: 'attached' });
    ok(await home.locator('a.app[href="Hop.html"]').count() === 0, '舊的取得紀錄不會在主畫面多放一個「兔兔跳跳」');
    await shot(page, 'shell-home');
    await home.$eval('a.app[href="Market.html"]', (a) => a.click());
    const market = await frameOf(page, /\/os\/Market\.html/);
    await market.locator('#mk-talkpack [data-bi="get"]').click();
    await market.locator('#mk-talkpack [data-bi="del"]').waitFor();
    ok(await market.evaluate(() => !YWBuiltin.LIST.some(x => x.id === 'hop' || x.id === 'drawparty')), '應用中心不再單列兔兔跳跳和傳話遊戲');
    async function openHop() {
      await page.evaluate(() => window.WarmthOS.home());
      const desktop = page.frameLocator('.wos-win.top.ready[data-page="Home"] iframe');
      await desktop.locator('a.app[href="Games.html"]').evaluate(a => a.click());
      const games = page.frameLocator('.wos-win.top.ready[data-page="Games"] iframe');
      await games.locator('.gm-tile[data-go="Hop.html"]').click();
      return (await page.waitForSelector('.wos-win.top[data-page="Hop"] iframe', { timeout: 25000 })).contentFrame();
    }
    let hop = await openHop();
    if (!GL) {
      await hop.waitForSelector('.hop-err', { timeout: 20000 }).catch(() => {});
      ok(/打不開 3D/.test(await hop.evaluate(() => (document.querySelector('.hop-err') || {}).textContent || '')), '從遊戲大廳進入（沒有 WebGL：照實說打不開 3D，分享的部分略過）');
      return L;
    }
    ok(await booted(hop).then(() => true, () => false), '從遊戲大廳打開兔兔跳跳，3D 畫面開起來');
    ok(await page.evaluate(() => (document.querySelector('.wos-win[data-page="Hop"] iframe') || {}).title || '') === '兔兔跳跳', '外殼視窗名稱是「兔兔跳跳」');
    await sleep(500);

    // 分享 → ANGEL.NET
    await playToResult(page, hop);
    await hop.click('[data-a="shareMenu"]');
    await hop.waitForSelector('#hopsheet:not([hidden]) .hop-row-pal');
    const live = await hop.evaluate(() => [...document.querySelectorAll('#hopsheet .hop-row-pal')].map((b) => b.disabled));
    ok(live.length === 3 && live.every((x) => !x), '在餘溫裡：朋友圈、ANGEL.NET 都可以按', live);
    const text1 = await hop.evaluate(() => { const r = window.__hop.play.res; return r.code; });
    await hop.click('[data-a="shareAn"]');
    const an = await frameOf(page, /\/os\/Angel\.html/);
    const box = await an.waitForSelector('#an-c-t', { timeout: 30000 }).then(() => true, () => false);
    const anv = box ? await an.evaluate(() => ({ v: document.getElementById('an-c-t').value, send: !(document.querySelector('[data-send]') || {}).disabled })) : null;
    ok(anv && /兔兔跳跳/.test(anv.v) && anv.v.includes(text1) && anv.send, 'ANGEL.NET 打開發文框：文字（含挑戰碼）已經填好，可以按「發布」', anv);
    const posted = await page.evaluate(async () => { try { const r = await fetch('/api/an/home'); const j = await r.json(); return JSON.stringify(j).includes('兔兔跳跳'); } catch (e) { return 'n/a'; } });
    ok(posted !== true, '沒有自己發出去（要使用者按「發布」）', posted);
    await shot(page, 'shell-angel');

    // 回遊戲再玩一局 → 分享到朋友圈
    hop = await openHop();
    await booted(hop);
    await hop.waitForFunction(() => { const s = document.getElementById('hop').getAttribute('data-screen'); return s === 'home' || s === 'result'; }, null, { timeout: 8000 });
    if (await screen(hop) !== 'home') await hop.evaluate(() => window.__hop.act('home'));
    await sleep(400);
    await playToResult(page, hop);
    await hop.click('[data-a="shareMenu"]');
    await hop.waitForSelector('#hopsheet:not([hidden]) [data-a="share"]');
    await hop.click('[data-a="share"]');
    const mo = await frameOf(page, /\/os\/Moments(\.dc)?\.html/);
    const comp = await mo.waitForFunction(() => {
      const f = document.querySelector('.cfield'), imgs = document.querySelectorAll('.cimgs .ci');
      return f && /兔兔跳跳/.test(f.textContent) ? { text: f.textContent.slice(0, 120), imgs: imgs.length } : false;
    }, null, { timeout: 20000 }).then((h) => h.jsonValue(), () => null);
    ok(comp && comp.imgs === 1, '朋友圈打開發文框：結算圖一張、文字放好', comp);
    ok(await page.evaluate(() => sessionStorage.getItem('warmth.moments.compose')) === null, '交接用的 sessionStorage 用過就清掉');
    await shot(page, 'shell-moments');
    ok(await page.evaluate(() => window.__modelCalls || 0) === 0, '整段沒有呼叫模型');
  } catch (e) { ok(false, '餘溫流程跑完', String(e && e.message || e).split('\n')[0]); }
  return L;
}


// ───────── 四、版面保證（手機、iPad 直向、iPad 橫向） ─────────
// 每個畫面都量：頁面不能橫向捲動、東西不能跑出畫面外、看得到的按鈕至少 44×44、字至少 12px。
// 也順便驗：暫停 → 設定 → 關掉要回到暫停（不能直接開跑）、玩法面板、排行空的時候有「玩一局」、AI 寫的台詞有「AI 生成」標籤。
const LAYOUT_CHECK = () => {
  const out = { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, small: [], fonts: [], out: [] };
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; if (el.closest('[hidden]') || el.closest('[inert]')) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && +cs.opacity > 0.05; };
  const name = (el) => (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : el.tagName.toLowerCase()) + (el.getAttribute('data-a') ? '[' + el.getAttribute('data-a') + ']' : '') + ' ' + (el.textContent || '').trim().slice(0, 12);
  document.querySelectorAll('#hop button, #hop [role=tab], #hop select, #hop textarea, #hop input:not([type=checkbox]), #hop label.hop-tg, #hop summary').forEach((el) => {
    if (!vis(el)) return; const r = el.getBoundingClientRect();
    if (r.width < 43.5 || r.height < 43.5) out.small.push(name(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
  });
  const tw = document.createTreeWalker(document.getElementById('hop'), NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) {
    if (!n.textContent.trim()) continue; const el = n.parentElement; if (!vis(el) || el.closest('.hop-pops')) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 11.95) out.fonts.push(name(el) + ' ' + fs + 'px');
  }
  const W = innerWidth;
  document.querySelectorAll('#hopui *, #hopsheet *, #hophud *').forEach((el) => {
    if (!vis(el)) return; const r = el.getBoundingClientRect(); if (r.right <= W + 1 && r.left >= -1) return;
    let p = el.parentElement, clipped = false;
    while (p && p.id !== 'hop') { const o = getComputedStyle(p).overflowX; if (o !== 'visible') { clipped = true; break; } p = p.parentElement; }
    if (!clipped) out.out.push(name(el) + ' ' + Math.round(r.left) + '…' + Math.round(r.right));
  });
  out.small = [...new Set(out.small)].slice(0, 8); out.fonts = [...new Set(out.fonts)].slice(0, 8); out.out = [...new Set(out.out)].slice(0, 6);
  return out;
};
async function layout(vpName, viewport) {
  console.log('\n四、版面保證（' + vpName + ' ' + viewport.width + '×' + viewport.height + '）');
  const L = await open(viewport, '版面' + vpName);
  const { page, base } = L;
  const bad = [];
  let step = 'boot';
  const waitForPanel = (selector, options) => {
    step = 'waiting for ' + selector;
    return page.waitForSelector(selector, options);
  };
  const look = async (name) => {
    step = name;
    await sleep(380);
    // 彈出面板（平板橫放是從 96% 放大進場）要等動畫跑完再量，不然慢的機器會量到縮小中的尺寸。
    await page.waitForFunction(() => {
      const w = document.getElementById('hopsheet');
      if (!w || w.hidden || !w.classList.contains('on')) return true;
      const s = w.querySelector('.hop-sheet');
      return !s || (getComputedStyle(s).transform === 'none' && !s.getAnimations().some((a) => a.playState === 'running'));
    }, null, { timeout: 4000 }).catch(() => {});
    await shot(page, 'layout-' + vpName + '-' + name);
    const r = await page.evaluate(LAYOUT_CHECK);
    if (r.overflow || r.small.length || r.fonts.length || r.out.length) bad.push({ name, ...r });
    return r;
  };
  const act = (a, args) => page.evaluate(([a, args]) => window.__hop.act(a, { getAttribute: (k) => (args || {})[k.replace('data-', '')] ?? null }), [a, args || {}]);
  const closeSheet = async () => {
    step = 'closing ' + step;
    await act('closeSheet');
    await page.waitForFunction(() => document.getElementById('hopsheet').hidden, null, { timeout: 15000 });
  };
  try {
    if (!GL) { console.log('  · 沒有 WebGL，略過'); return L; }
    await page.goto(base + '/os/Hop.html');
    if (!await booted(page).then(() => true, () => false)) { ok(false, '3D 畫面開起來'); return L; }
    await sleep(500);
    await look('home');
    // 玩法：九種玩法、九種特殊平台都有說明
    await page.click('.hop-dock [data-a="rules"]');
    await waitForPanel('#hopsheet.on .hop-sheet.rules');
    const rules = await page.evaluate(() => ({ modes: document.querySelectorAll('#hopsheet .hop-rlist.modes li').length, sp: document.querySelectorAll('#hopsheet .hop-rlist:not(.modes) li').length, demo: !!document.querySelector('#hopsheet .hop-demo') }));
    ok(rules.modes === 9 && rules.sp === 9 && rules.demo, vpName + '：「玩法」面板有蓄力示意、九種玩法、九種特殊平台', rules);
    await look('rules');
    await page.evaluate(() => { const s = document.querySelector('#hopsheet .hop-sheet'); s.scrollTop = s.scrollHeight; }); await look('rules-bottom');
    await closeSheet();
    await page.click('.hop-top [data-a="settings"]'); await waitForPanel('#hopsheet.on'); await look('settings');
    await page.evaluate(() => { const s = document.querySelector('#hopsheet .hop-sheet'); s.scrollTop = s.scrollHeight; }); await look('settings-bottom');
    await closeSheet();
    await page.click('[data-a="pal"]'); await waitForPanel('#hopsheet.on .hop-pals'); await look('pal'); await closeSheet();
    await page.click('.hop-dock [data-a="code"]'); await waitForPanel('#hopsheet.on [data-k="code"]');
    await page.fill('#hopsheet [data-k="code"]', 'HOP1-亂打的'); await look('code-bad'); await closeSheet();
    await page.click('[data-m="level"]'); await waitForPanel('.hop-lvgrid'); await look('levels');
    const lv = await page.evaluate(() => { const n = document.querySelector('.hop-lv.next'), p = document.querySelector('.hop-panel'); const a = n.getBoundingClientRect(), b = p.getBoundingClientRect(); return { legend: !!document.querySelector('.hop-legend'), chap: !!document.querySelector('.hop-chap'), seen: a.top >= b.top - 1 && a.bottom <= b.bottom + 1, lockBg: getComputedStyle(document.querySelector('.hop-lv.lock')).backgroundColor }; });
    ok(lv.legend && lv.chap && lv.seen && lv.lockBg !== 'rgba(0, 0, 0, 0)', vpName + '：關卡圖有章節卡和圖例、下一關在看得到的地方、鎖住的格子有底色', lv);
    await act('home'); await page.click('[data-m="coop"]'); await waitForPanel('.hop-lvgrid'); await look('coopmap');
    await act('home'); await page.click('[data-m="race"]'); await waitForPanel('.hop-people');
    const race = await page.evaluate(() => { const g = document.querySelector('.hop-people').getBoundingClientRect(), go = document.querySelector('.hop-go').getBoundingClientRect(), p = document.querySelector('.hop-panel').getBoundingClientRect(); return { gap: Math.round(p.bottom - go.bottom), grid: Math.round(g.height), guests: document.querySelectorAll('.hop-person .hop-tag').length }; });
    ok(race.gap < 40 && race.grid > 150 && race.guests > 0, vpName + '：競速設定的開始鍵貼在面板下方、對手清單吃掉中間的高度、來賓有標籤', race);
    await look('race-ai');
    await page.click('[data-a="raceType"][data-t="local"]'); await look('race-local');
    await page.click('[data-a="raceType"][data-t="code"]'); await look('race-code');
    await page.click('[data-a="raceType"][data-t="ai"]');
    await act('home'); await page.click('[data-m="party"]'); await waitForPanel('.hop-plist'); await look('party');
    await page.click('[data-a="addLocal"]'); await page.click('[data-a="addLocal"]'); await look('party-more');
    await act('home'); await page.click('[data-m="relay"]'); await waitForPanel('.hop-plist'); await look('relay');
    await act('home'); await page.click('.hop-dock [data-a="shop"]'); await look('shop');
    for (const t of ['trail', 'look', 'badge']) { await page.click('[data-a="shopTab"][data-t="' + t + '"]'); await look('shop-' + t); }
    await page.click('[data-a="shopTab"][data-t="skin"]');
    await act('home'); await page.click('.hop-dock [data-a="ach"]'); await look('ach');
    // 排行是空的：要有一顆真的能開局的按鈕
    await act('home'); await page.click('.hop-dock [data-a="board"]');
    await page.evaluate(() => { const H = window.__hop; H.ST.board = {}; H.ST.ui.board = 'timed'; H.save(); H.show('board'); });
    await look('board');
    await page.click('[data-a="boardPlay"]');
    const bp = await page.waitForFunction(() => { const M = window.__hop.G.match; return M && !M.attract && M.mode === 'timed'; }, null, { timeout: 8000 }).then(() => true, () => false);
    ok(bp, vpName + '：排行是空的時候「玩一局限時」真的開一局限時');
    await page.evaluate(() => window.__hop.act('quit')); await waitScreen(page, 'home');

    // 遊戲中：暫停 → 設定 → 關掉，要回到暫停面板，遊戲不能自己開跑
    await page.click('.hop-go[data-m="classic"]');
    await ready(page);
    await look('play');
    await page.click('[data-a="pause"]'); await waitForPanel('#hopsheet.on [data-a="resume"]'); await look('pause');
    await page.click('#hopsheet [data-a="settings"]'); await waitForPanel('#hopsheet.on .hop-sheet.settings .hop-back');
    await look('pause-settings');
    await page.click('#hopsheet .hop-x');
    await waitForPanel('#hopsheet.on [data-a="resume"]', { timeout: 4000 }).catch(() => {});
    const ps = await page.evaluate(() => ({ paused: !!window.__hop.G.match.paused, pauseSheet: !!document.querySelector('#hopsheet.on [data-a="resume"]') }));
    ok(ps.paused && ps.pauseSheet, vpName + '：暫停 → 設定 → 關掉，回到暫停面板，遊戲還停著', ps);
    await page.click('#hopsheet [data-a="rules"]'); await waitForPanel('#hopsheet.on .hop-sheet.rules .hop-back');
    await page.click('#hopsheet .hop-back'); await waitForPanel('#hopsheet.on [data-a="resume"]');
    ok(await page.evaluate(() => !!window.__hop.G.match.paused), vpName + '：暫停 → 玩法 →「返回」回到暫停面板');
    await page.click('#hopsheet [data-a="resume"]');
    await ready(page);
    if (vpName === 'phone') {
      // 模型寫的台詞：泡泡和結算卡都標「AI 生成」，分享圖也記得
      await page.evaluate(() => { const P = window.__hop.PAL(); Object.assign(P, { conv: { id: 'c-test' }, cid: 'g4', sid: 's-test', ended: false, ch: { name: '銀弦', persona: 'cool' } }); });
      const say = (id, text) => page.evaluate(([id, text]) => window.__hop.hostEvent({ type: 'message', message: { id, conversationId: 'c-test', sender: 'g4', kind: 'text', content: text, meta: { gameSid: 's-test' } } }), [id, text]);
      await say('m1', '跳得真好！');
      const bub = await page.evaluate(() => { const b = document.querySelector('.hop-bubble'); return { text: b.textContent, tag: !!b.querySelector('.hop-tag.ai') }; });
      ok(bub.tag && /AI 生成/.test(bub.text) && /跳得真好/.test(bub.text), 'AI 寫的台詞在泡泡上標「AI 生成」', bub);
    }
    await jump(page, page, 'over');
    await waitScreen(page, 'result');
    await sleep(800);
    await look('result');
    if (vpName === 'phone') {
      const pre = await page.evaluate(() => !!document.querySelector('[data-pal-line]'));
      if (!pre) {
        // 沒帶夥伴就沒有夥伴台詞：帶一位來賓再玩一局
        await page.evaluate(() => { const H = window.__hop; H.ST.comp = { id: 'g0', kind: 'guest', name: '銀弦', persona: 'cool' }; H.save(); });
        await page.click('[data-a="again"]');
        // 夥伴技能偶爾會救一次，掉到結算為止（最多四次）
        for (let k = 0; k < 4 && (await screen(page)) !== 'result'; k++) {
          await ready(page, 20000).catch(() => {});
          if ((await screen(page)) === 'result') break;
          await jump(page, page, 'over').catch(() => {});
          await waitScreen(page, 'result', 8000).catch(() => {});
        }
        await waitScreen(page, 'result', 8000); await sleep(500);
      }
      const builtIn = await page.evaluate(() => { const l = document.querySelector('[data-pal-line]'), t = document.querySelector('[data-ai-tag]'); return { line: !!l, ai: l && l.getAttribute('data-ai'), tagHidden: !t || t.hidden }; });
      ok(builtIn.line && !builtIn.ai && builtIn.tagHidden, '結算卡：內建台詞不掛 AI 標籤', builtIn);
      await page.evaluate(() => { const P = window.__hop.PAL(); Object.assign(P, { conv: { id: 'c-test' }, cid: 'g4', sid: 's-test', ended: false, ch: { name: '銀弦', persona: 'cool' } }); });
      await page.evaluate(() => window.__hop.hostEvent({ type: 'message', message: { id: 'm2', conversationId: 'c-test', sender: 'g4', kind: 'text', content: '下次一起拿第一！', meta: { gameSid: 's-test' } } }));
      const res = await page.evaluate(() => { const l = document.querySelector('[data-pal-line]'), t = document.querySelector('[data-ai-tag]'); return { text: l.textContent, ai: l.getAttribute('data-ai'), tag: !!t && !t.hidden && t.textContent, flag: window.__hop.play.endLineAI }; });
      ok(res.ai === '1' && res.tag === 'AI 生成' && res.flag === true && /第一/.test(res.text), '結算卡：模型寫的台詞換上去並標「AI 生成」（分享圖也會標）', res);
      await page.evaluate(() => { const H = window.__hop; H.ST.comp = null; H.save(); });
    }
    await page.click('[data-a="shareMenu"]'); await waitForPanel('#hopsheet.on .hop-row-pal'); await look('share'); await closeSheet();
    if (await page.$('[data-a="codeOut"]')) { await page.click('[data-a="codeOut"]'); await waitForPanel('#hopsheet.on .hop-code'); await look('code-out'); await closeSheet(); }
    await act('home'); await waitScreen(page, 'home');
    // 休閒：開著「顯示落點」時有蓄力條
    await page.evaluate(() => window.__hop.launch('casual')); await ready(page);
    const vp = page.viewportSize(); await page.mouse.move(vp.width / 2, vp.height * 0.72); await page.mouse.down(); await sleep(450);
    const meter = await page.evaluate(() => { const m = document.querySelector('.hop-meter'); return m && { on: m.classList.contains('on'), k: +getComputedStyle(m).getPropertyValue('--k') }; });
    await look('casual-charge');
    await page.mouse.up();
    ok(meter && meter.on && meter.k > 0.05, vpName + '：休閒模式蓄力時有蓄力條', meter);
    await page.evaluate(() => window.__hop.act('quit')); await waitScreen(page, 'home');
    // 同一支手機競速：開局標出「按住這半邊」、名牌有 1P／2P
    await page.evaluate(() => { const H = window.__hop; H.ST.ui.race = Object.assign({}, H.ST.ui.race, { type: 'local' }); H.save(); H.launch('race'); });
    await sleep(700);
    const zones = await page.evaluate(() => ({ zones: document.querySelectorAll('.hop-zones .z').length, p1: !!document.querySelector('.hop-lane.bot .p1'), p2: !!document.querySelector('.hop-lane.top .p2') }));
    ok(zones.zones === 2 && zones.p1 && zones.p2, vpName + '：同一支手機競速標出上下兩半各是誰、名牌有 1P／2P', zones);
    await look('race-local-play');
    await page.evaluate(() => window.__hop.act('quit')); await waitScreen(page, 'home');
    // 派對：輪到誰的卡片在上方三分之一，有順序列
    await page.evaluate(() => { const H = window.__hop; H.ST.ui.party = []; H.save(); H.launch('party'); });
    await waitForPanel('.hop-banner');
    const ban = await page.evaluate(() => { const b = document.querySelector('.hop-banner').getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight, order: document.querySelectorAll('.hop-banner .hop-order > span').length }; });
    ok(ban.bottom < ban.h * 0.55 && ban.order >= 4, vpName + '：派對「輪到你」卡片在上方、看得到接下來的順序', ban);
    await look('party-turn');
    await page.evaluate(() => window.__hop.act('quit')); await waitScreen(page, 'home');
    await page.evaluate(() => { const H = window.__hop; H.ST.ui.relay = []; H.save(); H.launch('relay'); });
    await waitForPanel('.hop-banner'); await look('relay-turn');
    await page.evaluate(() => window.__hop.act('quit')); await waitScreen(page, 'home');
    ok(bad.length === 0, vpName + '：每個畫面都沒有橫向捲動、沒有跑出畫面、按鈕至少 44×44、字至少 12px', bad.slice(0, 4));
  } catch (e) {
    const panel = await page.evaluate(() => {
      const root = document.getElementById('hopsheet');
      return root && { hidden: root.hidden, on: root.classList.contains('on'), sheet: root.querySelector('.hop-sheet')?.className };
    }).catch(() => null);
    ok(false, vpName + ' 版面流程跑完', {
      step, screen: await screen(page).catch(() => null), panel,
      error: String(e && e.message || e).split('\n').slice(0, 3).join(' '),
    });
  }
  return L;
}

const all = [];
for (const run of [phone, tablet, shell, () => layout('phone', { width: 390, height: 844 }), () => layout('ipadP', { width: 820, height: 1180 }), () => layout('ipadL', { width: 1180, height: 820 })]) {
  const L = await run();
  all.push(...L.errs);
  await L.browser.close(); L.srv.close();
}
console.log('');
const real = GL ? all : all.filter((e) => !/WebGL context could not be created|Error creating WebGL context/.test(e));   // 沒有 WebGL 時 three.js 自己會記這兩句
ok(real.length === 0, '全程沒有頁面錯誤', real.slice(0, 8));
console.log(`\n兔兔跳跳瀏覽器驗收：${pass} 項通過，${fail} 項失敗${fail ? '：\n  - ' + failed.join('\n  - ') : ''}`);
process.exit(fail ? 1 : 0);
