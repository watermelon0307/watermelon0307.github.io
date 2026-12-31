// Exercise real localStorage events and browser storage errors. The second page
// has its own sessionStorage but uses the same isolated synthetic account.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';

await withNotes({count:5,width:Number(process.env.NOTE_WIDTH||390)},async({frame,page,home,launch})=>{
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')));
  const disk=async id=>(await read()).notes.find(n=>n.id===id);
  const ttl=frame.locator('#ntitle');
  const alert=frame.locator('.nt-unsaved[role="alert"]');
  const action=name=>alert.getByRole('button',{name,exact:true});
  const settle=()=>frame.waitForFunction(()=>!WOS.instance()._dirty && !WOS.instance().state.noteIssue);
  const capture=async name=>{
    if(process.env.NOTE_SHOTS)await page.screenshot({path:process.env.NOTE_SHOTS+'/'+name+'.png',animations:'disabled'});
    const layout=await alert.evaluate(box=>{
      const r=box.getBoundingClientRect();
      return r.x>=0 && r.top>=0 && r.right<=innerWidth+.5 && r.bottom<=innerHeight+.5 && box.scrollWidth<=box.clientWidth;
    });
    assert.ok(layout,'warning and controls must fit');
  };
  async function cancelOrReload(accept){
    let question;
    page.once('dialog',async d=>{question=d.message();if(accept)await d.accept();else await d.dismiss();});
    await action('重新讀取').click();
    assert.match(question,/放棄本頁/);
  }
  await frame.locator('button[aria-label^="全部備忘錄"]').click();
  await frame.getByRole('button',{name:'筆記樣本 0001'}).click();
  await ttl.waitFor();
  await frame.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.notes')).vers?.probe_0?.length);
  await settle();
  // An update may be requested before the 450ms debounce fires. Only
  // a durable write can release the checkpoint.
  assert.deepEqual(await frame.evaluate(()=>{
    const t=document.querySelector('#ntitle');
    t.value='更新前的筆記';
    t.dispatchEvent(new Event('input',{bubbles:true}));
    const dirty=WOS.instance()._dirty;
    const allowed=document.dispatchEvent(new Event('wos:before-update',{cancelable:true}));
    return [dirty,allowed,WOS.instance()._dirty];
  }),[true,true,false]);
  assert.equal((await disk('probe_0')).title,'更新前的筆記');
  await ttl.fill('筆記樣本 0001');
  await settle();

  const peer=await page.context().newPage(), errors=[];
  peer.on('pageerror',e=>errors.push(e.message));
  // The full OS has a single-writer lock for its SQLite file. Open the
  // standalone editor, which uses the same localStorage with no SQLite access.
  await peer.goto(new URL('/os/Notes.dc.html',page.url()).href,{waitUntil:'domcontentloaded'});
  const other=peer.mainFrame();
  await other.locator('button[aria-label^="全部備忘錄"]').click();
  await other.getByRole('button',{name:'筆記樣本 0001'}).click();
  await other.locator('#ntitle').waitFor();
  assert.equal(await other.evaluate(()=>WOS.instance()._visible),true);
  assert.equal(await frame.evaluate(()=>WOS.instance()._visible),true);

  // Save the peer edit inside our 450 ms debounce. Both editors have genuine
  // pending changes to the same ID. No snapshot or mock is substituted.
  await ttl.fill('本頁校稿');
  await other.locator('#ntitle').fill('另一頁校稿');
  assert.ok(await other.evaluate(()=>WOS.instance().flushNotes()));
  await action('保留兩份').waitFor();
  await capture('both');
  assert.equal((await disk('probe_0')).title,'另一頁校稿');
  assert.equal(await ttl.inputValue(),'本頁校稿');
  assert.equal((await read()).notes.length,5);
  assert.equal(await frame.evaluate(()=>window.__wosKeep()),true);
  await cancelOrReload(false);
  assert.equal(await ttl.inputValue(),'本頁校稿');
  await action('保留兩份').click();
  await settle();
  await alert.waitFor({state:'hidden'});
  const copyid=await frame.evaluate(()=>WOS.instance().state.nid);
  assert.notEqual(copyid,'probe_0');
  assert.equal((await disk(copyid)).title,'本頁校稿（本機副本）');
  assert.equal((await disk('probe_0')).title,'另一頁校稿');
  await other.waitForFunction(id=>WOS.instance().note(id)?.title==='本頁校稿（本機副本）',copyid);
  assert.equal(await other.locator('#ntitle').inputValue(),'另一頁校稿');
  assert.equal(await frame.evaluate(()=>window.__wosKeep()),false);

  await ttl.fill('繼續編輯副本');
  await other.locator('#ntitle').fill('另一頁編輯原稿');
  assert.ok(await other.evaluate(()=>WOS.instance().flushNotes()));
  await settle();
  assert.equal((await disk(copyid)).title,'繼續編輯副本');
  assert.equal((await disk('probe_0')).title,'另一頁編輯原稿');
  await other.waitForFunction(id=>WOS.instance().note(id)?.title==='繼續編輯副本',copyid);

  // The actual phone command must update both pages but open only its own.
  await home();
  const phone=await page.evaluate(async()=>{
    const api=window.YWPhoneActions;
    if(!api)throw Error('Phone action API missing');
    const now=Date.now, at=now();
    let a,b;
    try {
      Date.now=()=>at;
      a=await api.run('addNote',{text:'分頁捷徑一'},{by:'fixture'});
      b=await api.run('addNote',{text:'分頁捷徑二'},{by:'fixture'});
    }finally{Date.now=now;}
    if(!a.ok||!b.ok)throw Error(a.text+' '+b.text);
    const db=JSON.parse(localStorage.getItem('warmth.notes'));
    a.tap();
    return {id:db.notes[1].id,second:db.notes[0].id,legacy:localStorage.getItem('warmth.notes.open')};
  });
  assert.notEqual(phone.id,phone.second);
  assert.equal(phone.legacy,null);
  await frame.waitForFunction(id=>WOS.instance().state.nid===id,phone.id);
  await other.waitForFunction(id=>!!WOS.instance().note(id),phone.second);
  assert.equal(await other.evaluate(()=>WOS.instance().state.nid),'probe_0');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.notes.open')),null);
  await settle();
  assert.equal((await read()).notes.length,8);
  assert.deepEqual(errors,[]);
  await peer.close();
  await page.bringToFront();
  console.log('Two editors, copy choice, cancellation, disjoint edits, two same-time phone writes and tab-local opening passed.');

  // Model a real failed setItem in the editor. The previous value must remain
  // readable. Keep the unsaved page through a Home round trip, then retry.
  await frame.evaluate(()=>{
    const set=Storage.prototype.setItem;
    window.allowWrites=()=>{Storage.prototype.setItem=set;};
    Storage.prototype.setItem=function(k,v){
      if(k==='warmth.notes')throw new DOMException('full','QuotaExceededError');
      return set.call(this,k,v);
    };
  });
  const before=await disk(phone.id);
  await ttl.fill('空間不足時的草稿');
  await alert.waitFor();
  assert.match(await alert.innerText(),/裝置空間/);
  await capture('quota');
  assert.equal(await frame.evaluate(()=>document.dispatchEvent(new Event('wos:before-update',{cancelable:true}))),false);
  assert.deepEqual(await disk(phone.id),before);
  await home();
  assert.equal((await launch()).frame,frame);
  assert.equal(await ttl.inputValue(),'空間不足時的草稿');
  await frame.evaluate(()=>window.allowWrites());
  await action('重試').click();
  await settle();
  assert.equal((await disk(phone.id)).title,'空間不足時的草稿');
  assert.equal(await frame.evaluate(()=>window.__wosKeep()),false);
  console.log('Quota failure, original intact, Home round trip and retry passed.');

  // Access changed while editing. Never copy or continue to display a private
  // record. The reload must remain subject to an explicit decision.
  await ttl.fill('尚未儲存的文字');
  await page.evaluate(id=>{
    const db=JSON.parse(localStorage.getItem('warmth.notes')), n=db.notes.find(n=>n.id===id);
    n.title='已切換私密'; n.lock=true;
    localStorage.setItem('warmth.notes',JSON.stringify(db));
  },phone.id);
  await alert.waitFor();
  await capture('access');
  assert.match(await alert.innerText(),/無法自動合併/);
  assert.equal(await action('保留兩份').count(),0);
  assert.equal(await ttl.count(),0);
  assert.doesNotMatch(await frame.locator('#nroot').textContent(),/已切換私密|尚未儲存的文字/);
  await cancelOrReload(true);
  await settle();
  await frame.waitForFunction(()=>WOS.instance().state.scr==='lib');
  assert.equal(await frame.evaluate(()=>WOS.instance().state.unlocked),false);
  assert.doesNotMatch(await frame.locator('#nroot').textContent(),/已切換私密|尚未儲存的文字/);
  assert.equal((await disk(phone.id)).title,'已切換私密');
  assert.equal((await read()).notes.length,8);
  console.log('Concurrent private change, redacted display, explicit reload and no extra copy passed.');

  const stored=await page.evaluate(()=>localStorage.getItem('warmth.notes'));
  for (const raw of ['{','{"v":77,"notes":[]}','{"v":2,"notes":[null]}']) {
    const status=await page.evaluate(async raw=>{
      localStorage.setItem('warmth.notes',raw);
      const p=await YWPhoneActions.run('addNote',{text:'不得覆蓋'},{by:'fixture'});
      return {ok:p.ok,value:localStorage.getItem('warmth.notes')};
    },raw);
    assert.deepEqual(status,{ok:false,value:raw});
    await alert.waitFor();
    assert.match(await alert.innerText(),/停止寫入/);
    await action('重試').click();
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.notes')),raw);
    await page.evaluate(data=>localStorage.setItem('warmth.notes',data),stored);
    await alert.waitFor({state:'hidden'});
  }
  console.log('Unknown versions and invalid data preserved. Restoring a valid book clears the warning.');
});
