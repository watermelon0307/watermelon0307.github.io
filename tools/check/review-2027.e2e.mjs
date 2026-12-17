// Two independent, self-contained 2027 documents in a disconnected profile.
// No local service, no user storage, no App account or real device is involved.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const file=process.env.REVIEW_SOURCE||new URL('../../docs/warmth-2027-review.html',import.meta.url);
const actual=await readFile(file,'utf8');
const legacy=await readFile(new URL('../../docs/warmth-2027.html',import.meta.url),'utf8');
const documents=new Map([['/review',actual],['/old',legacy]]);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const origin='https://warmth-review.invalid';
const external=[],errors=[],checks=[];
const pass=name=>{checks.push(name);console.log('✓',name);};
const key='warmth.review.2027.v1.main';
const unsafe='測試 2027 📚\n</script><img src="missing" onerror="window.unexpected=1">＄& sample';
const timer={timeout:4500};
const text=(p,id)=>p.locator('#'+id).innerText();
const field=(p,id)=>p.locator('#'+id).inputValue();
const check=(p,id,on=true)=>p.locator('#'+id).setChecked(on);
async function until(p,id,value){
  await p.waitForFunction(([id,value])=>{
    const item=document.getElementById(id);
    return item && (item.value===value||item.textContent===value);
  },[id,value],timer);
}
async function ready(p){
  assert.equal(await p.locator('#tasks article').count(),12);
  assert.equal(await p.locator('#tasks .step input').count(),36);
}
async function download(p,control,filename){
  if(!['export','portable','emergency'].includes(control))await p.click('#data');
  const [f]=await Promise.all([p.waitForEvent('download'),p.click('#'+control)]);
  assert.match(f.suggestedFilename(),filename);
  return readFile(await f.path(),'utf8');
}
const upload=(p,raw,md=false)=>p.locator('#file').setInputFiles({
  name:md?'record.md':'record.json',mimeType:md?'text/markdown':'application/json',buffer:Buffer.from(raw)
});
async function decide(p,accept){
  await p.locator('#confirm[open]').waitFor(timer);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'cancel');
  await p.click(accept?'#accept':'#cancel');
  await p.locator('#confirm').waitFor({state:'hidden',...timer});
}
function verifyScript(doc){
  const code=doc.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  const digest=createHash('sha256').update(code).digest('base64');
  assert.ok(doc.includes('sha256-'+digest),'The script must match its local integrity policy');
  assert.equal((doc.match(/<script\b/g)||[]).length,2);
  assert.doesNotMatch(doc,/<script\b[^>]*\ssrc\s*=/i);
}
try{
  const context=await browser.newContext({
    locale:'zh-TW',offline:true,viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true
  });
  await context.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===origin&&documents.has(url.pathname)&&r.request().resourceType()==='document'){
      return r.fulfill({contentType:'text/html;charset=utf-8',body:documents.get(url.pathname)});
    }
    external.push([url.protocol,r.request().resourceType()]);
    return r.abort();
  });
  async function open(path='/review',init){
    const p=await context.newPage();
    p.setDefaultTimeout(6500);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200));});
    if(init)await p.addInitScript(init);
    await p.goto(origin+path);
    if(path!=='/old')await ready(p);
    return p;
  }
  verifyScript(actual);
  const one=await open(),two=await open(),old=await open('/old');
  await one.bringToFront();
  const catalog=await one.evaluate(()=>JSON.parse(document.getElementById('catalog').textContent));
  const original=await old.locator('#checks label').evaluateAll(rows=>rows.map(label=>[
    label.querySelector('input').value,label.querySelector('b').textContent,label.querySelector('strong').textContent
  ]));
  assert.deepEqual(catalog.tasks.map(t=>[t.id,t.priority,t.title]),original);
  assert.deepEqual(catalog.tasks.map(t=>t.steps.length),Array(12).fill(3));
  assert.deepEqual(catalog.tasks.map(t=>t.priority),['P0','P0','P0','P0','P1','P1','P1','P1','P2','P3','待定','提案']);
  assert.deepEqual(['versions','engines','modules','metrics'].map(k=>catalog[k].length),[7,10,6,4]);
  assert.deepEqual(catalog.features.map(g=>g.rows.length),[6,6,6,6,6]);
  await until(one,'count','0');await until(two,'steps','0 / 36');
  pass('12 main checks, 36 independent steps, project catalogue and legacy identifiers');
  for(const width of [320,390,565,600,768,930,931,1024,1280,1440]){
    const fits=async()=>assert.ok(await one.evaluate(()=>document.body.scrollWidth<=innerWidth),'overflow at '+width);
    await one.setViewportSize({width,height:844});
    await fits();
    await one.click('#next');
    assert.equal(await one.evaluate(()=>document.activeElement.getAttribute('aria-controls')),'detail-route');
    const y=await one.locator('#task-route').evaluate(e=>e.getBoundingClientRect().y);
    assert.ok(y>=await one.locator('.mast').evaluate(e=>e.getBoundingClientRect().bottom)-1);
    await fits();
    await one.click('#data');await fits();await one.keyboard.press('Escape');
    await one.click('#planView');await fits();
    assert.equal(await one.locator('#spec details').count(),10);
    await one.click('#listView');
  }
  pass('adaptive layout, focus and closed-dialog navigation at ten widths');
  await one.click('#groups button:nth-child(2)');
  assert.equal(await text(one,'match'),'4');
  await one.fill('#search','世界書 週日');
  assert.equal(await text(one,'match'),'1');
  await one.fill('#search','no-such-task-85');
  assert.ok(await one.locator('#empty').isVisible());
  await one.click('#all');
  await two.bringToFront();
  await two.selectOption('#groupSelect','提案');
  assert.equal(await text(two,'match'),'1');
  await check(two,'metrics-done');
  await until(one,'count','1');
  assert.equal(await text(one,'p0'),'0 / 4');
  await two.click('#clear');
  await one.bringToFront();
  await one.click('#states [data-state=done]');
  assert.equal(await text(one,'match'),'1');
  await one.click('#next');
  for(const id of ['route-a','route-b','route-c'])await check(one,id);
  assert.equal(await text(one,'count'),'1');
  await until(two,'steps','3 / 36');
  await check(one,'route-done');
  await until(two,'count','2');
  await until(one,'p0','1 / 4');
  pass('search, priority, state, proposal and manual completion accounting');

  await two.bringToFront();
  await two.click('#task-route .expand');
  await one.bringToFront();
  await one.fill('#route-device','模擬手機　390 × 844');
  await two.fill('#route-date','2027-10-09');
  await one.fill('#route-memo',unsafe);
  await until(one,'route-date','2027-10-09');
  await until(two,'route-memo',unsafe);
  await two.reload();
  assert.equal(await field(two,'route-device'),'模擬手機　390 × 844');
  assert.equal(await field(two,'route-memo'),unsafe);
  assert.equal(await field(two,'route-date'),'2027-10-09');
  assert.equal(await old.locator('#checks input:checked').count(),0);
  const snapshot=await download(one,'json',/^warmth-2027-review\.json$/);
  const json=JSON.parse(snapshot);
  assert.deepEqual(json.items.route,{
    done:true,a:true,b:true,c:true,device:'模擬手機　390 × 844',date:'2027-10-09',memo:unsafe
  });
  pass('different fields merge and reload without leaking to the legacy document');

  const standalone=await download(one,'portable',/^warmth-2027-[a-f0-9]{6}\.html$/);
  verifyScript(standalone);
  assert.doesNotMatch(standalone,/window\.unexpected|<img src="missing"/);
  documents.set('/first',standalone);
  const first=await open('/first');
  await until(first,'count','2');
  assert.equal(await field(first,'route-memo'),unsafe);
  await check(first,'route-done',false);
  await first.reload();
  await until(first,'count','1');
  await until(one,'count','2');
  const again=await download(first,'copy',/\.html$/);
  verifyScript(again);
  assert.ok(Math.abs(again.length-standalone.length)<200,'copies must not accumulate earlier generations');
  documents.set('/second',again);
  const second=await open('/second');
  await until(second,'count','1');
  await check(second,'facts-done');
  assert.equal(await field(second,'route-memo'),unsafe);
  assert.equal(await second.evaluate(()=>typeof window.unexpected),'undefined');
  await first.reload();await until(first,'count','1');
  await one.reload();await until(one,'count','2');
  pass('two generations of self-contained copies keep distinct storage and treat notes as text');

  await first.bringToFront();
  const md=await download(first,'md',/^warmth-2027\.md$/);
  assert.ok(!md.includes('window.unexpected')&&!md.includes('2027-10-09'));
  await old.bringToFront();
  old.once('dialog',async d=>{assert.equal(d.type(),'confirm');await d.accept();});
  await old.locator('#record').setInputFiles({name:'progress.md',mimeType:'text/markdown',buffer:Buffer.from(md)});
  await old.waitForFunction(()=>document.querySelector('#meter').value===1,null,timer);
  assert.deepEqual(await old.locator('#checks input:checked').evaluateAll(rows=>rows.map(x=>x.value)),['metrics']);
  await old.locator('#checks input[value=privacy]').check();
  const oldMD=await download(old,'export',/^warmth-2027\.md$/);
  await two.bringToFront();
  await upload(two,oldMD,true);await decide(two,false);
  assert.ok(await two.locator('#route-done').isChecked());
  await upload(two,'\uFEFF'+oldMD.replaceAll('\n','\r\n'),true);await decide(two,true);
  await two.waitForFunction(()=>document.getElementById('privacy-done').checked,null,timer);
  assert.ok(!await two.locator('#route-done').isChecked());
  assert.equal(await field(two,'route-memo'),unsafe);
  assert.equal(await field(two,'route-date'),'2027-10-09');
  assert.equal(await text(two,'steps'),'3 / 36');
  await upload(two,snapshot);await decide(two,true);
  await two.waitForFunction(()=>document.getElementById('route-done').checked,null,timer);
  assert.equal(await download(two,'json',/\.json$/),snapshot);
  pass('legacy Markdown round trip, cancel and restore, all extended fields retained');

  const change=fn=>{const bad=JSON.parse(snapshot);fn(bad.items.route,bad);return JSON.stringify(bad);};
  const invalids=[
    snapshot.slice(0,80),change(a=>a.date='2027-02-29'),change(a=>a.done='false'),
    change(a=>a.memo='a'.repeat(1201)),change(a=>a.device='line\nbreak'),change(a=>delete a.a),
    change((a,obj)=>obj.schema='newer'),change((a,obj)=>delete obj.items.market),
    change((a,obj)=>obj.items.future=a),change((a,obj)=>obj.unknown=1),
    oldMD+oldMD,oldMD.replace('- [','- ['+'-'),md.replace('提案','自訂').replace('提案 效能','錯的標題 效能'),
    'x'.repeat(262145),Buffer.from([0xe2,0x28,0xa1])
  ];
  for(const bad of invalids){
    await two.evaluate(()=>{document.getElementById('flash').textContent='';});
    await upload(two,bad);
    await two.waitForFunction(()=>document.querySelector('#flash').textContent.includes('無法辨識'),null,timer);
    assert.ok(!await two.locator('#confirm').isVisible());
    assert.equal(await field(two,'route-memo'),unsafe);
  }
  await two.reload();
  assert.equal(await download(two,'json',/\.json$/),snapshot);
  await upload(two,change(a=>a.date='2028-02-29'));
  await two.locator('#confirm[open]').waitFor(timer);
  await check(one,'storage-done');
  await until(two,'count','3');
  await decide(two,true);
  await two.waitForFunction(()=>document.getElementById('flash').textContent.includes('預覽期間'),null,timer);
  assert.equal(await field(two,'route-date'),'2027-10-09');
  pass('15 malformed or oversized inputs and a stale import preview leave existing records intact');

  const denied=await open('/review',()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('disabled','SecurityError');}});
  });
  assert.ok(await denied.locator('#warning').isVisible());
  await denied.click('#next');
  await denied.fill('#route-memo','暫時無法寫入');
  await check(denied,'route-a');await check(denied,'route-done');
  const saved=await download(denied,'portable',/\.html$/);
  documents.set('/portable',saved);
  const portable=await open('/portable');
  await until(portable,'count','1');
  assert.equal(await field(portable,'route-memo'),'暫時無法寫入');
  assert.equal(await text(portable,'steps'),'1 / 36');
  const emergency=JSON.parse(await download(denied,'emergency',/\.json$/));
  assert.ok(emergency.items.route.done);
  await denied.close();
  const broken=actual.replace('name="warmth-seed" content=""','name="warmth-seed" content="broken!"');
  documents.set('/bad',broken);
  const damaged=await open('/bad');
  assert.match(await text(damaged,'warnTitle'),/副本/);
  await check(damaged,'facts-done');
  await damaged.close();
  await until(one,'count','3');
  pass('blocked storage, recovery HTML and JSON, isolated invalid embedded data');

  const quota=await open('/review',()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(...args){
      if(!window.writable)throw new DOMException('full','QuotaExceededError');
      return original.apply(this,args);
    };
  });
  await quota.click('#task-route .expand');
  await quota.fill('#route-memo','本頁修改');
  await quota.fill('#route-device','手機 B');
  assert.match(await text(quota,'warnTitle'),/無法儲存/);
  await one.bringToFront();
  await one.click('#task-route .expand');
  await one.fill('#route-date','2027-12-31');
  await until(quota,'route-date','2027-12-31');
  await one.fill('#route-memo','分頁修改');
  await quota.bringToFront();
  await quota.locator('#keepLocal').waitFor(timer);
  await quota.click('#keepLocal');await decide(quota,false);
  assert.equal(await field(quota,'route-memo'),'本頁修改');
  await quota.click('#keepLocal');
  await quota.locator('#confirm[open]').waitFor(timer);
  await one.fill('#route-memo','分頁再改一次');
  await quota.evaluate(()=>window.writable=true);
  await decide(quota,true);
  await quota.locator('#keepLocal').waitFor(timer);
  assert.equal(await field(one,'route-memo'),'分頁再改一次');
  await quota.click('#readOther');await decide(quota,true);
  await until(quota,'route-memo','分頁再改一次');
  await until(one,'route-device','手機 B');
  await quota.evaluate(()=>window.writable=false);
  await quota.fill('#route-device','裝置 C');
  await one.fill('#route-device','裝置 D');
  await quota.locator('#keepLocal').waitFor(timer);
  await quota.evaluate(()=>window.writable=true);
  await quota.click('#keepLocal');await decide(quota,true);
  await until(one,'route-device','裝置 C');
  assert.equal(await field(one,'route-date'),'2027-12-31');
  assert.ok(!await quota.locator('#warning').isVisible());
  await quota.evaluate(()=>window.writable=false);
  await check(quota,'route-b',false);
  await quota.evaluate(()=>window.writable=true);
  await quota.click('#retry');
  await until(one,'steps','2 / 36');
  pass('quota recovery and both conflict choices, including another change during confirmation');

  const target=await open('/second');
  const recordKeys=await target.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('warmth.review.2027.v1.')));
  assert.ok(recordKeys.includes(key)&&recordKeys.length>=3);
  const mainStored=await target.evaluate(k=>localStorage.getItem(k),key);
  await target.evaluate(k=>localStorage.setItem(k,'[bad'),key);
  await one.waitForFunction(()=>document.querySelector('#warnTitle').textContent.includes('無法辨識'),null,timer);
  await one.bringToFront();
  await check(one,'facts-done');
  assert.equal(await one.evaluate(k=>localStorage.getItem(k),key),'[bad');
  await target.evaluate(([k,raw])=>localStorage.setItem(k,raw),[key,mainStored]);
  await one.locator('#warning').waitFor({state:'hidden',...timer});
  await until(two,'count','4');
  pass('invalid browser data is preserved until recovery, pending edits saved afterwards');

  const print=await open('/first');
  await print.fill('#search','無符合內容');
  await print.evaluate(()=>{
    window.print=()=>{
      window.dispatchEvent(new Event('beforeprint'));
      window.printSeen=[
        document.querySelectorAll('#paper section').length,
        document.querySelectorAll('#paper h3').length,
        document.querySelectorAll('#paper .line').length,
        document.querySelectorAll('#paper i').length,
        document.querySelectorAll('#paper img').length,
        document.querySelector('#paper').textContent.includes('window.unexpected')
      ];
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await print.click('#data');await print.click('#print');
  assert.deepEqual(await print.evaluate(()=>window.printSeen),[4,12,36,48,0,true]);
  assert.equal(await print.locator('#paper section').count(),0);
  const pdf=await print.pdf({printBackground:true,preferCSSPageSize:true});
  assert.ok(pdf.length>5000);
  pass('printing ignores search, preserves all fields as plain text and clears the temporary view');

  const all=await open('/first');
  await all.setViewportSize({width:320,height:650});
  for(const [id] of original)await check(all,id+'-done');
  await until(all,'count','12');
  assert.equal(await text(all,'percent'),'100%');
  assert.equal(await text(all,'p0'),'4 / 4');
  assert.ok(await all.isDisabled('#next'));
  assert.ok(await all.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await all.reload();
  await until(all,'count','12');
  pass('all checked, smallest width and reload');
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  pass('no outgoing attempts, requests or console errors');
  console.log('OK',checks.length,'groups in',browser.version());
}finally{await browser.close();}
