// Build a season at the public player, including two interrupted transfers,
// then play and search the actual download in a new, disconnected browser.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport,second,storyServer,inspect,waitPosition} from './story-fixture.mjs';
import {storyList,platform} from '../../os/air/letters.mjs';

const service=storyServer(),normal=service.serve,editions=storyList();
const dir=await mkdtemp(join(tmpdir(),'fm-season-'));
const weather=await readFile(second);
const requests=[],errors=[],external=[];
assert.equal(weather.length,platform.bytes);
let mode='pause',pending;
service.serve=async(req,res,name)=>{
  const episode=editions.find(e=>name==='os/air/'+e.src);
  if(!episode)return normal(req,res,name);
  requests.push(episode.id);
  assert.equal(req.headers.cookie,undefined);
  assert.equal(req.headers.referer,undefined);
  assert.equal(req.headers.range,undefined);
  if(mode==='pause'&&episode.id==='tide2'){
    pending=res;
    res.writeHead(200,{'Content-Type':'audio/mpeg','Content-Length':weather.length});
    res.write(weather.subarray(0,Math.ceil(weather.length/2)));
    return true;
  }
  if(mode==='mismatch'&&episode.id==='tide3'){
    res.writeHead(200,{'Content-Type':'audio/mpeg','Content-Length':weather.length});
    res.end(weather);return true;
  }
  if(mode==='outage'&&episode.id==='tide2'){
    res.writeHead(503,{'Cache-Control':'no-store'}).end();return true;
  }
  return normal(req,res,name);
};
const {browser,page,srv,base}=await localBrowser(viewport,[],service);
const pack=k=>page.locator('[data-pack="'+k+'"]');
const note=re=>page.locator('[data-pack-info]').filter({hasText:re}).waitFor({timeout:22000});
const tap=k=>pack(k).tap();
async function partial(){
  assert(await pack('save').isHidden());
  assert.equal(await pack('save').getAttribute('href'),null);
  assert(await pack('prepare').isHidden());
  assert(await pack('forget').isVisible());
  assert(await pack('series').isEnabled());
}
try{
  let expected=process.env.SEASON_PORTABLE;
  if(!expected){
    expected=join(dir,'all.html');
    const env={...process.env,SEASON_PORTABLE:expected,STORY_PORTABLE:'',WEATHER_PORTABLE:'',PLATFORM_PORTABLE:''};
    execFileSync(process.execPath,['tools/air-test/story-build.mjs'],{env});
  }
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/docs/angel-fm-platform.html?name=PRIVATE_TEST#cue=37');
  await pack('series').waitFor();
  await page.evaluate(()=>{
    document.cookie='season=PRIVATE_TEST; SameSite=Strict';
    localStorage.setItem('salt','PRIVATE_TEST');
    document.querySelector('footer').textContent='PRIVATE_TEST';
  });
  await page.locator('[data-mark="36"]:enabled').tap();
  await page.locator('[data-mark="36"][aria-pressed=true]').waitFor();
  assert.deepEqual(requests,[]);
  await tap('series');await note(/第 2 .*50%/);
  await tap('pause');await note(/已暫停.*已核對 1 集/);
  pending.destroy();pending=null;
  await partial();
  assert.match(await pack('series').textContent(),/第 2 集/);
  assert.deepEqual(requests,['tide1','tide2']);
  await inspect(page,page,'paused-season');
  mode='outage';
  await tap('series');await note(/無法取得.*已核對 1 集/);
  await partial();
  mode='mismatch';
  await tap('series');await note(/不完整.*已核對 2 集/);
  await partial();
  assert.match(await pack('series').textContent(),/第 3 集/);
  mode='ok';
  await tap('series');await note(/三集離線版已備妥/);
  assert.deepEqual(requests,['tide1','tide2','tide2','tide2','tide3','tide3']);
  assert.equal(await page.locator('audio').getAttribute('src'),null);
  await pack('save').evaluate(b=>b.scrollIntoView({block:'center'}));
  await inspect(page,page,'ready-season');
  const [download]=await Promise.all([page.waitForEvent('download'),tap('save')]);
  assert.match(download.suggestedFilename(),/潮線郵局.*三集合輯.*\.html$/);
  const path=join(dir,'download.html');
  await download.saveAs(path);
  const body=await readFile(path);
  assert(body.equals(await readFile(expected)),'Downloaded season differs from the CLI document');
  for(const unwanted of ['PRIVATE_TEST','data-pack=',"connect-src 'self'",'application/rss+xml'])
    assert(!body.includes(unwanted),unwanted);
  await tap('forget');
  assert.equal(await pack('save').getAttribute('href'),null);
  mode='pause';
  await tap('series');await note(/第 2 .*50%/);
  await tap('cancel');await note(/已取消/);
  pending.destroy();pending=null;
  assert(await pack('prepare').isVisible());
  assert(!await pack('forget').isVisible());
  assert.equal(await pack('series').textContent(),'製作三集離線版');
  await tap('series');await note(/第 2 .*50%/);await tap('pause');
  await note(/已暫停/);pending.destroy();pending=null;
  await page.locator('[data-edition=tide2]').tap();
  await page.locator('[data-episode=tide2]').waitFor();
  assert(await pack('prepare').isVisible());
  assert.equal(await pack('series').textContent(),'製作三集離線版');
  assert.deepEqual(requests.slice(6),['tide1','tide2','tide1','tide2']);
  await page.close();

  const other=await browser.newContext({viewport,hasTouch:true,isMobile:true,locale:'zh-TW',serviceWorkers:'block'});
  await other.route(/^https?:/i,r=>{external.push(r.request().url());return r.abort();});
  const reader=await other.newPage(),q=s=>reader.locator(s);
  reader.on('pageerror',e=>errors.push(e.message));
  reader.setDefaultTimeout(18000);
  if(process.env.CHECK_WEBKIT==='1'){
    await reader.goto(pathToFileURL(path).href);await other.setOffline(true);
  }else{
    // The managed Chromium runner prohibits local file navigation.
    await other.setOffline(true);await reader.setContent(body.toString('utf8'));
  }
  const active=async id=>{
    await q('[data-episode="'+id+'"]').waitFor();
    assert.equal(await q('audio').count(),1);
    assert.equal(await q('[data-pack]').count(),0);
    assert(await q('[data-local]').isHidden());
    assert.equal(await q('[data-mark][aria-pressed=true]').count(),0);
    assert.match(await q('[data-source]').textContent(),/內含/);
    assert(!/MB/.test(await q('.af-series').textContent()));
  };
  const play=()=>q('[data-story=play]').tap();
  const advance=async id=>{
    await q('.af-story input[type=range]').evaluate(slider=>{
      slider.value='190300';
      for(const event of ['input','change'])slider.dispatchEvent(new Event(event,{bubbles:true}));
    });
    await q('audio').evaluate(a=>{window.priorPlayer=a;});
    await play();
    await active(id);
    await waitPosition(reader,.09);
    assert(await reader.evaluate(()=>!priorPlayer.isConnected&&priorPlayer.paused&&!priorPlayer.hasAttribute('src')));
    assert(await q('audio').evaluate(a=>a.playbackRate===1.3&&!a.muted&&a.currentSrc.startsWith('data:audio/mpeg;base64,')));
    await play();
  };
  await active('tide1');
  assert.equal(await q('audio').getAttribute('src'),null);
  assert(!await q('[data-chain]').isChecked());
  assert.match(await q('.af-find summary').textContent(),/3 集.*84 段/);
  await q('[data-chain]').check();await q('[data-through]').check();
  await q('[data-speed]').selectOption('1.3');
  await inspect(reader,reader,'season-listen');
  await advance('tide2');
  assert(await q('[data-chain]').isChecked());
  await advance('tide3');
  await q('[data-edition=tide2]').tap();
  await active('tide2');
  assert(!await q('[data-chain]').isChecked());
  await q('.af-find summary').tap();
  await q('.af-find [type=search]').fill('郵差 剪成');
  await q('[data-locate="tide3-36"]').tap();
  await active('tide3');
  assert.equal(await q('[data-words]').textContent(),platform.cues[36].text);
  assert.equal(await q('[data-story=play]').textContent(),'從這句聽');
  assert.equal(await q('audio').getAttribute('src'),null);
  await play();
  await waitPosition(reader,platform.cues[36].from/1000+.08);
  await play();
  await inspect(reader,reader,'season-line');
  await other.close();
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log('Season',width,body.length,'bytes, resume after pause, 503 and wrong same-length MP3, cancellation, offline 1–2–3 transitions and search.');
}catch(e){
  if(!page.isClosed())console.error('Panel',await page.locator('[data-pack-info]').textContent({timeout:500}).catch(()=>'-'));
  console.error('Season',requests,errors,external);throw e;
}finally{
  pending?.destroy();await browser.close();srv.close();await rm(dir,{recursive:true,force:true});
}
