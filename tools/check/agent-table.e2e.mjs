// Two real saved copies and an unrelated private document in a disposable
// profile. All app and flow requests use the real SQLite and IndexedDB paths.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  page.setDefaultTimeout(10000);
  const [first,second]=await page.evaluate(async()=>{
    const put=(kind,title,text)=>api('core/files',{op:'create',id:crypto.randomUUID(),kind,title,text});
    await put('text','無關私人筆記','PRIVATE DOCUMENT');
    const a=await put('table','航海手帳 一','WARMTH TABLE · 失物之島\n\n舊船票\n\n信箱 <img src=x>\n\nSKIP THIS PART');
    const b=await put('table','航海手帳 二','WARMTH TABLE · 失物之島\n\n舊船票\n\n燈塔下的新船票');
    await WarmthOS.nav('Files.html');
    return [a,b];
  });
  const files=page.frameLocator('iframe[src*="Files.html"]').last();
  const flow=page.frameLocator('iframe[src*="Flow.html"]').last();
  const run=key=>flow.locator('[data-action="'+key+'"]:visible').first().click();
  const modal=key=>flow.locator('#modal[open] [data-action="'+key+'"]:visible').first().click();
  const brief=(op,pos='')=>flow.locator('[data-brief="'+op+'"]'+(pos===''?'':'[data-pos="'+pos+'"]')).first().click();
  const shot=async name=>{if(process.env.AGENT_SHOTS)await page.screenshot({path:process.env.AGENT_SHOTS+'/'+name+'.png'});};
  const root=flow.locator('#brief');
  try{
    await files.locator('[data-op=open][data-id="'+first.id+'"]').click();
    await files.locator('[data-op=agent]').click();
    await root.locator('.highlight',{hasText:first.title}).waitFor();
    assert.doesNotMatch(await root.innerText(),/無關私人筆記|舊船票|SKIP THIS PART/);
    await root.locator('.highlight [data-brief=choose]').click();
    await root.locator('[data-doc="0"]').waitFor();
    assert.equal(await root.locator('img').count(),0);
    assert.equal(await root.locator('input:checked').count(),0);
    await brief('preview');
    await root.locator('#briefNote',{hasText:'至少一段'}).waitFor();
    await root.locator('[data-block="1"]').check();
    await root.locator('[data-block="2"]').check();
    await flow.locator('#briefQuery').fill('手帳 二');
    await brief('search');
    await root.locator('#briefFiles .taskTitle',{hasText:second.title}).locator('button').click();
    await root.locator('[data-doc="1"]').waitFor();
    await brief('all',1);
    await flow.locator('#briefView').selectOption('compare');
    await flow.locator('#briefRules').selectOption('beacon');
    await brief('preview');
    const preview=flow.locator('#briefPreview pre');
    await preview.waitFor();
    assert.doesNotMatch(await preview.innerText(),/SKIP THIS PART|PRIVATE DOCUMENT/);
    assert.match(await preview.innerText(),/燈塔下的新船票/);
    assert.match(await preview.innerText(),/略過 1 段/);
    assert(await flow.locator('#modal').evaluate(m=>m.scrollWidth<=m.clientWidth+1));
    await shot('brief-select');
    await brief('save');
    await flow.locator('#modal[open]').waitFor({state:'hidden'});
    await flow.locator('.node',{hasText:'戰役助理'}).first().waitFor();
    const frame=page.frames().find(f=>f.url().includes('Flow.html'));
    assert(frame);
    const dbText=()=>frame.evaluate(async()=>{
      const {db}=await import('./flow/browser.mjs');
      return JSON.stringify([await db.list('runs'),await db.list('flows')]);
    });
    assert.doesNotMatch(await dbText(),/舊船票|航海手帳|SKIP THIS PART/);
    assert.equal(await frame.evaluate(async()=> (await (await import('./flow/browser.mjs')).db.list('runs')).length),0);
    await run('publish');
    await flow.locator('#saved',{hasText:'已發布 v1'}).waitFor();
    const launch=async()=>{
      await run('run');
      await flow.locator('#message').fill('船票');
      await modal('launch');
      await flow.locator('#debug [data-action=review]').first().click();
      await flow.locator('#reviewUntil').waitFor();
    };
    await launch();
    const confirm=flow.locator('#modal .briefText');
    assert.match(await confirm.innerText(),/舊船票/);
    assert.doesNotMatch(await confirm.innerText(),/SKIP THIS PART|PRIVATE DOCUMENT|信箱/);
    assert.doesNotMatch(await dbText(),/舊船票|燈塔下|SKIP THIS PART/);
    await shot('brief-consent');
    await modal('approve');
    await flow.locator('#debug .badge',{hasText:'已完成'}).first().waitFor();
    assert.match(await dbText(),/舊船票/);
    assert.doesNotMatch(await dbText(),/SKIP THIS PART|PRIVATE DOCUMENT|信箱/);
    await flow.locator('#debug details:has([data-action=briefResult])').first().locator('summary').evaluate(el=>el.parentElement.open=true);
    await run('briefResult');
    await flow.locator('#briefName').fill('無關私人筆記');
    await flow.locator('#saveBrief').click();
    await flow.locator('#notice',{hasText:'同名檔案'}).waitFor();
    await flow.locator('#briefName').fill('回顧文字');
    await flow.locator('#saveBrief').click();
    await flow.locator('#modal[open]').waitFor({state:'hidden'});
    const result=await page.evaluate(async()=>{
      const read=async title=>api('core/files/'+(await api('core/files?q='+encodeURIComponent(title))).items[0].id);
      return {original:await read('無關私人筆記'),output:await read('回顧文字')};
    });
    assert.equal(result.original.body,'PRIVATE DOCUMENT');
    assert.equal(result.output.kind,'text');
    assert.match(result.output.body,/燈塔下的新船票/);
    assert.doesNotMatch(result.output.body,/SKIP THIS PART|PRIVATE DOCUMENT|信箱/);
    await launch();
    await page.evaluate(s=>api('core/files',{op:'rename',id:s.id,rev:s.rev,title:'收藏已更新'}),second);
    await modal('approve');
    await flow.locator('#debug .danger',{hasText:'重新挑選'}).first().waitFor();
    const runs=await frame.evaluate(async()=> (await import('./flow/browser.mjs')).db.list('runs'));
    assert.equal(runs.filter(r=>r.status==='Completed').length,1);
    assert.equal(runs.filter(r=>r.status==='Failed').length,1);
    assert.doesNotMatch(JSON.stringify(runs.find(r=>r.status==='Failed')),/舊船票|燈塔下|信箱/);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    console.log('TABLE → Files → Agent → review → Files, private projection, no calls, duplicate names and changed source verified');
  }catch(e){
    await shot('brief-error');
    console.log((await flow.locator('body').innerText({timeout:1200}).catch(()=>'' )).slice(-760));
    throw e;
  }
},{width:390,height:844});
