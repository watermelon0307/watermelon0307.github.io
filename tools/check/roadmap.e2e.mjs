// Open the same local HTML in two tabs with networking disabled. The test
// reads only artificial checklist selections in an isolated browser profile.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const html=await readFile(new URL('../../docs/warmth-2027.html',import.meta.url));
const url='https://warmth-docs.invalid/warmth-2027.html';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const errors=[],external=[],checks=[];
const pass=label=>{checks.push(label);console.log('✓',label);};
try {
  const context=await browser.newContext({locale:'zh-TW',offline:true,viewport:{width:390,height:844},serviceWorkers:'block'});
  // The managed browser disables file: navigation. Supply only the exact
  // HTML bytes in memory, with no listening port and no server dependency.
  await context.route('**/*',route=>{
    if(route.request().url().split('#')[0]===url)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    external.push(new URL(route.request().url()).protocol);
    return route.abort();
  });
  async function open(block=false){
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    if(block)await page.addInitScript(()=>{
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('disabled','SecurityError');}});
    });
    await page.goto(url+'#plan');
    return page;
  }
  const checked=p=>p.locator('#checks input:checked').evaluateAll(nodes=>nodes.map(n=>n.value));
  const count=async(p,n)=>{
    await p.waitForFunction(n=>document.querySelector('#meter').value===n,n,{timeout:3000});
    assert.equal(await p.locator('#count').innerText(),n+' / 12 項');
  };
  const box=(p,n)=>p.locator('#checks input').nth(n);
  const download=async p=>{
    const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#export').click()]);
    assert.equal(file.suggestedFilename(),'warmth-2027.md');
    return readFile(await file.path(),'utf8');
  };
  const upload=(p,src)=>p.locator('#record').setInputFiles({name:'progress.md',mimeType:'text/markdown',buffer:Buffer.from(src)});
  const first=await open(),second=await open();
  await count(first,0);
  assert.equal(await first.locator('section').count(),7);
  assert.equal(await first.locator('#checks input').count(),12);
  assert.equal(await first.locator('#engines tbody tr').count(),10);
  for(const width of [320,390,768,1280]){
    await first.setViewportSize({width,height:844});
    assert.ok(await first.evaluate(()=>document.body.scrollWidth<=innerWidth));
  }
  pass('原始 HTML 離線載入，七節、十二項、十個引擎及四種寬度');
  await box(first,0).focus();
  await first.keyboard.press('Space');
  await count(first,1);
  await first.reload();
  await count(first,1);
  pass('鍵盤勾選、重新載入、計數與進度條');
  const one=await download(first);
  assert.equal(one.match(/^- \[x\]/gm)?.length,1);
  await box(second,11).check();
  assert.deepEqual(await checked(second),['route','metrics'],'另一個分頁不得覆蓋已保存的進度');
  await count(first,2);
  await Promise.all([first.reload(),second.reload()]);
  for(const tab of [first,second])assert.deepEqual(await checked(tab),['route','metrics']);
  pass('兩個分頁依序勾選，兩端重開後都保留');
  for(const n of [1,2,3,4,5,6,7,8,9,10])await box(second,n).check();
  await count(second,12);
  const full=await download(second);
  assert.equal(full.match(/^- \[x\]/gm)?.length,12);
  await count(first,12);
  assert.equal((await checked(first)).length,12);
  const confirm=async accept=>{
    const dialog=first.waitForEvent('dialog');
    const importJob=upload(first,one.replaceAll('\n','\r\n'));
    const d=await dialog;
    assert.match(d.message(),/1 \/ 12/);
    await (accept?d.accept():d.dismiss());
    await importJob;
  };
  await confirm(false);await count(first,12);
  await confirm(true);await count(first,1);await count(second,1);
  pass('完整匯出、取消取代、Windows 換行匯入與同步計數');
  for(const src of ['bad',one+one,'x'.repeat(65537)]){
    await upload(first,src);
    await first.waitForFunction(()=>document.querySelector('#status').textContent.includes('無法辨識'));
    assert.deepEqual(await checked(first),['route']);
    await first.reload();
    await count(first,1);
  }
  pass('格式錯誤、重複項與過大檔案均保留原進度');
  const mobile=await open();
  await mobile.setViewportSize({width:320,height:680});
  // No clipboard permissions or file picker needed for the plain-text round-trip.
  await mobile.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}));
  await mobile.locator('#copy').click();
  const buffer=mobile.locator('#buffer');
  assert.equal(await buffer.inputValue(),one);
  assert.ok(await buffer.evaluate(t=>t.readOnly && t.selectionStart===0 && t.selectionEnd===t.value.length));
  await mobile.locator('#paste').click();
  await buffer.fill(one+one);
  await mobile.locator('#apply').click();
  assert.match(await mobile.locator('#bufferHint').innerText(),/原進度已保留/);
  await count(mobile,1);
  await buffer.fill(full);
  for (const accept of [false,true]) {
    mobile.once('dialog',d=>accept?d.accept():d.dismiss());
    await mobile.locator('#apply').click();
    await count(mobile,accept?12:1);
    assert.equal(await buffer.isVisible(),!accept);
  }
  await count(first,12);
  await mobile.reload();
  await count(mobile,12);
  await mobile.locator('#paste').click();
  await buffer.fill(one);
  mobile.once('dialog',d=>d.accept());
  await mobile.locator('#apply').click();
  await count(first,1);
  pass('手機可手動複製貼上，重複或取消匯入時保留舊進度');
  await mobile.locator('nav a[href="#fixes"]').click();
  assert.equal(await mobile.locator('#fixes details').count(),5);
  for(const summary of await mobile.locator('#fixes summary').all()) await summary.click();
  await mobile.waitForFunction(()=>document.querySelectorAll('#fixes pre > span:first-child').length===5);
  for(const width of [320,390,650,768,1280]){
    await mobile.setViewportSize({width,height:720});
    assert.ok(await mobile.evaluate(()=>document.body.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('.diff')].every(box=>box.scrollWidth<=box.clientWidth+1)));
  }
  const [patch]=await Promise.all([mobile.waitForEvent('download'),mobile.locator('#rawPatch').click()]);
  assert.equal(patch.suggestedFilename(),'warmth-v1.5-p0.patch');
  const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha256(await readFile(await patch.path())),'2aeafb2c4ea3f25b40339c259b2439978fed8c5cacab07d07904a9408b722cb4');
  const pdf=await mobile.locator('#pdf').getAttribute('href');
  assert.equal(pdf,'warmth-2027.pdf');
  assert.equal(sha256(await readFile(new URL('../../docs/'+pdf,import.meta.url))),'5ac1e1c60e6661d5a49f13fa8a88e7d8f1a0eb66ec225a9c9a424f3f8a975163');
  await mobile.close();
  pass('五份程式差異在窄螢幕完整換行，下載的修正檔與七頁 PDF 均符合原始雜湊值');
  const quota=await open();
  await quota.evaluate(()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(){throw new DOMException('space','QuotaExceededError');};
    window.allowWrite=()=>{Storage.prototype.setItem=set;};
  });
  await box(quota,2).check();
  assert.match(await quota.locator('#status').innerText(),/無法保存/);
  await box(first,3).check();
  await count(quota,3);
  assert.deepEqual(await checked(quota),['route','facts','privacy']);
  await quota.evaluate(()=>allowWrite());
  await box(quota,3).uncheck();
  await count(first,2);
  assert.deepEqual(await checked(first),['route','facts']);
  await box(quota,2).uncheck();
  await count(first,1);
  pass('瀏覽器容量不足時保留本頁修改，恢復後合併其他分頁的新選擇');
  const denied=await open(true);
  await box(denied,11).check();
  await count(denied,1);
  assert.match(await denied.locator('#status').innerText(),/無法保存/);
  assert.match(await download(denied),/- \[x\] 提案 效能監控/);
  assert.deepEqual(await checked(first),['route']);
  await first.evaluate(()=>localStorage.clear());
  await count(second,0);
  assert.deepEqual(await checked(denied),['metrics']);
  pass('停用儲存仍可匯出，清除進度不覆蓋其他分頁的未保存選擇');
  if(process.env.ROADMAP_EXHAUSTIVE==='1'){
    // Normal downloads, the file chooser and both dialog decisions are
    // covered above. Reuse the exported template in an isolated tab and
    // read the actual Blob in memory to avoid creating 4096 disk files.
    await Promise.all([second,quota,denied].map(p=>p.close()));
    await first.reload();
    await count(first,0);
    const template=await download(first);
    const masks=await first.evaluate(async blank=>{
      const inputs=[...document.querySelectorAll('#checks input')];
      const file=document.querySelector('#record');
      const create=URL.createObjectURL.bind(URL);
      let exported, accepted=0, prompt='';
      URL.createObjectURL=blob=>{exported=blob;return create(blob);};
      window.confirm=text=>{prompt=text;accepted++;return true;};
      document.addEventListener('click',e=>{
        if(e.target.matches('a[download]')){
          e.preventDefault();
          URL.revokeObjectURL(e.target.href);
        }
      },true);
      for(let mask=0;mask<2**inputs.length;mask++){
        const chosen=inputs.filter((_,i)=>mask & (1<<i)).map(x=>x.value);
        const counter=chosen.length+' / '+inputs.length;
        let i=0;
        const want=blank.replace('0 / 12',counter).replace(/^- \[ \]/gm,()=>mask & (1<<i++)?'- [x]':'- [ ]');
        const data=new DataTransfer();
        data.items.add(new File([want],'progress.md',{type:'text/markdown'}));
        file.files=data.files;
        await file.onchange();
        const actual=inputs.filter(x=>x.checked).map(x=>x.value);
        if(accepted!==mask+1 || !prompt.includes(counter+' 項') || actual.join()!==chosen.join()
            || document.querySelector('#meter').value!==chosen.length
            || localStorage.getItem('warmth.docs.2027.v1')!==JSON.stringify(chosen)){
          throw new Error('Selection mismatch at mask '+mask);
        }
        exported=null;
        document.querySelector('#export').click();
        if(!exported || await exported.text()!==want)throw new Error('Markdown mismatch at mask '+mask);
      }
      return accepted;
    },template);
    assert.equal(masks,4096);
    await first.reload();
    await count(first,12);
    pass('逐一核對 4,096 種勾選組合、儲存值、計數和 Markdown 匯出內容');
  }
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log('OK',checks.length,'groups in',browser.version());
}finally{await browser.close();}
