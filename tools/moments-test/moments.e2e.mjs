/* 朋友圈接上 App 裡真的角色（os/moments-live.js）＋刪角色之後各處一起清（os/char-gone.js）
   用法：node tools/moments-test/moments.e2e.mjs（MOM_SHOTS=資料夾 可以指定截圖位置）
   做的事：本機伺服器 → 示範帳號進 App → 先打開朋友圈（存下設計稿的示範動態）→ 刪掉所有官方角色、建一位自己的角色 →
   再打開朋友圈：好友名單、「誰會發動態」、動態、通知、分組都只剩自己的角色；示範好友（玄、喬安、媽媽、林主任）不再出現 →
   角色寫的朋友圈（/api/feed）拉進來、留言同步、你的公開動態送到後端 → 刪掉這位角色：朋友圈本機資料一起清、論壇補刪排進佇列。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.MOM_SHOTS ? resolve(process.env.MOM_SHOTS) : mkdtempSync(join(tmpdir(), 'moments-'));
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 400))); } };

const DEMO_NAMES = ['沈硯', '江逾白', '顧聞舟', '玄', '喬安', '媽媽', '林主任'];
const DEMO_KEYS = ['yan', 'bai', 'zhou', 'xuan', 'qiao', 'mom', 'boss'];
let BR, BASE;
async function open() {
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block' });
  // 不連外：模型、雲端一律擋掉
  await ctx.route(/\.invalid\//, (r) => r.abort());
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  p.on('frameattached', () => {});
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.guide.offer.v1': '1', 'warmth.beta.welcome.v1': '1', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.YWCharGone, null, { timeout: 60000 });
  await sleep(1500);
  return { ctx, p, errs };
}
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function moments(p) {
  await p.evaluate(() => WarmthOS.nav('Moments.dc.html', {}));
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, 'Moments'); if (!fr) await sleep(100); }
  if (!fr) throw new Error('沒有打開朋友圈');
  await fr.waitForFunction(() => window.WOS && WOS.instance && WOS.instance() && WOS.instance().state && WOS.instance().state.data, null, { timeout: 20000 });
  await sleep(2200);
  return fr;
}
const home = async (p) => { await p.evaluate(() => WarmthOS.home && WarmthOS.home()); await sleep(900); };
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(400); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const snap = (fr) => fr.evaluate(() => {
  const I = WOS.instance(), d = I.state.data, ks = new Set();
  d.posts.forEach((p) => { ks.add(p.by); p.likes.forEach((k) => ks.add(k)); p.seen.forEach((k) => ks.add(k)); p.comments.forEach((c) => { ks.add(c.by); if (c.to) ks.add(c.to); }); });
  (d.notes || []).forEach((n) => ks.add(n.by));
  (d.groups || []).forEach((g) => g.mem.forEach((k) => ks.add(k)));
  return { npcs: I.NPCS.slice(), who: Object.keys(I.WHO).map((k) => k + ':' + I.WHO[k].who), keys: [...ks], posts: d.posts.map((p) => ({ id: p.id, by: p.by, srv: p.srv || '', text: p.text, comments: p.comments.map((c) => c.by + '>' + c.text) })) };
});

async function checkFeedVisibility(page, characterId) {
  await page.evaluate(id => {
    const db = YWVecMemApp.db, now = Date.now();
    db.run("INSERT INTO posts(id, author_type, author_id, content, repost_of, created_at) VALUES('visibility-share','user','user','保留我的轉發說明','visibility-0',?)", now);
    for (let n = 0; n < 35; n++) {
      db.run("INSERT INTO posts(id, author_type, author_id, content, created_at) VALUES(?, 'character', ?, '#qaHiddenTopic', ?)", 'visibility-' + n, id, now + n + 1);
    }
    db.run("INSERT INTO comments(id, post_id, author_type, author_id, content, created_at) VALUES('visibility-comment','visibility-share','character',?,'角色留言',?)", id, now);
    db.run("INSERT INTO comments(id, post_id, author_type, author_id, content, reply_to, created_at) VALUES('visibility-reply','visibility-share','user','user','我的留言','visibility-comment',?)", now + 1);
    db.run("INSERT INTO angel_stories(id, author_type, author_id, content, bg, created_at) VALUES('visibility-story','character',?,'測試動態','#111111',?)", id, now);
  }, characterId);
  const block = body => api(page, '/api/characters/' + encodeURIComponent(characterId) + '/block', { body });
  const shared = async () => (await api(page, '/api/angel/posts?tab=mine')).body.find(row => row.id === 'visibility-share');
  const unread = async () => (await api(page, '/api/feed/unread')).body.commentIds;
  const stories = async () => (await api(page, '/api/angel/stories')).body.some(row => row.items.some(item => item.id === 'visibility-story'));
  const topics = async () => (await api(page, '/api/angel/explore')).body.topics.some(row => row.tag === 'qaHiddenTopic');
  const before = await shared();
  ok(before.repost?.content === '#qaHiddenTopic' && before.comments.length === 2 && (await unread()).includes('visibility-comment') && await stories() && await topics(), '隱藏前可見原文、留言、未讀、限動與熱門標籤');
  await block({ on: true, hideFeed: true });
  const view = await shared();
  ok(view.content === '保留我的轉發說明' && view.repost === null && view.comments.length === 1 && view.comments[0].content === '我的留言' && view.comments[0].replyTo === null, '隱藏後保留自己的轉發及留言，收起對方的原文與回覆連結', view);
  for (const path of ['/api/feed', '/api/angel/posts']) {
    const rows = (await api(page, path)).body;
    ok(rows.some(row => row.id === 'visibility-share') && rows.every(row => row.authorId !== characterId), path + ' 略過 35 則隱藏貼文後仍能讀到較早的可見內容');
  }
  ok(!(await unread()).includes('visibility-comment') && !await stories() && !await topics(), '隱藏後未讀、限動與熱門標籤不再顯示該角色的測試內容');
  const reshare = await api(page, '/api/angel/posts/visibility-share/share', { body: { text: '再次轉發' } });
  ok(reshare.status === 404, '隱藏來源的轉發不能再轉傳原文', reshare.status);
  await block({ on: true, hideFeed: false });
  const restored = await shared();
  ok(restored.repost?.content === '#qaHiddenTopic' && restored.comments[1]?.replyTo === 'visibility-comment' && await stories(), '保留封鎖但選擇顯示動態後，可讀回原有貼文與留言串');
  await block({ on: false });
}

async function checkDraft(fr) {
  const stored = () => fr.evaluate(() => JSON.parse(localStorage.getItem('warmth.moments')));
  const save = async () => {
    const composer = fr.getByRole('dialog', { name: '發布動態' });
    // 重載後編輯器會從底部滑入，確認按鈕整個露出後再從畫面點擊。
    await composer.evaluate(async el => {
      await Promise.all(el.getAnimations().map(animation => animation.finished));
    });
    const button = composer.getByRole('button', { name: '存草稿', exact: true });
    const area = await button.boundingBox();
    const bar = await fr.page().locator('.wos-win.top .wos-homebar').boundingBox();
    ok(area && bar && area.y + area.height <= bar.y, '存草稿按鈕完整避開主畫面手勢區', {area, bar});
    await button.click();
  };
  await fr.evaluate(() => WOS.instance().openComp({ text: '草稿第一版', vis: 'me' }));
  await save();
  const first = (await stored()).drafts[0];
  ok(first?.cd.text === '草稿第一版', '存草稿按鈕回應時，已可從本機讀出第一版');
  await fr.evaluate(() => WOS.instance().cdSet({ text: '草稿第二版' }));
  await save();
  let data = await stored();
  ok(data.drafts.length === 1 && data.drafts[0].id === first.id && data.drafts[0].cd.text === '草稿第二版', '重複保存沿用同一份草稿');
  await fr.evaluate(id => WOS.instance().useDraft(id), first.id);
  await fr.evaluate(() => WOS.instance().cdSet({ text: '尚未保存的修改' }));
  await Promise.all([fr.waitForNavigation(), fr.evaluate(() => location.reload())]);
  await fr.waitForFunction(() => window.WOS?.instance()?.state?.data);
  data = await stored();
  ok(data.drafts[0]?.cd.text === '草稿第二版', '打開草稿後直接重整仍保留已保存版本');
  await fr.evaluate(() => WOS.instance().openComp());
  await fr.evaluate(id => WOS.instance().useDraft(id), first.id);
  await fr.evaluate(() => {
    const inst = WOS.instance();
    inst.cdSet({ text: '編輯器的第三版' });
    window.realDraftStorage = inst.ls;
    inst.ls = () => ({ setItem() { throw new DOMException('full', 'QuotaExceededError'); } });
  });
  await save();
  await fr.waitForFunction(() => WOS.instance().state.toast?.text?.includes('無法寫入'));
  await fr.getByRole('dialog', { name: '發布動態' }).getByRole('button', { name: '發布', exact: true }).click();
  data = await stored();
  ok(await fr.evaluate(() => WOS.instance().state.cd?.text === '編輯器的第三版' && WOS.instance().state.toast.text.includes('無法寫入')) && data.drafts[0].cd.text === '草稿第二版', '空間不足時保留舊版本、目前編輯及失敗提示');
  await fr.evaluate(() => { WOS.instance().ls = window.realDraftStorage; });
  await fr.getByRole('dialog', { name: '發布動態' }).getByRole('button', { name: '發布', exact: true }).click();
  data = await stored();
  ok(!data.drafts.some(x => x.id === first.id) && data.posts.some(x => x.text === '編輯器的第三版' && x.vis === 2), '重試成功後私密貼文和草稿移除一起寫入');
  await fr.evaluate(() => WOS.instance().openComp({ text: '半小時後的貼文', sched: 'm30', vis: 'me' }));
  await save();
  await fr.getByRole('dialog', { name: '發布動態' }).getByRole('button', { name: '排程', exact: true }).first().click();
  data = await stored();
  ok(!data.drafts.length && data.sched.some(job => job.post.text === '半小時後的貼文' && job.at > Date.now()), '排程與草稿移除一起寫入，保留未來的發布時間');
}

async function checkFreshPublish(page, fr) {
  const stored = () => fr.evaluate(() => JSON.parse(localStorage.getItem('warmth.moments') || '{}'));
  const failWrites = () => fr.evaluate(() => {
    const i = WOS.instance(), storage = i.ls();
    i.ls = () => ({ getItem: key => storage.getItem(key), setItem() { throw new DOMException('full', 'QuotaExceededError'); } });
  });
  const allowWrites = () => fr.evaluate(() => { delete WOS.instance().ls; });
  const dialog = fr.getByRole('dialog', { name: '發布動態' });
  const text = '未存草稿的公開貼文', scheduled = '未存草稿的排程';
  const plaza = async () => (await api(page, '/api/angel/posts?q=' + encodeURIComponent(text))).body.filter(p => p.content === text);
  await fr.evaluate(text => WOS.instance().openComp({ text }), text);
  await failWrites();
  await dialog.getByRole('button', { name: '發布', exact: true }).click();
  ok(await dialog.isVisible() && (await stored()).posts.every(p => p.text !== text) && !(await plaza()).length, '新公開貼文寫入失敗時保留編輯器，廣場也沒有副本');
  await allowWrites();
  await dialog.getByRole('button', { name: '發布', exact: true }).click();
  await fr.waitForFunction(text => WOS.instance().state.data.posts.some(p => p.text === text && p.srv), text);
  ok((await stored()).posts.filter(p => p.text === text).length === 1 && (await plaza()).length === 1, '重試成功後本機與廣場各有一份公開貼文');
  await fr.evaluate(text => WOS.instance().openComp({ text, sched: 'm30', vis: 'me' }), scheduled);
  await failWrites();
  await dialog.getByRole('button', { name: '排程', exact: true }).first().click();
  ok(await dialog.isVisible() && !(await stored()).sched.some(job => job.post.text === scheduled), '新排程寫入失敗仍可編輯且不會產生工作');
  await allowWrites();
  await dialog.getByRole('button', { name: '排程', exact: true }).first().click();
  const data = await stored();
  ok(data.sched.filter(job => job.post.text === scheduled && job.at > Date.now()).length === 1 && !data.posts.some(p => p.text === scheduled), '排程重試即時寫入一筆未來工作，貼文仍待發布');
}

async function checkMomentAudience(page, fr) {
  const text = '#範圍回歸 天氣日記';
  await fr.evaluate(text => WOS.instance().openComp({ text }), text);
  await fr.getByRole('dialog', { name: '發布動態' }).getByRole('button', { name: '發布', exact: true }).click();
  const source = await fr.evaluate(text => JSON.parse(localStorage.getItem('warmth.moments')).posts.find(p => p.text === text), text);
  const postId = source.srv;
  const search = async () => (await api(page, '/api/angel/search?q=' + encodeURIComponent(text))).body.posts;
  const sharedId = (await api(page, '/api/angel/posts/' + postId + '/share', { body: { text: '看天氣的心得' } })).body.id;
  const share = async () => (await api(page, '/api/angel/posts?tab=mine')).body.find(p => p.id === sharedId);
  await api(page, '/api/posts/' + postId + '/comments', { body: { content: '原來的留言' } });
  await api(page, '/api/angel/posts/' + postId + '/save', { body: {} });
  await page.evaluate(id => {
    const db = YWVecMemApp.db, now = Date.now();
    db.run("INSERT INTO angel_notes(id,kind,title,body,ref,created_at) VALUES('audience-note','comment','留言','原文提醒',?,?)", id, now);
    db.run("INSERT INTO jobs(id,type,run_at,payload,created_at) VALUES('audience-job','char_comment',?,?,?)", now + 86400000, JSON.stringify({ postId: id }), now);
  }, postId);
  const backup = (await api(page, '/api/angel/export')).body;
  ok((await search()).some(p => p.id === postId && p.saved) && (await share()).repost?.content === text, '公開原文、收藏與轉發在廣場能透過同一編號取得');
  await fr.evaluate(id => WOS.instance().setState({ sheet: 'menu', arg: id }), source.id);
  const next = () => fr.getByRole('button', { name: /誰可以看/ }).click();
  await fr.evaluate(() => {
    const i = WOS.instance(), storage = i.ls();
    i.ls = () => ({ getItem: key => storage.getItem(key), setItem() { throw new DOMException('full', 'QuotaExceededError'); } });
  });
  await next();
  const afterFailure = await fr.evaluate(id => JSON.parse(localStorage.getItem('warmth.moments')).posts.find(p => p.id === id).vis, source.id);
  ok(afterFailure === 0 && (await search()).some(p => p.id === postId) && (await share()).repost?.content === text, '本機寫入失敗時廣場、轉發及可見範圍一起回滾');
  await fr.evaluate(() => { delete WOS.instance().ls; });
  await next();
  const feed = (await api(page, '/api/feed')).body;
  const exported = (await api(page, '/api/angel/export')).body;
  const notes = (await api(page, '/api/angel/notes')).body.items;
  const topic = (await api(page, '/api/angel/explore')).body.topics;
  const hiddenShare = await share();
  ok(!(await search()).some(p => p.id === postId) && !feed.some(p => p.id === postId) && !topic.some(t => t.tag === '範圍回歸') && hiddenShare.repost === null && hiddenShare.content === '看天氣的心得', '部分可見會收起廣場、搜尋、熱門標籤與轉發引用，保留轉發者自己的文字');
  ok(!exported.posts.some(p => p.id === postId) && !exported.comments.some(c => c.post_id === postId) && !exported.notes.some(n => n.ref === postId) && !notes.some(n => n.ref === postId), '收起後的貼文、留言和通知不出現在廣場備份或通知中心');
  await next();
  const merged = await api(page, '/api/angel/import', { body: backup });
  const state = await page.evaluate(() => YWVecMemApp.db.get("SELECT status FROM jobs WHERE id='audience-job'").status);
  ok(merged.status === 200 && !(await search()).length && state === 'cancelled', '僅自己可見期間合併舊備份仍保留隱私，尚未開始的角色留言已取消');
  await next();
  const restored = (await search()).find(p => p.id === postId);
  ok(restored?.saved && restored.comments.some(c => c.content === '原來的留言') && (await share()).repost?.id === postId, '恢復公開沿用原編號，收藏、留言及轉發預覽一併恢復');
  await fr.evaluate(id => WOS.instance().delPost(id), source.id);
  const past = await api(page, '/api/angel/import', { body: backup });
  ok(past.status === 200 && !(await search()).length && (await share()).repost === null, '刪除後重匯舊廣場備份仍收起原文與引用');
}

async function checkLegacyMirrors(page) {
  const back = page.getByRole('button', { name: '回到 WARMTH OS 桌面' });
  if (await back.isVisible()) await back.click();
  const text = '舊版廣場副本測試';
  const make = async () => (await api(page, '/api/posts', { body: { content: text } })).body.id;
  const storyId = await make(), privateId = await make(), unrelated = await make();
  const fr = await moments(page);
  await fr.evaluate(({ storyId, privateId, text }) => {
    const i = WOS.instance(), now = Date.now(), first = i.nid(), second = i.nid();
    const base = { by: 'me', text, imgs: [], likes: [], comments: [], hide: [], seen: [], at: now };
    i.storeMoments({ ...i.state.data, seq: second, posts: [
      { ...base, id: first, srv: storyId, t: 'story', exp: now + 3600000, vis: 0 },
      { ...base, id: second, srv: privateId, t: 'text', vis: 2 },
      ...i.state.data.posts
    ] });
  }, { storyId, privateId, text });
  await page.evaluate(() => window.__yuwenLocal.flush());
  await page.goto(BASE + '/index.html?from=intro');
  try { await page.waitForFunction(() => !!window.YWMomentsFeed && !!window.__yuwenLocal, null, { timeout: 12000 }); }
  catch (error) {
    console.log('重開測試畫面', await page.evaluate(() => [location.pathname, location.hash, document.getElementById('boot')?.innerText, document.body.innerText.slice(0, 300)]));
    throw error;
  }
  const matches = (await api(page, '/api/angel/search?q=' + encodeURIComponent(text))).body.posts;
  const groups = (await api(page, '/api/angel/stories')).body;
  ok(matches.length === 1 && matches[0].id === unrelated, '重開後依舊版原稿編號收起一般貼文副本，內容相同的獨立貼文仍在');
  ok(groups.some(group => group.authorType === 'user' && group.items.some(item => item.content === text)), '未到期的舊版公開限動從限動入口讀取');

  const current = await moments(page);
  await current.evaluate(({ text }) => WOS.instance().openComp({ text }), { text: '開著的搜尋畫面驗證' });
  await current.getByRole('dialog', { name: '發布動態' }).getByRole('button', { name: '發布', exact: true }).click();
  const id = await current.evaluate(() => WOS.instance().state.data.posts.find(p => p.text === '開著的搜尋畫面驗證').id);
  await page.evaluate(() => WarmthOS.openApp('#/feed/explore?q=' + encodeURIComponent('開著的搜尋畫面驗證')));
  const onboarding = page.getByRole('button', { name: /跳過教學/ });
  if (await onboarding.isVisible()) await onboarding.click();
  const post = page.locator('article.an-post').filter({ hasText: '開著的搜尋畫面驗證' });
  await post.waitFor();
  // Withdrawal invalidates the displayed result immediately. Hold the real
  // lookup so the loading state cannot be mistaken for the final empty state.
  await page.evaluate(() => {
    const local = window.fetch;
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    window.momentLookup = { ready: false, release() { window.fetch = local; release(); } };
    window.fetch = async (input, init) => {
      const url = new URL(input.url || input, location.href);
      const response = await local(input, init);
      if (url.pathname === '/api/angel/search' && url.searchParams.get('q') === '開著的搜尋畫面驗證') {
        window.momentLookup.ready = true;
        await wait;
      }
      return response;
    };
  });
  try {
    await current.evaluate(id => WOS.instance().changeVisibility(id), id);
    await post.waitFor({ state: 'detached', timeout: 10000 });
    await page.waitForFunction(() => window.momentLookup.ready);
    await page.getByText('搜尋中…', { exact: true }).waitFor();
    ok(await post.count() === 0, '搜尋更新期間已收起剛改為部分可見的原文');
  } finally {
    await page.evaluate(() => { window.momentLookup.release(); delete window.momentLookup; });
  }
  await page.getByText('找不到相關貼文。', { exact: true }).waitFor({ timeout: 10000 });
  ok(await post.count() === 0, '已開啟的 ANGEL.NET 搜尋頁更新完成後也不再顯示原文');
}

async function checkFeedRetention(page) {
  const back = page.getByRole('button', { name: '回到 WARMTH OS 桌面' });
  if (await back.isVisible()) await back.click();
  const character = (await api(page, '/api/characters', { body: { name: '晴禾', data: { age: 25, persona: '喜歡記錄日常' } } })).body.character;
  const fr = await moments(page);
  await fr.waitForFunction(() => WOS.instance().NPCS.some(k => WOS.instance().WHO[k].who === '晴禾'));
  const fixture = await fr.evaluate(() => {
    const i = WOS.instance(), by = i.NPCS.find(k => i.WHO[k].who === '晴禾');
    const now = Date.now(), base = { t: 'text', imgs: [], likes: [], comments: [], hide: [], seen: [], vis: 0 };
    const owner = i.publishPost({ ...base, by: 'me', text: '早期的公開原稿', at: now - 7200000 });
    const d = i.state.data, make = (text, fields = {}) => ({ ...base, by, text, id: i.nid(), auto: true, at: now - 3600000, ...fields });
    const saved = make('已收藏的舊貼文'), reply = make('有自己的留言', { comments: [{ by: 'me', text: '我的留言', to: null }] });
    const source = make('草稿的引用來源'), disposable = make('舊的自動快取');
    const recent = Array.from({ length: 205 }, (_, n) => make('近期測試 ' + n, { at: now - n }));
    const posts = [...recent, saved, reply, source, disposable, ...d.posts];
    const next = { ...d, seq: i._seq, posts, saved: { ...d.saved, [saved.id]: true }, drafts: [...d.drafts, { id: 'retention-draft', at: now, cd: { t: 'text', text: '轉發草稿', ref: source.id } }] };
    i.storeMoments(next);
    const short = i.retainFeed(posts, next, 160);
    return { owner, srv: i.post(owner).srv, ids: [owner, saved.id, reply.id, source.id], disposable: disposable.id,
      shortOk: [owner, saved.id, reply.id, source.id].every(id => short.some(p => p.id === id)) && !short.some(p => p.id === disposable.id) };
  });
  ok(fixture.shortOk, '160 則快取上限保留自己的原稿、收藏、留言與草稿引用');
  await page.evaluate(characterId => YWVecMemApp.db.run("INSERT INTO posts(id,author_type,author_id,content,created_at) VALUES('retention-pull','character',?,'驗證下拉更新',?)", characterId, Date.now()), character.id);
  await fr.evaluate(() => WOS.instance().refresh());
  await fr.waitForFunction(() => WOS.instance().state.data.posts.some(p => p.srv === 'retention-pull'));
  await fr.waitForFunction(() => JSON.parse(localStorage.getItem('warmth.moments')).posts.some(p => p.srv === 'retention-pull'));
  const persisted = await fr.evaluate(() => JSON.parse(localStorage.getItem('warmth.moments')).posts.map(p => p.id));
  ok(fixture.ids.every(id => persisted.includes(id)) && !persisted.includes(fixture.disposable), '超過 200 則後實際下拉更新並重新讀檔，受保護的貼文都還在');
  await fr.evaluate(id => WOS.instance().changeVisibility(id), fixture.owner);
  const restoredSearch = (await api(page, '/api/angel/search?q=' + encodeURIComponent('早期的公開原稿'))).body.posts;
  ok(!restoredSearch.some(p => p.id === fixture.srv), '更新後仍能從原稿收回早期公開貼文的廣場副本');
}

async function checkStories(page, fr) {
  const text = '第八批排程限動';
  const own = async () => (await api(page, '/api/angel/stories')).body.find(group => group.authorType === 'user')?.items || [];
  await fr.evaluate(text => WOS.instance().openComp({ t: 'story', text, imgs: [{ k: 'sky' }], sched: 'm30' }), text);
  await fr.getByRole('dialog', { name: '發布動態' }).getByRole('button', { name: '排程', exact: true }).first().click();
  await fr.waitForFunction(text => WOS.instance().state.data.sched.some(job => job.post.text === text), text);
  ok(!(await own()).some(item => item.content === text), '排程等待期間，ANGEL.NET 尚未出現限動');
  await fr.evaluate(text => {
    const i = WOS.instance();
    i.setData(d => ({ ...d, sched: d.sched.map(job => job.post.text !== text ? job :
      { ...job, at: Date.now() - 1000, post: { ...job.post, exp: Date.now() - 5000 } }) }));
  }, text);
  await fr.evaluate(() => WOS.instance().clock());
  await fr.waitForFunction(text => window.WarmthMomentsStories.publicItems(Date.now()).some(x => x.content === text), text);
  const story = (await own()).find(item => item.content === text);
  ok(story && story.expiresAt - story.createdAt === 86400000 && story.images[0]?.preset === 'sky', '舊排程從實際發布起算 24 小時，並保留選取的相片');
  const feed = (await api(page, '/api/angel/posts?q=' + encodeURIComponent(text))).body;
  ok(!feed.some(item => item.content === text), '限動不會另存為一般貼文');
  // 朋友圈的 ANGEL.NET 按鈕 12/17 起打開新版（os/Angel.html，見 checkAngelEntry）；舊版廣場還在，這裡直接打開舊版看限動副本
  await fr.evaluate(() => WOS.openApp('#/feed'));
  const onboarding = page.getByRole('button', { name: /跳過教學/ });
  if (await onboarding.isVisible()) await onboarding.click();
  const ownRing = page.locator('.an-stories .an-story.has').first();
  await ownRing.click({ timeout: 10000 });
  await page.getByText('自己發布 · 24 小時後消失', { exact: true }).waitFor();
  ok(await page.getByRole('img', { name: '清晨天色' }).isVisible() && await page.getByText(text, { exact: true }).isVisible(), '舊版 ANGEL.NET 廣場仍可查看自己的限時文字與相片');
  await page.getByRole('button', { name: '回到 WARMTH OS 桌面' }).click();
  const id = await fr.evaluate(text => WOS.instance().state.data.posts.find(item => item.text === text).id, text);
  await fr.evaluate(id => WOS.instance().setState({ sheet: 'menu', arg: id }), id);
  await fr.getByRole('button', { name: /誰可以看/ }).click();
  await fr.waitForFunction(text => !WarmthMomentsStories.publicItems(Date.now()).some(x => x.content === text), text);
  ok(!(await own()).some(item => item.content === text), '改為部分可見後，ANGEL.NET 立即依已儲存的範圍隱藏限動');
  await fr.getByRole('button', { name: /誰可以看/ }).click();
  await fr.getByRole('button', { name: /誰可以看/ }).click();
  await fr.waitForFunction(text => WarmthMomentsStories.publicItems(Date.now()).some(x => x.content === text), text);
  const end = await fr.evaluate(expiresAt => [expiresAt - 1, expiresAt].map(now => WarmthMomentsStories.publicItems(now).some(x => x.content === '第八批排程限動')), story.expiresAt);
  ok(end[0] && !end[1] && (await own()).find(item => item.content === text)?.expiresAt === story.expiresAt, '恢復公開沿用原到期時間，到期當刻消失');
  await fr.evaluate(id => WOS.instance().delPost(id), id);
  await fr.waitForFunction(text => !WarmthMomentsStories.publicItems(Date.now()).some(x => x.content === text), text);
  ok(!(await own()).some(item => item.content === text), '刪除限動後 ANGEL.NET 也讀不到');
}

async function checkStoryExpiry(fr) {
  const ids = await fr.evaluate(() => {
    const i = WOS.instance(), d = i.state.data, id = i.nid(), ref = i.nid(), now = Date.now();
    const story = { id, by: 'me', t: 'story', text: '相冊限動原文', at: now, exp: now + 60000, imgs: [{ k: 'sky' }], likes: [], comments: [], hide: [], seen: [], vis: 0 };
    const repost = { ...story, id: ref, t: 'repost', text: '保留轉發者的文字', imgs: [], ref: id, refSnap: { by: 'me', text: story.text, k: 'sky' } };
    i.storeMoments({ ...d, seq: ref, posts: [story, repost, ...d.posts], saved: { ...d.saved, [id]: true },
      foot: [{ t: 'like', post: id, at: now }, ...d.foot], notes: [{ by: 'me', text: '留言提醒內容', post: id, at: now, rel: true }, ...d.notes] });
    i.setState({ page: 'me', ptab: 'album' });
    return { id, ref };
  });
  await fr.locator('.alg button').first().click();
  await fr.waitForFunction(id => WOS.instance().state.view?.id === id, ids.id);
  const before = await fr.evaluate(({ id, ref }) => {
    const i = WOS.instance();
    return i.overlayVals().vw.on && i.pvm(i.post(ref)).ref.text === '相冊限動原文' && i.panelVals().pn.nlist[0].text === '留言提醒內容';
  }, ids);
  ok(before, '到期前可從個人相冊開啟限動圖片，轉發及通知能顯示原內容');
  await fr.evaluate(id => WOS.instance().patch(id, () => ({ exp: Date.now() + 300 })), ids.id);
  await fr.waitForFunction(() => !WOS.instance().state.view, null, { timeout: 4000 });
  const check = await fr.evaluate(({ id, ref }) => {
    const i = WOS.instance(), { pg, vw } = i.overlayVals(), data = i.state.data;
    const repost = i.pvm(i.post(ref)), note = i.panelVals().pn.nlist[0];
    return { retained: data.posts.some(p => p.id === id), hidden: !i.post(id) && !vw.on, albumSize: pg.album.length,
      expectedPhotos: data.posts.filter(p => p.by === 'me' && p.t !== 'story').flatMap(p => p.imgs || []).length,
      refGone: repost.ref.gone && !repost.ref.hasBg && repost.text === '保留轉發者的文字',
      foot: pg.foot[0].text, note: note.text, thumb: note.thumb };
  }, ids);
  ok(check.retained && check.hidden && check.albumSize === check.expectedPhotos, '圖片開啟期間到期會自動關閉，個人相冊移除縮圖且保留本機原稿', check);
  ok(check.refGone && check.foot === '動態已失效' && check.note === '原動態已失效' && check.thumb === '已失效', '到期後轉發保留作者文字，足跡與通知會收起原文及縮圖', check);
  await fr.locator('.ptabs').getByRole('button', { name: '收藏', exact: true }).click();
  const saved = await fr.evaluate(id => WOS.instance().overlayVals().pg.saved.some(p => p.id === id), ids.id);
  ok(!saved && !(await fr.getByText('相冊限動原文', { exact: true }).count()), '個人收藏不再提供已到期限動', saved);
  await fr.evaluate(() => WOS.instance().setState({ page: '', panel: 'notes' }));
  await fr.locator('[aria-label="互動消息"] .note').first().click();
  ok(await fr.evaluate(() => WOS.instance().state.sheet !== 'post' && WOS.instance().state.toast.text === '動態已失效'), '從舊通知點回已到期限動時會提示失效');
  await fr.locator('[aria-label="互動消息"]').getByRole('button', { name: '關閉' }).click();
}

async function checkAngelImport(page) {
  const post = text => api(page, '/api/posts', { body: { content: text } });
  const backup = async () => (await api(page, '/api/angel/export')).body;
  const restore = (data, mode) => api(page, '/api/angel/import' + (mode ? '?mode=' + mode : ''), { body: data });
  const original = (await post('備份回滾測試')).body.id;
  const file = await backup();
  const newer = (await post('備份之後的貼文')).body.id;
  const extra = { ...file.posts.find(row => row.id === original), id: 'angel-import-test' };
  file.posts.push(extra);
  const first = await restore(file), second = await restore(file);
  let data = await backup();
  ok(first.status === 200 && first.body.counts.posts === 1 && second.body.counts.posts === 0 && data.posts.some(row => row.id === newer), '合併保留較新的本機貼文，重複匯入不會增加副本', [first, second]);
  const invalid = { ...file, notes: null };
  ok((await restore(invalid, 'replace')).status === 400, '缺少必要清單的備份在取代前遭拒');
  const broken = structuredClone(file);
  broken.comments.push({ id: 'invalid-comment', post_id: original, author_type: 'user', author_id: 'user', created_at: Date.now() });
  const failed = await restore(broken, 'replace');
  data = await backup();
  ok(failed.status === 400 && data.posts.some(row => row.id === newer) && !data.comments.some(row => row.id === 'invalid-comment'), '取代到最後一張表才失敗，原來的貼文與留言仍完整');
  await page.evaluate(() => {
    const db = YWVecMemApp.db;
    db.run("INSERT INTO posts(id,author_type,author_id,content,saved,created_at) VALUES('outside-backup', 'character','qa','角色原文',1,?)", Date.now());
    db.run("INSERT INTO comments(id,post_id,author_type,author_id,content,created_at) VALUES('outside-comment','outside-backup','user','user','角色貼文下的留言',?)", Date.now());
  });
  const replaced = await restore(file, 'replace');
  data = await backup();
  const outside = await page.evaluate(() => [YWVecMemApp.db.get("SELECT saved FROM posts WHERE id='outside-backup'")?.saved, YWVecMemApp.db.get("SELECT content FROM comments WHERE id='outside-comment'")?.content]);
  ok(replaced.status === 200 && !data.posts.some(row => row.id === newer) && data.posts.some(row => row.id === original) && outside[0] === 1 && outside[1] === '角色貼文下的留言', '明確取代能還原備份；角色原文、收藏及其底下的留言仍在', [replaced.status, outside]);
  await page.evaluate(() => WarmthOS.openApp('#/feed/settings'));
  const onboarding = page.getByRole('button', { name: /跳過教學/ });
  if (await onboarding.isVisible()) await onboarding.click();
  const choose = page.getByRole('button', { name: '匯入 JSON 備份' });
  await choose.waitFor();
  const selected = { name: 'angel.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) };
  const pick = async () => {
    const chooser = page.waitForEvent('filechooser');
    await choose.click();
    await (await chooser).setFiles(selected);
  };
  const sentinel = (await post('透過選檔畫面驗證')).body.id;
  await pick();
  await page.getByRole('button', { name: '用備份取代現有資料…' }).click();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  ok((await backup()).posts.some(row => row.id === sentinel), '選取備份後取消取代，保留目前資料');
  await pick();
  await page.getByRole('button', { name: '合併至現有資料' }).click();
  await page.locator('.an-toast').filter({ hasText: '已匯入' }).waitFor();
  ok((await backup()).posts.some(row => row.id === sentinel), '重新選取同一份檔案可以從設定畫面合併');

}

async function checkAngelReset(page) {
  const reset = scope => api(page, '/api/angel/reset', { body: { scope } });
  await page.evaluate(() => {
    const db = YWVecMemApp.db, at = Date.now();
    for (const author of ['user', 'character', 'netizen']) {
      const id = 'reset-' + author;
      db.run('INSERT INTO posts(id,author_type,author_id,content,saved,created_at) VALUES(?,?,?,?,1,?)', id, author, author, id, at);
      db.run('INSERT INTO angel_stories(id,author_type,author_id,content,created_at) VALUES(?,?,?,?,?)', id, author, author, id, at);
      for (const commenter of ['user', 'netizen']) db.run('INSERT INTO comments(id,post_id,author_type,author_id,content,created_at) VALUES(?,?,?,?,?,?)', id + commenter, id, commenter, commenter, commenter, at);
    }
    db.run("INSERT INTO angel_notes(id,kind,title,body,created_at) VALUES('reset-note','world','測試','測試',?)", at);
    db.setSetting('angel:sim', false);
  });
  const remaining = () => page.evaluate(() => {
    const db = YWVecMemApp.db;
    return {
      authors: db.all("SELECT author_type FROM posts WHERE id LIKE 'reset-%' AND saved=1 ORDER BY author_type").map(x => x.author_type).join(','),
      stories: db.all("SELECT author_type FROM angel_stories WHERE id LIKE 'reset-%' ORDER BY author_type").map(x => x.author_type).join(','),
      comments: db.all("SELECT id FROM comments WHERE post_id LIKE 'reset-%'").length,
      notes: !!db.get("SELECT id FROM angel_notes WHERE id='reset-note'"),
      sim: db.getSetting('angel:sim', true)
    };
  });
  const before = await remaining();
  ok((await reset('unknown')).status === 400 && JSON.stringify(await remaining()) === JSON.stringify(before), '未知的重置範圍會被拒絕，資料保持原樣');
  await page.evaluate(() => {
    const db = YWVecMemApp.db, run = db.run;
    db.run = function(sql, ...values) {
      if (sql === 'DELETE FROM angel_notes') throw new Error('測試重置途中寫入失敗');
      return run.call(this, sql, ...values);
    };
  });
  let failed;
  try { failed = await reset('all'); }
  finally { await page.evaluate(() => { delete YWVecMemApp.db.run; }); }
  ok(failed.status >= 400 && JSON.stringify(await remaining()) === JSON.stringify(before), '重置途中寫入失敗，整批貼文、留言、限動與設定均回滾');
  const world = await reset('world'), partial = await remaining();
  ok(world.status === 200 && partial.authors === 'character,user' && partial.stories === 'character,user' && partial.comments === 4 && !partial.notes && !partial.sim, '重置世界保留角色和自己的原文、收藏與完整留言串', partial);
  await page.getByRole('button', { name: '重置全部資料', exact: true }).click();
  ok((await remaining()).authors === partial.authors, '設定頁開啟重置確認時仍保留原資料');
  await page.getByRole('button', { name: '確認重置' }).click();
  await page.waitForFunction(() => !YWVecMemApp.db.get("SELECT id FROM posts WHERE id='reset-user'"));
  const all = await remaining();
  ok(all.authors === 'character' && all.stories === 'character' && all.comments === 2 && all.sim, '確認全部重置後，角色貼文、收藏、限動及兩種作者的留言仍在', all);
}

// K4a（2026-12-17）：朋友圈標題下的「ANGEL.NET 動態廣場」打開新版（os/Angel.html）；旁邊小一號的「舊版社團」打開舊版社團（#/feed/clubs），
// 搬家（K4b）前原本的社團還找得到。舊版社團沒有 AI 模型時，成員不會拿範本句冒充：送出後只多你的話，畫面照實說原因、附「設定 AI 模型」。
async function checkAngelEntry(page) {
  const back = page.getByRole('button', { name: '回到 WARMTH OS 桌面' });
  if (await back.isVisible()) await back.click();
  await page.evaluate(() => YWVecMemApp.db.setSetting('angel:sim', true));   // 預設值：居民自動回覆開著
  let fr = await moments(page);
  const angel = fr.getByRole('button', { name: 'ANGEL.NET 動態廣場' }), clubs = fr.getByRole('button', { name: '舊版社團' });
  ok(await angel.isVisible() && await clubs.isVisible(), '朋友圈標題下有 ANGEL.NET 和小一號的「舊版社團」');
  const geo = await fr.evaluate(() => {
    // 可按範圍＝按鈕本身＋.yw-hit 的 ::after 延伸
    const hit = (el) => { const r = el.getBoundingClientRect(), a = getComputedStyle(el, '::after'), n = (v) => parseFloat(v) || 0;
      return { l: r.left + n(a.left), t: r.top + n(a.top), r: r.right - n(a.right), b: r.bottom - n(a.bottom), w: r.width, h: r.height }; };
    const [x, y] = [...document.querySelectorAll('.ango button')].map(hit);
    return { x, y, sw: document.documentElement.scrollWidth, feed: document.getElementById('mfeed').scrollWidth, w: innerWidth };
  });
  const { x, y } = geo;
  ok(x && y && x.r - x.l >= 44 && x.b - x.t >= 44 && y.r - y.l >= 44 && y.b - y.t >= 44, '兩個入口的可按範圍都至少 44×44', geo);
  ok(x && y && (x.r <= y.l || y.r <= x.l || x.b <= y.t || y.b <= x.t), '兩個入口的可按範圍不重疊', geo);
  ok(x && y && y.w * y.h < x.w * x.h, '「舊版社團」比 ANGEL.NET 小一號', geo);
  ok(geo.sw <= geo.w && geo.feed <= geo.w, '手機寬度沒有橫向捲動', geo);
  await shot(page, 'angel-entry');
  await page.setViewportSize({ width: 820, height: 1180 });
  await sleep(700);
  const pad = await fr.evaluate(() => { const [a, b] = [...document.querySelectorAll('.ango button')].map((el) => el.getBoundingClientRect());
    return { row: !!a && !!b && Math.abs((a.top + a.bottom) - (b.top + b.bottom)) < 4, sw: document.documentElement.scrollWidth, w: innerWidth }; });
  ok(pad.row && pad.sw <= pad.w, 'iPad 寬度：兩個入口在同一排、沒有橫向捲動', pad);
  await shot(page, 'angel-entry-ipad');
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(500);

  // 尚未解鎖時，朋友圈也要先帶到應用中心。取得後返回同一頁再按一次。
  await angel.click();
  const pack = page.frameLocator('.wos-win.top[data-page="Market"] iframe').locator('#mk-talkpack');
  await pack.locator('[data-bi="get"]').click();
  await pack.locator('[data-bi="del"]').waitFor();
  await page.evaluate(() => WarmthOS.back());
  const feed = page.frameLocator('.wos-win.top[data-page="Moments"] iframe');
  await feed.getByRole('button', { name: 'ANGEL.NET 動態廣場' }).click();
  const an = await (await page.waitForSelector('.wos-win.top.ready[data-page="Angel"] iframe')).contentFrame();
  const hash = await page.evaluate(() => [location.hash, document.documentElement.classList.contains('wos-legacy')]);
  ok(!!an && !/^#\/feed/.test(hash[0]) && !hash[1], '「ANGEL.NET 動態廣場」打開新版（os/Angel.html），不是舊版廣場', hash);
  if (an) { await an.waitForLoadState('domcontentloaded'); await sleep(1800); }
  await shot(page, 'angel-new');

  await home(page);
  fr = await moments(page);
  await fr.getByRole('button', { name: '舊版社團' }).click();
  const opened = await page.waitForFunction(() => location.hash === '#/feed/clubs' && document.documentElement.classList.contains('wos-legacy'), null, { timeout: 10000 }).then(() => true, () => false);
  ok(opened, '「舊版社團」打開舊版社團清單（#/feed/clubs）', await page.evaluate(() => location.hash));
  const onboarding = page.getByRole('button', { name: /跳過教學/ });
  await onboarding.waitFor({ timeout: 2500 }).then(() => onboarding.click(), () => {});
  await page.locator('section.an-group').first().waitFor();
  const counts = await page.locator('section.an-group .an-members').allInnerTexts();
  ok(counts.length > 0 && counts.every((s) => /\d+ 位虛構居民/.test(s) && !/位 AI/.test(s)), '社團成員數照實標成「N 位虛構居民」，不叫 AI', counts);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '舊版社團清單在手機上沒有橫向捲動');
  await shot(page, 'legacy-clubs');

  const card = page.locator('section.an-group').first(), name = (await card.locator('h3').innerText()).trim();
  const join = card.getByRole('button', { name: '加入', exact: true });
  if (await join.isVisible()) await join.click();
  const mine = page.locator('section.an-group').filter({ has: page.locator('h3', { hasText: name }) });
  await mine.getByRole('button', { name: '已加入', exact: true }).waitFor();
  await mine.getByRole('button', { name: '開啟群聊' }).click();
  await page.waitForFunction(() => /^#\/feed\/messages\/[^/?#]+$/.test(location.hash));
  const clubId = await page.evaluate(() => decodeURIComponent(location.hash.split('/').pop()));
  const note = page.locator('.an-clubnote');
  await note.waitFor({ timeout: 10000 });
  ok(/成員暫時無法回應/.test(await note.innerText()) && /還沒有設定 AI 模型/.test(await note.innerText()), '沒有 AI 模型：打開群聊就照實說成員暫時無法回應', await note.innerText());
  const before = (await api(page, '/api/angel/clubs/' + encodeURIComponent(clubId))).body.chat;
  const said = '大家晚安，今天過得如何？';
  await page.getByRole('textbox', { name: '訊息內容' }).fill(said);
  await page.getByRole('button', { name: '送出' }).click();
  await page.locator('.an-chatline.mine').filter({ hasText: said }).last().waitFor();
  await sleep(1200);
  const after = (await api(page, '/api/angel/clubs/' + encodeURIComponent(clubId))).body.chat;
  const added = after.slice(before.length);
  ok(added.length === 1 && added[0].authorType === 'user' && added[0].content === said, '送出後群聊只多了你的話，成員沒有用範本句接話', added);
  ok(await page.locator('.an-chatline:not(.mine)').count() === before.filter((m) => m.authorType !== 'user').length, '畫面上也沒有多出成員的話');
  ok(await note.isVisible() && /成員暫時無法回應/.test(await note.innerText()), '送出後照實說原因', await note.innerText());
  const res = await api(page, '/api/angel/clubs/' + encodeURIComponent(clubId) + '/chat', { body: { text: '再說一句' } });
  ok(res.status === 200 && res.body.notice && res.body.notice.why === 'model' && res.body.notice.act === 'ai' && !res.body.chat.some((m) => m.authorType === 'netizen' && m.at > Date.now() - 60000), '後端回傳 notice（沒有模型），沒有寫成員的話', res.body && res.body.notice);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '群聊頁在手機上沒有橫向捲動');
  await shot(page, 'legacy-club-chat');

  // 以前沒有模型時寫進去的範本句：不刪，群聊裡標「範例」，訊息中心的預覽也標「範例」
  const sample = await page.evaluate(async (id) => { const tpl = '我先來報到！', who = (await (await fetch('/api/angel/clubs/' + encodeURIComponent(id))).json()).club.members[0];
    YWVecMemApp.db.run('INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)', 'cmsg_e2e_sample', id, 'netizen', who, tpl, Date.now() + 1000); return tpl; }, clubId);
  ok((await api(page, '/api/angel/clubs/' + encodeURIComponent(clubId))).body.chat.some((m) => m.content === sample && m.src === 'sample'), '後端把以前的範本句標成 sample');
  await page.getByRole('link', { name: /返回訊息/ }).click();
  const row = page.locator('a.an-trend').filter({ hasText: name });
  await row.waitFor({ timeout: 10000 });
  ok((await row.innerText()).includes(said), '送出後訊息中心的群聊預覽換成你剛說的話', await row.innerText());
  // 重新從朋友圈進舊版社團（重新讀取社團清單），再到訊息中心看預覽
  await page.getByRole('button', { name: '回到 WARMTH OS 桌面' }).click();
  await home(page);
  await (await moments(page)).getByRole('button', { name: '舊版社團' }).click();
  await page.waitForFunction(() => location.hash === '#/feed/clubs');
  await page.locator('nav').getByRole('link', { name: '訊息', exact: true }).first().click();
  await row.waitFor({ timeout: 10000 });
  ok(/範例\s*我先來報到！/.test(await row.innerText()), '訊息中心的群聊預覽標「範例」', await row.innerText());
  await shot(page, 'legacy-messages');
  await row.click();
  const old = page.locator('.an-chatline').filter({ hasText: sample });
  await old.waitFor({ timeout: 10000 });
  ok((await old.locator('.an-tag').innerText().catch(() => '')) === '範例', '群聊裡以前的範本句標「範例」，不當成成員的話');
  await note.waitFor({ timeout: 10000 });
  await shot(page, 'legacy-club-sample');

  await page.setViewportSize({ width: 820, height: 1180 });
  await sleep(900);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await note.isVisible(), 'iPad 寬度：群聊頁的原因照樣顯示、沒有橫向捲動');
  await shot(page, 'legacy-club-chat-ipad');
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(600);

  await note.getByRole('button', { name: '設定 AI 模型' }).click();
  let ai = null;
  for (let i = 0; i < 100 && !ai; i++) { ai = frameOf(page, 'AI.html'); if (!ai) await sleep(100); }
  ok(!!ai, '「設定 AI 模型」帶到 AI 設定（os/AI.html）');
  await sleep(1200);
  await shot(page, 'legacy-club-ai');
}

async function run() {
  console.log('\n朋友圈：好友換成 App 裡真的角色、刪掉的角色各處一起清');
  const { p, errs } = await open();
  if (process.argv.includes('--import')) {
    await checkAngelImport(p);
    await checkAngelReset(p);
    ok(!errs.length, '備份與重置流程沒有頁面錯誤', errs);
    return;
  }
  if (process.argv.includes('--retention')) {
    await checkFeedRetention(p);
    ok(!errs.length, '快取整理沒有頁面錯誤', errs);
    return;
  }
  if (process.argv.includes('--legacy')) {
    await checkLegacyMirrors(p);
    ok(!errs.length, '舊副本與畫面更新沒有頁面錯誤', errs);
    return;
  }
  if (process.argv.includes('--audience')) {
    await checkMomentAudience(p, await moments(p));
    ok(!errs.length, '可見範圍流程沒有頁面錯誤', errs);
    return;
  }
  if (process.argv.includes('--publish')) {
    const fr = await moments(p);
    await fr.evaluate(() => WOS.instance().storeMoments(WOS.instance().state.data));
    await checkFreshPublish(p, fr);
    ok(!errs.length, '發布流程沒有頁面錯誤', errs);
    return;
  }
  if (process.argv.includes('--expiry')) {
    await checkStoryExpiry(await moments(p));
    ok(!errs.length, '限動到期流程沒有頁面錯誤', errs);
    return;
  }
  if (process.argv.includes('--angel')) {
    await checkAngelEntry(p);
    ok(!errs.length, 'ANGEL.NET 入口與舊版社團沒有頁面錯誤', errs);
    return;
  }
  if (process.argv.includes('--stories')) {
    try { await checkStories(p, await moments(p)); }
    catch (error) {
      console.log('限動測試停留畫面', await p.evaluate(() => [location.hash, document.documentElement.className, document.querySelector('#root')?.innerText.slice(0, 460), !!document.querySelector('.an-modal')]), errs);
      throw error;
    }
    ok(!errs.length, '限動流程沒有頁面錯誤', errs);
    return;
  }

  // ---- 01 先打開一次朋友圈：存下設計稿的示範資料（模擬以前就用過朋友圈的人） ----
  let fr = await moments(p);
  await fr.evaluate(() => { const I = WOS.instance(); I.persist(); });
  await sleep(600);
  await home(p);

  // ---- 02 刪掉所有官方角色、建一位自己的角色 ----
  // 示範帳號一開始可能沒有官方角色：先建一位叫「沈硯」的（名字對上設計稿內建的那位），之後刪掉
  const mk0 = await api(p, '/api/characters', { body: { name: '沈硯', data: { age: 28, relation: '朋友', occupation: '建築師' } } });
  ok(mk0.status === 200, '（準備）建立「沈硯」', mk0);
  const chars = (await api(p, '/api/characters')).body || [];
  const officials = chars.filter((c) => c.kind !== 'npc');
  ok(officials.length > 0, '（準備）帳號裡有角色可以刪', officials.map((c) => c.name));
  for (const c of officials) await api(p, '/api/characters/' + encodeURIComponent(c.id), { method: 'DELETE' });
  const left = ((await api(p, '/api/characters')).body || []).filter((c) => c.kind !== 'npc');
  ok(left.length === 0, '官方角色都刪掉了', left.map((c) => c.name));
  const pend = await p.evaluate(() => window.YWCharGone.pending());
  ok(officials.every((c) => pend.indexOf(c.name) >= 0), '論壇裡用這些角色名字發的貼文留言排進補刪佇列（沒連雲端，等登入後送出）', pend);
  const mk = await api(p, '/api/characters', { body: { name: '小雪', data: { age: 24, relation: '朋友', persona: '冷淡但很照顧人的大學學姊。', occupation: '研究生' } } });
  ok(mk.status === 200 && mk.body && mk.body.character, '（準備）建立自己的角色「小雪」', mk.status);
  const xueId = mk.body.character.id;

  // ---- 03 再打開朋友圈 ----
  fr = await moments(p);
  let s = await snap(fr);
  const xueKey = s.npcs[0];
  ok(s.npcs.length === 1 && /^c/.test(xueKey), '好友名單只剩自己的角色', s.npcs);
  ok(s.who.some((w) => w.endsWith(':小雪')) && !s.who.some((w) => DEMO_NAMES.some((n) => w.endsWith(':' + n))), 'WHO 裡沒有示範好友，有小雪', s.who);
  ok(!s.keys.some((k) => DEMO_KEYS.indexOf(k) >= 0), '動態、按讚、留言、通知、分組裡都沒有示範好友', s.keys);
  ok(!s.posts.some((x) => typeof x.id === 'number' && x.id <= 50), '設計稿一開始塞的示範動態（連「我」名下那幾則）也拿掉了', s.posts);
  const un = await fr.evaluate(() => { const d = WOS.instance().state.data; return { unread: d.unread, notes: (d.notes || []).length }; });
  ok(un.unread <= un.notes, '通知的未讀數跟著清掉的通知一起減少', un);
  const html = await fr.evaluate(() => document.body.innerText);
  const hits = DEMO_NAMES.map((n) => { const i = html.indexOf(n); return i >= 0 ? html.slice(Math.max(0, i - 30), i + 20).replace(/\s+/g, ' ') : ''; }).filter(Boolean);
  ok(!hits.length, '畫面上看不到任何示範好友的名字', hits);
  await shot(p, 'feed-after-delete');

  if (process.argv.includes('--menu')) {
    p.setDefaultTimeout(6500);
    const id = await fr.evaluate(() => {
      const i = WOS.instance(), d = i.state.data, id = d.seq + 1;
      const base = { t:'text', text:'快捷測試內容', imgs:[], likes:[], comments:[], hide:[], seen:[], at:Date.now() };
      i.setData(d=>({...d, seq:id+1, posts:[{...base,id,by:i.NPCS[0],vis:0},{...base,id:id+1,by:'me',vis:2},...d.posts]}));
      return id;
    });
    const card = n=>fr.locator('article[data-moment="'+n+'"]:visible').first();
    const menu = fr.locator('.warmth-context');
    await card(id).press('Shift+F10');
    await menu.getByText('加入珍藏').click();
    const ref=await fr.evaluate(()=>WarmthFavorites.list()[0]);
    ok(ref.resourceId===String(id) && ref.originAt && !JSON.stringify(ref).includes('快捷測試內容'),'朋友圈只珍藏來源');
    await card(id).dispatchEvent('contextmenu');
    await menu.getByText('收藏').click();
    ok(await fr.evaluate(id=>WOS.instance().state.data.saved[id],id),'鍵盤收藏角色動態');
    await card(id).dispatchEvent('contextmenu');
    await menu.getByText('取消收藏').click();
    await card(id+1).dispatchEvent('contextmenu');
    ok(await menu.locator('[aria-disabled=true]').count()===2,'私人動態不可快捷分享或回報自己');
    await menu.getByText('隱藏').click();
    await card(id+1).waitFor({state:'detached'});
    ok(await fr.evaluate(id=>WOS.instance().gPosts('fold').some(p=>p.id===id),id+1),'隱藏可在折疊區找回');
    await card(id).dispatchEvent('contextmenu');
    await menu.getByText('分享').click();
    await fr.locator('[role=dialog][aria-label="分享"]').waitFor();
    ok(await fr.evaluate(id=>WOS.instance().state.arg===id,id),'分享面板對應指定動態');
    await fr.evaluate(()=>WOS.instance().setState({sheet:'',arg:null}));
    await card(id).dispatchEvent('contextmenu');
    await menu.getByText('回報').click();
    const fb=p.frameLocator('iframe[src*="Feedback.html"]').last();
    ok(await fb.locator('#fbtitle').inputValue()==='朋友圈動態回報' && await fb.locator('#fbbody').inputValue()==='', '回報只預填標題');
    ok(!errs.length,'沒有頁面錯誤',errs);
    return;
  }
  // 「誰會發動態」
  await fr.evaluate(() => { const I = WOS.instance(); I.cfgSet('mode', 1); I.setState({ panel: 'rules' }); });
  await sleep(500);
  const perTxt = await fr.evaluate(() => { const a = [...document.querySelectorAll('aside')].find((e) => /誰會發動態/.test(e.innerText)); return a ? a.innerText : ''; });
  ok(perTxt.indexOf('小雪') >= 0 && !DEMO_NAMES.some((n) => perTxt.indexOf(n) >= 0), '「指定角色」的名單畫出來是小雪、沒有示範好友', perTxt.slice(0, 300));
  const setTxt = await fr.evaluate(() => { const I = WOS.instance(); return I.state.data.cfg.per ? Object.keys(I.state.data.cfg.per) : []; });
  ok(!setTxt.some((k) => DEMO_KEYS.indexOf(k) >= 0), '「誰會發動態」的設定裡沒有示範好友', setTxt);
  const chars2 = await fr.evaluate(() => { const I = WOS.instance(); return I.NPCS.map((k) => I.WHO[k].who); });
  ok(chars2.length === 1 && chars2[0] === '小雪', '「誰會發動態」名單是小雪', chars2);
  // 打開設定的「誰會發動態」區塊截圖
  await fr.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /誰會發動態/.test(e.textContent)); if (el) el.scrollIntoView({ block: 'start' }); });
  await shot(p, 'settings-who-posts');
  await fr.evaluate(() => { const I = WOS.instance(); I.cfgSet('mode', 0); I.setState({ panel: '' }); });
  await sleep(400);

  // ---- 04 角色寫的朋友圈（/api/feed）拉進來 ----
  const now = Date.now();
  await fr.evaluate(([xueId, now]) => {
    const real = WOS.api.bind(WOS);
    window.__feed = [{ id: 'p_test1', authorType: 'character', authorId: xueId, content: '實驗室的燈又只剩我這一盞。', images: [], likes: [], createdAt: now - 60000,
      comments: [{ id: 'cm_n1', authorType: 'netizen', authorId: 'n1', content: '路人留言', replyTo: null, createdAt: now - 50000 }] }];
    WOS.api = function (path, opt) { if (path === '/api/feed') return Promise.resolve(JSON.parse(JSON.stringify(window.__feed))); return real(path, opt); };
  }, [xueId, now]);
  await fr.evaluate(() => WOS.instance().refresh());
  await sleep(400);
  const tst = await fr.evaluate(() => WOS.instance().state.toast);
  ok(tst && tst.text === '有新動態', '下拉更新拉到角色新寫的動態：提示「有新動態」', tst);
  await sleep(800);
  s = await snap(fr);
  const imp = s.posts.find((x) => x.srv === 'p_test1');
  ok(imp && imp.by === xueKey && imp.text.indexOf('實驗室') >= 0, '小雪寫的朋友圈出現在動態裡', s.posts.slice(0, 3));
  ok(imp && imp.comments.length === 0, '路人（netizen）的留言不放進來（朋友圈只看得到好友）', imp && imp.comments);
  await shot(p, 'feed-char-post');

  // 你在小雪的動態底下留言 → 送到後端（這裡攔下來看）
  await fr.evaluate(() => { const prev = WOS.api; window.__calls = []; WOS.api = function (path, opt) { if (/^\/api\/posts/.test(path)) { window.__calls.push([path, opt]); return Promise.resolve({ ok: true }); } return prev(path, opt); }; });
  await fr.evaluate((id) => { const I = WOS.instance(); I.openReply(id, null); I.setState({ rtext: '早點回家。' }); I.sendRt(); }, imp.id);
  await sleep(500);
  const sent = await fr.evaluate(() => window.__calls);
  ok(sent.some((c) => c[0] === '/api/posts/p_test1/comments' && c[1].body.content === '早點回家。'), '在角色動態底下留言會送到後端（角色照人設回覆）', sent);
  await sleep(2600);
  s = await snap(fr);
  const imp2 = s.posts.find((x) => x.srv === 'p_test1');
  ok(imp2.comments.length === 1, '自己的角色沒有罐頭台詞：不會自動冒出設計稿的示範回覆', imp2.comments);

  // 後端寫好的回覆同步回來，不重複自己的留言
  await fr.evaluate(([now]) => { window.__feed[0].comments.push({ id: 'cm_me1', authorType: 'user', authorId: 'user', content: '早點回家。', replyTo: null, createdAt: now - 1000 }, { id: 'cm_x1', authorType: 'character', authorId: window.__feed[0].authorId, content: '嗯，快好了。', replyTo: 'cm_me1', createdAt: Date.now() }); }, [now]);
  await fr.evaluate(() => WOS.instance().refresh());
  await sleep(1200);
  s = await snap(fr);
  const imp3 = s.posts.find((x) => x.srv === 'p_test1');
  ok(imp3.comments.length === 2 && imp3.comments[1] === xueKey + '>嗯，快好了。', '角色的回覆同步進來，自己的留言沒有重複', imp3.comments);
  await fr.evaluate(() => WOS.instance().setState({ reply: null, kb: Object.assign({}, WOS.instance().state.kb, { on: false }) }));
  await shot(p, 'feed-reply');

  // 你發的公開動態送一份到後端
  await fr.evaluate(() => { const I = WOS.instance(); I.publishPost({ by: 'me', t: 'text', text: '今天下雨了。', imgs: [], vis: 0, likes: [], comments: [], hide: [], seen: [], at: Date.now() }); });
  await sleep(800);
  const posted = (await api(p, '/api/angel/posts?q=' + encodeURIComponent('今天下雨了。'))).body.find(item => item.content === '今天下雨了。');
  ok(!!posted, '自己發的公開動態可從廣場資料庫讀回');
  s = await snap(fr);
  ok(!!posted && s.posts.some(x => x.by === 'me' && x.text === '今天下雨了。' && x.srv === posted.id), '本機原稿與廣場副本的編號一致');
  await fr.evaluate(() => { const I = WOS.instance(); I.publishPost({ by: 'me', t: 'text', text: '只給自己看', imgs: [], vis: 2, likes: [], comments: [], hide: ['x'], seen: [], at: Date.now() }); });
  await sleep(500);
  const privatePosts = (await api(p, '/api/angel/posts?q=' + encodeURIComponent('只給自己看'))).body;
  ok(!privatePosts.some(item => item.content === '只給自己看'), '僅自己可見的動態不會產生廣場副本');
  await sleep(4000);
  await fr.evaluate(() => WOS.instance().persist());
  await sleep(600);

  await checkFeedVisibility(p, xueId);

  // ---- 05 刪掉小雪：朋友圈本機資料一起清 ----
  await home(p);
  await api(p, '/api/characters/' + encodeURIComponent(xueId), { method: 'DELETE' });
  await sleep(500);
  const stored = await p.evaluate((k) => { const m = JSON.parse(localStorage.getItem('warmth.moments') || '{}'); const ks = new Set(); (m.posts || []).forEach((p) => { ks.add(p.by); p.likes.forEach((x) => ks.add(x)); p.comments.forEach((c) => ks.add(c.by)); }); (m.notes || []).forEach((n) => ks.add(n.by)); return { has: ks.has(k), n: (m.posts || []).length }; }, xueKey);
  ok(!stored.has, '刪掉小雪後，存在這台裝置的朋友圈裡沒有 TA 的動態、讚、留言、通知', stored);
  ok((await p.evaluate(() => window.YWCharGone.pending())).indexOf('小雪') >= 0, '論壇補刪佇列有小雪');
  fr = await moments(p);
  s = await snap(fr);
  ok(s.npcs.length === 0 && !s.keys.includes(xueKey), '再打開朋友圈：一位好友都沒有，小雪的東西都不在', { npcs: s.npcs, keys: s.keys });
  await shot(p, 'feed-empty');

  await checkDraft(fr);
  await checkFreshPublish(p, fr);
  await checkStories(p, fr);
  await checkStoryExpiry(fr);
  await checkMomentAudience(p, fr);
  await checkAngelImport(p);
  await checkAngelReset(p);
  await checkLegacyMirrors(p);
  await checkFeedRetention(p);
  await checkAngelEntry(p);
  const bad = errs.filter((e) => !/ResizeObserver|\.invalid|net::|Failed to fetch/.test(e));
  ok(!bad.length, '過程中沒有程式錯誤', bad);
}

const srv = await serve();
BASE = 'http://127.0.0.1:' + srv.address().port;
const chromium = await loadPlaywright();
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try { await run(); } catch (e) { fail++; failed.push('執行中斷：' + e.message); console.log('  ✗ 執行中斷：' + (e.stack || e.message)); }
await BR.close(); srv.close();
console.log('\n' + pass + ' 通過，' + fail + ' 失敗' + (fail ? '：\n  - ' + failed.join('\n  - ') : '') + '\n截圖：' + SHOTS);
process.exit(fail ? 1 : 0);
