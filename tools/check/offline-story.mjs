// The old Main preloaded its renderer even when nobody read a story.
// Visit the actual old screen, let the worker cache it, then ask the new
// screen to open with the origin disabled. Do not seed Cache Storage.
import assert from 'node:assert/strict';
const visited=process.env.OFFLINE_STORY==='visited';
const assets=['/os/vn-art.js','/os/vn.js','/os/vn.css'];
async function open(frame,automatic=false){
  // Both the legacy and split versions expose the global before a late
  // app adapter has necessarily connected its active conversation.
  await frame.waitForFunction(()=>window.WarmthVN && WOS.instance()?.__vn &&
    WOS.instance().__viewingConv?.()==='offline_room');
  // On the old client turning the preference on inside open() could
  // start a second automatic opening in parallel with the manual one.
  if(!automatic)await frame.evaluate(()=>WarmthVN.open());
  await frame.waitForFunction(()=>WarmthVN.active && !!document.querySelector('.vn') && WarmthVN.state?.lines>0);
  await frame.evaluate(()=>WarmthVN.close());
  await frame.waitForFunction(()=>!WarmthVN.active&&!document.querySelector('.vn'));
}
export async function before(page,enter){
  await page.evaluate(visited=>localStorage.setItem('warmth.vn.v1',JSON.stringify({
    on:visited?{offline_room:true}:{},
    voice:false,l2d:false,hint:true,wide:false,skin:'none',speed:'now'
  })),visited);
  const chat=await enter();
  await chat.waitForFunction(()=>!!window.WarmthVN);
  if(visited){
    await open(chat,true);
    await page.waitForFunction(async paths=>{
      const hits=await Promise.all(paths.map(path=>caches.match(path,{ignoreVary:true})));
      return hits.every(res=>res?.ok && res.type==='basic');
    },assets,{timeout:25000});
  }else{
    assert.equal(await page.evaluate(async()=>!!await caches.match('/os/vn-art.js')),false);
  }
}
export async function after(page,chat,auditCache){
  await chat.waitForFunction(()=>!!window.WarmthVN);
  await chat.locator('.vn-chipbtn').first().waitFor();
  const ordinary=()=>chat.evaluate(()=>({
    active:WarmthVN.active,loaded:typeof window.YWCreateVNStage!=='undefined',
    requests:performance.getEntriesByType('resource').filter(e=>/\/vn(?:-art)?\.(?:js|css)(?:\?|$)/.test(e.name)).length
  }));
  assert.deepEqual(await ordinary(),{active:false,loaded:false,requests:0});
  const audit=await auditCache(['/os/vn-entry.js',...assets]);
  assert.deepEqual(audit.skipped,[]);
  assert.deepEqual(audit.absent,visited?[]:assets);
  if(visited){
    const before=await chat.locator('#draft').inputValue();
    const count=()=>page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) AS n FROM messages WHERE conversation_id='offline_room'").n);
    const n=await count();
    await open(chat);
    assert.equal(await chat.locator('#draft').inputValue(),before);
    assert.equal(await count(),n);
    assert.equal((await ordinary()).loaded,true);
  }
  console.log('✓',visited?'Previously read scene reopened offline with intact messages and draft':'An ordinary inbox needs only the story control');
}
