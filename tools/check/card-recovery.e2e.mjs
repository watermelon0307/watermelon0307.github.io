// 隔離的手機版角色創建。API 替身可模擬資料已入庫但回覆遺失，不向外連線。
import assert from 'node:assert/strict';
import {resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
try {
  const ctx = await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  await ctx.route('**/*', async route => {
    const url = new URL(route.request().url()), path = resolve(root,'.' + url.pathname);
    if (url.origin !== 'https://warmth.test' || !path.startsWith(resolve(root)+sep)) return route.abort();
    try { await route.fulfill({path}); } catch { await route.abort(); }
  });
  const errors = [], attempts = [], db = [];
  let fault = 'lost';
  const cards = ['雲樹','秋橙','星原'].map(name => ({name, personality:'溫和細心',character_book:{name:'私藏故事',entries:[]}}));
  async function open(owner = 'reader') {
    const p = await ctx.newPage();
    p.setDefaultTimeout(7000);
    p.on('pageerror',e => errors.push(e.message));
    await p.addInitScript(id => {
      localStorage.setItem('yowen_session',JSON.stringify({id}));
    },owner);
    await p.exposeFunction('recordBatch', (path, opt) => {
      assert.equal(path, '/api/characters');
      if (!opt.method) return db;
      assert.equal(opt.method,'POST');
      const {name,cardBook} = opt.body;
      attempts.push([name,!!cardBook]);
      if (fault === 'offline') throw Error('offline');
      const character = {name,id:'id-' + db.length};
      db.push(character);
      if (fault === 'lost') throw Error('lost');
      return {character};
    });
    await p.goto('https://warmth.test/os/Create.html');
    return p;
  }
  async function enter(p) {
    await p.evaluate(() => {
      WOS.api = window.recordBatch;
      window.answers = [];
      window.questions = [];
      window.confirm = message => { questions.push(message); return answers.shift() ?? true; };
      YWCreate.S.view='import';
      YWCreate.S.imp=null;
      YWCreate.render();
    });
  }
  async function load(p, list=cards) {
    await p.locator('[data-imp]').fill(JSON.stringify(list));
    await p.locator('[data-act="imptext"]').click();
  }
  async function run(p, answers=[]) {
    await p.evaluate(a=>window.answers=a, answers);
    await p.locator('[data-act="impbatch"]').click();
    await p.waitForFunction(()=>!YWCreate.S.busy);
    return p.locator('[data-batch-results]').innerText();
  }
  const saved = p=>p.evaluate(()=>WOS.draftStore('card-import',2048).get('current'));
  const p = await open();
  await enter(p);
  await load(p,{spec:'chara_card_v3',spec_version:'3.0',data:{
    name:'樹',first_mes:'{{char}}向{{user}}揮手',alternate_greetings:['<BOT>問好'],
    personality:'{{char}}很安靜',system_prompt:'保留在原始檔'
  }});
  await p.locator('[data-card-name]').fill('樹$&');
  await p.locator('[data-card-name]').press('Tab');
  await p.locator('[data-card-greeting]').selectOption('1');
  assert.equal(await p.locator('.cr-pc b').textContent(),'樹$&');
  assert.equal(await p.locator('[data-card-field="3"]').textContent(),'樹$&問好');
  await p.locator('[data-card-greeting]').selectOption('0');
  const parsed=await p.evaluate(()=>YWCreate.S.imp.parsed);
  assert.equal(parsed.opening,'樹$&向你揮手');
  assert.equal(parsed.intro,'樹$&很安靜');
  assert.ok(!JSON.stringify(parsed).includes('保留在原始檔'));
  await enter(p);
  await load(p);
  await p.locator('[data-import-books]').check();
  assert.match(await run(p),/未確認建立/);
  assert.deepEqual(attempts,[['雲樹',true]]);
  const pending = await saved(p);
  assert.ok(JSON.parse(pending).job.pending);
  assert.doesNotMatch(pending,/雲樹|私藏故事|溫和細心/);
  await p.reload();
  await enter(p);
  assert.match(await p.locator('[data-batch-restore]').innerText(),/尚未確認/);
  assert.equal(attempts.length,1);
  await load(p,[...cards].reverse());
  assert.match(await run(p),/檔案內容或順序/);
  assert.equal(await saved(p),pending);
  await load(p);
  fault = 'offline';
  assert.match(await run(p),/略過，同名角色[\s\S]*未確認建立/);
  assert.deepEqual(attempts,[['雲樹',true],['秋橙',true]]);
  assert.equal(JSON.parse(await saved(p)).job.next,1);
  fault = null;
  assert.match(await run(p,[true,false]),/未重新送出/);
  assert.equal(attempts.length,2);
  assert.match(await run(p),/處理完畢/);
  assert.equal(await saved(p),'');
  assert.deepEqual(db.map(c=>c.name),cards.map(c=>c.name));
  assert.ok(attempts.every(a=>a[1]));
  console.log('✓ 手機版重載、來源與順序、回覆遺失、同名核對、拒絕重試、原世界書選項、完整清除');
  const others = [{name:'谷溪'},{name:'淺海'}];
  await p.evaluate(()=>WOS.localDrafts(true));
  await load(p,others);
  fault='offline';
  assert.match(await run(p),/未確認建立/);
  const durable = await saved(p);
  const q = await open();
  await enter(q);
  assert.equal(await saved(q),durable);
  await q.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'other'})));
  assert.equal(await saved(q),'');
  await q.evaluate(raw=>{
    localStorage.setItem('yowen_session',JSON.stringify({id:'reader'}));
    const j=JSON.parse(raw);
    j.job.next=1;
    WOS.draftStore('card-import',2048).saveNow('current',JSON.stringify(j));
  },durable);
  await enter(q);
  assert.match(await q.locator('[data-batch-restore]').innerText(),/進度校驗失敗/);
  const prior=attempts.length;
  await load(q,others);
  await run(q);
  assert.equal(attempts.length,prior);
  await q.locator('[data-act="impforget"]').click();
  assert.equal(await saved(q),'');
  assert.equal(db.length,3);
  console.log('✓ 本機草稿跨頁、帳號隔離、校驗拒絕、清除進度保留角色');
  fault=null;
  const empathy = await q.evaluate(() => {
    const C=YWCreate, d=C.blank();
    C.S.d=C.blank();
    C.S.d.tags=['毒舌'];
    d.tags=['溫柔'];
    const gentle=C.toPayload(d).data.personality.empathy;
    d.tags=['毒舌'];
    const sharp=C.toPayload(d).data.personality.empathy;
    C.S.d=null;
    WOS.api=async (path,opt)=>{
      const r=await window.recordBatch(path,opt);
      if (opt.method==='POST') document.dispatchEvent(new Event('wos:hidden'));
      return r;
    };
    return gentle-sharp;
  });
  assert.equal(empathy,25);
  assert.match(await run(q),/批次已暫停/);
  assert.equal(attempts.length,prior+1);
  const stopped=JSON.parse(await saved(q)).job;
  assert.equal(stopped.next,1);
  assert.equal(stopped.pending,false);
  db.at(-1).name='已改名';
  await q.reload();
  await enter(q);
  await load(q,others);
  assert.match(await run(q),/處理完畢/);
  assert.deepEqual(attempts.slice(prior),[['谷溪',false],['淺海',false]]);
  assert.equal(await saved(q),'');
  console.log('✓ 人格標籤獨立、隱藏頁面中斷、已改名的完成項目不重建');
  await q.evaluate(()=>{
    WOS.localDrafts(false);
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v) {
      if (String(k).includes('card-import')) throw Error('quota');
      return set.call(this,k,v);
    };
  });
  assert.match(await run(q),/無法儲存進度/);
  assert.equal(attempts.length,prior+2);
  assert.deepEqual(errors,[]);
  console.log('✓ 無法寫入紀錄時停止，沒有額外送出或頁面錯誤');
} finally { await browser.close(); }
