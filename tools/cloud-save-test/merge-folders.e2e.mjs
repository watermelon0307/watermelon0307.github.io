// Two independent saves, real loopback auth + versioned uploads only.
// See docs/universe/merge.md for the disposable service requirements.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createAccount,withDevices} from './live-devices.mjs';

const user=await createAccount();
const enable=d=>d.page.evaluate(async()=>{await YWCloud.enable();return YWCloud.status().state;});
const disable=d=>d.page.evaluate(()=>YWCloud.disable());
const create=(d,id,title,parent='',text='',kind='folder')=>d.page.evaluate(async data=>{
  const r=await fetch('/api/core/files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!r.ok)throw Error('Unable to add virtual file '+r.status);
},{op:'create',kind,id,title,parent,text});
const docs=d=>d.page.evaluate(()=>{
  const db=window.YWVecMemApp.db;
  return db.all('SELECT id,title,parent,kind,rev,body FROM os_documents ORDER BY id');
});
const revisions=d=>d.requests.filter(r=>r.path.includes('warmth_save_commit')).length;
const group=randomUUID(),dir=randomUUID(),empty=randomUUID(),skip=randomUUID(),other=randomUUID();
const title='採訪筆記',sub='練習 <img src=x> & "海風"';
const locales=['zh-Hant','zh-Hans','ja','ko','en'];
const settle=page=>page.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))));
async function fits(d,label){
  await settle(d.page);
  const errors=await d.page.locator('#ywcm').evaluate(dialog=>{
    const rect=dialog.getBoundingClientRect();
    const issues=[];
    if(rect.left<0||rect.right>innerWidth+1||rect.height>innerHeight+1||dialog.scrollWidth>dialog.clientWidth+1)issues.push('dialog');
    for(const el of dialog.querySelectorAll('button, header, footer, .row, article, summary, aside, .copy')){
      if(el.scrollWidth>el.clientWidth+1)issues.push(el.tagName);
    }
    return issues;
  });
  assert.deepEqual(errors,[],label);
}

await withDevices(async open=>{
  const source=await open(user.first);
  await create(source,group,title);
  await create(source,dir,sub,group);
  await create(source,empty,'保留空位',dir);
  await create(source,skip,'其他章節',group);
  await create(source,other,'不帶回',skip,'另一段','text');
  for(let n=0;n<11;n++)await create(source,randomUUID(),'頁'+n,dir,'內容'+n,'text');
  assert.equal(await enable(source),'idle');
  const rev=(await source.status()).cloud.rev;
  assert(rev>0);
  await disable(source);

  for(const phone of [true,false]){
    const d=await open(await user.signIn(),{width:phone?320:1100,phone,name:'校訂端'});
    const p=d.page, dialog=p.locator('#ywcm');
    const action=k=>dialog.locator('[data-do="'+k+'"]').click();
    const tree=()=>action('tree');
    const folder=dialog.locator('select[data-folder]');
    const selection=dialog.locator('#ywcm-count');
    const root=randomUUID();
    await create(d,root,title);
    await create(d,randomUUID(),'本機原文',root,'保留這段','text');
    assert.equal(await enable(d),'wait');
    let wantedLabel;
    async function openSubdir(){
      await tree();
      wantedLabel=await folder.locator('option').filter({hasText:'海風'}).filter({hasText:'(12)'}).innerText();
      assert(wantedLabel.includes(title+' (r'+rev+')'));
      assert(wantedLabel.includes(sub));
      await folder.selectOption({label:wantedLabel});
    }
    for(const lang of locales){
      await p.evaluate(v=>localStorage.setItem('warmth.lang',v),lang);
      await d.click('compare');
      await dialog.locator('article').first().waitFor();
      assert.equal(await dialog.getAttribute('lang'),lang);
      assert.equal(await folder.count(),0);
      await openSubdir();
      assert.equal(await dialog.locator('img').count(),0);
      await dialog.locator('summary').first().click();
      await dialog.locator('.panels .copy').first().waitFor();
      await action('page');
      assert.equal(await dialog.locator('article input:checked').count(),10);
      await action('page');
      assert.equal(await dialog.locator('article input:checked').count(),0);
      await action('batch');
      assert.match(await selection.innerText(),/12.*14 \/ 50/);
      await action('more');
      assert.equal(await dialog.locator('article input:checked').count(),2);
      await action('prev');
      await action('batch');
      assert.equal(await dialog.locator('article input:checked').count(),0);
      await action('batch');
      await action('flat');
      assert.equal(await dialog.locator('article input:checked').count(),0);
      assert(await dialog.locator('[data-do=review]').isDisabled());
      await openSubdir();
      await action('batch');
      const dims=phone?[[320,615],[740,355]]:[[768,1024],[1100,770]];
      for(const [width,height] of dims){
        await p.setViewportSize({width,height});
        await p.emulateMedia({colorScheme:width<700?'light':'dark'});
        await fits(d,'pick '+lang+' '+width);
        if(lang==='zh-Hant')await d.shot('folders-'+width);
      }
      await action('review');
      assert.equal(await dialog.locator('article').count(),12);
      assert.equal(await dialog.locator('article').filter({hasText:'不帶回'}).count(),0);
      assert.equal(await dialog.locator('article').filter({hasText:'保留空位'}).count(),1);
      for(const [width,height] of dims.slice().reverse()){
        await p.setViewportSize({width,height});
        await fits(d,'approve '+lang+' '+width);
        if(lang==='zh-Hant')await d.shot('paths-'+width);
      }
      await action('revise');
      assert.equal(await folder.locator('option:checked').innerText(),wantedLabel);
      await action('back');
      await dialog.waitFor({state:'detached'});
    }
    assert.equal((await docs(d)).length,2);
    assert.equal(revisions(d),0);
    await p.evaluate(()=>localStorage.setItem('warmth.lang','zh-Hant'));
    await d.click('compare');
    await openSubdir();
    await action('batch');
    await action('review');
    await action('add');
    await dialog.locator('[data-do=back]').waitFor();
    const note=await dialog.innerText();
    assert.match(note,/已儲存/);
    assert.match(note,/資料夾 3 .*文字檔 11/);
    await action('back');
    const after=await docs(d);
    assert.equal(after.length,16);
    assert.equal(after.filter(r=>r.parent===root).length,1);
    const imported=after.find(r=>r.title===title+' (r'+rev+')');
    assert(imported&&imported.parent===''&&imported.id!==root);
    const child=after.find(r=>r.parent===imported.id);
    assert.equal(child.title,sub);
    assert.equal(after.filter(r=>r.parent===child.id&&r.kind==='text').length,11);
    assert(after.some(r=>r.parent===child.id&&r.kind==='folder'&&r.title==='保留空位'));
    assert(!after.some(r=>[skip,other].includes(r.id)||r.title==='其他章節'||r.body==='另一段'));
    await d.click('later');
    await p.reload({waitUntil:'domcontentloaded'});
    await d.ready();
    await p.waitForFunction(()=>window.YWCloud?.status().state==='wait');
    assert.deepEqual(await docs(d),after);
    await d.click('compare');
    await tree();
    assert.equal(await dialog.locator('article').count(),1);
    assert.match(await dialog.locator('article').innerText(),/不帶回/);
    assert.equal(await folder.locator('option').filter({hasText:'海風'}).count(),0);
    await action('back');
    for(const [op,rev] of [['trash',1],['restore',2]]){
      await p.evaluate(async data=>{
        const r=await fetch('/api/core/files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        if(!r.ok)throw Error('Local folder change '+r.status);
      },{op,id:imported.id,rev});
      await d.click('compare');
      await selection.waitFor({state:'attached'});
      if(op==='trash'){
        assert.match(await dialog.innerText(),/沒有可新增的項目/);
        assert.equal(await dialog.locator('[data-do=tree],article').count(),0);
        assert(!/不帶回|其他章節|另一段/.test(await dialog.innerText()));
      }else{
        await tree();
        assert.equal(await dialog.locator('article').count(),1);
        assert.match(await dialog.locator('article').innerText(),/不帶回/);
      }
      await action('back');
    }
    assert.equal(revisions(d),0);
    await disable(d);
    console.log(phone?'WebKit':'Chromium','five languages, nested selection across pages, private local commit, no reimport or upload');
  }
});
