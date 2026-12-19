import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
await withAngel(async(page)=>{
  page.setDefaultTimeout(8500);
  await page.evaluate(()=>WarmthOS.nav('Workspace.html',{}));
  const ws=page.frameLocator('iframe[src*="Workspace.html"]').last();
  await ws.locator('[data-go="Files.html"]').click();
  const f=page.frameLocator('iframe[src*="Files.html"]').last();
  const button=op=>f.locator('[data-op="'+op+'"]').first();
  const tap=op=>button(op).click();
  const field=name=>f.locator('dialog [name="'+name+'"]');
  const submit=async()=>{
    await f.locator('dialog [type=submit]').click();
    await f.locator('#files[aria-busy=false]').waitFor({state:'attached'});
  };
  const create=async(title,text)=>{
    await tap(text==null?'folder':'text');
    await field('title').fill(title);
    if(text!=null)await field('text').fill(text);
    await submit();
    await f.getByText(title,{exact:true}).first().waitFor();
  };
  const files=()=>page.evaluate(()=>api('core/files'));
  try {
    await create('雨夜');
    assert.equal((await files()).items[0].kind,'folder');
    await tap('open');
    await f.locator('h2').filter({hasText:'雨夜'}).waitFor();
    await create('路燈','秘密文字');
    await tap('open');
    assert.equal(await field('text').inputValue(),'秘密文字');
    await field('text').fill('內容二');
    await submit();
    await tap('open');
    await f.locator('summary').click();
    await f.locator('[data-op="version"][data-id="1"]').click();
    await f.locator('textarea[readonly]').waitFor();
    assert.equal(await field('text').inputValue(),'秘密文字');
    await submit();
    await tap('open');
    assert.equal(await field('text').inputValue(),'秘密文字');
    await field('text').fill('第三版草稿');
    const remote=await page.evaluate(async()=>{
      const d=(await api('core/files?q='+encodeURIComponent('路燈'))).items[0];
      return api('core/files',{id:d.id,op:'edit',rev:d.rev,text:'另一台編輯'});
    });
    assert.equal(remote.rev,4);
    await submit();
    assert.match(await f.locator('#failure').textContent(),/新版/);
    assert.equal(await field('text').inputValue(),'第三版草稿');
    await tap('copy');
    await submit();
    await f.getByText('路燈 · 副本',{exact:true}).waitFor();
    await tap('parent');
    await f.locator('h2').filter({hasText:'我的檔案'}).waitFor();
    await tap('actions');await tap('remove');await submit();
    await f.locator('.empty').waitFor();
    await tap('trash');
    await tap('restore');
    await submit();
    await tap('trash');
    await f.getByText('雨夜',{exact:true}).waitFor();
    const result=await page.evaluate(async()=>{
      const before=await api('core/events?source=files');
      const policy=await api('core/permissions',{source:'files',revision:before.policy.revision,on:true},'PUT');
      const doc=await api('core/files',{op:'create',kind:'table',id:crypto.randomUUID(),title:'戰役名稱',text:'秘密冒險'});
      const after=await api('core/events?source=files');
      const removed=await api('core/files',{op:'trash',id:doc.id,rev:doc.rev});
      const hidden=await api('core/events?source=files');
      const restored=await api('core/files',{op:'restore',id:doc.id,rev:removed.rev});
      const read=await api('core/files/'+restored.id);
      return {before,after,hidden,body:read.body};
    });
    assert.equal(result.before.items.length,0);
    assert.equal(result.after.items[0].topic,'table.saved');
    assert.doesNotMatch(JSON.stringify(result.after),/秘密|戰役名稱/);
    assert.equal(result.hidden.items.length,0);
    assert.equal(result.body,'秘密冒險');
    await f.getByText('戰役名稱',{exact:true}).waitFor();
    const frame=page.frames().find(fr=>fr.url().includes('Files.html'));
    for(const lang of ['ko','ja','en','zh-Hans','zh-Hant']){
      await frame.evaluate(l=>WarmthI18n.setLang(l),lang);
      await frame.waitForFunction(l=>document.documentElement.lang===l,lang);
      const width=await frame.evaluate(()=>['#docs','#files'].map(sel=>{
        const el=document.querySelector(sel);return el.scrollWidth-el.clientWidth;
      }));
      assert.ok(width.every(n=>n<=1),lang+' width '+width);
    }
    assert.equal(await page.evaluate(()=>sim.calls),0);
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
    await f.locator('#feedback').filter({hasText:/切換/}).waitFor();
    assert.equal(await f.locator('.document').count(),0);
    console.log('PASS workspace → files, SQLite edits/conflict copy, revisions, trash/restore, event permission, locale and logout');
  } catch (err) {
    console.log((await f.locator('body').innerText({timeout:1000}).catch(()=>'' )).slice(-400));
    throw err;
  }
},{width:360,height:780});
