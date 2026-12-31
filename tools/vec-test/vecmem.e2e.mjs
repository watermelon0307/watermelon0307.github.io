#!/usr/bin/env node
/* 向量記憶 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法
     node tools/vec-test/vecmem.e2e.mjs                 全部跑一次
     VEC_SHOTS=資料夾 node tools/vec-test/vecmem.e2e.mjs   截圖存到指定資料夾（沒給就放系統暫存）
   做的事（檔案由 Playwright 直接從這個倉庫回給瀏覽器，用假網域 http://vec.test/，不開本機伺服器）：
     接上假的 AI（OpenAI 相容；先讓它的 /embeddings 回 404 → 要自動改用本機向量）→ 建角色 →
     塞兩個月前的舊對話（「貓咪麻糬不吃飯」）和一堆不相干的閒聊 → 記憶館「記憶管理」→「向量記憶」按重建、看進度和筆數 →
     試搜「喵星人」（字完全不同）要找到麻糬 → 聊天傳一句「我的喵星人…」，送給 AI 的系統提示裡真的有那段舊事 →
     新訊息自動進索引 → 「餘溫記憶」MCP 的 memory.search 也用向量找到 → 刪訊息、刪記憶、清除時索引跟著刪 →
     換成 /embeddings 能用 → 重建後搜尋走「你的 AI」的向量。
   需要 Playwright（Chromium）。 */
import { respondDialog } from '../check/respond-dialog.mjs';
import { readdirSync, readFileSync, statSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.VEC_SHOTS ? resolve(process.env.VEC_SHOTS) : mkdtempSync(join(tmpdir(), 'vecmem-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const V = createRequire(import.meta.url)(join(ROOT, 'os/vecmem.js'));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  try { const m = createRequire(import.meta.url)('playwright'); return m.chromium; } catch (e) { /* 略過 */ }
  console.error('找不到 Playwright。'); process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream' };

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };

const BASE = 'http://vec.test';
const MOCK = 'llm.vectest.invalid';
const LLM = { calls: [], emb: 0, embMode: '404' };
async function routes(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (u.host === 'vec.test') {
      let f = resolve(ROOT, '.' + decodeURIComponent(u.pathname));
      if (f !== ROOT && !f.startsWith(ROOT + sep)) return route.fulfill({ status: 403, body: '' });
      try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 404 */ }
      let buf; try { buf = readFileSync(f); } catch (e) { return route.fulfill({ status: 404, body: '' }); }
      if(process.env.JOBS_ONLY && u.pathname==='/index.app.js'){
        buf=Buffer.from(buf.toString().replace('globalThis.YWVecMemApp = e.ctx,',()=> 'globalThis.testJobs = {scheduler:e.scheduler,enqueue:$t}; globalThis.YWVecMemApp = e.ctx,'));
      }
      return route.fulfill({ status: 200, headers: { 'content-type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' }, body: buf });
    }
    if (u.host === MOCK) {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (/\/models$/.test(u.pathname)) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'vec-test', object: 'model' }] }) });
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
      if (/\/embeddings$/.test(u.pathname)) {
        LLM.emb++;
        if (LLM.embMode === '404') return route.fulfill({ status: 404, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ error: { message: 'Not Found' } }) });
        const input = Array.isArray(body.input) ? body.input : [body.input];
        // 假的「你的 AI」：向量用另一個長度（384），確定搜尋真的走這一份；
        // 再加一個大家共有的成分，讓相似度像真的模型一樣整體偏高（不相干的約 0.3、相關的 0.45 以上）
        const data = input.map((t, i) => { const v = Array.from(V.embedLocal(String(t))); const o = v.slice(0, 384).map((x, j) => x + v[(j + 384) % 512] * 0.5); const n = Math.hypot(...o) || 1; return { object: 'embedding', index: i, embedding: o.map((x) => x / n + 0.6 / Math.sqrt(384)) }; });
        return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data, model: body.model }) });
      }
      if (!/\/chat\/completions$/.test(u.pathname)) return route.fulfill({ status: 404, headers: cors, body: '{}' });
      const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
      const wantsJson = !!body.response_format || /JSON/.test(sys.slice(0, 400));
      LLM.calls.push({ sys, privateHint:/麻糬|期末考|hunter2/.test(JSON.stringify(body)),
        oldFeedback:/舊版私下原句|舊版私下補充/.test(JSON.stringify(body)), groupMatches:/群組名稱：「讀書群」/.test(sys)
        ? JSON.stringify(msgs).match(/讀書群集合地點在白塔|舊地點在紅塔|對方下個月要考期末考|我家的貓咪麻糬/g)||[] : null, json: wantsJson, scene:msgs.some(m=>m.role==='user' && JSON.stringify(m.content).includes('紫藤車站')) });
      const text = wantsJson ? '{}' : '嗯，我記得。';
      if (body.stream) {
        const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
          'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
        return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
      }
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
    }
    return route.abort();   // 其他外部網址一律不連
  });
}

const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  await sleep(1500);
  return fr;
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(400); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const promptsWith = (re) => LLM.calls.filter((c) => !c.json && re.test(c.sys));

async function run(BR) {
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', colorScheme: 'dark', serviceWorkers: 'block' });
  await routes(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 90000 });
  await sleep(1500);

  console.log('\n準備');
  ok(await p.evaluate(() => !!(window.YWVecMem && window.YWVecMem._app())), '外殼載入了向量記憶，也接上了頁內後端');
  if(process.env.ROUTES_ONLY){
    const names=readdirSync(join(ROOT,'os')).filter(f=>f.endsWith('.html')).sort();
    const cases=names.map(name=>[name.replace(/(?:\.dc)?\.html$/,''),name]);
    cases.push(['Proactive?check=1#abc','Proactive.html?check=1#abc'],['Settings#notify','Settings.dc.html#notify'],['Pay.html?one=2','Pay.html?one=2']);
    const wrong = await p.evaluate(rows=>rows.filter(([name,file])=>WarmthOS.pageFile(name)!==file),cases);
    ok(!wrong.length,'外殼解析 '+names.length+' 個檔名與查詢、分頁',wrong);
    const separate = await ctx.newPage();
    separate.on('pageerror',e=>errs.push(e.message));
    await separate.goto(BASE+'/os/Settings.dc.html');
    const bad = await separate.evaluate(rows=>rows.filter(([name,file])=>WOS.pageFile(name)!==file),cases);
    ok(!bad.length,'獨立畫面相容清單',bad);
    await separate.close();
    const sf = await page(p,'Settings.dc.html#notify');
    const throughBridge = await sf.evaluate(rows=>rows.every(([name,file])=>WOS.pageFile(name)===file),cases);
    ok(throughBridge,'頁內路由與外殼一致');
    await sf.evaluate(()=>WOS.go('Settings#companion'));
    await sf.waitForFunction(()=>location.hash==='#companion',null,{timeout:6500});
    ok(p.frames().filter(f=>f.url().includes('/os/Settings.dc.html')).length===1,'重用已開啟的設定頁並切換分類');
    await sf.evaluate(()=>WOS.go('Proactive'));
    await p.waitForFunction(()=>WarmthOS.current==='Proactive',null,{timeout:9000});
    const pr = frameOf(p,'Proactive.html');
    await pr.waitForSelector('[data-b="ai"]');
    ok(!/\.dc\.html/.test(pr.url()),'以名稱打開主動聯繫');
    for(const [input,target,hash] of [['Photos.dc.html','Album.html',''],['MCP.html#mcp','Connect.html','#mcp'],['Eats.html?from=old#test','Connect.html','#food'],['NeonCity.dc.html','NeonEntry.html','']]){
      await p.evaluate(x=>WarmthOS.nav(x),input);
      const path='/os/'+target+hash;
      await p.waitForFunction(x=>Array.from(document.querySelectorAll('iframe')).some(f=>{
        try {const u=f.contentWindow.location; return u.pathname+u.search+u.hash===x;} catch{return false;}
      }),path,{timeout:15000});
      ok(p.frames().filter(f=>f.url().endsWith(path)).length===1,input+' 轉到 '+target+hash);
    }
    ok(!errs.length,'路由驗證無頁面錯誤',errs);
    await ctx.close();return;
  }
  if (process.env.ROLE_STORY_LINKS) {
    const catalog = JSON.parse(readFileSync(join(ROOT,'roles/catalog.json'),'utf8'));
    const hf = await page(p,'Library.html');
    await hf.waitForFunction(()=>window.YWHub?.S.st.off==='ready' && window.YWHub.S.list.length,null,{timeout:15000});
    const sample = process.env.ROLE_STORY_LINKS === 'sample';
    const examples=['official_hyouka_chitanda','official_luguang','official_persona_ren','official_dr_chiaki','official_horimiya_hori'];
    const books = sample ? catalog.filter(c=>examples.includes(c.id)) : catalog;
    const packs = JSON.parse(readFileSync(join(ROOT,'tools/roles/series.json'),'utf8'));
    const reviewed = new Set(Object.values(packs).flatMap(pack=>Object.values(pack.reviewed||{}).map(row=>row.id)));
    const report = await hf.evaluate(rows=>{
      const H=window.YWHub, errors=[];
      let places=0, times=0, games=0;
      const pane=()=>document.querySelector('.hb-page .hb-dpane');
      for (const row of rows) {
        const id='off:'+row.id, card=H.S.byId[id];
        if(!card){errors.push(row.id+' 找不到角色');continue;}
        H.openDetail(id);
        const cell = [...pane().querySelectorAll('dt')].find(el=>el.textContent==='國籍・地區')?.nextElementSibling;
        const location=cell?.textContent || '';
        const stage=row.hasStage;
        if(row.edition)games++; else if(stage)times++; else places++;
        if(!card.district || location !== [card.nation,stage?'':card.district].filter(Boolean).join('・'))errors.push(row.id+' 地區');
        document.querySelector('.hb-page [data-a="dtab"][data-v="story"]').click();
        const control = pane().querySelector('[data-a="spoil"][data-v="bg"]');
        if(!control?.closest('.hb-spoil.on') || pane().querySelector('a') || pane().textContent.includes(card.background) ||
          (stage && pane().textContent.includes(card.district)))errors.push(row.id+' 展開前洩露');
        control.click();
        const block=pane().querySelector('[data-v="bg"]').closest('.hb-spoil');
        const link=block.querySelector('a');
        const path='../roles/?work='+row.book+(row.edition?'&type=game&edition='+row.edition:row.virtual?'&type=virtual':'&type=anime')+'&read=story#'+row.id;
        if(link?.getAttribute('href')!==path || !link.relList.contains('noopener'))errors.push(row.id+' 閱讀連結');
        const body=[...block.querySelectorAll('p')].map(el=>el.textContent);
        if(body.length!==(stage?2:1) || body.at(-1)!==card.background || (stage&&body[0]!==card.district))errors.push(row.id+' 背景或時點');
        if(block.querySelector('[data-v="chapter"]') || block.scrollWidth>block.clientWidth+1)errors.push(row.id+' 短篇或溢出');
      }
      return {places,times,games,errors};
    },books.map(row=>({...row,hasStage:!row.brief && !reviewed.has(row.id)})));
    ok(!report.errors.length && report.places+report.times+report.games===books.length,
       report.times+' 張動漫時點、'+report.places+' 張舊卡地名及 '+report.games+' 張遊戲版時點與閱讀連結',report.errors.slice(0,10));
    for(const id of examples) {
      const card=catalog.find(row=>row.id===id);
      await hf.evaluate(id=>window.YWHub.openDetail('off:'+id,'story'),id);
      const toggle=hf.locator('.hb-page [data-a="spoil"][data-v="bg"]');
      await toggle.evaluate(el=>el.closest('.hb-blk').scrollIntoView());
      if(id===examples[0]) await shot(p,'locked');
      await toggle.click();
      const link=hf.locator('.hb-page a.hb-story-read');
      if(id===examples[0]) {
        await toggle.evaluate(el=>el.closest('.hb-blk').scrollIntoView());
        await shot(p,'time');
        await link.evaluate(el=>el.scrollIntoView({block:'center'}));
        await shot(p,'link');
      }
      const [reader]=await Promise.all([ctx.waitForEvent('page',{timeout:10000}),link.click()]);
      await reader.waitForSelector('#reader[open] #story h3',{timeout:10000});
      ok(await reader.locator('#name').textContent()===card.name &&
        await reader.locator('#story h3').count()===1 && await reader.locator('#story h3').textContent()==='故事背景' &&
        new URL(reader.url()).searchParams.get('work')===card.book &&
        (new URL(reader.url()).searchParams.get('edition')||'')===(card.edition||'') &&
        await reader.locator('#relations').isHidden(),card.name+' 從 App 開啟同作同版的故事背景');
      if(id===examples[0])await shot(reader,'public');
      await reader.close();
    }
    ok(!errs.length,'角色背景無頁面錯誤',errs);
    await ctx.close();return;
  }
  if (process.env.ROLE_SEARCH_ONLY) {
    p.setDefaultTimeout(15000);
    await p.addLocatorHandler(p.locator('.ywt-hint.on'), async hint => {
      await hint.getByRole('button', { name: '知道了', exact: true }).click();
    });
    const mf = await page(p, 'Main.dc.html');
    // 聊天外觀會取代原始 HTML 的導覽，等實際可見的分頁綁定完成。
    const currentTab = tab => mf.locator('[data-wx-tab="' + tab + '"][aria-current="page"]:visible').first();
    await currentTab('inbox').waitFor();
    const [hf] = await Promise.all([
      p.waitForEvent('framenavigated', { predicate: f => f.url().includes('/os/Library.html?in=chat') }),
      mf.getByRole('button', { name: '角色', exact: true }).click()
    ]);
    await currentTab('hub').waitFor();
    await hf.waitForFunction(() => window.YWHub?.S.st.off === 'ready' && window.YWHub.S.list.length);
    const audit = await hf.evaluate(() => {
      const index = YWHub.S.list, E = YWHubEngine, expected = new Map();
      for (const c of index) {
        for (const term of [c.name, ...c.aliases, c.workName, c.editionTitle].filter(Boolean)) {
          const key = YWHubData.norm(term);
          if (!expected.has(key)) expected.set(key, new Set());
          expected.get(key).add(c.id);
        }
      }
      const misses = [];
      const queries = new Set(index.flatMap(c => [c.name, ...c.aliases, c.workName, c.editionTitle]).filter(Boolean));
      for (const q of queries) {
        const ids = expected.get(YWHubData.norm(q));
        const results = E.search(index, E.parse(q, { index, adult: false }));
        if (ids.size !== results.length || results.some(r => !ids.has(r.c.id))) misses.push(q);
      }
      const games = index.filter(c => c.editionTitle);
      for (const card of games) {
        for (const q of [card.editionTitle+' '+card.name, card.name+' '+card.edition]) {
          const hits=E.search(index, E.parse(q,{index,adult:false}));
          if(hits.length!==1||hits[0].c.id!==card.id)misses.push(q);
        }
      }
      return { count: index.length, tested: queries.size+2*games.length, misses };
    });
    const official = await api(p, '/api/officials');
    const latest = official.body.filter(c => c.fan && c.source?.work).at(-1).source.work;
    const featured = official.body.filter(c => c.fan && c.source?.work === latest);
    const shelf = hf.locator('#hbnewfan');
    ok(await shelf.getByRole('link', { name: /公開圖鑑/ }).isVisible() &&
      await shelf.locator('.hb-row > *').count() === featured.length &&
      (await shelf.innerText()).includes(latest), '角色分頁直接呈現最近一批二創角色與公開圖鑑');
    await shot(p, 'catalog-home');
    ok(audit.count === official.body.length && audit.count > 0 && !audit.misses.length,
      audit.count + ' 張角色卡、' + audit.tested + ' 種姓名、別名或作品查詢都能找回對應角色', audit);
    const inp = hf.getByRole('searchbox', { name: '搜尋角色' });
    for (const [text, expected, key] of [
      ['夜神月', ['夜神月'], 'light'],
      ['邱神紀', ['丘神紀'], 'alias'],
      ['女神異聞錄５皇家版', ['雨宮蓮','明智吾郎','坂本龍司','高卷杏','喜多川祐介','佐倉雙葉'], 'royal'],
      ['再會了絕望學園 七海', ['七海千秋'], 'chiaki'],
      ['大理寺日誌', ['李餅', '陳拾', '丘神紀', '崔倍', '阿里巴巴'], 'work']
    ]) {
      await inp.fill(text);
      await inp.press('Enter');
      const covers = hf.locator('#hbgrid .hb-cover[data-a=open]');
      await covers.first().waitFor();
      const names = await covers.evaluateAll(all => all.map(b => YWHub.S.byId[b.dataset.id].name));
      ok(names.length === expected.length && expected.every(n => names.includes(n)), '從聊天搜尋「' + text + '」', names);
      await shot(p, 'catalog-' + key);
    }
    await hf.locator('#hbgrid .hb-cover[data-a=open][aria-label*="李餅"]').click();
    await hf.locator('.hb-page .hb-dpane[role=tabpanel]').waitFor();
    ok((await hf.locator('.hb-page').innerText()).includes('大理寺少卿'), '由結果開啟李餅的角色資料');
    const catalog = JSON.parse(readFileSync(join(ROOT, 'roles/catalog.json'), 'utf8'));
    const liBing = catalog.find(c => c.id === 'official_dali_libing');
    const ageField = hf.locator('.hb-page .hb-dpane[role=tabpanel] .hb-kv dt:text-is("年齡") + dd');
    const displayedAge = await ageField.innerText();
    ok(liBing && displayedAge.trim() === (liBing.ageText || '本篇歲數待核對'),
      '李餅的年齡欄與公開圖鑑一致', displayedAge);
    await shot(p, 'catalog-libing');
    await hf.getByRole('button', { name: '返回', exact: true }).click();
    await hf.locator('.hb-page').waitFor({ state: 'hidden' });
    ok(await inp.inputValue() === '大理寺日誌' && await hf.locator('#hbgrid .hb-cover').count() === 5,
      '資料頁返回鍵未受外層遮擋，保留作品查詢與五人結果');
    const anime = hf.locator('#hbcats [data-v="anime"]');
    await anime.click();
    const tiles = hf.locator('.hb-work');
    await tiles.first().waitFor();
    const titles = new Set(official.body.filter(c => c.fan && ['anime','manga'].includes(c.source.type)).map(c => c.source.work));
    const expected = official.body.filter(c => c.fan && titles.has(c.source.work));
    const published = catalog.filter(c => titles.has(c.title));
    const byId = new Map(published.map(c => [c.id, c]));
    ok(published.length === expected.length && expected.every(c => {
      const item = byId.get(c.id);
      return item?.name === c.name && item.title === c.source.work;
    }), '動漫每張卡的編號、姓名及所屬作品與公開圖鑑相符');
    const ageErrors = await hf.evaluate(rows => rows.flatMap(row => {
      const c = YWHub.S.byId['off:' + row.id];
      return c && YWHubData.fanAge(c.rid, c.age, c.ageNote) === (row.ageText || '') && (c.age || !c.ageBand) ? [] : [row.name];
    }), published);
    ok(!ageErrors.length,'動漫歲數與圖鑑逐張比對，沒有從小傳猜測年齡分組',ageErrors);
    const actual = await tiles.evaluateAll(all => all.map(b => [b.dataset.v,parseInt(b.querySelector('small').textContent)]));
    ok(actual.length === titles.size && new Set(actual.map(a => a[0])).size === titles.size &&
      actual.every(([title, count]) => count === expected.filter(c => c.source.work === title).length) &&
      (await anime.innerText()).includes(String(expected.length)), '動漫依作品分組，' + titles.size + ' 部作品共 ' + expected.length + ' 位角色', actual);
    await shot(p,'works');
    const openWork = async (title, pool=expected) => {
      await hf.locator('.hb-work[data-v="' + title + '"]').click();
      const ids = await hf.locator('#hbgrid .hb-card').evaluateAll(all => all.map(b => b.dataset.id));
      const group = pool.filter(c => c.source.work === title);
      ok(ids.length === group.length && group.every(c => ids.includes('off:' + c.id)), title + ' 只列同作角色，保留跨媒體版本', ids);
      if (pool === expected) {
        const world = published.find(c => c.title === title && c.animeWorld);
        const link = hf.locator('.hb-edition-world');
        ok(world ? await link.getAttribute('href') === '../roles/?work='+world.book+'&world=1' :
          (await link.count()) === 0, title+' 動漫世界觀入口與公開圖鑑一致');
      }
    };
    await openWork('咒術迴戰');
    await hf.getByRole('button',{ name:'‹ 全部作品' }).click();
    ok(await hf.evaluate(() => document.activeElement.dataset.v === '咒術迴戰'), '返回目錄保留原作品焦點');
    await openWork('鬼滅之刃');
    await hf.getByRole('button',{ name:'‹ 全部作品' }).click();
    await openWork('靈契');
    await shot(p,'works-lingqi');
    await hf.getByRole('button',{ name:'‹ 全部作品' }).click();
    if (titles.has(latest) && latest !== '靈契') {
      await openWork(latest);
      await shot(p,'works-newest');
      await hf.getByRole('button',{ name:'‹ 全部作品' }).click();
    }
    await openWork('非人哉');
    await shot(p,'works-feiren');
    await inp.fill('哪吒');
    await inp.press('Enter');
    const hits = await hf.locator('#hbgrid .hb-card').evaluateAll(all => all.map(b=>YWHub.S.byId[b.dataset.id].workName));
    ok(hits.length === 2 && hits.includes('非人哉') && hits.includes('羅小黑戰記'), '同名哪吒可跨作品搜尋，兩張卡分開', hits);
    await hf.getByRole('button',{ name:'‹ 全部作品' }).click();
    await openWork('大理寺日誌');
    await hf.locator('#hbgrid .hb-cover[aria-label*="李餅"]').click();
    await hf.getByRole('button', { name: '返回', exact: true }).click();
    await hf.locator('.hb-page').waitFor({ state: 'hidden' });
    ok(await hf.locator('#hbgrid .hb-card').count() === 5, '關閉角色頁仍停在相同作品');
    await hf.locator('[data-a=works]').press('Escape');
    ok(await tiles.count() === titles.size, 'Escape 返回作品目錄');
    await hf.locator('#hbcats [data-v=game]').click();
    const games=official.body.filter(c=>c.fan && c.source.type === 'game');
    const gameWorks=new Set(games.map(c=>c.source.work));
    const counts=await tiles.evaluateAll(all=>all.map(b=>[b.dataset.v,parseInt(b.querySelector('small').textContent)]));
    ok(counts.length===gameWorks.size && counts.every(([t,n])=>gameWorks.has(t)&&games.filter(c=>c.source.work===t).length===n),
      '遊戲依作品分組，'+gameWorks.size+' 部作品共 '+games.length+' 位角色',counts);
    await shot(p,'game-works');
    for(const name of gameWorks){
      await openWork(name,games);
      if(name==='彈丸論破系列'||name==='女神異聞錄'){
        await shot(p,name==='女神異聞錄'?'persona':'dr');
        const rows=catalog.filter(c=>c.title===name);
        const matches=await hf.evaluate(rows=>rows.every(row=>{
          const c=YWHub.S.byId['off:'+row.id];
          return c?.workType==='game' && c.name===row.name && row.tags.includes('遊戲版') &&
            c.editionTitle===row.editionTitle && c.nameN.includes(YWHubData.norm(row.editionTitle).replace(/\s+/g,'')) &&
            YWHubData.fanAge(c.rid,c.age,c.ageNote)===(row.ageText||'');
        }),rows);
        ok(!titles.has(name) && rows.length===games.filter(c=>c.source.work===name).length && matches, name+' 遊戲版年齡、姓名與圖鑑一致');
        const codes=name==='女神異聞錄'?['P3','P4G','P5R']:['DR1','SDR2','DRV3'];
        for (const code of [...codes,'']){
          const pick = hf.locator('.hb-editions button[data-v="'+code+'"]');
          await pick.press('Enter');
          const ids=await hf.locator('#hbgrid .hb-card').evaluateAll(all=>all.map(b=>b.dataset.id));
          const expected=rows.filter(c=>!code||c.aliases.includes(code));
          ok(await hf.locator('.hb-workbar h2').innerText()===(code?expected[0].editionTitle:name),name+' '+(code||'全部')+' 作品全名');
          if(code==='SDR2'||code==='P5R') await shot(p,'title-'+code);
          const link=hf.locator('.hb-edition-world');
          ok(code ? await link.getAttribute('href')==='../roles/?work='+expected[0].book+'&edition='+code+'&world=1' :
            await link.count()===0,name+' '+(code||'全部')+' 遊戲世界觀連結');
          ok(await pick.getAttribute('aria-pressed')==='true' && await pick.evaluate(b=>b===document.activeElement) &&
            ids.length===expected.length && expected.every(c=>ids.includes('off:'+c.id)),name+' '+(code||'全部')+' 角色與鍵盤焦點',ids);
        }
      }
      await hf.locator('[data-a=works]').press('Escape');
      ok(await hf.evaluate(t=>document.activeElement.dataset.v===t,name),name+' 返回遊戲作品焦點');
    }
    ok(!errs.length, '手機角色搜尋無頁面錯誤', errs);
    await ctx.close();
    return;
  }
  if(process.env.ROLE_ALL){
    const all=(await api(p,'/api/officials')).body;
    const hf=await page(p,'Library.html');
    await hf.waitForFunction(()=>window.YWHub?.S.st.off==='ready',null,{timeout:15000});
    const issues=await hf.evaluate(async ids=>{
      const H=window.YWHub,S=H.S,issues=[];
      for (let i=0;i<ids.length;i+=10) {
        await Promise.all(ids.slice(i,i+10).map(async id=>{
          const r=S.raw[id],c=S.byId[id],sc=r?.showcase;
          if(!c || !r || !sc) return issues.push(id+' 資料');
          if(!(c.age || c.ageNote) || !r.background || !r.persona || !r.tags?.core?.length ||
             !sc.selfIntro || !sc.speaking || !sc.boundary || sc.dialogue?.length!==3)
            issues.push(id+' 人設');
          const img=new Image();
          img.src=c.avatar;
          try { await img.decode(); } catch { issues.push(id+' 圖片'); }
        }));
      }
      for(const id of ids){
        H.openDetail(id);
        document.querySelector('.hb-page [data-a="dtab"][data-v="talk"]').click();
        const pane=document.querySelector('.hb-page .hb-dpane'),sc=S.raw[id].showcase;
        if(pane.querySelectorAll('.hb-dialogue').length!==3 ||
           ![sc.selfIntro,...sc.dialogue.flat()].every(line=>pane.textContent.includes(line)))
          issues.push(id+' 對話');
        H.back();
      }
      return issues;
    },all.map(r=>'off:'+r.id));
    ok(all.length>0 && !issues.length,all.length+' 張內建卡頭像、設定、對話分頁',issues);
    ok(!errs.length,'沒有程式錯誤',errs);
    await ctx.close();
    return;
  }
  if(process.env.JJK_ONLY || process.env.ROLE_SERIES){
    const key=process.env.ROLE_SERIES||'jjk';
    const spec=JSON.parse(readFileSync(join(ROOT,'tools/roles/series.json'),'utf8'))[key];
    const all=await api(p,'/api/officials');
    const group=all.body.filter(c=>c.source?.work===spec.title && c.id.startsWith('official_'+key+'_'));
    ok(group.length===spec.count && new Set(group.map(c=>c.name)).size===spec.count,spec.count+' 位獨立角色');
    const hf=await page(p,'Library.html');
    await hf.waitForFunction(()=>window.YWHub?.S.st.off==='ready',null,{timeout:15000});
    const ui=await hf.evaluate(({ids,dialogues,world,sides,key,related,focus})=>{
      const H=window.YWHub,S=H.S,errors=[];
      const active=()=>document.querySelector('.hb-page .hb-dpane');
      const click=sel=>document.querySelector('.hb-page '+sel).click();
      const tab=t=>click('[data-a="dtab"][data-v="'+t+'"]');
      const contains=(text,label)=>{ if(!active().textContent.includes(text)) errors.push(label); };
      const alias={...S.byId[ids[0]],id:'off:testAlias',workName:'異作測試'};
      S.list.unshift(alias);
      S.byId[alias.id]=alias;
      for(const id of ids){
        const c=S.byId[id],r=S.raw[id];
        H.openDetail(id);
        contains(r.likes[0],id+' 喜好');
        contains(YWHubData.fanAge(c.rid,c.age,c.ageNote) || '本篇歲數待核對',id+' 年齡');
        if(c.workType==='game' && r.showcase.profile?.length)contains('遊戲人物資料',id+' 遊戲出處');
        if(c.edition){
          contains(c.edition,id+' 遊戲版本');
          contains(c.editionTitle,id+' 遊戲版全名');
          if(!r.district || active().textContent.includes(r.district))errors.push(id+' 時點出現在地區');
        }
        for(const [label,value] of r.showcase.profile||[])contains(value,id+' '+label);
        if(r.birthday)contains(r.birthday.split('-').map(Number).join(' 月 ')+' 日',id+' 生日');
        if(r.showcase.pendingAvatar){
          contains(r.showcase.pendingAvatar,id+' 缺圖註記');
          if(!document.querySelector('.hb-page .hb-dcov .mono') || r.avatar)errors.push(id+' 缺圖顯示');
          if(r.showcase.stillRef){
            const ref=active().querySelector('a.hb-story-read');
            if(!ref || ref.href!==r.showcase.stillRef.url || !ref.relList.contains('noreferrer') ||
              ref.target!=='_blank' || !ref.textContent.includes('第 '+r.showcase.stillRef.episode+' 集'))errors.push(id+' 官方劇照連結');
          }
        }
        if(world && c.worlds[0]!==world)errors.push(id+' 世界觀');
        const side=id.endsWith('aot_reiner')?'left':sides?.[id.slice(('off:official_'+key+'_').length)];
        const focal=focus?.[id.slice(('off:official_'+key+'_').length)];
        if(focal!=null){
          const portrait=document.querySelector('.hb-page img.fg');
          if(!portrait || !getComputedStyle(portrait).objectPosition.startsWith(focal+'%'))errors.push(id+' 劇照焦點');
        }
        if(side){
          const portrait=document.querySelector('.hb-page img.fg');
          if(!portrait || !portrait.src.endsWith(r.avatar) || !getComputedStyle(portrait).objectPosition.startsWith(side==='left'?'0%':'100%'))errors.push(id+' 取景');
          const before=S.viewOpt;
          S.viewOpt={id};
          const graph=document.createElement('template');
          graph.innerHTML=H.views.graph();
          S.viewOpt=before;
          const face=graph.content.querySelector('.nd.c image');
          if(!face || new URL(face.getAttribute('href'),document.baseURI).href!==portrait.src || face.getAttribute('preserveAspectRatio')!==(side==='left'?'xMinYMid':'xMaxYMid')+' slice')errors.push(id+' 關係圖取景 '+face?.outerHTML);
        }
        tab('persona');
        contains(r.tags.core[1],id+' 標籤');
        tab('rel');
        const people=[...active().querySelectorAll('[data-a="open"]')].map(b=>S.byId[b.dataset.id]);
        if(people.length!==r.circle.length || people.some(x=>x.workName!==c.workName || !r.circle.some(row=>row.name===x.name)))errors.push(id+' 關係');
        for(const old of people.filter(x=>related.includes(x.id))){
          H.openDetail(old.id);
          tab('rel');
          if(!active().querySelector('[data-a="open"][data-id="'+id+'"]'))errors.push(old.id+' 缺少反向關係 '+id);
        }
        H.openDetail(id);
        tab('talk');
        contains(r.showcase.selfIntro,id+' 自介');
        if(dialogues && (active().querySelectorAll('.hb-dialogue').length!==3 || !active().textContent.includes(r.showcase.dialogue[2][1])))errors.push(id+' 對話');
        tab('plot');
        if(active().textContent.includes('二創短篇') || active().querySelector('[data-v="story"]'))errors.push(id+' 短篇入口殘留');
        if(c.edition){
          const section=label=>[...active().querySelectorAll('h3')].find(el=>el.textContent===label)?.parentElement;
          const same=section(c.edition+' 同版角色'),other=section('系列其他版本');
          const peers=ids.filter(x=>x!==id && S.byId[x].edition===c.edition);
          const rest=ids.filter(x=>S.byId[x].edition!==c.edition);
          const valid=(box,list,version)=>{
            const cards=[...box.querySelectorAll('.hb-mini')];
            return cards.length===list.length && list.every(x=>cards.some(b=>b.dataset.id===x &&
              (!version || b.querySelector('.t small')?.textContent===S.byId[x].edition)));
          };
          if(!same || !valid(same,peers,false) || (!peers.length && !same.textContent.includes('只收錄')))errors.push(id+' 同版角色');
          if(rest.length && (!other || !valid(other,rest,true)))errors.push(id+' 系列其他版本');
        }
        tab('story');
        const control=active().querySelector('[data-a="spoil"][data-v="bg"]');
        if(!control.closest('.hb-spoil').classList.contains('on'))errors.push(id+' 預設劇透');
        if(c.edition && (active().querySelector('a') || active().textContent.includes(r.district) ||
            active().textContent.includes(r.background) || control.getBoundingClientRect().height<44))errors.push(id+' 時點或連結提前顯示');
        control.click();
        contains(c.background,id+' 原作背景');
        if(c.edition){
          contains('遊戲背景 · '+c.edition,id+' 版本標頭');
          contains(r.district,id+' 遊戲時點');
          const url=active().querySelector('a.hb-story-read')?.getAttribute('href');
          if(url!=='../roles/?work='+key+'&type=game&edition='+c.edition+'&read=story#'+c.rid)errors.push(id+' 原作背景網址');
          if(active().textContent.includes(r.opening) || active().textContent.includes(r.showcase.selfIntro))errors.push(id+' 示範台詞混入');
        }
        if(active().querySelector('[data-v="bg"]').closest('.hb-spoil').classList.contains('on'))errors.push(id+' 解鎖');
        if(r.showcase.chapter || active().querySelector('[data-v="chapter"]'))errors.push(id+' 短篇殘留');
        if(active().scrollWidth>active().clientWidth+1)errors.push(id+' 溢出');
      }
      S.list.shift(); delete S.byId[alias.id];
      // 移除刻意同名的測試卡後再拍照，讓相似角色來自實際目錄。
      H.openDetail(ids[0],'story');
      click('.hb-dpane [data-v="bg"]');
      const tabs=document.querySelector('.hb-page .hb-dtabs');
      if(tabs.scrollWidth>tabs.clientWidth+1)errors.push('角色分頁無法一次看完');
      return errors;
    },{ids:group.map(c=>'off:'+c.id),dialogues:spec.dialogues,world:spec.world,sides:spec.portraitSide,focus:spec.portraitFocus,key,related:Object.values(spec.related||{}).map(id=>'off:'+id)});
    ok(ui.length===0,'手機角色頁喜好、標籤、同作連結、背景與對話',ui);
    await hf.evaluate(()=>{document.querySelector('[data-v="bg"]').closest('.hb-blk').scrollIntoView();});
    await shot(p,'roles-'+key);
    const detailTabs=hf.locator('.hb-page .hb-dtabs');
    const visibility=await detailTabs.evaluate(tabs=>{
      const header=document.getElementById('hbphead').getBoundingClientRect();
      const block=document.querySelector('[data-v="bg"]').closest('.hb-blk').getBoundingClientRect();
      return tabs.getBoundingClientRect().top>=header.bottom-1 && block.top>=tabs.getBoundingClientRect().bottom-1;
    });
    ok(visibility,'資料頁抬頭、分頁與故事首行互不遮擋');
    if(group.some(c=>c.showcase.edition)){
      await hf.locator('#hbpscroll').evaluate(el=>{el.scrollTop=el.scrollHeight;});
      const plot=detailTabs.locator('[data-v=plot]');
      await plot.click();
      await shot(p,'versions-'+key);
      ok(await plot.evaluate(el=>el===document.activeElement &&
        Math.abs(el.closest('nav').getBoundingClientRect().top-document.getElementById('hbphead').getBoundingClientRect().bottom)<2 &&
        el.closest('nav').getBoundingClientRect().bottom<=document.querySelector('[role="tabpanel"]').getBoundingClientRect().top+1),
        '從長篇底部切換世界觀，焦點留在分頁，正文從頭顯示');
    }
    if(spec.dialogues || spec.portraitSide || spec.portraitFocus)for(const c of group.filter(c=>c.avatar)){
      await hf.evaluate(id=>window.YWHub.openDetail(id),'off:'+c.id);
      const fg=hf.locator('.hb-page .hb-dcov .fg');
      await fg.evaluate(img=>img.decode());
      await fg.screenshot({animations:'disabled',path:join(SHOTS,c.id+'.png')});
    }
    for(const c of group){
      const roleKey=c.id.slice(('official_'+key+'_').length);
      const protectedRole=spec.students?.includes(roleKey)||(c.age&&+c.age<18);
      const missing=spec.pending?.[roleKey];
      const imageOK=missing ? !c.avatar && c.showcase?.pendingAvatar===missing : await p.evaluate(async src=>{ const img=new Image(); img.src=src; await img.decode(); return img.naturalWidth>0; },c.avatar);
      const added=await api(p,'/api/officials/'+c.id+'/add',{body:{}});
      const d=added.body.character?.data;
      const profile=spec.profiles?.[roleKey];
      const creditOK=(label,name)=>!name || (c.showcase.profile.some(([k,v])=>k===label&&v===name) &&
        name.split('、').every(actor=>!d.systemExtra.includes(actor.split('（')[0])));
      if(profile)ok((d?.birthday||'')===(profile.birthday||'') && creditOK('日語配音',profile.cast) && creditOK('中文配音',profile.zhCast) &&
        (c.source.type!=='game'||(!d.systemExtra.includes('動畫人物資料') && c.tags.core.includes('遊戲版'))) &&
        creditOK('頭像來源',profile.portraitNote) &&
        (!profile.birthNote||d.systemExtra.includes(profile.birthNote)) && (!profile.height||d.systemExtra.includes(profile.height)),
        c.name+' 官方資料與配音分離');
      ok(imageOK&&(!spec.category||c.cat===spec.category)&&c.library&&c.fan&&c.tags.core.length>=4&&c.circle.length>0&&d?.opening===c.opening&&d?.systemExtra?.includes('防 OOC')&&!d.systemExtra.includes('日常短篇')&&(!protectedRole||d.schoolLock===true),c.name+(missing?' 缺圖標記':' 頭像')+'、標籤、關係、加入及設定',added.status);
    }
    for(const [i,row] of Object.values(spec.reviewed||{}).entries()){
      const useStill=i%2===0;
      const info=await hf.evaluate(async ({row,useStill})=>{
        const id='off:'+row.id,H=window.YWHub,r=H.S.raw[id];
        H.openDetail(id);
        const pane=()=>document.querySelector('.hb-page .hb-dpane');
        const tab=t=>document.querySelector('.hb-page [data-a="dtab"][data-v="'+t+'"]').click();
        const profile=!row.cast||pane().textContent.includes(row.cast);
        tab('talk');
        const intro=pane().textContent.includes(row.intro);
        const dialogue=pane().querySelectorAll('.hb-dialogue').length===3;
        tab('story');
        pane().querySelector('[data-v="bg"]').click();
        const story=pane().textContent.includes(r.background) && !pane().querySelector('[data-v="chapter"]');
        H.enter(id);
        const field=document.querySelector('.lb-avatar-pick');
        if(!field)return {profile,intro,story,dialogue,error:'沒有劇照選項'};
        const images=field.querySelectorAll('img');
        await Promise.all([...images].map(el=>el.decode()));
        const shown=(!row.stillNote||field.textContent.includes(row.stillNote)) && images.length===2 && images[0].src.endsWith(r.showcase.still) && images[1].src.endsWith(r.avatar);
        const checked=field.querySelector(':checked').value==='still';
        field.querySelector('[value="'+(useStill?'still':'original')+'"]').click();
        return {profile,intro,story,dialogue,shown,checked,fit:field.scrollWidth<=field.clientWidth+1,expected:useStill?r.showcase.still:r.avatar};
      },{row,useStill});
      ok(!info.error&&info.profile&&info.intro&&info.story&&info.dialogue&&info.shown&&info.checked&&info.fit,row.name+' 原卡試讀、雙頭像與預設選取',info);
      if(info.error)continue;
      await shot(p,'avatars-'+row.id);
      // 保留真實的加入請求，只略過跳轉到聊天頁，讓測試能連續選取不同角色。
      await hf.evaluate(()=>{window.WOS.go=()=>{};document.querySelector('[data-a="pre-go"]').click();});
      await hf.waitForFunction(id=>window.YWHub.S.byId['off:'+id].added && !document.querySelector('.lb-avatar-pick'),row.id,{timeout:12000});
      const reopen=await api(p,'/api/officials/'+row.id+'/add',{body:{useStill:!useStill}});
      const ch=reopen.body.character;
      ok(ch?.avatar===info.expected&&row.tags.every(tag=>ch.data.tags.core.includes(tag)),row.name+' 加入後保留'+(useStill?'劇照':'原圖')+'與標籤',ch?.avatar);
    }
    ok(!errs.length,'無頁面錯誤',errs);
    await ctx.close();return;
  }
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK + '/v1', apiKey: 'vec-test-dummy', model: 'vec-test', makeDefault: true } });
  ok(prov.status === 200, '接上測試用的假 AI（OpenAI 相容）', prov.status);
  const made = await api(p, '/api/characters', { body: { name: '小澄', data: { age: 24, persona: '溫柔的咖啡店店員，很會記得朋友說過的事。' } } });
  ok(made.status === 200 && made.body && made.body.character, '建立角色', made);
  const cid = made.body.character.id, conv = made.body.conversationId;

  if(process.env.DRAFT_ONLY){
    const settings = await page(p, 'Settings.dc.html');
    const row = settings.locator('[data-wos="localdraft"]');
    ok(await row.getAttribute('aria-pressed')==='false','本機草稿預設關閉');
    await respondDialog(p, () => row.evaluate(el => el.click()));
    ok(await row.getAttribute('aria-pressed')==='true','確認後開啟本機草稿');
    const results=await settings.evaluate(()=>{
      const direct=()=>WOS.draftStore('direct',300);
      const a=direct(), b=direct(), group=WOS.draftStore('group',2000);
      a.set('one','早安');
      const restored=b.get('one')==='早安'&&!b.get('two')&&!group.get('one');
      a.set('one','');
      b.set('one','晚上');
      const conflict=!direct().get('one')&&b.get('one')==='晚上';
      group.set('one','群組');
      const session=localStorage.yowen_session;
      localStorage.yowen_session=JSON.stringify({id:'other'});
      const isolated=!WOS.localDrafts()&&!group.get('one');
      localStorage.yowen_session=session;
      const original=Storage.prototype.setItem;
      try {
        Storage.prototype.setItem=function(){throw Error('quota')};
        a.set('two','保留');
      } finally { Storage.prototype.setItem=original; }
      return [restored, conflict, isolated, a.get('two')==='保留'&&!direct().get('two')];
    });
    results.forEach((r,i)=>ok(r,['重建草稿並隔離對話與類型','清空後舊編輯不覆寫','帳號隔離','寫入失敗保留記憶體文字'][i]));
    await respondDialog(p, () => row.evaluate(el => el.click()));
    ok(await settings.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith('yw.localDraft.'))),'關閉並移除本機草稿');
    ok(!errs.length,'無頁面錯誤',errs);
    await ctx.close(); return;
  }

  if(process.env.JOBS_ONLY){
    const report=await p.evaluate(async ([cid,conv])=>{
      const {scheduler:s,enqueue}=window.testJobs, ctx=s.ctx,db=ctx.db;
      s.stop();
      const now=ctx.now().getTime(), when=now-10000;
      const insert=(id,text,at,meta={})=>db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?)',id,conv,null,0,'user','text',text,JSON.stringify(meta),at);
      db.tx(()=>{
        insert('early','公園散步',when);
        insert('ignored','略過的字',when,{noMem:true});
        insert('recalled','撤回內容',when,{recalled:true});
        for(let i=1;i<=90;i++)insert('later'+i,'後續聊天',when+i);
      });
      const state=id=>db.get('SELECT * FROM jobs WHERE id=?',id);
      const job=name=>enqueue(ctx,name,when);
      const first=job('test_first'),cancelled=job('test_cancel'),later=job('test_delay'),retry=job('test_retry');
      const payload={conversationId:conv,characterId:cid,since:when-1,until:when};
      const memory=()=>enqueue(ctx,'memory_extract',when,payload,cid);
      const mid=memory(),duplicate=memory()===mid;
      const calls=[];
      s.handlers.test_first=async()=>{
        await Promise.resolve();
        db.run("UPDATE jobs SET status='cancelled' WHERE id IN (?,?)",first,cancelled);
        db.run('UPDATE jobs SET run_at=? WHERE id=?',now+600000,later);
      };
      s.handlers.test_delay=s.handlers.test_cancel=async()=>calls.push('unexpected');
      s.handlers.test_retry=async()=>{throw new Error('simulated failure')};
      ctx.llm.get=()=>({name:'mock'});
      const run=s.tick(), busy=await s.tick();
      await run;
      const summary=db.get('SELECT summary FROM threads WHERE conversation_id=?',conv)?.summary;
      const failed=state(retry);
      db.run('UPDATE jobs SET run_at=? WHERE id=?',when,retry);
      s.handlers.test_retry=async()=>calls.push('retry');
      await s.tick();
      return {duplicate,busy,calls,first:state(first).status,cancelled:state(cancelled).status,later:state(later).status,
        delayed:failed.status==='pending'&&failed.attempts===1&&failed.run_at>now,
        success:state(retry).status==='done'&&state(retry).last_error===null,summary,status:state(mid).status};
    },[cid,conv]);
    console.log(report);
    ok(report.duplicate && report.busy===0,'合併相同摘要，阻止重入');
    ok(report.first==='cancelled' && report.cancelled==='cancelled' && report.later==='pending' && report.calls.join()==='retry','取消及延期不被覆蓋');
    ok(report.delayed && report.success,'失敗排入重試，成功清除舊錯誤');
    ok(report.status==='done' && report.summary==='聊到：公園散步','90 則新訊息不擠掉指定摘要，排除撤回與不納入記憶內容');
    ok(!errs.length,'沒有頁面錯誤',errs);
    await ctx.close();return;
  }
  if(process.env.BUILD_QUEUE_ONLY){
    const ids=[cid];
    for(const name of ['小雨','小冬','小夏']){
      const r=await api(p,'/api/characters',{body:{name,data:{age:25}}});
      ids.push(r.body.character.id);
    }
    const report=await p.evaluate(async ([ids,conv])=>{
      const V=YWVecMem,db=V._app().db;
      V.setCfg({mode:'local'});
      db.tx(()=>{for(let i=0;i<320;i++) db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?)','batch_'+i,conv,null,0,'user','text','我們明天去植物園散步第'+i+'次','{}',Date.now()+i)});
      let runs=0,peak=0,clearing,done=false;
      const jobs=ids.map((id,i)=>V.rebuild(id,step=>{
        if(step.phase==='read')peak=Math.max(peak,++runs);
        if(step.phase==='done'){runs--;if(!i)done=true}
        if(!i && step.phase==='local' && !clearing){
          runs--;
          clearing=V.clear(id).then(()=>V.sync(id,true));
        }
      }));
      const shared=V.rebuild(ids[0])===jobs[0];
      const all=Promise.allSettled(jobs);
      V.setEnabled(ids[3],false);
      const states=(await all).map(r=>r.status);
      await clearing;
      await new Promise(r=>setTimeout(r,100));
      const after=(await V.count(ids[0])).msg;
      let deletion;
      const cancelled=await V.rebuild(ids[0],step=>{
        if(step.phase!=='local'||deletion)return;
        db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),'batch_319');
        deletion=V.forget('msg','batch_319');
      }).then(()=>false,()=>true);
      await deletion;
      const restored=await V.rebuild(ids[0]);
      return {shared,peak,states,after,done,cancelled,total:restored.msg,busy:ids.some(id=>V.building(id))};
    },[ids,conv]);
    console.log(report);
    ok(report.shared && report.peak===2,'同角色重用工作，跨角色最多兩個');
    ok(report.states.join(',')==='rejected,fulfilled,fulfilled,rejected','清除與停用取消，其他角色繼續');
    ok(!report.done && report.after===0,'清除後立即恢復同步也不重寫舊訊息');
    ok(report.cancelled && report.total===319 && !report.busy,'刪除單則中斷舊工作，再次重建只保留 319 則');
    ok(!errs.length,'沒有頁面錯誤',errs);
    await ctx.close();return;
  }
  if(process.env.PERF_PANEL_ONLY){
    const settings=await page(p,'Settings.dc.html');
    const show=async()=>{await settings.locator('[data-wos="perf"]').first().evaluate(b=>b.click());await p.waitForSelector('#yw-perf[open]',{timeout:4000})};
    await show();
    await p.click('#yw-perf button:first-of-type');
    await p.evaluate(async()=>{
      const db=YWVecMem._app().db;
      db.get("SELECT ? AS value","secret_perf");
      db.all("SELECT * FROM characters");
      db.run("UPDATE characters SET name=name WHERE id=?", "secret_perf");
      try {db.get("SELECT * FROM not_a_table_secret_perf")} catch {}
      await fetch('/os/chat-search.js?q=secret_perf');
    });
    await sleep(300);
    await show();
    await p.click('#yw-perf button:first-of-type');
    const output=await p.innerText('#yw-perf output');
    console.log(output);
    ok(['單筆','列表','寫入','外殼資源'].every(s=>new RegExp(s+' [1-9]').test(output)),'收集查詢與資源統計');
    ok(!output.includes('secret_perf')&&!output.includes('SELECT'),'輸出不含 SQL、參數或網址');
    ok(await p.evaluate(()=>!window.ywMeasureSQL),'停止時解除資料庫量測');
    await p.click('#yw-perf [data-clear]');
    ok((await p.innerText('#yw-perf output')).includes('尚無'),'清除結果');
    await p.click('#yw-perf button:first-of-type');
    await p.waitForFunction(()=>!window.ywMeasureSQL,null,{timeout:35000});
    await show();
    const auto=await p.innerText('#yw-perf output');
    ok(/量測時間 3[0-4]\./.test(auto),'30 秒自動停止',auto);
    ok(!errs.length,'無頁面錯誤',errs);
    await ctx.close();return;
  }
  if(process.env.SAME_TIME_ONLY){
    const at=Date.now()+60000;
    await p.evaluate(([conv,at])=>{
      const db=YWVecMem._app().db;
      db.tx(()=>{for(let i=1;i<=300;i++)db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?)','tied_'+i,conv,null,0,'user','text','第'+i+'則','{}',at)});
    },[conv,at]);
    const path='/api/conversations/'+conv+'/messages?limit=';
    let rows=(await api(p,path+60)).body;
    ok(rows[0].id==='tied_241' && rows.at(-1).id==='tied_300','首屏保留最新 60 則');
    const old=(await api(p,path+'41&before='+(at+1))).body;
    ok(old.every(m=>rows.some(r=>r.id===m.id)),'舊式多問一毫秒只拿到重複項');
    if(!process.env.SAME_TIME_BASELINE){
      for(let i=0;i<6;i++){
        const page=(await api(p,path+'40&before='+at+'&beforeId='+rows[0].id)).body;
        rows=page.concat(rows);
      }
      ok(rows.length===300 && rows.every((m,i)=>m.id==='tied_'+(i+1)),'七頁同毫秒訊息順序正確且無漏重');
      const earlier=(await api(p,path+'40&before='+at)).body;
      ok(earlier.every(m=>m.createdAt<at),'純日期查詢維持嚴格早於');
    }
    await ctx.close();return;
  }
  if (process.env.CHAR_CACHE_ONLY) {
    const path='/api/characters/'+encodeURIComponent(cid);
    const sample=await p.evaluate(async path=>{
      const db=YWVecMem._app().db;
      let queries=0;
      const orig=db.get;
      db.get=function(sql,...args){
        if(sql==='SELECT * FROM characters WHERE id = ?') queries++;
        return orig.call(this,sql,...args);
      };
      const start=performance.now();
      try{
        for(let i=0;i<20;i++){
          const ch=await (await fetch(path)).json();
          if(ch.name!=='小澄') throw Error('unexpected character');
        }
        return {queries,ms:performance.now()-start};
      } finally {db.get=orig}
    },path);
    console.log('character sample',sample);
    ok(sample.queries <= (process.env.CHAR_BASELINE ? 20 : 1),'20 次讀取的角色 SQL 次數',sample);
    if(!process.env.CHAR_BASELINE){
      const limits=await p.evaluate(async ([cid,path])=>{
        const db=YWVecMem._app().db, cache=db.raw.characterRows;
        const original=db.get('SELECT data FROM characters WHERE id=?',cid).data;
        db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({persona:'花'.repeat(65536)}),cid);
        const big=await (await fetch(path)).json();
        const skipped=!cache.has(cid);
        db.run('UPDATE characters SET data=? WHERE id=?',original,cid);
        await fetch(path);
        const restored=cache.has(cid);
        db.run('UPDATE characters SET name=name WHERE id=?',cid);
        return skipped && big.data.persona.length===65536 && restored && !cache.has(cid);
      },[cid,path]);
      ok(limits,'大型資料仍完整讀取但不常駐，一般列寫入即失效');
    }
    const changed=await api(p,path,{method:'PUT',body:{name:'新名字'}});
    ok(changed.status===200 && (await api(p,path)).body.name==='新名字','編輯後即時讀新資料',changed.status);
    const rollback=await p.evaluate(async ([cid,path])=>{
      const db=YWVecMem._app().db;
      db.raw.exec('BEGIN');
      try{
        db.run('UPDATE characters SET name=? WHERE id=?','暫時',cid);
        return (await (await fetch(path)).json()).name;
      }finally{db.raw.exec('ROLLBACK')}
    },[cid,path]);
    ok(rollback==='暫時' && (await api(p,path)).body.name==='新名字','回滾後不沿用未提交資料',rollback);
    await p.evaluate(cid=>YWVecMem._app().db.run('DELETE FROM characters WHERE id=?',cid),cid);
    ok((await api(p,path)).status===404,'刪除後不返回快取');
    ok(!errs.length,'沒有頁面錯誤',errs);
    await ctx.close();
    return;
  }
  if (process.env.SEARCH_LANG_ONLY) {
    const raw='餘溫 🌸 ｶﾞｯｺｳ 한글 ＡＢＣ <img> %_';
    await p.evaluate(([id,text])=>{
      window.YWVecMem._app().db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?)','m_search',id,null,0,'user','text',text,'{}',Date.now());
    },[conv,raw]);
    await sleep(550);
    for(const query of ['がっこう','ガッコウ','한글'.normalize('NFD'),'한글 abc','%_','餘溫 🌸','%x']){
      for(const kind of ['','&kind=text']){
        const r=await api(p,'/api/conversations/'+conv+'/search?q='+encodeURIComponent(query)+kind);
        ok(r.status===200 && Array.isArray(r.body) && r.body.some(m=>m.text===raw)===(query!=='%x'),'資料庫查詢 '+query+kind,r);
      }
    }
    const result=await p.evaluate(text=>{
      const field=document.createElement('input'),view=document.createElement('div');
      document.body.append(field,view);
      let count=0;
      WarmthSearch.bind(field,()=>count++);
      field.dispatchEvent(new CompositionEvent('compositionstart'));
      const enter=()=>field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true}));
      const ime=enter();
      field.dispatchEvent(new CompositionEvent('compositionend'));
      const confirm=enter();
      view.innerHTML=WarmthSearch.mark(text,'がっこう 한글 abc',s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;'));
      return [count,ime,confirm,view.textContent,view.querySelector('mark')?.textContent,!!view.querySelector('img')];
    },raw);
    ok(JSON.stringify(result)===JSON.stringify([1,true,false,raw,'ｶﾞｯｺｳ 한글 ＡＢＣ',false]),'組字不送出，標亮保留原字與跳脫',result);
    ok(!errs.length,'沒有頁面錯誤',errs);
    await ctx.close();
    return;
  }
  if(process.env.EVENT_REPLY_ONLY){
    p.setDefaultTimeout(7000);
    const actor=await api(p,'/api/characters',{body:{name:'小星',data:{age:25,occupation:'太空站觀測員'}}});
    const id=actor.body.character.id;
    const counts=()=>p.evaluate(()=>['messages','memories'].map(t=>YWVecMem._app().db.get('SELECT COUNT(*) n FROM '+t).n));
    const before=await counts(), calls=LLM.calls.length;
    const frame=await page(p,'Favorites.html');
    await frame.click('#ar-open');
    await frame.click('#event-open');
    await frame.click('#events [data-add]');
    await frame.fill('#events [name=title]','星燈日');
    await frame.selectOption('#events [name=kind]','城市節日');
    await frame.click('#event-reply summary');
    const who=frame.locator('[name=replyCharacter]'), world=frame.locator('[name=replyWorld]');
    const result=frame.locator('#event-reply [role=status]');
    await who.selectOption(id);
    ok(/小星.*科幻未來.*推測/.test(await result.innerText()) && (await result.innerText()).includes('星燈日'),'角色庫世界觀推測連動活動');
    await world.selectOption('ancient');
    ok((await result.innerText()).includes('花燈'),'可手選古風回應');
    await frame.click('#events [type=submit]');
    await frame.click('#event-list button');
    await result.filter({hasText:'花燈'}).waitFor();
    ok(await who.inputValue()===id && await world.inputValue()==='ancient','重開活動保留角色與世界選擇');
    await who.selectOption('');
    await frame.click('#events [type=submit]');
    const event=await frame.evaluate(()=>JSON.parse(localStorage.getItem('warmth.archive.events.v1')).events[0]);
    ok(event.reply===null && !event.gift,'無須禮物且可取消連動');
    ok(JSON.stringify(before)===JSON.stringify(await counts()) && calls===LLM.calls.length,'未增加訊息、記憶或模型請求');
    ok(!errs.length,'沒有頁面錯誤',errs);
    await ctx.close();
    return;
  }
  // 兩個月前的舊對話＋十天前的一堆閒聊（把舊對話擠出最近的對話視窗）
  const seeded = await p.evaluate(([cid, conv]) => {
    const app = window.YWVecMem._app(), db = app.db, now = Date.now(), DAY = 864e5, ids = {};
    const put = (id, sender, text, at) => { db.run('INSERT INTO messages(id, conversation_id, turn_id, variant, sender, kind, content, meta, created_at) VALUES(?,?,?,?,?,?,?,?,?)', id, conv, null, 0, sender, 'text', text, '{}', at); ids[id] = text; };
    put('m_vt_cat1', 'user', '我家的貓咪麻糬最近都不太吃飯，好擔心', now - 60 * DAY);
    put('m_vt_cat2', cid, '要不要先帶牠去給獸醫看看？我陪你一起想辦法', now - 60 * DAY + 6e4);
    put('m_vt_job', 'user', '我今天加班到十點，老闆一直改需求', now - 45 * DAY);
    put('m_vt_pw', 'user', '我的密碼是 hunter2abc 不要跟別人說', now - 44 * DAY);
    const filler = ['今天天氣不錯', '你今天在幹嘛呀', '我在追一部新的韓劇', '晚餐吃了牛肉麵', '剛剛去散步回來', '這週末想去看展覽', '你喜歡什麼顏色', '我昨天買了新耳機', '捷運上好多人', '今天的雲很好看'];
    for (let i = 0; i < 70; i++) put('m_vt_f' + i, i % 2 ? cid : 'user', filler[i % filler.length] + '（' + i + '）', now - 10 * DAY + i * 6e4);
    return Object.keys(ids).length;
  }, [cid, conv]);
  ok(seeded === 74, '塞了舊對話（兩個月前的貓咪、加班、一句有密碼的話）和 70 則閒聊', seeded);
  if (process.env.ARCHIVE_DELETE_ONLY) {
    p.setDefaultTimeout(6500);
    const saved=()=>p.evaluate(()=>WarmthFavorites.list());
    await p.evaluate(()=>{
      for (const id of ['m_vt_cat1','m_vt_cat2','m_vt_f69','m_vt_f68']) {
        const x=WarmthFavorites.add({messageId:id,text:id,charName:'測試'});
        if (id==='m_vt_f69') WarmthFavorites.organize(x.id,{onDelete:'remove'});
      }
      WarmthFavorites.add({text:'沒有來源編號'});
    });
    const fr=await page(p,'Favorites.html');
    await fr.click('#ar-open');
    const row=fr.locator('#ar-list article').filter({hasText:'m_vt_cat1'});
    await row.getByText('整理').click();
    await row.locator('[name=onDelete]').selectOption('remove');
    await respondDialog(p, () => row.locator('[type=submit]').click(), false);
    ok(!(await saved()).find(x=>x.messageId==='m_vt_cat1').onDelete,'取消不更改原設定');
    await respondDialog(p, () => row.locator('[type=submit]').click());
    ok((await saved()).find(x=>x.messageId==='m_vt_cat1').onDelete==='remove','確認同步刪除');
    await p.evaluate(()=>YWVecMem._app().bus.publish({type:'messages_removed',ids:['m_vt_cat1']}));
    ok((await saved()).length===5,'沒有刪除標記的通知不影響珍藏');
    await api(p,'/api/messages/m_vt_cat1',{method:'DELETE'});
    await row.waitFor({state:'detached'});
    ok((await saved()).length===4,'單筆刪除同步更新已開啟的珍藏頁');
    await api(p,'/api/messages/m_vt_cat2',{method:'DELETE'});
    await fr.getByText(/原訊息已刪除/).first().waitFor();
    ok((await saved()).find(x=>x.messageId==='m_vt_cat2').sourceDeleted,'保留私人快照並標示');
    await api(p,'/api/messages/m_vt_f67/rollback',{body:{}});
    const rows=await saved();
    ok(rows.length===3 && rows.some(x=>x.messageId==='m_vt_f68' && x.sourceDeleted) && rows.some(x=>!x.messageId && !x.sourceDeleted),'回溯依各筆設定處理且保留舊收藏');
    const other=await api(p,'/api/characters',{body:{name:'晴',data:{age:24}}});
    const group=await api(p,'/api/conversations',{body:{title:'讀書群',members:[cid,other.body.character.id]}});
    const gid=group.body.id;
    await p.evaluate(gid=>{
      const db=YWVecMem._app().db;
      db.run("INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,NULL,0,'user','text',?,'{}',?)",'m_group_archive',gid,'集合',Date.now());
      const item=WarmthFavorites.add({messageId:'m_group_archive',text:'集合'});
      WarmthFavorites.organize(item.id,{onDelete:'remove'});
      const run=db.run;
      db.run=function(sql,...args){
        if(sql==='DELETE FROM conversations WHERE id = ?' && args[0]===gid){
          db.run=run;
          throw Error('模擬群聊刪除失敗');
        }
        return run.call(this,sql,...args);
      };
    },gid);
    const del=()=>api(p,'/api/conversations/'+gid,{method:'DELETE'});
    const failed=await del();
    ok(failed.status>=400 && (await saved()).length===4 && (await api(p,'/api/messages/m_group_archive')).status===200,'群聊刪除失敗保留原文與收藏');
    ok((await del()).status===200 && (await saved()).length===3,'整段群聊刪除完成後才同步');
    ok(!errs.length,'沒有頁面錯誤',errs);
    await ctx.close();
    return;
  }
  const mem = await api(p, '/api/characters/' + cid + '/memories', { body: { kind: 'event', content: '對方下個月要考期末考', importance: 4 } });
  ok(mem.status === 200 && mem.body && mem.body.id, '記憶館有一條記憶（期末考）', mem.status);

  console.log('\n記憶館 → 記憶管理 → 向量記憶（你的 AI 的 /embeddings 回 404，要自動改用本機）');
  await p.evaluate((cid) => sessionStorage.setItem('warmth.memory.char', cid), cid);
  const fr = await page(p, 'Memory.html');
  await fr.waitForFunction(() => window.MM && window.MM.S && window.MM.S.ch, null, { timeout: 15000 });
  await fr.evaluate(() => window.MM.go('gallery', false));
  const exhibit = fr.locator('.mm-ex[data-id="' + mem.body.id + '"]').first();
  await exhibit.waitFor({ timeout: 8000 });
  const menu = fr.locator('.warmth-context');
  await exhibit.press('Shift+F10');
  await menu.getByText('本機鎖定').click();
  await exhibit.dispatchEvent('contextmenu');
  ok(await menu.locator('[aria-disabled=true]').filter({hasText:'請先解鎖'}).count() === 2, '本機鎖定阻擋修改與刪除');
  await menu.getByText('查看來源').click();
  await fr.locator('#mdet .mm-quote').first().waitFor({timeout:5000});
  await fr.locator('#mdet [data-m="edit"]').click();
  ok(await fr.locator('#mdet').isVisible() && !await fr.locator('#me-ct').count(), '來源詳情同樣禁止修改鎖定記憶');
  await fr.locator('#mdet [data-m="lock"]').click();
  await fr.locator('#mdet').waitFor({state:'detached'});
  await exhibit.dispatchEvent('contextmenu');
  const question = await respondDialog(p, () => menu.getByText('刪除').click(), false);
  ok(question.includes('永久刪除') && await exhibit.isVisible(), '取消永久刪除保留記憶');
  await exhibit.dispatchEvent('contextmenu');
  await menu.getByText('修改').click();
  ok(await fr.inputValue('#me-ct') === '對方下個月要考期末考', '解鎖後開啟正確記憶');
  await fr.locator('.mm-sfoot [data-m="close"]').click();
  if (process.env.MEMORY_MENU_ONLY) { ok(errs.length === 0, "記憶選單沒有程式錯誤", errs); await ctx.close(); return; }
  await fr.evaluate(() => window.MM.go('control', false)); await sleep(800);
  await fr.waitForSelector('#mvec', { timeout: 8000 });
  ok(await fr.evaluate(() => window.YWVecMem === window.top.YWVecMem), '記憶館用的是外殼那一份（同一個索引）');
  ok(/憑意思想起舊事/.test(await fr.innerText('#mvec')), '「向量記憶」區有開關');
  await fr.evaluate(() => document.getElementById('mvec').scrollIntoView({ block: 'start' }));
  await fr.waitForFunction(() => !/計算中/.test(document.getElementById('mv-count').textContent), null, { timeout: 15000 });
  const before = await fr.innerText('#mv-count');
  const originalMems = ((await api(p, '/api/characters/' + cid + '/memories')).body.memories || []).filter((m) => !m.retracted && m.kind !== 'dream' && m.state !== '待你同意');
  const memN = originalMems.length;
  const linked = originalMems.filter(m=>m.sourceMessageId==='m_vt_cat1');
  ok(linked.length===1 && linked[0].kind==='milestone', '初遇紀念卡連到首句原文');
  ok(new RegExp('記憶 ' + memN + '、').test(before) && /還有 73 則舊訊息沒建索引/.test(before), '一打開就把記憶條目（' + memN + ' 條）收進索引；73 則舊對話還沒建、有提示', before);
  await fr.evaluate(() => { const v = document.getElementById('mview'); if (v) v.scrollTop = Math.max(0, v.scrollTop - 120); });
  await shot(p, 'vec-panel-before');
  await fr.click('[data-vm="rebuild"]');
  await fr.waitForSelector('#mv-prog:not([hidden])', { timeout: 5000 });
  ok(true, '按「重建索引」出現進度條');
  await fr.waitForFunction(() => /完成/.test((document.getElementById('mv-ptx') || {}).textContent || '') || !!document.querySelector('[data-vm="rebuild"]:not([disabled])') && /對話 [1-9]/.test(document.getElementById('mv-count').textContent), null, { timeout: 30000 });
  await sleep(600);
  await shot(p, 'vec-rebuilt');
  const after = await fr.innerText('#mv-count');
  const cnt = await p.evaluate((cid) => window.YWVecMem.count(cid), cid);
  ok(cnt.msg === 73 && cnt.mem === memN, '重建後：73 則對話（有密碼那句不收）＋' + memN + ' 條記憶', cnt);
  ok(!/沒建索引/.test(after), '畫面上的筆數更新了、沒有「沒建索引」', after);
  ok(/本機/.test(await fr.innerText('#mv-src')), '你的 AI 沒有 /embeddings：來源寫「本機」', await fr.innerText('#mv-src'));
  ok(LLM.emb >= 1, '有先試過你的 AI 的 /embeddings（回 404 之後就不再每次去撞）', LLM.emb);
  const pw = await p.evaluate((cid) => window.YWVecMem.search(cid, '密碼是多少', { limit: 5 }), cid);
  ok(!pw.some((h) => /hunter2/.test(h.text)), '看起來有密碼的訊息不會被找回來');

  console.log('\n試搜：字不同、意思相近');
  await fr.fill('#mv-q', '你的喵星人還好嗎');
  await fr.click('[data-vm="try"]');
  await fr.waitForSelector('#mv-res .mv-hit', { timeout: 8000 });
  const res = await fr.innerText('#mv-res');
  ok(/麻糬/.test(res.split('\n').slice(0, 4).join('\n')), '搜「喵星人」：最前面就是「貓咪麻糬」那段', res.slice(0, 200));
  ok(!/期末考|加班/.test(res), '不會扯到期末考、加班', res.slice(0, 300));
  ok(/本機/.test(res), '結果標明是用本機向量找到的');
  await fr.evaluate(() => document.getElementById('mv-res').scrollIntoView({ block: 'center' }));
  await shot(p, 'vec-try-search');
  await fr.fill('#mv-q', '要考試了好緊張');
  await fr.click('[data-vm="try"]'); await sleep(800);
  ok(/期末考/.test(await fr.innerText('#mv-res')), '搜「要考試了」：找到記憶裡的「期末考」');

  console.log('\n聊天：系統提示裡真的有想起的舊事');
  LLM.calls.length = 0;
  await api(p,'/api/conversations/'+conv,{method:'PUT',body:{settings:{fictionScene:'紫藤車站'}}});
  const sent = await api(p, '/api/conversations/' + conv + '/messages', { body: { text: '欸你覺得我的喵星人是不是太挑食了' } });
  ok(sent.status === 200, '傳出一句話', sent.status);
  for (let i = 0; i < 120 && !promptsWith(/小澄/).length; i++) await sleep(250);
  const chat = promptsWith(/小澄/).filter((c) => /喵星人/.test(c.sys) || /舊事/.test(c.sys))[0] || promptsWith(/小澄/)[0];
  ok(!!chat, '送出了聊天的系統提示', LLM.calls.length);
  ok(chat?.scene && !chat.sys.includes('紫藤車站'),'虛構場景只進入使用者層背景');
  await api(p,'/api/conversations/'+conv,{method:'PUT',body:{settings:{fictionScene:''}}});
  const sys = chat ? chat.sys : '';
  const tail = (sys.split('【隱約想起的舊事】')[1] || '').split('\n'), block = tail.slice(1).filter((l, i, a) => a.slice(0, i + 1).every((x) => /^- /.test(x))).join('\n');
  ok(/【隱約想起的舊事】/.test(sys), '系統提示裡有「隱約想起的舊事」這一段');
  ok(/麻糬/.test(block) && /獸醫/.test(block), '這一段裡有兩個月前的貓咪麻糬（連 TA 當時的回覆）', block.slice(0, 300));
  ok(!/加班|期末考/.test(block), '不相干的舊事沒有塞進來', block.slice(0, 300));
  ok(block.length < 700, '有字數上限（' + block.length + ' 字）');
  ok((block.match(/麻糬/g) || []).length === 1, '一問一答兩句都找到時只寫一行（去重）', block);
  console.log('    （送給 AI 的那一段）\n    ' + block.replace(/\n/g, '\n    '));
  await sleep(2500);
  const cnt2 = await p.evaluate((cid) => window.YWVecMem.count(cid), cid);
  ok(cnt2.msg >= 74, '新傳的訊息（和 TA 的回覆）自動進了索引', cnt2);
  const last = await p.evaluate((cid) => window.YWVecMem.lastNote(cid), cid);
  ok(last && last.lines && last.lines.some((l) => /麻糬/.test(l)), '記得「上一句聊天時想起了什麼」（記憶館會顯示）', last);

  console.log('\n「餘溫記憶」MCP：memory.search 優先用向量');
  const ms = await p.evaluate(([cid]) => window.WMCP.MEM.run('memory.search', { query: '你的寵物' }, cid).catch((e) => ({ err: String(e.message) })), [cid]);
  ok(ms && ms.ok && ms.structured && ms.structured.semantic, 'memory.search 走向量搜尋', ms);
  ok(ms && /麻糬/.test(ms.text || ''), 'memory.search「你的寵物」帶出很久以前聊過的麻糬', ms && ms.text);
  const ms2 = await p.evaluate(([cid]) => window.WMCP.MEM.run('memory.search', { query: '考試' }, cid), [cid]);
  ok(/期末考/.test(ms2.text || ''), 'memory.search「考試」找到記憶條目', ms2.text);

  console.log('\n私聊與群聊的記憶隔離');
  const other = await api(p, '/api/characters', { body: { name: '小晴', data: { age: 23 } } });
  // Old feedback has no conversation id. It can include a direct quote and
  // a personal note. Keep the record readable without sending either field.
  await p.evaluate(cid=>YWVecMem._app().db.run(
    "INSERT INTO rules(id,character_id,source,content,created_at) VALUES('old_private',?,'ooc',?,?)",
    cid,'說「舊版私下原句」時不像本人；舊版私下補充',Date.now()),cid);
  // Both creation paths should respect the private/group boundary. Wait for
  // the actual generation queue, including any deferred or repeated speaker.
  const groupBody = { title: '讀書群', members: [cid, other.body.character.id] };
  async function groupIdle(id) {
    for (let i = 0; i < 100; i++) {
      const state = await api(p, '/api/generation?conversationId=' + encodeURIComponent(id));
      if (state.status === 200 && state.body?.active === 0) return;
      await sleep(100);
    }
    throw Error('群聊等待逾時');
  }
  LLM.calls.length = 0;
  const group = await api(p, '/api/conversations', { body: groupBody });
  const gid = group.body.id;
  ok(!!gid, '建立測試群聊', group.status);
  const groupCalls = () => LLM.calls.filter(c => Array.isArray(c.groupMatches));
  async function waitForGroup() {
    for (let i = 0; i < 60 && !groupCalls().length; i++) await sleep(150);
    return groupCalls();
  }
  await groupIdle(gid);
  const notices = (await api(p, '/api/conversations/' + gid + '/messages')).body;
  ok(notices?.length === 1 && notices[0].sender === 'system' && LLM.calls.length === 0,
    '預設建群只有系統通知，沒有模型請求', {calls:LLM.calls.length});
  const ticket = { owner:await p.evaluate(() => JSON.parse(localStorage.yowen_session).id), operationId:'vec_' + crypto.randomUUID() };
  const create = () => api(p, '/api/core/groups/create', { body: { ...groupBody, ...ticket, opening:cid } });
  const invited = await create();
  const again = await create();
  ok(invited.status === 200 && !!invited.body.id && invited.body.id !== gid &&
    again.body?.id === invited.body.id && again.body.duplicate === true,
    '指定角色開場，重送建立請求沿用同一群聊', [invited.status,again.status]);
  await groupIdle(invited.body.id);
  const greeting = groupCalls();
  ok(greeting.length === 1 && LLM.calls.length === 1 && !greeting[0].groupMatches.length &&
    !greeting[0].privateHint, '建群開場白不讀取私聊記憶', {calls:LLM.calls.length,group:greeting.length});
  ok(greeting.length === 1 && !greeting[0].oldFeedback, '開場不附上未註明對話的舊版「不像 TA」原句及補充');
  await p.evaluate(gid=>YWVecMem._app().db.run(
    "INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,NULL,0,'user','text',?,'{}',?)",
    'm_group_public',gid,'白塔集合',Date.now()-1000),gid);
  await api(p, '/api/conversations/' + gid, { method: 'PUT', body: { settings: { sharedMemory: true,
    groupMemory: [{text:'讀書群集合地點在白塔',src:'message',mid:'m_group_public'}, {text:'舊地點在紅塔',archived:true},
      {src:'message',mid:'m_vt_cat1',text:'我家的貓咪麻糬'},
      {src:'message',mid:'missing',text:'舊地點在紅塔'},
      {private:true,text:'對方下個月要考期末考'}] } } });
  const testGroup = async (shared) => {
    LLM.calls.length = 0;
    await api(p, '/api/conversations/' + gid + '/messages', { body: { text: '期末考和集合地點還記得嗎？' } });
    await waitForGroup();
    await groupIdle(gid);
    const calls = groupCalls();
    ok(calls.length > 0 && calls.every(c=>!c.oldFeedback), '群聊不帶入未註明對話的舊版回饋（共享' + (shared?'開':'關') + '）');
    const matches=calls.flatMap(c=>c.groupMatches);
    ok(calls.length>0 && calls.every(c=>c.groupMatches.length===Number(shared) &&
      (!shared || c.groupMatches[0]==='讀書群集合地點在白塔')),
      shared?'完整群聊請求只含指定公開記憶':'關閉共享後完整群聊請求不含記憶',{calls:calls.length,matches});
    return promptsWith(/讀書群/).map(c=>c.sys).join('\n');
  };
  const groupPrompt = await testGroup(true);
  ok(groupPrompt.includes('白塔') && !/紅塔|期末考|麻糬/.test(groupPrompt), '群組只收到本群公開的記憶，沒有私聊或已封存內容', {matches:groupPrompt.match(/.{0,20}(白塔|紅塔|期末考|麻糬).{0,20}/g)});
  await api(p, '/api/conversations/' + gid, { method:'PUT', body:{settings:{sharedMemory:false}} });
  const offPrompt = await testGroup(false);
  ok(!!offPrompt && !/白塔|紅塔|期末考|麻糬/.test(offPrompt), '關閉共享後不附加記憶', offPrompt.slice(-240));
  const groupNote = await p.evaluate(([cid,gid])=>YWVecMem.note(YWVecMem._app(),{id:cid},{type:'group',id:gid},[{sender:'user',content:'貓咪生病去看獸醫'}]),[cid,gid]);
  ok(groupNote === '', '群聊不會叫用私聊的向量回憶');
  console.log('\n刪除連動');
  await api(p, '/api/messages/m_vt_cat1', { method: 'DELETE' });
  await sleep(500);
  ok(!await p.evaluate(cid=>YWVecMem.lastNote(cid),cid), '刪除來源後清除上一輪的引用預覽');
  const afterDel = await p.evaluate((cid) => window.YWVecMem.search(cid, '你的喵星人還好嗎', { limit: 6 }), cid);
  ok(!afterDel.some((h) => h.id === 'm_vt_cat1'), '刪掉那則訊息：索引跟著刪，搜不到了', afterDel.map((h) => h.id));
  const listMcp=()=>p.evaluate(cid=>WMCP.MEM.run('memory.list',{},cid),cid);
  const stillSaved=(await api(p,'/api/characters/'+cid+'/memories')).body.memories;
  ok(stillSaved.some(x=>x.id===linked[0]?.id), '使用者仍可在記憶館管理原紀念卡');
  const eligible=await listMcp();
  ok(!/麻糬/.test(eligible.text) && /期末考/.test(eligible.text), 'MCP 排除已刪除來源，保留獨立記憶',eligible.text);
  const beforeHard=await p.evaluate(cid=>YWVecMem.count(cid),cid);
  ok(beforeHard.mem===memN-linked.length, '原文刪除後，衍生紀念卡已從索引移除',beforeHard);
  await api(p, '/api/memories/' + mem.body.id + '?hard=1', { method: 'DELETE' });
  await sleep(300);
  const cnt3 = await p.evaluate((cid) => window.YWVecMem.count(cid), cid);
  ok(cnt3.mem === beforeHard.mem - 1 && cnt3.mem === 0, '刪掉記憶：索引裡的那一條也刪了', cnt3);
  const idbN = await p.evaluate((cid) => new Promise((ok2) => { const r = indexedDB.open('warmth-vecmem'); r.onsuccess = () => { const q = r.result.transaction('v').objectStore('v').index('cid').getAll(cid); q.onsuccess = () => ok2(q.result.map((x) => x.id)); }; }), cid);
  ok(!idbN.includes('m_vt_cat1') && !idbN.includes(mem.body.id) && !linked.some(m=>idbN.includes(m.id)), '存在 IndexedDB 裡的也真的刪了（不只是畫面上）');

  console.log('\n換成你的 AI 的 /embeddings 能用');
  LLM.embMode = 'ok';
  await p.evaluate(() => { localStorage.removeItem('warmth.vec.bad'); });
  await fr.evaluate(() => window.MM.render()); await sleep(800);
  await fr.evaluate(() => document.getElementById('mvec').scrollIntoView({ block: 'start' }));
  ok(/你的 AI/.test(await fr.innerText('#mv-src')), '來源改寫成「你的 AI」', await fr.innerText('#mv-src'));
  await fr.click('[data-vm="rebuild"]');
  await fr.waitForFunction(() => /有你的 AI 的向量/.test(document.getElementById('mv-count').textContent), null, { timeout: 30000 });
  await shot(p, 'vec-api-rebuilt');
  const apiHits = await p.evaluate((cid) => window.YWVecMem.search(cid, '貓咪生病要不要去看獸醫', { limit: 5 }), cid);
  ok(apiHits[0]?.via==='api' && apiHits.some(h=>h.id==='m_vt_cat2' && h.via==='api' && /獸醫/.test(h.text)), '向量搜尋可找到保留的獸醫回覆', apiHits);
  ok(!apiHits.some(h=>/麻糬/.test(h.text)), '向量重建後也不會讀出已刪除來源的紀念卡');
  const exact = await p.evaluate(cid=>YWVecMem.search(cid,'要不要先帶牠去給獸醫看看？我陪你一起想辦法',{limit:5}),cid);
  ok(exact[0]?.id==='m_vt_cat2' && exact[0].via==='api', '精確搜尋的第一條就是保留的原文',exact);
  await p.evaluate(() => window.YWVecMem.setCfg({ mode: 'local' }));
  const locHits = await p.evaluate((cid) => window.YWVecMem.search(cid, '貓咪生病要不要去看獸醫', { limit: 5 }), cid);
  ok(locHits.length && locHits.every((h) => h.via === 'local'), '選「只用本機」：不連你的 AI，照樣找得到', locHits.slice(0, 2));
  await p.evaluate(() => window.YWVecMem.setCfg({ mode: 'auto' }));

  console.log('\n開關與清除');
  await fr.evaluate(() => window.MM.render()); await sleep(600);
  await fr.click('[data-vm="on"]'); await sleep(400);
  ok(!(await p.evaluate((cid) => window.YWVecMem.enabled(cid), cid)), '關掉開關');
  LLM.calls.length = 0;
  await api(p, '/api/conversations/' + conv + '/messages', { body: { text: '喵星人今天有乖乖吃飯' } });
  for (let i = 0; i < 120 && !promptsWith(/小澄/).length; i++) await sleep(250);
  ok(promptsWith(/小澄/).length && !promptsWith(/【隱約想起的舊事】/).length, '關掉之後，聊天不再塞想起的舊事');
  await fr.evaluate(() => window.MM.render()); await sleep(500);
  await fr.click('[data-vm="on"]'); await sleep(300);
  await respondDialog(p, () => fr.click('[data-vm="clear"]')); await sleep(1200);
  const cnt4 = await p.evaluate((cid) => window.YWVecMem.count(cid), cid);
  ok(cnt4.total === 0, '按「清除」：這位角色的索引清空', cnt4);
  await fr.evaluate(() => document.getElementById('mvec').scrollIntoView({ block: 'start' }));
  await shot(p, 'vec-cleared');

  // 刪角色：索引一起刪
  await fr.click('[data-vm="rebuild"]');
  await fr.waitForFunction(() => /對話 [1-9]/.test(document.getElementById('mv-count').textContent), null, { timeout: 30000 });
  console.log('\n切換對話與延遲回應');
  const settings = await page(p, 'Settings.dc.html');
  const toggle = settings.locator('[data-wos="sendkey"]');
  await toggle.evaluate(el=>el.click());
  ok(await toggle.getAttribute('aria-pressed')==='true','設定切換組合鍵送出');
  const dm = await page(p, 'Main.dc.html');
  await dm.waitForFunction(()=>Object.keys(WOS.instance()?.__live?.convOf || {}).length >= 2);
  const direct = await dm.evaluate(() => {
    const i = WOS.instance(), [a,b] = Object.keys(i.__live.convOf);
    i.openChat(a);
    i.setState({draft:'下午見'});
    i.openChat(b);
    const empty = i.state.draft;
    i.setState({draft:'明天見'});
    i.openChat(a);
    const back = i.state.draft;
    i.setState({draft:''});
    i.openChat(b);
    const kept = i.state.draft;
    i.openChat(a);
    return [empty, back, kept, i.state.draft];
  });
  ok(direct.join('|') === '|下午見|明天見|', '切換私聊各自保留草稿、清空後不再恢復', direct);
  const draft = dm.locator('#draft');
  await draft.fill('測試');
  await draft.press('End');
  await draft.press('Enter');
  ok(await draft.inputValue()==='測試\n','組合鍵模式 Enter 換行');
  const sends=await dm.evaluate(()=>{
    const i=WOS.instance(), saved=i.send, box=document.querySelector('#draft');
    let count=0;
    i.send=()=>count++;
    try {
      for(const opts of [{ctrlKey:true},{metaKey:true},{ctrlKey:true,isComposing:true}])
        box.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,...opts}));
      return count;
    } finally { i.send=saved; }
  });
  ok(sends===2,'Ctrl 和 Command 各送出一次，組字不送出',sends);
  await dm.evaluate(()=>localStorage.removeItem('warmth.chat.sendKey'));
  await draft.fill('明天');
  await draft.dispatchEvent('keydown', {key:'Enter',keyCode:229,bubbles:true,cancelable:true});
  ok(await draft.inputValue()==='明天','輸入法確認候選字時保留私聊草稿');
  for (const word of ['明天','明日','내일']) {
    await draft.fill(word);
    const flags=await draft.evaluate(box=>{
      const key=()=>box.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      box.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      const native=key();
      box.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:box.value}));
      const trailing=key();
      box.dispatchEvent(new KeyboardEvent('keyup',{key:'Enter',bubbles:true}));
      return native && !trailing;
    });
    ok(flags && await draft.inputValue()===word,'組字中與結束時 Enter 不送出 '+word);
  }
  await draft.fill('明天');
  await draft.press('End');
  await draft.press('Shift+Enter');
  ok(await draft.inputValue()==='明天\n','私聊 Shift+Enter 保留換行');
  await draft.fill('');

  const papers={campus:'rgb(255, 254, 248)',y2k:'rgb(253, 249, 255)',metro:'rgb(243, 251, 248)',letter:'rgb(255, 250, 236)',velvet:'rgb(253, 244, 225)',trial:'rgb(255, 251, 238)',film:'rgb(255, 252, 245)'};
  // 輸入列用各款自己的頂欄材質：實色，或畫在 background-image 的漸層（這時底色是透明的）
  const bars={campus:'rgb(255, 254, 248)',y2k:'rgb(244, 238, 255)',metro:'rgb(16, 61, 75)',letter:'rgb(251, 242, 220)',velvet:'gradient',trial:'rgb(29, 30, 58)',film:'rgb(32, 41, 42)'};
  for (const code of [...Object.keys(papers),'']) {
    await draft.fill('/');
    await dm.locator('#yw-theme-picker').evaluate(el=>el.click(),null,{timeout:4000});
    await dm.locator('#ct-picker [data-theme="'+code+'"]').evaluate(el=>el.click());
    await dm.waitForFunction(c=>document.querySelector('.cr-room').classList.contains(c?'ct-'+c:'ct-active')===!!c,code,{timeout:4000});
    const visual=await dm.evaluate(()=>{
      const room=document.querySelector('.cr-room'), style=getComputedStyle(room.querySelector('.cr-inbar'));
      const i=WOS.instance(), other=Object.keys(i.__live.charOf).find(k=>k!==i.state.who);
      return [/gradient/.test(style.backgroundImage) && style.backgroundColor==='rgba(0, 0, 0, 0)' ? 'gradient' : style.backgroundColor,style.color,YWCharacterTheme.className(i.__live.charOf[other]?.id),room.querySelector('#draft').clientWidth];
    });
    if (code) {
      await dm.evaluate(()=>{
        const i=WOS.instance();
        i.setState({call:{who:i.state.who,phase:'ring',dir:'in'}});
      });
      await dm.waitForFunction(c=>document.querySelector('.ct-ring.ct-'+c+' [aria-label="接聽"]'),code,{timeout:3500});
      const ring=await dm.evaluate(()=>{
        const i=WOS.instance(), card=document.querySelector('.ct-ring');
        const result=[getComputedStyle(card).backgroundColor,card.querySelectorAll('button[aria-label]').length];
        i.setState({call:null});
        return result;
      });
      ok(ring[0]===papers[code] && ring[1]>=2,'模擬來電主題與接聽控制 '+code,ring);
    }
    const menuOK=await dm.evaluate(([code,paper])=>{
      const trigger=document.querySelector('.cr-room .cr-mine .xp-bub[data-xmid]');
      if (!trigger) return false;
      trigger.focus();
      trigger.dispatchEvent(code==='film'
        ? new KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true,cancelable:true})
        : new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
      const sheet=document.querySelector('.xm-sheet:not(.out)');
      if (!sheet) return false;
      const first=document.activeElement;
      if (!first.matches('.xm-act')) return false;
      first.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
      if (first===document.activeElement || !sheet.contains(document.activeElement)) return false;
      const close=sheet.querySelector('.ct-close');
      const valid=!!sheet.querySelector('.xm-act') && (code ?
        !!close && getComputedStyle(sheet.querySelector('.xm-card')).backgroundColor===paper :
        !sheet.classList.contains('ct-menu'));
      if (code==='film' || !close) document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      else close.click();
      return valid && sheet.classList.contains('out') && (!code || document.activeElement===trigger);
    },[code,papers[code]]);
    ok(menuOK,'訊息選單外觀與關閉 '+(code||'還原'));
    ok(!visual[2] && visual[3]>0 && (!code || visual[0]===bars[code]), '角色主題隔離與輸入列 '+(code||'還原'),visual);
  }
  // Exercise the real scoped preview route. A search must never post the
  // command or change the message count, even if another room is open.
  const messageCount=()=>p.evaluate(()=>YWVecMem._app().db.get('SELECT COUNT(*) AS n FROM messages').n);
  const beforeSearch=await messageCount();
  await dm.evaluate(()=>{
    const i=WOS.instance();
    window.searchRoom=i.__live.convOf[i.state.who].id;
    window.searchPaths=[];
    window.preSearchApi=WOS.api;
    WOS.api=async(path,opts)=>{
      const read=(!opts?.method || opts.method==='GET') && opts?.body===undefined;
      if(!path.includes('/search?') && (read || !path.split('?')[0].endsWith('/messages')))return preSearchApi(path,opts);
      const trace={path,read,settled:false,ok:false};
      searchPaths.push(trace);
      try{
        if(!read)throw Error('Unexpected write while searching');
        const result=await preSearchApi(path,opts);
        trace.ok=true;
        return result;
      }finally{trace.settled=true;}
    };
  });
  await draft.fill('/搜');
  const choice=dm.locator('#yw-commands [data-command="search"]');
  await choice.evaluate(el=>el.click());
  ok(await draft.inputValue()==='/search ','中文篩選與填入指令');
  await draft.pressSequentially('abc');
  await draft.fill('/search 下午 & 茶');
  await draft.press('Enter');
  await dm.waitForFunction(()=>window.searchPaths.some(t=>t.settled),null,{timeout:5000});
  const scoped=await dm.evaluate(()=>{
    WOS.api=preSearchApi;
    const i=WOS.instance(), id=i.__live.convOf[i.state.who].id;
    const query=document.querySelector('.xm-sheet [data-in="q"]')?.value;
    document.querySelector('.xm-sheet [data-xm="close"]')?.click();
    // The sheet only previews messages visible in this room. The
    // archival route may also return hidden content and must not be used.
    const expected='/api/conversations/'+encodeURIComponent(searchRoom)+'/search?q='+encodeURIComponent('下午 & 茶')+
      '&visibleOnly=1&preview=1';
    const [call]=searchPaths;
    return {current:id===searchRoom,query:query==='下午 & 茶',cleared:!i.state.draft,
      once:searchPaths.length===1,read:call.read && call.ok,preview:call.path===expected};
  });
  ok(Object.values(scoped).every(Boolean),'私聊 /search 只讀當前對話的一份可見訊息預覽',scoped);
  ok(await messageCount()===beforeSearch,'私聊 /search 不發送訊息');
  await draft.fill('/');
  ok(await dm.evaluate(()=>localStorage.getItem('warmth.chat.recentCommands')==='["search"]'
    && document.querySelector('#yw-commands [data-command]').textContent.includes('最近使用')),
    '最近使用只儲存指令名稱');
  await dm.locator('#yw-edit-aliases').evaluate(el=>el.click());
  const editor=dm.locator('#yw-aliases');
  await editor.locator('input').fill('memory');
  await editor.locator('form button').evaluate(el=>el.click());
  ok((await editor.locator('[role=status]').innerText()).includes('保留字'),'禁止覆寫內建指令');
  for (const name of ['找','移除測試']) {
    await editor.locator('input').fill(name);
    await editor.locator('form button').evaluate(el=>el.click());
  }
  await editor.locator('[aria-label="移除 /移除測試"]').evaluate(el=>el.click());
  await editor.locator(':scope > button').evaluate(el=>el.click());
  await editor.waitFor({state:'detached',timeout:3000});
  await draft.fill('/找');
  ok(await dm.locator('[data-command="找"]').count()===1 &&
    await dm.evaluate(()=>localStorage.getItem('warmth.chat.commandAliases')==='[["找","search"]]'),'新增與移除別名，中文篩選生效');
  await dm.evaluate(async ()=>{
    const i=WOS.instance(), character=i.__live.charOf[i.state.who].id;
    for(const [title,characterId,enabled] of [['舊共用',null,true],['舊限定',character,true],['舊停用',character,false]]) {
      await WOS.api('/api/lore',{method:'POST',body:{title,characterId,enabled,content:'不顯示內文',keywords:['測試關鍵字']}});
    }
    const data=await WOS.api('/api/world-studio');
    data.books=[
      {enabled:true,title:'共用書',entries:[{enabled:true},{enabled:true,deleted:true},{enabled:true,character:'outside'}]},
      {enabled:true,title:'限定書',character,entries:[{enabled:true,content:'不顯示內文'},{enabled:false}]},
      {enabled:false,title:'停用書',entries:[]},
      {enabled:true,title:'其他角色書',character:'outside',entries:[]}
    ];
    await WOS.api('/api/world-studio',{method:'PUT',body:data});
  });
  await dm.evaluate(()=>{
    window.trCalls=[];
    window.beforeTranslate=WOS.api;
    WOS.api=async (path,opt)=>{
      if (path==='/api/ai/design' || path.endsWith('/messages')) {
        trCalls.push([path,opt?.body]);
        return {text:'<b>午安</b>'};
      }
      return beforeTranslate(path,opt);
    };
  });
  for (const [command,action,value] of [['/scene 雨後書店',0,'雨後書店'],['/scene',1,'']]) {
    await draft.fill(command);
    await draft.press('Enter');
    await dm.waitForFunction(()=>document.querySelector('#yw-scene textarea')?.disabled===false,null,{timeout:4000});
    const editor=dm.locator('#yw-scene');
    await editor.locator('button').nth(action).evaluate(el=>el.click());
    await editor.waitFor({state:'detached',timeout:4000});
    const actual=await dm.evaluate(async()=>{
      const i=WOS.instance();
      return (await WOS.api('/api/conversations/'+i.__live.convOf[i.state.who].id)).settings.fictionScene;
    });
    ok(actual===value && await draft.inputValue()==='', '私聊場景'+(value?'套用':'清除'));
  }
  await draft.fill('/game');
  await draft.press('Enter');
  const games=dm.locator('#yw-games');
  ok(await games.locator('button').count()===4 && await draft.inputValue()==='' &&
    await dm.evaluate(()=>!trCalls.length),'私聊遊戲選單不傳訊或呼叫 AI');
  await games.locator('button').last().evaluate(el=>el.click());
  await draft.fill('/translate Good afternoon');
  await draft.press('Enter');
  const tr=dm.locator('#yw-translate');
  ok(await tr.count()===1 && await dm.evaluate(()=>!trCalls.length),'翻譯預覽不自動呼叫模型或傳訊');
  await tr.locator('button').first().evaluate(el=>el.click());
  await dm.waitForFunction(()=>document.querySelector('#yw-translate [role=status]').textContent!=='翻譯中…',null,{timeout:5000});
  ok(await dm.evaluate(()=>{
    WOS.api=beforeTranslate;
    const output=document.querySelector('#yw-translate [role=status]');
    return trCalls.length===1 && trCalls[0][0]==='/api/ai/design' && trCalls[0][1].prompt==='Good afternoon' &&
      output.textContent==='<b>午安</b>' && !output.childElementCount;
  }) && await draft.inputValue()==='/translate Good afternoon','只提交待譯原文，譯文純文字顯示並保留草稿');
  await tr.locator('button').last().evaluate(el=>el.click());
  await draft.fill('/worldbook');
  await draft.press('Enter');
  await dm.waitForFunction(()=>document.querySelector('#yw-worldbooks [role=status] p'),null,{timeout:5000});
  const wb=await dm.locator('#yw-worldbooks').innerText();
  ok(wb.includes('共用書 · 共用 · 1 條') && wb.includes('限定書 · 角色限定 · 1 條') &&
    wb.includes('舊版 · 舊共用') && wb.includes('舊版 · 舊限定') &&
    !/停用書|其他角色書|不顯示內文|舊停用/.test(wb),'私聊世界書限當前角色並過濾詞條',wb);
  await dm.locator('#yw-worldbooks button').evaluate(el=>el.click());
  await draft.fill('/note 明日行程\n下午三點');
  await draft.press('Enter');
  ok(await draft.inputValue()==='' && await dm.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes[0].blocks[0].v==='明日行程\n下午三點'),'私聊建立多行筆記');
  await draft.fill('保留草稿');
  await draft.evaluate(async box=>{
    const dt=new DataTransfer();
    const blob=await new Promise(resolve=>document.createElement('canvas').toBlob(resolve));
    dt.items.add(new File([blob],'paste.png',{type:'image/png'}));
    box.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));
  });
  const preview=dm.locator('.xp-pick');
  await preview.locator('[data-x="send"]:enabled').waitFor({timeout:5000});
  await preview.locator('[data-x="close"]').first().evaluate(el=>el.click());
  ok(await draft.inputValue()==='保留草稿','私聊貼上 PNG 可預覽及取消，保留草稿');
  await draft.fill('');
  await dm.evaluate(()=>{
    const i=WOS.instance(), key=i.state.who;
    window.retryApi=WOS.api;
    window.retryAttempts=0;
    WOS.api=(path,opt)=>{
      if (path.endsWith('/messages?limit=60') && !retryAttempts++)
        return new Promise((_,reject)=>{window.failPending=()=>reject(new Error('offline'));});
      return retryApi(path,opt);
    };
    window.pendingKey=key;
    i.__loadThread(key).catch(()=>{});
  });
  const status=dm.locator('.ct-thread-status');
  await status.waitFor({timeout:4000});
  ok((await status.innerText()).includes('正在載入'),'慢速載入提示');
  await dm.evaluate(()=>{
    const i=WOS.instance();
    i.openChat(Object.keys(i.__live.convOf).find(k=>k!==pendingKey));
    failPending();
  });
  await status.waitFor({state:'detached',timeout:4000});
  ok(await dm.evaluate(()=>WOS.instance().state.who!==pendingKey),'切換後舊對話的錯誤不顯示在新對話');
  await dm.evaluate(()=>WOS.instance().openChat(pendingKey));
  await status.locator('button').evaluate(el=>el.click(),null,{timeout:4000});
  await status.waitFor({state:'detached',timeout:4000});
  ok(await dm.evaluate(()=>{WOS.api=retryApi;return retryAttempts>=2 && !WOS.instance().__threadStatus(pendingKey);}),
    '回到原對話可重試並清除提示');
  const older=await dm.evaluate(async()=>{
    const i=WOS.instance(), key=i.state.who, original=WOS.api;
    const ids=()=>i.state.threads[key].map(m=>m.id).join(',');
    const before=ids();
    WOS.api=(path,opt)=>path.includes('?limit=40&before=') ? Promise.reject(Error('offline')) : original(path,opt);
    try { await i.__loadOlder(key); } finally { WOS.api=original; }
    return before===ids() && !i.__olderEnd(key);
  });
  ok(older && (await status.innerText()).includes('更早'),'歷史分頁失敗保留原訊息並可重試');
  await status.locator('button').evaluate(el=>el.click());
  await status.waitFor({state:'detached',timeout:4000});
  const deep=await dm.evaluate(async()=>{
    const i=WOS.instance(), key=i.state.who, original=WOS.api;
    const prior=i.state.threads[key];
    WOS.api=(path,opt)=>path.includes('?limit=100&before=') ? Promise.reject(Error('offline')) : original(path,opt);
    try { await i.__loadThread(key); } catch {} finally { WOS.api=original; }
    return [prior.length,i.state.threads[key]===prior,i.__threadStatus(key)];
  });
  ok(deep[0]>60 && deep[1] && deep[2]==='failed','重試可讀取更早訊息，深層重新整理失敗不截短紀錄',deep);
  await dm.evaluate(()=>{const i=WOS.instance();i.__trimThread(i.state.who,60);});
  const race = await dm.evaluate(async () => {
    const i = WOS.instance(), key = i.state.who;
    const old = WOS.api, waits=[];
    WOS.api = (path,opt)=> path.endsWith('/messages?limit=60') ? new Promise(resolve=>waits.push(resolve)) : old(path,opt);
    const row = (id,content)=>({id,content,kind:'text',sender:'user',meta:{},createdAt:Date.now()});
    try {
      const slow = i.__loadThread(key), fast = i.__loadThread(key);
      waits[1]([row('m_latest','新快照')]); await fast;
      waits[0]([row('m_old','過期快照')]); await slow;
      const late = i.__loadThread(key);
      i.push(key,[{from:'npc',srv:true,sid:'m_arrival',text:'新訊息'}, {from:'me',text:'待重送',failed:true}]);
      waits[2]([row('m_latest','新快照')]); await late;
      return i.state.threads[key].map(m=>m.text);
    } finally { WOS.api=old; }
  });
  ok(race.join('|')==='新快照|新訊息|待重送','較慢的快照不覆蓋新回應、剛到的訊息或重送內容',race);
  const mutations = await dm.evaluate(()=>{
    const observer=new MutationObserver(()=>{});
    observer.observe(document.documentElement,{attributes:true});
    for(let i=0;i<20;i++) window.dispatchEvent(new Event('resize'));
    const writes=observer.takeRecords().filter(r=>r.attributeName==='data-wos-size' || r.attributeName==='style').length;
    observer.disconnect();
    return writes;
  });
  ok(mutations===0, '尺寸未變，20 次 resize 不重寫根元素尺寸與樣式', mutations);
  const branchSource=await api(p,'/api/characters',{body:{name:'分支測試',data:{age:25}}});
  const branchConv=branchSource.body.conversationId;
  await p.evaluate(id=>{
    const db=YWVecMem._app().db, now=Date.now();
    for(const key of ['first','recalled','point','later'])db.run(
      'INSERT INTO messages(id,conversation_id,sender,content,created_at,meta) VALUES(?,?,?,?,?,?)',
      'm_branch_'+key,id,'user',key,now,JSON.stringify({recalled:key==='recalled'}));
  },branchConv);
  await dm.evaluate(async id=>{
    const i=WOS.instance();await i.__live.reload();i.__openConv(id);
    window.prompt=()=> '新路線';
  },branchConv);
  // Both rooms render "point". Do not open an action on the previous
  // room's copy while switching the selected conversation and its thread.
  async function branchBubble(room,sid){
    const result=await dm.waitForFunction(([room,sid])=>{
      const i=WOS.instance(),who=i.state.who;
      if(i.__live.convOf[who]?.id!==room)return false;
      return [...document.querySelectorAll('.cr-room .xp-bub[data-xmid]')].find(el=>
        i.__xmApi.msgById(who,el.dataset.xmid)?.sid===sid && el.textContent.includes('point'))?.dataset.xmid;
    },[room,sid],{timeout:6000});
    const key=await result.jsonValue();
    await result.dispose();
    return dm.locator('.cr-room .xp-bub[data-xmid='+JSON.stringify(key)+']').first();
  }
  const pivot=await branchBubble(branchConv,'m_branch_point');
  await pivot.dispatchEvent('contextmenu');
  await dm.locator('.xm-sheet:not(.out) [data-xm=branch]').click({timeout:4000});
  await dm.waitForFunction(()=>WOS.instance().state.who.startsWith('branch_'),null,{timeout:6000});
  const branchId=await dm.evaluate(()=>{
    const i=WOS.instance();delete window.prompt;return i.__live.convOf[i.state.who].id;
  });
  const fork=await p.evaluate(([src,id])=>{
    const db=YWVecMem._app().db;
    return [db.all('SELECT id,content,meta FROM messages WHERE conversation_id=? ORDER BY rowid',id),
      db.get('SELECT COUNT(*) n FROM messages WHERE conversation_id=?',src).n,
      db.get('SELECT title FROM conversations WHERE id=?',id).title];
  },[branchConv,branchId]);
  ok(fork[0].map(m=>m.content).join('|')==='first|point' && fork[0].every(m=>!m.id.startsWith('m_branch_')&&JSON.parse(m.meta).noMem)
    &&fork[1]===4&&fork[2]==='新路線','分支只含起點以前可見文字，獨立識別、保留原對話',fork);
  const copy=await branchBubble(branchId,fork[0][1].id);
  await copy.dispatchEvent('contextmenu');
  await dm.locator('.xm-sheet.in:not(.out) [data-xm=branches]').click({timeout:4000});
  const manager=dm.locator('.xm-sheet:not(.out)[aria-label="管理分支"]');
  ok(await manager.locator('section').count()===2,'分支管理只顯示相同對話家族');
  await dm.evaluate(()=>{window.prompt=()=> '改名 <分支>';});
  await manager.locator('[data-xm=rename]').click({timeout:4000});
  await manager.getByText('目前 · 改名 <分支>',{exact:true}).waitFor({timeout:6000});
  await manager.locator('[data-xm=compare]').press('Enter');
  const comparison=dm.locator('.xm-sheet:not(.out)[aria-label="分支比較"]');
  await comparison.waitFor({timeout:4000});
  const comparisonText=await comparison.innerText();
  ok(comparisonText.includes('第 3 則') && comparisonText.includes('later') && !comparisonText.includes('recalled') &&
    comparisonText.includes('沒有後續文字'),'分支比較略過共同前綴與收回訊息',comparisonText);
  await comparison.locator('[data-xm=return]').click();
  const unrelated=await api(p,'/api/conversations/'+branchId+'/compare/'+conv);
  ok(unrelated.status===400,'拒絕跨原對話比較');
  await manager.locator('[data-xm=switch]').press('Enter');
  await dm.waitForFunction(id=>{const i=WOS.instance();return i.__live.convOf[i.state.who].id===id},branchConv,{timeout:4000});
  ok(await dm.evaluate(id=>Object.values(WOS.instance().__live.convOf).some(c=>c.id===id&&c.title==='改名 <分支>'),branchId),'重新命名後保留名稱並以鍵盤切回原對話');
  const wrong=await api(p,'/api/conversations/'+branchId+'/branches',{body:{title:'錯誤起點',messageId:'m_branch_point'}});
  ok(wrong.status===404,'拒絕跨對話分支起點',wrong.status);
  const editText=(id,text)=>api(p,'/api/messages/m_branch_'+id,{method:'PUT',body:{text}});
  const snapshot=()=>p.evaluate(()=>YWVecMem._app().db.get(
    "SELECT (SELECT count(*) FROM conversations) AS convs,(SELECT count(*) FROM messages WHERE json_extract(meta,'$.branchCopy')=1) AS copies,content FROM messages WHERE id='m_branch_point'"));
  const beforeEdit=await snapshot();
  await p.evaluate(()=>{
    const db=YWVecMem._app().db, original=db.run;
    db.run=function(sql,...args){
      if(sql.startsWith('UPDATE messages SET content =')&&args.at(-1)==='m_branch_point'){
        db.run=original;
        window.__branchFailureInjected=true;
        throw new Error('Simulated edit write failure');
      }
      return original.call(this,sql,...args);
    };
  });
  const originalBubble=await branchBubble(branchConv,'m_branch_point');
  await originalBubble.dispatchEvent('contextmenu');
  await dm.locator('.xm-sheet.in:not(.out) [data-xm=edit]').click({timeout:4000});
  const branchRetryPanel=dm.locator('.xm-sheet.in:not(.out)[aria-label="編輯訊息"]');
  const branchRetryPanelText=branchRetryPanel.locator('[data-in=t]');
  await branchRetryPanelText.fill('新版');
  await branchRetryPanel.locator('[data-xm=save]').click();
  await p.waitForFunction(()=>window.__branchFailureInjected===true,null,{timeout:4000});
  await branchRetryPanel.locator('[role=alert]').waitFor({timeout:4000});
  ok(JSON.stringify(await snapshot())===JSON.stringify(beforeEdit),'編輯寫入失敗時回復分支、訊息數與原文');
  ok(await branchRetryPanelText.inputValue()==='新版'&&await branchRetryPanelText.isEditable(),'失敗保留編輯草稿並解除唯讀');
  await branchRetryPanel.getByText('重試儲存').click();
  await branchRetryPanel.waitFor({state:'detached',timeout:5000});
  const savedEdit=await p.evaluate(()=>YWVecMem._app().db.get(
    "SELECT id AS branchId FROM conversations WHERE title LIKE '編輯前 · %' AND json_extract(settings,'$.branchPoint')='m_branch_point'"));
  ok(!!savedEdit.branchId&&(await snapshot()).convs===beforeEdit.convs+1,'重試僅產生一個自動分支');
  const preserved=await p.evaluate(([id,src])=>{
    const db=YWVecMem._app().db;
    return [id,src].map(k=>db.all('SELECT content FROM messages WHERE conversation_id=? ORDER BY rowid',k).map(r=>r.content).join('|'));
  },[savedEdit.branchId,branchConv]);
  ok(preserved[0]==='first|point|later'&&preserved[1]==='first|recalled|新版|later','保留原文與後續可見文字，不包含收回訊息',preserved);
  const same=await editText('point','新版'), latest=await editText('later','最末修訂');
  ok(same.status===200&&latest.status===200&&!same.body.branchId&&!latest.body.branchId,'相同文字與最後一則不建立多餘分支');
  const room = await page(p, 'Group.html');
  await room.waitForFunction(()=>window.GR && !GR.S.loading);
  const rooms = await room.evaluate(async gid=>{
    const {S,openGroup,send}=GR, second='test_group_b';
    S.groups.push({...S.groups.find(g=>g.id===gid),id:second,title:'測試乙群'});
    const writes=[];
    let fail, uploaded;
    const tick=()=>new Promise(ok=>setTimeout(ok,15));
    const old=WOS.api, origFetch=window.top.fetch;
    WOS.api=async (path,opt)=>{
      if (path==='/api/conversations/'+gid && (!opt?.body || opt.body.settings?.fictionScene!==undefined)) return old(path,opt);
      if (path.endsWith('/lore') && !S.conv.members.some(id=>path==='/api/characters/'+encodeURIComponent(id)+'/lore'))
        throw Error('非成員查詢');
      if (path==='/api/world-studio' || path.endsWith('/lore')) return old(path,opt);
      if (!opt?.body) return [];
      if (path.endsWith('/messages') && opt.body.text) return new Promise((_,no)=>{fail=no;});
      if (!path.endsWith('/read')) writes.push(path);
      if (opt.method==='PUT') return {...S.groups.find(g=>g.id===gid),settings:opt.body.settings};
      return {id:'m_image'};
    };
    window.top.fetch=(path,init)=>path==='/api/upload' ? new Promise(ok=>{uploaded=()=>ok({ok:true,json:async()=>({url:'/uploads/test.png'})});}) : origFetch(path,init);
    const type=text=>{
      const box=document.querySelector('#gdraft');
      box.value=text; box.dispatchEvent(new Event('input',{bubbles:true}));
    };
    try {
      openGroup(gid);
      await tick();
      type('/scene 群組花園');
      send();
      const scene=document.querySelector('#yw-scene');
      for(let j=0;j<100 && scene.querySelector('textarea').disabled;j++) await tick();
      scene.querySelector('button').click();
      for(let j=0;j<100 && scene.open;j++) await tick();
      if (S.draft || S.conv.settings.fictionScene!=='群組花園' || fail) throw Error('群聊場景設定錯誤');
      type('/translate hello');
      send();
      if (fail || S.draft!=='/translate hello') throw Error('群聊翻譯未保留草稿');
      document.querySelector('#yw-translate').close();
      type('/worldbook');
      send();
      const books=document.querySelector('#yw-worldbooks');
      for(let j=0;j<100 && !books.querySelector('[role=status] p');j++) await tick();
      if (fail || !books.innerText.includes('共用書') || (books.innerText.match(/舊共用/g)||[]).length!==1 || /其他角色書|停用書|舊停用|無法讀取/.test(books.innerText))
        throw Error('群組世界書範圍錯誤');
      books.close();
      type('/note 群聊備忘');
      send();
      if (fail || S.draft || JSON.parse(localStorage.getItem('warmth.notes')).notes[0].title!=='群聊備忘')
        throw Error('群聊筆記未儲存或誤送');
      type('/memory');
      send();
      if (fail || S.draft || !document.querySelector('#gsheet [data-in="mt"]')) throw Error('未開啟群組記憶');
      document.querySelector('#gsheet [data-sx="close"]').click();
      type('/找 下午茶');
      send();
      if (fail || S.draft || document.querySelector('[data-in="sq"]')?.value!=='下午茶')
        throw Error('群聊搜尋指令誤送');
      document.querySelector('#gsheet [data-sx="close"]').click();
      type('第一則草稿');
      const box=document.querySelector('#gdraft');
      localStorage.setItem('warmth.chat.sendKey','mod');
      const plain=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
      box.dispatchEvent(plain);
      localStorage.removeItem('warmth.chat.sendKey');
      if (plain.defaultPrevented || box.value!=='第一則草稿') throw Error('群聊快捷鍵誤送');
      box.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
      const enter=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
      box.dispatchEvent(enter);
      if (!enter.defaultPrevented || box.value!=='第一則草稿') throw Error('群聊選字誤送');
      const sent=send();
      const dt = new DataTransfer();
      const blob=await new Promise(resolve=>document.createElement('canvas').toBlob(resolve));
      dt.items.add(new File([blob],'image.png',{type:'image/png'}));
      box.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
      await document.querySelector('#gsheet img').decode();
      await tick();
      if (uploaded) throw Error('群聊未確認就上傳');
      document.querySelector('[data-sx="confirm-photo"]').click();
      openGroup(second);
      type('乙群打到一半');
      fail(new Error('離線'));
      uploaded(); await sent; await tick();
      const other=[S.conv.id===second, S.draft, S.msgs.length];
      openGroup(gid); await tick();
      const restored=S.draft;
      const pending=send();
      type('新的草稿');
      fail(new Error('離線')); await pending;
      const late=S.draft;
      openGroup(second);
      return {writes,other,restored,late,second:S.draft};
    } finally { WOS.api=old; window.top.fetch=origFetch; }
  },gid);
  ok(rooms.writes.length===2 && rooms.writes.every(p=>p.startsWith('/api/conversations/'+gid)), '上傳時切換群組，圖片和相簿只寫入原群',rooms);
  ok(rooms.other.join('|')==='true|乙群打到一半|0' && rooms.second==='乙群打到一半', '晚到的回應不切換群組、不污染其他對話',rooms);
  ok(rooms.restored==='第一則草稿' && rooms.late==='新的草稿', '離線失敗可恢復文字，後續新草稿優先',rooms);

  await room.evaluate(()=>{
    const box=document.querySelector('#gdraft');
    box.value='/game';
    box.dispatchEvent(new Event('input',{bubbles:true}));
    GR.send();
    document.querySelector('#yw-games button').click();
  });
  for(let i=0;i<60 && !frameOf(p,'ChessClub.html');i++) await sleep(100);
  const chess=frameOf(p,'ChessClub.html');
  await chess?.waitForSelector('.cc-lobby',{timeout:6000});
  ok(!!chess && (await chess.innerText('body')).includes('西洋棋'),'群聊遊戲選單開啟西洋棋大廳');
  const notesPage=await page(p,'Notes.dc.html');
  await notesPage.evaluate(()=>WOS.instance().goFolder('all'));
  await notesPage.waitForFunction(()=>document.body.innerText.includes('群聊備忘'),null,{timeout:5000});
  ok(await notesPage.evaluate(()=>['明日行程','群聊備忘'].every(t=>document.body.innerText.includes(t))),
    '備忘錄頁面可讀取私聊及群聊建立的筆記');
  await api(p, '/api/characters/' + cid, { method: 'DELETE' });
  await sleep(800);
  const cnt5 = await p.evaluate((cid) => new Promise((ok2) => { const r = indexedDB.open('warmth-vecmem'); r.onsuccess = () => { const q = r.result.transaction('v').objectStore('v').index('cid').count(cid); q.onsuccess = () => ok2(q.result); }; }), cid);
  ok(cnt5 === 0, '刪掉角色：IndexedDB 裡這位角色的索引全部刪掉', cnt5);

  // 別處刪掉的（清除全部資料、還原備份…）：開機整理時拿掉
  const pr = await p.evaluate(() => new Promise((ok2) => {
    const r = indexedDB.open('warmth-vecmem');
    r.onsuccess = () => { const t = r.result.transaction('v', 'readwrite'); t.objectStore('v').put({ k: 'ghost|msg|m_x', cid: 'ghost', type: 'msg', id: 'm_x', text: '早就不在的角色說過的話', lv: new Float32Array(512) }); t.oncomplete = () => window.YWVecMem.prune().then(ok2); };
  }));
  ok(pr >= 1, '已經不在的角色、訊息的索引：開機整理時會拿掉', pr);

  ok(errs.length === 0, '沒有程式錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const BR = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
try { await run(BR); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
