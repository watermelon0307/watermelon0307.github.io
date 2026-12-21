// Real mobile download, byte equality to the CLI edition, disconnected
// playback of the downloaded bytes. No live credentials or external requests.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport,storyServer,inspect,waitPosition} from './story-fixture.mjs';
import {letters,weather,platform} from '../../os/air/letters.mjs';

const dir=await mkdtemp(join(tmpdir(),'fm-portable-'));
const service=storyServer(),raw=service.serve;
let mode='ok',pending;
const bytes=await readFile(new URL('../../os/air/letters.mp3',import.meta.url));
service.serve=(req,res,name)=>{
  if(name==='os/air/letters.mp3'){
    assert.equal(req.headers.cookie,undefined);
    assert.equal(req.headers.referer,undefined);
    if(mode==='stall'){
      pending=res;res.writeHead(200,{'Content-Type':'audio/mpeg'});res.write(bytes.subarray(0,136000));return true;
    }
    if(mode==='damaged'){
      const changed=Buffer.from(bytes);changed[15720]^=1;
      res.writeHead(200,{'Content-Type':'audio/mpeg'}).end(changed);return true;
    }
  }
  return raw(req,res,name);
};
const {browser,page,srv,base}=await localBrowser(viewport,[],service);
const errors=[],hits=[];
const q=s=>page.locator(s),action=k=>q('[data-pack="'+k+'"]');
const note=re=>q('[data-pack-info]').filter({hasText:re}).waitFor();
page.on('pageerror',e=>errors.push(e.message));
const references=[process.env.STORY_PORTABLE,process.env.WEATHER_PORTABLE,process.env.PLATFORM_PORTABLE];
try{
  if(!references.every(Boolean)){
    references[0]=join(dir,'tide1.html');references[1]=join(dir,'tide2.html');references[2]=join(dir,'tide3.html');
    execFileSync(process.execPath,['tools/air-test/story-build.mjs'],{
      env:{...process.env,STORY_PORTABLE:references[0],WEATHER_PORTABLE:references[1],PLATFORM_PORTABLE:references[2]}});
  }
  await page.goto(base+'/docs/angel-fm-story.html?name=PRIVATE_TEST#me');
  await action('prepare').waitFor();
  assert.equal(service.requests.length,0);
  assert.equal(await q('audio').getAttribute('src'),null);
  await page.evaluate(()=>{
    document.cookie='portable=private; SameSite=Strict';
    document.querySelector('footer').textContent='PRIVATE_TEST';
    localStorage.setItem('example','PRIVATE_TEST');
  });
  await q('[data-mark="2"]:enabled').tap();
  await q('[data-mark="2"][aria-pressed=true]').waitFor();
  mode='stall';
  await action('prepare').tap();await note(/\d+%/);
  await action('cancel').tap();await note(/已取消/);
  pending.destroy();pending=null;
  assert.equal(await action('save').getAttribute('href'),null);
  mode='damaged';
  await action('prepare').tap();await note(/不完整/);
  assert.equal(await action('save').getAttribute('href'),null);
  mode='ok';service.fail=true;
  await action('prepare').tap();await note(/無法取得/);
  assert.equal(await action('save').getAttribute('href'),null);
  service.fail=false;
  for(const [i,episode] of [letters,weather,platform].entries()){
    if(i){await q('[data-edition="'+episode.id+'"]').tap();await q('[data-episode="'+episode.id+'"]').waitFor();}
    assert.equal(await action('save').getAttribute('href'),null);
    await action('prepare').tap();
    await action('save').waitFor();
    await note(/已備妥/);
    await inspect(page,page,'make-'+episode.id);
    assert.equal(await q('audio').getAttribute('src'),null);
    assert.match(await action('save').getAttribute('href'),/^blob:/);
    const [file]=await Promise.all([page.waitForEvent('download'),action('save').tap()]);
    const name=file.suggestedFilename();
    assert(name.endsWith('.html')&&name.includes(episode.title),name);
    const path=join(dir,'saved-'+i+'.html');
    await file.saveAs(path);
    const body=await readFile(path),canonical=await readFile(references[i]);
    assert.equal(body.length,canonical.length);
    assert(body.equals(canonical),'Public download differs from trusted single-file build');
    assert(!body.includes('PRIVATE_TEST'));
    assert(!body.includes('data-pack='));
    assert(!body.includes("connect-src 'self'"));
    if(i){
      await action('forget').tap();await action('prepare').waitFor();
      assert.equal(await action('save').getAttribute('href'),null);
    }
    const other=await browser.newContext({viewport,hasTouch:true,isMobile:true,locale:'zh-TW',serviceWorkers:'block'});
    await other.route(/^https?:/i,r=>{hits.push(r.request().url());return r.abort();});
    const reader=await other.newPage();
    reader.on('pageerror',e=>errors.push(e.message));
    // The managed Chromium test browser forbids file URLs. Feed the
    // exact download into a disconnected document there. WebKit also
    // verifies opening the downloaded file itself from disk.
    if(process.env.CHECK_WEBKIT==='1'){
      await reader.goto(pathToFileURL(path).href);
      await other.setOffline(true);
    }else{
      await other.setOffline(true);
      await reader.setContent(body.toString('utf8'));
      await reader.locator('[data-episode]').waitFor();
    }
    assert.equal(await reader.locator('h1').textContent(),episode.title);
    assert.equal(await reader.locator('[data-episode] [data-cue]').count(),episode.cues.length);
    assert.equal(await reader.locator('[data-pack]').count(),0);
    assert.equal(await reader.locator('[data-mark][aria-pressed=true]').count(),0);
    const n=episode.cues.length-1;
    await reader.locator('[data-cue="'+n+'"]').tap();
    await waitPosition(reader,episode.cues[n].from/1000+.12);
    assert(await reader.locator('audio').evaluate(a=>!a.muted&&a.currentSrc.startsWith('data:audio/mpeg;base64,')));
    await other.close();
  }
  assert.deepEqual(hits,[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(service.requests,['all','all','all','all']);
  assert.deepEqual(service.editions,['tide1','tide1','tide2','tide3']);
  console.log('Public portable editions',width,'cancel, damaged, retry, three real downloads identical to CLI, offline playback with no personal state.',process.env.CHECK_WEBKIT==='1'?'file':'isolated document');
}catch(e){
  console.error('Public offline',errors,service.editions,await q('[data-pack-info]').textContent({timeout:900}).catch(()=>'-'));
  throw e;
}finally{
  pending?.destroy();await browser.close();srv.close();await rm(dir,{recursive:true,force:true});
}
