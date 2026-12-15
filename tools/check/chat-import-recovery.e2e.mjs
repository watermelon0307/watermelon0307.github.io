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
  const p = await ctx.newPage(), errors = [], calls = [];
  p.setDefaultTimeout(5500);
  p.on('pageerror',e=>errors.push(e.message));
  const original = '我：車票在手帳裡\n小秋：雨停了去公園吧\n我：好啊\n小秋：記得帶傘';
  let fault = '';
  await p.exposeFunction('mockImport', (path, opt) => {
    if (!opt.method && !opt.body && path === '/api/characters') return [];
    calls.push(path);
    if (path === '/api/ai/design') {
      if (fault === 'offline') throw Error('offline');
      return {text:JSON.stringify({name:'小秋',persona:'會先問天氣',examples:[{q:'敏感',a:'雨衣借你'}]})};
    }
    if (path === '/api/characters') {
      if (fault === 'lost') throw Error('lost');
      return {character:{id:'new'},conversationId:'room'};
    }
    if (path === '/api/conversations/room/history') {
      if (fault === 'history') throw Error('lost');
      return {count:4};
    }
    throw Error('unexpected request');
  });
  await p.goto('https://warmth.test/os/Create.html');
  const act = name => p.locator('[data-act="'+name+'"]');
  const saved = () => p.evaluate(()=>WOS.draftStore('chat-import',2048).get('current'));
  const phase = async () => JSON.parse(await saved()).job.phase;
  const run = async (name, ok=true) => {
    await p.evaluate(x=>window.answer=x,ok);
    await act(name).click();
    await p.waitForFunction(()=>!YWCreate.S.busy);
  };
  async function enter(id='reader', local=true) {
    // 登入後由新頁面綁定帳號。舊頁面即使重新開啟草稿也不可讀到新帳號的紀錄。
    await p.evaluate(id=>localStorage.setItem('yowen_session',JSON.stringify({id})),id);
    if (!(await p.evaluate(()=>YWIdn.isCurrent()))) assert.equal(await saved(),'');
    await p.reload();
    assert.equal(await p.evaluate(()=>YWIdn.isCurrent()),true);
    await p.evaluate(local=>{
      if (local) WOS.localDrafts(true);
      WOS.api = window.mockImport;
      window.ywMind = {pm:{secrets:value=>({hard:value==='敏感',clean:value})}};
      window.confirm = () => window.answer;
      YWCreate.EXT.acts.ds();
    }, local);
  }
  async function load(text=original) {
    await p.locator('[data-x="ds.paste"]').fill(text);
    await act('dspaste').click();
    if (await act('dsmeok').count()) await act('dsmeok').click();
  }
  const panel = p.locator('[data-ds-restore]');
  await enter();
  await load();
  await p.locator('[data-x="ds.keep"]').selectOption('0');
  await p.locator('[data-ds-cache]').check();
  await run('dsgo');
  const prior = await saved();
  assert.equal(await phase(),'review');
  assert.doesNotMatch(prior,/小秋|雨停|天氣|手帳/);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/雨停|天氣|手帳/);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(sessionStorage)),/敏感|手帳/);
  assert.deepEqual(await p.evaluate(()=>WOS.draftRecovery().items.map(r=>[r.kind,r.preview()])),[['chat-import',null]]);
  await enter('second');
  assert.equal(await panel.count(),0);
  await enter();
  assert.match(await panel.innerText(),/已收到/);
  await load(original+'！');
  await run('dsresume');
  assert.equal(await saved(),prior);
  assert.equal(await p.evaluate(()=>YWCreate.S.ds.step),'conf');
  await enter();
  await load();
  assert.equal(await p.locator('[data-x="ds.keep"]').inputValue(),'0');
  await run('dsgo',false);
  await run('dsresume');
  assert.deepEqual(await p.evaluate(()=>[YWCreate.S.ds.d.intro,YWCreate.S.ds.d.history.length]),['會先問天氣',0]);
  assert.deepEqual(calls,['/api/ai/design']);
  assert.equal(await p.evaluate(()=>YWCreate.S.ds.d.pub),false);
  await run('dscreate');
  await p.waitForFunction(()=>YWCreate.S.view==='done');
  assert.deepEqual(calls,['/api/ai/design','/api/characters']);
  assert.equal(await saved(),'');
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(sessionStorage)),/天氣/);
  await enter();
  fault='offline';
  await load();
  await run('dsgo');
  assert.equal(await phase(),'basic');
  await enter();
  await load();
  await run('dsresume');
  assert.equal(await p.evaluate(()=>YWCreate.S.ds.d.history.length),4);
  assert.equal(calls.length,3);
  fault='lost';
  await run('dscreate');
  await run('dscreate');
  assert.equal(await phase(),'creating');
  await enter();
  assert.match(await panel.innerText(),/結果未確認/);
  assert.equal(calls.length,4);
  await run('dsforget',false);
  assert.equal(await phase(),'creating');
  await run('dsforget');
  assert.equal(await saved(),'');
  fault='history';
  await load();
  await run('dsgo');
  await run('dscreate');
  assert.equal(await phase(),'partial');
  assert.deepEqual(calls.slice(4),['/api/ai/design','/api/characters','/api/conversations/room/history']);
  await enter();
  assert.match(await panel.innerText(),/請勿重建/);
  await run('dsforget');
  await enter('tab',false);
  await load('只有一段文字');
  fault='offline';
  await run('dsgo');
  assert.equal(await phase(),'sent');
  await enter('tab',false);
  await load('只有一段文字');
  await run('dsresume');
  assert.equal(await p.evaluate(()=>YWCreate.S.ds.d.background),'只有一段文字');
  await p.evaluate(()=>WOS.draftStore('chat-import',2048).saveNow('current','{broken'));
  await enter('tab',false);
  assert.match(await panel.innerText(),/校驗失敗/);
  await run('dsforget');
  await enter('editor');
  fault='';
  await load();
  await run('dsgo');
  await run('dsedit');
  await p.evaluate(()=>YWCreate.saveDraft(true));
  const id = JSON.parse(await saved()).job.draft;
  assert.ok(id);
  await enter('editor');
  await p.evaluate(()=>{
    YWCreate.S.view='drafts';
    YWCreate.render();
  });
  await p.locator('[data-act="resume"][aria-label="繼續編輯"][data-id="'+id+'"]').click();
  await p.evaluate(()=>YWCreate.create());
  await p.waitForFunction(()=>YWCreate.S.view==='done');
  assert.equal(await saved(),'');
  assert.deepEqual(calls.slice(-3),['/api/ai/design','/api/characters','/api/conversations/room/history']);
  await enter('quota',false);
  await load();
  await p.evaluate(()=>{ Storage.prototype.setItem=()=>{throw new Error('quota');}; });
  await run('dsgo');
  assert.equal(calls.length,11);
  assert.deepEqual(errors,[]);
  console.log('通過 · 來源校驗、敏感資料、分頁暫存、帳號隔離、零則選項、重送取消、離線重建、建立失聯、歷史失敗、文字接續、損壞、配額');
} finally { await browser.close(); }
