// Preserve a real, unresolved review and an unpublished edit across update
// rollback and reload. Never fabricate a cache entry or a completed run.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';

const text='換版中等待審閱的私人段落 QA42';
const draft='未發布的修訂 · 離線檢查';
async function studio(page,tasks=false){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(tasks=>WarmthOS.nav(tasks?'Flow.html#tasks':'Flow.html'),tasks);
  const root=await page.locator('.wos-win.top.ready[data-page=Flow] iframe').elementHandle({timeout:16000});
  const frame=await root.contentFrame();
  await frame.locator('#studio[aria-busy=false]:not([inert])').waitFor({timeout:16000});
  if(tasks) await frame.locator('#taskScreen[aria-busy=false]').waitFor();
  return frame;
}
async function status(frame,expected){
  const actual=await frame.evaluate(async expected=>{
    const {db}=await import('./flow/browser.mjs');
    const end=performance.now()+10000;
    let record;
    do{
      record=await db.get('runs','offlineApproval');
      if(record?.status===expected)break;
      await new Promise(ok=>requestAnimationFrame(()=>ok()));
    }while(performance.now()<end);
    const flow=await db.get('flows','offlineTask');
    return {revision:flow.revision,version:flow.versions.length,draft:flow.graph.name,
      status:record.status,history:record.history.map(e=>e.action),
      message:record.trigger.message,output:record.steps[flow.versions[0].graph.nodes.at(-1).id]?.output};
  },expected);
  assert.equal(actual.revision,3);
  assert.equal(actual.version,1);
  assert.equal(actual.draft,draft);
  assert.equal(actual.status,expected);
  assert.equal(actual.message,text);
  if(expected==='WaitingApproval'){
    assert.deepEqual(actual.history,[]);
    assert.equal(actual.output,undefined);
  }else{
    assert.deepEqual(actual.history,['approve']);
    assert.equal(actual.output,text);
  }
  return {revision:actual.revision,status:actual.status};
}
export async function prepare(page,old){
  const frame=await studio(page);
  await frame.evaluate(async ({text,draft})=>{
    const {local}=await import('./flow/browser.mjs');
    const {chain}=await import('./flow/graph.mjs');
    const graph=chain('確認文字','data','approval','output');
    await local.save('offlineTask',graph);
    await local.publish('offlineTask',1);
    await local.start('offlineTask',1,text,'offlineApproval');
    await local.save('offlineTask',{...graph,name:draft},2);
  },{text,draft});
  const state=await status(frame,'WaitingApproval');
  const saved=await page.evaluate(async old=>{
    for(const prefix of ['yw-shell-','yw-pages-']){
      const cache=await caches.open(prefix+old);
      if(await cache.match('/os/Flow.html'))return true;
    }
    return false;
  },old);
  assert.equal(saved,true);
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  return state;
}
export async function rollback(page) {
  const frame=await studio(page);
  return status(frame,'WaitingApproval');
}
export async function verify(page,build,restart,disconnected=false){
  const files=['os/Flow.html','os/mcp-agent.js','os/mcp.js?v=20261216-mobile1','vendor/fflate/fflate.umd.js',
    ...(await readdir(new URL('../../os/flow/',import.meta.url))).filter(f=>/\.(mjs|css)$/.test(f)).map(f=>'os/flow/'+f)];
  const hash=await page.evaluate(async({files,build,text,draft,disconnected})=>{
    if(!navigator.serviceWorker.controller || navigator.onLine!==disconnected)
      throw Error('Agent must use its worker with the expected offline mode');
    const cache=await caches.open('yw-shell-'+build);
    const result={};
    for(const path of files){
      const response=await cache.match('/'+path);
      if(!response?.ok)throw Error('Missing '+path);
      const raw=await response.arrayBuffer(),body=new TextDecoder().decode(raw);
      if(body.includes(text)||body.includes(draft))throw Error('Private user data in '+path);
      const digest=await crypto.subtle.digest('SHA-256',raw);
      result[path]=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
    }
    for(const key of await cache.keys()){
      if(new URL(key.url).pathname.startsWith('/api/'))throw Error('Cached API response');
    }
    return result;
  },{files,build,text,draft,disconnected});
  for(const path of files){
    const bytes=await readFile(new URL('../../'+path.split('?')[0],import.meta.url));
    assert.equal(hash[path],createHash('sha256').update(bytes).digest('hex'),path);
  }
  const frame=await studio(page,true);
  await status(frame,'WaitingApproval');
  const modal=frame.locator('#modal[open]');
  await modal.locator('[data-action=review][data-id=offlineApproval]').click();
  await modal.locator('#reviewUntil').waitFor();
  assert.match(await modal.innerText(),/換版中等待審閱/);
  await status(frame,'WaitingApproval');
  await restart();
  const again=await studio(page,true);
  await status(again,'WaitingApproval');
  const sheet=again.locator('#modal[open]');
  assert.equal(await sheet.locator('[data-action=approve]').count(),0);
  await sheet.locator('[data-action=review][data-id=offlineApproval]').click();
  await sheet.locator('[data-action=approve]').click();
  await status(again,'Completed');
  await restart();
  const reopened=await studio(page,true);
  await status(reopened,'Completed');
  await reopened.locator('#modal[open] [data-action=team]').click();
  await reopened.locator('#teamEstimate').waitFor();
  await restart();
  return {files:files.length,draftUnchanged:true,manualApprovals:1};
}
