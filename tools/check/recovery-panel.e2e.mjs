// Two independent tabs with a shared origin. No real account, network, message or model calls.
import assert from 'node:assert/strict';
import {resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
try {
  const ctx = await browser.newContext({serviceWorkers:'block',viewport:{width:360,height:720}});
  const errors = [], writes = [];
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = resolve(root,'.' + url.pathname);
    if (req.method() !== 'GET') writes.push(url.pathname);
    if (url.origin !== 'https://warmth.test' || !path.startsWith(resolve(root)+sep)) return route.abort();
    try { await route.fulfill({path}); } catch { await route.abort(); }
  });
  async function open() {
    const p = await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(5500);
    await p.goto('https://warmth.test/os/Settings.dc.html#device');
    return p;
  }
  // Like the app shell, initialize storage with the actual account before
  // loading Settings. A guest document cannot act as the next signed-in user.
  const a = await open();
  assert.equal(await a.evaluate(()=>{
    localStorage.setItem('yowen_session',JSON.stringify({id:'reader'}));
    return !YWIdn.isCurrent() && !WOS.localDrafts(true) &&
      !WOS.draftStore('direct',300).saveNow('private-id','訪客舊頁');
  }),true);
  await a.reload();
  await a.evaluate(()=>{
    WOS.localDrafts(true);
    window.store = WOS.draftStore('direct',300);
    store.set('private-id','今天的草稿');
  });
  const b = await open();
  assert.equal(await b.evaluate(()=>{
    window.store = WOS.draftStore('direct',300);
    return store.get('private-id');
  }),'今天的草稿');
  await a.evaluate(()=>store.set('private-id','本機已變動'));
  // 等另一個分頁可見，不能用原本的 store.get 提早接受新版本。
  const seen = text => b.waitForFunction(value=>WOS.draftRecovery().items.some(
    row=>row.kind==='direct' && row.preview()?.local===value),text);
  await seen('本機已變動');
  await b.evaluate(()=>{
    store.set('private-id','我想留下 <img src=x>');
    const job = WOS.draftStore('card-import',2048);
    job.set('current','不顯示進度原文');
    WOS.draftStore('chat-import',2048).set('current','不顯示聊天進度原文');
    WOS.draftStore('vn-bookmark',16384).set('another','不要顯示書籤原文');
  });
  assert.equal(await a.evaluate(()=>WOS.draftRecovery().items.some(r=>r.conflict)),false);
  assert.equal(await b.evaluate(()=>store.get('private-id')),'我想留下 <img src=x>');
  await b.reload();
  const dialog = b.locator('.yw-recovery');
  const entry = b.locator('[data-wos="recovery"]');
  await entry.click();
  const btn = name => dialog.getByRole('button',{name,exact:true});
  const contents = () => dialog.innerText();
  assert.equal(await dialog.locator('article').count(),4);
  assert.match(await contents(),/未完成的 DeepSeek 匯入/);
  assert.match(await contents(),/版本衝突/);
  assert.doesNotMatch(await contents(),/private-id|本機已變動|留下|原文/);
  assert.doesNotMatch(await b.evaluate(()=>JSON.stringify(WOS.draftRecovery())),/private-id|留下|原文/);
  await btn('比對版本').click();
  assert.deepEqual(await dialog.locator('pre').allTextContents(),['本機已變動','我想留下 <img src=x>']);
  assert.equal(await dialog.locator('img').count(),0);
  assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth && d.getBoundingClientRect().bottom<=innerHeight));
  if (process.env.RECOVERY_SHOT) await b.screenshot({path:process.env.RECOVERY_SHOT});
  console.log('✓ 兩個分頁真的發生衝突，重載保留分頁副本，僅展開後以純文字比對，手機不溢出');
  await a.evaluate(()=>store.set('private-id','更新的版本'));
  await seen('更新的版本');
  async function choose(name,yes=true) {
    b.once('dialog',d=>yes?d.accept():d.dismiss());
    await btn(name).click();
  }
  await choose('改用分頁版');
  assert.match(await contents(),/處理失敗/);
  await btn('比對版本').click();
  assert.deepEqual(await dialog.locator('pre').allTextContents(),['更新的版本','我想留下 <img src=x>']);
  await choose('捨棄分頁版',false);
  assert.match(await contents(),/版本衝突/);
  await b.evaluate(()=>{
    window.original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('yw.localDraft.'))throw Error('quota');
      return original.call(this,k,v);
    };
  });
  await choose('改用分頁版');
  assert.match(await contents(),/處理失敗/);
  await b.evaluate(()=>{Storage.prototype.setItem=original;});
  await btn('比對版本').click();
  assert.deepEqual(await dialog.locator('pre').allTextContents(),['更新的版本','我想留下 <img src=x>']);
  await choose('改用分頁版');
  assert.match(await contents(),/已更新本機草稿/);
  assert.doesNotMatch(await contents(),/版本衝突/);
  assert.equal(await a.evaluate(()=>store.get('private-id')),'我想留下 <img src=x>');
  assert.match(await contents(),/本分頁最近處理/);
  assert.doesNotMatch(await b.evaluate(()=>sessionStorage.getItem('yw.draftLog."reader"')),/private-id|留下/);
  console.log('✓ 陳舊快照、取消與模擬額度不足都保留兩版，明確確認後才替換，紀錄不含對話');
  await btn('關閉').click();
  await b.evaluate(()=>{
    window.g = WOS.draftStore('group',2000);
    g.set('g1','舊的群聊內容');
  });
  await a.waitForFunction(()=>WOS.draftStore('group',2000).get('g1')==='舊的群聊內容');
  await a.evaluate(()=>WOS.draftStore('group',2000).set('g1',''));
  await b.waitForFunction(()=>!WOS.draftStore('group',2000).get('g1'));
  await b.evaluate(()=>g.set('g1','待捨棄的群聊'));
  await entry.click();
  await btn('比對版本').click();
  assert.match(await contents(),/目前沒有本機草稿/);
  await choose('捨棄分頁版');
  assert.equal(await b.evaluate(()=>g.get('g1')),'');
  assert.equal(await a.evaluate(()=>WOS.draftStore('group',2000).get('g1')),'');
  await btn('關閉').click();
  const old = await b.evaluate(()=>{
    const key = YWIdn.keys().find(k=>k.startsWith('yw.localDraft.')&&k.includes('private-id'));
    const r=JSON.parse(localStorage.getItem(key));
    r.text='被修改的草稿';
    localStorage.setItem(key,JSON.stringify(r));
    WOS.draftStore('direct',300).set('private-id','不能覆寫');
    return JSON.parse(localStorage.getItem(key)).text;
  });
  assert.equal(old,'被修改的草稿');
  await entry.click();
  assert.match(await contents(),/校驗失敗/);
  assert.doesNotMatch(await contents(),/被修改|不能覆寫|原文/);
  await btn('關閉').click();
  console.log('✓ 保留另一分頁的清空操作，舊編輯器不會再恢復已捨棄的副本，校驗失敗禁止覆寫');
  const stale = await b.evaluate(()=>{
    const before=WOS.draftRecovery();
    localStorage.setItem('yowen_session',JSON.stringify({id:'another'}));
    try { before.items[0].preview(); return false; } catch {}
    const staleStore=WOS.draftStore('direct',300);
    return !YWIdn.isCurrent() && !WOS.draftRecovery().signedIn && !WOS.localDrafts(true) &&
      staleStore.get('private-id')==='' && !staleStore.saveNow('other','舊頁不可跨帳號寫入');
  });
  assert(stale);
  await b.reload();
  const isolate = await b.evaluate(()=>{
    if (!YWIdn.isCurrent() || YWIdn.account!=='another' || WOS.draftRecovery().items.length) return false;
    const draft=WOS.draftStore('direct',300);
    draft.set('other','只在分頁'); draft.flush();
    const data=WOS.draftRecovery();
    return !data.history.length && data.items.length===1 && !data.items[0].shared &&
      data.items[0].preview().tab==='只在分頁' && data.items[0].time>0;
  });
  assert(isolate);
  await entry.click();
  await btn('查看草稿').click();
  assert.match(await contents(),/只在分頁/);
  await a.evaluate(()=>localStorage.removeItem('yowen_session'));
  await dialog.waitFor({state:'detached'});
  await entry.click();
  assert.match(await contents(),/請先登入/);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
  console.log('✓ 切換帳號後隔離復原清單與紀錄，登出關閉預覽，無寫入請求與頁面錯誤');
} finally { await browser.close(); }
