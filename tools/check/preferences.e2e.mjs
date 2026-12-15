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
  async function open(url) {
    const p = await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(6000);
    await p.goto('https://warmth.test/os/'+url);
    await p.waitForFunction(()=>WOS.instance() && window.YWPreferences);
    return p;
  }
  const page = await open('Settings.dc.html#companion');
  const messages = await open('Messages.dc.html');
  const set = value => messages.evaluate(v=>localStorage.setItem('warmth.settings',JSON.stringify(v)),value);
  await set({preview:'name',custom:{keep:1},priv:true,dndFrom:'22:15',dndTo:'06:30'});
  await page.waitForFunction(()=>WOS.instance().state.dndFrom==='22:15');
  const current = () => page.evaluate(()=>YWPreferences.read());
  assert.equal(await page.evaluate(()=>{
    // 同一分頁中的其他功能剛保存了新設定，不會發 storage 事件。
    YWPreferences.save({preview:'full',custom:{keep:2}});
    return WOS.instance().save({ring:'forest',sheet:''});
  }),true);
  assert.deepEqual(await current(),{preview:'full',custom:{keep:2},priv:true,dndFrom:'22:15',dndTo:'06:30',ring:'forest'});
  await messages.waitForFunction(()=>YWPreferences.read().ring==="forest");
  await messages.evaluate(()=>WOS.instance().carryOver({quiet:false,preview:false,qs:20,qe:5}));
  await page.waitForFunction(()=>YWPreferences.read().dnd===false);
  assert.deepEqual(await current(),{preview:'full',custom:{keep:2},priv:true,dndFrom:'22:15',dndTo:'06:30',ring:'forest',dnd:false});
  await messages.evaluate(()=>WOS.instance().carryOver({quiet:true,preview:false,qs:19,qe:6}));
  assert.equal((await current()).dnd,false);
  await page.evaluate(()=>WOS.instance().save({low:true,dummy:true}));
  await messages.waitForFunction(()=>WOS.instance().sysRead().low);
  assert.equal('low' in await current(),false);
  await page.evaluate(()=>WOS.instance().save({dnd:true}));
  await messages.waitForFunction(()=>WOS.instance().nset().dnd);
  await messages.addScriptTag({url:'https://warmth.test/yw-ring.js'});
  assert.deepEqual(await messages.evaluate(()=>{
    const n=WOS.instance().nset();
    return [[22,14],[22,15],[2,0],[6,29],[6,30]].map(([h,m])=>{
      const d = new Date(2026,0,1,h,m);
      return [YWPreferences.quiet(n,d),YWRing.inDnd(d)];
    });
  }), [[false,false],[true,true],[true,true],[true,true],[false,false]]);
  console.log('✓ 跨頁更新、局部保存、保留未知欄位、舊通知設定遷移、流暢優先及短信與來電勿擾邊界');
  const toggle = page.locator('[data-wos="priv"] [role="switch"]');
  await page.evaluate(()=>{
    window.ops=[];
    WOS.api=(path,opt)=>new Promise((resolve,reject)=>ops.push({path,opt,resolve,reject}));
  });
  await toggle.click();
  await toggle.click();
  assert.deepEqual(await page.evaluate(()=>ops.map(o=>[o.path,o.opt.method,o.opt.body])),[['/api/proactive','PUT',{aiChats:false}]]);
  assert.equal((await current()).priv,true);
  await page.evaluate(()=>ops[0].reject(Error('offline')));
  await page.waitForFunction(()=>WOS.instance().state.toast.text.includes('無法確認'));
  assert.equal((await current()).priv,true);
  await page.evaluate(()=>{ window.old=YWPreferences.proactive(); });
  await toggle.click();
  await page.evaluate(()=>ops[2].resolve({aiChats:false}));
  await page.waitForFunction(()=>!WOS.instance().state.priv);
  assert.equal((await current()).priv,false);
  assert.equal(await page.evaluate(async()=>{
    ops[1].resolve({aiChats:true});
    return (await old).stale;
  }),true);
  assert.equal((await current()).priv,false);
  assert.equal(await page.evaluate(async()=>{
    const job = YWPreferences.proactive({aiChats:true});
    localStorage.setItem('yowen_session',JSON.stringify({id:'next'}));
    ops[3].resolve({aiChats:true});
    return (await job).stale;
  }),true);
  assert.equal((await current()).priv,false);
  assert.deepEqual(await page.evaluate(async()=>{
    const next = YWPreferences.proactive({aiChats:true});
    if (ops.length > 4) ops[4].resolve({aiChats:true});
    return [(await next).stale,ops.length];
  }), [true,4]);
  console.log('✓ 私下聊天未確認前不變更、連點只送一次、失聯提示、舊回覆與換帳號均不覆蓋');
  const failure = await page.evaluate(()=>{
    const inst=WOS.instance(), savedAt=inst.state.savedAt;
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{throw Error('quota');};
    const ok=inst.save({notify:false});
    Storage.prototype.setItem=original;
    return [ok,savedAt];
  });
  await page.waitForFunction(()=>WOS.instance().state.toast.text.includes('未儲存'));
  assert.equal(failure[0],false);
  assert.equal(failure[1],await page.evaluate(()=>WOS.instance().state.savedAt));
  assert.equal(await page.evaluate(()=>{
    localStorage.setItem('warmth.settings','{corrupt');
    return !YWPreferences.save({notify:true}) && localStorage.getItem('warmth.settings')==='{corrupt';
  }),true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(writes,[]);
  console.log('✓ 配額不足及舊資料無法解析時保留原檔，不顯示成功。沒有外部寫入或頁面錯誤');
} finally { await browser.close(); }
