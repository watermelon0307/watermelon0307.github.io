// 使用本機檔案及虛構身分，避免向遠端送出驗收紀錄、剪貼簿或使用者資料。
import assert from 'node:assert/strict';
import {resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const errors=[], writes=[];
  await ctx.route('**/*', async route=>{
    const req=route.request(), url=new URL(req.url()), path=resolve(root,'.'+url.pathname);
    if (req.method()!=='GET') writes.push(url.pathname);
    if (url.origin!=='https://warmth.test'||!path.startsWith(resolve(root)+sep)) return route.abort();
    try { await route.fulfill({path}); } catch { await route.abort(); }
  });
  await ctx.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if (window.denyCopy) throw Error('clipboard denied');
      window.copied=text;
    }}});
  });
  async function open() {
    const p=await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror',err=>errors.push(err.message));
    await p.goto('https://warmth.test/os/Help.html');
    await p.locator('#hp-review-toggle').click();
    return p;
  }
  const a=await open();
  const groups=a.locator('#hp-groups details'), copy=a.locator('#hp-copy'), reset=a.locator('#hp-clear');
  async function count(p,n,max=37) {
    await p.waitForFunction(([value,total])=>{
      const meter=document.querySelector('#hp-progress');
      return meter.value===value && meter.max===total;
    },[n,max]);
    assert.equal(await p.locator('#hp-percent').innerText(),Math.round(n*100/max)+'%');
    assert.equal(await p.locator('#hp-groups input:checked').count(),n);
  }
  assert.deepEqual(await groups.evaluateAll(g=>g.map(d=>d.querySelectorAll('input').length)),[6,7,9,7,8]);
  assert.equal(await a.locator('#hp-groups input').evaluateAll(boxes=>new Set(boxes.map(el=>el.value)).size),37);
  await count(a,0);
  assert(await reset.isDisabled());
  const first=a.locator('#hp-groups input').first();
  await first.press('Space');
  await count(a,1);
  assert.equal(await groups.first().locator('summary span').innerText(),'1 / 6');
  for(const width of [320,390,1280]) {
    await a.setViewportSize({width,height:844});
    assert(await a.locator('#hp-review').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if (process.env.REVIEW_SHOTS) await a.screenshot({path:process.env.REVIEW_SHOTS+'/'+width+'-review.png'});
  }
  await a.keyboard.press('Escape');
  assert(await a.locator('#hp-review').isHidden());
  assert.equal(await a.evaluate(()=>document.activeElement.id),'hp-review-toggle');
  await a.reload();
  await a.locator('#hp-review-toggle').click();
  await count(a,1);
  const b=await open();
  await count(b,1);
  const plan = p=>p.locator('#hp-lists [value=plan]');
  const features = p=>p.locator('#hp-lists [value=features]');
  await plan(a).press('Enter');
  await count(a,0,21);
  assert.equal(await plan(a).getAttribute('aria-pressed'),'true');
  assert.deepEqual(await groups.evaluateAll(g=>g.map(d=>d.querySelectorAll('input').length)),[5,6,5,5]);
  assert.equal(await a.locator('#hp-groups input').evaluateAll(boxes=>new Set(boxes.map(el=>el.value)).size),21);
  await first.press('Space');
  await count(a,1,21);
  await count(b,1);
  for(const width of [320,390,1280]){
    await a.setViewportSize({width,height:844});
    assert(await a.locator('#hp-review').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.REVIEW_SHOTS)await a.screenshot({path:process.env.REVIEW_SHOTS+'/'+width+'-plan.png'});
  }
  await plan(b).click();
  await count(b,1,21);
  await b.locator('input[value=account]').check();
  await count(a,2,21);
  await copy.click();
  const report=await a.evaluate(()=>window.copied);
  assert.match(report,/開發進度清單/);
  assert.match(report,/P3 · 大型生態/);
  assert.equal(report.match(/^- \[x\] /gm).length,2);
  assert.equal(report.match(/^- \[ \] /gm).length,19);
  await a.evaluate(()=>window.denyCopy=true);
  await copy.click();
  assert.equal(await a.locator('#hp-manual').inputValue(),report);
  await a.evaluate(()=>window.denyCopy=false);
  await features(a).click();
  await count(a,1);
  assert(await a.locator('#hp-manual').isHidden());
  await a.reload();
  await a.locator('#hp-review-toggle').click();
  await plan(a).click();
  await count(a,2,21);
  await b.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'priority-test'})));
  await count(a,0,21);
  assert(await first.isDisabled() && await copy.isDisabled() && await reset.isDisabled());
  assert.match(await a.locator('#hp-save-error').innerText(),/帳號已切換/);
  await b.evaluate(()=>localStorage.removeItem('yowen_session'));
  await count(a,2,21);
  a.once('dialog',d=>d.accept());
  await reset.click();
  await count(b,0,21);
  await features(a).click();
  await features(b).click();
  await count(a,1);
  await count(b,1);
  console.log('✓ 開發清單 21 項、四組、分頁與帳號切換、重載、複製與重設均獨立於 37 項驗收');
  await b.locator('input[value=persona]').check();
  await count(a,2);
  await a.evaluate(()=>document.querySelectorAll('#hp-groups details').forEach(d=>d.open=true));
  await a.locator('#hp-groups input').evaluateAll(boxes=>boxes.forEach(el=>{if(!el.checked)el.click();}));
  await count(b,37);
  await copy.click();
  const text=await a.evaluate(()=>window.copied);
  assert.equal(text.match(/^- \[x\] /gm).length,37);
  assert.match(text,/100%/);
  assert.match(text,/MCP 與 Skills/);
  await a.evaluate(()=>window.denyCopy=true);
  await copy.click();
  assert.equal(await a.locator('#hp-manual').inputValue(),text);
  assert(await a.locator('#hp-manual').evaluate(el=>el.selectionEnd-el.selectionStart===el.value.length));
  a.once('dialog',d=>d.dismiss());
  await reset.click();
  await count(a,37);
  await b.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'demo'})));
  await count(a,0);
  assert(await first.isDisabled());
  await a.reload();
  await a.locator('#hp-review-toggle').click();
  await count(a,0);
  await first.check();
  await count(a,1);
  await a.evaluate(()=>{
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'demo'}}));
    localStorage.setItem('yw.idn',JSON.stringify({acct:'demo',origin:'parent',active:'second',list:[{identity_id:'second',status:'active'}]}));
  });
  const alt=await open();
  assert.equal(await alt.evaluate(()=>YWIdn.scope),'second');
  await count(alt,0);
  await alt.locator('input[value=memory]').check();
  await count(alt,1);
  assert(await first.isChecked());
  assert(!await a.locator('input[value=memory]').isChecked());
  await alt.close();
  await b.evaluate(()=>{
    localStorage.removeItem('yowen_session');
    localStorage.removeItem('yowen_supabase_auth_v1');
  });
  await count(a,0);
  assert(await first.isDisabled());
  await a.reload();
  await a.locator('#hp-review-toggle').click();
  await count(a,37);
  a.once('dialog',d=>d.accept());
  await reset.click();
  await count(b,0);
  assert(await a.locator('#hp-manual').isHidden());
  await first.check();
  await a.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if (k.startsWith('warmth.local.review.')) throw new DOMException('quota','QuotaExceededError');
      return write.call(this,k,v);
    };
  });
  await a.locator('input[value=persona]').click();
  await count(a,1);
  assert(await a.locator('#hp-save-error').isVisible());
  await b.evaluate(()=>localStorage.setItem('warmth.local.review.v1.""','bad data'));
  await count(a,0);
  await first.click();
  assert.equal(await b.evaluate(()=>localStorage.getItem('warmth.local.review.v1.""')),'bad data');
  assert(await a.evaluate(()=>WOS.handleBack()));
  assert(await a.locator('#hpview').isVisible());
  assert.deepEqual(errors,[]);
  assert.deepEqual(writes,[]);
  console.log('✓ 手動驗收 37 項、五組、三種寬度、鍵盤、跨頁、身分、複製備援、重設、損毀紀錄及容量不足');
} finally { await browser.close(); }
