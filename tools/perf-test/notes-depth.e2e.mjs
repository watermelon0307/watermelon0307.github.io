// A real Notes quota error while another two apps cover the phone editor.
// No write is permitted until the same editor returns and explicitly retries.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';

await withNotes({count:5,width:Number(process.env.NOTE_WIDTH||390)},async({frame,page,home,launch})=>{
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')));
  const disk=async id=>(await read()).notes.find(n=>n.id===id);
  const ttl=frame.locator('#ntitle');
  const alert=frame.locator('.nt-unsaved[role="alert"]');
  const action=name=>alert.getByRole('button',{name,exact:true});
  const settle=()=>frame.waitForFunction(()=>!WOS.instance()._dirty && !WOS.instance().state.noteIssue);
  await frame.locator('button[aria-label^="全部備忘錄"]').click();
  await frame.getByRole('button',{name:'筆記樣本 0001'}).click();
  await ttl.waitFor();
  await frame.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.notes')).vers?.probe_0?.length);
  await settle();
  await frame.evaluate(()=>{
    const set=Storage.prototype.setItem;
    window.allowWrites=()=>{Storage.prototype.setItem=set;};
    Storage.prototype.setItem=function(k,v){
      if(k==='warmth.notes')throw new DOMException('full','QuotaExceededError');
      return set.call(this,k,v);
    };
  });
  const before=await disk('probe_0');
  const draft='完整草稿應該回到原視窗';
  await ttl.fill(draft);
  await alert.waitFor();
  assert.equal(await frame.evaluate(()=>window.__wosKeep()),true);

  async function go(route){
    assert.ok(await page.evaluate(url=>WarmthOS.nav(url),route));
    const name=route.split('.')[0];
    await page.waitForFunction(name=>document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
      !document.querySelector('.wos-moving,.wos-slash'),name);
  }
  const openLayers=async()=>{
    await go('WorldBook.html');
    await go('Album.html');
    assert.equal(await page.evaluate(()=>WarmthOS.depth),3);
  };
  await openLayers();
  const attached=()=>page.locator('.wos-win[data-page="Notes"] iframe').count();
  const present=await attached();
  console.log('Dirty Notes behind two screens',{present,detached:frame.isDetached()});
  assert.deepEqual(await disk('probe_0'),before);
  assert.equal(present,1);
  assert.equal(frame.isDetached(),false);
  await go('Notes.dc.html');
  assert.equal(await ttl.inputValue(),draft);
  await frame.evaluate(()=>window.allowWrites());
  await action('重試').click();
  await settle();
  assert.equal((await disk('probe_0')).title,draft);
  assert.equal(await frame.evaluate(()=>window.__wosKeep()),false);
  await openLayers();
  await page.waitForFunction(()=>!document.querySelector('.wos-win[data-page="Notes"] iframe'));
  assert.equal(frame.isDetached(),true);
  await go('Notes.dc.html');
  const fresh=page.frames().find(f=>f.url().includes('/Notes.dc.html'));
  await fresh.waitForFunction(()=>WOS.instance()?.note('probe_0')?.title==='完整草稿應該回到原視窗');
  assert.equal((await disk('probe_0')).title,draft);
  console.log('✓ Original survived, retry saved the draft and normal eviction resumed.');
});
