#!/usr/bin/env node
/* 進入介面（開場 → 登入 → 主畫面）會不會「一直在載入」· 在真的瀏覽器裡測（Playwright／Chromium）
   用法
     node tools/boot-test/boot.e2e.mjs               全部跑一次（約 5 分鐘）
     node tools/boot-test/boot.e2e.mjs --only home   只跑幾組（home expired intro pull document）；--jobs 2 一次跑兩組（比較快，但機器慢時容易把「慢」當成「卡住」）
   做的事：自己開一個只送本專案檔案的本機伺服器，把「外面的網路」換成四種情況：
     normal 正常回應（假的登入服務）／abort 全部連不上／hang 連上了但永遠不回應／slow 每個請求慢 8 秒
   然後檢查：
     home     已登入：四種網路 × 有沒有背景快取（service worker）× 第一次、第二次打開 → 20 秒內看得到主畫面，
              或看得到「卡在哪、可以按什麼」的說明；不可以只有黑畫面或轉圈
     expired  已登入但登入憑證過期（超過一小時沒開）＋登入服務連不上／不回應 → 一樣 20 秒內進得去，並說明目前離線、有「重試」
     intro    新使用者：開場的「載入中…」會換成可以按的字；跳過 → 登入卡 → 發送驗證碼，服務不回應時 15 秒內要說明並可重按
     pull     雲端存檔比這台新、下載卡住 → 10 秒後出現「先不取回，直接進去」，按了真的進得去
   登入狀態是測試自己造的假資料（只存在這個測試瀏覽器裡），不會連到真的服務。
   需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。 */
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const ONLY = argv.includes('--only') ? String(argv[argv.indexOf('--only') + 1] || '').split(',') : null;
const want = (g) => !ONLY || ONLY.includes(g);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 下面回 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// ---- 假的登入資料（只給測試用，不是真的帳號或憑證）
const UID = '11111111-2222-3333-4444-555555555555';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const NOW = Math.floor(Date.now() / 1000);
const fakeJwt = (exp) => b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, role: 'authenticated' }) + '.test';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'tester@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: { nick: '測試' }, created_at: '2026-01-01T00:00:00Z' };
const sess = (exp) => ({ access_token: fakeJwt(exp), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'test-refresh', user: USER });
const json = (route, body, status) => route.fulfill({ status: status || 200, contentType: 'application/json', body: JSON.stringify(body) });

/** 開一個瀏覽器情境。net：normal／abort／hang／slow；user：new／signed／expired；sw：block／allow；rest(route, url) 可以自己接管某些請求 */
async function open(br, BASE, { net, user, sw, ls, rest }) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: sw || 'block' });
  await ctx.route((u) => u.hostname !== '127.0.0.1', async (route) => {
    if (net === 'abort') return route.abort();
    if (net === 'hang') return;                        // 永遠不回應
    if (net === 'slow') await sleep(8000);
    const u = new URL(route.request().url());
    try {
      if (rest && await rest(route, u)) return;
      if (/\/auth\/v1\/token/.test(u.pathname)) return await json(route, sess(NOW + 3600));
      if (/\/auth\/v1\/user/.test(u.pathname)) return await json(route, USER);
      if (/\/rest\/v1\//.test(u.pathname)) return await json(route, []);
      if (/\/functions\/v1\//.test(u.pathname)) return await json(route, { code: 'NOT_FOUND' }, 404);
      return await route.abort();
    } catch (e) { /* 頁面已經關了 */ }
  });
  const seed = Object.assign({}, ls || {});
  if (user !== 'new') {
    seed.yowen_supabase_auth_v1 = JSON.stringify(sess(user === 'expired' ? NOW - 600 : NOW + 3000));
    seed.yowen_session = JSON.stringify({ id: UID, login: USER.email, nick: '測試', via: 'code' });
    seed['warmth.intro.v2'] = '1'; seed['warmth.intro.seen'] = String(Date.now());
  }
  const page = await ctx.newPage();
  await page.addInitScript((s) => { try { if (window.top === window && !localStorage.getItem('__seeded')) { for (const k in s) localStorage.setItem(k, s[k]); localStorage.setItem('__seeded', '1'); } } catch (e) { /* 略過 */ } }, seed);
  const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  return { ctx, page, errs, go: () => page.goto(BASE + '/', { waitUntil: 'commit' }) };
}

/** 主畫面目前的樣子 */
const look = (page) => page.evaluate(() => {
  const d = document, vis = (e) => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const stuck = d.getElementById('wos-stuck'), banner = d.querySelector('.yid-banner'), ov = d.getElementById('ywclo');
  return {
    path: location.pathname,
    home: [...d.querySelectorAll('.wos-win')].some((w) => w.getAttribute('data-page') === 'Home' && w.classList.contains('ready')),
    gate: !!d.querySelector('.yid-gate'), splash: !!d.getElementById('wos-splash'),
    stuck: vis(stuck) ? stuck.innerText.replace(/\s+/g, ' ') : '', stuckBtns: stuck ? stuck.querySelectorAll('button,a').length : 0,
    banner: vis(banner) ? banner.innerText.replace(/\s+/g, ' ') : '', bannerBtns: banner ? banner.querySelectorAll('button').length : 0,
    wait: (d.querySelector('.yid-wait') || {}).textContent || '',
    overlay: !!(ov && ov.classList.contains('on')), overlayText: ov ? ov.innerText.replace(/\s+/g, ' ') : '',
    skip: !!(ov && ov.querySelector('button') && !ov.querySelector('button').hidden),
  };
}).catch(() => ({ path: '', nav: true }));
const arrived = (s) => s.home && !s.gate && !s.splash;
const explained = (s) => !!s.stuck && s.stuckBtns > 0;
async function until(page, ms, ok) {
  const t0 = Date.now(); let s = {};
  while (Date.now() - t0 < ms) { s = await look(page); if (ok(s)) return { s, ms: Date.now() - t0 }; await sleep(400); }
  return { s, ms: 0 };
}

const results = [];
const note = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail ? '　' + detail : '')); };
const sec = (ms) => (ms / 1000).toFixed(1) + ' 秒';

// Playwright 也會把同一份文件內的 history.replaceState 算成 framenavigated。
// 守住原來的文件與 pagehide，包括沒有網路請求的重新導向或快取還原。
async function watchDocument(page) {
  const marker=await page.evaluateHandle(()=>{
    const state={doc:document,left:false};
    state.leave=()=>{state.left=true;};
    window.addEventListener('pagehide',state.leave,{once:true});
    return state;
  });
  return async ()=>{
    try {
      return await marker.evaluate(state=>{
        window.removeEventListener('pagehide',state.leave);
        return state.doc===document && !state.left;
      });
    } catch { return false; }
    finally { await marker.dispose().catch(()=>{}); }
  };
}

async function caseDocument(br, BASE) {
  const ctx=await br.newContext({serviceWorkers:'block'});
  try {
    const page=await ctx.newPage();
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>document</title>'}));
    await page.goto(BASE+'/document-check');
    const same=await watchDocument(page);
    await page.evaluate(()=>history.replaceState({idx:0},'',location.href));
    note('文件檢查・同頁記錄更新',await same());
    const fresh=await watchDocument(page);
    await page.reload();
    note('文件檢查・真的重載必須偵測到',!(await fresh()));
  } finally { await ctx.close(); }
}

async function caseHome(br, BASE, net, sw) {
  const visits = sw === 'allow' ? 2 : 1;
  const o = await open(br, BASE, { net, user: 'signed', sw });
  try {
    for (let v = 1; v <= visits; v++) {
      await o.go();
      const r = await until(o.page, 20000, (s) => arrived(s) || explained(s));
      const name = `已登入・${net}・背景快取${sw === 'allow' ? '開' : '關'}・第 ${v} 次打開`;
      note(name, !!r.ms, r.ms ? (arrived(r.s) ? '主畫面 ' + sec(r.ms) : '有說明與出口 ' + sec(r.ms)) : '20 秒後仍停住：' + JSON.stringify(r.s));
      await sleep(1500);
    }
    const same=await watchDocument(o.page);
    await sleep(6000);
    const stable=await same();
    const end=await look(o.page);
    note(`已登入・${net}・背景快取${sw === 'allow' ? '開' : '關'}・不會自己反覆重新載入`,
      stable && (arrived(end) || explained(end)), !stable ? '6 秒內主文件已離開或更新' : arrived(end) || explained(end) ? '' : JSON.stringify(end));
  } finally { await o.ctx.close(); }
}

async function caseExpired(br, BASE, net) {
  const o = await open(br, BASE, { net, user: 'expired' });
  try {
    await o.go();
    const early = await until(o.page, 6000, (s) => !!s.wait || arrived(s));
    note(`登入過期・${net}・等待時有說明在做什麼`, !!early.ms, early.ms ? (early.s.wait || '已進主畫面') : '6 秒內畫面上沒有任何說明');
    const r = await until(o.page, 20000, (s) => arrived(s));
    note(`登入過期・${net}・20 秒內進得去`, !!r.ms, r.ms ? sec(r.ms) : JSON.stringify(r.s));
    const b = await until(o.page, 5000, (s) => /離線/.test(s.banner) && s.bannerBtns > 0);
    note(`登入過期・${net}・說明目前離線並有「重試」`, !!b.ms, b.ms ? b.s.banner.slice(0, 40) : JSON.stringify(b.s));
  } finally { await o.ctx.close(); }
}

async function caseIntro(br, BASE, net) {
  const o = await open(br, BASE, { net, user: 'new' });
  const p = o.page;
  try {
    await o.go();
    await p.locator('[data-do="skip"]').click({timeout:12000});
    await p.waitForURL(/\/intro\//, { timeout: 10000 }).catch(() => {});
    note(`新使用者・${net}・會到開場畫面`, /\/intro\//.test(p.url()));
    const cta = p.locator('#auth button.cta:visible').first();
    await cta.waitFor({timeout:15000});
    note(`新使用者・${net}・跳過教學 → 直接顯示登入卡`, await cta.isVisible());
    // Keep the original standalone intro and its manual skip path covered.
    await p.goto(BASE+'/intro/');
    await p.waitForFunction(() => { const h = document.getElementById('gateHint'); return h && !/載入中/.test(h.textContent || ''); }, null, { timeout: 12000 }).then(
      () => note(`新使用者・${net}・開場的「載入中…」12 秒內換成可以按的字`, true),
      () => note(`新使用者・${net}・開場的「載入中…」12 秒內換成可以按的字`, false, '還停在載入中'));
    await p.click('#gateQuiet'); await sleep(1500);
    await p.click('#skipBtn'); await sleep(3500);
    note(`新使用者・${net}・靜音進入 → 跳過 → 看得到登入卡`, await cta.isVisible().catch(() => false));
    await p.locator('#auth input[type="email"]:visible').first().fill('tester@example.com');
    await p.locator('#auth .agree:visible .box').first().click();
    await sleep(300); await cta.click();
    const ok = await p.waitForFunction(() => {
      const b = [...document.querySelectorAll('#auth button.cta')].find((x) => x.getClientRects().length);
      const err = [...document.querySelectorAll('#auth .error')].map((e) => e.textContent.trim()).filter(Boolean).join(' ');
      return b && !b.disabled && err ? err : false;
    }, null, { timeout: 15000 }).then((h) => h.jsonValue(), () => '');
    note(`新使用者・${net}・發送驗證碼不回應時 15 秒內說明並可重按`, !!ok, ok ? String(ok).slice(0, 40) : '按鈕還停在處理中');
  } finally { await o.ctx.close(); }
}

async function casePull(br, BASE, conflict=false) {
  const label=conflict?'不同指紋':'相同指紋';
  const ls={'warmth.cloud.on':UID,'warmth.cloud.act':'0'};
  if (conflict) ls['warmth.cloud.sync']=JSON.stringify({uid:UID,rev:3,sig:'old',at:Date.now()});
  let cloud=null, newer=conflict, downloads=0, commits=0, recorded='', comparisons=0;
  const remote={scope:'origin',rev:4,size:1024,device_name:'另一台',
    summary:{chars:2,convs:1},updated_at:new Date().toISOString()};
  const rest=async (route,u)=>{
    if (u.pathname.endsWith('/rpc/warmth_save_list')) {
      remote.rev=(cloud?.rev||3)+1;
      if(!conflict)remote.updated_at=new Date().toISOString();
      await json(route,newer?[remote]:cloud?[cloud]:[]);
      return true;
    }
    if (u.pathname.endsWith('/rpc/warmth_save_get')) {
      // 本機與上次回執不同時先核對雲端清單，避免把遺失上傳回應誤判為衝突。
      // 讓核對收到另一份指紋。真正取回時才停住，兩種情境都不可自行重試。
      if(conflict && !comparisons){
        comparisons++;
        await json(route,{...remote,manifest:{v:1,sig:'remote',files:[]}});
      }else downloads++;
      return true;
    }
    if (u.pathname.endsWith('/rpc/warmth_save_commit')) {
      const b=route.request().postDataJSON();
      commits++;
      if (newer || b.p_expect!==(cloud?.rev||0)) { await json(route,{message:'SAVE_CONFLICT'},409); return true; }
      recorded=b.p_manifest.sig;
      cloud={scope:b.p_scope,rev:b.p_expect+1,summary:b.p_summary,updated_at:new Date().toISOString()};
      await json(route,cloud);
      return true;
    }
    if (u.pathname.startsWith('/storage/v1/')) {
      await json(route,u.pathname.startsWith('/storage/v1/object/list/')?[]:{});
      return true;
    }
    return false;
  };
  const o=await open(br,BASE,{net:'normal',user:'signed',ls,rest});
  const record=()=>o.page.evaluate(()=>localStorage.getItem('warmth.cloud.sync'));
  try {
    await o.go();
    if (conflict) {
      const choice=o.page.locator('#ywcl [data-a="use-cloud"]');
      await choice.waitFor({state:'visible',timeout:25000});
      note('不同指紋・先核對一次雲端清單',comparisons===1);
      note('不同指紋・先讓使用者選擇，未自行覆蓋',downloads===0 && commits===0 && !(await look(o.page)).overlay);
      await choice.click();
      const yes=o.page.locator('#ywcl [data-a="yes"]');
      await yes.waitFor({state:'visible'});
      note('不同指紋・確認之前不下載',downloads===0 && commits===0);
      await yes.click();
      // 首次啟動可能仍在寫入偏好。只接受明確的「版本已變」提示，
      // 逐次核對未曾下載或提交，絕不對不明對話框重按。
      for(let round=0;round<2;round++){
        await o.page.waitForFunction(()=>document.querySelector('#ywclo.on,#ywcl.in [data-review-changed]'),null,{timeout:15000});
        if((await look(o.page)).overlay)break;
        note('不同指紋・本機版本變動時再次確認',downloads===0 && commits===0 &&
          await o.page.locator('#ywcl.in [data-review-changed]').isVisible());
        await choice.click();
        await yes.click();
      }
    } else {
      // 由正式同步流程計算並記錄當下的存檔指紋，只有外部儲存與 RPC 由測試攔截。
      await o.page.waitForFunction(()=>window.YWCloud?.status().at && window.WarmthOS?.visible,null,{timeout:25000});
      // 公告已在前景時也不能遮住取回按鈕。等本機完成首次啟動的設定寫入，
      // 以連續同步不再產生新版本作為測試前提，不改寫本機指紋。
      await o.page.evaluate(()=>window.YWNotice.open());
      await o.page.locator('#ywn').waitFor({state:'visible'});
      let stable=false;
      for(let i=0; i<6; ++i){
        const n=commits;
        const state=await o.page.evaluate(async()=>{
          await window.YWCloud.syncNow();
          return window.YWCloud.status().state;
        });
        if(n===commits && state==='idle'){ stable=true; break; }
      }
      note('相同指紋・沒有修改時不額外提交新版本',stable);
      const saved=JSON.parse(await record());
      note('相同指紋・伺服器回執與本機一致',!!recorded && saved.sig===recorded && saved.rev===cloud.rev);
      newer=true;
      await o.page.evaluate(()=>{void window.YWCloud.syncNow();});
    }
    const prior=await record(), before=commits;
    const a = await until(o.page, 25000, (s) => s.overlay);
    if (!a.ms) { note(label+'・測試情境有成立（看得到取回畫面）', false, JSON.stringify({view:a.s,downloads,commits,status:await o.page.evaluate(()=>YWCloud.status().state)})); return; }
    const b = await until(o.page, 15000, (s) => s.overlay && s.skip);
    note(label+'・只啟動一次下載',downloads===1);
    note(label+'・公告不蓋過下載畫面',!await o.page.locator('#ywn').isVisible());
    note(label+'・取回卡住・15 秒內出現「先不取回，直接進去」', !!b.ms, b.ms ? sec(b.ms) + '　' + b.s.overlayText.slice(0, 60) : JSON.stringify(b.s));
    if (!b.ms) return;
    const box = await o.page.locator('#ywclo button').boundingBox();
    note(label+'・取回卡住・按鈕夠大（高度至少 44）', !!box && box.height >= 44, box ? Math.round(box.height) + 'px' : '');
    const cover=await o.page.locator('#ywclo button').evaluate(el=>{
      const box=el.getBoundingClientRect();
      const layers=document.elementsFromPoint(box.x+box.width/2,box.y+box.height/2);
      return layers[0]===el ? '' : layers.slice(0,5).map(n=>n.tagName+'#'+n.id+'.'+n.className).join(' > ');
    });
    note(label+'・取回時按鈕可直接點擊',!cover,cover);
    await o.page.click('#ywclo button',{timeout:7000});
    const c = await until(o.page, 6000, (s) => !s.overlay && arrived(s));
    note(label+'・取回卡住・按了之後真的進得去', !!c.ms, c.ms ? sec(c.ms) : JSON.stringify(c.s));
    await sleep(4000);
    const d = await look(o.page);
    note(label+'・取回卡住・按了之後不會又自己蓋回來', !d.overlay);
    note(label+'・取消後沒有覆寫存檔、重複上傳或再次下載',prior===await record() && commits===before && downloads===1);
    if(!conflict) note('取回結束後可以繼續閱讀原公告',await o.page.locator('#ywn').isVisible());
  } finally { await o.ctx.close(); }
}

const chromium = await loadPlaywright();
const srv = await serve(); const BASE = 'http://127.0.0.1:' + srv.address().port;
const br = await chromium.launch();
const jobs = [];
if (want('document')) jobs.push(()=>caseDocument(br, BASE));
if (want('home')) for (const net of ['normal', 'abort', 'hang', 'slow']) for (const sw of ['block', 'allow']) jobs.push(() => caseHome(br, BASE, net, sw));
if (want('expired')) for (const net of ['abort', 'hang']) jobs.push(() => caseExpired(br, BASE, net));
if (want('intro')) for (const net of ['abort', 'hang']) jobs.push(() => caseIntro(br, BASE, net));
if (want('pull')) jobs.push(() => casePull(br, BASE,true), () => casePull(br, BASE));
console.log('進入介面：會不會一直在載入（' + jobs.length + ' 組情境）');
// 預設一次跑一組（--jobs 2 可加快）：太多一起跑，瀏覽器本身變慢，會把「慢」誤判成「卡住」
let next = 0;
const JOBS = Math.max(1, Number(argv.includes("--jobs") ? argv[argv.indexOf("--jobs") + 1] : 1) || 1);
await Promise.all(Array.from({ length: JOBS }, async () => { while (next < jobs.length) { const j = jobs[next++]; try { await j(); } catch (e) { note('測試本身出錯', false, String(e && e.message || e).slice(0, 200)); } } }));
await br.close(); srv.close();
const bad = results.filter((r) => !r.ok);
console.log('\n結果：' + (bad.length ? '✗ ' + bad.length + ' 項沒過（共 ' + results.length + ' 項）' : '✓ ' + results.length + ' 項全過'));
process.exit(bad.length ? 1 : 0);
