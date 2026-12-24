#!/usr/bin/env node
/* 角色搜尋（ANGEL.NET 角色中心）· 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/hub-test/hub.e2e.mjs（HUB_SHOTS=資料夾 可以指定截圖位置）
   假的模型（只在測試瀏覽器裡）：AI 找角色回固定的 JSON 條件，試聊回固定的一句。不連外。
   做的事：
   - 聊天：底部「消息」右邊多一顆「角色」，舊的「角色庫」圓形入口不見了；點下去角色搜尋在聊天裡打開（深藍、不擋底部導覽）
   - 搜尋：一句話 → 最好有／排除／一定要；結果都對得上
   - 篩選（手機是底部抽屜）：點三下變排除，套用後結果裡沒有那個標籤
   - AI 找角色：用設定的模型解析、說明怎麼理解；接著說「太冷淡了」會調整
   - 角色詳情：六個分頁、試聊（一天 5 句，失敗會退回）、收藏、比較
   - 返回：先收詳情，再回到進來的那個分頁
   - 認識 TA：回到聊天、打開和 TA 的對話
   - 單獨打開：手機、平板、桌機三種排法（桌機左邊篩選、右邊熱門），沒有左右溢出 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const SHOTS = process.env.HUB_SHOTS ? resolve(process.env.HUB_SHOTS) : mkdtempSync(join(tmpdir(), 'hub-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 下面會回 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600))); } };

/* ---------- 假的模型 ---------- */
const MOCK_HOST = 'llm.hubtest.invalid';
const LLM = { ai: 0, trial: 0, failTrial: false };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'hub-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n'), all = msgs.map((m) => str(m.content)).join('\n');
    let text = '嗯。';
    if (/角色搜尋引擎/.test(sys)) {
      LLM.ai++;
      text = /太冷淡/.test(all.split('上一輪').pop())
        ? JSON.stringify({ traits: { active: 'high' }, should: { tags: ['開朗'] }, explain: '加上：會主動找你聊天、個性開朗' })
        : JSON.stringify({ should: { tags: ['溫柔'] }, must: { jobs: ['doctor'] }, keywords: [], explain: '想找溫柔、職業是醫生的人' });
    } else if (/試聊/.test(sys)) {
      LLM.trial++;
      LLM.trialSys = sys;
      if (LLM.failTrial) return route.fulfill({ status: 500, headers: { 'content-type': 'application/json', ...cors }, body: '{"error":{"message":"boom"}}' });
      text = '你好呀，第一次見面。';
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  return { ctx, p, errs };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 150 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function page(p, name) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const fr = await waitFrame(p, name); await sleep(1500); return fr; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(400); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
async function until(fn, label, ms) { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 10000)) { try { v = await fn(); } catch (e) { v = null; } if (v) return v; await sleep(150); } ok(false, label + '（逾時）'); return v; }
const visTabs = (mf) => mf.evaluate(() => [...document.querySelectorAll('[data-wx-tab],[data-wos-tab]')].filter((b) => { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); let e = b; while (e) { const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') return false; e = e.parentElement; } return r.width > 0 && r.height > 0 && cs.opacity !== '0'; }).map((b) => b.getAttribute('data-wx-tab') || b.getAttribute('data-wos-tab')));
const cards = (hf) => hf.evaluate(() => [...document.querySelectorAll('#hbmain .hb-card[data-id]')].map((e) => { const c = YWHub.S.byId[e.getAttribute('data-id')]; return c ? { id: c.id, name: c.name, g: c.gender, tags: c.allTags, job: c.occupation } : null; }).filter(Boolean));

/* ================= 聊天裡的角色中心（2026-12：不再是分頁，從「發現」的「AI 角色中心」、通訊錄的「我的 AI 角色」進去） ================= */
const openHub = async (mf) => { await mf.locator('[data-wx-tab="discover"]:visible').first().click(); await mf.locator('.wx-pane.on [data-wx="hub"]').click(); };
async function chatTab() {
  console.log('\n聊天裡的角色中心（390 寬）');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'hub-test-dummy', model: 'hub-test-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const mf = await page(p, 'Main.dc.html');
  await sleep(1500);
  const tabs = await until(async () => { const t = await visTabs(mf); return t.length ? t : null; }, '底部導覽出現', 20000) || [];
  ok(tabs.join() === 'inbox,contacts,discover,me', '底部導覽：訊息、通訊錄、發現、我的', tabs);
  ok(!(await mf.$('.ylb-entry')), '舊的「角色庫」圓形入口拿掉了');
  ok(!(await mf.$('.wos-hubfr')), '還沒點之前不載入角色搜尋（省資源）');
  await shot(p, 'chat-nav');

  await openHub(mf);
  const hf = await waitFrame(p, 'Library.html?in=chat');
  await until(() => hf.evaluate(() => window.YWHub && YWHub.S.list.length >= 30 && YWHub.S.st.off === 'ready'), '角色搜尋載入官方角色', 30000);
  await sleep(800);
  const look = await hf.evaluate(() => ({ inChat: document.documentElement.classList.contains('hb-in'), bnav: getComputedStyle(document.getElementById('hbbnav')).display, bg: getComputedStyle(document.getElementById('lbroot')).backgroundColor, n: YWHub.S.list.length }));
  ok(look.inChat, '在聊天裡打開：用聊天的排法（html.hb-in）', look);
  ok(look.bnav === 'none', '在聊天裡不顯示自己的底部導覽（聊天已經有了）', look.bnav);
  ok(look.bg === 'rgb(11, 20, 36)', '深藍底（#0B1424），不是全站的淺色', look.bg);
  const geo = await mf.evaluate(() => {
    const fr = document.querySelector('.wos-hubfr'), pane = fr && fr.closest('.wos-pane');
    const navs = [...document.querySelectorAll('nav')].filter((n) => n.querySelector('[data-wx-tab="inbox"],[data-wos-tab="inbox"]') && n.getBoundingClientRect().height > 0 && getComputedStyle(n).visibility !== 'hidden' && getComputedStyle(n).display !== 'none');
    const nr = navs.length ? navs[navs.length - 1].getBoundingClientRect() : null;
    return { fb: fr ? fr.getBoundingClientRect().bottom : -1, nt: nr ? nr.top : -1, on: !!(pane && pane.classList.contains('on')), ready: !!(pane && pane.classList.contains('ready')) };
  });
  ok(geo.on && geo.fb > 0 && geo.nt > 0 && geo.fb <= geo.nt + 1, '角色搜尋停在底部導覽上面，不會被擋住', geo);
  await until(() => mf.evaluate(() => document.querySelector('.wos-hubpane.ready')), '載好之後淡入');
  await shot(p, 'chat-hub-home');

  // ---- 一句話搜尋 ----
  await hf.fill('#lbq', '溫柔但不要太黏人的男生'); await hf.press('#lbq', 'Enter');
  await until(() => hf.$('#hbmain .hb-card'), '有搜尋結果');
  await sleep(500);
  const conds = await hf.evaluate(() => [...document.querySelectorAll('#hbmain .hb-cond')].map((e) => e.textContent.trim()));
  ok(conds.some((t) => /最好/.test(t) && /溫柔/.test(t)) && conds.some((t) => /排除/.test(t) && /黏人/.test(t)) && conds.some((t) => /必須/.test(t) && /男/.test(t)), '條件拆成：最好溫柔、排除黏人、必須男', conds);
  let cs = await cards(hf);
  ok(cs.length > 0 && cs.every((c) => c.g === '男'), '結果都是男生', cs.map((c) => c.name + c.g));
  ok(cs.every((c) => c.tags.indexOf('黏人') < 0), '結果裡沒有黏人的', cs.filter((c) => c.tags.indexOf('黏人') >= 0).map((c) => c.name));
  const why = await hf.evaluate(() => (document.querySelector('#hbmain .hb-card .hb-why') || {}).textContent || '');
  ok(/符合/.test(why), '卡片上寫出為什麼推薦', why);
  await shot(p, 'chat-hub-results');

  // ---- 篩選（手機：底部抽屜） ----
  await hf.click('#hbmain [data-a="filters"]');
  await until(() => hf.$('.hb-bs.hb-filter'), '手機的篩選是底部抽屜');
  const grpOpen = await hf.evaluate(() => { const g = document.querySelector('.hb-fgrp[data-g="tags"]'); return g && g.classList.contains('open'); });
  if (!grpOpen) { await hf.click('[data-a="fgrp"][data-v="tags"]'); await sleep(200); }
  const chipSel = '.hb-filter [data-a="fchip"][data-f="tags"][data-v="高冷"]';
  for (let i = 0; i < 3; i++) { await hf.click(chipSel); await sleep(150); }
  ok((await hf.getAttribute(chipSel, 'data-s')) === 'not', '同一個標籤點三下：最好有 → 一定要 → 排除', await hf.getAttribute(chipSel, 'data-s'));
  await shot(p, 'chat-hub-filter');
  await hf.click('.hb-filter [data-a="draft-apply"]');
  await until(async () => !(await hf.$('.hb-bs.hb-filter')), '套用之後抽屜收起來');
  await sleep(400);
  cs = await cards(hf);
  ok(cs.length > 0 && cs.every((c) => c.tags.indexOf('高冷') < 0 && c.tags.indexOf('黏人') < 0), '套用後：高冷、黏人的都不在結果裡', cs.filter((c) => c.tags.indexOf('高冷') >= 0).map((c) => c.name));

  // ---- AI 找角色（多輪） ----
  await hf.evaluate(() => YWHub.openView('ai'));
  await hf.waitForSelector('#hbaiq');
  await hf.fill('#hbaiq', '想找溫柔的醫生'); await hf.press('#hbaiq', 'Enter');
  await until(() => hf.evaluate(() => { const a = [...document.querySelectorAll('.hb-ai-a')]; return a.length && !a[a.length - 1].querySelector('.hb-load') && /我理解成/.test(a[a.length - 1].textContent); }), 'AI 回來了', 20000);
  const a1 = await hf.evaluate(() => document.querySelector('.hb-ai-a').textContent);
  ok(/想找溫柔、職業是醫生的人/.test(a1) && /由你設定的 AI 模型解析/.test(a1), 'AI 說明怎麼理解，也標出是模型解析的', a1.slice(0, 200));
  ok(LLM.ai >= 1, '真的問了模型', LLM.ai);
  const docs = await hf.evaluate(() => [...document.querySelectorAll('.hb-ai-a .hb-mini, .hb-ai-a [data-id]')].map((e) => e.getAttribute('data-id')).filter(Boolean).map((id) => (YWHub.S.byId[id] || {}).occupation || ''));
  ok(docs.length > 0 && docs.every((j) => /醫|太醫|護理|急診/.test(j)), 'AI 找到的都是醫生', docs);
  await hf.fill('#hbaiq', '這些角色都太冷淡了，想要會主動找我的'); await hf.press('#hbaiq', 'Enter');
  await until(() => hf.evaluate(() => { const a = [...document.querySelectorAll('.hb-ai-a')]; return a.length === 2 && /調整成/.test(a[1].textContent); }), '第二輪調整', 20000);
  const a2 = await hf.evaluate(() => document.querySelectorAll('.hb-ai-a')[1].textContent);
  ok(/主動/.test(a2), '第二輪：照「太冷淡了」加上主動', a2.slice(0, 160));
  await shot(p, 'chat-hub-ai');

  // ---- 二創演繹稿與試聊讀同一張卡 ----
  const fan = await hf.evaluate(() => {
    const id = 'off:official_jjk_inumaki';
    YWHub.openDetail(id, 'persona');
    return YWHub.S.raw[id];
  });
  const guide = fan.showcase.portrayal;
  const panel = hf.locator('.hb-page .hb-spoil:has([data-v="portrayal"])');
  if (await panel.locator('button').isVisible()) await panel.locator('button').click();
  const shown = await panel.innerText();
  ok(shown.includes(guide.reaction) && shown.includes(guide.guard), '人格頁顯示狗卷棘的情境反應與防 OOC');
  await hf.click('.hb-page [data-a="dtab"][data-v="talk"]');
  await hf.click('.hb-page [data-a="trial-start"]');
  await hf.fill('#hbtrial', '剛剛沒聽懂，能說明一下嗎？');
  await hf.press('#hbtrial', 'Enter');
  await until(() => hf.evaluate(() => /第一次見面/.test(document.querySelector('.hb-trial')?.textContent)), '二創試聊有回覆', 20000);
  ok([guide.basis, guide.reaction, guide.guard, fan.speechNotes, ...fan.neverDo].every(line => LLM.trialSys?.includes(line)), '試聊送出完整演繹稿、語氣與禁則');
  ok(LLM.trialSys.includes('狗卷棘，16歲'), '試聊沿用角色原有的單一歲數');
  await hf.click('.hb-page [data-a="page-x"]');

  for (const [key, label] of [['persona_ren', '雨宮蓮'], ['dr_kyoko', '霧切響子'], ['kaguya_hayasaka', '早坂愛']]) {
    const note = await hf.evaluate(key => {
      const id = 'off:official_' + key;
      YWHub.openDetail(id, 'talk');
      return YWHub.S.raw[id].showcase.ageNote;
    }, key);
    LLM.trialSys = '';
    await hf.click('.hb-page [data-a="trial-start"]');
    await hf.fill('#hbtrial', '你是幾年級？');
    await hf.press('#hbtrial', 'Enter');
    await until(() => hf.evaluate(() => /第一次見面/.test(document.querySelector('.hb-trial')?.textContent)), label+' 試聊回覆', 20000);
    ok(note && LLM.trialSys.includes(label) && LLM.trialSys.includes(note) && LLM.trialSys.includes('未明的歲數不要推定'), label+' 試聊傳遞圖鑑的年齡與時期說明');
    const edition = { persona_ren:'P5R', dr_kyoko:'DR1' }[key];
    ok(edition ? LLM.trialSys.includes('遊戲本篇〔'+edition+'〕') : !LLM.trialSys.includes('遊戲本篇〔'), label+' 試聊只帶入本人的遊戲版別');
    await hf.click('.hb-page [data-a="page-x"]');
  }

  // ---- 角色詳情、試聊、收藏、比較 ----
  const id = await hf.evaluate(() => { const c = YWHub.S.list.find((x) => x.src === 'official' && !x.added && x.opening); return c && c.id; });
  await hf.evaluate((id) => YWHub.openDetail(id), id);
  await hf.waitForSelector('.hb-page');
  await sleep(500);
  const dt = await hf.evaluate(() => [...document.querySelectorAll('.hb-page [data-a="dtab"]')].map((b) => b.textContent.trim()));
  ok(['基本資料', '人格', '背景', '關係', '互動', '故事'].every((t) => dt.indexOf(t) >= 0), '詳情有六個分頁', dt);
  await hf.click('.hb-page [data-a="dtab"][data-v="persona"], .hb-page [data-a="dtab"]:nth-child(2)');
  await sleep(300);
  ok(!!(await hf.$('.hb-page .hb-radar, .hb-page svg.radar, .hb-page [class*="radar"]')), '人格分頁有雷達圖');
  ok(/不是心理/.test(await hf.evaluate(() => document.querySelector('.hb-page').textContent)), '雷達圖寫明是角色設定、不是心理診斷');
  await shot(p, 'chat-hub-detail');
  await hf.click('.hb-page [data-a="dtab"][data-v="talk"]');   // 試聊在「互動」分頁
  await hf.click('.hb-page [data-a="trial-start"]');
  await hf.waitForSelector('#hbtrial');
  await hf.fill('#hbtrial', '你好'); await hf.press('#hbtrial', 'Enter');
  await until(() => hf.evaluate(() => /第一次見面/.test((document.querySelector('.hb-trial') || {}).textContent || '')), '試聊有回覆', 20000);
  ok(/今天還有 4 句/.test(await hf.evaluate(() => document.querySelector('.hb-trial .left').textContent)), '試聊：一天 5 句，用了 1 句剩 4 句');
  LLM.failTrial = true;
  await hf.fill('#hbtrial', '再一句'); await hf.press('#hbtrial', 'Enter');
  await until(() => hf.evaluate(() => !document.querySelector('.hb-trial .hb-typing') && /今天還有 4 句/.test((document.querySelector('.hb-trial .left') || {}).textContent || '')), '失敗的那一句退回', 20000);
  ok(true, '試聊送不出去：那一句不算（還是 4 句）');
  LLM.failTrial = false;
  const conv0 = (await api(p, '/api/conversations')).body || [];
  ok(!conv0.some((c) => c.type === 'direct' && /你好/.test(JSON.stringify(c))), '試聊內容不會變成聊天記錄');
  await shot(p, 'chat-hub-trial');
  await hf.click('.hb-page [data-a="fav-pg"]');
  await sleep(300);
  ok(await hf.evaluate((id) => YWHub.isFav(id), id), '角色頁按收藏：收進「我的最愛」');

  // ---- 返回：先收詳情，再回消息 ----
  await mf.evaluate(() => WOS.handleBack());
  await sleep(500);
  ok(!(await hf.evaluate(() => YWHub.pageOpen && YWHub.pageOpen())), '返回：先收起角色詳情');
  ok(await mf.evaluate(() => !!document.querySelector('.wos-hubpane.on')), '返回一次之後還在角色中心');
  await mf.evaluate(() => WOS.handleBack());
  await sleep(600);
  ok(await mf.evaluate(() => !document.querySelector('.wos-hubpane.on')), '再返回：回到「發現」');
  ok(await hf.evaluate(() => document.documentElement.classList.contains('wos-covered')), '看不見的時候角色搜尋停下來（wos:cover）');

  // ---- 認識 TA → 回聊天、打開對話 ----
  await openHub(mf);
  await sleep(600);
  ok(!(await hf.evaluate(() => document.documentElement.classList.contains('wos-covered'))), '再打開：又動起來');
  await hf.evaluate((id) => YWHub.openDetail(id), id);
  await hf.waitForSelector('.hb-page [data-a="enter"]');
  await hf.click('.hb-page [data-a="enter"]');
  await until(() => hf.$('#lbsheet .lb-pre, #lbsheet [data-a="pre-go"]'), '認識之前：可以先改開場白');
  await shot(p, 'chat-hub-preadd');
  await hf.click('#lbsheet [data-a="pre-go"]');
  await until(() => mf.evaluate(() => (WOS.instance().state || {}).view === 'chat'), '認識之後直接打開和 TA 的聊天', 20000);
  ok(await mf.evaluate(() => !document.querySelector('.wos-hubpane.on')), '角色分頁收起來，回到聊天');
  const who = await until(() => mf.evaluate(() => { const e = document.querySelector('.cr-who-n'); return e && e.textContent.trim(); }), '聊天室標題有名字');
  const want = await hf.evaluate((id) => YWHub.S.byId[id].name, id);
  ok(who === want, '打開的是剛認識的那位', { who, want });
  await shot(p, 'chat-opened');

  // ---- 聊天室：返回鍵、從左緣往右拖，都是一次退一層 ----
  const view = () => mf.evaluate(() => { const s = WOS.instance().state; return s.view + (s.sheet ? '＋' + s.sheet : ''); }), cid = await mf.evaluate(() => WOS.instance().__viewingConv());
  const drag = async () => { await sleep(700); await p.mouse.move(4, 420); await p.mouse.down(); for (const x of [30, 90, 170, 260]) await p.mouse.move(x, 422); await p.mouse.up(); };
  await mf.evaluate(() => WOS.instance().setState({ sheet: 'more' }));
  await drag(); await until(async () => await view() === 'chat', '左滑：先收起＋面板，還在聊天室');
  await mf.click('.cr-room [aria-label="快速美化"]'); await until(() => mf.evaluate(() => WOS.instance().state.lkOn), '打開快速美化'); await sleep(700);
  await p.evaluate(() => WarmthOS.back()); await until(() => mf.evaluate(() => !WOS.instance().state.lkOn), '返回鍵：先收起快速美化'); ok(await view() === 'chat', '還在聊天室');
  await drag(); await until(async () => await view() === 'inbox', '再左滑：回到聊天列表');
  ok(await p.evaluate(() => WarmthOS.current) === 'Main', '沒有直接跳回主畫面');
  const themes = () => mf.evaluate(() => [...document.querySelectorAll('[role="dialog"][aria-label="聊天介面"]')].some((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'));
  await mf.locator('[data-wx-tab="inbox"]:visible').first().click(); await sleep(500);   // 從角色中心打開的：退回來停在「發現」
  for (const [how, go] of [['返回鍵', () => p.evaluate(() => WarmthOS.back())], ['左滑', drag]]) {
    await mf.locator('[aria-label="聊天介面與主題"]:visible').first().click(); await until(themes, '列表：打開聊天介面'); await sleep(700);
    await go(); await until(async () => !await themes(), how + '：先收起聊天介面'); ok(await p.evaluate(() => WarmthOS.current) === 'Main', how + '：還在聊天列表');
  }
  await mf.evaluate((id) => WOS.instance().__openConv(id), cid); await sleep(700);
  await p.evaluate(() => WarmthOS.back()); await until(async () => await view() === 'inbox', '返回鍵也是先回聊天列表');
  await mf.evaluate((id) => { sessionStorage.setItem('wos.openConv', id); WOS.instance().__openConv(id); sessionStorage.removeItem('wos.openConv'); }, cid); await sleep(700);
  await p.evaluate(() => WarmthOS.back()); await until(() => p.evaluate(() => WarmthOS.current === 'Home'), '從通知直接打開的那段聊天：返回就是回原本的畫面');
  ok(errs.length === 0, '沒有程式錯誤', errs);
  await ctx.close();
}

/* ================= 單獨打開：三種寬度 ================= */
async function sizes() {
  for (const [w, h, name] of [[390, 844, '手機'], [820, 1180, '平板'], [1280, 800, '桌機']]) {
    console.log('\n單獨打開（' + name + ' ' + w + ' 寬）');
    const { ctx, p, errs } = await open(w, h);
    const hf = await page(p, 'Library.html');
    await until(() => hf.evaluate(() => window.YWHub && YWHub.S.list.length >= 30), '載入角色', 30000);
    await sleep(600);
    const L = await hf.evaluate(() => {
      const vis = (id) => { const e = document.getElementById(id); if (!e) return false; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getBoundingClientRect().width > 0; };
      const r = document.getElementById('lbroot');
      return { side: vis('hbside'), rail: vis('hbrail'), bnav: vis('hbbnav'), tnav: !!document.querySelector('.hb-tnav') && getComputedStyle(document.querySelector('.hb-tnav')).display !== 'none', over: r.scrollWidth > r.clientWidth + 1, sbh: Math.round(document.querySelector('.hb-sbox').getBoundingClientRect().height), sr: getComputedStyle(document.querySelector('.hb-sbox')).borderRadius };
    });
    ok(!L.over, '沒有左右溢出', L);
    ok(L.sbh === 52 && L.sr === '14px', '搜尋欄高 52、圓角 14', L);
    if (w < 600) ok(L.bnav && !L.side && !L.rail, '手機：底部導覽，沒有側欄', L);
    else if (w < 1024) ok(!L.side && !L.rail, '平板：篩選收起來（按鈕打開）', L);
    else ok(L.side && L.rail && L.tnav && !L.bnav, '桌機：左邊固定篩選、右邊熱門、上方導覽', L);
    await shot(p, 'size-' + w + '-home');
    await hf.fill('#lbq', '古代'); await hf.press('#lbq', 'Enter');
    await until(() => hf.$('#hbmain .hb-card'), '有結果');
    await sleep(500);
    const cols = await hf.evaluate(() => { const g = document.querySelector('#hbmain .hb-grid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0; });
    if (w < 600) ok(cols === 2, '手機：兩欄', cols);
    else if (w < 1024) ok(cols >= 2 && cols <= 3, '平板：兩到三欄', cols);
    else ok(cols >= 3, '桌機：三欄以上（左右有篩選和熱門）', cols);
    await shot(p, 'size-' + w + '-results');
    if (w >= 1024) {
      // 比較：從兩張卡的「⋯」加入，再打開比較
      for (let i = 0; i < 2; i++) {
        await hf.click('#hbmain .hb-card:nth-child(' + (i + 1) + ') [data-a="card-menu"]');
        await hf.waitForSelector('.hb-menu [data-a="cmp"]');
        await hf.click('.hb-menu [data-a="cmp"]');
        await sleep(250);
      }
      ok((await hf.evaluate(() => YWHub.S.cmp.length)) === 2, '從卡片的「⋯」加入比較（兩位）', await hf.evaluate(() => YWHub.S.cmp));
      await hf.evaluate(() => YWHub.openView('compare'));
      await sleep(400);
      const cmpCols = await hf.evaluate(() => document.querySelectorAll('#hbmain .hb-cmp th[data-id], #hbmain .hb-cmp .hd, #hbmain [data-a="open"]').length);
      ok(cmpCols >= 2, '比較頁並排兩位', cmpCols);
      await shot(p, 'size-' + w + '-compare');
      await hf.evaluate(() => YWHub.openView(''));
      await hf.fill('#lbq', '古代'); await hf.press('#lbq', 'Enter');
      await sleep(400);
    }
    if (w >= 600 && w < 1024) {
      await hf.click('#hbmain [data-a="filters"]');
      await until(() => hf.$('.hb-drawer.hb-filter'), '平板：篩選從旁邊滑出來');
      await shot(p, 'size-' + w + '-filter');
      await hf.click('.hb-filter [data-a="layer-x"]').catch(() => {});
    }
    // 空狀態
    await hf.fill('#lbq', '喵喵星人火箭'); await hf.press('#lbq', 'Enter');
    await until(() => hf.$('#hbmain .hb-empty'), '找不到時有空狀態');
    ok(!!(await hf.$('#hbmain .hb-empty button')), '空狀態有下一步可以按');
    await shot(p, 'size-' + w + '-empty');
    ok(errs.length === 0, '沒有程式錯誤', errs);
    await ctx.close();
  }
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
for (const t of [chatTab, sizes]) {
  try { await t(); }
  catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
}
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
