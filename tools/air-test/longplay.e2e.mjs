// One 576 s recording, native playback, 12 seeks and both episode boundaries.
// Serve only local release assets. No profile, provider or paid operation.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport} from './story-fixture.mjs';
import {storyList} from '../../os/air/letters.mjs';

const editions=storyList();
const file='docs/angel-fm-tide.mp3',url='docs/angel-fm-tide.html';
const data=await readFile(new URL('../../'+file,import.meta.url));
const captionFile=await readFile(new URL('../../docs/angel-fm-tide.srt',import.meta.url));
const requests=[],errors=[],foreign=[];
let fail=true;
const {page,browser,srv,base}=await localBrowser(viewport,[],{mobileTouch:true,async serve(req,res,name){
  if(name!==file)return;
  requests.push(req.headers.range||'all');
  if(fail){res.writeHead(503,{'Cache-Control':'no-store'}).end();return true;}
  const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  const from=m?Number(m[1]):0,to=Math.min(+(m?.[2]||data.length-1),data.length-1);
  if(to<from){res.writeHead(416).end();return true;}
  const headers={'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':to-from+1,'Cache-Control':'no-store'};
  if(m)headers['Content-Range']='bytes '+from+'-'+to+'/'+data.length;
  res.writeHead(m?206:200,headers).end(data.subarray(from,to+1));
  return true;
}});
const q=s=>page.locator(s);
const row=i=>q('[data-slot="'+i+'"]');
const seek=ms=>q('audio').evaluate((audio,ms)=>{audio.currentTime=ms/1000;},ms);
const here=async (i,time=i*48)=>{
  await page.waitForFunction(([n,start])=>{
    const a=document.querySelector('audio');
    return !a.paused&&!a.muted&&!a.seeking&&a.readyState>=2&&a.currentTime>=start+.04&&a.currentTime<start+5&&
      document.querySelector('[data-slot="'+n+'"]').getAttribute('aria-current')==='true';
  },[i,time],{timeout:16000});
  assert.equal(await q('[aria-current]').count(),1);
  assert((await q('#part').innerText()).includes(editions[Math.floor(i/4)].chapters[i%4].name));
};
const shot=async name=>{
  const bad=await page.evaluate(()=>Array.from(document.querySelectorAll('body,main,img,a,audio,.listen,#caption')).filter(el=>{
    const b=el.getBoundingClientRect();
    return b.left< -1||b.right>innerWidth+1||el.scrollWidth>el.clientWidth+2||el.tagName==='A'&&b.height<43;
  }).map(el=>[el.tagName,el.textContent.slice(0,18),el.clientWidth,el.scrollWidth]));
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'longplay-'+width+'-'+name+'.png'),scale:'css'});
  assert.deepEqual(bad,[]);
};
const dir=await mkdtemp(join(tmpdir(),'longplay-'));
try{
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{const a=new URL(r.url());if(/^https?:/.test(a.protocol)&&a.origin!==base)foreign.push(a.origin);});
  if(process.env.AIR_DARK)await page.emulateMedia({colorScheme:'dark'});
  // Observe registered callbacks without sending commands to a real device.
  if(process.env.MEDIA_KEYS)await page.addInitScript(()=>{
    const controls=new Map();
    Object.defineProperty(navigator,'mediaSession',{configurable:true,value:{
      setActionHandler(key,callback){
        if(key==='previoustrack'&&window.unsupported)throw Error('unsupported');
        if(callback)controls.set(key,callback);else controls.delete(key);
      }
    }});
    window.controls=controls;
  });
  await page.goto(base+'/'+url);
  await q('img').evaluate(i=>i.decode());
  assert.equal(await q('audio').count(),1);
  assert(await q('audio').evaluate(a=>a.controls&&a.paused&&a.preload==='none'));
  assert.equal(await q('[data-slot]').count(),12);
  assert.deepEqual(requests,[]);
  await shot('start');
  for(let i=0;i<12;i++)assert.equal(await row(i).getAttribute('href'),'angel-fm-tide.mp3#t='+i*48);
  await row(8).tap();
  await q('#issue').getByText(/無法載入/).waitFor();
  assert(requests.length>0);
  fail=false;
  await row(8).tap();await here(8);
  await q('audio').evaluate(a=>{window.original=a;});
  assert(await q('#issue').isHidden());
  assert(await q('audio').evaluate(a=>Math.abs(a.duration-576)<.1));
  for(const i of [11,0,1,2,3,4,5,6,7,9,10]){
    await row(i).tap();
    await here(i);
    assert(await q('audio').evaluate(a=>a===window.original));
  }
  // Captions on both sides of the final boundary use the continuous clock.
  for(const [i,story] of editions.entries()){
    const cue=story.cues.find(c=>c.to-c.from>2800);
    const time=i*192000+cue.from;
    await seek(time+100);
    await here(Math.floor(time/48000),time/1000+.25);
    await page.waitForFunction(text=>document.getElementById('caption').textContent===text,cue.text);
    if(i===2){
      await page.evaluate(()=>scrollTo(0,0));
      await shot('caption');
    }
  }
  for(const next of [4,8]){
    await seek(next*48000-750);
    await here(next);
  }
  await seek(575100);
  await page.waitForFunction(()=>document.querySelector('audio').ended);
  await q('#caption').getByText('三集已播完。').waitFor();
  if(process.env.MEDIA_KEYS)assert.equal(await page.evaluate(()=>controls.size),0);
  await row(4).tap();await here(4);
  if(process.env.MEDIA_KEYS){
    await page.waitForFunction(()=>controls.size===3);
    await page.evaluate(()=>controls.get('nexttrack')());await here(5);
    await page.evaluate(()=>controls.get('previoustrack')());await here(4);
    await page.evaluate(()=>controls.get('stop')());
    assert.equal(await page.evaluate(()=>controls.size),0);
    await page.evaluate(()=>{window.unsupported=true;});
    await row(0).tap();await here(0);
    await page.waitForFunction(()=>controls.size===2);
    await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
    assert.equal(await page.evaluate(()=>controls.size),0);
  }else await q('audio').evaluate(a=>a.pause());
  assert(await q('audio').evaluate(a=>a.paused));
  assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,'']);
  for(const [ext,bytes] of [['mp3',data],['srt',captionFile]]){
    const [file]=await Promise.all([page.waitForEvent('download'),q('a[download$=".'+ext+'"]').tap()]);
    const dest=join(dir,'verified.'+ext);
    await file.saveAs(dest);
    assert((await readFile(dest)).equals(bytes));
  }
  const bare=await browser.newContext({viewport,javaScriptEnabled:false,serviceWorkers:'block'});
  await bare.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const plain=await bare.newPage(),initial=requests.length;
  plain.on('request',r=>{if(new URL(r.url()).pathname==='/'+file)foreign.push('unexpected audio');});
  await plain.goto(base+'/'+url);
  assert(await plain.locator('audio').isHidden());
  assert.equal(await plain.locator('audio').getAttribute('src'),null);
  assert(await plain.locator('#native[href="angel-fm-tide.mp3"]').isVisible());
  assert.equal(await plain.locator('a[href^="angel-fm-tide.mp3#t="]').count(),12);
  assert.equal(await plain.locator('a[href="angel-fm-tide.mp3"][download]').count(),1);
  assert.equal(requests.length,initial);
  await bare.close();
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  console.log('Long play',width,requests.length,'requests after consent. Error recovered, 12 chapter seeks, two real transitions, captions, end/restart and byte-exact downloads.');
}catch(e){
  console.error('At',await q('audio').evaluate(a=>[a.currentTime,a.duration,a.readyState,a.error?.code,a.paused,document.getElementById('issue').textContent,document.getElementById('part').textContent,window.controls?[...window.controls.keys()]:null]).catch(()=>null),requests.slice(-8),errors);
  throw e;
}finally{
  await browser.close();srv.close();await rm(dir,{recursive:true,force:true});
}
